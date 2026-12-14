// 🏠 Extras da casa (app doméstico): 💵 Orçamento do mês por categoria, 🔧 Manutenção da casa, 🎯 Metas e 📁 Documentos da casa.
// Tudo em app_config (chaves orcamento_casa, manutencao_casa, metas_casa, docs_casa); o orçamento lê as contas de 🏠 Contas de casa (contas_casa)
// e os gastos de supermercado (gastos_supermercado). Não guarda arquivos: só nome, validade e anotações. Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var mesOrc = null;

  function ler(P, chave, padrao) {
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", chave)).then(function (r) {
      var v = r && r.data && r.data[0];
      return { existe: !!v, valor: v && v.valor && typeof v.valor === "object" ? v.valor : padrao };
    }, function () { return { existe: false, valor: padrao, erro: true }; });
  }
  function gravar(P, chave, existe, valor) {
    var d = { valor: valor, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", chave) : P.sb.from("app_config").insert(Object.assign({ chave: chave }, d)))
      .then(function (r) { if (r && r.error) throw r.error; });
  }
  function dias(iso) { var h = new Date(); h.setHours(12, 0, 0, 0); return Math.round((new Date(iso + "T12:00:00") - h) / 864e5); }
  function somaMeses(iso, n) { var d = new Date(iso + "T12:00:00"); d.setMonth(d.getMonth() + Number(n)); return A.isoLocal(d); }
  function situacao(iso, avisoDias) {
    if (!iso) return { t: "sem data", c: "" };
    var d = dias(iso);
    if (d < 0) return { t: "vencido há " + (-d) + " dia(s)", c: "critico" };
    if (d === 0) return { t: "vence hoje", c: "critico" };
    if (d <= (avisoDias || 30)) return { t: "vence em " + d + " dia(s)", c: "atencao" };
    return { t: "em dia (" + A.dataSimples(iso) + ")", c: "bom" };
  }
  function barra(pct, cor) {
    return '<div style="background:#e5e7eb;border-radius:6px;height:12px;overflow:hidden"><div style="width:' + Math.min(100, Math.max(0, pct)) + "%;height:12px;background:" + cor + '"></div></div>';
  }
  function falha(P, e) { if (P.falhou) P.falhou(e); else A.avisar(A.msgErro ? A.msgErro(e) : "Erro", "erro"); }

  // ---------------- 💵 Orçamento do mês ----------------
  var CATS_PADRAO = ["Moradia", "Água", "Luz", "Internet", "Telefone", "Cartão", "Escola", "Saúde", "Transporte", "Carro", "Supermercado", "Outros"];
  function orcamento(c, P) {
    if (!mesOrc) mesOrc = A.isoLocal(new Date()).slice(0, 7);
    var ini = mesOrc + "-01", fimD = new Date(ini + "T12:00:00"); fimD.setMonth(fimD.getMonth() + 1);
    var fim = A.isoLocal(fimD);
    c.innerHTML = '<div class="cartao vazio">Carregando…</div>';
    Promise.all([
      ler(P, "orcamento_casa", { limites: {} }),
      Promise.resolve(P.sb.from("contas_casa").select("categoria,valor,valor_pago,pago_em,vencimento").gte("vencimento", ini).lt("vencimento", fim)).then(function (r) { return (r && r.data) || []; }, function () { return []; }),
      ler(P, "gastos_supermercado", { itens: [] })
    ]).then(function (r) {
      var cfg = r[0], contas = r[1], merc = (r[2].valor.itens || []).filter(function (i) { return String(i.data || "").slice(0, 7) === mesOrc || String(i.data || "").split("/").reverse().slice(0, 2).join("-") === mesOrc; });
      var gasto = {};
      contas.forEach(function (x) { var k = x.categoria || "Outros"; gasto[k] = (gasto[k] || 0) + Number(x.pago_em && x.valor_pago !== null ? x.valor_pago : x.valor); });
      var vm = merc.reduce(function (s, i) { return s + Number(i.valor || 0); }, 0); if (vm) gasto["Supermercado"] = (gasto["Supermercado"] || 0) + vm;
      var cats = CATS_PADRAO.slice(); Object.keys(gasto).concat(Object.keys(cfg.valor.limites || {})).forEach(function (k) { if (cats.indexOf(k) < 0) cats.push(k); });
      var totG = 0, totL = 0;
      var linhas = cats.map(function (k) {
        var g = gasto[k] || 0, l = Number((cfg.valor.limites || {})[k] || 0); totG += g; totL += l;
        if (!g && !l) return "";
        var pct = l ? g / l * 100 : 0, cor = !l ? "#64748b" : pct > 100 ? "#dc2626" : pct >= 80 ? "#f59e0b" : "#16a34a";
        return '<div class="cartao"><div class="linha"><b>' + esc(k) + '</b><span class="dir peq">' + A.dinheiro(g) + (l ? " de " + A.dinheiro(l) : " (sem limite)") + "</span></div>" + (l ? barra(pct, cor) + '<div class="peq mudo" style="margin-top:4px">' + (pct > 100 ? "Passou " + A.dinheiro(g - l) + " do limite" : "Restam " + A.dinheiro(l - g)) + "</div>" : "") + "</div>";
      }).join("");
      c.innerHTML = '<div class="cab-secao"><h2>💵 Orçamento do mês</h2><span><button id="oc-ant">◀</button> <b>' + esc(A.dataSimples(ini).slice(3)) + '</b> <button id="oc-prox">▶</button> <button class="prim" id="oc-lim">Definir limites</button></span></div>' +
        '<div class="cartao"><div class="linha"><b>Total do mês</b><span class="dir">' + A.dinheiro(totG) + (totL ? " de " + A.dinheiro(totL) : "") + "</span></div>" + (totL ? barra(totG / totL * 100, totG > totL ? "#dc2626" : "#16a34a") : "") + "</div>" +
        (linhas || '<div class="cartao vazio">Nenhuma conta neste mês. Lance as contas em 🏠 Contas de casa e defina os limites por categoria.</div>') +
        '<p class="peq mudo">Os gastos vêm das contas de Contas de casa do mês (pagas pelo valor pago) e do supermercado lançado por fatura. Conta comum entra pelo valor total.</p>';
      $("#oc-ant", c).onclick = function () { var d = new Date(ini + "T12:00:00"); d.setMonth(d.getMonth() - 1); mesOrc = A.isoLocal(d).slice(0, 7); orcamento(c, P); };
      $("#oc-prox", c).onclick = function () { var d = new Date(ini + "T12:00:00"); d.setMonth(d.getMonth() + 1); mesOrc = A.isoLocal(d).slice(0, 7); orcamento(c, P); };
      $("#oc-lim", c).onclick = function () {
        var j = A.janela('<p class="peq mudo" style="margin-top:0">Quanto você quer gastar por mês em cada categoria. Deixe em branco para não ter limite.</p>' + cats.map(function (k, i) {
          return '<label for="ol' + i + '">' + esc(k) + '</label><input id="ol' + i + '" inputmode="decimal" data-cat="' + esc(k) + '" value="' + ((cfg.valor.limites || {})[k] || "") + '" placeholder="R$">';
        }).join("") + '<div class="acoes"><button class="prim" id="ol-ok">Salvar limites</button></div>', { titulo: "Limites por categoria" });
        $("#ol-ok", j.el).onclick = function () {
          var lim = {}; $$("[data-cat]", j.el).forEach(function (i) { var v = A.lerNumero ? A.lerNumero(i.value) : Number(String(i.value).replace(",", ".")); if (v > 0) lim[i.dataset.cat] = v; });
          gravar(P, "orcamento_casa", cfg.existe, { limites: lim }).then(function () { j.fechar(); A.avisar("Limites salvos", "ok"); orcamento(c, P); }).catch(function (e) { falha(P, e); });
        };
      };
    });
  }

  // ---------------- lista genérica (manutenção, metas, documentos) ----------------
  function listaCfg(def) {
    return function (c, P) {
      c.innerHTML = '<div class="cartao vazio">Carregando…</div>';
      ler(P, def.chave, { itens: [] }).then(function (cfg) {
        var itens = cfg.valor.itens || [];
        function salvar(depois) { return gravar(P, def.chave, cfg.existe, { itens: itens }).then(function () { cfg.existe = true; if (depois) depois(); }).catch(function (e) { falha(P, e); }); }
        function janelaItem(it) {
          var novo = !it; it = it || { id: A.uuid() };
          var j = A.janela(def.form(it) + '<div class="acoes"><button class="prim" id="fi-ok">Salvar</button>' + (novo ? "" : '<button class="perigo" id="fi-del">Apagar</button>') + "</div>", { titulo: (novo ? "Novo: " : "") + def.nome });
          $("#fi-ok", j.el).onclick = function () {
            var r = def.ler(j.el, it); if (typeof r === "string") { A.avisar(r, "erro"); return; }
            if (novo) itens.push(r); else itens[itens.indexOf(it)] = r;
            salvar(function () { j.fechar(); A.avisar("Salvo", "ok"); desenhar(); });
          };
          if (!novo) $("#fi-del", j.el).onclick = function () { if (!A.confirmar("Apagar este item?")) return; itens.splice(itens.indexOf(it), 1); salvar(function () { j.fechar(); desenhar(); }); };
        }
        function desenhar() {
          itens.sort(def.ordem);
          c.innerHTML = '<div class="cab-secao"><h2>' + def.titulo + '</h2><button class="prim" id="li-novo">+ ' + def.botao + "</button></div>" + '<p class="peq mudo" style="margin-top:0">' + def.dica + "</p>" +
            (itens.length ? itens.map(function (it, i) { return '<div class="cartao" data-i="' + i + '">' + def.cartao(it) + "</div>"; }).join("") : '<div class="cartao vazio">' + def.vazio + "</div>");
          $("#li-novo", c).onclick = function () { janelaItem(null); };
          $$("[data-i]", c).forEach(function (d) {
            var it = itens[Number(d.dataset.i)];
            d.onclick = function (ev) { if (ev.target.closest("[data-acao]")) return; janelaItem(it); };
            $$("[data-acao]", d).forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); if (def.acao && def.acao(it, b.dataset.acao)) salvar(desenhar); }; });
          });
        }
        desenhar();
      });
    };
  }
  function campoData(id, rot, v) { return '<label for="' + id + '">' + rot + '</label><input id="' + id + '" type="date" value="' + esc(v || "") + '">'; }

  var manutencao = listaCfg({
    chave: "manutencao_casa", nome: "manutenção", titulo: "🔧 Manutenção da casa", botao: "Novo item", vazio: "Cadastre o que precisa de revisão ou tem garantia: caixa d'água, filtro, revisão do carro, extintor, dedetização…",
    dica: "Dá o aviso quando chega a hora de repetir o serviço (a cada N meses) e quando a garantia está acabando. Toque no item para editar.",
    form: function (it) { return '<label for="m-n">O que é *</label><input id="m-n" maxlength="100" value="' + esc(it.nome || "") + '" placeholder="Ex.: Limpeza da caixa d\'água">' + campoData("m-u", "Última vez feito", it.ultima) +
      '<label for="m-c">Repetir a cada quantos meses (vazio = não repete)</label><input id="m-c" inputmode="numeric" value="' + esc(it.cada || "") + '">' + campoData("m-g", "Garantia até (se tiver)", it.garantia) +
      '<label for="m-o">Anotações (quem fez, telefone, valor…)</label><textarea id="m-o" rows="2" maxlength="500">' + esc(it.obs || "") + "</textarea>"; },
    ler: function (el, it) { var n = $("#m-n", el).value.trim(); if (!n) return "Escreva o que é."; return { id: it.id, nome: n, ultima: $("#m-u", el).value, cada: Number($("#m-c", el).value) || "", garantia: $("#m-g", el).value, obs: $("#m-o", el).value.trim() }; },
    prox: function (it) { return it.ultima && it.cada ? somaMeses(it.ultima, it.cada) : ""; },
    ordem: function (a, b) { var f = function (x) { var p = x.ultima && x.cada ? somaMeses(x.ultima, x.cada) : ""; return p || "9999"; }; return f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0; },
    cartao: function (it) {
      var p = it.ultima && it.cada ? somaMeses(it.ultima, it.cada) : "", s = p ? situacao(p, 30) : null, g = it.garantia ? situacao(it.garantia, 60) : null;
      return '<div class="linha"><b>' + esc(it.nome) + "</b>" + (s ? '<span class="selo ' + s.c + '">próxima: ' + esc(s.t) + "</span>" : "") + (g ? '<span class="selo ' + g.c + '">garantia: ' + esc(g.t) + "</span>" : "") + "</div>" +
        '<div class="peq mudo">' + (it.ultima ? "Última vez: " + esc(A.dataSimples(it.ultima)) : "Ainda não feito") + (it.cada ? " · a cada " + it.cada + " meses" : "") + "</div>" + (it.obs ? '<div class="peq">' + esc(it.obs) + "</div>" : "") +
        '<div class="acoes" style="margin-top:6px"><button class="peq bom" data-acao="feito">✔ Fiz hoje</button></div>';
    },
    acao: function (it, a) { if (a === "feito") { it.ultima = A.isoLocal(new Date()); A.avisar("Registrado: feito hoje", "ok"); return true; } return false; }
  });

  var metas = listaCfg({
    chave: "metas_casa", nome: "meta", titulo: "🎯 Metas e reservas", botao: "Nova meta", vazio: "Crie uma meta: viagem, 13º, reserva de emergência, troca do carro…",
    dica: "Informe quanto quer juntar e até quando; vá registrando o que guardou. O app calcula quanto guardar por mês.",
    form: function (it) { return '<label for="t-n">Meta *</label><input id="t-n" maxlength="100" value="' + esc(it.nome || "") + '" placeholder="Ex.: Viagem de julho">' +
      '<label for="t-a">Quanto quer juntar (R$) *</label><input id="t-a" inputmode="decimal" value="' + esc(it.alvo || "") + '">' +
      '<label for="t-g">Já guardado (R$)</label><input id="t-g" inputmode="decimal" value="' + esc(it.guardado || 0) + '">' + campoData("t-l", "Até quando", it.limite); },
    ler: function (el, it) { var num = function (s) { return A.lerNumero ? A.lerNumero(s) : Number(String(s).replace(",", ".")); }, n = $("#t-n", el).value.trim(), a = num($("#t-a", el).value);
      if (!n) return "Escreva o nome da meta."; if (!(a > 0)) return "Informe quanto quer juntar."; return { id: it.id, nome: n, alvo: a, guardado: num($("#t-g", el).value) || 0, limite: $("#t-l", el).value }; },
    ordem: function (a, b) { return String(a.limite || "9999") < String(b.limite || "9999") ? -1 : 1; },
    cartao: function (it) {
      var pct = it.alvo ? it.guardado / it.alvo * 100 : 0, falta = Math.max(0, it.alvo - it.guardado), m = 0;
      if (it.limite) { var h = new Date(); m = (new Date(it.limite + "T12:00:00").getFullYear() - h.getFullYear()) * 12 + new Date(it.limite + "T12:00:00").getMonth() - h.getMonth(); }
      return '<div class="linha"><b>' + esc(it.nome) + '</b><span class="dir peq">' + A.dinheiro(it.guardado) + " de " + A.dinheiro(it.alvo) + " (" + Math.round(pct) + "%)</span></div>" + barra(pct, pct >= 100 ? "#16a34a" : "#2563eb") +
        '<div class="peq mudo" style="margin-top:4px">' + (falta <= 0 ? "Meta batida!" : "Faltam " + A.dinheiro(falta) + (it.limite ? " até " + esc(A.dataSimples(it.limite)) + (m > 0 ? " → guardar cerca de " + A.dinheiro(falta / m) + " por mês" : " (prazo vencido)") : "")) + "</div>" +
        '<div class="acoes" style="margin-top:6px"><button class="peq bom" data-acao="guardei">+ Guardei</button></div>';
    },
    acao: function (it, a) { if (a !== "guardei") return false; var v = window.prompt("Quanto você guardou agora? (R$)"); var n = A.lerNumero ? A.lerNumero(v) : Number(String(v || "").replace(",", ".")); if (!(n > 0)) return false; it.guardado = (Number(it.guardado) || 0) + n; return true; }
  });

  var docs = listaCfg({
    chave: "docs_casa", nome: "documento", titulo: "📁 Documentos da casa", botao: "Novo documento", vazio: "Cadastre IPTU, IPVA, seguro, contrato de aluguel, CNH, passaporte… com a data de validade ou vencimento.",
    dica: "Guarda só o nome, a validade e anotações (onde está o papel, nº da apólice). O app avisa quando está perto de vencer. Não guarda o arquivo.",
    form: function (it) { return '<label for="d-n">Documento *</label><input id="d-n" maxlength="100" value="' + esc(it.nome || "") + '" placeholder="Ex.: Seguro da casa">' + campoData("d-v", "Validade / vencimento", it.validade) +
      '<label for="d-o">Anotações (nº, onde está, contato)</label><textarea id="d-o" rows="2" maxlength="500">' + esc(it.obs || "") + "</textarea>"; },
    ler: function (el, it) { var n = $("#d-n", el).value.trim(); if (!n) return "Escreva o nome do documento."; return { id: it.id, nome: n, validade: $("#d-v", el).value, obs: $("#d-o", el).value.trim() }; },
    ordem: function (a, b) { return String(a.validade || "9999") < String(b.validade || "9999") ? -1 : 1; },
    cartao: function (it) { var s = situacao(it.validade, 45); return '<div class="linha"><b>' + esc(it.nome) + '</b><span class="selo ' + s.c + '">' + esc(s.t) + "</span></div>" + (it.obs ? '<div class="peq">' + esc(it.obs) + "</div>" : ""); }
  });

  window.AGE_CASAX = { orcamento: orcamento, manutencao: manutencao, metas: metas, docs: docs };
})();
