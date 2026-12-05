// Supabase Edge Function "gedia-cobrar" — cria a assinatura mensal no Asaas para um cliente do GEDia.
// Só o dono/admin (tabela admins) pode chamar. Segredos (Supabase > Edge Functions > Secrets): ASAAS_API_KEY, ASAAS_ENV ("producao" ou "sandbox").
// O Supabase já fornece SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY para a função.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CORS: any = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function resp(o: any, status = 200): Response { return new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
const digitos = (t: any): string => String(t || "").replace(/\D/g, "");
// "2026-12-31" -> "2027-01-31" (dia 31 em mês curto vira o último dia do mês)
function somaMes(d: string): string {
  const [a, m, dia] = d.slice(0, 10).split("-").map(Number);
  const ult = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m, Math.min(dia, ult))).toISOString().slice(0, 10);
}

function igual(a: string, b: string): boolean { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

export async function handle(req: Request, env: any, deps: any): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return resp({ erro: "Use POST." }, 405);
  // Chamada interna do webhook (aplica o mês grátis sozinho): vem com o mesmo token do webhook e só pode pedir "usar_credito".
  const tokInt = req.headers.get("x-gedia-interno") || "";
  const interno = !!env.ASAAS_WEBHOOK_TOKEN && !!tokInt && igual(tokInt, env.ASAAS_WEBHOOK_TOKEN);
  if (!interno) {
    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return resp({ erro: "Entre no app primeiro." }, 401);
    const ehAdmin = await deps.ehAdmin(auth);
    if (!ehAdmin) return resp({ erro: "Sem permissão." }, 403);
  }

  let body: any = {};
  try { body = await req.json(); } catch (_e) { return resp({ erro: "Pedido inválido." }, 400); }
  if (interno && body.acao !== "usar_credito") return resp({ erro: "Sem permissão." }, 403);
  const db = deps.db;
  const { data: cli, error: e1 } = await db.from("gedia_clientes").select("*").eq("id", String(body.cliente_id || "")).maybeSingle();
  if (e1 || !cli) return resp({ erro: "Cliente não encontrado." }, 404);

  const base = env.ASAAS_ENV === "producao" ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3";
  const asaas = async (metodo: string, caminho: string, corpo?: any): Promise<any> => {
    const r = await deps.fetch(base + caminho, { method: metodo, headers: { "Content-Type": "application/json", "User-Agent": "GEDia-Suporte", access_token: env.ASAAS_API_KEY }, body: corpo ? JSON.stringify(corpo) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const msg = (j.errors || []).map((x: any) => x.description).join(" | ") || ("Asaas respondeu " + r.status); const err: any = new Error(msg); err.status = r.status; throw err; }
    return j;
  };
  if (!env.ASAAS_API_KEY) return resp({ erro: "Falta cadastrar o segredo ASAAS_API_KEY no Supabase." }, 500);

  try {
    let sub = cli.asaas_subscription_id as string | null;
    let dia: number | null = cli.vencimento_dia;
    if (body.acao === "cancelar") {
      // Encerra a recorrência no Asaas (isso também exclui as cobranças pendentes ou vencidas). Cobranças já pagas ficam.
      if (!sub) return resp({ ok: true, cancelada: false, aviso: "Este cliente não tinha cobrança automática ativa." });
      try { await asaas("DELETE", "/subscriptions/" + sub); }
      catch (e: any) { if (e && e.status !== 404) throw e; }   // 404 = já tinha sido removida
      const { data: abertas } = await db.from("gedia_cobrancas").select("id, gateway_id, pago_em").eq("cliente_id", cli.id);
      const ids = (abertas || []).filter((c: any) => c.gateway_id && !c.pago_em).map((c: any) => c.id);
      if (ids.length) { const { error } = await db.from("gedia_cobrancas").delete().in("id", ids); if (error) throw new Error(error.message); }
      const { error: e2 } = await db.from("gedia_clientes").update({ asaas_subscription_id: null }).eq("id", cli.id);
      if (e2) throw new Error(e2.message);
      return resp({ ok: true, cancelada: true, removidas: ids.length });
    }
    if (body.acao === "usar_credito") {
      // Mês grátis por indicação: tira da fila a próxima cobrança em aberto e empurra a assinatura 1 mês. Gasta 1 crédito (meses_gratis).
      if (!sub) return resp({ erro: "Ative a cobrança automática deste cliente antes de usar o mês grátis." }, 422);
      const saldo = Number(cli.meses_gratis) || 0;
      if (saldo < 1) return resp({ erro: "Este cliente não tem mês grátis para usar." }, 422);
      const hojeStr = deps.hoje() as string;
      const todas = await asaas("GET", "/subscriptions/" + sub + "/payments?limit=100");
      const prox = (todas.data || []).filter((p: any) => p.status === "PENDING" && !p.deleted && String(p.dueDate) >= hojeStr).sort((a: any, b: any) => String(a.dueDate).localeCompare(String(b.dueDate)))[0];
      if (!prox) {
        const vistas = (todas.data || []).slice(0, 6).map((p: any) => String(p.dueDate) + " " + p.status).join("; ") || "nenhuma cobrança";
        return resp({ erro: "Não há cobrança futura em aberto para pular (no Asaas: " + vistas + "). Só dá para pular uma cobrança que ainda não foi paga." }, 422);
      }
      const { data: gasto } = await db.from("gedia_clientes").update({ meses_gratis: saldo - 1 }).eq("id", cli.id).eq("meses_gratis", saldo).select("id");
      if (!gasto || !gasto.length) return resp({ erro: "O saldo mudou. Atualize a tela e tente de novo." }, 409);
      const venc = String(prox.dueDate);
      try { await asaas("DELETE", "/payments/" + prox.id); }
      catch (e: any) { await db.from("gedia_clientes").update({ meses_gratis: saldo }).eq("id", cli.id); throw e; }   // nada mudou no Asaas: devolve o crédito
      const nova = somaMes(venc);
      try { await asaas("PUT", "/subscriptions/" + sub, { nextDueDate: nova, updatePendingPayments: false }); }
      catch (e: any) { return resp({ erro: "A cobrança de " + venc + " foi removida no Asaas, mas a próxima data não foi ajustada (" + (e && e.message ? e.message : e) + "). Confira em Cobranças > Assinaturas no Asaas." }, 502); }
      await db.from("gedia_cobrancas").delete().eq("gateway_id", prox.id);
      await db.from("gedia_cobrancas").insert({ cliente_id: cli.id, referencia: venc.slice(0, 7), valor: 0, vencimento: venc, pago_em: hojeStr, obs: "Mês grátis (indicação)" });
      return resp({ ok: true, pulada: venc, proxima: nova, saldo: saldo - 1 });
    }
    if (!sub) {
      const doc = digitos(cli.documento);
      if (doc.length !== 11 && doc.length !== 14) return resp({ erro: "Preencha o CPF ou CNPJ do cliente (11 ou 14 números) antes de ativar a cobrança." }, 422);
      if (!(Number(cli.mensalidade) > 0)) return resp({ erro: "Preencha o valor da mensalidade." }, 422);
      if (cli.status === "cancelado" || cli.status === "pausado") return resp({ erro: "Cliente cancelado ou pausado." }, 422);
      let cus = cli.asaas_customer_id as string | null;
      if (!cus) {
        const c = await asaas("POST", "/customers", { name: cli.nome, cpfCnpj: doc, email: cli.email || undefined, mobilePhone: digitos(cli.whatsapp) || undefined, externalReference: cli.slug || cli.id });
        cus = c.id;
        await db.from("gedia_clientes").update({ asaas_customer_id: cus }).eq("id", cli.id);
      }
      const hoje = deps.hoje() as string;
      const primeiro = cli.teste_ate && cli.teste_ate > hoje ? cli.teste_ate : hoje;   // 1ª cobrança vence no fim do teste grátis
      const s = await asaas("POST", "/subscriptions", { customer: cus, billingType: "UNDEFINED", value: Number(cli.mensalidade), nextDueDate: primeiro, cycle: "MONTHLY", description: "Mensalidade GEDia - " + cli.nome, externalReference: cli.id });
      sub = s.id; dia = Number(String(primeiro).slice(8, 10));
      await db.from("gedia_clientes").update({ asaas_subscription_id: sub, vencimento_dia: dia, forma_pgto: "Pix, boleto ou cartão (Asaas)" }).eq("id", cli.id);
    }
    // traz para o app as cobranças já geradas (com o link de pagamento)
    const lista = await asaas("GET", "/subscriptions/" + sub + "/payments");
    const PAGAS = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];
    const linhas = (lista.data || []).map((p: any) => {
      const l: any = { cliente_id: cli.id, referencia: String(p.dueDate).slice(0, 7), valor: p.value, vencimento: p.dueDate, link_pgto: p.invoiceUrl || null, gateway_id: p.id };
      if (PAGAS.indexOf(p.status) >= 0) l.pago_em = String(p.paymentDate || p.clientPaymentDate || deps.hoje()).slice(0, 10);   // já paga no Asaas: marca paga (também as pagas antes do webhook existir)
      return l;
    });
    // pagas e em aberto vão em lotes separados: assim uma baixa manual feita no app não é desfeita pela sincronização
    for (const lote of [linhas.filter((l: any) => l.pago_em), linhas.filter((l: any) => !l.pago_em)]) {
      if (lote.length) { const { error } = await db.from("gedia_cobrancas").upsert(lote, { onConflict: "gateway_id" }); if (error) throw new Error(error.message); }
    }
    return resp({ ok: true, assinatura: sub, vencimento_dia: dia, cobrancas: linhas.length, link: linhas.length ? linhas[0].link_pgto : null });
  } catch (e: any) {
    return resp({ erro: "Asaas: " + (e && e.message ? e.message : String(e)) }, 502);
  }
}

if (typeof (globalThis as any).Deno !== "undefined" && (globalThis as any).Deno.serve) {
  const D: any = (globalThis as any).Deno;
  D.serve((req: Request) => {
    const env: any = { ASAAS_API_KEY: D.env.get("ASAAS_API_KEY"), ASAAS_ENV: D.env.get("ASAAS_ENV"), ASAAS_WEBHOOK_TOKEN: D.env.get("ASAAS_WEBHOOK_TOKEN") };
    const url = D.env.get("SUPABASE_URL"), anon = D.env.get("SUPABASE_ANON_KEY"), svc = D.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const db = createClient(url, svc);
    const deps = {
      db, fetch: fetch,
      hoje: () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10),   // data de Brasília
      ehAdmin: async (auth: string) => { const uc = createClient(url, anon, { global: { headers: { Authorization: auth } } }); const { data } = await uc.rpc("eh_admin"); return data === true; }
    };
    return handle(req, env, deps);
  });
}
