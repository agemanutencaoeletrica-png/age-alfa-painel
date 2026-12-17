// 🧾 Recibos para clientes (serviço sem nota fiscal). FIRMA. Sem SQL novo: app_config "recibos_clientes" = { seq, itens: [...] }.
// Decisão do dono (17/12/2026, opção A): o recibo NÃO entra nas somas de notas, resultado, imposto nem DAS. É o documento entregue ao cliente.
// PDF no mesmo formato aprovado pelo dono: página 1 = recibo; depois o orçamento (se escolhido) e um comprovante por página.
// Comprovante lido (foto/PDF/Word) preenche valor, data, hora, ID e pagador ("confira antes de salvar"); a imagem vai ao bucket "fotos" (admin/recibos/...).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "recibos_clientes", LOCAL = "age_recibos";
  var TIPOS = ["Entrada", "Saldo", "Parcela", "Pagamento"], FORMAS = ["Pix", "Dinheiro", "Transferência", "Cartão", "Boleto"];
  var P = null, cfg = { seq: 0, itens: [] };

  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function din(n) { return A.dinheiro(r2(n)); }
  function norm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
  function numTxt(n) { return "REC-" + String(n || 0).padStart(4, "0"); }
  function soId(s) { return String(s || "").replace(/\s/g, ""); }
  function mesmoId(a, b) { return !!a && !!b && soId(a).toUpperCase() === soId(b).toUpperCase(); }
  // ID de Pix (fim a fim): E + 8 dígitos do banco + data/hora (AAAAMMDDHHMM) + 11 letras/números = 32 caracteres
  function idValido(id) { return /^E\d{8}20\d{10}[0-9A-Za-z]{11}$/.test(soId(id)); }

  // ---------------- dados ----------------
  function carregar() {
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      if (c && c.valor && Array.isArray(c.valor.itens)) cfg = c.valor;
      else if (r.error) { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null") || cfg; } catch (e) { /* sem cópia */ } }
    }).catch(function () { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null") || cfg; } catch (e) { /* sem cópia */ } })
      .then(function () { cfg.itens = cfg.itens || []; cfg.seq = Number(cfg.seq) || 0; });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ }
    return Promise.resolve(P.sb.from("app_config").upsert({ chave: CH, valor: cfg, atualizado_em: new Date().toISOString() }, { onConflict: "chave" })).then(function (r) { if (r && r.error) throw r.error; });
  }
  function recebido(x) { return r2((x.pags || []).reduce(function (t, p) { return t + (Number(p.valor) || 0); }, 0)); }
  function saldo(x) { return x.total > 0 ? r2(x.total - recebido(x)) : 0; }
  function quitado(x) { return x.total > 0 && saldo(x) <= 0.004; }
  // o mesmo comprovante (ID da transação) não pode estar em dois pagamentos, de nenhum recibo
  function compUsado(id, pagIgnorar) {
    if (!id) return null;
    var achou = null;
    cfg.itens.forEach(function (x) { (x.pags || []).forEach(function (p) { if (mesmoId(p.comp_id, id) && p.id !== pagIgnorar) achou = { rec: x, pag: p }; }); });
    return achou;
  }

  function pagRepetido(c, pagIgnorar) {
    if (!c.data || !c.hora || !(c.valor > 0)) return null;
    var achou = null;
    cfg.itens.forEach(function (x) { (x.pags || []).forEach(function (p) { if (p.id !== pagIgnorar && p.data === c.data && p.hora === c.hora && Math.abs((Number(p.valor) || 0) - c.valor) < 0.005) achou = { rec: x, pag: p }; }); });
    return achou;
  }

  // ---------------- valor por extenso ----------------
  var UN = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  var DZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  var CT = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  function ate999(n) {
    if (n === 0) return ""; if (n === 100) return "cem";
    var c = Math.floor(n / 100), r = n % 100, p = [];
    if (c) p.push(CT[c]);
    if (r) { if (r < 20) p.push(UN[r]); else { p.push(DZ[Math.floor(r / 10)] + (r % 10 ? " e " + UN[r % 10] : "")); } }
    return p.join(" e ");
  }
  function inteiro(n) {
    if (n === 0) return "zero";
    var mi = Math.floor(n / 1e6), mil = Math.floor((n % 1e6) / 1000), r = n % 1000, p = [];
    if (mi) p.push(mi === 1 ? "um milhão" : ate999(mi) + " milhões");
    if (mil) p.push(mil === 1 ? "mil" : ate999(mil) + " mil");
    if (r) p.push(ate999(r));
    if (p.length > 1 && r && (r < 100 || r % 100 === 0)) { var u = p.pop(); return p.join(", ") + " e " + u; }
    return p.join(" ");
  }
  function extenso(v) {
    var c = Math.round(r2(v) * 100), re = Math.floor(c / 100), ce = c % 100, t = "";
    if (re) t = inteiro(re) + (re === 1 ? " real" : (re % 1e6 === 0 ? " de reais" : " reais"));
    if (ce) t += (t ? " e " : "") + inteiro(ce) + (ce === 1 ? " centavo" : " centavos");
    return t || "zero real";
  }

  // ---------------- comprovante ----------------
  // PDF → imagem da 1ª página (para anexar no recibo)
  function pdfParaImagem(f) {
    return window.AGE_PAG.carregarPdfjs().then(function () { return f.arrayBuffer(); })
      .then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; })
      .then(function (doc) { return doc.getPage(1); })
      .then(function (pg) {
        var v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(3, 1500 / v0.width) }), cv = document.createElement("canvas");
        cv.width = vp.width; cv.height = vp.height;
        var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
        return pg.render({ canvasContext: cx, viewport: vp }).promise.then(function () { return new Promise(function (ok) { cv.toBlob(ok, "image/jpeg", 0.88); }); });
      });
  }
  // comprovante de Pix RECEBIDO ("Recebido de" + nome; CPF/CNPJ logo abaixo; ID na linha de baixo do rótulo "ID")
  function extrasRecebido(t) {
    var ls = String(t || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean), r = { pagador: "", doc: "", id: "" };
    var i = -1; ls.some(function (l, k) { if (/^recebido de\b/i.test(l)) { i = k; return true; } return false; });
    if (i >= 0) {
      var resto = ls[i].replace(/^recebido de\s*:?\s*/i, "");
      r.pagador = resto || ls[i + 1] || "";
      if (/^(cpf|cnpj|institui|ag[eê]ncia)/i.test(r.pagador)) r.pagador = "";
      var m = ls.slice(i, i + 6).join(" ").match(/\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
      if (m) r.doc = m[0];
    }
    ls.some(function (l, k) {
      var mm = l.match(/^(?:id|id da transa[cç][aã]o|id\/transa[cç][aã]o|c[oó]digo da transa[cç][aã]o)\s*:?\s*(\S*)$/i);
      if (!mm) return false;
      var cand = soId(mm[1] || ls[k + 1] || "");
      if (/^E[0-9A-Za-z]{20,40}$/.test(cand)) { r.id = cand; return true; }
      return false;
    });
    return r;
  }
  function lerComprovante(f) {
    return window.AGE_PAG.lerArquivo(f).then(function (r) {
      var px = window.AGE_PAG.lerPix(r.texto || "");
      var ehPdf = /pdf/.test(f.type || "") || /\.pdf$/i.test(f.name || "");
      var img = r.imagem ? Promise.resolve(r.imagem) : ehPdf ? pdfParaImagem(f).catch(function () { return null; }) : Promise.resolve(null);
      return img.then(function (im) {
        var ex = extrasRecebido(r.texto || "");
        var id = px.id ? soId(px.id) : ex.id;
        return { valor: px.valor || 0, data: px.data || "", hora: px.hora || "", id: id, idDuvida: !!id && !idValido(id), pagador: px.pagador || ex.pagador, doc: px.cpf || px.cnpj || ex.doc, imagem: im, texto: r.texto || "" };
      });
    });
  }

  // ---------------- formulário ----------------
  function orcamentos() { return ((P && P.S.orc) || []).filter(function (o) { return o.cliente; }); }
  function descOrc(o) {
    var esc0 = o.laudo && o.laudo.escopo ? String(o.laudo.escopo).trim() : "";
    var serv = (o.itens || []).filter(function (i) { return i.tipo !== "material" && i.descricao; }).map(function (i) { return i.descricao; });
    return esc0 || serv.join("; ");
  }
  function totalOrc(o) { try { return r2(P.calcOrc(o).total); } catch (e) { return 0; } }

  function form(pre, aoSalvar) {
    var x0 = pre.item || null;
    var R = JSON.parse(JSON.stringify(Object.assign({ cliente: "", doc: "", telefone: "", endereco: "", servico: "", orc_id: "", total: 0, pags: [], obs: "" }, x0 || {}, pre.dados || {})));
    var blobs = {};   // imagens novas dos comprovantes (pagId → Blob), sobem ao salvar
    (pre.novosPags || []).forEach(function (p) { if (p._blob) { blobs[p.id] = p._blob; delete p._blob; } R.pags.push(p); });
    var orcs = orcamentos().slice().sort(function (a, b) { return b.numero - a.numero; });
    var j = A.janela(
      '<p class="mudo peq" style="margin-top:0">Recibo para o cliente de serviço <b>sem nota fiscal</b>. <b>Não entra</b> nas notas, no resultado nem no imposto. Os campos lidos de comprovante ficam em <span style="background:#fff3bf;padding:0 4px">amarelo</span>: <b>confira antes de salvar</b>.</p>' +
      '<label for="rc-orc">Orçamento (puxa cliente, serviço e valor)</label><select id="rc-orc"><option value="">— sem orçamento —</option>' +
      orcs.map(function (o) { return '<option value="' + esc(o.id) + '"' + (o.id === R.orc_id ? " selected" : "") + ">Nº " + String(o.numero).padStart(4, "0") + " · " + esc(o.cliente) + " · " + din(totalOrc(o)) + "</option>"; }).join("") + "</select>" +
      '<label for="rc-cli">Cliente *</label><input id="rc-cli" maxlength="160">' +
      '<div class="duas"><div><label for="rc-doc">CPF ou CNPJ do cliente</label><input id="rc-doc" maxlength="20" inputmode="numeric"></div><div><label for="rc-tel">WhatsApp do cliente</label><input id="rc-tel" maxlength="20" inputmode="tel"></div></div>' +
      '<label for="rc-end">Local do serviço</label><input id="rc-end" maxlength="200">' +
      '<label for="rc-serv">Serviço feito *</label><textarea id="rc-serv" rows="3" maxlength="900"></textarea>' +
      '<label for="rc-tot">Valor total do serviço (R$) *</label><input id="rc-tot" inputmode="decimal">' +
      '<h4 style="margin:12px 0 4px">Pagamentos recebidos</h4><div id="rc-pags"></div>' +
      '<div class="acoes"><label class="botao prim" style="cursor:pointer">📥 Ler comprovante<input type="file" id="rc-arq" accept="image/*,.pdf,.docx,application/pdf" class="oculto" multiple></label><button id="rc-mao">✍️ Pagamento à mão</button></div>' +
      '<div id="rc-res" class="aviso" style="margin:8px 0"></div>' +
      '<label for="rc-obs">Observação (sai no recibo)</label><input id="rc-obs" maxlength="300">' +
      '<div class="acoes"><button class="prim" id="rc-ok">💾 Salvar recibo</button><button id="rc-x">Cancelar</button></div>',
      { titulo: x0 ? "🧾 Recibo " + numTxt(x0.numero) : "🧾 Novo recibo para cliente", larga: true });
    var el = j.el, lidos = pre.lidos || {};
    function marca(sel, sim) { var e = $(sel, el); if (e) e.style.background = sim ? "#fff3bf" : ""; }
    function preencher() {
      $("#rc-cli", el).value = R.cliente || ""; $("#rc-doc", el).value = R.doc || ""; $("#rc-tel", el).value = R.telefone || "";
      $("#rc-end", el).value = R.endereco || ""; $("#rc-serv", el).value = R.servico || ""; $("#rc-tot", el).value = R.total ? String(R.total).replace(".", ",") : "";
      $("#rc-obs", el).value = R.obs || "";
      ["cli", "doc"].forEach(function (k) { marca("#rc-" + k, !!lidos[k]); });
    }
    function lerCampos() {
      R.cliente = $("#rc-cli", el).value.trim(); R.doc = $("#rc-doc", el).value.trim(); R.telefone = $("#rc-tel", el).value.trim();
      R.endereco = $("#rc-end", el).value.trim(); R.servico = $("#rc-serv", el).value.trim(); R.total = r2(A.lerNumero($("#rc-tot", el).value));
      R.obs = $("#rc-obs", el).value.trim(); R.orc_id = $("#rc-orc", el).value || "";
      $$("[data-pk]", el).forEach(function (i) {
        var p = R.pags.filter(function (z) { return z.id === i.dataset.pid; })[0]; if (!p) return;
        p[i.dataset.pk] = i.dataset.pk === "valor" ? r2(A.lerNumero(i.value)) : i.value.trim();
      });
    }
    function resumo() {
      var rec = recebido(R), t = R.total;
      $("#rc-res", el).innerHTML = !t ? "Informe o valor total do serviço." :
        "Total <b>" + din(t) + "</b> · recebido <b>" + din(rec) + "</b> · " + (rec >= t - 0.004 ? (rec > t + 0.004 ? '<b style="color:#b91c1c">recebido a mais: ' + din(rec - t) + "</b>" : "<b>✔ QUITADO</b> (sai como recibo de quitação)") : "<b>saldo a receber: " + din(t - rec) + "</b>");
    }
    function desenharPags() {
      $("#rc-pags", el).innerHTML = R.pags.length ? R.pags.map(function (p, i) {
        var am = p._lido ? ' style="background:#fff3bf"' : "";
        return '<div class="cartao" style="margin:6px 0;padding:8px"><div class="linha"><b>' + (i + 1) + ".</b>&nbsp;" +
          '<select data-pid="' + p.id + '" data-pk="tipo">' + TIPOS.map(function (t) { return "<option" + (t === p.tipo ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select>" +
          '<span class="dir">' + (p.anexo || blobs[p.id] ? '<span class="selo bom">📎 comprovante</span> ' : '<span class="selo">sem comprovante</span> ') + '<button class="peq perigo" data-rc-tira="' + p.id + '">✖</button></span></div>' +
          '<div class="duas"><div><label>Valor (R$)</label><input data-pid="' + p.id + '" data-pk="valor" inputmode="decimal" value="' + (p.valor ? String(p.valor).replace(".", ",") : "") + '"' + am + '></div>' +
          '<div><label>Forma</label><select data-pid="' + p.id + '" data-pk="forma">' + FORMAS.map(function (t) { return "<option" + (t === p.forma ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select></div></div>" +
          '<div class="duas"><div><label>Data</label><input type="date" data-pid="' + p.id + '" data-pk="data" value="' + esc(p.data || "") + '"' + am + '></div><div><label>Hora</label><input type="time" data-pid="' + p.id + '" data-pk="hora" value="' + esc(p.hora || "") + '"' + am + "></div></div>" +
          '<label>ID da transação</label><input data-pid="' + p.id + '" data-pk="comp_id" maxlength="60" value="' + esc(p.comp_id || "") + '"' + am + ">" +
          (p.comp_id && p.forma === "Pix" && !idValido(p.comp_id) ? '<p class="peq" style="color:#b91c1c;margin:2px 0 0">⚠ Este ID não tem o formato de um ID de Pix (32 caracteres: E + números + letras). A foto pode ter trocado letras (O/0, I/1): <b>confira letra a letra com o comprovante</b>.</p>' : "") +
          (p.pagador ? '<p class="peq mudo" style="margin:4px 0 0">Pago por: <b>' + esc(p.pagador) + "</b>" + (R.cliente && norm(p.pagador) && !mesmoNome(p.pagador, R.cliente) ? ' <span class="selo atencao">nome diferente do cliente: confira</span>' : "") + "</p>" : "") +
          (!p.anexo && !blobs[p.id] ? '<label class="botao peq" style="cursor:pointer;margin-top:6px">📎 Anexar comprovante<input type="file" data-rc-anexa="' + p.id + '" accept="image/*,.pdf,application/pdf" class="oculto"></label>' : "") +
          "</div>";
      }).join("") : '<p class="mudo peq">Nenhum pagamento ainda. Use <b>📥 Ler comprovante</b> (preenche sozinho) ou <b>✍️ Pagamento à mão</b>.</p>';
      $$("[data-pk]", el).forEach(function (i) { i.oninput = i.onchange = function () { lerCampos(); resumo(); }; });
      $$("[data-rc-tira]", el).forEach(function (b) { b.onclick = function () { lerCampos(); R.pags = R.pags.filter(function (p) { return p.id !== b.dataset.rcTira; }); delete blobs[b.dataset.rcTira]; desenharPags(); }; });
      $$("[data-rc-anexa]", el).forEach(function (inp) {
        inp.onchange = function () {
          var f = inp.files && inp.files[0]; if (!f) return; lerCampos();
          var pid = inp.dataset.rcAnexa, eh = /pdf/.test(f.type || "") || /\.pdf$/i.test(f.name || "");
          (eh ? pdfParaImagem(f) : Promise.resolve(f)).then(function (bl) { if (bl) { blobs[pid] = bl; desenharPags(); } }).catch(function () { A.avisar("Não consegui abrir o arquivo.", "erro"); });
        };
      });
      resumo();
    }
    function tipoPadrao() { return !R.pags.length ? (R.total && pre.entrada !== false ? "Entrada" : "Pagamento") : "Saldo"; }
    preencher(); desenharPags();
    $("#rc-tot", el).oninput = function () { lerCampos(); resumo(); };
    $("#rc-orc", el).onchange = function () {
      lerCampos();
      var o = orcs.filter(function (z) { return z.id === R.orc_id; })[0]; if (!o) return;
      R.cliente = R.cliente || o.cliente || ""; R.doc = R.doc || o.documento || ""; R.telefone = R.telefone || o.telefone || "";
      R.endereco = R.endereco || o.endereco || ""; R.servico = descOrc(o) || R.servico; R.total = totalOrc(o) || R.total;
      preencher(); resumo();
    };
    $("#rc-mao", el).onclick = function () { lerCampos(); R.pags.push({ id: A.uuid(), tipo: tipoPadrao(), forma: "Pix", data: A.isoLocal(new Date()), hora: "", valor: 0, comp_id: "" }); desenharPags(); };
    $("#rc-arq", el).onchange = function () {
      var fs = Array.prototype.slice.call(this.files || []); this.value = ""; if (!fs.length) return;
      lerCampos(); var b = $("#rc-mao", el); A.ocupado(b, true, "Lendo...");
      fs.reduce(function (pr, f) {
        return pr.then(function () {
          return lerComprovante(f).then(function (c) {
            var usado = compUsado(c.id) || pagRepetido(c) || (R.pags.filter(function (p) { return mesmoId(p.comp_id, c.id) || (c.hora && p.data === c.data && p.hora === c.hora && Math.abs(p.valor - c.valor) < 0.005); })[0] ? { rec: R } : null);
            if (usado) { A.avisar("Este comprovante (ID " + c.id + ") já está no recibo " + (usado.rec.numero ? numTxt(usado.rec.numero) : "aberto") + " de " + (usado.rec.cliente || "—") + ". Não foi lançado de novo.", "erro"); return; }
            if (!c.id) A.avisar("⚠ Não li o ID da transação deste comprovante: confira e digite, se tiver.", "erro");
            var p = { id: A.uuid(), tipo: tipoPadrao(), forma: "Pix", data: c.data || "", hora: c.hora || "", valor: c.valor || 0, comp_id: c.id || "", pagador: c.pagador || "", _lido: true };
            if (c.imagem) blobs[p.id] = c.imagem;
            if (!R.cliente && c.pagador) { R.cliente = c.pagador; lidos.cli = true; }
            if (!R.doc && c.doc) { R.doc = c.doc; lidos.doc = true; }
            R.pags.push(p);
          }).catch(function () { A.avisar("Não consegui ler " + (f.name || "o arquivo") + ". Lance o pagamento à mão.", "erro"); });
        });
      }, Promise.resolve()).then(function () {
        R.pags.sort(function (a, b) { return ((a.data || "9") + (a.hora || "")) < ((b.data || "9") + (b.hora || "")) ? -1 : 1; });
        R.pags.forEach(function (p, i) { if (p._lido && R.pags.length > 1) p.tipo = i === 0 ? "Entrada" : (i === R.pags.length - 1 ? "Saldo" : "Parcela"); });
        A.ocupado(b, false); preencher(); desenharPags();
      });
    };
    $("#rc-x", el).onclick = function () { j.fechar(); };
    $("#rc-ok", el).onclick = function () {
      lerCampos();
      var b = this;
      if (!R.cliente) { A.avisar("Informe o cliente.", "erro"); return; }
      if (!R.servico) { A.avisar("Descreva o serviço feito.", "erro"); return; }
      if (!(R.total > 0)) { A.avisar("Informe o valor total do serviço.", "erro"); return; }
      if (!R.pags.length) { A.avisar("Lance pelo menos um pagamento recebido.", "erro"); return; }
      var ruim = R.pags.filter(function (p) { return !(p.valor > 0) || !p.data; })[0];
      if (ruim) { A.avisar("Cada pagamento precisa de valor e data.", "erro"); return; }
      R.pags.forEach(function (p) { p.comp_id = soId(p.comp_id); });
      var ids = R.pags.map(function (p) { return p.comp_id; }).filter(Boolean);
      if (ids.some(function (id, i) { return ids.indexOf(id) !== i; })) { A.avisar("O mesmo ID de transação aparece em dois pagamentos deste recibo.", "erro"); return; }
      var idsRuins = R.pags.filter(function (p) { return p.forma === "Pix" && p.comp_id && !idValido(p.comp_id); });
      if (idsRuins.length && !A.confirmar("⚠ " + idsRuins.length + " ID de Pix fora do formato (pode ter erro de leitura da foto). Ele sai impresso no recibo. Salvar assim mesmo?")) return;
      if (recebido(R) > R.total + 0.004 && !A.confirmar("O total recebido (" + din(recebido(R)) + ") é maior que o valor do serviço (" + din(R.total) + "). Salvar assim mesmo?")) return;
      A.ocupado(b, true, "Salvando...");
      // relê do servidor antes de numerar e conferir repetidos (outro aparelho pode ter salvo)
      carregar().then(function () {
        var idRec = (x0 && x0.id) || R.id || A.uuid();
        var rep = null; R.pags.forEach(function (p) { var u = compUsado(p.comp_id, p.id) || pagRepetido(p, p.id); if (u && u.rec.id !== idRec) rep = u; });
        if (rep) throw new Error("O pagamento de " + din(rep.pag.valor) + " de " + A.dataSimples(rep.pag.data) + (rep.pag.hora ? " " + rep.pag.hora : "") + " já está no recibo " + numTxt(rep.rec.numero) + " (" + rep.rec.cliente + ").");
        var ups = Object.keys(blobs).filter(function (pid) { return R.pags.some(function (p) { return p.id === pid; }); }).map(function (pid) {
          return A.prepararFoto(blobs[pid], [], 1600).then(function (bl) {
            var cam = "admin/recibos/" + idRec + "/" + pid + ".jpg";
            return P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: "image/jpeg", upsert: true })).then(function () { R.pags.forEach(function (p) { if (p.id === pid) p.anexo = cam; }); });
          }).catch(function () { A.avisar("⚠ Não consegui guardar a imagem de um comprovante. O recibo será salvo sem ela (anexe depois).", "erro"); });
        });
        return Promise.all(ups).then(function () {
          var agora = new Date().toISOString();
          var orc = orcs.filter(function (o) { return o.id === R.orc_id; })[0];
          var n = { id: idRec, numero: (x0 && x0.numero) || 0, cliente: R.cliente, doc: R.doc, telefone: R.telefone, endereco: R.endereco, servico: R.servico,
            orc_id: R.orc_id || null, orc_num: orc ? orc.numero : (R.orc_id ? R.orc_num || null : null), total: R.total, obs: R.obs, adiant_id: R.adiant_id || null,
            pags: R.pags.map(function (p) { return { id: p.id, tipo: p.tipo, forma: p.forma, data: p.data, hora: p.hora || "", valor: r2(p.valor), comp_id: p.comp_id || "", pagador: p.pagador || "", anexo: p.anexo || "" }; }),
            criado_em: (x0 && x0.criado_em) || agora, atualizado_em: agora };
          if (!n.numero) { var mx = cfg.itens.reduce(function (m, z) { return Math.max(m, Number(z.numero) || 0); }, cfg.seq); n.numero = mx + 1; cfg.seq = n.numero; }
          var ant = JSON.parse(JSON.stringify(cfg));
          if (cfg.itens.some(function (z) { return z.id === n.id; })) cfg.itens = cfg.itens.map(function (z) { return z.id === n.id ? n : z; }); else cfg.itens.unshift(n);
          return gravar().then(function () { return n; }).catch(function (e) { cfg = ant; throw e; });
        });
      }).then(function (n) {
        j.fechar(); A.avisar("🧾 Recibo " + numTxt(n.numero) + " salvo.", "ok");
        if (aoSalvar) aoSalvar(n);
      }).catch(function (e) { A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
  }
  function mesmoNome(a, b) {
    var ws = function (t) { return norm(t).split(" ").filter(function (w) { return w.length > 2 && !/^(dos|das|ltda|epp|me)$/.test(w); }); };
    var x = ws(a), y = ws(b); if (!x.length || !y.length) return true;
    return x.filter(function (w) { return y.indexOf(w) >= 0; }).length >= Math.min(2, x.length, y.length);
  }

  // ---------------- PDF ----------------
  function tx(v) {
    return String(v === null || v === undefined ? "" : v).replace(/[\u2212\u2013\u2014]/g, "-").replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2018\u2019]/g, "'").replace(/\u2022/g, "-").replace(/\u202f/g, " ").replace(/[^\x00-\xff]/g, "");
  }
  function urlsDe(caminhos) {
    if (!caminhos.length) return Promise.resolve({});
    return P.q(P.sb.storage.from("fotos").createSignedUrls(caminhos, 600)).then(function (l) { var m = {}; (l || []).forEach(function (x) { if (x.signedUrl) m[x.path] = x.signedUrl; }); return m; }).catch(function () { return {}; });
  }
  function imagemDeBlob(bl, maximo) {
    return new Promise(function (ok, no) {
      var im = new Image(), u = URL.createObjectURL(bl);
      im.onload = function () {
        var k = Math.min(1, (maximo || 1500) / Math.max(im.width, im.height)), cv = document.createElement("canvas");
        cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
        ok({ data: cv.toDataURL("image/jpeg", 0.85), w: cv.width, h: cv.height });
      };
      im.onerror = function () { URL.revokeObjectURL(u); no(new Error("imagem")); };
      im.src = u;
    });
  }
  // páginas do PDF do orçamento como imagens (para entrarem no mesmo arquivo)
  function paginasOrcamento(x) {
    var o = x.orc_id && ((P.S.orc || []).filter(function (z) { return z.id === x.orc_id; })[0]);
    if (!o || !P.gerarPdfOrc) return Promise.resolve([]);
    return P.gerarPdfOrc(o).then(function (blob) {
      return window.AGE_PAG.carregarPdfjs().then(function () { return blob.arrayBuffer(); })
        .then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; })
        .then(function (doc) {
          var pags = [], ant = Promise.resolve();
          for (var n = 1; n <= doc.numPages; n++) (function (n) {
            ant = ant.then(function () { return doc.getPage(n); }).then(function (pg) {
              var vp = pg.getViewport({ scale: 2 }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
              var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
              return pg.render({ canvasContext: cx, viewport: vp }).promise.then(function () { pags.push({ data: cv.toDataURL("image/jpeg", 0.9), w: cv.width, h: cv.height }); });
            });
          })(n);
          return ant.then(function () { return pags; });
        });
    }).catch(function () { A.avisar("⚠ Não consegui juntar o orçamento ao recibo. O PDF sai sem ele.", "erro"); return []; });
  }
  function montarPdf(x) {
    var pags = (x.pags || []).slice().sort(function (a, b) { return ((a.data || "") + (a.hora || "")) < ((b.data || "") + (b.hora || "")) ? -1 : 1; });
    return Promise.all([P.carregarJsPdf(), urlsDe(pags.map(function (p) { return p.anexo; }).filter(Boolean)), paginasOrcamento(x)]).then(function (r) {
      var JsPDF = r[0], urls = r[1], orcPags = r[2], E = A.CFG.EMPRESA || {};
      var doc = new JsPDF({ unit: "mm", format: "a4" }), L = 15, R = 195, y = 18;
      function fonte(p, t) { doc.setFont("helvetica", p); doc.setFontSize(t); }
      function azul() { doc.setTextColor(20, 50, 92); } function preto() { doc.setTextColor(20, 20, 20); }
      function espaco(alt) { if (y + alt > 280) { doc.addPage(); y = 18; } }
      var rec = recebido(x), sd = saldo(x), quit = quitado(x), nAnexo = 0;
      pags.forEach(function (p) { p._n = p.anexo && urls[p.anexo] ? ++nAnexo : 0; });
      var ultimo = pags[pags.length - 1] || {};
      // cabeçalho
      fonte("bold", 16); azul(); doc.text(tx(E.nome || "AGE Elétrica e Pintura"), L, y);
      fonte("bold", 13); preto(); doc.text(quit ? "RECIBO DE QUITAÇÃO" : "RECIBO", R, y, { align: "right" });
      fonte("normal", 10); doc.text("Nº " + numTxt(x.numero) + "/" + String(x.criado_em || "").slice(0, 4), R, y + 6, { align: "right" });
      if (x.orc_num) doc.text("Ref. orçamento nº " + String(x.orc_num).padStart(4, "0"), R, y + 11, { align: "right" });
      fonte("normal", 9); var yi = y + 6;
      [E.documento, E.telefone, E.email, E.endereco, E.cidade].filter(Boolean).forEach(function (l) { doc.text(tx(l), L, yi); yi += 4.5; });
      y = Math.max(yi, y + 14) + 1; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.8); doc.line(L, y, R, y); y += 8;
      // valor em destaque
      doc.setFillColor(232, 240, 250); doc.roundedRect(L, y - 5, R - L, 14, 2, 2, "F");
      fonte("bold", 13); azul(); doc.text(tx("VALOR RECEBIDO: " + din(rec)), L + 4, y + 1);
      fonte("normal", 9); preto(); doc.text(doc.splitTextToSize(tx("(" + extenso(rec) + ")"), R - L - 8)[0], L + 4, y + 6); y += 16;
      // cliente e serviço
      var blocos = [["Cliente: ", x.cliente], [x.doc ? (String(x.doc).replace(/\D/g, "").length > 11 ? "CNPJ: " : "CPF: ") : "", x.doc], ["Local: ", x.endereco], ["Serviço: ", x.servico]].filter(function (b) { return b[1]; });
      fonte("normal", 10);
      var linhas = blocos.map(function (b) { return { r: b[0], v: doc.splitTextToSize(tx(b[1]), R - L - 28) }; });
      var alt = linhas.reduce(function (s, c) { return s + c.v.length * 5; }, 0) + 5;
      doc.setFillColor(243, 245, 248); doc.roundedRect(L, y - 4, R - L, alt, 2, 2, "F"); y += 1.5;
      linhas.forEach(function (c) { fonte("bold", 10); preto(); doc.text(tx(c.r), L + 3, y); fonte("normal", 10); doc.text(c.v, L + 22, y); y += c.v.length * 5; });
      y += 7;
      // pagamentos
      espaco(24); fonte("bold", 11); azul(); doc.text("PAGAMENTOS", L, y); y += 2; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.4); doc.line(L, y, R, y); y += 5;
      fonte("bold", 8); doc.setTextColor(90, 90, 90);
      doc.text("DATA / HORA", L + 1, y); doc.text("TIPO", L + 34, y); doc.text("FORMA", L + 58, y); doc.text("ID DA TRANSAÇÃO", L + 80, y); doc.text("VALOR", R - 1, y, { align: "right" }); y += 2;
      doc.setDrawColor(200); doc.setLineWidth(0.3); doc.line(L, y, R, y); y += 4.8;
      pags.forEach(function (p) {
        espaco(10); fonte("normal", 9.5); preto();
        doc.text(tx(A.dataSimples(p.data) + (p.hora ? " " + p.hora : "")), L + 1, y); doc.text(tx(p.tipo), L + 34, y); doc.text(tx(p.forma), L + 58, y);
        fonte("normal", 7.5); doc.text(tx(p.comp_id || "-"), L + 80, y); fonte("bold", 9.5); doc.text(tx(din(p.valor)), R - 1, y, { align: "right" }); y += 4.3;
        if (p._n || p.pagador) { fonte("normal", 7.5); doc.setTextColor(90, 90, 90); doc.text(tx([p.pagador ? "Pago por " + p.pagador : "", p._n ? "comprovante: anexo " + p._n : ""].filter(Boolean).join(" - ")), L + 34, y); y += 4; }
        y += 1.5;
      });
      y += 2; espaco(30); doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.6); doc.line(L, y, R, y); y += 6;
      function linhaRes(rot, val, forte) { fonte(forte ? "bold" : "normal", forte ? 12 : 10); preto(); doc.text(tx(rot), L + 1, y); doc.text(tx(val), R - 1, y, { align: "right" }); y += forte ? 7 : 5.5; }
      linhaRes("Valor total do serviço", din(x.total));
      linhaRes("Total recebido", din(rec));
      linhaRes(quit ? "Situação" : sd > 0 ? "Saldo a receber" : "Recebido a mais", quit ? "QUITADO" : din(Math.abs(sd)), true);
      // declaração
      y += 3; espaco(40); fonte("normal", 10); preto();
      var decl = "Recebi de " + x.cliente + (x.doc ? ", " + (String(x.doc).replace(/\D/g, "").length > 11 ? "CNPJ " : "CPF ") + x.doc : "") + ", a importância de " + din(rec) + " (" + extenso(rec) + "), " +
        "referente ao serviço descrito acima" + (x.orc_num ? " (orçamento nº " + String(x.orc_num).padStart(4, "0") + ")" : "") + ". " +
        (quit ? "Dou plena e geral quitação do valor total do serviço." : "Resta a receber o saldo de " + din(Math.max(0, sd)) + ".");
      var dl = doc.splitTextToSize(tx(decl), R - L); doc.text(dl, L, y); y += dl.length * 5 + 2;
      if (x.obs) { fonte("normal", 9); var ob = doc.splitTextToSize(tx("Obs.: " + x.obs), R - L); espaco(ob.length * 4.5); doc.text(ob, L, y); y += ob.length * 4.5 + 2; }
      var cidade = String(E.cidade || "").split(/\s*[-,]\s*/)[0] || "Belo Horizonte";
      var dataRec = ultimo.data ? new Date(ultimo.data + "T12:00:00") : new Date();
      y += 4; espaco(34); fonte("normal", 10);
      doc.text(tx(cidade + ", " + dataRec.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }) + "."), L, y); y += 20;
      doc.setDrawColor(120); doc.setLineWidth(0.3); doc.line(L, y, L + 90, y); y += 4.5;
      fonte("bold", 9); doc.text(tx(E.nome || "AGE Elétrica e Pintura"), L, y); fonte("normal", 8.5); doc.text(tx(E.documento || ""), L, y + 4.5);
      y += 12; fonte("normal", 8); doc.setTextColor(90, 90, 90);
      var anexosTxt = [orcPags.length ? "orçamento" : "", nAnexo ? nAnexo + " comprovante(s) de pagamento" : ""].filter(Boolean).join(" e ");
      if (anexosTxt) { espaco(6); doc.text(tx("Anexos nas próximas páginas: " + anexosTxt + "."), L, y); }
      fonte("normal", 7); doc.text(tx("Recibo de prestação de serviço - documento sem valor de nota fiscal."), L, 291);
      // orçamento (páginas inteiras)
      orcPags.forEach(function (im) { doc.addPage(); var k = Math.min(210 / im.w, 297 / im.h); doc.addImage(im.data, "JPEG", (210 - im.w * k) / 2, 0, im.w * k, im.h * k, undefined, "FAST"); });
      // um comprovante por página
      return pags.filter(function (p) { return p._n; }).reduce(function (pr, p) {
        return pr.then(function () {
          return fetch(urls[p.anexo]).then(function (rs) { return rs.blob(); }).then(function (bl) { return imagemDeBlob(bl); }).catch(function () { return null; }).then(function (im) {
            doc.addPage(); fonte("bold", 12); azul(); doc.text("Anexo " + p._n + " - comprovante de pagamento", L, 18);
            fonte("normal", 10); preto(); doc.text(tx(p.tipo + " - " + A.dataSimples(p.data) + (p.hora ? " " + p.hora : "") + " - " + din(p.valor)), L, 25);
            if (!im) { doc.text("Não foi possível carregar a imagem deste comprovante.", L, 36); return; }
            var k = Math.min((R - L) / im.w, 245 / im.h); doc.addImage(im.data, "JPEG", L + ((R - L) - im.w * k) / 2, 30, im.w * k, im.h * k, undefined, "FAST");
          });
        });
      }, Promise.resolve()).then(function () { return doc.output("blob"); });
    });
  }
  function nomeArq(x) { var c = norm(x.cliente).replace(/ /g, "-"); return "Recibo-" + numTxt(x.numero) + (c ? "-" + c : "") + ".pdf"; }
  function msgCliente(x) {
    var E = A.CFG.EMPRESA || {};
    return "Olá, " + String(x.cliente || "").split(" ")[0] + "! Segue o " + (quitado(x) ? "recibo de quitação" : "recibo") + " nº " + numTxt(x.numero) + " (PDF) do serviço, com os comprovantes de pagamento em anexo." +
      "\nObrigado pela confiança!" + (E.nome ? "\n" + E.nome : "") + (E.telefone ? " · " + E.telefone : "");
  }
  function enviar(x, blob, nome) {
    var arq = new File([blob], nome || nomeArq(x), { type: "application/pdf" }), texto = msgCliente(x);
    function manual() {
      P.baixar(blob, arq.name);
      var tel = A.soDigitos(x.telefone), link = tel.length >= 10 ? A.linkZap(tel, texto) : "https://wa.me/?text=" + encodeURIComponent(texto);
      var j = A.janela('<p>O PDF <b>' + esc(arq.name) + '</b> foi baixado (pasta Downloads).</p><ol class="peq"><li>Toque em <b>Abrir a conversa</b>' + (tel.length >= 10 ? " do cliente" : " e escolha o contato") +
        '.</li><li>No WhatsApp, clique no <b>clipe 📎 → Documento</b> e escolha o PDF.</li><li>Envie.</li></ol>' +
        '<div class="acoes"><a class="botao zap" id="rc-zap" target="_blank" rel="noopener" href="' + esc(link) + '">📲 Abrir a conversa</a></div>', { titulo: "Enviar recibo pelo WhatsApp" });
      $("#rc-zap", j.el).onclick = function () { setTimeout(j.fechar, 400); };
    }
    if (!navigator.share || !P.podeCompartilharArquivo()) { manual(); return; }
    navigator.share({ files: [arq], title: "Recibo " + numTxt(x.numero), text: texto }).catch(function (e) {
      if (e && e.name === "AbortError") return;
      var j = A.janela('<p>PDF pronto. Toque para escolher WhatsApp, e-mail ou outro app.</p><div class="acoes"><button class="prim" id="rc-comp">📤 Compartilhar PDF</button><button id="rc-bx">📄 Baixar</button></div>', { titulo: "Enviar recibo" });
      $("#rc-comp", j.el).onclick = function () { navigator.share({ files: [arq], title: "Recibo " + numTxt(x.numero), text: texto }).then(j.fechar, function () { /* fechou */ }); };
      $("#rc-bx", j.el).onclick = function () { P.baixar(blob, arq.name); j.fechar(); };
    });
  }
  function gerar(x, b, acao) {
    A.ocupado(b, true, "Gerando PDF...");
    return montarPdf(x).then(function (blob) {
      A.ocupado(b, false);
      if (acao === "baixar") { P.baixar(blob, nomeArq(x)); A.avisar("PDF baixado.", "ok"); return; }
      if (acao === "enviar") { enviar(x, blob); return; }
      P.previaPdf(blob, "👁 Prévia — recibo " + numTxt(x.numero), { enviar: function () { enviar(x, blob); }, baixar: function () { P.baixar(blob, nomeArq(x)); } });
    }).catch(function (e) { A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
  }

  // ✍️ assinatura gov.br: baixa o PDF e abre o assinador oficial do gov.br (ITI), com o passo a passo.
  // O app não assina sozinho: a assinatura é feita na conta gov.br do dono (nível prata ou ouro).
  var ASSINADOR = "https://assinador.iti.br/";
  function assinar(x, b) {
    A.ocupado(b, true, "Gerando PDF...");
    montarPdf(x).then(function (blob) {
      A.ocupado(b, false); P.baixar(blob, nomeArq(x));
      var j = A.janela('<p style="margin-top:0">O PDF <b>' + esc(nomeArq(x)) + '</b> foi baixado (pasta Downloads).</p><ol class="peq">' +
        '<li>Toque em <b>Abrir o assinador do gov.br</b> e entre com a sua conta gov.br (nível <b>prata ou ouro</b>).</li>' +
        '<li>Envie o PDF baixado, escolha onde a assinatura aparece e confirme com o código que chega no celular.</li>' +
        '<li>Baixe o PDF <b>assinado</b>.</li>' +
        '<li>Volte aqui e toque em <b>📤 Enviar o assinado</b> neste recibo para mandar ao cliente.</li></ol>' +
        '<p class="peq mudo">A assinatura gov.br tem validade jurídica. Não altere o PDF depois de assinado.</p>' +
        '<div class="acoes"><a class="botao prim" id="rc-gov" target="_blank" rel="noopener" href="' + ASSINADOR + '">✍️ Abrir o assinador do gov.br</a><button id="rc-bx2">📄 Baixar de novo</button></div>', { titulo: "Assinar o recibo " + numTxt(x.numero) });
      $("#rc-bx2", j.el).onclick = function () { P.baixar(blob, nomeArq(x)); };
    }).catch(function (e) { A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
  }
  function enviarAssinado(x, f) {
    if (!(/pdf/.test(f.type || "") || /\.pdf$/i.test(f.name || ""))) { A.avisar("Escolha o PDF assinado (arquivo .pdf).", "erro"); return; }
    var nome = nomeArq(x).replace(/\.pdf$/, "-assinado.pdf");
    enviar(x, new File([f], nome, { type: "application/pdf" }), nome);
  }

  // ---------------- a aba ----------------
  var ultimoC = null;
  function ver(c, ctx) {
    P = ctx; ultimoC = c; c.innerHTML = '<div class="cartao">Carregando...</div>';
    carregar().then(function () { desenhar(c); });
  }
  function desenhar(c) {
    var busca = c.__busca || "";
    var ls = cfg.itens.filter(function (x) { if (!busca) return true; var b = norm(busca); return norm([x.cliente, x.doc, numTxt(x.numero), x.servico].join(" ")).indexOf(b) >= 0; });
    var abertos = cfg.itens.filter(function (x) { return !quitado(x); });
    var saldoTot = abertos.reduce(function (t, x) { return t + Math.max(0, saldo(x)); }, 0);
    var linha = function (x) {
      return '<div class="cartao" style="margin:8px 0"><div class="linha"><b>' + numTxt(x.numero) + " · " + esc(x.cliente) + "</b> " +
        (quitado(x) ? '<span class="selo bom">✔ quitado</span>' : '<span class="selo atencao">saldo ' + din(Math.max(0, saldo(x))) + "</span>") +
        '<span class="dir mudo peq">' + esc(A.data(x.atualizado_em || x.criado_em)) + "</span></div>" +
        '<div class="peq">' + esc(String(x.servico || "").slice(0, 140)) + "</div>" +
        '<div class="peq mudo">Total ' + din(x.total) + " · recebido " + din(recebido(x)) + " · " + (x.pags || []).length + " pagamento(s)" + ((x.pags || []).some(function (p) { return p.anexo; }) ? " · 📎 comprovantes" : "") + (x.orc_num ? " · orçamento nº " + String(x.orc_num).padStart(4, "0") : "") + "</div>" +
        '<div class="acoes" style="margin-top:6px"><button class="peq prim" data-rc-prev="' + x.id + '">👁 Prévia</button><button class="peq zap" data-rc-env="' + x.id + '">📤 Enviar ao cliente</button><button class="peq" data-rc-bx="' + x.id + '">📄 Baixar</button><button class="peq" data-rc-ass="' + x.id + '">✍️ Assinar no gov.br</button><label class="botao peq" style="cursor:pointer">📤 Enviar o assinado<input type="file" data-rc-envass="' + x.id + '" accept=".pdf,application/pdf" class="oculto"></label><button class="peq" data-rc-ed="' + x.id + '">✏️ Editar</button><button class="peq perigo" data-rc-ap="' + x.id + '">Apagar</button></div></div>';
    };
    c.innerHTML = '<div class="cartao"><h3 style="margin-top:0">🧾 Recibos para clientes</h3>' +
      '<p class="mudo peq" style="margin-top:0">Recibo de serviço <b>sem nota fiscal</b>, no padrão da AGE: recibo, orçamento e um comprovante por página, num PDF só. <b>Não entra</b> nas notas, no resultado nem no imposto. Comprovante com o mesmo ID de transação é recusado.</p>' +
      '<div class="linha" style="gap:8px;flex-wrap:wrap"><span class="selo">Recibos: ' + cfg.itens.length + '</span><span class="selo atencao">Com saldo a receber: ' + abertos.length + " · " + din(saldoTot) + "</span></div>" +
      '<div class="acoes"><label class="botao prim" style="cursor:pointer">📥 Novo pelo comprovante<input type="file" id="rc-arq0" accept="image/*,.pdf,.docx,application/pdf" class="oculto" multiple></label><button id="rc-novo">✍️ Novo recibo</button></div>' +
      '<input type="search" id="rc-busca" placeholder="🔍 Buscar cliente, CPF, nº do recibo" value="' + esc(busca) + '" style="margin-top:8px"></div>' +
      (ls.length ? ls.map(linha).join("") : '<div class="cartao vazio">' + (busca ? "Nada encontrado." : "Nenhum recibo ainda.") + "</div>");
    var rec = function () { desenhar(c); };
    $("#rc-novo", c).onclick = function () { form({}, rec); };
    $("#rc-arq0", c).onchange = function () { var fs = Array.prototype.slice.call(this.files || []); this.value = ""; if (fs.length) novoPorArquivos(P, fs, rec); };
    $("#rc-busca", c).oninput = function () { c.__busca = this.value; var pos = this.selectionStart; desenhar(c); var i = $("#rc-busca", c); i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { /* ok */ } };
    var acha = function (id) { return cfg.itens.filter(function (x) { return x.id === id; })[0]; };
    $$("[data-rc-prev]", c).forEach(function (b) { b.onclick = function () { gerar(acha(b.dataset.rcPrev), b, "previa"); }; });
    $$("[data-rc-env]", c).forEach(function (b) { b.onclick = function () { gerar(acha(b.dataset.rcEnv), b, "enviar"); }; });
    $$("[data-rc-bx]", c).forEach(function (b) { b.onclick = function () { gerar(acha(b.dataset.rcBx), b, "baixar"); }; });
    $$("[data-rc-ed]", c).forEach(function (b) { b.onclick = function () { form({ item: acha(b.dataset.rcEd) }, rec); }; });
    $$("[data-rc-ass]", c).forEach(function (b) { b.onclick = function () { assinar(acha(b.dataset.rcAss), b); }; });
    $$("[data-rc-envass]", c).forEach(function (i) { i.onchange = function () { var f = i.files && i.files[0]; i.value = ""; if (f) enviarAssinado(acha(i.dataset.rcEnvass), f); }; });
    $$("[data-rc-ap]", c).forEach(function (b) {
      b.onclick = function () {
        var x = acha(b.dataset.rcAp); if (!A.confirmar("Apagar o recibo " + numTxt(x.numero) + " de " + x.cliente + "? O número não volta a ser usado.")) return;
        var ant = cfg.itens.slice(); cfg.itens = cfg.itens.filter(function (z) { return z.id !== x.id; });
        gravar().then(rec).catch(function (e) { cfg.itens = ant; A.avisar(A.msgErro(e), "erro"); });
      };
    });
  }
  // novo recibo a partir de comprovantes (um ou vários do mesmo cliente)
  function novoPorArquivos(ctx, fs, aoSalvar) {
    P = ctx;
    return carregar().then(function () {
      var novos = [], lidos = {}, dados = {};
      return fs.reduce(function (pr, f) {
        return pr.then(function () {
          return lerComprovante(f).then(function (c) {
            var u = compUsado(c.id) || pagRepetido(c) || (novos.some(function (p) { return mesmoId(p.comp_id, c.id) || (c.hora && p.data === c.data && p.hora === c.hora && Math.abs(p.valor - c.valor) < 0.005); }) ? { rec: { cliente: "este mesmo envio" } } : null);
            if (u) { A.avisar("Este comprovante (" + din(c.valor) + " de " + A.dataSimples(c.data) + (c.hora ? " " + c.hora : "") + ") já está no recibo " + (u.rec.numero ? numTxt(u.rec.numero) + " " : "") + "(" + u.rec.cliente + "). Ignorado.", "erro"); return; }
            if (!dados.cliente && c.pagador) { dados.cliente = c.pagador; lidos.cli = true; }
            if (!dados.doc && c.doc) { dados.doc = c.doc; lidos.doc = true; }
            novos.push({ id: A.uuid(), tipo: "Pagamento", forma: "Pix", data: c.data || "", hora: c.hora || "", valor: c.valor || 0, comp_id: c.id || "", pagador: c.pagador || "", _lido: true, _blob: c.imagem || null });
          }).catch(function () { A.avisar("Não consegui ler " + (f.name || "o arquivo") + ".", "erro"); });
        });
      }, Promise.resolve()).then(function () {
        novos.sort(function (a, b) { return ((a.data || "9") + (a.hora || "")) < ((b.data || "9") + (b.hora || "")) ? -1 : 1; });
        novos.forEach(function (p, i) { p.tipo = novos.length === 1 ? "Pagamento" : i === 0 ? "Entrada" : i === novos.length - 1 ? "Saldo" : "Parcela"; });
        // orçamento do mesmo cliente (o mais recente) já escolhido
        var o = dados.cliente ? orcamentos().filter(function (z) { return mesmoNome(z.cliente, dados.cliente) && norm(z.cliente); }).sort(function (a, b) { return b.numero - a.numero; })[0] : null;
        if (o) Object.assign(dados, { orc_id: o.id, orc_num: o.numero, cliente: o.cliente || dados.cliente, telefone: o.telefone || "", endereco: o.endereco || "", servico: descOrc(o), total: totalOrc(o), doc: dados.doc || o.documento || "" });
        if (!o && novos.length) dados.total = r2(novos.reduce(function (t, p) { return t + (p.valor || 0); }, 0));
        form({ dados: dados, novosPags: novos, lidos: lidos }, aoSalvar);
        if (o) A.avisar("Orçamento nº " + String(o.numero).padStart(4, "0") + " de " + o.cliente + " escolhido sozinho: confira.", "ok");
      });
    });
  }
  // a partir de um adiantamento (💵): abre o recibo já ligado ou cria um com a entrada
  function deAdiantamento(ctx, ad) {
    P = ctx;
    return carregar().then(function () {
      var ja = cfg.itens.filter(function (x) { return x.adiant_id === ad.id; })[0];
      var ir = function () { if (location.hash !== "#recibos") location.hash = "#recibos"; else if (ultimoC) desenhar(ultimoC); };
      if (ja) { form({ item: ja }, ir); return; }
      form({ dados: { cliente: ad.cliente, total: ad.total || 0, obs: "", adiant_id: ad.id },
        novosPags: [{ id: A.uuid(), tipo: "Entrada", forma: "Pix", data: ad.data || "", hora: "", valor: ad.valor || 0, comp_id: ad.comp_id || "" }] }, ir);
    });
  }

  // a partir do orçamento (botão "🧾 Recibo do cliente"): abre o recibo já ligado a ele ou cria um novo já preenchido
  function deOrcamento(ctx, o) {
    P = ctx;
    return carregar().then(function () {
      var ir = function () { if (location.hash !== "#recibos") location.hash = "#recibos"; else if (ultimoC) desenhar(ultimoC); };
      var ja = cfg.itens.filter(function (x) { return x.orc_id === o.id; });
      if (ja.length) {
        if (ja.length === 1) { form({ item: ja[0] }, ir); return; }
        var j = A.janela('<p style="margin-top:0">Este orçamento já tem ' + ja.length + ' recibos:</p>' + ja.map(function (x) { return '<button class="peq" style="display:block;margin:4px 0" data-rc-abre="' + x.id + '">' + numTxt(x.numero) + " · " + esc(x.cliente) + " · " + din(recebido(x)) + "</button>"; }).join("") +
          '<div class="acoes"><button class="prim" id="rc-outro">➕ Novo recibo</button></div>', { titulo: "Recibos do orçamento nº " + String(o.numero).padStart(4, "0") });
        $$("[data-rc-abre]", j.el).forEach(function (b) { b.onclick = function () { j.fechar(); form({ item: ja.filter(function (x) { return x.id === b.dataset.rcAbre; })[0] }, ir); }; });
        $("#rc-outro", j.el).onclick = function () { j.fechar(); novoDoOrc(o, ir); };
        return;
      }
      novoDoOrc(o, ir);
    });
  }
  function novoDoOrc(o, ir) {
    form({ dados: { orc_id: o.id, orc_num: o.numero, cliente: o.cliente || "", doc: o.documento || "", telefone: o.telefone || "", endereco: o.endereco || "", servico: descOrc(o), total: totalOrc(o) } }, ir);
  }

  window.AGE_RECIBO = { ver: ver, novoPorArquivos: novoPorArquivos, deAdiantamento: deAdiantamento, deOrcamento: deOrcamento, _extenso: extenso, _montarPdf: function (ctx, x) { P = ctx; return montarPdf(x); } };
})();
