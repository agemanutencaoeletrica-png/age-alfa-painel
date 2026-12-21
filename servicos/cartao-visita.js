// 📇 Ler cartão de visita (foto ou PDF): o dono escolhe se vira 🤝 Parceiro ou 👔 Sócio.
// Sem SQL novo. Só os dados são lidos (o arquivo não é guardado). Depois da conferência abre o cadastro normal
// (parceiros.js / socios.js), que valida CNPJ/WhatsApp/e-mail e avisa de duplicado.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null;

  function dig(t) { return String(t || "").replace(/\D/g, ""); }
  function fmtFone(d) {
    d = dig(d).replace(/^55(?=\d{10,11}$)/, "");
    return d.length === 11 ? "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7) : d.length === 10 ? "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6) : d;
  }
  function cnpjOk(c) { return !!(window.AGE_FORN && window.AGE_FORN.cnpjValido && window.AGE_FORN.cnpjValido(c)); }
  function fmtCnpj(c) { return window.AGE_FORN && window.AGE_FORN.fmtCnpj ? window.AGE_FORN.fmtCnpj(c) : c; }

  var RE_EMP = /\b(ltda|eireli|epp|mei|s\.?\s?a\.?|me)\b\.?/i;
  var RE_END = /^(rua|r\.|av\.?|avenida|alameda|al\.|travessa|pra[cç]a|rodovia|estrada)\b/i;

  // um texto → campos (empresa fica separada em "marca" + "ltda" para juntar as leituras)
  function lerUm(t) {
    t = String(t || "").replace(/\r/g, "");
    var r = { marca: "", ltda: "", nome: "", cnpj: "", whatsapp: "", telefone: "", email: "", site: "", instagram: "", endereco: "", cidade: "", outros: [] };
    var linhas = t.split("\n").map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(Boolean);

    // CNPJ (com ou sem pontuação), só o que passa no dígito verificador
    var rc = /\d{2}\.?\d{3}\.?\d{3}\s?\/?\s?\d{4}\s?-?\s?\d{2}/g, m, texto = t;
    while ((m = rc.exec(t))) { var c = dig(m[0]); if (c.length === 14 && cnpjOk(c)) { r.cnpj = fmtCnpj(c); texto = t.replace(m[0], " "); break; } }

    var MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
    m = t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/); if (m) r.email = m[0].toLowerCase();
    var tSemMail = t.replace(MAIL, " ");
    m = tSemMail.match(/(?:https?:\/\/)?(?:www\.)[\w.-]+\.[a-z]{2,}(?:\/\S*)?/i); if (m) r.site = m[0];
    m = tSemMail.match(/(?:instagram\.com\/|insta[a-z]*\s*:?\s*|(?:^|\s))@([\w.]{3,30})/i); if (m) r.instagram = "@" + m[1];

    // telefones: celular (9 dígitos) → WhatsApp; fixo → telefone. O ícone do WhatsApp costuma virar um "0" no fim: usa só os 11 dígitos.
    var rp = /(?:\+?55\s?)?\(?(\d{2})\)?[\s.-]?(9?\d{4})[\s.-]?(\d{4})/g, fones = [], semMail = texto.replace(MAIL, " ");
    while ((m = rp.exec(semMail))) {
      var d = m[1] + m[2] + m[3];
      if ((d.length === 10 || d.length === 11) && parseInt(m[1], 10) >= 11 && fones.indexOf(d) < 0) fones.push(d);
    }
    var cel = fones.filter(function (d) { return d.length === 11; }), fix = fones.filter(function (d) { return d.length === 10; });
    if (cel[0]) r.whatsapp = fmtFone(cel[0]);
    if (fix[0]) r.telefone = fmtFone(fix[0]); else if (cel[1]) r.telefone = fmtFone(cel[1]);
    r.outros = fones.filter(function (d) { return fmtFone(d) !== r.whatsapp && fmtFone(d) !== r.telefone; }).map(fmtFone);

    linhas.forEach(function (l) { if (!r.endereco && RE_END.test(l)) r.endereco = l; });
    m = t.match(/([A-ZÀ-Ú][A-Za-zÀ-ú ]{2,30})\s*[-–/]\s*MG\b/); if (m) r.cidade = m[1].trim();

    // "Construções e Reformas Ltda"
    linhas.forEach(function (l) { if (!r.ltda && RE_EMP.test(l) && !/@/.test(l) && !/\d{4}/.test(l)) r.ltda = l.replace(/^[^A-Za-zÀ-ú]+/, "").replace(/[^A-Za-zÀ-ú.]+$/, "").replace(/^(?:[A-Za-z]{1,2}[\s—–-]+)+(?=[A-Za-zÀ-ú]{3})/, ""); });

    // marca (ex.: IMPÉRIO) e nome do contato: linhas só de letras; o nome é a linha colada no telefone
    var RUIM = /cnpj|fone|tel\b|whats|insta|www|rua|avenida|ltda|constru|reforma|servi|el[eé]tric|pintur|orcament|or[cç]amento|manuten/i;
    var iTel = -1; linhas.forEach(function (l, i) { if (iTel < 0 && /\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}/.test(l.replace(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/, ""))) iTel = i; });
    var cands = [];
    linhas.forEach(function (l, i) {
      var x = l.replace(/^[^A-Za-zÀ-ú]+|[^A-Za-zÀ-ú]+$/g, "");
      if (/^[A-Za-zÀ-ú' .-]{4,40}$/.test(x) && /[A-Za-zÀ-ú]{4}/.test(x) && x.split(" ").length <= 3 && !RUIM.test(x) && x !== r.ltda) cands.push({ i: i, x: x });
    });
    var nomeC = null;
    if (iTel >= 0) nomeC = cands.filter(function (k) { return k.i === iTel + 1; })[0] || cands.filter(function (k) { return k.i === iTel - 1; })[0] || null;
    var marcaC = cands.filter(function (k) { return k !== nomeC; })[0] || null;
    if (!nomeC && marcaC && /\s/.test(marcaC.x)) { nomeC = marcaC; marcaC = cands.filter(function (k) { return k !== nomeC; })[0] || null; }   // "João da Silva" no alto: é pessoa, não marca
    if (nomeC) r.nome = nomeC.x.toLowerCase().replace(/(^|\s)([a-zà-ú])/g, function (z, a, b) { return a + b.toUpperCase(); });
    if (marcaC && (r.ltda || cands.length > 1 || !nomeC)) r.marca = marcaC.x;
    return r;
  }
  // um texto, ou várias leituras da mesma imagem: junta os campos (o primeiro que tiver valor vale)
  function lerTexto(ts) {
    ts = Array.isArray(ts) ? ts : [ts];
    var rs = ts.map(lerUm), r = { empresa: "", nome: "", cnpj: "", whatsapp: "", telefone: "", email: "", site: "", instagram: "", endereco: "", cidade: "", outros: [] };
    ["cnpj", "whatsapp", "telefone", "email", "site", "instagram", "endereco", "cidade"].forEach(function (k) { rs.some(function (x) { if (x[k]) { r[k] = x[k]; return true; } return false; }); });
    var votos = {}; rs.forEach(function (x) { if (x.nome) { var k = x.nome.toLowerCase(); votos[k] = (votos[k] || 0) + 1; } });   // o nome que mais leituras acharam
    rs.forEach(function (x) { if (x.nome && (!r.nome || votos[x.nome.toLowerCase()] > votos[r.nome.toLowerCase()])) r.nome = x.nome; });
    var marca = "", ltda = "";
    rs.forEach(function (x) { if (!marca && x.marca) marca = x.marca; if (!ltda && x.ltda) ltda = x.ltda; });
    r.empresa = marca && ltda && ltda.toLowerCase().indexOf(marca.toLowerCase()) < 0 ? marca + " – " + ltda : (ltda || marca);
    rs.forEach(function (x) { x.outros.forEach(function (o) { if (o !== r.whatsapp && o !== r.telefone && r.outros.indexOf(o) < 0) r.outros.push(o); }); });
    return r;
  }

  // Cartão colorido (letra branca no dourado, azul no dourado...): o OCR comum lê quase nada. Faz 2 leituras extras
  // em preto e branco: canal vermelho (acha o texto escuro/azul: CNPJ, marca, telefone) e canal verde com corte alto (acha o texto branco).
  function variantes(arq) {
    if (!/^image\//.test(arq.type || "") || !window.createImageBitmap) return Promise.resolve([arq]);
    return createImageBitmap(arq).then(function (bmp) {
      var k = Math.min(2, 2800 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
      var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      var cx = cv.getContext("2d"); cx.drawImage(bmp, 0, 0, w, h); if (bmp.close) bmp.close();
      var src = cx.getImageData(0, 0, w, h).data;
      function bw(canal, corte) {
        var n = w * h, lo = 255, hi = 0, i, v;
        for (i = 0; i < n; i++) { v = src[i * 4 + canal]; if (v < lo) lo = v; if (v > hi) hi = v; }
        var esc = hi > lo ? 255 / (hi - lo) : 1, out = cx.createImageData(w, h), o = out.data;
        for (i = 0; i < n; i++) { v = ((src[i * 4 + canal] - lo) * esc) > corte ? 255 : 0; o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v; o[i * 4 + 3] = 255; }
        cx.putImageData(out, 0, 0);
        return new Promise(function (ok) { cv.toBlob(function (b) { ok(b ? new File([b], "cartao.png", { type: "image/png" }) : null); }, "image/png"); });
      }
      return bw(0, 110).then(function (a) { return bw(1, 190).then(function (b) { return [a, b].filter(Boolean); }); });
    }).catch(function () { return []; }).then(function (extra) { return [arq].concat(extra); });
  }
  // lê o arquivo (PDF: texto; foto: leitura normal + as 2 em preto e branco) → lista de textos
  function lerArquivoTodo(arq) {
    var L = window.AGE_PAG.lerArquivo;
    function tx(r) { return typeof r === "string" ? r : (r && r.texto) || ""; }
    return variantes(arq).then(function (vs) {
      var textos = [];
      return vs.reduce(function (pr, v, i) {
        return pr.then(function () { return L(v, i ? { psm: "6", giro: 0, cinza: true } : undefined).then(function (r) { textos.push(tx(r)); }, function (e) { if (!i) throw e; }); });
      }, Promise.resolve()).then(function () { return textos; });
    });
  }

  function abrir(ctx, quem, depois, textoInicial) {
    P = ctx || P;
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Envie a <b>foto ou o PDF do cartão de visita</b>. O app lê os dados e você confere e escolhe se é <b>🤝 parceiro</b> ou <b>👔 sócio</b>. O arquivo não é guardado. A leitura de foto depende da qualidade da imagem (boa luz, cartão reto).</p>' +
      '<div class="acoes"><button class="prim" id="cv-ar">📷 Escolher foto ou PDF</button><button id="cv-txt">✍️ Colar o texto</button></div>' +
      '<input type="file" id="cv-f" accept="image/*,application/pdf,.pdf" class="oculto">' +
      '<div id="cv-st" class="peq" aria-live="polite"></div><div id="cv-res"></div>', { titulo: "📇 Ler cartão de visita", larga: true, fixa: true });
    var el = j.el, f = $("#cv-f", el);
    $("#cv-ar", el).onclick = function () { f.value = ""; f.click(); };
    function lerArq(arq) {
      $("#cv-st", el).textContent = "📖 Lendo o cartão (pode levar alguns segundos)...";
      Promise.resolve().then(function () {
        if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) throw new Error("O leitor de arquivos não está carregado. Abra a aba 💰 Pagamentos uma vez e tente de novo.");
        return lerArquivoTodo(arq);
      }).then(function (ts) {
        $("#cv-st", el).textContent = "";
        var d = lerTexto(ts);
        if (!ts.join("").trim()) { A.avisar("Não consegui ler texto neste arquivo. Tente outra foto ou cole o texto.", "erro"); }
        conferir(j, d, quem, depois);
      }).catch(function (e) { $("#cv-st", el).textContent = ""; A.avisar(String(e && e.message || e), "erro"); });
    }
    f.onchange = function () { var arq = f.files && f.files[0]; if (arq) lerArq(arq); };
    $("#cv-txt", el).onclick = function () {
      var t = prompt("Cole aqui o texto do cartão:"); if (t == null) return;
      conferir(j, lerTexto(t), quem, depois);
    };
    if (textoInicial) { if (typeof textoInicial === "string") conferir(j, lerTexto(textoInicial), quem, depois); else lerArq(textoInicial); }
  }

  function conferir(j, d, quem, depois) {
    var el = j.el, tipo = quem === "socio" ? "socio" : "parceiro";
    function c(id, rot, v, ph) { return '<div><label for="cv-' + id + '">' + rot + '</label><input id="cv-' + id + '" value="' + esc(v || "") + '"' + (ph ? ' placeholder="' + ph + '"' : "") + "></div>"; }
    $("#cv-res", el).innerHTML = '<div class="aviso">⚠️ Confira antes de continuar: a leitura pode errar (principalmente em foto).</div>' +
      '<div class="marca-linha" style="gap:14px;margin:8px 0"><label style="font-weight:400"><input type="radio" name="cv-tp" value="parceiro"' + (tipo === "parceiro" ? " checked" : "") + '> 🤝 Parceiro</label><label style="font-weight:400"><input type="radio" name="cv-tp" value="socio"' + (tipo === "socio" ? " checked" : "") + "> 👔 Sócio</label></div>" +
      '<div class="duas">' + c("nome", "Nome do contato *", d.nome || d.empresa) + c("emp", "Empresa", d.empresa) + "</div>" +
      '<div class="duas">' + c("cnpj", "CNPJ", d.cnpj) + c("zap", "WhatsApp", d.whatsapp, "(31) 99999-9999") + "</div>" +
      '<div class="duas">' + c("tel", "Telefone", d.telefone) + c("mail", "E-mail", d.email) + "</div>" +
      '<div class="duas">' + c("site", "Site", d.site) + c("ig", "Instagram", d.instagram) + "</div>" +
      '<div class="duas">' + c("end", "Endereço", d.endereco) + c("cid", "Cidade", d.cidade) + "</div>" +
      (d.outros.length ? '<p class="peq mudo">Outros telefones no cartão: ' + esc(d.outros.join(", ")) + " (vão nas informações).</p>" : "") +
      '<div class="acoes"><button class="prim" id="cv-ok">➡️ Continuar para o cadastro</button><button id="cv-nao">Cancelar</button></div>' +
      '<p class="peq mudo" id="cv-dica"></p>';
    function dica() {
      var s = ($('input[name="cv-tp"]:checked', el) || {}).value === "socio";
      $("#cv-dica", el).textContent = s ? "Sócio não tem campo de telefone no cadastro: os contatos vão para as Anotações." : "O cadastro do parceiro abre já preenchido; lá você escolhe o tipo (Eletricista, Pintor…) e confere de novo.";
    }
    $$('input[name="cv-tp"]', el).forEach(function (r) { r.onchange = dica; }); dica();
    $("#cv-nao", el).onclick = function () { j.fechar(); };
    $("#cv-ok", el).onclick = function () {
      var v = function (id) { return $("#cv-" + id, el).value.trim(); };
      if (!v("nome")) { A.avisar("Escreva o nome do contato (ou da empresa).", "erro"); return; }
      var cn = dig(v("cnpj")); if (cn && !cnpjOk(cn)) { A.avisar("O CNPJ está com dígito errado. Corrija ou apague.", "erro"); return; }
      var s = ($('input[name="cv-tp"]:checked', el) || {}).value === "socio";
      var extras = [v("site") && "Site: " + v("site"), v("ig") && "Instagram: " + v("ig")].concat(d.outros.length ? ["Outros telefones: " + d.outros.join(", ")] : []).filter(Boolean);
      if (s) {
        if (P.S.semSocios) { A.avisar("Rode o supabase.sql atualizado no Supabase (tabela socios) primeiro.", "erro"); return; }
        var obs = ["Lido de cartão de visita.", v("emp") && "Empresa: " + v("emp"), cn && "CNPJ: " + fmtCnpj(cn), v("zap") && "WhatsApp: " + v("zap"), v("tel") && "Telefone: " + v("tel"), v("mail") && "E-mail: " + v("mail"), v("end") && "Endereço: " + v("end") + (v("cid") ? " - " + v("cid") : "")].concat(extras).filter(Boolean).join("\n");
        j.fechar(); window.AGE_SOC.novo(P, depois || null, { nome: v("nome"), obs: obs });
      } else {
        if (P.S.semParceiros) { A.avisar("Rode o supabase.sql atualizado no Supabase (tabela parceiros) primeiro.", "erro"); return; }
        j.fechar();
        window.AGE_PARC.novo(P, depois || null, { nome: v("nome"), empresa: v("emp"), cnpj: cn ? fmtCnpj(cn) : "", whatsapp: v("zap"), telefone: v("tel"), email: v("mail"), endereco: v("end"), cidade: v("cid"), obs: extras.join("\n") });
      }
    };
  }

  // parece cartão de visita: tem contato (CNPJ, telefone, e-mail) e nenhum valor em reais
  function pareceCartao(texto) {
    var t = String(texto || ""); if (!t.trim() || t.length > 700 || /R\$\s*\d/.test(t)) return false;
    var d = lerTexto(t); return !!(d.cnpj || d.whatsapp || d.telefone || d.email) && !/or[çc]amento|comprovante|pix|valor/i.test(t);
  }
  window.AGE_CARTAO = { pareceCartao: pareceCartao, abrir: abrir, lerTexto: lerTexto, _lerArquivoTodo: lerArquivoTodo };
})();
