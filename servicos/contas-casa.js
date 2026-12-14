// Painel do dono — 🏠 CONTAS DE CASA: telefone, água, luz, internet e outras contas, com vencimento, pagamento e aviso no Telegram.
// Contas fixas (todo mês ou todo ano) geram sozinhas os lançamentos dos próximos meses; também dá para lançar conta única ou parcelada.
// Tabelas: contas_casa_modelos e contas_casa (contas-casa.sql). O aviso diário no Telegram vem de scripts/avisos-contas.mjs. Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var cAtual = null, pend = null, P = null, mes = "", modelos = [], contas = [], atrasadas = [], semTab = false, catFiltro = "", pesFiltro = "", anoBal = 0, regras = [], regrasNuvem = false, recentes = [], parcelas = [], mercado = [], pendAc = null;
  var PESSOAS = { eu: "Minhas", elaine: "Elaine", casa: "Contas comuns" }, PES_ORDEM = ["eu", "elaine"], PES_SEL = ["eu", "elaine", "casa"], COR_PES = { eu: "#1d4ed8", elaine: "#be185d", casa: "#15803d" }, FUNDO_PES = { eu: "rgba(29,78,216,.07)", elaine: "rgba(190,24,93,.08)", casa: "rgba(21,128,61,.07)" }, ICO_PES = { eu: "👤", elaine: "👩", casa: "🏡" }, pctPadrao = 50;   // "casa" = Contas comuns: a parte de cada um entra nas contas de cada pessoa (ver expandir)
  var CATEG = ["Telefone", "Água", "Luz", "Internet", "Moradia", "Cartão", "Escola", "Saúde", "Transporte", "Carro", "Outros"];
  var ATALHOS = [["Telefone", "Telefone"], ["Água", "Água"], ["Luz", "Luz"], ["Internet", "Internet"], ["Gás", "Moradia"], ["Aluguel", "Moradia"], ["Condomínio", "Moradia"], ["IPTU", "Moradia"], ["Cartão de crédito", "Cartão"], ["Escola", "Escola"], ["Plano de saúde", "Saúde"], ["Prestação do carro", "Carro"], ["Seguro do carro", "Carro"], ["IPVA", "Carro"], ["Licenciamento", "Carro"], ["Financiamento", "Outros"]];
  var MESES_FUTURO = 12, ANOS_FUTURO = 3;

  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function din(v) { return A.dinheiro(Number(v) || 0); }
  function f2(v) { return Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num(t) { return A.lerNumero(t) || 0; }
  function hoje() { return A.isoLocal(new Date()); }
  function semT(e) { return /does not exist|schema cache|PGRST205|42P01/i.test(String((e && (e.message || e.code)) || e)); }
  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function erro(e) { A.avisar(A.msgErro ? A.msgErro(e) : (e && e.message) || String(e), "erro"); }
  function dataBr(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : ""; }
  function mesBr(m) { var p = String(m).split("-"); return ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][Number(p[1]) - 1] + " de " + p[0]; }
  function ultimoDia(a, m) { return new Date(a, m, 0).getDate(); }   // m = 1..12
  function iso(a, m, d) { return a + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2); }
  function dataDoMes(a, m, dia) { return iso(a, m, Math.min(dia, ultimoDia(a, m))); }   // dia 31 em fevereiro vira 28/29
  function somaMeses(a, m, n) { var t = a * 12 + (m - 1) + n; return [Math.floor(t / 12), (t % 12) + 1]; }
  function dias(a, b) { return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  function fimMes(m) { var p = m.split("-"); return iso(Number(p[0]), Number(p[1]), ultimoDia(Number(p[0]), Number(p[1]))); }

  // 🏡 Contas comuns (pessoa "casa"): cada uma vira duas partes, uma de Antônio ("eu") e uma de Elaine, pelo % da conta (ou o padrão)
  function expandir(l) {
    var out = [];
    (l || []).forEach(function (x) {
      if ((x.pessoa || "eu") !== "casa") { out.push(x); return; }
      var p = x.pct_eu === null || x.pct_eu === undefined || x.pct_eu === "" ? pctPadrao : Number(x.pct_eu);
      if (!(p >= 0 && p <= 100)) p = 50;
      var v1 = r2(Number(x.valor) * p / 100), v2 = r2(Number(x.valor) - v1), pg = x.pago_em ? (x.valor_pago !== null && x.valor_pago !== undefined ? Number(x.valor_pago) : Number(x.valor)) : null;
      [["eu", v1], ["elaine", v2]].forEach(function (a) {
        var y = Object.assign({}, x, { pessoa: a[0], valor: a[1], comum: true, comum_total: Number(x.valor), comum_id: x.id, modelo_id: null });
        if (pg !== null) y.valor_pago = a[0] === "eu" ? r2(pg * p / 100) : r2(pg - r2(pg * p / 100));
        out.push(y);
      });
    });
    return out;
  }

  // ---------- dados ----------
  function carregar(depois) {
    var ini = mes + "-01", fim = fimMes(mes);
    Promise.all([
      run(P.sb.from("contas_casa_modelos").select("*").order("nome").limit(500)),
      run(P.sb.from("contas_casa").select("*").gte("vencimento", ini).lte("vencimento", fim).order("vencimento").limit(1000)),
      run(P.sb.from("contas_casa").select("*").lt("vencimento", hoje()).order("vencimento").limit(1000)),
      Promise.resolve(P.sb.from("contas_casa_regras").select("*").order("criado_em").limit(300)).then(function (q) { return q && !q.error ? q : null; }).catch(function () { return null; }),
      Promise.resolve(P.sb.from("contas_casa").select("nome,categoria,pessoa,valor,avisar_dias,vencimento").order("vencimento", { ascending: false }).limit(400)).then(function (q) { return q && !q.error ? q : { data: [] }; }).catch(function () { return { data: [] }; }),
      Promise.resolve(P.sb.from("app_config").select("valor").eq("chave", "gastos_supermercado").maybeSingle()).then(function (q) { return q && !q.error ? q.data : null; }).catch(function () { return null; }),
      Promise.resolve(P.sb.from("app_config").select("valor").eq("chave", "contas_comuns_config").maybeSingle()).then(function (q) { return q && !q.error ? q.data : null; }).catch(function () { return null; }),
      Promise.resolve(P.sb.from("contas_casa").select("nome,pessoa,valor,vencimento,parcela_n,parcela_total,pago_em").gte("parcela_total", 1).gte("vencimento", hoje()).order("vencimento").limit(2000)).then(function (q) { return q && !q.error ? q : { data: [] }; }).catch(function () { return { data: [] }; })
    ]).then(function (r) {
      mercado = r[5] && r[5].valor && Array.isArray(r[5].valor.itens) ? r[5].valor.itens : []; var cfg = r[6] && r[6].valor; pctPadrao = cfg && Number(cfg.pct_eu) >= 0 && Number(cfg.pct_eu) <= 100 ? Number(cfg.pct_eu) : 50;
      modelos = r[0].data || []; contas = expandir(r[1].data); atrasadas = expandir((r[2].data || []).filter(function (x) { return !x.pago_em; })); semTab = false;
      regrasNuvem = !!r[3]; regras = r[3] ? (r[3].data || []) : lerRegrasLocal(); recentes = r[4].data || []; parcelas = expandir(r[7].data || []).filter(function (x) { return !x.pago_em && x.parcela_total; });
    }).catch(function (e) { modelos = []; contas = []; atrasadas = []; semTab = semT(e); if (!semTab) erro(e); }).then(depois);
  }
  // contas fixas: garante os lançamentos dos próximos meses (12 meses nas mensais, 3 anos nas anuais), sem repetir
  function completar(depois) {
    var ativos = modelos.filter(function (m) { return m.ativo; }); if (!ativos.length) { depois(); return; }
    var h = new Date(), a0 = h.getFullYear(), m0 = h.getMonth() + 1, desde = iso(a0, m0, 1);
    run(P.sb.from("contas_casa").select("modelo_id,vencimento").gte("vencimento", desde).limit(5000)).then(function (r) {
      var tem = {}; (r.data || []).forEach(function (x) { if (x.modelo_id) tem[x.modelo_id + "|" + x.vencimento] = 1; });
      var novos = [];
      ativos.forEach(function (m) {
        if (m.recorrencia === "anual") { for (var k = 0; k <= ANOS_FUTURO; k++) { var v = dataDoMes(a0 + k, m.mes || 1, m.dia); if (v >= hoje() && !tem[m.id + "|" + v]) novos.push(instancia(m, v)); } }
        else { for (var n = 0; n <= MESES_FUTURO; n++) { var am = somaMeses(a0, m0, n), v2 = dataDoMes(am[0], am[1], m.dia); if (v2 >= hoje() && !tem[m.id + "|" + v2]) novos.push(instancia(m, v2)); } }
      });
      if (!novos.length) return null;
      return run(P.sb.from("contas_casa").insert(novos));
    }).catch(function () { /* sem acesso: segue com o que há */ }).then(function () { carregar(depois); });
  }
  function instancia(m, venc) { var o = { modelo_id: m.id, nome: m.nome, categoria: m.categoria || null, pessoa: m.pessoa || "eu", valor: r2(m.valor), vencimento: venc, avisar_dias: m.avisar_dias };
    ["titular_nome", "titular_doc"].forEach(function (k) { if (m[k]) o[k] = m[k]; }); if (m.pct_eu !== null && m.pct_eu !== undefined) o.pct_eu = m.pct_eu;   // colunas de contas-comuns.sql (só se existirem)
    return o;
  }

  // 🛒 Supermercado — SÓ INFORMATIVO: compras de supermercado lidas nas faturas dos cartões (ou lançadas à mão). Ficam em app_config
  // 'gastos_supermercado' e nunca entram nas somas das contas, das faturas nem do balanço (a fatura continua com o valor total do banco).
  var RE_MERC = /supermerc|hipermerc|\bmercad|mercearia|atacad|carrefour|assa[ií]\b|\bepa\b|verdemar|super ?nosso|p[aã]o de a[cç]ucar|\bextra\b|\bbig\b|mart ?minas|makro|sams club|villefort|mineir[aã]o|\bsuperm\b/i;
  function acharMercado(txt) {
    var out = [], vistos = {}, h = new Date(), a0 = h.getFullYear(), m0 = h.getMonth() + 1;
    String(txt || "").split(/\r?\n/).forEach(function (ln) {
      var m = ln.replace(/\s+/g, " ").trim().match(/(\d{2})\/(\d{2})(?:\/(\d{2,4}))?\s+(.+?)\s+(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2})$/);
      if (!m || !RE_MERC.test(semAc(m[4]))) return;
      var mm = Number(m[2]), dd = Number(m[1]); if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return;
      var aa = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : (mm > m0 + 1 ? a0 - 1 : a0), v = num(m[5]);
      if (!(v > 0)) return;
      var it = { data: iso(aa, mm, dd), loja: m[4].replace(/\s*\(?\d{1,2}\/\d{1,2}\)?\s*$/, "").slice(0, 80), valor: v }, k = it.data + "|" + semAc(it.loja) + "|" + it.valor;
      if (!vistos[k]) { vistos[k] = 1; out.push(it); }
    });
    return out;
  }
  // 💳 compras parceladas na fatura do cartão ("03/10", "PARC 03/10", "3 de 10"): cria as parcelas que ainda faltam, uma por mês
  function acharParcelados(txt) {
    var out = [], vistos = {};
    String(txt || "").split(/\r?\n/).forEach(function (ln) {
      var m = ln.replace(/\s+/g, " ").trim().match(/^(\d{2})\/(\d{2})(?:\/\d{2,4})?\s+(.+?)\s+(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2})$/);
      if (!m) return;
      var pm = m[3].match(/\(?\b(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\b\)?/i); if (!pm) return;
      var n = Number(pm[1]), t = Number(pm[2]); if (!(t >= 2 && t <= 60 && n >= 1 && n <= t)) return;
      var v = num(m[4]); if (!(v > 0)) return;
      var nome = m[3].replace(pm[0], " ").replace(/\bparc(ela)?\.?\b/ig, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Compra parcelada";
      var k = nome + "|" + n + "|" + t + "|" + v; if (vistos[k]) return; vistos[k] = 1;
      out.push({ nome: nome, valor: v, n: n, total: t, falta: t - n });
    });
    return out;
  }
  function gravarParcelados(lista, vencFatura, pessoa, cartao) {
    var lote = [], p = vencFatura.split("-").map(Number);
    lista.forEach(function (x) {
      for (var k = x.n + 1; k <= x.total; k++) { var am = somaMeses(p[0], p[1], k - x.n); lote.push({ nome: x.nome + (cartao ? " (" + cartao + ")" : ""), categoria: "Cartão", pessoa: pessoa, valor: x.valor, vencimento: dataDoMes(am[0], am[1], p[2]), avisar_dias: 3, parcela_n: k, parcela_total: x.total, obs: "Parcela de compra no cartão, vinda da fatura. Já entra na fatura do mês: não some de novo se lançar a fatura." }); }
    });
    if (!lote.length) return Promise.resolve(0);
    return run(P.sb.from("contas_casa").select("nome,vencimento,parcela_n").gte("vencimento", lote[0].vencimento).limit(5000)).then(function (r) {
      var tem = {}; (r.data || []).forEach(function (y) { if (y.parcela_n) tem[semAc(y.nome) + "|" + y.parcela_n + "|" + y.vencimento] = 1; });
      var novos = lote.filter(function (y) { return !tem[semAc(y.nome) + "|" + y.parcela_n + "|" + y.vencimento]; });
      return novos.length ? run(P.sb.from("contas_casa").insert(novos)).then(function () { return novos.length; }) : 0;
    });
  }
  // 🏢 firma x casa: conta com o CNPJ da firma (AGE) é da FIRMA e não entra em Contas de casa
  function ehDaFirma(txt) {
    var cn = String(((A.CFG || {}).EMPRESA || {}).documento || "").replace(/\D/g, "");
    return cn.length === 14 && String(txt || "").replace(/\D/g, "").indexOf(cn) >= 0;
  }
  function gravarMercado(novos) {
    return run(P.sb.from("app_config").select("valor").eq("chave", "gastos_supermercado").maybeSingle()).then(function (r) {
      var atual = r.data && r.data.valor && Array.isArray(r.data.valor.itens) ? r.data.valor.itens : [], tem = {};
      atual.forEach(function (x) { tem[x.data + "|" + semAc(x.loja) + "|" + x.valor + "|" + (x.cartao || "")] = 1; });
      var add = novos.filter(function (x) { return !tem[x.data + "|" + semAc(x.loja) + "|" + x.valor + "|" + (x.cartao || "")]; }).map(function (x) { return Object.assign({ id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }, x); });
      var todos = atual.concat(add).slice(-3000), val = { itens: todos };
      return (r.data ? run(P.sb.from("app_config").update({ valor: val, atualizado_em: new Date().toISOString() }).eq("chave", "gastos_supermercado")) : run(P.sb.from("app_config").insert({ chave: "gastos_supermercado", valor: val }))).then(function () { mercado = todos; return add.length; });
    });
  }
  function htmlMercado() {
    var L = mercado.filter(function (x) { return String(x.data).slice(0, 7) === mes; }).sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); }), tot = soma(L, "valor"), por = {};
    L.forEach(function (x) { var k = x.loja; por[k] = (por[k] || 0) + Number(x.valor); });
    var ano = mes.slice(0, 4), meses = [];
    for (var m = 1; m <= 12; m++) { var pre = ano + "-" + ("0" + m).slice(-2), v = soma(mercado.filter(function (x) { return String(x.data).slice(0, 7) === pre; }), "valor"); if (v > 0) meses.push(pre.slice(5) + "/" + ano.slice(2) + ": <b>" + din(v) + "</b>"); }
    return '<details class="cartao"' + (L.length ? " open" : "") + '><summary><b>🛒 Supermercado (só informativo)</b> <span class="peq mudo">· ' + esc(mesBr(mes)) + ": <b>" + din(tot) + "</b></span></summary>" +
      '<p class="peq mudo" style="margin:4px 0">Só para saber quanto gastamos no supermercado. <b>Não entra</b> nas somas das contas nem das faturas dos cartões. Ao ler uma fatura, o app acha as compras de supermercado e pergunta se guarda aqui.</p>' +
      (L.length ? '<div class="peq">' + Object.keys(por).sort(function (a, b) { return por[b] - por[a]; }).map(function (k) { return esc(k) + ": <b>" + din(por[k]) + "</b>"; }).join(" · ") + "</div>" : "") +
      L.map(function (x) { return '<div class="linha peq" style="gap:8px;margin-top:4px;align-items:center"><span style="flex:1">' + esc(dataBr(x.data)) + " — " + esc(x.loja) + (x.cartao ? ' <span class="mudo">(' + esc(x.cartao) + ")</span>" : "") + "</span><b>" + din(x.valor) + '</b><button class="peq perigo" data-mer-ap="' + esc(x.id) + '">✖</button></div>'; }).join("") +
      (meses.length ? '<div class="peq mudo" style="margin-top:6px">No ano: ' + meses.join(" · ") + "</div>" : "") +
      '<div class="acoes"><button class="peq" id="mer-novo">+ Lançar compra</button>' + (L.length ? '<button class="peq" id="mer-cp">📋 Copiar</button>' : "") + "</div></details>";
  }
  function mercadoEventos(c) {
    var b = $("#mer-novo", c); if (!b) return;
    b.onclick = function () {
      var j = A.janela('<div class="linha" style="gap:8px;flex-wrap:wrap;align-items:flex-end"><label style="width:160px">Data<input class="m-d" type="date" value="' + hoje() + '"></label><label style="flex:2;min-width:180px">Mercado<input class="m-l" maxlength="80" placeholder="Ex.: Supermercados BH"></label><label style="width:130px">Valor (R$)<input class="m-v" inputmode="decimal"></label></div><label style="display:block;margin-top:6px">Cartão (opcional)<input class="m-c" maxlength="40"></label><p class="peq mudo">Só informação: não muda nenhuma conta nem fatura.</p><div class="acoes"><button class="prim" id="m-ok">Guardar</button><button id="m-x">Cancelar</button></div>', { titulo: "🛒 Compra de supermercado", semRascunho: true });
      $("#m-x", j.el).onclick = function () { j.fechar(); };
      $("#m-ok", j.el).onclick = function () {
        var d = $(".m-d", j.el).value, l = $(".m-l", j.el).value.trim(), v = num($(".m-v", j.el).value); if (!d || !l || !(v > 0)) { A.avisar("Informe data, mercado e valor.", "erro"); return; }
        var it = { data: d, loja: l, valor: v }; if ($(".m-c", j.el).value.trim()) it.cartao = $(".m-c", j.el).value.trim();
        gravarMercado([it]).then(function () { j.fechar(); desenhar(c); A.avisar("Guardado (só informativo)", "ok"); }).catch(erro);
      };
    };
    if ($("#mer-cp", c)) $("#mer-cp", c).onclick = function () {
      var L = mercado.filter(function (x) { return String(x.data).slice(0, 7) === mes; }).sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); }), t = "🛒 Supermercado — " + mesBr(mes) + " (informativo)\n" + L.map(function (x) { return dataBr(x.data) + " " + x.loja + " " + din(x.valor); }).join("\n") + "\nTotal: " + din(soma(L, "valor"));
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar("Copiado", "ok"); }, function () { window.prompt("Copie:", t); }); else window.prompt("Copie:", t);
    };
    $$("[data-mer-ap]", c).forEach(function (bt) { bt.onclick = function () {
      var x = mercado.filter(function (y) { return y.id === bt.dataset.merAp; })[0]; if (!x || !A.confirmar("Tirar “" + x.loja + "” de " + dataBr(x.data) + " da lista do supermercado?")) return;
      var resto = mercado.filter(function (y) { return y.id !== x.id; });
      run(P.sb.from("app_config").update({ valor: { itens: resto }, atualizado_em: new Date().toISOString() }).eq("chave", "gastos_supermercado")).then(function () { mercado = resto; desenhar(c); }).catch(erro);
    }; });
  }

  // 🚫 conta repetida: mesma conta (nome parecido), mesmo vencimento e mesmo valor já lançada. Nunca aceita de novo.
  function mesmaConta(a, b) {
    var n1 = semAc(a).trim().split(/\s+/)[0] || "", n2 = semAc(b).trim().split(/\s+/)[0] || "";
    return !!n1 && !!n2 && (semAc(a).indexOf(n2) >= 0 || semAc(b).indexOf(n1) >= 0);
  }
  // devolve a conta já existente (ou null); datas = lista de vencimentos a conferir
  function repetida(nome, datas, valor, ignorarId) {
    datas = (datas || []).filter(Boolean); if (!datas.length) return Promise.resolve(null);
    var ord = datas.slice().sort();
    return run(P.sb.from("contas_casa").select("id,nome,vencimento,valor,pessoa").gte("vencimento", ord[0]).lte("vencimento", ord[ord.length - 1]).limit(3000)).then(function (r) {
      return (r.data || []).filter(function (y) { return y.id !== ignorarId && datas.indexOf(y.vencimento) >= 0 && Math.abs((Number(y.valor) || 0) - valor) < 0.01 && mesmaConta(y.nome, nome); })[0] || null;
    }).catch(function () { return null; });
  }
  function datasDe(venc, rep, np) {
    var p = venc.split("-").map(Number), out = [], n;
    if (rep === "mensal") for (n = 0; n <= MESES_FUTURO; n++) { var am = somaMeses(p[0], p[1], n); out.push(dataDoMes(am[0], am[1], p[2])); }
    else if (rep === "anual") for (n = 0; n <= ANOS_FUTURO; n++) out.push(dataDoMes(p[0] + n, p[1], p[2]));
    else if (rep === "parcelas") for (n = 0; n < np; n++) { var a2 = somaMeses(p[0], p[1], n); out.push(dataDoMes(a2[0], a2[1], p[2])); }
    else out.push(venc);
    return out;
  }

  // ---------- regras: palavra que aparece na conta (nome, CPF...) -> de quem é ----------
  function semAc(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function lerRegrasLocal() { try { return JSON.parse(localStorage.getItem("age_contas_regras") || "[]") || []; } catch (e) { return []; } }
  function guardarRegrasLocal(l) { try { localStorage.setItem("age_contas_regras", JSON.stringify(l)); } catch (e) { /* sem armazenamento */ } }
  function salvarRegra(palavra, pessoa) {
    palavra = String(palavra || "").trim(); if (!palavra) return Promise.reject(new Error("Escreva a palavra."));
    if (regras.some(function (r) { return semAc(r.palavra).trim() === semAc(palavra).trim() && r.pessoa === pessoa; })) return Promise.resolve();
    if (regrasNuvem) return run(P.sb.from("contas_casa_regras").insert({ palavra: palavra, pessoa: pessoa }).select()).then(function (r) { regras.push((r.data || [])[0] || { palavra: palavra, pessoa: pessoa }); });
    var n = { id: "l" + Date.now() + Math.random().toString(36).slice(2, 5), palavra: palavra, pessoa: pessoa }; regras.push(n); guardarRegrasLocal(regras.filter(function (r) { return String(r.id).charAt(0) === "l"; })); return Promise.resolve();
  }
  function apagarRegra(r) {
    var tira = function () { regras = regras.filter(function (y) { return y !== r; }); guardarRegrasLocal(regras.filter(function (y) { return String(y.id).charAt(0) === "l"; })); };
    return regrasNuvem && String(r.id).charAt(0) !== "l" ? run(P.sb.from("contas_casa_regras").delete().eq("id", r.id)).then(tira) : Promise.resolve(tira());
  }
  // a palavra que aparece primeiro no texto decide (o titular costuma vir no começo da conta); palavra só de números procura nos números do texto (CPF, instalação)
  function pessoaDoTexto(txt) {
    var n = semAc(txt), dg = String(txt || "").replace(/\D/g, ""), melhor = null;
    regras.forEach(function (r) {
      var pal = semAc(r.palavra).trim(); if (!pal) return;
      var so = pal.replace(/\D/g, ""), i = /^[\d.\-\/\s]+$/.test(pal) && so.length >= 5 ? dg.indexOf(so) : n.indexOf(pal);
      if (i >= 0 && (!melhor || i < melhor.i)) melhor = { i: i, pessoa: r.pessoa };
    });
    return melhor ? melhor.pessoa : "";
  }

  // ---------- ler a conta (boleto, fatura de luz/água/telefone...) ----------
  var EMISSORES = [
    [/documento de arrecada[cç][aã]o estadual|detran|\bdae\b/i, "Carro", "Detran (guia DAE)"],
    [/cemig|energisa|enel\b|cpfl|equatorial|neoenergia|celesc|copel|light\s*s|elektro|coelba|celpe|cosern/i, "Luz", "Luz"],
    [/copasa|sabesp|sanepar|saae|caesb|cedae|embasa|compesa|cagece|sanasa|[aá]gua e esgoto|abastecimento de [aá]gua/i, "Água", "Água"],
    [/gasmig|comg[aá]s|naturgy|g[aá]s natural|supergasbras|ultragaz/i, "Moradia", "Gás"],
    [/condom[ií]nio/i, "Moradia", "Condomínio"],
    [/iptu|imposto predial/i, "Moradia", "IPTU"],
    [/unimed|amil\b|hapvida|bradesco sa[uú]de|sulam[eé]rica|notredame/i, "Saúde", "Plano de saúde"],
    [/escola|col[eé]gio|faculdade|universidade|mensalidade escolar/i, "Escola", "Escola"],
    [/nubank|ita[uú]card|cart[aã]o de cr[eé]dito|fatura do cart|c6 bank|banco inter/i, "Cartão", "Cartão de crédito"],
    [/protev|prote[cç][aã]o veicular/i, "Carro", "Proteção veicular (Protev)"],
    [/fixo\s*\+\s*banda\s*larga[^\n]{0,10}/i, "*telecom", "Internet"],
    [/\bvivo\b|\bclaro\b|\btim\b|\boi\b|algar|telef[oô]nica|brisanet|desktop|gvt/i, "*telecom", "Telefone"]
  ];
  function dataDeTexto(t) { var m = /(\d{2})\/(\d{2})\/(\d{2,4})/.exec(t || ""); if (!m) return ""; var a = Number(m[3]); if (a < 100) a += 2000; return iso(a, Number(m[2]), Number(m[1])); }
  function dataDoFator(fator) {
    if (!(fator > 0)) return "";
    var d = new Date(1997, 9, 7 + fator), limite = new Date(); limite.setFullYear(limite.getFullYear() - 3);
    if (d < limite) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 9000);   // o fator recomeçou em 22/02/2025
    return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  var MESES_AB = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
  // "15/dez" (sem ano): usa o ano atual; se a data ficou mais de 6 meses para trás, é do ano seguinte
  function dataAbreviada(t) {
    var m = /(\d{1,2})\s*\/\s*(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?(?:\s*\/?\s*(\d{2,4}))?/i.exec(semAc(t || ""));
    if (!m) return "";
    var hoje = new Date(), a = m[3] ? Number(m[3]) : hoje.getFullYear(); if (a < 100) a += 2000;
    var d = new Date(a, MESES_AB[m[2].toLowerCase()] - 1, Number(m[1]));
    if (!m[3] && d < new Date(hoje.getFullYear(), hoje.getMonth() - 6, hoje.getDate())) d = new Date(a + 1, d.getMonth(), d.getDate());
    return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function lerConta(txt, arquivo) {
    var t = String(txt || ""), r = { valor: 0, venc: "", nome: "", categoria: "Outros", pessoa: "", notas: [], de: "" };
    var m47 = /(\d{5})[.\s]?(\d{5})\s+(\d{5})[.\s]?(\d{6})\s+(\d{5})[.\s]?(\d{6})\s+(\d)\s+(\d{14})/.exec(t);
    var m48 = /(8\d{10})\s*-?\s*\d(?!\d)[\s\S]{1,200}?(?<!\d)(\d{11})\s*-?\s*\d(?!\d)[\s\S]{1,200}?(?<!\d)(\d{11})\s*-?\s*\d(?!\d)[\s\S]{1,200}?(?<!\d)(\d{11})\s*-?\s*\d(?!\d)/.exec(t);
    if (m47) { var s47 = m47.slice(1).join(""); r.valor = r2(Number(s47.slice(37, 47)) / 100); r.venc = dataDoFator(Number(s47.slice(33, 37))); r.de = "boleto (linha digitável)"; }
    else if (m48) { var d44 = m48[1] + m48[2] + m48[3] + m48[4]; r.valor = r2(Number(d44.slice(4, 15)) / 100); r.de = "conta (código de barras)"; }
    // código de barras de boleto bancário (44 dígitos corridos, podendo quebrar a linha): fator de vencimento + valor
    if (!r.valor) {
      var mcb = /c[oó]digo\s+de\s+barras\s*:?\s*((?:\d[\s.]*){44,48})/i.exec(t), dg = mcb ? mcb[1].replace(/\D/g, "") : "";
      if (dg.length >= 44 && dg.charAt(0) !== "8") { dg = dg.slice(0, 44); r.valor = r2(Number(dg.slice(9, 19)) / 100); r.venc = dataDoFator(Number(dg.slice(5, 9))); r.de = "boleto (código de barras)"; }
    }
    if (!r.venc) {
      // ignora datas de contas ANTIGAS citadas na fatura ("MULTAS: (VENC 15/10/26, PAGO EM 22/10/26)")
      var rv = /venc[a-z.]*[^0-9\n]{0,40}(\d{2}\/\d{2}\/\d{2,4})/gi, mm, mv = null;
      while ((mm = rv.exec(t))) { var ant = t.slice(Math.max(0, mm.index - 3), mm.index), dep = t.slice(mm.index + mm[0].length, mm.index + mm[0].length + 25); if (/\(\s*$/.test(ant) || /\bpag[oa]\b|quitad|liquid/i.test(dep)) continue; mv = mm; break; }
      if (!mv) mv = /pagar\s*at[eé][^0-9\n]{0,20}(\d{2}\/\d{2}\/\d{2,4})/i.exec(t);
      if (mv) r.venc = dataDeTexto(mv[1]);
    }
    if (!r.venc) {   // rótulo e data em linhas/colunas separadas (fatura de operadora): 1ª data depois de "VENCIMENTO", sem pegar emissão/postagem nem contas antigas
      var tc = t.replace(/\s+/g, " "), rr = /venc[a-z.]*/gi, mr;
      while (!r.venc && (mr = rr.exec(tc))) {
        var fim = mr.index + mr[0].length, antes = tc.slice(Math.max(0, mr.index - 3), mr.index), depois = tc.slice(fim, fim + 250);
        if (/\(\s*$/.test(antes) || /^[^0-9]{0,30}\d{2}\/\d{2}\/\d{2,4}[^)]{0,6}\bpag[oa]\b/i.test(depois)) continue;
        var rd = /(\d{2}\/\d{2}\/\d{4})/g, md;
        while ((md = rd.exec(depois))) { if (/(emiss|postagem|refer|per[ií]odo|pago\s+em)\S*\s*:?\s*$/i.test(depois.slice(Math.max(0, md.index - 14), md.index))) continue; r.venc = dataDeTexto(md[1]); break; }
      }
    }
    if (!r.venc) { var mab = /venc[a-z.]*[\s\S]{0,20}?(\d{1,2}\s*\/\s*[a-zçã]{3,9}(?:\s*\/?\s*\d{2,4})?)/i.exec(t); if (mab) { var da = dataAbreviada(mab[1]); if (da) { r.venc = da; r.de = r.de || "texto da conta"; } } }
    var dae = /documento de arrecada[cç][aã]o estadual|\bdae\b/i.test(t);
    if (!r.venc && dae) { var mval0 = /validade[\s:]{0,40}(\d{2}\/\d{2}\/\d{2,4})/i.exec(t); if (mval0) { r.venc = dataDeTexto(mval0[1]); r.de = (r.de ? r.de + " + " : "") + "guia DAE (validade)"; } }
    if (!(r.valor > 0)) {
      var mval = /(?:valor\s*(?:do\s*documento|a\s*pagar|total|cobrado|da\s*fatura)|total\s*a\s*pagar|total\s*da\s*fatura|total\s*geral|valor\s*cobrado)[^0-9\n]{0,30}(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2})/i.exec(t);
      if (mval) { r.valor = A.lerNumero(mval[1]); r.de = r.de || "texto da conta"; }
      if (!mval && !dae) {   // "Total R$ 297" (sem centavos) ou "Detalhes da conta R$ 115,57": só vale se houver um único valor em reais na tela
        var mtt = /\btotal\s*R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{2})?)(?![\d,])/i.exec(t);
        if (mtt) { r.valor = A.lerNumero(mtt[1]); r.de = r.de || "texto da conta (total)"; }
        else { var todos = (t.match(/R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}/g) || []).map(function (x) { return x.replace(/\s/g, ""); }).filter(function (x, i, a) { return a.indexOf(x) === i; }); if (todos.length === 1) { r.valor = A.lerNumero(todos[0].replace("R$", "")); r.de = r.de || "único valor da tela"; } }
      }
      if (!mval && dae) { var mtot = /\btotal\s*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i.exec(t); if (mtot) { r.valor = A.lerNumero(mtot[1]); r.de = r.de || "guia DAE (total)"; } }
    }
    var n = semAc(t), em = null;
    // fatura de telecom ("serviços de comunicação", "linha ativa"): a operadora vale primeiro (a lista de bancos conveniados no rodapé não pode virar "Cartão")
    var lista = /servicos de comunicacao|telecomunica|linha ativa|\bsmp\b/.test(n) ? EMISSORES.filter(function (e) { return e[1] === "*telecom"; }).concat(EMISSORES) : EMISSORES;
    lista.some(function (e) { var m = e[0].exec(n); if (m) { em = { m: m[0], cat: e[1], nome: e[2] }; return true; } return false; });
    if (em) {
      if (em.cat === "*telecom") { em.cat = /internet|fibra|banda larga|wi-?fi/.test(n) && !/celular|movel|linha movel/.test(n) ? "Internet" : "Telefone"; em.nome = em.cat; }
      r.categoria = em.cat; r.nome = em.nome + (/^(luz|água|agua|telefone|internet)$/i.test(em.nome) ? " (" + em.m.replace(/\b\w/g, function (c) { return c.toUpperCase(); }) + ")" : "");
    } else {
      var mb = /benefici[aá]rio[:\s]*\n?\s*([^\n]{3,60})/i.exec(t); var mcn = /\n\s*([^\n]{3,60})\s*\n\s*CNPJ\s*:/i.exec(t); r.nome = mb ? mb[1].replace(/[\d.\/-]{8,}.*$/, "").trim() : mcn ? mcn[1].trim() : String(arquivo || "Conta").replace(/\.[a-z0-9]+$/i, "");
    }
    if (dae) { var mh = /hist[oó]rico\s*\n?\s*([^\n]{3,80})/i.exec(t); if (mh) { var hh = mh[1].trim().toLowerCase(); r.nome = "Detran (DAE): " + hh.charAt(0).toUpperCase() + hh.slice(1); } }
    r.nome = (r.nome || "Conta").slice(0, 120); r.pessoa = pessoaDoTexto(t);
    // conta de luz: titular (1ª linha, antes do endereço), unidade consumidora e mês de referência; avisa de débitos anteriores
    if (r.categoria === "Luz") {
      var l1 = t.split("\n").map(function (x) { return x.trim(); }).filter(Boolean)[0] || "";
      if (/^[A-Za-zÀ-ú' .]{5,70}$/.test(l1) && !/\d/.test(l1) && !/cemig|energia|fatura|nota fiscal/i.test(l1)) r.titular = l1.replace(/\s+/g, " ");
      var muc = /unidade\s+consumidora\s*:?\s*\n?\s*([\d.\-]{8,20})/i.exec(t); if (muc) r.uc = muc[1];
      var mref = /referente\s+a\s*:?\s*\n?\s*([A-Za-z]{3}\/\d{4})/i.exec(t); if (mref) r.ref = mref[1].toUpperCase();
      var mdeb = /(?:reavisos?[^\n]*|d[eé]bitos?\s+anteriores)([\s\S]{0,420})/i.exec(t);
      if (mdeb) {
        var dl = [], rd2 = /(\d{2}\/\d{4})\s+(\d{1,3}(?:\.\d{3})*,\d{2})/g, md2, vis = {};
        while ((md2 = rd2.exec(mdeb[1]))) { if (!vis[md2[1]]) { vis[md2[1]] = 1; dl.push(md2[1] + " R$ " + md2[2]); } }
        if (dl.length) r.notas.push("⚠️ esta fatura traz DÉBITOS ANTERIORES (" + dl.join("; ") + (/corte/i.test(mdeb[1]) ? "; sujeitos a corte" : "") + (/protest/i.test(t) ? "; há débito protestado" : "") + "). O valor desta conta NÃO quita esses meses: lance-os à parte se ainda estiverem em aberto");
      }
      var mmu = /multa\s+\d+\s*%[^\n]{0,40}?(\d{1,3}(?:\.\d{3})*,\d{2})/i.exec(t); if (mmu) r.notas.push("o total já inclui multa de R$ " + mmu[1] + " (conta anterior paga com atraso)");
      var parts = []; if (r.uc) parts.push("UC " + r.uc); if (r.ref) parts.push("ref. " + r.ref); if (r.titular) parts.push("titular " + r.titular); if (parts.length) r.obs = parts.join(" · ");
    }
    if (/limites?\s+de\s+cr[eé]dito|dispon[ií]vel\s*\n?\s*R\$/i.test(t) && !r.venc) r.notas.push("esta tela é o limite do cartão, não uma conta: abra “Fatura do cartão” e envie o print com o valor e o vencimento");
    if (!(r.valor > 0)) r.notas.push("não achei o valor: digite"); if (!r.venc) r.notas.push("não achei o vencimento: escolha a data"); if (!r.pessoa) r.notas.push("não identifiquei de quem é: escolha"); if (r.categoria === "Outros" && !em) r.notas.push("confira o tipo");
    return r;
  }
  function textoDe(f) { return window.AGE_PAG && window.AGE_PAG.lerArquivo ? window.AGE_PAG.lerArquivo(f).then(function (r) { return r.texto || ""; }) : Promise.reject(new Error("O leitor de documentos não carregou. Atualize a página (Ctrl+F5).")); }
  // ---------- comprovante de PAGAMENTO (Pix/transferência de quem pagou uma conta da casa): dá baixa na conta em aberto ----------
  var RE_COMPROVANTE = /comprovante\s+de\s+(?:pagamento|transfer[eê]ncia|pix)/i;
  function lerComprovante(txt) {
    var t = String(txt || "").replace(/\r/g, "");
    if (!RE_COMPROVANTE.test(t) || !/\bpix\b|transfer[eê]ncia|pagamento/i.test(t)) return null;
    var ls = t.split("\n").map(function (x) { return x.trim(); }).filter(Boolean), r = { favorecido: "", pagador: "" };
    var px = window.AGE_PAG && window.AGE_PAG.lerPix ? window.AGE_PAG.lerPix(t) : {};
    var tot = /total\s*:?\s*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i.exec(t);
    r.valor = tot ? A.lerNumero(tot[1]) : Number(px.valor) || 0; r.data = px.data || ""; r.hora = px.hora || ""; r.id = px.id || "";
    for (var i = 0; i < ls.length - 1; i++) {
      if (!r.pagador && /^de$/i.test(ls[i])) r.pagador = ls[i + 1];
      if (!r.favorecido && /^para$/i.test(ls[i])) r.favorecido = ls[i + 1];
    }
    if (!r.favorecido) { var mf = /(?:favorecido|recebedor|benefici[aá]rio|destinat[aá]rio)\s*:?\s*\n?\s*([^\n]{3,80})/i.exec(t); if (mf) r.favorecido = mf[1].trim(); }
    r.firma = ehDaFirma(t);
    return r.valor > 0 ? r : null;
  }
  // o recebedor é uma empresa de conta (luz, água, gás, telefone...)? Serve para a Entrada de arquivos mandar o Pix para a casa e não para os Pagamentos da firma
  function ehPagamentoDeConta(txt) {
    var c = lerComprovante(txt); if (!c || c.firma) return false;
    var n = semAc(c.favorecido);
    return EMISSORES.some(function (e) { return e[1] !== "*telecom" ? e[0].test(n) : false; });
  }
  function baixaJanela(c, comps) {
    var j = A.janela('<div id="bx-st" class="peq">🔎 Procurando a conta em aberto...</div><div id="bx-corpo"></div>', { titulo: "✅ Comprovante de pagamento", larga: true, semRascunho: true });
    run(P.sb.from("contas_casa").select("id,nome,categoria,pessoa,valor,vencimento,pago_em,valor_pago,obs,parcela_n,parcela_total").order("vencimento", { ascending: false }).limit(2000)).then(function (r) {
      var todas = r.data || [];
      $("#bx-st", j.el).textContent = comps.length + " comprovante(s) lido(s). Confira e toque em Dar baixa: o app já escolheu a conta em aberto com o mesmo valor.";
      $("#bx-corpo", j.el).innerHTML = comps.map(function (cp, i) {
        var em = null, nf = semAc(cp.favorecido); EMISSORES.some(function (e) { if (e[0].test(nf)) { em = e; return true; } return false; });
        var chave = ""; if (!em) { (nf.match(/[a-z]{4,}/g) || []).some(function (w) { if (!/^(distribuicao|banco|ltda|comercio|servicos|brasil|pagamentos|instituicao|sociedade)$/.test(w)) { chave = w; return true; } return false; }); }
        var dup = cp.id ? todas.filter(function (x) { return String(x.obs || "").indexOf(cp.id) >= 0; })[0] : null;
        var cand = todas.filter(function (x) { return !x.pago_em; }).map(function (x) {
          var nx = semAc(x.nome), igualV = Math.abs((Number(x.valor) || 0) - cp.valor) < 0.01;
          var nomeOk = em ? (nx.indexOf(semAc(em[2]).split(" ")[0]) >= 0 || x.categoria === em[1]) : (chave && nx.indexOf(chave) >= 0);
          return { x: x, igualV: igualV, nomeOk: !!nomeOk, pt: (igualV ? 2 : 0) + (nomeOk ? 1 : 0) };
        }).filter(function (o) { return o.igualV || o.nomeOk; }).sort(function (a, b) { return b.pt - a.pt || String(a.x.vencimento).localeCompare(String(b.x.vencimento)); }).slice(0, 6);
        var melhor = cand.length && cand[0].pt >= 3 ? 0 : cand.length === 1 && cand[0].igualV ? 0 : -1;
        var quando = (cp.data ? dataBr(cp.data) : "") + (cp.hora ? " " + cp.hora : "");
        return '<div class="cartao bx" data-i="' + i + '"><div><b>💸 ' + din(cp.valor) + "</b> para <b>" + esc(cp.favorecido || "—") + "</b>" + (quando ? " em " + esc(quando) : "") + (cp.pagador ? ' <span class="mudo peq">(pago por ' + esc(cp.pagador) + ")</span>" : "") + '</div><div class="peq mudo">📄 ' + esc(cp.arquivo || "") + "</div>" +
          (cp.firma ? '<div class="peq" style="color:var(--perigo,#c0392b)">🏢 Aparece o CNPJ da <b>FIRMA</b>: tudo da firma fica na firma. Não dei baixa aqui; use 💰 Pagamentos.</div>' :
           dup ? '<div class="peq" style="color:var(--perigo,#c0392b)">⚠️ Este comprovante já foi lançado na conta <b>' + esc(dup.nome) + "</b>. Não lanço duas vezes.</div>" :
           '<div style="margin-top:6px">' + (cand.length ? cand.map(function (o, k) {
             return '<label class="marca-linha" style="font-weight:400;display:block"><input type="radio" name="bx' + i + '" value="' + esc(o.x.id) + '"' + (k === melhor ? " checked" : "") + "> <b>" + esc(o.x.nome) + "</b>" + (o.x.parcela_total ? " (" + o.x.parcela_n + "/" + o.x.parcela_total + ")" : "") + " — " + esc(PESSOAS[o.x.pessoa || "eu"] || "") + " — vence " + esc(dataBr(o.x.vencimento)) + " — " + din(o.x.valor) + ' <span class="selo ' + (o.igualV ? "bom" : "atencao") + '">' + (o.igualV ? "mesmo valor" : "valor diferente") + "</span></label>";
           }).join("") : '<div class="peq mudo">Não achei conta em aberto com esse valor/nome.</div>') +
           '<label class="marca-linha" style="font-weight:400;display:block"><input type="radio" name="bx' + i + '" value="" ' + (melhor < 0 ? "checked" : "") + '> ➕ Nenhuma dessas: lançar como conta <b>já paga</b></label>' +
           '<div class="linha bx-nova" style="gap:8px;flex-wrap:wrap;margin:4px 0 0 22px"><label style="flex:2;min-width:180px">Conta<input class="bx-nome" maxlength="120" value="' + esc(((em ? em[2] + (/^(luz|água|agua)$/i.test(em[2]) ? " (" + (nf.match(/[a-z]{4,}/) || [""])[0].replace(/^./, function (m) { return m.toUpperCase(); }) + ")" : "") : cp.favorecido) || "Conta").slice(0, 120)) + '"></label><label style="width:170px">De quem é<select class="bx-pes"><option value="">— escolha —</option>' + PES_SEL.map(function (k) { return '<option value="' + k + '">' + esc(k === "casa" ? "🏡 Contas comuns" : PESSOAS[k]) + "</option>"; }).join("") + "</select></label></div>" +
           '<div class="linha" style="gap:8px;flex-wrap:wrap;margin-top:6px"><label style="width:170px">Pago em<input type="date" class="bx-d" value="' + esc(cp.data || hoje()) + '"></label><label style="width:170px">Valor pago (R$)<input class="bx-v" inputmode="decimal" value="' + f2(cp.valor) + '"></label></div>' +
           '<div class="acoes"><button class="prim bx-ok">✔ Dar baixa</button></div><div class="peq mudo">Confira antes de salvar. Se o valor pago for menor que o da conta, ela fica marcada como paga com o valor do comprovante.</div>') + "</div>";
      }).join("") + '<div class="acoes"><button id="bx-x">Fechar</button></div>';
      $("#bx-x", j.el).onclick = function () { j.fechar(); };
      $$(".bx", j.el).forEach(function (el) {
        var cp = comps[Number(el.dataset.i)], ok = $(".bx-ok", el); if (!ok) return;
        var trocar = function () { var v = (el.querySelector("input[type=radio]:checked") || {}).value; var nv = $(".bx-nova", el); if (nv) nv.style.display = v ? "none" : ""; };
        $$("input[type=radio]", el).forEach(function (rd) { rd.onchange = trocar; }); trocar();
        ok.onclick = function () {
          var sel = (el.querySelector("input[type=radio]:checked") || {}).value || "", d = $(".bx-d", el).value, v = num($(".bx-v", el).value);
          if (!d || !(v > 0)) { A.avisar("Informe a data e o valor pagos.", "erro"); return; }
          var nota = "Pix" + (cp.id ? " " + cp.id : "") + " em " + dataBr(d) + (cp.hora ? " " + cp.hora : "");
          ok.disabled = true;
          var feito;
          if (sel) {
            var x = todas.filter(function (y) { return y.id === sel; })[0];
            feito = run(P.sb.from("contas_casa").update({ pago_em: d, valor_pago: v, obs: ((x && x.obs ? x.obs + " · " : "") + nota).slice(0, 500) }).eq("id", sel));
          } else {
            var nome = $(".bx-nome", el).value.trim(), pes = $(".bx-pes", el).value;
            if (!nome || !pes) { ok.disabled = false; A.avisar("Para lançar como conta já paga, informe o nome e de quem é.", "erro"); return; }
            var em2 = null, nf2 = semAc(cp.favorecido); EMISSORES.some(function (e) { if (e[0].test(nf2)) { em2 = e; return true; } return false; });
            feito = run(P.sb.from("contas_casa").insert({ nome: nome, categoria: em2 && em2[1] !== "*telecom" ? em2[1] : "Outros", pessoa: pes, valor: v, vencimento: d, pago_em: d, valor_pago: v, avisar_dias: 3, obs: nota }));
          }
          feito.then(function () { j.fechar(); mes = d.slice(0, 7); if (cAtual && document.body.contains(cAtual)) ver(cAtual, P); A.avisar("✔ Pagamento registrado: " + din(v), "ok"); }).catch(function (e) { ok.disabled = false; erro(e); });
        };
      });
    }).catch(function (e) { $("#bx-st", j.el).innerHTML = '<span style="color:var(--perigo,#c0392b)">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</span>"; });
  }
  function lerContas(c, fsIni) {
    var inp = fsIni ? null : document.createElement("input");
    if (inp) { inp.type = "file"; inp.multiple = true; inp.accept = "application/pdf,.pdf,image/*"; inp.style.display = "none"; document.body.appendChild(inp); }
    function processar(fs) {
      if (!fs.length) return;
      var j = A.janela('<div id="lc-st" class="peq">🔎 Lendo as contas...</div><div id="lc-corpo"></div>', { titulo: "📷 Ler contas", larga: true, semRascunho: true }), itens = [], comps = [], soComp = false;
      fs.reduce(function (pr, f, i) {
        return pr.then(function () { $("#lc-st", j.el).textContent = "🔎 Lendo " + f.name + " (" + (i + 1) + " de " + fs.length + ")... foto pode levar até 1 minuto"; return textoDe(f); })
          .then(function (t) { var cpv = lerComprovante(t); if (cpv) { cpv.arquivo = f.name; comps.push(cpv); return; } var r = lerConta(t, f.name); r.arquivo = f.name; r.mercado = acharMercado(t); r.parcelados = acharParcelados(t); r.firma = ehDaFirma(t); itens.push(r); }).catch(function (e) { itens.push({ arquivo: f.name, nome: f.name.replace(/\.[a-z0-9]+$/i, ""), valor: 0, venc: "", categoria: "Outros", pessoa: "", notas: ["não consegui ler (" + (e && e.message ? e.message : e) + "): preencha à mão"] }); });
      }, Promise.resolve()).then(function () {
        if (comps.length) baixaJanela(c, comps);   // comprovante de pagamento: dá baixa na conta em aberto
        if (comps.length && !itens.length) { soComp = true; j.fechar(); return []; }
        var vs = itens.map(function (x) { return x.venc; }).filter(Boolean).sort();
        return vs.length ? run(P.sb.from("contas_casa").select("nome,vencimento,valor").gte("vencimento", vs[0]).lte("vencimento", vs[vs.length - 1]).limit(2000)).then(function (r) { return r.data || []; }).catch(function () { return []; }) : [];
      }).then(function (ex) {
        if (soComp) return;
        itens.forEach(function (x) { x.dup = !!x.venc && ex.some(function (y) { return y.vencimento === x.venc && Math.abs((Number(y.valor) || 0) - x.valor) < 0.01 && (semAc(y.nome).indexOf(semAc(x.nome).split(" ")[0]) >= 0 || semAc(x.nome).indexOf(semAc(y.nome).split(" ")[0]) >= 0); }); });
        $("#lc-st", j.el).textContent = itens.length + " conta(s) lida(s). Confira e toque em Lançar: o app já preencheu o valor, o vencimento, o tipo e de quem é.";
        $("#lc-corpo", j.el).innerHTML = itens.map(function (x, i) {
          return '<div class="cartao lc" data-i="' + i + '"><div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><label class="marca-linha" style="min-width:60px"><input type="checkbox" class="lc-on"' + (x.dup || x.firma ? " disabled" : " checked") + "> Lançar</label>" +
            '<label style="flex:2;min-width:180px">Conta<input class="lc-nome" maxlength="120"></label><label style="width:170px">De quem é<select class="lc-pes"><option value="">— escolha —</option>' + PES_SEL.map(function (k) { return '<option value="' + k + '">' + esc(k === "casa" ? "🏡 Contas comuns (dividida entre os dois)" : PESSOAS[k]) + "</option>"; }).join("") + '</select></label><label style="width:150px">Tipo<input class="lc-cat" list="cc-cats" maxlength="40" autocomplete="off"></label>' +
            '<label style="width:130px">Valor (R$)<input class="lc-valor" inputmode="decimal"></label><label style="width:160px">Vencimento<input class="lc-venc" type="date"></label><label class="marca-linha" style="min-width:150px"><input type="checkbox" class="lc-fixa"> Conta fixa (todo mês)</label></div>' +
            '<div class="peq mudo" style="margin-top:4px">📄 ' + esc(x.arquivo) + (x.de ? " · lido de: " + esc(x.de) : "") + "</div>" + (x.firma ? '<div class="peq" style="color:var(--perigo,#c0392b)">🏢 Parece conta da <b>FIRMA</b> (aparece o CNPJ da empresa). Tudo da firma fica na firma: não lancei aqui. Lance em Compras, Impostos e dívidas ou Boletos.</div>' : "") + (x.dup ? '<div class="peq" style="color:var(--atencao,#b7791f)">🚫 já lançada (mesma conta, valor e vencimento): não será lançada de novo</div>' : "") + (x.notas.length ? '<div class="peq" style="color:var(--atencao,#b7791f)">⚠ ' + x.notas.map(esc).join(" · ") + "</div>" : "") +
            (x.parcelados && x.parcelados.length ? '<details class="cartao" style="margin-top:6px" open><summary><b>💳 ' + x.parcelados.length + " compra(s) parcelada(s) no cartão — faltam " + x.parcelados.reduce(function (t, m) { return t + m.falta; }, 0) + ' parcela(s)</b></summary><div class="peq mudo">Marcadas, criam as parcelas que faltam (uma por mês, a partir do mês seguinte ao desta fatura), em “Minhas”/da pessoa escolhida. A parcela deste mês já está no total da fatura.</div>' + x.parcelados.map(function (m, k) { return '<label class="marca-linha peq" style="display:block"><input type="checkbox" class="lc-par" data-k="' + k + '"' + (m.falta ? " checked" : " disabled") + "> " + esc(m.nome) + " — parcela <b>" + m.n + "/" + m.total + "</b> de <b>" + din(m.valor) + "</b>" + (m.falta ? " — faltam " + m.falta : " — última") + "</label>"; }).join("") + "</details>" : "") +
            (x.mercado && x.mercado.length ? '<details class="cartao" style="margin-top:6px" open><summary><b>🛒 ' + x.mercado.length + " compra(s) de supermercado nesta fatura — " + din(soma(x.mercado, "valor")) + '</b> <span class="peq mudo">(só informativo)</span></summary><div class="peq mudo">Guardo só na lista 🛒 Supermercado. O valor da fatura acima <b>não muda</b>. Desmarque o que não for supermercado.</div>' + x.mercado.map(function (m, k) { return '<label class="marca-linha peq" style="display:block"><input type="checkbox" class="lc-mer" data-k="' + k + '" checked> ' + esc(dataBr(m.data)) + " — " + esc(m.loja) + " — <b>" + din(m.valor) + "</b></label>"; }).join("") + "</details>" : "") + "</div>";
        }).join("") + '<div class="acoes"><button class="prim" id="lc-ok">✔ Lançar as contas marcadas</button><button id="lc-x">Cancelar</button></div>';
        $$(".lc", j.el).forEach(function (el) { var x = itens[Number(el.dataset.i)]; $(".lc-nome", el).value = x.nome; $(".lc-pes", el).value = x.pessoa; $(".lc-cat", el).value = x.categoria; $(".lc-valor", el).value = x.valor ? f2(x.valor) : ""; $(".lc-venc", el).value = x.venc; });
        $("#lc-x", j.el).onclick = function () { j.fechar(); };
        $("#lc-ok", j.el).onclick = function () {
          var feitas = [], falta = 0, mer = [], par = [];
          $$(".lc", j.el).forEach(function (el) {
            if (!$(".lc-on", el).checked) return;
            var nome = $(".lc-nome", el).value.trim(), venc = $(".lc-venc", el).value, valor = num($(".lc-valor", el).value), pes = $(".lc-pes", el).value;
            if (!nome || !venc || !(valor > 0) || !pes) { falta++; return; }
            var parSel = []; $$(".lc-par", el).forEach(function (cb) { if (cb.checked) parSel.push(itens[Number(el.dataset.i)].parcelados[Number(cb.dataset.k)]); });
            if (parSel.length) par.push({ lista: parSel, venc: venc, pessoa: pes, cartao: nome.slice(0, 40) });
            var cartaoNome = nome; $$(".lc-mer", el).forEach(function (cb) { if (cb.checked) mer.push(Object.assign({}, itens[Number(el.dataset.i)].mercado[Number(cb.dataset.k)], { cartao: cartaoNome.slice(0, 40) })); });
            var xi = itens[Number(el.dataset.i)], base0 = { nome: nome, categoria: $(".lc-cat", el).value, pessoa: pes, valor: valor, avisar_dias: 3, obs: xi.obs || null };
            if (pes === "casa" && xi.titular) base0.titular_nome = xi.titular;   // conta comum no nome de outra pessoa
            feitas.push({ base: base0, venc: venc, rep: $(".lc-fixa", el).checked ? "mensal" : "unica" });
          });
          if (falta) { A.avisar(falta + " conta(s) marcada(s) sem nome, valor, vencimento ou pessoa. Complete ou desmarque.", "erro"); return; }
          if (!feitas.length) { A.avisar("Marque pelo menos uma conta.", "erro"); return; }
          var puladas = [], vistas = {}, npar = 0;
          feitas.reduce(function (pr, o) { return pr.then(function () {
            var k = o.venc + "|" + o.base.valor + "|" + semAc(o.base.nome).split(" ")[0];
            if (vistas[k]) { puladas.push(o.base.nome); o.pular = true; return null; } vistas[k] = 1;
            return repetida(o.base.nome, datasDe(o.venc, o.rep, 0), o.base.valor).then(function (d) { if (d) { puladas.push(o.base.nome); o.pular = true; return null; } return gravarNovas(o.base, o.venc, o.rep, 0).catch(function (e) { if (o.base.titular_nome && /titular_nome|column/i.test(String((e && (e.message || e.details)) || e))) { delete o.base.titular_nome; return gravarNovas(o.base, o.venc, o.rep, 0); } throw e; }); });
          }); }, Promise.resolve()).then(function () { feitas = feitas.filter(function (o) { return !o.pular; }); if (puladas.length) A.avisar(puladas.length + " conta(s) já lançada(s) não foram lançadas de novo: " + puladas.join(", "), "erro"); if (!feitas.length) { j.fechar(); ver(c, P); throw null; } return par.reduce(function (pr, g) { return pr.then(function () { return gravarParcelados(g.lista, g.venc, g.pessoa, g.cartao).then(function (n) { npar += n; }); }); }, Promise.resolve()).then(function () { return mer.length ? gravarMercado(mer) : 0; }); }).then(function () {
            // ensina o app: o nome do titular que apareceu fica como regra? (só se ainda não há nenhuma regra para a pessoa)
            j.fechar(); mes = feitas.map(function (o) { return o.venc; }).sort()[0].slice(0, 7); ver(c, P); A.avisar(feitas.length + " conta(s) lançada(s)" + (npar ? " e " + npar + " parcela(s) futura(s) de compras no cartão" : "") + (mer.length ? " e " + mer.length + " compra(s) de supermercado guardadas (só informativo)" : ""), "ok");
          }).catch(function (e) { if (e) erro(e); });
        };
      }).catch(function (e) { $("#lc-st", j.el).innerHTML = '<span style="color:var(--perigo,#c0392b)">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</span>"; });
    }
    if (fsIni) processar(fsIni); else { inp.onchange = function () { var fs = Array.prototype.slice.call(inp.files || []); inp.remove(); processar(fs); }; inp.click(); }
  }
  // quem é quem: palavras que aparecem nas contas de cada pessoa
  function regrasModal(c) {
    var j = A.janela('<p class="mudo peq" style="margin-top:0">Diga como cada pessoa aparece nas contas. Ao <b>ler uma conta</b> ou <b>digitar o nome</b>, o app procura essas palavras e já escolhe <b>de quem é</b>. Pode ser o nome, parte do nome, o CPF ou o número da instalação.</p><div id="rg-lista"></div>' +
      '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:8px"><label style="flex:2;min-width:200px">Palavra que aparece na conta<input id="rg-pal" maxlength="80" placeholder="Ex.: Elaine, ou o CPF"></label><label style="width:190px">É de<select id="rg-pes">' + PES_SEL.map(function (k) { return '<option value="' + k + '">' + esc(k === "casa" ? "🏡 Contas comuns (dividida entre os dois)" : PESSOAS[k]) + "</option>"; }).join("") + '</select></label><button class="prim" id="rg-add">➕ Adicionar</button></div>' +
      (regrasNuvem ? "" : '<p class="peq mudo">Estas regras ficam só neste computador. Para valer em todos, rode o <b>contas-casa-regras.sql</b> no Supabase.</p>') + '<div class="acoes"><button id="rg-x">Fechar</button></div>', { titulo: "⚙ Quem é de quem", semRascunho: true });
    function lista() {
      $("#rg-lista", j.el).innerHTML = regras.length ? regras.map(function (r, i) { return '<div class="linha" style="gap:8px;margin-top:4px;align-items:center"><span style="flex:1">“' + esc(r.palavra) + "” → <b>" + esc(PESSOAS[r.pessoa] || r.pessoa) + '</b></span><button class="peq perigo" data-rg="' + i + '">Tirar</button></div>'; }).join("") : '<p class="peq mudo">Nenhuma regra ainda. Exemplo: “Elaine” → Elaine; seu nome ou CPF → Minhas.</p>';
      $$("[data-rg]", j.el).forEach(function (b) { b.onclick = function () { apagarRegra(regras[Number(b.dataset.rg)]).then(lista).catch(erro); }; });
    }
    lista();
    $("#rg-add", j.el).onclick = function () { salvarRegra($("#rg-pal", j.el).value, $("#rg-pes", j.el).value).then(function () { $("#rg-pal", j.el).value = ""; lista(); }).catch(erro); };
    $("#rg-x", j.el).onclick = function () { j.fechar(); };
  }
  // grava uma conta nova (única, fixa mensal/anual ou parcelada)
  function gravarNovas(base, venc, rep, np) {
    var p = venc.split("-").map(Number);
    if (rep === "mensal" || rep === "anual") {
      return run(P.sb.from("contas_casa_modelos").insert({ nome: base.nome, categoria: base.categoria, pessoa: base.pessoa, valor: base.valor, dia: p[2], mes: rep === "anual" ? p[1] : null, recorrencia: rep, avisar_dias: base.avisar_dias, ativo: true, obs: base.obs }).select()).then(function (r) {
        var md = (r.data || [])[0], lote = [];
        if (rep === "mensal") for (var n = 0; n <= MESES_FUTURO; n++) { var am = somaMeses(p[0], p[1], n); lote.push(Object.assign({ modelo_id: md.id, vencimento: dataDoMes(am[0], am[1], p[2]) }, base)); }
        else for (var k = 0; k <= ANOS_FUTURO; k++) lote.push(Object.assign({ modelo_id: md.id, vencimento: dataDoMes(p[0] + k, p[1], p[2]) }, base));
        return run(P.sb.from("contas_casa").insert(lote));
      });
    }
    if (rep === "parcelas") {
      var lote2 = []; for (var q = 0; q < np; q++) { var a2 = somaMeses(p[0], p[1], q); lote2.push(Object.assign({ vencimento: dataDoMes(a2[0], a2[1], p[2]), parcela_n: q + 1, parcela_total: np }, base)); }
      return run(P.sb.from("contas_casa").insert(lote2));
    }
    return run(P.sb.from("contas_casa").insert(Object.assign({ vencimento: venc }, base)));
  }

  // ---------- tela ----------
  function ver(c, ctx) {
    P = ctx; if (!mes) mes = hoje().slice(0, 7);
    c.innerHTML = '<div class="cab-secao"><h2>🏠 Contas de casa</h2></div><div class="cartao vazio">Carregando...</div>';
    cAtual = c;
    carregar(function () { if (semTab) { desenhar(c); return; } completar(function () { desenhar(c); if (pend) { var q = pend; pend = null; lerContas(c, q); } if (pendAc) { var qa = pendAc; pendAc = null; acordoCasa(c, qa); } }); });
  }
  function recarregar(c) { carregar(function () { desenhar(c); }); }
  // quando vence / quando venceu / dias de atraso
  function situacao(x) {
    if (x.pago_em) return { k: "paga", txt: "✔ paga em " + dataBr(x.pago_em), cor: "#1b7f3b" };
    var d = dias(hoje(), x.vencimento), vb = dataBr(x.vencimento);
    if (d < 0) return { k: "atraso", txt: "⚠ venceu em " + vb + " — " + (-d) + " dia" + (d === -1 ? "" : "s") + " de atraso", cor: "#c0392b" };
    if (d === 0) return { k: "hoje", txt: "🔴 vence HOJE (" + vb + ")", cor: "#c0392b" };
    if (d <= (Number(x.avisar_dias) || 3)) return { k: "breve", txt: "⏰ vence em " + vb + " (" + (d === 1 ? "amanhã" : "em " + d + " dias") + ")", cor: "#c58a00" };
    return { k: "ok", txt: "vence em " + vb + " (em " + d + " dias)", cor: "#5b6472" };
  }
  // "dia 13 (sex, 13/12/2026)": o dia do mês em destaque e o dia da semana
  function diaVenc(iso) {
    var d = new Date(iso + "T12:00:00"), sem = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][d.getDay()];
    return "dia " + Number(String(iso).slice(8, 10)) + " (" + sem + ", " + dataBr(iso) + ")";
  }
  // calendário do mês: as faturas agrupadas pelo dia de vencimento (do 1º ao último dia)
  function htmlCalendario(L) {
    if (!L.length) return "";
    var por = {}; L.forEach(function (x) { (por[x.vencimento] = por[x.vencimento] || []).push(x); });
    return '<details class="cartao" open><summary><b>📅 Dias de vencimento do mês</b> <span class="peq mudo">· ' + L.length + " conta(s)</span></summary>" + Object.keys(por).sort().map(function (v) {
      var s0 = por[v][0], hojeV = v === hoje(), atr = v < hoje() && por[v].some(function (x) { return !x.pago_em; });
      return '<div class="linha" style="gap:8px;margin-top:6px;align-items:flex-start"><div style="min-width:84px"><b style="font-size:1.15em;' + (atr || hojeV ? "color:#c0392b" : "") + '">dia ' + Number(v.slice(8, 10)) + '</b><div class="peq mudo">' + esc(diaVenc(v).replace(/^dia \d+ \(/, "").replace(/\)$/, "")) + "</div></div><div style=\"flex:1\">" +
        por[v].map(function (x) { return '<div class="peq">' + (x.pago_em ? "✔ " : "") + esc(x.nome) + (x.parcela_total ? " (" + x.parcela_n + "/" + x.parcela_total + ")" : "") + " — <b>" + din(x.valor) + '</b> · <b style="color:' + (COR_PES[x.pessoa || "eu"] || "#555") + '">' + esc(PESSOAS[x.pessoa || "eu"]) + "</b>" + (x.pago_em ? "" : ' <span style="color:' + situacao(x).cor + '">' + esc(situacao(x).txt) + "</span>") + "</div>"; }).join("") + "</div></div>";
    }).join("") + "</details>";
  }
  function cartao(x) {
    var s = situacao(x), p = x.parcela_total ? " (" + x.parcela_n + "/" + x.parcela_total + ")" : "";
    var cp = COR_PES[x.pessoa || "eu"] || "#555";
    return '<div class="cartao" style="border-left:8px solid ' + cp + ';background:' + (FUNDO_PES[x.pessoa || "eu"] || "") + '"><div class="linha" style="gap:8px;flex-wrap:wrap"><div style="flex:1;min-width:200px"><span class="peq" style="background:' + cp + ';color:#fff;border-radius:10px;padding:1px 8px;font-weight:700">' + (ICO_PES[x.pessoa || "eu"] || "") + " " + esc(PESSOAS[x.pessoa || "eu"]) + "</span> <b>" + esc(x.nome) + esc(p) + "</b>" + (x.modelo_id ? ' <span class="peq mudo">· conta fixa</span>' : "") +
      '<br><span class="peq mudo">' + esc(x.categoria || "Outros") + " · <b>📅 vence " + esc(diaVenc(x.vencimento)) + '</b></span><br><span class="peq" style="color:' + s.cor + '"><b>' + esc(s.txt) + "</b></span>" + (x.obs ? '<br><span class="peq mudo">' + esc(x.obs) + "</span>" : "") + "</div>" +
      '<div style="text-align:right"><b>' + din(x.pago_em && x.valor_pago !== null && x.valor_pago !== undefined ? x.valor_pago : x.valor) + "</b></div></div>" +
      (x.comum ? '<div class="peq mudo" style="margin-top:4px">🏡 Parte de uma <b>conta comum</b> (total ' + din(x.comum_total) + "): entrou aqui sozinha. Para pagar, editar ou apagar, use a seção <b>🏡 Contas comuns</b> (mais acima, nesta tela).</div>" +
        '<div class="acoes"><button class="peq" data-comum="1">🏡 Ir para Contas comuns</button></div></div>' : "") + (x.comum ? "" :
      '<div class="acoes">' + (x.pago_em ? '<button class="peq" data-des="' + esc(x.id) + '">↩ Desfazer pagamento</button>' : '<button class="peq prim" data-pg="' + esc(x.id) + '">✔ Paguei</button>') + '<button class="peq" data-ed="' + esc(x.id) + '">Editar</button><button class="peq perigo" data-ap="' + esc(x.id) + '">Apagar</button></div></div>');
  }
  function dePessoa(x) { return !pesFiltro || (x.pessoa || "eu") === pesFiltro; }
  // soma por pessoa do mês (sempre de todas as pessoas, independente da aba escolhida)
  function tabelaPessoas() {
    var linhas = PES_ORDEM.map(function (k) {
      var l = contas.filter(function (x) { return (x.pessoa || "eu") === k; }), at2 = atrasadas.filter(function (x) { return (x.pessoa || "eu") === k; });
      return { k: k, nome: PESSOAS[k], n: l.length, tot: soma(l, "valor"), pago: soma(l.filter(function (x) { return x.pago_em; }), "pago"), aPagar: soma(l.filter(function (x) { return !x.pago_em; }), "valor"), atr: soma(at2, "valor") };
    });
    if (linhas.every(function (l) { return !l.n && !l.atr; })) return "";
    var T = linhas.reduce(function (t, l) { return { tot: t.tot + l.tot, pago: t.pago + l.pago, aPagar: t.aPagar + l.aPagar, atr: t.atr + l.atr }; }, { tot: 0, pago: 0, aPagar: 0, atr: 0 });
    return '<div class="cartao"><b>Por pessoa — ' + esc(mesBr(mes)) + '</b><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin-top:4px"><thead><tr>' + ["", "Total do mês", "Já pago", "A pagar", "Atrasadas"].map(function (h, i) { return '<th class="peq mudo" style="text-align:' + (i ? "right" : "left") + ';padding:3px 6px">' + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      linhas.map(function (l) { return '<tr style="background:' + FUNDO_PES[l.k] + '">' + ['<b style="color:' + COR_PES[l.k] + '">' + ICO_PES[l.k] + " " + esc(l.nome) + "</b>", din(l.tot), din(l.pago), din(l.aPagar), din(l.atr)].map(function (v, i) { return '<td style="text-align:' + (i ? "right" : "left") + ';padding:3px 6px;border-top:1px solid var(--borda,#e3e3e3)">' + v + "</td>"; }).join("") + "</tr>"; }).join("") +
      "<tr>" + ["<b>Tudo</b>", din(T.tot), din(T.pago), din(T.aPagar), din(T.atr)].map(function (v, i) { return '<td style="text-align:' + (i ? "right" : "left") + ';padding:3px 6px;border-top:2px solid var(--borda,#999)"><b>' + v + "</b></td>"; }).join("") + "</tr></tbody></table></div>" +
      '<p class="peq mudo" style="margin:4px 0 0">“Atrasadas” são as de todos os meses que ainda não foram pagas.</p><div class="acoes"><button class="peq" id="cc-res-cp">📋 Copiar resumo por pessoa</button><button class="peq" id="cc-res-sh">📤 Compartilhar</button></div></div>';
  }
  // texto pronto: por pessoa, o que falta pagar no mês (com dia, valor e situação) + atrasadas de meses anteriores
  function resumoMes() {
    var emo = { eu: "👤", elaine: "👩", casa: "🏠" }, linhas = ["🏠 Contas de " + mesBr(mes)], tudo = 0;
    PES_ORDEM.forEach(function (k) {
      var l = contas.filter(function (x) { return (x.pessoa || "eu") === k; }), ab = l.filter(function (x) { return !x.pago_em; }), at2 = atrasadas.filter(function (x) { return (x.pessoa || "eu") === k && String(x.vencimento).slice(0, 7) !== mes; });
      if (!l.length && !at2.length) return;
      var ap = soma(ab, "valor"), ta = soma(at2, "valor"); tudo += ap + ta;
      linhas.push("", emo[k] + " " + PESSOAS[k] + " — a pagar " + din(ap + ta) + " (total do mês " + din(soma(l, "valor")) + ", já pago " + din(soma(l.filter(function (x) { return x.pago_em; }), "pago")) + ")");
      at2.concat(ab).sort(function (a, b) { return a.vencimento < b.vencimento ? -1 : 1; }).forEach(function (x) { linhas.push("• dia " + dataBr(x.vencimento).slice(0, 5) + " " + x.nome + (x.parcela_total ? " (" + x.parcela_n + "/" + x.parcela_total + ")" : "") + " — " + din(x.valor) + " — " + situacao(x).txt.replace(/^[^\wÀ-ú]+/, "")); });
    });
    if (linhas.length === 1) return "";
    linhas.push("", "Total a pagar: " + din(r2(tudo)));
    return linhas.join("\n");
  }
  function soma(l, k) { return r2(l.reduce(function (s0, x) { return s0 + (k === "pago" ? (Number(x.valor_pago) || Number(x.valor) || 0) : (Number(x.valor) || 0)); }, 0)); }
  // 📊 balanço dos 12 meses do ano: o que será pago, o que já foi pago, o que falta e o total de cada pessoa
  function balanco(c) {
    var el = $("#cc-bal-corpo", c); if (!el) return;
    var ano = anoBal || Number(mes.slice(0, 4)); anoBal = ano;
    el.innerHTML = '<p class="peq mudo">Carregando...</p>';
    run(P.sb.from("contas_casa").select("*").gte("vencimento", ano + "-01-01").lte("vencimento", ano + "-12-31").limit(5000)).then(function (r) {
      var L = expandir(r.data), h = hoje(), meses = [];
      for (var m = 1; m <= 12; m++) {
        var pre = ano + "-" + ("0" + m).slice(-2), l = L.filter(function (x) { return String(x.vencimento).slice(0, 7) === pre; }), np = l.filter(function (x) { return !x.pago_em; });
        meses.push({ pre: pre, n: l.length, tot: soma(l, "valor"), pago: soma(l.filter(function (x) { return x.pago_em; }), "pago"), aPagar: soma(np, "valor"), atr: soma(np.filter(function (x) { return x.vencimento < h; }), "valor"), pes: PES_ORDEM.map(function (k) { return soma(l.filter(function (x) { return (x.pessoa || "eu") === k; }), "valor"); }), ap: PES_ORDEM.map(function (k) { return soma(np.filter(function (x) { return (x.pessoa || "eu") === k; }), "valor"); }) });
      }
      var T = meses.reduce(function (t, o) { return { n: t.n + o.n, tot: t.tot + o.tot, pago: t.pago + o.pago, aPagar: t.aPagar + o.aPagar, atr: t.atr + o.atr, pes: t.pes.map(function (v, i) { return v + o.pes[i]; }), ap: t.ap.map(function (v, i) { return v + o.ap[i]; }) }; }, { n: 0, tot: 0, pago: 0, aPagar: 0, atr: 0, pes: [0, 0, 0], ap: [0, 0, 0] });
      var cab = ["Mês", "Contas", "Total", "Já pago", "A pagar", "Atrasadas"].concat(PES_ORDEM.map(function (k) { return PESSOAS[k]; }), PES_ORDEM.map(function (k) { return "A pagar: " + PESSOAS[k]; }));
      function linhaH(nome, o, forte) { var cel = [nome, o.n, din(o.tot), din(o.pago), din(o.aPagar), din(o.atr)].concat(o.pes.map(din), o.ap.map(din)); return "<tr>" + cel.map(function (v, i) { return '<td style="text-align:' + (i ? "right" : "left") + ";padding:3px 6px;border-top:" + (forte ? "2px solid var(--borda,#999)" : "1px solid var(--borda,#e3e3e3)") + '">' + (forte ? "<b>" + v + "</b>" : v) + "</td>"; }).join("") + "</tr>"; }
      el.innerHTML = '<div class="linha" style="gap:8px;align-items:flex-end;margin-top:6px"><label style="width:120px">Ano<input type="number" id="bl-ano" min="2000" max="2100" value="' + ano + '"></label><button class="peq" id="bl-csv">⬇ Planilha (CSV)</button></div>' +
        '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin-top:6px"><thead><tr>' + cab.map(function (t, i) { return '<th class="peq mudo" style="text-align:' + (i ? "right" : "left") + ';padding:3px 6px">' + esc(t) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        meses.map(function (o) { return linhaH(esc(mesBr(o.pre).replace(/ de \d+$/, "")), o, false); }).join("") + linhaH("Ano " + ano, T, true) + "</tbody></table></div>" +
        '<p class="peq mudo" style="margin:4px 0 0">Total = o que está lançado no mês. Já pago = valor realmente pago. A pagar = ainda não pago (inclui as atrasadas). As colunas por pessoa somam o total; “A pagar” por pessoa é o que ainda falta pagar de cada um em cada mês.</p>';
      $("#bl-ano", el).onchange = function () { var a = parseInt(this.value, 10); if (a > 1999) { anoBal = a; balanco(c); } };
      $("#bl-csv", el).onclick = function () {
        var linhasCsv = [cab.join(";")].concat(meses.map(function (o) { return [o.pre, o.n, f2(o.tot), f2(o.pago), f2(o.aPagar), f2(o.atr)].concat(o.pes.map(f2), o.ap.map(f2)).join(";"); }), [["Ano " + ano, T.n, f2(T.tot), f2(T.pago), f2(T.aPagar), f2(T.atr)].concat(T.pes.map(f2), T.ap.map(f2)).join(";")]);
        var blob = new Blob(["\ufeff" + linhasCsv.join("\n")], { type: "text/csv;charset=utf-8" });
        if (P.baixar) P.baixar(blob, "balanco-contas-" + ano + ".csv"); else { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "balanco-contas-" + ano + ".csv"; document.body.appendChild(a); a.click(); a.remove(); }
      };
    }).catch(function (e) { el.innerHTML = '<p class="peq" style="color:var(--perigo,#c0392b)">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</p>"; });
  }
  // tipos de conta: os padrão + qualquer um que você já tenha escrito
  function catsTodas() {
    var k = CATEG.slice(); contas.concat(atrasadas, recentes, modelos).forEach(function (x) { var t = String(x.categoria || "").trim(); if (t && k.indexOf(t) < 0) k.push(t); });
    return k;
  }
  // parcelamentos em andamento (prestação do carro, escola, cartão parcelado...): parcelas que faltam e quanto resta pagar
  function parcelados() {
    var g = {};
    parcelas.forEach(function (x) {
      var k = x.nome + "|" + (x.pessoa || "eu") + "|" + x.parcela_total;
      var o = g[k] = g[k] || { nome: x.nome, pessoa: x.pessoa || "eu", total: x.parcela_total, faltam: 0, resta: 0, prox: "", valor: 0 };
      o.faltam++; o.resta += Number(x.valor) || 0; if (!o.prox || x.vencimento < o.prox) { o.prox = x.vencimento; o.valor = Number(x.valor) || 0; }
    });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return a.prox < b.prox ? -1 : 1; });
  }
  function htmlParcelados() {
    var ps = parcelados().filter(function (o) { return pesFiltro === "" || o.pessoa === pesFiltro; });
    if (!ps.length) return "";
    return '<details class="cartao" open><summary><b>🧾 Prestações em andamento (' + ps.length + ")</b> <span class=\"peq mudo\">· falta pagar " + din(ps.reduce(function (t, o) { return t + o.resta; }, 0)) + "</span></summary>" +
      ps.map(function (o) { return '<div class="peq" style="margin-top:6px"><b>' + esc(o.nome) + "</b> (" + esc(PESSOAS[o.pessoa]) + ") — faltam <b>" + o.faltam + " de " + o.total + "</b> parcela(s) de " + din(o.valor) + " · restam <b>" + din(r2(o.resta)) + "</b> · próxima em " + esc(dataBr(o.prox)) + "</div>"; }).join("") + "</details>";
  }
  function desenhar(c) {
    var cm = contas.filter(dePessoa), at = atrasadas.filter(dePessoa);
    var L = cm.filter(function (x) { return !catFiltro || (x.categoria || "Outros") === catFiltro; });
    var total = r2(cm.reduce(function (s, x) { return s + (Number(x.valor) || 0); }, 0)), pago = r2(cm.filter(function (x) { return x.pago_em; }).reduce(function (s, x) { return s + (Number(x.valor_pago) || Number(x.valor) || 0); }, 0));
    var aPagar = r2(cm.filter(function (x) { return !x.pago_em; }).reduce(function (s, x) { return s + (Number(x.valor) || 0); }, 0)), atrasT = r2(at.reduce(function (s, x) { return s + (Number(x.valor) || 0); }, 0));
    var porCat = {}; cm.forEach(function (x) { var k = x.categoria || "Outros"; porCat[k] = (porCat[k] || 0) + (Number(x.valor) || 0); });
    function kpi(t, v, cor) { return '<div style="min-width:130px"><div class="peq mudo">' + t + '</div><b style="font-size:1.1em;' + (cor ? "color:" + cor : "") + '">' + v + "</b></div>"; }
    c.innerHTML = '<div class="cab-secao"><h2>🏠 Contas de casa</h2><span><button class="prim" id="cc-nova"' + (semTab ? " disabled" : "") + '>+ Lançar conta</button> <button id="cc-ler"' + (semTab ? " disabled" : "") + '>📷 Ler conta (boleto ou fatura)</button> <button id="cc-acordo"' + (semTab ? " disabled" : "") + '>🤝 Acordo de dívida</button> <button class="peq" id="cc-regras">⚙ Quem é de quem</button></span></div>' +
      (semTab ? '<div class="aviso">Para usar as contas de casa, rode no Supabase o <b>contas-casa.sql</b> (tabelas <b>contas_casa</b> e <b>contas_casa_modelos</b>) e atualize o app.</div>' : "") +
      '<p class="mudo peq" style="margin-top:-4px">Lance telefone, água, luz, internet e outras contas. As <b>contas fixas</b> (todo mês ou todo ano) criam sozinhas os vencimentos dos próximos meses, e o app <b>avisa no Telegram</b> antes de vencer, no dia e se atrasar.</p>' +
      (at.length ? '<div class="aviso" style="border-left:4px solid #c0392b"><b>⚠ ' + at.length + " conta(s) atrasada(s) — " + din(atrasT) + "</b>" + at.slice(0, 8).map(function (x) { var d = -dias(hoje(), x.vencimento); return '<div class="peq" style="margin-top:3px">' + esc(x.nome) + " — " + din(x.valor) + " (" + esc(PESSOAS[x.pessoa || "eu"]) + ") — venceu em " + esc(dataBr(x.vencimento)) + " (há " + d + " dia" + (d === 1 ? "" : "s") + ')' + (x.comum ? " · 🏡 parte da conta comum" : ' <button class="peq prim" data-pg="' + esc(x.id) + '">✔ Paguei</button>') + "</div>"; }).join("") + (at.length > 8 ? '<div class="peq mudo">e mais ' + (at.length - 8) + "...</div>" : "") + "</div>" : "") +
      '<div class="acoes" style="flex-wrap:wrap">' + [["", "Todas"]].concat(PES_ORDEM.map(function (k) { return [k, k === "eu" ? "👤 Minhas" : k === "elaine" ? "👩 Elaine" : "🏠 Casa"]; })).map(function (a) { return '<button class="peq' + (a[0] === pesFiltro ? " prim" : "") + '" data-pes="' + a[0] + '"' + (a[0] && a[0] === pesFiltro ? ' style="background:' + COR_PES[a[0]] + ';border-color:' + COR_PES[a[0]] + ';color:#fff"' : a[0] ? ' style="border:2px solid ' + COR_PES[a[0]] + ';color:' + COR_PES[a[0]] + '"' : "") + ">" + a[1] + "</button>"; }).join("") + "</div>" +
      '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><label style="width:170px">Mês<input type="month" id="cc-mes" value="' + esc(mes) + '"></label><label style="width:190px">Tipo de conta<select id="cc-cat"><option value="">Todas</option>' + catsTodas().map(function (k) { return '<option' + (k === catFiltro ? " selected" : "") + ">" + esc(k) + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="cartao"><b>' + esc(mesBr(mes)) + '</b><div class="linha" style="gap:14px;flex-wrap:wrap;margin-top:6px">' + kpi("Total do mês", din(total)) + kpi("Já pago", din(pago), "#1b7f3b") + kpi("A pagar", din(aPagar), aPagar > 0 ? "#b7791f" : "") + kpi("Atrasadas (todas)", din(atrasT), atrasT > 0 ? "#c0392b" : "") + "</div>" +
      (Object.keys(porCat).length > 1 ? '<div class="peq mudo" style="margin-top:6px">' + Object.keys(porCat).map(function (k) { return esc(k) + ": <b>" + din(porCat[k]) + "</b>"; }).join(" · ") + "</div>" : "") + "</div>" +
      htmlCalendario(L) + tabelaPessoas() + '<details class="cartao" id="cc-comuns-box" open><summary><b>🏡 Contas comuns</b> <span class="peq mudo">· água, luz, internet, aluguel… divididas entre Antônio e Elaine</span></summary><div id="cc-comuns"></div></details>' + htmlMercado() + htmlParcelados() + '<datalist id="cc-cats">' + catsTodas().map(function (k) { return '<option value="' + esc(k) + '">'; }).join("") + "</datalist>" +
      (L.length ? PES_ORDEM.map(function (k) {
        var g = L.filter(function (x) { return (x.pessoa || "eu") === k; }); if (!g.length) return "";
        return '<div style="margin:14px 0 4px;padding:6px 10px;border-radius:8px;background:' + COR_PES[k] + ';color:#fff;font-weight:700">' + ICO_PES[k] + " " + esc(PESSOAS[k]) + ' — ' + g.length + " conta(s) · " + din(soma(g, "valor")) + "</div>" + g.map(cartao).join("");
      }).join("") : '<div class="cartao vazio">' + (contas.length ? "Nada com esse filtro." : "Nenhuma conta neste mês. Toque em + Lançar conta.") + "</div>") +
      '<details class="cartao" id="cc-bal"><summary><b>📊 Balanço por mês</b> <span class="peq mudo">· tudo que será pago, o que já foi pago e o total por pessoa</span></summary><div id="cc-bal-corpo"></div></details>' +
      (modelos.filter(function (m) { return m.pessoa !== "casa"; }).length ? '<details class="cartao"><summary><b>🔁 Contas fixas (' + modelos.filter(function (m) { return m.ativo && m.pessoa !== "casa"; }).length + ' ativas)</b></summary>' + modelos.filter(function (m) { return m.pessoa !== "casa"; }).map(function (m) {
        return '<div class="linha" style="gap:8px;flex-wrap:wrap;margin-top:6px;align-items:center"><div style="flex:1;min-width:200px"><b>' + esc(m.nome) + "</b> " + (m.ativo ? "" : '<span class="peq mudo">(parada)</span>') + '<br><span class="peq mudo">' + (m.recorrencia === "anual" ? "todo ano, dia " + m.dia + "/" + m.mes : "todo mês, dia " + m.dia) + " · " + din(m.valor) + " · avisa " + m.avisar_dias + " dia(s) antes</span></div>" +
          '<button class="peq" data-mod="' + esc(m.id) + '">' + (m.ativo ? "🛑 Parar" : "▶ Retomar") + "</button></div>";
      }).join("") + "</details>" : "");
    mercadoEventos(c);
    if ($("#cc-comuns", c) && window.AGE_COMUNS) window.AGE_COMUNS.ver($("#cc-comuns", c), P, { mes: mes, aoMudar: function () { recarregar(c); } });
    $("#cc-nova", c).onclick = function () { lancar(null, c); };
    $("#cc-ler", c).onclick = function () { lerContas(c); };
    $("#cc-acordo", c).onclick = function () { acordoCasa(c); };
    if ($("#cc-res-cp", c)) {
      $("#cc-res-cp", c).onclick = function () { var t = resumoMes(); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar("Resumo copiado", "ok"); }, function () { window.prompt("Copie:", t); }); else window.prompt("Copie:", t); };
      $("#cc-res-sh", c).onclick = function () { var t = resumoMes(); if (navigator.share) navigator.share({ text: t }).catch(function () { /* cancelou */ }); else A.abrirZap("https://wa.me/?text=" + encodeURIComponent(t)); };
    }
    $("#cc-regras", c).onclick = function () { regrasModal(c); };
    $$("[data-pes]", c).forEach(function (b) { b.onclick = function () { pesFiltro = b.dataset.pes; desenhar(c); }; });
    $("#cc-bal", c).ontoggle = function () { if (this.open) balanco(c); };
    $("#cc-mes", c).onchange = function () { if (this.value) { mes = this.value; recarregar(c); } };
    $("#cc-cat", c).onchange = function () { catFiltro = this.value; desenhar(c); };
    function achar(id) { return contas.concat(atrasadas).filter(function (x) { return x.id === id; })[0]; }
    $$("[data-comum]", c).forEach(function (b) { b.onclick = function () { var e = document.getElementById("cc-comuns-box"); if (e) { e.open = true; e.scrollIntoView({ behavior: "smooth", block: "start" }); } }; });
    $$("[data-pg]", c).forEach(function (b) { b.onclick = function () { pagar(achar(b.dataset.pg), c); }; });
    $$("[data-des]", c).forEach(function (b) { b.onclick = function () { var x = achar(b.dataset.des); run(P.sb.from("contas_casa").update({ pago_em: null, valor_pago: null }).eq("id", x.id)).then(function () { recarregar(c); }).catch(erro); }; });
    $$("[data-ed]", c).forEach(function (b) { b.onclick = function () { lancar(achar(b.dataset.ed), c); }; });
    $$("[data-ap]", c).forEach(function (b) { b.onclick = function () { var x = achar(b.dataset.ap); if (!x || !A.confirmar("Apagar a conta “" + x.nome + "” de " + dataBr(x.vencimento) + "?")) return; run(P.sb.from("contas_casa").delete().eq("id", x.id)).then(function () { recarregar(c); }).catch(erro); }; });
    $$("[data-mod]", c).forEach(function (b) { b.onclick = function () { alternarModelo(modelos.filter(function (m) { return m.id === b.dataset.mod; })[0], c); }; });
  }

  // ---------- ações ----------
  function pagar(x, c) {
    if (!x) return;
    var j = A.janela('<p style="margin-top:0"><b>' + esc(x.nome) + "</b> — vence em " + esc(dataBr(x.vencimento)) + '</p><div class="linha" style="gap:8px"><label style="width:170px">Valor pago (R$)<input class="pg-v" inputmode="decimal" value="' + f2(x.valor) + '"></label><label style="width:170px">Pago em<input class="pg-d" type="date" value="' + hoje() + '"></label></div>' +
      '<div class="acoes"><button class="prim" id="pg-ok">✔ Confirmar pagamento</button><button id="pg-x">Cancelar</button></div>', { titulo: "✔ Pagamento", semRascunho: true });
    $("#pg-x", j.el).onclick = function () { j.fechar(); };
    $("#pg-ok", j.el).onclick = function () {
      var v = num($(".pg-v", j.el).value), d = $(".pg-d", j.el).value; if (!d) { A.avisar("Informe a data do pagamento.", "erro"); return; }
      run(P.sb.from("contas_casa").update({ pago_em: d, valor_pago: v }).eq("id", x.id)).then(function () { j.fechar(); recarregar(c); A.avisar("Conta paga", "ok"); }).catch(erro);
    };
  }
  function alternarModelo(m, c) {
    if (!m) return;
    if (m.ativo) {
      if (!A.confirmar("Parar a conta fixa “" + m.nome + "”? Os lançamentos futuros ainda não pagos são apagados; o que já foi pago fica no histórico.")) return;
      run(P.sb.from("contas_casa_modelos").update({ ativo: false }).eq("id", m.id)).then(function () { return run(P.sb.from("contas_casa").select("id,pago_em").eq("modelo_id", m.id).gte("vencimento", hoje())); }).then(function (r) {
        var ids = (r.data || []).filter(function (x) { return !x.pago_em; }).map(function (x) { return x.id; });
        return ids.length ? run(P.sb.from("contas_casa").delete().in("id", ids)) : null;
      }).then(function () { recarregar(c); A.avisar("Conta fixa parada", "ok"); }).catch(erro);
    } else run(P.sb.from("contas_casa_modelos").update({ ativo: true }).eq("id", m.id)).then(function () { ver(c, P); A.avisar("Conta fixa retomada", "ok"); }).catch(erro);
  }
  function lancar(x, c) {
    var m = x && x.modelo_id ? modelos.filter(function (y) { return y.id === x.modelo_id; })[0] : null, nomes = {};
    modelos.forEach(function (y) { nomes[y.nome] = 1; }); contas.forEach(function (y) { nomes[y.nome] = 1; });
    var j = A.janela('<datalist id="cc-nomes">' + Object.keys(nomes).concat(ATALHOS.map(function (a) { return a[0]; })).filter(function (v, i, a) { return a.indexOf(v) === i; }).map(function (n) { return '<option value="' + esc(n) + '">'; }).join("") + "</datalist>" +
      (x ? "" : '<div class="peq mudo">Atalhos:</div><div class="acoes" style="margin-top:2px;flex-wrap:wrap">' + ATALHOS.map(function (a, i) { return '<button class="peq" data-at="' + i + '">' + esc(a[0]) + "</button>"; }).join("") + "</div>") +
      '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:6px"><label style="flex:2;min-width:200px">Conta<input class="l-nome" list="cc-nomes" maxlength="120" placeholder="Ex.: Luz, Água, Telefone, Internet"></label><label style="width:170px">Tipo (escolha ou escreva um novo)<input class="l-cat" list="cc-cats" maxlength="40" autocomplete="off"></label><label style="width:190px">De quem é<select class="l-pes">' + PES_SEL.map(function (k) { return '<option value="' + k + '">' + esc(k === "casa" ? "🏡 Contas comuns (dividida entre os dois)" : PESSOAS[k]) + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:6px"><label style="width:150px">Valor (R$)<input class="l-valor" inputmode="decimal"></label><label style="width:170px">Vencimento<input class="l-venc" type="date"></label><label style="width:170px">Avisar antes (dias)<input class="l-av" inputmode="numeric" value="3"></label></div>' +
      (x ? "" : '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:6px"><label style="width:230px">Repetição<select class="l-rep"><option value="unica">Só esta vez</option><option value="mensal">Todo mês (conta fixa)</option><option value="anual">Todo ano (conta fixa)</option><option value="parcelas">Parcelada em vários meses</option></select></label><label class="l-npw" style="width:150px;display:none">Nº de parcelas<input class="l-np" inputmode="numeric" value="6"></label></div>') +
      (m ? '<label class="marca-linha" style="display:block;margin-top:8px"><input type="checkbox" class="l-todas" checked> Aplicar o novo valor também nas próximas contas desta conta fixa (as ainda não pagas)</label>' : "") +
      '<label style="display:block;margin-top:6px">Observação<input class="l-obs" maxlength="300"></label><div class="acoes"><button class="prim" id="l-ok">Salvar</button><button id="l-x">Cancelar</button></div>', { titulo: x ? "✏️ Conta" : "🏠 Lançar conta", larga: true, semRascunho: true });
    var el = j.el;
    $(".l-pes", el).value = x ? (x.pessoa || "eu") : (pesFiltro || "eu");
    if (x) { $(".l-nome", el).value = x.nome; $(".l-cat", el).value = x.categoria || "Outros"; $(".l-valor", el).value = f2(x.valor); $(".l-venc", el).value = x.vencimento; $(".l-av", el).value = x.avisar_dias; $(".l-obs", el).value = x.obs || ""; }
    else { $(".l-cat", el).value = "Outros"; $(".l-venc", el).value = hoje().slice(0, 7) === mes ? hoje() : mes + "-10"; }
    // ao escolher/digitar o nome, o app já preenche de quem é, o tipo, o valor e o aviso: pela última conta com esse nome e pelas palavras de "Quem é de quem"
    function sugerir() {
      if (x) return;
      var nm = semAc($(".l-nome", el).value).trim(); if (!nm) return;
      var h = recentes.concat(modelos.map(function (y) { return { nome: y.nome, categoria: y.categoria, pessoa: y.pessoa, valor: y.valor, avisar_dias: y.avisar_dias, vencimento: "9999" }; })).filter(function (y) { return semAc(y.nome).trim() === nm; }).sort(function (a1, b1) { return String(b1.vencimento).localeCompare(String(a1.vencimento)); })[0];
      if (h) { $(".l-pes", el).value = h.pessoa || "eu"; if (h.categoria) $(".l-cat", el).value = h.categoria; if (!num($(".l-valor", el).value) && Number(h.valor) > 0) $(".l-valor", el).value = f2(h.valor); if (h.avisar_dias !== undefined && h.avisar_dias !== null) $(".l-av", el).value = h.avisar_dias; }
      var pr0 = pessoaDoTexto($(".l-nome", el).value); if (pr0) $(".l-pes", el).value = pr0;
    }
    $(".l-nome", el).addEventListener("change", sugerir); $(".l-nome", el).addEventListener("blur", sugerir);
    $$("[data-at]", el).forEach(function (b) { b.onclick = function () { var a = ATALHOS[Number(b.dataset.at)]; $(".l-nome", el).value = a[0]; $(".l-cat", el).value = a[1]; sugerir(); $(".l-valor", el).focus(); }; });
    if ($(".l-rep", el)) $(".l-rep", el).onchange = function () { $(".l-npw", el).style.display = this.value === "parcelas" ? "block" : "none"; };
    $("#l-x", el).onclick = function () { j.fechar(); };
    $("#l-ok", el).onclick = function () {
      var nome = $(".l-nome", el).value.trim(), venc = $(".l-venc", el).value, valor = num($(".l-valor", el).value), av = Math.max(0, Math.min(30, parseInt($(".l-av", el).value, 10) || 0)), cat = $(".l-cat", el).value, pes = $(".l-pes", el).value, obs = $(".l-obs", el).value.trim() || null;
      if (!nome) { A.avisar("Informe o nome da conta.", "erro"); return; }
      if (!venc) { A.avisar("Informe a data de vencimento.", "erro"); return; }
      if (x) {
        var upd = { nome: nome, categoria: cat, pessoa: pes, valor: valor, vencimento: venc, avisar_dias: av, obs: obs, aviso_antes: null, aviso_hoje: null, aviso_atraso: null };
        run(P.sb.from("contas_casa").update(upd).eq("id", x.id)).then(function () {
          if (m && $(".l-todas", el) && $(".l-todas", el).checked) {
            return run(P.sb.from("contas_casa_modelos").update({ nome: nome, categoria: cat, pessoa: pes, valor: valor, avisar_dias: av }).eq("id", m.id)).then(function () { return run(P.sb.from("contas_casa").select("id,pago_em,vencimento").eq("modelo_id", m.id).gt("vencimento", venc)); }).then(function (r) {
              var ids = (r.data || []).filter(function (y) { return !y.pago_em; }).map(function (y) { return y.id; });
              return ids.length ? run(P.sb.from("contas_casa").update({ nome: nome, categoria: cat, pessoa: pes, valor: valor, avisar_dias: av }).in("id", ids)) : null;
            });
          }
        }).then(function () { j.fechar(); recarregar(c); A.avisar("Conta salva", "ok"); }).catch(erro);
        return;
      }
      var rep = $(".l-rep", el).value, np = Math.max(2, Math.min(60, parseInt(($(".l-np", el) || {}).value, 10) || 2));
      var base = { nome: nome, categoria: cat, pessoa: pes, valor: valor, avisar_dias: av, obs: obs };
      var pr = repetida(nome, datasDe(venc, rep, np), valor).then(function (d) {
        if (d) throw new Error("Essa conta já está lançada: “" + d.nome + "” de " + dataBr(d.vencimento) + " — " + din(d.valor) + " (" + (PESSOAS[d.pessoa] || d.pessoa) + "). Não lancei de novo.");
        return gravarNovas(base, venc, rep, np);
      });
      pr.then(function () { j.fechar(); mes = venc.slice(0, 7); ver(c, P); A.avisar(rep === "unica" ? "Conta lançada" : rep === "parcelas" ? "Parcelas lançadas" : "Conta fixa criada: os próximos vencimentos já estão lançados", "ok"); }).catch(erro);
    };
  }

  // reconhece conta/fatura/boleto (valor + vencimento lidos, e não é tela de limite de cartão)
  function reconhece(txt) { var r = lerConta(txt, ""); return r.valor > 0 && !!r.venc && !r.notas.some(function (n) { return /limite do cart/.test(n); }); }
  // 🤝 acordo de dívida do cartão/banco (da casa): as parcelas viram contas em "Minhas"/Elaine, as já pagas ficam baixadas
  function acordoCasa(c, fsIni) {
    var I = window.AGE_IMP;
    if (!I || !I._lerAcordo || !I._montarAcordo) { A.avisar("O leitor de acordos não carregou. Atualize a página (Ctrl+F5).", "erro"); return; }
    var itens = [];
    var j = A.janela('<p class="peq mudo" style="margin:0 0 8px">Escolha o <b>print, foto ou PDF</b> do acordo (ex.: “Detalhes do seu acordo” do banco) ou <b>digite à mão</b>. As parcelas entram em Contas de casa, uma por mês; as já pagas ficam baixadas.</p>' +
      '<div class="acoes"><button class="prim" id="ac2-esc">📄 Escolher arquivos</button> <button id="ac2-mao-b">✍️ Digitar à mão</button></div><input type="file" id="ac2-arq" accept="application/pdf,image/*" multiple style="display:none">' +
      '<div class="cartao" id="ac2-mao" style="display:none"><b>✍️ Acordo digitado</b><div class="linha" style="gap:8px;flex-wrap:wrap;margin-top:4px"><label style="flex:2;min-width:160px">Credor<input id="am-cred" maxlength="120" placeholder="Ex.: Banco Inter"></label><label style="width:150px">Nº do contrato<input id="am-num" maxlength="80"></label></div>' +
      '<div class="linha" style="gap:8px;flex-wrap:wrap;margin-top:4px"><label style="width:170px">Entrada (R$) — 1ª parcela<input id="am-ent" inputmode="decimal"></label><label style="width:160px">Vencimento da entrada<input type="date" id="am-ve"></label><label style="width:150px">Parcelas depois<input id="am-n" type="number" min="0" max="120" value="0"></label><label style="width:150px">Valor de cada (R$)<input id="am-vp" inputmode="decimal"></label></div>' +
      '<div class="acoes"><button class="prim" id="am-ok">Montar as parcelas</button></div></div>' +
      '<div id="ac2-st" class="peq" style="margin:8px 0"></div><div id="ac2-lista"></div><p class="peq" id="ac2-msg" style="color:var(--perigo,#c0392b)"></p>' +
      '<div class="acoes"><button class="prim" id="ac2-ok" disabled>💾 Lançar em Contas de casa</button><button id="ac2-x">Fechar</button></div>', { titulo: "🤝 Acordo de dívida (casa)", larga: true, semRascunho: true }), el = j.el;
    function desenhar() {
      $("#ac2-lista", el).innerHTML = itens.map(function (it, i) {
        if (it.erro) return '<div class="cartao"><b>' + esc(it.arquivo) + '</b><div class="peq" style="color:var(--perigo,#c0392b)">⚠ ' + esc(it.erro) + "</div></div>";
        if (it.salvo) return '<div class="cartao"><b>' + esc(it.nome) + '</b><div class="peq">✅ ' + esc(it.salvo) + "</div></div>";
        var soma = it.parcelas.reduce(function (t, p) { return t + (Number(p.valor) || 0); }, 0);
        return '<div class="cartao" data-ac="' + i + '"><div class="linha" style="gap:8px;flex-wrap:wrap"><label style="flex:2;min-width:180px">Nome da conta<input class="ac-nome" maxlength="110" value="' + esc(it.nome) + '"></label><label style="width:150px">Nº do contrato<input class="ac-num" maxlength="80" value="' + esc(it.contrato) + '"></label><label style="width:160px">De quem é<select class="ac-pes"><option value="eu"' + (it.pessoa === "eu" ? " selected" : "") + ">Minhas</option><option value=\"elaine\"" + (it.pessoa === "elaine" ? " selected" : "") + ">Elaine</option></select></label></div>" +
          '<div class="peq mudo" style="margin-top:4px">Parcelas (1ª = entrada) — ajuste datas e valores; marque “Paga em” nas já pagas:</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th class="peq mudo">Nº</th><th class="peq mudo">Vencimento</th><th class="peq mudo">Valor</th><th class="peq mudo">Paga em</th></tr></thead><tbody>' +
          it.parcelas.map(function (p, k) { return '<tr data-pk="' + k + '"><td>' + p.numero + '</td><td><input type="date" class="ac-v" value="' + esc(p.vencimento || "") + '"></td><td><input class="ac-val" inputmode="decimal" style="width:100px" value="' + (p.valor ? f2(p.valor) : "") + '"></td><td><input type="date" class="ac-pg" value="' + esc(p.pagoEm || "") + '"></td></tr>'; }).join("") +
          '</tbody></table></div><div class="peq" style="margin-top:4px">Soma das parcelas: <b>' + din(soma) + "</b>" + (it.total ? " · valor do acordo: <b>" + din(it.total) + "</b>" + (Math.abs(soma - it.total) > 0.05 ? ' <span style="color:var(--atencao,#b7791f)">⚠ difere: confira</span>' : " ✓") : "") + "</div></div>";
      }).join("");
      $$("[data-ac]", el).forEach(function (cx) {
        var it = itens[+cx.dataset.ac];
        function guardar() { it.nome = $(".ac-nome", cx).value; it.contrato = $(".ac-num", cx).value.replace(/\D/g, ""); it.pessoa = $(".ac-pes", cx).value; $$("[data-pk]", cx).forEach(function (tr) { var p = it.parcelas[+tr.dataset.pk]; p.vencimento = $(".ac-v", tr).value || null; p.valor = num($(".ac-val", tr).value); p.pagoEm = $(".ac-pg", tr).value || null; }); }
        $$("input,select", cx).forEach(function (x) { x.onchange = function () { guardar(); desenhar(); }; });
      });
      var n = itens.filter(function (it) { return !it.erro && !it.salvo; }).length; $("#ac2-ok", el).disabled = !n;
    }
    function iniciar(fs) {
      fs.reduce(function (pr, f, i) {
        return pr.then(function () {
          $("#ac2-st", el).textContent = "📖 Lendo " + (i + 1) + " de " + fs.length + "... (foto pode levar até 1 minuto)";
          return textoDe(f).then(function (t) {
            var a = I._lerAcordo(t), ps = I._montarAcordo(a);
            if (!ps.length || (a.total === null && !ps.some(function (p) { return p.valor; }))) { itens.push({ arquivo: f.name || "arquivo", erro: "Não achei as parcelas do acordo. Tente um print mais nítido da lista de parcelas ou use “✍️ Digitar à mão”." }); return; }
            itens.push({ arquivo: f.name || "arquivo", nome: ((a.credor ? a.credor + " — " : "") + (a.produto || "Acordo")).slice(0, 110), contrato: a.contrato || "", total: a.total, pessoa: pessoaDoTexto(t) === "elaine" ? "elaine" : "eu", parcelas: ps });
          }, function (e) { itens.push({ arquivo: f.name || "arquivo", erro: A.msgErro ? A.msgErro(e) : String(e && e.message || e) }); });
        });
      }, Promise.resolve()).then(function () { $("#ac2-st", el).textContent = "Confira e toque em Lançar."; desenhar(); });
    }
    $("#ac2-esc", el).onclick = function () { $("#ac2-arq", el).value = ""; $("#ac2-arq", el).click(); };
    $("#ac2-arq", el).onchange = function () { var fs = Array.prototype.slice.call(this.files || []).slice(0, 10); if (fs.length) iniciar(fs); };
    $("#ac2-mao-b", el).onclick = function () { var m = $("#ac2-mao", el); m.style.display = m.style.display === "none" ? "block" : "none"; };
    $("#am-ok", el).onclick = function () {
      var ent = num($("#am-ent", el).value), ve = $("#am-ve", el).value, n = Math.max(0, Math.min(120, parseInt($("#am-n", el).value, 10) || 0)), vp = num($("#am-vp", el).value), cred = $("#am-cred", el).value.trim();
      if (!(ent > 0) || !ve) { $("#ac2-msg", el).textContent = "Informe o valor e o vencimento da entrada (1ª parcela)."; return; }
      if (n > 0 && !(vp > 0)) { $("#ac2-msg", el).textContent = "Informe o valor de cada parcela."; return; }
      $("#ac2-msg", el).textContent = "";
      var ps = I._montarAcordo({ entrada: ent, vencEntrada: ve, nDemais: n, valorDemais: n ? vp : null, parcelas: [], dia: null });
      itens.push({ arquivo: "digitado", nome: ((cred ? cred + " — " : "") + "Acordo").slice(0, 110), contrato: $("#am-num", el).value.replace(/\D/g, ""), total: r2(ent + (n ? n * vp : 0)), pessoa: "eu", parcelas: ps });
      $("#ac2-mao", el).style.display = "none"; $("#ac2-st", el).textContent = "Confira e toque em Lançar."; desenhar();
    };
    $("#ac2-x", el).onclick = function () { j.fechar(); };
    $("#ac2-ok", el).onclick = function () {
      var b = this, msg = $("#ac2-msg", el), alvo = itens.filter(function (it) { return !it.erro && !it.salvo; }); msg.textContent = "";
      for (var k = 0; k < alvo.length; k++) {
        var it = alvo[k];
        if (!it.nome.trim()) { msg.textContent = "Escreva o nome da conta."; return; }
        if (it.parcelas.some(function (p) { return !p.vencimento || !(p.valor > 0); })) { msg.textContent = "Preencha o vencimento e o valor de todas as parcelas de “" + it.nome + "”."; return; }
      }
      b.disabled = true;
      alvo.reduce(function (pr, it) {
        return pr.then(function () {
          var marca = it.contrato ? "Acordo — contrato " + it.contrato : "Acordo — " + it.nome;
          return run(P.sb.from("contas_casa").select("id,obs").ilike("obs", marca + "%").limit(1)).then(function (r) {
            if ((r.data || []).length) { it.erro = "Esse acordo já está lançado (" + marca + "). Não lancei de novo."; return null; }
            var tot = it.parcelas.length;
            var linhas = it.parcelas.map(function (p) { var o = { nome: it.nome.trim(), categoria: "Cartão", pessoa: it.pessoa, valor: p.valor, vencimento: p.vencimento, avisar_dias: 3, parcela_n: p.numero, parcela_total: tot, obs: marca }; if (p.pagoEm) { o.pago_em = p.pagoEm; o.valor_pago = p.valor; } return o; });
            return run(P.sb.from("contas_casa").insert(linhas)).then(function () { it.salvo = "Lançado: " + tot + " parcela(s), " + it.parcelas.filter(function (p) { return p.pagoEm; }).length + " já paga(s)."; });
          }).catch(function (e) { it.erro = "Não lançou: " + (A.msgErro ? A.msgErro(e) : e.message); });
        });
      }, Promise.resolve()).then(function () { b.disabled = false; desenhar(); if (itens.some(function (x) { return x.salvo; })) recarregar(c); });
    };
    if (fsIni && fsIni.length) iniciar(fsIni);
  }
  // chamado pela Entrada de arquivos: abre 📷 Ler contas com os arquivos já escolhidos
  function lerArquivos(ctx, fs) {
    P = ctx;
    if (location.hash === "#casa" && cAtual && document.body.contains(cAtual)) lerContas(cAtual, fs);
    else { pend = fs; location.hash = "#casa"; }
  }
  // chamado pela Entrada de arquivos: comprovante de pagamento de conta da casa
  function baixas(ctx, fs) {
    P = ctx;
    var comps = [];
    fs.reduce(function (pr, f) { return pr.then(function () { return textoDe(f); }).then(function (t) { var cp = lerComprovante(t); if (cp) { cp.arquivo = f.name; comps.push(cp); } }); }, Promise.resolve())
      .then(function () { if (comps.length) baixaJanela(cAtual || document.createElement("div"), comps); else A.avisar("Não reconheci comprovante de pagamento neste arquivo.", "erro"); }).catch(erro);
  }
  function acordos(ctx, fs) {
    P = ctx;
    if (location.hash === "#casa" && cAtual && document.body.contains(cAtual)) acordoCasa(cAtual, fs);
    else { pendAc = fs || []; location.hash = "#casa"; }
  }
  window.AGE_CASA = { _resumoMes: resumoMes, reconhece: reconhece, lerArquivos: lerArquivos, ver: ver, _lerConta: lerConta, _acharMercado: acharMercado, _acharParcelados: acharParcelados, _ehDaFirma: ehDaFirma, acordos: acordos, _repetida: repetida, baixas: baixas, ehPagamentoDeConta: ehPagamentoDeConta, _lerComprovante: lerComprovante };
})();
