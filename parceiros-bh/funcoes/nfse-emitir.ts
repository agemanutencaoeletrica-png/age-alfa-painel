// Supabase Edge Function "nfse-emitir" — emissão REAL de NFS-e pela Nuvem Fiscal (fase 2 do app dos parceiros do BH).
// Fica no Supabase DO PRESTADOR. Só o dono/admin (tabela admins) pode chamar. As credenciais da Nuvem Fiscal ficam só aqui,
// como segredos (Supabase > Edge Functions > Secrets) — nunca no app:
//   NUVEMFISCAL_CLIENT_ID, NUVEMFISCAL_CLIENT_SECRET   credenciais da conta do prestador na Nuvem Fiscal
//   NUVEMFISCAL_ENV    "sandbox" (padrão, só testes) ou "producao" (API de produção)
//   NFSE_AMBIENTE      "homologacao" (padrão, nota de teste) ou "producao" (nota com valor fiscal). Só vale com NUVEMFISCAL_ENV=producao.
//   NFSE_CNPJ          CNPJ do prestador (só números). A função só emite por este CNPJ, venha o que vier do app.
//   NFSE_PROVEDOR      "padrao" (padrão: sistema da prefeitura) ou "nacional" (Sistema Nacional NFS-e)
// O certificado A1 e a senha da prefeitura só passam por aqui a caminho da Nuvem Fiscal: não são gravados no banco nem em log.
// O Supabase já fornece SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY para a função. Tabela: nfse.sql (nfse_emitidas).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CORS: any = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function resp(o: any, status = 200): Response { return new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
const digitos = (t: any): string => String(t || "").replace(/\D/g, "");
const texto = (t: any): string => String(t == null ? "" : t).trim();
const centavos = (v: any): number => Math.round(Number(v) * 100) / 100;

const URL_TOKEN = "https://auth.nuvemfiscal.com.br/oauth/token";
const ESPERA_MS = 120000;   // uma emissão "enviando" há menos tempo que isso pode ainda estar a caminho: não reenviar
let TOKEN: any = null;      // { chave, valor, ate } — reaproveitado enquanto a função fica "quente"

// o que o app pode ver de uma linha de nfse_emitidas (o pedido completo fica só no banco)
function publica(l: any): any {
  if (!l) return null;
  const { pedido: _p, ...resto } = l;
  return resto;
}

// Campos da resposta da Nuvem Fiscal (objeto Nfse) que guardamos
function camposDaNota(n: any): any {
  return {
    nf_id: n.id || null, status: n.status || "processando", numero: n.numero || null, codigo_verificacao: n.codigo_verificacao || null,
    link_url: n.link_url || null, data_emissao: n.data_emissao || null, mensagens: n.mensagens && n.mensagens.length ? n.mensagens : null,
    cancelamento: n.cancelamento || null
  };
}

