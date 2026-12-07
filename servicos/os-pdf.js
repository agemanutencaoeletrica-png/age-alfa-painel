// Painel do dono — lê o PDF "Consulta de ordens de serviço" exportado do portal do cliente (uma OS por linha) e devolve
// os chamados no mesmo formato da lista colada, para entrarem na caixa de chamados (admin.js).
(function () {
  "use strict";
  var SITUACAO = /\b(Pendente|Aprovada|Or[cç]ada|Reprovada|Finalizada|Executada|Conclu[ií]da|Cancelada|Em atendimento|Em execu[cç][aã]o)\b/i;
  // prestador desta instalação (config.js → IDENTIDADE): CNPJ ou nome; padrão = AGE
  var EH_AGE = (function () {
    var id = (window.AGE_CONFIG || {}).IDENTIDADE || {}, p = [];
    var c = String(id.cnpj || "").replace(/\D/g, ""); if (c.length === 14) p.push(c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1\\.$2\\.$3")); 
    (id.nomes || []).forEach(function (n) { n = String(n).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); if (n) p.push("\\b" + n + "\\b"); });
    return p.length ? new RegExp(p.join("|"), "i") : /17\.134\.491|\bage\b/i;
  })();
  function isoDeBR(d) { var m = String(d || "").match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + "-" + m[2] + "-" + m[1] : ""; }
  // valor do portal em formato americano ("1,800.00") ou brasileiro ("1.800,00")
  function numero(v) {
    v = String(v || "").trim();
    if (/,\d{2}$/.test(v)) return Number(v.replace(/\./g, "").replace(",", "."));
    return Number(v.replace(/,/g, ""));
  }
  // linha de texto da tabela -> chamado (ou null se não for uma linha de OS)
  function linhaParaChamado(linha) {
    var l = String(linha || "").replace(/\s+/g, " ").trim();
    var m = l.match(/^(\d{3,8}) (\d{3,8}) (.+?) (\d{2}\/\d{2}\/\d{4}) (\S+) (.*)$/);
    if (!m) return null;
    var cod = (m[3].match(/^([LP]?\s*\d{1,4})\b/i) || [])[1];
    if (!cod) return null;
    var resto = m[6], i = resto.search(/(?:^| )\d{5,7} ?- /), desc = (i >= 0 ? resto.slice(0, i) : resto).trim(), pos = i >= 0 ? resto.slice(i) : "";
    var st = pos.match(SITUACAO), sit = st ? st[1] : "";
    var antesSt = st ? pos.slice(0, st.index) : pos;
    var mv = antesSt.match(/(\d{1,3}(?:[.,]\d{3})*[.,]\d{2})\s*$/);
    var item = { numero: m[2], data: m[4], centro: cod.replace(/\s/g, "").toUpperCase(), desc: desc, situacao: sit,
      portal: { os: m[1], osSit: sit, outros: [], lido_em: new Date().toISOString() } };
    if (mv) item.portal.valor = numero(mv[1]);
    if (/finaliz/i.test(sit)) item.portal.status = "Finalizado";
    if (pos && !EH_AGE.test(pos.slice(0, 80))) item.outro = true;   // prestador que não é a AGE
    return item;
  }
  function linhasDaPagina(tc) {
    var pecas = tc.items.filter(function (it) { return String(it.str).trim(); }).map(function (it) { return { s: it.str, x: it.transform[4], y: it.transform[5] }; });
    pecas.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    var linhas = [], ult = null;
    pecas.forEach(function (p) {
      if (ult === null || Math.abs(p.y - ult) > 3) linhas.push([]);
      linhas[linhas.length - 1].push(p); ult = p.y;
    });
    return linhas.map(function (g) { return g.sort(function (a, b) { return a.x - b.x; }).map(function (p) { return p.s; }).join(" "); });
  }
  function lerPdf(f) {
    return window.AGE_PAG.carregarPdfjs().then(function () { return f.arrayBuffer(); })
      .then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; })
      .then(function (doc) {
        var ps = []; for (var n = 1; n <= Math.min(doc.numPages, 60); n++) ps.push(n);
        var linhas = [];
        return ps.reduce(function (pr, n) {
          return pr.then(function () { return doc.getPage(n).then(function (pg) { return pg.getTextContent(); }).then(function (tc) { linhas = linhas.concat(linhasDaPagina(tc)); }); });
        }, Promise.resolve()).then(function () {
          var vistos = {};
          return linhas.map(linhaParaChamado).filter(function (c) { if (!c || vistos[c.numero]) return false; vistos[c.numero] = 1; return true; });
        });
      });
  }
  function ehPdfOS(f) { return /pdf/.test(f.type) || /\.pdf$/i.test(f.name || ""); }
  window.AGE_OSPDF = { ler: lerPdf, linhaParaChamado: linhaParaChamado, ehPdfOS: ehPdfOS, isoDeBR: isoDeBR };
})();
