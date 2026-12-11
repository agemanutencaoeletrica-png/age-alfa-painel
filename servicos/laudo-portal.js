// Painel do dono — 📝 LAUDO PARA O PORTAL: monta o texto da "Descrição" (laudo técnico) que vai no portal do cliente (ex.: portal 360 do BH).
// Abre de dentro do serviço (botão "📝 Laudo para o portal"). Preenche o que foi constatado na visita e gera o texto pronto,
// com a redação revisada (sem erros de português), para copiar e colar. O texto pode ser ajustado à mão antes de copiar.
// O portal 360 aceita no máximo 300 caracteres na Descrição: o texto sai COMPACTO por padrão (sem cabeçalho nem endereço) e o contador mostra
// quantos caracteres faltam; a "versão completa" (com chamado, loja, endereço e assinatura) é opcional.
// Não grava nada no banco: só gera e copia. Usa o helper comum window.AGE.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$;

  // itens que podem ser marcados: cada um vira uma linha do laudo
  var ITENS = [
    { id: "perf", nome: "Infraestrutura em perfilado", un: "m" },
    { id: "eletro", nome: "Eletroduto", un: "m" },
    { id: "circ", nome: "Circuito elétrico", un: "m", circuito: true },
    { id: "disj", nome: "Disjuntor(es) / proteção", un: "un" },
    { id: "pontos", nome: "Ponto(s) de tomada ou força", un: "un" },
    { id: "ilum", nome: "Ponto(s) de iluminação", un: "un" },
    { id: "quadro", nome: "Quadro de distribuição / adequação do quadro", un: "un" },
    { id: "nobreak", nome: "Nobreak", un: "un" },
    { id: "pintura", nome: "Pintura", un: "m²" }
  ];
  var TIPOS = { mono: "monofásico (fase, neutro e terra)", bi: "bifásico (duas fases, neutro e terra)", tri: "trifásico (três fases, neutro e terra)" };

  // nomes curtos para a versão compacta
  function itemCurto(x, q, d) {
    if (x.id === "circ") return q + " m de circuito " + ({ mono: "monofásico", bi: "bifásico", tri: "trifásico" }[d.tipo] || "trifásico") + " com neutro e terra" + (num(d.bitola) ? ", cabo " + num(d.bitola) + " mm²" : "");
    if (x.id === "perf") return q + " m de perfilado";
    if (x.id === "eletro") return q + " m de eletroduto";
    if (x.id === "disj") return q + " disjuntor(es)";
    if (x.id === "pontos") return q + " ponto(s) de tomada/força";
    if (x.id === "ilum") return q + " ponto(s) de iluminação";
    if (x.id === "quadro") return "adequação do quadro (" + q + " un)";
    if (x.id === "nobreak") return q + " nobreak(s)";
    return q + " " + x.un + " de pintura";
  }
  function compacto(d) {
    var it = [];
    ITENS.forEach(function (x) { var q = num(d["q_" + x.id]); if (q) it.push(itemCurto(x, q, d)); });
    var p = [];
    if (frase(d.problema)) p.push(frase(d.problema));
    if (it.length) p.push("Necessário: " + it.join("; ") + ".");
    if (frase(d.outros)) p.push(frase(d.outros));
    if (d.prazo) p.push("Prazo: " + d.prazo + ".");
    if (frase(d.obs)) p.push(frase(d.obs));
    return p.join("\n");
  }
  function num(v) { return String(v == null ? "" : v).trim().replace(/\s+/g, ""); }
  // frase limpa: sem quebras no meio, primeira letra maiúscula e ponto final
  function frase(t) { t = String(t || "").replace(/\s*\n\s*/g, " ").trim(); if (!t) return ""; t = t.charAt(0).toUpperCase() + t.slice(1); return /[.!?]$/.test(t) ? t : t + "."; }
  function hojeBr() { return A.dataSimples(A.isoLocal(new Date())); }

  // texto final a partir do que foi preenchido
  function montar(d) {
    if (!d.completo) return compacto(d);
    var linhas = [];
    linhas.push("LAUDO TÉCNICO" + (d.chamado ? " — Chamado nº " + d.chamado : ""));
    if (d.loja) linhas.push("Loja: " + d.loja + (d.endereco ? " — " + d.endereco : ""));
    linhas.push("");
    linhas.push("Em visita técnica realizada na loja" + (d.data ? " em " + d.data : "") + (d.local ? ", no local: " + d.local : "") + ", foi constatado o seguinte:");
    if (frase(d.problema)) linhas.push(frase(d.problema));
    var it = [];
    ITENS.forEach(function (x) {
      var q = num(d["q_" + x.id]); if (!q) return;
      var t = q + " " + x.un + " de " + x.nome.toLowerCase();
      if (x.circuito) {
        t = q + " m de circuito elétrico " + (TIPOS[d.tipo] || TIPOS.tri) + (num(d.bitola) ? ", com condutores de " + num(d.bitola) + " mm²" : "");
      } else if (x.id === "quadro") t = q + " " + x.un + " de quadro de distribuição / adequação do quadro";
      it.push(t);
    });
    if (it.length) {
      linhas.push("");
      linhas.push("Para a execução do serviço, é necessário:");
      it.forEach(function (t) { linhas.push("- " + t + ";"); });
      linhas[linhas.length - 1] = linhas[linhas.length - 1].replace(/;$/, ".");
    }
    if (frase(d.outros)) { linhas.push(""); linhas.push(frase(d.outros)); }
    var fim = [];
    if (d.prazo) fim.push("Prazo estimado de execução: " + d.prazo + " após a aprovação.");
    if (frase(d.obs)) fim.push(frase(d.obs));
    if (fim.length) { linhas.push(""); fim.forEach(function (t) { linhas.push(t); }); }
    linhas.push("");
    // no app do parceiro BH a assinatura é a da empresa dele (config.js); no painel da AGE continua a da AGE
    var cfg = (A.CFG && A.CFG.MODO === "parceiro-bh" && A.CFG.EMPRESA) || null;
    linhas.push(cfg && cfg.nome ? cfg.nome + (cfg.telefone ? " — " + cfg.telefone : "") : "AGE Elétrica e Pintura — (31) 98858-9772");
    return linhas.join("\n");
  }

  function abrir(P, s, o) {
    o = o || {}; s = s || {};
    var lin = ITENS.map(function (x) {
      return '<div class="linha" style="gap:6px;margin:3px 0;align-items:center"><label style="flex:1;margin:0">' + esc(x.nome) + ' <span class="mudo peq">(' + esc(x.un) + ')</span></label>' +
        '<input data-q="' + x.id + '" inputmode="decimal" placeholder="qtd" style="width:90px">' +
        (x.circuito ? '<input data-bitola placeholder="mm²" inputmode="decimal" style="width:80px" title="Bitola do cabo">' : "") + "</div>" +
        (x.circuito ? '<div class="linha" style="gap:6px;margin:0 0 4px"><label style="margin:0" class="peq mudo">Circuito:</label><select data-tipo><option value="tri">Trifásico</option><option value="bi">Bifásico</option><option value="mono">Monofásico</option></select></div>' : "");
    }).join("");
    var j = A.janela(
      '<p class="mudo peq" style="margin-top:0">Preencha o que foi constatado. O texto da <b>Descrição</b> do portal é montado abaixo, sem erros de português, para copiar e colar.</p>' +
      '<label>Local da loja onde foi a visita (opcional)</label><input data-local placeholder="ex.: câmara fria, açougue, área de vendas">' +
      '<label>O que foi constatado (problema encontrado)</label><textarea data-problema rows="3" placeholder="ex.: o circuito atual não comporta a carga da nova extensão para frízer, com risco de sobrecarga."></textarea>' +
      '<label style="margin-top:8px">O que é necessário (preencha só o que se aplica)</label>' + lin +
      '<label>Outros itens ou detalhes (opcional)</label><textarea data-outros rows="2" placeholder="ex.: instalação de dois disjuntores bipolares de 32 A no quadro existente."></textarea>' +
      '<div class="linha" style="gap:8px"><div style="flex:1"><label>Prazo estimado</label><input data-prazo placeholder="ex.: 2 dias úteis"></div><div style="flex:1"><label>Data da visita</label><input data-data value="' + esc(hojeBr()) + '"></div></div>' +
      '<label>Observações (opcional)</label><input data-obs placeholder="ex.: o serviço exige desligar o circuito por aproximadamente 3 horas.">' +
      '<label style="margin-top:10px">Texto pronto (você pode ajustar antes de copiar)</label><textarea data-saida rows="9" style="font-family:inherit"></textarea>' +
      '<div class="linha" style="gap:10px;align-items:center;flex-wrap:wrap"><b data-cont class="peq"></b><label style="margin:0;display:flex;gap:6px;align-items:center" class="peq"><input type="checkbox" data-completo style="width:auto"> Versão completa (chamado, loja, endereço e assinatura)</label>' +
      '<label style="margin:0" class="peq">Limite do portal <input data-lim value="300" inputmode="numeric" style="width:70px"> caracteres</label></div>' +
      '<div class="acoes"><button class="prim" data-copiar>📋 Copiar texto</button><button data-limpar class="peq">Refazer a partir dos campos</button></div>',
      { titulo: "📝 Laudo para o portal" + (o.chamado ? " · chamado " + o.chamado : ""), larga: true, semRascunho: true });
    var el = j.el, editado = false;
    var ler = function () {
      var d = { chamado: o.chamado || o.protocolo || "", loja: o.cliente || "", endereco: o.endereco || "", data: $("[data-data]", el).value.trim(), local: $("[data-local]", el).value.trim(),
        problema: $("[data-problema]", el).value, outros: $("[data-outros]", el).value, prazo: $("[data-prazo]", el).value.trim(), obs: $("[data-obs]", el).value,
        tipo: $("[data-tipo]", el).value, bitola: $("[data-bitola]", el).value, completo: $("[data-completo]", el).checked };
      el.querySelectorAll("[data-q]").forEach(function (i) { d["q_" + i.dataset.q] = i.value; });
      return d;
    };
    var saida = $("[data-saida]", el);
    var contar = function () {
      var n = saida.value.length, lim = parseInt($("[data-lim]", el).value, 10) || 0, c = $("[data-cont]", el);
      if (!lim) { c.textContent = n + " caracteres"; c.style.color = ""; return; }
      c.textContent = n + " / " + lim + " caracteres" + (n > lim ? " — passou " + (n - lim) + ": encurte o problema ou tire itens" : " ✔");
      c.style.color = n > lim ? "var(--critico,#b91c1c)" : "var(--bom,#15803d)";
    };
    var refazer = function () { saida.value = montar(ler()); editado = false; contar(); };
    el.querySelectorAll("input,textarea,select").forEach(function (i) { if (i !== saida) i.addEventListener("input", function () { if (!editado) refazer(); }); });
    saida.addEventListener("input", function () { editado = true; contar(); });
    $("[data-lim]", el).addEventListener("input", contar);
    $("[data-limpar]", el).onclick = refazer;
    $("[data-copiar]", el).onclick = function () {
      var t = saida.value, lim = parseInt($("[data-lim]", el).value, 10) || 0;
      if (lim && t.length > lim) A.avisar("O texto tem " + t.length + " caracteres e o portal aceita " + lim + ". Encurte antes de colar.", "erro");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar("Texto copiado. Cole na Descrição do portal.", "ok"); }, function () { window.prompt("Copie o texto:", t); });
      else window.prompt("Copie o texto:", t);
    };
    refazer();
  }

  window.AGE_LAUDO = { abrir: abrir, montar: montar };
})();
