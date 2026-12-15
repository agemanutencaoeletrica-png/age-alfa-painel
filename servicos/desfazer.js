// Painel do dono — 🔙 DESFAZER: guarda o "antes" de cada alteração salva (editar, apagar, lançar) e permite voltar.
// Funciona sem SQL: o app intercepta gravações do painel (update / delete / insert) e guarda, neste aparelho, as últimas 40
// (7 dias). Desfazer editar = devolve os campos que mudaram; desfazer apagar = recria o registro; desfazer lançar = apaga o lançado.
// Fora: configurações/estado do app (app_config), lixeira e fotos enviadas. Apagados que já vão para a 🗑 Lixeira restauram por lá.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, bruto = null;
  var CHAVE = "age_desfazer_v1", MAX = 40, DIAS = 7, MAXBYTES = 60000;
  var IGNORA = { app_config: 1, lixeira: 1, push_inscricoes: 1 };
  var FILTROS = { eq: 1, neq: 1, in: 1, is: 1, gt: 1, gte: 1, lt: 1, lte: 1, like: 1, ilike: 1, match: 1, or: 1, not: 1, filter: 1, contains: 1 };
  var NOMES = { servicos: "Serviço", obras: "Obra", lojas: "Loja", contas_casa: "Conta de casa", contas_casa_modelos: "Conta fixa", compras: "Compra", receitas: "Nota / receita", pagamentos: "Pagamento",
    funcionarios: "Funcionário", agenda_eventos: "Compromisso", impostos_parcelas: "Parcela de imposto/dívida", impostos_parcelamentos: "Imposto/dívida", precos: "Preço de material", prospects: "Prospecção",
    parceiros: "Parceiro", orcamentos: "Orçamento", fornecedores: "Fornecedor", empresa_dados: "Dado da empresa", veiculos: "Veículo", pontos: "Ponto", clientes_ficha: "Cliente", boletos: "Boleto" };
  var LIXO = null;

  function ler() { try { return JSON.parse(localStorage.getItem(CHAVE) || "[]") || []; } catch (e) { return []; } }
  function gravar(l) { try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch (e) { /* sem espaço: ignora */ } }
  function guardar(e) {
    try { if (JSON.stringify(e).length > MAXBYTES) return; } catch (x) { return; }
    var corte = Date.now() - DIAS * 864e5, l = ler().filter(function (x) { return x.em > corte; });
    l.unshift(e); gravar(l.slice(0, MAX));
    atualizarContador();
  }
  function nomeReg(l) {
    var nome = l.cliente || l.nome || l.razao_social || l.titulo || l.descricao || l.loja || l.favorecido || l.fornecedor || l.empresa || l.credor || "";
    var num = l.numero != null && l.numero !== "" ? String(l.numero) : "";
    return String([num, nome].filter(Boolean).join(" · ") || ("registro " + String(l.id || "").slice(0, 8))).slice(0, 90);
  }
  function pegar(o, ks) { var r = { id: o.id }; ks.forEach(function (k) { r[k] = o[k] === undefined ? null : o[k]; }); return r; }
  function igual(a, b) { return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b); }

  // devolve um "construtor" que acompanha os filtros e, na hora de executar, guarda o antes
  function seguir(t, op, payload, qb, orig) {
    var chamadas = [], temSelect = false, pronto = null;
    var prox = new Proxy(qb, {
      get: function (alvo, p) {
        if (p === "then") return function (ok, er) { return exec().then(ok, er); };
        if (p === "catch") return function (f) { return exec().catch(f); };
        var v = alvo[p];
        if (typeof v !== "function") return v;
        return function () {
          var a = arguments, r = v.apply(alvo, a);
          if (FILTROS[p]) chamadas.push([p, a]);
          if (p === "select") temSelect = true;
          return r === alvo ? prox : r;
        };
      }
    });
    function exec() {
      if (pronto) return pronto;
      var antesP = Promise.resolve([]);
      if ((op === "update" || op === "delete") && chamadas.length) {
        var s = orig(t).select("*");
        chamadas.forEach(function (c) { s = s[c[0]].apply(s, c[1]); });
        antesP = Promise.resolve(s.limit(200)).then(function (r) { return r && !r.error && r.data ? JSON.parse(JSON.stringify(r.data)) : null; }, function () { return null; });
      }
      pronto = antesP.then(function (antes) {
        var alvo = qb;
        if (op === "insert" && !temSelect && typeof alvo.select === "function") { var ja = (Array.isArray(payload) ? payload : [payload]).every(function (x) { return x && x.id; }); if (!ja) alvo = alvo.select("id"); }
        return Promise.resolve(alvo).then(function (r) {
          try { if (r && !r.error) registrar(t, op, payload, antes, r); } catch (e) { /* nunca atrapalha a gravação */ }
          return r;
        });
      });
      return pronto;
    }
    return prox;
  }
  function registrar(t, op, payload, antes, r) {
    var base = { id: A.uuid(), em: Date.now(), t: t, op: op };
    if (op === "update") {
      if (!antes || !antes.length || !payload || typeof payload !== "object") return;
      var ks = Object.keys(payload).filter(function (k) { return antes.some(function (l) { return !igual(l[k], payload[k]); }); });
      if (!ks.length) return;
      base.campos = ks; base.depois = pegar(payload, ks); base.rot = antes.map(nomeReg);
      base.antes = antes.filter(function (l) { return l.id != null; }).map(function (l) { return pegar(l, ks); });
      if (!base.antes.length) return;
    } else if (op === "delete") {
      if (!antes || !antes.length) return;
      base.antes = antes; base.rot = antes.map(nomeReg);
    } else if (op === "insert") {
      var pl = Array.isArray(payload) ? payload : [payload], dados = r && r.data ? (Array.isArray(r.data) ? r.data : [r.data]) : [];
      var ids = dados.map(function (x) { return x && x.id; }).filter(Boolean);
      if (!ids.length) ids = pl.map(function (x) { return x && x.id; }).filter(Boolean);
      if (!ids.length) return;
      base.ids = ids; base.rot = pl.map(nomeReg);
    } else return;
    guardar(base);
  }

  function ligar(sb) {
    if (!sb || sb.__desfazer) return;
    sb.__desfazer = true;
    bruto = sb.from.bind(sb);
    var orig = bruto;
    sb.from = function (t) {
      var b = orig(t);
      if (IGNORA[t]) return b;
      ["update", "insert", "delete"].forEach(function (op) {
        var f = b[op];
        if (typeof f !== "function") return;
        b[op] = function (payload) {
          var qb = f.apply(b, arguments);
          return seguir(t, op, op === "delete" ? null : payload, qb, orig);
        };
      });
      return b;
    };
  }

  // ---------------- tela ----------------
  function atualizarContador() {
    var bt = $("#b-desfazer"); if (!bt) return;
    var n = ler().length; bt.title = n ? n + " alteração(ões) que dá(ão) para desfazer" : "Nada para desfazer ainda";
    bt.classList.toggle("com-itens", !!n);
  }
  function descrever(e) {
    var tab = NOMES[e.t] || e.t, q = (e.rot || []).length, um = (e.rot || [])[0] || "";
    var nome = q > 1 ? q + " registros (" + um + "…)" : um;
    if (e.op === "update") return "✏️ Editou " + tab + ": " + nome + " — campos: " + (e.campos || []).slice(0, 5).join(", ");
    if (e.op === "delete") return "🗑 Apagou " + tab + ": " + nome;
    return "➕ Lançou " + tab + ": " + nome;
  }
  function ehLixeira(t) { LIXO = LIXO || (window.AGE_LIXO && window.AGE_LIXO.tabelas) || {}; return !!LIXO[t]; }

  function desfazer(e) {
    var rec = function () { return P && P.recarregar ? P.recarregar() : Promise.resolve(); };
    var fim = function (msg) { gravar(ler().filter(function (x) { return x.id !== e.id; })); atualizarContador(); return rec().then(function () { A.avisar(msg); }); };
    var ids = (e.antes || []).map(function (l) { return l.id; });
    if (e.op === "update") {
      return Promise.resolve(bruto(e.t).select("*").in("id", ids)).then(function (r) {
        if (r.error) throw r.error;
        var atuais = r.data || [];
        if (!atuais.length) { A.avisar("Esse registro não existe mais: não dá para desfazer.", "erro"); return null; }
        var mudou = atuais.some(function (l) { return (e.campos || []).some(function (k) { return !igual(l[k], e.depois[k]); }); });
        if (mudou && !A.confirmar("Esse registro foi alterado de novo depois dessa mudança. Voltar mesmo assim para o que estava antes?")) return null;
        return Promise.all(e.antes.map(function (l) { var v = {}; (e.campos || []).forEach(function (k) { v[k] = l[k]; }); return Promise.resolve(bruto(e.t).update(v).eq("id", l.id)).then(function (x) { if (x.error) throw x.error; }); }))
          .then(function () { return fim("🔙 Voltou ao que estava antes."); });
      });
    }
    if (e.op === "delete") {
      return Promise.resolve(bruto(e.t).insert(e.antes)).then(function (r) {
        if (r.error) throw r.error;
        return fim("🔙 Registro recriado.");
      });
    }
    if (!A.confirmar("Desfazer este lançamento apaga o que foi lançado. Continuar?")) return Promise.resolve(null);
    return Promise.resolve(bruto(e.t).delete().in("id", e.ids)).then(function (r) {
      if (r.error) throw r.error;
      return fim("🔙 Lançamento desfeito.");
    });
  }

  function abrir(ctx) {
    P = ctx || P;
    var j = A.janela('<p class="peq mudo" style="margin-top:0">As últimas alterações salvas <b>neste aparelho</b> (até ' + MAX + ', ' + DIAS + ' dias). Toque em 🔙 para voltar ao que estava antes. Não cobre fotos enviadas nem configurações do app.</p><div id="df-lista"></div>', { titulo: "🔙 Desfazer", larga: true });
    var el = j.el;
    function desenhar() {
      var l = ler(), alvo = $("#df-lista", el);
      if (!l.length) { alvo.innerHTML = '<div class="cartao vazio">Nada para desfazer ainda. Depois de salvar, editar ou apagar algo, aparece aqui.</div>'; return; }
      alvo.innerHTML = l.map(function (e) {
        var lix = e.op === "delete" && ehLixeira(e.t);
        return '<div class="cartao" style="margin:6px 0"><div class="peq mudo">' + esc(A.dataHora(new Date(e.em).toISOString())) + "</div><div>" + esc(descrever(e)) + "</div>" +
          '<div class="acoes" style="margin-top:6px">' + (lix ? '<span class="peq mudo">Está na 🗑 Lixeira: restaure por lá.</span> <button class="peq" data-df-lix="1">Abrir a Lixeira</button>' : '<button class="prim peq" data-df="' + esc(e.id) + '">🔙 Desfazer</button>') +
          ' <button class="peq leve" data-df-x="' + esc(e.id) + '">Tirar da lista</button></div></div>';
      }).join("");
      $$("[data-df]", alvo).forEach(function (b) {
        b.onclick = function () {
          var e = ler().filter(function (x) { return x.id === b.dataset.df; })[0]; if (!e) return;
          A.ocupado(b, true, "Voltando...");
          desfazer(e).then(function () { desenhar(); }).catch(function (er) { A.ocupado(b, false); A.avisar("Não consegui desfazer: " + A.msgErro(er), "erro"); });
        };
      });
      $$("[data-df-x]", alvo).forEach(function (b) { b.onclick = function () { gravar(ler().filter(function (x) { return x.id !== b.dataset.dfX; })); atualizarContador(); desenhar(); }; });
      $$("[data-df-lix]", alvo).forEach(function (b) { b.onclick = function () { j.fechar(); location.hash = "#lixeira"; }; });
    }
    desenhar();
  }

  window.AGE_DESF = { ligar: ligar, abrir: abrir, contador: atualizarContador, _ler: ler };
})();
