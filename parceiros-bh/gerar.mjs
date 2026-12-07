// Gera o app de um parceiro do BH a partir do código do painel (servicos/): mesma base, só muda a configuração.
// Uso:  node parceiros-bh/gerar.mjs parceiros-bh/clientes/<slug>.json
// Saída: parceiros-bh/dist/<slug>/  (publique esta pasta; use o supabase.sql dentro dela no Supabase do parceiro)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origem = path.join(raiz, "servicos");
const arq = process.argv[2];
if (!arq) { console.error("Uso: node parceiros-bh/gerar.mjs parceiros-bh/clientes/<slug>.json"); process.exit(1); }
const c = JSON.parse(fs.readFileSync(arq, "utf8"));
const falta = [];
if (!/^[a-z0-9-]{3,40}$/.test(c.slug || "")) falta.push("slug (letras minúsculas, números e hífen)");
if (!c.empresa || !c.empresa.nome) falta.push("empresa.nome");
if (!c.supabase || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(c.supabase.url || "")) falta.push("supabase.url");
if (!c.supabase || !c.supabase.anonKey) falta.push("supabase.anonKey");
if (/service_role/i.test(JSON.stringify(c)) || /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(c.supabase && c.supabase.anonKey || "") && /"role"\s*:\s*"service_role"/.test(Buffer.from(String(c.supabase.anonKey).split(".")[1] || "", "base64").toString())) falta.push("a chave service_role NÃO pode ser usada (use a anon/publishable)");
if (c.nfse && c.nfse.emissao && !/^[a-z0-9-]{1,60}$/.test(c.nfse.funcao || "nfse-emitir")) falta.push("nfse.funcao (nome da Edge Function: letras minúsculas, números e hífen)");
if (falta.length) { console.error("Faltou/errado no arquivo do cliente:\n - " + falta.join("\n - ")); process.exit(1); }

// config.js base (do painel) + o que muda para o parceiro
const caixa = { window: {} }; vm.createContext(caixa);
vm.runInContext(fs.readFileSync(path.join(origem, "config.js"), "utf8"), caixa);
const cfg = JSON.parse(JSON.stringify(caixa.window.AGE_CONFIG));
Object.assign(cfg, {
  MODO: "parceiro-bh",
  SUPABASE_URL: c.supabase.url, SUPABASE_ANON_KEY: c.supabase.anonKey,
  ABAS_PERMITIDAS: c.abas && c.abas.length ? c.abas : ["hoje", "agenda", "servicos", "avisosbh", "executados", "rotas", "lojas", "ponto", "pagamentos", "compras", "faturamento", "caixaserv", "impostos", "veiculos", "relatorios", "propostas", "contratos", "precos", "calculadora", "socios", "ferramentas", "empresa", "docs", "equipe", "lixeira"],
  IDENTIDADE: c.identidade || { cnpj: "", nomes: [], palavras: [] },
  BANCO_PADRAO: c.banco || "",
  CHAMADOS_DESDE: c.chamadosDesde || "",
  NFSE_EMISSAO: c.nfse && c.nfse.emissao ? { funcao: c.nfse.funcao || "nfse-emitir" } : null,   // fase 2: emissão real pela Nuvem Fiscal (veja o README)
  BASE: null
});
cfg.EMPRESA = Object.assign({}, cfg.EMPRESA, c.empresa, { avaliacao: "", sitePintura: "", maps: "", facebook: "", instagram: "", telegram: "", fraseOrcamento: "" });

const destino = path.join(raiz, "parceiros-bh", "dist", c.slug);
fs.rmSync(destino, { recursive: true, force: true });
fs.mkdirSync(destino, { recursive: true });
// o que é só da AGE/GEDia não vai
const fora = /^(suporte(\.|-)|manifest-suporte|GEDIA-ASAAS|gedia-funcoes|LEIA-ME\.md$|config\.js$)/;
function copiar(de, para) {
  fs.mkdirSync(para, { recursive: true });
  for (const n of fs.readdirSync(de, { withFileTypes: true })) {
    if (fora.test(n.name)) continue;
    const a = path.join(de, n.name), b = path.join(para, n.name);
    if (n.isDirectory()) copiar(a, b); else fs.copyFileSync(a, b);
  }
}
copiar(origem, destino);
fs.writeFileSync(path.join(destino, "config.js"), "// Gerado por parceiros-bh/gerar.mjs — não edite à mão (gere de novo).\nwindow.AGE_CONFIG = " + JSON.stringify(cfg, null, 2) + ";\n");
// nome do app instalado no celular
for (const m of ["manifest.webmanifest", "manifest-funcionario.webmanifest"]) {
  const p = path.join(destino, m); if (!fs.existsSync(p)) continue;
  const j = JSON.parse(fs.readFileSync(p, "utf8")), nome = c.empresa.nome;
  j.name = m.startsWith("manifest-f") ? nome + " — Equipe" : nome + " — Painel";
  j.short_name = nome.slice(0, 12);
  fs.writeFileSync(p, JSON.stringify(j, null, 2));
}
// cache do app só deste parceiro
const sw = path.join(destino, "sw.js");
if (fs.existsSync(sw)) fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/age-servicos-v(\d+)/, "bh-" + c.slug + "-v$1"));
console.log("Pronto: " + path.relative(raiz, destino) + "\nPróximos passos: rode o supabase.sql no Supabase do parceiro e publique esta pasta (veja parceiros-bh/README.md).");
