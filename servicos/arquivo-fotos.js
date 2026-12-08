// Painel do dono — 🖼 ARQUIVO DE FOTOS: todas as fotos dos serviços num lugar só, organizadas por serviço
// (loja, nº do chamado e data), com busca e filtros. Abre a foto grande, baixa e compartilha (WhatsApp...).
// Usa as funções do admin.js (P). As fotos carregam só quando você abre o serviço.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, F = { dias: "90", busca: "", tipo: "", lim: 30 };

  function sa(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function dataDe(iso) { return A.isoLocal(new Date(iso)); }

  // um item por serviço que tem foto em relatório
  function juntar() {
    var S = P.S, out = [];
    (S.serv || []).forEach(function (s) {
      var rels = (S.rel || []).filter(function (x) { return x.servico_id === s.id; }).sort(function (a, b) { return String(a.criado_em).localeCompare(String(b.criado_em)); });
      var antes = [], servico = [], orc = [];
      rels.forEach(function (x) {
        if (x.orcamento) orc = orc.concat(x.fotos_antes || [], x.fotos || []);
        else { antes = antes.concat(x.fotos_antes || []); servico = servico.concat(x.fotos || []); }
      });
      if (!antes.length && !servico.length && !orc.length) return;
      var o = P.porId(S.obras, s.obra_id) || {}, ultimo = rels.length ? rels[rels.length - 1].criado_em : (s.concluido_em || s.criado_em);
      out.push({ s: s, o: o, rels: rels, antes: antes, servico: servico, orc: orc, quando: s.concluido_em || ultimo, ultimo: ultimo });
    });
    return out.sort(function (a, b) { return String(b.quando).localeCompare(String(a.quando)); });
  }
  function filtrar(todos) {
    var limite = F.dias ? Date.now() - Number(F.dias) * 864e5 : 0, b = sa(F.busca.trim());
    return todos.filter(function (x) {
      if (limite && new Date(x.quando).getTime() < limite) return false;
      if (F.tipo === "antes" && !x.antes.length) return false;
      if (F.tipo === "servico" && !x.servico.length) return false;
      if (F.tipo === "orcamento" && !x.orc.length) return false;
      if (b && sa([x.o.cliente, x.o.endereco, x.o.chamado, x.o.protocolo, x.s.descricao].join(" ")).indexOf(b) < 0) return false;
      return true;
    });
  }
  function contar(x) { return x.antes.length + x.servico.length + x.orc.length; }
  function nomeArq(x) { return sa((x.o.chamado ? "chamado-" + x.o.chamado + "-" : "") + (x.o.cliente || "servico") + "-" + dataDe(x.quando)).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70); }

  function ver(c, ctx) {
    P = ctx;
    c.innerHTML = '<div class="cab-secao"><h2>🖼 Arquivo de fotos</h2></div>' +
      '<p class="mudo peq" style="margin-top:-4px">Todas as fotos enviadas nos relatórios dos serviços, organizadas por loja, chamado e data. Toque num serviço para ver as fotos.</p>' +
      '<div class="filtros"><select id="af-dias" aria-label="Período"><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="365">Último ano</option><option value="">Tudo</option></select>' +
      '<select id="af-tipo" aria-label="Tipo de foto"><option value="">Todas as fotos</option><option value="antes">Só ANTES</option><option value="servico">Só serviço realizado</option><option value="orcamento">Só orçamento</option></select>' +
      '<input id="af-busca" type="search" placeholder="Buscar loja, nº do chamado, endereço ou serviço"></div><div id="af-res"></div>';
    $("#af-dias", c).value = F.dias; $("#af-tipo", c).value = F.tipo; $("#af-busca", c).value = F.busca;
    $("#af-dias", c).onchange = function () { F.dias = this.value; F.lim = 30; lista(c); };
    $("#af-tipo", c).onchange = function () { F.tipo = this.value; F.lim = 30; lista(c); };
    $("#af-busca", c).oninput = function () { F.busca = this.value; F.lim = 30; lista(c); };
    lista(c);
  }
  function lista(c) {
    var r = $("#af-res", c), todos = juntar(), ls = filtrar(todos);
    if (!ls.length) { r.innerHTML = '<div class="cartao vazio">Nenhuma foto de serviço neste filtro.</div>'; return; }
    var total = ls.reduce(function (t, x) { return t + contar(x); }, 0), dias = {}, ordem = [];
    ls.slice(0, F.lim).forEach(function (x) { var d = dataDe(x.quando); if (!dias[d]) { dias[d] = []; ordem.push(d); } dias[d].push(x); });
    r.innerHTML = '<p class="mudo peq" style="margin:0 0 8px"><b>' + ls.length + "</b> serviço(s) · <b>" + total + "</b> foto(s)</p>" + ordem.map(function (d) {
      return '<div class="cab-secao" style="margin-top:12px"><h3 style="margin:0">📅 ' + esc(A.dataSimples(d)) + "</h3></div>" + dias[d].map(function (x) {
        var i = ls.indexOf(x), n = contar(x), partes = [];
        if (x.antes.length) partes.push(x.antes.length + " antes"); if (x.servico.length) partes.push(x.servico.length + " serviço"); if (x.orc.length) partes.push(x.orc.length + " orçamento");
        return '<details class="cartao" data-af="' + i + '" style="margin:6px 0"><summary style="cursor:pointer"><b>' + esc(x.o.cliente || "Serviço") + "</b>" +
          (x.o.chamado ? ' <span class="selo">📋 Chamado ' + esc(x.o.chamado) + "</span>" : "") + ' <span class="peq mudo">· ' + n + " foto(s): " + partes.join(", ") + "</span>" +
          (x.s.status !== "concluido" ? ' <span class="selo atencao">' + esc(A.STATUS && A.STATUS[x.s.status] ? A.STATUS[x.s.status] : x.s.status) + "</span>" : "") + '</summary><div class="af-corpo" style="margin-top:8px"></div></details>';
      }).join("");
    }).join("") + (ls.length > F.lim ? '<div class="acoes"><button id="af-mais">Mostrar mais (' + (ls.length - F.lim) + ")</button></div>" : "");
    $$("details[data-af]", r).forEach(function (d) {
      d.addEventListener("toggle", function () {
        if (!d.open || d.dataset.pronto) return; d.dataset.pronto = "1";
        abrir(d, ls[Number(d.dataset.af)]);
      });
    });
    if ($("#af-mais", r)) $("#af-mais", r).onclick = function () { F.lim += 30; lista(c); };
  }
  function abrir(d, x) {
    var corpo = $(".af-corpo", d), tipo = F.tipo;
    var sec = function (tit, fs, rot) {
      if (!fs.length || (tipo && tipo !== rot)) return "";
      fs.forEach(function (f) { P.infoFoto[f] = esc(tit) + " · " + esc(x.o.cliente || "") + (x.o.chamado ? " · chamado " + esc(x.o.chamado) : "") + " · " + A.dataSimples(dataDe(x.quando)); });
      return '<div class="peq" style="margin:8px 0 4px"><b>' + esc(tit) + " (" + fs.length + ')</b></div><div class="fotos">' + fs.map(function (f) { return P.htmlFoto(f, tit); }).join("") + "</div>";
    };
    var vis = [].concat(!tipo || tipo === "antes" ? x.antes : [], !tipo || tipo === "servico" ? x.servico : [], !tipo || tipo === "orcamento" ? x.orc : []);
    corpo.innerHTML = (x.o.endereco ? '<div class="peq mudo">📍 ' + esc(x.o.endereco) + "</div>" : "") + (x.s.descricao ? '<div class="peq">' + esc(P.resumoServ ? P.resumoServ(x.s, 200) : x.s.descricao) + "</div>" : "") +
      sec("Foto ANTES", x.antes, "antes") + sec("Serviço realizado", x.servico, "servico") + sec("Orçamento", x.orc, "orcamento") +
      '<div class="acoes"><button class="peq" data-af-baixar>⬇️ Baixar fotos (' + vis.length + ')</button><button class="peq" data-af-comp>📤 Compartilhar</button>' + (x.rels.length ? '<button class="peq" data-af-rel="' + esc(x.rels[0].id) + '">📝 Ver relatório</button>' : "") + "</div>";
    P.hidratarFotos(corpo);
    $("[data-af-baixar]", corpo).onclick = function () { P.baixarFotos(vis, nomeArq(x), this); };
    $("[data-af-comp]", corpo).onclick = function () { P.compartilharFotos(vis, x.o.cliente || "Serviço", "AGE — " + (x.o.cliente || "") + (x.o.chamado ? " · chamado " + x.o.chamado : "") + " · " + A.dataSimples(dataDe(x.quando)), this); };
    if ($("[data-af-rel]", corpo)) $("[data-af-rel]", corpo).onclick = function () { P.abrirRelatorio(this.dataset.afRel); };
  }

  window.AGE_ARQFOTOS = { ver: ver };
})();
