// 🏆 Pontuação dos chamados do BH: índice 0–100 por chamado finalizado, por loja e por funcionário. Só lê (sem SQL novo).
// O índice é CALCULADO pelo app (não é a "pontuação" oficial do portal do BH, que o PDF não traz). Pesos:
//   nota da loja (1–5, só vem na tela Detalhes colada) 50% · prazo abertura→encerramento 30% · sem reprovação/reclamação/retorno 20%.
// Parte que faltar (ex.: sem nota) sai da conta e os pesos restantes são refeitos para somar 100%.
// Quem fez o serviço = funcionário do serviço no app (o PDF do portal não diz quem da AGE foi); dá para escolher na própria tela.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, periodo = "tudo", aberta = "", fora = [];

  function r1(n) { return Math.round(n * 10) / 10; }
  function iso2d(iso) { var a = String(iso || "").split("-"); return a.length === 3 ? new Date(+a[0], +a[1] - 1, +a[2]) : null; }
  function cor(n) { return n >= 85 ? "#00ffa3" : n >= 70 ? "#22d3ee" : n >= 55 ? "#fbbf24" : "#ff4d6d"; }
  function rotulo(n) { return n >= 85 ? "EXCELENTE" : n >= 70 ? "BOM" : n >= 55 ? "ATENÇÃO" : "CRÍTICO"; }
  function ehFin(o) { var p = o && o.portal; return !!(o && o.chamado && p && /finaliz/i.test((p.status || "") + " " + (p.osSit || ""))); }
  function pontosPrazo(d) { return d <= 10 ? 100 : d <= 20 ? 85 : d <= 30 ? 70 : d <= 45 ? 55 : d <= 60 ? 40 : 25; }

  // índice de um chamado finalizado
  function pontuar(o, svs) {
    var p = o.portal || {}, partes = [], dias = null;
    if (p.avaliacao && p.avaliacao.nota !== null && p.avaliacao.nota !== undefined) partes.push({ k: "nota", v: Math.max(0, Math.min(5, Number(p.avaliacao.nota))) / 5 * 100, w: 50 });
    // abertura/encerramento: do portal; se o chamado foi registrado por lista (sem esses campos), usa a abertura da obra e a conclusão do serviço
    var cs = svs.filter(function (x) { return x.status === "concluido" && x.concluido_em; }).map(function (x) { return String(x.concluido_em).slice(0, 10); }).sort().pop();
    var a = iso2d(p.aberto_em || o.chamado_aberto), f = iso2d(p.finalizado_em || cs);
    if (a && f && f >= a) { dias = Math.round((f - a) / 86400000); partes.push({ k: "prazo", v: pontosPrazo(dias), w: 30 }); }
    var retorno = svs.some(function (s) { return /^🔁 RETORNO/.test(String(s.descricao || "")); });
    partes.push({ k: "qual", v: p.reprovado || p.reclamacao ? 0 : retorno ? 40 : 100, w: 20 });
    var W = partes.reduce(function (t, x) { return t + x.w; }, 0), total = partes.reduce(function (t, x) { return t + x.v * x.w; }, 0) / W;
    var por = {}; partes.forEach(function (x) { por[x.k] = x.v; });
    return { total: r1(total), por: por, dias: dias, nota: p.avaliacao && p.avaliacao.nota !== undefined ? p.avaliacao.nota : null };
  }

  function coletar() {
    var S = P.S, lim = null;
    if (periodo !== "tudo") { lim = new Date(); lim.setDate(lim.getDate() - Number(periodo)); }
    var lista = []; fora = [];
    S.obras.forEach(function (o) {
      if (!ehFin(o)) return;
      if (/reprov|cancel/i.test(o.portal.osSit || "")) { fora.push(o); return; }   // OS reprovada/cancelada: a AGE não executou/recebeu, fica fora da conta
      var svs = S.serv.filter(function (s) { return s.obra_id === o.id && s.status !== "cancelado"; });
      var dt = iso2d(o.portal.finalizado_em) || iso2d(o.portal.aberto_em) || iso2d(o.chamado_aberto);
      if (lim && dt && dt < lim) return;
      var com = svs.filter(function (s) { return s.funcionario_id; })[0], sv = com || svs[0] || null;
      var pt = pontuar(o, svs);
      lista.push({ o: o, sv: sv, func: com ? com.funcionario_id : "", pt: pt, valor: Number(o.portal.valor) || Number(o.portal.totalOS) || 0, quando: o.portal.finalizado_em || "" });
    });
    return lista;
  }
  function media(l) { return l.length ? r1(l.reduce(function (t, x) { return t + x.pt.total; }, 0) / l.length) : 0; }

  function anel(n, tam, esp, id) {
    var r = (tam - esp) / 2 - 2, C = 2 * Math.PI * r, c = cor(n);
    return '<svg class="sc-anel" width="' + tam + '" height="' + tam + '" viewBox="0 0 ' + tam + " " + tam + '"><defs><linearGradient id="g' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c + '"/><stop offset="1" stop-color="#a855f7"/></linearGradient></defs>' +
      '<circle cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke="rgba(148,163,184,.18)" stroke-width="' + esp + '"/>' +
      '<circle class="sc-arco" data-off="' + (C * (1 - n / 100)).toFixed(1) + '" cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke="url(#g' + id + ')" stroke-width="' + esp + '" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '" transform="rotate(-90 ' + tam / 2 + " " + tam / 2 + ')" style="filter:drop-shadow(0 0 6px ' + c + ')"/>' +
      '<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" fill="#fff" font-weight="800" font-size="' + Math.round(tam * 0.27) + '" style="filter:drop-shadow(0 0 6px ' + c + ')">' + Math.round(n) + "</text></svg>";
  }
  function barra(n) { return '<div class="sc-trilho"><div class="sc-barra" data-w="' + n + '" style="background:linear-gradient(90deg,' + cor(n) + ',#a855f7);box-shadow:0 0 10px ' + cor(n) + '"></div></div>'; }

  var CSS = '<style>.sc{background:radial-gradient(1200px 500px at 10% -10%,#1b1f4b 0,#070b1a 60%);color:#e2e8f0;border-radius:14px;padding:14px;border:1px solid #1e293b;background-color:#070b1a}' +
    '.sc h2,.sc h3{color:#fff;margin:0 0 8px;letter-spacing:.04em}.sc .mudo{color:#94a3b8}.sc .neon{color:#22d3ee;text-shadow:0 0 8px #22d3ee}' +
    '.sc-hero{display:flex;flex-wrap:wrap;gap:18px;align-items:center;justify-content:center;padding:6px 0 14px}.sc-kpis{display:grid;grid-template-columns:repeat(2,minmax(120px,1fr));gap:8px;flex:1;min-width:230px}' +
    '.sc-kpi{background:rgba(15,23,42,.8);border:1px solid #243049;border-radius:10px;padding:8px 10px}.sc-kpi b{display:block;font-size:20px;color:#fff}.sc-kpi span{font-size:12px;color:#94a3b8}' +
    '.sc-anel .sc-arco{transition:stroke-dashoffset 1.3s cubic-bezier(.2,.8,.2,1)}.sc-trilho{height:9px;background:rgba(148,163,184,.15);border-radius:99px;overflow:hidden}.sc-barra{height:100%;width:0;border-radius:99px;transition:width 1.1s cubic-bezier(.2,.8,.2,1)}' +
    '.sc-loja{background:rgba(15,23,42,.75);border:1px solid #243049;border-radius:12px;padding:10px;margin:8px 0}.sc-loja summary{cursor:pointer;list-style:none}.sc-loja summary::-webkit-details-marker{display:none}' +
    '.sc-lin{display:flex;align-items:center;gap:10px}.sc-pos{width:26px;height:26px;border-radius:50%;background:#111a33;border:1px solid #334155;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex:none}' +
    '.sc-n{font-weight:800;font-size:18px;min-width:44px;text-align:right}.sc-chip{display:inline-block;border:1px solid #334155;border-radius:99px;padding:1px 8px;margin:2px 3px 0 0;font-size:12px;background:#0b1226}' +
    '.sc-eq{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}.sc-card{background:rgba(15,23,42,.75);border:1px solid #243049;border-radius:12px;padding:10px;display:flex;gap:10px;align-items:center}' +
    '.sc-ch{border-top:1px dashed #243049;margin-top:8px;padding-top:6px;font-size:13px}.sc-ch select{background:#0b1226;color:#e2e8f0;border:1px solid #334155;border-radius:6px;padding:2px 4px;max-width:100%}' +
    '.sc-sel{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}.sc-sel button{background:#0b1226;color:#cbd5e1;border:1px solid #334155;border-radius:99px;padding:4px 12px;cursor:pointer}.sc-sel button.on{border-color:#22d3ee;color:#22d3ee;box-shadow:0 0 10px rgba(34,211,238,.4)}</style>';

  function ver(c, ctx) {
    P = ctx;
    var todos = coletar(), lojas = {}, equipe = {}, i = 0;
    todos.forEach(function (x) {
      var cm = /(\d{2,4})\b/.exec(String(x.o.cliente || "")), k = cm ? "L" + parseInt(cm[1], 10) : String(x.o.cliente || "—"); (lojas[k] = lojas[k] || { nome: String(x.o.cliente || "—").replace(/\s+(SALAO DE VENDAS|AÇOUGUE|DEPÓSITO|FRIOS|PADARIA|CPD\.*|ESTACIONAMENTO)\s*$/i, ""), l: [] }).l.push(x);
      var f = x.func || "-"; (equipe[f] = equipe[f] || { id: f, l: [] }).l.push(x);
    });
    var L = Object.keys(lojas).map(function (k) { var g = lojas[k]; g.m = media(g.l); g.valor = g.l.reduce(function (t, x) { return t + x.valor; }, 0); return g; }).sort(function (a, b) { return b.m - a.m || b.l.length - a.l.length; });
    var E = Object.keys(equipe).map(function (k) { var g = equipe[k]; g.m = media(g.l); g.valor = g.l.reduce(function (t, x) { return t + x.valor; }, 0); return g; }).sort(function (a, b) { return (a.id === "-") - (b.id === "-") || b.m - a.m; });
    var geral = media(todos), valor = todos.reduce(function (t, x) { return t + x.valor; }, 0);
    var notas = todos.filter(function (x) { return x.pt.nota !== null && x.pt.nota !== undefined; }), prazos = todos.filter(function (x) { return x.pt.dias !== null; });
    var semProb = todos.filter(function (x) { return x.pt.por.qual === 100; }).length;
    function chip(x) { return '<span class="sc-chip" style="border-color:' + cor(x.m) + '">' + esc(x.id === "-" ? "sem funcionário" : P.nomeFunc(x.id)) + " · <b>" + Math.round(x.m) + "</b> (" + x.l.length + ")</span>"; }
    function porLojaFunc(g) { var m = {}; g.l.forEach(function (x) { (m[x.func || "-"] = m[x.func || "-"] || { id: x.func || "-", l: [] }).l.push(x); }); return Object.keys(m).map(function (k) { m[k].m = media(m[k].l); return m[k]; }); }
    function opcoes(sel) { return '<option value="">— escolher quem fez —</option>' + P.S.func.filter(function (f) { return f.ativo !== false; }).map(function (f) { return '<option value="' + esc(f.id) + '"' + (sel === f.id ? " selected" : "") + ">" + esc(P.nomeFunc(f.id)) + "</option>"; }).join(""); }
    function linhaCh(x) {
      var p = x.o.portal, pt = x.pt;
      return '<div class="sc-ch"><b>Chamado ' + esc(x.o.chamado) + '</b> · <span style="color:' + cor(pt.total) + '"><b>' + Math.round(pt.total) + "</b> pts</span> · " + esc(A.dinheiro(x.valor)) +
        (pt.dias !== null ? " · " + pt.dias + " dia(s) até encerrar" : "") + (pt.nota !== null ? " · ⭐ nota " + esc(pt.nota) : " · sem nota da loja") +
        (p.avaliacao && p.avaliacao.por ? " · avaliou: " + esc(p.avaliacao.por) : "") + "<br>" +
        (x.sv ? '👷 <select data-sc-func="' + esc(x.sv.id) + '">' + opcoes(x.func) + "</select>" : '<span class="mudo">sem serviço no app para ligar a um funcionário</span>') + "</div>";
    }
    c.innerHTML = CSS + '<div class="linha"><h2 style="margin:0">🏆 Pontuação dos chamados</h2><span class="dir mudo peq">só chamados finalizados</span></div>' +
      '<div class="sc-sel" id="sc-per">' + [["tudo", "Tudo"], ["365", "12 meses"], ["90", "90 dias"], ["30", "30 dias"]].map(function (x) { return '<button data-per="' + x[0] + '" class="' + (periodo === x[0] ? "on" : "") + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      (!todos.length ? '<div class="aviso">Nenhum chamado finalizado no período. Envie os PDFs em <b>📥 Ler arquivo</b>: os finalizados entram no histórico e aparecem aqui.</div>' :
      '<div class="sc">' + (todos.filter(function (x) { return x.sv && !x.func; }).length ? '<div class="sc-ch" style="margin:0 0 10px">👷 <b>' + todos.filter(function (x) { return x.sv && !x.func; }).length + ' chamado(s) sem funcionário.</b> Quem fez todos? <select id="sc-todos">' + opcoes("") + '</select> <button id="sc-todos-ok" class="btn peq">Atribuir a todos</button></div>' : '') + '<div class="sc-hero"><div style="text-align:center">' + anel(geral, 190, 14, "geral") + '<div style="margin-top:4px;font-weight:800;letter-spacing:.2em;color:' + cor(geral) + '">' + rotulo(geral) + '</div><div class="peq mudo">ÍNDICE GERAL AGE</div></div>' +
      '<div class="sc-kpis"><div class="sc-kpi"><b>' + todos.length + '</b><span>chamados finalizados</span></div><div class="sc-kpi"><b>' + esc(A.dinheiro(valor)) + '</b><span>valor das ordens</span></div>' +
      '<div class="sc-kpi"><b>' + L.length + '</b><span>lojas atendidas</span></div><div class="sc-kpi"><b>' + (notas.length ? r1(notas.reduce(function (t, x) { return t + Number(x.pt.nota); }, 0) / notas.length) + " ⭐" : "—") + '</b><span>nota média (' + notas.length + ' com nota)</span></div>' +
      '<div class="sc-kpi"><b>' + (prazos.length ? Math.round(prazos.reduce(function (t, x) { return t + x.pt.dias; }, 0) / prazos.length) + " dias" : "—") + '</b><span>prazo médio até encerrar</span></div><div class="sc-kpi"><b>' + Math.round(semProb / todos.length * 100) + '%</b><span>sem reprovação/reclamação</span></div></div></div>' +
      '<h3>🏬 Pontuação por loja</h3>' + L.map(function (g) {
        return '<details class="sc-loja"' + (aberta === g.nome ? " open" : "") + ' data-loja="' + esc(g.nome) + '"><summary><div class="sc-lin"><span class="sc-pos">' + (++i) + '</span><div style="flex:1;min-width:0"><div style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(g.nome) + "</div>" + barra(g.m) +
          '<div class="peq mudo" style="margin-top:3px">' + g.l.length + " chamado" + (g.l.length > 1 ? "s" : "") + " · " + esc(A.dinheiro(g.valor)) + "</div></div>" + '<div class="sc-n" style="color:' + cor(g.m) + ";text-shadow:0 0 8px " + cor(g.m) + '">' + Math.round(g.m) + "</div></div>" +
          '<div style="margin-top:4px">' + porLojaFunc(g).map(chip).join("") + "</div></summary>" + g.l.sort(function (a, b) { return String(b.quando).localeCompare(String(a.quando)); }).map(linhaCh).join("") + "</details>";
      }).join("") +
      '<h3 style="margin-top:14px">👷 Pontuação por funcionário</h3><div class="sc-eq">' + E.map(function (g) {
        return '<div class="sc-card">' + anel(g.m, 74, 7, "f" + g.id) + '<div><div style="font-weight:700">' + esc(g.id === "-" ? "Sem funcionário" : P.nomeFunc(g.id)) + '</div><div class="peq mudo">' + g.l.length + " chamado" + (g.l.length > 1 ? "s" : "") + " · " + esc(A.dinheiro(g.valor)) + "</div>" +
          '<div class="peq" style="color:' + cor(g.m) + '">' + rotulo(g.m) + "</div>" + (g.id === "-" ? '<div class="peq mudo">abra uma loja e escolha quem fez</div>' : "") + "</div></div>";
      }).join("") + "</div>" +
      (fora.length ? '<div class="peq mudo" style="margin-top:10px">⚠️ Fora da pontuação (OS reprovada ou cancelada no portal, sem execução paga): ' + fora.map(function (o) { return esc(o.chamado) + " (OS " + esc(o.portal.os || "") + " " + esc(o.portal.osSit) + ")"; }).join(", ") + ".</div>" : "") +
      '<details style="margin-top:14px"><summary class="peq" style="cursor:pointer;color:#94a3b8">Como o índice é calculado</summary><div class="peq mudo" style="margin-top:6px">Cada chamado vale de 0 a 100: <b>nota da loja</b> (1–5, 50%; só existe quando a tela Detalhes do portal é colada, o PDF traz só quem avaliou), <b>prazo</b> da abertura ao encerramento (30%: até 10 dias = 100; 20 = 85; 30 = 70; 45 = 55; 60 = 40; mais = 25) e <b>sem reprovação, reclamação ou retorno</b> (20%). O que não existe sai da conta e os pesos restantes são refeitos. A loja e o funcionário recebem a média dos seus chamados. É um índice interno do app, não a pontuação oficial do portal do BH. O prazo inclui o tempo de aprovação e avaliação da própria loja.</div></details></div>');
    // animação e ações
    setTimeout(function () { $$(".sc-arco", c).forEach(function (a) { a.setAttribute("stroke-dashoffset", a.dataset.off); }); $$(".sc-barra", c).forEach(function (b) { b.style.width = b.dataset.w + "%"; }); }, 60);
    $$("#sc-per button", c).forEach(function (b) { b.onclick = function () { periodo = b.dataset.per; ver(c, P); }; });
    $$("details.sc-loja", c).forEach(function (d) { d.addEventListener("toggle", function () { if (d.open) aberta = d.dataset.loja; else if (aberta === d.dataset.loja) aberta = ""; }); });
    var bt = $("#sc-todos-ok", c);
    if (bt) bt.onclick = function () {
      var fid = $("#sc-todos", c).value; if (!fid) return A.avisar("Escolha quem fez.");
      var ids = coletar().filter(function (x) { return x.sv && !x.func; }).map(function (x) { return x.sv.id; });
      if (!ids.length) return;
      (function (ok) {
        if (!ok) return;
        P.q(P.sb.from("servicos").update({ funcionario_id: fid }).in("id", ids).select()).then(function (rs) { (rs || []).forEach(function (n) { P.trocar(P.S.serv, n); }); A.avisar(ids.length + " chamados atualizados."); ver(c, P); }).catch(P.falhou);
      })(A.confirmar("Registrar " + P.nomeFunc(fid) + " como quem fez os " + ids.length + " chamados que estão sem funcionário?"));
    };
    $$("[data-sc-func]", c).forEach(function (s) {
      s.onchange = function () {
        if (!s.value) return;
        P.q(P.sb.from("servicos").update({ funcionario_id: s.value }).eq("id", s.dataset.scFunc).select().single()).then(function (n) { P.trocar(P.S.serv, n); A.avisar("Funcionário registrado neste serviço."); ver(c, P); }).catch(P.falhou);
      };
    });
  }
  window.AGE_SCORE = { ver: ver, _pontuar: pontuar, _ehFin: ehFin };
})();
