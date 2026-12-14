// Aviso das contas de casa no Telegram: o que está ATRASADO, vence HOJE e vence nos próximos dias (cada conta tem o seu "avisar X dias antes").
// Roda todo dia pelo GitHub Actions (.github/workflows/contas-casa.yml). Manda UMA mensagem e marca as contas como avisadas:
// o aviso "vence em breve" e o "vence hoje" saem uma vez; o de atraso se repete a cada 3 dias até a conta ser paga.
// Segredos (GitHub > Settings > Secrets and variables > Actions): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, LEMBRETE_CHAVE. Opcional: TELEGRAM_CHAT_ID_CASA = chat só da casa (separado dos avisos da firma); sem ele usa o TELEGRAM_CHAT_ID.
import { readFileSync } from "node:fs";

const env = process.env;
const faltando = ["TELEGRAM_BOT_TOKEN", "LEMBRETE_CHAVE"].concat(env.TELEGRAM_CHAT_ID_CASA ? [] : ["TELEGRAM_CHAT_ID"]).filter((k) => !env[k]);
if (faltando.length) { console.error("Faltam os segredos do GitHub: " + faltando.join(", ") + ". Veja servicos/LEIA-ME.md (Lembrete no Telegram)."); process.exit(1); }
const cfg = (() => { try { return readFileSync(new URL("../servicos/config.js", import.meta.url), "utf8"); } catch { return ""; } })();
const pega = (nome) => (cfg.match(new RegExp(nome + '\\s*:\\s*"([^"]+)"')) || [])[1];
const URL_SB = (env.SUPABASE_URL || pega("SUPABASE_URL") || "").replace(/\/$/, "");
const KEY_SB = env.SUPABASE_ANON_KEY || pega("SUPABASE_ANON_KEY");
const API_TG = (env.TELEGRAM_API || "https://api.telegram.org").replace(/\/$/, "");
if (!URL_SB || !KEY_SB) { console.error("Não achei a URL e a chave pública do Supabase em servicos/config.js."); process.exit(1); }

const reais = (v) => "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const data = (iso) => String(iso).split("-").reverse().join("/");
async function rpc(nome, corpo) {
  const r = await fetch(`${URL_SB}/rest/v1/rpc/${nome}`, { method: "POST", headers: { apikey: KEY_SB, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const txt = await r.text();
  if (!r.ok) throw new Error(`${nome}: ${r.status} ${txt.slice(0, 200)}`);
  return txt ? JSON.parse(txt) : null;
}
const PESSOA = { eu: "", elaine: " [Elaine]", casa: " [Comum]" };
// quando vence / quando venceu / dias de atraso
const quando = (i) => i.dias < 0 ? `venceu em ${data(i.vencimento)} — ${-i.dias} dia${i.dias === -1 ? "" : "s"} de atraso` : i.dias === 0 ? `vence HOJE (${data(i.vencimento)})` : `vence em ${data(i.vencimento)}${i.dias === 1 ? " (amanhã)" : ` (em ${i.dias} dias)`}`;
const linha = (i) => `• ${i.nome}${PESSOA[i.pessoa] || ""}${i.parcela_total ? ` (${i.parcela_n}/${i.parcela_total})` : ""} — ${reais(i.valor)} — ${quando(i)}`;
export function montarMensagem(itens) {
  const g = (t) => itens.filter((i) => i.tipo === t), soma = (l) => l.reduce((s, i) => s + Number(i.valor), 0);
  const blocos = [];
  if (g("atraso").length) blocos.push(`⚠️ ATRASADAS (${reais(soma(g("atraso")))})\n${g("atraso").map(linha).join("\n")}`);
  if (g("hoje").length) blocos.push(`🔴 VENCEM HOJE (${reais(soma(g("hoje")))})\n${g("hoje").map(linha).join("\n")}`);
  if (g("antes").length) blocos.push(`⏰ VENCEM EM BREVE (${reais(soma(g("antes")))})\n${g("antes").map(linha).join("\n")}`);
  const rot = { eu: "Minhas", elaine: "Elaine", casa: "Contas comuns" }, por = Object.keys(rot).map((k) => [rot[k], soma(itens.filter((i) => (i.pessoa || "eu") === k))]).filter((x) => x[1] > 0);
  const totais = por.length > 1 ? `\n\nPor pessoa: ${por.map((x) => `${x[0]} ${reais(x[1])}`).join(" · ")}` : "";
  return `🏠 AGE — contas de casa\n\n${blocos.join("\n\n")}${totais}\n\nDepois de pagar, marque como paga no painel (Contas de casa; as comuns em Contas comuns).`;
}
async function principal() {
  const itens = await rpc("lembretes_contas", { p_chave: env.LEMBRETE_CHAVE });
  if (!itens.length) { console.log("Nenhuma conta para avisar hoje: nenhuma mensagem enviada."); return; }
  const texto = montarMensagem(itens);
  for (let ini = 0; ini < texto.length || ini === 0; ini += 3800) {
    const resp = await fetch(`${API_TG}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID_CASA || env.TELEGRAM_CHAT_ID, text: texto.slice(ini, ini + 3800), disable_web_page_preview: true }) });
    const corpo = await resp.json().catch(() => ({}));
    if (!resp.ok || !corpo.ok) { console.error("O Telegram recusou a mensagem: " + (corpo.description || resp.status) + ". Confira o token do bot e o chat id (e se você já mandou /start para o bot)."); process.exit(1); }   // não marca: tenta de novo amanhã
  }
  const ids = (t) => itens.filter((i) => i.tipo === t).map((i) => i.id);
  await rpc("contas_avisadas", { p_chave: env.LEMBRETE_CHAVE, p_antes: ids("antes"), p_hoje: ids("hoje"), p_atraso: ids("atraso") });
  console.log(`Aviso enviado: ${itens.length} conta(s).`);
}
principal().catch((e) => { console.error("Não consegui avisar: " + e.message); process.exit(1); });
