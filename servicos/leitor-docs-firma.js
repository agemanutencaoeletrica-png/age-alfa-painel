// Leitura automática dos documentos da firma e do titular (foto ou PDF): Cartão CNPJ, dados bancários / comprovante, CNH, certidões.
// Preenche campos EDITÁVEIS (aviso "confira antes de salvar") e grava em 🏢 Dados da empresa (tabela empresa_dados), sem guardar a foto se só os dados bastam.
// Usa AGE_PAG.lerArquivo (PDF → texto, OCR no aparelho) e AGE_LER_CNH (admin.js). Nada vai para serviço externo.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var G_ID = "Identificação", G_FIS = "Fiscal", G_END = "Endereço e contato", G_BCO = "Banco", G_PES = "Dados pessoais do titular";

  function sem(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function lixo(v) { v = String(v || "").trim(); return !v || /^[*\-–—_.\s]+$/.test(v) || /^N[ÃA]O INFORMAD/i.test(sem(v)); }
  function iso(s) { var m = /(\d{2})\s*[\/.\-]\s*(\d{2})\s*[\/.\-]\s*(\d{4})/.exec(s || ""); return m ? m[3] + "-" + m[2] + "-" + m[1] : ""; }
  function br(isoD) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoD || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] : ""; }
  function cnpjOk(n) {
    n = String(n).replace(/\D/g, ""); if (n.length !== 14 || /^(\d)\1+$/.test(n)) return false;
    function dv(b) { var p = b.length - 7, s = 0, i; for (i = 0; i < b.length; i++) { s += +b[i] * p--; if (p < 2) p = 9; } var r = s % 11; return r < 2 ? 0 : 11 - r; }
    var d1 = dv(n.slice(0, 12)), d2 = dv(n.slice(0, 12) + d1); return d1 === +n[12] && d2 === +n[13];
  }
  function cpfOk(n) {
    n = String(n).replace(/\D/g, ""); if (n.length !== 11 || /^(\d)\1+$/.test(n)) return false;
    function dv(b, p) { var s = 0, i; for (i = 0; i < b.length; i++) s += +b[i] * p--; var r = (s * 10) % 11; return r === 10 ? 0 : r; }
    var d1 = dv(n.slice(0, 9), 10), d2 = dv(n.slice(0, 9) + d1, 11); return d1 === +n[9] && d2 === +n[10];
  }
  function fmtCnpj(n) { n = n.replace(/\D/g, ""); return n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5"); }
  function fmtCpf(n) { n = n.replace(/\D/g, ""); return n.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"); }
  function cnpjsDe(t) { return (t.match(/\d{2}\.?\d{3}\.?\d{3}\s?\/\s?\d{4}\s?-?\s?\d{2}/g) || []).map(function (x) { return x.replace(/\D/g, ""); }).filter(cnpjOk); }
  function cpfsDe(t) { return (t.match(/(?:^|\D)(\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?!\d)/g) || []).map(function (x) { return x.replace(/\D/g, ""); }).filter(cpfOk); }
  function bonito(s) { return String(s || "").replace(/\s+/g, " ").trim(); }

  // ---------- Cartão CNPJ ----------
  var ROT_CNPJ = ["CÓDIGO E DESCRIÇÃO DAS ATIVIDADES ECONÔMICAS SECUNDÁRIAS", "CÓDIGO E DESCRIÇÃO DA ATIVIDADE ECONÔMICA PRINCIPAL", "CÓDIGO E DESCRIÇÃO DA NATUREZA JURÍDICA", "TÍTULO DO ESTABELECIMENTO (NOME DE FANTASIA)", "TÍTULO DO ESTABELECIMENTO",
    "NÚMERO DE INSCRIÇÃO", "DATA DE ABERTURA", "NOME EMPRESARIAL", "PORTE", "LOGRADOURO", "NÚMERO", "COMPLEMENTO", "CEP", "BAIRRO/DISTRITO", "MUNICÍPIO", "UF", "ENDEREÇO ELETRÔNICO", "TELEFONE",
    "ENTE FEDERATIVO RESPONSÁVEL (EFR)", "SITUAÇÃO CADASTRAL", "DATA DA SITUAÇÃO CADASTRAL", "MOTIVO DE SITUAÇÃO CADASTRAL", "SITUAÇÃO ESPECIAL", "DATA DA SITUAÇÃO ESPECIAL"];
  function porRotulos(texto, rotulos) {
    var t = sem(String(texto || "").replace(/\s+/g, " ")).toUpperCase(), mapa = {}, pos = [];
    var lista = rotulos.map(function (r) { return sem(r).toUpperCase(); }).sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp("(" + lista.map(function (r) { return r.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&").replace(/ /g, "\\s+"); }).join("|") + ")", "g"), m;
    var orig = String(texto || "").replace(/\s+/g, " ");
    while ((m = re.exec(t))) pos.push({ r: m[1].replace(/\s+/g, " "), i: m.index, f: m.index + m[0].length });
    pos.forEach(function (p, k) { if (!mapa[p.r])  mapa[p.r] = bonito(orig.slice(p.f, k + 1 < pos.length ? pos[k + 1].i : p.f + 200)); });
    return mapa;
  }
  function cartaoCnpj(texto) {
    var t = sem(texto).toUpperCase();
    if (!/COMPROVANTE DE INSCRI|CADASTRO NACIONAL DA PESSOA JURIDICA|NATUREZA JURIDICA/.test(t)) return null;
    var m = porRotulos(texto, ROT_CNPJ), c = [], cn = cnpjsDe(texto)[0];
    function v(r) { var x = m[sem(r).toUpperCase()]; return lixo(x) ? "" : x; }
    if (cn) c.push([G_ID, "CNPJ", fmtCnpj(cn)]);
    var ab = iso(v("DATA DE ABERTURA")) || ""; if (ab) c.push([G_ID, "Data de abertura", br(ab)]);
    var rs = v("NOME EMPRESARIAL"); if (rs) c.push([G_ID, "Razão social", rs]);
    var nf = v("TÍTULO DO ESTABELECIMENTO (NOME DE FANTASIA)") || v("TÍTULO DO ESTABELECIMENTO"); if (nf) c.push([G_ID, "Nome fantasia", nf.replace(/\s*(PORTE|C[ÓO]DIGO E DESCRI).*$/i, "")]);
    var np = v("CÓDIGO E DESCRIÇÃO DA NATUREZA JURÍDICA"); if (np) c.push([G_ID, "Natureza jurídica", np.replace(/\s*(LOGRADOURO).*$/i, "")]);
    var cna = v("CÓDIGO E DESCRIÇÃO DA ATIVIDADE ECONÔMICA PRINCIPAL"); if (cna) c.push([G_FIS, "Atividade principal (CNAE)", cna]);
    var lg = v("LOGRADOURO"), nu = v("NÚMERO"), co = v("COMPLEMENTO");
    if (lg) c.push([G_END, "Endereço", lg + (nu ? ", " + nu : "") + (co ? " - " + co : "")]);
    var cep = (v("CEP").match(/\d{2}\.?\d{3}-?\d{3}/) || [""])[0], mu = v("MUNICÍPIO"), uf = (v("UF").match(/^[A-Z]{2}/) || [""])[0];
    if (mu || cep) c.push([G_END, "Cidade / CEP", (mu ? bonito(mu) + (uf ? " - " + uf : "") : "") + (cep ? (mu ? ", " : "") + cep.replace(/^(\d{2})\.?(\d{3})-?(\d{3})$/, "$1$2-$3").replace(/^(\d{5})(\d{3})$/, "$1-$2") : "")]);
    var em = (v("ENDEREÇO ELETRÔNICO").match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/) || [""])[0]; if (em) c.push([G_END, "E-mail", em.toLowerCase()]);
    var tel = (v("TELEFONE").match(/\(?\d{2}\)?\s?\d{4,5}-?\d{4}/) || [""])[0]; if (tel) c.push([G_END, "Telefone / WhatsApp", tel]);
    var sit = v("SITUAÇÃO CADASTRAL"); if (sit) c.push([G_FIS, "Situação cadastral", sit.replace(/\s*DATA DA SITUA.*$/i, "")]);
    return { tipo: "Cartão CNPJ", nome: "Cartão CNPJ", categoria: 0, campos: c };
  }

  // ---------- dados bancários / comprovante ----------
  var BANCOS = [["ITAU", "Itaú"], ["BRADESCO", "Bradesco"], ["SANTANDER", "Santander"], ["BANCO DO BRASIL", "Banco do Brasil"], ["CAIXA ECONOMICA", "Caixa Econômica Federal"], ["NUBANK", "Nubank"], ["NU PAGAMENTOS", "Nubank"], ["BANCO INTER", "Inter"], ["SICOOB", "Sicoob"], ["SICREDI", "Sicredi"], ["C6 BANK", "C6 Bank"], ["PAGBANK", "PagBank"], ["MERCADO PAGO", "Mercado Pago"], ["BANCO PAN", "Banco Pan"], ["BTG", "BTG Pactual"]];
  function banco(texto) {
    var t = sem(texto).toUpperCase().replace(/[ \t]+/g, " ");
    var ag = /AG[EÊ]?NCIA\s*[:.\-]?\s*(\d{3,5}(?:-\d)?)/.exec(t) || /\bAG\.?\s*[:\-]?\s*(\d{3,5}(?:-\d)?)/.exec(t);
    var ct = /CONTA(?:\s+(?:CORRENTE|POUPANCA|PAGAMENTO))?\s*[:.\-]?\s*(\d{3,12}\s?-\s?[\dX])/.exec(t) || /\bC\/?C\.?\s*[:\-]?\s*(\d{3,12}\s?-\s?[\dX])/.exec(t);
    if (!ag && !ct && !/CHAVE PIX|DADOS BANCARIOS|COMPROVANTE DE (TRANSFERENCIA|PIX|PAGAMENTO)/.test(t)) return null;
    var c = [], nb = "";
    BANCOS.forEach(function (b) { if (!nb && t.indexOf(b[0]) >= 0) nb = b[1]; });
    if (nb) c.push([G_BCO, "Banco", nb]);
    if (ag) c.push([G_BCO, "Agência", ag[1]]);
    if (ct) c.push([G_BCO, "Conta", ct[1].replace(/\s/g, "")]);
    var ti = /(?:TITULAR|FAVORECIDO|NOME)\s*[:\-]\s*([A-Z][A-Z0-9 .&'\/\-]{4,70})/.exec(t);
    if (ti) c.push([G_BCO, "Titular da conta", bonito(ti[1]).replace(/\s+(CNPJ|CPF|AG[EÊ]NCIA|CONTA|BANCO|CHAVE).*$/, "")]);
    var px = /CHAVE(?:\s+PIX)?\s*[:\-]?\s*([^\s]+)/.exec(sem(texto).toUpperCase().replace(/[ \t]+/g, " "));
    if (px) {
      var orig = String(texto).replace(/[ \t]+/g, " "), mo = /chave(?:\s+pix)?\s*[:\-]?\s*([^\s]+)/i.exec(orig), ch = mo ? mo[1].replace(/[,;]+$/, "") : "";
      if (/@/.test(ch) || /^[\d.\-\/()+]{8,}$/.test(ch) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(ch)) c.push([G_BCO, "Chave Pix", ch]);
    }
    return { tipo: "Dados bancários", nome: "Dados bancários", categoria: 7, campos: c };
  }

  // ---------- CNH do titular ----------
  function cnh(texto) {
    var t = sem(texto).toUpperCase();
    if (!/CARTEIRA NACIONAL DE HABILITA|DRIVER LICENSE|PERMISSAO PARA DIRIGIR|CNH/.test(t)) return null;
    var r = window.AGE_LER_CNH ? window.AGE_LER_CNH(texto) : {}, c = [], cp = cpfsDe(texto)[0];
    var nm = /NOME(?:\s+E\s+SOBRENOME)?[^A-Z\n]{0,12}\n+\s*([A-Z][A-Z ]{6,60})\b/.exec(t);
    if (nm) c.push([G_PES, "Nome completo", bonito(nm[1])]);
    if (cp) c.push([G_PES, "CPF", fmtCpf(cp)]);
    if (r.numero) c.push([G_PES, "CNH nº", r.numero]);
    if (r.categoria) c.push([G_PES, "CNH categoria", r.categoria]);
    if (r.validade) c.push([G_PES, "CNH validade", br(r.validade)]);
    return { tipo: "CNH", nome: "CNH do titular", categoria: 8, validade: r.validade || "", campos: c };
  }

  // ---------- certidões e certificados (validade) ----------
  function certidao(texto) {
    var t = sem(texto).toUpperCase().replace(/\s+/g, " ");
    var tipos = [[/DEBITOS RELATIVOS AOS TRIBUTOS FEDERAIS|CERTIDAO.*RECEITA FEDERAL|DIVIDA ATIVA DA UNIAO/, "Certidão negativa federal"], [/CERTIFICADO DE REGULARIDADE DO FGTS|\bCRF\b/, "Certidão FGTS (CRF)"], [/DEBITOS TRABALHISTAS|\bCNDT\b/, "Certidão trabalhista (CNDT)"], [/CERTIDAO/, "Certidão"]];
    var nome = ""; tipos.forEach(function (x) { if (!nome && x[0].test(t)) nome = x[1]; });
    if (!nome) return null;
    var m = /(?:VALIDADE|VALIDA ATE|VALIDO ATE|VENCIMENTO)[^0-9]{0,25}(\d{2}\s*[\/.\-]\s*\d{2}\s*[\/.\-]\s*\d{4})/.exec(t) || /\b(?:VALIDADE|VALIDA ATE)\b.{0,60}?(\d{2}\/\d{2}\/\d{4})/.exec(t);
    var v = m ? iso(m[1]) : "", c = [];
    if (v) c.push([G_FIS, nome + " – validade", br(v)]);
    return { tipo: nome, nome: nome, categoria: 2, validade: v, campos: c };
  }

  function identificar(texto) {
    if (!texto || String(texto).trim().length < 20) return null;
    return cartaoCnpj(texto) || cnh(texto) || banco(texto) || certidao(texto) || null;
  }

  // ---------- caixas editáveis (conferir antes de salvar) ----------
  function blocoHTML(r, existentes, pre) {
    var ex = {}; (existentes || []).forEach(function (x) { ex[x.grupo + "|" + x.rotulo] = x.valor || ""; });
    if (!r || !r.campos.length) return '<div class="aviso">Li o arquivo, mas não achei dados para preencher. Preencha à mão em 🏢 Dados da empresa.</div>';
    return '<div class="aviso ok">🔎 Reconhecido: <b>' + esc(r.tipo) + '</b>. <b>Confira antes de salvar</b> (a leitura de foto depende da qualidade da imagem). Desmarque o que não quiser guardar.</div>' +
      r.campos.map(function (f, i) {
        var k = f[0] + "|" + f[1], tem = ex[k] !== undefined && ex[k] !== "", igual = tem && sem(ex[k]).trim().toLowerCase() === sem(f[2]).trim().toLowerCase();
        return '<div class="duas" data-lc="' + i + '" style="align-items:center;margin:4px 0"><label class="marca-linha" style="min-width:42%"><input type="checkbox" class="lc-on"' + (igual ? "" : " checked") + '> <b>' + esc(f[1]) + '</b> <span class="mudo peq">(' + esc(f[0]) + ")</span></label>" +
          '<input type="text" class="lc-v" value="' + esc(f[2]) + '" maxlength="400">' +
          (igual ? '<div class="mudo peq">já está igual no app</div>' : tem ? '<div class="mudo peq">hoje no app: ' + esc(ex[k]) + " (será substituído)</div>" : "") + "</div>";
      }).join("");
  }
  function coletar(el, r) {
    var out = [];
    $$("[data-lc]", el).forEach(function (d) {
      var f = r.campos[+d.dataset.lc], v = $(".lc-v", d).value.trim();
      if ($(".lc-on", d).checked && v) out.push({ grupo: f[0], rotulo: f[1], valor: v });
    });
    return out;
  }
  // grava em empresa_dados (atualiza o que já existe pelo grupo+rótulo, cria o que falta)
  function gravar(P, itens) {
    if (!itens.length) return Promise.resolve(0);
    return Promise.resolve(P.sb.from("empresa_dados").select("id,grupo,rotulo").limit(1000)).then(function (r) {
      if (r.error) throw r.error;
      var ex = {}; (r.data || []).forEach(function (x) { ex[x.grupo + "|" + x.rotulo] = x.id; });
      var novos = [], cadeia = Promise.resolve(), agora = new Date().toISOString();
      itens.forEach(function (it) {
        var id = ex[it.grupo + "|" + it.rotulo];
        if (id) cadeia = cadeia.then(function () { return Promise.resolve(P.sb.from("empresa_dados").update({ valor: it.valor, atualizado_em: agora }).eq("id", id)).then(function (u) { if (u.error) throw u.error; }); });
        else novos.push({ grupo: it.grupo, rotulo: it.rotulo, valor: it.valor, ordem: 100 });
      });
      return cadeia.then(function () { return novos.length ? Promise.resolve(P.sb.from("empresa_dados").insert(novos)).then(function (u) { if (u.error) throw u.error; }) : null; })
        .then(function () { if (window.AGE_EMPRESA) window.AGE_EMPRESA.recarregar(); return itens.length; });
    });
  }
  function lerArq(f, progresso) {
    return window.AGE_PAG.lerArquivo(f).then(function (r) { return r.texto; });
  }

  // janela própria (Dados da empresa → 📄 Ler documento): só os dados; o arquivo NÃO é guardado
  function janelaDados(arquivos, P, depois) {
    var j = A.janela('<p class="mudo peq">Só os <b>dados</b> são guardados. O arquivo não fica no app (para guardar o arquivo, use 📁 Documentos da firma).</p><div id="lc-st" class="peq"></div><div id="lc-itens"></div><div id="lc-msg"></div>' +
      '<div class="acoes"><button class="prim" id="lc-ok" disabled>💾 Salvar em Dados da empresa</button><button id="lc-x">Cancelar</button></div>', { titulo: "📄 Ler documento", larga: true, fixa: true });
    var el = j.el, lidos = [], existentes = [];
    $("#lc-x", el).onclick = function () { j.fechar(); };
    (window.AGE_EMPRESA ? window.AGE_EMPRESA.lista(P) : Promise.resolve([])).then(function (l) { existentes = l || []; }, function () { /* sem lista: tudo novo */ }).then(function () {
      return arquivos.reduce(function (pr, f, i) {
        return pr.then(function () {
          $("#lc-st", el).innerHTML = '<span class="carregando"></span> Lendo ' + (i + 1) + " de " + arquivos.length + "... (a 1ª foto demora um pouco)";
          return lerArq(f).then(function (t) { lidos.push({ f: f, r: identificar(t) }); }, function (e) { lidos.push({ f: f, erro: A.msgErro ? A.msgErro(e) : String(e && e.message || e) }); });
        });
      }, Promise.resolve());
    }).then(function () {
      $("#lc-st", el).textContent = "";
      $("#lc-itens", el).innerHTML = lidos.map(function (x, i) {
        return '<div class="cartao" data-lx="' + i + '"><div class="peq"><b>' + esc(x.f.name) + "</b></div>" + (x.erro ? '<div class="aviso erro">' + esc(x.erro) + "</div>" : blocoHTML(x.r, existentes)) + "</div>";
      }).join("");
      $("#lc-ok", el).disabled = !lidos.some(function (x) { return x.r && x.r.campos.length; });
    });
    $("#lc-ok", el).onclick = function () {
      var btn = this, todos = [];
      lidos.forEach(function (x, i) { if (x.r) coletar($('[data-lx="' + i + '"]', el), x.r).forEach(function (d) { todos.push(d); }); });
      btn.disabled = true;
      gravar(P, todos).then(function (n) { A.avisar("🏢 " + n + " dado(s) salvo(s) em Dados da empresa.", "ok"); j.fechar(); if (depois) depois(); })
        .catch(function (e) { btn.disabled = false; $("#lc-msg", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</div>"; });
    };
  }

  window.AGE_LERDOC = { identificar: identificar, blocoHTML: blocoHTML, coletar: coletar, gravar: gravar, lerTexto: lerArq, janelaDados: janelaDados };
})();
