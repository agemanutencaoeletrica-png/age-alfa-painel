// Painel do dono — 🏦 RESERVA DE FIM DE ANO: guarda uma porcentagem (padrão 10%) de cada serviço recebido.
// O app calcula, a partir das notas e recebimentos já lançados (💼 Notas e resultado), quanto deve ir para a reserva,
// mostra quanto você já depositou no banco e quanto falta. Tudo continua lançado normalmente: a reserva é só uma separação do dinheiro.
// Depósitos: tabela reserva_depositos (reserva.sql). A porcentagem fica na app_config (chave reserva_config). Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, deps = null, semTabela = false, pct = 10, ano = new Date().getFullYear(), carregando = false, existeCfg = false;
  var CH = "reserva_config", LOCAL = "age_reserva_pct";

  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function din(v) { return A.dinheiro(r2(v)); }
  function dataBr(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || ""); }
  function limitaPct(v) { v = Number(v); return isFinite(v) && v > 0 && v <= 100 ? Math.round(v * 100) / 100 : 10; }
  // base do cálculo: o que realmente caiu na conta (líquido, depois das retenções da nota); sem isso, o valor da nota
  function baseDe(n) { return Number(n.valor_recebido) > 0 ? Number(n.valor_recebido) : Number(n.valor) || 0; }
  function anoDe(iso) { return Number(String(iso || "").slice(0, 4)) || 0; }

  function carregar(depois) {
    if (carregando) return; carregando = true;
    Promise.all([
      Promise.resolve(P.sb.from("reserva_depositos").select("*").order("data", { ascending: false }).limit(2000)),
      Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH))
    ]).then(function (rs) {
      if (rs[0].error) throw rs[0].error;
      deps = rs[0].data || []; semTabela = false;
      var c = !rs[1].error && rs[1].data && rs[1].data[0];
      existeCfg = !!c;
      var v = c && c.valor && c.valor.percentual;
      if (v === undefined) { try { v = localStorage.getItem(LOCAL); } catch (e) { v = null; } }
      pct = limitaPct(v || 10);
    }).catch(function (e) {
      var m = String((e && (e.message || e.code)) || e);
      deps = []; semTabela = /does not exist|schema cache|PGRST205|42P01/i.test(m);
      if (!semTabela) A.avisar(A.msgErro ? A.msgErro(e) : m, "erro");
    }).then(function () { carregando = false; depois(); });
  }
  function salvarPct(v) {
    pct = limitaPct(v);
    try { localStorage.setItem(LOCAL, String(pct)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: { percentual: pct }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existeCfg ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existeCfg = true; });
  }

  // notas/recebimentos do ano: recebidos entram na conta da reserva; emitidos e a receber só avisam quanto guardar quando caírem
  function calculo() {
    var rec = [], aRec = [];
    (P.S.receitas || []).forEach(function (n) {
      if (n.recebido) { if (anoDe(n.recebido_em || n.emitida_em) === ano) rec.push(n); }
      else if (!n.avulso && anoDe(n.emitida_em) === ano) aRec.push(n);
    });
    var sortD = function (k) { return function (a, b) { return String(b[k] || "") < String(a[k] || "") ? -1 : 1; }; };
    rec.sort(sortD("recebido_em")); aRec.sort(sortD("emitida_em"));
    var devido = 0, previsto = 0;
    rec.forEach(function (n) { devido += baseDe(n) * pct / 100; });
    aRec.forEach(function (n) { previsto += (Number(n.valor) || 0) * pct / 100; });
    var guardado = 0; (deps || []).forEach(function (d) { if (anoDe(d.data) === ano) guardado += Number(d.valor); });
    return { rec: rec, aRec: aRec, devido: r2(devido), previsto: r2(previsto), guardado: r2(guardado), falta: r2(devido - guardado) };
  }

  function ver(c, ctx) {
    P = ctx;
    if (deps === null) { c.innerHTML = '<div class="cartao vazio">Carregando a reserva...</div>'; carregar(function () { ver(c, P); }); return; }
    var anos = {}; anos[new Date().getFullYear()] = 1;
    (P.S.receitas || []).forEach(function (n) { var a = anoDe(n.recebido_em || n.emitida_em); if (a) anos[a] = 1; });
    (deps || []).forEach(function (d) { var a = anoDe(d.data); if (a) anos[a] = 1; });
    var k = calculo();
    var tile = function (rot, v, cor, dica) { return '<div class="ladrilho" style="border-left:4px solid var(--' + cor + ')"><div class="r">' + rot + '</div><div class="v" style="font-size:1.15em">' + din(v) + "</div>" + (dica ? '<div class="peq mudo">' + dica + "</div>" : "") + "</div>"; };
    c.innerHTML = '<div class="cab-secao"><h2>🏦 Reserva de fim de ano</h2><span><button class="prim" id="rs-dep">➕ Guardei no banco</button></span></div>' +
      '<p class="mudo peq" style="margin-top:-4px">De cada serviço <b>recebido</b> (nota ou recebimento avulso) o app calcula a parte da reserva. Você deposita no banco e registra aqui. Os serviços e notas continuam lançados normalmente em 💼 Notas e resultado: a reserva só separa o dinheiro.</p>' +
      (semTabela ? '<div class="aviso">Para usar esta área, rode no Supabase o arquivo <b>reserva.sql</b> (SQL Editor → colar → Run) e atualize o app.</div>' : "") +
      '<div class="duas" style="align-items:end"><div><label for="rs-ano">Ano</label><select id="rs-ano">' + Object.keys(anos).sort().reverse().map(function (a) { return '<option value="' + a + '"' + (Number(a) === ano ? " selected" : "") + ">" + a + "</option>"; }).join("") + "</select></div>" +
      '<div><label for="rs-pct">Porcentagem da reserva (%)</label><div class="linha" style="gap:6px"><input id="rs-pct" inputmode="decimal" style="max-width:90px"><button class="peq" id="rs-pct-ok">Salvar</button></div></div></div>' +
      '<div class="grade" style="margin:8px 0">' + tile("Deveria estar guardado", k.devido, "atencao", pct + "% do recebido em " + ano) + tile("Já guardado no banco", k.guardado, "bom") +
      tile(k.falta > 0 ? "Falta guardar" : "Guardado a mais", Math.abs(k.falta), k.falta > 0 ? "critico" : "bom") + tile("A guardar quando as notas caírem", k.previsto, "prim", k.aRec.length + " nota(s) a receber") + "</div>" +
      '<details open><summary><b>✅ Serviços recebidos (' + k.rec.length + ')</b> <span class="peq mudo">cada um com a parte da reserva</span></summary>' +
      (k.rec.length ? '<div class="tabela-caixa"><table><thead><tr><th>Recebido em</th><th>Nota / cliente</th><th class="num">Recebido</th><th class="num">Reserva (' + esc(String(pct).replace(".", ",")) + "%)</th></tr></thead><tbody>" +
        k.rec.map(function (n) { return "<tr><td>" + dataBr(n.recebido_em || n.emitida_em) + "</td><td>" + (n.avulso ? "💵 sem nota" : "🧾 " + esc(n.numero_nota || "s/ nº")) + " · " + esc(n.cliente || n.destino || "") + '</td><td class="num">' + din(baseDe(n)) + '</td><td class="num"><b>' + din(baseDe(n) * pct / 100) + "</b></td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="peq mudo">Nenhum serviço recebido neste ano.</p>') + "</details>" +
      '<details style="margin-top:6px"' + (k.aRec.length ? " open" : "") + "><summary><b>⏳ Notas emitidas a receber (" + k.aRec.length + ')</b> <span class="peq mudo">quanto guardar quando o cliente pagar</span></summary>' +
      (k.aRec.length ? '<div class="tabela-caixa"><table><thead><tr><th>Emitida em</th><th>Nota / cliente</th><th class="num">Valor</th><th class="num">Guardar</th></tr></thead><tbody>' +
        k.aRec.map(function (n) { return "<tr><td>" + dataBr(n.emitida_em) + "</td><td>🧾 " + esc(n.numero_nota || "s/ nº") + " · " + esc(n.cliente || n.destino || "") + '</td><td class="num">' + din(n.valor) + '</td><td class="num"><b>' + din(Number(n.valor) * pct / 100) + "</b></td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="peq mudo">Nenhuma nota a receber neste ano.</p>') + "</details>" +
      '<details style="margin-top:6px" open><summary><b>🏦 Depósitos na reserva (' + (deps || []).filter(function (d) { return anoDe(d.data) === ano; }).length + ")</b></summary>" +
      ((deps || []).filter(function (d) { return anoDe(d.data) === ano; }).length ? '<div class="tabela-caixa"><table><thead><tr><th>Data</th><th>Observação</th><th class="num">Valor</th><th></th></tr></thead><tbody>' +
        (deps || []).filter(function (d) { return anoDe(d.data) === ano; }).map(function (d) { return "<tr><td>" + dataBr(d.data) + "</td><td>" + esc(d.obs || "") + '</td><td class="num">' + din(d.valor) + '</td><td><button class="peq" data-rs-ed="' + esc(d.id) + '">✏</button></td></tr>'; }).join("") + "</tbody></table></div>" : '<p class="peq mudo">Nenhum depósito registrado neste ano.</p>') + "</details>";
    $("#rs-pct", c).value = String(pct).replace(".", ",");
    $("#rs-ano", c).onchange = function () { ano = Number(this.value); ver(c, P); };
    $("#rs-pct-ok", c).onclick = function () {
      var v = A.lerNumero($("#rs-pct", c).value);
      if (!(v > 0 && v <= 100)) { A.avisar("Informe uma porcentagem entre 0 e 100.", "erro"); return; }
      salvarPct(v).then(function () { A.avisar("Porcentagem salva: " + pct + "%", "ok"); ver(c, P); }).catch(function () { A.avisar("Salvo só neste aparelho (rode o SQL das Configurações para a tabela app_config).", "erro"); ver(c, P); });
    };
    $("#rs-dep", c).onclick = function () { if (semTabela) { A.avisar("Rode o reserva.sql no Supabase primeiro.", "erro"); return; } editar({}, c, k.falta > 0 ? k.falta : 0); };
    $$("[data-rs-ed]", c).forEach(function (b) { b.onclick = function () { editar((deps || []).filter(function (d) { return d.id === b.dataset.rsEd; })[0] || {}, c, 0); }; });
  }

  function editar(d, c, sugerido) {
    var novo = !d.id;
    var j = A.janela('<div class="duas"><div><label for="rd-data">Data do depósito *</label><input id="rd-data" type="date"></div><div><label for="rd-valor">Valor guardado (R$) *</label><input id="rd-valor" inputmode="decimal"></div></div>' +
      '<label for="rd-obs">Observação (banco, conta, comprovante...)</label><input id="rd-obs" maxlength="300" autocomplete="off">' +
      '<div class="acoes"><button class="prim" id="rd-salvar">💾 Salvar</button>' + (novo ? "" : '<button class="perigo" id="rd-apagar">🗑 Excluir</button>') + '<button id="rd-cancelar">Cancelar</button></div>',
      { titulo: novo ? "🏦 Guardei no banco" : "✏ Depósito da reserva", fixa: true });
    var el = j.el;
    $("#rd-data", el).value = d.data || A.isoLocal(new Date());
    $("#rd-valor", el).value = d.valor != null ? String(d.valor).replace(".", ",") : sugerido > 0 ? String(r2(sugerido)).replace(".", ",") : "";
    $("#rd-obs", el).value = d.obs || "";
    $("#rd-cancelar", el).onclick = function () { j.fechar(); };
    if ($("#rd-apagar", el)) $("#rd-apagar", el).onclick = function () {
      if (!A.confirmar("Excluir este depósito da reserva?")) return;
      var b = this; A.ocupado(b, true, "Excluindo...");
      P.q(P.sb.from("reserva_depositos").delete().eq("id", d.id)).then(function () { deps = deps.filter(function (x) { return x.id !== d.id; }); j.fechar(); ver(c, P); A.avisar("Excluído", "ok"); }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    };
    $("#rd-salvar", el).onclick = function () {
      var v = A.lerNumero($("#rd-valor", el).value);
      if (!$("#rd-data", el).value) { A.avisar("Informe a data.", "erro"); return; }
      if (!(v > 0)) { A.avisar("Informe o valor.", "erro"); return; }
      var reg = { data: $("#rd-data", el).value, valor: v, obs: $("#rd-obs", el).value.trim() || null };
      var b = this; A.ocupado(b, true, "Salvando...");
      P.q(novo ? P.sb.from("reserva_depositos").insert(reg).select().single() : P.sb.from("reserva_depositos").update(reg).eq("id", d.id).select().single()).then(function (n) {
        deps = novo ? [n].concat(deps || []) : (deps || []).map(function (x) { return x.id === n.id ? n : x; });
        j.fechar(); ver(c, P); A.avisar("Salvo", "ok");
      }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    };
  }

  window.AGE_RESERVA = { ver: ver, recarregar: function () { deps = null; } };
})();
