// Painel do dono — 🔧 MANUTENÇÃO DO CARRO (troca de óleo, filtros…) + ⛽ alerta de combustível, tudo automático a partir do app do funcionário.
// O KM atual e o nível de combustível vêm dos registros que o motorista faz no app (km_registros). O dono lança a etiqueta de troca
// (como a do carro: item + KM da próxima troca) e o painel avisa na tela Hoje quando faltam ≤ 1.000 km, quando passou, e quando o carro está na reserva/1/4.
// Sem SQL novo: app_config chave "manutencao_veiculos" = { itens: { <veiculo_id>: [{id, nome, ult_km, ult_data, prox_km, intervalo}] } }.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "manutencao_veiculos", LOCAL = "age_manut_veic", AVISO_KM = 1000;
  var cfg = null, existe = false, info = {}, carregouInfo = false;
  // itens da etiqueta + intervalo usual (editável; a etiqueta do carro mostra: óleo e filtro de óleo +5.000 km, filtro de combustível +10.000 km)
  var PADRAO = [["Óleo do cárter", 5000], ["Filtro de óleo", 5000], ["Filtro de combustível", 10000], ["Filtro de ar", 10000], ["Óleo de câmbio", 40000], ["Óleo hidráulico", 40000],
    ["Fluido de freio", 20000], ["Correia dentada", 60000], ["Alinhamento", 10000], ["Balanceamento", 10000], ["Escapamento", 0]];

  function num(v) { if (v && typeof v === "object" && "value" in v) v = v.value; var n = Number(String(v == null ? "" : v).replace(/\D/g, "")); return isFinite(n) ? n : 0; }
  function nk(n) { return A.numero(n, 0); }
  function dataBr(i) { return i ? A.data(i) : ""; }
  function carregar(P, depois) {
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0]; existe = !!c;
      cfg = c && c.valor && typeof c.valor === "object" ? c.valor : null;
    }).catch(function () { cfg = null; }).then(function () {
      if (!cfg) { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { cfg = null; } }
      cfg = cfg || {}; cfg.itens = cfg.itens || {};
      var vs = (P.S.veic || []).filter(function (v) { return v.ativo; });
      return Promise.all(vs.map(function (v) {
        return Promise.resolve(P.sb.from("km_registros").select("*").eq("veiculo_id", v.id).order("criado_em", { ascending: false }).limit(6)).then(function (r) {
          var ls = r.error ? [] : (r.data || []);
          if (!ls.length) { delete info[v.id]; return; }
          info[v.id] = { km: Number(ls[0].km) || 0, maior: Math.max.apply(null, ls.map(function (k) { return Number(k.km) || 0; })), comb: ls[0].combustivel || "", quando: ls[0].criado_em, func: ls[0].funcionario_id, luzes: Array.isArray(ls[0].luzes) ? ls[0].luzes : [] };
        }).catch(function () { /* sem KM */ });
      }));
    }).then(function () { carregouInfo = true; depois(); });
  }
  function gravar(P) {
    try { localStorage.setItem(LOCAL, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: cfg, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existe = true; });
  }
  function status(it, km) {
    if (!(it.prox_km > 0)) return { c: "mudo", t: "sem próxima troca definida", o: 9 };
    if (!(km > 0)) return { c: "mudo", t: "próxima em " + nk(it.prox_km) + " km (sem KM do carro ainda)", o: 8 };
    var resta = it.prox_km - km;
    if (resta <= 0) return { c: "critico", t: "⚠️ VENCIDA há " + nk(-resta) + " km (era " + nk(it.prox_km) + " km)", o: 0 };
    if (resta <= AVISO_KM) return { c: "atencao", t: "faltam " + nk(resta) + " km (" + nk(it.prox_km) + " km)", o: 1 };
    return { c: "bom", t: "ok · faltam " + nk(resta) + " km (" + nk(it.prox_km) + " km)", o: 5 };
  }
  function combTxt(c) { return { reserva: "reserva", "1/4": "1/4", "1/2": "1/2", "3/4": "3/4", cheio: "cheio" }[c] || ""; }
  function combAlerta(i) {
    if (!i || !i.comb || !i.quando) return null;
    if (Date.now() - new Date(i.quando).getTime() > 3 * 864e5) return null;   // registro velho demais para valer como alerta
    return i.comb === "reserva" ? { c: "critico", t: "⛽ na RESERVA — 🚨 URGENTE: abastecer" } : i.comb === "1/4" ? { c: "atencao", t: "⛽ com 1/4 de tanque — abastecer em breve" } : null;
  }
  // 🚦 luzes de alerta marcadas pelo motorista no último registro (≤ 3 dias): grave = vermelho
  function luzAlerta(i) {
    if (!i || !i.quando || !window.AGE_LUZES || !(i.luzes || []).length) return null;
    if (Date.now() - new Date(i.quando).getTime() > 3 * 864e5) return null;
    var g = window.AGE_LUZES.temGrave(i.luzes);
    return { c: g ? "critico" : "atencao", t: "🚦 " + (g ? "🚨 LUZ GRAVE no painel: " : "luz no painel: ") + window.AGE_LUZES.txt(i.luzes) };
  }
  function itensDe(vid) { return cfg.itens[vid] || (cfg.itens[vid] = []); }

  // ---------- tela em 🚗 Veículos ----------
  function secao(el, P) {
    if (!el) return;
    var mostrar = function () {
      var vs = (P.S.veic || []).filter(function (v) { return v.ativo; });
      if (!vs.length) { el.innerHTML = ""; return; }
      el.innerHTML = '<div class="cab-secao" style="margin-top:14px"><h3 style="margin:0">🔧 Manutenção do carro</h3><span><button class="prim peq" id="mv-etiq">🏷 Lançar etiqueta de troca</button></span></div>' +
        '<p class="peq mudo" style="margin:2px 0 8px">O KM e o combustível vêm sozinhos do app do funcionário. O painel avisa na tela Hoje quando faltar ' + nk(AVISO_KM) + ' km ou passar do KM da troca.</p>' +
        vs.map(function (v) {
          var i = info[v.id], its = itensDe(v.id).slice().sort(function (a, b) { return status(a, i && i.km).o - status(b, i && i.km).o; }), ca = combAlerta(i);
          return '<div class="cartao" style="margin:8px 0"><div class="linha" style="justify-content:space-between;gap:8px"><b>' + esc(v.placa) + (v.modelo ? " · " + esc(v.modelo) : "") + "</b>" +
            '<span class="peq">' + (i ? "KM atual <b>" + nk(i.km) + "</b> · ⛽ " + esc(combTxt(i.comb) || "—") + ' <span class="mudo">(' + esc(A.dataHora(i.quando)) + ")</span>" : "sem registro de KM") + "</span></div>" +
            (i && i.maior > i.km ? '<div class="aviso erro peq" style="margin:4px 0">⚠️ Há um registro recente com KM maior (<b>' + nk(i.maior) + "</b>) que o último (" + nk(i.km) + "). Algum KM foi digitado errado: confira em 🚗 Veículos. O alerta usa o último registro.</div>" : "") +
            (ca ? '<div class="aviso ' + (ca.c === "critico" ? "erro" : "") + '" style="margin:6px 0">' + esc(ca.t) + "</div>" : "") +
            (luzAlerta(i) ? '<div class="aviso ' + (luzAlerta(i).c === "critico" ? "erro" : "") + '" style="margin:6px 0">' + esc(luzAlerta(i).t) + ' <span class="mudo">(' + esc(A.dataHora(i.quando)) + ")</span></div>" : "") +
            (its.length ? its.map(function (it) {
              var s = status(it, i && i.km);
              return '<div class="linha" style="justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid var(--borda,#e5e7eb)"><div><b>' + esc(it.nome) + '</b><div class="peq mudo">última troca ' +
                (it.ult_km ? nk(it.ult_km) + " km" : "—") + (it.ult_data ? " · " + esc(dataBr(it.ult_data)) : "") + '</div></div><div style="text-align:right"><span class="selo ' + (s.c === "mudo" ? "" : s.c) + '">' + esc(s.t) + '</span> <button class="peq" data-mv-ed="' + esc(v.id) + "|" + esc(it.id) + '">Editar</button></div></div>';
            }).join("") : '<div class="peq mudo">Nenhum item lançado. Toque em "Lançar etiqueta de troca".</div>') + "</div>";
        }).join("");
      $("#mv-etiq", el).onclick = function () { etiqueta(P, null, function () { secao(el, P); }); };
      $$("[data-mv-ed]", el).forEach(function (b) { b.onclick = function () { var p = b.dataset.mvEd.split("|"); editar(P, p[0], p[1], function () { secao(el, P); }); }; });
    };
    if (cfg === null || !carregouInfo) carregar(P, mostrar); else mostrar();
  }

  // ---------- 🏷 etiqueta de troca (como a do carro) ----------
  function etiqueta(P, vid, depois) {
    var vs = (P.S.veic || []).filter(function (v) { return v.ativo; });
    if (!vs.length) { A.avisar("Cadastre um veículo primeiro.", "erro"); return; }
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Lance o que foi trocado, como na etiqueta do carro. Marque o item e confira o <b>KM da próxima troca</b> (já vem pelo intervalo usual; pode mudar).</p>' +
      '<div class="duas"><div><label for="mv-v">Veículo</label><select id="mv-v">' + vs.map(function (v) { return '<option value="' + esc(v.id) + '">' + esc(v.placa) + "</option>"; }).join("") + '</select></div>' +
      '<div><label for="mv-d">Data da troca</label><input type="date" id="mv-d" value="' + A.isoLocal(new Date()) + '"></div></div>' +
      '<label for="mv-km">KM do carro na troca</label><input id="mv-km" inputmode="numeric" placeholder="Ex.: 38137"><div class="peq mudo" id="mv-kmdica"></div>' +
      '<div id="mv-itens" style="margin-top:8px">' + PADRAO.map(function (p, k) {
        return '<div class="linha" style="gap:8px;align-items:center;padding:4px 0;border-top:1px solid var(--borda,#e5e7eb)"><label class="marca-linha" style="flex:1;margin:0"><input type="checkbox" data-mv-c="' + k + '"> ' + esc(p[0]) + '</label>' +
          '<input data-mv-p="' + k + '" inputmode="numeric" placeholder="próxima (km)" style="width:130px" disabled></div>';
      }).join("") + "</div>" +
      '<div class="linha" style="gap:8px;margin-top:6px"><input id="mv-outro" placeholder="Outro item (ex.: pastilha de freio)" style="flex:1"><input id="mv-outro-p" inputmode="numeric" placeholder="próxima (km)" style="width:130px"></div>' +
      '<div class="acoes"><button class="prim" id="mv-salvar">💾 Salvar</button></div>', { titulo: "🏷 Etiqueta de troca", larga: true });
    var el = j.el, tocou = {};
    if (vid) $("#mv-v", el).value = vid;
    function kmAtual() { var i = info[$("#mv-v", el).value]; return i ? i.km : 0; }
    function dica() { var k = kmAtual(); $("#mv-kmdica", el).textContent = k ? "KM atual do carro no app: " + nk(k) : "Ainda sem KM do carro no app."; if (k && !$("#mv-km", el).value) $("#mv-km", el).value = String(k); }
    function recalc() {
      var km = num($("#mv-km", el));
      PADRAO.forEach(function (p, k) {
        var c = $('[data-mv-c="' + k + '"]', el), f = $('[data-mv-p="' + k + '"]', el);
        f.disabled = !c.checked;
        if (c.checked && !tocou[k]) f.value = km && p[1] ? String(km + p[1]) : "";
      });
    }
    dica(); $("#mv-v", el).onchange = function () { $("#mv-km", el).value = ""; dica(); recalc(); };
    $("#mv-km", el).oninput = recalc;
    $$("[data-mv-c]", el).forEach(function (c) { c.onchange = recalc; });
    $$("[data-mv-p]", el).forEach(function (f) { f.oninput = function () { tocou[f.dataset.mvP] = true; }; });
    $("#mv-salvar", el).onclick = function () {
      var v = $("#mv-v", el).value, km = num($("#mv-km", el)), data = $("#mv-d", el).value, novos = [];
      if (!km) { A.avisar("Informe o KM do carro na troca.", "erro"); return; }
      PADRAO.forEach(function (p, k) { if ($('[data-mv-c="' + k + '"]', el).checked) novos.push({ nome: p[0], prox: num($('[data-mv-p="' + k + '"]', el)) }); });
      var ou = $("#mv-outro", el).value.trim(); if (ou) novos.push({ nome: ou.slice(0, 60), prox: num($("#mv-outro-p", el)) });
      if (!novos.length) { A.avisar("Marque o que foi trocado.", "erro"); return; }
      var maluco = novos.filter(function (n) { return n.prox && n.prox <= km; });
      if (maluco.length) { A.avisar("A próxima troca de “" + maluco[0].nome + "” precisa ser maior que o KM da troca.", "erro"); return; }
      var its = itensDe(v);
      novos.forEach(function (n) {
        var it = its.filter(function (x) { return x.nome.toLowerCase() === n.nome.toLowerCase(); })[0];
        if (!it) { it = { id: A.uuid(), nome: n.nome }; its.push(it); }
        it.ult_km = km; it.ult_data = data; it.prox_km = n.prox || null; it.intervalo = n.prox ? n.prox - km : null;
      });
      var b = this; A.ocupado(b, true, "Salvando...");
      gravar(P).then(function () { j.fechar(); A.avisar("✅ " + novos.length + " item(ns) lançado(s)", "ok"); if (depois) depois(); })
        .catch(function (e) { A.ocupado(b, false); A.avisar("Não consegui salvar: " + A.msgErro(e), "erro"); });
    };
  }
  function editar(P, vid, id, depois) {
    var it = itensDe(vid).filter(function (x) { return x.id === id; })[0]; if (!it) return;
    var j = A.janela('<label for="me-n">Item</label><input id="me-n" maxlength="60"><div class="duas"><div><label for="me-uk">KM da última troca</label><input id="me-uk" inputmode="numeric"></div>' +
      '<div><label for="me-ud">Data</label><input type="date" id="me-ud"></div></div><label for="me-pk">KM da próxima troca</label><input id="me-pk" inputmode="numeric">' +
      '<div class="acoes"><button class="prim" id="me-s">💾 Salvar</button><button class="perigo" id="me-x">Apagar item</button></div>', { titulo: "Editar item" });
    var el = j.el;
    $("#me-n", el).value = it.nome; $("#me-uk", el).value = it.ult_km || ""; $("#me-ud", el).value = it.ult_data || ""; $("#me-pk", el).value = it.prox_km || "";
    $("#me-s", el).onclick = function () {
      var n = $("#me-n", el).value.trim(); if (!n) { A.avisar("Informe o item.", "erro"); return; }
      it.nome = n; it.ult_km = num($("#me-uk", el)) || null; it.ult_data = $("#me-ud", el).value || null; it.prox_km = num($("#me-pk", el)) || null; it.intervalo = it.prox_km && it.ult_km ? it.prox_km - it.ult_km : null;
      gravar(P).then(function () { j.fechar(); if (depois) depois(); }).catch(function (e) { A.avisar("Não consegui salvar: " + A.msgErro(e), "erro"); });
    };
    $("#me-x", el).onclick = function () {
      if (!A.confirmar("Apagar “" + it.nome + "” deste veículo?")) return;
      cfg.itens[vid] = itensDe(vid).filter(function (x) { return x.id !== id; });
      gravar(P).then(function () { j.fechar(); if (depois) depois(); }).catch(function (e) { A.avisar("Não consegui apagar: " + A.msgErro(e), "erro"); });
    };
  }

  // ---------- aviso na tela Hoje ----------
  function aviso(el, P) {
    if (!el) return;
    var mostrar = function () {
      var l = [];
      (P.S.veic || []).filter(function (v) { return v.ativo; }).forEach(function (v) {
        var i = info[v.id], ca = combAlerta(i);
        if (ca) { var f = i.func ? P.porId(P.S.func, i.func) : null; l.push({ c: ca.c, t: "⛽ " + v.placa + ": " + ca.t.replace("⛽ ", "") + " (" + A.dataHora(i.quando) + (f ? ", " + f.nome : "") + ")" }); }
        var la = luzAlerta(i); if (la) { var f2 = i.func ? P.porId(P.S.func, i.func) : null; l.push({ c: la.c, t: v.placa + ": " + la.t + " (" + A.dataHora(i.quando) + (f2 ? ", " + f2.nome : "") + ")" }); }
        itensDe(v.id).forEach(function (it) { var s = status(it, i && i.km); if (s.c === "critico" || s.c === "atencao") l.push({ c: s.c, t: "🔧 " + v.placa + " — " + it.nome + ": " + s.t }); });
      });
      if (!l.length) { el.innerHTML = ""; return; }
      l.sort(function (a, b) { return (a.c === "critico" ? 0 : 1) - (b.c === "critico" ? 0 : 1); });
      var crit = l.some(function (x) { return x.c === "critico"; });
      el.innerHTML = '<div class="aviso ' + (crit ? "erro" : "") + '" style="margin-bottom:12px;cursor:pointer" id="mv-av" role="button" tabindex="0"><b>🚗 Veículo: atenção</b>' + l.slice(0, 6).map(function (x) { return "<div>" + esc(x.t) + "</div>"; }).join("") +
        (l.length > 6 ? "<div>… e mais " + (l.length - 6) + "</div>" : "") + '<span class="peq">— toque para abrir 🚗 Veículos</span></div>';
      $("#mv-av", el).onclick = function () { location.hash = "#veiculos"; };
    };
    if (cfg === null || !carregouInfo) carregar(P, mostrar); else mostrar();
  }
  window.AGE_MANVEIC = { secao: secao, aviso: aviso, _status: status };
})();
