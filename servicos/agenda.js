// Painel do dono — 📅 AGENDA: calendário futurista com relógio ao vivo, feriados e os compromissos do dia.
// Mostra os seus compromissos (visitas, reuniões, prazos...) e, sozinhos, os serviços com data prevista e os vencimentos de impostos.
// O relógio do topo e o calendário se atualizam sozinhos (segundo a segundo, na virada do dia e a cada minuto buscando novidades).
// Tabela: agenda_eventos.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, ev = [], semTabela = false, mes = null, sel = null, raiz = null, busca = null, vista = "mes";
  var AVISOS = [["", "Não avisar"], ["0", "Na hora"], ["30", "30 min antes"], ["60", "1 hora antes"], ["120", "2 horas antes"], ["1440", "1 dia antes"]];
  var TIPOS = { visita: ["🏠", "Visita"], reuniao: ["🤝", "Reunião"], servico: ["🔧", "Serviço"], prazo: ["⏰", "Prazo"], lembrete: ["🔔", "Lembrete"], outro: ["📌", "Outro"] };
  // tipos de compromisso editáveis (sem SQL novo para a lista): app_config "agenda_tipos" = [{k, nome, ic, cor}] — k de fábrica (visita...) só muda nome/ícone; k "x_…" são seus.
  var BASE = JSON.parse(JSON.stringify(TIPOS)), CORES_BASE = { visita: "#38e8ff", reuniao: "#b49bff", servico: "#5dff9c", prazo: "#ff6b8a", lembrete: "#ffcf6b", outro: "#9fb3c8" };
  var CH_TIPOS = "age_agenda_tipos", tiposLista = null, tiposExiste = false;
  function aplicarTipos(l) {
    Object.keys(TIPOS).forEach(function (k) { delete TIPOS[k]; });
    Object.keys(BASE).forEach(function (k) { TIPOS[k] = BASE[k].slice(); });
    var css = "";
    (l || []).forEach(function (t) {
      if (!t || !t.k) return;
      if (BASE[t.k]) { TIPOS[t.k] = [t.ic || BASE[t.k][0], t.nome || BASE[t.k][1]]; return; }
      var cor = /^#[0-9a-fA-F]{6}$/.test(t.cor || "") ? t.cor : "#ff9f43";
      TIPOS[t.k] = [t.ic || "📌", t.nome || t.k];
      css += ".t-" + t.k + "{color:" + cor + "}.pt.t-" + t.k + "{background:" + cor + "}.ag-ci.t-" + t.k + "{border-left-color:" + cor + "}.ag-it.t-" + t.k + "{border-left-color:" + cor + "}\n";
    });
    var st = document.getElementById("ag-tipos-css");
    if (!st) { st = document.createElement("style"); st.id = "ag-tipos-css"; document.head.appendChild(st); }
    st.textContent = css;
  }
  function carregarTipos(depois) {
    if (tiposLista !== null) { depois(); return; }
    function local() { try { return JSON.parse(localStorage.getItem(CH_TIPOS) || "[]"); } catch (e) { return []; } }
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", "agenda_tipos")).then(function (r) {
      var c = !r.error && r.data && r.data[0]; tiposExiste = !!c;
      tiposLista = c && c.valor && Array.isArray(c.valor.tipos) ? c.valor.tipos : local();
    }).catch(function () { tiposLista = local(); }).then(function () { aplicarTipos(tiposLista); depois(); });
  }
  function gravarTipos(l) {
    tiposLista = l; aplicarTipos(l);
    try { localStorage.setItem(CH_TIPOS, JSON.stringify(l)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: { tipos: l }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(tiposExiste ? P.sb.from("app_config").update(d).eq("chave", "agenda_tipos") : P.sb.from("app_config").insert(Object.assign({ chave: "agenda_tipos" }, d)))
      .then(function (r) { if (r && r.error) throw r.error; tiposExiste = true; });
  }
  var MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  var DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"], DIAS_L = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

  function p2(n) { return ("0" + n).slice(-2); }
  function iso(d) { return A.isoLocal(d); }
  function deIso(s) { var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); }
  // modelos de compromisso: preenchem o formulário (menos o dia). Os seus modelos ficam salvos neste aparelho.
  var MODELOS_AG = [
    { nome: "Visita técnica com as lojas de tinta", tipo: "visita", ini: "09:00", fim: "10:00", aviso: 1440, obs: "Pauta da visita técnica:\n- Avaliar o piso e o estado da tinta atual\n- Confirmar se o produto indicado é compatível com o piso (asfalto) e com uso externo\n- Pedir o rendimento real do produto no piso e o tempo de secagem entre demãos\n- Pedir o laudo do fabricante e o termo de garantia\n- Conferir quantidades, larguras das linhas e cores\n- Combinar prazo de entrega e condições de pagamento da loja" },
    { nome: "Reunião com o síndico (proposta e contrato)", tipo: "reuniao", ini: "10:00", fim: "11:00", aviso: 60, obs: "Pauta:\n- Apresentar a proposta e tirar dúvidas\n- Combinar contrato: prazo, forma de pagamento, início e garantia\n- Pegar dados do contrato: CNPJ, endereço e nome do representante" },
    { nome: "Visita para levantamento e orçamento", tipo: "visita", ini: "09:00", fim: "10:00", aviso: 60, obs: "Levar: trena, planta, celular para fotos e caderno.\nMedir, fotografar e anotar o que precisa ser feito." },
    { nome: "Início da obra", tipo: "servico", ini: "07:00", fim: "", aviso: 1440, obs: "Conferir: materiais entregues, equipe, EPIs, isolamento e sinalização da área, acesso liberado pela administração." },
    { nome: "Vistoria de entrega com o cliente", tipo: "visita", ini: "", fim: "", aviso: 60, obs: "Vistoria dos serviços, pendências anotadas e aceite por escrito." },
    { nome: "Acerto quinzenal (cobrança / medição)", tipo: "prazo", ini: "", fim: "", aviso: 0, obs: "Conferir a medição da quinzena e cobrar a parcela combinada no contrato." }
  ];
  var CH_MOD = "age_agenda_modelos_v1";
  function lerMods() { try { var o = JSON.parse(localStorage.getItem(CH_MOD) || "[]"); return Array.isArray(o) ? o : []; } catch (e) { return []; } }
  function guardarMods(l) { try { localStorage.setItem(CH_MOD, JSON.stringify(l)); } catch (e) { /* ignora */ } }
  function todosMods() { return MODELOS_AG.concat(lerMods().map(function (m) { return Object.assign({ meu: true }, m); })); }
  function semT(e) { return /does not exist|schema cache|PGRST205|42P01/i.test(String((e && (e.message || e.code)) || e)); }
  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function dataLonga(d) { return DIAS_L[d.getDay()] + ", " + d.getDate() + " de " + MESES[d.getMonth()].toLowerCase() + " de " + d.getFullYear(); }

  // ---------- relógio ao vivo (topo do app e painel da agenda) ----------
  var rel = { ligado: false, dia: "", min: "" };
  function relogio() {
    function tick() {
      var d = new Date(), hh = p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds());
      $$("[data-rel=hora]").forEach(function (e) { if (e.textContent !== hh) e.textContent = hh; });
      var dt = DIAS[d.getDay()] + ", " + p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + d.getFullYear();
      $$("[data-rel=data]").forEach(function (e) { if (e.textContent !== dt) e.textContent = dt; });
      var dia = iso(d), min = hh.slice(0, 5);
      if (rel.dia && dia !== rel.dia) document.dispatchEvent(new CustomEvent("age-dia"));
      if (rel.min && min !== rel.min) document.dispatchEvent(new CustomEvent("age-minuto"));
      rel.dia = dia; rel.min = min;
    }
    tick();
    if (rel.ligado) return;
    rel.ligado = true;
    setInterval(tick, 1000);
  }

  // ---------- feriados nacionais ----------
  function pascoa(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mm = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mm - 1, dd);
  }
  var cacheF = {};
  function feriados(y) {
    if (cacheF[y]) return cacheF[y];
    var f = {}, P0 = pascoa(y);
    function add(d, n) { f[iso(d)] = n; }
    function mov(dias) { var d = new Date(P0); d.setDate(d.getDate() + dias); return d; }
    [[0, 1, "Confraternização Universal"], [3, 21, "Tiradentes"], [4, 1, "Dia do Trabalho"], [8, 7, "Independência"], [9, 12, "N. Sra. Aparecida"], [10, 2, "Finados"], [10, 15, "Proclamação da República"], [10, 20, "Consciência Negra"], [11, 25, "Natal"]]
      .forEach(function (x) { add(new Date(y, x[0], x[1]), x[2]); });
    add(mov(-48), "Carnaval (ponto facultativo)"); add(mov(-47), "Carnaval (ponto facultativo)"); add(mov(-2), "Sexta-feira Santa"); add(mov(60), "Corpus Christi (ponto facultativo)");
    cacheF[y] = f; return f;
  }

  // ---------- dados ----------
  function carregar(depois) {
    run(P.sb.from("agenda_eventos").select("*").order("data").order("hora_ini").limit(5000)).then(function (r) { ev = r.data || []; semTabela = false; })
      .catch(function (e) { ev = []; semTabela = semT(e); if (!semTabela && !busca) { busca = 1; A.avisar(A.msgErro ? A.msgErro(e) : e.message, "erro"); } })
      .then(depois);
  }
  function itensDo(dIso) {
    var out = [];
    ev.forEach(function (e) { if (e.data === dIso) out.push({ src: "ev", e: e, hora: String(e.hora_ini || "").slice(0, 5), fim: String(e.hora_fim || "").slice(0, 5), titulo: e.titulo, tipo: e.tipo, onde: e.onde, feito: e.feito, aviso: e.avisar_min }); });
    ((P.S.serv) || []).forEach(function (s) {
      if (s.data_prevista === dIso && s.status !== "concluido" && s.status !== "cancelado") {
        var o = P.porId(P.S.obras, s.obra_id);
        // 📦 aguardando material: com "voltar em" aparece só no dia da volta (com o aviso); sem data, sai da Agenda e fica nas Pendências da tela Hoje
        var sm = P.semMaterial ? P.semMaterial(s) : null;
        if (sm && dIso < A.isoLocal(new Date())) return;
        out.push({ src: "serv", s: s, hora: "", titulo: (sm ? "📦 AGUARDANDO MATERIAL — " : "") + (o ? o.cliente : "Serviço") + (s.descricao ? " — " + s.descricao : ""), tipo: "servico", onde: o && o.endereco });
      }
    });
    ((P.S.impParcelas) || []).forEach(function (p) {
      if (p.vencimento === dIso && !p.pago_em) {
        var d = ((P.S.impDividas) || []).filter(function (x) { return x.id === p.parcelamento_id; })[0];
        out.push({ src: "imp", hora: "", titulo: "Vence: " + (d ? d.nome : "imposto") + " · " + A.dinheiro(p.valor), tipo: "prazo" });
      }
    });
    out.sort(function (a, b) { return (a.hora || "") < (b.hora || "") ? -1 : (a.hora || "") > (b.hora || "") ? 1 : 0; });
    return out;
  }
  function proximo() {
    var agora = new Date(), hoje = iso(agora), hh = p2(agora.getHours()) + ":" + p2(agora.getMinutes());
    for (var i = 0; i < 60; i++) {
      var d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + i), di = iso(d);
      var it = itensDo(di).filter(function (x) { return x.src !== "ev" || !x.feito; }).filter(function (x) { return di !== hoje || !x.hora || x.hora >= hh; })[0];
      if (it) return { d: d, di: di, it: it };
    }
    return null;
  }

  // ---------- tela ----------
  function ver(c, ctx) {
    P = ctx; raiz = c; busca = null;
    var h = new Date(); mes = new Date(h.getFullYear(), h.getMonth(), 1); sel = iso(h);
    c.innerHTML = '<div class="cab-secao"><h2>📅 Agenda</h2></div><div class="cartao vazio">Carregando...</div>';
    carregarTipos(function () { carregar(function () { desenhar(); iniciarAuto(); }); });
  }
  var auto = false;
  function vivo() { return raiz && document.body.contains(raiz) && $("#ag-grade", raiz); }
  function iniciarAuto() {
    if (auto) return; auto = true;
    function atualizar(recarregar) {
      if (!vivo() || $(".fundo-modal")) return;
      if (recarregar) { var antes = JSON.stringify(ev); carregar(function () { if (vivo() && !$(".fundo-modal") && JSON.stringify(ev) !== antes) desenhar(); }); } else desenhar();
    }
    document.addEventListener("age-dia", function () { if (!vivo()) return; var h = new Date(); mes = new Date(h.getFullYear(), h.getMonth(), 1); sel = iso(h); atualizar(true); });
    var n = 0;
    document.addEventListener("age-minuto", function () { if (!vivo()) return; var pr = $("#ag-prox", raiz); if (pr) pr.innerHTML = htmlProximo(); if (++n % 2 === 0) atualizar(true); });   // a cada 2 min busca novidades
    document.addEventListener("visibilitychange", function () { if (!document.hidden) atualizar(true); });
  }
  function htmlProximo() {
    var x = proximo();
    if (!x) return '<span class="mudo">Nenhum compromisso nos próximos 60 dias.</span>';
    var quando = x.di === iso(new Date()) ? "Hoje" : DIAS[x.d.getDay()] + ", " + p2(x.d.getDate()) + "/" + p2(x.d.getMonth() + 1);
    return "Próximo: <b>" + esc(TIPOS[x.it.tipo] ? TIPOS[x.it.tipo][0] : "📌") + " " + esc(x.it.titulo) + "</b> · " + esc(quando) + (x.it.hora ? " às " + esc(x.it.hora) : "");
  }
  function semanaDe(di) { var d = deIso(di); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()); }
  function rotuloSemana(a) {
    var b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6), m1 = MESES[a.getMonth()].slice(0, 3).toLowerCase(), m2 = MESES[b.getMonth()].slice(0, 3).toLowerCase();
    return a.getDate() + (a.getMonth() === b.getMonth() ? "" : " " + m1) + " – " + b.getDate() + " " + m2 + " " + b.getFullYear();
  }
  // 📋 cronograma da obra: cola uma linha por semana ("S1 | Linhas das vagas: blocos 1-10") e cria um compromisso por linha, a partir da data de início
  function cronograma() {
    var seg = (function () { var d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return iso(d); })();
    var j = A.janela('<p class="mudo peq" style="margin-top:0">Cole <b>uma linha por semana</b> no formato <code>S1 | o que será feito</code> (também vale <code>Semana 1: ...</code>). O app cria um compromisso <b>🔧 Serviço</b> para cada linha, na data de início da semana. Várias linhas da mesma semana viram vários compromissos.</p>' +
      '<div class="linha" style="gap:8px"><label style="flex:2;min-width:200px">Obra (aparece no título)<input id="cr-obra" maxlength="60" placeholder="Ex.: Orion – sinalização"></label><label style="width:180px">Início da semana 1<input id="cr-ini" type="date" value="' + seg + '"></label></div>' +
      '<label>Cronograma<textarea id="cr-txt" rows="10" style="width:100%" spellcheck="false"></textarea></label><div class="acoes"><button class="prim" id="cr-ok">➕ Criar na Agenda</button><button id="cr-x">Cancelar</button></div>', { titulo: "📋 Cronograma da obra", larga: true, semRascunho: true });
    $("#cr-x", j.el).onclick = function () { j.fechar(); };
    $("#cr-ok", j.el).onclick = function () {
      var obra = $("#cr-obra", j.el).value.trim(), ini = $("#cr-ini", j.el).value, linhas = [];
      if (!ini) { A.avisar("Escolha a data de início da semana 1.", "erro"); return; }
      $("#cr-txt", j.el).value.split(/\n+/).forEach(function (l) {
        var m = /^\s*(?:s|sem(?:ana)?)\s*\.?\s*(\d{1,2})\s*[|:\-–—]\s*(.+?)\s*$/i.exec(l); if (!m) return;
        var d = deIso(ini); d.setDate(d.getDate() + (Number(m[1]) - 1) * 7);
        linhas.push({ titulo: ((obra ? obra + " · " : "") + "S" + Number(m[1]) + ": " + m[2]).slice(0, 200), tipo: "servico", data: iso(d), hora_ini: null, hora_fim: null, avisar_min: null, onde: null, funcionario_id: null, obs: "Cronograma da obra" + (obra ? " " + obra : "") + " · semana " + Number(m[1]), feito: false });
      });
      if (!linhas.length) { A.avisar("Não achei linhas no formato “S1 | texto”.", "erro"); return; }
      run(P.sb.from("agenda_eventos").insert(linhas).select()).then(function (r) {
        ev = ev.concat((r.data || []).length ? r.data : linhas); sel = linhas[0].data; var d0 = deIso(sel); mes = new Date(d0.getFullYear(), d0.getMonth(), 1); j.fechar(); desenhar(); A.avisar(linhas.length + " compromisso(s) criado(s) na Agenda", "ok");
      }).catch(function (er) { A.avisar(A.msgErro ? A.msgErro(er) : er.message, "erro"); });
    };
  }
  function desenhar() {
    if (!raiz) return;
    var y = mes.getFullYear(), m = mes.getMonth(), hoje = iso(new Date()), ini = new Date(y, m, 1 - new Date(y, m, 1).getDay()), fer = {}, dsel = deIso(sel), sem = vista === "sem";
    [y - 1, y, y + 1].forEach(function (a) { var f = feriados(a); Object.keys(f).forEach(function (k) { fer[k] = f[k]; }); });
    var corpo = "", rotulo = MESES[m] + " " + y;
    if (!sem) {
      var cel = "";
      for (var i = 0; i < 42; i++) {
        var d = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i), di = iso(d), L = itensDo(di), dots = L.slice(0, 4).map(function (x) { return '<i class="pt t-' + esc(x.tipo) + '"></i>'; }).join("");
        cel += '<button class="ag-dia' + (d.getMonth() !== m ? " fora" : "") + (di === hoje ? " hoje" : "") + (di === sel ? " sel" : "") + (fer[di] ? " fer" : "") + (d.getDay() === 0 || d.getDay() === 6 ? " fds" : "") + '" data-d="' + di + '" title="' + esc(fer[di] || "") + '"><span class="n">' + d.getDate() + "</span><span class=\"pts\">" + dots + (L.length > 4 ? '<em>+' + (L.length - 4) + "</em>" : "") + "</span></button>";
      }
      corpo = '<div class="ag-sem">' + DIAS.map(function (x) { return "<div>" + x + "</div>"; }).join("") + '</div><div class="ag-grade" id="ag-grade">' + cel + "</div>";
    } else {
      var a0 = semanaDe(sel), cols = "";
      rotulo = rotuloSemana(a0);
      for (var k = 0; k < 7; k++) {
        var dk = new Date(a0.getFullYear(), a0.getMonth(), a0.getDate() + k), dik = iso(dk), Lk = itensDo(dik);
        cols += '<div class="ag-col' + (dik === hoje ? " hoje" : "") + (fer[dik] ? " fer" : "") + (dik === sel ? " sel" : "") + '"><div class="ag-ch"><span><b>' + DIAS[dk.getDay()] + '</b> <span class="n">' + dk.getDate() + "</span></span>" +
          '<button class="peq" data-novo="' + dik + '"' + (semTabela ? " disabled" : "") + ' aria-label="Novo compromisso neste dia">+</button></div>' + (fer[dik] ? '<div class="ag-fer">🎌 ' + esc(fer[dik]) + "</div>" : "") +
          (Lk.length ? Lk.map(function (x) {
            var at = x.src === "ev" ? ' data-ed="' + esc(x.e.id) + '"' : ' data-abrir="' + (x.src === "serv" ? "s:" + esc(x.s.id) : "i") + '"';
            return '<div class="ag-ci t-' + esc(x.tipo) + (x.feito ? " feito" : "") + '"' + at + ' role="button" tabindex="0"><span class="h">' + (x.hora ? esc(x.hora) : "dia todo") + "</span> " + (TIPOS[x.tipo] || TIPOS.outro)[0] + " " + esc(x.titulo) + (x.aviso !== null && x.aviso !== undefined && x.src === "ev" ? " 🔔" : "") + "</div>";
          }).join("") : '<div class="ag-vz">—</div>') + "</div>";
      }
      corpo = '<div class="ag-semana" id="ag-grade">' + cols + "</div>";
    }
    raiz.innerHTML = '<div class="cab-secao"><h2>📅 Agenda</h2><span><button class="prim" id="ag-novo"' + (semTabela ? " disabled" : "") + ">+ Novo compromisso</button> <button id=\"ag-cron\"" + (semTabela ? " disabled" : "") + ">📋 Cronograma da obra</button></span></div>" +
      (semTabela ? '<div class="aviso">Para criar compromissos, rode no Supabase o <b>agenda.sql</b> (tabela <b>agenda_eventos</b>) e atualize o app. Enquanto isso a agenda já mostra os serviços com data prevista e os vencimentos de impostos.</div>' : "") +
      '<div class="ag"><div class="ag-hud"><div><div class="ag-rel" data-rel="hora"></div><div class="ag-data" data-rel="data"></div></div><div class="ag-prox" id="ag-prox">' + htmlProximo() + "</div></div>" +
      '<div class="ag-vistas"><button data-vista="mes" class="' + (!sem ? "on" : "") + '">Mês</button><button data-vista="sem" class="' + (sem ? "on" : "") + '">Semana</button></div>' +
      '<div class="ag-nav"><button data-nav="-1" aria-label="' + (sem ? "Semana anterior" : "Mês anterior") + '">‹</button><div class="ag-mes">' + esc(rotulo) + '</div><button data-nav="1" aria-label="' + (sem ? "Próxima semana" : "Próximo mês") + '">›</button><button data-nav="0" class="ag-hj">Hoje</button></div>' +
      corpo + '<div class="ag-leg">' + Object.keys(TIPOS).map(function (k) { return '<span><i class="pt t-' + k + '"></i>' + TIPOS[k][1] + "</span>"; }).join("") + "<span>🔔 aviso no Telegram</span></div></div>" +
      (sem ? "" : '<div class="cartao"><div class="linha" style="justify-content:space-between"><h3 style="margin:0">' + esc(dataLonga(dsel)) + "</h3><button class=\"peq\" id=\"ag-novo2\"" + (semTabela ? " disabled" : "") + ">+ Neste dia</button></div>" +
        (fer[sel] ? '<p class="peq" style="color:var(--atencao,#b7791f);margin:6px 0 0">🎌 ' + esc(fer[sel]) + "</p>" : "") + '<div id="ag-dia-lista">' + htmlDia(sel) + "</div></div>");
    relogio();
    $$("[data-d]", raiz).forEach(function (b) { b.onclick = function () { sel = b.dataset.d; var d = deIso(sel); mes = new Date(d.getFullYear(), d.getMonth(), 1); desenhar(); }; });
    $$("[data-vista]", raiz).forEach(function (b) { b.onclick = function () { vista = b.dataset.vista; desenhar(); }; });
    $$("[data-nav]", raiz).forEach(function (b) {
      b.onclick = function () {
        var n = Number(b.dataset.nav), h = new Date();
        if (n === 0) { mes = new Date(h.getFullYear(), h.getMonth(), 1); sel = iso(h); }
        else if (vista === "sem") { var d = deIso(sel); sel = iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n)); var d2 = deIso(sel); mes = new Date(d2.getFullYear(), d2.getMonth(), 1); }
        else mes = new Date(mes.getFullYear(), mes.getMonth() + n, 1);
        desenhar();
      };
    });
    $("#ag-novo", raiz).onclick = function () { editar(null, sel); };
    $("#ag-cron", raiz).onclick = function () { cronograma(); };
    if ($("#ag-novo2", raiz)) $("#ag-novo2", raiz).onclick = function () { editar(null, sel); };
    $$("[data-novo]", raiz).forEach(function (b) { b.onclick = function () { editar(null, b.dataset.novo); }; });
    $$(".ag-ci", raiz).forEach(function (el) { el.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.click(); } }; });
    ligarDia();
  }
  function linkAppFunc(f) { return new URL("funcionario.html", location.href).href.split("#")[0].split("?")[0] + "#t=" + f.token; }
  // depois de salvar com responsável: confirma que já aparece no app dele e oferece o aviso pelo WhatsApp (com rota e link do app)
  function avisoEnvio(v) {
    var f = ((P.S.func) || []).filter(function (x) { return x.id === v.funcionario_id; })[0]; if (!f) return;
    var quando = A.dataSimples(v.data) + (v.hora_ini ? " às " + String(v.hora_ini).slice(0, 5) : "") + (v.hora_fim ? " (até " + String(v.hora_fim).slice(0, 5) + ")" : "");
    var t = "Olá, " + f.nome.split(" ")[0] + "! Novo compromisso na sua agenda da *AGE Elétrica e Pintura*:\n\n*" + v.titulo + "*\n🗓 " + quando +
      (v.onde ? "\n📍 " + v.onde + "\n🧭 Rota: " + "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + encodeURIComponent(String(v.onde).replace(/^\s*(na|no|em)\s+/i, "").trim()) : "") +
      (v.obs ? "\n\n" + v.obs : "") + "\n\nTambém está no seu app (Minha agenda), com o botão de rota:\n" + linkAppFunc(f);
    var url = linkAppFunc(f), pn = f.nome.split(" ")[0];
    var j2 = A.janela('<p>✅ O compromisso já aparece no app de <b>' + esc(pn) + '</b> (atualiza sozinho em até 2 minutos).</p>' +
      '<p class="peq mudo">Link do app de ' + esc(pn) + ' (é pessoal: só dele):</p><input id="ae-link" readonly style="width:100%" value="' + esc(url) + '">' +
      '<div class="acoes">' +
      '<button class="prim" id="ae-copiar">🔗 Copiar link</button>' +
      '<button class="prim" id="ae-msg">📤 Compartilhar mensagem pronta</button>' +
      (f.telefone ? '<a class="botao zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(f.telefone, t)) + '">📲 WhatsApp de ' + esc(pn) + '</a>' : '<span class="mudo peq">Cadastre o telefone dele na Equipe para abrir direto no WhatsApp dele.</span>') +
      '<button id="ae-x">Fechar</button></div>' +
      '<details class="peq"><summary>Ver a mensagem</summary><pre style="white-space:pre-wrap;font:inherit;margin:6px 0 0">' + esc(t) + "</pre></details>", { titulo: "📲 Enviar ao app de " + pn });
    $("#ae-x", j2.el).onclick = function () { j2.fechar(); };
    $("#ae-copiar", j2.el).onclick = function () {
      var ok = function () { A.avisar("Link copiado. Cole no WhatsApp.", "ok"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, function () { window.prompt("Copie o link:", url); }); else window.prompt("Copie o link:", url);
    };
    $("#ae-msg", j2.el).onclick = function () { A.compartilhar({ titulo: "Compromisso — " + v.titulo, texto: t }); };
  }
  // 🔧 compromisso → serviço de cliente externo: aparece em "Meus serviços" no app do funcionário (chegada, fotos, relatório)
  function virarServico(e) {
    var f = ((P.S.func) || []).filter(function (x) { return x.id === e.funcionario_id; })[0];
    if (!f) { A.avisar("Escolha o Responsável no compromisso primeiro.", "erro"); return; }
    if (!P.novoServico) { A.avisar("Atualize o app (recarregue a página) e tente de novo.", "erro"); return; }
    var cat = f.area === "pintura" ? "pintura" : "eletrica";
    P.novoServico(null, { cat: cat, func: f.id, data: e.data, end: e.onde || "", desc: [e.titulo, e.obs].filter(Boolean).join("\n"), obs: e.obs || "",
      aoSalvar: function () {
        run(P.sb.from("agenda_eventos").update({ feito: true }).eq("id", e.id)).then(function () { e.feito = true; desenhar(); }).catch(function () { /* o serviço já foi criado */ });
      } });
    A.avisar("Digite o nome do cliente e salve. O serviço vai para " + f.nome.split(" ")[0] + ".", "ok");
  }
  function nomeFunc(id) { var f = ((P.S.func) || []).filter(function (x) { return x.id === id; })[0]; return f ? f.nome : "funcionário"; }
  function htmlDia(di) {
    var L = itensDo(di);
    if (!L.length) return '<p class="mudo" style="margin:8px 0 0">Nada marcado para este dia.</p>';
    return L.map(function (x, i) {
      var t = TIPOS[x.tipo] || TIPOS.outro;
      return '<div class="ag-it t-' + esc(x.tipo) + (x.feito ? " feito" : "") + '"><div class="h">' + (x.hora ? esc(x.hora) + (x.fim ? "<small>" + esc(x.fim) + "</small>" : "") : "<small>dia todo</small>") + (x.feito ? '<span class="ag-ok">✅ Concluído</span>' : "") + '</div><div class="c"><b>' + t[0] + " " + esc(x.titulo) + "</b>" +
        (x.onde ? '<div class="peq mudo">📍 <a href="' + esc(A.linkEndereco(x.onde)) + '" target="_blank" rel="noopener">' + esc(x.onde) + "</a></div>" : "") + (x.src === "ev" && x.e.funcionario_id ? '<div class="peq mudo">👷 ' + esc(nomeFunc(x.e.funcionario_id)) + " (aparece no app dele)</div>" : "") + (x.src === "ev" && x.e.obs ? '<div class="peq mudo" style="white-space:pre-wrap">' + esc(x.e.obs) + "</div>" : "") +
        (x.src !== "ev" ? '<div class="peq mudo">' + (x.src === "serv" ? "automático · serviço com data prevista" : "automático · imposto a vencer") + "</div>" : "") + '</div><div class="a">' +
        (x.src === "ev" ? '<button class="peq" data-feito="' + esc(x.e.id) + '" title="' + (x.feito ? "Voltar para não feito" : "Marcar como concluído") + '">' + (x.feito ? "↩ Reabrir" : "✓ Concluir") + '</button><button class="peq" data-ed="' + esc(x.e.id) + '">Editar</button>' + (x.e.funcionario_id ? '<button class="peq" data-env="' + esc(x.e.id) + '" title="Link e mensagem para o responsável">📲 Enviar</button>' : "") + (x.e.funcionario_id && !x.e.feito ? '<button class="peq" data-srv="' + esc(x.e.id) + '" title="Cria um serviço de cliente externo no app do funcionário">🔧 Virar serviço</button>' : "") :
          '<button class="peq" data-abrir="' + (x.src === "serv" ? "s:" + esc(x.s.id) : "i") + '">Abrir</button>') + "</div></div>";
    }).join("");
  }
  function ligarDia() {
    $$("[data-srv]", raiz).forEach(function (b) { b.onclick = function () { var e = ev.filter(function (x) { return x.id === b.dataset.srv; })[0]; if (e) virarServico(e); }; });
    $$("[data-env]", raiz).forEach(function (b) { b.onclick = function () { var e = ev.filter(function (x) { return x.id === b.dataset.env; })[0]; if (e) avisoEnvio(e); }; });
    $$("[data-ed]", raiz).forEach(function (b) { b.onclick = function () { editar(ev.filter(function (e) { return e.id === b.dataset.ed; })[0]); }; });
    $$("[data-feito]", raiz).forEach(function (b) {
      b.onclick = function () {
        var e = ev.filter(function (x) { return x.id === b.dataset.feito; })[0]; if (!e) return;
        run(P.sb.from("agenda_eventos").update({ feito: !e.feito }).eq("id", e.id)).then(function () { e.feito = !e.feito; desenhar(); }).catch(function (er) { A.avisar(A.msgErro ? A.msgErro(er) : er.message, "erro"); });
      };
    });
    $$("[data-abrir]", raiz).forEach(function (b) { b.onclick = function () { var v = b.dataset.abrir; if (v.charAt(0) === "s") P.abrirServico(v.slice(2)); else location.hash = "#impostos"; }; });
  }
  // ✏️ janela para criar / renomear / apagar tipos (os de fábrica não se apagam)
  function editarTipos(depois) {
    var lista = Object.keys(TIPOS).map(function (k) { var o = (tiposLista || []).filter(function (t) { return t.k === k; })[0] || {}; return { k: k, nome: TIPOS[k][1], ic: TIPOS[k][0], cor: o.cor || CORES_BASE[k] || "#ff9f43" }; });
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Nomes e ícones dos tipos de compromisso. Os de fábrica só mudam de nome; os seus você pode apagar (compromissos já feitos com um tipo apagado aparecem como “Outro”).</p><div id="te-l"></div>' +
      '<div class="acoes"><button class="peq" id="te-add">➕ Novo tipo</button></div><div class="acoes"><button class="prim" id="te-ok">💾 Salvar</button><button id="te-x">Cancelar</button></div>', { titulo: "✏️ Tipos de compromisso" });
    function desenhar() {
      $("#te-l", j.el).innerHTML = lista.map(function (t, i) {
        return '<div class="linha" style="gap:6px;align-items:center;margin:4px 0"><input class="te-ic" data-i="' + i + '" value="' + esc(t.ic) + '" maxlength="4" style="width:56px;text-align:center"><input class="te-n" data-i="' + i + '" value="' + esc(t.nome) + '" maxlength="30" style="flex:1">' +
          (BASE[t.k] ? "" : '<input type="color" class="te-c" data-i="' + i + '" value="' + esc(t.cor) + '" title="Cor no calendário" style="width:44px;padding:0"><button class="peq perigo" data-te-del="' + i + '" title="Apagar este tipo">✖</button>') + "</div>";
      }).join("");
      $$("[data-te-del]", j.el).forEach(function (b) { b.onclick = function () { lerCampos(); lista.splice(Number(b.dataset.teDel), 1); desenhar(); }; });
    }
    function lerCampos() {
      $$(".te-n", j.el).forEach(function (x) { lista[Number(x.dataset.i)].nome = x.value.trim(); });
      $$(".te-ic", j.el).forEach(function (x) { lista[Number(x.dataset.i)].ic = x.value.trim(); });
      $$(".te-c", j.el).forEach(function (x) { lista[Number(x.dataset.i)].cor = x.value; });
    }
    desenhar();
    $("#te-add", j.el).onclick = function () { lerCampos(); lista.push({ k: "x_" + A.uuid().slice(0, 8), nome: "", ic: "🔁", cor: "#ff9f43" }); desenhar(); var n = $$(".te-n", j.el); n[n.length - 1].focus(); };
    $("#te-x", j.el).onclick = function () { j.fechar(); };
    $("#te-ok", j.el).onclick = function () {
      lerCampos();
      if (lista.some(function (t) { return !t.nome; })) { A.avisar("Escreva o nome de todos os tipos.", "erro"); return; }
      var b = this; A.ocupado(b, true, "Salvando...");
      gravarTipos(lista).then(function () { j.fechar(); A.avisar("Tipos de compromisso salvos.", "ok"); if (depois) depois(); if (vivo()) desenhar2(); })
        .catch(function (er) { A.ocupado(b, false); A.avisar("Salvei neste aparelho, mas não no servidor: " + (A.msgErro ? A.msgErro(er) : er.message), "erro"); if (depois) depois(); });
    };
  }
  function desenhar2() { try { desenhar(); } catch (e) { /* tela já fechada */ } }
  function editar(e, dia) {
    var novo = !e; e = e || { tipo: "visita", data: dia || sel, hora_ini: "", hora_fim: "", titulo: "", onde: "", obs: "", funcionario_id: "", avisar_min: 60 };
    var mods = todosMods();
    var j = A.janela('<div class="ag-f">' + (novo ? '<label>📋 Modelo de compromisso <span class="peq mudo">(preenche o formulário; você ainda ajusta tudo)</span><select class="a-mod"><option value="">— sem modelo —</option>' + mods.map(function (m, i) { return '<option value="' + i + '">' + (m.meu ? "⭐ " : "") + esc(m.nome) + "</option>"; }).join("") + "</select></label>" : "") + '<label>O quê<input class="a-tit" maxlength="200" value="' + esc(e.titulo) + '" placeholder="Ex.: Visita técnica com as lojas de tinta"></label>' +
      '<div class="linha" style="gap:8px"><label style="flex:1;min-width:140px">Tipo <button type="button" class="peq texto" id="a-tipos" title="Criar, renomear ou apagar tipos de compromisso (ex.: Retorno)">✏️ editar tipos</button><select class="a-tipo">' + Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '"' + (k === e.tipo ? " selected" : "") + ">" + TIPOS[k][0] + " " + TIPOS[k][1] + "</option>"; }).join("") + '</select></label>' +
      '<label style="flex:1;min-width:150px">Dia<input class="a-data" type="date" value="' + esc(e.data) + '"></label>' +
      '<label style="width:120px">Início<input class="a-ini" type="time" value="' + esc(String(e.hora_ini || "").slice(0, 5)) + '"></label><label style="width:120px">Fim<input class="a-fim" type="time" value="' + esc(String(e.hora_fim || "").slice(0, 5)) + '"></label></div>' +
      '<label>🔔 Avisar no Telegram<select class="a-av">' + AVISOS.map(function (x) { return '<option value="' + x[0] + '"' + (String(e.avisar_min === null || e.avisar_min === undefined ? "" : e.avisar_min) === x[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + '</select><span class="peq mudo">Sem horário, o aviso vale para as 8h do dia. Os avisos chegam em até 30 minutos do horário combinado.</span></label>' +
      '<label>Onde<input class="a-onde" maxlength="200" value="' + esc(e.onde || "") + '" placeholder="Endereço ou local (se o cliente já está cadastrado, o app completa)"></label><div class="a-onde-dica peq" style="margin:-4px 0 6px"></div>' +
      '<label>Responsável (opcional)<select class="a-func"><option value="">—</option>' + ((P.S.func) || []).filter(function (f) { return f.ativo !== false; }).map(function (f) { return '<option value="' + esc(f.id) + '"' + (f.id === e.funcionario_id ? " selected" : "") + ">" + esc(f.nome) + "</option>"; }).join("") + "</select></label>" +
      '<label>Observação<textarea class="a-obs" rows="3" maxlength="2000">' + esc(e.obs || "") + '</textarea></label></div>' +
      '<div class="acoes"><button class="prim" id="a-ok">💾 Salvar</button><button class="prim" id="a-env" title="Salva e manda para o app do responsável escolhido">📲 Salvar e enviar ao app</button><button id="a-mod-salvar" title="Guarda este compromisso (sem o dia) como modelo para usar de novo">⭐ Salvar como modelo</button>' + (novo ? "" : '<button class="perigo" id="a-del">Apagar</button>') + '<button id="a-x">Cancelar</button></div>', { titulo: novo ? "📅 Novo compromisso" : "📅 Editar compromisso" });
    $("#a-x", j.el).onclick = function () { j.fechar(); };
    // 📍 completa o "Onde" com o endereço do cliente/loja citado em "O quê" (só preenche se estiver vazio ou se foi o próprio app que preencheu antes)
    (function () {
      var tit = $(".a-tit", j.el), onde = $(".a-onde", j.el), dica = $(".a-onde-dica", j.el), tmr = null;
      if (!P || !P.acharEndereco) return;
      function usar(c, auto) { onde.value = c.end; onde.dataset.auto = auto ? "1" : ""; dica.innerHTML = '<span class="mudo">📍 Endereço de <b>' + esc(c.nome) + "</b> (já cadastrado). Pode corrigir.</span>"; }
      function checar() {
        var ach = P.acharEndereco(tit.value);
        if (!ach.length) { if (onde.dataset.auto === "1") { onde.value = ""; onde.dataset.auto = ""; } dica.innerHTML = ""; return; }
        var livre = !onde.value.trim() || onde.dataset.auto === "1";
        if (!livre) { dica.innerHTML = ""; return; }
        if (ach.length === 1) { usar(ach[0], true); return; }
        dica.innerHTML = '<span class="mudo">📍 Mais de um endereço combina. Escolha:</span> ' + ach.map(function (c, i) { return '<button type="button" class="peq" data-end="' + i + '">' + esc(c.nome) + "</button>"; }).join(" ");
        $$("[data-end]", dica).forEach(function (b) { b.onclick = function () { usar(ach[Number(b.dataset.end)], false); }; });
      }
      tit.addEventListener("input", function () { clearTimeout(tmr); tmr = setTimeout(checar, 350); });
      onde.addEventListener("input", function () { onde.dataset.auto = ""; dica.innerHTML = ""; });   // você mexeu no endereço: o app não mexe mais
      if (!e.onde) checar();
    })();
    $("#a-tipos", j.el).onclick = function () {
      editarTipos(function () {
        var atual = $(".a-tipo", j.el).value;
        $(".a-tipo", j.el).innerHTML = Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '">' + esc(TIPOS[k][0] + " " + TIPOS[k][1]) + "</option>"; }).join("");
        $(".a-tipo", j.el).value = TIPOS[atual] ? atual : "outro";
      });
    };
    function aplicarMod(m) {
      $(".a-tit", j.el).value = m.titulo || m.nome; $(".a-tipo", j.el).value = TIPOS[m.tipo] ? m.tipo : "outro"; $(".a-ini", j.el).value = m.ini || ""; $(".a-fim", j.el).value = m.fim || "";
      $(".a-av", j.el).value = m.aviso === null || m.aviso === undefined || m.aviso === "" ? "" : String(m.aviso); $(".a-onde", j.el).value = m.onde || ""; $(".a-obs", j.el).value = m.obs || "";
      $(".a-tit", j.el).dispatchEvent(new Event("input", { bubbles: true }));
    }
    if ($(".a-mod", j.el)) $(".a-mod", j.el).onchange = function () { var m = this.value === "" ? null : mods[Number(this.value)]; if (m) aplicarMod(m); };
    $("#a-mod-salvar", j.el).onclick = function () {
      var t = $(".a-tit", j.el).value.trim(); if (!t) { A.avisar("Escreva o que é o compromisso para guardar como modelo.", "erro"); return; }
      var l = lerMods().filter(function (m) { return m.nome !== t; });
      l.push({ nome: t, titulo: t, tipo: $(".a-tipo", j.el).value, ini: $(".a-ini", j.el).value, fim: $(".a-fim", j.el).value, aviso: $(".a-av", j.el).value === "" ? null : Number($(".a-av", j.el).value), onde: $(".a-onde", j.el).value.trim(), obs: $(".a-obs", j.el).value.trim() });
      guardarMods(l); A.avisar("Modelo “" + t + "” guardado (⭐ na lista de modelos)", "ok");
    };
    function salvar(enviar) {
      var v = { titulo: $(".a-tit", j.el).value.trim(), tipo: $(".a-tipo", j.el).value, data: $(".a-data", j.el).value, hora_ini: $(".a-ini", j.el).value || null, hora_fim: $(".a-fim", j.el).value || null,
        avisar_min: $(".a-av", j.el).value === "" ? null : Number($(".a-av", j.el).value), lembrete_enviado: null, onde: $(".a-onde", j.el).value.trim() || null, funcionario_id: $(".a-func", j.el).value || null, obs: $(".a-obs", j.el).value.trim() || null };
      if (!v.titulo) { A.avisar("Escreva o que é o compromisso.", "erro"); return; }
      if (!v.data) { A.avisar("Escolha o dia.", "erro"); return; }
      if (v.hora_ini && v.hora_fim && v.hora_fim < v.hora_ini) { A.avisar("O fim não pode ser antes do início.", "erro"); return; }
      if (enviar && !v.funcionario_id) { A.avisar("Escolha o Responsável para enviar ao app dele.", "erro"); return; }
      var op = novo ? P.sb.from("agenda_eventos").insert(v).select() : P.sb.from("agenda_eventos").update(v).eq("id", e.id).select();
      run(op).then(function (r) {
        if (novo) ev.push((r.data || [v])[0]); else Object.keys(v).forEach(function (k) { e[k] = v[k]; });
        sel = v.data; var d = deIso(sel); mes = new Date(d.getFullYear(), d.getMonth(), 1); j.fechar(); desenhar(); A.avisar("Compromisso salvo", "ok");
        if (enviar) avisoEnvio(v);
      }).catch(function (er) { if (/agenda_eventos_tipo_check|violates check constraint/.test(String(er && er.message))) { A.avisar("Para salvar um tipo novo, rode o servicos/agenda-tipos.sql no Supabase (projeto age-servicos). Enquanto isso, escolha um dos tipos de fábrica.", "erro"); return; } A.avisar(/avisar_min|lembrete_enviado/.test(String(er && er.message)) ? "Rode o agenda.sql atualizado no Supabase (novas colunas do aviso)." : (A.msgErro ? A.msgErro(er) : er.message), "erro"); });
    }
    $("#a-ok", j.el).onclick = function () { salvar(false); };
    $("#a-env", j.el).onclick = function () { salvar(true); };
    if (!novo) $("#a-del", j.el).onclick = function () {
      if (!A.confirmar("Apagar “" + e.titulo + "”?")) return;
      run(P.sb.from("agenda_eventos").delete().eq("id", e.id)).then(function () { ev = ev.filter(function (x) { return x.id !== e.id; }); j.fechar(); desenhar(); }).catch(function (er) { A.avisar(A.msgErro ? A.msgErro(er) : er.message, "erro"); });
    };
  }

  window.AGE_AGENDA = { ver: ver, relogio: relogio, feriados: feriados, pascoa: pascoa };
})();
