// 🔎 Localizar nesta tela: botão flutuante em qualquer parte do painel. Digite uma ou mais palavras (sem acento/maiúscula):
// linhas, cartões e itens que não batem ficam escondidos, o texto achado fica marcado e dá para ir de um em um (▲ ▼).
// Não grava nada; só mexe no que está na tela. Dentro de uma janela aberta, procura só nela.
(function () {
  "use strict";
  var CAND = "tbody tr, li, .cartao, .item-orc, .servico, .linha-serv";
  var termo = "", esconder = true, marcas = [], pos = -1, obs = null, timer = null, aplicando = false, feito = "";
  function norm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function palavras() { return norm(termo).split(/\s+/).filter(Boolean); }
  function raiz() {
    var m = document.querySelectorAll(".fundo-modal .corpo");
    return m.length ? m[m.length - 1] : document.getElementById("app");
  }
  function foraDaBusca(n) { return n.closest && n.closest("#bt-painel, #bt-btn, script, style, select, option, textarea, input"); }
  function limpar() {
    aplicando = true;
    document.querySelectorAll(".bt-oculto").forEach(function (e) { e.classList.remove("bt-oculto"); });
    document.querySelectorAll("mark.bt-mark").forEach(function (m) { var p = m.parentNode; if (!p) return; p.replaceChild(document.createTextNode(m.textContent), m); p.normalize(); });
    marcas = []; pos = -1; aplicando = false;
  }
  function textoDe(e) {
    var t = e.textContent || "";
    e.querySelectorAll("input, textarea").forEach(function (i) { t += " " + (i.value || ""); });
    e.querySelectorAll("select").forEach(function (s) { if (s.selectedOptions && s.selectedOptions[0]) t += " " + s.selectedOptions[0].textContent; });
    return norm(t);
  }
  // rolar=true só quando a pessoa digita/aperta ▲▼; redesenho automático da tela NUNCA mexe na rolagem (evita o efeito mola)
  function aplicar(rolar) {
    var r = raiz(), ps = palavras();
    if (!r) return;
    if (obs) obs.disconnect();
    var posAnt = pos; feito = termo;
    limpar();
    if (!ps.length) { info(""); religar(); return; }
    aplicando = true;
    // 1) linhas/cartões: esconde os que não têm todas as palavras (só o nível mais de dentro)
    var cands = Array.prototype.filter.call(r.querySelectorAll(CAND), function (e) { return !foraDaBusca(e) && !e.querySelector(CAND); });
    var bateu = 0;
    cands.forEach(function (e) {
      var t = textoDe(e), ok = ps.every(function (p) { return t.indexOf(p) >= 0; });
      if (ok) bateu++; else if (esconder) e.classList.add("bt-oculto");
    });
    // grupos sem nenhuma linha visível (cabeçalho de loja, tabela vazia) também somem
    if (esconder && cands.length) {
      Array.prototype.slice.call(r.querySelectorAll("tbody")).forEach(function (tb) {
        if (!foraDaBusca(tb) && tb.querySelector(CAND) && !tb.querySelector(CAND + ":not(.bt-oculto)")) tb.classList.add("bt-oculto");
      });
    }
    // 2) marca o texto achado (visível) com cor
    var tw = document.createTreeWalker(r, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      if (!n.nodeValue.trim() || foraDaBusca(n.parentNode) || (n.parentNode.closest && n.parentNode.closest(".bt-oculto"))) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT; } }), nos = [], n;
    while ((n = tw.nextNode())) nos.push(n);
    nos.forEach(function (no) {
      var orig = no.nodeValue, nt = norm(orig);
      if (nt.length !== orig.length) return;   // acentos decompostos mudam o tamanho: não marca esse trecho
      var ini = [];
      ps.forEach(function (p) { var i = nt.indexOf(p); while (i >= 0) { ini.push([i, i + p.length]); i = nt.indexOf(p, i + p.length); } });
      if (!ini.length) return;
      ini.sort(function (a, b) { return a[0] - b[0]; });
      var fund = [], ult = null;
      ini.forEach(function (x) { if (ult && x[0] <= ult[1]) ult[1] = Math.max(ult[1], x[1]); else { ult = [x[0], x[1]]; fund.push(ult); } });
      var frag = document.createDocumentFragment(), c = 0;
      fund.forEach(function (x) {
        if (x[0] > c) frag.appendChild(document.createTextNode(orig.slice(c, x[0])));
        var m = document.createElement("mark"); m.className = "bt-mark"; m.textContent = orig.slice(x[0], x[1]); frag.appendChild(m); c = x[1];
      });
      if (c < orig.length) frag.appendChild(document.createTextNode(orig.slice(c)));
      no.parentNode.replaceChild(frag, no);
    });
    marcas = Array.prototype.slice.call(r.querySelectorAll("mark.bt-mark"));
    aplicando = false;
    info(cands.length ? bateu + " de " + cands.length + " itens · " + marcas.length + " trechos" : marcas.length + " trechos achados");
    if (marcas.length) { if (rolar === true) ir(0); else { ir(Math.max(0, Math.min(posAnt, marcas.length - 1)), true); } }
    religar();
  }
  function ir(i, semRolar) {
    if (!marcas.length) return;
    pos = (i + marcas.length) % marcas.length;
    marcas.forEach(function (m) { m.classList.remove("bt-atual"); });
    var m = marcas[pos]; m.classList.add("bt-atual");
    if (!semRolar) { try { m.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { m.scrollIntoView(); } }
    var c = document.getElementById("bt-cont"); if (c) c.textContent = (pos + 1) + "/" + marcas.length;
  }
  function info(t) { var e = document.getElementById("bt-info"); if (e) e.textContent = t || ""; var c = document.getElementById("bt-cont"); if (c && !marcas.length) c.textContent = ""; }
  function religar() {
    if (!window.MutationObserver) return;
    if (!obs) obs = new MutationObserver(function () {
      if (aplicando || !termo) return;
      clearTimeout(timer); timer = setTimeout(function () { aplicar(false); }, 400);   // a tela foi redesenhada: aplica de novo
    });
    var r = raiz(); if (r) obs.observe(r, { childList: true, subtree: true });
  }
  function abrir() {
    var p = document.getElementById("bt-painel");
    if (p) { p.hidden = false; marcarBotao(); document.getElementById("bt-in").focus(); document.getElementById("bt-in").select(); return; }
    p = document.createElement("div"); p.id = "bt-painel";
    p.innerHTML = '<div class="bt-lin"><input id="bt-in" type="search" placeholder="🔎 Localizar nesta tela (nome, nº, valor…)" autocomplete="off" aria-label="Localizar nesta tela"><button id="bt-ant" title="Anterior" aria-label="Anterior">▲</button><button id="bt-prox" title="Próximo" aria-label="Próximo">▼</button><button id="bt-x" title="Fechar e limpar" aria-label="Fechar">✕</button></div>' +
      '<div class="bt-lin bt-peq"><label><input type="checkbox" id="bt-esc" checked> esconder o que não bate</label><span id="bt-cont"></span><span id="bt-info"></span></div>';
    document.body.appendChild(p);
    var inp = document.getElementById("bt-in");
    inp.oninput = function () { termo = inp.value; clearTimeout(timer); timer = setTimeout(function () { pos = 0; aplicar(true); }, 150); };
    inp.onkeydown = function (e) { if (e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey) { ir(pos - 1); return; }
      // Enter: aplica o que foi digitado e ESCONDE a barra (as marcas e o filtro ficam); o botão 🔎 traz a barra de volta
      if (inp.value !== feito) { clearTimeout(timer); timer = null; termo = inp.value; pos = 0; aplicar(true); }
      var pn = document.getElementById("bt-painel"); if (pn && termo) { pn.hidden = true; marcarBotao(); }
    } else if (e.key === "Escape") fechar(); };
    document.getElementById("bt-prox").onclick = function () { ir(pos + 1); };
    document.getElementById("bt-ant").onclick = function () { ir(pos - 1); };
    document.getElementById("bt-esc").onchange = function () { esconder = this.checked; aplicar(false); };
    document.getElementById("bt-x").onclick = fechar;
    inp.focus();
  }
  function marcarBotao() {
    var b = document.getElementById("bt-btn"); if (b) b.classList.toggle("bt-ativo", !!termo);
    var c = document.getElementById("bt-chip"), pn = document.getElementById("bt-painel"), mostrar = !!termo && pn && pn.hidden;
    if (mostrar && !c) {
      c = document.createElement("div"); c.id = "bt-chip";
      c.style.cssText = "position:fixed;right:72px;bottom:90px;z-index:9100;background:#ea580c;color:#fff;border-radius:18px;padding:6px 12px;font-size:13px;box-shadow:0 3px 10px rgba(0,0,0,.35)";
      c.innerHTML = '<span id="bt-chip-t"></span> <button type="button" id="bt-chip-x" style="background:none;border:0;color:#fff;font-weight:700;cursor:pointer" aria-label="Limpar filtro">✕ limpar</button>';
      document.body.appendChild(c); document.getElementById("bt-chip-x").onclick = fechar;
    }
    if (c && !mostrar) c.remove();
    else if (c) document.getElementById("bt-chip-t").textContent = "🔎 Filtro ativo: “" + termo + "” (esconde itens)";
  }
  function fechar() {
    var p = document.getElementById("bt-painel"); termo = "";
    if (obs) obs.disconnect();
    limpar();
    if (p) p.remove();
    marcarBotao();
  }
  function iniciar() {
    if (document.getElementById("bt-btn")) return;
    var css = document.createElement("style");
    css.textContent = ".bt-oculto{display:none !important}mark.bt-mark{background:#fde047;color:#111;border-radius:3px;padding:0 1px}mark.bt-atual{background:#fb923c;outline:2px solid #ea580c}#bt-btn.bt-ativo{background:#ea580c}" +
      "#bt-btn{position:fixed;right:14px;bottom:78px;z-index:9100;width:48px;height:48px;border-radius:50%;border:0;background:#2563eb;color:#fff;font-size:22px;box-shadow:0 3px 10px rgba(0,0,0,.35);cursor:pointer}" +
      "#bt-painel{position:fixed;left:8px;right:8px;bottom:134px;z-index:9101;max-width:520px;margin-left:auto;background:var(--cartao,#fff);color:var(--texto,#111);border:1px solid #94a3b8;border-radius:12px;padding:8px;box-shadow:0 6px 20px rgba(0,0,0,.35)}" +
      "#bt-painel .bt-lin{display:flex;gap:6px;align-items:center}#bt-painel input[type=search]{flex:1;min-width:0;font-size:16px;padding:8px}#bt-painel button{padding:8px 10px}" +
      "#bt-painel .bt-peq{font-size:12px;margin-top:6px;justify-content:space-between;flex-wrap:wrap}#bt-painel .bt-peq label{margin:0;display:flex;gap:4px;align-items:center}";
    document.head.appendChild(css);
    var b = document.createElement("button"); b.id = "bt-btn"; b.type = "button"; b.title = "Localizar nesta tela"; b.setAttribute("aria-label", "Localizar nesta tela"); b.textContent = "🔎";
    b.onclick = function () { var p = document.getElementById("bt-painel"); if (p && !p.hidden) fechar(); else abrir(); };
    document.body.appendChild(b);
    // trocar de tela SEMPRE limpa o filtro (antes ele era reaplicado na tela nova e escondia as informações)
    window.addEventListener("hashchange", function () { if (termo || document.getElementById("bt-painel")) fechar(); });
    document.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "f" || e.key === "F")) { e.preventDefault(); abrir(); } });
  }
  window.AGE_BUSCATELA = { abrir: abrir, fechar: fechar };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
