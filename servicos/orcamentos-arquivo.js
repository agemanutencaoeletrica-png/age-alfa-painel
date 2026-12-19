// 📐 Orçamentos que a AGE emitiu, guardados por CNPJ do cliente e conferidos com as notas fiscais.
// Entram pelo 📥 Ler arquivo (destino "orçamento"); sem SQL novo: arquivo no bucket "fotos" (admin/orcamentos/<CNPJ>/...) e lista em app_config "orcamentos_arquivo" = { itens: [...] }.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "orcamentos_arquivo", LOCAL = "age_orcamentos_arquivo";
  var P = null, cfg = { itens: [] };
  var MESES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };

  function dig(t) { return String(t || "").replace(/\D/g, ""); }
  function norm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
  function fmtCnpj(t) { var d = dig(t); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4") : String(t || ""); }
  function din(n) { return A.dinheiro(n); }
  function meuCnpj() { return dig((A.CFG.EMPRESA || {}).documento); }

  // orçamento ou proposta que a AGE EMITIU: o título está no começo, a AGE aparece antes do "cliente" e há valor em reais
  function reconhece(t) {
    t = String(t || ""); var head = t.slice(0, 700);
    if (!/(^|\n)\s*(?:[^\n]{0,40})?(or[çc]amento|proposta\s+comercial)/i.test(head)) return false;
    var iCli = t.search(/clientes?\b/i); if (iCli < 0 || !/R\$\s*[\d.]+,\d{2}/.test(t)) return false;
    var meu = meuCnpj(), pos = -1, m = /\bAGE\b/.exec(t); if (m) pos = m.index;
    if (meu) { var raw = t.search(new RegExp(meu.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1\\D?$2\\D?$3\\D?$4\\D?$5"))); if (raw >= 0 && (pos < 0 || raw < pos)) pos = raw; }
    return pos >= 0 && pos < iCli;
  }

  function lerTexto(t) {
    t = String(t || ""); var r = { cliente: "", cnpj: "", data: "", valor: 0, descricao: "" };
    var mc = t.match(/clientes?\s*:?[ \t]*\n+\s*([^\n]+)/i), ms = t.match(/cliente\s*:\s*([^\n]+)/i);
    var nome = ms ? ms[1] : mc ? mc[1] : ""; r.cliente = nome.split("\t")[0].replace(/\s{2,}.*$/, "").trim().slice(0, 120);
    if (/^(data|cnpj|endere)/i.test(r.cliente)) r.cliente = "";
    var meu = meuCnpj(), re = /\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g, x;
    var iC = t.search(/clientes?\b/i);
    while ((x = re.exec(t))) { if (dig(x[0]) !== meu && x.index >= iC) { r.cnpj = dig(x[0]); break; } }
    var best = null, rn = /(\d{2})\/(\d{2})\/(\d{4})/g, rx = /(\d{1,2})\s+de\s+([a-zç]+)\s+de\s+(\d{4})/gi, d1 = rn.exec(t), d2;
    while ((d2 = rx.exec(t)) && !MESES[norm(d2[2])]) { /* só meses válidos */ }
    var c1 = d1 ? { i: d1.index, iso: d1[3] + "-" + d1[2] + "-" + d1[1] } : null;
    var c2 = d2 ? { i: d2.index, iso: d2[3] + "-" + ("0" + MESES[norm(d2[2])]).slice(-2) + "-" + ("0" + d2[1]).slice(-2) } : null;
    best = c1 && c2 ? (c1.i < c2.i ? c1 : c2) : c1 || c2; if (best) r.data = best.iso;
    var mv = t.match(/valor\s+total[\s\S]{0,70}?R\$\s*([\d.]+,\d{2})/i) || t.match(/\btotal\b[\s\S]{0,40}?R\$\s*([\d.]+,\d{2})/i);
    if (mv) r.valor = A.lerNumero(mv[1]);
    else { var todos = (t.match(/R\$\s*[\d.]+,\d{2}/g) || []).map(function (s) { return A.lerNumero(s.replace(/R\$\s*/, "")); }); if (todos.length) r.valor = Math.max.apply(null, todos); }
    var md = t.match(/servi[çc]o\s*:\s*([^\n]+)/i) || t.match(/(?:objeto do or[çc]amento|escopo dos servi[çc]os)\s*\n+\s*([^\n]+)/i) || t.match(/(?:^|\n)\s*(or[çc]amento[^\n]{3,90})/i);
    if (md) r.descricao = md[1].replace(/\t+/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
    return r;
  }

  function carregar(ctx) {
    P = ctx || P;
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      if (c && c.valor && Array.isArray(c.valor.itens)) cfg = c.valor;
      else { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null") || cfg; } catch (e) { /* sem cópia */ } }
    }).catch(function () { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null") || cfg; } catch (e) { /* sem cópia */ } }).then(function () { cfg.itens = cfg.itens || []; return cfg.itens; });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ }
    return Promise.resolve(P.sb.from("app_config").upsert({ chave: CH, valor: cfg, atualizado_em: new Date().toISOString() }, { onConflict: "chave" })).then(function (r) { if (r && r.error) throw r.error; });
  }
  function mesmo(a, b) {
    var ca = dig(a.cnpj), cb = dig(b.cnpj), igualCli = (ca && cb) ? ca === cb : norm(a.cliente) === norm(b.cliente);
    return igualCli && a.data === b.data && Math.abs(Number(a.valor) - Number(b.valor)) < 0.01;
  }
  // a nota que corresponde ao orçamento: mesmo cliente (CNPJ), mesmo valor bruto, emitida na data do orçamento ou depois
  function notaDe(o, usadas) {
    var cands = ((P.S && P.S.receitas) || []).filter(function (n) {
      if (n.avulso || usadas[n.id]) return false;
      var cn = dig(n.tomador_cnpj), co = dig(o.cnpj);
      if (co && cn && co !== cn) return false;
      if (!(co && cn) && norm(n.cliente || "").indexOf(norm(o.cliente).split(" ")[0] || "#") < 0) return false;
      return Math.abs((Number(n.valor_bruto) || Number(n.valor) || 0) - Number(o.valor)) < 0.01 && String(n.emitida_em) >= String(o.data);
    }).sort(function (a, b) { return String(a.emitida_em).localeCompare(String(b.emitida_em)); });
    return cands[0] || null;
  }
  // confere todos os orçamentos guardados com as notas: { casados: [{o, n}], semNota: [o], notasSemOrc: [n] }
  function conferir() {
    var usadas = {}, casados = [], semNota = [];
    cfg.itens.slice().sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); }).forEach(function (o) {
      var n = notaDe(o, usadas); if (n) { usadas[n.id] = true; casados.push({ o: o, n: n }); } else semNota.push(o);
    });
    var notasSemOrc = ((P.S && P.S.receitas) || []).filter(function (n) { return !n.avulso && !usadas[n.id]; });
    return { casados: casados, semNota: semNota, notasSemOrc: notasSemOrc };
  }

  function caminho(o, ext) { var c = dig(o.cnpj); if (c.length !== 14 && c.length !== 11) c = "sem-cnpj"; return "admin/orcamentos/" + c + "/" + (o.data || A.isoLocal(new Date())) + "-" + Math.round(Number(o.valor) || 0) + "-" + A.uuid() + "." + ext; }

  // 📥 Ler arquivo → orçamentos: confere cada um (editável) e guarda o arquivo na pasta do CNPJ
  function lerArquivos(ctx, files, depois) {
    P = ctx;
    var j = A.janela('<div id="oa-st" class="peq">📖 Lendo os orçamentos...</div><div id="oa-res"></div>', { titulo: "📐 Orçamentos emitidos pela AGE", larga: true, fixa: true }), el = j.el, linhas = [];
    carregar(ctx).then(function () {
      return files.reduce(function (pr, f) {
        return pr.then(function () { return window.AGE_PAG.lerArquivo(f).then(function (r) { linhas.push({ f: f, d: lerTexto(r.texto), ok: true }); }, function () { linhas.push({ f: f, d: lerTexto(""), ok: false }); }); });
      }, Promise.resolve());
    }).then(function () { $("#oa-st", el).textContent = "Confira os dados de cada orçamento antes de guardar."; desenhar(); });
    function status(l) {
      var d = l.d; if (!(d.valor > 0) || !d.data) return { t: "⚠️ Falta valor ou data", bom: false };
      if (cfg.itens.some(function (x) { return mesmo(x, d); })) return { t: "⛔ Já guardado (mesmo cliente, data e valor)", bom: false, rep: true };
      if (linhas.some(function (o) { return o !== l && o.marcado !== false && mesmo(o.d, d) && linhas.indexOf(o) < linhas.indexOf(l); })) return { t: "⛔ Repetido neste envio", bom: false, rep: true };
      var n = notaDe(d, {}); return { t: n ? "✅ Nota correspondente: nº " + (n.numero_nota || "-") + " (" + A.dataSimples(n.emitida_em) + ")" : "ℹ️ Ainda sem nota deste valor", bom: true };
    }
    function desenhar() {
      var h = '<div class="aviso">Confira cliente, CNPJ, data e valor. O arquivo é guardado na pasta do CNPJ do cliente.</div>';
      linhas.forEach(function (l, i) {
        var s = status(l); l.s = s; if (l.marcado === undefined) l.marcado = !s.rep && s.bom;
        h += '<div class="cartao" style="margin:6px 0"><label class="linha"><input type="checkbox" data-oa-m="' + i + '"' + (l.marcado ? " checked" : "") + (s.rep ? " disabled" : "") + '> <b>' + esc(l.f.name || "orçamento") + "</b></label>" +
          '<div class="grade2"><label>Cliente<input data-oa-c="' + i + '" value="' + esc(l.d.cliente) + '"></label><label>CNPJ do cliente<input data-oa-n="' + i + '" value="' + esc(fmtCnpj(l.d.cnpj)) + '" placeholder="00.000.000/0000-00"></label>' +
          '<label>Data<input type="date" data-oa-d="' + i + '" value="' + esc(l.d.data) + '"></label><label>Valor (R$)<input data-oa-v="' + i + '" value="' + (l.d.valor ? String(l.d.valor).replace(".", ",") : "") + '"></label></div>' +
          '<label>Serviço<input data-oa-s="' + i + '" value="' + esc(l.d.descricao) + '"></label><div class="peq" id="oa-s' + i + '">' + esc(s.t) + "</div></div>";
      });
      h += '<div class="acoes"><button class="prim" id="oa-salvar">💾 Guardar orçamentos marcados</button><button id="oa-fechar">Fechar</button></div><div id="oa-erro"></div>';
      $("#oa-res", el).innerHTML = h;
      var campo = { c: "cliente", n: "cnpj", d: "data", v: "valor", s: "descricao" };
      Object.keys(campo).forEach(function (k) {
        $$("[data-oa-" + k + "]", el).forEach(function (inp) { inp.oninput = inp.onchange = function () {
          var l = linhas[Number(inp.getAttribute("data-oa-" + k))], v = inp.value;
          l.d[campo[k]] = k === "v" ? A.lerNumero(v) : k === "n" ? dig(v) : v;
          var i = linhas.indexOf(l), st = status(l); $("#oa-s" + i, el).textContent = st.t; l.s = st;
        }; });
      });
      $$("[data-oa-m]", el).forEach(function (cb) { cb.onchange = function () { linhas[Number(cb.getAttribute("data-oa-m"))].marcado = cb.checked; }; });
      $("#oa-fechar", el).onclick = j.fechar;
      $("#oa-salvar", el).onclick = salvar;
    }
    function salvar() {
      var b = $("#oa-salvar", el), sel = linhas.filter(function (l) { return l.marcado; });
      if (!sel.length) { $("#oa-erro", el).innerHTML = '<div class="aviso erro">Marque ao menos um orçamento.</div>'; return; }
      var ruim = sel.filter(function (l) { var s = status(l); return s.rep || !(l.d.valor > 0) || !l.d.data || !l.d.cliente.trim(); });
      if (ruim.length) { $("#oa-erro", el).innerHTML = '<div class="aviso erro">Corrija ' + ruim.length + " orçamento(s): precisa de cliente, data e valor, e não pode ser repetido.</div>"; return; }
      A.ocupado(b, true, "Guardando...");
      var falhas = 0;
      sel.reduce(function (pr, l) {
        return pr.then(function () {
          var f = l.f, ehPdf = /pdf/.test(f.type) || /\.pdf$/i.test(f.name || "");
          var pa = /^image\//.test(f.type) ? A.prepararFoto(f, [], 1800).then(function (bl) { return { bl: bl, ext: "jpg", tipo: "image/jpeg" }; }) : Promise.resolve({ bl: f, ext: ehPdf ? "pdf" : "bin", tipo: ehPdf ? "application/pdf" : f.type || "application/octet-stream" });
          return pa.then(function (a) { var cam = caminho(l.d, a.ext); return P.q(P.sb.storage.from("fotos").upload(cam, a.bl, { contentType: a.tipo })).then(function () { return cam; }); })
            .catch(function () { falhas++; return null; })
            .then(function (cam) { cfg.itens.push({ id: A.uuid(), cnpj: dig(l.d.cnpj), cliente: l.d.cliente.trim(), data: l.d.data, valor: Number(l.d.valor), descricao: l.d.descricao || "", arquivo: cam, nome: f.name || "", em: new Date().toISOString() }); });
        });
      }, Promise.resolve()).then(gravar).then(function () {
        j.fechar(); A.avisar("📐 " + sel.length + " orçamento(s) guardado(s) por CNPJ" + (falhas ? " · ⚠️ " + falhas + " sem o arquivo (envie de novo)" : ""), falhas ? "erro" : "ok");
        if (depois) depois();
      }).catch(function (e) { A.ocupado(b, false); $("#oa-erro", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</div>"; });
    }
  }

  window.AGE_ORCARQ = { reconhece: reconhece, lerTexto: lerTexto, lerArquivos: lerArquivos, carregar: carregar, itens: function () { return cfg.itens; }, conferir: conferir, fmtCnpj: fmtCnpj };
})();
