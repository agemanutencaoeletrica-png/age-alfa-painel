// Painel do dono — 📊 CAIXA POR SERVIÇO: o caixa da empresa separado por linha de serviço (Elétrica, Pintura, Outros e as que você criar),
// com relatório e gráficos: quanto entrou (notas recebidas), quanto saiu (material, equipe e despesas) e quanto sobrou.
// Serve para o mês, o ano, qualquer período ou uma OBRA inteira (relatório de fim de obra, com PDF).
// Dados: notas (💼), compras e despesas (🧾), pagamentos da equipe (💰) e repasses a sócios (👔). Nada é digitado de novo.
// Cada obra/cliente entra em uma linha de serviço: o app sugere sozinho (pelo orçamento ou pela área do material) e você pode trocar.
// As linhas de serviço e a escolha por obra ficam na tabela app_config (chaves caixa_servicos e caixa_class). Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$, din = function (v) { return A.dinheiro(Number(v) || 0); };
  var CH_S = "caixa_servicos", CH_C = "caixa_class", LS = "age_caixa_serv_v1";
  var PADRAO = [{ id: "eletrica", nome: "Elétrica", icone: "⚡" }, { id: "pintura", nome: "Pintura", icone: "🖌️" }, { id: "outros", nome: "Outros", icone: "📦" }];
  var P = null, cfg = null, filtro = { periodo: "mes", de: "", ate: "", obra: "" }, nuvem = true, existe = {};

  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function semAc(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function norm(t) { return semAc(t).replace(/\(.*?\)/g, " ").replace(/[^a-z0-9]+/g, " ").replace(/\b(ltda|me|epp|eireli|sa|s a)\b/g, " ").replace(/\s+/g, " ").trim(); }
  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function lerLocal() { try { return JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) { return null; } }
  function gravarLocal() { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (e) { /* sem espaço */ } }

  // ---------- configuração (serviços e escolha por obra) ----------
  function carregar() {
    if (cfg) return Promise.resolve(cfg);
    return Promise.resolve(P.sb.from("app_config").select("*").in("chave", [CH_S, CH_C])).then(function (r) {
      if (r && r.error) throw r.error;
      var l = r.data || [], s = l.filter(function (x) { return x.chave === CH_S; })[0], c = l.filter(function (x) { return x.chave === CH_C; })[0];
      existe[CH_S] = !!s; existe[CH_C] = !!c; nuvem = true;
      cfg = { servicos: s && Array.isArray(s.valor) && s.valor.length ? s.valor : PADRAO.slice(), classe: c && c.valor && typeof c.valor === "object" && !Array.isArray(c.valor) ? c.valor : {} };
      return cfg;
    }).catch(function () { nuvem = false; var lo = lerLocal(); cfg = lo && lo.servicos ? lo : { servicos: PADRAO.slice(), classe: {} }; return cfg; });
  }
  function guardar(chave) {
    if (!nuvem) { gravarLocal(); return Promise.resolve(); }
    var d = { valor: chave === CH_S ? cfg.servicos : cfg.classe, atualizado_em: new Date().toISOString() };
    var p = existe[chave] ? run(P.sb.from("app_config").update(d).eq("chave", chave)) : run(P.sb.from("app_config").insert(Object.assign({ chave: chave }, d)));
    return p.then(function () { existe[chave] = true; }).catch(function () { nuvem = false; gravarLocal(); A.avisar("Guardado só neste aparelho. Para usar em todos, rode o SQL das Configurações no Supabase (tabela app_config).", "erro"); });
  }
  function servico(id) { return cfg.servicos.filter(function (s) { return s.id === id; })[0] || null; }
  function outrosId() { return servico("outros") ? "outros" : cfg.servicos[cfg.servicos.length - 1].id; }

  // ---------- obra / cliente ----------
  function chaveDe(x) { var o = x && x.obra_id ? P.porId(P.S.obras, x.obra_id) : null; if (o) return "o:" + o.id; var n = norm(x && x.destino); return n ? "d:" + n : ""; }
  function rotuloDe(x) { var o = x && x.obra_id ? P.porId(P.S.obras, x.obra_id) : null; return o ? o.cliente : (x && x.destino) || ""; }
  // serviço pelo TEXTO lido da nota (descrição do serviço, itens, tipo): palavras do nome da linha de serviço e sinônimos das linhas padrão
  var SIN = {
    eletrica: ["eletric", "eletrica", "fiacao", "cabo", "fio ", "disjuntor", "tomada", "interruptor", "quadro de", "luminaria", "iluminacao", "lampada", "led", "spot", "conduite", "eletroduto", "reator", "sensor", "cftv", "camera", "portao", "interfone", "porteiro", "motor", "cerca", "aterramento", "spda", "subestacao", "painel"],
    pintura: ["pintur", "tinta", "demarcacao", "viaria", "verniz", "esmalte", "selador", "massa corrida", "massa acrilica", "rolo", "trincha", "fita crepe", "thinner", "solvente", "textura", "grafiato", "epoxi", "lixa", "fachada", "microesfera", "micro esfera", "hachur"]
  };
  function porTexto(t) {
    t = " " + norm(t) + " "; if (t.trim() === "") return null;
    var melhor = null, mp = 0;
    cfg.servicos.forEach(function (sv) {
      var ks = (SIN[sv.id] || []).slice(); norm(sv.nome).split(" ").forEach(function (w) { if (w.length >= 4 && ["servico", "servicos", "outros", "geral"].indexOf(w) < 0) ks.push(w); });
      var pt = 0; ks.forEach(function (k) { if (t.indexOf(k) >= 0) pt++; });
      if (pt > mp) { mp = pt; melhor = sv.id; }
    });
    return melhor;
  }
  function textoCompra(c) { return [c.descricao, c.tipo_servico, c.categoria].concat((c.itens || []).map(function (i) { return i.item; })).join(" "); }
  function servicoCompra(c) { return (c.area === "eletrica" || c.area === "pintura") && servico(c.area) ? c.area : porTexto(textoCompra(c)); }
  // serviço sugerido para a obra: pelo conteúdo das notas (serviço descrito na nota de serviço e itens das notas de compra, pesados pelo valor);
  // sem pista nas notas, pelo orçamento do mesmo cliente; senão "outros"
  function sugerido(chave, rotulo, compras) {
    var pt = {}, soma = function (id, v) { if (id) pt[id] = (pt[id] || 0) + (Number(v) || 0); };
    (P.S.receitas || []).forEach(function (n) { if (chaveDe(n) === chave) soma(porTexto(n.descricao), n.valor); });
    compras.forEach(function (c) { if (chaveDe(c) === chave && c.tipo !== "despesa") soma(servicoCompra(c), c.valor); });
    var m = null; Object.keys(pt).forEach(function (id) { if (!m || pt[id] > pt[m]) m = id; });
    if (m) return m;
    var n = norm(rotulo), o = n ? (P.S.orc || []).filter(function (x) { return norm(x.cliente) === n && (x.categoria === "eletrica" || x.categoria === "pintura"); })[0] : null;
    return o && servico(o.categoria) ? o.categoria : outrosId();
  }
  function servicoDaObra(chave, rotulo, compras) { var m = cfg.classe[chave]; return m && servico(m) ? m : sugerido(chave, rotulo, compras); }

  // ---------- período ----------
  function janela() {
    var h = new Date(), ini, fim = null, f = filtro;
    if (f.obra) return { de: "0000-01-01", ate: "9999-12-31", txt: "toda a obra" };
    if (f.periodo === "mes") { ini = new Date(h.getFullYear(), h.getMonth(), 1); return { de: A.isoLocal(ini), ate: "9999-12-31", txt: "este mês" }; }
    if (f.periodo === "mespassado") { ini = new Date(h.getFullYear(), h.getMonth() - 1, 1); fim = new Date(h.getFullYear(), h.getMonth(), 1); return { de: A.isoLocal(ini), ate: A.isoLocal(fim), txt: "mês passado" }; }
    if (f.periodo === "ano") return { de: A.isoLocal(new Date(h.getFullYear(), 0, 1)), ate: "9999-12-31", txt: "este ano" };
    if (f.periodo === "datas") { var d = f.de || "0000-01-01", a = f.ate ? A.isoLocal(new Date(new Date(f.ate + "T12:00:00").getTime() + 864e5)) : "9999-12-31"; return { de: d, ate: a, txt: (f.de ? A.dataSimples(f.de) : "início") + " a " + (f.ate ? A.dataSimples(f.ate) : "hoje") }; }
    return { de: "0000-01-01", ate: "9999-12-31", txt: "todo o período" };
  }

  // ---------- monta o caixa ----------
  function montar() {
    var j = janela(), compras = P.S.compras || [], movs = [], dia = function (iso) { return A.isoLocal(new Date(iso)); }, emJ = function (d) { return d >= j.de && d < j.ate; };
    (P.S.receitas || []).forEach(function (n) {
      if (!n.recebido || !n.recebido_em) return; var d = String(n.recebido_em).slice(0, 10); if (!emJ(d)) return;
      var v = Number(n.valor_recebido) || Number(n.valor) || 0, das = window.AGE_FAT && window.AGE_FAT.dasDaNota ? window.AGE_FAT.dasDaNota(n) : 0;
      movs.push({ t: "entrada", v: v, d: d, ch: chaveDe(n), rot: rotuloDe(n), das: das, sv: porTexto(n.descricao), desc: "Nota " + (n.numero_nota || "s/ nº") + " · " + (n.cliente || "") });
    });
    compras.forEach(function (c) {
      if (c.pago === false || !emJ(c.comprado_em)) return;
      movs.push({ t: c.tipo === "despesa" ? "despesa" : "material", v: Number(c.valor) || 0, d: c.comprado_em, ch: chaveDe(c), rot: rotuloDe(c), sv: c.tipo === "despesa" ? null : servicoCompra(c), desc: (c.fornecedor || "Compra") + (c.descricao ? " · " + c.descricao : "") });
    });
    (P.S.pag || []).forEach(function (p) {
      var d = dia(p.pago_em); if (!emJ(d)) return;
      movs.push({ t: "equipe", v: Number(p.valor) || 0, d: d, ch: chaveDe(p), rot: rotuloDe(p), desc: ((p.funcionario_id ? P.nomeFunc(p.funcionario_id) : "") || p.favorecido || "Equipe") });
    });
    if (filtro.obra) movs = movs.filter(function (m) { return (m.ch || "-") === filtro.obra; });
    // serviço de cada movimento: escolha manual da obra > área do material (se for elétrica ou pintura) > sugestão
    var rots = {}; movs.forEach(function (m) { rots[m.ch || "-"] = m.rot || "Sem obra definida"; });
    var porObra = {}; Object.keys(rots).forEach(function (k) { porObra[k] = k === "-" ? outrosId() : servicoDaObra(k, rots[k], compras); });
    movs.forEach(function (m) {
      var k = m.ch || "-", man = k !== "-" && cfg.classe[k] && servico(cfg.classe[k]);
      m.s = man ? cfg.classe[k] : ((m.t === "material" || m.t === "entrada") && m.sv ? m.sv : porObra[k]);
      m.k = k; m.rot = rots[k];
    });
    var linhas = {}; cfg.servicos.forEach(function (s) { linhas[s.id] = { s: s, e: 0, mat: 0, eq: 0, desp: 0, das: 0, obras: {} }; });
    movs.forEach(function (m) {
      var L = linhas[m.s]; if (!L) return;
      var campo = m.t === "entrada" ? "e" : m.t === "material" ? "mat" : m.t === "equipe" ? "eq" : "desp"; L[campo] += m.v; if (m.t === "entrada") L.das += m.das || 0;
      var o = L.obras[m.k] = L.obras[m.k] || { k: m.k, nome: m.rot, e: 0, mat: 0, eq: 0, desp: 0 }; o[campo] += m.v;
    });
    var arr = cfg.servicos.map(function (s) { var L = linhas[s.id]; L.g = L.mat + L.eq + L.desp; L.sobra = L.e - L.g; L.margem = L.e ? L.sobra / L.e * 100 : null; return L; });
    var T = arr.reduce(function (t, L) { t.e += L.e; t.mat += L.mat; t.eq += L.eq; t.desp += L.desp; t.das += L.das; return t; }, { e: 0, mat: 0, eq: 0, desp: 0, das: 0 });
    T.g = T.mat + T.eq + T.desp; T.sobra = T.e - T.g; T.margem = T.e ? T.sobra / T.e * 100 : null;
    var reps = filtro.obra ? [] : (P.S.socRep || []).filter(function (x) { return emJ(dia(x.pago_em)); });
    T.rep = reps.filter(function (x) { return x.tipo !== "aporte"; }).reduce(function (t, x) { return t + Number(x.valor); }, 0);
    T.apo = reps.filter(function (x) { return x.tipo === "aporte"; }).reduce(function (t, x) { return t + Number(x.valor); }, 0);
    T.saldo = T.sobra - T.rep + T.apo;
    var aReceber = filtro.obra ? (P.S.receitas || []).filter(function (n) { return !n.recebido && chaveDe(n) === filtro.obra; }).reduce(function (t, n) { return t + (Number(n.valor) || 0); }, 0) : (P.S.receitas || []).filter(function (n) { return !n.recebido && emJ(n.emitida_em); }).reduce(function (t, n) { return t + (Number(n.valor) || 0); }, 0);
    return { j: j, movs: movs, linhas: arr, T: T, aReceber: aReceber, porObra: porObra, rots: rots };
  }

  // ---------- gráficos (SVG, sem biblioteca) ----------
  function curto(v) { var a = Math.abs(v), s = a >= 1e6 ? (a / 1e6).toFixed(1).replace(".", ",") + " mi" : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(".", ",") + " mil" : String(Math.round(a)); return (v < 0 ? "-" : "") + s; }
  function barras(grupos, series) {   // grupos: [{rot, v: [..]}], series: [{nome, cor}]
    var W = 600, H = 230, mt = 22, mb = 40, ml = 8, mr = 8, max = 1;
    grupos.forEach(function (g) { g.v.forEach(function (x) { if (Math.abs(x) > max) max = Math.abs(x); }); });
    var neg = grupos.some(function (g) { return g.v.some(function (x) { return x < 0; }); }), base = neg ? mt + (H - mt - mb) * 0.72 : H - mb, alt = neg ? (H - mt - mb) * 0.72 : H - mt - mb, altN = neg ? (H - mt - mb) * 0.28 : 0;
    var gw = (W - ml - mr) / Math.max(1, grupos.length), bw = Math.min(46, gw / (series.length + 1));
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" role="img" aria-label="Gráfico de barras" style="max-width:640px;display:block"><line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + base + '" y2="' + base + '" stroke="var(--borda)"/>';
    grupos.forEach(function (g, i) {
      var x0 = ml + i * gw + (gw - bw * series.length) / 2;
      g.v.forEach(function (x, k) {
        var h = Math.abs(x) / max * (x < 0 ? altN || alt : alt), y = x < 0 ? base : base - h, xx = x0 + k * bw;
        s += '<rect x="' + xx.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw - 3).toFixed(1) + '" height="' + Math.max(0.5, h).toFixed(1) + '" rx="3" fill="' + (x < 0 ? "var(--critico)" : series[k].cor) + '"/>' +
          '<text x="' + (xx + (bw - 3) / 2).toFixed(1) + '" y="' + (x < 0 ? y + h + 11 : y - 4).toFixed(1) + '" text-anchor="middle" font-size="10" fill="var(--texto2)">' + esc(curto(x)) + "</text>";
      });
      s += '<text x="' + (ml + i * gw + gw / 2).toFixed(1) + '" y="' + (H - 22) + '" text-anchor="middle" font-size="12" font-weight="700" fill="var(--texto)">' + esc(g.rot) + "</text>";
    });
    s += "</svg>" + '<div class="peq" style="display:flex;gap:12px;flex-wrap:wrap;margin-top:4px">' + series.map(function (x) { return '<span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + x.cor + ';margin-right:4px"></span>' + esc(x.nome) + "</span>"; }).join("") + "</div>";
    return s;
  }
  function rosca(fatias) {   // fatias: [{rot, v, cor}]
    var tot = fatias.reduce(function (t, f) { return t + f.v; }, 0), R = 52, C = 2 * Math.PI * R, acc = 0;
    if (!(tot > 0)) return '<div class="peq mudo">Sem gastos no período.</div>';
    var s = '<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><svg viewBox="0 0 140 140" width="150" role="img" aria-label="Gastos por tipo"><g transform="rotate(-90 70 70)">';
    fatias.forEach(function (f) { var d = f.v / tot * C; if (d > 0) s += '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke="' + f.cor + '" stroke-width="24" stroke-dasharray="' + d.toFixed(2) + " " + (C - d).toFixed(2) + '" stroke-dashoffset="' + (-acc).toFixed(2) + '"/>'; acc += d; });
    s += '</g><text x="70" y="66" text-anchor="middle" font-size="10" fill="var(--texto2)">Gastos</text><text x="70" y="82" text-anchor="middle" font-size="12" font-weight="800" fill="var(--texto)">' + esc(curto(tot)) + "</text></svg><div class=\"peq\">" +
      fatias.map(function (f) { return '<div><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + f.cor + ';margin-right:6px"></span>' + esc(f.rot) + ": <b>" + din(f.v) + "</b> (" + (Math.round(f.v / tot * 1000) / 10).toString().replace(".", ",") + "%)</div>"; }).join("") + "</div></div>";
    return s;
  }
  function meses(movs) {   // entrou e saiu mês a mês
    var m = {}; movs.forEach(function (x) { var k = String(x.d).slice(0, 7); m[k] = m[k] || { k: k, e: 0, g: 0 }; if (x.t === "entrada") m[k].e += x.v; else m[k].g += x.v; });
    return Object.keys(m).sort().map(function (k) { return m[k]; });
  }

  // ---------- tela ----------
  function ver(c, ctx) {
    P = ctx;
    carregar().then(function () { desenhar(c); });
  }
  function opcoesObra(m) {
    var ks = {}; (P.S.receitas || []).forEach(function (n) { var k = chaveDe(n); if (k) ks[k] = rotuloDe(n); });
    (P.S.compras || []).concat(P.S.pag || []).forEach(function (x) { var k = chaveDe(x); if (k) ks[k] = rotuloDe(x); });
    return Object.keys(ks).sort(function (a, b) { return norm(ks[a]).localeCompare(norm(ks[b])); }).map(function (k) { return { k: k, nome: ks[k] }; });
  }
  function desenhar(c) {
    var m = montar(), T = m.T, tile = function (rot, v, cor, ds) { return '<div class="ladrilho" style="border-left:4px solid var(--' + cor + ')"><div class="r">' + rot + '</div><div class="v" style="font-size:1.25em">' + din(v) + "</div>" + (ds ? '<div class="d">' + ds + "</div>" : "") + "</div>"; };
    var obras = opcoesObra(), obraNome = filtro.obra ? ((obras.filter(function (o) { return o.k === filtro.obra; })[0] || {}).nome || "") : "";
    var th = function (t, n) { return "<th" + (n ? ' class="num"' : "") + ">" + t + "</th>"; }, pct = function (v) { return v === null ? "—" : (Math.round(v * 10) / 10).toString().replace(".", ",") + "%"; };
    var cs = function (v) { return '<td class="num"' + (v < 0 ? ' style="color:var(--critico)"' : "") + ">" + din(v) + "</td>"; };
    c.innerHTML = '<div class="cab-secao"><h2>📊 Caixa por serviço</h2><span><button id="cx-serv" title="Acrescentar, renomear ou tirar linhas de serviço">⚙ Serviços</button> <button class="prim" id="cx-pdf">📄 PDF do relatório</button></span></div>' +
      '<p class="mudo peq" style="margin-top:-4px">O caixa da empresa separado por linha de serviço: o que <b>entrou</b> (notas recebidas), o que <b>saiu</b> (material, equipe e despesas) e o que <b>sobrou</b>. Escolha uma <b>obra</b> para o relatório de fim de obra.</p>' +
      '<div class="cartao peq" style="padding:10px"><b>De onde vêm os números:</b> tudo é lido das notas e comprovantes que você já coloca no app, sem digitar de novo. <b>Entrou</b>: foto, PDF ou XML da nota de serviço. <b>Material e despesas</b>: foto ou PDF da nota de compra. <b>Equipe</b>: comprovante do Pix. O serviço de cada obra sai do que está escrito nas notas (serviço descrito e itens).<div class="acoes" style="margin-top:6px"><button type="button" class="peq" data-ir="faturamento">📷 Nota de serviço (entrada)</button> <button type="button" class="peq" data-ir="compras">🧾 Nota de compra (saída)</button> <button type="button" class="peq" data-ir="pagamentos">💰 Comprovante da equipe</button></div></div>' +
      '<div class="filtros"><select id="cx-obra" aria-label="Obra"><option value="">Todas as obras</option>' + obras.map(function (o) { return '<option value="' + esc(o.k) + '"' + (o.k === filtro.obra ? " selected" : "") + ">" + esc(o.nome) + "</option>"; }).join("") + "</select>" +
      (filtro.obra ? "" : '<select id="cx-per" aria-label="Período">' + [["mes", "Este mês"], ["mespassado", "Mês passado"], ["ano", "Este ano"], ["tudo", "Tudo"], ["datas", "Escolher datas"]].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === filtro.periodo ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select>" +
        (filtro.periodo === "datas" ? ' <input type="date" id="cx-de" value="' + esc(filtro.de) + '" aria-label="De"> <input type="date" id="cx-ate" value="' + esc(filtro.ate) + '" aria-label="Até">' : "")) + "</div>" +
      '<h3 style="margin:10px 0 4px">' + (filtro.obra ? "Obra: " + esc(obraNome) : "Empresa") + ' <span class="peq mudo">· ' + esc(m.j.txt) + "</span></h3>" +
      '<div class="grade">' + tile("✅ Entrou", T.e, "bom", "notas recebidas") + tile("🧱 Material", T.mat, "pintura") + tile("👷 Equipe", T.eq, "eletrica") + tile("🧾 Despesas", T.desp, "atencao") +
      tile("💵 Sobrou", T.sobra, T.sobra < 0 ? "critico" : "bom", T.margem === null ? "" : "margem " + pct(T.margem)) + (filtro.obra ? "" : tile("👔 Repassado a sócios", T.rep, "atencao", T.apo ? "+ " + din(T.apo) + " que sócio pagou" : "") + tile("🏦 Saldo do caixa", T.saldo, T.saldo < 0 ? "critico" : "bom", "depois dos sócios")) + "</div>" +
      (T.das > 0 ? '<div class="peq mudo">Imposto da empresa (DAS) das notas recebidas: <b>' + din(T.das) + "</b>. Depois dele, o que sobrou é <b>" + din(T.sobra - T.das) + "</b>.</div>" : "") +
      (m.aReceber ? '<div class="aviso">⏳ ' + din(m.aReceber) + " em notas emitidas ainda <b>a receber</b> (não entram no caixa).</div>" : "") +
      '<h3 style="margin:14px 0 4px">Por linha de serviço</h3><div class="tabela-caixa"><table><thead><tr><th>Serviço</th>' + th("Entrou", 1) + th("Material", 1) + th("Equipe", 1) + th("Despesas", 1) + th("Sobrou", 1) + th("Margem", 1) + "</tr></thead><tbody>" +
      m.linhas.map(function (L) {
        return "<tr><td><b>" + esc((L.s.icone || "") + " " + L.s.nome) + "</b></td>" + cs(L.e) + cs(L.mat) + cs(L.eq) + cs(L.desp) + cs(L.sobra) + '<td class="num">' + pct(L.margem) + "</td></tr>";
      }).join("") + '<tr><td><b>Total</b></td>' + cs(T.e) + cs(T.mat) + cs(T.eq) + cs(T.desp) + cs(T.sobra) + '<td class="num">' + pct(T.margem) + "</td></tr></tbody></table></div>" +
      '<h3 style="margin:14px 0 4px">Gráficos</h3><div class="cartao">' + barras(m.linhas.map(function (L) { return { rot: (L.s.icone || "") + " " + L.s.nome, v: [L.e, L.g, L.sobra] }; }), [{ nome: "Entrou", cor: "var(--bom)" }, { nome: "Gastou", cor: "var(--atencao)" }, { nome: "Sobrou", cor: "var(--pintura)" }]) + "</div>" +
      '<div class="cartao"><b>Para onde foi o dinheiro</b><div style="margin-top:8px">' + rosca([{ rot: "Material", v: T.mat, cor: "var(--pintura)" }, { rot: "Equipe", v: T.eq, cor: "var(--eletrica)" }, { rot: "Despesas", v: T.desp, cor: "var(--prim)" }]) + "</div></div>" +
      (function () { var ms = meses(m.movs); return ms.length > 1 ? '<div class="cartao"><b>Mês a mês</b>' + barras(ms.map(function (x) { return { rot: x.k.slice(5) + "/" + x.k.slice(2, 4), v: [x.e, x.g] }; }), [{ nome: "Entrou", cor: "var(--bom)" }, { nome: "Saiu", cor: "var(--atencao)" }]) + "</div>" : ""; })() +
      '<h3 style="margin:14px 0 4px">Obras de cada serviço</h3>' +
      m.linhas.map(function (L) {
        var os = Object.keys(L.obras).map(function (k) { return L.obras[k]; }).sort(function (a, b) { return b.e - a.e || (b.mat + b.eq + b.desp) - (a.mat + a.eq + a.desp); });
        return '<details class="cartao"><summary><b>' + esc((L.s.icone || "") + " " + L.s.nome) + '</b> <span class="peq mudo">· ' + os.length + " obra(s) · sobrou " + din(L.sobra) + "</span></summary>" +
          (os.length ? '<div class="tabela-caixa"><table><thead><tr><th>Obra / cliente</th>' + th("Entrou", 1) + th("Gastou", 1) + th("Sobrou", 1) + "</tr></thead><tbody>" + os.map(function (o) { var g = o.mat + o.eq + o.desp; return "<tr><td>" + esc(o.nome) + "</td>" + cs(o.e) + cs(g) + cs(o.e - g) + "</tr>"; }).join("") + "</tbody></table></div>" : '<div class="peq mudo">Nenhum movimento.</div>') + "</details>";
      }).join("") +
      '<h3 style="margin:14px 0 4px">Em qual serviço cada obra entra</h3><div id="cx-cls"></div>';
    classificacao($("#cx-cls", c), c, m);
    $$("[data-ir]", c).forEach(function (b) { b.onclick = function () { location.hash = b.dataset.ir; }; });
    $("#cx-obra", c).onchange = function () { filtro.obra = this.value; desenhar(c); };
    if ($("#cx-per", c)) $("#cx-per", c).onchange = function () { filtro.periodo = this.value; desenhar(c); };
    if ($("#cx-de", c)) { $("#cx-de", c).onchange = function () { filtro.de = this.value; desenhar(c); }; $("#cx-ate", c).onchange = function () { filtro.ate = this.value; desenhar(c); }; }
    $("#cx-serv", c).onclick = function () { editarServicos(function () { desenhar(c); }); };
    $("#cx-pdf", c).onclick = function () { gerarPdf(m, obraNome, this); };
  }
  function classificacao(box, c, m) {
    var ks = Object.keys(m.porObra).filter(function (k) { return k !== "-"; });
    if (!ks.length) { box.innerHTML = '<div class="cartao vazio">Nenhuma obra com movimento neste período.</div>'; return; }
    box.innerHTML = '<p class="peq mudo">O app sugere sozinho pelo <b>que está escrito nas notas</b> (serviço da nota de serviço e itens das notas de compra). Troque aqui se estiver diferente: vale para <b>todo o caixa</b> daquela obra.</p><div class="tabela-caixa"><table><tbody>' +
      ks.map(function (k) {
        var man = cfg.classe[k] && servico(cfg.classe[k]) ? cfg.classe[k] : "";
        return "<tr><td>" + esc(m.rots[k]) + '</td><td><select data-cl="' + esc(k) + '"><option value="">Automático (' + esc(servico(m.porObra[k]).nome) + ")</option>" + cfg.servicos.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === man ? " selected" : "") + ">" + esc((s.icone || "") + " " + s.nome) + "</option>"; }).join("") + "</select></td></tr>";
      }).join("") + "</tbody></table></div>";
    $$("[data-cl]", box).forEach(function (s) {
      s.onchange = function () { if (s.value) cfg.classe[s.dataset.cl] = s.value; else delete cfg.classe[s.dataset.cl]; guardar(CH_C).then(function () { A.avisar("📊 Serviço da obra salvo", "ok"); desenhar(c); }); };
    });
  }
  function editarServicos(depois) {
    var L = cfg.servicos.map(function (s) { return { id: s.id, nome: s.nome, icone: s.icone || "" }; });
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Cada linha é um caixa separado. Acrescente as que quiser (ex.: Ar-condicionado, Portão eletrônico, Câmeras). Ao tirar uma, as obras dela passam para a última linha da lista.</p><div id="sv-l"></div>' +
      '<div class="acoes"><button type="button" id="sv-add">➕ Nova linha de serviço</button><button class="prim" id="sv-ok">💾 Salvar</button><button id="sv-x">Cancelar</button></div>', { titulo: "⚙ Linhas de serviço do caixa", larga: true, fixa: true, semRascunho: true });
    var el = j.el;
    function des() {
      $("#sv-l", el).innerHTML = L.map(function (s, i) { return '<div class="linha" style="gap:6px;margin:4px 0"><input data-i="' + i + '" data-k="icone" value="' + esc(s.icone) + '" maxlength="4" style="width:56px" aria-label="Ícone"><input data-i="' + i + '" data-k="nome" value="' + esc(s.nome) + '" maxlength="40" style="flex:1" aria-label="Nome"><button type="button" class="peq perigo" data-del="' + i + '" ' + (L.length <= 1 ? "disabled" : "") + ">✕</button></div>"; }).join("");
      $$("[data-k]", el).forEach(function (x) { x.oninput = function () { L[Number(x.dataset.i)][x.dataset.k] = x.value; }; });
      $$("[data-del]", el).forEach(function (b) { b.onclick = function () { L.splice(Number(b.dataset.del), 1); des(); }; });
    }
    des();
    $("#sv-add", el).onclick = function () { L.push({ id: "s" + Date.now().toString(36), nome: "", icone: "🔧" }); des(); };
    $("#sv-x", el).onclick = function () { j.fechar(); };
    $("#sv-ok", el).onclick = function () {
      var ok = L.filter(function (s) { return String(s.nome).trim(); }); if (!ok.length) { A.avisar("Deixe pelo menos uma linha de serviço.", "erro"); return; }
      var nomes = {}; for (var i = 0; i < ok.length; i++) { var n = semAc(ok[i].nome).trim(); if (nomes[n]) { A.avisar("Há dois serviços com o nome “" + ok[i].nome + "”.", "erro"); return; } nomes[n] = 1; }
      cfg.servicos = ok.map(function (s) { return { id: s.id, nome: String(s.nome).replace(/\s+/g, " ").trim(), icone: String(s.icone || "").trim() }; });
      Object.keys(cfg.classe).forEach(function (k) { if (!servico(cfg.classe[k])) delete cfg.classe[k]; });
      Promise.all([guardar(CH_S), guardar(CH_C)]).then(function () { j.fechar(); A.avisar("📊 Linhas de serviço salvas", "ok"); depois(); });
    };
  }

  // ---------- PDF do relatório (resumo, tabela e gráfico de barras) ----------
  function gerarPdf(m, obraNome, btn) {
    A.ocupado(btn, true, "Gerando...");
    P.carregarJsPdf().then(function (JsPDF) {
      var d = new JsPDF({ unit: "mm", format: "a4" }), E = (A.CFG && A.CFG.EMPRESA) || {}, y = 16, W = 210, ML = 14, T = m.T;
      var tx = function (t, x, yy, o) { d.text(String(t), x, yy, o || {}); }, brl = function (v) { return din(v).replace(/ /g, " "); };
      d.setFont("helvetica", "bold"); d.setFontSize(15); tx((E.nome || "AGE Elétrica e Pintura") + " - Relatório de caixa", ML, y); y += 7;
      d.setFont("helvetica", "normal"); d.setFontSize(10); tx((obraNome ? "Obra: " + obraNome : "Empresa") + " · " + m.j.txt + " · gerado em " + A.dataSimples(A.isoLocal(new Date())), ML, y); y += 8;
      d.setFont("helvetica", "bold"); d.setFontSize(11); tx("Resumo", ML, y); y += 6; d.setFont("helvetica", "normal"); d.setFontSize(10);
      [["Entrou (notas recebidas)", T.e], ["Material", T.mat], ["Equipe", T.eq], ["Despesas", T.desp], ["Sobrou", T.sobra]].concat(obraNome ? [] : [["Repassado a sócios", T.rep], ["Saldo do caixa (depois dos sócios)", T.saldo]]).forEach(function (l) { tx(l[0], ML, y); tx(brl(l[1]), 120, y, { align: "right" }); y += 5.2; });
      y += 4; d.setFont("helvetica", "bold"); tx("Por linha de serviço", ML, y); y += 6;
      var cols = [ML, 60, 88, 116, 144, 172]; d.setFontSize(9);
      ["Serviço", "Entrou", "Material", "Equipe", "Despesas", "Sobrou"].forEach(function (h, i) { tx(h, i === 0 ? cols[0] : cols[i] + 22, y, i === 0 ? {} : { align: "right" }); }); y += 1.5; d.line(ML, y, W - ML, y); y += 4.5; d.setFont("helvetica", "normal");
      m.linhas.concat([{ s: { nome: "Total", icone: "" }, e: T.e, mat: T.mat, eq: T.eq, desp: T.desp, sobra: T.sobra }]).forEach(function (L) {
        if (y > 270) { d.addPage(); y = 16; }
        if (L.s.nome === "Total") d.setFont("helvetica", "bold");
        tx(L.s.nome, cols[0], y); [L.e, L.mat, L.eq, L.desp, L.sobra].forEach(function (v, i) { tx(brl(v), cols[i + 1] + 22, y, { align: "right" }); }); y += 5.2;
      });
      // gráfico de barras: entrou, gastou e sobrou por linha de serviço
      y += 6; if (y > 215) { d.addPage(); y = 16; }
      d.setFont("helvetica", "bold"); d.setFontSize(11); tx("Gráfico", ML, y); y += 5;
      var gx = ML, gw = W - 2 * ML, gh = 48, base = y + gh, max = 1;
      m.linhas.forEach(function (L) { [L.e, L.g, L.sobra].forEach(function (v) { if (Math.abs(v) > max) max = Math.abs(v); }); });
      d.setDrawColor(150); d.line(gx, base, gx + gw, base);
      var cores = [[18, 129, 58], [220, 150, 20], [31, 98, 208]], gl = gw / Math.max(1, m.linhas.length), bw = Math.min(14, gl / 4);
      d.setFontSize(8); d.setFont("helvetica", "normal");
      m.linhas.forEach(function (L, i) {
        [L.e, L.g, L.sobra].forEach(function (v, k) {
          var h = Math.abs(v) / max * gh, x = gx + i * gl + (gl - bw * 3) / 2 + k * bw; d.setFillColor.apply(d, v < 0 ? [198, 40, 40] : cores[k]);
          d.rect(x, v < 0 ? base : base - h, bw - 1, Math.max(0.3, h), "F"); tx(curto(v), x + (bw - 1) / 2, v < 0 ? base + h + 3 : base - h - 1, { align: "center" });
        });
        tx(L.s.nome, gx + i * gl + gl / 2, base + 8, { align: "center" });
      });
      y = base + 14; ["Entrou", "Gastou", "Sobrou"].forEach(function (n, k) { d.setFillColor.apply(d, cores[k]); d.rect(ML + k * 32, y - 3, 3, 3, "F"); tx(n, ML + k * 32 + 5, y); });
      if (obraNome) {   // relatório de fim de obra: lista do que entrou e saiu
        y += 10; d.setFont("helvetica", "bold"); d.setFontSize(11); tx("Movimentos da obra", ML, y); y += 6; d.setFontSize(8.5); d.setFont("helvetica", "normal");
        var nomes = { entrada: "Entrou", material: "Material", equipe: "Equipe", despesa: "Despesa" };
        m.movs.slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; }).forEach(function (x) {
          if (y > 280) { d.addPage(); y = 16; }
          tx(A.dataSimples(x.d), ML, y); tx(nomes[x.t], ML + 24, y); tx(String(x.desc || "").slice(0, 60), ML + 46, y); tx((x.t === "entrada" ? "+ " : "- ") + brl(x.v), W - ML, y, { align: "right" }); y += 4.6;
        });
      }
      d.save("Relatorio-de-caixa" + (obraNome ? "-" + semAc(obraNome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "") + ".pdf");
      A.ocupado(btn, false); A.avisar("📄 PDF do relatório gerado", "ok");
    }).catch(function (e) { A.ocupado(btn, false); A.avisar(A.msgErro ? A.msgErro(e) : e.message, "erro"); });
  }

  window.AGE_CXS = { ver: ver, montar: function (ctx) { P = ctx; return carregar().then(montar); } };
})();
