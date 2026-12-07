// Testes da função nfse-emitir com a Nuvem Fiscal e o banco simulados (não toca em nada real).
// Uso (Node 22.18 ou mais novo):  node --test parceiros-bh/funcoes/nfse-emitir.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// a função importa o cliente do Supabase pela internet (Deno); para testar no Node, tira essa linha (só é usada dentro do Deno.serve)
const aqui = path.dirname(fileURLToPath(import.meta.url));
const fonte = fs.readFileSync(path.join(aqui, "nfse-emitir.ts"), "utf8").replace(/^import \{ createClient \}.*$/m, "");
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nfse-")), "nfse-emitir.ts");
fs.writeFileSync(tmp, fonte);
const { handle, montarDps } = await import(pathToFileURL(tmp).href);

const CNPJ = "11222333000181";
const ENV = { NUVEMFISCAL_CLIENT_ID: "id", NUVEMFISCAL_CLIENT_SECRET: "segredo", NUVEMFISCAL_ENV: "producao", NFSE_AMBIENTE: "producao", NFSE_CNPJ: CNPJ };
const HOJE = Date.parse("2026-12-07T15:00:00Z");

function pedido(extra) {
  return Object.assign({
    acao: "emitir", referencia: "orc-0012-abc123", competencia: "2026-12-07",
    tomador: { documento: "04.641.376/0001-36", nome: "SUPERMERCADOS BH COMERCIO DE ALIMENTOS S/A", endereco: { cMun: "3118601", cep: "32010-000", xLgr: "Av. Teste", nro: "100", xBairro: "Centro" } },
    servico: { codigo: "31.01.01", descricao: "Serviços de manutenção elétrica conforme orçamento nº 0012", cLocPrestacao: "3106200" },
    valores: { vServ: 1500.456, pAliq: 5, retido: true, cLocIncid: "3106200" }
  }, extra || {});
}

// banco e Nuvem Fiscal de mentira
function mundo(op) {
  op = op || {};
  const linhas = [], chamadas = [];
  let relogio = HOJE, seq = 0;
  const notas = {
    porRef: async (r) => linhas.find((l) => l.referencia === r) || null,
    porId: async (id) => linhas.find((l) => l.id === id) || null,
    criar: async (l) => { if (linhas.some((x) => x.referencia === l.referencia)) return { conflito: true }; const n = { id: "linha-" + (++seq), nf_id: null, ...l }; linhas.push(n); return { linha: n }; },
    atualizar: async (id, c) => Object.assign(linhas.find((l) => l.id === id), c),
    tomar: async (id, em, c) => { const l = linhas.find((x) => x.id === id && x.atualizado_em === em && !x.nf_id); return l ? Object.assign(l, c) : null; }
  };
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
  const fetchFalso = async (url, init) => {
    const u = String(url), metodo = init.method;
    chamadas.push({ metodo, u, corpo: init.body, headers: init.headers });
    if (u === "https://auth.nuvemfiscal.com.br/oauth/token") return op.tokenRuim ? json({ error: "invalid_client" }, 401) : json({ access_token: "tok", expires_in: 3600 });
    const resposta = op.api && op.api(metodo, u.replace(/^https:\/\/api(\.sandbox)?\.nuvemfiscal\.com\.br/, ""), init);
    if (resposta) return resposta;
    return json({ error: { message: "não simulado: " + metodo + " " + u } }, 500);
  };
  const deps = { notas, fetch: fetchFalso, agora: () => relogio, ehAdmin: async () => op.naoAdmin ? false : true };
  const chamar = (corpo, env) => handle(new Request("https://x/functions/v1/nfse-emitir", { method: "POST", headers: { Authorization: "Bearer usuario", "Content-Type": "application/json" }, body: JSON.stringify(corpo) }), env || ENV, deps);
  return { linhas, chamadas, chamar, json, passar: (ms) => { relogio += ms; }, posts: () => chamadas.filter((c) => c.metodo === "POST" && /\/nfse\/dps$/.test(c.u)) };
}