// Valida o pedido do app e monta a DPS (padrão nacional, como a Nuvem Fiscal recebe em POST /nfse/dps). Devolve { erro } ou { dps, resumo }.
export function montarDps(b: any, cnpj: string, ambiente: string, provedor: string, agora: number): any {
  const ref = texto(b.referencia);
  if (!/^[A-Za-z0-9._-]{6,50}$/.test(ref)) return { erro: "Referência da nota inválida. Feche e abra a nota de novo." };
  const t = b.tomador || {}, s = b.servico || {}, v = b.valores || {};
  const doc = digitos(t.documento), nome = texto(t.nome);
  if (doc.length !== 11 && doc.length !== 14) return { erro: "CNPJ/CPF do cliente incompleto (11 ou 14 números)." };
  if (nome.length < 2 || nome.length > 150) return { erro: "Razão social / nome do cliente: de 2 a 150 letras." };
  const toma: any = doc.length === 14 ? { CNPJ: doc, xNome: nome } : { CPF: doc, xNome: nome };
  if (texto(t.im)) toma.IM = texto(t.im);
  if (texto(t.email)) { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto(t.email))) return { erro: "E-mail do cliente inválido." }; toma.email = texto(t.email); }
  const e = t.endereco;
  if (e && (texto(e.xLgr) || digitos(e.cep) || digitos(e.cMun))) {
    const cMun = digitos(e.cMun), cep = digitos(e.cep);
    if (cMun.length !== 7) return { erro: "Endereço do cliente: código IBGE do município com 7 números." };
    if (cep.length !== 8) return { erro: "Endereço do cliente: CEP com 8 números." };
    if (!texto(e.xLgr) || !texto(e.nro) || !texto(e.xBairro)) return { erro: "Endereço do cliente: preencha rua, número (ou S/N) e bairro." };
    toma.end = { endNac: { cMun, CEP: cep }, xLgr: texto(e.xLgr), nro: texto(e.nro), xBairro: texto(e.xBairro) };
    if (texto(e.xCpl)) toma.end.xCpl = texto(e.xCpl);
  }
  const cTribNac = digitos(s.codigo), desc = texto(s.descricao), cLoc = digitos(s.cLocPrestacao);
  if (cTribNac.length !== 6 && cTribNac.length !== 4) return { erro: "Código do serviço: 6 números (ex.: 31.01.01) ou 4 (ex.: 07.02), como a prefeitura pede." };
  if (!desc || desc.length > 2000) return { erro: "Descrição do serviço: obrigatória, até 2000 letras." };
  if (cLoc.length !== 7) return { erro: "Local da prestação: código IBGE do município com 7 números." };
  const cServ: any = { cTribNac, xDescServ: desc };
  if (texto(s.cTribMun)) cServ.cTribMun = texto(s.cTribMun);
  const vServ = centavos(v.vServ), pAliq = v.pAliq == null || v.pAliq === "" ? 0 : Number(v.pAliq);
  if (!(vServ > 0)) return { erro: "Informe o valor do serviço." };
  if (!(pAliq >= 0 && pAliq <= 5)) return { erro: "ISS (%) fora do permitido: de 0 a 5." };
  const retido = v.retido === true;
  if (retido && !(pAliq > 0)) return { erro: "ISS retido pelo cliente: informe o ISS (%) do município." };
  const tribMun: any = { tribISSQN: 1, tpRetISSQN: retido ? 2 : 1 };
  if (pAliq > 0) tribMun.pAliq = pAliq;
  const cInc = digitos(v.cLocIncid);
  if (cInc) { if (cInc.length !== 7) return { erro: "Município onde o ISS é devido: código IBGE com 7 números." }; tribMun.cLocIncid = cInc; }
  const dCompet = texto(b.competencia), hojeBr = new Date(agora - 3 * 3600 * 1000).toISOString();   // horário de Brasília
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dCompet) || isNaN(Date.parse(dCompet + "T12:00:00Z"))) return { erro: "Data de competência inválida." };
  if (dCompet > hojeBr.slice(0, 10)) return { erro: "A data de competência não pode ser futura." };
  const dps = {
    provedor, ambiente, referencia: ref,
    infDPS: {
      dhEmi: hojeBr.slice(0, 19) + "-03:00", verAplic: "bh-parceiros-1", dCompet,
      prest: { CNPJ: cnpj }, toma,
      serv: { locPrest: { cLocPrestacao: cLoc }, cServ },
      valores: { vServPrest: { vServ }, trib: { tribMun, totTrib: { indTotTrib: 0 } } }
    }
  };
  return { dps, resumo: { referencia: ref, ambiente, tomador_nome: nome, tomador_doc: doc, valor: vServ, iss_retido: retido, competencia: dCompet } };
}

