// Painel do dono — 🏦 BOLETOS (junto das Notas e resultado): guarda o PDF de cada boleto emitido ao cliente (ex.: BH),
// lê vencimento, valor e linha digitável, liga à nota de serviço e AVISA dos vencimentos (hoje, próximos dias e vencidos).
// Guarda em app_config (chave boletos_bh): não precisa rodar SQL. PDFs ficam no mesmo armazenamento das notas (admin/boletos/).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, itens = null, existe = false, carregando = false, filtro = "abertos";
  var CH = "boletos_bh", LOCAL = "age_boletos_bh", DIAS_AVISO = 3;

  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function din(v) { return A.dinheiro(r2(v)); }
  function hoje() { return A.isoLocal(new Date()); }
  function dataBr(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || ""); }
  function dig(t) { return String(t || "").replace(/\D/g, ""); }
  function fmtCnpj(t) { var d = dig(t); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : d; }
  function somaDias(iso, n) { var p = iso.split("-"), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n); return A.isoLocal(d); }
  function diasAte(iso) { var a = hoje().split("-"), b = iso.split("-"); return Math.round((new Date(+b[0], +b[1] - 1, +b[2]) - new Date(+a[0], +a[1] - 1, +a[2])) / 864e5); }

  // ---------------- leitura do boleto ----------------
  // linha digitável (47 números): os 14 últimos = fator de vencimento (4) + valor em centavos (10)
  function decodificar(linha) {
    var d = dig(linha); if (d.length !== 47) return null;
    var fator = Number(d.slice(33, 37)), cent = Number(d.slice(37));
    var r = { valor: cent > 0 ? cent / 100 : 0, vcto: "" };
    if (fator >= 1000) r.vcto = somaDias("2025-02-22", fator - 1000);   // ciclo do fator iniciado em 22/02/2025 (fator 1000)
    return r;
  }
  function acharLinha(t) {
    var m = String(t).match(/\d{5}[.\s]?\d{5}\s+\d{5}[.\s]?\d{6}\s+\d{5}[.\s]?\d{6}\s+\d\s+\d{14}/);
    return m ? dig(m[0]) : "";
  }
  function reconhece(t) { t = String(t || ""); return !!acharLinha(t) && /benefici[aá]rio|ficha de compensa[cç][aã]o|pagador/i.test(t); }
  function lerTexto(t, nomeArq) {
    t = String(t || "");
    var linha = acharLinha(t), dc = linha ? decodificar(linha) : null, r = { linha: linha, vcto: "", valor: 0, doc: "", pagador: "", pagCnpj: "", desc: "", arq: nomeArq || "" };
    if (dc) { r.vcto = dc.vcto; r.valor = dc.valor; }
    var m = t.match(/Vencimento[^0-9]{0,60}(\d{2})\/(\d{2})\/(\d{4})/i);
    if (m) { var v = m[3] + "-" + m[2] + "-" + m[1]; if (!r.vcto) r.vcto = v; }
    if (!r.valor) { m = t.match(/Valor do Documento[^0-9]{0,60}(\d{1,3}(?:\.\d{3})*,\d{2})/i); if (m) r.valor = A.lerNumero(m[1]) || 0; }
    m = t.match(/(?:N[°º]|N[úu]m\.?)\s*do\s*Documento[^0-9\n]{0,40}(\d{1,12})\b/i); if (m) r.doc = m[1];
    var proprio = dig((A.CFG && A.CFG.IDENTIDADE && A.CFG.IDENTIDADE.cnpj) || "");
    var cn = (t.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g) || []).map(dig).filter(function (c) { return c !== proprio; });
    if (cn.length) r.pagCnpj = cn[0];
    m = t.match(/Pagador\s*:\s*([^\n\t]{3,80}?)(?:\s+CNPJ|\s+CPF|\n|\t|$)/i) || t.match(/Pagador\s*[\n\t ]\s*([^\n\t]{3,80})/i); if (m) r.pagador = m[1].replace(/\s+/g, " ").trim();
    // nota fiscal citada nas instruções ("Chamado 26409, Nº nota fiscal 167")
    m = t.match(/nota\s+fiscal\s*(?:n[°ºo.]*\s*)?(\d{1,9})\b/i); if (m) r.notaNum = String(Number(m[1]));
    if (!r.doc && r.notaNum) r.doc = r.notaNum;
    m = t.match(/responsabilidade do benefici[aá]rio([\s\S]{0,500})/i);
    if (m) r.desc = m[1].replace(/\(-\)[\s\S]*$/, "").replace(/Data Limite[^\n]*/i, "").replace(/DESCONTO:[^\n]*/i, "").replace(/\s+/g, " ").trim().slice(0, 300);
    return r;
  }
  function textoPdf(f) {
    if (!window.AGE_PAG || !window.AGE_PAG.carregarPdfjs) return Promise.reject(new Error("Leitor de PDF indisponível. Atualize o app."));
    return window.AGE_PAG.carregarPdfjs().then(function () { return f.arrayBuffer(); })
      .then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; })
      .then(function (doc) {
        var tx = "", n = Math.min(doc.numPages, 4), pr = Promise.resolve();
        for (var i = 1; i <= n; i++) (function (i) {
          pr = pr.then(function () { return doc.getPage(i).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
            var ls = [], y = null;
            tc.items.forEach(function (it) { if (!String(it.str).trim()) return; var yy = it.transform[5]; if (y === null || Math.abs(yy - y) > 3) ls.push([]); ls[ls.length - 1].push(it.str); y = yy; });
            tx += ls.map(function (l) { return l.join(" "); }).join("\n") + "\n";
          }); });
        })(i);
        return pr.then(function () { return tx; });
      });
  }

  // ---------------- guardar / carregar ----------------
  function menu() { if (window.AGE_REDESENHAR_ABAS) window.AGE_REDESENHAR_ABAS(); }
  function carregar(depois) {
    if (carregando) return; carregando = true;
    var local = function () { try { itens = JSON.parse(localStorage.getItem(LOCAL) || "[]"); } catch (e) { itens = []; } };
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      existe = !!c;
      itens = c && c.valor && Array.isArray(c.valor.itens) ? c.valor.itens : null;
      if (!itens) local();
    }).catch(local).then(function () { carregando = false; depois(); menu(); });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(itens)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: { itens: itens }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existe = true; menu(); });
  }
  function abertos() { return (itens || []).filter(function (b) { return !b.pago; }); }
  function urgentes() { var h = hoje(), lim = somaDias(h, DIAS_AVISO); return abertos().filter(function (b) { return b.vcto && b.vcto <= lim; }); }
  // número para o contador da aba: vencidos + que vencem em até 3 dias
  function contar() { return itens ? urgentes().length : 0; }
  function situacao(b) {
    if (b.pago) return { t: "✅ pago" + (b.pago_em ? " " + dataBr(b.pago_em).slice(0, 5) : ""), c: "bom" };
    if (!b.vcto) return { t: "⏳ sem data", c: "atencao" };
    var d = diasAte(b.vcto);
    if (d < 0) return { t: "🔴 vencido há " + (-d) + " dia(s)", c: "critico" };
    if (d === 0) return { t: "🔴 vence HOJE", c: "critico" };
    if (d <= DIAS_AVISO) return { t: "🟠 vence em " + d + " dia(s)", c: "atencao" };
    return { t: "⏳ vence " + dataBr(b.vcto).slice(0, 5), c: "prim" };
  }

  // ---------------- ligação com a nota ----------------
  function notasOpcoes(sel, valor) {
    var ns = (P.S.receitas || []).slice().sort(function (a, b) { return String(b.emitida_em).localeCompare(String(a.emitida_em)); });
    return '<option value="">— sem nota ligada —</option>' + ns.map(function (n) {
      var igual = valor && Math.abs((Number(n.valor_bruto) || Number(n.valor) || 0) - valor) < 0.01;
      return '<option value="' + esc(n.id) + '"' + (n.id === sel ? " selected" : "") + ">" + (igual ? "★ " : "") + "NFS-e " + esc(n.numero_nota || "s/nº") + " · " + esc(n.cliente || "") + " · " + din(n.valor_bruto || n.valor) + " · " + esc(dataBr(n.emitida_em).slice(0, 5)) + "</option>";
    }).join("");
  }
  function notaDe(b) { return b.nota_id ? (P.S.receitas || []).filter(function (n) { return n.id === b.nota_id; })[0] || null : null; }
  function numN(x) { var d = dig(x); return d ? String(Number(d)) : ""; }
  function sugerida(valor, notaNum) {   // nota ainda sem boleto: pelo nº da nota citado no boleto, senão pelo mesmo valor
    var usadas = (itens || []).map(function (x) { return x.nota_id; }), rs = P.S.receitas || [];
    if (notaNum) {
      var p = rs.filter(function (n) { return !n.recebido && usadas.indexOf(n.id) < 0 && numN(n.numero_nota) === notaNum && (!valor || Math.abs((Number(n.valor_bruto) || Number(n.valor) || 0) - valor) < 0.01); });
      if (p.length === 1) return p[0].id;
    }
    var c = rs.filter(function (n) { return !n.recebido && usadas.indexOf(n.id) < 0 && Math.abs((Number(n.valor_bruto) || Number(n.valor) || 0) - valor) < 0.01; });
    return c.length === 1 ? c[0].id : "";
  }

  // ---------------- importar PDFs ----------------
  function importar(ctx, arquivos, depois) {
    P = ctx;
    var fs = Array.prototype.slice.call(arquivos || []).filter(function (f) { return /pdf/.test(f.type) || /\.pdf$/i.test(f.name || ""); });
    if (!fs.length) { A.avisar("Escolha o PDF do boleto.", "erro"); return; }
    var go = function () {
      var lidos = [];
      fs.reduce(function (pr, f) {
        return pr.then(function () { return textoPdf(f).then(function (t) { var r = lerTexto(t, f.name); r.f = f; r.reconhecido = reconhece(t); lidos.push(r); }, function (e) { lidos.push({ f: f, arq: f.name, erro: A.msgErro(e), linha: "", vcto: "", valor: 0 }); }); });
      }, Promise.resolve()).then(function () { conferir(lidos, depois); });
    };
    if (itens === null) carregar(go); else go();
  }
  function conferir(lidos, depois) {
    var ja = (itens || []).map(function (b) { return b.linha; }).filter(Boolean);
    var h = '<p class="peq mudo" style="margin-top:0">Confira o vencimento e o valor lidos de cada boleto. Nada é guardado sem você tocar em <b>Guardar</b>.</p>' +
      lidos.map(function (r, i) {
        var dup = r.linha && ja.indexOf(r.linha) >= 0;
        return '<div class="cartao" style="margin:6px 0" data-bl="' + i + '"><div class="linha"><b>' + esc(r.arq || "boleto") + "</b>" +
          (dup ? ' <span class="selo atencao">já guardado</span>' : "") + (r.erro ? ' <span class="selo critico">' + esc(r.erro) + "</span>" : "") +
          (!r.erro && !r.linha ? ' <span class="selo atencao">linha digitável não achada: confira os dados</span>' : "") + "</div>" +
          '<div class="linha" style="gap:8px;flex-wrap:wrap;margin-top:6px"><label>Vencimento<input type="date" class="bl-v" value="' + esc(r.vcto || "") + '"></label>' +
          '<label>Valor (R$)<input class="bl-val" inputmode="decimal" value="' + (r.valor ? String(r.valor).replace(".", ",") : "") + '"></label>' +
          '<label>Nº do documento<input class="bl-doc" value="' + esc(r.doc || "") + '" style="width:90px"></label></div>' +
          '<label>Pagador<input class="bl-pag" value="' + esc(r.pagador || "") + '"></label>' +
          '<label>Nota de serviço ligada<select class="bl-nota">' + notasOpcoes(sugerida(r.valor, r.notaNum), r.valor) + "</select></label>" +
          '<label class="marca-linha"><input type="checkbox" class="bl-ok"' + (dup || r.erro ? "" : " checked") + "> Guardar este boleto</label></div>";
      }).join("") + '<div class="acoes"><button class="prim" id="bl-ok">💾 Guardar</button></div>';
    var j = A.janela(h, { titulo: "🏦 Boletos lidos (" + lidos.length + ")", larga: true }), el = j.el;
    $("#bl-ok", el).onclick = function () {
      var b = this, novos = [];
      $$("[data-bl]", el).forEach(function (d) {
        var r = lidos[Number(d.dataset.bl)];
        if (!$(".bl-ok", d).checked) return;
        var vcto = $(".bl-v", d).value, valor = A.lerNumero($(".bl-val", d).value) || 0;
        if (!vcto || !(valor > 0)) { novos = null; A.avisar("Preencha vencimento e valor de: " + (r.arq || "boleto"), "erro"); return; }
        if (novos) novos.push({ r: r, vcto: vcto, valor: valor, doc: $(".bl-doc", d).value.trim(), pagador: $(".bl-pag", d).value.trim(), nota_id: $(".bl-nota", d).value || null });
      });
      if (!novos || !novos.length) { if (novos) A.avisar("Marque ao menos um boleto.", "erro"); return; }
      A.ocupado(b, true, "Guardando...");
      novos.reduce(function (pr, n) {
        var f = n.r.f, cam = "admin/boletos/" + n.vcto + "-" + A.uuid() + ".pdf";
        return pr.then(function () { return P.q(P.sb.storage.from("fotos").upload(cam, f, { contentType: "application/pdf" })); }).then(function () {
          itens.push({ id: A.uuid(), vcto: n.vcto, valor: n.valor, doc: n.doc, pagador: n.pagador, pagCnpj: n.r.pagCnpj || "", desc: n.r.desc || "", linha: n.r.linha || "", arquivo: cam, nota_id: n.nota_id, pago: false, criado_em: new Date().toISOString() });
        });
      }, Promise.resolve()).then(gravar).then(function () { j.fechar(); A.avisar(novos.length + " boleto(s) guardado(s)", "ok"); if (depois) depois(); })
        .catch(function (e) { A.ocupado(b, false); gravar().catch(function () {}); P.falhou(e); });
    };
  }

  // ---------------- editar / pagar ----------------
  function editar(b, depois) {
    var j = A.janela('<div class="linha" style="gap:8px;flex-wrap:wrap"><label>Vencimento<input type="date" id="be-v" value="' + esc(b.vcto || "") + '"></label>' +
      '<label>Valor (R$)<input id="be-val" inputmode="decimal" value="' + String(b.valor || "").replace(".", ",") + '"></label><label>Nº do documento<input id="be-doc" value="' + esc(b.doc || "") + '" style="width:90px"></label></div>' +
      '<label>Pagador<input id="be-pag" value="' + esc(b.pagador || "") + '"></label>' +
      '<label>Nota de serviço ligada<select id="be-nota">' + notasOpcoes(b.nota_id, b.valor) + "</select></label>" +
      '<label>Observação<textarea id="be-obs" rows="2">' + esc(b.obs || "") + "</textarea></label>" +
      '<div class="acoes"><button class="prim" id="be-ok">Salvar</button><button class="perigo" id="be-del">Apagar</button></div>', { titulo: itens.indexOf(b) < 0 ? "✍️ Novo boleto" : "Editar boleto", semRascunho: true }), el = j.el;
    $("#be-ok", el).onclick = function () {
      var v = $("#be-v", el).value, val = A.lerNumero($("#be-val", el).value) || 0;
      if (!v || !(val > 0)) { A.avisar("Informe vencimento e valor.", "erro"); return; }
      if (itens.indexOf(b) < 0) {
        var rep0 = itens.filter(function (x) { return x.vcto === v && Math.abs((Number(x.valor) || 0) - val) < 0.01 && String(x.doc || "").trim() === $("#be-doc", el).value.trim(); })[0];
        if (rep0) { A.avisar("Esse boleto já está lançado (mesmo vencimento, valor e nº). Não lancei de novo.", "erro"); return; }
        itens.push(b);
      }
      b.vcto = v; b.valor = val; b.doc = $("#be-doc", el).value.trim(); b.pagador = $("#be-pag", el).value.trim(); b.nota_id = $("#be-nota", el).value || null; b.obs = $("#be-obs", el).value.trim();
      gravar().then(function () { j.fechar(); depois(); }).catch(P.falhou);
    };
    if (itens.indexOf(b) < 0) $("#be-del", el).style.display = "none";
    $("#be-del", el).onclick = function () {
      if (!A.confirmar("Apagar este boleto da lista? (o PDF fica guardado no armazenamento)")) return;
      itens = itens.filter(function (x) { return x !== b; });
      gravar().then(function () { j.fechar(); depois(); }).catch(P.falhou);
    };
  }
  function pagar(b, depois) {
    var n = notaDe(b);
    if (b.pago) { b.pago = false; b.pago_em = ""; gravar().then(depois).catch(P.falhou); return; }
    b.pago = true; b.pago_em = hoje();
    var marcar = n && !n.recebido && A.confirmar("Boleto pago. Marcar também a NFS-e " + (n.numero_nota || "") + " como RECEBIDA?");
    gravar().then(function () {
      if (!marcar) return null;
      return P.q(P.sb.from("receitas").update({ recebido: true, recebido_em: hoje() }).eq("id", n.id).select().single()).then(function (x) { P.trocar(P.S.receitas, x); });
    }).then(function () { A.avisar("✅ Boleto pago: " + din(b.valor), "ok"); depois(); }).catch(P.falhou);
  }
  // nota(s) recebida(s) (ex.: pelo extrato): baixa os boletos em aberto ligados a elas; devolve quantos baixou
  function baixaPorNota(ctx, ids, data) {
    P = ctx;
    var fazer = function () {
      var bs = (itens || []).filter(function (b) { return !b.pago && b.nota_id && ids.indexOf(b.nota_id) >= 0; });
      if (!bs.length) return Promise.resolve(0);
      bs.forEach(function (b) { b.pago = true; b.pago_em = data || hoje(); b.obs = (b.obs ? b.obs + " · " : "") + "baixa junto com a nota"; });
      return gravar().then(function () { return bs.length; });
    };
    return new Promise(function (ok) { if (itens === null) carregar(ok); else ok(); }).then(fazer);
  }
  function abrirArquivo(cam) {
    var w = window.open("", "_blank");
    P.q(P.sb.storage.from("fotos").createSignedUrls([cam], 600)).then(function (l) { var u = l && l[0] && l[0].signedUrl; if (w) { if (u) w.location = u; else w.close(); } if (!u) A.avisar("Arquivo não encontrado.", "erro"); })
      .catch(function (e) { if (w) w.close(); P.falhou(e); });
  }
  function copiar(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar("Linha digitável copiada", "ok"); }, function () { A.avisar(t); });
    else A.avisar(t);
  }

  // ---------------- tela (dentro de Notas e resultado) ----------------
  function ver(r, ctx) {
    P = ctx;
    var go = function () { desenhar(r); };
    if (itens === null) { r.innerHTML = '<p class="mudo">Carregando boletos...</p>'; carregar(go); } else go();
  }
  function desenhar(r) {
    var h = hoje(), todos = (itens || []).slice(), ab = abertos(), venc = ab.filter(function (b) { return b.vcto && b.vcto < h; }), prox = ab.filter(function (b) { return b.vcto && b.vcto >= h && b.vcto <= somaDias(h, 7); });
    var soma = function (ls) { return ls.reduce(function (t, b) { return t + b.valor; }, 0); };
    var lista = todos.filter(function (b) { return filtro === "todos" ? true : filtro === "pagos" ? b.pago : !b.pago; })
      .sort(function (a, b) { return filtro === "pagos" ? String(b.vcto).localeCompare(String(a.vcto)) : String(a.vcto).localeCompare(String(b.vcto)); });
    r.innerHTML = '<div class="cab-secao" style="margin-top:0"><h3 style="margin:0">🏦 Boletos</h3><span><button class="prim" id="bl-novo">📎 Boleto (PDF)</button> <button id="bl-mao">✍️ Lançar à mão</button></span></div>' +
      '<input type="file" id="bl-arq" accept="application/pdf,.pdf" multiple class="oculto">' +
      '<p class="mudo peq" style="margin-top:0">Guarde aqui o PDF dos boletos que você emitiu (ex.: BH). O app lê o vencimento e o valor, liga à nota de serviço e <b>avisa quando vence</b> (na tela Hoje e na aba Notas e resultado).</p>' +
      '<div class="grade"><div class="ladrilho"><div class="r">🔴 Vencidos</div><div class="v">' + venc.length + '</div><div class="d">' + din(soma(venc)) + '</div></div>' +
      '<div class="ladrilho"><div class="r">🟠 Vencem em 7 dias</div><div class="v">' + prox.length + '</div><div class="d">' + din(soma(prox)) + '</div></div>' +
      '<div class="ladrilho"><div class="r">⏳ Total em aberto</div><div class="v">' + ab.length + '</div><div class="d">' + din(soma(ab)) + "</div></div></div>" +
      '<div class="filtros">' + [["abertos", "Em aberto"], ["pagos", "Pagos"], ["todos", "Todos"]].map(function (x) { return '<button class="peq' + (filtro === x[0] ? " prim" : "") + '" data-blf="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      (lista.length ? '<div class="tabela-caixa"><table><thead><tr><th>Vencimento</th><th class="num">Valor</th><th>Pagador / nota</th><th>Situação</th><th></th></tr></thead><tbody>' + lista.map(function (b, i) {
        var s = situacao(b), n = notaDe(b);
        return "<tr><td><b>" + esc(dataBr(b.vcto)) + "</b></td><td class=\"num\"><b>" + din(b.valor) + "</b></td><td>" + esc(b.pagador || "—") + (b.doc ? ' <span class="peq mudo">doc ' + esc(b.doc) + "</span>" : "") +
          (n ? '<div class="peq">🧾 NFS-e ' + esc(n.numero_nota || "s/nº") + (n.recebido ? " · recebida" : "") + "</div>" : '<div class="peq mudo">sem nota ligada</div>') +
          (b.desc ? '<div class="peq mudo">' + esc(b.desc.slice(0, 90)) + "</div>" : "") + (b.obs ? '<div class="peq mudo">📝 ' + esc(b.obs) + "</div>" : "") +
          '</td><td><span class="selo ' + s.c + '">' + s.t + '</span></td><td style="white-space:nowrap">' +
          '<button class="peq" data-bl-pg="' + esc(b.id) + '">' + (b.pago ? "↩ Desfazer" : "✔ Paguei/Recebi") + "</button> " +
          (b.arquivo ? '<button class="peq" data-bl-ab="' + esc(b.id) + '">📄 PDF</button> ' : "") + (b.linha ? '<button class="peq" data-bl-cp="' + esc(b.id) + '">📋 Linha</button> ' : "") +
          '<button class="peq" data-bl-ed="' + esc(b.id) + '">Editar</button></td></tr>';
      }).join("") + "</tbody></table></div>" : '<div class="cartao vazio">Nenhum boleto ' + (filtro === "pagos" ? "pago" : filtro === "abertos" ? "em aberto" : "guardado") + ". Toque em 📎 Boleto (PDF).</div>");
    var por = function (id) { return todos.filter(function (b) { return b.id === id; })[0]; }, de = function () { desenhar(r); menu(); };
    $("#bl-mao", r).onclick = function () { editar({ id: A.uuid(), vcto: "", valor: 0, doc: "", pagador: "", pagCnpj: "", desc: "", linha: "", arquivo: "", nota_id: null, pago: false, criado_em: new Date().toISOString() }, de); };
    $("#bl-novo", r).onclick = function () { $("#bl-arq", r).value = ""; $("#bl-arq", r).click(); };
    $("#bl-arq", r).onchange = function () { importar(P, this.files, de); };
    $$("[data-blf]", r).forEach(function (x) { x.onclick = function () { filtro = x.dataset.blf; desenhar(r); }; });
    $$("[data-bl-pg]", r).forEach(function (x) { x.onclick = function () { pagar(por(x.dataset.blPg), de); }; });
    $$("[data-bl-ab]", r).forEach(function (x) { x.onclick = function () { abrirArquivo(por(x.dataset.blAb).arquivo); }; });
    $$("[data-bl-cp]", r).forEach(function (x) { x.onclick = function () { copiar(por(x.dataset.blCp).linha); }; });
    $$("[data-bl-ed]", r).forEach(function (x) { x.onclick = function () { editar(por(x.dataset.blEd), de); }; });
  }

  // ---------------- aviso na tela Hoje ----------------
  function aviso(el, ctx) {
    if (!el) return; P = ctx;
    var mostrar = function () {
      var u = urgentes().sort(function (a, b) { return String(a.vcto).localeCompare(String(b.vcto)); });
      if (!u.length) { el.innerHTML = ""; return; }
      var h = hoje(), v = u.filter(function (b) { return b.vcto < h; }), t = 0; u.forEach(function (b) { t += b.valor; });
      el.innerHTML = '<div class="aviso ' + (v.length || u.some(function (b) { return b.vcto === h; }) ? "erro" : "") + '" style="margin-bottom:12px;cursor:pointer" id="bl-av" role="button" tabindex="0">🏦 <b>' + u.length + "</b> boleto(s) para cuidar (" + din(t) + "): " +
        u.slice(0, 4).map(function (b) { return esc(dataBr(b.vcto).slice(0, 5)) + " " + din(b.valor) + (b.vcto < h ? " (vencido)" : b.vcto === h ? " (hoje)" : ""); }).join(" · ") + (u.length > 4 ? " …" : "") + ' <span class="peq mudo">— toque para abrir</span></div>';
      $("#bl-av", el).onclick = function () { if (window.AGE_FAT && window.AGE_FAT.abrirBoletos) window.AGE_FAT.abrirBoletos(); if (location.hash !== "#faturamento") location.hash = "#faturamento"; };
    };
    if (itens === null) carregar(mostrar); else mostrar();
  }

  window.AGE_BOLETOS = { baixaPorNota: baixaPorNota, ver: ver, importar: importar, aviso: aviso, contar: contar, reconhece: reconhece, lerTexto: lerTexto, decodificar: decodificar, carregar: function (ctx, depois) { P = ctx; if (itens === null) carregar(depois || function () {}); else if (depois) depois(); } };
})();
