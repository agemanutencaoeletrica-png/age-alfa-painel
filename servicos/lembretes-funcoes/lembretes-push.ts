// Supabase Edge Function "lembretes-push" — manda o aviso do lembrete (remédio, escola…) para o celular MESMO COM O APP FECHADO (Web Push).
// Chamada a cada minuto pelo agendador (servicos/lembretes-push-agendar.sql). Verify JWT: DESLIGADO (ela se protege com o CRON_SECRET).
// Segredos (Supabase > Edge Functions > Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (gerados em servicos/gerar-chaves-push.html), CRON_SECRET (invente uma frase longa),
// opcional VAPID_CONTATO (ex.: mailto:voce@exemplo.com) e TZ_APP (padrão America/Sao_Paulo). O Supabase já fornece SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.
// Lê os lembretes de app_config "lembretes_casa" e os aparelhos de push_inscricoes. Avisa no horário e repete até 3 vezes (a cada 5 min) se ninguém respondeu no app.

const JANELA_MIN = 120;       // igual a lembretes.js
const MAX_AVISOS = 3, ENTRE_AVISOS_MIN = 5;

const p2 = (n: number): string => (n < 10 ? "0" : "") + n;
function igual(a: string, b: string): boolean { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function minutos(h: string): number { const m = /^(\d{1,2}):(\d{2})$/.exec(h || ""); return m ? (+m[1]) * 60 + (+m[2]) : -1; }

// data/hora local do cliente (padrão Brasília)
export function agoraLocal(ms: number, tz: string): { iso: string; dow: number; min: number } {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
  const o: any = {}; f.formatToParts(new Date(ms)).forEach((p) => { o[p.type] = p.value; });
  const dows: any = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { iso: o.year + "-" + o.month + "-" + o.day, dow: dows[o.weekday], min: (+o.hour) * 60 + (+o.minute) };
}

// o que deve ser avisado agora (função pura, testada)
export function devidos(itens: any[], hist: any[], enviados: any, ms: number, tz: string): any[] {
  const a = agoraLocal(ms, tz), out: any[] = [];
  (itens || []).forEach((it) => {
    if (!it || !it.ativo || (it.dias || []).indexOf(a.dow) < 0 || (it.ate && it.ate < a.iso)) return;
    const h = minutos(it.hora); if (h < 0 || a.min < h || a.min > h + JANELA_MIN) return;
    const key = it.id + "@" + a.iso + "T" + it.hora;
    if ((hist || []).some((x) => x.ocor === key && (x.acao === "feito" || x.acao === "ignorado"))) return;
    const ja: number[] = (enviados && enviados[key]) || [];
    if (ja.length >= MAX_AVISOS) return;
    if (ja.length && ms - ja[ja.length - 1] < ENTRE_AVISOS_MIN * 60000 - 5000) return;
    // adiado no app ("daqui 10 min"): respeita o último adiamento
    const adiado = (hist || []).filter((x) => x.ocor === key && x.acao === "adiado").map((x) => Date.parse(x.em)).sort().pop();
    if (adiado && ms < adiado + 10 * 60000) return;
    out.push({ key, it });
  });
  return out;
}

export function texto(it: any): { titulo: string; corpo: string } {
  const pre = it.tipo === "remedio" ? "💊 Hora do remédio" : it.tipo === "escola" ? "🎒 Hora da escola" : it.tipo === "consulta" ? "🩺 Consulta" : "⏰ Lembrete";
  return { titulo: pre + ": " + it.titulo, corpo: it.hora + (it.para ? " · " + it.para : "") + (it.obs ? " · " + it.obs : "") + " — toque para abrir e confirmar" };
}

export async function handle(req: Request, env: any, deps: any): Promise<Response> {
  const J = (o: any, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return J({ erro: "Use POST." }, 405);
  const tok = req.headers.get("x-cron-secret") || "";
  if (!env.CRON_SECRET || !tok || !igual(tok, env.CRON_SECRET)) return J({ erro: "Sem permissão." }, 401);
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return J({ erro: "Faltam VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY nos segredos." }, 500);
  const tz = env.TZ_APP || "America/Sao_Paulo", ms = deps.agora();
  const { data: cfg } = await deps.db.from("app_config").select("valor").eq("chave", "lembretes_casa").maybeSingle();
  const itens = (cfg && cfg.valor && cfg.valor.itens) || [], hist = (cfg && cfg.valor && cfg.valor.hist) || [];
  const { data: lg } = await deps.db.from("app_config").select("valor").eq("chave", "lembretes_push").maybeSingle();
  const enviados: any = (lg && lg.valor && lg.valor.enviados) || {};
  const lista = devidos(itens, hist, enviados, ms, tz);
  if (!lista.length) return J({ ok: true, avisos: 0 });
  const { data: subs } = await deps.db.from("push_inscricoes").select("endpoint,p256dh,auth");
  let enviadosAgora = 0, mortos: string[] = [];
  for (const d of lista) {
    const t = texto(d.it), payload = JSON.stringify({ titulo: t.titulo, corpo: t.corpo, tag: d.key });
    for (const s of subs || []) {
      try { await deps.enviar({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload); enviadosAgora++; }
      catch (e: any) { if (e && (e.statusCode === 404 || e.statusCode === 410)) mortos.push(s.endpoint); }
    }
    (enviados[d.key] = enviados[d.key] || []).push(ms);
  }
  // limpa o registro de avisos com mais de 3 dias
  Object.keys(enviados).forEach((k) => { const u = enviados[k][enviados[k].length - 1]; if (ms - u > 3 * 86400000) delete enviados[k]; });
  await deps.db.from("app_config").upsert({ chave: "lembretes_push", valor: { enviados }, atualizado_em: new Date(ms).toISOString() }, { onConflict: "chave" });
  for (const ep of mortos) await deps.db.from("push_inscricoes").delete().eq("endpoint", ep);
  return J({ ok: true, avisos: lista.length, aparelhos: (subs || []).length, enviados: enviadosAgora, removidos: mortos.length });
}

if (typeof (globalThis as any).Deno !== "undefined" && (globalThis as any).Deno.serve) {
  const D: any = (globalThis as any).Deno;
  D.serve(async (req: Request) => {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.45.4");
    const webpush: any = (await import("npm:web-push@3.6.7")).default;
    const env: any = { CRON_SECRET: D.env.get("CRON_SECRET"), VAPID_PUBLIC_KEY: D.env.get("VAPID_PUBLIC_KEY"), VAPID_PRIVATE_KEY: D.env.get("VAPID_PRIVATE_KEY"), VAPID_CONTATO: D.env.get("VAPID_CONTATO"), TZ_APP: D.env.get("TZ_APP") };
    if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) webpush.setVapidDetails(env.VAPID_CONTATO || "mailto:aviso@example.com", env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
    const db = createClient(D.env.get("SUPABASE_URL"), D.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    return handle(req, env, { db, agora: () => Date.now(), enviar: (sub: any, payload: string) => webpush.sendNotification(sub, payload, { TTL: 3600, urgency: "high" }) });
  });
}
