// Painel do dono — ⚙ CONFIGURAÇÕES: (1) liga/desliga as abas do menu; (2) cria ABAS PERSONALIZADAS sem programar
// (nome, ícone e campos escolhidos; depois é só lançar, buscar, somar, editar e exportar planilha).
// Tabelas: app_config, abas_custom e abas_custom_registros (configuracoes.sql). Tudo fica no banco de quem usa o app. Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, semTab = false, ocultas = [], ordem = [], travada = false, abas = [], confExiste = {}, regs = [], filtro = "";
  var SO_CASA = { listacompras: 1, receitas: 1, orccasa: 1, manutcasa: 1, metascasa: 1, docscasa: 1 };   // só no app doméstico (⏰ Lembretes também aparece no painel da AGE)
  var FIXAS = { hoje: 1, config: 1 };       // estas abas não podem ser escondidas
  var TIPOS = [["texto", "Texto"], ["numero", "Número"], ["valor", "Valor em R$"], ["data", "Data"], ["simnao", "Sim ou não"], ["lista", "Escolha de uma lista"]];
  var MODELOS = [
    { nome: "Controle de ferramentas", icone: "🧰", campos: [["Ferramenta", "texto"], ["Nº de série", "texto"], ["Situação", "lista", "Disponível, Em uso, Em manutenção, Perdida"], ["Com quem está", "texto"], ["Data da compra", "data"], ["Valor", "valor"]] },
    { nome: "Tarefas", icone: "✅", campos: [["Tarefa", "texto"], ["Prazo", "data"], ["Responsável", "texto"], ["Feita", "simnao"]] },
    { nome: "Contatos úteis", icone: "📇", campos: [["Nome", "texto"], ["Telefone", "texto"], ["Empresa", "texto"], ["Observação", "texto"]] },
    { nome: "Lista em branco", icone: "📋", campos: [["Nome", "texto"], ["Observação", "texto"]] }
  ];

  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function semT(e) { return /does not exist|schema cache|PGRST205|42P01/i.test(String((e && (e.message || e.code)) || e)); }
  function erro(e) { A.avisar(A.msgErro ? A.msgErro(e) : (e && e.message) || String(e), "erro"); }
  function semAc(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function din(v) { return A.dinheiro(Number(v) || 0); }
  function idCampo() { return "c" + A.uuid().replace(/-/g, "").slice(0, 8); }

  // ---------- dados e menu ----------
  function carregar(ctx) {
    P = ctx;
    return Promise.all([
      Promise.resolve(P.sb.from("app_config").select("*").limit(50)),
      Promise.resolve(P.sb.from("abas_custom").select("*").order("ordem").order("criado_em").limit(100))
    ]).then(function (r) {
      if ((r[0] && r[0].error) || (r[1] && r[1].error)) throw (r[0].error || r[1].error);
      semTab = false; confExiste = {};
      (r[0].data || []).forEach(function (x) { confExiste[x.chave] = true; if (x.chave === "abas_ocultas" && Array.isArray(x.valor)) ocultas = x.valor; if (x.chave === "abas_ordem" && Array.isArray(x.valor)) ordem = x.valor; if (x.chave === "abas_trava") travada = !!(x.valor && x.valor.on); });
      abas = r[1].data || [];
    }).catch(function (e) { semTab = semT(e); ocultas = []; ordem = []; travada = false; abas = []; });
  }
  // devolve o menu: as abas fixas do app (menos as escondidas) + as personalizadas + ⚙ Configurações
  function menu(base) {
    var perm = (window.AGE_CONFIG || {}).ABAS_PERMITIDAS;
    if (Array.isArray(perm)) base = base.filter(function (a) { return perm.indexOf(a[0]) >= 0; });   // app dos parceiros: só estas abas
    else base = base.filter(function (a) { return !SO_CASA[a[0]]; });   // abas do app doméstico (kit casa-app) não aparecem no painel da AGE
    var m = base.filter(function (a) { return FIXAS[a[0]] || ocultas.indexOf(a[0]) < 0; });
    abas.forEach(function (t) { m.push(["x-" + t.id, (t.icone || "📋") + " " + t.nome]); });
    m = ordenar(m);
    m.push(["config", "⚙ Configurações"]);
    return m;
  }
  // ordem que o dono escolheu (chave abas_ordem): o que não está na lista (aba nova) fica depois, na ordem de sempre
  function ordenar(lista) {
    if (!ordem.length) return lista;
    return lista.map(function (a, i) { var k = ordem.indexOf(a[0]); return { a: a, k: k < 0 ? 1e6 : k, i: i }; })
      .sort(function (x, y) { return x.k - y.k || x.i - y.i; }).map(function (x) { return x.a; });
  }
  function listaCompleta(base) {
    var l = base.filter(function (a) { return a[0] !== "config"; }).slice();
    abas.forEach(function (t) { l.push(["x-" + t.id, (t.icone || "📋") + " " + t.nome]); });
    return ordenar(l);
  }
  function gravarConfig(chave, valor) {
    var d = { chave: chave, valor: valor, atualizado_em: new Date().toISOString() };
    var p = confExiste[chave] ? run(P.sb.from("app_config").update({ valor: valor, atualizado_em: d.atualizado_em }).eq("chave", chave)) : run(P.sb.from("app_config").insert(d));
    return p.then(function () { confExiste[chave] = true; });
  }

  // ---------- tela de configurações ----------
  function ver(c, ctx) {
    P = ctx;
    var base = window.AGE_ABAS_BASE || [];
    c.innerHTML = '<div class="cab-secao"><h2>⚙ Configurações</h2></div>' +
      (semTab ? '<div class="aviso">Para usar as configurações e as abas personalizadas, rode no Supabase o texto do <b>configuracoes.sql</b> e atualize a página.</div>' : "") +
      '<div class="cartao"><h3 style="margin-top:0">➕ Minhas abas personalizadas</h3><p class="mudo peq">Crie uma aba nova sem programar: escolha o nome e os campos (texto, número, valor, data, sim/não, lista). Depois é só lançar, buscar, somar e exportar para planilha.</p>' +
      '<div id="cf-abas"></div><div class="acoes"><button class="prim" id="cf-nova"' + (semTab ? " disabled" : "") + '>➕ Criar aba nova</button></div></div>' +
      '<div class="cartao"><h3 style="margin-top:0">🧩 Abas do menu</h3><p class="mudo peq">Organize do seu jeito: <b>arraste</b> (⠿) ou use as setas <b>↑ ↓</b> para mudar a ordem. Desmarque as abas que você não usa para escondê-las. <b>Esconder não apaga nada</b>: os dados continuam guardados e a aba volta quando você marcar de novo.</p><div id="cf-menu"></div></div>';
    $("#cf-nova", c).onclick = function () { editarAba(null, c); };
    listarAbas(c); listarMenu(c, base);
  }
  function listarAbas(c) {
    var el = $("#cf-abas", c); if (!el) return;
    el.innerHTML = abas.length ? abas.map(function (t) {
      return '<div class="linha" style="gap:8px;margin:6px 0;align-items:center"><div style="flex:1"><b>' + esc(t.icone || "📋") + " " + esc(t.nome) + '</b> <span class="peq mudo">· ' + (t.campos || []).length + " campo(s)</span></div>" +
        '<a class="botao peq" href="#x-' + esc(t.id) + '">Abrir</a><button class="peq" data-ed="' + esc(t.id) + '">✏️ Campos</button><button class="peq perigo" data-del="' + esc(t.id) + '">🗑</button></div>';
    }).join("") : '<div class="peq mudo">Nenhuma aba personalizada ainda.</div>';
    $$("[data-ed]", el).forEach(function (b) { b.onclick = function () { editarAba(abas.filter(function (t) { return t.id === b.dataset.ed; })[0], c); }; });
    $$("[data-del]", el).forEach(function (b) {
      b.onclick = function () {
        var t = abas.filter(function (x) { return x.id === b.dataset.del; })[0];
        if (!t || !A.confirmar("Apagar a aba “" + t.nome + "” e TODOS os registros dela? Não dá para desfazer.")) return;
        run(P.sb.from("abas_custom").delete().eq("id", t.id)).then(function () { abas = abas.filter(function (x) { return x.id !== t.id; }); A.avisar("Aba apagada.", "ok"); refazerMenu(); ver(c, P); }).catch(erro);
      };
    });
  }
  // depois de mover: leva a tela até a aba movida e pisca a linha, para não perder de vista
  function destacar(c, chave) {
    var l = $$("#cf-menu [data-lin]", c).filter(function (r) { var i = $("[data-aba]", r); return i && i.dataset.aba === chave; })[0];
    if (!l) return;
    try { l.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { l.scrollIntoView(); }
    l.style.transition = "background .6s"; l.style.background = "var(--prim-f, rgba(37,99,235,.18))";
    setTimeout(function () { l.style.background = ""; }, 1400);
  }
  // ao arrastar perto da borda de cima/baixo, a tela rola sozinha (a lista é grande)
  function rolarAoArrastar(ev) {
    var y = ev.clientY, h = window.innerHeight, passo = 0;
    if (y < 170) passo = -Math.max(8, (170 - y) / 5); else if (y > h - 110) passo = Math.max(8, (y - (h - 110)) / 4);
    if (!passo) return;
    var e = ev.target, alvo = null;
    while (e && e !== document.body) { var cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 4) { alvo = e; break; } e = e.parentElement; }
    if (alvo) alvo.scrollTop += passo; else window.scrollBy(0, passo);
  }
  function listarMenu(c, base) {
    var el = $("#cf-menu", c); if (!el) return;
    var lista = listaCompleta(base);
    el.innerHTML = lista.map(function (a, i) {
      return '<div class="linha" draggable="' + (semTab || travada ? "false" : "true") + '" data-lin="' + i + '" style="gap:6px;margin:3px 0;align-items:center;padding:4px 6px;border:1px solid var(--borda);border-radius:8px">' +
        '<span class="mudo" title="' + (travada ? "Ordem travada" : "Arraste para mudar de lugar") + '" style="cursor:' + (travada ? "default" : "grab") + '">' + (travada ? "🔒" : "⠿") + "</span>" +
        '<label style="display:flex;gap:8px;align-items:center;flex:1;cursor:pointer"><input type="checkbox" data-aba="' + esc(a[0]) + '"' + (ocultas.indexOf(a[0]) < 0 ? " checked" : "") + (semTab || FIXAS[a[0]] ? " disabled" : "") + "> " + esc(a[1]) + "</label>" +
        '<button class="peq" data-sobe="' + i + '" title="Subir"' + (i === 0 || semTab || travada ? " disabled" : "") + '>↑</button><button class="peq" data-desce="' + i + '" title="Descer"' + (i === lista.length - 1 || semTab || travada ? " disabled" : "") + ">↓</button></div>";
    }).join("") + '<div class="acoes"><button class="' + (travada ? "peq" : "peq prim") + '" id="cf-trava"' + (semTab ? " disabled" : "") + '>' + (travada ? "🔓 Destravar para mudar a ordem" : "🔒 Travar a ordem (para não sair do lugar)") + '</button><button class="peq" id="cf-ordem-zerar"' + (ordem.length && !semTab && !travada ? "" : " disabled") + '>↩ Voltar à ordem original</button></div>' + (travada ? '<p class="peq mudo">Ordem travada: as abas não mudam de lugar até você destravar.</p>' : "");
    function mover(de, para) {
      if (travada || de === para || para < 0 || para >= lista.length) return;
      var chaves = lista.map(function (a) { return a[0]; }), k = chaves.splice(de, 1)[0]; chaves.splice(para, 0, k);
      var antes = ordem; ordem = chaves;
      gravarConfig("abas_ordem", chaves).then(function () { refazerMenu(); listarMenu(c, base); destacar(c, k); }).catch(function (e) { ordem = antes; erro(e); });
    }
    $$("[data-sobe]", el).forEach(function (b) { b.onclick = function () { var i = Number(b.dataset.sobe); mover(i, i - 1); }; });
    $$("[data-desce]", el).forEach(function (b) { b.onclick = function () { var i = Number(b.dataset.desce); mover(i, i + 1); }; });
    var arrastando = null;
    el.ondragover = function (ev) { ev.preventDefault(); rolarAoArrastar(ev); };
    $$("[data-lin]", el).forEach(function (r) {
      r.ondragstart = function (ev) { arrastando = Number(r.dataset.lin); try { ev.dataTransfer.setData("text/plain", String(arrastando)); ev.dataTransfer.effectAllowed = "move"; } catch (e) { /* ok */ } r.style.opacity = ".5"; };
      r.ondragend = function () { r.style.opacity = ""; };
      r.ondragover = function (ev) { ev.preventDefault(); rolarAoArrastar(ev); };
      r.ondrop = function (ev) { ev.preventDefault(); if (arrastando !== null) mover(arrastando, Number(r.dataset.lin)); arrastando = null; };
    });
    $("#cf-trava", el).onclick = function () {
      var novo = !travada;
      gravarConfig("abas_trava", { on: novo }).then(function () { travada = novo; A.avisar(novo ? "Ordem travada." : "Ordem liberada.", "ok"); listarMenu(c, base); }).catch(erro);
    };
    if ($("#cf-ordem-zerar", el)) $("#cf-ordem-zerar", el).onclick = function () {
      var antes = ordem; ordem = [];
      gravarConfig("abas_ordem", []).then(function () { refazerMenu(); listarMenu(c, base); }).catch(function (e) { ordem = antes; erro(e); });
    };
    $$("[data-aba]", el).forEach(function (i) {
      i.onchange = function () {
        var k = i.dataset.aba, novo = ocultas.filter(function (x) { return x !== k; });
        if (!i.checked) novo.push(k);
        gravarConfig("abas_ocultas", novo).then(function () { ocultas = novo; refazerMenu(); }).catch(function (e) { i.checked = !i.checked; erro(e); });
      };
    });
  }
  function refazerMenu() { if (window.AGE_REDESENHAR_ABAS) window.AGE_REDESENHAR_ABAS(); }

  // ---------- criar / editar a estrutura de uma aba ----------
  function editarAba(t, c) {
    var novo = !t, campos = t ? JSON.parse(JSON.stringify(t.campos || [])) : [];
    var j = A.janela("", { titulo: novo ? "Criar aba nova" : "Campos da aba", larga: true, semRascunho: true });
    function desenhar() {
      j.el.innerHTML = (novo && !campos.length ? '<div class="peq mudo">Comece por um modelo pronto (você pode mudar tudo depois):</div><div class="acoes" style="flex-wrap:wrap">' +
          MODELOS.map(function (m, i) { return '<button class="peq" data-mod="' + i + '">' + esc(m.icone + " " + m.nome) + "</button>"; }).join("") + "</div>" : "") +
        '<div class="linha" style="gap:8px;flex-wrap:wrap"><label style="width:90px">Ícone<input id="ea-ic" maxlength="4" value="' + esc(t ? (t.icone || "📋") : (j.ic || "📋")) + '"></label><label style="flex:1;min-width:200px">Nome da aba<input id="ea-nome" maxlength="40" value="' + esc(t ? t.nome : (j.nome || "")) + '" placeholder="Ex.: Ferramentas"></label></div>' +
        '<h4 style="margin:10px 0 4px">Campos</h4><div id="ea-campos">' + campos.map(function (f, i) {
          return '<div class="linha" data-i="' + i + '" style="gap:6px;margin:6px 0;align-items:flex-end;flex-wrap:wrap"><label style="flex:2;min-width:150px">Nome do campo<input class="ea-n" maxlength="40" value="' + esc(f.nome) + '"></label>' +
            '<label style="width:170px">Tipo<select class="ea-t">' + TIPOS.map(function (x) { return '<option value="' + x[0] + '"' + (f.tipo === x[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>" +
            (f.tipo === "lista" ? '<label style="flex:2;min-width:180px">Opções (separe por vírgula)<input class="ea-o" value="' + esc((f.opcoes || []).join(", ")) + '"></label>' : "") +
            '<button class="peq perigo" data-x="' + i + '" title="Tirar este campo">✕</button></div>';
        }).join("") + "</div>" +
        '<div class="acoes"><button class="peq" id="ea-add">➕ Campo</button></div>' +
        (novo ? "" : '<p class="peq mudo">Tirar um campo esconde a coluna; o que já foi digitado nele continua guardado.</p>') +
        '<div class="acoes"><button class="prim" id="ea-ok">💾 Salvar</button><button id="ea-cancela">Cancelar</button></div>';
      $$("[data-mod]", j.el).forEach(function (b) {
        b.onclick = function () { var m = MODELOS[Number(b.dataset.mod)]; j.ic = m.icone; j.nome = m.nome; campos = m.campos.map(function (x) { return { id: idCampo(), nome: x[0], tipo: x[1], opcoes: x[2] ? x[2].split(",").map(function (s) { return s.trim(); }) : undefined }; }); desenhar(); };
      });
      $("#ea-add", j.el).onclick = function () { ler(); campos.push({ id: idCampo(), nome: "", tipo: "texto" }); desenhar(); };
      $$("[data-x]", j.el).forEach(function (b) { b.onclick = function () { ler(); campos.splice(Number(b.dataset.x), 1); desenhar(); }; });
      $$(".ea-t", j.el).forEach(function (s) { s.onchange = function () { ler(); desenhar(); }; });
      $("#ea-cancela", j.el).onclick = function () { j.fechar(); };
      $("#ea-ok", j.el).onclick = salvar;
    }
    function ler() {
      j.ic = $("#ea-ic", j.el).value; j.nome = $("#ea-nome", j.el).value;
      $$("#ea-campos [data-i]", j.el).forEach(function (d) {
        var f = campos[Number(d.dataset.i)]; f.nome = $(".ea-n", d).value; f.tipo = $(".ea-t", d).value;
        if (f.tipo === "lista") f.opcoes = ($(".ea-o", d) ? $(".ea-o", d).value : (f.opcoes || []).join(",")).split(",").map(function (s) { return s.trim(); }).filter(Boolean); else delete f.opcoes;
      });
    }
    function salvar() {
      ler();
      var nome = String(j.nome || "").replace(/\s+/g, " ").trim(), ic = String(j.ic || "").trim() || "📋";
      var cs = campos.filter(function (f) { return String(f.nome).trim(); }).map(function (f) { f.nome = String(f.nome).replace(/\s+/g, " ").trim(); return f; });
      if (!nome) { A.avisar("Dê um nome para a aba.", "erro"); return; }
      if (!cs.length) { A.avisar("Crie pelo menos um campo.", "erro"); return; }
      var lstSem = cs.filter(function (f) { return f.tipo === "lista" && !(f.opcoes || []).length; })[0];
      if (lstSem) { A.avisar("O campo “" + lstSem.nome + "” é uma lista: escreva as opções, separadas por vírgula.", "erro"); return; }
      var d = { nome: nome, icone: ic, campos: cs };
      var p = novo ? run(P.sb.from("abas_custom").insert(Object.assign({ ordem: abas.length }, d)).select().single()) : run(P.sb.from("abas_custom").update(d).eq("id", t.id).select().single());
      p.then(function (r) {
        var reg = r && r.data;
        if (novo) { abas.push(reg || Object.assign({ id: "?" }, d)); } else { Object.assign(t, d); }
        j.fechar(); A.avisar("Aba salva.", "ok"); refazerMenu(); ver(c, P);
        if (novo && reg && reg.id) location.hash = "#x-" + reg.id;
      }).catch(erro);
    }
    desenhar();
  }

  // ---------- uma aba personalizada ----------
  function valorTxt(f, v) {
    if (v === undefined || v === null || v === "") return "";
    if (f.tipo === "valor") return din(v);
    if (f.tipo === "numero") return Number(v).toLocaleString("pt-BR");
    if (f.tipo === "data") return A.dataSimples(v);
    if (f.tipo === "simnao") return v === true || v === "sim" ? "Sim" : "Não";
    return String(v);
  }
  function titulo(t, r) {
    var cs = t.campos || [], d = r.dados || {}, f = cs.filter(function (x) { return (x.tipo === "texto" || x.tipo === "lista") && d[x.id]; })[0];
    return f ? String(d[f.id]) : (cs[0] && valorTxt(cs[0], d[cs[0].id])) || "Registro";
  }
  function verAba(c, ctx, id) {
    P = ctx;
    var t = abas.filter(function (x) { return x.id === id; })[0];
    if (!t) { c.innerHTML = '<div class="cartao vazio">Aba não encontrada. Ela pode ter sido apagada.</div>'; return; }
    c.innerHTML = '<div class="cab-secao"><h2>' + esc(t.icone || "📋") + " " + esc(t.nome) + '</h2><span><button class="prim" id="xa-novo">➕ Novo registro</button> <button id="xa-csv" title="Baixa uma planilha">📤 Exportar planilha</button></span></div>' +
      '<div class="filtros"><input type="search" id="xa-busca" placeholder="🔍 Buscar" value="' + esc(filtro) + '"></div><div id="xa-tot"></div><div id="xa-lista"><span class="carregando"></span></div>';
    $("#xa-novo", c).onclick = function () { editarReg(t, null, c); };
    $("#xa-busca", c).oninput = function () { filtro = this.value; listarRegs(t, c); };
    $("#xa-csv", c).onclick = function () { csv(t); };
    run(P.sb.from("abas_custom_registros").select("*").eq("aba_id", t.id).order("criado_em", { ascending: false }).limit(3000)).then(function (r) { regs = r.data || []; listarRegs(t, c); }).catch(function (e) { regs = []; erro(e); listarRegs(t, c); });
  }
  function filtrados(t) {
    var b = semAc(filtro);
    return regs.filter(function (r) { return !b || b.split(/\s+/).every(function (p) { return semAc((t.campos || []).map(function (f) { return valorTxt(f, (r.dados || {})[f.id]); }).join(" ")).indexOf(p) >= 0; }); });
  }
  function listarRegs(t, c) {
    var el = $("#xa-lista", c); if (!el) return;
    var ls = filtrados(t), cs = t.campos || [];
    var somas = cs.filter(function (f) { return f.tipo === "valor" || f.tipo === "numero"; }).map(function (f) {
      var s = ls.reduce(function (x, r) { return x + (Number((r.dados || {})[f.id]) || 0); }, 0); return esc(f.nome) + ": <b>" + (f.tipo === "valor" ? din(s) : s.toLocaleString("pt-BR")) + "</b>";
    });
    $("#xa-tot", c).innerHTML = '<div class="peq mudo" style="margin-bottom:8px">' + ls.length + " registro(s)" + (somas.length ? " · Soma — " + somas.join(" · ") : "") + "</div>";
    if (!regs.length) { el.innerHTML = '<div class="cartao vazio">Nenhum registro ainda. Toque em ➕ Novo registro.</div>'; return; }
    el.innerHTML = ls.map(function (r) {
      var d = r.dados || {};
      return '<div class="cartao" data-r="' + esc(r.id) + '"><h3 style="margin:0 0 4px">' + esc(titulo(t, r)) + "</h3>" +
        cs.map(function (f) { var v = valorTxt(f, d[f.id]); return v && String(v) !== titulo(t, r) ? '<div class="peq"><span class="mudo">' + esc(f.nome) + ":</span> " + esc(v) + "</div>" : ""; }).join("") +
        '<div class="acoes" style="margin-top:6px"><button class="peq" data-ed>✏️ Editar</button><button class="peq perigo" data-del>🗑 Excluir</button></div></div>';
    }).join("") || '<div class="cartao vazio">Nada com essa busca.</div>';
    $$("[data-r]", el).forEach(function (cx) {
      var r = regs.filter(function (x) { return x.id === cx.dataset.r; })[0];
      $("[data-ed]", cx).onclick = function () { editarReg(t, r, c); };
      $("[data-del]", cx).onclick = function () {
        if (!A.confirmar("Excluir “" + titulo(t, r) + "”?")) return;
        run(P.sb.from("abas_custom_registros").delete().eq("id", r.id)).then(function () { regs = regs.filter(function (x) { return x.id !== r.id; }); listarRegs(t, c); }).catch(erro);
      };
    });
  }
  function editarReg(t, r, c) {
    var d = r ? r.dados || {} : {}, cs = t.campos || [];
    var j = A.janela(cs.map(function (f) {
      var v = d[f.id], campo;
      if (f.tipo === "simnao") campo = '<input type="checkbox" class="xr" data-f="' + f.id + '"' + (v === true || v === "sim" ? " checked" : "") + ">";
      else if (f.tipo === "lista") campo = '<select class="xr" data-f="' + f.id + '"><option value=""></option>' + (f.opcoes || []).map(function (o) { return '<option' + (v === o ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") + "</select>";
      else if (f.tipo === "data") campo = '<input type="date" class="xr" data-f="' + f.id + '" value="' + esc(v || "") + '">';
      else campo = '<input class="xr" data-f="' + f.id + '" ' + (f.tipo === "texto" ? "" : 'inputmode="decimal" data-sem-correcao ') + 'value="' + esc(v === undefined || v === null ? "" : (f.tipo === "valor" && v !== "" ? String(v).replace(".", ",") : v)) + '">';
      return "<label>" + esc(f.nome) + (f.tipo === "valor" ? " (R$)" : "") + campo + "</label>";
    }).join("") + '<div class="acoes"><button class="prim" id="xr-ok">💾 Salvar</button><button id="xr-x">Cancelar</button></div>', { titulo: r ? "Editar registro" : "Novo registro" });
    $("#xr-x", j.el).onclick = function () { j.fechar(); };
    $("#xr-ok", j.el).onclick = function () {
      var dados = Object.assign({}, d);
      $$(".xr", j.el).forEach(function (i) {
        var f = cs.filter(function (x) { return x.id === i.dataset.f; })[0], v;
        if (f.tipo === "simnao") v = i.checked; else if (f.tipo === "valor" || f.tipo === "numero") { v = String(i.value).trim() === "" ? "" : A.lerNumero(i.value); } else v = String(i.value).trim();
        dados[f.id] = v;
      });
      if (!cs.some(function (f) { var v = dados[f.id]; return v !== "" && v !== undefined && v !== false; })) { A.avisar("Preencha pelo menos um campo.", "erro"); return; }
      var p = r ? run(P.sb.from("abas_custom_registros").update({ dados: dados, atualizado_em: new Date().toISOString() }).eq("id", r.id).select().single())
        : run(P.sb.from("abas_custom_registros").insert({ aba_id: t.id, dados: dados }).select().single());
      p.then(function (x) { var n = x && x.data; if (r) r.dados = dados; else regs.unshift(n || { id: "?" + Date.now(), aba_id: t.id, dados: dados, criado_em: new Date().toISOString() }); j.fechar(); listarRegs(t, c); }).catch(erro);
    };
  }
  function csv(t) {
    var cs = t.campos || [], ls = filtrados(t);
    function q(v) { return '"' + String(v === undefined || v === null ? "" : v).replace(/"/g, '""') + '"'; }
    var txt = "﻿" + cs.map(function (f) { return q(f.nome); }).join(";") + "\n" + ls.map(function (r) { return cs.map(function (f) { var v = (r.dados || {})[f.id]; return q(f.tipo === "valor" || f.tipo === "numero" ? (v === "" || v === undefined ? "" : String(v).replace(".", ",")) : valorTxt(f, v)); }).join(";"); }).join("\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" })); a.download = String(t.nome).replace(/[\\/:*?"<>|]+/g, "-") + ".csv";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    A.avisar("Planilha baixada (abre no Excel).", "ok");
  }

  window.AGE_CONF = { carregar: carregar, menu: menu, ver: ver, verAba: verAba };
})();
