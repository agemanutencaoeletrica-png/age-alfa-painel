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

  // texto → { empresa, nome, cnpj, whatsapp, telefone, email, site, instagram, endereco, cidade, outros }
  function lerTexto(t) {
    t = String(t || "").replace(/\r/g, "");
    var r = { empresa: "", nome: "", cnpj: "", whatsapp: "", telefone: "", email: "", site: "", instagram: "", endereco: "", cidade: "", outros: [] };
    var linhas = t.split("\n").map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(Boolean);

    // CNPJ (com ou sem pontuação), só o que passa no dígito verificador
    var rc = /\d{2}\.?\d{3}\.?\d{3}\s?\/?\s?\d{4}\s?-?\s?\d{2}/g, m, texto = t;
    while ((m = rc.exec(t))) { var c = dig(m[0]); if (c.length === 14 && cnpjOk(c)) { r.cnpj = fmtCnpj(c); texto = t.replace(m[0], " "); break; } }

    // e-mail, site, Instagram
    m = t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/); if (m) r.email = m[0].toLowerCase();
    var tSemMail = t.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, " ");
    m = tSemMail.match(/(?:https?:\/\/)?(?:www\.)[\w.-]+\.[a-z]{2,}(?:\/\S*)?/i); if (m) r.site = m[0];
    m = tSemMail.match(/(?:instagram\.com\/|insta[a-z]*\s*:?\s*|(?:^|\s))@([\w.]{3,30})/i); if (m) r.instagram = "@" + m[1];

    // telefones: celular (9 dígitos) → WhatsApp; fixo → telefone
    var rp = /(?:\+?55\s?)?\(?(\d{2})\)?[\s.-]?(9?\d{4})[\s.-]?(\d{4})/g, fones = [];
    while ((m = rp.exec(texto.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, " ")))) {
      var d = m[1] + m[2] + m[3];
      if (/^(0|1[0-9]|[2-9][0-9])/.test(d) && fones.indexOf(d) < 0 && (d.length === 10 || d.length === 11) && parseInt(m[1], 10) >= 11) fones.push(d);
    }
    var cel = fones.filter(function (d) { return d.length === 11; }), fix = fones.filter(function (d) { return d.length === 10; });
    if (cel[0]) r.whatsapp = fmtFone(cel[0]);
    if (fix[0]) r.telefone = fmtFone(fix[0]); else if (cel[1]) r.telefone = fmtFone(cel[1]);
    r.outros = fones.filter(function (d) { return fmtFone(d) !== r.whatsapp && fmtFone(d) !== r.telefone; }).map(fmtFone);

    // endereço e cidade
    linhas.forEach(function (l) { if (!r.endereco && RE_END.test(l)) r.endereco = l; });
    m = t.match(/([A-ZÀ-Ú][A-Za-zÀ-ú ]{2,30})\s*[-–/]\s*MG\b/); if (m) r.cidade = m[1].trim();

    // empresa: linha com Ltda/ME/…; junta a linha de cima se for um nome curto em maiúsculas (ex.: "IMPÉRIO" + "Construções e Reformas Ltda")
    var iE = -1; linhas.forEach(function (l, i) { if (iE < 0 && RE_EMP.test(l) && !/\d{3}/.test(l.replace(/\d{2}\.?\d{3}/, "")) && !/@/.test(l)) iE = i; });
    if (iE >= 0) {
      r.empresa = linhas[iE].replace(/^[^A-Za-zÀ-ú]+/, "");
      var ant = linhas[iE - 1];
      if (ant && ant.length <= 30 && !/\d|@/.test(ant) && ant === ant.toUpperCase() && !RE_END.test(ant)) r.empresa = ant + " – " + r.empresa;
    } else if (linhas[0] && !/\d|@/.test(linhas[0])) r.empresa = linhas[0];
    r.empresa = r.empresa.replace(/\s*[–-]\s*(construções|reformas)/i, " – $1").replace(/\s+/g, " ").trim();

    // nome do contato: linha curta (1–4 palavras), só letras, que não é a empresa, nem endereço, nem rótulo
    var RUIM = /cnpj|fone|tel\b|whats|insta|www|rua|avenida|ltda|constru|reforma|servi|el[eé]tric|pintur|orcament|or[cç]amento|manuten/i;
    var cand = linhas.filter(function (l) { return l !== linhas[iE] && !/\d|@|\/|:/.test(l) && /^[A-Za-zÀ-ú' .-]{3,40}$/.test(l) && l.split(" ").length <= 4 && !RUIM.test(l) && l !== r.empresa && r.empresa.indexOf(l) < 0; });
    if (cand[0]) r.nome = cand[0].replace(/\b([A-ZÀ-Ú])([A-ZÀ-Ú]+)\b/g, function (x, a, b) { return a + b.toLowerCase(); });
    return r;
  }

  function abrir(ctx, quem) {
    P = ctx || P;
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Envie a <b>foto ou o PDF do cartão de visita</b>. O app lê os dados e você confere e escolhe se é <b>🤝 parceiro</b> ou <b>👔 sócio</b>. O arquivo não é guardado. A leitura de foto depende da qualidade da imagem (boa luz, cartão reto).</p>' +
      '<div class="acoes"><button class="prim" id="cv-ar">📷 Escolher foto ou PDF</button><button id="cv-txt">✍️ Colar o texto</button></div>' +
      '<input type="file" id="cv-f" accept="image/*,application/pdf,.pdf" class="oculto">' +
      '<div id="cv-st" class="peq" aria-live="polite"></div><div id="cv-res"></div>', { titulo: "📇 Ler cartão de visita", larga: true, fixa: true });
    var el = j.el, f = $("#cv-f", el);
    $("#cv-ar", el).onclick = function () { f.value = ""; f.click(); };
    f.onchange = function () {
      var arq = f.files && f.files[0]; if (!arq) return;
      $("#cv-st", el).textContent = "📖 Lendo o cartão (pode levar alguns segundos)...";
      Promise.resolve().then(function () {
        if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) throw new Error("O leitor de arquivos não está carregado. Abra a aba 💰 Pagamentos uma vez e tente de novo.");
        return window.AGE_PAG.lerArquivo(arq);
      }).then(function (r) {
        $("#cv-st", el).textContent = "";
        var tx = typeof r === "string" ? r : (r && r.texto) || "", d = lerTexto(tx);
        if (!tx.trim()) { A.avisar("Não consegui ler texto neste arquivo. Tente outra foto ou cole o texto.", "erro"); }
        conferir(j, d, quem);
      }).catch(function (e) { $("#cv-st", el).textContent = ""; A.avisar(String(e && e.message || e), "erro"); });
    };
    $("#cv-txt", el).onclick = function () {
      var t = prompt("Cole aqui o texto do cartão:"); if (t == null) return;
      conferir(j, lerTexto(t), quem);
    };
  }

  function conferir(j, d, quem) {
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
        j.fechar(); window.AGE_SOC.novo(P, null, { nome: v("nome"), obs: obs });
      } else {
        if (P.S.semParceiros) { A.avisar("Rode o supabase.sql atualizado no Supabase (tabela parceiros) primeiro.", "erro"); return; }
        j.fechar();
        window.AGE_PARC.novo(P, null, { nome: v("nome"), empresa: v("emp"), cnpj: cn ? fmtCnpj(cn) : "", whatsapp: v("zap"), telefone: v("tel"), email: v("mail"), endereco: v("end"), cidade: v("cid"), obs: extras.join("\n") });
      }
    };
  }

  window.AGE_CARTAO = { abrir: abrir, lerTexto: lerTexto };
})();
