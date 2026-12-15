// ⏰ Lembretes (app da casa): remédio, escola, o que o cliente quiser; com som escolhido por ele e registro de cada resposta (auditoria).
// LIMITE: o alarme toca com o app aberto (aba ou app instalado, tela ligada ou app em segundo plano que o aparelho não suspendeu).
// Com o app fechado/aparelho bloqueado ele NÃO toca (isso exigiria notificação push por servidor, não incluída).
(function () {
  "use strict";
  var A = window.AGE, $ = A.$, $$ = A.$$, esc = A.esc, P = null;
  var CH = "lembretes_casa", LOCAL = "age_lembretes_casa", E = { itens: [], hist: [] }, existe = false, timer = null, rodando = false, adiados = {}, tocando = null, ctxAudio = null, carregouEm = 0;
  var DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  var TIPOS = { remedio: "💊 Remédio", escola: "🎒 Escola", consulta: "🩺 Consulta", visita: "🔧 Visita/cliente", conta: "💳 Conta/prazo", outro: "🔔 Outro" };
  var SONS = { bipe: "Bipe curto", sino: "Sino", alarme: "Alarme forte", suave: "Melodia suave", voz: "Voz falando o lembrete", nenhum: "Sem som (só aviso na tela)" };
  var JANELA_MIN = 120;   // depois disso sem resposta, vira "sem resposta" na auditoria

  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function hojeIso(d) { d = d || new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
  function minutos(h) { var m = /^(\d{1,2}):(\d{2})$/.exec(h || ""); return m ? (+m[1]) * 60 + (+m[2]) : -1; }
  function ocor(it, dataIso) { return it.id + "@" + dataIso + "T" + it.hora; }
  function lerLocal() { try { return JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { return null; } }
  function ajusta(v) { return { itens: (v && v.itens) || [], hist: (v && v.hist) || [] }; }
  function salvar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(E)); } catch (e) { /* */ }
    if (E.hist.length > 3000) E.hist = E.hist.slice(-3000);
    clearTimeout(salvar._t);
    salvar._t = setTimeout(function () {
      var d = { valor: E, atualizado_em: new Date().toISOString() };
      Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
        .then(function (r) { if (r && r.error) throw r.error; existe = true; }).catch(function () { /* fica a cópia do aparelho */ });
    }, 500);
  }
  function carregar() {
    pegarEmail();
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var v = r && r.data && r.data[0]; existe = !!v; carregouEm = Date.now();
      E = v && v.valor && typeof v.valor === "object" ? ajusta(v.valor) : ajusta(lerLocal());
    }, function () { E = ajusta(lerLocal()); });
  }
  var emailC = "";
  function usuario() { return emailC; }
  function pegarEmail() { try { Promise.resolve(P.sb.auth.getSession()).then(function (r) { var se = r && r.data && r.data.session; emailC = (se && se.user && se.user.email) || emailC; }); } catch (e) { /* */ } }
  function registrar(it, ocorKey, dataIso, acao) {
    var d = new Date();
    E.hist.push({ ocor: ocorKey, item: it.id, titulo: it.titulo, tipo: it.tipo, para: it.para || "", data: dataIso, previsto: it.hora, acao: acao, em: d.toISOString(), hora: p2(d.getHours()) + ":" + p2(d.getMinutes()), por: usuario() });
    salvar();
  }
  function respondida(key) { return E.hist.some(function (h) { return h.ocor === key && (h.acao === "feito" || h.acao === "ignorado"); }); }

  // ---------- som ----------
  function audio() { if (!ctxAudio) { var C = window.AudioContext || window.webkitAudioContext; if (C) ctxAudio = new C(); } if (ctxAudio && ctxAudio.state === "suspended") ctxAudio.resume(); return ctxAudio; }
  function nota(freq, ini, dur, tipo, vol) {
    var a = audio(); if (!a || !freq) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + ini;
    o.type = tipo || "sine"; o.frequency.value = freq; o.connect(g); g.connect(a.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function tocarUma(it, teste) {
    var som = (it.som && it.som.tipo) || "sino", vol = Math.max(0.1, Math.min(1, ((it.som && it.som.volume) || 70) / 100)) * 0.5;
    if (som === "nenhum") return;
    if (som === "voz") {
      try {
        var fala = (it.tipo === "remedio" ? "Hora de tomar o remédio: " : it.tipo === "escola" ? "Hora da escola: " : "Lembrete: ") + it.titulo + (it.para ? ", para " + it.para : "");
        var u = new SpeechSynthesisUtterance(fala); u.lang = "pt-BR"; u.volume = Math.min(1, vol * 2); window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
      } catch (e) { nota(880, 0, 0.3, "sine", vol); }
      return;
    }
    if (som === "bipe") [0, 0.25, 0.5].forEach(function (s) { nota(880, s, 0.15, "square", vol * 0.6); });
    else if (som === "sino") { nota(1318, 0, 0.9, "sine", vol); nota(2636, 0, 0.5, "sine", vol * 0.3); nota(1046, 0.7, 1.1, "sine", vol); }
    else if (som === "alarme") [0, 0.25, 0.5, 0.75].forEach(function (s, i) { nota(i % 2 ? 600 : 950, s, 0.22, "sawtooth", vol * 0.7); });
    else if (som === "suave") { nota(523, 0, 0.5, "triangle", vol); nota(659, 0.35, 0.5, "triangle", vol); nota(784, 0.7, 0.8, "triangle", vol); }
  }

  // ---------- alarme na tela ----------
  function fecharAlarme() { if (tocando) { clearInterval(tocando.loop); try { window.speechSynthesis.cancel(); } catch (e) { /* */ } if (tocando.el) tocando.el.remove(); tocando = null; } }
  function alarme(it, chave, dataIso) {
    if (tocando) return;
    var el = document.createElement("div");
    el.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:16px";
    el.innerHTML = '<div class="cartao" style="max-width:420px;width:100%;text-align:center;font-size:18px"><div style="font-size:48px">' + (TIPOS[it.tipo] || "🔔").split(" ")[0] + "</div><h2 style=\"margin:6px 0\">" + esc(it.titulo) + "</h2><p>" + esc(it.hora) + (it.para ? " · " + esc(it.para) : "") + "</p>" + (it.obs ? '<p class="peq">' + esc(it.obs) + "</p>" : "") +
      '<div class="acoes" style="justify-content:center"><button class="bom" id="al-ok" style="font-size:18px;padding:14px 18px">✔ Feito</button><button id="al-adia" style="font-size:16px;padding:12px">⏰ Daqui 10 min</button><button id="al-ign" class="peq">Ignorar</button></div></div>';
    document.body.appendChild(el);
    var inicio = Date.now();
    tocando = { el: el, chave: chave, loop: setInterval(function () { if (Date.now() - inicio < 3 * 60000) tocarUma(it); }, 5000) };
    tocarUma(it);
    try { if ("Notification" in window && Notification.permission === "granted") new Notification("⏰ " + it.titulo, { body: it.hora + (it.para ? " · " + it.para : ""), tag: chave }); } catch (e) { /* */ }
    $("#al-ok", el).onclick = function () { registrar(it, chave, dataIso, "feito"); fecharAlarme(); A.avisar("Registrado: feito às " + p2(new Date().getHours()) + ":" + p2(new Date().getMinutes()), "ok"); atualizarTela(); };
    $("#al-ign", el).onclick = function () { if (!A.confirmar("Ignorar este lembrete? Fica registrado como ignorado.")) return; registrar(it, chave, dataIso, "ignorado"); fecharAlarme(); atualizarTela(); };
    $("#al-adia", el).onclick = function () { adiados[chave] = Date.now() + 10 * 60000; registrar(it, chave, dataIso, "adiado"); fecharAlarme(); atualizarTela(); };
  }
  function checar() {
    if (tocando) return;
    var agora = new Date(), iso = hojeIso(agora), m = agora.getHours() * 60 + agora.getMinutes();
    E.itens.forEach(function (it) {
      if (tocando || !it.ativo || (it.dias || []).indexOf(agora.getDay()) < 0 || (it.ate && it.ate < iso)) return;
      var h = minutos(it.hora); if (h < 0 || m < h || m > h + JANELA_MIN) return;
      var key = ocor(it, iso); if (respondida(key)) return;
      if (adiados[key] && Date.now() < adiados[key]) return;
      alarme(it, key, iso);
    });
  }
  function iniciar(ctx) {
    P = ctx;
    var perm = window.AGE_CONFIG && window.AGE_CONFIG.ABAS_PERMITIDAS;   // sem lista = painel da AGE (todas as abas)
    if (rodando || (Array.isArray(perm) && perm.indexOf("lembretes") < 0)) return;
    rodando = true;
    carregar().then(function () { checar(); });
    setInterval(function () { if (Date.now() - carregouEm > 5 * 60000 && !tocando) carregar(); checar(); }, 20000);
  }

  // ---------- tela ----------
  var telaAtual = null;
  function atualizarTela() { if (telaAtual && document.body.contains(telaAtual)) desenhar(telaAtual); }
  function diasTxt(d) { d = (d || []).slice().sort(); if (d.length === 7) return "todos os dias"; if (d.join() === "1,2,3,4,5") return "seg a sex"; if (d.join() === "0,6") return "sáb e dom"; return d.map(function (x) { return DIAS[x]; }).join(", "); }
  function semResposta() {
    var out = [], hoje = new Date(), agora = hoje.getHours() * 60 + hoje.getMinutes();
    for (var k = 0; k < 7; k++) {
      var d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - k), iso = hojeIso(d);
      E.itens.forEach(function (it) {
        if (!it.ativo || (it.dias || []).indexOf(d.getDay()) < 0 || (it.ate && it.ate < iso) || (it.criado && iso < it.criado)) return;
        var h = minutos(it.hora); if (h < 0) return;
        if (k === 0 && agora < h + JANELA_MIN) return;
        if (!respondida(ocor(it, iso))) out.push({ data: iso, hora: it.hora, titulo: it.titulo, para: it.para || "" });
      });
    }
    return out.sort(function (a, b) { return (b.data + b.hora).localeCompare(a.data + a.hora); });
  }
  function csv() {
    var l = ["Data;Previsto;Registrado;Lembrete;Tipo;Para;Situação;Quem registrou"];
    E.hist.slice().reverse().forEach(function (h) { l.push([h.data, h.previsto, h.hora, h.titulo, (TIPOS[h.tipo] || h.tipo), h.para, h.acao, h.por].map(function (x) { return '"' + String(x || "").replace(/"/g, '""') + '"'; }).join(";")); });
    semResposta().forEach(function (s) { l.push([s.data, s.hora, "", s.titulo, "", s.para, "SEM RESPOSTA", ""].map(function (x) { return '"' + String(x || "").replace(/"/g, '""') + '"'; }).join(";")); });
    return l.join("\n");
  }
  function desenhar(c) {
    telaAtual = c;
    var notif = "Notification" in window ? Notification.permission : "indisponível";
    var sr = semResposta(), hist = E.hist.slice(-60).reverse();
    var h = '<div class="cab-secao"><h2>⏰ Lembretes</h2><button class="prim" id="lb-novo">+ Novo lembrete</button></div>' +
      '<div class="cartao"><p class="peq" style="margin:0 0 8px">O alarme toca <b>com o app aberto</b> (aba aberta ou app instalado em uso). Com o app fechado ou o celular bloqueado ele <b>não toca</b>. Toque em "Ativar" uma vez em cada aparelho para liberar o som.</p><div class="acoes" style="margin:0"><button class="bom" id="lb-ativar">🔔 Ativar som neste aparelho</button><button id="lb-push">📲 Avisos com o app fechado</button>' + (notif === "default" ? '<button id="lb-notif">📲 Permitir avisos na tela</button>' : "") + "</div></div>" +
      (E.itens.length ? E.itens.map(function (it, i) {
        return '<div class="cartao" data-lb="' + i + '"><div class="linha"><h3 style="margin:0">' + (TIPOS[it.tipo] || "🔔").split(" ")[0] + " " + esc(it.titulo) + '</h3><span class="dir"><b>' + esc(it.hora) + "</b></span></div>" +
          '<p class="peq mudo" style="margin:4px 0">' + diasTxt(it.dias) + (it.para ? " · " + esc(it.para) : "") + " · som: " + esc(SONS[(it.som && it.som.tipo) || "sino"]) + (it.ate ? " · até " + esc(it.ate.split("-").reverse().join("/")) : "") + (it.ativo ? "" : " · <b>desligado</b>") + "</p>" +
          '<div class="acoes" style="margin:0"><button class="peq" data-lb-ouvir="' + i + '">▶ Ouvir</button><button class="peq" data-lb-ed="' + i + '">✏️ Editar</button><button class="peq" data-lb-tg="' + i + '">' + (it.ativo ? "Desligar" : "Ligar") + "</button></div></div>";
      }).join("") : '<div class="cartao vazio">Crie o primeiro: remédio, levar a criança à escola, consulta, conta com prazo…</div>') +
      '<div class="cartao"><h3 style="margin-top:0">📜 Auditoria (o que foi feito e quando)</h3>' + (sr.length ? '<p class="peq" style="color:#b91c1c"><b>⚠ Sem resposta (últimos 7 dias):</b></p>' + sr.slice(0, 20).map(function (s) { return '<div class="peq">• ' + esc(s.data.split("-").reverse().join("/")) + " " + esc(s.hora) + " — " + esc(s.titulo) + (s.para ? " (" + esc(s.para) + ")" : "") + "</div>"; }).join("") : '<p class="peq mudo">Nenhum lembrete sem resposta nos últimos 7 dias.</p>') +
      (hist.length ? '<table style="width:100%;font-size:13px;margin-top:8px"><thead><tr><th align="left">Dia</th><th align="left">Previsto → feito</th><th align="left">Lembrete</th><th align="left">Situação</th></tr></thead><tbody>' + hist.map(function (x) { return "<tr><td>" + esc(x.data.split("-").reverse().slice(0, 2).join("/")) + "</td><td>" + esc(x.previsto) + " → " + esc(x.hora) + "</td><td>" + esc(x.titulo) + (x.para ? " (" + esc(x.para) + ")" : "") + "</td><td>" + (x.acao === "feito" ? "✔ feito" : x.acao === "adiado" ? "⏰ adiado" : "🚫 ignorado") + "</td></tr>"; }).join("") + "</tbody></table>" : "") +
      '<div class="acoes" style="margin:10px 0 0"><button id="lb-csv">⬇ Baixar auditoria (planilha)</button></div></div>';
    c.innerHTML = h;
    $("#lb-novo", c).onclick = function () { form(null, c); };
    $("#lb-ativar", c).onclick = function () { audio(); tocarUma({ som: { tipo: "sino", volume: 60 }, titulo: "teste" }); A.avisar("Som ativado. Se você ouviu o sino, está tudo certo.", "ok"); };
    $("#lb-push", c).onclick = function () { ativarPush(c); };
    estadoPush().then(function (t) { var b = $("#lb-push", c); if (b && t) b.textContent = t; });
    var bn = $("#lb-notif", c); if (bn) bn.onclick = function () { try { Notification.requestPermission().then(function () { desenhar(c); }); } catch (e) { /* */ } };
    $$("[data-lb-ouvir]", c).forEach(function (b) { b.onclick = function () { audio(); tocarUma(E.itens[+b.dataset.lbOuvir]); }; });
    $$("[data-lb-ed]", c).forEach(function (b) { b.onclick = function () { form(E.itens[+b.dataset.lbEd], c); }; });
    $$("[data-lb-tg]", c).forEach(function (b) { b.onclick = function () { var it = E.itens[+b.dataset.lbTg]; it.ativo = !it.ativo; salvar(); desenhar(c); }; });
    $("#lb-csv", c).onclick = function () {
      var blob = new Blob(["﻿" + csv()], { type: "text/csv;charset=utf-8" }), a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "auditoria-lembretes-" + hojeIso() + ".csv"; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); URL.revokeObjectURL(a.href); }, 2000);
    };
  }
  function form(it, c) {
    var novo = !it; it = it || { id: A.uuid(), tipo: "remedio", titulo: "", hora: "08:00", dias: [0, 1, 2, 3, 4, 5, 6], som: { tipo: "sino", volume: 70 }, ativo: true };
    var j = A.janela('<label>O que lembrar<input id="lf-tit" maxlength="80" placeholder="Ex.: Losartana 50 mg / Levar o João à escola" value="' + esc(it.titulo) + '"></label>' +
      '<label>Tipo<select id="lf-tipo">' + Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '"' + (it.tipo === k ? " selected" : "") + ">" + TIPOS[k] + "</option>"; }).join("") + "</select></label>" +
      '<label>Para quem (opcional)<input id="lf-para" maxlength="40" value="' + esc(it.para || "") + '"></label><label>Horário<input id="lf-hora" type="time" value="' + esc(it.hora) + '"></label>' +
      '<div class="peq" style="margin:6px 0">Dias</div><div id="lf-dias" style="display:flex;gap:4px;flex-wrap:wrap">' + DIAS.map(function (d, i) { return '<label style="padding:6px 8px;border:1px solid #888;border-radius:8px"><input type="checkbox" value="' + i + '"' + (it.dias.indexOf(i) >= 0 ? " checked" : "") + "> " + d + "</label>"; }).join("") + "</div>" +
      '<label>Parar de avisar depois de (opcional)<input id="lf-ate" type="date" value="' + esc(it.ate || "") + '"></label>' +
      '<label>Som<select id="lf-som">' + Object.keys(SONS).map(function (k) { return '<option value="' + k + '"' + (((it.som && it.som.tipo) || "sino") === k ? " selected" : "") + ">" + SONS[k] + "</option>"; }).join("") + '</select></label><label>Volume<input id="lf-vol" type="range" min="10" max="100" value="' + ((it.som && it.som.volume) || 70) + '"></label>' +
      '<label>Observação (aparece no alarme)<input id="lf-obs" maxlength="120" value="' + esc(it.obs || "") + '"></label>' +
      '<div class="acoes"><button id="lf-ouvir">▶ Ouvir o som</button><button class="prim" id="lf-ok">💾 Salvar</button>' + (novo ? "" : '<button class="perigo" id="lf-del">Apagar</button>') + "</div>", { titulo: novo ? "Novo lembrete" : "Editar lembrete" });
    function ler() {
      var dias = $$("#lf-dias input", j.el).filter(function (x) { return x.checked; }).map(function (x) { return +x.value; });
      return { id: it.id, titulo: $("#lf-tit", j.el).value.trim(), tipo: $("#lf-tipo", j.el).value, para: $("#lf-para", j.el).value.trim(), hora: $("#lf-hora", j.el).value, dias: dias, ate: $("#lf-ate", j.el).value || "", obs: $("#lf-obs", j.el).value.trim(), som: { tipo: $("#lf-som", j.el).value, volume: +$("#lf-vol", j.el).value }, ativo: it.ativo !== false, criado: it.criado || hojeIso() };
    }
    $("#lf-ouvir", j.el).onclick = function () { audio(); tocarUma(ler()); };
    $("#lf-ok", j.el).onclick = function () {
      var r = ler();
      if (!r.titulo) { A.avisar("Escreva o que lembrar.", "erro"); return; }
      if (minutos(r.hora) < 0) { A.avisar("Informe o horário.", "erro"); return; }
      if (!r.dias.length) { A.avisar("Marque ao menos um dia.", "erro"); return; }
      if (novo) E.itens.push(r); else E.itens[E.itens.indexOf(it)] = r;
      E.itens.sort(function (a, b) { return a.hora.localeCompare(b.hora); });
      salvar(); j.fechar(); desenhar(c); A.avisar("Lembrete salvo", "ok");
    };
    if (!novo) $("#lf-del", j.el).onclick = function () { if (!A.confirmar("Apagar este lembrete? O histórico dele continua guardado.")) return; E.itens.splice(E.itens.indexOf(it), 1); salvar(); j.fechar(); desenhar(c); };
  }
  // ---------- aviso com o app fechado (Web Push; precisa da função do servidor, veja lembretes-funcoes/LEIA-ME.md) ----------
  function chaveBin(b64) { var p = "=".repeat((4 - b64.length % 4) % 4), r = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/")), o = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; }
  function b64(buf) { var s = ""; new Uint8Array(buf).forEach(function (x) { s += String.fromCharCode(x); }); return btoa(s); }
  function estadoPush() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return Promise.resolve("");
    return navigator.serviceWorker.getRegistration().then(function (r) { return r && r.pushManager.getSubscription(); }).then(function (s) { return s ? "✔ Avisos com o app fechado: ligados" : ""; }, function () { return ""; });
  }
  function ativarPush(c) {
    var chave = (window.AGE_CONFIG && window.AGE_CONFIG.VAPID_PUBLIC_KEY) || "";
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { A.avisar("Este aparelho/navegador não aceita aviso com o app fechado. No iPhone: abra pelo ícone instalado na tela de início (iOS 16.4 ou mais).", "erro"); return; }
    if (!chave) { A.avisar("Falta ligar o servidor dos avisos (chave). Veja lembretes-funcoes/LEIA-ME.md.", "erro"); return; }
    audio();
    Notification.requestPermission().then(function (perm) {
      if (perm !== "granted") throw new Error("Permissão negada. Libere as notificações deste app nas configurações do aparelho.");
      return navigator.serviceWorker.ready;
    }).then(function (reg) {
      return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBin(chave) }); });
    }).then(function (s) {
      var j = s.toJSON ? s.toJSON() : {}, k = j.keys || { p256dh: b64(s.getKey("p256dh")), auth: b64(s.getKey("auth")) };
      return Promise.resolve(P.sb.from("push_inscricoes").upsert({ endpoint: s.endpoint, p256dh: k.p256dh, auth: k.auth, aparelho: (navigator.userAgent || "").slice(0, 120) }, { onConflict: "endpoint" })).then(function (r) {
        if (r && r.error) throw new Error("Rode o arquivo lembretes-push.sql no Supabase (a tabela dos aparelhos não existe).");
      });
    }).then(function () {
      try { navigator.serviceWorker.ready.then(function (reg) { reg.showNotification("✔ Avisos ligados", { body: "Este aparelho vai receber os lembretes mesmo com o app fechado.", icon: "icone-192.png" }); }); } catch (e) { /* */ }
      A.avisar("Avisos com o app fechado ligados neste aparelho.", "ok"); desenhar(c);
    }).catch(function (e) { A.avisar(e && e.message ? e.message : "Não consegui ligar os avisos.", "erro"); });
  }
  function ver(c, ctx) { P = ctx; c.innerHTML = '<div class="cartao vazio">Carregando…</div>'; carregar().then(function () { desenhar(c); }); }
  window.AGE_LEMBRETES = { ver: ver, iniciar: iniciar, _checar: checar, _estado: function () { return E; }, _semResposta: semResposta, _csv: csv };
})();
