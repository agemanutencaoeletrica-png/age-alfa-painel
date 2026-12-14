// Lembrete no Telegram: hora de atualizar os chamados do BH (08:00 e 14:00, horário de Brasília, de segunda a sábado).
// Roda pelo GitHub Actions (.github/workflows/lembrete-chamados.yml). Não lê o portal do BH (ele exige login): só avisa.
// Segredos: TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID (os mesmos dos outros lembretes).
const env = process.env;
const faltando = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"].filter((k) => !env[k]);
if (faltando.length) { console.error("Faltam os segredos do GitHub: " + faltando.join(", ")); process.exit(1); }
const API_TG = (env.TELEGRAM_API || "https://api.telegram.org").replace(/\/$/, "");
const hora = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
const turno = hora < 12 ? "manhã" : "tarde";
const texto = `🔄 AGE — atualização dos chamados do BH (${turno})\n\n` +
  "1) Abra o portal do BH e copie a lista dos chamados abertos.\n" +
  "2) No painel, cole em Serviços BH → Entrada de arquivos.\n" +
  "O app junta os chamados novos da mesma loja e passa para o funcionário que já atende a loja, para fazer tudo na mesma visita.";
const r = await fetch(`${API_TG}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: texto, disable_web_page_preview: true }),
});
const j = await r.json().catch(() => ({}));
if (!r.ok || !j.ok) { console.error("Telegram recusou: " + (j.description || r.status)); process.exit(1); }
console.log("Lembrete enviado (" + turno + ").");
