// Painel do dono — 📝 LAUDO PARA O PORTAL: monta o texto da "Descrição" (laudo técnico) que vai no portal do cliente (ex.: portal 360 do BH).
// Abre de dentro do serviço (botão "📝 Laudo para o portal"). Preenche o que foi constatado na visita e gera o texto pronto,
// com a redação revisada (sem erros de português), para copiar e colar. O texto pode ser ajustado à mão antes de copiar.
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
    { id: "pintura", nome: "Pintura", un: "m²" }
  ];
  var TIPOS = { mono: "monofásico (fase, neutro e terra)", bi: "bifásico (duas fases, neutro e terra)", tri: "trifásico (três fases, neutro e terra)" };

  function num(v) { return String(v == null ? "" : v).trim().replace(/\s+/g, ""); }
  // frase limpa: sem quebras no meio, primeira letra maiúscula e ponto final
  function frase(t) { t = String(t || "").replace(/\s*\n\s*/g, " ").trim(); if (!t) return ""; t = t.charAt(0).toUpperCase() + t.slice(1); return /[.!?]$/.test(t) ? t : t + "."; }
  function hojeBr() { return A.dataSimples(A.isoLocal(new Date())); }

  // texto final a partir do que foi preenchido
  function montar(d) {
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
    linhas.push("AGE Elétrica e Pintura — (31) 98858-9772");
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
      '<label style="margin-top:10px">Texto pronto (você pode ajustar antes de copiar)</label><textarea data-saida rows="12" style="font-family:inherit"></textarea>' +
      '<div class="acoes"><button class="prim" data-copiar>📋 Copiar texto</button><button data-limpar class="peq">Refazer a partir dos campos</button></div>',
      { titulo: "📝 Laudo para o portal" + (o.chamado ? " · chamado " + o.chamado : ""), larga: true, semRascunho: true });
    var el = j.el, editado = false;
    var ler = function () {
      var d = { chamado: o.chamado || o.protocolo || "", loja: o.cliente || "", endereco: o.endereco || "", data: $("[data-data]", el).value.trim(), local: $("[data-local]", el).value.trim(),
        problema: $("[data-problema]", el).value, outros: $("[data-outros]", el).value, prazo: $("[data-prazo]", el).value.trim(), obs: $("[data-obs]", el).value,
        tipo: $("[data-tipo]", el).value, bitola: $("[data-bitola]", el).value };
      el.querySelectorAll("[data-q]").forEach(function (i) { d["q_" + i.dataset.q] = i.value; });
      return d;
    };
    var saida = $("[data-saida]", el);
    var refazer = function () { saida.value = montar(ler()); editado = false; };
    el.querySelectorAll("input,textarea,select").forEach(function (i) { if (i !== saida) i.addEventListener("input", function () { if (!editado) refazer(); }); });
    saida.addEventListener("input", function () { editado = true; });
    $("[data-limpar]", el).onclick = refazer;
    $("[data-copiar]", el).onclick = function () {
      var t = saida.value;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar("Texto copiado. Cole na Descrição do portal.", "ok"); }, function () { window.prompt("Copie o texto:", t); });
      else window.prompt("Copie o texto:", t);
    };
    refazer();
  }

  window.AGE_LAUDO = { abrir: abrir, montar: montar };
})();
