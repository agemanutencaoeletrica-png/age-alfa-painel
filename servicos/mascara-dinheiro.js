/* Máscara de dinheiro em todo o app (centavos automáticos).
   Campo de valor em R$ mostra "R$ 1.734,60"; digitar 173460 vira R$ 1.734,60.
   O que o código lê em input.value continua simples ("1734,60"), então os cálculos e leitores
   de cada aba não mudam. Detecta o campo pelo rótulo com "R$" ou pelas listas abaixo.
   Para forçar: data-brl="1". Para impedir: data-sem-brl="1". */
(function () {
  "use strict";
  if (window.AGE_BRL) return;
  var D = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  if (!D || !D.get || !D.set) return;
  var EXTRA = ".ip-val,.ac-val,.pg-val,.ct-val,.ln-unit,.ed-unit,.it-val,.co-moreal,.co-cob,.pg-v,[data-exv],[data-mov],#as-ren";

  function lerNum(t) {
    t = String(t == null ? "" : t).replace(/R\$/g, "").replace(/\s/g, "");
    if (!t) return NaN;
    if (t.indexOf(",") >= 0) t = t.replace(/\./g, "").replace(",", ".");
    var n = Number(t); return isFinite(n) ? n : NaN;
  }
  function fmt(n) {
    var neg = n < 0;
    return (neg ? "-" : "") + "R$ " + Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function plano(v) { return String(v).replace(/R\$/g, "").replace(/\s/g, "").replace(/\./g, ""); }
  function formatado(v) { return /^-?R\$/.test(v); }

  function rotulo(el) {
    var t = "", id = el.id, r;
    try {
      if (id) { r = el.getRootNode(); var l = r.querySelector ? r.querySelector('label[for="' + id + '"]') : null; if (l) t += " " + l.textContent; }
      var lp = el.closest("label"); if (lp) t += " " + lp.textContent;
      var pv = el.previousElementSibling; if (pv && pv.tagName === "LABEL") t += " " + pv.textContent;
      var pp = el.parentElement && el.parentElement.previousElementSibling; if (pp && pp.tagName === "LABEL") t += " " + pp.textContent;
    } catch (e) {}
    return t + " " + (el.getAttribute("placeholder") || "") + " " + (el.getAttribute("aria-label") || "");
  }
  function ehBrl(el) {
    if (!el || el.tagName !== "INPUT") return false;
    if (el.__brl === true) return true;
    if (el.dataset && el.dataset.semBrl) return false;
    var tp = (el.getAttribute("type") || "text").toLowerCase();
    if (tp !== "text" && tp !== "") return false;
    var ok = false;
    if (el.dataset && el.dataset.brl) ok = true;
    else if (el.getAttribute("inputmode") === "decimal" || (el.matches && el.matches(EXTRA))) {
      ok = (el.matches && el.matches(EXTRA)) || /R\$/.test(rotulo(el)) || /^\s*0,00\s*$/.test(el.getAttribute("placeholder") || "");
    }
    if (ok) el.__brl = true;
    return ok;
  }

  Object.defineProperty(HTMLInputElement.prototype, "value", {
    configurable: true, enumerable: D.enumerable,
    get: function () {
      var v = D.get.call(this);
      if (v && this.__brl === true && formatado(v)) return plano(v);
      return v;
    },
    set: function (v) {
      if (v !== null && v !== undefined && v !== "" && ehBrl(this)) {
        var n = typeof v === "number" ? v : lerNum(v);
        if (!isNaN(n)) { D.set.call(this, fmt(n)); return; }
      }
      D.set.call(this, v);
    }
  });

  // digitação: os dígitos entram como centavos
  document.addEventListener("input", function (e) {
    var el = e.target; if (!el || el.tagName !== "INPUT" || !ehBrl(el)) return;
    var raw = D.get.call(el), txt, neg = /^\s*-/.test(raw);
    var it = e.inputType || "";
    var digitando = /^(insertText|insertCompositionText|insertLineBreak)$/.test(it) || /^delete/.test(it);
    if (!digitando && it) {   // colar, arrastar, autopreencher: vale o número como está
      var n = lerNum(raw);
      if (isNaN(n)) { D.set.call(el, ""); return; }
      txt = fmt(n);
    } else {
      var dg = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 13);
      if (!dg) { D.set.call(el, ""); return; }
      while (dg.length < 3) dg = "0" + dg;
      txt = (neg ? "-" : "") + "R$ " + Number(dg.slice(0, -2)).toLocaleString("pt-BR") + "," + dg.slice(-2);
    }
    if (txt !== raw) { D.set.call(el, txt); try { el.setSelectionRange(txt.length, txt.length); } catch (x) {} }
  }, true);

  // campos que já vêm com valor no HTML (atributo value)
  function varrer(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    var l = raiz.querySelectorAll('input[inputmode="decimal"],input[data-brl],' + EXTRA.split(",").map(function (s) { return "input" + s; }).join(","));
    for (var i = 0; i < l.length; i++) {
      var el = l[i], v = D.get.call(el);
      if (v && !formatado(v) && ehBrl(el)) { var n = lerNum(v); if (!isNaN(n)) D.set.call(el, fmt(n)); }
    }
  }
  function iniciar() {
    varrer(document);
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) {
        var n = ms[i].addedNodes[j]; if (n.nodeType === 1) { if (n.tagName === "INPUT") varrer({ querySelectorAll: function () { return [n]; } }); else varrer(n); }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  window.AGE_BRL = { fmt: fmt, plano: plano, varrer: varrer };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
