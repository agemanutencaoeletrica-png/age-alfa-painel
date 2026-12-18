// Lembrete no Telegram: hora de atualizar os chamados do BH (08:00 e 14:00, horário de Brasília, de segunda a sábado).
// Roda pelo GitHub Actions (.github/workflows/lembrete-chamados.yml). Não lê o portal do BH (ele exige login): só avisa.
// Segredos: TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID (os mesmos dos outros lembretes). Com LEMBRETE_CHAVE (e o SQL servicos/chamados-sem-funcionario-telegram.sql)
// a mensagem também lista os chamados abertos SEM funcionário; sem isso ou se falhar, vai só o lembrete.
import { readFileSync } from "node:fs";
const env = process.env;
const faltando = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"].filter((k) => !env[k]);
if (faltando.length) { console.error("Faltam os segredos do GitHub: " + faltando.join(", ")); process.exit(1); }
const API_TG = (env.TELEGRAM_API || "https://api.telegram.org").replace(/\/$/, "");
const hora = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
const turno = hora < 12 ? "manhã" : "tarde";
const cfg = (() => { try { return readFileSync(new URL("../servicos/config.js", import.meta.url), "utf8"); } catch { return ""; } })();
const pega = (nome) => (cfg.match(new RegExp(nome + '\\s*:\\s*"([^"]+)"')) || [])[1];
const URL_SB = (env.SUPABASE_URL || pega("SUPABASE_URL") || "").replace(/\/$/, ""), KEY_SB = env.SUPABASE_ANON_KEY || pega("SUPABASE_ANON_KEY");
const din = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function blocoSemFuncionario(l) {
  if (!Array.isArray(l) || !l.length) return "";
  const ap = l.filter((x) => x.aprovado);
  let t = `\n\n👷 ${l.length} chamado${l.length > 1 ? "s" : ""} SEM FUNCIONÁRIO: ` + l.slice(0, 20).map((x) => x.chamado).join(", ") + (l.length > 20 ? ` e mais ${l.length - 20}` : "") + ".";
  if (ap.length) t += "\nJá aprovados (executar): " + ap.map((x) => x.chamado + (x.valor ? " (" + din(x.valor) + ")" : "")).join(", ") + ".";
  return t + "\nNo painel: Hoje → faixa 👷 → escolha o funcionário.";
}
async function semFuncionario() {
  if (!env.LEMBRETE_CHAVE || !URL_SB || !KEY_SB) return "";
  try {
    const r = await fetch(`${URL_SB}/rest/v1/rpc/lembrete_sem_funcionario`, { method: "POST", headers: { apikey: KEY_SB, "Content-Type": "application/json" }, body: JSON.stringify({ p_chave: env.LEMBRETE_CHAVE }) });
    if (!r.ok) { console.error("Lista sem funcionário indisponível (" + r.status + "): rode o SQL chamados-sem-funcionario-telegram.sql."); return ""; }
    return blocoSemFuncionario(await r.json());
  } catch (e) { console.error("Lista sem funcionário falhou: " + e.message); return ""; }
}
const texto = `🔄 AGE — atualização dos chamados do BH (${turno})\n\n` +
  "1) Abra o portal do BH e copie a lista dos chamados abertos.\n" +
  "2) No painel, cole em Serviços BH → Entrada de arquivos.\n" +
  "O app junta os chamados novos da mesma loja e passa para o funcionário que já atende a loja, para fazer tudo na mesma visita." + await semFuncionario();
const r = await fetch(`${API_TG}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: texto, disable_web_page_preview: true }),
});
const j = await r.json().catch(() => ({}));
if (!r.ok || !j.ok) { console.error("Telegram recusou: " + (j.description || r.status)); process.exit(1); }
console.log("Lembrete enviado (" + turno + ").");
