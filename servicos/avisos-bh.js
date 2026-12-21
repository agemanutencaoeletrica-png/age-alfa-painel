// Painel do dono — 📬 AVISOS DO BH: pagamentos (PIX/depósito/boleto) e pedidos de emissão de nota que o BH manda (e-mail/WhatsApp).
// Você cola o texto da tabela (ou envia o print/PDF) e o app separa as linhas da AGE, guarda com todos os detalhes
// (vencimento, valor, fornecedor, nota, forma de pagamento), compara com as notas emitidas (💼 Notas e resultado)
// e avisa na tela Hoje o que vence, o que já caiu e as notas que o BH está pedindo.
// Guarda em app_config (chave avisos_bh): não precisa rodar SQL. Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, itens = null, existe = false, carregando = false, filtro = "abertos";
  var CH = "avisos_bh", LOCAL = "age_avisos_bh";

  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function din(v) { return A.dinheiro(r2(v)); }
  function sa(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase(); }
  function dataBr(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || ""); }
  function numNota(t) { var d = String(t || "").replace(/\D/g, "").replace(/^0+/, ""); return d; }
  function hoje() { return A.isoLocal(new Date()); }

  // ---------------- leitura do texto ----------------
  var RE_VAL = /(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d)/;
  var RE_DATA = /(?:^|[^\d])(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?(?![\d,])/;
  var RE_FORMA = /\b(PIX|DEPOSITO|BOLETO|TED|DOC|TRANSFERENCIA|DADOS)\b/;
  // linha do próprio prestador: CNPJ ou nome (config.js → IDENTIDADE; padrão = AGE)
  function ehAge(t) {
    var s = sa(t), id = (A.CFG && A.CFG.IDENTIDADE) || {}, cnpj = String(id.cnpj || "").replace(/\D/g, "");
    if (cnpj.length === 14 && s.replace(/\D/g, "").indexOf(cnpj) >= 0) return true;
    var nomes = (id.nomes || []).map(function (n) { return sa(n).trim(); }).filter(Boolean), pal = (id.palavras || []).map(sa).filter(Boolean);
    return nomes.some(function (n) {
      var re = new RegExp("\\b" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b");
      return re.test(s) && (!pal.length || pal.some(function (w) { return s.indexOf(w) >= 0; }));
    });
  }
  function isoDe(dd, mm, aa) {
    var d = Number(dd), m = Number(mm), a = aa ? Number(aa) : new Date().getFullYear();
    if (aa && String(aa).length === 2) a += 2000;
    if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return "";
    if (!aa) { var hj = new Date(), lim = new Date(hj.getFullYear(), hj.getMonth(), hj.getDate() - 60), c = new Date(a, m - 1, d); if (c < lim) a += 1; }   // "04/01" lido em dezembro = janeiro do ano que vem
    return a + "-" + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d;
  }
  // separa uma linha em células (tabulação, | ou 2+ espaços)
  function celulas(l) {
    var c = l.indexOf("\t") >= 0 ? l.split("\t") : l.indexOf("|") >= 0 ? l.split("|") : l.split(/\s{2,}/);
    return c.map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function lerLinha(l, modo) {
    var t = l.trim(); if (!t) return null;
    var s = sa(t);
    if (/^(VCTO|VENCIMENTO|PREVISTO|PROTOCOLO|FORNECEDOR|PRESTADORES? NAO|DATA\b)/.test(s) && !RE_VAL.test(t)) return null; // cabeçalho
    var cel = celulas(t);
    var dm = t.match(RE_DATA), vm = t.match(RE_VAL), fm = sa(t).match(RE_FORMA);
    var vcto = dm ? isoDe(dm[1], dm[2], dm[3]) : "";
    var valor = vm ? Number(vm[1].replace(/\./g, "").replace(",", ".")) : 0;
    var forma = fm ? (fm[1] === "DADOS" ? "Depósito/PIX (dados)" : fm[1] === "DEPOSITO" ? "Depósito" : fm[1][0] + fm[1].slice(1).toLowerCase()) : "";
    // fornecedor: a célula mais "texto" (com letras e sem ser data/valor/forma)
    var forn = cel.filter(function (x) { return /[A-Za-zÀ-ú]{3,}/.test(x) && !RE_VAL.test(x) && !/^(PIX|DEPOSITO|BOLETO|TED|DOC|DADOS)$/.test(sa(x)); })
      .sort(function (a, b) { return b.length - a.length; })[0] || "";
    if (cel.length < 2) forn = t.replace(RE_VAL, " ").replace(/(?:^|\s)\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?(?=\s|$)/g, " ").replace(/\b(PIX|DEPOSITO|BOLETO|DADOS)\b/ig, " ").replace(/\s+/g, " ").trim();
    // nota: "NF 123", "nota: 123" ou a célula só de dígitos (3 a 9) que não seja código do fornecedor
    var nm = t.match(/\b(?:NF-?E?|NOTA(?: FISCAL)?|N[º°o]\.?)\s*[:\-]?\s*(\d{1,9})\b/i), nota = nm ? nm[1] : "";
    if (!nota) {
      var so = cel.filter(function (x) { return /^\d{2,9}$/.test(x); });
      if (so.length) nota = so[so.length - 1];
    }
    if (!vcto && !valor && !nota && !forn) return null;
    var tipo = modo || ((valor && (forma || vcto)) ? "pag" : "nota");
    if (!modo && /N[AÃ]O LAN[CÇ]ADO|PEDIDO.*NOTA|EMITIR|EMISS/i.test(t)) tipo = "nota";
    // chamados citados (nº do portal com 6+ dígitos fora do nome/código do fornecedor)
    var chamados = (t.replace(forn, " ").match(/\b\d{6,9}\b/g) || []).filter(function (x) { return x !== nota; });
    return { tipo: tipo, vcto: vcto, valor: r2(valor), fornecedor: forn.slice(0, 200), nota: nota, forma: forma, chamados: chamados.slice(0, 6), texto: t.slice(0, 400), age: ehAge(t) };
  }
  // Relatório do SAS ERP "Protocolo de Documentos (Despesa)": Loja | Dt. Entrada | Dt. Emissão | Núm. Doc | Fornec. | Razão Social | Dt. Venc | Valor
  // Foto, PDF ou texto colado. A leitura de foto (OCR) erra letras/números e junta palavras, então o leitor é tolerante:
  // ancora nas duas datas do começo da linha, corrige O/I/S/B nos números, aceita a Razão Social sem espaços e,
  // se a Dt. Venc. não sair legível, usa o período do cabeçalho do relatório (quando é um dia só).
  var OCRNUM = { O: "0", Q: "0", D: "0", C: "0", I: "1", L: "1", S: "5", B: "8", Z: "2" };
  function numFix(t) { return String(t || "").toUpperCase().replace(/[OQDCILSBZ]/g, function (c) { return OCRNUM[c]; }); }
  function dataTok(t) {   // "05/05/2026" (aceita , ou . no lugar de / e letras no lugar de dígitos) → iso ou ""
    var m = numFix(t).replace(/[,.]/g, "/").match(/^(\d{1,2})\/(\d{2})\/(\d{4})$/);
    return m ? isoDe(m[1], m[2], m[3]) : "";
  }
  function periodoDe(l) {   // "Período: 26/05/2026 à 27/05/2026" → {ini, fim}
    if (!/PER[IÍ]ODO|VENCIMENTO/i.test(l)) return null;
    var d = String(l).match(/\d{2}\/\d{2}\/\d{4}/g);
    if (!d || d.length < 2) return null;
    var a = dataTok(d[0]), b2 = dataTok(d[1]);
    return a && b2 ? { ini: a, fim: b2 } : null;
  }
  function squash(t) { return sa(t).replace(/[^A-Z0-9]/g, ""); }
  function ehAgeJunto(t) {   // razão social lida sem espaços ("AGESOLUCOESEMANUTENCOES...")
    var id = (A.CFG && A.CFG.IDENTIDADE) || {}, q = squash(t);
    var nomes = (id.nomes || []).map(squash).filter(Boolean), pal = (id.palavras || []).map(squash).filter(Boolean);
    return ehAge(t) || nomes.some(function (n) { return q.indexOf(n) === 0 && (!pal.length || pal.some(function (w) { return q.indexOf(w) >= 0; })); });
  }
  function lerLinhaDespesa(l, per) {
    var s = String(l || "").replace(/[|¦“”"'*;:=—–·º»«_~^]+/g, " ").replace(/(^|\s)[.,\-]+(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
    if (!s) return null;
    var tk = s.split(" ").map(function (x) { return x.replace(/^[.,\-]+|[.,\-]+$/g, "") || x; }), d1 = -1, i;
    for (i = 0; i < Math.min(tk.length - 1, 4); i++) if (dataTok(tk[i]) && dataTok(tk[i + 1])) { d1 = i; break; }
    if (d1 < 0) return null;
    var loja = d1 === 1 && /^\d{1,4}$/.test(tk[0]) ? tk[0] : (d1 === 0 ? "" : tk.slice(0, d1).join("").replace(/\D/g, "").slice(0, 4));
    var j = d1 + 2, doc = numFix(tk[j] || ""), nota = "", confira = false;
    if (/^\d{6,12}$/.test(doc)) { nota = numNota(doc) || doc; j++; if (doc.length !== 9) confira = true; } else { confira = true; }   // o Núm. Doc do relatório tem 9 dígitos
    var cod = numFix(tk[j] || ""), codForn = "";
    if (/^\d{4,7}$/.test(cod)) { codForn = cod; j++; }
    var resto = tk.slice(j).join(" "), venc = "", valor = 0;
    var mv = resto.match(/^(.*?)\s*(\d{1,2}[\/.,]\d{2}[\/.,]\d{4}|\d{1,2}[\/.,]\d{2}[\/.,]\s?\d{2,4})(?:\s+(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}))?\s*$/);
    var razao = resto;
    if (mv) { razao = mv[1]; venc = dataTok(mv[2].replace(/\s/g, "")); if (mv[3]) valor = Number(mv[3].replace(/\./g, "").replace(",", ".")); }
    razao = razao.replace(/\s+[.,\-]+\s*$/g, "").trim();
    if ((razao.match(/[A-Za-zÀ-ú]/g) || []).length < 4) return null;
    // vencimento: nunca vem antes da entrada (ano errado do OCR é corrigido pelo ano da entrada); ilegível → dia do período do cabeçalho (se for um só e válido)
    var entr = dataTok(tk[d1]);
    if (venc && entr && venc < entr) { var alt = entr.slice(0, 4) + venc.slice(4); if (alt >= entr) venc = alt; else confira = true; }
    if (!venc) { if (per && per.ini === per.fim && (!entr || per.ini >= entr)) venc = per.ini; else confira = true; }
    return { tipo: "nota", vcto: venc, valor: r2(valor), fornecedor: razao.slice(0, 200), nota: nota, doc: /^\d{6,12}$/.test(doc) ? doc : "", loja: loja, codForn: codForn, entrada: entr, emissao: dataTok(tk[d1 + 1]), forma: "", chamados: [],
      texto: s.slice(0, 400), age: ehAgeJunto(razao), confira: confira, semVcto: !venc };
  }
  function lerDespesa(txt) {
    var out = [], ult = null, per = null, falhas = [];
    String(txt || "").split(/\r?\n/).forEach(function (l) {
      var pd = periodoDe(l); if (pd) { per = pd; return; }
      var r = lerLinhaDespesa(l, per);
      if (r) { out.push(r); ult = r; return; }
      var so = String(l).trim().match(/^(\d{1,2}[\/.]\d{2}[\/.]\d{4})$/);   // vencimento caído sozinho na linha de baixo (foto torta)
      if (so && ult && ult.semVcto && dataTok(so[1])) { ult.vcto = dataTok(so[1]); ult.semVcto = false; return; }
      if (/\d{5}/.test(l) && ehAgeJunto(l)) falhas.push(String(l).trim());
    });
    out.falhas = falhas;
    return out;
  }
  function lerTexto(txt) {
    var rd = lerDespesa(txt);
    if (rd.length) return rd;
    var modo = "", out = [], tem = 0;
    String(txt || "").split(/\r?\n/).forEach(function (l) {
      var s = sa(l);
      if (/PROTOCOLO|DEPOSITOS? ?\/? ?PIX|ENTREGUES? AO SETOR|CONTAS A PAGAR/.test(s) && !RE_VAL.test(l)) { modo = "pag"; return; }
      if (/PRESTADORES? NAO LANCADOS?|PEDIDOS? DE NOTA|EMISSAO DE NOTA/.test(s) && !RE_VAL.test(l)) { modo = "nota"; return; }
      var r = lerLinha(l, modo); if (r) { out.push(r); tem++; }
    });
    return out;
  }
  function chaveDe(r) { return [r.tipo, r.vcto, r.valor, numNota(r.nota), r.loja || "", sa(r.fornecedor).replace(/[^A-Z0-9]/g, "").slice(0, 30)].join("|"); }

  // ---------------- comunicados (avisos sem valor/nota: horário de Natal, recesso...) somem depois da data ----------------
  function ehComunicado(it) { return !!it && it.tipo === "nota" && !it.valor && !it.nota && !it.doc && !it.loja && !it.codForn && !(it.chamados || []).length; }
  function somaDias(iso, n) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return A.isoLocal(d); }
  function dataDe(it) {   // data do comunicado; "04/01" guardado em dezembro (sem ano) é janeiro do ano seguinte
    if (!it.vcto) return "";
    if (it.em && it.vcto < somaDias(it.em, -30) && !/\b20\d\d\b/.test(String(it.texto || ""))) return (Number(it.vcto.slice(0, 4)) + 1) + it.vcto.slice(4);
    return it.vcto;
  }
  function grupoDe(it) { return it.lote || it.em || ""; }
  function expiraEm(it, lista) {   // último dia em que o comunicado ainda vale ("" = não é comunicado)
    if (!ehComunicado(it)) return "";
    var v = dataDe(it); if (v) return v;
    var mx = "", g = grupoDe(it);   // sem data própria: vale até a última data da mesma colagem
    (lista || []).forEach(function (x) { if (ehComunicado(x) && grupoDe(x) === g) { var y = dataDe(x); if (y > mx) mx = y; } });
    return mx || somaDias(it.em || hoje(), 7);
  }
  function limpar() {   // apaga os comunicados cujo prazo já passou; devolve quantos saíram
    if (!itens) return 0;
    var h = hoje(), lista = itens, antes = lista.length;
    itens = lista.filter(function (i) { var e = expiraEm(i, lista); return !(e && e < h); });
    var n = antes - itens.length;
    if (n > 0) gravar().catch(function () { /* fica só neste aparelho */ });
    return n;
  }

  // ---------------- guardar / carregar ----------------
  function carregar(depois) {
    if (carregando) return; carregando = true;
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      existe = !!c;
      itens = c && c.valor && Array.isArray(c.valor.itens) ? c.valor.itens : null;
      if (!itens) { try { itens = JSON.parse(localStorage.getItem(LOCAL) || "[]"); } catch (e) { itens = []; } }
    }).catch(function () { try { itens = JSON.parse(localStorage.getItem(LOCAL) || "[]"); } catch (e) { itens = []; } })
      .then(function () { carregando = false; limpar(); depois(); menu(); });
  }
  function menu() { if (window.AGE_REDESENHAR_ABAS) window.AGE_REDESENHAR_ABAS(); }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(itens)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: { itens: itens }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existe = true; menu(); });
  }

  // ---------------- cruzamento com notas e chamados ----------------
  function notaDe(it) {
    var n = numNota(it.nota); if (!n) return null;
    return (P.S.receitas || []).filter(function (x) { return numNota(x.numero_nota) === n; })[0] || null;
  }
  function obraDe(it) {
    var ch = it.chamados || [];
    return (P.S.obras || []).filter(function (o) { return o.chamado && ch.indexOf(String(o.chamado)) >= 0; })[0] || null;
  }
  function situacao(it) {
    var h = hoje();
    if (it.tipo === "nota") return it.visto ? { t: "✅ nota emitida/avisada", c: "bom" } : { t: "🧾 emitir nota", c: "critico" };
    if (it.visto) return { t: "💰 conferido", c: "bom" };
    if (!it.vcto) return { t: "⏳ sem data", c: "atencao" };
    if (it.vcto < h) return { t: "📥 já deveria ter caído", c: "atencao" };
    if (it.vcto === h) return { t: "📥 cai hoje", c: "critico" };
    return { t: "⏳ vence " + dataBr(it.vcto).slice(0, 5), c: "prim" };
  }

  // ---------------- aviso na tela Hoje ----------------
  function aviso(el, ctx) {
    if (!el) return; P = ctx;
    var mostrar = function () {
      limpar();
      var ab = (itens || []).filter(function (i) { return !i.visto && !ehComunicado(i); });
      if (!ab.length) { el.innerHTML = ""; return; }
      var h = hoje(), np = ab.filter(function (i) { return i.tipo === "nota"; }), pg = ab.filter(function (i) { return i.tipo === "pag"; });
      var hojeP = pg.filter(function (i) { return i.vcto && i.vcto <= h; }), tot = 0; hojeP.forEach(function (i) { tot += i.valor; });
      var tx = [];
      if (np.length) tx.push("🧾 <b>" + np.length + "</b> pedido(s) de nota do BH para emitir");
      if (pg.length) tx.push("💰 <b>" + pg.length + "</b> pagamento(s) do BH a conferir" + (hojeP.length ? " (" + hojeP.length + " já vencido(s)/hoje: " + din(tot) + ")" : ""));
      el.innerHTML = '<div class="aviso" style="margin-bottom:12px;cursor:pointer" id="bh-av" role="button" tabindex="0">📬 ' + tx.join(" · ") + ' <span class="peq mudo">— toque para abrir</span></div>';
      var go = function () { location.hash = "#avisosbh"; };
      $("#bh-av", el).onclick = go;
    };
    if (itens === null) carregar(mostrar); else mostrar();
  }

  // ---------------- tela ----------------
  function ver(c, ctx) {
    P = ctx;
    if (itens === null) { c.innerHTML = '<div class="cartao vazio">Carregando os avisos...</div>'; carregar(function () { ver(c, P); }); return; }
    limpar();
    var h = hoje(), lista = itens.slice().sort(function (a, b) { return (a.vcto || "9999") < (b.vcto || "9999") ? -1 : 1; });
    var f = filtro;
    lista = lista.filter(function (i) { return f === "todos" || (f === "abertos" ? !i.visto : f === "pag" ? i.tipo === "pag" : f === "nota" ? i.tipo === "nota" && !ehComunicado(i) : f === "com" ? ehComunicado(i) : i.visto); });
    var nAb = itens.filter(function (i) { return !i.visto; }).length, nCom = itens.filter(ehComunicado).length;
    var linhas = lista.map(function (i) {
      var com = ehComunicado(i), s = com ? { t: "📢 comunicado · some após " + dataBr(expiraEm(i, itens)).slice(0, 5), c: "atencao" } : situacao(i), nf = notaDe(i), ob = obraDe(i);
      var det = [];
      if (i.loja) det.push("loja " + esc(i.loja));
      if (i.doc) det.push("Núm. Doc " + esc(i.doc)); else if (i.nota) det.push("NF " + esc(i.nota));
      if (i.codForn) det.push("Fornec. " + esc(i.codForn));
      if (i.emissao) det.push("emitido " + dataBr(i.emissao).slice(0, 5));
      if (i.entrada) det.push("entrou " + dataBr(i.entrada).slice(0, 5));
      if (i.forma) det.push(esc(i.forma));
      if (ob) det.push("chamado " + esc(ob.chamado) + " · " + esc(ob.cliente || ""));
      else if ((i.chamados || []).length) det.push("chamado " + esc(i.chamados.join(", ")));
      var cruz = "";
      if (i.tipo === "pag" && i.nota) cruz = nf ? (nf.recebido ? '<span class="selo bom">nota ' + esc(nf.numero_nota) + " já marcada como recebida</span>" : '<button class="peq" data-av-rec="' + esc(i.id) + '">✅ Marcar a nota ' + esc(nf.numero_nota) + " como recebida</button>") : '<span class="selo atencao">nota ' + esc(i.nota) + " não encontrada em 💼 Notas</span>";
      if (i.tipo === "nota" && ob) cruz = '<span class="peq mudo">serviço lançado em Serviços BH</span>';
      else if (i.tipo === "nota" && i.nota && nf) cruz = '<span class="selo bom">nota ' + esc(nf.numero_nota) + " já lançada em 💼 Notas e resultado</span>";
      return '<div class="cartao" style="margin:6px 0"><div class="linha" style="justify-content:space-between;gap:8px"><b>' + (i.tipo === "pag" ? "💰 " : com ? "📢 " : "🧾 ") + esc(i.fornecedor || "(sem nome)") + '</b><span class="selo ' + s.c + '">' + s.t + "</span></div>" +
        '<div class="peq">' + (i.vcto ? (com ? "Data <b>" : "Vcto <b>") + dataBr(com ? dataDe(i) : i.vcto) + "</b> · " : "") + (i.valor ? "<b>" + din(i.valor) + "</b> · " : "") + det.join(" · ") + "</div>" +
        (cruz ? '<div style="margin-top:4px">' + cruz + "</div>" : "") +
        '<div class="linha" style="gap:6px;margin-top:6px"><button class="peq" data-av-ok="' + esc(i.id) + '">' + (i.visto ? "↩ Reabrir" : com ? "✔ Li" : i.tipo === "nota" ? "✔ Já emiti" : "✔ Conferido") + '</button><button class="peq" data-av-det="' + esc(i.id) + '">🔎 Texto original</button><button class="peq perigo" data-av-del="' + esc(i.id) + '">🗑</button></div></div>';
    }).join("");
    c.innerHTML = '<div class="cab-secao"><h2>📬 Avisos do BH</h2><span><button class="prim" id="av-novo">➕ Colar / enviar aviso</button></span></div>' +
      '<p class="mudo peq" style="margin-top:-4px">Cole aqui o texto da tabela que o BH envia (pagamentos, depósitos, PIX, pedidos de nota) ou envie o print/PDF. O app separa as linhas da AGE, guarda os detalhes e avisa na tela <b>Hoje</b>.</p>' +
      '<div class="linha" style="gap:6px;flex-wrap:wrap;margin:6px 0">' + [["abertos", "Em aberto (" + nAb + ")"], ["pag", "💰 Pagamentos"], ["nota", "🧾 Pedidos de nota"], ["com", "📢 Comunicados (" + nCom + ")"], ["feitos", "Conferidos"], ["todos", "Todos"]].map(function (x) { return '<button class="peq' + (f === x[0] ? " prim" : "") + '" data-av-f="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      (linhas || '<div class="cartao vazio">Nada por aqui' + (itens.length ? " neste filtro" : " ainda: toque em “Colar / enviar aviso”") + ".</div>");
    $("#av-novo", c).onclick = function () { novo(c); };
    $$("[data-av-f]", c).forEach(function (b) { b.onclick = function () { filtro = b.dataset.avF; ver(c, P); }; });
    var acha = function (id) { return itens.filter(function (x) { return x.id === id; })[0]; };
    $$("[data-av-ok]", c).forEach(function (b) { b.onclick = function () { var i = acha(b.dataset.avOk); i.visto = !i.visto; gravar().catch(P.falhou); ver(c, P); }; });
    $$("[data-av-del]", c).forEach(function (b) { b.onclick = function () { if (!A.confirmar("Apagar este aviso?")) return; itens = itens.filter(function (x) { return x.id !== b.dataset.avDel; }); gravar().catch(P.falhou); ver(c, P); }; });
    $$("[data-av-det]", c).forEach(function (b) { b.onclick = function () { var i = acha(b.dataset.avDet); A.janela('<pre style="white-space:pre-wrap;font-size:.85em">' + esc(i.texto || "") + "</pre>", { titulo: "Texto original" }); }; });
    $$("[data-av-rec]", c).forEach(function (b) {
      b.onclick = function () {
        var i = acha(b.dataset.avRec), nf = notaDe(i); if (!nf) return;
        if (!A.confirmar("Marcar a nota " + nf.numero_nota + " como recebida em " + dataBr(i.vcto || h) + " (" + din(i.valor) + ")?")) return;
        A.ocupado(b, true, "Salvando...");
        P.q(P.sb.from("receitas").update({ recebido: true, recebido_em: i.vcto || h, valor_recebido: i.valor || null }).eq("id", nf.id).select().single())
          .then(function (n) { P.trocar(P.S.receitas, n); i.visto = true; return gravar(); }).then(function () { A.avisar("Nota marcada como recebida", "ok"); ver(c, P); })
          .catch(function (e) { A.ocupado(b, false); P.falhou(e); });
      };
    });
  }

  function novo(c, inicial) {
    var j = A.janela('<label for="av-txt">Cole o texto do aviso (e-mail, planilha ou WhatsApp)</label><textarea id="av-txt" rows="8" placeholder="Ex.: 10/12/2026  R$ 1.250,00  AGE SOLUÇÕES E MANUTENÇÕES ELÉTRICAS E CIVIL  12345  PIX"></textarea>' +
      '<div class="linha" style="gap:6px;margin:6px 0"><button id="av-arq">📷 Enviar print / PDF</button><input id="av-f" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.txt" multiple style="display:none"><span class="peq mudo" id="av-st"></span></div>' +
      '<div class="acoes"><button class="prim" id="av-ler">🔍 Ler e conferir</button><button id="av-x">Cancelar</button></div><div id="av-prev"></div>', { titulo: "📬 Novo aviso do BH", larga: true, fixa: true });
    var el = j.el;
    $("#av-x", el).onclick = function () { j.fechar(); };
    $("#av-arq", el).onclick = function () { $("#av-f", el).click(); };
    $("#av-f", el).onchange = function () {
      var fs = Array.prototype.slice.call(this.files || []), st = $("#av-st", el), txt = $("#av-txt", el);
      if (!fs.length) return;
      if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) { A.avisar("Leitor de arquivos indisponível. Cole o texto.", "erro"); return; }
      fs.reduce(function (pr, f, n) {
        return pr.then(function () { st.textContent = "📖 Lendo " + (n + 1) + " de " + fs.length + "... (a 1ª vez demora)"; return window.AGE_PAG.lerArquivo(f, { psm: "6" }); })
          .then(function (r) { txt.value += (txt.value ? "\n" : "") + (r.texto || ""); }, function (e) { A.avisar(A.msgErro(e), "erro"); });
      }, Promise.resolve()).then(function () { st.textContent = "Leitura pronta. Confira o texto e toque em Ler e conferir."; });
    };
    var ler = $("#av-ler", el).onclick = function () {
      var rs = lerTexto($("#av-txt", el).value), prev = $("#av-prev", el);
      if (!rs.length) { prev.innerHTML = '<div class="aviso erro">Não encontrei linhas com valor, data ou nota. Cole a tabela como aparece no e-mail.</div>'; return; }
      var temAge = rs.some(function (r) { return r.age; });
      var chaves = {}; itens.forEach(function (i) { chaves[chaveDe(i)] = 1; });
      var falhas = rs.falhas || [], nConf = rs.filter(function (r) { return r.confira; }).length;
      prev.innerHTML = (falhas.length ? '<div class="aviso erro" style="margin-top:8px">⚠ ' + falhas.length + " linha(s) com o nome da AGE não puderam ser lidas (foto borrada ou cortada). Corrija no texto acima e toque em Ler de novo:<br>" + falhas.map(esc).join("<br>") + "</div>" : "") +
        (nConf ? '<div class="aviso" style="margin-top:8px">🔎 ' + nConf + " linha(s) marcadas “conferir” (nº da nota ou vencimento ilegível). A leitura de foto depende da qualidade da imagem; com o PDF do relatório sai sem erro.</div>" : "") +
        '<h4 style="margin:10px 0 4px">Linhas lidas (' + rs.length + ")</h4><p class='peq mudo'>" + (temAge ? "As linhas da AGE já vêm marcadas." : "Nenhuma linha traz o nome da AGE; marque as que são suas (se o BH mandou só as suas, use “marcar todas”).") + '</p>' +
        '<div class="linha" style="gap:6px"><button class="peq" id="av-todas">marcar todas</button><button class="peq" id="av-nenhuma">desmarcar</button></div><div class="tabela-caixa"><table><thead><tr><th></th><th>Tipo</th><th>Vcto</th><th class="num">Valor</th><th>Fornecedor</th><th>Nota</th><th>Detalhes</th></tr></thead><tbody>' +
        rs.map(function (r, n) {
          var rep = chaves[chaveDe(r)];
          return "<tr" + (rep ? ' style="opacity:.5"' : "") + '><td><input type="checkbox" data-av-sel="' + n + '"' + ((temAge ? r.age : !rep && rs.length <= 1) && !rep ? " checked" : "") + (rep ? " disabled" : "") + "></td><td>" + (r.tipo === "pag" ? "💰" : "🧾") + "</td><td>" + dataBr(r.vcto) + '</td><td class="num">' + (r.valor ? din(r.valor) : "") + "</td><td>" + esc(r.fornecedor) + (r.age ? ' <span class="selo bom">AGE</span>' : "") + (r.confira ? ' <span class="selo atencao" title="Número da nota ou vencimento ilegível na foto: confira no texto lido">conferir</span>' : "") + (rep ? ' <span class="selo">já guardada</span>' : "") + "</td><td>" + esc(r.doc || r.nota) + "</td><td class=\"peq\">" + (r.loja ? "loja " + esc(r.loja) : esc(r.forma)) + (r.codForn ? "<br>fornec. " + esc(r.codForn) : "") + (r.emissao ? "<br>emissão " + dataBr(r.emissao).slice(0, 5) : "") + (r.entrada ? "<br>entrada " + dataBr(r.entrada).slice(0, 5) : "") + "</td></tr>";
        }).join("") + '</tbody></table></div><div class="acoes"><button class="prim" id="av-gravar">💾 Guardar as marcadas</button></div>';
      $("#av-todas", el).onclick = function () { $$("[data-av-sel]:not(:disabled)", el).forEach(function (x) { x.checked = true; }); };
      $("#av-nenhuma", el).onclick = function () { $$("[data-av-sel]", el).forEach(function (x) { x.checked = false; }); };
      $("#av-gravar", el).onclick = function () {
        var sel = $$("[data-av-sel]", el).filter(function (x) { return x.checked; }).map(function (x) { return rs[Number(x.dataset.avSel)]; });
        if (!sel.length) { A.avisar("Marque ao menos uma linha.", "erro"); return; }
        var b = this; A.ocupado(b, true, "Salvando...");
        var lote = "l" + Date.now().toString(36);
        sel.forEach(function (r) {
          var k = chaveDe(r); if (itens.some(function (i) { return chaveDe(i) === k; })) return;
          r.id = "av" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); r.em = hoje(); r.lote = lote; r.visto = false; delete r.age; delete r.semVcto; delete r.confira;
          itens.push(r);
        });
        gravar().then(function () { A.avisar(sel.length + " aviso(s) guardado(s)", "ok"); }, function () { A.avisar("Guardado só neste aparelho (rode o SQL das Configurações para a tabela app_config).", "erro"); })
          .then(function () { j.fechar(); ver(c, P); });
      };
    };
    if (inicial) { $("#av-txt", el).value = inicial; ler(); }
  }

  window.AGE_BH = { abertos: function () { return (itens || []).filter(function (i) { return !i.visto && !ehComunicado(i); }).length; }, _comunicado: ehComunicado, _expira: expiraEm, _limpar: limpar, reconhece: function (t) { return lerDespesa(t).length > 0 || /PROTOCOLO|DEPOSITOS? ?\/? ?PIX|ENTREGUES? AO SETOR|PRESTADORES? N[AÃ]O LAN|PEDIDOS? DE NOTA|\bVCTO\b/.test(sa(t)) && lerTexto(t).length > 0; }, abrir: function (ctx, texto) { P = ctx; var abre = function () { novo($("#conteudo"), texto); }; if (itens === null) carregar(abre); else abre(); }, ver: ver, aviso: aviso, lerTexto: lerTexto, recarregar: function () { itens = null; } };
})();
