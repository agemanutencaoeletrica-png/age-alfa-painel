// Alerta de manutenção do carro no Telegram (óleo/filtros chegando ou vencidos; combustível na reserva ou 1/4).
// Roda pelo GitHub Actions (.github/workflows/lembrete-manutencao.yml), 2x ao dia. Pergunta ao banco (função lembretes_manutencao,
// servicos/manutencao-telegram.sql), manda UMA mensagem e marca os avisos como enviados (cada aviso sai uma vez).
// Segredos: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, LEMBRETE_CHAVE (os mesmos dos impostos). URL/chave pública vêm de servicos/config.js.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const env = process.env;
const faltando = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "LEMBRETE_CHAVE"].filter((k) => !env[k]);
if (faltando.length) { console.error("Faltam os segredos do GitHub: " + faltando.join(", ") + "."); process.exit(1); }
const cfg = (() => { try { return readFileSync(new URL("../servicos/config.js", import.meta.url), "utf8"); } catch { return ""; } })();
const pega = (nome) => (cfg.match(new RegExp(nome + '\\s*:\\s*"([^"]+)"')) || [])[1];
const URL_SB = (env.SUPABASE_URL || pega("SUPABASE_URL") || "").replace(/\/$/, "");
const KEY_SB = env.SUPABASE_ANON_KEY || pega("SUPABASE_ANON_KEY");
const API_TG = (env.TELEGRAM_API || "https://api.telegram.org").replace(/\/$/, "");
if (!URL_SB || !KEY_SB) { console.error("Não achei a URL e a chave pública do Supabase em servicos/config.js."); process.exit(1); }

const nk = (n) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 0 });
async function rpc(nome, corpo) {
  const r = await fetch(`${URL_SB}/rest/v1/rpc/${nome}`, { method: "POST", headers: { apikey: KEY_SB, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const txt = await r.text();
  if (!r.ok) throw new Error(`${nome}: ${r.status} ${txt.slice(0, 200)}`);
  return txt ? JSON.parse(txt) : null;
}
const NOMES_LUZ = { oleo: "pressão do óleo", temperatura: "temperatura do motor", freio: "freio", bateria: "bateria/alternador", direcao: "direção", pneu: "pneu vazio/pressão baixa", motor: "injeção/motor", abs: "ABS", airbag: "airbag", outra: "outra luz" };
const GRAVES = ["oleo", "temperatura", "freio", "bateria", "direcao"];
const carro = (i) => `${i.modelo || "Carro"} (${i.placa})`;

export function montarMensagem(itens) {
  const venc = itens.filter((i) => i.tipo === "manut" && i.faixa === "vencida");
  const perto = itens.filter((i) => i.tipo === "manut" && i.faixa === "perto");
  const comb = itens.filter((i) => i.tipo === "comb");
  const luz = itens.filter((i) => i.tipo === "luz");
  const oco = itens.filter((i) => i.tipo === "ocorrencia");
  const p = ["🔧 AGE — carro"];
  venc.forEach((i) => p.push(`⚠️ ${carro(i)}: ${i.nome} VENCIDA há ${nk(-i.resta)} km (era ${nk(i.prox)} km; carro com ${nk(i.km)} km)`));
  perto.forEach((i) => p.push(`🔔 ${carro(i)}: ${i.nome} — faltam ${nk(i.resta)} km (troca em ${nk(i.prox)} km; carro com ${nk(i.km)} km)`));
  comb.forEach((i) => p.push(i.combustivel === "reserva"
    ? `🚨 URGENTE — ${carro(i)}: combustível na RESERVA. Abastecer agora (último registro do funcionário)`
    : `⛽ ${carro(i)}: combustível com 1/4 de tanque — abastecer em breve (último registro do funcionário)`));
  luz.forEach((i) => { const nomes = (i.luzes || []).map((k) => NOMES_LUZ[k] || k); const grave = (i.luzes || []).some((k) => GRAVES.includes(k)); p.push(`${grave ? "🚨 LUZ GRAVE" : "🚦 Luz de alerta"} — ${carro(i)}: ${nomes.join(", ")} (marcado pelo funcionário no painel do carro, ${nk(i.km)} km)`); });
  oco.forEach((i) => { const quando = i.em ? new Date(i.em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""; p.push(`${i.ocorrencia === "batida" ? "💥 BATIDA" : i.ocorrencia === "mecanico" ? "🛠 PROBLEMA MECÂNICO" : "⚠️ OCORRÊNCIA"} — ${carro(i)}${i.func ? ", " + i.func : ""}${quando ? ", " + quando : ""}${i.km ? ", " + nk(i.km) + " km" : ""}\n${i.descricao}\nPode dirigir: ${{ sim: "sim", cuidado: "com cuidado", nao: "NÃO" }[i.pode_dirigir] || i.pode_dirigir}. Ver fotos e dar baixa em 🚗 Veículos no painel.`); });
  if (itens.some((i) => i.tipo !== "ocorrencia")) p.push("Depois de trocar, atualize em 🚗 Veículos → Manutenção no painel.");
  return p.join("\n\n");
}

async function principal() {
  const itens = await rpc("lembretes_manutencao", { p_chave: env.LEMBRETE_CHAVE });
  if (!itens.length) { console.log("Nada novo para avisar: nenhuma mensagem enviada."); return; }
  const resp = await fetch(`${API_TG}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: montarMensagem(itens), disable_web_page_preview: true }),
  });
  const corpo = await resp.json().catch(() => ({}));
  if (!resp.ok || !corpo.ok) { console.error("O Telegram recusou a mensagem: " + (corpo.description || resp.status)); process.exit(1); }
  await rpc("lembrete_manutencao_marcar", { p_chave: env.LEMBRETE_CHAVE, p_chaves: itens.map((i) => i.chave) });
  console.log(`Aviso enviado: ${itens.length} item(ns).`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal().catch((e) => { console.error("Não consegui avisar: " + e.message); process.exit(1); });
