// Gera o APP DOMÉSTICO de uma família a partir do código do painel (servicos/): só as abas da casa, nomes da família, Supabase próprio.
// Uso:  node casa-app/gerar.mjs casa-app/clientes/<slug>.json
// Saída: casa-app/dist/<slug>/  (publique esta pasta; rode o supabase.sql e depois o contas-comuns.sql, que vêm dentro dela, no Supabase da família)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origem = path.join(raiz, "servicos");
const arq = process.argv[2];
if (!arq) { console.error("Uso: node casa-app/gerar.mjs casa-app/clientes/<slug>.json"); process.exit(1); }
const c = JSON.parse(fs.readFileSync(arq, "utf8"));
const falta = [];
if (!/^[a-z0-9-]{3,40}$/.test(c.slug || "")) falta.push("slug (letras minúsculas, números e hífen)");
if (!c.nome) falta.push("nome (ex.: Casa Silva)");
if (!c.pessoa1 || !c.pessoa2) falta.push("pessoa1 e pessoa2 (nomes das duas pessoas da casa)");
if (!c.supabase || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(c.supabase.url || "")) falta.push("supabase.url");
if (!c.supabase || !c.supabase.anonKey) falta.push("supabase.anonKey");
if (/service_role/i.test(JSON.stringify(c))) falta.push("a chave service_role NUNCA vai neste arquivo (use só a anon/publishable)");
if (falta.length) { console.error("Faltou/errado no arquivo da família:\n - " + falta.join("\n - ")); process.exit(1); }

const caixa = { window: {} }; vm.createContext(caixa);
vm.runInContext(fs.readFileSync(path.join(origem, "config.js"), "utf8"), caixa);
const cfg = JSON.parse(JSON.stringify(caixa.window.AGE_CONFIG));
Object.assign(cfg, {
  MODO: "parceiro-bh",   // mesmo modo dos parceiros: só as abas liberadas, sem suporte GEDia, nome próprio no topo
  SUPABASE_URL: c.supabase.url, SUPABASE_ANON_KEY: c.supabase.anonKey,
  ABAS_PERMITIDAS: c.abas && c.abas.length ? c.abas : ["casa", "listacompras", "receitas", "lembretes", "orccasa", "agenda", "manutcasa", "metascasa", "docscasa", "lixeira"],
  IDENTIDADE: { cnpj: "", nomes: [], palavras: [] },
  VAPID_PUBLIC_KEY: c.vapidPublicKey || "",
  BANCO_PADRAO: "", CHAMADOS_DESDE: "", BASE: null
});
cfg.EMPRESA = Object.assign({}, cfg.EMPRESA, { nome: c.nome, documento: "", inscricoes: "", telefone: "", email: "", endereco: "", cidade: "", avaliacao: "", sitePintura: "", maps: "", facebook: "", instagram: "", telegram: "", fraseOrcamento: "" });

const destino = path.join(raiz, "casa-app", "dist", c.slug);
fs.rmSync(destino, { recursive: true, force: true });
fs.mkdirSync(destino, { recursive: true });
// só da AGE/GEDia/parceiros: não vai para a casa
const fora = /^(suporte(\.|-)|manifest-suporte|GEDIA-ASAAS|gedia-funcoes|LEIA-ME\.md$|config\.js$|videos$|apresentacao\.html$|funcionario(\.|-)|meus-pagamentos|minhas-contas-iniciais\.sql$|numero-|km-combustivel|agenda-funcionario|agenda-iniciar|cnh-obs|reserva\.sql$)/;
function copiar(de, para) {
  fs.mkdirSync(para, { recursive: true });
  for (const n of fs.readdirSync(de, { withFileTypes: true })) {
    if (fora.test(n.name)) continue;
    const a = path.join(de, n.name), b = path.join(para, n.name);
    if (n.isDirectory()) copiar(a, b); else fs.copyFileSync(a, b);
  }
}
copiar(origem, destino);
fs.writeFileSync(path.join(destino, "config.js"), "// Gerado por casa-app/gerar.mjs — não edite à mão (gere de novo).\nwindow.AGE_CONFIG = " + JSON.stringify(cfg, null, 2) + ";\n");
// nomes das duas pessoas no lugar de Antônio/Elaine ("Minhas" = contas da pessoa 1)
for (const f of ["contas-casa.js", "contas-comuns.js"]) {
  const p = path.join(destino, f); if (!fs.existsSync(p)) continue;
  fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/Antônio/g, c.pessoa1).replace(/Elaine/g, c.pessoa2).replace(/\bMinhas\b/g, c.pessoa1));
}
for (const m of ["manifest.webmanifest"]) {
  const p = path.join(destino, m); if (!fs.existsSync(p)) continue;
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  j.name = c.nome; j.short_name = c.nome.slice(0, 12);
  fs.writeFileSync(p, JSON.stringify(j, null, 2));
}
const sw = path.join(destino, "sw.js");
if (fs.existsSync(sw)) fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/age-servicos-v(\d+)/, "casa-" + c.slug + "-v$1"));
console.log("Pronto: " + path.relative(raiz, destino) + "\nPróximos passos: no Supabase da família rode o supabase.sql e depois o contas-comuns.sql (SQL Editor) e publique esta pasta (veja casa-app/README.md).");
