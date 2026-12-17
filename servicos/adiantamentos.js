// 💵 Adiantamentos de clientes (entrada do serviço, ex.: 50%). Sem SQL novo: app_config "adiantamentos_clientes" = { itens: [...] }.
// Não é nota nem receita: fica separado para não somar duas vezes quando a nota do serviço for emitida/recebida. Só informa o que já entrou e o saldo a receber.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "adiantamentos_clientes", LOCAL = "age_adiantamentos";
  var P = null, cfg = { itens: [] };

  function r2(n) { return Math.round(n * 100) / 100; }
  function din(n) { return A.dinheiro(n); }
  function carregar() {
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      if (c && c.valor && Array.isArray(c.valor.itens)) cfg = c.valor;
      else { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null") || cfg; } catch (e) { /* sem cópia */ } }
    }).catch(function () { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null") || cfg; } catch (e) { /* sem cópia */ } }).then(function () { cfg.itens = cfg.itens || []; });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ }
    return Promise.resolve(P.sb.from("app_config").upsert({ chave: CH, valor: cfg, atualizado_em: new Date().toISOString() }, { onConflict: "chave" })).then(function (r) { if (r && r.error) throw r.error; });
  }
  function norm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
  function repetido(n, idAtual) {
    return cfg.itens.filter(function (x) {
      if (x.id === idAtual) return false;
      if (n.comp_id && x.comp_id && n.comp_id === x.comp_id) return true;
      return x.data === n.data && Math.abs(x.valor - n.valor) < 0.01 && norm(x.cliente) === norm(n.cliente);
    })[0];
  }

  // lê o comprovante (PDF/foto/Word) e devolve { valor, data, id, pagador, recebedor }
  function lerComprovante(f) {
    return window.AGE_PAG.lerArquivo(f).then(function (r) {
      var px = window.AGE_PAG.lerPix(r.texto || "");
      return { valor: px.valor || 0, data: px.data || "", id: px.id ? String(px.id).replace(/\s/g, "").toUpperCase() : "", pagador: px.pagador || "", texto: r.texto || "" };
    });
  }

  // formulário de um adiantamento (novo ou editar)
  function form(pre, aoSalvar) {
    var n0 = pre.item || null, d = Object.assign({ pct: 50, data: A.isoLocal(new Date()) }, pre.lido || {}, n0 || {});
    var obras = (P.S.obras || []).filter(function (o) { return o.cliente; }).slice().sort(function (a, b) { return String(a.cliente).localeCompare(String(b.cliente)); });
    var j = A.janela(
      '<p class="mudo peq" style="margin-top:0">Entrada que o cliente pagou <b>antes</b> do serviço. Não soma como nota nem como receita: serve para você ver o que já entrou e o <b>saldo a receber</b>. <b>Confira antes de salvar.</b></p>' +
      '<label for="ad-cli">Cliente *</label><input id="ad-cli" maxlength="160" value="' + esc(d.cliente || "") + '">' +
      '<div class="duas"><div><label for="ad-val">Valor recebido (R$) *</label><input id="ad-val" inputmode="decimal" value="' + (d.valor ? String(d.valor).replace(".", ",") : "") + '"></div>' +
      '<div><label for="ad-data">Data *</label><input type="date" id="ad-data" value="' + esc(d.data || "") + '"></div></div>' +
      '<div class="duas"><div><label for="ad-pct">Quanto é da entrada (%)</label><input id="ad-pct" inputmode="decimal" value="' + esc(String(d.pct || 50).replace(".", ",")) + '"></div>' +
      '<div><label for="ad-tot">Total do serviço (R$)</label><input id="ad-tot" inputmode="decimal" value="' + (d.total ? String(d.total).replace(".", ",") : "") + '"></div></div>' +
      '<div id="ad-saldo" class="aviso" style="margin:6px 0"></div>' +
      '<label for="ad-obra">Serviço / obra (opcional)</label><select id="ad-obra"><option value="">—</option>' + obras.map(function (o) { return '<option value="' + o.id + '"' + (o.id === d.obra_id ? " selected" : "") + ">" + esc(o.cliente) + (o.chamado ? " · chamado " + esc(o.chamado) : "") + "</option>"; }).join("") + "</select>" +
      '<label for="ad-obs">Observação</label><input id="ad-obs" maxlength="300" value="' + esc(d.obs || "") + '" placeholder="ex.: 50% de entrada do serviço de instalação">' +
      (d.comp_id ? '<p class="peq mudo">ID da transação: ' + esc(d.comp_id) + "</p>" : "") +
      '<div class="acoes"><button class="prim" id="ad-ok">💾 Salvar adiantamento</button><button id="ad-x">Cancelar</button></div>', { titulo: n0 ? "✏️ Adiantamento" : "💵 Novo adiantamento de cliente" });
    var el = j.el, tocouTotal = !!d.total && !!n0;
    function calc() {
      var v = A.lerNumero($("#ad-val", el).value), pc = A.lerNumero($("#ad-pct", el).value), t = A.lerNumero($("#ad-tot", el).value);
      if (!tocouTotal && v > 0 && pc > 0 && pc <= 100) { t = r2(v / (pc / 100)); $("#ad-tot", el).value = String(t).replace(".", ","); }
      $("#ad-saldo", el).innerHTML = v > 0 && t > 0 ? "Recebido <b>" + din(v) + "</b> de <b>" + din(t) + "</b> (" + Math.round(v * 1000 / t) / 10 + "%) · <b>saldo a receber: " + din(Math.max(0, r2(t - v))) + "</b>" : "Informe o valor e o percentual (ou o total do serviço).";
    }
    ["#ad-val", "#ad-pct"].forEach(function (s) { $(s, el).oninput = function () { tocouTotal = false; calc(); }; });
    $("#ad-tot", el).oninput = function () { tocouTotal = true; calc(); };
    calc();
    $("#ad-x", el).onclick = function () { j.fechar(); };
    $("#ad-ok", el).onclick = function () {
      var b = this, cli = $("#ad-cli", el).value.trim(), v = A.lerNumero($("#ad-val", el).value), dt = $("#ad-data", el).value, pc = A.lerNumero($("#ad-pct", el).value) || 50, t = A.lerNumero($("#ad-tot", el).value);
      if (!cli) { A.avisar("Informe o cliente.", "erro"); return; }
      if (!(v > 0)) { A.avisar("Informe o valor recebido.", "erro"); return; }
      if (!dt) { A.avisar("Informe a data.", "erro"); return; }
      if (!(t >= v)) { A.avisar("O total do serviço não pode ser menor que o valor recebido.", "erro"); return; }
      var n = Object.assign({}, n0 || {}, { id: (n0 && n0.id) || A.uuid(), cliente: cli, valor: v, data: dt, pct: pc, total: t, obra_id: $("#ad-obra", el).value || null, obs: $("#ad-obs", el).value.trim(), comp_id: d.comp_id || null, criado_em: (n0 && n0.criado_em) || new Date().toISOString() });
      var rep = repetido(n, n.id);
      if (rep) { A.avisar("Este adiantamento já foi lançado (" + rep.cliente + ", " + din(rep.valor) + ", " + A.dataSimples(rep.data) + ").", "erro"); return; }
      A.ocupado(b, true, "Salvando...");
      var ant = cfg.itens.slice();
      if (n0) cfg.itens = cfg.itens.map(function (x) { return x.id === n.id ? n : x; }); else cfg.itens.unshift(n);
      gravar().then(function () { j.fechar(); A.avisar("💵 Adiantamento salvo.", "ok"); if (aoSalvar) aoSalvar(n); }).catch(function (e) { cfg.itens = ant; A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
  }

  // novo a partir de um comprovante (arquivo) ou à mão
  function novo(ctx, f, aoSalvar) {
    P = ctx;
    return carregar().then(function () {
      if (!f) return form({}, aoSalvar);
      return lerComprovante(f).then(function (c) {
        var rep = c.id && cfg.itens.filter(function (x) { return x.comp_id === c.id; })[0];
        if (rep) { A.avisar("Este comprovante já foi lançado como adiantamento (" + rep.cliente + ", " + din(rep.valor) + ").", "erro"); return; }
        form({ lido: { cliente: c.pagador, valor: c.valor || "", data: c.data || "", comp_id: c.id || null } }, aoSalvar);
      }).catch(function () { A.avisar("Não consegui ler o comprovante. Lance à mão.", "erro"); form({}, aoSalvar); });
    });
  }
  // comprovante de Pix recebido: é pagamento de nota ou adiantamento?
  function mesmoNome(a, b) {
    var ws = function (t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2; }); };
    var x = ws(a), y = ws(b); if (!x.length || !y.length) return false;
    var comuns = x.filter(function (w) { return y.indexOf(w) >= 0; }).length;
    return comuns >= Math.min(2, x.length, y.length);
  }
  function escolher(ctx, f, aoNota) {
    P = ctx;
    Promise.all([carregar().catch(function () {}), lerComprovante(f).catch(function () { return {}; })]).then(function (rs) {
      var c = rs[1] || {};
      // o Pix é do mesmo cliente que já deu entrada (adiantamento em aberto): é o SALDO, vai direto para Notas e resultado
      var ab = c.pagador ? cfg.itens.filter(function (x) { return !x.quitado_em && mesmoNome(x.cliente, c.pagador); })[0] : null;
      if (ab && A.confirmar("Este Pix" + (c.valor ? " de " + din(c.valor) : "") + " é de " + c.pagador + ", que já deu entrada de " + din(ab.valor) + " (adiantamento em aberto).\n\nÉ o SALDO do serviço? OK = vai direto para 🧾 Notas e resultado (dar baixa na nota) e fecha o adiantamento. Cancelar = escolher outra opção.")) {
        ab.quitado_em = A.isoLocal(new Date());
        gravar().then(function () { A.avisar("💵 Adiantamento de " + ab.cliente + " fechado. Agora dê baixa na nota.", "ok"); aoNota(); }).catch(function (e) { delete ab.quitado_em; A.avisar(A.msgErro(e), "erro"); });
        return;
      }
      var j = A.janela('<p style="margin-top:0">Pix recebido' + (c.pagador ? " de <b>" + esc(c.pagador) + "</b>" : "") + (c.valor ? " · <b>" + din(c.valor) + "</b>" : "") + (c.data ? " · " + esc(A.dataSimples(c.data)) : "") + ".</p>" +
        '<p class="mudo peq">Este dinheiro paga uma nota que a AGE emitiu, ou é a <b>entrada (adiantamento)</b> de um serviço ainda sem nota?</p>' +
        '<div class="acoes"><button class="prim" id="ae-nota">💰 Pagamento de nota</button><button id="ae-adi">💵 Adiantamento (entrada do serviço)</button>' + (window.AGE_RECIBO ? '<button id="ae-rec">🧾 Recibo para o cliente (serviço sem nota)</button>' : "") + "</div>", { titulo: "Como lançar este Pix?" });
      $("#ae-nota", j.el).onclick = function () { j.fechar(); aoNota(); };
      if ($("#ae-rec", j.el)) $("#ae-rec", j.el).onclick = function () { j.fechar(); window.AGE_RECIBO.novoPorArquivos(ctx, [f], function () { if (location.hash !== "#recibos") location.hash = "#recibos"; }); };
      $("#ae-adi", j.el).onclick = function () { j.fechar(); novo(ctx, f, function () { if (location.hash !== "#adiantamentos") location.hash = "#adiantamentos"; }); };
    });
  }

  function ver(c, ctx) {
    P = ctx; c.innerHTML = '<div class="cartao">Carregando...</div>';
    carregar().then(function () { desenhar(c); });
  }
  function desenhar(c) {
    var abertos = cfg.itens.filter(function (x) { return !x.quitado_em; }), quit = cfg.itens.filter(function (x) { return x.quitado_em; });
    var recAb = abertos.reduce(function (t, x) { return t + x.valor; }, 0), saldo = abertos.reduce(function (t, x) { return t + Math.max(0, r2(x.total - x.valor)); }, 0);
    var linha = function (x) {
      var o = x.obra_id ? (P.S.obras || []).filter(function (z) { return z.id === x.obra_id; })[0] : null;
      return '<div class="cartao" style="margin:8px 0"><div class="linha"><b>' + esc(x.cliente) + "</b>" + (x.quitado_em ? ' <span class="selo bom">✔ saldo recebido em ' + esc(A.dataSimples(x.quitado_em)) + "</span>" : ' <span class="selo atencao">saldo a receber ' + din(Math.max(0, r2(x.total - x.valor))) + "</span>") + '<span class="dir mudo peq">' + esc(A.dataSimples(x.data)) + "</span></div>" +
        '<div class="peq">Entrada <b>' + din(x.valor) + "</b> de " + din(x.total) + " (" + Math.round(x.valor * 1000 / x.total) / 10 + "%)" + (o ? " · " + esc(o.cliente) + (o.chamado ? " · chamado " + esc(o.chamado) : "") : "") + (x.obs ? " · " + esc(x.obs) : "") + "</div>" +
        '<div class="acoes" style="margin-top:6px">' + (x.quitado_em ? '<button class="peq" data-ad-reab="' + x.id + '">Reabrir</button>' : '<button class="peq bom" data-ad-q="' + x.id + '">✔ Saldo recebido</button>') + (window.AGE_RECIBO ? '<button class="peq" data-ad-rec="' + x.id + '">🧾 Recibo</button>' : "") + '<button class="peq" data-ad-ed="' + x.id + '">✏️ Editar</button><button class="peq perigo" data-ad-ap="' + x.id + '">Apagar</button></div></div>';
    };
    c.innerHTML = '<div class="cartao"><h3 style="margin-top:0">💵 Adiantamentos de clientes</h3>' +
      '<p class="mudo peq" style="margin-top:0">Entradas pagas antes do serviço (ex.: 50%). <b>Não entram</b> nas notas, no resultado nem no imposto: servem para saber o que já entrou e o saldo a receber. Quando o cliente pagar o resto, toque em <b>✔ Saldo recebido</b> (e lance a nota/recebimento normalmente em 🧾 Notas e resultado).</p>' +
      '<div class="linha" style="gap:8px;flex-wrap:wrap"><span class="selo">Em aberto: ' + abertos.length + "</span><span class=\"selo bom\">Já entrou: " + din(recAb) + '</span><span class="selo atencao">Saldo a receber: ' + din(saldo) + "</span></div>" +
      '<div class="acoes"><label class="botao prim" style="cursor:pointer">📥 Ler comprovante<input type="file" id="ad-arq" accept="image/*,.pdf,.docx,application/pdf" class="oculto"></label><button id="ad-novo">✍️ Lançar à mão</button></div></div>' +
      (abertos.length ? abertos.map(linha).join("") : '<div class="cartao vazio">Nenhum adiantamento em aberto.</div>') +
      (quit.length ? "<details><summary><b>Saldo já recebido (" + quit.length + ")</b></summary>" + quit.map(linha).join("") + "</details>" : "");
    var rec = function () { desenhar(c); };
    $("#ad-novo", c).onclick = function () { form({}, rec); };
    $("#ad-arq", c).onchange = function () { var f = this.files && this.files[0]; this.value = ""; if (f) novo(P, f, rec); };
    var acha = function (id) { return cfg.itens.filter(function (x) { return x.id === id; })[0]; };
    $$("[data-ad-rec]", c).forEach(function (b) { b.onclick = function () { window.AGE_RECIBO.deAdiantamento(P, acha(b.dataset.adRec)); }; });
    $$("[data-ad-ed]", c).forEach(function (b) { b.onclick = function () { form({ item: acha(b.dataset.adEd) }, rec); }; });
    $$("[data-ad-q]", c).forEach(function (b) { b.onclick = function () { var x = acha(b.dataset.adQ); if (!A.confirmar("O cliente já pagou o saldo (" + din(Math.max(0, r2(x.total - x.valor))) + ") de " + x.cliente + "?")) return; x.quitado_em = A.isoLocal(new Date()); gravar().then(function () { A.avisar("Agora dê baixa na nota em 🧾 Notas e resultado (💰 Recebi um depósito).", "ok"); rec(); }).catch(function (e) { A.avisar(A.msgErro(e), "erro"); }); }; });
    $$("[data-ad-reab]", c).forEach(function (b) { b.onclick = function () { var x = acha(b.dataset.adReab); delete x.quitado_em; gravar().then(rec).catch(function (e) { A.avisar(A.msgErro(e), "erro"); }); }; });
    $$("[data-ad-ap]", c).forEach(function (b) { b.onclick = function () { var x = acha(b.dataset.adAp); if (!A.confirmar("Apagar o adiantamento de " + x.cliente + " (" + din(x.valor) + ")?")) return; cfg.itens = cfg.itens.filter(function (z) { return z.id !== x.id; }); gravar().then(rec).catch(function (e) { A.avisar(A.msgErro(e), "erro"); }); }; });
  }

  window.AGE_ADIANT = { ver: ver, novo: novo, escolher: escolher };
})();
