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
  var CH = "fotos_portal360", LOCAL = "age_fotos_portal360", LAN = {}, HIST = [], QUEM = "", CONT = null, existe = false, carregou = false;
  function carregar(depois) {
    var norm = function () { Object.keys(LAN).forEach(function (k) { if (typeof LAN[k] === "string") LAN[k] = { data: LAN[k] }; }); };
    var local = function () { try { var j = JSON.parse(localStorage.getItem(LOCAL) || "{}") || {}; LAN = j.lancado || {}; HIST = j.hist || []; } catch (e) { LAN = {}; HIST = []; } };
    try { Promise.resolve(P.sb.auth.getUser()).then(function (u) { QUEM = (u && u.data && u.data.user && u.data.user.email) || ""; }).catch(function () {}); } catch (e) { /* sem login */ }
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      existe = !!c;
      if (c && c.valor && typeof c.valor === "object") { LAN = c.valor.lancado || {}; HIST = c.valor.hist || []; } else local();
      norm();
    }).catch(local).then(function () { carregou = true; depois(); });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify({ lancado: LAN, hist: HIST })); } catch (e) { /* sem armazenamento */ }
    var d = { valor: { lancado: LAN, hist: HIST }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existe = true; });
  }
  function quando(iso) { return iso ? A.dataHora(iso) : ""; }
  function regsDe(id) { return HIST.filter(function (h) { return h.sid === id; }).reverse(); }
  // auditoria: todos os registros (quem marcou, quando e a data do lançamento); nunca some ao desmarcar
  function auditoria() {
    var box = CONT && $("#af-aud", CONT); if (!box) return;
    var ls = HIST.slice().reverse();
    box.innerHTML = '<details class="cartao" style="margin:12px 0"><summary style="cursor:pointer"><b>📜 Auditoria dos lançamentos no portal 360</b> <span class="peq mudo">(' + ls.length + " registro(s))</span></summary>" +
      (ls.length ? '<p class="peq mudo" style="margin:6px 0">Cada marcação, mudança de data ou remoção fica registrada com quem fez e quando. Não é apagada.</p><div style="overflow:auto"><table class="peq" style="width:100%;border-collapse:collapse"><thead><tr><th align="left">Registrado em</th><th align="left">Ação</th><th align="left">Loja</th><th align="left">Chamado/OS</th><th align="left">Data lançada</th><th align="left">Por</th></tr></thead><tbody>' +
        ls.slice(0, 100).map(function (h) { return '<tr style="border-top:1px solid var(--borda,#ddd)"><td>' + esc(quando(h.em)) + "</td><td>" + esc(h.acao) + "</td><td>" + esc(h.loja || "") + "</td><td>" + esc(h.num || "") + "</td><td>" + esc(h.data ? A.dataSimples(h.data) : "") + "</td><td>" + esc(h.por || "—") + "</td></tr>"; }).join("") +
        "</tbody></table></div>" + (ls.length > 100 ? '<p class="peq mudo">Mostrando os 100 mais recentes. O CSV leva todos.</p>' : "") + '<div class="acoes"><button class="peq" id="af-csv">⬇️ Baixar CSV</button></div>' : '<p class="peq mudo">Nenhum registro ainda.</p>') + "</details>";
    if ($("#af-csv", box)) $("#af-csv", box).onclick = function () {
      var q = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
      var linhas = [["Registrado em", "Ação", "Loja", "Chamado/OS", "Data lançada", "Por"].map(q).join(";")].concat(ls.map(function (h) { return [quando(h.em), h.acao, h.loja, h.num, h.data ? A.dataSimples(h.data) : "", h.por].map(q).join(";"); }));
      var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" })); a.download = "auditoria-portal-360.csv";
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };
  }
  // selo do nº do chamado (ou da OS da prefeitura) e selo do lançamento no portal 360
  function seloNum(o) {
    if (o.chamado) return '<span class="selo">📋 Chamado ' + esc(o.chamado) + "</span>";
    if (o.protocolo) return '<span class="selo">🏛️ OS ' + esc(o.protocolo) + "</span>";
    return '<span class="selo atencao" title="Este serviço não tem nº de chamado nem de OS cadastrado">sem nº de chamado</span>';
  }
  function seloPortal360(id) {
    return LAN[id] ? '<span class="selo bom" title="Fotos lançadas no portal 360">✅ Lançado no portal 360 em ' + esc(A.dataSimples(LAN[id].data)) + "</span>"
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

  // 📱 fotos da galeria (qualquer tamanho) → JPEG de até 1600 px, que o portal 360 aceita (200 a 2000 px). Não guarda nada; só prepara para baixar/compartilhar.
  function prepararParaPortal() {
    var j = A.janela('<p class="mudo peq" style="margin-top:0">Escolha as fotos do celular (pode marcar várias). O app deixa cada uma com <b>no máximo 1600 px</b>, que o portal 360 aceita. O carimbo que já estiver na foto fica; nada é guardado no app.</p>' +
      '<input type="file" id="pp-arq" accept="image/*" multiple><div id="pp-res" style="margin-top:10px"></div>', { titulo: "📱 Fotos para o portal 360" });
    var prontos = [];
    $("#pp-arq", j.el).onchange = function () {
      var fs = Array.prototype.slice.call(this.files || []), res = $("#pp-res", j.el);
      if (!fs.length) return;
      res.innerHTML = '<p class="mudo peq">Preparando ' + fs.length + " foto(s)...</p>"; prontos = [];
      fs.reduce(function (seq, f, i) {
        return seq.then(function () {
          return A.prepararFoto(f, [], 1600).then(function (b) {
            var nome = (String(f.name || "foto").replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 40) || "foto") + "-portal.jpg";
            prontos.push(new File([b], nome, { type: "image/jpeg" }));
          }).catch(function () { prontos.push(null); });
        });
      }, Promise.resolve()).then(function () {
        var ok = prontos.filter(Boolean), falhas = prontos.length - ok.length;
        res.innerHTML = '<p>✅ <b>' + ok.length + "</b> foto(s) pronta(s) para o portal." + (falhas ? ' <span class="aviso erro peq">' + falhas + " não abriu(ram).</span>" : "") + "</p>" +
          "<ul class='peq'>" + ok.map(function (f) { return "<li>" + esc(f.name) + " · " + Math.round(f.size / 1024) + " KB</li>"; }).join("") + "</ul>" +
          '<div class="acoes"><button class="prim" id="pp-comp">📤 Compartilhar / salvar na galeria</button><button id="pp-baixar">⬇️ Baixar</button></div>' +
          '<p class="mudo peq">No celular, "Compartilhar" permite salvar na Galeria; depois escolha as fotos no portal 360.</p>';
        $("#pp-baixar", res).onclick = function () { ok.forEach(function (f, i) { setTimeout(function () { P.baixar(f, f.name); }, i * 400); }); };
        $("#pp-comp", res).onclick = function () { A.compartilhar({ titulo: "Fotos para o portal 360", texto: "", arquivos: ok }); };
      });
    };
  }
  function ver(c, ctx) {
    P = ctx; CONT = c;
    c.innerHTML = '<div class="cab-secao"><h2>🖼 Arquivo de fotos</h2></div>' +
      '<p class="mudo peq" style="margin-top:-4px">Todas as fotos enviadas nos relatórios dos serviços, organizadas por loja, chamado e data. Toque num serviço para ver as fotos.</p>' +
      '<div class="filtros"><select id="af-dias" aria-label="Período"><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="365">Último ano</option><option value="">Tudo</option></select>' +
      '<select id="af-tipo" aria-label="Tipo de foto"><option value="">Todas as fotos</option><option value="antes">Só ANTES</option><option value="servico">Só serviço realizado</option><option value="orcamento">Só orçamento</option></select>' +
      '<select id="af-portal" aria-label="Lançamento no portal 360"><option value="">Portal 360: todos</option><option value="falta">⏳ Falta lançar no portal 360</option><option value="ok">✅ Já lançados no portal 360</option></select>' +
      '<input id="af-busca" type="search" placeholder="Buscar loja, nº do chamado, endereço ou serviço"></div>' +
      '<div class="acoes" style="margin:6px 0"><button id="af-prep" title="Pega fotos do celular/computador e deixa no tamanho que o portal 360 aceita (200 a 2000 px)">📱 Preparar fotos do celular para o portal 360</button></div><div id="af-res"></div><div id="af-aud"></div>';
    $("#af-prep", c).onclick = prepararParaPortal;
    $("#af-dias", c).value = F.dias; $("#af-tipo", c).value = F.tipo; $("#af-busca", c).value = F.busca; $("#af-portal", c).value = F.portal;
    $("#af-portal", c).onchange = function () { F.portal = this.value; F.lim = 30; lista(c); };
    $("#af-dias", c).onchange = function () { F.dias = this.value; F.lim = 30; lista(c); };
    $("#af-tipo", c).onchange = function () { F.tipo = this.value; F.lim = 30; lista(c); };
    $("#af-busca", c).oninput = function () { F.busca = this.value; F.lim = 30; lista(c); };
    if (carregou) { lista(c); auditoria(); } else { $("#af-res", c).innerHTML = '<p class="mudo peq">Carregando...</p>'; carregar(function () { lista(c); auditoria(); }); }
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
  // editar o nº do chamado (ou da OS, se for prefeitura) e apagar serviço duplicado, sem sair do arquivo
  function edicao(corpo, x) {
    var pref = !!x.o.prefeitura_id, campo = pref ? "protocolo" : "chamado", rot = pref ? "Nº da OS / protocolo" : "Nº do chamado";
    var box = document.createElement("details"); box.style.margin = "8px 0";
    box.innerHTML = '<summary class="mudo" style="cursor:pointer">✏️ Editar este serviço (chamado / apagar duplicado)</summary>' +
      '<div class="aviso peq" style="margin:6px 0"><label style="margin:0">' + rot + ' <input data-af-num maxlength="60" value="' + esc(x.o[campo] || "") + '" style="width:auto;min-width:180px"></label>' +
      '<div class="linha" style="gap:6px;margin-top:6px"><button class="prim peq" data-af-numsalvar>💾 Salvar ' + (pref ? "OS" : "chamado") + '</button></div>' +
      '<div class="mudo peq" style="margin-top:4px">Vale para a loja/obra deste serviço (todas as partes dela).</div></div>' +
      '<div class="aviso peq" style="margin:6px 0"><b>Serviço duplicado?</b> Apaga só este serviço do painel (as ' + contar(x) + ' foto(s) continuam guardadas nos relatórios; dá para recuperar pela Lixeira, se estiver ligada).' +
      '<div class="linha" style="margin-top:6px"><button class="perigo peq" data-af-apagar>🗑 Apagar este serviço</button></div></div>';
    corpo.insertBefore(box, corpo.firstChild);
    $("[data-af-numsalvar]", box).onclick = function () {
      var b = this, v = $("[data-af-num]", box).value.trim(), dados = {}; dados[campo] = v || null;
      if (v === String(x.o[campo] || "")) { A.avisar("Nada mudou."); return; }
      A.ocupado(b, true, "Salvando...");
      P.q(P.sb.from("obras").update(dados).eq("id", x.s.obra_id).select().single()).then(function (n) {
        P.trocar(P.S.obras, n); A.ocupado(b, false); A.avisar(v ? "Salvo: " + rot.toLowerCase() + " " + v : "Número removido.", "ok"); lista(CONT);
      }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    };
    $("[data-af-apagar]", box).onclick = function () {
      if (!A.confirmar("Apagar este serviço de " + (x.o.cliente || "") + " (" + contar(x) + " foto(s))? Os relatórios e registros de ponto continuam guardados.")) return;
      var b = this; A.ocupado(b, true, "Apagando...");
      P.q(P.sb.from("servicos").delete().eq("id", x.s.id)).then(function () {
        P.tirar(P.S.serv, x.s.id); A.ocupado(b, false); A.avisar("Serviço apagado do arquivo.", "ok"); lista(CONT);
      }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    };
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
      var reg = LAN[x.s.id], dt = reg && reg.data, hs = regsDe(x.s.id);
      bl.innerHTML = "<b>Portal 360 (Supermercados BH)</b><br>" + (dt ? "✅ Fotos lançadas em <b>" + esc(A.dataSimples(dt)) + "</b>." + (reg.em ? ' <span class="mudo">Registrado ' + (reg.por ? "por " + esc(reg.por) + " " : "") + "em " + esc(quando(reg.em)) + ".</span>" : "") : "⏳ Fotos ainda não lançadas no portal.") +
        '<div class="linha" style="gap:6px;margin-top:6px;align-items:center"><label style="margin:0">Data do lançamento <input type="date" data-af-data value="' + esc(dt || A.isoLocal(new Date())) + '" style="width:auto"></label>' +
        '<button class="prim peq" data-af-lancar>' + (dt ? "💾 Mudar a data" : "✅ Marcar como lançado") + "</button>" + (dt ? '<button class="peq" data-af-desfaz>↩ Desmarcar</button>' : "") + "</div>" +
        (hs.length ? '<details style="margin-top:6px"><summary class="mudo">📜 Histórico deste serviço (' + hs.length + ")</summary>" + hs.map(function (h) { return '<div class="peq">' + esc(quando(h.em)) + " · " + esc(h.acao) + (h.data ? " (" + esc(A.dataSimples(h.data)) + ")" : "") + " · " + esc(h.por || "—") + "</div>"; }).join("") + "</details>" : "");
      var salvar = function (v, msg, b) {
        var ant = LAN[x.s.id], em = new Date().toISOString();
        HIST.push({ sid: x.s.id, acao: v ? (ant ? "alterou a data" : "marcou como lançado") : "desmarcou", data: v || (ant && ant.data) || "", em: em, por: QUEM, loja: x.o.cliente || "", num: x.o.chamado || x.o.protocolo || "" });
        if (HIST.length > 3000) HIST = HIST.slice(-3000);
        if (v) LAN[x.s.id] = { data: v, em: em, por: QUEM }; else delete LAN[x.s.id];
        A.ocupado(b, true, "Salvando...");
        gravar().then(function () { A.ocupado(b, false); A.avisar(msg, "ok"); }).catch(function () {
          A.ocupado(b, false); A.avisar("Guardado só neste aparelho (rode o SQL das Configurações para a tabela app_config).", "erro");
        }).then(function () { pintar(); var sel = d.querySelector("[data-af-sel]"); if (sel) sel.innerHTML = seloPortal360(x.s.id); auditoria(); });
      };
      $("[data-af-lancar]", bl).onclick = function () {
        var v = $("[data-af-data]", bl).value; if (!v) { A.avisar("Escolha a data do lançamento.", "erro"); return; }
        salvar(v, "Lançamento no portal 360 marcado: " + A.dataSimples(v), this);
      };
      if ($("[data-af-desfaz]", bl)) $("[data-af-desfaz]", bl).onclick = function () { salvar("", "Marcação removida.", this); };
    };
    pintar();
    edicao(corpo, x);
    P.hidratarFotos(corpo);
    $("[data-af-baixar]", corpo).onclick = function () { P.baixarFotos(vis, nomeArq(x), this); };
    $("[data-af-comp]", corpo).onclick = function () { P.compartilharFotos(vis, x.o.cliente || "Serviço", "AGE — " + (x.o.cliente || "") + (x.o.chamado ? " · chamado " + x.o.chamado : "") + " · " + A.dataSimples(dataDe(x.quando)), this); };
    if ($("[data-af-rel]", corpo)) $("[data-af-rel]", corpo).onclick = function () { P.abrirRelatorio(this.dataset.afRel); };
  }

  window.AGE_ARQFOTOS = { ver: ver };
})();
