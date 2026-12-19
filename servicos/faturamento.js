// Painel do dono — 💼 NOTAS E RESULTADO: notas fiscais de serviço emitidas aos clientes (a receber / recebido) e o
// resultado de cada obra/cliente: quanto entrou (notas) menos o que saiu em material, mão de obra e despesas avulsas.
// A obra/cliente é a mesma das Compras ("Para onde foi") e dos Pagamentos ("Obra / cliente"): uma obra do app ou um nome (ex.: DEVA).
// Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null;
  var filtro = { aba: "notas", periodo: "ano", busca: "", sit: "" };

  function dinheiro(v) { return A.dinheiro(Number(v) || 0); }
  function num2(v) { return v || v === 0 ? Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ""; }   // 17.100,00
  function semAcento(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function norm(t) { return semAcento(t).replace(/\(.*?\)/g, " ").replace(/[^a-z0-9]+/g, " ").replace(/\b(ltda|me|epp|eireli|sa|s a)\b/g, " ").replace(/\s+/g, " ").trim(); }
  function dig(t) { return String(t || "").replace(/\D/g, ""); }
  function fmtCnpj(t) { var d = dig(t); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4") : String(t || ""); }

  // ---------------- valores da nota: bruto, impostos e o que ficou ----------------
  // retenções que o tomador desconta na nota (ele paga ao governo) e o imposto que a AGE paga (DAS / Simples Nacional)
  var RET = [["iss", "ISS retido"], ["inss", "INSS"], ["ir", "IR"], ["pis", "PIS"], ["cofins", "COFINS"], ["csll", "CSLL"], ["outras", "Outras retenções"]];
  var CHAVE_ALIQ = "age_aliq_imposto";
  // ---------- 🏛 Simples Nacional: DAS estimado de cada nota ----------
  // Tabelas das faixas do Simples (alíquota nominal, parcela a deduzir e quanto da alíquota é ISS) para serviços. É uma ESTIMATIVA: o valor oficial sai do PGDAS-D.
  var CHAVE_SN = "age_simples_v1", LIM_SN = [180000, 360000, 720000, 1800000, 3600000, 4800000];
  var TAB_SN = {
    III: { aliq: [6, 11.2, 13.5, 16, 21, 33], ded: [0, 9360, 17640, 35640, 125640, 648000], iss: [33.5, 32, 32.5, 32.5, 33.5, 0] },
    IV: { aliq: [4.5, 9, 10.2, 14, 22, 33], ded: [0, 8100, 12420, 39780, 183780, 828000], iss: [44.5, 40, 40, 40, 39, 0] },
    V: { aliq: [15.5, 18, 19.5, 20.5, 23, 30.5], ded: [0, 4500, 9900, 17100, 62100, 540000], iss: null }
  };
  // começa com os dados do PGDAS-D de 10/2026 da AGE (Anexo III, RBT12 R$ 314.350,00); o RBT12 muda todo mês: atualize em ⚙ Simples
  var SN_INICIAL = { anexo: "III", rbt12: 314350 };
  function cfgSN() { try { var bruto = localStorage.getItem(CHAVE_SN), o = (bruto === null ? SN_INICIAL : JSON.parse(bruto || "{}")) || {}; return { anexo: TAB_SN[o.anexo] ? o.anexo : "", rbt12: Number(o.rbt12) || 0 }; } catch (e) { return { anexo: "", rbt12: 0 }; } }
  function salvarSN(o) { try { localStorage.setItem(CHAVE_SN, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } }
  // alíquota efetiva do DAS, faixa e a parte do ISS (null quando a tabela não separa)
  function aliqSN(c) {
    c = c || cfgSN();
    if (!c.anexo || !(c.rbt12 > 0)) return null;
    var t = TAB_SN[c.anexo], f = LIM_SN.findIndex(function (l) { return c.rbt12 <= l; });
    if (f < 0) return { fora: true };
    var ef = (c.rbt12 * t.aliq[f] / 100 - t.ded[f]) / c.rbt12 * 100;
    return { anexo: c.anexo, faixa: f + 1, nominal: t.aliq[f], efetiva: Math.round(ef * 10000) / 10000, issParte: t.iss ? t.iss[f] : null };
  }
  // DAS estimado de uma nota: sobre o bruto; com ISS retido pelo cliente, tira a parte do ISS do DAS (o contador faz isso no PGDAS-D)
  function dasEstimado(bruto, issRetido) {
    var a = aliqSN(); if (!a || a.fora || !(bruto > 0)) return null;
    var pct = a.efetiva, sem = false;
    if (issRetido > 0 && a.issParte != null) { pct = a.efetiva * (1 - a.issParte / 100); sem = true; }
    return { pct: Math.round(pct * 10000) / 10000, valor: Math.round(bruto * pct) / 100, semIss: sem, info: a, issNaoSeparado: issRetido > 0 && a.issParte == null };
  }
  function aliqGuardada() { try { return localStorage.getItem(CHAVE_ALIQ) || ""; } catch (e) { return ""; } }
  // valor (coluna) = líquido recebido; notas antigas sem bruto: bruto = líquido
  // "ISS 2,7%" / "ISS + INSS": o que foi retido na nota
  function descRet(n) {
    var r = n.retencoes || {}, b = Number(n.valor_bruto) || 0;
    return RET.filter(function (x) { return Number(r[x[0]]) > 0; }).map(function (x) { var nm = x[1].replace(" retido", "").replace("Outras retenções", "outras"); return nm + (b ? " " + pct(Number(r[x[0]]) / b * 100) : ""); }).join(" + ");
  }
  function contas(n) {
    var r = n.retencoes || {}, ret = RET.reduce(function (t, x) { return t + (Number(r[x[0]]) || 0); }, 0);
    var liq = Number(n.valor) || 0, bruto = Number(n.valor_bruto) || liq + ret, emp = Number(n.imposto_empresa) || 0;
    return { bruto: bruto, ret: ret, liq: liq, emp: emp, imp: ret + emp, ficou: liq - emp };
  }
  function soma(ns) {
    return ns.reduce(function (t, n) {
      var c = contas(n); t.bruto += c.bruto; t.ret += c.ret; t.liq += c.liq; t.emp += c.emp; t.imp += c.imp; t.ficou += c.ficou;
      if (!n.recebido) { t.areceber += c.liq; t.nAr++; } else { t.recebido += Number(n.valor_recebido) || c.liq; t.nRec++; }
      return t;
    }, { bruto: 0, ret: 0, liq: 0, emp: 0, imp: 0, ficou: 0, areceber: 0, recebido: 0, nAr: 0, nRec: 0 });
  }
  // grava a nota; banco ainda sem as colunas novas (recebimento/avulso): grava sem elas e avisa para rodar o SQL
  var NOVAS = ["comprovante_receb", "valor_recebido", "chave_nfse", "avulso", "deposito_id", "deposito_hash"];
  function gravarReceita(id, dados) {
    var ir = function (d) { return P.q(id ? P.sb.from("receitas").update(d).eq("id", id).select().single() : P.sb.from("receitas").insert(d).select().single()); };
    return gravarReceita0(id, dados, ir).then(function (x) { return baixarBoletos(id, dados, x); });
  }
  // nota marcada como recebida: o boleto ligado a ela também fica pago (mesma data)
  function baixarBoletos(id, dados, x) {
    if (!id || !dados || dados.recebido !== true || !window.AGE_BOLETOS || !window.AGE_BOLETOS.baixaPorNota) return x;
    return window.AGE_BOLETOS.baixaPorNota(P, [id], dados.recebido_em).then(function (n) { if (n) A.avisar("🏦 " + n + " boleto(s) ligado(s) também baixado(s)", "ok"); return x; }, function () { return x; });
  }
  function gravarReceita0(id, dados, ir) {
    return ir(dados).catch(function (e) {
      var m = A.msgErro(e);
      if (!NOVAS.some(function (k) { return m.indexOf(k) >= 0; })) throw e;
      var d2 = Object.assign({}, dados); NOVAS.forEach(function (k) { delete d2[k]; });
      if (dados.avulso) d2.retencoes = Object.assign({}, d2.retencoes || {}, { avulso: true });
      A.avisar("Salvo, mas rode de novo o supabase.sql no Supabase para guardar o comprovante do depósito e o recebimento avulso.", "erro");
      return ir(d2);
    });
  }
  function ehAvulso(n) { return !!(n.avulso || (n.retencoes && n.retencoes.avulso)); }
  // nota já lançada? mesma chave da NFS-e, ou mesmo número de nota (sem zeros à esquerda). Avulso não tem número e não conta.
  function numNota(t) { var d = String(t || "").replace(/\D/g, "").replace(/^0+/, ""); return d || ""; }
  function notaRepetida(numero, chave, idAtual) {
    var nu = numNota(numero), ch = String(chave || "").replace(/\D/g, "");
    return (P.S.receitas || []).filter(function (x) {
      if (x.id === idAtual || ehAvulso(x)) return false;
      return (ch && String(x.chave_nfse || "").replace(/\D/g, "") === ch) || (nu && numNota(x.numero_nota) === nu);
    })[0] || null;
  }
  function textoRepetida(x) {
    return "⛔ A nota nº " + esc(x.numero_nota || "s/ nº") + " já foi lançada: " + esc(empresaDe(x)) + " · bruto " + dinheiro(contas(x).bruto) + " · emitida em " + esc(A.dataSimples(x.emitida_em)) +
      (x.recebido ? " · ✅ recebida" : " · ⏳ a receber") + ". Ela não pode ser lançada de novo.";
  }
  // empresa (tomador) da nota: pelo CNPJ, senão pelo nome
  function empresaDe(n) { return n.cliente || rotuloDe(n) || "Sem empresa"; }
  function chaveEmpresa(n) { var d = dig(n.tomador_cnpj); return d.length >= 11 ? "c:" + d : "n:" + norm(empresaDe(n)); }

  // ---------------- obra / cliente (centro de custo) ----------------
  function rotuloObra(o) { return o.cliente + (o.chamado ? " · chamado " + o.chamado : ""); }
  function obraPorTexto(t) { t = String(t || "").trim(); return t ? (P.S.obras || []).filter(function (o) { return rotuloObra(o) === t; })[0] || null : null; }
  // texto digitado -> { obra_id, destino }
  function resolver(t) { var o = obraPorTexto(t); return o ? { obra_id: o.id, destino: null } : { obra_id: null, destino: String(t || "").trim() || null }; }
  function rotuloDe(x) { var o = x && x.obra_id ? P.porId(P.S.obras, x.obra_id) : null; return o ? rotuloObra(o) : (x && x.destino) || ""; }
  // chave do resultado: a obra do app, ou o nome escrito (sem diferença de maiúscula/acento/parênteses: "DEVA IVECO (contagem)" = "Deva Iveco")
  function chave(x) { var o = x && x.obra_id ? P.porId(P.S.obras, x.obra_id) : null; if (o) return "o:" + o.id; var n = norm(x && x.destino); return n ? "d:" + n : ""; }
  function opcoes() {
    var v = {};
    (P.S.obras || []).slice().sort(function (a, b) { return String(b.criado_em).localeCompare(String(a.criado_em)); }).slice(0, 400).forEach(function (o) { v[rotuloObra(o)] = 1; });
    [].concat(P.S.compras || [], P.S.pag || [], P.S.receitas || []).forEach(function (x) { if (x.destino) v[x.destino] = 1; });
    return Object.keys(v);
  }
  function datalist(id) { return '<datalist id="' + id + '">' + opcoes().map(function (t) { return '<option value="' + esc(t) + '">'; }).join("") + "</datalist>"; }

  // DANFSe do padrão nacional (v1/v2): cada campo é um rótulo com o valor logo abaixo, em grade. Lê pela posição na página.
  function lerDanfseNacional(pecas) {
    var P2 = (pecas || []).filter(function (p) { return String(p.s).trim(); }).map(function (p) { return { s: String(p.s).trim(), x: p.x, y: p.y, w: p.w || 0 }; });
    if (!P2.some(function (p) { return /^DANFSe|documento auxiliar da nfs-?e/i.test(p.s); })) return null;
    var rot = function (re, abaixoDe, acimaDe) {
      return P2.filter(function (p) { return re.test(p.s) && (abaixoDe == null || p.y < abaixoDe) && (acimaDe == null || p.y > acimaDe); }).sort(function (a, b) { return b.y - a.y; })[0] || null;
    };
    // valor do campo: o texto logo abaixo do rótulo, começando na mesma coluna
    var abaixo = function (r) {
      if (!r) return "";
      var c = P2.filter(function (p) { return p.y < r.y - 2 && r.y - p.y < 16 && Math.abs(p.x - r.x) < 12; }).sort(function (a, b) { return b.y - a.y; });
      return c.length ? c[0].s : "";
    };
    var abaixoTudo = function (r, ate) {   // nome em 2 linhas ("... CONSTRUCAO" / "CIVIL LTDA")
      if (!r) return "";
      var c = P2.filter(function (p) { return p.y < r.y - 2 && r.y - p.y < (ate || 24) && Math.abs(p.x - r.x) < 12; }).sort(function (a, b) { return b.y - a.y; });
      var out = [];
      c.some(function (p) { if (/^(endere[cç]o|e-?mail|munic[ií]pio|cnpj|cpf|telefone|indicador|nome|c[oó]digo|cep)\b/i.test(p.s)) return true; out.push(p.s); return false; });   // para no próximo rótulo
      return out.join(" ");
    };
    var din = function (t) { var m = String(t || "").match(/\d{1,3}(?:\.\d{3})*,\d{2}/); return m ? A.lerNumero(m[0]) : 0; };
    var r = { nacional: true };
    var tom = rot(/^TOMADOR\s*(?:\/\s*ADQUIRENTE|DO SERVI[CÇ]O)/i), serv = rot(/^SERVI[CÇ]O PRESTADO/i), prest = rot(/^(?:PRESTADOR\s*\/\s*FORNECEDOR|EMITENTE DA NFS-?e)/i);   // v1.0 (antigo): "TOMADOR DO SERVIÇO" / "EMITENTE DA NFS-e"
    var nu = abaixo(rot(/^N[ÚU]MERO DA NFS-?e/i)); if (/^\d+$/.test(nu)) r.numero = String(Number(nu));
    var de = abaixo(rot(/^DATA E HORA DA EMISS[ÃA]O DA NFS-?e/i)) || abaixo(rot(/^COMPET[ÊE]NCIA DA NFS-?e/i)), md = de.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (md) r.data = md[3] + "-" + md[2] + "-" + md[1];
    var ch = abaixo(rot(/^CHAVE DE ACESSO DA NFS-?e/i)).replace(/\D/g, ""); if (ch.length >= 44) r.chave = ch;
    if (tom) {
      var nomeT = abaixoTudo(rot(/^Nome\s*\/\s*Nome Empresarial/i, tom.y, serv ? serv.y : null));
      if (nomeT) r.tomador = nomeT.replace(/\s+/g, " ").slice(0, 160);
      var cn = abaixo(rot(/^CNPJ\s*\/\s*CPF/i, tom.y + 3, tom.y - 30)).replace(/\D/g, ""); if (cn.length === 14 || cn.length === 11) r.cnpj = cn;
      var mun = abaixo(rot(/^Munic[ií]pio\s*\/\s*Sigla UF/i, tom.y, serv ? serv.y : null)); if (mun) r.municipio = mun;
    }
    if (prest) { var cp = abaixo(rot(/^CNPJ\s*\/\s*CPF/i, prest.y + 3, prest.y - 30)).replace(/\D/g, ""); if (cp) r.prestadorCnpj = cp; }
    var ds = abaixo(rot(/^Descri[cç][aã]o do Servi[cç]o/i)); if (ds) r.descricao = ds.slice(0, 300);
    r.bruto = din(abaixo(rot(/^VALOR DA OPERA[CÇ][AÃ]O\s*\/\s*SERVI[CÇ]O/i))) || din(abaixo(rot(/^VALOR TOTAL DA NFS-?e/i))) || din(abaixo(rot(/^Valor do Servi[cç]o$/i))) || null;
    r.valor = din(abaixo(rot(/^VALOR L[ÍI]QUIDO DA NFS-?e$/i))) || null;
    var aliq = abaixo(rot(/^Al[ií]quota Aplicada/i)).match(/(\d+(?:,\d+)?)\s*%/); if (aliq) r.aliqIss = A.lerNumero(aliq[1]);
    var ret = {};
    var issRet = /retido/i.test(abaixo(rot(/^Reten[cç][aã]o do ISSQN/i))) && !/n[aã]o\s+retido/i.test(abaixo(rot(/^Reten[cç][aã]o do ISSQN/i)));
    if (issRet) ret.iss = din(abaixo(rot(/^ISSQN Apurado/i)));
    var irrf = din(abaixo(rot(/^IRRF$/i))); if (irrf) ret.ir = irrf;
    var cp2 = din(abaixo(rot(/^Contribui[cç][aã]o Previdenci[aá]ria\s*-\s*Retida/i))); if (cp2) ret.inss = cp2;
    var cs = din(abaixo(rot(/^Contribui[cç][oõ]es Sociais\s*-\s*Retidas/i))); if (cs) ret.outras = cs;   // PIS/COFINS/CSLL retidos juntos
    var desc = din(abaixo(rot(/^Desconto Incondicionado/i))) + din(abaixo(rot(/^Desconto Condicionado/i))); if (desc) ret.outras = Math.round(((ret.outras || 0) + desc) * 100) / 100;
    r.retencoes = ret;
    r.totalRet = din(abaixo(rot(/^Total das Reten[cç][oõ]es/i)));
    if (r.bruto && !r.valor) r.valor = Math.round((r.bruto - Object.keys(ret).reduce(function (t, k) { return t + ret[k]; }, 0)) * 100) / 100;
    return r.valor || r.bruto ? r : null;
  }
  // DANFSe nacional lido só pelo TEXTO em linhas (Word .docx, ou foto/PDF sem posições): o valor vem na linha seguinte ao rótulo. Só vale se achar nº e valor.
  function lerDanfseTexto(texto) {
    var t = String(texto || "");
    if (!/DANFSe|documento auxiliar da nfs-?e/i.test(t) || !/TOMADOR\s*\/\s*ADQUIRENTE/i.test(t)) return null;
    var ls = t.replace(/\r/g, "").split("\n").map(function (x) { return x.replace(/\t/g, " ").replace(/\s+/g, " ").trim(); }).filter(Boolean);
    var din = function (x) { var m = String(x || "").match(/\d{1,3}(?:\.\d{3})*,\d{2}/); return m ? A.lerNumero(m[0]) : 0; };
    var idx = function (re, de) { for (var i = de || 0; i < ls.length; i++) if (re.test(ls[i])) return i; return -1; };
    var prox = function (re, de) { var i = idx(re, de); return i >= 0 && ls[i + 1] ? ls[i + 1] : ""; };
    var iT = idx(/TOMADOR\s*\/\s*ADQUIRENTE/i), iS = idx(/SERVI[CÇ]O PRESTADO$/i, iT < 0 ? 0 : iT), iP = idx(/PRESTADOR\s*\/\s*FORNECEDOR/i);   // sem ^: no Word o rótulo vem colado ao número da caixa de texto
    var r = { nacional: true }, nu = prox(/^N[ÚU]MERO DA NFS-?e$/i);
    if (/^\d+$/.test(nu)) r.numero = String(Number(nu));
    var md = (prox(/^DATA E HORA DA EMISS[ÃA]O DA NFS-?e$/i) || prox(/^COMPET[ÊE]NCIA DA NFS-?e$/i)).match(/(\d{2})\/(\d{2})\/(\d{4})/); if (md) r.data = md[3] + "-" + md[2] + "-" + md[1];
    var ch = prox(/^CHAVE DE ACESSO DA NFS-?e$/i).replace(/\D/g, ""); if (ch.length >= 44) r.chave = ch;
    var cnpjDe = function (de, ate) { for (var i = Math.max(de, 0); i < (ate > 0 ? ate : ls.length); i++) { var m = ls[i].match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})/); if (m) return m[1].replace(/\D/g, ""); } return ""; };
    if (iT >= 0) {
      var iN = idx(/^Nome\s*\/\s*Nome Empresarial$/i, iT);
      if (iN >= 0 && (iS < 0 || iN < iS) && ls[iN + 1]) r.tomador = ls[iN + 1].slice(0, 160);
      var cn = cnpjDe(iT, iS); if (cn) r.cnpj = cn;
    }
    if (iP >= 0) { var cp = cnpjDe(iP, iT); if (cp) r.prestadorCnpj = cp; }
    var iD = idx(/^Descri[cç][aã]o do Servi[cç]o$/i); if (iD >= 0 && ls[iD + 1]) r.descricao = ls[iD + 1].replace(/\s*-?\s*Dados banc[aá]rios.*$/i, "").slice(0, 300);
    r.bruto = din(prox(/^VALOR DA OPERA[CÇ][AÃ]O\s*\/\s*SERVI[CÇ]O$/i)) || null;
    var aliq = prox(/^Al[ií]quota Aplicada$/i).match(/(\d+(?:,\d+)?)\s*%/); if (aliq) r.aliqIss = A.lerNumero(aliq[1]);
    var ret = {}, irrf = din(prox(/^IRRF$/i)); if (irrf) ret.ir = irrf;
    var cp2 = din(prox(/^Contribui[cç][aã]o Previdenci[aá]ria\s*-\s*Retida$/i)); if (cp2) ret.inss = cp2;
    var cs = din(prox(/^Contribui[cç][oõ]es Sociais\s*-\s*Retidas$/i)); if (cs) ret.outras = cs;
    r.retencoes = ret;
    if (r.bruto) r.valor = Math.round((r.bruto - Object.keys(ret).reduce(function (a, k) { return a + ret[k]; }, 0)) * 100) / 100;
    return r.numero && r.bruto ? r : null;
  }
  // ---------------- leitura da nota fiscal de serviço (NFS-e: foto, PDF ou XML) ----------------
  function lerNFSe(texto, pecas) {
    var nac = pecas ? lerDanfseNacional(pecas) : null;
    if (nac) return nac;
    var dtx = lerDanfseTexto(texto);   // Word (.docx) e texto em linhas
    if (dtx) return dtx;
    var t = String(texto || "").replace(/\r/g, ""), r = {};
    if (/<\s*(?:\w+:)?(?:CompNfse|Nfse|InfNfse|ValorServicos)\b/i.test(t)) {   // XML (padrão ABRASF)
      var tag = function (n) { var m = t.match(new RegExp("<\\s*(?:\\w+:)?" + n + "\\b[^>]*>([^<]*)<", "i")); return m ? m[1].trim() : ""; };
      r.bruto = Number(tag("ValorServicos") || tag("vServ")) || null;
      r.valor = Number(tag("ValorLiquidoNfse") || tag("vLiq")) || r.bruto;
      var nx = function (n) { return Number(tag(n)) || 0; };
      var issRet = tag("IssRetido") === "1" || tag("tpRetISSQN") === "2";
      r.retencoes = { iss: nx("ValorIssRetido") || (issRet ? nx("ValorIss") || nx("vISSQN") : 0), inss: nx("ValorInss") || nx("vRetCP"), ir: nx("ValorIr") || nx("vRetIRRF"),
        pis: nx("ValorPis"), cofins: nx("ValorCofins"), csll: nx("ValorCsll") || nx("vRetCSLL") };
      var mc = t.match(/<\s*(?:\w+:)?(?:Tomador|TomadorServico|toma)\b[\s\S]*?<\s*(?:\w+:)?(?:Cnpj|CNPJ|Cpf|CPF)\b[^>]*>(\d{11,14})</i);
      if (mc) r.cnpj = mc[1];
      r.numero = tag("Numero") ? String(Number(tag("Numero")) || tag("Numero")) : "";
      r.data = (tag("DataEmissao") || tag("DataEmissaoRps")).slice(0, 10);
      var mt = t.match(/<\s*(?:\w+:)?(?:Tomador|TomadorServico|toma)\b[\s\S]*?<\s*(?:\w+:)?(?:RazaoSocial|xNome)\b[^>]*>([^<]*)</i);
      r.tomador = mt ? mt[1].trim() : "";
      r.descricao = tag("Discriminacao").slice(0, 300);
      return r;
    }
    var ls = t.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    var vals = function (x) { return (String(x).match(/\d{1,3}(?:\.\d{3})*,\d{2}(?![\d\/])/g) || []).map(A.lerNumero).filter(function (n) { return n > 0; }); };
    var rot = /valor\s+l[ií]quido(?:\s+da\s+nota)?|valor\s+(?:total\s+)?(?:do|dos)\s+servi[cç]os?|valor\s+total\s+da\s+nota|valor\s+da\s+nota|total\s+da\s+nota|valor\s+total/i;
    var achou = null;
    ls.forEach(function (x, i) {
      if (achou !== null || !rot.test(x)) return;
      var v = vals(x.slice(x.search(rot)));
      if (!v.length && ls[i + 1]) v = vals(ls[i + 1]);
      if (v.length) achou = v[v.length - 1];
    });
    if (achou === null) { var tod = vals(t); if (tod.length) { achou = Math.max.apply(null, tod); r.valorIncerto = true; } }
    r.valor = achou;
    var mn = t.match(/n[uú]mero\s+da\s+(?:nfs-?e|nota)[^\d]{0,14}(\d{1,15})/i) || t.match(/nfs-?e\s*(?:n[º°o.]|n[uú]mero)?\s*:?\s*(\d{1,15})/i) || t.match(/\bn[º°o]\s*:?\s*(\d{2,15})/i);
    if (mn) r.numero = String(Number(mn[1]));
    var reD = /(\d{2})\/(\d{2})\/(\d{4})/g, md, ds = [];
    while ((md = reD.exec(t))) { var mes = Number(md[2]), dia = Number(md[1]), ano = Number(md[3]); if (ano >= 2020 && mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) ds.push({ iso: md[3] + "-" + md[2] + "-" + md[1], em: /emiss|compet/i.test(t.slice(Math.max(0, md.index - 50), md.index)) }); }
    var dE = ds.filter(function (x) { return x.em; })[0] || ds[0];
    if (dE) r.data = dE.iso;
    // tomador: o nome depois de "TOMADOR" (a razão social), sem os rótulos
    var iT = -1;
    for (var i = 0; i < ls.length; i++) if (/tomador/i.test(ls[i])) { iT = i; break; }
    if (iT >= 0) for (var k = iT; k < Math.min(ls.length, iT + 6) && !r.tomador; k++) {
      var x2 = ls[k].replace(/.*?(?:raz[aã]o\s+social|nome(?:\s*\/\s*(?:raz[aã]o\s+social|nome\s+empresarial))?|nome\s+empresarial)\s*:?\s*/i, k === iT && !/raz[aã]o|nome/i.test(ls[k]) ? "\u0000" : "");
      if (x2.indexOf("\u0000") >= 0) continue;
      x2 = x2.replace(/\b(cpf|cnpj|inscri|endere|munic|telefone|e-?mail)\b.*$/i, "").trim();
      if (/[A-Za-zÀ-ú]{3,}\s+[A-Za-zÀ-ú]{2,}/.test(x2) && !/tomador|prestador/i.test(x2)) r.tomador = x2.slice(0, 120);
    }
    var mdesc = t.match(/discrimina[cç][aã]o\s+(?:dos\s+)?servi[cç]os?\s*:?\s*\n?([^\n]{5,300})/i);
    if (mdesc) r.descricao = mdesc[1].trim();
    // CNPJ do tomador: o primeiro depois de "TOMADOR" (fora o da própria AGE)
    var meu = dig((A.CFG.EMPRESA || {}).documento), reC = /\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}/g;
    if (iT >= 0) for (var c2 = iT; c2 < Math.min(ls.length, iT + 9) && !r.cnpj; c2++) (ls[c2].match(reC) || []).forEach(function (x) { if (!r.cnpj && dig(x) !== meu) r.cnpj = dig(x); });
    // valor bruto (dos serviços) e líquido
    var valsTodos = function (x) { return (String(x).match(/\d{1,3}(?:\.\d{3})*,\d{2}(?![\d\/])/g) || []).map(A.lerNumero); };
    var depoisDe = function (re) {
      for (var i2 = 0; i2 < ls.length; i2++) {
        var m2 = ls[i2].match(re); if (!m2) continue;
        var v2 = valsTodos(ls[i2].slice(m2.index + m2[0].length)).filter(function (n) { return n > 0; });
        if (!v2.length && ls[i2 + 1]) v2 = valsTodos(ls[i2 + 1]).filter(function (n) { return n > 0; });
        if (v2.length) return v2[0];
      }
      return null;
    };
    r.bruto = depoisDe(/valor\s+(?:total\s+)?(?:bruto|d[oa]s?\s+servi[cç]os?|do\s+servi[cç]o)/i);
    var liq = depoisDe(/valor\s+l[ií]quido/i);
    if (liq) { r.valor = liq; r.valorIncerto = false; }
    // retenções: "INSS 0,00" na mesma linha, ou os rótulos numa linha e os valores na de baixo (na mesma ordem)
    var defs = [["inss", /\b(?:inss|ret\.?\s*cp|cp(?:\s+retid[oa])?|contribui[cç][aã]o\s+previdenci[aá]ria)\b/i], ["ir", /\b(?:irrf|ir(?:pj)?)\b(?!\s*isento)/i], ["pis", /\bpis(?:\/pasep)?\b/i],
      ["cofins", /\bcofins\b/i], ["csll", /\bcsll\b/i], ["iss", /\biss(?:qn)?\s+retido\b|reten[cç][aã]o\s+(?:do\s+)?iss/i]];
    var ret = {};
    ls.forEach(function (x, i) {
      var achados = defs.map(function (d) { var m3 = x.match(d[1]); return m3 ? { k: d[0], pos: m3.index, fim: m3.index + m3[0].length } : null; }).filter(Boolean).sort(function (a, b) { return a.pos - b.pos; });
      if (!achados.length) return;
      var vl = valsTodos(x);
      if (achados.length > 1 && !vl.length && ls[i + 1]) { vl = valsTodos(ls[i + 1]); if (vl.length === achados.length) achados.forEach(function (a, n) { if (ret[a.k] === undefined) ret[a.k] = vl[n]; }); return; }
      if (achados.length === 1) { var v3 = valsTodos(x.slice(achados[0].fim)); if (v3.length && ret[achados[0].k] === undefined) ret[achados[0].k] = v3[0]; return; }
      if (vl.length === achados.length) achados.forEach(function (a, n) { if (ret[a.k] === undefined) ret[a.k] = vl[n]; });
    });
    r.retencoes = ret;
    return r;
  }
  // tomador da nota -> obra/cliente já usado (pela 1ª palavra forte do nome: "DEVA VEICULOS LTDA" -> "DEVA IVECO (contagem)")
  function sugerirObra(tomador) {
    var pal = norm(tomador).split(" ").filter(function (w) { return w.length >= 4 && !/^(comercio|comercial|servicos|industria|empresa|brasil|distribuidora|veiculos|supermercados?)$/.test(w); });
    if (!pal.length) return "";
    return opcoes().filter(function (o) { var n = norm(o); return pal.some(function (w) { return (" " + n + " ").indexOf(" " + w + " ") >= 0; }); })[0] || "";
  }

  // ---------------- tela ----------------
  function periodo() {
    var h = new Date(), ini, fim = null;
    if (filtro.periodo === "mes") ini = new Date(h.getFullYear(), h.getMonth(), 1);
    else if (filtro.periodo === "mespassado") { ini = new Date(h.getFullYear(), h.getMonth() - 1, 1); fim = new Date(h.getFullYear(), h.getMonth(), 1); }
    else if (filtro.periodo === "ano") ini = new Date(h.getFullYear(), 0, 1);
    else ini = new Date(2000, 0, 1);
    return { de: A.isoLocal(ini), ate: fim ? A.isoLocal(fim) : "9999-12-31" };
  }
  function ver(c, ctx) {
    P = ctx;
    if (P.S.semReceitas) {
      c.innerHTML = '<div class="cab-secao"><h2>💼 Notas e resultado</h2></div><div class="aviso">Para usar esta parte, rode no Supabase o bloco <b>“Notas de serviço”</b> do <b>supabase.sql</b> e depois <code>notify pgrst, \'reload schema\';</code>' +
        (P.S.erroReceitas ? '<div class="peq mudo" style="margin-top:6px">Erro do banco: ' + esc(P.S.erroReceitas) + "</div>" : "") + "</div>";
      return;
    }
    c.innerHTML = '<div class="cab-secao"><h2>💼 Notas e resultado</h2><span><button class="prim" id="ft-arq-b" title="Vários arquivos juntos: o app separa as notas e os orçamentos e recusa o resto">📥 Notas e orçamentos</button> <button id="ft-dep">💰 Recebi um depósito</button> <button id="ft-sn" title="Anexo e faturamento dos últimos 12 meses: o app calcula o DAS de cada nota">⚙ Simples</button> <button id="ft-mao">➕ Lançar à mão</button> <button id="ft-cnpj" title="Notas e arquivos separados pelo CNPJ de quem recebeu o serviço">📁 Por CNPJ</button></span></div>' +
      '<input type="file" id="ft-arq" accept="image/*,application/pdf,.pdf,.xml,text/xml,application/xml,.zip,application/zip,.docx" multiple class="oculto">' +
      '<p class="mudo peq" style="margin-top:-4px">Lance a nota fiscal de serviço que você emitiu (foto, PDF ou XML da prefeitura). Em <b>Resultado por obra</b>: o que entrou menos material, mão de obra e despesas avulsas.</p>' +
      '<div class="filtros">' + [["notas", "🧾 Notas de serviço"], ["empresas", "🏢 Por empresa"], ["resultado", "📊 Resultado por obra"], ["caixa", "💵 Caixa"], ["boletos", "🏦 Boletos"], ["emails", "✉️ E-mails"], ["contador", "🧮 Contador"], ["fluxo", "📈 Fluxo de caixa"]].map(function (x) { var nb = x[0] === "boletos" && window.AGE_BOLETOS ? window.AGE_BOLETOS.contar() : 0; return '<button class="' + (filtro.aba === x[0] ? "prim" : "") + '" data-ftaba="' + x[0] + '">' + x[1] + (nb ? ' <span class="cont" style="background:var(--atencao)">' + nb + "</span>" : "") + "</button>"; }).join("") + "</div>" +
      '<div class="filtros"' + (filtro.aba === "boletos" || filtro.aba === "emails" ? ' style="display:none"' : "") + '><select id="ft-per" aria-label="Período"><option value="mes">Este mês</option><option value="mespassado">Mês passado</option><option value="ano">Este ano</option><option value="tudo">Tudo</option></select>' +
      (filtro.aba !== "resultado" && filtro.aba !== "caixa" && filtro.aba !== "contador" ? '<select id="ft-sit" aria-label="Situação"><option value="">Todas</option><option value="areceber">⏳ A receber</option><option value="recebido">✅ Recebidas</option></select>' : "") +
      '<input type="search" id="ft-busca" placeholder="Buscar cliente, obra, nº da nota..."></div>' + htmlRasc() + '<div id="ft-res"></div>';
    if ($("#ft-rasc-ok")) {
      $("#ft-rasc-ok").onclick = function () { var r = lerRasc(); if (r) continuarRasc(r, function () { ver(c, P); }); };
      $("#ft-rasc-x").onclick = function () { if (!A.confirmar("Descartar a nota não salva?")) return; apagarRasc(); ver(c, P); };
    }
    $("#ft-per").value = filtro.periodo; if ($("#ft-sit")) $("#ft-sit").value = filtro.sit; $("#ft-busca").value = filtro.busca;
    $$("[data-ftaba]", c).forEach(function (b) { b.onclick = function () { filtro.aba = b.dataset.ftaba; ver(c, P); }; });
    $("#ft-per").onchange = function () { filtro.periodo = this.value; desenhar(); };
    if ($("#ft-sit")) $("#ft-sit").onchange = function () { filtro.sit = this.value; desenhar(); };
    $("#ft-busca").oninput = function () { filtro.busca = this.value; desenhar(); };
    $("#ft-arq-b").onclick = function () { $("#ft-arq").value = ""; $("#ft-arq").click(); };
    $("#ft-arq").onchange = function () {
      if (!this.files.length) return;
      A.abrirZips(this.files).then(function (fs) {
        if (!fs.length) { A.avisar("O ZIP não tem fotos, PDF nem XML de nota.", "erro"); return; }
        // notas e orçamentos juntos: separa, manda cada um ao seu destino e RECUSA o resto
        separarNotasOrcamentos(fs, function () { ver(c, P); });
      }).catch(function (e) { A.avisar(A.msgErro(e), "erro"); });
    };
    $("#ft-mao").onclick = function () { formulario({}, function () { ver(c, P); }); };
    $("#ft-sn").onclick = function () { configSimples(function () { ver(c, P); }); };
    $("#ft-cnpj").onclick = arquivoPorCnpj;
    $("#ft-dep").onclick = function () { deposito(function () { ver(c, P); }); };
    if (P.atualizarAbas) P.atualizarAbas();
    desenhar();
    function desenhar() {
      var r = $("#ft-res"), m = function () { ver(c, P); };
      if (filtro.aba === "fluxo") { if (window.AGE_FLUXO) window.AGE_FLUXO.ver(r, P); else r.innerHTML = '<div class="aviso">Atualize a página (Ctrl+Shift+R) para abrir o fluxo de caixa.</div>'; } else if (filtro.aba === "boletos") { if (window.AGE_BOLETOS) window.AGE_BOLETOS.ver(r, P); else r.innerHTML = '<div class="aviso">Atualize a página (Ctrl+Shift+R) para abrir os boletos.</div>'; } else if (filtro.aba === "emails") { if (window.AGE_EMAILS) window.AGE_EMAILS.ver(r, P); else r.innerHTML = '<div class="aviso">Atualize a página (Ctrl+Shift+R) para abrir os modelos de e-mail.</div>'; } else if (filtro.aba === "contador") contador(r); else if (filtro.aba === "caixa") caixa(r); else if (filtro.aba === "resultado") resultado(r, m); else if (filtro.aba === "empresas") empresas(r, m, c); else notas(r, m);
    }
  }
  // ⚙ Simples Nacional: anexo e faturamento dos últimos 12 meses (RBT12); com isso o app calcula o DAS estimado de cada nota
  function configSimples(depois) {
    var c0 = cfgSN(), h = new Date(), ini = new Date(h.getFullYear() - 1, h.getMonth(), 1);
    var sug = Math.round((P.S.receitas || []).filter(function (n) { return n.emitida_em >= A.isoLocal(ini) && !n.avulso; }).reduce(function (t, n) { return t + contas(n).bruto; }, 0) * 100) / 100;
    var j = A.janela('<p class="peq mudo" style="margin-top:0">O DAS do Simples depende do <b>anexo</b> da sua atividade e do <b>faturamento dos últimos 12 meses (RBT12)</b>. Pergunte ao contador o anexo; o RBT12 aparece no PGDAS-D. É uma <b>estimativa</b>: o valor oficial é o do PGDAS-D.</p>' +
      '<label for="sn-anexo">Anexo do Simples</label><select id="sn-anexo"><option value="">— escolha —</option><option value="III">Anexo III</option><option value="IV">Anexo IV (construção civil; INSS patronal fora do DAS)</option><option value="V">Anexo V</option></select>' +
      '<label for="sn-rbt">Faturamento dos últimos 12 meses — RBT12 (R$)</label><input id="sn-rbt" inputmode="decimal" placeholder="Ex.: 480000,00">' +
      '<div class="peq mudo">Pelas notas lançadas aqui nos últimos 12 meses: <b>' + dinheiro(sug) + '</b> <button type="button" class="peq" id="sn-usar">Usar este valor</button><br>Se a AGE faturou mais fora deste painel, use o do PGDAS-D.</div>' +
      '<div id="sn-res" class="aviso" style="margin-top:8px"></div>' +
      '<div class="acoes"><button class="prim" id="sn-salvar">💾 Salvar</button><button id="sn-calc" title="Preenche o imposto da empresa das notas que estão sem esse valor">🧮 Calcular nas notas sem imposto</button><button id="sn-fim">Fechar</button></div><div id="sn-msg" class="peq"></div>',
      { titulo: "⚙ Simples Nacional", larga: true, fixa: true, semRascunho: true });
    var el = j.el;
    $("#sn-anexo", el).value = c0.anexo; $("#sn-rbt", el).value = c0.rbt12 ? String(c0.rbt12).replace(".", ",") : "";
    function prev() {
      var a = aliqSN({ anexo: $("#sn-anexo", el).value, rbt12: A.lerNumero($("#sn-rbt", el).value) });
      $("#sn-res", el).innerHTML = !a ? "Escolha o anexo e informe o RBT12 para ver a alíquota." : a.fora ? "RBT12 acima de R$ 4,8 milhões: fora do limite do Simples." :
        "<b>Faixa " + a.faixa + "</b> · alíquota nominal " + String(a.nominal).replace(".", ",") + "% · <b>alíquota efetiva " + String(a.efetiva).replace(".", ",") + "%</b> do bruto" + (a.issParte != null ? " (dela, " + String(a.issParte).replace(".", ",") + "% é ISS: sai do DAS quando o cliente retém o ISS)" : "");
    }
    $("#sn-anexo", el).onchange = prev; $("#sn-rbt", el).oninput = prev; prev();
    $("#sn-usar", el).onclick = function () { $("#sn-rbt", el).value = String(sug).replace(".", ","); prev(); };
    $("#sn-fim", el).onclick = function () { j.fechar(); };
    function guardar() { salvarSN({ anexo: $("#sn-anexo", el).value, rbt12: A.lerNumero($("#sn-rbt", el).value) || 0 }); }
    $("#sn-salvar", el).onclick = function () { guardar(); j.fechar(); A.avisar("⚙ Simples salvo", "ok"); if (depois) depois(); };
    $("#sn-calc", el).onclick = function () {
      guardar();
      var b = this, falta = (P.S.receitas || []).filter(function (n) { return !n.avulso && !(Number(n.imposto_empresa) > 0); });
      if (!aliqSN() || aliqSN().fora) { A.avisar("Escolha o anexo e informe o RBT12.", "erro"); return; }
      if (!falta.length) { $("#sn-msg", el).textContent = "Todas as notas já têm o imposto da empresa."; return; }
      if (!A.confirmar("Preencher o DAS estimado em " + falta.length + " nota(s) sem imposto da empresa? Você pode corrigir depois, nota a nota.")) return;
      A.ocupado(b, true, "Calculando...");
      falta.reduce(function (pr, n) {
        return pr.then(function () {
          var ct = contas(n), d = dasEstimado(ct.bruto, (n.retencoes && Number(n.retencoes.iss)) || 0);
          if (!d || !(d.valor > 0)) return;
          return P.q(P.sb.from("receitas").update({ imposto_empresa: d.valor }).eq("id", n.id).select().single()).then(function (x) { P.trocar(P.S.receitas, x); });
        });
      }, Promise.resolve()).then(function () { A.avisar("🧮 DAS estimado preenchido em " + falta.length + " nota(s)", "ok"); j.fechar(); if (depois) depois(); })
        .catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    };
  }
  function notasFiltradas() {
    var pr = periodo(), b = semAcento(filtro.busca);
    return P.S.receitas.filter(function (n) {
      if (n.emitida_em < pr.de || n.emitida_em >= pr.ate) return false;
      if (filtro.sit === "areceber" && n.recebido) return false;
      if (filtro.sit === "recebido" && !n.recebido) return false;
      return !b || semAcento([rotuloDe(n), n.cliente, n.numero_nota, n.descricao, n.tomador_cnpj].join(" ")).indexOf(b) >= 0 || (dig(b).length >= 4 && dig(n.tomador_cnpj).indexOf(dig(b)) >= 0);
    }).sort(function (a, c) { return c.emitida_em.localeCompare(a.emitida_em); });
  }
  function ladrilhos(T, qtd) {
    return '<div class="grade"><div class="ladrilho" style="border-left:4px solid var(--prim)"><div class="r">Valor bruto emitido</div><div class="v" style="font-size:1.3em">' + dinheiro(T.bruto) + '</div><div class="d">' + qtd + " nota" + (qtd === 1 ? "" : "s") + "</div></div>" +
      '<div class="ladrilho" style="border-left:4px solid var(--critico)"><div class="r">Impostos</div><div class="v" style="font-size:1.3em">' + dinheiro(T.imp) + '</div><div class="d">retidos ' + dinheiro(T.ret) + " · da empresa " + dinheiro(T.emp) + "</div></div>" +
      '<div class="ladrilho" style="border-left:4px solid var(--bom)"><div class="r">💰 Ficou para a empresa</div><div class="v" style="font-size:1.3em">' + dinheiro(T.ficou) + '</div><div class="d">' + (T.bruto ? pct(T.ficou / T.bruto * 100) + " do bruto" : "") + "</div></div>" +
      '<div class="ladrilho" style="border-left:4px solid var(--atencao)"><div class="r">⏳ A receber</div><div class="v" style="font-size:1.3em">' + dinheiro(T.areceber) + '</div><div class="d">' + T.nAr + " nota" + (T.nAr === 1 ? "" : "s") + "</div></div>" +
      '<div class="ladrilho" style="border-left:4px solid var(--bom)"><div class="r">✅ Recebido</div><div class="v" style="font-size:1.3em">' + dinheiro(T.recebido) + '</div><div class="d">' + T.nRec + " nota" + (T.nRec === 1 ? "" : "s") + "</div></div></div>";
  }
  function botoesExportar() {
    return '<div class="acoes"><button id="ft-n-pdf">📄 Relatório PDF</button><button id="ft-n-csv">⬇ Planilha (CSV)</button></div>';
  }
  function ligarExportar(r, ns) {
    if ($("#ft-n-pdf", r)) $("#ft-n-pdf", r).onclick = function () { pdfNotas(ns, this); };
    if ($("#ft-n-csv", r)) $("#ft-n-csv", r).onclick = function () { csvNotas(ns); };
  }
  function notas(r, mudou) {
    var ns = notasFiltradas(), T = soma(ns);
    r.innerHTML = ladrilhos(T, ns.length) +
      (ns.length ? '<div class="tabela-caixa"><table><thead><tr><th>Emissão</th><th>Nº</th><th>Empresa / obra</th><th class="num">Bruto</th><th class="num">Descontado na nota</th><th class="num">Líquido a receber</th><th class="num">Ficou</th><th>Situação</th><th></th></tr></thead><tbody>' +
        ns.map(function (n) {
          var c = contas(n);
          return "<tr><td>" + esc(A.dataSimples(n.emitida_em)) + "</td><td>" + (ehAvulso(n) ? '<span class="selo">avulso</span>' : esc(n.numero_nota || "—")) + "</td><td><b>" + esc(empresaDe(n)) + "</b>" +
            (n.tomador_cnpj ? '<div class="peq mudo">' + esc(fmtCnpj(n.tomador_cnpj)) + "</div>" : "") +
            (rotuloDe(n) && rotuloDe(n) !== empresaDe(n) ? '<div class="peq mudo">📍 ' + esc(rotuloDe(n)) + "</div>" : "") +
            (n.descricao ? '<div class="peq mudo">' + esc(String(n.descricao).slice(0, 90)) + "</div>" : "") +
            '</td><td class="num">' + dinheiro(c.bruto) + '</td><td class="num">' + (c.ret ? dinheiro(c.ret) + '<div class="peq mudo">' + pct(c.ret / c.bruto * 100) + " · " + esc(descRet(n)) + "</div>" : '<span class="mudo">—</span>') +
            '</td><td class="num"><b>' + dinheiro(c.liq) + "</b>" + (n.recebido && n.valor_recebido && Math.abs(Number(n.valor_recebido) - c.liq) >= 0.01 ? '<div class="peq">caiu ' + dinheiro(n.valor_recebido) + "</div>" : "") +
            '</td><td class="num">' + dinheiro(c.ficou) + (c.emp ? '<div class="peq mudo">DAS ' + dinheiro(c.emp) + "</div>" : "") + "</td><td>" +
            (n.recebido ? '<span class="selo bom">✅ recebido' + (n.recebido_em ? " " + esc(A.dataSimples(n.recebido_em)) : "") + "</span>" + (n.comprovante_receb ? ' <button class="peq" data-ft-comp="' + n.id + '" title="Comprovante do depósito">💰</button>' : "")
              : '<span class="selo atencao">⏳ a receber</span> <button class="peq" data-ft-rec="' + n.id + '">✔ Recebi</button>') +
            "</td><td>" + (n.arquivo ? '<button class="peq" data-ft-arq="' + n.id + '">🧾</button> ' : "") + '<button class="peq" data-ft-ed="' + n.id + '">Editar</button></td></tr>';
        }).join("") + '<tr><td colspan="3"><b>Total</b></td><td class="num"><b>' + dinheiro(T.bruto) + '</b></td><td class="num"><b>' + dinheiro(T.ret) + "</b>" + (T.bruto ? '<div class="peq">' + pct(T.ret / T.bruto * 100) + "</div>" : "") +
          '</td><td class="num"><b>' + dinheiro(T.liq) + '</b></td><td class="num"><b>' + dinheiro(T.ficou) + "</b></td><td></td><td></td></tr></tbody></table></div>" + botoesExportar()
        : '<div class="cartao vazio">Nenhuma nota de serviço neste período. Toque em 📷 Nota de serviço ou ➕ Lançar à mão.</div>');
    $$("[data-ft-ed]", r).forEach(function (bt) { bt.onclick = function () { formulario({ nota: P.porId(P.S.receitas, bt.dataset.ftEd) }, mudou); }; });
    $$("[data-ft-rec]", r).forEach(function (bt) {
      bt.onclick = function () {
        P.q(P.sb.from("receitas").update({ recebido: true, recebido_em: A.isoLocal(new Date()) }).eq("id", bt.dataset.ftRec).select().single())
          .then(function (n) { P.trocar(P.S.receitas, n); return baixarBoletos(n.id, { recebido: true, recebido_em: n.recebido_em }, n); })
          .then(function (n) { A.avisar("✅ Recebido: " + dinheiro(n.valor), "ok"); mudou(); }).catch(P.falhou);
      };
    });
    $$("[data-ft-arq]", r).forEach(function (bt) { bt.onclick = function () { abrirArquivo(P.porId(P.S.receitas, bt.dataset.ftArq).arquivo); }; });
    $$("[data-ft-comp]", r).forEach(function (bt) { bt.onclick = function () { abrirArquivo(P.porId(P.S.receitas, bt.dataset.ftComp).comprovante_receb); }; });
    ligarExportar(r, ns);
  }
  // ---------------- por empresa (tomador): soma tudo automático ----------------
  function porEmpresa(ns) {
    var g = {};
    ns.slice().sort(function (a, b) { return b.emitida_em.localeCompare(a.emitida_em); }).forEach(function (n) {
      var k = chaveEmpresa(n), x = g[k] = g[k] || { nome: empresaDe(n), cnpj: n.tomador_cnpj || "", notas: [] };
      if (!x.cnpj && n.tomador_cnpj) x.cnpj = n.tomador_cnpj;
      x.notas.push(n);
    });
    return Object.keys(g).map(function (k) { var x = g[k]; x.T = soma(x.notas); return x; }).sort(function (a, b) { return b.T.bruto - a.T.bruto; });
  }
  function empresas(r, mudou, c) {
    var ns = notasFiltradas(), T = soma(ns), es = porEmpresa(ns);
    r.innerHTML = ladrilhos(T, ns.length) +
      (es.length ? '<div class="tabela-caixa"><table><thead><tr><th>Empresa</th><th class="num">Notas</th><th class="num">Bruto</th><th class="num">Impostos</th><th class="num">Líquido recebido</th><th class="num">Ficou</th><th class="num">A receber</th><th></th></tr></thead><tbody>' +
        es.map(function (x, i) {
          return "<tr><td><b>" + esc(x.nome) + "</b>" + (x.cnpj ? '<div class="peq mudo">' + esc(fmtCnpj(x.cnpj)) + "</div>" : "") + '</td><td class="num">' + x.notas.length +
            '</td><td class="num">' + dinheiro(x.T.bruto) + '</td><td class="num">' + dinheiro(x.T.imp) + '</td><td class="num">' + dinheiro(x.T.liq) + '</td><td class="num"><b>' + dinheiro(x.T.ficou) +
            '</b></td><td class="num">' + (x.T.areceber ? '<span class="selo atencao">' + dinheiro(x.T.areceber) + "</span>" : "—") + '</td><td><button class="peq" data-ft-emp="' + i + '">Ver notas</button></td></tr>';
        }).join("") + '<tr><td><b>Total</b></td><td class="num"><b>' + ns.length + '</b></td><td class="num"><b>' + dinheiro(T.bruto) + '</b></td><td class="num"><b>' + dinheiro(T.imp) + '</b></td><td class="num"><b>' + dinheiro(T.liq) +
        '</b></td><td class="num"><b>' + dinheiro(T.ficou) + '</b></td><td class="num"><b>' + dinheiro(T.areceber) + "</b></td><td></td></tr></tbody></table></div>" + botoesExportar()
        : '<div class="cartao vazio">Nenhuma nota de serviço neste período.</div>');
    $$("[data-ft-emp]", r).forEach(function (bt) {
      bt.onclick = function () { var x = es[Number(bt.dataset.ftEmp)]; filtro.aba = "notas"; filtro.busca = x.cnpj ? fmtCnpj(x.cnpj) : x.nome; ver(c, P); };
    });
    ligarExportar(r, ns);
  }
  // ---------------- exportar: PDF e planilha ----------------
  var NOME_PER = { mes: "este mês", mespassado: "mês passado", ano: "este ano", tudo: "todo o período" };
  function textoPeriodo() { return NOME_PER[filtro.periodo] + (filtro.sit === "areceber" ? " · a receber" : filtro.sit === "recebido" ? " · recebidas" : "") + (filtro.busca ? " · busca: " + filtro.busca : ""); }
  function csvNotas(ns) {
    var cel = function (x) { x = String(x === null || x === undefined ? "" : x); return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    var r2 = function (v) { return Number(v || 0).toFixed(2).replace(".", ","); };
    var linhas = [["Emissão", "Nº da nota", "Empresa (tomador)", "CNPJ", "Obra / cliente", "Serviço", "Valor bruto (R$)"].concat(RET.map(function (x) { return x[1] + " (R$)"; }),
      ["Total retido (R$)", "Líquido recebido (R$)", "Imposto da empresa (R$)", "Ficou para a empresa (R$)", "Situação", "Recebido em"])];
    ns.forEach(function (n) {
      var c = contas(n), rt = n.retencoes || {};
      linhas.push([A.dataSimples(n.emitida_em), n.numero_nota || "", empresaDe(n), fmtCnpj(n.tomador_cnpj), rotuloDe(n), n.descricao || "", r2(c.bruto)].concat(RET.map(function (x) { return r2(rt[x[0]]); }),
        [r2(c.ret), r2(c.liq), r2(c.emp), r2(c.ficou), n.recebido ? "recebido" : "a receber", n.recebido_em ? A.dataSimples(n.recebido_em) : ""]));
    });
    var T = soma(ns);
    linhas.push(["TOTAL", "", "", "", "", "", r2(T.bruto)].concat(RET.map(function () { return ""; }), [r2(T.ret), r2(T.liq), r2(T.emp), r2(T.ficou), "", ""]));
    var csv = "\ufeff" + linhas.map(function (l) { return l.map(cel).join(";"); }).join("\r\n");
    P.baixar(new Blob([csv], { type: "text/csv;charset=utf-8" }), "notas-emitidas-" + A.isoLocal(new Date()) + ".csv");
  }
  function tx(v) {
    return String(v === null || v === undefined ? "" : v).replace(/[−–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[\u00a0\u202f]/g, " ").replace(/[^\x00-\xff]/g, "").trim();
  }
  function pdfNotas(ns, botao) {
    A.ocupado(botao, true, "Gerando...");
    P.carregarJsPdf().then(function (JsPDF) {
      var doc = new JsPDF({ unit: "mm", format: "a4", orientation: "landscape" }), L = 12, R = 285, y = 16, E = A.CFG.EMPRESA || {}, T = soma(ns);
      var din = function (v) { return tx(A.dinheiro(Number(v) || 0)); };
      function nova(alt) { if (y + alt > 192) { doc.addPage(); y = 16; return true; } return false; }
      doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(20, 50, 92); doc.text(tx(E.nome || "AGE Elétrica e Pintura"), L, y);
      doc.setFontSize(12); doc.setTextColor(20, 20, 20); doc.text("NOTAS FISCAIS EMITIDAS", R, y, { align: "right" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(9);
      doc.text(tx([E.documento, E.telefone, E.email].filter(Boolean).join("  ·  ")), L, y + 5);
      doc.text(tx("Período: " + textoPeriodo()), R, y + 5, { align: "right" }); doc.text(tx("Emitido em " + A.data(new Date())), R, y + 9.6, { align: "right" });
      y += 13; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.7); doc.line(L, y, R, y); y += 7;
      // resumo
      var caixas = [["Valor bruto", T.bruto], ["Impostos retidos", T.ret], ["Imposto da empresa", T.emp], ["Ficou para a empresa", T.ficou], ["A receber", T.areceber], ["Recebido", T.recebido]], w = (R - L) / caixas.length;
      caixas.forEach(function (cx, i) {
        doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(90); doc.text(tx(cx[0]), L + i * w + 1, y);
        doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(20, 20, 20); doc.text(din(cx[1]), L + i * w + 1, y + 6);
      });
      y += 14;
      function tabela(titulo, cols, linhas, total) {
        nova(20); doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(20, 50, 92); doc.text(tx(titulo), L, y); y += 6;
        var cab = function () { doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(90); cols.forEach(function (c2) { doc.text(tx(c2[1]), c2[0], y, { align: c2[2] }); }); y += 2; doc.setDrawColor(200); doc.setLineWidth(0.3); doc.line(L, y, R, y); y += 4; doc.setTextColor(20, 20, 20); };
        cab();
        linhas.concat(total ? [total] : []).forEach(function (l, li) {
          var ult = total && li === linhas.length;
          doc.setFont("helvetica", ult ? "bold" : "normal"); doc.setFontSize(8.5);
          var partes = l.map(function (v, i) { return cols[i][3] ? doc.splitTextToSize(tx(v), cols[i][3]) : [tx(v)]; });
          var alt = Math.max.apply(null, partes.map(function (x) { return x.length; })) * 3.8 + 2;
          if (nova(alt)) cab();
          doc.setFont("helvetica", ult ? "bold" : "normal"); doc.setFontSize(8.5);
          partes.forEach(function (pt, i) { doc.text(pt, cols[i][0], y, { align: cols[i][2] }); });
          y += alt - 2; doc.setDrawColor(225); doc.setLineWidth(0.2); doc.line(L, y - 1.4, R, y - 1.4); y += 3;
        });
        y += 4;
      }
      var es = porEmpresa(ns);
      tabela("Por empresa", [[L + 1, "EMPRESA", "left", 90], [L + 95, "CNPJ", "left"], [152, "NOTAS", "right"], [180, "BRUTO", "right"], [205, "IMPOSTOS", "right"], [232, "LÍQUIDO", "right"], [258, "FICOU", "right"], [R - 1, "A RECEBER", "right"]],
        es.map(function (x) { return [x.nome, fmtCnpj(x.cnpj), String(x.notas.length), din(x.T.bruto), din(x.T.imp), din(x.T.liq), din(x.T.ficou), din(x.T.areceber)]; }),
        ["TOTAL", "", String(ns.length), din(T.bruto), din(T.imp), din(T.liq), din(T.ficou), din(T.areceber)]);
      tabela("Notas", [[L + 1, "EMISSÃO", "left"], [L + 20, "Nº", "left"], [L + 38, "EMPRESA / SERVIÇO", "left", 92], [170, "BRUTO", "right"], [193, "RETIDO", "right"], [216, "LÍQUIDO", "right"], [238, "IMP. EMPRESA", "right"], [260, "FICOU", "right"], [R - 1, "SITUAÇÃO", "right"]],
        ns.map(function (n) { var c = contas(n); return [A.dataSimples(n.emitida_em), n.numero_nota || "-", (ehAvulso(n) ? "[avulso] " : "") + empresaDe(n) + (n.descricao ? " - " + String(n.descricao).slice(0, 90) : ""), din(c.bruto), din(c.ret), din(c.liq), din(c.emp), din(c.ficou), n.recebido ? "recebido" + (n.recebido_em ? " " + A.dataSimples(n.recebido_em).slice(0, 5) : "") : "a receber"]; }),
        ["", "", "TOTAL", din(T.bruto), din(T.ret), din(T.liq), din(T.emp), din(T.ficou), ""]);
      var n = doc.getNumberOfPages();
      for (var pg = 1; pg <= n; pg++) { doc.setPage(pg); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(130); doc.text(tx((E.nome || "AGE") + " - notas fiscais emitidas  ·  página " + pg + " de " + n), 148.5, 203, { align: "center" }); }
      P.baixar(doc.output("blob"), "notas-emitidas-" + A.isoLocal(new Date()) + ".pdf");
      A.ocupado(botao, false);
    }).catch(function (e) { A.ocupado(botao, false); P.falhou(e); });
  }
  // arquivo da nota guardado numa pasta por CNPJ do tomador: admin/notas/<cnpj>/<emissão>-<nº>-<id>.<ext>
  function caminhoNota(d, ext) {
    var c = dig(d.tomador_cnpj); if (c.length !== 14 && c.length !== 11) c = "sem-cnpj";
    return "admin/notas/" + c + "/" + (d.emitida_em || A.isoLocal(new Date())) + "-" + (dig(d.numero_nota) || "sem-numero") + "-" + A.uuid() + "." + ext;
  }
  // 📥 Notas e orçamentos: cada arquivo é lido e vai para o seu destino (nota → Notas e resultado; orçamento da AGE → guardado por CNPJ). O que não for um dos dois é recusado.
  function separarNotasOrcamentos(fs, depois) {
    var itens = [], j = A.janela('<div id="sp-st" class="peq">📖 Separando os arquivos...</div><div id="sp-res"></div>', { titulo: "📥 Notas e orçamentos", larga: true, fixa: true }), el = j.el;
    fs.reduce(function (pr, f, i) {
      return pr.then(function () {
        $("#sp-st", el).textContent = "📖 Lendo " + (i + 1) + " de " + fs.length + ": " + (f.name || "arquivo") + "...";
        return window.AGE_PAG.lerArquivo(f).then(function (r) {
          var d = lerNFSe(r.texto, r.pecas), t = r.texto || "", it = { f: f, tipo: "", motivo: "" };
          if (ehNFSe(d, t)) it.tipo = "nota";
          else if (window.AGE_ORCARQ && window.AGE_ORCARQ.reconhece(t)) it.tipo = "orcamento";
          else it.motivo = motivoRecusa(d, t) || "Não é nota fiscal de serviço nem orçamento da AGE";
          itens.push(it);
        }, function () { itens.push({ f: f, tipo: "", motivo: "Não consegui ler o arquivo" }); });
      });
    }, Promise.resolve()).then(function () {
      var notas = itens.filter(function (x) { return x.tipo === "nota"; }), orcs = itens.filter(function (x) { return x.tipo === "orcamento"; }), nao = itens.filter(function (x) { return !x.tipo; });
      var h = '<div class="cartao">🧾 <b>' + notas.length + " nota(s) fiscal(is)</b> → Notas e resultado<br>📐 <b>" + orcs.length + " orçamento(s)</b> → guardados por CNPJ do cliente" +
        (nao.length ? '<br>⛔ <b>' + nao.length + " recusado(s)</b> (não é nota nem orçamento):" : "") + "</div>" +
        (nao.length ? '<div class="aviso erro">' + nao.map(function (x) { return esc(x.f.name || "arquivo") + " — " + esc(x.motivo); }).join("<br>") + "</div>" : "") +
        '<div class="acoes">' + (notas.length || orcs.length ? '<button class="prim" id="sp-ir">Continuar ▸</button>' : "") + '<button id="sp-fechar">Fechar</button></div>';
      $("#sp-st", el).textContent = "Pronto."; $("#sp-res", el).innerHTML = h; $("#sp-fechar", el).onclick = j.fechar;
      if (!$("#sp-ir", el)) return;
      $("#sp-ir", el).onclick = function () {
        j.fechar();
        var irOrc = function () { if (orcs.length) window.AGE_ORCARQ.lerArquivos(P, orcs.map(function (x) { return x.f; }), depois); else if (depois) depois(); };
        if (notas.length > 1) lote(notas.map(function (x) { return x.f; }), irOrc);
        else if (notas.length === 1) receber(notas[0].f, irOrc);
        else irOrc();
      };
    });
  }
  // 📁 Por CNPJ: todas as notas separadas pelo CNPJ do tomador, com o arquivo de cada uma (e aviso das que estão sem arquivo)
  function arquivoPorCnpj() {
    var g = {};
    (P.S.receitas || []).filter(function (n) { return !n.avulso; }).forEach(function (n) {
      var c = dig(n.tomador_cnpj), k = c || "sem-cnpj"; (g[k] = g[k] || { nome: n.cliente || "", itens: [] }).itens.push(n); if (!g[k].nome) g[k].nome = n.cliente || "";
    });
    var ks = Object.keys(g).sort(function (a, b) { return a === "sem-cnpj" ? 1 : b === "sem-cnpj" ? -1 : g[a].nome.localeCompare(g[b].nome); });
    var h = ks.map(function (k) {
      var it = g[k].itens.sort(function (a, b) { return String(b.emitida_em).localeCompare(String(a.emitida_em)); }), semArq = it.filter(function (n) { return !n.arquivo; }).length;
      var tot = it.reduce(function (t, n) { return t + (Number(n.valor_bruto) || Number(n.valor) || 0); }, 0);
      return '<details open><summary><b>' + (k === "sem-cnpj" ? "Sem CNPJ na nota" : esc(fmtCnpj(k)) + " · " + esc(g[k].nome)) + "</b> · " + it.length + " nota(s) · bruto " + dinheiro(tot) + (semArq ? ' · <span style="color:#b91c1c">⚠️ ' + semArq + " sem arquivo</span>" : "") + "</summary>" +
        '<table class="tabela"><tbody>' + it.map(function (n) {
          return "<tr><td>" + esc("nº " + (n.numero_nota || "-")) + "</td><td>" + esc(A.dataSimples(n.emitida_em)) + "</td><td>" + dinheiro(Number(n.valor_bruto) || Number(n.valor) || 0) + "</td><td>" + (n.recebido ? "✅" : "⏳") + "</td><td>" + (n.arquivo ? '<button class="peq" data-pc-arq="' + n.id + '">🧾 Abrir</button>' : "sem arquivo") + "</td></tr>";
        }).join("") + "</tbody></table></details>";
    }).join("") || '<p class="mudo">Nenhuma nota lançada.</p>';
    var O = window.AGE_ORCARQ;
    (O ? O.carregar(P) : Promise.resolve()).then(function () {
      var cf = O ? O.conferir() : null, ho = "";
      if (cf) {
        var orcs = O.itens().slice().sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); });
        ho = '<h4 style="margin:10px 0 4px">📐 Orçamentos guardados</h4>' + (orcs.length ? '<table class="tabela"><tbody>' + orcs.map(function (o) {
          var par = cf.casados.filter(function (x) { return x.o.id === o.id; })[0];
          return "<tr><td>" + esc(o.cliente) + '<br><span class="peq mudo">' + esc(fmtCnpj(o.cnpj) || "sem CNPJ") + "</span></td><td>" + esc(A.dataSimples(o.data)) + "</td><td>" + dinheiro(o.valor) + "</td><td>" + esc(o.descricao || "") + "</td><td>" +
            (par ? "✅ nota nº " + esc(par.n.numero_nota || "-") : '<b style="color:#b91c1c">sem nota</b>') + "</td><td>" + (o.arquivo ? '<button class="peq" data-pc-orc="' + o.id + '">📐 Abrir</button>' : "sem arquivo") + "</td></tr>";
        }).join("") + "</tbody></table>" : '<p class="mudo peq">Nenhum orçamento guardado.</p>') +
          (cf.notasSemOrc.length ? '<p class="peq"><b>Notas sem orçamento:</b> ' + cf.notasSemOrc.map(function (n) { return "nº " + esc(n.numero_nota || "-") + " (" + dinheiro(Number(n.valor_bruto) || Number(n.valor) || 0) + ")"; }).join(" · ") + "</p>" : "");
      }
      var j = A.janela('<p class="peq mudo" style="margin-top:0">O arquivo de cada nota e de cada orçamento é guardado sozinho ao lançar, na pasta do CNPJ do cliente.</p>' + h + ho, { titulo: "📁 Notas e orçamentos por CNPJ", larga: true });
      $$("[data-pc-arq]", j.el).forEach(function (bt) { bt.onclick = function () { abrirArquivo(P.porId(P.S.receitas, bt.dataset.pcArq).arquivo); }; });
      $$("[data-pc-orc]", j.el).forEach(function (bt) { bt.onclick = function () { var o = O.itens().filter(function (x) { return x.id === bt.dataset.pcOrc; })[0]; if (o) abrirArquivo(o.arquivo); }; });
    });
  }
  function abrirArquivo(cam) {
    var w = window.open("", "_blank");
    P.q(P.sb.storage.from("fotos").createSignedUrls([cam], 600)).then(function (l) { var u = l && l[0] && l[0].signedUrl; if (w) { if (u) w.location = u; else w.close(); } if (!u) A.avisar("Arquivo não encontrado.", "erro"); })
      .catch(function (e) { if (w) w.close(); P.falhou(e); });
  }

  // ---------------- 💰 recebi um depósito: acha a nota (ou as notas) com o mesmo valor e marca como recebida ----------------
  // quem pagou (parte "Origem" / "Pagador" / "De" do comprovante) e o CNPJ/CPF dele
  function pagadorDe(texto) {
    var ls = String(texto || "").split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean), r = {};
    var ROT = /^(origem|pagador|quem pagou|dados do pagador|de|remetente|enviado por|pago por|recebido de|transferido por|depositante|nome do pagador)\b[:\s-]*/i;
    var DOC = /\d{2}\.?\d{3}\.?\d{3}\s?\/\s?\d{4}\s?-?\s?\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}/;
    // CPF/CNPJ de quem pagou: o primeiro nas linhas depois do rótulo (pode estar na linha de baixo de "CPF ou CNPJ")
    var docDepois = function (i0) {
      for (var k2 = i0; k2 < Math.min(ls.length, i0 + 8); k2++) {
        if (k2 > i0 && /^(destino|para|recebedor|favorecido|destinat)/i.test(ls[k2])) break;
        var m = ls[k2].match(DOC); if (m) return dig(m[0]);
      }
      return "";
    };
    for (var i = 0; i < ls.length && !r.nome; i++) {
      if (!ROT.test(ls[i])) continue;
      if (!r.doc) r.doc = docDepois(i);
      var resto = ls[i].replace(ROT, "").replace(/^nome\b[:\s]*/i, "");
      if (/[A-Za-zÀ-ú]{3,}\s+[A-Za-zÀ-ú]{2,}/.test(resto)) { r.nome = resto; break; }
      for (var k = i + 1; k < Math.min(ls.length, i + 6); k++) {
        if (/^(destino|para|recebedor|favorecido|destinat)/i.test(ls[k])) break;
        var x = ls[k].replace(/^nome\b[:\s]*/i, "");
        if (/^(cpf|cnpj)\b/i.test(x)) { if (!r.doc) r.doc = dig(x); continue; }
        if (/[A-Za-zÀ-ú]{3,}\s+[A-Za-zÀ-ú]{2,}/.test(x) && !/institui|banco|ag[eê]ncia|conta|chave|tipo|valor|data/i.test(x)) { r.nome = x; break; }
      }
    }
    return r;
  }
  function mesmaEmpresa(n, pg) {
    if (!pg) return false;
    var d = dig(pg.doc), dn = dig(n.tomador_cnpj);
    if (d.length >= 8 && dn.length >= 8 && (dn.indexOf(d) >= 0 || d.indexOf(dn) >= 0)) return true;
    var a = norm(pg.nome).split(" ").filter(function (w) { return w.length >= 4; }), b = " " + norm(empresaDe(n)) + " ";
    return a.length > 0 && a.some(function (w) { return b.indexOf(" " + w + " ") >= 0; });
  }
  // notas a receber cujo líquido bate com o depósito: uma só, ou 2/3 notas da mesma empresa que somam o valor
  function casar(valor, pg, fora) {   // fora: ids de notas já escolhidas (lote de comprovantes)
    var abertas = (P.S.receitas || []).filter(function (n) { return !n.recebido && !(fora && fora[n.id]); }), tol = 0.05, out = [];
    abertas.forEach(function (n) { if (Math.abs(contas(n).liq - valor) <= tol) out.push([n]); });
    var grupos = {};
    abertas.forEach(function (n) { var k = chaveEmpresa(n); (grupos[k] = grupos[k] || []).push(n); });
    Object.keys(grupos).forEach(function (k) {
      var g = grupos[k].slice(0, 25);
      for (var i = 0; i < g.length; i++) for (var j = i + 1; j < g.length; j++) {
        var s2 = contas(g[i]).liq + contas(g[j]).liq;
        if (Math.abs(s2 - valor) <= tol) out.push([g[i], g[j]]);
        for (var m = j + 1; m < g.length; m++) if (Math.abs(s2 + contas(g[m]).liq - valor) <= tol) out.push([g[i], g[j], g[m]]);
      }
    });
    out.forEach(function (g) { g.sort(function (a, b) { return String(a.emitida_em).localeCompare(String(b.emitida_em)) || (Number(a.numero_nota) || 0) - (Number(b.numero_nota) || 0); }); });
    // primeiro o que é da empresa que pagou, depois uma nota só, depois a mais antiga
    return out.sort(function (a, b) {
      return (mesmaEmpresa(b[0], pg) - mesmaEmpresa(a[0], pg)) || (a.length - b.length) || String(a[0].emitida_em).localeCompare(String(b[0].emitida_em));
    }).slice(0, 8);
  }
  // "impressão digital" do comprovante: o mesmo arquivo (ou o mesmo texto) mandado de novo é reconhecido mesmo sem o ID do Pix
  function impressao(dado) {
    var fazer = function (buf) { return window.crypto && crypto.subtle ? crypto.subtle.digest("SHA-256", buf).then(function (h) { return Array.prototype.map.call(new Uint8Array(h), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }) : Promise.resolve(null); };
    if (typeof dado === "string") return fazer(new TextEncoder().encode(dado.replace(/\s+/g, " ").trim().toLowerCase())).catch(function () { return null; });
    return dado.arrayBuffer().then(fazer).catch(function () { return null; });
  }
  // o mesmo comprovante já deu baixa em alguma nota?
  function jaUsado(d) {
    var idN = String(d.id || "").replace(/\s/g, "").toUpperCase();
    // outra foto do mesmo comprovante: o leitor pode trocar 1 ou 2 letras do ID (O/0, I/1)
    var quase = function (a2, b2) { if (!a2 || !b2 || a2.length !== b2.length || a2.length < 20) return a2 === b2 && !!a2; var dif = 0; for (var k = 0; k < a2.length; k++) if (a2[k] !== b2[k] && ++dif > 2) return false; return true; };
    return (P.S.receitas || []).filter(function (n) { return (idN && quase(String(n.deposito_id || "").toUpperCase(), idN)) || (d.hash && n.deposito_hash === d.hash); });
  }
  function htmlUsado(us) {
    return '<div class="aviso erro" id="dp-usado"><b>⛔ Este comprovante já foi usado</b> e não pode ser aceito de novo.<br>' + us.map(function (n) {
      return (ehAvulso(n) ? "Recebimento avulso" : "Nota " + esc(n.numero_nota || "s/ nº")) + " · " + esc(empresaDe(n)) + " · " + dinheiro(Number(n.valor_recebido) || contas(n).liq) + (n.recebido_em ? " · recebido em " + esc(A.dataSimples(n.recebido_em)) : "");
    }).join("<br>") + "</div>";
  }
  // ---------------- vários comprovantes de uma vez: cada um acha a sua nota ----------------
  function subirComp(f, data) {
    if (!f) return Promise.resolve(null);
    var ehImg = /^image\//.test(f.type || "image/jpeg");
    var pr = ehImg ? A.prepararFoto(f, [], 1600).then(function (bl) { return { bl: bl, ext: "jpg", tipo: "image/jpeg" }; }) : Promise.resolve({ bl: f, ext: "pdf", tipo: "application/pdf" });
    return pr.then(function (a) {
      var cam = "admin/receitas/deposito-" + (data || A.isoLocal(new Date())) + "-" + A.uuid() + "." + a.ext;
      return P.q(P.sb.storage.from("fotos").upload(cam, a.bl, { contentType: a.tipo })).then(function () { return cam; });
    }).catch(function () { return null; });
  }
  // ---------------- 🏦 extrato do banco (PDF): as entradas viram "comprovantes" para dar baixa nas notas ----------------
  function pareceExtrato(t) { return /lan[cç]amentos\s+do\s+per[ií]odo|saldo\s+anterior|extrato\s+(de\s+)?conta|entradas\s+e\s+sa[ií]das/i.test(String(t || "")); }
  // todas as páginas do PDF com a posição de cada texto (o extrato do mês tem várias páginas)
  function pecasTodas(f) {
    return f.arrayBuffer().then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; }).then(function (doc) {
      var ps = [], seq = Promise.resolve();
      for (var n = 1; n <= doc.numPages; n++) (function (n) {
        seq = seq.then(function () { return doc.getPage(n); }).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
          tc.items.forEach(function (it) { ps.push({ s: it.str, x: it.transform[4], y: it.transform[5] - (n - 1) * 2000, w: it.width || 0 }); });
        });
      })(n);
      return seq.then(function () { return ps; });
    });
  }
  // colunas Data · Lançamentos/Histórico · Razão Social · CNPJ/CPF · Valor · Saldo, pela posição; devolve as entradas (créditos)
  function extratoDoPdf(pecas) {
    var P2 = [];
    // alguns PDFs juntam colunas vizinhas num pedaço só ("09/09/2026 PIX RECEBIDO", "Valor (R$) Saldo (R$)"): separa, estimando a posição de cada parte
    pecas.forEach(function (p) {
      var t = String(p.s).trim(); if (!t) return;
      var partes = [], m;
      if ((m = t.match(/^(\d{2}\/\d{2}(?:\/\d{2,4})?)\s+(.+)$/))) partes = [m[1], m[2]];
      else if ((m = t.match(/^(valor[^]*?)\s+(saldo.*)$/i))) partes = [m[1], m[2]];
      else partes = [t];
      var pos = 0;
      partes.forEach(function (pt) { var i = t.indexOf(pt, pos); P2.push({ s: pt, x: p.x + (p.w || 0) * (i / t.length), y: p.y, w: (p.w || 0) * (pt.length / t.length) }); pos = i + pt.length; });
    });
    // cabeçalhos (um por página): "Data" com "Valor" na mesma linha
    var heads = P2.filter(function (p) { return /^data$/i.test(p.s) && P2.some(function (q) { return Math.abs(q.y - p.y) < 3 && /^valor/i.test(q.s); }); }).map(function (hd) {
      var mesma = function (re) { return P2.filter(function (q) { return Math.abs(q.y - hd.y) < 3 && re.test(q.s); })[0] || null; };
      var H = { y: hd.y, data: hd, desc: mesma(/^(lan[cç]amentos?|hist[oó]rico|descri[cç][aã]o)/i), nome: mesma(/^(raz[aã]o\s+social|nome|favorecido|pagador|remetente)/i), doc: mesma(/^(cnpj|cpf)/i),
        valor: mesma(/^valor/i), saldo: mesma(/^saldo/i) };
      H.cols = ["data", "desc", "nome", "doc", "valor", "saldo"].filter(function (k) { return H[k]; }).map(function (k) { return { k: k, x: H[k].x }; }).sort(function (q, r) { return q.x - r.x; });
      return H;
    }).filter(function (H) { return H.desc && H.valor; }).sort(function (q, r) { return r.y - q.y; });
    if (!heads.length) return null;
    var headDe = function (y) { return heads.filter(function (H) { return H.y > y + 2; }).sort(function (q, r) { return q.y - r.y; })[0] || null; };   // o cabeçalho logo acima
    var colTexto = function (H, p) { var c = null; H.cols.forEach(function (x) { if (x.x <= p.x + 4) c = x.k; }); return c; };
    var DIN = /^[-+]?\s?(?:R\$\s?)?\d{1,3}(?:\.\d{3})*,\d{2}\s?[-DC+]?$/i;
    var linhas = P2.filter(function (p) { var H = headDe(p.y); return H && /^\d{2}\/\d{2}(\/\d{2,4})?$/.test(p.s) && Math.abs(p.x - H.data.x) < 15; }).sort(function (q, r) { return r.y - q.y; })
      .map(function (d) { return { y: d.y, H: headDe(d.y), dataP: d, data: d.s, desc: [], nome: [], doc: [], nums: [], valor: null, neg: false }; });
    // linha de cada texto: a da mesma altura, ou (continuação) a última data acima dele, antes da próxima
    var deLinha = function (p) {
      var mesmaL = linhas.filter(function (l) { return Math.abs(l.y - p.y) < 3.5; })[0];
      if (mesmaL) return { l: mesmaL, cont: false };
      // texto em 2 linhas centralizado na data (Itaú: metade acima, metade abaixo): vai para a data mais perto
      var H1 = headDe(p.y), perto = linhas.filter(function (l) { return l.H === H1 && Math.abs(l.y - p.y) < 16; }).sort(function (q, r) { return Math.abs(q.y - p.y) - Math.abs(r.y - p.y); })[0];
      if (perto) return { l: perto, cont: true };
      var acima = linhas.filter(function (l) { return l.y > p.y && l.y - p.y < 45 && l.H === H1; }).sort(function (q, r) { return q.y - r.y; })[0];
      return acima ? { l: acima, cont: true } : null;
    };
    P2.sort(function (q, r) { return r.y - q.y || q.x - r.x; }).forEach(function (p) {
      var H = headDe(p.y); if (!H) return;
      var x = deLinha(p); if (!x) return;
      var l = x.l;
      if (p === l.dataP) return;
      if (DIN.test(p.s)) { if (!x.cont) l.nums.push(p); return; }
      var k = colTexto(H, p);
      if (k === "doc") l.doc.push(p.s); else if (k === "nome") l.nome.push(p.s); else if (k === "desc" || (k === "data" && !x.cont)) l.desc.push(p.s);
    });
    var iso = function (t) { var m = t.match(/^(\d{2})\/(\d{2})(?:\/(\d{2,4}))?$/); if (!m) return null; var a = m[3] ? (m[3].length === 2 ? "20" + m[3] : m[3]) : String(new Date().getFullYear()); return a + "-" + m[2] + "-" + m[1]; };
    var out = { creditos: [], debitos: 0, ignorados: 0, saidas: [] };
    linhas.forEach(function (l) {
      var ns = l.nums.sort(function (a, b) { return a.x - b.x; }), saldoAntes = l.H.saldo ? l.H.saldo.x + 5 : 1e9;
      var v = ns.length > 1 ? ns[0] : ns.length === 1 && ns[0].x + ns[0].w <= saldoAntes ? ns[0] : null;
      if (v) { l.valor = Math.abs(A.lerNumero(v.s)); l.neg = /^-|-$|D$/i.test(v.s.replace(/\s/g, "")); }
      // CNPJ/CPF grudado na razão social
      var nomeTxt = l.nome.join(" "), md = nomeTxt.match(/\d{2}\.?\d{3}\.?\d{3}\s?\/\s?\d{4}-?\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}/);
      if (md) { l.doc.push(md[0]); l.nome = [nomeTxt.replace(md[0], " ")]; }
      var desc = l.desc.join(" ").replace(/\s+/g, " ").trim();
      if (!(l.valor > 0) || /^saldo|saldo\s+(anterior|em\s+conta|do\s+dia|final)/i.test(desc)) return;
      if (l.neg) {
        out.debitos++;
        var nomeS = l.nome.join(" ").replace(/\s+/g, " ").trim(), descS = desc;
        // alguns Pix antigos vêm sem a coluna "Razão Social": o nome (cortado, ex. "ANTONIO CARL") fica no fim da descrição ("PIX ENVIADO PIX ENVIADO ANTONIO CARL")
        var mT = !nomeS && desc.match(/^PIX ENVIADO\s+PIX ENVIADO\s+(.+)$/i);
        if (mT) { nomeS = mT[1].trim(); descS = "PIX ENVIADO"; }
        out.saidas.push({ data: iso(l.data), desc: descS, nome: nomeS, doc: dig(l.doc.join("")), valor: l.valor, cortado: !!mT });
        return;
      }
      if (/rendimento|rend\s+pago|aplic|resgate|juros|^est\b|estorno|devolu/i.test(desc)) { out.ignorados++; return; }   // não é pagamento de cliente
      out.creditos.push({ data: iso(l.data), desc: desc, nome: l.nome.join(" ").replace(/\s+/g, " ").trim(), doc: dig(l.doc.join("")), valor: l.valor });
    });
    return out;
  }
  function loteDepositos(fs, depois) {
    var itens = [], extratos = [], compCache = [], abertoSem = false;
    var j = A.janela('<div id="ld-st" class="peq">📖 Lendo os comprovantes...</div><div id="ld-res"></div>', { titulo: "💰 Comprovantes e extrato", larga: true, fixa: true });
    // extrato: cada ENTRADA vira uma linha (as saídas são ignoradas); a impressão digital é a da própria linha do extrato
    function linhasDoExtrato(it, f) {
      return pecasTodas(f).then(function (pecas) {
        var ex = extratoDoPdf(pecas), pos = itens.indexOf(it);
        if (!ex) { it.motivoFixo = "Não consegui ler as colunas deste extrato"; return; }
        extratos.push({ nome: f.name, entradas: ex.creditos.length, saidas: ex.debitos, ignorados: ex.ignorados });
        if (!ex.creditos.length) { it.motivoFixo = "Extrato sem entradas (créditos) no período"; return; }
        itens.splice(pos, 1);
        return Promise.all(ex.creditos.map(function (c) {
          return impressao("EXTRATO|" + c.data + "|" + c.valor.toFixed(2) + "|" + c.desc + "|" + c.nome + "|" + c.doc).then(function (h) {
            itens.push({ f: { name: "🏦 " + [c.desc, c.nome].filter(Boolean).join(" · ") }, extrato: true, img: f, valor: c.valor, data: c.data, id: null, hash: h, pg: { nome: c.nome || c.desc, doc: c.doc } });
          });
        }));
      });
    }
    // o mesmo arquivo (o extrato) é guardado uma vez só para todas as linhas
    function subirUmaVez(f, data) {
      var x = compCache.filter(function (c) { return c.f === f; })[0];
      if (!x) { x = { f: f, p: subirComp(f, data) }; compCache.push(x); }
      return x.p;
    }
    var el = j.el;
    fs.reduce(function (pr, f, i) {
      return pr.then(function () {
        $("#ld-st", el).textContent = "📖 Lendo " + (i + 1) + " de " + fs.length + ": " + (f.name || "comprovante") + "... (foto pode levar até 1 minuto)";
        var it = { f: f };
        itens.push(it);
        return impressao(f).then(function (h) {
          it.hash = h;
          return window.AGE_PAG.lerArquivo(f).then(function (r) {
            if ((/pdf/.test(f.type) || /\.pdf$/i.test(f.name || "")) && pareceExtrato(r.texto)) return linhasDoExtrato(it, f);
            var px = window.AGE_PAG.lerPix(r.texto);
            it.valor = px.valor; it.data = px.data; it.id = px.id ? String(px.id).replace(/\s/g, "").toUpperCase() : null; it.pg = pagadorDe(r.texto); it.img = r.imagem || f;
          });
        }).catch(function () { it.erro = true; });
      });
    }, Promise.resolve()).then(function () {
      // cada comprovante pega a sua nota, do mais antigo para o mais novo, sem repetir nota nem comprovante
      var fora = {}, vistos = [];
      itens.slice().sort(function (a, b) { return String(a.data || "9").localeCompare(String(b.data || "9")); }).forEach(function (it) {
        if (it.motivoFixo) { it.motivo = it.motivoFixo; return; }
        if (it.erro) { it.motivo = "Não consegui ler o comprovante"; return; }
        if (!(it.valor > 0)) { it.motivo = "Não achei o valor"; return; }
        // comprovante sem o ID da transação (print cortado) não dá para conferir se já foi usado: recusa (extrato não tem ID e segue)
        if (!it.extrato && !it.id) { it.motivo = "Sem o ID da transação: o print está cortado. Envie o comprovante completo (role a tela até o fim) ou o PDF"; return; }
        var us = jaUsado({ id: it.id, hash: it.hash });
        if (us.length) { it.motivo = "Comprovante já usado (" + (ehAvulso(us[0]) ? "avulso" : "nota " + (us[0].numero_nota || "s/ nº")) + ")"; return; }
        if (vistos.some(function (v) { return (it.hash && v.hash === it.hash) || (it.id && v.id === it.id); })) { it.motivo = "Comprovante repetido neste lote"; return; }
        // entrada do extrato que já teve baixa pelo comprovante (mesmo valor no mesmo dia)
        var jb = it.extrato && (P.S.receitas || []).filter(function (n) { return n.recebido && n.recebido_em === it.data && Math.abs((Number(n.valor_recebido) || contas(n).liq) - it.valor) < 0.01; })[0];
        if (jb) { it.motivo = "Já baixado (" + (ehAvulso(jb) ? "avulso" : "nota " + (jb.numero_nota || "s/ nº")) + ", mesmo valor e dia)"; return; }
        vistos.push(it);
        it.ops = casar(it.valor, it.pg, fora);
        if (it.ops.length) { it.esc = 0; it.usar = true; it.ops[0].forEach(function (n) { fora[n.id] = 1; }); }
        else it.semNota = true;
      });
      desenhar();
    });
    function nomeOp(g) { return g.map(function (n) { return "Nota " + (n.numero_nota || "s/ nº"); }).join(" + ") + " · " + empresaDe(g[0]) + " · " + dinheiro(g.reduce(function (t, n) { return t + contas(n).liq; }, 0)); }
    function desenhar() {
      var marcados = itens.filter(function (it) { return it.usar && !it.salvo; }), tot = marcados.reduce(function (t, it) { return t + it.valor; }, 0);
      $("#ld-st", el).innerHTML = (extratos.length ? extratos.map(function (x) { return "🏦 " + esc(x.nome || "extrato") + ": " + x.entradas + " entrada(s) de clientes · " + x.saidas + " saída(s) e " + x.ignorados + " rendimento(s)/estorno(s) ignorados"; }).join("<br>") + "<br>" : "") +
        itens.length + " lançamento(s) · <b>" + itens.filter(function (it) { return it.ops && it.ops.length; }).length + "</b> com nota que bate" +
        (itens.some(function (it) { return it.semNota; }) ? " · " + itens.filter(function (it) { return it.semNota; }).length + " sem nota com esse valor" : "") +
        (itens.some(function (it) { return it.motivo; }) ? " · " + itens.filter(function (it) { return it.motivo; }).length + " ficam de fora" : "");
      var cabT = '<div class="tabela-caixa"><table><thead><tr><th></th><th>Comprovante</th><th>Data</th><th class="num">Valor</th><th>Quem pagou</th><th>Dá baixa em</th></tr></thead><tbody>';
      var linhaLd = function (it, i) {
          var cel;
          if (it.salvo) cel = '<span class="selo bom">✅ ' + esc(it.salvo) + "</span>";
          else if (it.motivo) cel = '<span class="selo ' + (/já usado|repetido|já baixado/i.test(it.motivo) ? "atencao" : "critico") + '" style="white-space:normal;display:inline-block;max-width:260px;line-height:1.3">' + esc(it.motivo) + "</span>";
          else if (it.semNota) cel = '<span class="selo atencao">Nenhuma nota a receber com esse valor</span><label class="marca-linha peq" style="margin-top:4px"><input type="checkbox" data-ld-av="' + i + '"' + (it.usar ? " checked" : "") + "> lançar como recebimento avulso</label>";
          else cel = (it.ops.length > 1 ? '<select data-ld-op="' + i + '">' + it.ops.map(function (g, k) { return '<option value="' + k + '"' + (k === it.esc ? " selected" : "") + ">" + esc(nomeOp(g)) + "</option>"; }).join("") + "</select>" :
            "<b>" + esc(nomeOp(it.ops[0])) + "</b>") + (mesmaEmpresa(it.ops[it.esc][0], it.pg) ? ' <span class="selo bom">mesma empresa que pagou</span>' : "");
          return "<tr" + (it.motivo ? ' class="mudo"' : "") + "><td>" + (it.motivo || it.salvo || it.semNota ? "" : '<input type="checkbox" data-ld="' + i + '"' + (it.usar ? " checked" : "") + ' aria-label="Dar baixa">') + "</td>" +
            '<td class="peq">' + esc(it.f.name || "") + "</td><td>" + esc(it.data ? A.dataSimples(it.data) : "—") + '</td><td class="num"><b>' + (it.valor ? dinheiro(it.valor) : "—") + "</b></td><td>" +
            esc((it.pg && it.pg.nome) || "—") + "</td><td>" + cel + "</td></tr>";
      };
      // primeiro o que bate com nota (e o que ficou de fora); as entradas sem nota ficam recolhidas (extrato do ano tem muitas)
      var idx = itens.map(function (it, i) { return i; });
      var princ = idx.filter(function (i) { return !itens[i].semNota || itens[i].salvo; }), sem = idx.filter(function (i) { return itens[i].semNota && !itens[i].salvo; });
      $("#ld-res", el).innerHTML = (princ.length ? cabT + princ.map(function (i) { return linhaLd(itens[i], i); }).join("") + "</tbody></table></div>" : "") +
        (sem.length ? '<details id="ld-sem"' + (abertoSem ? " open" : "") + ' style="margin-top:8px"><summary><b>Entradas sem nota com esse valor (' + sem.length + ")</b> <span class=\"peq mudo\">— marque as que quiser lançar como recebimento avulso</span></summary>" +
          cabT + sem.map(function (i) { return linhaLd(itens[i], i); }).join("") + "</tbody></table></div></details>" : "") +
        '<p class="peq mudo">Confira cada linha. Quando há mais de uma nota com o mesmo valor, escolha qual o comprovante paga.</p>' +
        '<div class="acoes"><button class="prim" id="ld-salvar"' + (marcados.length ? "" : " disabled") + ">✅ Dar baixa em " + marcados.length + " comprovante(s) · " + dinheiro(tot) + '</button><button id="ld-fechar">Fechar</button></div>';
      $$("[data-ld]", el).forEach(function (cb) { cb.onchange = function () { itens[Number(cb.dataset.ld)].usar = cb.checked; desenhar(); }; });
      $$("[data-ld-av]", el).forEach(function (cb) { cb.onchange = function () { itens[Number(cb.dataset.ldAv)].usar = cb.checked; abertoSem = true; desenhar(); }; });
      if ($("#ld-sem", el)) $("#ld-sem", el).ontoggle = function () { abertoSem = this.open; };
      $$("[data-ld-op]", el).forEach(function (sl) {
        sl.onchange = function () {
          var it = itens[Number(sl.dataset.ldOp)], k = Number(sl.value);
          // a mesma nota não pode ficar com dois comprovantes
          var ids = it.ops[k].map(function (n) { return n.id; });
          var outro = itens.filter(function (o) { return o !== it && o.usar && o.ops && o.ops[o.esc] && o.ops[o.esc].some(function (n) { return ids.indexOf(n.id) >= 0; }); })[0];
          if (outro) { A.avisar("Essa nota já está com o comprovante " + (outro.f.name || "") + ". Troque lá primeiro.", "erro"); sl.value = String(it.esc); return; }
          it.esc = k; desenhar();
        };
      });
      $("#ld-fechar", el).onclick = function () { j.fechar(); if (depois) depois(); };
      $("#ld-salvar", el).onclick = function () {
        var b = this, lista = itens.filter(function (it) { return it.usar && !it.salvo; });
        A.ocupado(b, true, "Salvando...");
        lista.reduce(function (pr, it) {
          return pr.then(function () {
            if (jaUsado({ id: it.id, hash: it.hash }).length) { it.motivo = "Comprovante já usado"; it.usar = false; return; }
            return (it.extrato ? subirUmaVez(it.img, it.data) : subirComp(it.img, it.data)).then(function (cam) {
              var dep = { deposito_id: it.id, deposito_hash: it.hash, comprovante_receb: cam };
              if (it.semNota) {
                return gravarReceita(null, Object.assign({ avulso: true, cliente: (it.pg && it.pg.nome) || "Recebimento avulso", destino: (it.pg && it.pg.nome) || null, obra_id: null, numero_nota: null,
                  emitida_em: it.data || A.isoLocal(new Date()), valor: it.valor, valor_bruto: it.valor, retencoes: {}, tomador_cnpj: it.pg && it.pg.doc && it.pg.doc.length >= 11 ? it.pg.doc : null,
                  descricao: "Recebimento avulso (depósito)", recebido: true, recebido_em: it.data || A.isoLocal(new Date()), valor_recebido: it.valor }, dep))
                  .then(function (n) { P.trocar(P.S.receitas, n); it.salvo = "avulso"; });
              }
              var g = it.ops[it.esc], tot = g.reduce(function (t, n) { return t + contas(n).liq; }, 0);
              return g.reduce(function (p2, n) {
                return p2.then(function () {
                  var parte = g.length === 1 ? it.valor : n === g[g.length - 1] ? Math.round((it.valor - (tot - contas(n).liq)) * 100) / 100 : contas(n).liq;
                  return gravarReceita(n.id, Object.assign({ recebido: true, recebido_em: it.data || A.isoLocal(new Date()), valor_recebido: parte }, dep)).then(function (x) { P.trocar(P.S.receitas, x); });
                });
              }, Promise.resolve()).then(function () { it.salvo = g.map(function (n) { return "nota " + (n.numero_nota || "s/ nº"); }).join(" + "); });
            });
          }).catch(function (e) { it.motivo = "Erro: " + A.msgErro(e).slice(0, 60); it.usar = false; });
        }, Promise.resolve()).then(function () {
          var ok2 = lista.filter(function (it) { return it.salvo; });
          A.avisar("✅ " + ok2.length + " comprovante(s) com baixa · " + dinheiro(ok2.reduce(function (t, it) { return t + it.valor; }, 0)), ok2.length === lista.length ? "ok" : "erro");
          if (ok2.length === lista.length) { j.fechar(); if (depois) depois(); } else desenhar();
        });
      };
    }
  }
  function deposito(depois) {
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Mande o comprovante do depósito/Pix que <b>você recebeu</b> (foto, PDF ou o texto) ou o <b>extrato do banco em PDF</b>. O app acha a nota a receber com o mesmo valor líquido e marca como recebida, guardando o comprovante. No computador também dá para copiar a imagem e apertar <b>Ctrl+V</b> aqui.</p>' +
      '<div class="acoes" style="margin-top:0"><button class="prim" id="dp-arq-b">📷 Comprovante (foto ou PDF)</button><button id="dp-colar">📋 Colar texto</button></div>' +
      '<input type="file" id="dp-arq" accept="image/*,application/pdf,.pdf,.zip,application/zip" multiple class="oculto">' +
      '<div id="dp-cx-txt" class="oculto"><textarea id="dp-txt" rows="6" placeholder="Cole aqui o texto do comprovante"></textarea><div class="acoes" style="margin-top:4px"><button class="peq" id="dp-ler-txt">Ler</button></div></div>' +
      '<details style="margin-top:8px"><summary>Ou digite o valor e a data</summary><div class="duas"><div><label for="dp-valor">Valor que caiu (R$)</label><input id="dp-valor" inputmode="decimal"></div>' +
      '<div><label for="dp-data">Data</label><input type="date" id="dp-data" value="' + A.isoLocal(new Date()) + '"></div></div><div class="acoes"><button class="peq" id="dp-buscar">Procurar a nota</button></div></details>' +
      '<div id="dp-st" class="peq" style="margin-top:8px"></div><div id="dp-res"></div>', { titulo: "💰 Recebi um depósito", larga: true });
    var el = j.el, arquivo = null, dep = { id: null, hash: null };
    function st(t, tipo) { $("#dp-st", el).innerHTML = t ? '<span style="color:var(--' + (tipo || "texto") + ')">' + esc(t) + "</span>" : ""; }
    function lerTexto(t, f) {
      var px = window.AGE_PAG.lerPix(t), pg = pagadorDe(t);
      if (!(px.valor > 0)) { st("Não achei o valor no comprovante. Digite o valor e a data abaixo.", "critico"); el.querySelector("details").open = true; return; }
      $("#dp-valor", el).value = num2(px.valor); if (px.data) $("#dp-data", el).value = px.data;
      arquivo = f || null;
      dep.id = px.id ? String(px.id).replace(/\s/g, "").toUpperCase() : null;
      (f ? Promise.resolve(dep.hash) : impressao(t).then(function (h) { dep.hash = h; })).then(function () {
        var us = jaUsado(dep);
        if (us.length) { st(""); $("#dp-res", el).innerHTML = htmlUsado(us); return; }
        mostrar(px.valor, px.data || A.isoLocal(new Date()), pg, px);
      });
    }
    function ler(f) {
      st("📖 Lendo o comprovante... (foto pode levar até 1 minuto)");
      dep = { id: null, hash: null };
      impressao(f).then(function (h) {
        dep.hash = h;
        var us = jaUsado(dep);   // o mesmo arquivo: nem precisa ler
        if (us.length) { st(""); $("#dp-res", el).innerHTML = htmlUsado(us); return; }
        return window.AGE_PAG.lerArquivo(f).then(function (r) {
          if ((/pdf/.test(f.type) || /\.pdf$/i.test(f.name || "")) && pareceExtrato(r.texto)) { j.fechar(); loteDepositos([f], depois); return; }   // extrato: tabela com todas as entradas
          lerTexto(r.texto, r.imagem || f);
        });
      }).catch(function (e) { st("Não consegui ler: " + A.msgErro(e), "critico"); });
    }
    function mostrar(valor, data, pg, px) {
      var ops = casar(valor, pg);
      st("");
      var cab = '<div class="cartao" style="margin-top:8px"><b>Depósito de ' + dinheiro(valor) + "</b> · " + esc(A.dataSimples(data)) + (pg && pg.nome ? " · de " + esc(pg.nome) : "") + "</div>";
      if (!ops.length) {
        var abertas = (P.S.receitas || []).filter(function (n) { return !n.recebido; }).sort(function (a, b) { return Math.abs(contas(a).liq - valor) - Math.abs(contas(b).liq - valor); }).slice(0, 6);
        $("#dp-res", el).innerHTML = cab + (valor < 1 ? '<div class="aviso erro">⚠️ Valor de ' + dinheiro(valor) + " é muito baixo: parece um saldo, não um depósito. Se for um extrato, mande o PDF do extrato com as entradas do período.</div>" : "") +
          '<div class="aviso">Nenhuma nota a receber com o líquido de ' + dinheiro(valor) + ". As mais perto do valor:</div>" +
          (abertas.length ? abertas.map(function (n) {
            var c = contas(n), dif = Math.round((valor - c.liq) * 100) / 100;
            // "mesmo assim" só quando a diferença é pequena (até 5% do líquido): nunca dar baixa numa nota de 16 mil com um depósito de centavos
            var perto = Math.abs(dif) <= Math.max(1, c.liq * 0.05);
            return '<div class="cartao" style="margin:6px 0"><b>Nota ' + esc(n.numero_nota || "s/ nº") + " · " + esc(empresaDe(n)) + "</b> · líquido " + dinheiro(c.liq) + ' · <span class="selo ' + (perto ? "atencao" : "critico") + '">diferença ' + dinheiro(dif) + "</span>" +
              (perto ? '<div class="acoes" style="margin-top:6px"><button class="peq" data-dp-usar="' + n.id + '">Marcar esta como recebida mesmo assim</button></div>' : '<div class="peq mudo">Diferença grande demais para dar baixa por este depósito.</div>') + "</div>";
          }).join("") : '<div class="mudo peq">Não há notas a receber.</div>') +
          '<div class="acoes"><button id="dp-avulso">💵 Lançar como recebimento avulso (sem nota)</button></div>';
      } else {
        $("#dp-res", el).innerHTML = cab + ops.map(function (g, i) {
          var tot = g.reduce(function (t, n) { return t + contas(n).liq; }, 0), dono = mesmaEmpresa(g[0], pg);
          return '<div class="cartao" style="margin:6px 0;border-left:4px solid var(--' + (i === 0 ? "bom" : "borda") + ')"><b>' + (g.length > 1 ? g.length + " notas: " : "") +
            g.map(function (n) { return "Nota " + esc(n.numero_nota || "s/ nº"); }).join(" + ") + " · " + esc(empresaDe(g[0])) + "</b>" + (dono ? ' <span class="selo bom">mesma empresa que pagou</span>' : "") +
            '<div class="peq mudo">' + g.map(function (n) { var c = contas(n); return esc(A.dataSimples(n.emitida_em)) + ": bruto " + dinheiro(c.bruto) + " − retido " + dinheiro(c.ret) + " = " + dinheiro(c.liq); }).join("<br>") + "</div>" +
            '<div class="peq">✔ ' + (g.length > 1 ? "soma " : "líquido ") + dinheiro(tot) + " bate com o depósito</div>" +
            '<div class="acoes" style="margin-top:6px"><button class="' + (i === 0 ? "prim" : "") + '" data-dp-ok="' + i + '">✅ Marcar como recebida' + (g.length > 1 ? "s" : "") + "</button></div></div>";
        }).join("") + '<div class="acoes"><button class="peq" id="dp-avulso">Não é nenhuma destas: lançar como recebimento avulso</button></div>';
      }
      $$("[data-dp-ok]", el).forEach(function (b) { b.onclick = function () { marcar(ops[Number(b.dataset.dpOk)], valor, data, b); }; });
      $$("[data-dp-usar]", el).forEach(function (b) { b.onclick = function () { marcar([P.porId(P.S.receitas, b.dataset.dpUsar)], valor, data, b); }; });
      if ($("#dp-avulso", el)) $("#dp-avulso", el).onclick = function () {
        guardarComp(data).then(function (cam) {
          j.fechar();
          formulario({ avulso: true, valor: valor, data: data, comprovante: cam, deposito: { id: dep.id, hash: dep.hash }, lida: { tomador: pg && pg.nome ? pg.nome : "", cnpj: pg && pg.doc && pg.doc.length >= 11 ? pg.doc : "" } }, depois);
        });
      };
    }
    function guardarComp(data) {
      if (!arquivo) return Promise.resolve(null);
      var f = arquivo, ehImg = /^image\//.test(f.type || "image/jpeg");
      var pr = ehImg ? A.prepararFoto(f, [], 1600).then(function (bl) { return { bl: bl, ext: "jpg", tipo: "image/jpeg" }; }) : Promise.resolve({ bl: f, ext: "pdf", tipo: "application/pdf" });
      return pr.then(function (a) {
        var cam = "admin/receitas/deposito-" + (data || A.isoLocal(new Date())) + "-" + A.uuid() + "." + a.ext;
        return P.q(P.sb.storage.from("fotos").upload(cam, a.bl, { contentType: a.tipo })).then(function () { return cam; });
      }).catch(function () { A.avisar("O comprovante não foi guardado, mas o recebimento será marcado.", "erro"); return null; });
    }
    function marcar(notas, valor, data, botao) {
      var us = jaUsado(dep);
      if (us.length) { $("#dp-res", el).innerHTML = htmlUsado(us); return; }
      A.ocupado(botao, true, "Salvando...");
      var tot = notas.reduce(function (t, n) { return t + contas(n).liq; }, 0);
      guardarComp(data).then(function (cam) {
        return notas.reduce(function (pr, n) {
          return pr.then(function () {
            // várias notas num depósito: cada uma recebe a sua parte (o líquido dela; a diferença de centavos fica na última)
            var parte = notas.length === 1 ? valor : n === notas[notas.length - 1] ? Math.round((valor - (tot - contas(n).liq)) * 100) / 100 : contas(n).liq;
            return gravarReceita(n.id, { recebido: true, recebido_em: data, comprovante_receb: cam, valor_recebido: parte, deposito_id: dep.id, deposito_hash: dep.hash }).then(function (x) { P.trocar(P.S.receitas, x); });
          });
        }, Promise.resolve());
      }).then(function () {
        j.fechar();
        A.avisar("✅ Recebido: " + notas.map(function (n) { return "nota " + (n.numero_nota || "s/ nº"); }).join(" + ") + " · " + dinheiro(valor), "ok");
        if (depois) depois();
      }).catch(function (e) { A.ocupado(botao, false); P.falhou(e); });
    }
    $("#dp-arq-b", el).onclick = function () { $("#dp-arq", el).value = ""; $("#dp-arq", el).click(); };
    $("#dp-arq", el).onchange = function () {
      if (!this.files.length) return;
      A.abrirZips(this.files).then(function (fs) {
        if (fs.length > 1) { j.fechar(); loteDepositos(fs, depois); } else if (fs.length) ler(fs[0]);   // vários comprovantes: tabela para conferir
      }).catch(function (e) { st(A.msgErro(e), "critico"); });
    };
    $("#dp-colar", el).onclick = function () { $("#dp-cx-txt", el).classList.remove("oculto"); $("#dp-txt", el).focus(); };
    $("#dp-ler-txt", el).onclick = function () { var t = $("#dp-txt", el).value; if (t.trim()) lerTexto(t, null); };
    $("#dp-buscar", el).onclick = function () {
      var v = A.lerNumero($("#dp-valor", el).value);
      if (!(v > 0)) { st("Digite o valor que caiu.", "critico"); return; }
      var dt = $("#dp-data", el).value || A.isoLocal(new Date());
      dep = { id: null, hash: null };
      // digitado (sem comprovante): se já há recebimento com o mesmo valor e a mesma data, pergunta antes
      var parecido = (P.S.receitas || []).filter(function (n) { return n.recebido && n.recebido_em === dt && Math.abs((Number(n.valor_recebido) || contas(n).liq) - v) < 0.01; });
      if (parecido.length && this.dataset.confirmou !== "1") {
        $("#dp-res", el).innerHTML = '<div class="aviso">⚠️ Já existe recebimento de ' + dinheiro(v) + " em " + esc(A.dataSimples(dt)) + ": " + parecido.map(function (n) { return (ehAvulso(n) ? "avulso" : "nota " + esc(n.numero_nota || "s/ nº")) + " · " + esc(empresaDe(n)); }).join("; ") +
          ". Se for <b>outro</b> depósito, toque em “Procurar a nota” de novo.</div>";
        this.dataset.confirmou = "1"; return;
      }
      this.dataset.confirmou = "";
      mostrar(v, dt, null, null);
    };
    el.addEventListener("paste", function (ev) {
      var fs = Array.prototype.slice.call((ev.clipboardData && ev.clipboardData.files) || []).filter(function (f) { return /^image\/|pdf/.test(f.type); });
      if (fs.length) { ev.preventDefault(); ler(fs[0]); }
    });
  }

  // ---------------- 📝 rascunho da nota: o que foi preenchido fica guardado neste aparelho até salvar ----------------
  var CHAVE_RASC = "age_rasc_nota";
  var CAMPOS_RASC = ["ft-cli", "ft-cnpj", "ft-obra", "ft-num", "ft-data", "ft-valor", "ft-aliq", "ft-emp", "ft-desc", "ft-rec-em"].concat(RET.map(function (x) { return "ft-r-" + x[0]; }));
  var MARCAS_RASC = ["ft-rec", "ft-avulso"];
  function lerRasc() { try { var r = JSON.parse(localStorage.getItem(CHAVE_RASC) || "null"); return r && Date.now() - r.em < 30 * 864e5 ? r : null; } catch (e) { return null; } }
  function apagarRasc() { try { localStorage.removeItem(CHAVE_RASC); } catch (e) { /* sem armazenamento */ } }
  function guardarRasc(r) {
    try { localStorage.setItem(CHAVE_RASC, JSON.stringify(r)); return true; }
    catch (e) { try { var r2 = Object.assign({}, r, { arq: null }); localStorage.setItem(CHAVE_RASC, JSON.stringify(r2)); return true; } catch (e2) { return false; } }   // arquivo grande demais: guarda só os campos
  }
  function resumoRasc(r) {
    var c = r.campos || {};
    return [c["ft-cli"] || (r.op && r.op.lida && r.op.lida.tomador) || "sem empresa", c["ft-num"] ? "nº " + c["ft-num"] : "", c["ft-valor"] ? "R$ " + c["ft-valor"] : ""].filter(Boolean).join(" · ");
  }
  function continuarRasc(r, depois) {
    var op = Object.assign({}, r.op || {}, { rascunho: r });
    if (op.notaId) op.nota = P.porId(P.S.receitas, op.notaId);
    if (!r.arq) { formulario(op, depois); return; }
    fetch(r.arq.url).then(function (x) { return x.blob(); }).then(function (bl) { op.arquivo = new File([bl], r.arq.nome || "nota", { type: r.arq.tipo || bl.type }); })
      .catch(function () { /* sem o arquivo: segue com os campos */ }).then(function () { formulario(op, depois); });
  }
  function htmlRasc() {
    var r = lerRasc(); if (!r) return "";
    return '<div class="aviso" id="ft-rasc" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span>📝 Nota não salva: <b>' + esc(resumoRasc(r)) + "</b> <span class=\"peq mudo\">(guardada em " +
      esc(A.data(new Date(r.em))) + " " + new Date(r.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + ')</span></span><button class="prim peq" id="ft-rasc-ok">Continuar</button><button class="peq" id="ft-rasc-x">Descartar</button></div>';
  }

  // ---------------- receber arquivo e formulário ----------------
  // ---------------- várias notas de uma vez ----------------
  // esta área é só para NOTA FISCAL DE SERVIÇO emitida pela AGE: o resto é recusado, dizendo onde lançar
  function motivoRecusa(d, texto) {
    var t = String(texto || ""), nfse = d.nacional || /nfs-?e|nota\s+fiscal\s+(eletr[oô]nica\s+)?de\s+servi[cç]os?|<\s*(?:\w+:)?(?:CompNfse|Nfse|InfNfse)\b/i.test(t);
    if (/<\s*(?:\w+:)?infNFe\b/i.test(t) && !nfse) return "É nota fiscal de compra (NF-e de produtos). Lance em 🧾 Compras.";
    if (/n[aã]o\s+[eé]\s+documento\s+fiscal|documento\s+auxiliar\s+de\s+venda|\bDAV\b|or[cç]amento|proposta\s+comercial|pedido\s+de\s+venda/i.test(t) && !nfse) return "Não é nota fiscal: é um orçamento ou documento de venda.";
    if (/nfc-?e|cupom\s+fiscal|danfe|documento\s+auxiliar\s+da\s+nota\s+fiscal\s+(de\s+consumidor\s+)?eletr[oô]nica/i.test(t) && !nfse) return "É nota ou cupom de compra de material. Lance em 🧾 Compras.";
    var pagto = /E\d{20}[0-9A-Za-z]{11}/.test(t.replace(/\s/g, "")) ||   // ID de Pix (E + banco + data/hora + código)
      (/comprovante|pix|transfer[eê]ncia|\bTED\b|dep[oó]sito|recebido\s+de|pago\s+para|enviado\s+para/i.test(t) && /ag[eê]ncia|institui[cç][aã]o|id\s+da\s+transa|autentica/i.test(t));
    if (pareceExtrato(t) && !nfse) return "É um extrato do banco. Use 💰 Recebi um depósito (ele acha as notas de cada entrada).";
    if (pagto && !nfse) return "É um comprovante de pagamento. Use 💰 Recebi um depósito.";
    if (!nfse) return "Não reconheci uma nota fiscal de serviço neste arquivo. Se for uma nota e o app não leu, use ➕ Lançar à mão.";
    var meu = dig((A.CFG.EMPRESA || {}).documento);
    if (d.prestadorCnpj && meu.length >= 11 && dig(d.prestadorCnpj) !== meu) return "Esta nota não foi emitida pela AGE (prestador " + fmtCnpj(d.prestadorCnpj) + "). Aqui entram só as notas que a AGE emitiu.";
    if (!((d.bruto || d.valor) > 0)) return "Não achei o valor da nota.";
    return "";
  }
  function ehNFSe(d, texto) { return !motivoRecusa(d, texto); }
  // em "Notas de serviço", um comprovante de Pix/TED que não é de saída é dinheiro que ENTROU: segue para 💰 Recebi um depósito (dá baixa na nota)
  function ehComprovanteRecebido(d, texto) {
    var t = String(texto || "");
    if (!/^É um comprovante de pagamento/.test(motivoRecusa(d, t) || "")) return false;
    if (/pago\s+para|enviado\s+para|pagamento\s+realizado|conta\s+de\s+destino/i.test(t) && !/recebido\s+de|pix\s+recebido/i.test(t)) return false;
    var meu = dig((A.CFG.EMPRESA || {}).documento), pg = pagadorDe(t);
    return !(meu.length >= 11 && pg.doc && pg.doc.indexOf(meu) >= 0);
  }
  // boleto emitido pela AGE: não é nota, vai para 🏦 Boletos (ligado à nota de serviço)
  function ehBoleto(d, texto) {
    var t = String(texto || ""); if (!t || ehNFSe(d, t) || !window.AGE_BOLETOS) return false;
    if (window.AGE_BOLETOS.reconhece(t)) return true;
    return /benefici[aá]rio|cedente/i.test(t) && /(pagador|sacado)/i.test(t) && /vencimento/i.test(t) && /ficha\s+de\s+compensa|linha\s+digit[aá]vel|c[oó]digo\s+de\s+barras|nosso\s+n[uú]mero|valor\s+do\s+documento/i.test(t);
  }
  function irBoletos(fs, depois) {
    window.AGE_BOLETOS.importar(P, fs, function () { filtro.aba = "boletos"; depois(); });
  }
  function lote(fs, depois) {
    var itens = [], aliq = aliqGuardada(), recMarcado = false, recEm = "";
    var j = A.janela('<div id="lt-st" class="peq">📖 Lendo as notas...</div><div id="lt-res"></div>', { titulo: "🧾 Lançar várias notas", larga: true, fixa: true });
    var el = j.el;
    fs.reduce(function (pr, f, i) {
      return pr.then(function () {
        $("#lt-st", el).textContent = "📖 Lendo " + (i + 1) + " de " + fs.length + ": " + (f.name || "arquivo") + "...";
        return window.AGE_PAG.lerArquivo(f).then(function (r) { var d = lerNFSe(r.texto, r.pecas); itens.push({ f: f, d: d, texto: r.texto, nfse: ehNFSe(d, r.texto) }); },
          function () { itens.push({ f: f, d: {}, erro: true }); });
      });
    }, Promise.resolve()).then(function () {
      var comps = itens.filter(function (it) { return !it.erro && !it.nfse && ehComprovanteRecebido(it.d, it.texto); });
      if (comps.length) {   // comprovantes de Pix/TED recebidos, misturados com notas: seguem para 💰 Recebi um depósito
        itens = itens.filter(function (it) { return comps.indexOf(it) < 0; });
        loteDepositos(comps.map(function (it) { return it.f; }), depois);
        if (!itens.length) { j.fechar(); return; }
      }
      var bols = itens.filter(function (it) { return !it.erro && ehBoleto(it.d, it.texto); });
      if (bols.length) {   // boletos misturados com notas: seguem para 🏦 Boletos
        itens = itens.filter(function (it) { return bols.indexOf(it) < 0; });
        irBoletos(bols.map(function (it) { return it.f; }), depois);
        if (!itens.length) { j.fechar(); return; }
      }
      // situação de cada uma: pronta, já lançada, repetida no próprio lote, não é nota de serviço
      var vistos = {};
      itens.forEach(function (it) {
        var d = it.d;
        if (it.erro) { it.motivo = "Não consegui ler o arquivo"; return; }
        if (!it.nfse) { it.motivo = motivoRecusa(d, it.texto) || "Não é nota fiscal de serviço"; return; }
        var rep2 = notaRepetida(d.numero, d.chave, null);
        if (rep2) { it.motivo = "Já lançada (" + (rep2.recebido ? "✅ recebida" : "⏳ a receber") + ")"; return; }
        var k = d.chave || "n" + numNota(d.numero);
        if (k !== "n" && vistos[k]) { it.motivo = "Arquivo repetido neste lote"; return; }
        vistos[k] = 1;
        if (!(d.bruto || d.valor)) { it.motivo = "Não achei o valor"; return; }
        it.ok = true; it.usar = true;
      });
      desenhar();
    });
    function linha(it, i) {
      var d = it.nfse ? it.d : {}, bruto = Number(d.bruto) || Number(d.valor) || 0, ret = RET.reduce(function (t, x) { return t + (Number((d.retencoes || {})[x[0]]) || 0); }, 0);
      var liq = Number(d.valor) || bruto - ret;   // o que não é nota de serviço aparece sem valores
      return "<tr" + (it.ok ? "" : ' class="mudo"') + "><td>" + (it.ok ? '<input type="checkbox" data-lt="' + i + '"' + (it.usar ? " checked" : "") + ' aria-label="Lançar">' : "") + "</td>" +
        '<td class="peq">' + esc(it.f.name || "") + "</td><td><b>" + esc(d.numero || "—") + "</b></td><td>" + esc(d.data ? A.dataSimples(d.data) : "—") + "</td><td>" + esc(d.tomador || "—") + "</td>" +
        '<td class="num">' + (bruto ? dinheiro(bruto) : "—") + '</td><td class="num">' + (ret ? dinheiro(ret) + '<div class="peq mudo">' + pct(ret / bruto * 100) + "</div>" : "—") + '</td><td class="num"><b>' + (liq ? dinheiro(liq) : "—") + "</b></td>" +
        "<td>" + (it.ok ? (it.salva ? '<span class="selo bom">✅ lançada</span>' : it.falhou ? '<span class="selo critico">' + esc(it.falhou) + "</span>" : '<span class="selo">pronta</span> <button class="peq" data-lt-ed="' + i + '">Conferir</button>') :
          '<span class="selo ' + (/já lançada|repetido/i.test(it.motivo) ? "atencao" : "critico") + '" style="white-space:normal;display:inline-block;max-width:260px;line-height:1.3">' + esc(it.motivo) + "</span>") + "</td></tr>";
    }
    function desenhar() {
      var prontas = itens.filter(function (it) { return it.ok && it.usar && !it.salva; });
      var tot = prontas.reduce(function (t, it) { var d = it.d; return t + (Number(d.valor) || Number(d.bruto) || 0); }, 0);
      $("#lt-st", el).innerHTML = itens.length + " arquivo(s) lidos · <b>" + itens.filter(function (it) { return it.ok; }).length + "</b> nota(s) para lançar" +
        (itens.some(function (it) { return !it.ok; }) ? " · " + itens.filter(function (it) { return !it.ok; }).length + " ficam de fora" : "");
      $("#lt-res", el).innerHTML = '<div class="tabela-caixa"><table><thead><tr><th></th><th>Arquivo</th><th>Nº</th><th>Emissão</th><th>Empresa</th><th class="num">Bruto</th><th class="num">Retido</th><th class="num">Líquido</th><th></th></tr></thead><tbody>' +
        itens.map(linha).join("") + "</tbody></table></div>" +
        '<div class="duas"><div><label for="lt-aliq">Imposto da empresa (DAS / Simples, % do bruto) — para todas</label><input id="lt-aliq" inputmode="decimal" placeholder="Ex.: 6" value="' + esc(aliq) + '"></div>' +
        '<div><label for="lt-obra">Obra / cliente (vazio = o app sugere pela empresa)</label><input id="lt-obra" list="lt-dl" maxlength="200">' + datalist("lt-dl") + "</div></div>" +
        '<label class="linha" style="margin:6px 0"><input type="checkbox" id="lt-rec"' + (recMarcado ? " checked" : "") + '> ✅ <b>Estas notas já foram recebidas</b> (não entram em "A receber")</label>' +
        '<div id="lt-rec-d"' + (recMarcado ? "" : ' class="oculto"') + '><label for="lt-rec-em">Recebidas em (se não souber, deixe vazio: usa a data da emissão de cada nota)</label><input type="date" id="lt-rec-em" value="' + esc(recEm) + '"></div>' +
        '<div class="acoes"><button class="prim" id="lt-salvar"' + (prontas.length ? "" : " disabled") + ">💾 Lançar " + prontas.length + " nota(s) · líquido " + dinheiro(tot) + '</button><button id="lt-fechar">Fechar</button></div>';
      $$("[data-lt]", el).forEach(function (cb) { cb.onchange = function () { itens[Number(cb.dataset.lt)].usar = cb.checked; desenhar(); }; });
      $$("[data-lt-ed]", el).forEach(function (b) {
        b.onclick = function () {   // conferir uma: abre o formulário dela; ao salvar, marca como lançada aqui
          var it = itens[Number(b.dataset.ltEd)];
          formulario({ lida: it.d, arquivo: it.f, bruto: it.texto }, function () { if (notaRepetida(it.d.numero, it.d.chave, null)) it.salva = true; desenhar(); });
        };
      });
      $("#lt-rec", el).onchange = function () { recMarcado = this.checked; $("#lt-rec-d", el).classList.toggle("oculto", !recMarcado); };
      $("#lt-rec-em", el).onchange = function () { recEm = this.value; };
      $("#lt-aliq", el).oninput = function () { aliq = this.value.trim(); try { localStorage.setItem(CHAVE_ALIQ, aliq); } catch (e) { /* sem armazenamento */ } };
      $("#lt-fechar", el).onclick = function () { j.fechar(); if (depois) depois(); };
      $("#lt-salvar", el).onclick = function () {
        var b = this, lista = itens.filter(function (it) { return it.ok && it.usar && !it.salva; }), al = A.lerNumero($("#lt-aliq", el).value) || 0, obraTxt = $("#lt-obra", el).value.trim();
        A.ocupado(b, true, "Lançando...");
        lista.reduce(function (pr, it) {
          return pr.then(function () {
            var d = it.d;
            if (notaRepetida(d.numero, d.chave, null)) { it.falhou = "já lançada"; return; }   // salva por outro caminho enquanto conferia
            var bruto = Number(d.bruto) || Number(d.valor), ret = {};
            RET.forEach(function (x) { var v = Number((d.retencoes || {})[x[0]]) || 0; if (v > 0) ret[x[0]] = v; });
            var tr = Object.keys(ret).reduce(function (t, k) { return t + ret[k]; }, 0), liq = Number(d.valor) || Math.round((bruto - tr) * 100) / 100;
            if (!tr && bruto - liq > 0.009) ret.outras = Math.round((bruto - liq) * 100) / 100;   // diferença sem imposto identificado
            var rs = resolver(obraTxt || sugerirObra(d.tomador) || d.tomador || "Sem empresa");
            var dados = { obra_id: rs.obra_id, destino: rs.destino, cliente: d.tomador || null, numero_nota: d.numero || null, emitida_em: d.data || A.isoLocal(new Date()),
              valor: liq, valor_bruto: bruto, retencoes: ret, imposto_empresa: al > 0 ? Math.round(bruto * al) / 100 : null, tomador_cnpj: d.cnpj || null,
              descricao: d.descricao || null, recebido: !!recMarcado, recebido_em: recMarcado ? (recEm || d.data || A.isoLocal(new Date())) : null, chave_nfse: d.chave || null };
            var f = it.f, ehPdf = /pdf/.test(f.type) || /\.pdf$/i.test(f.name || "");
            var pArq = (/^image\//.test(f.type) ? A.prepararFoto(f, [], 1800).then(function (bl) { return { bl: bl, ext: "jpg", tipo: "image/jpeg" }; }) : Promise.resolve({ bl: f, ext: ehPdf ? "pdf" : "xml", tipo: ehPdf ? "application/pdf" : "text/xml" }))
              .then(function (a) { var cam = caminhoNota(dados, a.ext); return P.q(P.sb.storage.from("fotos").upload(cam, a.bl, { contentType: a.tipo })).then(function () { return cam; }); })
              .catch(function () { A.avisar("⚠️ A nota " + (dados.numero_nota || "") + " foi lançada, mas o ARQUIVO não foi guardado. Abra a nota e anexe de novo.", "erro"); return null; });
            return pArq.then(function (cam) { if (cam) dados.arquivo = cam; return gravarReceita(null, dados); })
              .then(function (n) { P.trocar(P.S.receitas, n); it.salva = true; })
              .catch(function (e) { it.falhou = /duplicate|receitas_chave_idx/i.test(A.msgErro(e)) ? "já lançada" : "erro: " + A.msgErro(e).slice(0, 60); });
          });
        }, Promise.resolve()).then(function () {
          var ok2 = lista.filter(function (it) { return it.salva; }), tot = ok2.reduce(function (t, it) { return t + (Number(it.d.valor) || Number(it.d.bruto) || 0); }, 0);
          A.avisar("🧾 " + ok2.length + " nota(s) lançada(s) · líquido a receber " + dinheiro(tot) + (ok2.length < lista.length ? " · " + (lista.length - ok2.length) + " com problema (veja na tabela)" : ""), ok2.length === lista.length ? "ok" : "erro");
          if (ok2.length === lista.length) { j.fechar(); if (depois) depois(); } else desenhar();
        });
      };
    }
  }
  function receber(f, depois) {
    var j = A.janela('<div class="peq" id="ft-st">📖 Lendo a nota de serviço...</div>', { titulo: "🧾 Nota de serviço" });
    window.AGE_PAG.lerArquivo(f).then(function (r) {
      j.fechar();
      var d = lerNFSe(r.texto, r.pecas), mot = motivoRecusa(d, r.texto);
      if (mot && ehComprovanteRecebido(d, r.texto)) { A.avisar("💰 Isto é um comprovante de dinheiro recebido: vou procurar a nota que ele paga.", "ok"); loteDepositos([f], depois); return; }
      if (mot && ehBoleto(d, r.texto)) { A.avisar("🏦 Isto é um boleto: vou guardá-lo em Boletos, ligado à nota.", "ok"); irBoletos([f], depois); return; }
      if (mot) {   // não é nota fiscal de serviço da AGE: não entra
        var jr = A.janela('<div class="aviso erro"><b>⛔ Arquivo recusado:</b> ' + esc(f.name || "") + "<br>" + esc(mot) + "</div>" +
          '<details class="peq"><summary>🔍 ver o texto que o app leu</summary><pre style="white-space:pre-wrap;max-height:200px;overflow:auto;font-size:11px">' + esc(String(r.texto || "").slice(0, 3000)) + "</pre></details>" +
          '<div class="acoes"><button class="prim" id="rc-ok">Entendi</button></div>', { titulo: "🧾 Notas de serviço" });
        $("#rc-ok", jr.el).onclick = function () { jr.fechar(); };
        return;
      }
      formulario({ lida: d, arquivo: f, bruto: r.texto }, depois);
    }).catch(function () { j.fechar(); A.avisar("Não consegui ler " + (f.name || "o arquivo") + ". Se for uma nota de serviço, use ➕ Lançar à mão.", "erro"); });
  }
  function formulario(op, depois) {
    var n0 = op.nota || null, d = op.lida || {};
    var obraTxt = n0 ? rotuloDe(n0) : sugerirObra(d.tomador);
    var clientes = {}; P.S.receitas.forEach(function (x) { if (x.cliente) clientes[x.cliente] = x.tomador_cnpj || ""; });
    var retLida = d.retencoes || {}, somaLida = RET.reduce(function (t, x) { return t + (Number(retLida[x[0]]) || 0); }, 0);
    // a nota tem bruto e líquido diferentes, mas o app não achou as retenções: a diferença vai em "Outras"
    var dif = d.bruto && d.valor && d.bruto - d.valor > 0.009 && !somaLida ? Math.round((d.bruto - d.valor) * 100) / 100 : 0;
    var j = A.janela(
      (op.erro ? '<div class="aviso erro">Não consegui ler o arquivo. Preencha à mão.</div>' : "") +
      (op.lida && (d.valorIncerto || !(d.bruto || d.valor)) ? '<div class="aviso">⚠️ Não achei o valor da nota com clareza: <b>confira os valores</b>.</div>' : "") +
      (dif ? '<div class="aviso">⚠️ O valor bruto (' + dinheiro(d.bruto) + ") e o líquido (" + dinheiro(d.valor) + ") são diferentes e não achei quais impostos foram retidos: coloquei a diferença em <b>Outras retenções</b>. Confira na nota.</div>" : "") +
      (!n0 && notaRepetida(d.numero, d.chave, null) ? '<div class="aviso erro" id="ft-rep-ini">' + textoRepetida(notaRepetida(d.numero, d.chave, null)) +
        '<div class="acoes" style="margin-top:6px"><button class="peq" id="ft-abrir-rep">📂 Abrir a nota já lançada</button></div></div>' : "") +
      '<label class="marca-linha" style="margin:4px 0 8px"><input type="checkbox" id="ft-avulso"> 💵 Recebimento avulso (serviço sem nota fiscal)</label>' +
      (d.nacional ? '<div class="aviso ok">🧾 NFS-e do padrão nacional lida: confira os valores abaixo.</div>' : "") +
      (op.bruto ? '<details class="peq" style="margin:4px 0"><summary>🔍 ver o texto que o app leu</summary><pre style="white-space:pre-wrap;max-height:200px;overflow:auto;font-size:11px">' + esc(String(op.bruto).slice(0, 5000)) + "</pre></details>" : "") +
      '<div class="duas"><div><label for="ft-cli">Empresa (tomador da nota) *</label><input id="ft-cli" list="ft-dl-cli" maxlength="200" placeholder="Ex.: DEVA VEICULOS LTDA"><datalist id="ft-dl-cli">' +
      Object.keys(clientes).map(function (k) { return '<option value="' + esc(k) + '">'; }).join("") + "</datalist></div>" +
      '<div><label for="ft-cnpj">CNPJ da empresa</label><input id="ft-cnpj" inputmode="numeric" maxlength="20" placeholder="00.000.000/0000-00"></div></div>' +
      '<label for="ft-obra">Obra / cliente (o mesmo de “Para onde foi” nas compras — para o resultado por obra)</label><input id="ft-obra" list="ft-dl" maxlength="200" placeholder="Ex.: DEVA IVECO (contagem)">' + datalist("ft-dl") +
      '<div class="duas"><div id="ft-num-c"><label for="ft-num">Nº da nota</label><input id="ft-num" maxlength="30" inputmode="numeric"></div><div><label for="ft-data" id="ft-data-l">Emissão</label><input type="date" id="ft-data"></div></div>' +
      '<label for="ft-valor" id="ft-valor-l">Valor bruto da nota (valor dos serviços, R$) *</label><input id="ft-valor" inputmode="decimal">' +
      '<details id="ft-ret-box" style="margin-top:8px"><summary><b>Impostos retidos na nota</b> <span class="peq mudo">(o que a empresa desconta: ISS retido, INSS, IR, PIS, COFINS, CSLL)</span> <span id="ft-ret-tot" class="selo"></span></summary>' +
      '<div class="grade" style="margin-top:6px">' + RET.map(function (x) { return '<div><label for="ft-r-' + x[0] + '">' + x[1] + ' (R$)</label><input id="ft-r-' + x[0] + '" inputmode="decimal" class="ft-r"></div>'; }).join("") + "</div></details>" +
      '<div class="duas"><div><label for="ft-aliq">Imposto da empresa (DAS / Simples, % do bruto)</label><input id="ft-aliq" inputmode="decimal" placeholder="Ex.: 6"></div>' +
      '<div><label for="ft-emp">Imposto da empresa (R$)</label><input id="ft-emp" inputmode="decimal"></div></div>' +
      '<div class="cartao" id="ft-conta" style="margin-top:10px"></div>' +
      '<label for="ft-desc">Serviço</label><input id="ft-desc" maxlength="300" placeholder="Ex.: pintura das faixas amarelas e demarcações de combate a incêndio">' +
      '<div class="duas"><div><label class="marca-linha" style="margin-top:28px"><input type="checkbox" id="ft-rec"> ✅ Já recebi</label></div><div id="ft-rec-c"><label for="ft-rec-em">Recebido em</label><input type="date" id="ft-rec-em"></div></div>' +
      '<div id="ft-erro"></div><div class="acoes"><button class="prim" id="ft-salvar">Salvar</button>' + (n0 ? '<button class="perigo" id="ft-apagar">Apagar</button>' : "") + "</div>",
      { titulo: n0 ? "🧾 Nota de serviço" : "🧾 Nova nota de serviço", larga: true, fixa: true, aoFechar: function () {   // fixa: clicar fora não fecha (só o ✕ ou Esc)
        if (salvou || !mexeu) return;
        A.avisar("📝 Guardei o que você preencheu. Para continuar, toque em “Continuar” em Notas e resultado.", "ok");
        if (depois) depois();
      } });
    var salvou = false, mexeu = !!op.lida || !!op.rascunho || !!op.avulso;
    var el = j.el, c0 = n0 ? contas(n0) : null, ret0 = n0 ? n0.retencoes || {} : retLida;
    $("#ft-cli", el).value = n0 ? n0.cliente || "" : d.tomador || "";
    $("#ft-cnpj", el).value = fmtCnpj(n0 ? n0.tomador_cnpj : d.cnpj);
    $("#ft-obra", el).value = obraTxt || "";
    $("#ft-num", el).value = n0 ? n0.numero_nota || "" : d.numero || "";
    $("#ft-data", el).value = n0 ? n0.emitida_em : d.data || A.isoLocal(new Date());
    $("#ft-valor", el).value = num2(n0 ? c0.bruto : d.bruto || d.valor);
    RET.forEach(function (x) { var v = Number(ret0[x[0]]) || (!n0 && x[0] === "outras" ? dif : 0); $("#ft-r-" + x[0], el).value = v ? num2(v) : ""; });
    if (n0 ? c0.ret : somaLida || dif) $("#ft-ret-box", el).open = true;
    if (n0) { $("#ft-emp", el).value = c0.emp ? num2(c0.emp) : ""; if (c0.emp && c0.bruto) $("#ft-aliq", el).value = A.numero(Math.round(c0.emp / c0.bruto * 10000) / 100); }
    else $("#ft-aliq", el).value = aliqGuardada();
    $("#ft-desc", el).value = n0 ? n0.descricao || "" : d.descricao || "";
    $("#ft-rec", el).checked = n0 ? !!n0.recebido : false;
    $("#ft-rec-em", el).value = n0 && n0.recebido_em ? n0.recebido_em : A.isoLocal(new Date());
    var verRec = function () { $("#ft-rec-c", el).classList.toggle("oculto", !$("#ft-rec", el).checked); };
    $("#ft-rec", el).onchange = verRec; verRec();
    // avulso: sem número de nota e sem impostos retidos; o valor é o que foi combinado/recebido
    var verAvulso = function () {
      var av = $("#ft-avulso", el).checked;
      $("#ft-num-c", el).classList.toggle("oculto", av); $("#ft-ret-box", el).classList.toggle("oculto", av);
      $("#ft-valor-l", el).textContent = av ? "Valor do serviço (R$) *" : "Valor bruto da nota (valor dos serviços, R$) *";
      $("#ft-data-l", el).textContent = av ? "Data do serviço" : "Emissão";
      if (av) $$(".ft-r", el).forEach(function (i) { i.value = ""; });
      conta();
    };
    $("#ft-avulso", el).checked = n0 ? ehAvulso(n0) : !!op.avulso;
    if (op.avulso && !n0) { $("#ft-rec", el).checked = true; verRec(); if (op.valor) $("#ft-valor", el).value = num2(op.valor); if (op.data) { $("#ft-data", el).value = op.data; $("#ft-rec-em", el).value = op.data; } }
    $("#ft-avulso", el).onchange = verAvulso;
    if ($("#ft-abrir-rep", el)) $("#ft-abrir-rep", el).onclick = function () { var x = notaRepetida(d.numero, d.chave, null); j.fechar(); formulario({ nota: x }, depois); };
    // empresa já usada antes: o CNPJ vem junto
    $("#ft-cli", el).onchange = function () {
      var cn = clientes[this.value.trim()];
      if (cn && !dig($("#ft-cnpj", el).value)) $("#ft-cnpj", el).value = fmtCnpj(cn);
      if (!$("#ft-obra", el).value.trim()) $("#ft-obra", el).value = sugerirObra(this.value);
    };
    $("#ft-cnpj", el).onchange = function () { this.value = fmtCnpj(this.value); };
    function ler() {
      var bruto = A.lerNumero($("#ft-valor", el).value) || 0, ret = {}, tr = 0;
      RET.forEach(function (x) { var v = Math.round((A.lerNumero($("#ft-r-" + x[0], el).value) || 0) * 100) / 100; if (v > 0) { ret[x[0]] = v; tr += v; } });
      var emp = Math.round((A.lerNumero($("#ft-emp", el).value) || 0) * 100) / 100;
      tr = Math.round(tr * 100) / 100;
      return { bruto: bruto, ret: ret, tr: tr, emp: emp, liq: Math.round((bruto - tr) * 100) / 100, ficou: Math.round((bruto - tr - emp) * 100) / 100 };
    }
    function conta() {
      sugerirDas();
      var v = ler(), linha = function (r, val, forte) { return '<div class="linha' + (forte ? " forte" : "") + '"><span>' + r + '</span><span class="dir">' + val + "</span></div>"; };
      $("#ft-ret-tot", el).textContent = v.tr ? dinheiro(v.tr) : "";
      $("#ft-conta", el).innerHTML = linha("Valor bruto", dinheiro(v.bruto)) + linha("− Impostos retidos na nota", dinheiro(v.tr)) + linha("= Líquido que a empresa paga", dinheiro(v.liq), true) +
        linha("− Imposto da empresa (DAS / Simples)", dinheiro(v.emp)) +
        '<div class="linha forte" style="font-size:18px;margin-top:4px"><span>💰 Ficou para a empresa</span><span class="dir" style="color:var(--' + (v.ficou < 0 ? "critico" : "bom") + ')">' + dinheiro(v.ficou) + "</span></div>" + governo(v);
    }
    // 🏛 quanto desta nota vai para o governo e para quem (ISS retido pelo cliente, retenções federais e o DAS estimado do Simples)
    function governo(v) {
      if (!(v.bruto > 0)) return "";
      var iss = v.ret.iss || 0, fed = Math.round((v.tr - iss) * 100) / 100, das = dasEstimado(v.bruto, iss), pc = function (x) { return String(Math.round(x / v.bruto * 10000) / 100).replace(".", ",") + "%"; };
      var linha = function (r, val, forte) { return '<div class="linha' + (forte ? " forte" : "") + '"><span>' + r + '</span><span class="dir">' + val + "</span></div>"; };
      var h = '<div style="margin-top:10px;padding:8px;border:1px dashed var(--borda);border-radius:6px"><b>🏛 Para o governo (estimativa)</b>';
      h += linha("ISS retido pelo cliente (" + (iss ? pc(iss) : "—") + ")" + (iss ? ' <span class="peq mudo">o cliente paga à prefeitura</span>' : ""), dinheiro(iss));
      h += linha("IR / INSS / PIS / COFINS / CSLL retidos", dinheiro(fed));
      var a = aliqSN();
      if (das) h += linha("DAS (Simples, Anexo " + das.info.anexo + ", alíq. efetiva " + String(das.pct).replace(".", ",") + "%" + (das.semIss ? ", sem a parte do ISS retido" : "") + ")" + ' <span class="peq mudo">você paga no mês seguinte</span>', dinheiro(das.valor));
      else if (a && a.fora) h += '<div class="peq" style="color:var(--critico)">Faturamento de 12 meses acima do limite do Simples (R$ 4,8 milhões): confira com o contador.</div>';
      else h += '<div class="peq mudo">Para calcular o DAS, toque em <b>⚙ Simples</b> (anexo e faturamento dos últimos 12 meses).</div>';
      if (das && das.issNaoSeparado) h += '<div class="peq mudo">No Anexo V o app não separa a parte do ISS: se o ISS foi retido, o DAS real é menor. Confira no PGDAS-D.</div>';
      var tot = Math.round((iss + fed + (das ? das.valor : 0)) * 100) / 100;
      h += linha("Total para o governo desta nota", dinheiro(tot) + (tot ? " (" + pc(tot) + ")" : ""), true);
      h += '<div class="peq mudo">Estimativa pelas tabelas do Simples. O valor oficial do DAS sai do PGDAS-D: confirme com o contador.</div></div>';
      return h;
    }
    // % do imposto da empresa → valor (o % fica guardado neste aparelho para as próximas notas)
    // imposto da empresa vazio + Simples configurado: o app já sugere o DAS estimado (some se você digitar outro valor)
    function sugerirDas() {
      if (!aliqSN() || $("#ft-emp", el).dataset.manual === "1" || ($("#ft-emp", el).value.trim() && $("#ft-emp", el).dataset.auto !== "1")) return;
      var v = ler(), d = dasEstimado(v.bruto, v.ret.iss || 0);
      if (!d) return;
      $("#ft-emp", el).value = num2(d.valor); $("#ft-emp", el).dataset.auto = "1"; $("#ft-aliq", el).value = A.numero(d.pct);
    }
    function pelaAliq() { var a = A.lerNumero($("#ft-aliq", el).value), b = A.lerNumero($("#ft-valor", el).value); if (a > 0 && b > 0) $("#ft-emp", el).value = num2(Math.round(b * a) / 100); }
    $("#ft-aliq", el).oninput = function () { $("#ft-emp", el).dataset.auto = ""; $("#ft-emp", el).dataset.manual = "1"; pelaAliq(); conta(); try { localStorage.setItem(CHAVE_ALIQ, this.value.trim()); } catch (e) { /* sem armazenamento */ } };
    $("#ft-valor", el).oninput = function () { if ($("#ft-emp", el).dataset.auto === "1") sugerirDas(); else if ($("#ft-aliq", el).value.trim()) pelaAliq(); conta(); };
    $("#ft-emp", el).oninput = function () {
      this.dataset.auto = ""; this.dataset.manual = "1";
      var b = A.lerNumero($("#ft-valor", el).value), e = A.lerNumero(this.value);
      $("#ft-aliq", el).value = b > 0 && e > 0 ? A.numero(Math.round(e / b * 10000) / 100) : "";
      conta();
    };
    $$(".ft-r", el).forEach(function (i) { i.oninput = conta; });
    if (!n0 && $("#ft-aliq", el).value.trim()) pelaAliq();
    sugerirDas(); conta();
    verAvulso();
    // rascunho: volta o que estava preenchido
    if (op.rascunho) {
      var rc = op.rascunho.campos || {};
      CAMPOS_RASC.forEach(function (id) { var x = $("#" + id, el); if (x && rc[id] !== undefined) x.value = rc[id]; });
      MARCAS_RASC.forEach(function (id) { var x = $("#" + id, el); if (x && rc[id] !== undefined) x.checked = !!rc[id]; });
      if (RET.some(function (x) { return rc["ft-r-" + x[0]]; })) $("#ft-ret-box", el).open = true;
      verRec(); verAvulso(); conta();
      A.avisar("📝 Continuando a nota que não foi salva.", "ok");
    }
    // guarda sozinho a cada mudança (e já ao abrir uma nota lida do arquivo)
    var arqRasc = op.rascunho ? op.rascunho.arq : null, tRasc = null;
    function salvarRasc() {
      if (salvou) return;
      var campos = {};
      CAMPOS_RASC.forEach(function (id) { var x = $("#" + id, el); if (x) campos[id] = x.value; });
      MARCAS_RASC.forEach(function (id) { var x = $("#" + id, el); if (x) campos[id] = x.checked; });
      guardarRasc({ em: Date.now(), campos: campos, arq: arqRasc,
        op: { notaId: n0 ? n0.id : null, lida: op.lida || null, comprovante: op.comprovante || null, deposito: op.deposito || null, avulso: !!op.avulso, valor: op.valor || null, data: op.data || null, bruto: op.bruto ? String(op.bruto).slice(0, 5000) : null } });
    }
    var mudou = function () { mexeu = true; clearTimeout(tRasc); tRasc = setTimeout(salvarRasc, 300); };
    el.addEventListener("input", mudou); el.addEventListener("change", mudou);
    if (op.arquivo && !arqRasc && op.arquivo.size < 3500000) {
      var fr = new FileReader();
      fr.onload = function () { arqRasc = { url: fr.result, nome: op.arquivo.name || "nota", tipo: op.arquivo.type || "" }; if (mexeu) salvarRasc(); };
      fr.readAsDataURL(op.arquivo);
    }
    if (mexeu) salvarRasc();
    $("#ft-salvar", el).onclick = function () {
      var b = this, v = ler(), cli = $("#ft-cli", el).value.trim(), txt = $("#ft-obra", el).value.trim() || cli;
      var erro = !txt ? "Informe a empresa (tomador)." : !(v.bruto > 0) ? "Informe o valor bruto da nota." : !(v.liq > 0) ? "Os impostos retidos passam do valor bruto: confira." : !$("#ft-data", el).value ? "Informe a data de emissão." : "";
      if (erro) { $("#ft-erro", el).innerHTML = '<div class="aviso erro">' + erro + "</div>"; return; }
      var rs = resolver(txt), rec = $("#ft-rec", el).checked, av = $("#ft-avulso", el).checked;
      var dados = { obra_id: rs.obra_id, destino: rs.destino, cliente: cli || txt, numero_nota: $("#ft-num", el).value.trim() || null, emitida_em: $("#ft-data", el).value,
        valor: v.liq, valor_bruto: v.bruto, retencoes: v.ret, imposto_empresa: v.emp || null, tomador_cnpj: dig($("#ft-cnpj", el).value) || null,
        descricao: $("#ft-desc", el).value.trim() || null, recebido: rec, recebido_em: rec ? $("#ft-rec-em", el).value || A.isoLocal(new Date()) : null, avulso: av };
      if (av) { dados.numero_nota = null; dados.retencoes = {}; dados.valor = v.bruto; }
      if (!n0 && d.chave) dados.chave_nfse = d.chave;
      if (!n0 && op.comprovante) { dados.comprovante_receb = op.comprovante; dados.valor_recebido = op.valor || null; }
      if (!n0 && op.deposito) { dados.deposito_id = op.deposito.id || null; dados.deposito_hash = op.deposito.hash || null; if (!dados.valor_recebido) dados.valor_recebido = op.valor || null; }
      // a mesma nota não entra duas vezes (mesma chave da NFS-e ou mesmo número): bloqueia, sem "salvar mesmo assim"
      var rep = !av && notaRepetida(dados.numero_nota, dados.chave_nfse || (n0 && n0.chave_nfse), n0 && n0.id);
      if (rep) { $("#ft-erro", el).innerHTML = '<div class="aviso erro">' + textoRepetida(rep) + "</div>"; return; }
      A.ocupado(b, true, "Salvando...");
      var f = op.arquivo, ehPdf = f && (/pdf/.test(f.type) || /\.pdf$/i.test(f.name || ""));
      var pArq = !f ? Promise.resolve(null) : (/^image\//.test(f.type) ? A.prepararFoto(f, [], 1800).then(function (bl) { return { bl: bl, ext: "jpg", tipo: "image/jpeg" }; })
        : Promise.resolve({ bl: f, ext: ehPdf ? "pdf" : "xml", tipo: ehPdf ? "application/pdf" : "text/xml" })).then(function (a) {
          var cam = caminhoNota(dados, a.ext);
          return P.q(P.sb.storage.from("fotos").upload(cam, a.bl, { contentType: a.tipo })).then(function () { return cam; });
        }).catch(function () { A.avisar("⚠️ A nota será salva, mas o ARQUIVO não foi guardado. Abra a nota depois e anexe de novo.", "erro"); return null; });   // sem o arquivo, a nota é salva do mesmo jeito
      pArq.then(function (cam) {
        if (cam) dados.arquivo = cam;
        return gravarReceita(n0 && n0.id, dados);
      }).then(function (n) {
        salvou = true; clearTimeout(tRasc); apagarRasc();
        P.trocar(P.S.receitas, n); j.fechar();
        if (n.emitida_em < periodo().de) filtro.periodo = "tudo";
        A.avisar("🧾 Nota salva: " + empresaDe(n) + " · bruto " + dinheiro(contas(n).bruto) + " · ficou " + dinheiro(contas(n).ficou), "ok");
        if (depois) depois();
      }).catch(function (e) {
        A.ocupado(b, false);
        var m = A.msgErro(e);
        if (/valor_bruto|retencoes|imposto_empresa|tomador_cnpj/.test(m)) m = "O banco ainda não tem os campos de impostos. Rode no Supabase o supabase.sql atualizado e depois notify pgrst, 'reload schema';";
        if (/receitas_chave_idx|receitas_numero_idx|duplicate key/i.test(m)) m = "⛔ Esta nota já foi lançada (mesma chave ou mesmo número). Ela não pode ser lançada de novo.";
        $("#ft-erro", el).innerHTML = '<div class="aviso erro">' + esc(m) + "</div>";
      });
    };
    if ($("#ft-apagar", el)) $("#ft-apagar", el).onclick = function () {
      if (!A.confirmar("Apagar esta nota de serviço?")) return;
      P.q(P.sb.from("receitas").delete().eq("id", n0.id)).then(function () { salvou = true; apagarRasc(); P.tirar(P.S.receitas, n0.id); j.fechar(); if (depois) depois(); }).catch(P.falhou);
    };
  }

  // ---------------- resultado por obra ----------------
  function montar() {
    var pr = periodo(), g = {};
    var grupo = function (k, nome) { return g[k] = g[k] || { k: k, nome: nome, notas: [], compras: [], desp: [], pags: [], recebido: 0, notasV: 0, impEmp: 0, mat: 0, mo: 0, av: 0, portal: 0 }; };
    var nomeK = function (x) { return rotuloDe(x) || "Sem obra definida"; };
    P.S.receitas.forEach(function (n) { if (n.emitida_em < pr.de || n.emitida_em >= pr.ate) return; var x = grupo(chave(n) || "-", nomeK(n)); x.notas.push(n); x.notasV += Number(n.valor); x.impEmp += contas(n).emp; if (n.recebido) x.recebido += Number(n.valor); });
    (P.S.compras || []).forEach(function (c) {
      if (c.comprado_em < pr.de || c.comprado_em >= pr.ate) return;
      var x = grupo(chave(c) || "-", nomeK(c));
      if (c.tipo === "despesa") { x.desp.push(c); x.av += Number(c.valor); } else { x.compras.push(c); x.mat += Number(c.valor); }
    });
    (P.S.pag || []).forEach(function (p) {
      var dt = A.isoLocal(new Date(p.pago_em));
      if (dt < pr.de || dt >= pr.ate) return;
      var x = grupo(chave(p) || "-", nomeK(p)); x.pags.push(p); x.mo += Number(p.valor);
    });
    // chamados com valor no portal (Supermercados BH) e sem nota de serviço lançada: o valor do chamado conta como entrada
    Object.keys(g).forEach(function (k) {
      var x = g[k];
      if (/^o:/.test(k) && !x.notas.length) { var o = P.porId(P.S.obras, k.slice(2)); if (o && o.portal && Number(o.portal.valor) > 0) x.portal = Number(o.portal.valor); }
      // notas: líquido recebido menos o imposto da empresa
      x.entrada = x.notasV ? x.notasV - x.impEmp : x.portal; x.gastos = x.mat + x.mo + x.av; x.lucro = x.entrada - x.gastos; x.margem = x.entrada ? x.lucro / x.entrada * 100 : null;
    });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return (a.k === "-") - (b.k === "-") || b.entrada - a.entrada || b.gastos - a.gastos; });
  }
  function pct(v) { return v === null ? "—" : (Math.round(v * 10) / 10).toString().replace(".", ",") + "%"; }
  // 🧮 CONTADOR: honorário fixo do mês + uma porcentagem sobre cada nota emitida no mês. Fica em quadro SEPARADO (só para controle):
  // não entra no imposto da nota, no "Ficou para a empresa" nem no resultado das obras.
  var CHAVE_CT = "age_contador_v1";
  function cfgCT() { try { var o = JSON.parse(localStorage.getItem(CHAVE_CT) || "null"); if (o) return { fixo: Number(o.fixo) || 0, pct: Number(o.pct) || 0, base: o.base === "liquido" ? "liquido" : "bruto" }; } catch (e) { /* sem armazenamento */ } return { fixo: 600, pct: 0, base: "bruto" }; }
  function salvarCT(o) { try { localStorage.setItem(CHAVE_CT, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } }
  function configContador(depois) {
    var c0 = cfgCT();
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Honorário do contador: um <b>valor fixo por mês</b> mais uma <b>porcentagem sobre cada nota emitida no mês</b>. Aparece à parte, só para controle.</p>' +
      '<div class="duas"><div><label for="ct-fixo">Valor fixo por mês (R$)</label><input id="ct-fixo" inputmode="decimal"></div><div><label for="ct-pct">Porcentagem sobre cada nota (%)</label><input id="ct-pct" inputmode="decimal" placeholder="Ex.: 1,5"></div></div>' +
      '<label for="ct-base">A porcentagem é sobre o valor</label><select id="ct-base"><option value="bruto">bruto da nota (antes das retenções)</option><option value="liquido">líquido da nota (depois das retenções)</option></select>' +
      '<div class="acoes"><button class="prim" id="ct-salvar">💾 Salvar</button><button id="ct-fim">Cancelar</button></div>', { titulo: "⚙ Contador", larga: true, fixa: true, semRascunho: true });
    var el = j.el;
    $("#ct-fixo", el).value = String(c0.fixo).replace(".", ","); $("#ct-pct", el).value = c0.pct ? String(c0.pct).replace(".", ",") : ""; $("#ct-base", el).value = c0.base;
    $("#ct-fim", el).onclick = function () { j.fechar(); };
    $("#ct-salvar", el).onclick = function () {
      var pct = A.lerNumero($("#ct-pct", el).value) || 0;
      if (pct < 0 || pct > 100) { A.avisar("A porcentagem tem de ficar entre 0 e 100.", "erro"); return; }
      salvarCT({ fixo: A.lerNumero($("#ct-fixo", el).value) || 0, pct: pct, base: $("#ct-base", el).value });
      j.fechar(); A.avisar("🧮 Contador salvo", "ok"); if (depois) depois();
    };
  }
  var mesCT = "";
  function contador(r) {
    var c = cfgCT(), h = new Date(), meses = [];
    for (var i = 0; i < 12; i++) { var d = new Date(h.getFullYear(), h.getMonth() - i, 1); meses.push(d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2)); }
    if (!mesCT || meses.indexOf(mesCT) < 0) mesCT = meses[0];
    var NM = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"], nomeMes = function (m) { return NM[Number(m.slice(5)) - 1] + "/" + m.slice(0, 4); };
    var notasMes = function (m) { return (P.S.receitas || []).filter(function (n) { return !n.avulso && String(n.emitida_em).slice(0, 7) === m; }).sort(function (a, b) { return a.emitida_em < b.emitida_em ? -1 : 1; }); };
    var valorPct = function (n) { var ct = contas(n), base = c.base === "liquido" ? ct.liq : ct.bruto; return Math.round(base * c.pct) / 100; };
    var calc = function (m) { var ns = notasMes(m), pcs = ns.reduce(function (t, n) { return t + valorPct(n); }, 0); pcs = Math.round(pcs * 100) / 100; return { ns: ns, pcs: pcs, fixo: c.fixo, total: Math.round((c.fixo + pcs) * 100) / 100 }; };
    var t = calc(mesCT), tile = function (rot, v, cor, ds) { return '<div class="ladrilho" style="border-left:4px solid var(--' + cor + ')"><div class="r">' + rot + '</div><div class="v" style="font-size:1.25em">' + dinheiro(v) + "</div>" + (ds ? '<div class="d">' + ds + "</div>" : "") + "</div>"; };
    var pctTxt = String(c.pct).replace(".", ",") + "%";
    r.innerHTML = '<p class="peq mudo">Honorário do contador, <b>separado</b> do imposto e do resultado das obras. Fixo + ' + (c.pct ? pctTxt : "porcentagem") + " sobre cada nota emitida no mês (" + (c.base === "liquido" ? "valor líquido" : "valor bruto") + ").</p>" +
      '<div class="filtros"><select id="ct-mes" aria-label="Mês">' + meses.map(function (m) { return '<option value="' + m + '">' + nomeMes(m) + "</option>"; }).join("") + '</select><button id="ct-cfg">⚙ Contador</button><button id="ct-env">📤 Enviar resumo</button></div>' +
      (c.pct ? "" : '<div class="aviso">Informe a <b>porcentagem do contador</b> em <b>⚙ Contador</b>. Enquanto isso, só o valor fixo é somado.</div>') +
      '<div class="grade">' + tile("Valor fixo do mês", t.fixo, "prim") + tile("% sobre as notas", t.pcs, "atencao", t.ns.length + " nota(s) emitida(s)") + tile("🧮 Total do contador em " + nomeMes(mesCT), t.total, "bom") + "</div>" +
      (t.ns.length ? '<div class="tabela-caixa"><table><thead><tr><th>Emissão</th><th>Nota</th><th>Cliente</th><th class="num">' + (c.base === "liquido" ? "Líquido" : "Bruto") + '</th><th class="num">' + pctTxt + "</th></tr></thead><tbody>" +
        t.ns.map(function (n) { var ct = contas(n); return "<tr><td>" + A.dataSimples(n.emitida_em) + "</td><td>" + esc(n.numero_nota || "s/ nº") + "</td><td>" + esc(rotuloDe(n)) + '</td><td class="num">' + dinheiro(c.base === "liquido" ? ct.liq : ct.bruto) + '</td><td class="num">' + dinheiro(valorPct(n)) + "</td></tr>"; }).join("") +
        '<tr><td colspan="4"><b>Total das porcentagens</b></td><td class="num"><b>' + dinheiro(t.pcs) + '</b></td></tr><tr><td colspan="4"><b>+ valor fixo</b></td><td class="num"><b>' + dinheiro(t.fixo) + '</b></td></tr><tr><td colspan="4"><b>Total do contador no mês</b></td><td class="num"><b>' + dinheiro(t.total) + "</b></td></tr></tbody></table></div>"
        : '<div class="cartao vazio">Nenhuma nota emitida neste mês: só o valor fixo.</div>') +
      '<h3 style="margin:14px 0 4px">Mês a mês</h3><div class="tabela-caixa"><table><thead><tr><th>Mês</th><th class="num">Notas</th><th class="num">Fixo</th><th class="num">%</th><th class="num">Total</th></tr></thead><tbody>' +
      meses.map(function (m) { var x = calc(m); return "<tr><td>" + nomeMes(m) + '</td><td class="num">' + x.ns.length + '</td><td class="num">' + dinheiro(x.fixo) + '</td><td class="num">' + dinheiro(x.pcs) + '</td><td class="num"><b>' + dinheiro(x.total) + "</b></td></tr>"; }).join("") + "</tbody></table></div>";
    $("#ct-mes", r).value = mesCT;
    $("#ct-mes", r).onchange = function () { mesCT = this.value; contador(r); };
    $("#ct-cfg", r).onclick = function () { configContador(function () { contador(r); }); };
    $("#ct-env", r).onclick = function () {
      var E = A.CFG.EMPRESA || {};
      A.compartilhar({ titulo: "Contador " + nomeMes(mesCT), texto: "*" + (E.nome || "AGE") + " - Contador, " + nomeMes(mesCT) + "*\nValor fixo: " + dinheiro(t.fixo) + "\nNotas emitidas no mês: " + t.ns.length + (c.pct ? " (" + pctTxt + " sobre o " + (c.base === "liquido" ? "líquido" : "bruto") + ")" : "") +
        t.ns.map(function (n) { var ct = contas(n); return "\n- Nota " + (n.numero_nota || "s/ nº") + " " + (n.cliente || "") + ": " + dinheiro(c.base === "liquido" ? ct.liq : ct.bruto) + " -> " + dinheiro(valorPct(n)); }).join("") + "\nTotal das porcentagens: " + dinheiro(t.pcs) + "\n*Total do mês: " + dinheiro(t.total) + "*" });
    };
  }
  // 💵 CAIXA do período: o que ENTROU (notas recebidas) e o que SAIU (equipe, material/despesas e repasses a sócios), cada coisa em sua linha.
  // Repasse a sócio fica separado: não é custo de obra e não entra no "Resultado por obra".
  function caixa(r) {
    var pr = periodo(), dia = function (iso) { return A.isoLocal(new Date(iso)); }, emP = function (d) { return d >= pr.de && d < pr.ate; };
    var recebidas = (P.S.receitas || []).filter(function (n) { return n.recebido && n.recebido_em && emP(String(n.recebido_em).slice(0, 10)); });
    var entrou = recebidas.reduce(function (t, n) { return t + (Number(n.valor_recebido) || contas(n).liq); }, 0);
    var aReceber = (P.S.receitas || []).filter(function (n) { return !n.recebido && emP(n.emitida_em); }).reduce(function (t, n) { return t + contas(n).liq; }, 0);
    var pags = (P.S.pag || []).filter(function (x) { return emP(dia(x.pago_em)); });
    var porPessoa = {};
    pags.forEach(function (x) {
      var nome = P.nomeFunc(x.funcionario_id) || x.favorecido || "—", k = nome;
      if (!porPessoa[k]) porPessoa[k] = { nome: nome, n: 0, total: 0, itens: [] };
      porPessoa[k].n++; porPessoa[k].total += Number(x.valor); porPessoa[k].itens.push(x);
    });
    var pessoas = Object.keys(porPessoa).map(function (k) { return porPessoa[k]; }).sort(function (a, b) { return b.total - a.total; });
    var equipe = pags.reduce(function (t, x) { return t + Number(x.valor); }, 0);
    var compras = (P.S.compras || []).filter(function (c) { return c.pago !== false && emP(c.comprado_em); }).reduce(function (t, c) { return t + Number(c.valor); }, 0);
    var reps = (P.S.socRep || []).filter(function (x) { return emP(dia(x.pago_em)); });
    var repassado = reps.filter(function (x) { return x.tipo !== "aporte"; }).reduce(function (t, x) { return t + Number(x.valor); }, 0);
    var aportes = reps.filter(function (x) { return x.tipo === "aporte"; }).reduce(function (t, x) { return t + Number(x.valor); }, 0);
    var sobra = entrou - equipe - compras, saldo = sobra - repassado + aportes;
    var hora = function (iso) { var d = new Date(iso); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); };
    var tile = function (rot, v, cor, ds) { return '<div class="ladrilho" style="border-left:4px solid var(--' + cor + ')"><div class="r">' + rot + '</div><div class="v" style="font-size:1.25em">' + dinheiro(v) + '</div>' + (ds ? '<div class="d">' + ds + "</div>" : "") + "</div>"; };
    r.innerHTML = '<p class="peq mudo">Entradas e saídas <b>pela data em que o dinheiro entrou ou saiu</b>. Pagamentos da equipe vêm de 💰 Pagamentos, material e despesas de 🧾 Compras (só as pagas) e repasses de 👔 Sócios. <b>Repasse a sócio não é custo de obra</b>: aparece só aqui, em linha separada.</p>' +
      '<div class="grade">' + tile("✅ Entrou (notas recebidas)", entrou, "bom", recebidas.length + " nota(s)") + tile("👷 Equipe", equipe, "eletrica", pags.length + " pagamento(s)") + tile("🧱 Material e despesas pagas", compras, "pintura") +
      tile("Sobra da empresa", sobra, sobra < 0 ? "critico" : "prim", "antes dos sócios") + tile("👔 Repassado a sócios", repassado, "atencao", aportes ? "+ " + dinheiro(aportes) + " que sócio pagou pela empresa" : "") + tile("💵 Saldo do caixa", saldo, saldo < 0 ? "critico" : "bom", "depois dos sócios") + "</div>" +
      (aReceber ? '<div class="aviso">⏳ ' + dinheiro(aReceber) + " em notas emitidas neste período ainda <b>a receber</b> (não entram no caixa).</div>" : "") +
      '<h3 style="margin:14px 0 4px">👷 Pagamentos da equipe por pessoa</h3>' + (pessoas.length ? '<div class="tabela-caixa"><table><thead><tr><th>Pessoa</th><th class="num">Pagamentos</th><th class="num">Total</th></tr></thead><tbody>' +
        pessoas.map(function (p) { return "<tr><td><b>" + esc(p.nome) + '</b><div class="peq mudo">' + p.itens.sort(function (a, b) { return a.pago_em < b.pago_em ? -1 : 1; }).map(function (x) { return A.dataSimples(dia(x.pago_em)) + " " + hora(x.pago_em) + " " + dinheiro(x.valor); }).join(" · ") + '</div></td><td class="num">' + p.n + '</td><td class="num"><b>' + dinheiro(p.total) + "</b></td></tr>"; }).join("") +
        '<tr><td><b>Total da equipe</b></td><td class="num">' + pags.length + '</td><td class="num"><b>' + dinheiro(equipe) + "</b></td></tr></tbody></table></div>" : '<div class="cartao vazio">Nenhum pagamento da equipe neste período.</div>') +
      '<h3 style="margin:14px 0 4px">👔 Repasses a sócios</h3>' + (reps.length ? '<div class="tabela-caixa"><table><tbody>' + reps.sort(function (a, b) { return a.pago_em < b.pago_em ? -1 : 1; }).map(function (x) {
        var so = (P.S.socios || []).filter(function (y) { return y.id === x.socio_id; })[0];
        return "<tr><td>" + A.dataSimples(dia(x.pago_em)) + " " + hora(x.pago_em) + "</td><td>" + esc(so ? so.nome : "") + (x.favorecido ? '<div class="peq mudo">' + esc(x.favorecido) + "</div>" : "") + "</td><td>" + (x.tipo === "aporte" ? "sócio pagou pela empresa" : "repasse") + '</td><td class="num">' + dinheiro(x.valor) + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<div class="cartao vazio">Nenhum repasse a sócio neste período.</div>');
  }
  function resultado(r, mudou) {
    var b = semAcento(filtro.busca), ls = montar().filter(function (x) { return !b || semAcento(x.nome).indexOf(b) >= 0; });
    var T = ls.filter(function (x) { return x.k !== "-"; }).reduce(function (t, x) { t.e += x.entrada; t.m += x.mat; t.o += x.mo; t.a += x.av; return t; }, { e: 0, m: 0, o: 0, a: 0 });
    var sem = ls.filter(function (x) { return x.k === "-"; })[0];
    r.innerHTML = (ls.length ? '<div class="tabela-caixa"><table><thead><tr><th>Obra / cliente</th><th class="num">Notas (entrada, sem impostos)</th><th class="num">🧱 Materiais</th><th class="num">👷 Mão de obra</th><th class="num">⛽ Avulsos</th><th class="num">Resultado</th><th class="num">Margem</th><th></th></tr></thead><tbody>' +
      ls.map(function (x, i) {
        return "<tr" + (x.k === "-" ? ' class="mudo"' : "") + "><td><b>" + esc(x.nome) + "</b>" + (x.portal && !x.notasV ? '<div class="peq mudo">valor do chamado no portal</div>' : x.notasV && x.recebido < x.notasV ? '<div class="peq"><span class="selo atencao">a receber ' + dinheiro(x.notasV - x.recebido) + "</span></div>" : "") +
          '</td><td class="num">' + (x.entrada ? dinheiro(x.entrada) : "—") + '</td><td class="num">' + dinheiro(x.mat) + '</td><td class="num">' + dinheiro(x.mo) + '</td><td class="num">' + dinheiro(x.av) +
          '</td><td class="num"><b style="color:var(--' + (x.lucro < 0 ? "critico" : "bom") + ')">' + (x.entrada ? dinheiro(x.lucro) : "—") + '</b></td><td class="num">' + (x.entrada ? pct(x.margem) : "—") +
          '</td><td><button class="peq" data-ft-res="' + i + '">Ver</button></td></tr>';
      }).join("") +
      '<tr><td><b>Total (com obra)</b></td><td class="num"><b>' + dinheiro(T.e) + '</b></td><td class="num">' + dinheiro(T.m) + '</td><td class="num">' + dinheiro(T.o) + '</td><td class="num">' + dinheiro(T.a) +
      '</td><td class="num"><b>' + dinheiro(T.e - T.m - T.o - T.a) + '</b></td><td class="num">' + (T.e ? pct((T.e - T.m - T.o - T.a) / T.e * 100) : "—") + "</td><td></td></tr></tbody></table></div>" +
      (sem ? '<div class="aviso">⚠️ ' + dinheiro(sem.gastos + sem.notasV) + ' estão <b>sem obra definida</b> (compras sem “Para onde foi” ou pagamentos sem “Obra / cliente”). Toque em <b>Ver</b> na linha e informe a obra para entrarem no resultado certo.</div>' : "") +
      '<div class="acoes"><button id="ft-csv">⬇ Planilha (CSV)</button></div>'
      : '<div class="cartao vazio">Nada neste período. Lance notas de serviço aqui, as compras em 🧾 Compras (com “Para onde foi”) e os pagamentos da equipe com a obra.</div>');
    $$("[data-ft-res]", r).forEach(function (bt) { bt.onclick = function () { detalhe(ls[Number(bt.dataset.ftRes)], mudou); }; });
    if ($("#ft-csv", r)) $("#ft-csv", r).onclick = function () { baixarCsv(ls); };
  }
  function textoResultado(x) {
    return "*" + ((A.CFG.EMPRESA || {}).nome || "AGE") + " — Resultado: " + x.nome + "*\n" +
      (x.notasV ? "🧾 Notas de serviço: " + dinheiro(x.notasV) + (x.recebido < x.notasV ? " (recebido " + dinheiro(x.recebido) + ")" : "") : x.portal ? "🧾 Valor do chamado: " + dinheiro(x.portal) : "🧾 Notas de serviço: —") +
      (x.impEmp ? "\n🏛️ Imposto da empresa: " + dinheiro(x.impEmp) : "") + "\n🧱 Materiais: " + dinheiro(x.mat) + "\n👷 Mão de obra: " + dinheiro(x.mo) + "\n⛽ Avulsos (gasolina, lanche e outros): " + dinheiro(x.av) +
      "\nTotal de gastos: " + dinheiro(x.gastos) + (x.entrada ? "\n*Resultado: " + dinheiro(x.lucro) + " (" + pct(x.margem) + ")*" : "");
  }
  function detalhe(x, mudou) {
    var linha = function (dt, txt, v, extra) { return "<tr><td>" + esc(A.dataSimples(dt)) + "</td><td>" + txt + '</td><td class="num">' + dinheiro(v) + "</td><td>" + (extra || "") + "</td></tr>"; };
    var obraSel = function (tab, id) { return x.k === "-" ? '<button class="peq" data-ft-obra="' + tab + ":" + id + '">📍 Informar obra</button>' : ""; };
    var sec = function (tit, v, linhas) { return linhas.length ? '<h3 style="margin:12px 0 4px">' + tit + " · " + dinheiro(v) + '</h3><div class="tabela-caixa"><table><tbody>' + linhas.join("") + "</tbody></table></div>" : ""; };
    var j = A.janela('<div class="grade">' +
      [["🧾 Entrada", x.entrada, "prim"], ["🧱 Materiais", x.mat, "pintura"], ["👷 Mão de obra", x.mo, "eletrica"], ["⛽ Avulsos", x.av, "atencao"], ["Resultado" + (x.entrada ? " (" + pct(x.margem) + ")" : ""), x.lucro, x.lucro < 0 ? "critico" : "bom"]].map(function (y) {
        return '<div class="ladrilho" style="border-left:4px solid var(--' + y[2] + ')"><div class="r">' + y[0] + '</div><div class="v" style="font-size:1.2em">' + dinheiro(y[1]) + "</div></div>";
      }).join("") + "</div>" +
      sec("🧾 Notas de serviço", x.notasV, x.notas.map(function (n) { return linha(n.emitida_em, "Nota " + esc(n.numero_nota || "s/ nº") + (n.descricao ? " · " + esc(n.descricao.slice(0, 80)) : "") + (n.recebido ? ' <span class="selo bom">recebida</span>' : ' <span class="selo atencao">a receber</span>'), n.valor); })) +
      (x.portal && !x.notasV ? '<div class="peq mudo" style="margin-top:8px">Entrada pelo valor do chamado no portal: ' + dinheiro(x.portal) + "</div>" : "") +
      sec("🧱 Materiais", x.mat, x.compras.map(function (c) { return linha(c.comprado_em, esc(c.fornecedor || "Loja") + (c.itens && c.itens.length ? '<div class="peq mudo">' + esc(c.itens.map(function (y) { return y.item; }).join(", ").slice(0, 120)) + "</div>" : ""), c.valor, obraSel("compras", c.id)); })) +
      sec("👷 Mão de obra", x.mo, x.pags.map(function (p) { return linha(A.isoLocal(new Date(p.pago_em)), esc(P.nomeFunc(p.funcionario_id) || p.favorecido || "—") + (p.descricao ? " · " + esc(p.descricao) : ""), p.valor, obraSel("pagamentos", p.id)); })) +
      sec("⛽ Avulsos", x.av, x.desp.map(function (c) { return linha(c.comprado_em, esc(c.fornecedor || "") + " " + esc(c.descricao || ""), c.valor, obraSel("compras", c.id)); })) +
      (x.k !== "-" ? '<div class="acoes"><button class="prim" id="ft-comp">📤 Compartilhar resultado</button></div>' : ""), { titulo: "📊 " + x.nome, larga: true });
    var el = j.el;
    if ($("#ft-comp", el)) $("#ft-comp", el).onclick = function () { A.compartilhar({ titulo: "Resultado " + x.nome, texto: textoResultado(x) }); };
    $$("[data-ft-obra]", el).forEach(function (bt) {
      bt.onclick = function () {
        var p = bt.dataset.ftObra.split(":"), t = window.prompt("Obra / cliente deste lançamento (ex.: " + (opcoes()[0] || "DEVA") + "):", "");
        if (!t) return;
        var rs = resolver(t), lista = p[0] === "compras" ? P.S.compras : P.S.pag;
        P.q(P.sb.from(p[0]).update(rs).eq("id", p[1]).select().single()).then(function (n) { P.trocar(lista, n); j.fechar(); A.avisar("📍 Obra informada: " + t, "ok"); if (mudou) mudou(); }).catch(P.falhou);
      };
    });
  }
  function baixarCsv(ls) {
    var cel = function (x) { x = String(x === null || x === undefined ? "" : x); return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    var r2 = function (v) { return Number(v || 0).toFixed(2).replace(".", ","); };
    var linhas = [["Obra / cliente", "Notas de serviço (R$)", "Recebido (R$)", "Valor do chamado (R$)", "Materiais (R$)", "Mão de obra (R$)", "Avulsos (R$)", "Total de gastos (R$)", "Resultado (R$)", "Margem (%)"]];
    ls.forEach(function (x) { linhas.push([x.nome, r2(x.notasV), r2(x.recebido), r2(x.portal), r2(x.mat), r2(x.mo), r2(x.av), r2(x.gastos), x.entrada ? r2(x.lucro) : "", x.margem === null ? "" : r2(x.margem)]); });
    var csv = "\ufeff" + linhas.map(function (l) { return l.map(cel).join(";"); }).join("\r\n");
    P.baixar(new Blob([csv], { type: "text/csv;charset=utf-8" }), "resultado-obras-" + A.isoLocal(new Date()) + ".csv");
  }

  // arquivos que chegaram pelo "Compartilhar" do celular (WhatsApp, e-mail, galeria)
  function arquivosDoCompartilhar(rc) {
    var fs = (rc.arquivos || []).slice();
    if (!fs.length && rc.texto) fs = [new File([rc.texto], "comprovante.txt", { type: "text/plain" })];
    return fs;
  }
  function notasCompartilhadas(ctx, rc, depois) {
    P = ctx; var fs = arquivosDoCompartilhar(rc);
    if (!fs.length) return;
    if (fs.length > 1) lote(fs, depois); else receber(fs[0], depois);
  }
  function depositosCompartilhados(ctx, rc, depois) {
    P = ctx; var fs = arquivosDoCompartilhar(rc);
    if (fs.length) loteDepositos(fs, depois);
  }
  window.AGE_FAT = { ver: ver, abrirBoletos: function () { filtro.aba = "boletos"; if (P && location.hash === "#faturamento" && P.rota) P.rota(); }, resultadoTodos: function (ctx) { P = ctx; var antes = filtro.periodo; filtro.periodo = "tudo"; try { return montar(); } finally { filtro.periodo = antes; } }, dasDaNota: function (n) { var c = contas(n); if (c.emp) return c.emp; var d = dasEstimado(c.bruto, Number(n.retencoes && n.retencoes.iss) || 0); return d ? d.valor : 0; }, lancar: function (ctx, lida, depois) { P = ctx; formulario({ lida: lida }, depois || function () {}); }, dasPct: function () { var d = dasEstimado(100, 1); return d ? { pct: d.pct, semIss: d.semIss, cheio: d.info.efetiva } : null; }, lerNFSe: lerNFSe, motivoRecusa: motivoRecusa, notasCompartilhadas: notasCompartilhadas, depositosCompartilhados: depositosCompartilhados, resolver: function (ctx, t) { P = ctx; return resolver(t); }, rotuloDe: function (ctx, x) { P = ctx; return rotuloDe(x); },
    // 🏦 extrato do banco em PDF: entradas (créditos) e saídas (débitos) com data, descrição, nome, CPF/CNPJ e valor
    lerExtrato: function (ctx, f) {
      P = ctx;
      return window.AGE_PAG.carregarPdfjs().then(function () { return pecasTodas(f); }).then(function (pecas) {
        var ex = extratoDoPdf(pecas); if (!ex) return ex;
        // CNPJ/CPF do titular da conta: o primeiro que aparece no alto da primeira página (antes da tabela)
        var top = pecas.filter(function (p) { return /\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}/.test(p.s); }).sort(function (a, b) { return b.y - a.y; })[0];
        var m = top && top.s.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}/);
        ex.titular = m ? dig(m[0]) : "";
        return ex;
      });
    },
    // 📥 Ler arquivo: é uma NFS-e (DANFSe, XML ABRASF ou "nota fiscal de serviço") com o CNPJ da AGE? Só então a entrada única manda para cá
    reconheceNota: function (t) {
      t = String(t || ""); var meu = dig((A.CFG.EMPRESA || {}).documento);
      var nf = /DANFSe|documento\s+auxiliar\s+da\s+nfs-?e|<\s*(?:\w+:)?(?:CompNfse|Nfse|InfNfse)\b/i.test(t) || (/nota\s+fiscal\s+(eletr[oô]nica\s+)?de\s+servi[cç]os?/i.test(t) && /prestador/i.test(t));
      return !!(nf && meu.length >= 11 && t.replace(/\D/g, "").indexOf(meu) >= 0);
    },
    // 📥 Ler arquivo: comprovante de Pix/TED/SISPAG de dinheiro que a AGE RECEBEU ("Recebido de …", quem pagou não é a AGE) → 💰 Recebi um depósito (acha a nota e dá baixa)
    reconheceRecebimento: function (t) {
      t = String(t || ""); var meu = dig((A.CFG.EMPRESA || {}).documento);
      var pix = /E\d{8}[0-9A-Za-z]{23}/.test(t.replace(/\s/g, ""));
      // layout "Comprovante de envio Pix" com blocos Recebedor / Pagador (ex.: Sicoob): vale quando o RECEBEDOR é a AGE e o pagador é outra pessoa
      var rec = t.match(/recebedor([\s\S]*?)pagador([\s\S]*)$/i), recAge = false;
      if (rec && meu.length >= 11) { var dr = (rec[1].match(/\d[\d.*\/-]*\d/g) || []).join("").replace(/\D/g, ""); recAge = dr.length >= 6 && meu.indexOf(dr) >= 0; }
      if (recAge && /comprovante|pix/i.test(t) && pix) return !(pagadorDe(t).doc && pagadorDe(t).doc.indexOf(meu) >= 0);
      if (!(/recebido\s+de|pix\s+recebido|voc[eê]\s+recebeu|cr[eé]dito\s+recebido/i.test(t) && (pix || /ag[eê]ncia|institui[cç][aã]o|autentica/i.test(t)) && /comprovante|pix|transfer[eê]ncia|\bTED\b|sispag|dep[oó]sito/i.test(t))) return false;
      if (/pago\s+para|enviado\s+para|pagamento\s+realizado/i.test(t) && !/recebido\s+de/i.test(t)) return false;
      var pg = pagadorDe(t);   // se quem pagou é a própria AGE, não é recebimento
      if (meu.length >= 11 && pg.doc && pg.doc.indexOf(meu) >= 0) return false;
      return true;
    },
    lerArquivos: function (ctx, fs, depois) { P = ctx; depois = depois || function () {}; if (fs.length > 1) lote(fs, depois); else receber(fs[0], depois); },
    baixaPelasEntradas: function (ctx, f, depois) { P = ctx; loteDepositos(Array.isArray(f) ? f : [f], depois); },
    datalist: function (ctx, id) { P = ctx; return datalist(id); }, aReceber: function (S) { return (S.receitas || []).filter(function (n) { return !n.recebido; }); } };
})();
