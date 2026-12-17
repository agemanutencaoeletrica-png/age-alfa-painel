// 📱 Aparelhos e pessoas com acesso ao painel (SQL: aparelhos.sql). Sem o SQL o painel funciona normal.
// Cada aparelho tem um código (localStorage) enviado no cabeçalho x-aparelho; o servidor recusa o aparelho bloqueado.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "age_aparelho", timer = null, P = null;

  function id() {
    try {
      var v = localStorage.getItem(CH);
      if (!v) { v = A.uuid(); localStorage.setItem(CH, v); }
      return v;
    } catch (e) { return window.__aparelhoMem || (window.__aparelhoMem = A.uuid()); }
  }
  function nomeAuto() {
    var u = navigator.userAgent || "", so = /Android/i.test(u) ? "Android" : /iPhone|iPad/i.test(u) ? "iPhone/iPad" : /Windows/i.test(u) ? "Windows" : /Mac/i.test(u) ? "Mac" : /Linux/i.test(u) ? "Linux" : "Aparelho";
    var nav = /Edg\//.test(u) ? "Edge" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : /Firefox\//.test(u) ? "Firefox" : "navegador";
    return so + " · " + nav;
  }
  function cabecalho() { return { "x-aparelho": id() }; }

  // registra este aparelho; devolve 'ok' | 'bloqueado' | 'negado' | 'semsql'
  function registrar(sb) {
    return sb.rpc("registrar_aparelho", { p_id: id(), p_nome: nomeAuto(), p_agente: (navigator.userAgent || "").slice(0, 300) }).then(function (r) {
      if (r.error) return "semsql";
      return r.data || "ok";
    }).catch(function () { return "semsql"; });
  }
  function bloquear(sb) {
    try { Object.keys(localStorage).forEach(function (k) { if (k !== CH && k !== "age_token") localStorage.removeItem(k); }); sessionStorage.clear(); } catch (e) { /* sem acesso ao armazenamento */ }
    window.__aparelhoBloqueado = true;
    if (timer) { clearInterval(timer); timer = null; }
    var fim = function () {
      document.getElementById("app").innerHTML = '<div class="entrada"><div class="cartao"><h2>🚫 Aparelho bloqueado</h2><p>Este aparelho foi bloqueado pelo responsável e não tem mais acesso aos dados.</p><p class="mudo peq">Se foi engano, peça para liberar em 📱 Aparelhos, no painel pelo computador.</p></div></div>';
    };
    (sb.auth.signOut ? sb.auth.signOut() : Promise.resolve()).then(fim, fim);
  }
  // confere ao abrir e depois a cada minuto; devolve a promessa do 1º resultado
  function vigiar(sb) {
    var passo = function () { return registrar(sb).then(function (r) { if (r === "bloqueado") bloquear(sb); return r; }); };
    var p = passo();
    if (timer) clearInterval(timer);
    timer = setInterval(passo, 60000);
    return p;
  }

  function ver(c, ctx) {
    P = ctx; var sb = P.sb;
    c.innerHTML = '<div class="cartao">Carregando...</div>';
    Promise.all([sb.from("aparelhos_admin").select("*").order("ultimo_acesso", { ascending: false }), sb.from("admins").select("email").order("email")]).then(function (r) {
      if (r[0].error) {
        c.innerHTML = '<div class="aviso">Para usar esta tela, rode o arquivo <b>servicos/aparelhos.sql</b>: Supabase → projeto <b>age-servicos</b> → SQL Editor → New query → colar → Run. Sem ele, o painel funciona, mas não dá para bloquear aparelhos nem gerenciar pessoas por aqui.</div>';
        return;
      }
      desenhar(c, r[0].data || [], (r[1].data || []).map(function (x) { return x.email; }));
    }).catch(function (e) { c.innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; });
  }

  function desenhar(c, ap, pessoas) {
    var sb = P.sb, meu = id();
    c.innerHTML = '<div class="cartao"><h3 style="margin-top:0">📱 Aparelhos que entram no painel</h3>' +
      '<p class="mudo peq" style="margin-top:0">Celular perdido ou roubado: toque em <b>🚫 Bloquear</b> no aparelho dele. O servidor para de entregar os dados na hora (o aparelho cai na tela de bloqueio). O app continua instalado nele, mas sem acesso. Se foi engano, <b>✔ Liberar</b>.</p>' +
      (ap.length ? '<div class="tabela-caixa"><table><thead><tr><th>Aparelho</th><th>Quem</th><th>Último acesso</th><th></th></tr></thead><tbody>' + ap.map(function (a) {
        return "<tr><td><b>" + esc(a.nome || "Aparelho") + "</b>" + (a.id === meu ? ' <span class="selo bom">este aparelho</span>' : "") + (a.bloqueado ? ' <span class="selo critico">🚫 bloqueado</span>' : "") + "</td><td>" + esc(a.email || "") + "</td><td>" + A.dataHora(a.ultimo_acesso) + "</td>" +
          '<td><button class="peq" data-ren="' + a.id + '">✏️</button> <button class="peq ' + (a.bloqueado ? "bom" : "perigo") + '" data-blq="' + a.id + '">' + (a.bloqueado ? "✔ Liberar" : "🚫 Bloquear") + "</button>" + (a.bloqueado || a.id === meu ? "" : ' <button class="peq" data-apg="' + a.id + '" title="Tirar da lista (volta a aparecer se entrar de novo)">🗑</button>') + "</td></tr>";
      }).join("") + "</tbody></table></div>" : '<div class="vazio">Nenhum aparelho registrado ainda. Cada um aparece aqui na primeira vez que entrar.</div>') + "</div>" +
      '<div class="cartao"><h3 style="margin-top:0">👤 Pessoas com acesso total</h3>' +
      '<p class="mudo peq" style="margin-top:0">Quem está nesta lista vê <b>tudo</b> (firma e casa). <b>Tirar</b> corta o acesso de <b>todos os aparelhos</b> da pessoa de uma vez. Para <b>adicionar</b>, primeiro crie o login dela: Supabase → Authentication → Users → Add user (e-mail e senha, marcar “Auto Confirm User”); depois digite o mesmo e-mail aqui.</p>' +
      '<div class="tabela-caixa"><table><tbody>' + pessoas.map(function (e) { return "<tr><td>" + esc(e) + '</td><td style="text-align:right"><button class="peq perigo" data-tir="' + esc(e) + '">Tirar acesso</button></td></tr>'; }).join("") + "</tbody></table></div>" +
      '<div class="acoes"><input id="ap-mail" type="email" placeholder="e-mail da pessoa" style="max-width:280px"><button class="prim" id="ap-add">➕ Dar acesso total</button></div></div>';
    var rec = function () { ver(c, P); };
    var rpc = function (n, a, ok) { return sb.rpc(n, a).then(function (r) { if (r.error) throw r.error; A.avisar(ok, "ok"); rec(); }).catch(function (e) { A.avisar(A.msgErro(e), "erro"); }); };
    $$("[data-blq]", c).forEach(function (b) {
      b.onclick = function () {
        var a = ap.filter(function (x) { return x.id === b.dataset.blq; })[0];
        if (!a.bloqueado && !A.confirmar("Bloquear “" + (a.nome || "aparelho") + "” (" + (a.email || "") + ")?" + (a.id === meu ? " ATENÇÃO: é ESTE aparelho; você perde o acesso aqui." : " Ele perde o acesso aos dados na hora."))) return;
        rpc("aparelho_bloquear", { p_id: a.id, p_bloquear: !a.bloqueado }, a.bloqueado ? "✔ Aparelho liberado." : "🚫 Aparelho bloqueado.");
      };
    });
    $$("[data-ren]", c).forEach(function (b) {
      b.onclick = function () {
        var a = ap.filter(function (x) { return x.id === b.dataset.ren; })[0], n = window.prompt("Nome deste aparelho (ex.: Celular da esposa):", a.nome || "");
        if (n && n.trim()) rpc("aparelho_renomear", { p_id: a.id, p_nome: n }, "✔ Nome salvo.");
      };
    });
    $$("[data-apg]", c).forEach(function (b) { b.onclick = function () { if (A.confirmar("Tirar este aparelho da lista?")) rpc("aparelho_apagar", { p_id: b.dataset.apg }, "Tirado da lista."); }; });
    $$("[data-tir]", c).forEach(function (b) {
      b.onclick = function () { if (A.confirmar("Tirar o acesso de " + b.dataset.tir + "? Todos os aparelhos dela perdem o acesso.")) rpc("admin_remover", { p_email: b.dataset.tir }, "✔ Acesso retirado."); };
    });
    $("#ap-add", c).onclick = function () {
      var m = $("#ap-mail", c).value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { A.avisar("Digite um e-mail válido.", "erro"); return; }
      if (A.confirmar("Dar acesso TOTAL ao painel (firma e casa) para " + m + "?")) rpc("admin_adicionar", { p_email: m }, "✔ Acesso liberado para " + m + ".");
    };
  }

  window.AGE_APAR = { ver: ver, vigiar: vigiar, cabecalho: cabecalho, id: id };
})();
