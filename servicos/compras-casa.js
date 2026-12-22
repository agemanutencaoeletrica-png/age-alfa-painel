// Painel do dono — 🧱 COMPRAS DE MATERIAL DA CASA (ex.: Depósito do Braga, compra avulsa paga no fim do mês). CASA, não firma.
// Cada nota vira uma conta COMUM (tabela contas_casa, pessoa = 'casa'): entra sozinha na divisão 50/50 de 🏠 Contas de casa e fica
// fora de 🧾 Compras e de qualquer soma da firma. Nota com o CNPJ da AGE é recusada ("vai em 🧾 Compras").
// Pagamento do fiado: um comprovante (Pix, mesmo pago pela conta da AGE) baixa várias notas de uma vez; a soma tem que fechar.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, depois = null;
  var MARCA = "[braga]", LOJA = "Depósito do Braga", DIA_FIADO = 5;

  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function din(v) { return A.dinheiro(Number(v) || 0); }
  function num(t) { return A.lerNumero(t) || 0; }
  function hoje() { return A.isoLocal(new Date()); }
  function dataBr(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : ""; }
  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function erro(e) { A.avisar(A.msgErro ? A.msgErro(e) : (e && e.message) || String(e), "erro"); }
  function dig(x) { return String(x || "").replace(/\D/g, ""); }
  function fiado(dataCompra) {   // paga no dia 5 do mês seguinte ao da compra
    var d = dataCompra ? new Date(dataCompra + "T12:00:00") : new Date();
    return A.isoLocal(new Date(d.getFullYear(), d.getMonth() + 1, DIA_FIADO));
  }
  function ehDaFirma(txt) { return window.AGE_CASA && window.AGE_CASA._ehDaFirma ? window.AGE_CASA._ehDaFirma(txt) : false; }
  function mudou() { if (typeof depois === "function") { try { depois(); } catch (e) { /* tela já fechada */ } } }

  // comprovante de Pix (Itaú SISPAG, Sicoob, etc.): valor, data, ID, quem pagou e quem recebeu
  function lerComp(txt) {
    var t = String(txt || "").replace(/\r/g, ""), px = window.AGE_PAG && window.AGE_PAG.lerPix ? window.AGE_PAG.lerPix(t) || {} : {};
    var ls = t.split("\n").map(function (x) { return x.trim(); }).filter(Boolean), r = { valor: Number(px.valor) || 0, data: px.data || "", hora: px.hora || "", id: px.id || "", favorecido: px.favorecido || "", pagador: px.pagador || "" };
    for (var i = 0; i < ls.length - 1; i++) {
      if (!r.pagador && /^(de|pagador)$/i.test(ls[i])) r.pagador = ls[i + 1];
      if (!r.favorecido && /^(para|recebedor|favorecido)$/i.test(ls[i])) r.favorecido = ls[i + 1];
    }
    if (!r.valor) return null;
    r.firma = ehDaFirma(t);
    return r;
  }
  function abertas() {
    return run(P.sb.from("contas_casa").select("*").eq("pessoa", "casa").order("vencimento", { ascending: true }).limit(2000)).then(function (r) {
      return (r.data || []).filter(function (x) { return String(x.obs || "").indexOf(MARCA) >= 0; });
    });
  }
  // nota repetida: mesmo nº + valor, ou mesma chave de acesso, ou mesmo dia + valor + loja
  function repetida(todas, o) {
    return todas.filter(function (x) {
      var ob = String(x.obs || "");
      if (o.chave && ob.indexOf(o.chave) >= 0) return true;
      if (o.nf && Math.abs(Number(x.valor) - o.valor) < 0.01 && new RegExp("NF\\s*" + o.nf.replace(/[^0-9A-Za-z]/g, "") + "(?!\\d)").test(ob)) return true;
      return !o.nf && !o.chave && Math.abs(Number(x.valor) - o.valor) < 0.01 && ob.indexOf("emitida " + dataBr(o.data)) >= 0;
    })[0] || null;
  }

  // ---------- lançar nota ----------
  function lancarNota(pre) {
    pre = pre || {};
    var j = A.janela('<p class="peq mudo">Compra de material da <b>casa</b> (dividida entre você e a Elaine). Nota da firma vai em 🧾 Compras, não aqui.</p>' +
      '<div class="acoes"><button type="button" id="bg-ler">📄 Ler nota (foto ou PDF)</button><input type="file" id="bg-arq" accept="image/*,application/pdf,.xml,text/xml" hidden></div><div id="bg-av"></div>' +
      '<div class="duas"><div><label for="bg-loja">Loja</label><input id="bg-loja" maxlength="120" value="' + esc(pre.loja || LOJA) + '"></div><div><label for="bg-cnpj">CNPJ da loja</label><input id="bg-cnpj" maxlength="20" value="' + esc(pre.cnpj || "") + '"></div></div>' +
      '<div class="duas"><div><label for="bg-nf">Nº da nota</label><input id="bg-nf" maxlength="30" value="' + esc(pre.nf || "") + '"></div><div><label for="bg-data">Data da compra</label><input type="date" id="bg-data" value="' + esc(pre.data || hoje()) + '"></div></div>' +
      '<div class="duas"><div><label for="bg-valor">Valor da nota (R$) *</label><input id="bg-valor" inputmode="decimal" value="' + (pre.valor ? esc(String(pre.valor).replace(".", ",")) : "") + '"></div><div><label for="bg-venc">Paga em (padrão: dia ' + DIA_FIADO + ' do mês seguinte)</label><input type="date" id="bg-venc" value="' + esc(pre.venc || fiado(pre.data)) + '"></div></div>' +
      '<label for="bg-desc">Material / obra</label><input id="bg-desc" maxlength="200" placeholder="Ex.: reforma da casa de aluguel" value="' + esc(pre.desc || "") + '">' +
      '<input type="hidden" id="bg-chave" value="' + esc(pre.chave || "") + '">' +
      '<p class="peq mudo">Confira antes de salvar. O arquivo não é guardado, só os dados. A divisão segue o padrão de 🏡 Contas comuns.</p>' +
      '<div id="bg-msg" class="peq" style="color:var(--perigo,#c0392b)"></div><div class="acoes"><button class="prim" id="bg-ok">💾 Salvar nota</button><button id="bg-x">Cancelar</button></div>',
      { titulo: "🧱 Nota de material (casa)", larga: true, fixa: true });
    var msg = function (t) { $("#bg-msg", j.el).textContent = t || ""; };
    $("#bg-x", j.el).onclick = function () { j.fechar(); };
    $("#bg-ler", j.el).onclick = function () { $("#bg-arq", j.el).click(); };
    $("#bg-data", j.el).onchange = function () { $("#bg-venc", j.el).value = fiado($("#bg-data", j.el).value); };
    $("#bg-arq", j.el).onchange = function (ev) {
      var f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (!f) return;
      var av = $("#bg-av", j.el); av.innerHTML = '<div class="aviso">🔎 Lendo a nota...</div>';
      window.AGE_COMPRAS.lerUmaNota(f, function (t) { av.innerHTML = '<div class="aviso">' + esc(t) + "</div>"; }).then(function (r) {
        var d = r.dados || {}, bruto = String(r.bruto || "");
        if (bruto && ehDaFirma(bruto)) { av.innerHTML = '<div class="aviso" style="border-color:var(--perigo,#c0392b)">🏢 Esta nota está no CNPJ da <b>FIRMA</b>: tudo da firma fica na firma. Lance em 🧾 Compras. Não preenchi nada aqui.</div>'; return; }
        if (d.fornecedor) $("#bg-loja", j.el).value = d.fornecedor; if (d.cnpj) $("#bg-cnpj", j.el).value = d.cnpj;
        if (d.numero) $("#bg-nf", j.el).value = d.numero; if (d.chave) $("#bg-chave", j.el).value = d.chave;
        if (d.data) { $("#bg-data", j.el).value = d.data; $("#bg-venc", j.el).value = fiado(d.data); }
        if (d.valor) $("#bg-valor", j.el).value = d.valor;
        if (!d.itens || !d.itens.length) { /* sem itens: descrição à mão */ } else if (!$("#bg-desc", j.el).value) $("#bg-desc", j.el).value = d.itens.slice(0, 3).map(function (i) { return i.desc || i.nome || ""; }).filter(Boolean).join(", ").slice(0, 200);
        av.innerHTML = '<div class="aviso ok">✔ Nota lida: <b>confira</b> os campos abaixo.' + (d.valor ? "" : " Não achei o valor total: digite.") + (bruto ? "" : " (XML: não deu para conferir o CNPJ do destinatário; confira se a nota está no seu CPF.)") + "</div>";
      }).catch(function (e) { av.innerHTML = '<div class="aviso" style="border-color:var(--perigo,#c0392b)">' + esc(A.msgErro ? A.msgErro(e) : e.message) + " Digite à mão.</div>"; });
    };
    $("#bg-ok", j.el).onclick = function () {
      var loja = $("#bg-loja", j.el).value.trim(), nf = $("#bg-nf", j.el).value.trim(), data = $("#bg-data", j.el).value, valor = r2(num($("#bg-valor", j.el).value)),
        venc = $("#bg-venc", j.el).value, desc = $("#bg-desc", j.el).value.trim(), chave = $("#bg-chave", j.el).value.trim(), cnpj = dig($("#bg-cnpj", j.el).value);
      if (!loja || !(valor > 0) || !data || !venc) { msg("Informe loja, data, valor e quando paga."); return; }
      if (ehDaFirma(cnpj)) { msg("🏢 Este CNPJ é o da FIRMA. Compra da firma vai em 🧾 Compras."); return; }
      $("#bg-ok", j.el).disabled = true;
      abertas().then(function (todas) {
        var rep = repetida(todas, { nf: nf, valor: valor, chave: chave, data: data });
        if (rep) { $("#bg-ok", j.el).disabled = false; msg("⚠️ Esta nota já foi lançada (" + rep.nome + ", " + din(rep.valor) + "). Não lanço duas vezes."); return; }
        var obs = MARCA + " 🧱 Compra de material (fiado)" + (nf ? " · NF " + nf : "") + " · emitida " + dataBr(data) + (desc ? " · " + desc : "") + (chave ? " · chave " + chave : "");
        var linha = { nome: "Braga — " + (nf ? "NF " + nf : "compra " + dataBr(data)), categoria: "Moradia", pessoa: "casa", valor: valor, vencimento: venc, avisar_dias: 3, obs: obs.slice(0, 500), titular_nome: loja };
        if (cnpj.length === 11 || cnpj.length === 14) linha.titular_doc = cnpj;
        return run(P.sb.from("contas_casa").insert(linha)).then(function () { j.fechar(); A.avisar("✔ Nota lançada nas contas comuns: " + din(valor), "ok"); mudou(); });
      }).catch(function (e) { $("#bg-ok", j.el).disabled = false; erro(e); });
    };
  }

  // ---------- pagar o fiado com um comprovante ----------
  function pagar(compPre) {
    var j = A.janela('<div id="pg-corpo" class="peq">🔎 Carregando as notas em aberto...</div>', { titulo: "💸 Paguei o fiado (compras da casa)", larga: true, fixa: true });
    abertas().then(function (todas) {
      var ab = todas.filter(function (x) { return !x.pago_em; });
      $("#pg-corpo", j.el).innerHTML =
        '<p class="mudo">Marque as notas que este pagamento cobriu. <b>A soma das notas tem que ser igual ao valor pago.</b> Pagou pela conta da AGE? Tudo bem: o gasto continua sendo da casa.</p>' +
        '<div class="acoes"><button type="button" id="pg-ler">📄 Ler comprovante (foto ou PDF)</button><input type="file" id="pg-arq" accept="image/*,application/pdf,.docx" hidden></div><div id="pg-av"></div>' +
        '<div class="duas"><div><label for="pg-valor">Valor pago (R$) *</label><input id="pg-valor" inputmode="decimal"></div><div><label for="pg-data">Pago em *</label><input type="date" id="pg-data" value="' + hoje() + '"></div></div>' +
        '<label for="pg-id">ID da transação (do comprovante)</label><input id="pg-id" maxlength="80">' +
        '<label class="marca-linha"><input type="checkbox" id="pg-firma"> Pago pela conta da AGE (gasto da casa)</label>' +
        '<div id="pg-lista" style="margin-top:8px">' + (ab.length ? ab.map(function (x) {
          return '<label class="marca-linha" style="font-weight:400;display:block"><input type="checkbox" class="pg-n" value="' + esc(x.id) + '" data-v="' + Number(x.valor) + '"> <b>' + esc(x.nome) + "</b> · " + din(x.valor) + " · vence " + dataBr(x.vencimento) + (x.obs ? ' <span class="mudo peq">' + esc(String(x.obs).replace(MARCA, "").slice(0, 90)) + "</span>" : "") + "</label>";
        }).join("") : '<div class="mudo peq">Nenhuma nota do Braga em aberto. Se o pagamento já foi feito e a nota ainda não chegou, use o botão abaixo.</div>') + "</div>" +
        '<div id="pg-soma" class="peq" style="margin:6px 0"></div><div id="pg-msg" class="peq" style="color:var(--perigo,#c0392b)"></div>' +
        '<div class="acoes"><button class="prim" id="pg-ok"' + (ab.length ? "" : " disabled") + '>✔ Dar baixa nas notas marcadas</button><button id="pg-sem">➕ Sem nota ainda: lançar como compra já paga</button><button id="pg-x">Fechar</button></div>';
      var msg = function (t) { $("#pg-msg", j.el).textContent = t || ""; };
      var soma = function () {
        var s = 0; $$(".pg-n:checked", j.el).forEach(function (c) { s += Number(c.dataset.v); }); s = r2(s);
        var v = r2(num($("#pg-valor", j.el).value)), ok = v > 0 && Math.abs(s - v) < 0.01;
        $("#pg-soma", j.el).innerHTML = "Notas marcadas: <b>" + din(s) + "</b> · valor pago: <b>" + din(v) + "</b> " + (s === 0 ? "" : ok ? "✔ fecha" : '<span style="color:var(--perigo,#c0392b)">não fecha (diferença ' + din(Math.abs(s - v)) + ")</span>");
        return { s: s, v: v, ok: ok };
      };
      $$(".pg-n", j.el).forEach(function (c) { c.onchange = soma; }); $("#pg-valor", j.el).oninput = soma; soma();
      $("#pg-x", j.el).onclick = function () { j.fechar(); };
      var aplicar = function (cp) {
        if (!cp) return;
        if (cp.valor) $("#pg-valor", j.el).value = cp.valor; if (cp.data) $("#pg-data", j.el).value = cp.data; if (cp.id) $("#pg-id", j.el).value = cp.id;
        if (cp.firma) $("#pg-firma", j.el).checked = true;
        // sugere as notas cuja soma fecha com o valor (uma nota igual, ou todas)
        var un = ab.filter(function (x) { return Math.abs(Number(x.valor) - cp.valor) < 0.01; });
        if (un.length === 1) { $$(".pg-n", j.el).forEach(function (c) { c.checked = c.value === un[0].id; }); }
        else if (ab.length && Math.abs(r2(ab.reduce(function (t, x) { return t + Number(x.valor); }, 0)) - cp.valor) < 0.01) { $$(".pg-n", j.el).forEach(function (c) { c.checked = true; }); }
        soma();
        var av = $("#pg-av", j.el), quem = String(cp.favorecido || "");
        av.innerHTML = '<div class="aviso ok">✔ Comprovante lido: ' + din(cp.valor) + (quem ? " para <b>" + esc(quem) + "</b>" : "") + ". <b>Confira</b> e marque as notas." + (/braga/i.test(quem) ? "" : ' <b>O recebedor não parece ser o Braga: confira.</b>') + "</div>";
      };
      $("#pg-ler", j.el).onclick = function () { $("#pg-arq", j.el).click(); };
      $("#pg-arq", j.el).onchange = function (ev) {
        var f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (!f) return;
        $("#pg-av", j.el).innerHTML = '<div class="aviso">🔎 Lendo o comprovante...</div>';
        window.AGE_PAG.lerArquivo(f).then(function (r) {
          var cp = lerComp(r.texto || ""); if (!cp) { $("#pg-av", j.el).innerHTML = '<div class="aviso" style="border-color:var(--perigo,#c0392b)">Não reconheci um comprovante de Pix. Digite o valor, a data e o ID.</div>'; return; }
          aplicar(cp);
        }).catch(function (e) { $("#pg-av", j.el).innerHTML = '<div class="aviso" style="border-color:var(--perigo,#c0392b)">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</div>"; });
      };
      var dupId = function (id) { return id ? todas.filter(function (x) { return String(x.obs || "").indexOf(id) >= 0; })[0] : null; };
      var nota = function (id, d, firma) { return " · Pix" + (id ? " " + id : "") + " em " + dataBr(d) + (firma ? " · pago pela conta da AGE" : ""); };
      $("#pg-ok", j.el).onclick = function () {
        var s = soma(), d = $("#pg-data", j.el).value, id = $("#pg-id", j.el).value.trim(), firma = $("#pg-firma", j.el).checked;
        var sel = $$(".pg-n:checked", j.el).map(function (c) { return c.value; });
        if (!sel.length) { msg("Marque ao menos uma nota."); return; }
        if (!d || !s.ok) { msg("A soma das notas marcadas tem que ser igual ao valor pago (e a data é obrigatória)."); return; }
        var dp = dupId(id); if (dp) { msg("⚠️ Este comprovante já foi lançado (" + dp.nome + "). Não lanço duas vezes."); return; }
        $("#pg-ok", j.el).disabled = true;
        Promise.all(sel.map(function (sid) {
          var x = ab.filter(function (y) { return y.id === sid; })[0];
          return run(P.sb.from("contas_casa").update({ pago_em: d, valor_pago: Number(x.valor), obs: (String(x.obs || "") + nota(id, d, firma)).slice(0, 500) }).eq("id", sid));
        })).then(function () { j.fechar(); A.avisar("✔ " + sel.length + " nota(s) paga(s): " + din(s.v), "ok"); mudou(); }).catch(function (e) { $("#pg-ok", j.el).disabled = false; erro(e); });
      };
      $("#pg-sem", j.el).onclick = function () {
        var v = r2(num($("#pg-valor", j.el).value)), d = $("#pg-data", j.el).value, id = $("#pg-id", j.el).value.trim(), firma = $("#pg-firma", j.el).checked;
        if (!(v > 0) || !d) { msg("Informe o valor pago e a data."); return; }
        var dp = dupId(id); if (dp) { msg("⚠️ Este comprovante já foi lançado (" + dp.nome + "). Não lanço duas vezes."); return; }
        $("#pg-sem", j.el).disabled = true;
        run(P.sb.from("contas_casa").insert({ nome: "Braga — compras pagas em " + dataBr(d) + " (sem nota)", categoria: "Moradia", pessoa: "casa", valor: v, vencimento: d, pago_em: d, valor_pago: v, avisar_dias: 3,
          obs: (MARCA + " 🧱 Compra de material já paga, nota ainda não lançada" + nota(id, d, firma)).slice(0, 500), titular_nome: LOJA }))
          .then(function () { j.fechar(); A.avisar("✔ Lançado como compra já paga: " + din(v), "ok"); mudou(); }).catch(function (e) { $("#pg-sem", j.el).disabled = false; erro(e); });
      };
      if (compPre) aplicar(compPre);
    }).catch(function (e) { $("#pg-corpo", j.el).innerHTML = '<span style="color:var(--perigo,#c0392b)">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</span>"; });
  }

  function abrir(Pctx, aoMudar) {
    P = Pctx; depois = aoMudar;
    var j = A.janela('<p class="peq mudo">Compras de material da <b>casa</b> (ex.: Depósito do Braga). Ficam nas <b>Contas comuns</b>, divididas entre você e a Elaine, e <b>não entram em nada da firma</b>.</p>' +
      '<div class="acoes"><button class="prim" id="bg-n">📄 Lançar nota (ler ou digitar)</button><button class="prim" id="bg-p">💸 Paguei o fiado (comprovante)</button></div><div id="bg-lista"></div><div class="acoes"><button id="bg-f">Fechar</button></div>', { titulo: "🧱 Compras de material (casa)", larga: true });
    $("#bg-f", j.el).onclick = function () { j.fechar(); };
    $("#bg-n", j.el).onclick = function () { j.fechar(); lancarNota(); };
    $("#bg-p", j.el).onclick = function () { j.fechar(); pagar(); };
    abertas().then(function (todas) {
      var ab = todas.filter(function (x) { return !x.pago_em; }), t = r2(ab.reduce(function (s, x) { return s + Number(x.valor); }, 0));
      $("#bg-lista", j.el).innerHTML = ab.length ? '<div class="aviso">📒 A pagar do Braga: <b>' + din(t) + "</b> em " + ab.length + " nota(s)</div>" + ab.map(function (x) {
        return '<div class="peq">• ' + esc(x.nome) + " · " + din(x.valor) + " · vence " + dataBr(x.vencimento) + "</div>";
      }).join("") : '<div class="mudo peq">Nenhuma nota do Braga em aberto.</div>';
    }).catch(function () { /* sem lista */ });
  }

  window.AGE_BRAGA = { abrir: abrir, pagar: function (Pctx, cp, aoMudar) { P = Pctx; depois = aoMudar; pagar(cp); }, _repetida: repetida, _fiado: fiado };
})();