test("monta a DPS no formato da Nuvem Fiscal", () => {
  const m = montarDps(pedido(), CNPJ, "producao", "padrao", HOJE);
  assert.equal(m.erro, undefined);
  assert.deepEqual(m.dps, {
    provedor: "padrao", ambiente: "producao", referencia: "orc-0012-abc123",
    infDPS: {
      dhEmi: "2026-12-07T12:00:00-03:00", verAplic: "bh-parceiros-1", dCompet: "2026-12-07",
      prest: { CNPJ },
      toma: { CNPJ: "04641376000136", xNome: "SUPERMERCADOS BH COMERCIO DE ALIMENTOS S/A", end: { endNac: { cMun: "3118601", CEP: "32010000" }, xLgr: "Av. Teste", nro: "100", xBairro: "Centro" } },
      serv: { locPrest: { cLocPrestacao: "3106200" }, cServ: { cTribNac: "310101", xDescServ: "Serviços de manutenção elétrica conforme orçamento nº 0012" } },
      valores: { vServPrest: { vServ: 1500.46 }, trib: { tribMun: { tribISSQN: 1, tpRetISSQN: 2, pAliq: 5, cLocIncid: "3106200" }, totTrib: { indTotTrib: 0 } } }
    }
  });
  assert.deepEqual(m.resumo, { referencia: "orc-0012-abc123", ambiente: "producao", tomador_nome: "SUPERMERCADOS BH COMERCIO DE ALIMENTOS S/A", tomador_doc: "04641376000136", valor: 1500.46, iss_retido: true, competencia: "2026-12-07" });
});

test("cliente pessoa física, sem endereço e sem retenção", () => {
  const m = montarDps(pedido({ tomador: { documento: "529.982.247-25", nome: "Maria" }, valores: { vServ: 200, pAliq: "", retido: false } }), CNPJ, "homologacao", "nacional", HOJE);
  assert.deepEqual(m.dps.infDPS.toma, { CPF: "52998224725", xNome: "Maria" });
  assert.deepEqual(m.dps.infDPS.valores.trib.tribMun, { tribISSQN: 1, tpRetISSQN: 1 });
  assert.equal(m.dps.provedor, "nacional");
});

test("recusa dados errados antes de enviar", () => {
  const erro = (x) => montarDps(pedido(x), CNPJ, "producao", "padrao", HOJE).erro;
  assert.match(erro({ referencia: "a b" }), /Referência/);
  assert.match(erro({ tomador: { documento: "123", nome: "X Y" } }), /CNPJ\/CPF/);
  assert.match(erro({ servico: { codigo: "31.01", descricao: "x", cLocPrestacao: "310620" } }), /Local da prestação/);
  assert.match(erro({ servico: { codigo: "3", descricao: "x", cLocPrestacao: "3106200" } }), /Código do serviço/);
  assert.match(erro({ valores: { vServ: 0, pAliq: 5 } }), /valor/);
  assert.match(erro({ valores: { vServ: 10, pAliq: 6 } }), /ISS/);
  assert.match(erro({ valores: { vServ: 10, pAliq: 0, retido: true } }), /retido/);
  assert.match(erro({ competencia: "2026-12-08" }), /futura/);
  assert.match(erro({ competencia: "2026-13-40" }), /inválida/);
  assert.match(erro({ tomador: { documento: "04641376000136", nome: "BH", endereco: { cMun: "3118601", cep: "32010000", xLgr: "Rua", nro: "", xBairro: "Centro" } } }), /rua, número/);
});

test("só o admin chama; sem login não passa", async () => {
  const w = mundo({ naoAdmin: true });
  assert.equal((await w.chamar(pedido())).status, 403);
  const semLogin = await handle(new Request("https://x", { method: "POST", body: "{}" }), ENV, {});
  assert.equal(semLogin.status, 401);
  assert.equal(w.chamadas.length, 0);
});

