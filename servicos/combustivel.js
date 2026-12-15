// ⛽ Controle de combustível (firma): quanto está gastando, por mês e por carro.
// Fontes: (1) abastecimentos lançados pelos motoristas no app do funcionário (km_registros.abast_*, SQL abastecimento.sql);
//         (2) abastecimentos lançados aqui à mão ou por comprovante (app_config "combustivel_lancamentos" = { itens: [...] }, sem SQL novo).
// Cada abastecimento deve entrar por UM dos dois caminhos (o app recusa o mesmo carro+dia+valor repetido).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "combustivel_lancamentos", LOCAL = "age_combustivel";
  var P = null, cfg = { itens: [] }, mes = null, auto = [], erroAuto = "";
  var MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  function r2(n) { return Math.round(n * 100) / 100; }
  function din(n) { return A.dinheiro(n); }
  function num(n, d) { return Number(n).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function mesDe(iso) { return String(iso || "").slice(0, 7); }
  function mesTxt(m) { var p = m.split("-"); return MESES[Number(p[1]) - 1] + " de " + p[0]; }
  function somaMes(m, d) { var p = m.split("-"), x = new Date(Number(p[0]), Number(p[1]) - 1 + d, 1); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0"); }
  function placa(id) { var v = (P.S.veic || []).filter(function (z) { return z.id === id; })[0]; return v ? v.placa + (v.modelo ? " · " + v.modelo : "") : "Outro / sem carro"; }
  function nomeF(id) { var f = (P.S.func || []).filter(function (z) { return z.id === id; })[0]; return f ? f.nome : ""; }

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
  // últimos 7 meses de registros de KM (abastecimentos dos motoristas + KM para o R$/km)
  function carregarAuto() {
    var ini = new Date(); ini.setDate(1); ini.setMonth(ini.getMonth() - 6); ini.setHours(0, 0, 0, 0);
    erroAuto = "";
    return Promise.resolve(P.sb.from("km_registros").select("*").gte("criado_em", ini.toISOString()).order("criado_em")).then(function (r) {
      if (r.error) throw r.error; auto = r.data || [];
    }).catch(function (e) { auto = []; erroAuto = A.msgErro(e); });
  }

  // todos os abastecimentos (dos motoristas + lançados aqui), com data local YYYY-MM-DD
  function todos() {
    var lista = [];
    auto.forEach(function (k) {
      if (!(Number(k.abast_total) > 0)) return;
      lista.push({ id: "a" + k.id, origem: "app", veic: k.veiculo_id, func: k.funcionario_id, data: A.isoLocal(new Date(k.criado_em)).slice(0, 10), hora: A.hora(k.criado_em), litros: Number(k.abast_litros) || 0, preco: Number(k.abast_preco_litro) || 0, total: Number(k.abast_total), km: k.km, posto: "" });
    });
    cfg.itens.forEach(function (x) { lista.push({ id: x.id, origem: "manual", veic: x.veiculo_id || null, func: null, data: x.data, hora: "", litros: Number(x.litros) || 0, preco: Number(x.preco) || 0, total: Number(x.total), km: x.km || null, posto: x.posto || "", obs: x.obs || "", x: x }); });
    return lista.sort(function (a, b) { return a.data < b.data ? 1 : a.data > b.data ? -1 : (b.hora || "").localeCompare(a.hora || ""); });
  }
  // KM rodado do carro no mês = maior KM - menor KM registrados naquele mês (aproximado)
  function kmRodado(veic, m) {
    var ks = auto.filter(function (k) { return k.veiculo_id === veic && mesDe(A.isoLocal(new Date(k.criado_em))) === m; }).map(function (k) { return Number(k.km); });
    return ks.length >= 2 ? Math.max.apply(null, ks) - Math.min.apply(null, ks) : 0;
  }

  function repetido(n, idAtual) {
    return cfg.itens.filter(function (x) {
      if (x.id === idAtual) return false;
      if (n.comp_id && x.comp_id && n.comp_id === x.comp_id) return true;
      return x.data === n.data && (x.veiculo_id || "") === (n.veiculo_id || "") && Math.abs(x.total - n.total) < 0.01;
    })[0] || todos().filter(function (x) { return x.origem === "app" && x.data === n.data && (x.veic || "") === (n.veiculo_id || "") && Math.abs(x.total - n.total) < 0.01; })[0];
  }

  // formulário de lançamento (novo ou editar); "lido" vem do comprovante
  function form(pre, aoSalvar) {
    var n0 = pre.item || null, d = Object.assign({ data: A.isoLocal(new Date()).slice(0, 10) }, pre.lido || {}, n0 || {});
    var veics = P.S.veic || [];
    var j = A.janela(
      '<p class="mudo peq" style="margin-top:0">Abastecimento de carro da <b>firma</b> que <b>não</b> foi lançado pelo motorista no app. Informe <b>dois dos três</b> (valor por litro, litros, total): o terceiro o app calcula. <b>Confira antes de salvar.</b></p>' +
      '<div class="acoes"><label class="botao" style="cursor:pointer">📷 Ler comprovante (foto ou PDF)<input type="file" id="cb-arq" accept="image/*,.pdf,.docx,application/pdf" class="oculto"></label></div><div id="cb-msg" class="peq mudo"></div>' +
      '<label for="cb-veic">Carro (escolha para separar por veículo)</label><select id="cb-veic"><option value="">Outro / sem carro cadastrado</option>' + veics.map(function (v) { return '<option value="' + v.id + '"' + (v.id === d.veiculo_id ? " selected" : "") + ">" + esc(v.placa + (v.modelo ? " · " + v.modelo : "")) + "</option>"; }).join("") + "</select>" +
      '<div class="duas"><div><label for="cb-data">Data *</label><input type="date" id="cb-data" value="' + esc(d.data || "") + '"></div><div><label for="cb-posto">Posto / fornecedor</label><input id="cb-posto" maxlength="120" value="' + esc(d.posto || "") + '"></div></div>' +
      '<div class="duas"><div><label for="cb-preco">Valor por litro (R$)</label><input id="cb-preco" inputmode="decimal" value="' + (d.preco ? String(d.preco).replace(".", ",") : "") + '"></div>' +
      '<div><label for="cb-litros">Litros</label><input id="cb-litros" inputmode="decimal" value="' + (d.litros ? String(d.litros).replace(".", ",") : "") + '"></div></div>' +
      '<label for="cb-total">Total pago (R$)</label><input id="cb-total" inputmode="decimal" value="' + (d.total ? String(d.total).replace(".", ",") : "") + '">' +
      '<div id="cb-conf" class="aviso" style="margin:6px 0"></div>' +
      '<label for="cb-km">KM do carro (opcional)</label><input id="cb-km" inputmode="numeric" value="' + esc(d.km || "") + '">' +
      '<label for="cb-obs">Observação</label><input id="cb-obs" maxlength="300" value="' + esc(d.obs || "") + '">' +
      (d.comp_id ? '<p class="peq mudo">ID da transação: ' + esc(d.comp_id) + "</p>" : "") +
      (n0 ? (n0.pag_id ? '<p class="peq mudo">💰 Já lançado em Pagamentos.</p>' : "") : '<label class="peq" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="cb-pag"> <span>💰 Lançar também em <b>Pagamentos</b> (saída da firma, tipo Combustível)</span></label><select id="cb-forma" style="display:none"><option value="pix">Pix</option><option value="especie">Dinheiro</option></select>') +
      '<div class="acoes"><button class="prim" id="cb-ok">💾 Salvar</button><button id="cb-x">Cancelar</button></div>', { titulo: n0 ? "✏️ Abastecimento da firma" : "⛽ Lançar abastecimento da firma" });
    var el = j.el, compId = d.comp_id || null, horaPix = "";
    if ($("#cb-pag", el)) $("#cb-pag", el).onchange = function () { $("#cb-forma", el).style.display = this.checked && !compId ? "" : "none"; };
    function vals() {
      var p = A.lerNumero($("#cb-preco", el).value), l = A.lerNumero($("#cb-litros", el).value), t = A.lerNumero($("#cb-total", el).value);
      if (!(t > 0) && p > 0 && l > 0) t = r2(p * l);
      else if (!(p > 0) && l > 0 && t > 0) p = Math.round(t / l * 1000) / 1000;
      else if (!(l > 0) && p > 0 && t > 0) l = r2(t / p);
      return { p: p || 0, l: l || 0, t: t || 0 };
    }
    function conf() { var q = vals(); $("#cb-conf", el).innerHTML = q.t > 0 ? "Total <b>" + din(q.t) + "</b>" + (q.l > 0 ? " · " + num(q.l, 2) + " L" : "") + (q.p > 0 ? " · R$ " + num(q.p, 3) + "/L" : "") : "Informe dois dos três valores."; }
    ["#cb-preco", "#cb-litros", "#cb-total"].forEach(function (s) { $(s, el).oninput = conf; }); conf();
    $("#cb-arq", el).onchange = function () {
      var f = this.files && this.files[0]; this.value = ""; if (!f) return;
      var m = $("#cb-msg", el); m.textContent = "📖 Lendo o comprovante... (foto pode levar até 1 minuto)";
      window.AGE_PAG.lerArquivo(f).then(function (r) {
        var t = r.texto || "", a = window.AGE_ABAST ? window.AGE_ABAST.ler(t) : {}, px = window.AGE_PAG.lerPix ? window.AGE_PAG.lerPix(t) : {};
        if (a.preco) $("#cb-preco", el).value = String(a.preco).replace(".", ",");
        if (a.litros) $("#cb-litros", el).value = String(a.litros).replace(".", ",");
        var tot = a.total || px.valor; if (tot) $("#cb-total", el).value = String(Number(tot).toFixed(2)).replace(".", ",");
        if (px.data) $("#cb-data", el).value = px.data;
        var nomeRec = px.favorecido || ((t.match(/nome do recebedor\s+([^\n]+)/i) || [])[1] || "").trim(); if (nomeRec && !$("#cb-posto", el).value) $("#cb-posto", el).value = nomeRec;
        if (px.hora) horaPix = px.hora;
        if ($("#cb-pag", el)) $("#cb-pag", el).checked = true;   // comprovante lido: já sugere lançar em Pagamentos
        if (px.id) compId = String(px.id).replace(/\s/g, "").toUpperCase();
        var jaLancado = compId && cfg.itens.filter(function (x) { return x.comp_id === compId; })[0];
        conf();
        m.className = "peq" + (jaLancado ? " erro" : ""); m.textContent = jaLancado ? "⚠️ Este comprovante já foi lançado (" + din(jaLancado.total) + ", " + A.dataSimples(jaLancado.data) + ")." :
          (tot ? "✔ Lido: " + din(tot) + (a.litros ? " · " + num(a.litros, 2) + " L" : "") + ". Confira" + (a.litros && a.preco ? "" : " e digite os litros ou o valor por litro") + " antes de salvar." : "⚠️ Não consegui ler valores. Digite à mão.");
      }).catch(function () { m.className = "peq erro"; m.textContent = "⚠️ Não consegui ler o comprovante. Digite à mão."; });
    };
    $("#cb-x", el).onclick = function () { j.fechar(); };
    $("#cb-ok", el).onclick = function () {
      var b = this, q = vals(), dt = $("#cb-data", el).value;
      if (!dt) { A.avisar("Informe a data.", "erro"); return; }
      if (!(q.t > 0)) { A.avisar("Informe dois dos três: valor por litro, litros, total.", "erro"); return; }
      if (q.l > 0 && (q.l < 0.5 || q.l > 300)) { A.avisar("Confira os litros (até 300).", "erro"); return; }
      if (q.p > 0 && (q.p < 0.5 || q.p > 30)) { A.avisar("Confira o valor por litro (R$ 0,50 a 30,00).", "erro"); return; }
      var n = Object.assign({}, n0 || {}, { id: (n0 && n0.id) || A.uuid(), veiculo_id: $("#cb-veic", el).value || null, data: dt, posto: $("#cb-posto", el).value.trim(), litros: q.l || null, preco: q.p || null, total: q.t, km: parseInt(A.soDigitos($("#cb-km", el).value), 10) || null, obs: $("#cb-obs", el).value.trim(), comp_id: compId, criado_em: (n0 && n0.criado_em) || new Date().toISOString() });
      var rep = repetido(n, n.id);
      if (rep) { A.avisar("Este abastecimento já foi lançado (" + din(rep.total) + ", " + A.dataSimples(rep.data) + (rep.origem === "app" ? ", pelo motorista no app" : "") + ").", "erro"); return; }
      A.ocupado(b, true, "Salvando...");
      var ant = cfg.itens.slice();
      if (n0) cfg.itens = cfg.itens.map(function (x) { return x.id === n.id ? n : x; }); else cfg.itens.unshift(n);
      var querPag = !n0 && $("#cb-pag", el) && $("#cb-pag", el).checked, veic = (P.S.veic || []).filter(function (z) { return z.id === n.veiculo_id; })[0];
      var pagDup = querPag && ((compId && (P.S.pag || []).filter(function (x) { return x.id_transacao === compId; })[0]) || (P.S.pag || []).filter(function (x) { return x.tipo === "combustivel" && A.isoLocal(new Date(x.pago_em)) === dt && Math.abs(Number(x.valor) - q.t) < 0.005; })[0]);
      var pPag = !querPag || pagDup ? Promise.resolve(null) : Promise.resolve(P.sb.from("pagamentos").insert({
        funcionario_id: null, valor: q.t, pago_em: new Date(dt + "T" + (horaPix || "12:00") + ":00").toISOString(), tipo: "combustivel", forma: compId ? "pix" : $("#cb-forma", el).value,
        favorecido: n.posto || null, id_transacao: compId || null, descricao: "Combustível" + (veic ? " — " + veic.placa : "") + (q.l > 0 ? " (" + num(q.l, 2) + " L)" : "")
      }).select().single()).then(function (r) { if (r && r.error) throw r.error; return r && r.data ? r.data : r; });
      pPag.then(function (pg) {
        if (pg && pg.id) { n.pag_id = pg.id; (P.S.pag = P.S.pag || []).unshift(pg); }
        return gravar().then(function () { return pg; }, function (e) { if (pg && pg.id) { P.q(P.sb.from("pagamentos").delete().eq("id", pg.id)); P.S.pag = (P.S.pag || []).filter(function (x) { return x.id !== pg.id; }); } throw e; });
      }).then(function (pg) {
        j.fechar(); A.avisar("⛽ Abastecimento salvo." + (pg ? " 💰 Lançado em Pagamentos." : pagDup ? " 💰 Já havia lançamento igual em Pagamentos: não repeti." : ""), "ok"); if (aoSalvar) aoSalvar(n);
      }).catch(function (e) { cfg.itens = ant; A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
  }

  function csv(lista, m) {
    if (!lista.length) { A.avisar("Nada para exportar neste mês."); return; }
    var cel = function (t) { t = String(t === null || t === undefined ? "" : t); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    var linhas = [["Data", "Carro", "Quem", "Origem", "Posto", "Litros", "R$ por litro", "Total (R$)", "KM"]];
    lista.slice().reverse().forEach(function (x) { linhas.push([A.dataSimples(x.data), placa(x.veic), x.func ? nomeF(x.func) : "", x.origem === "app" ? "motorista no app" : "lançado no painel", x.posto, x.litros || "", x.preco || "", x.total, x.km || ""]); });
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + linhas.map(function (l) { return l.map(cel).join(";"); }).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = "combustivel-" + m + ".csv"; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function ver(c, ctx) {
    P = ctx; if (!mes) mes = A.isoLocal(new Date()).slice(0, 7);
    c.innerHTML = '<div class="cartao">Carregando...</div>';
    Promise.all([carregar(), carregarAuto()]).then(function () { desenhar(c); });
  }
  function desenhar(c) {
    var tudo = todos(), lista = tudo.filter(function (x) { return mesDe(x.data) === mes; });
    var tot = lista.reduce(function (t, x) { return t + x.total; }, 0), lit = lista.reduce(function (t, x) { return t + x.litros; }, 0);
    var comLitros = lista.filter(function (x) { return x.litros > 0; }), gastoL = comLitros.reduce(function (t, x) { return t + x.total; }, 0), litL = comLitros.reduce(function (t, x) { return t + x.litros; }, 0);
    // por carro
    var porV = {}; lista.forEach(function (x) { var k = x.veic || ""; var o = porV[k] = porV[k] || { total: 0, litros: 0, n: 0 }; o.total += x.total; o.litros += x.litros; o.n++; });
    var linhasV = Object.keys(porV).sort(function (a, b) { return porV[b].total - porV[a].total; }).map(function (k) {
      var o = porV[k], km = k ? kmRodado(k, mes) : 0;
      return "<tr><td>" + esc(placa(k || null)) + "</td><td>" + din(o.total) + "</td><td>" + (o.litros ? num(o.litros, 1) + " L" : "—") + "</td><td>" + (o.litros ? din(o.total / o.litros) : "—") + "</td><td>" + (km > 0 ? num(km, 0) + " km" : "—") + "</td><td>" + (km > 0 ? din(o.total / km) : "—") + "</td></tr>";
    }).join("");
    // últimos 6 meses
    var meses = []; for (var i = 5; i >= 0; i--) meses.push(somaMes(mes, -i));
    var totMes = meses.map(function (m) { return tudo.filter(function (x) { return mesDe(x.data) === m; }).reduce(function (t, x) { return t + x.total; }, 0); });
    var maxM = Math.max.apply(null, totMes.concat([1]));
    var barras = meses.map(function (m, i) { return '<div class="linha" style="gap:8px;align-items:center"><span style="min-width:92px">' + esc(MESES[Number(m.split("-")[1]) - 1].slice(0, 3)) + "/" + m.slice(2, 4) + '</span><div style="flex:1;background:var(--borda,#e5e7eb);border-radius:4px;height:14px"><div style="width:' + Math.round(totMes[i] / maxM * 100) + '%;background:#0e7490;height:14px;border-radius:4px"></div></div><b style="min-width:96px;text-align:right">' + din(totMes[i]) + "</b></div>"; }).join("");
    var lin = function (x) {
      return '<div class="cartao" style="margin:6px 0"><div class="linha"><b>' + esc(A.dataSimples(x.data)) + (x.hora ? " " + esc(x.hora) : "") + " · " + din(x.total) + "</b>" + (x.origem === "app" ? ' <span class="selo">motorista no app</span>' : ' <span class="selo atencao">lançado no painel</span>') + "</div>" +
        '<div class="peq">' + esc(placa(x.veic)) + (x.func ? " · " + esc(nomeF(x.func)) : "") + (x.litros ? " · " + num(x.litros, 2) + " L" : "") + (x.preco ? " × R$ " + num(x.preco, 3) + "/L" : "") + (x.posto ? " · " + esc(x.posto) : "") + (x.obs ? " · " + esc(x.obs) : "") + "</div>" +
        (x.origem === "manual" ? '<div class="acoes" style="margin-top:6px"><button class="peq" data-cb-ed="' + x.id + '">✏️ Editar</button><button class="peq" data-cb-ap="' + x.id + '">🗑 Apagar</button></div>' : "") + "</div>";
    };
    c.innerHTML = '<div class="cartao"><h3 style="margin-top:0">⛽ Combustível firma</h3>' +
      '<p class="mudo peq" style="margin-top:0">Controle do combustível da <b>firma (AGE)</b>: quanto está gastando. Não entra nada da casa. Entram os abastecimentos que o <b>motorista lança no app</b> (ao registrar o KM) e os que você lança aqui. Lance cada abastecimento por <b>um</b> dos caminhos.</p>' +
      (erroAuto ? '<div class="aviso erro">Não consegui ler os abastecimentos dos motoristas: ' + esc(erroAuto) + ". Se o <b>abastecimento.sql</b> ainda não foi rodado, só aparecem os lançados aqui.</div>" : "") +
      '<div class="linha" style="gap:8px;align-items:center;flex-wrap:wrap"><button class="peq" id="cb-ant">◀</button><b>' + esc(mesTxt(mes)) + '</b><button class="peq" id="cb-prox">▶</button></div>' +
      '<div class="linha" style="gap:8px;flex-wrap:wrap;margin-top:8px"><span class="selo atencao">Gasto no mês: ' + din(tot) + '</span><span class="selo">Abastecimentos: ' + lista.length + '</span><span class="selo">Litros: ' + (lit ? num(lit, 1) : "—") + '</span><span class="selo">R$ médio por litro: ' + (litL ? din(gastoL / litL) : "—") + "</span></div>" +
      '<div class="acoes"><button class="prim" id="cb-novo">⛽ Lançar abastecimento</button><button id="cb-csv">📊 Baixar planilha (CSV)</button></div></div>' +
      '<div class="cartao"><b>Últimos 6 meses</b><div style="margin-top:6px">' + barras + "</div></div>" +
      (linhasV ? '<div class="cartao"><b>Por carro em ' + esc(mesTxt(mes)) + '</b><div style="overflow-x:auto"><table class="tab"><tr><th>Carro</th><th>Gasto</th><th>Litros</th><th>R$/litro</th><th>KM rodado*</th><th>R$/km*</th></tr>' + linhasV + '</table></div><p class="mudo peq" style="margin-bottom:0">*KM rodado = maior KM menos o menor KM registrados no mês pelos motoristas (aproximado). R$/km = gasto lançado ÷ esse KM; não é o consumo real do carro.</p></div>' : "") +
      (lista.length ? Object.keys(porV).sort(function (a, b) { return porV[b].total - porV[a].total; }).map(function (k) {
        var doCarro = lista.filter(function (x) { return (x.veic || "") === k; }), o = porV[k];
        return '<div class="cab-secao" style="margin-top:14px"><h2>🚗 ' + esc(placa(k || null)) + '</h2><span><b>' + din(o.total) + "</b> · " + o.n + " abastecimento" + (o.n > 1 ? "s" : "") + (o.litros ? " · " + num(o.litros, 1) + " L" : "") + "</span></div>" + doCarro.map(lin).join("");
      }).join("") : '<div class="cartao vazio">Nenhum abastecimento neste mês.</div>');
    var rec = function () { desenhar(c); };
    $("#cb-ant", c).onclick = function () { mes = somaMes(mes, -1); rec(); };
    $("#cb-prox", c).onclick = function () { mes = somaMes(mes, 1); rec(); };
    $("#cb-novo", c).onclick = function () { form({}, rec); };
    $("#cb-csv", c).onclick = function () { csv(lista, mes); };
    var acha = function (id) { return cfg.itens.filter(function (x) { return x.id === id; })[0]; };
    $$("[data-cb-ed]", c).forEach(function (b) { b.onclick = function () { form({ item: acha(b.dataset.cbEd) }, rec); }; });
    $$("[data-cb-ap]", c).forEach(function (b) { b.onclick = function () { var x = acha(b.dataset.cbAp); if (!x || !A.confirmar("Apagar o abastecimento de " + din(x.total) + " (" + A.dataSimples(x.data) + ")?")) return; var ant = cfg.itens.slice(); cfg.itens = cfg.itens.filter(function (z) { return z.id !== x.id; }); gravar().then(rec).catch(function (e) { cfg.itens = ant; A.avisar(A.msgErro(e), "erro"); }); }; });
  }

  window.AGE_COMB = { ver: ver };
})();
