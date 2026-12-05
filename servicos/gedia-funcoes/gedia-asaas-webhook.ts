// Supabase Edge Function "gedia-asaas-webhook" — recebe os avisos do Asaas e atualiza as cobranças do GEDia.
// IMPORTANTE: desligue "Verify JWT" desta função (o Asaas não envia login do Supabase; a proteção é o token abaixo).
// Segredo (Supabase > Edge Functions > Secrets): ASAAS_WEBHOOK_TOKEN (o mesmo "Token de autenticação" cadastrado no webhook do Asaas).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

function resp(o: any, status = 200): Response { return new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } }); }
function igual(a: string, b: string): boolean { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

export async function handle(req: Request, env: any, deps: any): Promise<Response> {
  if (req.method !== "POST") return resp({ erro: "Use POST." }, 405);
  const tok = req.headers.get("asaas-access-token") || "";
  if (!env.ASAAS_WEBHOOK_TOKEN || !igual(tok, env.ASAAS_WEBHOOK_TOKEN)) return resp({ erro: "Não autorizado." }, 401);
  let b: any;
  try { b = await req.json(); } catch (_e) { return resp({ erro: "JSON inválido." }, 400); }
  const ev = String(b.event || ""), p = b.payment;
  if (!ev.startsWith("PAYMENT_") || !p || !p.id) return resp({ received: true });   // outros eventos: só confirma
  const db = deps.db;
  const { data: cli, error: e1 } = await db.from("gedia_clientes").select("id, indicado_por").eq("asaas_subscription_id", String(p.subscription || "")).maybeSingle();
  if (e1) return resp({ erro: e1.message }, 500);   // erro nosso: o Asaas tenta de novo
  if (!cli || !p.subscription) return resp({ received: true, ignorado: "cobrança sem assinatura do GEDia" });

  const linha: any = { cliente_id: cli.id, referencia: String(p.dueDate).slice(0, 7), valor: p.value, vencimento: p.dueDate, link_pgto: p.invoiceUrl || null, gateway_id: p.id };
  let r: any;
  if (ev === "PAYMENT_DELETED") {
    r = await db.from("gedia_cobrancas").delete().eq("gateway_id", p.id).is("pago_em", null);
  } else if (ev === "PAYMENT_RECEIVED" || ev === "PAYMENT_CONFIRMED") {
    linha.pago_em = String(p.paymentDate || p.clientPaymentDate || deps.hoje()).slice(0, 10);
    r = await db.from("gedia_cobrancas").upsert(linha, { onConflict: "gateway_id" });
  } else if (ev === "PAYMENT_REFUNDED" || ev === "PAYMENT_CHARGEBACK_REQUESTED") {
    linha.pago_em = null; linha.obs = ev === "PAYMENT_REFUNDED" ? "Estornado no Asaas" : "Chargeback no Asaas";
    r = await db.from("gedia_cobrancas").upsert(linha, { onConflict: "gateway_id" });
  } else if (ev === "PAYMENT_CREATED" || ev === "PAYMENT_UPDATED" || ev === "PAYMENT_OVERDUE" || ev === "PAYMENT_RESTORED") {
    r = await db.from("gedia_cobrancas").upsert(linha, { onConflict: "gateway_id", ignoreDuplicates: false });
  } else { return resp({ received: true }); }
  if (r && r.error) return resp({ erro: r.error.message }, 500);

  // Mês grátis automático: quem indicou ganha o crédito (gatilho do banco) quando o indicado paga; aqui o crédito já é usado na próxima cobrança.
  // Também tenta para o próprio cliente quando nasce uma cobrança nova (crédito que sobrou por falta de cobrança em aberto).
  // Qualquer falha aqui NÃO derruba o aviso: o crédito fica no saldo e o botão manual da ficha continua valendo.
  if (deps.aplicarCredito && (ev === "PAYMENT_RECEIVED" || ev === "PAYMENT_CONFIRMED" || ev === "PAYMENT_CREATED")) {
    const alvos: string[] = [];
    if (ev !== "PAYMENT_CREATED" && cli.indicado_por) alvos.push(cli.indicado_por);
    alvos.push(cli.id);
    for (const id of alvos) {
      try {
        const { data: a } = await db.from("gedia_clientes").select("meses_gratis, asaas_subscription_id").eq("id", id).maybeSingle();
        if (a && Number(a.meses_gratis) > 0 && a.asaas_subscription_id) await deps.aplicarCredito(id);
      } catch (_e) { /* fica no saldo */ }
    }
  }
  return resp({ received: true });
}

if (typeof (globalThis as any).Deno !== "undefined" && (globalThis as any).Deno.serve) {
  const D: any = (globalThis as any).Deno;
  D.serve((req: Request) => {
    const env: any = { ASAAS_WEBHOOK_TOKEN: D.env.get("ASAAS_WEBHOOK_TOKEN") };
    const db = createClient(D.env.get("SUPABASE_URL"), D.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    // chama a função "gedia-cobrar" (publicada como dynamic-endpoint) com o token interno. Se o nome mudar, cadastre o segredo GEDIA_FN_COBRAR.
    const urlCobrar = D.env.get("SUPABASE_URL") + "/functions/v1/" + (D.env.get("GEDIA_FN_COBRAR") || "dynamic-endpoint");
    const aplicarCredito = async (cliente_id: string) => {
      await fetch(urlCobrar, { method: "POST", headers: { "Content-Type": "application/json", "x-gedia-interno": D.env.get("ASAAS_WEBHOOK_TOKEN") || "" }, body: JSON.stringify({ cliente_id, acao: "usar_credito" }) });
    };
    return handle(req, env, { db, aplicarCredito, hoje: () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10) });
  });
}
