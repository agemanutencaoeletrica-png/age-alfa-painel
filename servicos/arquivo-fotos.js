// Painel do dono — 🖼 ARQUIVO DE FOTOS: todas as fotos dos serviços num lugar só, organizadas por serviço
// (loja, nº do chamado e data), com busca e filtros. Abre a foto grande, baixa e compartilha (WhatsApp...).
// Usa as funções do admin.js (P). As fotos carregam só quando você abre o serviço.
// Cada serviço mostra o nº do chamado (ou da OS/protocolo) e se as fotos já foram lançadas no portal 360 do Supermercados BH,
// com a data do lançamento. Guarda em app_config (chave fotos_portal360): não precisa rodar SQL.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, F = { dias: "90", busca: "", tipo: "", portal: "", lim: 30 };
  // lançamentos no portal 360: { "<id do serviço>": "AAAA-MM-DD" }
  var CH = "fotos_portal360", LOCAL = "age_fotos_portal360", LAN = {}, existe = false, carregou = false;
  function carregar(depois) {
    var local = function () { try { LAN = JSON.parse(localStorage.getItem(LOCAL) || "{}") || {}; } catch (e) { LAN = {}; } };
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      existe = !!c;
      if (c && c.valor && typeof c.valor === "object") LAN = c.valor.lancado || {}; else local();
    }).catch(local).then(function () { carregou = true; depois(); });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(LAN)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: { lancado: LAN }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existe = true; });
  }
  // selo do nº do chamado (ou da OS da prefeitura) e selo do lançamento no portal 360
  function seloNum(o) {
    if (o.chamado) return '<span class="selo">📋 Chamado ' + esc(o.chamado) + "</span>";
    if (o.protocolo) return '<span class="selo">🏛️ OS ' + esc(o.protocolo) + "</span>";
    return '<span class="selo atencao" title="Este serviço não tem nº de chamado nem de OS cadastrado">sem nº de chamado</span>';
  }
  function seloPortal360(id) {
    return LAN[id] ? '<span class="selo bom" title="Fotos lançadas no portal 360">✅ Lançado no portal 360 em ' + esc(A.dataSimples(LAN[id])) + "</span>"
      : '<span class="selo atencao" title="Ainda não marcado como lançado no portal 360">⏳ Falta lançar no portal 360</span>';
  }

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
      if (F.portal === "falta" && LAN[x.s.id]) return false;
      if (F.portal === "ok" && !LAN[x.s.id]) return false;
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
      '<select id="af-portal" aria-label="Lançamento no portal 360"><option value="">Portal 360: todos</option><option value="falta">⏳ Falta lançar no portal 360</option><option value="ok">✅ Já lançados no portal 360</option></select>' +
      '<input id="af-busca" type="search" placeholder="Buscar loja, nº do chamado, endereço ou serviço"></div><div id="af-res"></div>';
    $("#af-dias", c).value = F.dias; $("#af-tipo", c).value = F.tipo; $("#af-busca", c).value = F.busca; $("#af-portal", c).value = F.portal;
    $("#af-portal", c).onchange = function () { F.portal = this.value; F.lim = 30; lista(c); };
    $("#af-dias", c).onchange = function () { F.dias = this.value; F.lim = 30; lista(c); };
    $("#af-tipo", c).onchange = function () { F.tipo = this.value; F.lim = 30; lista(c); };
    $("#af-busca", c).oninput = function () { F.busca = this.value; F.lim = 30; lista(c); };
    if (carregou) lista(c); else { $("#af-res", c).innerHTML = '<p class="mudo peq">Carregando...</p>'; carregar(function () { lista(c); }); }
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
          ' ' + seloNum(x.o) + ' <span data-af-sel>' + seloPortal360(x.s.id) + "</span>" + ' <span class="peq mudo">· ' + n + " foto(s): " + partes.join(", ") + "</span>" +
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
    var bl = document.createElement("div"); bl.className = "aviso peq"; bl.style.margin = "8px 0"; corpo.insertBefore(bl, corpo.firstChild);
    var pintar = function () {
      var dt = LAN[x.s.id];
      bl.innerHTML = "<b>Portal 360 (Supermercados BH)</b><br>" + (dt ? "✅ Fotos lançadas em <b>" + esc(A.dataSimples(dt)) + "</b>." : "⏳ Fotos ainda não lançadas no portal.") +
        '<div class="linha" style="gap:6px;margin-top:6px;align-items:center"><label style="margin:0">Data do lançamento <input type="date" data-af-data value="' + esc(dt || A.isoLocal(new Date())) + '" style="width:auto"></label>' +
        '<button class="prim peq" data-af-lancar>' + (dt ? "💾 Mudar a data" : "✅ Marcar como lançado") + "</button>" + (dt ? '<button class="peq" data-af-desfaz>↩ Desmarcar</button>' : "") + "</div>";
      var salvar = function (v, msg, b) {
        if (v) LAN[x.s.id] = v; else delete LAN[x.s.id];
        A.ocupado(b, true, "Salvando...");
        gravar().then(function () { A.ocupado(b, false); A.avisar(msg, "ok"); }).catch(function () {
          A.ocupado(b, false); A.avisar("Guardado só neste aparelho (rode o SQL das Configurações para a tabela app_config).", "erro");
        }).then(function () { pintar(); var sel = d.querySelector("[data-af-sel]"); if (sel) sel.innerHTML = seloPortal360(x.s.id); });
      };
      $("[data-af-lancar]", bl).onclick = function () {
        var v = $("[data-af-data]", bl).value; if (!v) { A.avisar("Escolha a data do lançamento.", "erro"); return; }
        salvar(v, "Lançamento no portal 360 marcado: " + A.dataSimples(v), this);
      };
      if ($("[data-af-desfaz]", bl)) $("[data-af-desfaz]", bl).onclick = function () { salvar("", "Marcação removida.", this); };
    };
    pintar();
    P.hidratarFotos(corpo);
    $("[data-af-baixar]", corpo).onclick = function () { P.baixarFotos(vis, nomeArq(x), this); };
    $("[data-af-comp]", corpo).onclick = function () { P.compartilharFotos(vis, x.o.cliente || "Serviço", "AGE — " + (x.o.cliente || "") + (x.o.chamado ? " · chamado " + x.o.chamado : "") + " · " + A.dataSimples(dataDe(x.quando)), this); };
    if ($("[data-af-rel]", corpo)) $("[data-af-rel]", corpo).onclick = function () { P.abrirRelatorio(this.dataset.afRel); };
  }

  window.AGE_ARQFOTOS = { ver: ver };
})();