test("sem os segredos, avisa o que falta e não chama a Nuvem Fiscal", async () => {
  const w = mundo();
  const r = await w.chamar(pedido(), { NUVEMFISCAL_CLIENT_ID: "id" });
  assert.equal(r.status, 500);
  assert.deepEqual((await r.json()).faltam, ["NUVEMFISCAL_CLIENT_SECRET", "NFSE_CNPJ (14 números)"]);
  assert.equal(w.chamadas.length, 0);
});

test("emite, grava a nota e não devolve o pedido completo ao app", async () => {
  const w = mundo({ api: (m, p) => m === "POST" && p === "/nfse/dps" ? w.json({ id: "nfs_1", status: "autorizada", numero: "55", codigo_verificacao: "ABCD", link_url: "https://prefeitura/nota/55", ambiente: "producao" }) : null });
  const r = await w.chamar(pedido());
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.nota.status, "autorizada"); assert.equal(j.nota.numero, "55"); assert.equal(j.nota.nf_id, "nfs_1");
  assert.equal(j.nota.pedido, undefined);
  assert.equal(w.linhas.length, 1); assert.equal(w.linhas[0].pedido.infDPS.prest.CNPJ, CNPJ);
  const post = w.posts()[0];
  assert.equal(post.u, "https://api.nuvemfiscal.com.br/nfse/dps");
  assert.equal(post.headers.Authorization, "Bearer tok");
  assert.equal(JSON.parse(post.corpo).ambiente, "producao");
  const tk = w.chamadas[0];
  assert.equal(tk.headers["Content-Type"], "application/x-www-form-urlencoded");
  assert.equal(tk.corpo, "grant_type=client_credentials&client_id=id&client_secret=segredo&scope=empresa+nfse");
});

test("fora da API de produção, usa o sandbox e só homologação", async () => {
  const w = mundo({ api: (m, p) => m === "POST" && p === "/nfse/dps" ? w.json({ id: "nfs_h", status: "processando" }) : null });
  const r = await w.chamar(pedido(), { ...ENV, NUVEMFISCAL_ENV: "sandbox" });
  assert.equal((await r.json()).nota.ambiente, "homologacao");
  assert.equal(w.posts()[0].u, "https://api.sandbox.nuvemfiscal.com.br/nfse/dps");
  assert.equal(JSON.parse(w.posts()[0].corpo).ambiente, "homologacao");
});

test("mesma referência não emite duas vezes", async () => {
  const w = mundo({ api: (m, p) => m === "POST" && p === "/nfse/dps" ? w.json({ id: "nfs_1", status: "processando" }) : m === "GET" && p === "/nfse/nfs_1" ? w.json({ id: "nfs_1", status: "autorizada", numero: "56" }) : null });
  await w.chamar(pedido());
  const r = await w.chamar(pedido());
  const j = await r.json();
  assert.equal(j.repetida, true); assert.equal(j.nota.numero, "56");
  assert.equal(w.posts().length, 1); assert.equal(w.linhas.length, 1);
});

test("recusa definitiva: marca falhou e deixa corrigir e reenviar com a mesma referência", async () => {
  let vez = 0;
  const w = mundo({ api: (m, p) => m === "POST" && p === "/nfse/dps" ? (++vez === 1 ? w.json({ error: { code: "ValidationFailed", message: "Dados inválidos", errors: [{ message: "cTribNac não aceito" }] } }, 400) : w.json({ id: "nfs_2", status: "autorizada", numero: "57" })) : null });
  const r1 = await w.chamar(pedido());
  assert.equal(r1.status, 422);
  assert.equal((await r1.json()).erro, "Nuvem Fiscal: Dados inválidos | cTribNac não aceito");
  assert.equal(w.linhas[0].status, "falhou");
  const r2 = await w.chamar(pedido());
  assert.equal((await r2.json()).nota.numero, "57");
  assert.equal(w.posts().length, 2); assert.equal(w.linhas.length, 1);
});

