// 📞 Telefones das lojas: o dono joga a lista (PDF, foto, Word ou texto colado) e cada telefone vai para a sua loja (pelo nº da loja ou pelo nome).
// Grava em lojas.telefone e nas obras/serviços da loja (o app do funcionário lê obras.telefone e mostra "Ligar"). Sem SQL novo.
// O arquivo não é guardado; só os telefones. Sempre abre a conferência (campos editáveis) antes de salvar.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;

  function semAc(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function digs(t) { return String(t || "").replace(/\D/g, ""); }
  function fmt(t) {
    var d = digs(t);
    if (d.length === 11) return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    if (d.length === 10) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    if (d.length === 9) return d.slice(0, 5) + "-" + d.slice(5);
    if (d.length === 8) return d.slice(0, 4) + "-" + d.slice(4);
    return String(t || "").trim();
  }
  // telefones de uma linha: (31) 3333-4444 · 31 99999-8888 · 3333-4444 · 0800 não (só números comuns de loja)
  var RE_TEL = /(?:\(\s*\d{2}\s*\)|(?<![\d])\d{2}(?=[\s.-]*9?\d{4}[\s.-]?\d{4}(?!\d)))[\s.-]*9?\d{4}[\s.-]?\d{4}(?!\d)|(?<![\d-])9?\d{4}-\d{4}(?!\d)/g;
  function acharTels(linha) {
    var r = [], m, vistos = {};
    RE_TEL.lastIndex = 0;
    while ((m = RE_TEL.exec(linha))) {
      var d = digs(m[0]);
      if (d.length < 8 || d.length > 11 || vistos[d]) continue;
      vistos[d] = 1; r.push({ txt: m[0], ini: m.index, fim: m.index + m[0].length });
    }
    return r;
  }
  function tirar(linha, tels) {
    var t = linha;
    tels.slice().sort(function (a, b) { return b.ini - a.ini; }).forEach(function (x) { t = t.slice(0, x.ini) + " " + t.slice(x.fim); });
    return t;
  }
  function numLoja(restante) {
    var t = restante.trim(), m;
    if ((m = /\blojas?\s*(?:n[º°o.]*\s*)?0*(\d{1,4})\b/i.exec(t))) return m[1];
    if ((m = /^[\s|;,.\-–—:#]*0*(\d{1,4})(?!\d)/.exec(t))) return m[1];
    return "";
  }
  function achaLoja(lojas, num, linha) {
    if (num) {
      var n = String(parseInt(num, 10)), c = lojas.filter(function (l) { return l.codigo && String(parseInt(digs(l.codigo), 10)) === n; });
      var lj = c.filter(function (l) { return (l.tipo || "loja") === "loja"; });
      if (lj.length === 1) return { loja: lj[0] };
      if (c.length === 1) return { loja: c[0] };
      if (c.length > 1) return { amb: c };
    }
    var ln = " " + semAc(linha) + " ", ach = lojas.filter(function (l) { var nm = semAc(l.nome); return nm.length >= 8 && ln.indexOf(" " + nm + " ") >= 0; });
    if (ach.length === 1) return { loja: ach[0] };
    if (ach.length > 1) return { amb: ach };
    return null;
  }
  // texto → [{ num, tel, tels, linha, loja, amb }]
  function ler(texto, lojas) {
    var linhas = String(texto || "").replace(/\r/g, "\n").split("\n").map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    var out = [], pend = null;
    linhas.forEach(function (ln) {
      var tels = acharTels(ln), resto = tirar(ln, tels), num = numLoja(resto);
      if (tels.length) {
        var alvo = num || !pend ? { num: num, linha: ln } : pend;
        var ref = alvo.linha + (alvo === pend ? " ⏎ " + ln : "");
        var a = achaLoja(lojas, alvo.num || num, alvo === pend ? pend.linha + " " + resto : resto);
        out.push({ num: alvo.num || num || "", tels: tels.map(function (x) { return fmt(x.txt); }), linha: ref, loja: a && a.loja || null, amb: a && a.amb || null });
        pend = null;
      } else if (num || achaLoja(lojas, "", ln)) {
        pend = { num: num, linha: ln };
      } else if (pend) { pend.linha += " " + ln; }
    });
    // mesma loja duas vezes: fica a 1ª; as demais viram aviso
    return out;
  }

  function abrir(P) {
    var S = P.S, sb = P.sb, q = P.q;
    var j = A.janela(
      '<p class="peq mudo">Envie a lista de telefones (PDF, foto, Word ou texto). O app lê o <b>nº da loja</b> (ou o nome) e o <b>telefone</b> de cada linha e leva para a loja certa. Você confere antes de salvar. O arquivo não é guardado.</p>' +
      '<div class="acoes"><button class="prim grande" id="tl-arq">📎 Escolher PDF, foto ou Word</button></div>' +
      '<input type="file" id="tl-in" class="oculto" multiple accept="application/pdf,image/*,.docx,.txt,.csv">' +
      '<label for="tl-txt">…ou cole o texto aqui</label><textarea id="tl-txt" rows="4" placeholder="Ex.: 320 - (31) 3333-4444"></textarea>' +
      '<div class="acoes"><button id="tl-ler">Ler o texto colado</button></div><div id="tl-st" class="peq mudo"></div><div id="tl-res"></div>',
      { titulo: "📞 Telefones das lojas", fixa: true });
    var el = j.el, st = $("#tl-st", el), res = $("#tl-res", el);

    function conferir(itens, nome) {
      var lojas = S.lojas.filter(function (l) { return l.ativo !== false; }), vistos = {}, rows = [], sem = [];
      itens.forEach(function (it) {
        if (!it.loja) { sem.push(it); return; }
        if (vistos[it.loja.id]) { it.rep = true; sem.push(it); return; }
        vistos[it.loja.id] = 1; rows.push(it);
      });
      var novos = 0, iguais = 0;
      rows.forEach(function (it) {
        var atual = digs(it.loja.telefone), novo = digs(it.tels[0]);
        it.estado = !atual ? "novo" : atual === novo ? "igual" : "muda";
        if (it.estado === "novo") novos++; else if (it.estado === "igual") iguais++;
      });
      var h = "<p>" + (nome ? "<b>" + esc(nome) + "</b>: " : "") + "<b>" + rows.length + "</b> loja" + (rows.length === 1 ? "" : "s") + " com telefone · " + novos + " nova" + (novos === 1 ? "" : "s") + " · " + (rows.length - novos - iguais) + " mudam · " + iguais + " já estão iguais.</p>";
      h += '<p class="peq"><b>Confira antes de salvar.</b> O telefone é editável; desmarque o que estiver errado.</p>';
      h += '<div style="max-height:320px;overflow:auto"><table class="peq" style="width:100%"><thead><tr><th></th><th>Loja</th><th>Telefone</th><th>Hoje</th></tr></thead><tbody>' + rows.map(function (it, i) {
        var l = it.loja;
        return '<tr><td><input type="checkbox" data-tl-ck="' + i + '"' + (it.estado === "igual" ? "" : " checked") + ' aria-label="Salvar"></td><td>' + esc((l.codigo ? l.codigo + " – " : "") + l.nome) +
          '</td><td><input data-tl-v="' + i + '" type="tel" maxlength="40" style="min-width:150px" value="' + esc(it.tels[0]) + '">' + (it.tels.length > 1 ? '<div class="mudo">outro: ' + esc(it.tels.slice(1).join(" / ")) + "</div>" : "") + "</td><td>" +
          (it.estado === "novo" ? '<span class="selo ok">novo</span>' : it.estado === "igual" ? '<span class="mudo">igual</span>' : '<span class="selo atencao">mudar de ' + esc(l.telefone) + "</span>") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
      if (sem.length) h += "<details><summary><b>❓ " + sem.length + " linha" + (sem.length === 1 ? "" : "s") + " sem loja certa (não serão salvas)</b></summary><ul class=\"peq\" style=\"max-height:160px;overflow:auto\">" +
        sem.map(function (it) { return "<li>" + esc(it.linha) + " → " + esc(it.tels.join(" / ")) + (it.rep ? " <i>(loja repetida na lista)</i>" : it.amb ? " <i>(mais de uma loja com esse nº)</i>" : " <i>(loja não encontrada)</i>") + "</li>"; }).join("") + "</ul></details>";
      if (!rows.length) h += '<div class="aviso erro">Não achei nenhuma loja cadastrada com telefone nesse arquivo. Confira se a lista traz o nº da loja (ou o nome igual ao cadastro) junto do telefone, ou cole o texto.</div>';
      else h += '<div class="acoes"><button class="prim grande" id="tl-salvar">💾 Salvar telefones</button></div>';
      res.innerHTML = h;
      if (!rows.length) return;
      $("#tl-salvar", el).onclick = function () {
        var b = this, lista = [];
        rows.forEach(function (it, i) {
          var ck = el.querySelector('[data-tl-ck="' + i + '"]'), v = el.querySelector('[data-tl-v="' + i + '"]');
          if (!ck || !ck.checked) return;
          var d = digs(v.value);
          if (d.length < 8 || d.length > 13) { lista.erro = (it.loja.nome || "") + ": telefone inválido."; return; }
          if (d !== digs(it.loja.telefone)) lista.push({ loja: it.loja, tel: fmt(v.value) });
        });
        if (lista.erro) { A.avisar(lista.erro, "erro"); return; }
        if (!lista.length) { A.avisar("Nada para salvar.", "erro"); return; }
        A.ocupado(b, true, "Salvando 0/" + lista.length + "...");
        var seq = Promise.resolve(), feitos = 0, obrasTocadas = 0;
        lista.forEach(function (x) {
          seq = seq.then(function () { return q(sb.from("lojas").update({ telefone: x.tel }).eq("id", x.loja.id)); }).then(function () {
            x.loja.telefone = x.tel;
            var ps = Promise.resolve();
            S.obras.filter(function (o) { return o.loja_id === x.loja.id && o.telefone !== x.tel; }).forEach(function (o) {
              ps = ps.then(function () { return q(sb.from("obras").update({ telefone: x.tel }).eq("id", o.id)); }).then(function () { o.telefone = x.tel; obrasTocadas++; });
            });
            return ps;
          }).then(function () { feitos++; b.textContent = "Salvando " + feitos + "/" + lista.length + "..."; });
        });
        seq.then(function () { j.fechar(); A.avisar("✅ " + feitos + " telefone" + (feitos === 1 ? "" : "s") + " de loja salvo" + (feitos === 1 ? "" : "s") + (obrasTocadas ? " · " + obrasTocadas + " serviço" + (obrasTocadas === 1 ? "" : "s") + " atualizado" + (obrasTocadas === 1 ? "" : "s") : ""), "ok"); P.rota(); })
          .catch(function (e) { A.ocupado(b, false); b.textContent = "💾 Salvar telefones"; P.falhou(e); });
      };
    }
    function daTexto(texto, nome) {
      var it = ler(texto, S.lojas.filter(function (l) { return l.ativo !== false; }));
      if (!it.length) { res.innerHTML = '<div class="aviso erro">Não achei telefone no texto' + (nome ? " de " + esc(nome) : "") + ". Se for foto, tente uma imagem reta e nítida; ou cole o texto.</div>"; return; }
      conferir(it, nome);
    }
    $("#tl-ler", el).onclick = function () { var t = $("#tl-txt", el).value; if (!t.trim()) { A.avisar("Cole o texto primeiro.", "erro"); return; } daTexto(t, ""); };
    $("#tl-arq", el).onclick = function () { $("#tl-in", el).click(); };
    $("#tl-in", el).onchange = function () {
      var fs = Array.prototype.slice.call(this.files || []); this.value = "";
      if (!fs.length) return;
      if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) { A.avisar("Leitor de arquivos indisponível: atualize a página (Ctrl+F5) ou cole o texto.", "erro"); return; }
      var seq = Promise.resolve(), tudo = [];
      fs.forEach(function (f, n) {
        seq = seq.then(function () { st.textContent = "📖 Lendo " + (n + 1) + " de " + fs.length + "... (a 1ª vez demora)"; return window.AGE_PAG.lerArquivo(f, { psm: "6" }); })
          .then(function (r) { tudo.push(r && r.texto || ""); }, function (e) { tudo.push(""); A.avisar("Não consegui ler " + f.name + ": " + A.msgErro(e), "erro"); });
      });
      seq.then(function () { st.textContent = ""; daTexto(tudo.join("\n"), fs.length === 1 ? fs[0].name : fs.length + " arquivos"); });
    };
  }

  window.AGE_TELLOJAS = { abrir: abrir, ler: ler, _fmt: fmt };
})();
