// Painel do dono — 🛠 AUDITORIA DO PONTO: o responsável confere e corrige chegadas e saídas quando necessário
// (esqueceu de bater, bateu fora de hora). Tudo fica registrado: quem mudou, quando, de que hora para qual e o motivo.
//  • Alterar a hora de uma chegada/saída/foto de serviço (a hora original fica guardada no histórico e na observação)
//  • Acrescentar uma chegada ou saída que faltou (lançada pelo responsável, sem foto)
//  • Apagar só os registros lançados pelo responsável (os que têm foto nunca são apagados)
// O histórico fica em app_config (chave auditoria_ponto): não precisa de SQL.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "auditoria_ponto";

  function hhmm(iso) { var d = new Date(iso), p = function (n) { return (n < 10 ? "0" : "") + n; }; return p(d.getHours()) + ":" + p(d.getMinutes()); }
  function manual(p) { return /^manual\//.test(String(p.foto || "")); }
  function quandoTxt() { var d = new Date(); return d.toLocaleDateString("pt-BR") + " " + hhmm(d); }

  function lerLog(P) {
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      return { existe: !!c, itens: c && c.valor && Array.isArray(c.valor.itens) ? c.valor.itens : [] };
    }, function () { return { existe: false, itens: [] }; });
  }
  function anotar(P, reg) {
    return lerLog(P).then(function (L) {
      L.itens.unshift(reg);
      if (L.itens.length > 2000) L.itens.length = 2000;
      var d = { valor: { itens: L.itens }, atualizado_em: new Date().toISOString() };
      return Promise.resolve(L.existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
        .then(function (r) { if (r && r.error) throw r.error; });
    });
  }

  // ---------- ajustar um dia de um funcionário ----------
  function ajustar(P, dia, fid, pontos, depois) {
    var ps = pontos.slice().sort(function (a, b) { return new Date(a.criado_em) - new Date(b.criado_em); });
    var nome = P.nomeFunc(fid);
    var linhas = ps.map(function (p) {
      return '<tr><td><b>' + esc(A.TIPO_PONTO[p.tipo] || p.tipo) + "</b></td><td>" + (manual(p) ? '<span class="selo atencao">✍ lançado pelo responsável</span>' : "📷 com foto") +
        (p.observacao ? '<div class="peq mudo">' + esc(String(p.observacao).slice(0, 160)) + "</div>" : "") + '</td><td><input type="time" data-ad-h="' + esc(p.id) + '" value="' + hhmm(p.criado_em) + '" style="width:110px"></td>' +
        '<td style="white-space:nowrap"><button class="peq prim" data-ad-s="' + esc(p.id) + '">Salvar hora</button>' + (manual(p) ? ' <button class="peq perigo" data-ad-x="' + esc(p.id) + '">Apagar</button>' : "") + "</td></tr>";
    }).join("");
    var j = A.janela('<p class="peq mudo" style="margin-top:0"><b>' + esc(nome) + "</b> · " + esc(A.dataSimples(dia)) + '. Toda mudança fica registrada no histórico (quem, quando, de que hora para qual, e o motivo).</p>' +
      '<label for="ad-mot">Motivo do ajuste (obrigatório)</label><input id="ad-mot" maxlength="200" placeholder="Ex.: esqueceu de bater a saída; chegou mais cedo; celular sem sinal">' +
      '<div class="tabela-caixa" style="margin-top:8px"><table><thead><tr><th>Registro</th><th>Origem</th><th>Hora</th><th></th></tr></thead><tbody>' + (linhas || '<tr><td colspan="4" class="mudo">Sem registros neste dia.</td></tr>') + "</tbody></table></div>" +
      '<h4 style="margin:14px 0 4px">➕ Acrescentar um registro que faltou</h4><div class="linha" style="gap:8px;flex-wrap:wrap"><select id="ad-tipo"><option value="chegada">Chegada</option><option value="saida">Saída</option></select><input type="time" id="ad-nova"><button class="prim" id="ad-add">Lançar</button></div>' +
      '<div id="ad-erro"></div><div class="acoes"><button id="ad-hist">📋 Ver histórico de ajustes</button></div>', { titulo: "🛠 Ajustar ponto", larga: true, semRascunho: true }), el = j.el;
    var erro = function (t) { $("#ad-erro", el).innerHTML = t ? '<div class="aviso erro">' + esc(t) + "</div>" : ""; };
    var motivo = function () { var m = $("#ad-mot", el).value.trim(); if (!m) { erro("Escreva o motivo do ajuste."); $("#ad-mot", el).focus(); return ""; } erro(""); return m; };
    var quando = function (hora) { var q = new Date(dia + "T" + hora + ":00"); return isNaN(q) ? null : q; };
    var fim = function (ok) { j.fechar(); if (depois) depois(); if (ok) A.avisar(ok, "ok"); };
    // ordem lógica: chegada antes da saída
    var ordemOk = function (lista) {
      var ch = lista.filter(function (p) { return p.tipo === "chegada"; }).map(function (p) { return +new Date(p.criado_em); }), sa = lista.filter(function (p) { return p.tipo === "saida"; }).map(function (p) { return +new Date(p.criado_em); });
      return !ch.length || !sa.length || Math.min.apply(null, ch) < Math.max.apply(null, sa);
    };
    $$("[data-ad-s]", el).forEach(function (b) {
      b.onclick = function () {
        var p = ps.filter(function (x) { return x.id === b.dataset.adS; })[0], hora = $('[data-ad-h="' + p.id + '"]', el).value, m = motivo(); if (!m) return;
        var q = quando(hora); if (!q) { erro("Informe a hora."); return; }
        if (q > new Date()) { erro("A hora não pode estar no futuro."); return; }
        if (hhmm(p.criado_em) === hora) { erro("A hora não mudou."); return; }
        if (!ordemOk(ps.map(function (x) { return x.id === p.id ? { tipo: x.tipo, criado_em: q.toISOString() } : x; }))) { erro("A saída precisa ser depois da chegada."); return; }
        var antes = hhmm(p.criado_em), obs = ((p.observacao ? p.observacao + "\n" : "") + "[Ajustado em " + quandoTxt() + ": de " + antes + " para " + hora + ". Motivo: " + m + "]").slice(0, 900);
        A.ocupado(b, true, "...");
        P.q(P.sb.from("pontos").update({ criado_em: q.toISOString(), observacao: obs }).eq("id", p.id).select().single())
          .then(function () { return anotar(P, { em: new Date().toISOString(), func: fid, nome: nome, dia: dia, acao: "alterou", tipo: p.tipo, de: antes, para: hora, motivo: m, ponto: p.id }); })
          .then(function () { fim("Hora ajustada"); }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
      };
    });
    $$("[data-ad-x]", el).forEach(function (b) {
      b.onclick = function () {
        var p = ps.filter(function (x) { return x.id === b.dataset.adX; })[0], m = motivo(); if (!m) return;
        if (!A.confirmar("Apagar este registro lançado pelo responsável?")) return;
        A.ocupado(b, true, "...");
        P.q(P.sb.from("pontos").delete().eq("id", p.id).select())
          .then(function () { return anotar(P, { em: new Date().toISOString(), func: fid, nome: nome, dia: dia, acao: "apagou", tipo: p.tipo, de: hhmm(p.criado_em), para: "", motivo: m, ponto: p.id }); })
          .then(function () { fim("Registro apagado"); }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
      };
    });
    $("#ad-add", el).onclick = function () {
      var b = this, tipo = $("#ad-tipo", el).value, hora = $("#ad-nova", el).value, m = motivo(); if (!m) return;
      var q = hora ? quando(hora) : null; if (!q) { erro("Informe a hora do registro."); return; }
      if (q > new Date()) { erro("A hora não pode estar no futuro."); return; }
      if (!ordemOk(ps.concat([{ tipo: tipo, criado_em: q.toISOString() }]))) { erro("A saída precisa ser depois da chegada."); return; }
      A.ocupado(b, true, "...");
      P.q(P.sb.from("pontos").insert({ funcionario_id: fid, tipo: tipo, foto: "manual/" + A.uuid(), criado_em: q.toISOString(), observacao: "[Lançado pelo responsável em " + quandoTxt() + ". Motivo: " + m + "]" }).select().single())
        .then(function (n) { return anotar(P, { em: new Date().toISOString(), func: fid, nome: nome, dia: dia, acao: "lançou", tipo: tipo, de: "", para: hora, motivo: m, ponto: n && n.id }); })
        .then(function () { fim("Registro lançado"); }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    };
    $("#ad-hist", el).onclick = function () { historico(P, fid); };
  }

  // ---------- histórico de ajustes ----------
  function historico(P, fid) {
    lerLog(P).then(function (L) {
      var ls = L.itens.filter(function (x) { return !fid || x.func === fid; });
      A.janela((ls.length ? '<div class="tabela-caixa"><table><thead><tr><th>Quando</th><th>Funcionário</th><th>Dia</th><th>O que foi feito</th><th>Motivo</th></tr></thead><tbody>' + ls.slice(0, 300).map(function (x) {
        var o = x.acao === "alterou" ? "Alterou " + (A.TIPO_PONTO[x.tipo] || x.tipo).toLowerCase() + ": " + esc(x.de) + " → " + esc(x.para) : x.acao === "apagou" ? "Apagou " + (A.TIPO_PONTO[x.tipo] || x.tipo).toLowerCase() + " (" + esc(x.de) + ")" : "Lançou " + (A.TIPO_PONTO[x.tipo] || x.tipo).toLowerCase() + " às " + esc(x.para);
        return "<tr><td>" + esc(A.dataHora(x.em)) + "</td><td>" + esc(x.nome || "") + "</td><td>" + esc(A.dataSimples(x.dia)) + "</td><td>" + o + "</td><td>" + esc(x.motivo || "") + "</td></tr>";
      }).join("") + "</tbody></table></div>" : '<div class="vazio">Nenhum ajuste feito ainda.</div>'), { titulo: "📋 Histórico de ajustes do ponto", larga: true });
    });
  }

  window.AGE_PONTOAUD = { ajustar: ajustar, historico: historico, anotar: anotar };
})();