test("desfecho incerto: não reenvia na hora; depois procura pela referência antes de emitir de novo", async () => {
  let existeLa = false;
  const w = mundo({ api: (m, p) => {
    if (m === "POST" && p === "/nfse/dps") { existeLa = true; return w.json({ error: { message: "Bad gateway" } }, 502); }   // chegou, mas a resposta se perdeu
    if (m === "GET" && p.startsWith("/nfse?")) return w.json({ data: existeLa ? [{ id: "nfs_3", status: "autorizada", numero: "58" }] : [] });
    return null;
  } });
  const r1 = await w.chamar(pedido());
  assert.equal(r1.status, 502); assert.equal((await r1.json()).incerto, true);
  assert.equal(w.linhas[0].status, "enviando");
  const r2 = await w.chamar(pedido());
  assert.equal(r2.status, 409);
  w.passar(121000);
  const r3 = await w.chamar(pedido());
  const j3 = await r3.json();
  assert.equal(j3.repetida, true); assert.equal(j3.nota.numero, "58");
  assert.equal(w.posts().length, 1);
  const busca = w.chamadas.find((c) => c.metodo === "GET" && c.u.includes("/nfse?"));
  assert.equal(busca.u, "https://api.nuvemfiscal.com.br/nfse?cpf_cnpj=" + CNPJ + "&ambiente=producao&referencia=orc-0012-abc123&$top=1");
});

test("desfecho incerto e a nota não existe lá: aí sim reenvia", async () => {
  let vez = 0;
  const w = mundo({ api: (m, p) => {
    if (m === "POST" && p === "/nfse/dps") return ++vez === 1 ? w.json({}, 503) : w.json({ id: "nfs_4", status: "autorizada", numero: "59" });
    if (m === "GET" && p.startsWith("/nfse?")) return w.json({ data: [] });
    return null;
  } });
  await w.chamar(pedido());
  w.passar(121000);
  const j = await (await w.chamar(pedido())).json();
  assert.equal(j.nota.numero, "59"); assert.equal(w.posts().length, 2); assert.equal(w.linhas.length, 1);
});

test("credenciais erradas: nada é registrado nem enviado", async () => {
  const w = mundo({ tokenRuim: true });
  const r = await w.chamar(pedido(), { ...ENV, NUVEMFISCAL_CLIENT_ID: "outro" });
  assert.equal(r.status, 422);
  assert.match((await r.json()).erro, /recusou as credenciais/);
  assert.equal(w.linhas.length, 0); assert.equal(w.posts().length, 0);
});

test("consultar, PDF e cancelar", async () => {
  let cancelada = false;
  const w = mundo({ api: (m, p, init) => {
    if (m === "POST" && p === "/nfse/dps") return w.json({ id: "nfs_5", status: "processando" });
    if (m === "GET" && p === "/nfse/nfs_5") return w.json(cancelada ? { id: "nfs_5", status: "cancelada", numero: "60", cancelamento: { status: "concluido" } } : { id: "nfs_5", status: "autorizada", numero: "60" });
    if (m === "GET" && p === "/nfse/nfs_5/pdf") return new Response(new Uint8Array([37, 80, 68, 70]), { status: 200, headers: { "Content-Type": "application/pdf" } });
    if (m === "POST" && p === "/nfse/nfs_5/cancelamento") { cancelada = true; assert.deepEqual(JSON.parse(init.body), { motivo: "Erro no valor" }); return w.json({ status: "pendente" }); }
    return null;
  } });
  const id = (await (await w.chamar(pedido())).json()).nota.id;
  assert.equal((await (await w.chamar({ acao: "consultar", id })).json()).nota.status, "autorizada");
  const pdf = await w.chamar({ acao: "pdf", id });
  assert.equal(pdf.headers.get("Content-Type"), "application/octet-stream");
  assert.deepEqual([...new Uint8Array(await pdf.arrayBuffer())], [37, 80, 68, 70]);
  assert.equal((await (await w.chamar({ acao: "cancelar", id, motivo: "Erro no valor" })).json()).nota.status, "cancelada");
  assert.equal((await w.chamar({ acao: "consultar", id: "nao-existe" })).status, 404);
});

