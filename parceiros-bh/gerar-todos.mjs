// Gera o app de TODOS os parceiros do BH de uma vez, a partir de uma lista só (parceiros.json).
// Uso:  node parceiros-bh/gerar-todos.mjs [parceiros-bh/parceiros.json]
// Cada item da lista tem os mesmos campos do modelo.json (slug, empresa, identidade, banco, supabase.url, supabase.anonKey, abas...).
// Quem ainda não mandou a URL e a chave do Supabase fica de fora e aparece na lista "faltam dados": rode de novo quando chegarem.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const arq = process.argv[2] || path.join(aqui, "parceiros.json");
if (!fs.existsSync(arq)) {
  console.error("Não achei " + arq + ".\nCopie parceiros-bh/parceiros.exemplo.json para parceiros-bh/parceiros.json e preencha um item por prestador.");
  process.exit(1);
}
let lista;
try { lista = JSON.parse(fs.readFileSync(arq, "utf8")); } catch (e) { console.error("O arquivo não é um JSON válido: " + e.message); process.exit(1); }
if (!Array.isArray(lista)) { console.error("O arquivo precisa ser uma lista [ { ... }, { ... } ]."); process.exit(1); }

const slugs = new Set(), prontos = [], faltam = [], erros = [];
lista.forEach((p, i) => {
  const nome = (p && p.empresa && p.empresa.nome) || "item " + (i + 1);
  const url = p && p.supabase && p.supabase.url, chave = p && p.supabase && p.supabase.anonKey;
  if (!p || !p.slug) { erros.push(nome + ": sem slug"); return; }
  if (slugs.has(p.slug)) { erros.push(nome + ": slug repetido (" + p.slug + ")"); return; }
  slugs.add(p.slug);
  if (!url || !chave) { faltam.push(nome + " (" + p.slug + "): falta a URL e/ou a chave pública do Supabase"); return; }
  prontos.push(p);
});

const gerados = [];
for (const p of prontos) {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "parceiro-")), p.slug + ".json");
  fs.writeFileSync(tmp, JSON.stringify(p, null, 2));
  const r = spawnSync(process.execPath, [path.join(aqui, "gerar.mjs"), tmp], { encoding: "utf8" });
  fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
  if (r.status === 0) gerados.push(p.slug);
  else erros.push((p.empresa && p.empresa.nome || p.slug) + ": " + String(r.stderr || r.stdout).trim().split("\n").join(" | "));
}

console.log("\n=== Resultado ===");
console.log("Gerados (" + gerados.length + "): " + (gerados.join(", ") || "nenhum") + (gerados.length ? "\n  → pastas em parceiros-bh/dist/<slug>/ (publique cada uma e rode o SQL no Supabase de cada parceiro)" : ""));
if (faltam.length) console.log("\nFaltam dados (" + faltam.length + "):\n - " + faltam.join("\n - "));
if (erros.length) console.log("\nErros (" + erros.length + "):\n - " + erros.join("\n - "));
process.exit(erros.length ? 1 : 0);
