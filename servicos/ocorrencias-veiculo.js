// Painel do dono — 🛠 OCORRÊNCIAS DO VEÍCULO: problema mecânico, batida ou outro, relatado pelo motorista no app dele
// (descrição, fotos do local/dano, GPS, "dá para continuar dirigindo?"). Tabela veiculo_ocorrencias (servicos/ocorrencias-veiculo.sql).
// Aparece na tela Hoje (enquanto houver ocorrência em aberto) e em 🚗 Veículos (lista completa, com fotos). O dono marca "✔ Resolvido".
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var lista = null, semTabela = false;
  var TIPO = { mecanico: "🔧 Problema mecânico", batida: "💥 Batida / colisão", outro: "⚠️ Outro" };
  var PODE = { sim: "pode continuar dirigindo", cuidado: "pode dirigir com cuidado", nao: "NÃO pode dirigir: carro parado" };

  function carregar(P, depois) {
    Promise.resolve(P.sb.from("veiculo_ocorrencias").select("*").order("criado_em", { ascending: false }).limit(200)).then(function (r) {
      if (r.error) { semTabela = true; lista = []; } else { semTabela = false; lista = r.data || []; }
    }).catch(function () { semTabela = true; lista = []; }).then(depois);
  }
  function placa(P, id) { var v = (P.S.veic || []).filter(function (x) { return x.id === id; })[0]; return v ? v.placa : "veículo"; }
  function abertas() { return (lista || []).filter(function (o) { return !o.resolvido; }); }
  function mapa(o) { return o.lat !== null && o.lat !== undefined ? ' · <a href="https://www.google.com/maps?q=' + o.lat + "," + o.lng + '" target="_blank" rel="noopener">📍 ver no mapa</a>' : " · sem GPS"; }

  function cartao(P, o) {
    return '<div class="cartao"' + (o.resolvido ? ' style="opacity:.75"' : ' style="border-left:4px solid var(--critico,#c62828)"') + '><div class="linha"><b>' + esc(TIPO[o.tipo] || "Ocorrência") + "</b> · " + esc(placa(P, o.veiculo_id)) +
      '<span class="dir peq mudo">' + A.data(o.criado_em) + " " + A.hora(o.criado_em) + "</span></div>" +
      '<div class="peq">👷 ' + esc(P.nomeFunc(o.funcionario_id)) + " · " + esc(PODE[o.pode_dirigir] || "") + (o.km !== null && o.km !== undefined ? " · " + A.numero(o.km, 0) + " km" : "") + mapa(o) + "</div>" +
      '<p style="white-space:pre-wrap;margin:6px 0">' + esc(o.descricao) + "</p>" +
      ((o.fotos || []).length ? '<div class="fotos">' + o.fotos.map(function (f, n) { return P.htmlFoto(f, "Foto " + (n + 1)); }).join("") + "</div>" : '<div class="peq mudo">Sem fotos.</div>') +
      '<div class="acoes">' + (o.resolvido ? '<span class="selo bom">✔ Resolvido ' + (o.resolvido_em ? A.data(o.resolvido_em) : "") + '</span><button class="peq" data-oc-reab="' + o.id + '">Reabrir</button>' :
        '<button class="peq bom" data-oc-ok="' + o.id + '">✔ Marcar como resolvido</button>') + (window.AGE_SEGURO ? '<button class="peq perigo" data-oc-seg="' + o.id + '">🛡 Acionar seguradora</button>' : "") + "</div></div>";
  }
  function ligar(el, P, refazer) {
    var acha = function (id) { return (lista || []).filter(function (x) { return x.id === id; })[0]; };
    function mudar(b, id, ok) {
      var o = acha(id); if (!o) return;
      if (ok && !A.confirmar("Marcar esta ocorrência como resolvida?")) return;
      A.ocupado(b, true, "Salvando...");
      P.q(P.sb.from("veiculo_ocorrencias").update({ resolvido: ok, resolvido_em: ok ? new Date().toISOString() : null }).eq("id", id).select().single()).then(function (n) {
        Object.assign(o, n); refazer();
      }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    }
    $$("[data-oc-ok]", el).forEach(function (b) { b.onclick = function () { mudar(b, b.dataset.ocOk, true); }; });
    $$("[data-oc-seg]", el).forEach(function (b) { b.onclick = function () { window.AGE_SEGURO.acionarDe(P, b.dataset.ocSeg); }; });
    $$("[data-oc-reab]", el).forEach(function (b) { b.onclick = function () { mudar(b, b.dataset.ocReab, false); }; });
  }

  // tela Hoje: só aparece se há ocorrência em aberto
  function aviso(el, P) {
    if (!el) return;
    var mostrar = function () {
      var ab = abertas();
      if (!ab.length) { el.innerHTML = ""; return; }
      el.innerHTML = '<div class="aviso erro" style="margin-bottom:12px;cursor:pointer" id="oc-av" role="button" tabindex="0">🛠 <b>' + ab.length + " ocorrência(s) de veículo em aberto</b>" +
        ab.slice(0, 3).map(function (o) { return "<div class=\"peq\">" + esc(TIPO[o.tipo] || "") + " · " + esc(placa(P, o.veiculo_id)) + " · " + esc(P.nomeFunc(o.funcionario_id)) + " · " + esc(PODE[o.pode_dirigir] || "") + "</div>"; }).join("") +
        ' <span class="peq">— toque para abrir</span></div>';
      $("#oc-av", el).onclick = function () { location.hash = "#veiculos"; };
    };
    if (lista === null) carregar(P, mostrar); else mostrar();
  }
  // tela Veículos: lista completa
  function secao(el, P) {
    if (!el) return;
    var desenhar = function () {
      if (semTabela) { el.innerHTML = '<div class="aviso peq">🛠 Para receber avisos de problema/batida dos motoristas, rode o arquivo <b>ocorrencias-veiculo.sql</b> no Supabase (projeto age-servicos).</div>'; return; }
      el.innerHTML = '<h3 style="margin:14px 0 6px">🛠 Ocorrências dos veículos (' + abertas().length + " em aberto)</h3>" +
        ((lista || []).length ? lista.map(function (o) { return cartao(P, o); }).join("") : '<div class="cartao vazio">Nenhum problema ou batida relatado.</div>');
      P.hidratarFotos(el); ligar(el, P, function () { desenhar(); });
    };
    carregar(P, desenhar);
  }
  // 🆘 contatos de emergência (quem o motorista liga pelo botão de ajuda); tabela emergencia_contatos (servicos/emergencia.sql)
  function contatos(el, P) {
    if (!el) return;
    var desenhar = function (lista, semSql) {
      if (semSql) { el.innerHTML = '<div class="aviso peq">🆘 Para cadastrar quem o motorista liga no botão de ajuda, rode o arquivo <b>servicos/emergencia.sql</b> no Supabase (SQL Editor).</div>'; return; }
      el.innerHTML = '<h3 style="margin:14px 0 6px">🆘 Contatos de emergência (botão de ajuda do motorista)</h3>' +
        '<div class="cartao">' + (lista.length ? lista.map(function (c) { return '<div class="linha" style="padding:4px 0"><b>' + esc(c.nome) + "</b> · " + esc(c.telefone) + ' <button class="peq perigo dir" data-em-del="' + esc(c.id) + '">Apagar</button></div>'; }).join("") : '<div class="peq mudo">Nenhum contato. Sem contatos, o botão mostra só 190/192/193 e o telefone da empresa.</div>') +
        '<div class="filtros" style="margin-top:8px"><input id="em-nome" placeholder="Nome (ex.: Antônio)" maxlength="60"><input id="em-tel" inputmode="tel" placeholder="Telefone com DDD" maxlength="20"><button id="em-add">+ Adicionar</button></div></div>';
      $("#em-add", el).onclick = function () {
        var nome = $("#em-nome", el).value.trim(), tel = $("#em-tel", el).value.replace(/[^\d+() -]/g, "").trim(), dig = tel.replace(/\D/g, "");
        if (!nome) { A.avisar("Escreva o nome.", "erro"); return; }
        if (dig.length < 10 || dig.length > 13) { A.avisar("Telefone inválido: escreva com DDD (ex.: 31 98888-7777).", "erro"); return; }
        Promise.resolve(P.sb.from("emergencia_contatos").insert({ nome: nome, telefone: tel, ordem: lista.length })).then(function (r) {
          if (r.error) { A.avisar(A.msgErro ? A.msgErro(r.error) : r.error.message, "erro"); return; }
          A.avisar("Contato salvo.", "ok"); carregarC();
        });
      };
      $$("[data-em-del]", el).forEach(function (b) {
        b.onclick = function () {
          if (!A.confirmar("Apagar este contato de emergência?")) return;
          Promise.resolve(P.sb.from("emergencia_contatos").delete().eq("id", b.dataset.emDel)).then(function () { carregarC(); });
        };
      });
    };
    function carregarC() {
      Promise.resolve(P.sb.from("emergencia_contatos").select("*").order("ordem").order("criado_em")).then(function (r) {
        if (r.error) desenhar([], true); else desenhar(r.data || [], false);
      }).catch(function () { desenhar([], true); });
    }
    carregarC();
  }
  window.AGE_OCVEIC = { aviso: aviso, secao: secao, contatos: contatos };
})();