export async function handle(req: Request, env: any, deps: any): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return resp({ erro: "Use POST." }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return resp({ erro: "Entre no app primeiro." }, 401);
  if (!(await deps.ehAdmin(auth))) return resp({ erro: "Sem permissão." }, 403);
  let body: any = {};
  try { body = await req.json(); } catch (_e) { return resp({ erro: "Pedido inválido." }, 400); }
  if (!body || typeof body !== "object") return resp({ erro: "Pedido inválido." }, 400);

  const producaoApi = env.NUVEMFISCAL_ENV === "producao";
  const base = producaoApi ? "https://api.nuvemfiscal.com.br" : "https://api.sandbox.nuvemfiscal.com.br";
  const ambiente = producaoApi && env.NFSE_AMBIENTE === "producao" ? "producao" : "homologacao";
  const provedor = env.NFSE_PROVEDOR === "nacional" ? "nacional" : "padrao";
  const cnpj = digitos(env.NFSE_CNPJ);
  const faltam = [!env.NUVEMFISCAL_CLIENT_ID && "NUVEMFISCAL_CLIENT_ID", !env.NUVEMFISCAL_CLIENT_SECRET && "NUVEMFISCAL_CLIENT_SECRET", cnpj.length !== 14 && "NFSE_CNPJ (14 números)"].filter(Boolean);
  if (faltam.length) return resp({ erro: "Falta cadastrar no Supabase (Edge Functions > Secrets): " + faltam.join(", ") + ".", faltam }, 500);
  const N = deps.notas, agora = (): number => deps.agora();
  const iso = (): string => new Date(agora()).toISOString();

  async function token(): Promise<string> {
    const chave = env.NUVEMFISCAL_CLIENT_ID + "|" + base;
    if (TOKEN && TOKEN.chave === chave && TOKEN.ate > agora() + 60000) return TOKEN.valor;
    const corpo = new URLSearchParams({ grant_type: "client_credentials", client_id: env.NUVEMFISCAL_CLIENT_ID, client_secret: env.NUVEMFISCAL_CLIENT_SECRET, scope: "empresa nfse" });
    const r = await deps.fetch(URL_TOKEN, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: corpo.toString() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) { const err: any = new Error("A Nuvem Fiscal recusou as credenciais (Client ID / Client Secret). Confira os segredos no Supabase."); err.status = r.status; err.definitivo = true; throw err; }
    TOKEN = { chave, valor: j.access_token, ate: agora() + (Number(j.expires_in) || 300) * 1000 };
    return TOKEN.valor;
  }
  // Chamada à API. Erro com .definitivo = a Nuvem Fiscal recusou o pedido (nada foi criado); sem ele, o desfecho é incerto (rede, 5xx).
  async function nf(metodo: string, caminho: string, corpo?: any, binario = false): Promise<any> {
    const tk = await token();
    let r: Response;
    try {
      r = await deps.fetch(base + caminho, { method: metodo, headers: { Authorization: "Bearer " + tk, Accept: binario ? "*/*" : "application/json", ...(corpo ? { "Content-Type": "application/json" } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
    } catch (e: any) { const err: any = new Error("Sem resposta da Nuvem Fiscal (" + (e && e.message ? e.message : e) + ")."); err.status = 0; throw err; }
    if (r.ok) return binario ? r.arrayBuffer() : r.json().catch(() => ({}));
    const j = await r.json().catch(() => ({}));
    const er = (j && j.error) || j || {};
    const partes = [er.message].concat((er.errors || []).map((x: any) => x && (x.message || x.descricao))).filter(Boolean);
    const err: any = new Error(partes.join(" | ") || ("Nuvem Fiscal respondeu " + r.status));
    err.status = r.status; err.definitivo = r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 408 && r.status !== 429;
    if (r.status === 401) TOKEN = null;
    throw err;
  }
  const ou404 = async (p: Promise<any>): Promise<any> => { try { return await p; } catch (e: any) { if (e && e.status === 404) return null; throw e; } };
  const falha = (e: any, status?: number): Response => resp({ erro: "Nuvem Fiscal: " + (e && e.message ? e.message : String(e)) }, status || (e && e.definitivo ? 422 : 502));

  // Atualiza a linha com o que a Nuvem Fiscal diz agora. Linha sem nf_id: procura a nota pela referência (envio de desfecho incerto).
  async function sincronizar(l: any): Promise<any> {
    let n: any = null;
    if (l.nf_id) n = await nf("GET", "/nfse/" + encodeURIComponent(l.nf_id));
    else {
      const lista = await nf("GET", "/nfse?cpf_cnpj=" + cnpj + "&ambiente=" + l.ambiente + "&referencia=" + encodeURIComponent(l.referencia) + "&$top=1");
      n = lista && lista.data && lista.data[0] || null;
      if (!n) return l;
    }
    return await N.atualizar(l.id, { ...camposDaNota(n), atualizado_em: iso() });
  }

  try {
    const acao = texto(body.acao);

    if (acao === "status") {
      const emp = await ou404(nf("GET", "/empresas/" + cnpj));
      const cert = emp ? await ou404(nf("GET", "/empresas/" + cnpj + "/certificado")) : null;
      const cfg = emp ? await ou404(nf("GET", "/empresas/" + cnpj + "/nfse")) : null;
      const ibge = emp && emp.endereco && emp.endereco.codigo_municipio || "";
      let cidade: any = null;
      if (ibge) { try { cidade = await nf("GET", "/nfse/cidades/" + encodeURIComponent(ibge)); } catch (e: any) { cidade = { erro: e && e.message ? e.message : String(e) }; } }
      return resp({
        ok: true, api: producaoApi ? "producao" : "sandbox", ambiente, provedor, cnpj,
        empresa: emp ? { nome_razao_social: emp.nome_razao_social, nome_fantasia: emp.nome_fantasia || "", inscricao_municipal: emp.inscricao_municipal || "", email: emp.email || "", fone: emp.fone || "", endereco: emp.endereco || {} } : null,
        certificado: cert ? { validade: cert.not_valid_after || null, nome: cert.nome_razao_social || cert.subject_name || "" } : null,
        config: cfg ? { regTrib: cfg.regTrib || {}, rps: cfg.rps || {}, ambiente: cfg.ambiente || "", incentivo_fiscal: cfg.incentivo_fiscal === true } : null,
        cidade
      });
    }

    if (acao === "empresa") {
      const e = body.empresa || {}, en = e.endereco || {}, c = body.nfse || {};
      const dados: any = {
        cpf_cnpj: cnpj, nome_razao_social: texto(e.nome_razao_social), email: texto(e.email),
        endereco: { logradouro: texto(en.logradouro), numero: texto(en.numero), bairro: texto(en.bairro), codigo_municipio: digitos(en.codigo_municipio), uf: texto(en.uf).toUpperCase(), cep: digitos(en.cep) }
      };
      if (texto(e.nome_fantasia)) dados.nome_fantasia = texto(e.nome_fantasia);
      if (texto(e.inscricao_municipal)) dados.inscricao_municipal = texto(e.inscricao_municipal);
      if (digitos(e.fone)) dados.fone = digitos(e.fone);
      if (texto(en.complemento)) dados.endereco.complemento = texto(en.complemento);
      if (texto(en.cidade)) dados.endereco.cidade = texto(en.cidade);
      const d = dados.endereco;
      if (!dados.nome_razao_social) return resp({ erro: "Preencha a razão social." }, 422);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) return resp({ erro: "Preencha um e-mail válido da empresa." }, 422);
      if (!d.logradouro || !d.numero || !d.bairro) return resp({ erro: "Endereço da empresa: preencha rua, número e bairro." }, 422);
      if (d.codigo_municipio.length !== 7) return resp({ erro: "Endereço da empresa: código IBGE do município com 7 números." }, 422);
      if (!/^[A-Z]{2}$/.test(d.uf)) return resp({ erro: "Endereço da empresa: UF com 2 letras." }, 422);
      if (d.cep.length !== 8) return resp({ erro: "Endereço da empresa: CEP com 8 números." }, 422);
      const op = Number(c.opSimpNac);
      if (![1, 2, 3].includes(op)) return resp({ erro: "Escolha a situação no Simples Nacional." }, 422);
      const serie = texto(c.serie);
      if (!serie) return resp({ erro: "Informe a série do RPS (consulte a prefeitura ou o contador)." }, 422);
      const existe = await ou404(nf("GET", "/empresas/" + cnpj));
      if (existe) await nf("PUT", "/empresas/" + cnpj, dados); else await nf("POST", "/empresas", dados);
      // numeração do RPS: depois de cadastrada, quem controla é a Nuvem Fiscal. Só troca se o app mandar um número; senão mantém o atual.
      const atual = await ou404(nf("GET", "/empresas/" + cnpj + "/nfse"));
      const inteiro = (x: any, padrao: number): number => { const n = Number(x); return x !== "" && x != null && Number.isInteger(n) && n >= 1 ? n : padrao; };
      const cfg: any = {
        regTrib: { opSimpNac: op, regEspTrib: [1, 2, 3, 4, 5, 6].includes(Number(c.regEspTrib)) ? Number(c.regEspTrib) : 0 },
        rps: { lote: inteiro(c.lote, atual && atual.rps && atual.rps.lote || 1), serie, numero: inteiro(c.numero, atual && atual.rps && atual.rps.numero || 1) },
        incentivo_fiscal: c.incentivo_fiscal === true, ambiente
      };
      if (op === 3) cfg.regTrib.regApTribSN = [1, 2, 3].includes(Number(c.regApTribSN)) ? Number(c.regApTribSN) : 1;
      const p = c.prefeitura || {};
      if (texto(p.login) || texto(p.senha) || texto(p.token)) {
        cfg.prefeitura = {};
        if (texto(p.login)) cfg.prefeitura.login = texto(p.login);
        if (texto(p.senha)) cfg.prefeitura.senha = String(p.senha);
        if (texto(p.token)) cfg.prefeitura.token = texto(p.token);
      }
      await nf("PUT", "/empresas/" + cnpj + "/nfse", cfg);
      return resp({ ok: true, criada: !existe, rps: cfg.rps, ambiente });
    }

    if (acao === "certificado") {
      const pfx = String(body.certificado || "").replace(/\s+/g, ""), senha = String(body.senha || "");
      if (!pfx || pfx.length > 200000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(pfx)) return resp({ erro: "Arquivo do certificado inválido (use o .pfx ou .p12 do A1)." }, 422);
      if (!senha) return resp({ erro: "Informe a senha do certificado." }, 422);
      const c = await nf("PUT", "/empresas/" + cnpj + "/certificado", { certificado: pfx, password: senha });
      return resp({ ok: true, validade: c && c.not_valid_after || null, nome: c && (c.nome_razao_social || c.subject_name) || "" });
    }

    if (acao === "emitir") {
      const m = montarDps(body, cnpj, ambiente, provedor, agora());
      if (m.erro) return resp({ erro: m.erro }, 422);
      await token();   // credenciais erradas aparecem antes de registrar a tentativa
      let linha = await N.porRef(m.resumo.referencia), nova = false;
      if (!linha) {
        const c = await N.criar({ ...m.resumo, status: "enviando", pedido: m.dps, criado_em: iso(), atualizado_em: iso() });
        if (c.conflito) linha = await N.porRef(m.resumo.referencia); else { linha = c.linha; nova = true; }
        if (!linha) return resp({ erro: "Não consegui registrar a nota. Tente de novo." }, 500);
      }
      if (!nova) {
        // mesma referência = mesma nota: nunca emite duas vezes
        if (linha.nf_id) return resp({ ok: true, repetida: true, nota: publica(await sincronizar(linha)) });
        if (linha.status === "enviando") {
          if (agora() - Date.parse(linha.atualizado_em) < ESPERA_MS) return resp({ erro: "Esta nota ainda está sendo enviada. Aguarde 2 minutos e toque em Consultar.", aguarde: true }, 409);
          const achada = await sincronizar(linha);   // o envio anterior pode ter chegado: procura pela referência
          if (achada.nf_id) return resp({ ok: true, repetida: true, nota: publica(achada) });
        }
        const pega = await N.tomar(linha.id, linha.atualizado_em, { ...m.resumo, status: "enviando", mensagens: null, pedido: m.dps, atualizado_em: iso() });
        if (!pega) return resp({ erro: "Esta nota já está sendo enviada em outra tela. Aguarde e toque em Consultar.", aguarde: true }, 409);
        linha = pega;
      }
      let n: any;
      try { n = await nf("POST", "/nfse/dps", m.dps); }
      catch (e: any) {
        if (e && e.definitivo) { await N.atualizar(linha.id, { status: "falhou", mensagens: [{ descricao: e.message }], atualizado_em: iso() }); return falha(e, 422); }
        return resp({ erro: "Nuvem Fiscal: " + (e && e.message ? e.message : String(e)) + " Não sei se a nota chegou: aguarde 2 minutos e toque em Consultar antes de tentar de novo.", incerto: true, id: linha.id }, 502);
      }
      const salva = await N.atualizar(linha.id, { ...camposDaNota(n), atualizado_em: iso() });
      return resp({ ok: true, nota: publica(salva) });
    }

    if (acao === "consultar" || acao === "pdf" || acao === "cancelar") {
      const linha = await N.porId(texto(body.id));
      if (!linha) return resp({ erro: "Nota não encontrada." }, 404);
      if (acao === "consultar") return resp({ ok: true, nota: publica(await sincronizar(linha)) });
      if (!linha.nf_id) return resp({ erro: "Esta nota ainda não foi aceita pela Nuvem Fiscal. Toque em Consultar." }, 422);
      if (acao === "pdf") {
        const pdf = await nf("GET", "/nfse/" + encodeURIComponent(linha.nf_id) + "/pdf", undefined, true);
        return new Response(pdf, { status: 200, headers: { ...CORS, "Content-Type": "application/octet-stream" } });
      }
      const pedido: any = {};
      if (texto(body.codigo)) pedido.codigo = texto(body.codigo);
      if (texto(body.motivo)) pedido.motivo = texto(body.motivo);
      await nf("POST", "/nfse/" + encodeURIComponent(linha.nf_id) + "/cancelamento", pedido);
      return resp({ ok: true, nota: publica(await sincronizar(linha)) });
    }

    return resp({ erro: "Ação desconhecida." }, 400);
  } catch (e: any) {
    return falha(e);
  }
}

if (typeof (globalThis as any).Deno !== "undefined" && (globalThis as any).Deno.serve) {
  const D: any = (globalThis as any).Deno;
  D.serve((req: Request) => {
    const env: any = {};
    for (const k of ["NUVEMFISCAL_CLIENT_ID", "NUVEMFISCAL_CLIENT_SECRET", "NUVEMFISCAL_ENV", "NFSE_AMBIENTE", "NFSE_CNPJ", "NFSE_PROVEDOR"]) env[k] = D.env.get(k);
    const url = D.env.get("SUPABASE_URL"), anon = D.env.get("SUPABASE_ANON_KEY"), svc = D.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const db = createClient(url, svc);
    const T = () => db.from("nfse_emitidas");
    const um = async (q: any): Promise<any> => { const { data, error } = await q; if (error) throw new Error("Banco: " + error.message); return data; };
    const notas = {
      porRef: (ref: string) => um(T().select("*").eq("referencia", ref).maybeSingle()),
      porId: (id: string) => /^[0-9a-f-]{36}$/i.test(id) ? um(T().select("*").eq("id", id).maybeSingle()) : Promise.resolve(null),
      criar: async (linha: any) => {
        const { data, error } = await T().insert(linha).select().single();
        if (error) { if (error.code === "23505") return { conflito: true }; throw new Error("Banco: " + error.message); }
        return { linha: data };
      },
      atualizar: (id: string, campos: any) => um(T().update(campos).eq("id", id).select().single()),
      // só troca se ninguém mexeu na linha desde que foi lida (evita dois envios da mesma nota ao mesmo tempo)
      tomar: (id: string, atualizadoEm: string, campos: any) => um(T().update(campos).eq("id", id).eq("atualizado_em", atualizadoEm).is("nf_id", null).select().maybeSingle())
    };
    const deps = {
      notas, fetch: fetch, agora: () => Date.now(),
      ehAdmin: async (auth: string) => { const uc = createClient(url, anon, { global: { headers: { Authorization: auth } } }); const { data } = await uc.rpc("eh_admin"); return data === true; }
    };
    return handle(req, env, deps);
  });
}
