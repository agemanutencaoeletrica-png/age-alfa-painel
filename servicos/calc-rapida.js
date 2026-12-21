// 🧮 Calculadora rápida (soma, subtração, multiplicação, divisão e %), disponível em qualquer tela pelo botão do topo.
// Não usa eval: a conta é lida por um analisador próprio. Aceita teclado e toque; vírgula como decimal.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$;
  var hist = [], expr0 = "", res0 = null, LS = "age_calc_rapida";
  // a conta e o histórico ficam guardados neste aparelho: fechar a calculadora ou voltar de página não perde nada
  try { var sv = JSON.parse(localStorage.getItem(LS) || "null"); if (sv) { hist = Array.isArray(sv.h) ? sv.h.slice(0, 20) : []; expr0 = String(sv.e || ""); res0 = typeof sv.r === "number" ? sv.r : null; } } catch (e) { /* sem cópia */ }
  function guardar(e, r) { expr0 = e; res0 = r; try { localStorage.setItem(LS, JSON.stringify({ e: e, r: r, h: hist })); } catch (x) { /* sem espaço */ } }

  // texto -> número. Aceita + − × ÷ ( ) e % (ex.: 200 + 10% = 220; 200 × 10% = 20)
  function calcular(txt) {
    var s = String(txt || "").replace(/\s/g, "").replace(/×|x|X|\*/g, "*").replace(/÷|\//g, "/").replace(/−|–/g, "-").replace(/,/g, ".");
    if (!s) throw new Error("vazio");
    var i = 0;
    function peek() { return s.charAt(i); }
    function numero() {
      var m = /^\d*\.?\d+|^\d+\.?/.exec(s.slice(i));
      if (!m) throw new Error("número esperado");
      i += m[0].length; return Number(m[0]);
    }
    function fator() {   // retorna {v, pct}
      var neg = false;
      while (peek() === "-" || peek() === "+") { if (peek() === "-") neg = !neg; i++; }
      var v;
      if (peek() === "(") { i++; v = soma(); if (peek() !== ")") throw new Error("parêntese"); i++; } else v = numero();
      var pct = false;
      while (peek() === "%") { v = v / 100; pct = true; i++; }
      return { v: neg ? -v : v, pct: pct };
    }
    function termo(esq) {   // esq: valor à esquerda de + ou − (para o %)
      var f = fator(), v = f.v, unico = true;
      while (peek() === "*" || peek() === "/") {
        var op = s.charAt(i++), g = fator(); unico = false;
        if (op === "*") v = v * g.v; else { if (g.v === 0) throw new Error("divisão por zero"); v = v / g.v; }
      }
      if (unico && f.pct && esq !== undefined) return esq * v;   // 200 + 10% -> 10% de 200
      return v;
    }
    function soma() {
      var v = termo();
      while (peek() === "+" || peek() === "-") { var op = s.charAt(i++), t = termo(v); v = op === "+" ? v + t : v - t; }
      return v;
    }
    var r = soma();
    if (i < s.length) throw new Error("conta inválida");
    if (!isFinite(r)) throw new Error("resultado inválido");
    return Math.round(r * 1e10) / 1e10;
  }
  function fmt(n) { return String(n).replace(".", ","); }
  function fmtBR(n) { return Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 10 }); }

  function abrir() {
    var teclas = [["C", "C", "fn"], ["⌫", "B", "fn"], ["%", "%", "fn"], ["÷", "/", "op"], ["7"], ["8"], ["9"], ["×", "*", "op"], ["4"], ["5"], ["6"], ["−", "-", "op"], ["1"], ["2"], ["3"], ["+", "+", "op"], ["0"], [","], ["(", "("], [")", ")"], ["=", "=", "ig"]];
    var j = A.janela('<div id="cr-tela" style="background:var(--sup2,#f1f3f6);border:1px solid var(--borda);border-radius:12px;padding:10px 14px;text-align:right;min-height:78px">' +
      '<div id="cr-expr" class="mudo" style="min-height:22px;word-break:break-all;font-size:15px"></div><div id="cr-res" style="font-size:30px;font-weight:800;word-break:break-all">0</div></div>' +
      '<div id="cr-teclas" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0">' + teclas.map(function (t) {
        var k = t[1] || t[0];
        return '<button data-k="' + esc(k) + '" class="' + (t[2] === "ig" ? "prim" : "") + '" style="padding:14px 0;font-size:20px;' + (t[2] === "ig" ? "grid-column:span 4;" : "") + '">' + esc(t[0]) + "</button>";
      }).join("") + "</div>" +
      '<div class="acoes"><button id="cr-copiar">📋 Copiar resultado</button><button id="cr-limpar-h" class="texto peq">Limpar histórico</button></div>' +
      '<div id="cr-hist" class="peq mudo"></div>', { titulo: "🧮 Calculadora", semRascunho: true });
    var el = j.el, expr = expr0, resultado = res0;
    function pintar() {
      $("#cr-expr", el).textContent = expr.replace(/\*/g, "×").replace(/\//g, "÷").replace(/-/g, "−").replace(/\./g, ",");
      var r;
      try { r = expr ? fmtBR(calcular(expr)) : "0"; } catch (e) { r = resultado !== null && !expr ? fmtBR(resultado) : ($("#cr-res", el).dataset.ult || "0"); }
      $("#cr-res", el).textContent = r; $("#cr-res", el).dataset.ult = r; guardar(expr, resultado);
      $("#cr-hist", el).innerHTML = hist.slice(0, 6).map(function (h, n) { return '<div><a href="#" data-h="' + n + '">' + esc(h.e) + " = <b>" + esc(h.r) + "</b></a></div>"; }).join("");
      Array.prototype.forEach.call(el.querySelectorAll("[data-h]"), function (a) { a.onclick = function (ev) { ev.preventDefault(); var h = hist[Number(a.dataset.h)]; expr = h.v; resultado = null; pintar(); }; });
    }
    function igual() {
      if (!expr) return;
      try {
        var r = calcular(expr);
        hist.unshift({ e: $("#cr-expr", el).textContent, r: fmtBR(r), v: fmt(r) }); hist = hist.slice(0, 20);
        resultado = r; expr = String(r).replace(".", ",");
        pintar();
      } catch (e) { A.avisar("Conta incompleta ou inválida.", "erro"); }
    }
    function tecla(k) {
      if (k === "C") { expr = ""; resultado = null; }
      else if (k === "B") expr = expr.slice(0, -1);
      else if (k === "=") { igual(); return; }
      else {
        var op = /[+\-*/]/.test(k);
        if (op && /[+\-*/]$/.test(expr)) expr = expr.slice(0, -1);   // troca o operador
        if (op && !expr) { if (resultado !== null) expr = String(resultado).replace(".", ","); else if (k !== "-") return; }
        expr += k;
      }
      pintar();
    }
    el.addEventListener("click", function (ev) { var b = ev.target.closest("[data-k]"); if (b) tecla(b.dataset.k); });
    function teclado(ev) {
      if (!el.isConnected) { document.removeEventListener("keydown", teclado); return; }
      var t = ev.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      var k = ev.key;
      if (/^[0-9]$/.test(k)) tecla(k);
      else if (k === "," || k === ".") tecla(",");
      else if (/^[+\-*/()%]$/.test(k)) tecla(k);
      else if (k === "x" || k === "X") tecla("*");
      else if (k === "Enter" || k === "=") { ev.preventDefault(); tecla("="); }
      else if (k === "Backspace") tecla("B");
      else if (k === "Delete") tecla("C");
      else return;
      ev.preventDefault();
    }
    document.addEventListener("keydown", teclado);
    $("#cr-copiar", el).onclick = function () {
      var t = $("#cr-res", el).textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar("Copiado: " + t, "ok"); }, function () { A.avisar("Não consegui copiar.", "erro"); });
      else A.avisar("Seu navegador não deixou copiar. Selecione o número e copie.", "erro");
    };
    $("#cr-limpar-h", el).onclick = function () { hist = []; pintar(); };
    pintar();
  }
  window.AGE_CALCR = { abrir: abrir, calcular: calcular };
})();
