// Painel do dono — 📤 ENVIAR AO CONTADOR (Serviços BH): monta a mensagem de WhatsApp com os chamados concluídos que precisam de nota fiscal:
// tomador (loja, razão social, CNPJ, endereço), chamado/OS, data, serviço e valor, o total e os DADOS BANCÁRIOS da AGE.
// Os dados da AGE e o banco vêm de 🏢 Dados da empresa. O WhatsApp do contador fica guardado neste aparelho. Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, mes = "", soSemNota = true, LOCAL = "age_contador_zap";
  var BANCO_PADRAO = "Itaú · agência 9748 · conta 99892-0";

  function din(v) { return A.dinheiro(Math.round((Number(v) || 0) * 100) / 100); }
  function nomeMes(m) { var d = new Date(m + "-15T12:00:00"); return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); }
  function dig(t) { return String(t || "").replace(/\D/g, ""); }
  function fmtCnpj(t) { var d = dig(t); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : String(t || ""); }
  function zapContador() { try { return localStorage.getItem(LOCAL) || ""; } catch (e) { return ""; } }
  function guardarZap(v) { try { localStorage.setItem(LOCAL, v); } catch (e) { /* sem armazenamento */ } }

  // dados da AGE (Dados da empresa) e banco
  function dadosEmpresa() {
    return Promise.resolve(P.sb.from("empresa_dados").select("*").limit(500)).then(function (r) { return (r && r.data) || []; }, function () { return []; });
  }
  function achar(linhas, grupoRe, rotuloRe) {
    var x = linhas.filter(function (l) { return (!grupoRe || grupoRe.test(l.grupo || "")) && (!rotuloRe || rotuloRe.test(l.rotulo || "")); })[0];
    return x ? String(x.valor || "").trim() : "";
  }
  // obra já tem nota? (compara pela obra ligada à receita)
  function temNota(obra) { return (P.S.receitas || []).some(function (n) { return n.obra_id === obra.id; }); }
  function notaDe(obra) { return (P.S.receitas || []).filter(function (n) { return n.obra_id === obra.id; })[0]; }

  function itens() {
    if (!window.AGE_FECH || !window.AGE_FECH.linhas) return [];
    return window.AGE_FECH.linhas(P).map(function (x) {
      var o = x.obra, l = o.loja_id ? P.porId(P.S.lojas, o.loja_id) : null, n = notaDe(o);
      return { id: o.id, data: x.data, chamado: x.chamado, os: x.os, loja: x.loja, lojaObj: l, servico: x.servico, valor: x.valor, nota: n ? n.numero_nota || "s/ nº" : "", fin: x.fin };
    });
  }

  function montar(sel, emp, mesRef) {
    var presta = (A.CFG && A.CFG.EMPRESA) || {};
    var razao = achar(emp, /identifica/i, /raz[ãa]o/i) || presta.nome || "AGE";
    var cnpj = achar(emp, /identifica/i, /^cnpj$/i) || String(presta.documento || "").replace(/^CNPJ\s*/i, "");
    var im = achar(emp, /fiscal/i, /municipal/i), banco = achar(emp, /banco/i) || BANCO_PADRAO;
    var pix = achar(emp, null, /pix/i);
    var gr = {}, ordem = [], total = 0;
    sel.forEach(function (x) { var k = x.lojaObj ? x.lojaObj.id : "n:" + x.loja; if (!gr[k]) { gr[k] = []; ordem.push(k); } gr[k].push(x); total += x.valor; });
    var t = "*Pedido de emissão de NFS-e — " + nomeMes(mesRef) + "*\n\n" +
      "*Prestador:* " + razao + "\nCNPJ " + cnpj + (im ? " · IM " + im : "") + "\n\n";
    ordem.forEach(function (k, i) {
      var ls = gr[k], l = ls[0].lojaObj, sub = ls.reduce(function (a, x) { return a + x.valor; }, 0);
      t += "*" + (i + 1) + ") " + (l ? (l.codigo ? "Loja " + l.codigo + " – " : "") + l.nome : ls[0].loja) + "*\n";
      if (l) {
        t += "Tomador: " + (l.empresa || "(razão social não informada)") + "\n" + "CNPJ: " + (l.cnpj ? fmtCnpj(l.cnpj) : "(não informado)") + "\n" +
          "Endereço: " + [[l.endereco, l.numero].filter(Boolean).join(", "), l.bairro, [l.cidade, l.uf].filter(Boolean).join("/"), l.cep].filter(Boolean).join(" - ") + "\n";
      }
      ls.forEach(function (x) {
        t += "• Chamado " + x.chamado + (x.os ? " · OS " + x.os : "") + " · executado em " + A.dataSimples(x.data).slice(0, 5) + "\n  " + x.servico + "\n  Valor: " + (x.valor ? din(x.valor) : "*(informar)*") + "\n";
      });
      t += "Subtotal: *" + din(sub) + "*\n\n";
    });
    t += "*Total: " + din(total) + "*\n\n" +
      "Na descrição da nota, colocar o número do chamado (e a OS) de cada serviço.\n\n" +
      "*Dados bancários da AGE para recebimento:*\n" + banco + "\nTitular: " + razao + "\nCNPJ " + cnpj + (pix ? "\nPix: " + pix : "") + "\n\nObrigado!";
    return t;
  }

  function abrir(ctx) {
    P = ctx;
    var lista = itens(), meses = {}, atual = A.isoLocal(new Date()).slice(0, 7);
    lista.forEach(function (x) { meses[x.data.slice(0, 7)] = 1; }); meses[atual] = 1;
    if (!mes) mes = atual;
    var j = A.janela('<div id="ct-corpo"><div class="cartao vazio">Carregando...</div></div>', { titulo: "📤 Enviar ao contador", larga: true, fixa: true });
    var el = j.el;
    dadosEmpresa().then(function (emp) { desenhar(emp); });
    function desenhar(emp) {
      var doMes = lista.filter(function (x) { return x.data.slice(0, 7) === mes; });
      var vis = doMes.filter(function (x) { return !soSemNota || !x.nota; });
      var corpo = '<p class="peq mudo" style="margin-top:0">Escolha os chamados concluídos que precisam de nota. O app monta a mensagem com tomador, CNPJ, chamado/OS, serviço, valor e os <b>dados bancários da AGE</b>, pronta para o WhatsApp do contador.</p>' +
        '<div class="filtros"><select id="ct-mes" aria-label="Mês">' + Object.keys(meses).sort().reverse().map(function (m) { return '<option value="' + m + '">' + esc(nomeMes(m)) + "</option>"; }).join("") + "</select>" +
        '<label class="linha" style="gap:6px"><input type="checkbox" id="ct-semnota"' + (soSemNota ? " checked" : "") + '> só os que ainda não têm nota</label></div>' +
        (vis.length ? '<div class="tabela-caixa"><table><thead><tr><th></th><th>Data</th><th>Chamado</th><th>Loja</th><th>Serviço</th><th class="num">Valor</th></tr></thead><tbody>' +
          vis.map(function (x) {
            return '<tr><td><input type="checkbox" data-ct="' + esc(x.id) + '"' + (!x.nota && x.valor ? " checked" : "") + '></td><td>' + esc(A.dataSimples(x.data).slice(0, 5)) + "</td><td><b>" + esc(x.chamado) + "</b>" + (x.nota ? ' <span class="selo bom">nota ' + esc(x.nota) + "</span>" : "") + "</td><td>" + esc(x.loja) +
              (x.lojaObj && !x.lojaObj.cnpj ? ' <span class="selo atencao" title="Cadastre o CNPJ da loja em Lojas">sem CNPJ</span>' : "") + (!x.lojaObj ? ' <span class="selo atencao" title="Serviço sem loja ligada">sem loja</span>' : "") + "</td><td>" + esc(x.servico) + '</td><td class="num">' + (x.valor ? din(x.valor) : '<span class="selo atencao">sem valor</span>') + "</td></tr>";
          }).join("") + "</tbody></table></div>" : '<div class="cartao vazio">Nenhum chamado concluído neste mês' + (soSemNota ? " sem nota" : "") + ".</div>") +
        '<label for="ct-zap" style="margin-top:8px">WhatsApp do contador (com DDD)</label><input id="ct-zap" inputmode="tel" placeholder="(31) 99999-9999" autocomplete="off">' +
        '<label for="ct-msg">Mensagem (pode editar antes de enviar)</label><textarea id="ct-msg" rows="12" data-sem-correcao></textarea>' +
        '<div class="acoes"><button class="prim" id="ct-zapbtn">💬 Enviar pelo WhatsApp</button><button id="ct-copiar">📋 Copiar</button></div>';
      $("#ct-corpo", el).innerHTML = corpo;
      $("#ct-mes", el).value = mes;
      $("#ct-zap", el).value = zapContador();
      var sels = function () { var ids = $$("[data-ct]:checked", el).map(function (x) { return x.dataset.ct; }); return vis.filter(function (x) { return ids.indexOf(x.id) >= 0; }); };
      var atualizar = function () { var s = sels(); $("#ct-msg", el).value = s.length ? montar(s, emp, mes) : "Marque ao menos um chamado."; };
      $("#ct-mes", el).onchange = function () { mes = this.value; desenhar(emp); };
      $("#ct-semnota", el).onchange = function () { soSemNota = this.checked; desenhar(emp); };
      $$("[data-ct]", el).forEach(function (c) { c.onchange = atualizar; });
      atualizar();
      $("#ct-zapbtn", el).onclick = function () {
        var s = sels(); if (!s.length) { A.avisar("Marque ao menos um chamado.", "erro"); return; }
        var z = dig($("#ct-zap", el).value); guardarZap($("#ct-zap", el).value.trim());
        if (z && z.length < 10) { A.avisar("WhatsApp do contador incompleto (use DDD + número).", "erro"); return; }
        var num = z ? (z.length <= 11 ? "55" + z : z) : "";
        window.open("https://wa.me/" + num + "?text=" + encodeURIComponent($("#ct-msg", el).value), "_blank", "noopener");
      };
      $("#ct-copiar", el).onclick = function () {
        var t = $("#ct-msg", el).value;
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar("Mensagem copiada", "ok"); }, function () { window.prompt("Copie:", t); });
        else window.prompt("Copie:", t);
      };
    }
  }

  window.AGE_CONTADOR = { abrir: abrir };
})();