test("status: mostra o que falta configurar, sem devolver senha da prefeitura", async () => {
  const w = mundo({ api: (m, p) => {
    if (p === "/empresas/" + CNPJ) return w.json({ cpf_cnpj: CNPJ, nome_razao_social: "Prestador Ltda", email: "a@b.co", endereco: { codigo_municipio: "3106200" } });
    if (p === "/empresas/" + CNPJ + "/certificado") return w.json({ error: { message: "não encontrado" } }, 404);
    if (p === "/empresas/" + CNPJ + "/nfse") return w.json({ rps: { lote: 3, serie: "1", numero: 41 }, ambiente: "producao", prefeitura: { login: "x", senha: "segredo" } });
    if (p === "/nfse/cidades/3106200") return w.json({ codigo_ibge: "3106200", municipio: "Belo Horizonte", provedor: "X", credenciais: ["certificado"] });
    return null;
  } });
  const txt = await (await w.chamar({ acao: "status" })).text(), j = JSON.parse(txt);
  assert.equal(j.empresa.nome_razao_social, "Prestador Ltda"); assert.equal(j.certificado, null);
  assert.deepEqual(j.config.rps, { lote: 3, serie: "1", numero: 41 }); assert.equal(j.cidade.municipio, "Belo Horizonte");
  assert.equal(/segredo/.test(txt), false);
});

test("empresa: cadastra (ou atualiza) e mantém a numeração do RPS que já existe", async () => {
  const feitas = [];
  const w = mundo({ api: (m, p, init) => {
    if (m === "GET" && p === "/empresas/" + CNPJ) return w.json({ cpf_cnpj: CNPJ });
    if (m === "GET" && p === "/empresas/" + CNPJ + "/nfse") return w.json({ rps: { lote: 7, serie: "1", numero: 120 } });
    if (m === "PUT") { feitas.push([p, JSON.parse(init.body)]); return w.json({}); }
    return null;
  } });
  const empresa = { nome_razao_social: "Prestador Ltda", email: "a@b.co", inscricao_municipal: "123", endereco: { logradouro: "Rua A", numero: "1", bairro: "Centro", codigo_municipio: "3106200", uf: "mg", cep: "30130-000" } };
  const r = await w.chamar({ acao: "empresa", empresa, nfse: { opSimpNac: 3, serie: "1", numero: "", lote: "" } });
  assert.equal(r.status, 200);
  assert.equal(feitas[0][0], "/empresas/" + CNPJ); assert.equal(feitas[0][1].cpf_cnpj, CNPJ); assert.equal(feitas[0][1].endereco.uf, "MG"); assert.equal(feitas[0][1].endereco.cep, "30130000");
  assert.deepEqual(feitas[1], ["/empresas/" + CNPJ + "/nfse", { regTrib: { opSimpNac: 3, regEspTrib: 0, regApTribSN: 1 }, rps: { lote: 7, serie: "1", numero: 120 }, incentivo_fiscal: false, ambiente: "producao" }]);
  assert.equal((await w.chamar({ acao: "empresa", empresa: { ...empresa, email: "x" }, nfse: { opSimpNac: 3, serie: "1" } })).status, 422);
});

test("certificado: repassa o arquivo e a senha, e recusa arquivo inválido", async () => {
  let recebido = null;
  const w = mundo({ api: (m, p, init) => m === "PUT" && p === "/empresas/" + CNPJ + "/certificado" ? (recebido = JSON.parse(init.body), w.json({ not_valid_after: "2027-08-01T00:00:00Z", nome_razao_social: "Prestador Ltda" })) : null });
  const j = await (await w.chamar({ acao: "certificado", certificado: "QUJD\nREVG", senha: "1234" })).json();
  assert.deepEqual(recebido, { certificado: "QUJDREVG", password: "1234" });
  assert.equal(j.validade, "2027-08-01T00:00:00Z");
  assert.equal((await w.chamar({ acao: "certificado", certificado: "não é base64!", senha: "1" })).status, 422);
  assert.equal((await w.chamar({ acao: "certificado", certificado: "QUJD", senha: "" })).status, 422);
  assert.equal(w.linhas.length, 0);
});
