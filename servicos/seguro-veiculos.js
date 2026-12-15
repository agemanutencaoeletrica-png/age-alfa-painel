// Painel do dono — 🛡 SEGURO DOS VEÍCULOS: lugar separado para guardar os dados do seguro de cada veículo e ACIONAR A SEGURADORA
// (batida, roubo/furto, incêndio, natureza, vidros, pane/guincho) com a mensagem pronta e todos os dados: segurado, apólice, veículo
// (placa, modelo, chassi, RENAVAM), condutor (nome, CNH), local com mapa, descrição, terceiros, BO e fotos.
// Sem SQL novo: app_config chave "seguro_veiculos" = { dados: {<veiculo_id>: {...}}, sinistros: [...] }.
// Pode partir de uma ocorrência relatada pelo motorista (veiculo_ocorrencias, servicos/ocorrencias-veiculo.sql). A apólice/CRLV é lida de PDF ou foto
// (só os dados; o arquivo não é guardado). Nunca guarde chaves nem senhas aqui.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "seguro_veiculos", LOCAL = "age_seguro_veiculos", cfg = null, existe = false, ocs = [];
  var TIPOS = { batida: "💥 Batida / colisão", roubo: "🚨 Roubo ou furto", incendio: "🔥 Incêndio", natureza: "🌧 Natureza (alagamento, granizo, queda de árvore)", vidros: "🪟 Vidros / faróis", pane: "🔧 Pane / guincho (assistência 24h)", outro: "⚠️ Outro" };
  var STATUS = { acionado: "📞 Acionado", analise: "🔎 Em análise", oficina: "🛠 Na oficina", pago: "💰 Indenizado/pago", fechado: "✔ Fechado", negado: "✖ Negado" };
  var SEGURADORAS = ["Porto Seguro", "Bradesco Seguros", "Allianz", "HDI", "Tokio Marine", "Azul Seguros", "Mapfre", "Liberty", "Sompo", "Itaú Seguros", "SulAmérica", "Suhai", "Zurich", "Yelum", "Youse", "Justos", "Aliro", "Alfa Seguros", "Generali", "Caixa Seguradora", "Banco do Brasil Seguros"];
  var DADOS = [
    ["seguradora", "Seguradora", "text"], ["apolice", "Nº da apólice", "text"], ["vig_ini", "Vigência: início", "date"], ["vig_fim", "Vigência: fim", "date"],
    ["tipo_cob", "Tipo de cobertura (ex.: compreensiva, terceiros)", "text"], ["franquia", "Franquia (R$)", "text"],
    ["tel_sinistro", "📞 Telefone para ACIONAR (sinistro / assistência 24h)", "tel"], ["tel_assist", "Outro telefone (guincho, vidros, reboque)", "tel"],
    ["zap_seguradora", "WhatsApp da seguradora (se tiver)", "tel"], ["email_seguradora", "E-mail da seguradora (se tiver)", "email"],
    ["cnpj_seguradora", "CNPJ da seguradora / associação", "text"], ["mensalidade", "Mensalidade do seguro (R$)", "text"], ["corretor", "Corretor", "text"], ["corretor_tel", "Telefone / WhatsApp do corretor", "tel"], ["coberturas", "Coberturas e assistências contratadas", "area"],
    ["proprietario", "Proprietário / segurado", "text"], ["doc_prop", "CNPJ / CPF do proprietário", "text"],
    ["chassi", "Chassi", "text"], ["renavam", "RENAVAM", "text"], ["ano", "Ano fabricação / modelo", "text"], ["cor", "Cor", "text"], ["obs", "Observações", "area"]
  ];

  function dig(t) { return String(t || "").replace(/\D/g, ""); }
  function dataBr(iso) { return iso ? A.dataSimples(String(iso).slice(0, 10)) : ""; }
  function dinheiroTxt(t) { return String(t || "").trim(); }

  // ---------- leitura de apólice / CRLV (só os dados) ----------
  function lerDoc(txt) {
    var t = String(txt || "").replace(/\r/g, ""), flat = t.replace(/[ \t]+/g, " "), r = {}, m;
    var up = flat.toUpperCase();
    SEGURADORAS.some(function (n) { if (up.indexOf(n.toUpperCase()) >= 0) { r.seguradora = n; return true; } return false; });
    if ((m = flat.match(/ap[óo]lice\s*(?:n[º°o.]*|numero|número)?\s*[:\-]?\s*([0-9][0-9.\-\/]{5,24})/i))) r.apolice = m[1].replace(/[.\-\/]+$/, "");
    var dts = (flat.match(/\b\d{2}\/\d{2}\/\d{4}\b/g) || []);
    if ((m = flat.match(/vig[êe]ncia[^0-9]{0,40}(\d{2}\/\d{2}\/\d{4})[^0-9]{1,40}(\d{2}\/\d{2}\/\d{4})/i))) { r.vig_ini = m[1].split("/").reverse().join("-"); r.vig_fim = m[2].split("/").reverse().join("-"); }
    else if ((m = flat.match(/(?:das?\s*24\s*h(?:oras)?\s*(?:do dia|de)?)\s*(\d{2}\/\d{2}\/\d{4})[\s\S]{0,40}?(\d{2}\/\d{2}\/\d{4})/i))) { r.vig_ini = m[1].split("/").reverse().join("-"); r.vig_fim = m[2].split("/").reverse().join("-"); }
    else if (dts.length === 2 && /vig[êe]ncia/i.test(flat)) { r.vig_ini = dts[0].split("/").reverse().join("-"); r.vig_fim = dts[1].split("/").reverse().join("-"); }
    if ((m = flat.match(/\b([A-Z]{3}[-\s]?\d[A-Z0-9]\d{2})\b/))) r.placa = m[1].replace(/[-\s]/g, "");
    if ((m = up.match(/\b([A-HJ-NPR-Z0-9]{17})\b/)) && /\d/.test(m[1]) && /[A-Z]/.test(m[1])) r.chassi = m[1];
    if ((m = flat.match(/RENAVAM[^0-9]{0,15}(\d{9,11})/i))) r.renavam = m[1];
    var fab = flat.match(/ano\s*(?:de\s*)?fabrica[çc][ãa]o[^0-9]{0,10}(\d{4})/i), mod = flat.match(/ano\s*(?:do\s*)?modelo[^0-9]{0,10}(\d{4})/i);
    if (fab || mod) r.ano = (fab ? fab[1] : "") + (fab && mod ? "/" : "") + (mod ? mod[1] : "");
    else if ((m = flat.match(/\bano\s*(?:fab\.?\/mod\.?|fab\/mod)?[^0-9]{0,10}(\d{4})\s*\/\s*(\d{4})/i))) r.ano = m[1] + "/" + m[2];
    if ((m = flat.match(/\bcor\s*[:\-]?\s*([A-Za-zÀ-úçÇ]{3,15})\b/i)) && !/^(predominante|do|da)$/i.test(m[1])) r.cor = m[1].toUpperCase();
    if ((m = flat.match(/franquia[^0-9R]{0,40}R\$\s*([\d.]+,\d{2})/i))) r.franquia = m[1];
    var fones = [];
    flat.split("\n").forEach(function (l) {
      var f = l.match(/0800[\s.\-]?\d{3}[\s.\-]?\d{3,4}|0300[\s.\-]?\d{3}[\s.\-]?\d{3,4}|\(?\d{2}\)?\s?\d{4,5}[\s\-]\d{4}/g);
      if (f) f.forEach(function (x) { fones.push({ n: x.trim(), l: l }); });
    });
    var sin = fones.filter(function (f) { return /sinistro|assist[êe]ncia|24\s*h|guincho/i.test(f.l); })[0];
    if (sin) r.tel_sinistro = sin.n; else if (fones[0] && r.seguradora) r.tel_sinistro = fones[0].n;
    // boleto da mensalidade (proteção veicular / seguro): beneficiário = seguradora, CNPJ, telefone, placa, coberturas, valor
    var bol = flat.match(/benefici[áa]rio final\s*:\s*([A-Za-zÀ-ú0-9 .&\-]{2,50}?)\s+CNPJ\s*:?\s*([\d.\/\-]{14,18})/i);
    if (bol && /prote[çc][ãa]o veicular|prote[çc][ãa]o de terceiro|assist[êe]ncia 24\s*h|associado|mensalidade|ve[íi]culo/i.test(flat)) {
      r.seguradora = bol[1].trim().replace(/\s+/g, " ").toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); });
      var cn = dig(bol[2]); if (cn.length === 14) r.cnpj_seguradora = cn.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
      var tel = flat.match(/(?:dispos[ií][çc][ãa]o|contato|telefone|fone|central)[^()\n]{0,25}(\(?\d{2}\)?\s?\d{4,5}[\s\-]\d{4}|0800[\s.\-]?\d{3}[\s.\-]?\d{3,4})/i);
      if (tel) r.tel_sinistro = tel[1].trim();
      var vl = flat.match(/Valor documento[\s\S]{0,400}?\b(\d{1,3}(?:\.\d{3})*,\d{2})\b/i) || flat.match(/\(=\)\s*Valor documento\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i);
      var ven = flat.match(/VENCIMENTO\s*:\s*(\d{2}\/\d{2}\/\d{4})/) || flat.match(/Data vencimento[\s\S]{0,200}?\d{2}\/\d{2}\/\d{4}[^\d]{1,40}(\d{2}\/\d{2}\/\d{4})/i), ref = flat.match(/Referente a\s*:?\s*([^\n]{3,60})/i), ndoc = flat.match(/N[úu]mero do documento[\s\S]{0,100}?\b(\d{5,10})\b/i);
      if (vl) r.mensalidade = vl[1];
      var pl = t.match(/Placa\s*:\s*[A-Z0-9\-]{7,8}[^\n]*\n((?:[ \t]+\S[^\n]*\n){1,8})/);
      if (pl) r.coberturas = pl[1].split("\n").map(function (x) { return x.trim(); }).filter(Boolean).join("; ");
      if (!r.coberturas) r.coberturas = t.split("\n").map(function (x) { return x.trim(); }).filter(function (x) { return /^(PROTE[ÇC][ÃA]O|ASSIST[ÊE]NCIA|ASSITENCIA|TAXA ADMINISTRATIVA|RATEIO|VIDROS|COLIS[ÃA]O|ROUBO|FURTO)/i.test(x) && x.length < 120; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join("; ");
      var cota = flat.match(/COTA\s*([\d,]+)\s*\(([^)]{5,60})\)/i);
      r.tipo_cob = "Proteção veicular (associação)" + (cota ? " — cota de participação " + cota[1] + " (" + cota[2].replace(/\s+/g, " ") + ")" : "");
      r.obs = ["Boleto" + (ref ? " — " + ref[1].trim() : ""), ndoc ? "documento " + ndoc[1] : "", ven ? "venc. " + ven[1] : "", vl ? "R$ " + vl[1] : ""].filter(Boolean).join(" · ");
    }
    var corr = flat.match(/corretor[a]?\s*[:\-]?\s*([A-ZÀ-Ú][A-Za-zÀ-ú .&]{4,60})/);
    if (corr) r.corretor = corr[1].trim();
    return r;
  }

  // ---------- guardar / carregar ----------
  function carregar(P, depois) {
    Promise.all([
      Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
        var c = !r.error && r.data && r.data[0]; existe = !!c;
        cfg = c && c.valor && typeof c.valor === "object" ? c.valor : null;
      }).catch(function () { cfg = null; }),
      Promise.resolve(P.sb.from("veiculo_ocorrencias").select("*").order("criado_em", { ascending: false }).limit(100)).then(function (r) { ocs = r.error ? [] : (r.data || []); }).catch(function () { ocs = []; })
    ]).then(function () {
      if (!cfg) { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { cfg = null; } }
      cfg = cfg || {}; cfg.dados = cfg.dados || {}; cfg.sinistros = Array.isArray(cfg.sinistros) ? cfg.sinistros : [];
      depois();
    });
  }
  function gravar(P) {
    try { localStorage.setItem(LOCAL, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: cfg, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existe = true; });
  }
  function dadosDe(v) { return cfg.dados[v.id] || {}; }
  function vigencia(d) {
    if (!d.vig_fim && !d.apolice && d.seguradora) return { t: "cadastrado: " + d.seguradora + " (sem vigência)", c: "atencao" };
    if (!d.vig_fim) return d.apolice ? { t: "vigência não informada", c: "atencao" } : { t: "sem seguro cadastrado", c: "critico" };
    var dias = Math.ceil((new Date(d.vig_fim + "T23:59:59") - new Date()) / 86400000);
    if (dias < 0) return { t: "⚠️ VENCIDO há " + (-dias) + " dia(s)", c: "critico" };
    if (dias <= 30) return { t: "vence em " + dias + " dia(s) (" + dataBr(d.vig_fim) + ")", c: "atencao" };
    return { t: "vigente até " + dataBr(d.vig_fim), c: "bom" };
  }

  // ---------- tela principal ----------
  function ver(c, P) {
    if (cfg === null) { c.innerHTML = '<div class="cartao vazio">Carregando...</div>'; carregar(P, function () { ver(c, P); }); return; }
    var vs = (P.S.veic || []).filter(function (v) { return v.ativo; });
    var abertos = cfg.sinistros.filter(function (s) { return s.status !== "fechado" && s.status !== "pago" && s.status !== "negado"; });
    c.innerHTML = '<div class="cab-secao"><h2>🛡 Seguro dos veículos</h2><span><button id="sg-boleto">📄 Ler boleto / apólice</button> <button class="prim" id="sg-acionar">🚨 Acionar seguradora</button></span><input type="file" id="sg-barq" accept="application/pdf,image/*" hidden multiple></div>' +
      '<p class="mudo peq" style="margin-top:0">Dados do seguro de cada veículo e a mensagem pronta para <b>acionar a seguradora</b> com tudo: segurado, apólice, veículo, condutor, local, fotos. Em caso de acidente, <b>chame a polícia/SAMU se houver feridos</b> e não assuma culpa no local.</p>' +
      (vs.length ? vs.map(function (v) {
        var d = dadosDe(v), vg = vigencia(d);
        return '<div class="cartao"><div class="linha"><h3 style="margin:0">🚗 ' + esc(v.placa) + (v.modelo ? " · " + esc(v.modelo) : "") + '</h3><span class="selo ' + vg.c + '">' + esc(vg.t) + "</span></div>" +
          '<div class="peq">' + (d.seguradora ? "🛡 <b>" + esc(d.seguradora) + "</b>" : '<span class="mudo">Seguradora não cadastrada</span>') + (d.apolice ? " · apólice " + esc(d.apolice) : "") + (d.tipo_cob ? " · " + esc(d.tipo_cob) : "") + (d.franquia ? " · franquia R$ " + esc(dinheiroTxt(d.franquia)) : "") + "</div>" +
          '<div class="acoes"><button class="peq perigo" data-sg-ac="' + v.id + '">🚨 Acionar seguradora</button>' +
          (d.tel_sinistro ? '<a class="botao peq" href="tel:' + esc(dig(d.tel_sinistro)) + '">📞 Ligar ' + esc(d.tel_sinistro) + "</a>" : "") +
          '<button class="peq" data-sg-ed="' + v.id + '">✏️ Dados do seguro</button><button class="peq" data-sg-cp="' + v.id + '">📋 Copiar dados do veículo</button></div></div>';
      }).join("") : '<div class="cartao vazio">Cadastre os veículos em 🚗 Veículos primeiro.</div>') +
      '<h3 style="margin:14px 0 6px">📂 Acionamentos (' + abertos.length + " em aberto)</h3>" +
      (cfg.sinistros.length ? cfg.sinistros.slice().sort(function (a, b) { return String(b.em).localeCompare(String(a.em)); }).map(function (s) { return cartaoSin(P, s); }).join("") : '<div class="cartao vazio">Nenhum acionamento registrado.</div>');
    $("#sg-boleto", c).onclick = function () { $("#sg-barq", c).value = ""; $("#sg-barq", c).click(); };
    $("#sg-barq", c).onchange = function () { lerEAbrir(P, Array.prototype.slice.call(this.files || []).slice(0, 4), vs, function () { ver(c, P); }); };
    $("#sg-acionar", c).onclick = function () { acionar(P, null, null, function () { ver(c, P); }); };
    $$("[data-sg-ac]", c).forEach(function (b) { b.onclick = function () { acionar(P, b.dataset.sgAc, null, function () { ver(c, P); }); }; });
    $$("[data-sg-ed]", c).forEach(function (b) { b.onclick = function () { editar(P, b.dataset.sgEd, function () { ver(c, P); }); }; });
    $$("[data-sg-cp]", c).forEach(function (b) { b.onclick = function () { var v = P.porId(P.S.veic, b.dataset.sgCp); copiar(textoVeiculo(v, dadosDe(v))); }; });
    $$("[data-sg-sin]", c).forEach(function (b) { b.onclick = function () { editarSin(P, b.dataset.sgSin, function () { ver(c, P); }); }; });
    if (P.hidratarFotos) P.hidratarFotos(c);
  }
  function cartaoSin(P, s) {
    var v = P.porId(P.S.veic, s.veiculo_id);
    return '<div class="cartao"><div class="linha"><b>' + esc(TIPOS[s.tipo] || "Ocorrência") + "</b> · " + esc(v ? v.placa : "") + '<span class="selo ' + (s.status === "fechado" || s.status === "pago" ? "bom" : "atencao") + '">' + esc(STATUS[s.status] || s.status) + "</span>" +
      '<span class="dir peq mudo">' + esc(A.data(s.em)) + "</span></div>" +
      '<div class="peq">' + (s.protocolo ? "Protocolo <b>" + esc(s.protocolo) + "</b> · " : '<span class="selo atencao">sem protocolo</span> ') + (s.bo ? "BO " + esc(s.bo) + " · " : "") + esc(s.seguradora || "") + "</div>" +
      (s.obs ? '<div class="peq mudo" style="white-space:pre-wrap">' + esc(s.obs) + "</div>" : "") +
      '<div class="acoes"><button class="peq" data-sg-sin="' + s.id + '">✏️ Protocolo / andamento</button></div></div>';
  }
  function copiar(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { A.avisar("Copiado", "ok"); }, function () { window.prompt("Copie:", t); });
    window.prompt("Copie:", t); return Promise.resolve();
  }

  // ---------- dados do seguro (+ ler apólice) ----------
  // lê o boleto/apólice, acha o carro pela placa e abre o cadastro já preenchido (confira antes de salvar)
  function lerEAbrir(P, fs, vs, depois) {
    if (!fs.length) return;
    var txt = "";
    A.avisar("📖 Lendo... (foto pode levar até 1 minuto)", "ok");
    fs.reduce(function (pr, f) { return pr.then(function () { return window.AGE_PAG.lerArquivo(f).then(function (r) { txt += "\n" + (r.texto || ""); }); }); }, Promise.resolve()).then(function () {
      var r = lerDoc(txt), campos = Object.keys(r).filter(function (k) { return k !== "placa" && r[k]; });
      if (!campos.length) { A.avisar("Não consegui ler dados neste arquivo. Use \"Dados do seguro\" e digite à mão.", "erro"); return; }
      var pl = String(r.placa || "").toUpperCase(), v = vs.filter(function (x) { return String(x.placa).toUpperCase().replace(/[^A-Z0-9]/g, "") === pl; })[0];
      if (!v && vs.length === 1) v = vs[0];
      if (!v) { A.avisar("Li o documento" + (pl ? " (placa " + pl + ")" : "") + ", mas não achei o veículo. Abra \"Dados do seguro\" do carro certo e use \"Ler apólice\".", "erro"); return; }
      editar(P, v.id, depois, r);
    }).catch(function (e) { A.avisar(A.msgErro(e), "erro"); });
  }
  function editar(P, vid, depois, pre) {
    var v = P.porId(P.S.veic, vid); if (!v) return;
    var d = Object.assign({ proprietario: (A.CFG.EMPRESA || {}).nome || "", doc_prop: (A.CFG.EMPRESA || {}).documento || "" }, dadosDe(v));
    var h = '<p class="peq mudo" style="margin-top:0">Preencha uma vez; vale para os acionamentos. Dá para <b>ler a apólice ou o documento do carro (CRLV)</b> em PDF ou foto: os dados entram nos campos e você <b>confere antes de salvar</b> (o arquivo não é guardado; foto depende da qualidade da imagem).</p>' +
      '<div class="acoes"><button id="sg-ler">📄 Ler apólice / CRLV (PDF ou foto)</button><input type="file" id="sg-arq" accept="application/pdf,image/*" multiple hidden></div><div id="sg-st" class="peq mudo"></div>';
    DADOS.forEach(function (f) {
      h += '<label for="sg-' + f[0] + '">' + f[1] + "</label>" + (f[2] === "area" ? '<textarea id="sg-' + f[0] + '" rows="2" maxlength="1500"></textarea>' : '<input id="sg-' + f[0] + '" type="' + (f[2] === "date" ? "date" : f[2] === "tel" ? "tel" : f[2] === "email" ? "email" : "text") + '" maxlength="200">');
    });
    h += '<div class="acoes"><button class="prim" id="sg-salvar">💾 Salvar</button><button id="sg-x">Cancelar</button></div>';
    var j = A.janela(h, { titulo: "🛡 Seguro — " + v.placa, larga: true }), el = j.el;
    DADOS.forEach(function (f) { $("#sg-" + f[0], el).value = d[f[0]] || ""; });
    if (pre) {
      var np = 0; DADOS.forEach(function (f) { if (pre[f[0]]) { var inp = $("#sg-" + f[0], el); if (inp.value !== pre[f[0]]) { inp.value = pre[f[0]]; inp.style.background = "rgba(255,200,0,.25)"; np++; } } });
      var av = pre.placa && String(v.placa).toUpperCase().replace(/[^A-Z0-9]/g, "") !== pre.placa ? "<br>⚠️ A placa lida (" + esc(pre.placa) + ") é diferente da deste veículo (" + esc(v.placa) + "): confira." : "";
      $("#sg-st", el).innerHTML = "✔ " + np + " campo(s) preenchido(s) pelo documento (em amarelo). <b>Confira antes de salvar.</b>" + av;
    }
    $("#sg-x", el).onclick = function () { j.fechar(); };
    $("#sg-ler", el).onclick = function () { $("#sg-arq", el).value = ""; $("#sg-arq", el).click(); };
    $("#sg-arq", el).onchange = function () {
      var fs = Array.prototype.slice.call(this.files || []).slice(0, 4), st = $("#sg-st", el), txt = "";
      if (!fs.length) return;
      fs.reduce(function (pr, f, n) {
        return pr.then(function () { st.textContent = "📖 Lendo " + (n + 1) + " de " + fs.length + "... (a 1ª vez demora)"; return window.AGE_PAG.lerArquivo(f).then(function (r) { txt += "\n" + (r.texto || ""); }, function (e) { A.avisar(A.msgErro(e), "erro"); }); });
      }, Promise.resolve()).then(function () {
        var r = lerDoc(txt), n = 0, avisos = [];
        DADOS.forEach(function (f) { if (r[f[0]]) { var inp = $("#sg-" + f[0], el); if (inp.value !== r[f[0]]) { inp.value = r[f[0]]; inp.style.background = "rgba(255,200,0,.25)"; n++; } } });
        if (r.placa && dig(r.placa).length && String(v.placa).toUpperCase().replace(/[^A-Z0-9]/g, "") !== r.placa) avisos.push("⚠️ A placa lida (" + r.placa + ") é diferente da deste veículo (" + v.placa + "): confira se é o documento certo.");
        st.innerHTML = n ? "✔ " + n + " campo(s) preenchido(s) (em amarelo). <b>Confira antes de salvar.</b>" + (avisos.length ? "<br>" + avisos.map(esc).join("<br>") : "") : "Não consegui ler dados neste arquivo. Digite à mão ou tente outra foto/PDF.";
      });
    };
    $("#sg-salvar", el).onclick = function () {
      var b = this, n = {};
      DADOS.forEach(function (f) { n[f[0]] = $("#sg-" + f[0], el).value.trim(); });
      if (n.vig_ini && n.vig_fim && n.vig_fim < n.vig_ini) { A.avisar("A vigência termina antes de começar. Confira as datas.", "erro"); return; }
      cfg.dados[v.id] = n;
      A.ocupado(b, true, "Salvando...");
      gravar(P).then(function () { A.avisar("✔ Dados do seguro salvos.", "ok"); j.fechar(); depois(); }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    };
  }

  function textoVeiculo(v, d) {
    var e = A.CFG.EMPRESA || {};
    return ["🚗 VEÍCULO " + v.placa + (v.modelo ? " — " + v.modelo : ""), "Proprietário/segurado: " + (d.proprietario || e.nome || "") + (d.doc_prop || e.documento ? " (" + (d.doc_prop || e.documento) + ")" : ""),
      d.ano ? "Ano: " + d.ano : "", d.cor ? "Cor: " + d.cor : "", d.chassi ? "Chassi: " + d.chassi : "", d.renavam ? "RENAVAM: " + d.renavam : "",
      d.seguradora ? "Seguradora: " + d.seguradora + (d.apolice ? " · Apólice " + d.apolice : "") : "", d.vig_fim ? "Vigência: " + (d.vig_ini ? dataBr(d.vig_ini) + " a " : "até ") + dataBr(d.vig_fim) : ""].filter(Boolean).join("\n");
  }

  // ---------- acionar a seguradora ----------
  function acionar(P, vid, oc, depois) {
    var vs = (P.S.veic || []).filter(function (v) { return v.ativo; });
    if (!vs.length) { A.avisar("Cadastre um veículo em 🚗 Veículos primeiro.", "erro"); return; }
    var abertas = ocs.filter(function (o) { return !o.resolvido; });
    var agora = new Date(); agora.setMinutes(agora.getMinutes() - agora.getTimezoneOffset());
    var h = '<label for="sa-veic">Veículo</label><select id="sa-veic">' + vs.map(function (v) { return '<option value="' + v.id + '">' + esc(v.placa + (v.modelo ? " · " + v.modelo : "")) + "</option>"; }).join("") + "</select>" +
      '<div id="sa-seg"></div>' +
      (ocs.length ? '<label for="sa-oc">Partir de um aviso do motorista (opcional)</label><select id="sa-oc"><option value="">— nenhum: preencher à mão —</option>' + ocs.map(function (o) {
        var vv = P.porId(P.S.veic, o.veiculo_id); return '<option value="' + o.id + '">' + esc(A.data(o.criado_em) + " · " + (vv ? vv.placa : "") + " · " + (TIPOS[o.tipo] || "").replace(/^\S+\s/, "") + " · " + P.nomeFunc(o.funcionario_id) + (o.resolvido ? " (resolvido)" : "")) + "</option>"; }).join("") + "</select>" : "") +
      '<label for="sa-tipo">O que aconteceu?</label><select id="sa-tipo">' + Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '">' + TIPOS[k] + "</option>"; }).join("") + "</select>" +
      '<div class="duas"><div><label for="sa-quando">Quando</label><input type="datetime-local" id="sa-quando"></div><div><label for="sa-cond">Condutor</label><select id="sa-cond"><option value="">— escolha —</option>' + P.S.func.map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + "</option>"; }).join("") + "</select></div></div>" +
      '<label for="sa-local">Local (rua, número, bairro, cidade)</label><input id="sa-local" maxlength="300"><div id="sa-mapa" class="peq"></div>' +
      '<label for="sa-desc">O que aconteceu (descrição)</label><textarea id="sa-desc" rows="3" maxlength="2000"></textarea>' +
      '<label for="sa-terc">Terceiros envolvidos (nome, placa, telefone, seguradora)</label><textarea id="sa-terc" rows="2" maxlength="600"></textarea>' +
      '<div class="duas"><div><label for="sa-bo">Nº do Boletim de Ocorrência</label><input id="sa-bo" maxlength="40"></div><div><label for="sa-fer">Houve feridos?</label><select id="sa-fer"><option value="nao">Não</option><option value="sim">SIM</option></select></div></div>' +
      '<label for="sa-roda">O veículo pode rodar?</label><select id="sa-roda"><option value="sim">Sim</option><option value="nao">Não — precisa de guincho</option></select>' +
      '<div id="sa-fotos"></div>' +
      '<label for="sa-msg">Mensagem para a seguradora (pode editar)</label><textarea id="sa-msg" rows="12"></textarea>' +
      '<div class="acoes" id="sa-btns"></div><div class="acoes"><button class="prim" id="sa-reg">💾 Registrar acionamento</button><button id="sa-x">Fechar</button></div>' +
      '<p class="mudo peq">Ao falar com a seguradora, anote o <b>protocolo</b> e depois informe em "Protocolo / andamento".</p>';
    var j = A.janela(h, { titulo: "🚨 Acionar seguradora", larga: true }), el = j.el, fotos = [];
    $("#sa-x", el).onclick = function () { j.fechar(); };
    $("#sa-veic", el).value = vid || vs[0].id; $("#sa-quando", el).value = agora.toISOString().slice(0, 16);
    var msgEditada = false;
    function veic() { return P.porId(P.S.veic, $("#sa-veic", el).value); }
    function montar() {
      var v = veic(), d = dadosDe(v), e = A.CFG.EMPRESA || {}, f = P.porId(P.S.func, $("#sa-cond", el).value), q = $("#sa-quando", el).value, loc = $("#sa-local", el).value.trim();
      var o = ocs.filter(function (x) { return x.id === ($("#sa-oc", el) || {}).value; })[0];
      var t = ["🚨 ACIONAMENTO DE SEGURO — " + (TIPOS[$("#sa-tipo", el).value] || "").replace(/^\S+\s/, "").toUpperCase(),
        "", "SEGURADO: " + (d.proprietario || e.nome || "") + (d.doc_prop || e.documento ? " — " + (d.doc_prop || e.documento) : ""),
        d.seguradora || d.apolice ? "SEGURADORA/APÓLICE: " + [d.seguradora, d.apolice ? "apólice " + d.apolice : "", d.tipo_cob].filter(Boolean).join(" · ") : "",
        d.vig_fim ? "VIGÊNCIA: " + (d.vig_ini ? dataBr(d.vig_ini) + " a " : "até ") + dataBr(d.vig_fim) : "",
        "", "VEÍCULO: " + v.placa + (v.modelo ? " — " + v.modelo : ""), d.ano ? "Ano: " + d.ano : "", d.cor ? "Cor: " + d.cor : "", d.chassi ? "Chassi: " + d.chassi : "", d.renavam ? "RENAVAM: " + d.renavam : "",
        "", "QUANDO: " + (q ? q.slice(8, 10) + "/" + q.slice(5, 7) + "/" + q.slice(0, 4) + " às " + q.slice(11, 16) : ""),
        "LOCAL: " + loc + (o && o.lat !== null && o.lat !== undefined ? "\nMapa: https://www.google.com/maps?q=" + o.lat + "," + o.lng : ""),
        f ? "CONDUTOR: " + f.nome + (f.cnh_numero ? " — CNH " + f.cnh_numero + (f.cnh_categoria ? " cat. " + f.cnh_categoria : "") + (f.cnh_validade ? " val. " + dataBr(f.cnh_validade) : "") : "") + (f.telefone ? " — tel. " + f.telefone : "") : "",
        "", "RELATO: " + $("#sa-desc", el).value.trim(),
        $("#sa-terc", el).value.trim() ? "TERCEIROS: " + $("#sa-terc", el).value.trim() : "",
        "BO: " + ($("#sa-bo", el).value.trim() || "não registrado"), "FERIDOS: " + ($("#sa-fer", el).value === "sim" ? "SIM" : "não"),
        "VEÍCULO PODE RODAR: " + ($("#sa-roda", el).value === "sim" ? "sim" : "NÃO (precisa de guincho)"),
        fotos.length ? "FOTOS: " + fotos.length + " (seguem em anexo)" : "",
        "", "CONTATO: " + (e.nome || "") + (e.telefone ? " — " + e.telefone : "") + (e.email ? " — " + e.email : "")].filter(function (x, i, a) { return x !== "" || (a[i - 1] !== "" && i); });
      $("#sa-msg", el).value = t.join("\n");
    }
    function botoes() {
      var v = veic(), d = dadosDe(v), msg = $("#sa-msg", el).value, b = "";
      if (d.tel_sinistro) b += '<a class="botao peq perigo" href="tel:' + esc(dig(d.tel_sinistro)) + '">📞 Ligar ' + esc(d.tel_sinistro) + "</a>";
      if (d.tel_assist) b += '<a class="botao peq" href="tel:' + esc(dig(d.tel_assist)) + '">📞 ' + esc(d.tel_assist) + "</a>";
      if (d.zap_seguradora) b += '<a class="botao peq zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(d.zap_seguradora, msg)) + '">💬 WhatsApp da seguradora</a>';
      if (d.email_seguradora) b += '<a class="botao peq" href="mailto:' + esc(d.email_seguradora) + "?subject=" + encodeURIComponent("Aviso de sinistro — " + v.placa + (d.apolice ? " — apólice " + d.apolice : "")) + "&body=" + encodeURIComponent(msg) + '">✉ E-mail</a>';
      if (d.corretor_tel) b += '<a class="botao peq zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(d.corretor_tel, msg)) + '">💬 Corretor' + (d.corretor ? " (" + esc(d.corretor.split(" ")[0]) + ")" : "") + "</a>";
      b += '<button class="peq" id="sa-copia">📋 Copiar mensagem</button><button class="peq" id="sa-comp">📤 Compartilhar</button>';
      if (fotos.length) b += '<button class="peq" id="sa-baixa">⬇ Baixar ' + fotos.length + ' foto(s)</button><button class="peq" id="sa-compf">📤 Compartilhar com fotos</button>';
      $("#sa-btns", el).innerHTML = b;
      $("#sa-seg", el).innerHTML = d.tel_sinistro || d.seguradora ? '<div class="peq">🛡 <b>' + esc(d.seguradora || "") + "</b>" + (d.apolice ? " · apólice " + esc(d.apolice) : "") + " " + '<span class="selo ' + vigencia(d).c + '">' + esc(vigencia(d).t) + "</span></div>" :
        '<div class="aviso peq">⚠️ Este veículo ainda não tem os dados do seguro. Cadastre em "✏️ Dados do seguro" (a mensagem sai sem a apólice e sem o telefone da seguradora).</div>';
      $("#sa-copia", el).onclick = function () { copiar($("#sa-msg", el).value); };
      $("#sa-comp", el).onclick = function () { A.compartilhar({ titulo: "Aviso de sinistro " + v.placa, texto: $("#sa-msg", el).value }); };
      if ($("#sa-baixa", el)) $("#sa-baixa", el).onclick = function () { P.baixarFotos(fotos, "sinistro-" + v.placa, this); };
      if ($("#sa-compf", el)) $("#sa-compf", el).onclick = function () { P.compartilharFotos(fotos, "Sinistro " + v.placa, $("#sa-msg", el).value, this); };
    }
    function atualizar() { if (!msgEditada) montar(); botoes(); }
    function doOcorrencia() {
      var o = ocs.filter(function (x) { return x.id === ($("#sa-oc", el) || {}).value; })[0];
      fotos = o ? (o.fotos || []).slice() : [];
      $("#sa-fotos", el).innerHTML = fotos.length ? '<label>Fotos do motorista</label><div class="fotos">' + fotos.map(function (f, n) { return P.htmlFoto(f, "Foto " + (n + 1)); }).join("") + "</div>" : "";
      if (P.hidratarFotos) P.hidratarFotos($("#sa-fotos", el));
      if (o) {
        $("#sa-veic", el).value = o.veiculo_id; $("#sa-tipo", el).value = o.tipo === "mecanico" ? "pane" : o.tipo === "batida" ? "batida" : "outro";
        $("#sa-cond", el).value = o.funcionario_id; $("#sa-desc", el).value = o.descricao || ""; $("#sa-roda", el).value = o.pode_dirigir === "nao" ? "nao" : "sim";
        var q = new Date(o.criado_em); q.setMinutes(q.getMinutes() - q.getTimezoneOffset()); $("#sa-quando", el).value = q.toISOString().slice(0, 16);
        $("#sa-mapa", el).innerHTML = o.lat !== null && o.lat !== undefined ? '📍 <a href="https://www.google.com/maps?q=' + o.lat + "," + o.lng + '" target="_blank" rel="noopener">local pelo GPS do motorista</a> (vai no texto)' : "";
      } else $("#sa-mapa", el).innerHTML = "";
      msgEditada = false; atualizar();
    }
    if (oc) { var so = $("#sa-oc", el); if (so) so.value = oc; }
    $$("#sa-veic, #sa-tipo, #sa-quando, #sa-cond, #sa-local, #sa-desc, #sa-terc, #sa-bo, #sa-fer, #sa-roda", el).forEach(function (x) { x.oninput = x.onchange = function () { atualizar(); }; });
    $("#sa-msg", el).oninput = function () { msgEditada = true; botoes(); };
    if ($("#sa-oc", el)) $("#sa-oc", el).onchange = doOcorrencia;
    $("#sa-reg", el).onclick = function () {
      var b = this, v = veic(), d = dadosDe(v), f = P.porId(P.S.func, $("#sa-cond", el).value);
      if (!$("#sa-desc", el).value.trim()) { A.avisar("Descreva o que aconteceu.", "erro"); return; }
      cfg.sinistros.push({ id: "sn" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), veiculo_id: v.id, ocorrencia_id: ($("#sa-oc", el) || {}).value || null, em: new Date().toISOString(), quando: $("#sa-quando", el).value,
        tipo: $("#sa-tipo", el).value, local: $("#sa-local", el).value.trim(), condutor: f ? f.nome : "", descricao: $("#sa-desc", el).value.trim(), terceiros: $("#sa-terc", el).value.trim(), bo: $("#sa-bo", el).value.trim(),
        feridos: $("#sa-fer", el).value, seguradora: d.seguradora || "", apolice: d.apolice || "", status: "acionado", protocolo: "", obs: "", fotos: fotos.slice(0, 8) });
      A.ocupado(b, true, "Salvando...");
      gravar(P).then(function () { A.avisar("✔ Acionamento registrado. Anote o protocolo da seguradora depois.", "ok"); j.fechar(); depois(); }).catch(function (e) { A.ocupado(b, false); cfg.sinistros.pop(); P.falhou(e); });
    };
    if (oc) doOcorrencia(); else atualizar();
  }

  function editarSin(P, id, depois) {
    var s = cfg.sinistros.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    var j = A.janela('<label for="se-prot">Protocolo / nº do sinistro da seguradora</label><input id="se-prot" maxlength="60">' +
      '<label for="se-bo">Nº do BO</label><input id="se-bo" maxlength="40">' +
      '<label for="se-st">Situação</label><select id="se-st">' + Object.keys(STATUS).map(function (k) { return '<option value="' + k + '">' + STATUS[k] + "</option>"; }).join("") + "</select>" +
      '<label for="se-obs">Andamento / anotações (oficina, perito, valor, prazos)</label><textarea id="se-obs" rows="4" maxlength="3000"></textarea>' +
      '<div class="acoes"><button class="prim" id="se-ok">💾 Salvar</button><button class="perigo" id="se-del">Apagar registro</button><button id="se-x">Cancelar</button></div>', { titulo: "Acionamento — andamento" });
    var el = j.el;
    $("#se-prot", el).value = s.protocolo || ""; $("#se-bo", el).value = s.bo || ""; $("#se-st", el).value = s.status || "acionado"; $("#se-obs", el).value = s.obs || "";
    $("#se-x", el).onclick = function () { j.fechar(); };
    $("#se-ok", el).onclick = function () {
      var b = this; s.protocolo = $("#se-prot", el).value.trim(); s.bo = $("#se-bo", el).value.trim(); s.status = $("#se-st", el).value; s.obs = $("#se-obs", el).value.trim();
      A.ocupado(b, true, "Salvando..."); gravar(P).then(function () { j.fechar(); depois(); }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    };
    $("#se-del", el).onclick = function () {
      if (!A.confirmar("Apagar este registro de acionamento? Não tem volta.")) return;
      var ant = cfg.sinistros.slice(); cfg.sinistros = cfg.sinistros.filter(function (x) { return x.id !== id; });
      gravar(P).then(function () { j.fechar(); depois(); }).catch(function (e) { cfg.sinistros = ant; P.falhou(e); });
    };
  }

  // tela Hoje: seguro vencendo/vencido e acionamentos sem protocolo
  function aviso(el, P) {
    if (!el) return;
    var mostrar = function () {
      var l = [];
      (P.S.veic || []).filter(function (v) { return v.ativo; }).forEach(function (v) { var d = dadosDe(v); if (d.vig_fim) { var vg = vigencia(d); if (vg.c !== "bom") l.push("🛡 " + v.placa + ": seguro " + vg.t); } });
      cfg.sinistros.filter(function (s) { return s.status === "acionado" && !s.protocolo; }).forEach(function (s) { var v = P.porId(P.S.veic, s.veiculo_id); l.push("📂 " + (v ? v.placa : "") + ": acionamento sem protocolo da seguradora"); });
      if (!l.length) { el.innerHTML = ""; return; }
      el.innerHTML = '<div class="aviso" style="margin-bottom:12px;cursor:pointer" id="sg-av" role="button" tabindex="0">' + l.slice(0, 4).map(function (x) { return "<div>" + esc(x) + "</div>"; }).join("") + '<span class="peq">— toque para abrir o Seguro dos veículos</span></div>';
      $("#sg-av", el).onclick = function () { location.hash = "#seguro"; };
    };
    if (cfg === null) carregar(P, mostrar); else mostrar();
  }

  // a partir de uma ocorrência do motorista (botão em 🚗 Veículos)
  function acionarDe(P, ocId) {
    var ir = function () { var o = ocs.filter(function (x) { return x.id === ocId; })[0]; acionar(P, o ? o.veiculo_id : null, ocId, function () { location.hash = "#seguro"; if (P.rota) P.rota(); }); };
    if (cfg === null) carregar(P, ir); else ir();
  }
  window.AGE_SEGURO = { ver: ver, aviso: aviso, lerDoc: lerDoc, acionarDe: acionarDe };
})();
