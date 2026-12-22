// Painel do dono — 🏡 CONTAS COMUNS: água, luz, internet, aluguel e outras contas da casa dos dois, separadas das contas pessoais.
// Aceita titular com outro nome e CPF/CNPJ (ex.: dono do imóvel, concessionária). Cada conta é dividida sozinha entre Antônio e Elaine
// (padrão 50/50, ajustável por conta): a parte de cada um aparece em 🏠 Contas de casa, sem somar duas vezes.
// Dados: tabela contas_casa com pessoa = 'casa' (+ colunas de contas-comuns.sql: titular_nome, titular_doc, pct_eu). Padrão da divisão: app_config 'contas_comuns_config'.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, embutido = false, aoMudar = null, mes = "", lista = [], atrasadas = [], modelos = [], pctPadrao = 50, semTab = false, titulares = [];
  var CATEG = ["Aluguel", "Água", "Luz", "Internet", "Gás", "Condomínio", "IPTU", "Telefone", "Moradia", "Outros"];
  var MESES_FUTURO = 12, ANOS_FUTURO = 3;

  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function din(v) { return A.dinheiro(Number(v) || 0); }
  function f2(v) { return Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num(t) { return A.lerNumero(t) || 0; }
  function hoje() { return A.isoLocal(new Date()); }
  function semT(e) { return /does not exist|schema cache|PGRST205|42P01/i.test(String((e && (e.message || e.code)) || e)); }
  function semCol(e) { return /titular_nome|titular_doc|pct_eu|column/i.test(String((e && (e.message || e.details)) || e)); }
  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function erro(e) {
    if (semCol(e) && !semT(e)) { A.avisar("Falta rodar o contas-comuns.sql no Supabase (colunas de titular e divisão). Rode e tente de novo.", "erro"); return; }
    A.avisar(A.msgErro ? A.msgErro(e) : (e && e.message) || String(e), "erro");
  }
  function dataBr(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : ""; }
  function mesBr(m) { var p = String(m).split("-"); return ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][Number(p[1]) - 1] + " de " + p[0]; }
  function ultimoDia(a, m) { return new Date(a, m, 0).getDate(); }
  function iso(a, m, d) { return a + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2); }
  function dataDoMes(a, m, dia) { return iso(a, m, Math.min(dia, ultimoDia(a, m))); }
  function somaMeses(a, m, n) { var t = a * 12 + (m - 1) + n; return [Math.floor(t / 12), (t % 12) + 1]; }
  function dias(a, b) { return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  function fimMes(m) { var p = m.split("-"); return iso(Number(p[0]), Number(p[1]), ultimoDia(Number(p[0]), Number(p[1]))); }
  function pctDe(x) { var p = x.pct_eu === null || x.pct_eu === undefined || x.pct_eu === "" ? pctPadrao : Number(x.pct_eu); return p >= 0 && p <= 100 ? p : 50; }
  function partes(x, valor) { var v = valor === undefined ? Number(x.valor) : Number(valor), p = pctDe(x), a = r2(v * p / 100); return { eu: a, el: r2(v - a), p: p }; }
  function docFmt(d) {
    var n = String(d || "").replace(/\D/g, "");
    if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
    return String(d || "").trim();
  }
  function situacao(x) {
    if (x.pago_em) return { txt: "✔ paga em " + dataBr(x.pago_em), cor: "#1b7f3b" };
    var d = dias(hoje(), x.vencimento), vb = dataBr(x.vencimento);
    if (d < 0) return { txt: "⚠ venceu em " + vb + " — " + (-d) + " dia" + (d === -1 ? "" : "s") + " de atraso", cor: "#c0392b" };
    if (d === 0) return { txt: "🔴 vence HOJE (" + vb + ")", cor: "#c0392b" };
    return { txt: "vence em " + vb + " (" + (d === 1 ? "amanhã" : "em " + d + " dias") + ")", cor: d <= 3 ? "#b7791f" : "#555" };
  }

  // ---------- dados ----------
  function carregar(depois) {
    var ini = mes + "-01", fim = fimMes(mes);
    Promise.all([
      run(P.sb.from("contas_casa_modelos").select("*").eq("pessoa", "casa").order("nome").limit(300)),
      run(P.sb.from("contas_casa").select("*").eq("pessoa", "casa").gte("vencimento", ini).lte("vencimento", fim).order("vencimento").limit(500)),
      run(P.sb.from("contas_casa").select("*").eq("pessoa", "casa").lt("vencimento", hoje()).order("vencimento").limit(500)),
      Promise.resolve(P.sb.from("app_config").select("valor").eq("chave", "contas_comuns_config").maybeSingle()).then(function (q) { return q && !q.error ? q.data : null; }).catch(function () { return null; }),
      Promise.resolve(P.sb.from("contas_casa").select("*").eq("pessoa", "casa").order("vencimento", { ascending: false }).limit(200)).then(function (q) { return q && !q.error ? q.data || [] : []; }).catch(function () { return []; })
    ]).then(function (r) {
      modelos = r[0].data || []; lista = r[1].data || []; atrasadas = (r[2].data || []).filter(function (x) { return !x.pago_em; }); semTab = false;
      var cfg = r[3] && r[3].valor; pctPadrao = cfg && Number(cfg.pct_eu) >= 0 && Number(cfg.pct_eu) <= 100 ? Number(cfg.pct_eu) : 50;
      var vistos = {}; titulares = [];
      r[4].forEach(function (x) { if (x.titular_nome) { var k = x.titular_nome + "|" + (x.titular_doc || ""); if (!vistos[k]) { vistos[k] = 1; titulares.push({ nome: x.titular_nome, doc: x.titular_doc || "" }); } } });
    }).catch(function (e) { modelos = []; lista = []; atrasadas = []; semTab = semT(e); if (!semTab) erro(e); }).then(depois);
  }
  function recarregar(c) { carregar(function () { desenhar(c); if (aoMudar) aoMudar(); }); }
  function instancia(m, venc) {
    var o = { modelo_id: m.id, nome: m.nome, categoria: m.categoria || null, pessoa: "casa", valor: r2(m.valor), vencimento: venc, avisar_dias: m.avisar_dias };
    if (m.titular_nome) o.titular_nome = m.titular_nome; if (m.titular_doc) o.titular_doc = m.titular_doc;
    if (m.pct_eu !== null && m.pct_eu !== undefined) o.pct_eu = m.pct_eu;
    return o;
  }

  // ---------- tela ----------
  // ver(c, ctx) = aba sozinha; ver(c, ctx, { mes, aoMudar }) = seção dentro de 🏠 Contas de casa (usa o mês de lá)
  function ver(c, ctx, op) {
    P = ctx; embutido = !!op; aoMudar = op && op.aoMudar || null; mes = op && op.mes ? op.mes : (mes || hoje().slice(0, 7));
    c.innerHTML = (embutido ? "" : '<div class="cab-secao"><h2>🏡 Contas comuns</h2></div>') + '<div class="cartao vazio">Carregando...</div>';
    carregar(function () { desenhar(c); });
  }
  function kpi(t, v, cor) { return '<div><div class="peq mudo">' + t + '</div><b style="font-size:1.15em;' + (cor ? "color:" + cor : "") + '">' + v + "</b></div>"; }
  function cartao(x) {
    var s = situacao(x), pt = partes(x, x.pago_em && x.valor_pago !== null && x.valor_pago !== undefined ? x.valor_pago : x.valor);
    return '<div class="cartao" style="border-left:8px solid #15803d;background:rgba(21,128,61,.07)"><div class="linha" style="gap:8px;flex-wrap:wrap"><div style="flex:1;min-width:200px"><b>' + esc(x.nome) + "</b>" + (x.modelo_id ? ' <span class="peq mudo">· conta fixa</span>' : "") +
      '<br><span class="peq mudo">' + esc(x.categoria || "Outros") + " · <b>📅 dia " + Number(String(x.vencimento).slice(8, 10)) + "</b></span>" +
      (x.titular_nome ? '<br><span class="peq">👤 Titular: <b>' + esc(x.titular_nome) + "</b>" + (x.titular_doc ? " · " + esc(docFmt(x.titular_doc)) : "") + "</span>" : "") +
      '<br><span class="peq" style="color:' + s.cor + '"><b>' + esc(s.txt) + "</b></span>" + (x.obs ? '<br><span class="peq mudo">' + esc(x.obs) + "</span>" : "") + "</div>" +
      '<div style="text-align:right"><b>' + din(x.pago_em && x.valor_pago !== null && x.valor_pago !== undefined ? x.valor_pago : x.valor) + '</b><div class="peq mudo">Antônio ' + din(pt.eu) + " (" + pt.p + '%)<br>Elaine ' + din(pt.el) + " (" + (100 - pt.p) + "%)</div></div></div>" +
      '<div class="acoes">' + (x.pago_em ? '<button class="peq" data-cm-des="' + esc(x.id) + '">↩ Desfazer pagamento</button>' : '<button class="peq prim" data-cm-pg="' + esc(x.id) + '">✔ Paguei</button>') + '<button class="peq" data-cm-ed="' + esc(x.id) + '">Editar</button><button class="peq perigo" data-cm-ap="' + esc(x.id) + '">Apagar</button></div></div>';
  }
  function somaPartes(l, usaPago) {
    var t = { tot: 0, eu: 0, el: 0 };
    l.forEach(function (x) { var v = usaPago ? (Number(x.valor_pago) || Number(x.valor) || 0) : Number(x.valor) || 0, p = partes(x, v); t.tot += v; t.eu += p.eu; t.el += p.el; });
    return { tot: r2(t.tot), eu: r2(t.eu), el: r2(t.el) };
  }
  function resumoTexto() {
    var ab = lista.filter(function (x) { return !x.pago_em; }), tt = somaPartes(lista, false), ap = somaPartes(ab, false), ant = atrasadas.filter(function (x) { return x.vencimento < mes + "-01"; }), at = somaPartes(ant, false);
    var l = ["🏡 Contas comuns — " + mesBr(mes), "Total do mês: " + din(tt.tot) + " · Antônio " + din(tt.eu) + " · Elaine " + din(tt.el), ""];
    lista.forEach(function (x) { var pt = partes(x); l.push("• dia " + Number(String(x.vencimento).slice(8, 10)) + " — " + x.nome + (x.titular_nome ? " (" + x.titular_nome + ")" : "") + ": " + din(x.valor) + " → Antônio " + din(pt.eu) + " / Elaine " + din(pt.el) + " — " + situacao(x).txt.replace(/^[^\wÀ-ú]+/, "")); });
    l.push("", "A pagar no mês: " + din(ap.tot) + " (Antônio " + din(ap.eu) + " · Elaine " + din(ap.el) + ")");
    if (ant.length) l.push("Atrasadas de meses anteriores: " + din(at.tot) + " (Antônio " + din(at.eu) + " · Elaine " + din(at.el) + ")");
    return l.join("\n");
  }
  function desenhar(c) {
    var tt = somaPartes(lista, false), pg = somaPartes(lista.filter(function (x) { return x.pago_em; }), true), ab = lista.filter(function (x) { return !x.pago_em; }), ap = somaPartes(ab, false), at = somaPartes(atrasadas, false);
    c.innerHTML = '<div class="' + (embutido ? "acoes" : "cab-secao") + '">' + (embutido ? "" : "<h2>🏡 Contas comuns</h2>") + '<span><button class="prim" id="cm-nova"' + (semTab ? " disabled" : "") + '>+ Lançar conta comum</button> <button class="peq" id="cm-braga">🧱 Compras de material (Braga)</button> <button class="peq" id="cm-pct">⚙ Divisão padrão (' + pctPadrao + "% / " + (100 - pctPadrao) + "%)</button></span></div>" +
      (semTab ? '<div class="aviso">Para usar, rode no Supabase o <b>contas-casa.sql</b> (se ainda não rodou) e o <b>contas-comuns.sql</b>, e atualize o app.</div>' : "") +
      '<p class="mudo peq" style="margin-top:-4px">Água, luz, internet, aluguel e outras contas da casa dos dois, <b>separadas das contas pessoais</b>. Cada conta pode ter <b>outro titular</b> (nome e CPF/CNPJ). O que você lançar aqui <b>entra sozinho</b> nas contas de Antônio e de Elaine (em 🏠 Contas de casa), na divisão escolhida.</p>' +
      (atrasadas.length ? '<div class="aviso" style="border-left:4px solid #c0392b"><b>⚠ ' + atrasadas.length + " conta(s) comum(ns) atrasada(s) — " + din(at.tot) + "</b>" + atrasadas.slice(0, 8).map(function (x) { var d = -dias(hoje(), x.vencimento); return '<div class="peq" style="margin-top:3px">' + esc(x.nome) + " — " + din(x.valor) + " — venceu em " + esc(dataBr(x.vencimento)) + " (há " + d + " dia" + (d === 1 ? "" : "s") + ') <button class="peq prim" data-cm-pg="' + esc(x.id) + '">✔ Paguei</button></div>'; }).join("") + "</div>" : "") +
      (embutido ? "" : '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><label style="width:170px">Mês<input type="month" id="cm-mes" value="' + esc(mes) + '"></label></div>') +
      '<div class="cartao"><b>' + esc(mesBr(mes)) + '</b><div class="linha" style="gap:14px;flex-wrap:wrap;margin-top:6px">' + kpi("Total do mês", din(tt.tot)) + kpi("Já pago", din(pg.tot), "#1b7f3b") + kpi("A pagar", din(ap.tot), ap.tot > 0 ? "#b7791f" : "") + "</div>" +
      '<div class="linha" style="gap:14px;flex-wrap:wrap;margin-top:8px"><div class="peq">👤 <b>Antônio</b>: total ' + din(tt.eu) + " · a pagar <b>" + din(ap.eu) + "</b></div><div class=\"peq\">👩 <b>Elaine</b>: total " + din(tt.el) + " · a pagar <b>" + din(ap.el) + "</b></div></div>" +
      '<div class="acoes"><button class="peq" id="cm-cp">📋 Copiar resumo</button><button class="peq" id="cm-sh">📤 Compartilhar</button></div></div>' +
      '<datalist id="cm-cats">' + CATEG.map(function (k) { return '<option value="' + esc(k) + '">'; }).join("") + "</datalist>" +
      (lista.length ? lista.map(cartao).join("") : '<div class="cartao vazio">Nenhuma conta comum neste mês. Toque em + Lançar conta comum.</div>') +
      (modelos.length ? '<details class="cartao"><summary><b>🔁 Contas fixas comuns (' + modelos.filter(function (m) { return m.ativo; }).length + ' ativas)</b></summary>' + modelos.map(function (m) {
        return '<div class="linha" style="gap:8px;flex-wrap:wrap;margin-top:6px;align-items:center"><div style="flex:1;min-width:200px"><b>' + esc(m.nome) + "</b> " + (m.ativo ? "" : '<span class="peq mudo">(parada)</span>') + '<br><span class="peq mudo">' + (m.recorrencia === "anual" ? "todo ano, dia " + m.dia + "/" + m.mes : "todo mês, dia " + m.dia) + " · " + din(m.valor) + (m.titular_nome ? " · titular " + esc(m.titular_nome) : "") + "</span></div>" +
          '<button class="peq" data-cm-mod="' + esc(m.id) + '">' + (m.ativo ? "🛑 Parar" : "▶ Retomar") + "</button></div>";
      }).join("") + "</details>" : "");
    $("#cm-nova", c).onclick = function () { lancar(null, c); };
    if ($("#cm-braga", c)) $("#cm-braga", c).onclick = function () { if (!window.AGE_BRAGA) { A.avisar("Recarregue o app (Ctrl+Shift+R).", "erro"); return; } window.AGE_BRAGA.abrir(P, function () { recarregar(c); }); };
    $("#cm-pct", c).onclick = function () { divisaoPadrao(c); };
    if ($("#cm-mes", c)) $("#cm-mes", c).onchange = function () { if (this.value) { mes = this.value; recarregar(c); } };
    $("#cm-cp", c).onclick = function () { var t = resumoTexto(); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar("Resumo copiado", "ok"); }, function () { window.prompt("Copie:", t); }); else window.prompt("Copie:", t); };
    $("#cm-sh", c).onclick = function () { var t = resumoTexto(); if (navigator.share) navigator.share({ text: t }).catch(function () { /* cancelou */ }); else A.abrirZap("https://wa.me/?text=" + encodeURIComponent(t)); };
    function achar(id) { return lista.concat(atrasadas).filter(function (x) { return x.id === id; })[0]; }
    $$("[data-cm-pg]", c).forEach(function (b) { b.onclick = function () { pagar(achar(b.dataset.cmPg), c); }; });
    $$("[data-cm-des]", c).forEach(function (b) { b.onclick = function () { var x = achar(b.dataset.cmDes); run(P.sb.from("contas_casa").update({ pago_em: null, valor_pago: null }).eq("id", x.id)).then(function () { recarregar(c); }).catch(erro); }; });
    $$("[data-cm-ed]", c).forEach(function (b) { b.onclick = function () { lancar(achar(b.dataset.cmEd), c); }; });
    $$("[data-cm-ap]", c).forEach(function (b) { b.onclick = function () { var x = achar(b.dataset.cmAp); if (!x || !A.confirmar("Apagar a conta “" + x.nome + "” de " + dataBr(x.vencimento) + "? Ela também sai das contas de Antônio e de Elaine.")) return; run(P.sb.from("contas_casa").delete().eq("id", x.id)).then(function () { recarregar(c); }).catch(erro); }; });
    $$("[data-cm-mod]", c).forEach(function (b) { b.onclick = function () { alternarModelo(modelos.filter(function (m) { return m.id === b.dataset.cmMod; })[0], c); }; });
  }

  // ---------- ações ----------
  function pagar(x, c) {
    if (!x) return;
    var j = A.janela('<p style="margin-top:0"><b>' + esc(x.nome) + "</b> — vence em " + esc(dataBr(x.vencimento)) + '</p><div class="linha" style="gap:8px"><label style="width:170px">Valor pago (R$)<input class="pg-v" inputmode="decimal" value="' + f2(x.valor) + '"></label><label style="width:170px">Data do pagamento<input class="pg-d" type="date" value="' + hoje() + '"></label></div>' +
      '<p class="peq mudo">O pagamento vale para a conta toda; a parte de Antônio e a de Elaine ficam como pagas.</p><div class="acoes"><button class="prim" id="pg-ok">✔ Confirmar pagamento</button><button id="pg-x">Cancelar</button></div>', { titulo: "✔ Pagamento", semRascunho: true });
    $("#pg-x", j.el).onclick = function () { j.fechar(); };
    $("#pg-ok", j.el).onclick = function () {
      var v = num($(".pg-v", j.el).value), d = $(".pg-d", j.el).value; if (!d) { A.avisar("Informe a data do pagamento.", "erro"); return; }
      run(P.sb.from("contas_casa").update({ pago_em: d, valor_pago: v }).eq("id", x.id)).then(function () { j.fechar(); recarregar(c); A.avisar("Conta paga", "ok"); }).catch(erro);
    };
  }
  function divisaoPadrao(c) {
    var j = A.janela('<p style="margin-top:0" class="peq">Como cada conta comum é dividida quando você não escolhe outra divisão. Cada conta pode ter a sua própria divisão ao lançar/editar.</p><div class="linha" style="gap:8px;align-items:flex-end"><label style="width:170px">Parte de Antônio (%)<input id="dv-p" inputmode="numeric" value="' + pctPadrao + '"></label><div class="peq" id="dv-el" style="padding-bottom:10px"></div></div>' +
      '<p class="peq mudo">Vale para as contas comuns sem divisão própria, inclusive as já lançadas.</p><div class="acoes"><button class="prim" id="dv-ok">Salvar</button><button id="dv-x">Cancelar</button></div>', { titulo: "⚙ Divisão padrão", semRascunho: true });
    function atual() { var p = Math.round(num($("#dv-p", j.el).value)); $("#dv-el", j.el).textContent = "Elaine: " + (p >= 0 && p <= 100 ? 100 - p : "?") + "%"; }
    $("#dv-p", j.el).oninput = atual; atual();
    $("#dv-x", j.el).onclick = function () { j.fechar(); };
    $("#dv-ok", j.el).onclick = function () {
      var p = Math.round(num($("#dv-p", j.el).value)); if (!(p >= 0 && p <= 100)) { A.avisar("Digite um percentual de 0 a 100.", "erro"); return; }
      run(P.sb.from("app_config").upsert({ chave: "contas_comuns_config", valor: { pct_eu: p }, atualizado_em: new Date().toISOString() }, { onConflict: "chave" })).then(function () { pctPadrao = p; j.fechar(); recarregar(c); A.avisar("Divisão padrão salva", "ok"); }).catch(erro);
    };
  }
  function alternarModelo(m, c) {
    if (!m) return;
    if (m.ativo) {
      if (!A.confirmar("Parar a conta fixa “" + m.nome + "”? Os lançamentos futuros ainda não pagos são apagados; o que já foi pago fica no histórico.")) return;
      run(P.sb.from("contas_casa_modelos").update({ ativo: false }).eq("id", m.id)).then(function () { return run(P.sb.from("contas_casa").select("id,pago_em").eq("modelo_id", m.id).gte("vencimento", hoje())); }).then(function (r) {
        var ids = (r.data || []).filter(function (x) { return !x.pago_em; }).map(function (x) { return x.id; });
        return ids.length ? run(P.sb.from("contas_casa").delete().in("id", ids)) : null;
      }).then(function () { recarregar(c); A.avisar("Conta fixa parada", "ok"); }).catch(erro);
    } else run(P.sb.from("contas_casa_modelos").update({ ativo: true }).eq("id", m.id)).then(function () { recarregar(c); A.avisar("Conta fixa retomada (os vencimentos futuros voltam ao abrir 🏠 Contas de casa)", "ok"); }).catch(erro);
  }
  function lancar(x, c) {
    var m = x && x.modelo_id ? modelos.filter(function (y) { return y.id === x.modelo_id; })[0] : null;
    var j = A.janela('<datalist id="cm-tit">' + titulares.map(function (t) { return '<option value="' + esc(t.nome) + '">'; }).join("") + "</datalist>" +
      '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><label style="flex:2;min-width:200px">Conta<input class="l-nome" maxlength="120" list="cm-cats" placeholder="Ex.: Aluguel, Água, Luz, Internet"></label><label style="width:170px">Tipo<input class="l-cat" list="cm-cats" maxlength="60"></label></div>' +
      '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:6px"><label style="width:150px">Valor (R$)<input class="l-valor" inputmode="decimal"></label><label style="width:170px">Vencimento<input class="l-venc" type="date"></label><label style="width:150px">Avisar antes (dias)<input class="l-av" inputmode="numeric" value="3"></label></div>' +
      '<div class="cartao" style="margin-top:8px"><b>👤 Titular da conta</b> <span class="peq mudo">(quem aparece na conta; pode ser outra pessoa ou empresa, ex.: dono do imóvel)</span><div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:4px"><label style="flex:2;min-width:200px">Nome<input class="l-tn" list="cm-tit" maxlength="120"></label><label style="width:200px">CPF ou CNPJ<input class="l-td" inputmode="numeric" maxlength="20"></label></div></div>' +
      '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:8px"><label style="width:190px">Parte de Antônio (%)<input class="l-pct" inputmode="numeric" placeholder="' + pctPadrao + ' (padrão)"></label><div class="peq" id="l-div" style="padding-bottom:10px"></div></div>' +
      (x ? "" : '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:6px"><label style="width:230px">Repetição<select class="l-rep"><option value="unica">Só esta vez</option><option value="mensal">Todo mês (conta fixa)</option><option value="anual">Todo ano (conta fixa)</option></select></label></div>') +
      (m ? '<label class="marca-linha" style="display:block;margin-top:8px"><input type="checkbox" class="l-todas" checked> Aplicar também nas próximas contas desta conta fixa (as ainda não pagas)</label>' : "") +
      '<label style="display:block;margin-top:6px">Observação<input class="l-obs" maxlength="300"></label><div class="acoes"><button class="prim" id="l-ok">Salvar</button><button id="l-x">Cancelar</button></div>', { titulo: x ? "✏️ Conta comum" : "🏡 Lançar conta comum", larga: true, semRascunho: true });
    var el = j.el;
    if (x) { $(".l-nome", el).value = x.nome; $(".l-cat", el).value = x.categoria || "Outros"; $(".l-valor", el).value = f2(x.valor); $(".l-venc", el).value = x.vencimento; $(".l-av", el).value = x.avisar_dias; $(".l-obs", el).value = x.obs || ""; $(".l-tn", el).value = x.titular_nome || ""; $(".l-td", el).value = docFmt(x.titular_doc); $(".l-pct", el).value = x.pct_eu === null || x.pct_eu === undefined ? "" : x.pct_eu; }
    else { $(".l-cat", el).value = "Outros"; $(".l-venc", el).value = hoje().slice(0, 7) === mes ? hoje() : mes + "-10"; }
    function mostraDiv() {
      var v = num($(".l-valor", el).value), t = $(".l-pct", el).value.trim(), p = t === "" ? pctPadrao : Math.round(num(t));
      $("#l-div", el).innerHTML = p >= 0 && p <= 100 ? "Antônio <b>" + din(v * p / 100) + "</b> · Elaine <b>" + din(v - r2(v * p / 100)) + "</b> (" + (100 - p) + "%)" : '<span style="color:#c0392b">percentual inválido</span>';
    }
    $(".l-valor", el).oninput = mostraDiv; $(".l-pct", el).oninput = mostraDiv; mostraDiv();
    $(".l-tn", el).onchange = function () { var t = titulares.filter(function (y) { return y.nome === $(".l-tn", el).value; })[0]; if (t && !$(".l-td", el).value) $(".l-td", el).value = docFmt(t.doc); };
    $("#l-x", el).onclick = function () { j.fechar(); };
    $("#l-ok", el).onclick = function () {
      var nome = $(".l-nome", el).value.trim(), venc = $(".l-venc", el).value, valor = num($(".l-valor", el).value), av = Math.max(0, Math.min(30, parseInt($(".l-av", el).value, 10) || 0)), cat = $(".l-cat", el).value.trim() || "Outros", obs = $(".l-obs", el).value.trim() || null;
      var tn = $(".l-tn", el).value.trim(), td = $(".l-td", el).value.trim(), dg = td.replace(/\D/g, ""), pt = $(".l-pct", el).value.trim(), pn = pt === "" ? null : Math.round(num(pt));
      if (!nome) { A.avisar("Informe o nome da conta.", "erro"); return; }
      if (!venc) { A.avisar("Informe a data de vencimento.", "erro"); return; }
      if (!(valor > 0)) { A.avisar("Informe o valor da conta.", "erro"); return; }
      if (td && dg.length !== 11 && dg.length !== 14) { A.avisar("CPF deve ter 11 números e CNPJ 14. Confira ou deixe em branco.", "erro"); return; }
      if (pn !== null && !(pn >= 0 && pn <= 100)) { A.avisar("A parte de Antônio deve ser de 0 a 100%.", "erro"); return; }
      var extra = {}; if (tn) extra.titular_nome = tn; if (dg) extra.titular_doc = dg; if (pn !== null) extra.pct_eu = pn;
      var btn = $("#l-ok", el); btn.disabled = true;
      var fim = function () { j.fechar(); recarregar(c); A.avisar("Conta comum salva — já entrou nas contas de Antônio e de Elaine", "ok"); }, falha = function (e) { btn.disabled = false; erro(e); };
      if (x) {
        var upd = Object.assign({ nome: nome, categoria: cat, valor: valor, vencimento: venc, avisar_dias: av, obs: obs, aviso_antes: null, aviso_hoje: null, aviso_atraso: null }, extra);
        // limpar titular/divisão que foram apagados no formulário só se a coluna existir (x já traz a coluna quando o SQL foi rodado)
        if (("titular_nome" in x) || ("titular_doc" in x) || ("pct_eu" in x)) { upd.titular_nome = tn || null; upd.titular_doc = dg || null; upd.pct_eu = pn; }
        run(P.sb.from("contas_casa").update(upd).eq("id", x.id)).then(function () {
          if (m && $(".l-todas", el) && $(".l-todas", el).checked) {
            var cm = { nome: nome, categoria: cat, valor: valor, avisar_dias: av }; if ("titular_nome" in m || "titular_doc" in m || "pct_eu" in m) { cm.titular_nome = tn || null; cm.titular_doc = dg || null; cm.pct_eu = pn; }
            return run(P.sb.from("contas_casa_modelos").update(cm).eq("id", m.id)).then(function () { return run(P.sb.from("contas_casa").select("id,pago_em,vencimento").eq("modelo_id", m.id).gte("vencimento", hoje())); }).then(function (r) {
              var ids = (r.data || []).filter(function (y) { return !y.pago_em && y.id !== x.id; }).map(function (y) { return y.id; }), up2 = { nome: nome, categoria: cat, valor: valor, avisar_dias: av };
              if (cm.titular_nome !== undefined || "titular_nome" in cm) { up2.titular_nome = cm.titular_nome; up2.titular_doc = cm.titular_doc; up2.pct_eu = cm.pct_eu; }
              return ids.length ? run(P.sb.from("contas_casa").update(up2).in("id", ids)) : null;
            });
          }
        }).then(fim).catch(falha);
        return;
      }
      var base = Object.assign({ nome: nome, categoria: cat, pessoa: "casa", valor: valor, avisar_dias: av, obs: obs }, extra), rep = $(".l-rep", el).value, p = venc.split("-").map(Number);
      var datas = [venc]; if (rep === "mensal") { datas = []; for (var q = 0; q <= MESES_FUTURO; q++) { var aq = somaMeses(p[0], p[1], q); datas.push(dataDoMes(aq[0], aq[1], p[2])); } }
      var antes = window.AGE_CASA && window.AGE_CASA._repetida ? window.AGE_CASA._repetida(nome, datas, valor) : Promise.resolve(null);
      antes.then(function (d) { if (d) { btn.disabled = false; A.avisar("Essa conta já está lançada: “" + d.nome + "” de " + dataBr(d.vencimento) + " — " + din(d.valor) + ". Não lancei de novo.", "erro"); return; } gravar(); }); return;
      function gravar() {
      if (rep === "mensal" || rep === "anual") {
        run(P.sb.from("contas_casa_modelos").insert(Object.assign({ nome: nome, categoria: cat, pessoa: "casa", valor: valor, dia: p[2], mes: rep === "anual" ? p[1] : null, recorrencia: rep, avisar_dias: av, ativo: true, obs: obs }, extra)).select()).then(function (r) {
          var md = (r.data || [])[0], lote = [];
          if (rep === "mensal") for (var n = 0; n <= MESES_FUTURO; n++) { var am = somaMeses(p[0], p[1], n); lote.push(Object.assign({ modelo_id: md.id, vencimento: dataDoMes(am[0], am[1], p[2]) }, base)); }
          else for (var k = 0; k <= ANOS_FUTURO; k++) lote.push(Object.assign({ modelo_id: md.id, vencimento: dataDoMes(p[0] + k, p[1], p[2]) }, base));
          return run(P.sb.from("contas_casa").insert(lote));
        }).then(fim).catch(falha);
      } else run(P.sb.from("contas_casa").insert(Object.assign({ vencimento: venc }, base))).then(fim).catch(falha);
      }
    };
  }

  window.AGE_COMUNS = { ver: ver, _partes: partes, _resumo: resumoTexto, _instancia: instancia };
})();
