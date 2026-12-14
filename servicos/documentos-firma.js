// Painel do dono — 📁 DOCUMENTOS DA FIRMA: cartão CNPJ, contrato social/MEI, certidões, alvarás, NR-10/NR-35, apólice etc.
// Guarda os arquivos (PDF ou foto) no Storage (bucket fotos, pasta admin/documentos-firma/) e a lista na tabela documentos_firma.
// Envia por WhatsApp, e-mail ou 📤 Compartilhar (no celular anexa os arquivos de verdade). Sem anexo, vai um link seguro que vale 7 dias.
// Controla a validade das certidões (selo vence em N dias). Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, docs = [], semTab = false, sel = {}, filtro = { busca: "", cat: "" };
  var LIMITE = 5 * 1024 * 1024;           // limite da pasta de arquivos (5 MB por arquivo)
  var DIAS_LINK = 7, LS_DEST = "age_docs_destinos";
  var CATEG = ["Cadastro (CNPJ, inscrições)", "Contrato social / MEI", "Certidões", "Alvará e licenças", "Treinamentos (NR-10, NR-35)", "Seguro e apólice", "Atestados e portfólio", "Banco e pagamento", "Outros"];
  // atalhos: nome sugerido → categoria
  var ATALHOS = [["Cartão CNPJ", 0], ["Inscrição municipal", 0], ["Contrato social / CCMEI", 1], ["Certidão negativa federal", 2], ["Certidão FGTS (CRF)", 2], ["Certidão trabalhista (CNDT)", 2],
    ["Certidão estadual", 2], ["Certidão municipal", 2], ["Alvará de funcionamento", 3], ["Certificado NR-10", 4], ["Certificado NR-35", 4], ["Apólice de seguro", 5], ["Atestado de capacidade técnica", 6], ["Dados bancários", 7]];

  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function semT(e) { return /does not exist|schema cache|PGRST205|42P01/i.test(String((e && (e.message || e.code)) || e)); }
  function erro(e) { A.avisar(A.msgErro ? A.msgErro(e) : (e && e.message) || String(e), "erro"); }
  function hoje() { return A.isoLocal(new Date()); }
  function dias(a, b) { return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  function semAcento(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function kb(n) { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function lerLS(k) { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { return []; } }
  function gravarLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem espaço: tudo bem */ } }

  function selo(d) {
    if (!d.validade) return "";
    var n = dias(hoje(), d.validade);
    if (n < 0) return ' <span class="selo critico">vencido há ' + (-n) + " dia(s)</span>";
    if (n <= 30) return ' <span class="selo atencao">vence em ' + n + " dia(s)</span>";
    return ' <span class="selo bom">válido até ' + esc(A.dataSimples(d.validade)) + "</span>";
  }
  function icone(d) { return d.tipo === "application/pdf" ? "📄" : "🖼"; }
  function nomeArq(d) { var ext = d.tipo === "application/pdf" ? ".pdf" : ".jpg"; return String(d.nome || "documento").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80) + ext; }

  // ---------- dados ----------
  function carregar(depois) {
    Promise.resolve(P.sb.from("documentos_firma").select("*").order("criado_em", { ascending: false }).limit(1000)).then(function (r) {
      if (r && r.error) throw r.error;
      docs = (r && r.data) || []; semTab = false; depois();
    }).catch(function (e) { if (semT(e)) { semTab = true; docs = []; depois(); } else { erro(e); docs = []; depois(); } });
  }

  // ---------- tela ----------
  function ver(c, ctx) {
    P = ctx; sel = {};
    c.innerHTML = '<div class="cab-secao"><h2>📁 Documentos da firma</h2><span><button class="prim" id="df-novo">➕ Adicionar documento</button></span></div>' +
      '<p class="mudo peq" style="margin-top:-4px">Guarde aqui os documentos da AGE (cartão CNPJ, certidões, alvará, NR-10, NR-35...). Marque os que quer mandar e envie por <b>WhatsApp</b>, <b>e-mail</b> ou <b>📤 Compartilhar</b>. ' +
      "Formatos: PDF ou foto, até 5 MB cada (Word ou Excel: salve como PDF antes).</p>" +
      '<div id="df-aviso"></div><input type="file" id="df-arq" multiple accept="image/*,application/pdf,.pdf" class="oculto">' +
      '<div class="filtros"><input type="search" id="df-busca" placeholder="🔍 Buscar documento" value="' + esc(filtro.busca) + '"><select id="df-cat"><option value="">Todas as categorias</option>' +
      CATEG.map(function (x) { return '<option value="' + esc(x) + '"' + (filtro.cat === x ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + '</select></div>' +
      '<div id="df-barra"></div><div id="df-lista"><span class="carregando"></span></div>';
    $("#df-novo").onclick = function () { $("#df-arq").value = ""; $("#df-arq").click(); };
    $("#df-arq").onchange = function () { var fs = Array.prototype.slice.call(this.files || []); this.value = ""; if (fs.length) novos(fs); };
    $("#df-busca").oninput = function () { filtro.busca = this.value; listar(); };
    $("#df-cat").onchange = function () { filtro.cat = this.value; listar(); };
    carregar(listar);
  }
  function visiveis() {
    var b = semAcento(filtro.busca);
    return docs.filter(function (d) {
      return (!filtro.cat || d.categoria === filtro.cat) && (!b || b.split(/\s+/).every(function (p) { return semAcento(d.nome + " " + (d.categoria || "") + " " + (d.obs || "")).indexOf(p) >= 0; }));
    });
  }
  function selecionados() { return docs.filter(function (d) { return sel[d.id]; }); }
  function listar() {
    var r = $("#df-lista"); if (!r) return;
    $("#df-aviso").innerHTML = semTab ? '<div class="aviso">Para guardar os documentos, rode no Supabase o texto do <b>documentos-firma.sql</b> (tabela <b>documentos_firma</b>). Depois, atualize a página.</div>' : "";
    var venc = docs.filter(function (d) { return d.validade && dias(hoje(), d.validade) <= 30; });
    var avisoVenc = venc.length ? '<div class="aviso">⚠ ' + venc.length + " documento(s) vencido(s) ou perto de vencer: " + venc.map(function (d) { return esc(d.nome); }).join(" · ") + ". Peça a certidão nova e substitua.</div>" : "";
    if (!docs.length) { r.innerHTML = avisoVenc + '<div class="cartao vazio">Nenhum documento guardado ainda. Toque em ➕ Adicionar documento.</div>'; barra(); return; }
    var ls = visiveis();
    r.innerHTML = avisoVenc + (ls.map(function (d) {
      return '<div class="cartao" data-df="' + d.id + '"><div class="linha"><label style="display:flex;gap:8px;align-items:center;margin:0;flex:1;cursor:pointer">' +
        '<input type="checkbox" data-df-sel' + (sel[d.id] ? " checked" : "") + '><h3 style="margin:0">' + icone(d) + " " + esc(d.nome) + "</h3></label></div>" +
        '<div class="peq">' + esc(d.categoria || "Outros") + " · " + kb(d.tamanho) + " · guardado em " + esc(A.dataSimples(String(d.criado_em || "").slice(0, 10))) + selo(d) + (d.obs ? "<br>" + esc(d.obs) : "") + "</div>" +
        '<div class="acoes" style="margin-top:6px"><button class="peq" data-df-abrir>Abrir</button><button class="peq" data-df-env>📤 Enviar</button><button class="peq" data-df-ed>✏️ Editar</button><button class="peq perigo" data-df-del>🗑 Excluir</button></div></div>';
    }).join("") || '<div class="cartao vazio">Nada com essa busca.</div>');
    $$("[data-df]", r).forEach(function (cx) {
      var d = docs.filter(function (x) { return x.id === cx.dataset.df; })[0];
      $("[data-df-sel]", cx).onchange = function () { if (this.checked) sel[d.id] = true; else delete sel[d.id]; barra(); };
      $("[data-df-abrir]", cx).onclick = function () { abrir(d); };
      $("[data-df-env]", cx).onclick = function () { enviar([d]); };
      $("[data-df-ed]", cx).onclick = function () { editar(d); };
      $("[data-df-del]", cx).onclick = function () { excluir(d); };
    });
    barra();
  }
  function barra() {
    var b = $("#df-barra"); if (!b) return;
    var ss = selecionados();
    if (!ss.length) { b.innerHTML = docs.length ? '<div class="peq mudo" style="margin-bottom:8px">Marque um ou mais documentos para enviar juntos.</div>' : ""; return; }
    b.innerHTML = '<div class="cartao" style="border:2px solid var(--primaria,#14325c)"><b>' + ss.length + " documento(s) marcado(s)</b> " +
      '<div class="acoes" style="margin-top:6px"><button class="prim" id="df-env-sel">📤 Enviar marcados</button><button id="df-todos">Marcar todos</button><button id="df-limpar">Limpar</button></div></div>';
    $("#df-env-sel").onclick = function () { enviar(selecionados()); };
    $("#df-limpar").onclick = function () { sel = {}; listar(); };
    $("#df-todos").onclick = function () { visiveis().forEach(function (d) { sel[d.id] = true; }); listar(); };
  }

  // ---------- adicionar ----------
  function novos(fs) {
    var itens = [], recusados = [];
    fs.forEach(function (f) {
      var pdf = /pdf/i.test(f.type || "") || /\.pdf$/i.test(f.name || ""), img = /^image\//i.test(f.type || "");
      if (!pdf && !img) { recusados.push(f.name + " (só PDF ou foto)"); return; }
      if (pdf && f.size > LIMITE) { recusados.push(f.name + " (passa de 5 MB)"); return; }
      itens.push({ f: f, pdf: pdf, nome: String(f.name || "documento").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[_]+/g, " ").trim() });
    });
    if (recusados.length) A.avisar("Não entraram: " + recusados.join(", "), "erro");
    if (!itens.length) return;
    var j = A.janela('<p class="mudo peq">Confira o nome e escolha a categoria de cada arquivo. A <b>validade</b> é para certidões e certificados: o app avisa quando estiver perto de vencer.</p>' +
      itens.map(function (it, i) {
        return '<div class="cartao" data-i="' + i + '"><div class="peq"><b>' + (it.pdf ? "📄" : "🖼") + " " + esc(it.f.name) + "</b> · " + kb(it.f.size) + "</div>" +
          '<label>Nome do documento<input type="text" class="df-n" list="df-sug" value="' + esc(it.nome) + '"></label>' +
          '<label>Categoria<select class="df-c">' + CATEG.map(function (x, k) { return '<option value="' + esc(x) + '"' + (k === chuteCat(it.nome) ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select></label>" +
          '<label>Validade (opcional)<input type="date" class="df-v"></label>' +
          '<div class="df-lido peq mudo" data-lido="' + i + '">' + (window.AGE_LERDOC && window.AGE_PAG ? '<span class="carregando"></span> Lendo o documento para preencher os dados...' : "") + "</div></div>";
      }).join("") + '<datalist id="df-sug">' + ATALHOS.map(function (a) { return '<option value="' + esc(a[0]) + '">'; }).join("") + "</datalist>" +
      '<div class="acoes"><button class="prim" id="df-ok">💾 Guardar</button><button id="df-cancela">Cancelar</button></div><div id="df-msg" class="peq"></div>', { titulo: "Adicionar documentos" });
    $$(".df-n", j.el).forEach(function (inp, i) {
      inp.addEventListener("change", function () { var k = chuteCat(inp.value); if (k >= 0) $$(".df-c", j.el)[i].selectedIndex = k; });
    });
    $("#df-cancela", j.el).onclick = function () { j.fechar(); };
    // leitura automática (foto ou PDF): sugere nome, categoria e validade e mostra os dados para conferir e guardar em 🏢 Dados da empresa
    var lidos = {}, existentes = [];
    if (window.AGE_LERDOC && window.AGE_PAG) {
      (window.AGE_EMPRESA ? window.AGE_EMPRESA.lista(P) : Promise.resolve([])).then(function (l) { existentes = l || []; }, function () { /* tudo novo */ }).then(function () {
        return itens.reduce(function (pr, it, i) {
          return pr.then(function () {
            var cx = $('[data-lido="' + i + '"]', j.el); if (!cx) return null;
            return window.AGE_LERDOC.lerTexto(it.f).then(function (t) {
              var r = window.AGE_LERDOC.identificar(t); lidos[i] = r;
              var card = cx.parentNode;
              if (r) {
                var nome = $(".df-n", card), cat = $(".df-c", card), val = $(".df-v", card);
                if (nome.value === it.nome) nome.value = r.nome;
                if (r.categoria >= 0) cat.selectedIndex = r.categoria;
                if (r.validade && !val.value) val.value = r.validade;
              }
              cx.className = "df-lido"; cx.innerHTML = window.AGE_LERDOC.blocoHTML(r, existentes);
            }).catch(function (e) { cx.innerHTML = "Não consegui ler este arquivo (" + esc(A.msgErro ? A.msgErro(e) : (e && e.message) || e) + "). Preencha à mão."; });
          });
        }, Promise.resolve());
      });
    }
    $("#df-ok", j.el).onclick = function () {
      var btn = this; btn.disabled = true;
      var cxs = $$("[data-i]", j.el), feitos = 0, falhas = [];
      $("#df-msg", j.el).innerHTML = '<span class="carregando"></span> Guardando...';
      var cadeia = Promise.resolve();
      cxs.forEach(function (cx) {
        var it = itens[Number(cx.dataset.i)];
        cadeia = cadeia.then(function () {
          var nome = ($(".df-n", cx).value || "").replace(/\s+/g, " ").trim();
          if (!nome) throw new Error("Escreva o nome de " + it.f.name + ".");
          return guardar(it, { nome: nome, categoria: $(".df-c", cx).value, validade: $(".df-v", cx).value || null }).then(function () {
            feitos++;
            var i = Number(cx.dataset.i), r = lidos[i];
            if (r && window.AGE_LERDOC) {
              var dd = window.AGE_LERDOC.coletar($('[data-lido="' + i + '"]', cx) || cx, r);
              if (dd.length) return window.AGE_LERDOC.gravar(P, dd).catch(function (e) { falhas.push("Dados de " + it.f.name + " não foram para Dados da empresa: " + A.msgErro(e)); });
            }
          });
        }).catch(function (e) { falhas.push(it.f.name + ": " + A.msgErro(e)); });
      });
      cadeia.then(function () {
        if (falhas.length) { $("#df-msg", j.el).innerHTML = '<div class="aviso erro">' + falhas.map(esc).join("<br>") + "</div>"; btn.disabled = false; if (feitos) carregar(listar); return; }
        A.avisar("📁 " + feitos + " documento(s) guardado(s).", "ok"); j.fechar(); carregar(listar);
      });
    };
  }
  function chuteCat(nome) {
    var n = semAcento(nome);
    if (/cnpj|inscricao|cadastro/.test(n)) return 0;
    if (/contrato social|ccmei|mei\b|estatuto/.test(n)) return 1;
    if (/certidao|cnd|crf|fgts|negativa/.test(n)) return 2;
    if (/alvara|licenca/.test(n)) return 3;
    if (/nr-?\s?\d|treinamento|certificado/.test(n)) return 4;
    if (/seguro|apolice/.test(n)) return 5;
    if (/atestado|portfolio|capacidade/.test(n)) return 6;
    if (/banco|bancari|pix|conta/.test(n)) return 7;
    return 8;
  }
  function guardar(it, dados) {
    var pr = it.pdf ? Promise.resolve({ bl: it.f, ext: "pdf", tipo: "application/pdf" })
      : A.prepararFoto(it.f, [], 2000).then(function (bl) { return { bl: bl, ext: "jpg", tipo: "image/jpeg" }; });
    return pr.then(function (a) {
      if (a.bl.size > LIMITE) throw new Error("O arquivo passa de 5 MB. Reduza e tente de novo.");
      var cam = "admin/documentos-firma/" + hoje() + "-" + A.uuid() + "." + a.ext;
      return run(P.sb.storage.from("fotos").upload(cam, a.bl, { contentType: a.tipo })).then(function () {
        return run(P.sb.from("documentos_firma").insert({ nome: dados.nome.slice(0, 150), categoria: dados.categoria, arquivo: cam, tipo: a.tipo, tamanho: a.bl.size || it.f.size, validade: dados.validade }).select().single())
          .catch(function (e) { run(P.sb.storage.from("fotos").remove([cam])).catch(function () { /* fica órfão */ }); throw e; });
      });
    });
  }

  // ---------- abrir / editar / excluir ----------
  function link(d, seg) {
    return run(P.sb.storage.from("fotos").createSignedUrls([d.arquivo], seg || 600)).then(function (l) {
      var u = l && l.data ? l.data[0] : (l && l[0]);
      u = u && u.signedUrl; if (!u) throw new Error("Arquivo não encontrado no armazenamento.");
      return u;
    });
  }
  function abrir(d) {
    var w = window.open("", "_blank");
    link(d).then(function (u) { if (w) w.location = u; else window.open(u, "_blank"); }).catch(function (e) { if (w) w.close(); erro(e); });
  }
  function editar(d) {
    var j = A.janela('<label>Nome<input type="text" id="de-n" value="' + esc(d.nome) + '" maxlength="150"></label>' +
      '<label>Categoria<select id="de-c">' + CATEG.map(function (x) { return '<option value="' + esc(x) + '"' + (d.categoria === x ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select></label>" +
      '<label>Validade (opcional)<input type="date" id="de-v" value="' + esc(d.validade || "") + '"></label>' +
      '<label>Observação<input type="text" id="de-o" value="' + esc(d.obs || "") + '" maxlength="200" placeholder="ex.: renovar em março"></label>' +
      '<div class="acoes"><button class="prim" id="de-ok">💾 Salvar</button><button id="de-x">Cancelar</button></div>', { titulo: "Editar documento" });
    $("#de-x", j.el).onclick = function () { j.fechar(); };
    $("#de-ok", j.el).onclick = function () {
      var nome = $("#de-n", j.el).value.replace(/\s+/g, " ").trim(); if (!nome) { A.avisar("Escreva o nome.", "erro"); return; }
      run(P.sb.from("documentos_firma").update({ nome: nome, categoria: $("#de-c", j.el).value, validade: $("#de-v", j.el).value || null, obs: $("#de-o", j.el).value.trim() || null }).eq("id", d.id)).then(function () {
        j.fechar(); carregar(listar);
      }).catch(erro);
    };
  }
  function excluir(d) {
    if (!A.confirmar("Excluir “" + d.nome + "” de vez? O arquivo também é apagado.")) return;
    run(P.sb.from("documentos_firma").delete().eq("id", d.id)).then(function () {
      run(P.sb.storage.from("fotos").remove([d.arquivo])).catch(function () { /* fica órfão: sem problema */ });
      delete sel[d.id]; docs = docs.filter(function (x) { return x.id !== d.id; }); listar();
    }).catch(erro);
  }

  // ---------- enviar ----------
  function enviar(ls) {
    if (!ls.length) { A.avisar("Marque pelo menos um documento.", "erro"); return; }
    var E = A.CFG.EMPRESA || {}, de = E.nome || "AGE Elétrica e Pintura", dest = lerLS(LS_DEST);
    var msgBase = function (links) {
      return "Olá! Segue(m) o(s) documento(s) da " + de + ":\n\n" + ls.map(function (d, i) { return "• " + d.nome + (links ? ": " + links[i] : ""); }).join("\n") +
        (links ? "\n\nOs links ficam disponíveis por " + DIAS_LINK + " dias." : "") + "\n\nQualquer dúvida, estou à disposição.\n" + de + (E.telefone ? "\n" + E.telefone : "");
    };
    var j = A.janela('<div class="peq" style="margin-bottom:8px">' + ls.map(function (d) { return icone(d) + " " + esc(d.nome); }).join("<br>") + "</div>" +
      '<label>Para (WhatsApp ou e-mail)<input type="text" id="dn-p" data-sem-correcao list="dn-lista" placeholder="(31) 99999-9999 ou nome@empresa.com.br" autocomplete="off"></label>' +
      '<datalist id="dn-lista">' + dest.map(function (x) { return '<option value="' + esc(x) + '">'; }).join("") + "</datalist>" +
      '<div class="acoes" style="flex-direction:column">' +
      '<button class="prim" id="dn-zap">💬 WhatsApp (mensagem com links)</button>' +
      '<button id="dn-mail">✉️ E-mail (mensagem com links)</button>' +
      '<button id="dn-share">📤 Compartilhar com os arquivos anexados (celular)</button></div>' +
      '<p class="mudo peq" style="margin-top:8px">• <b>WhatsApp e e-mail</b>: vão com <b>links seguros que valem ' + DIAS_LINK + " dias</b>. Quem receber abre ou baixa o arquivo.<br>" +
      "• <b>Compartilhar</b>: no celular, anexa os arquivos de verdade e deixa escolher WhatsApp, e-mail, Telegram etc.</p><div id=\"dn-msg\" class=\"peq\"></div>", { titulo: "Enviar documentos" });
    function guardarDestino(v) { v = String(v || "").trim(); if (!v) return; var n = [v].concat(dest.filter(function (x) { return x !== v; })).slice(0, 10); gravarLS(LS_DEST, n); }
    function links(btn, rotulo) {
      var m = $("#dn-msg", j.el); m.innerHTML = '<span class="carregando"></span> Gerando links...'; btn.disabled = true;
      return Promise.all(ls.map(function (d) { return link(d, DIAS_LINK * 86400); })).then(function (us) { m.textContent = ""; btn.disabled = false; return us; })
        .catch(function (e) { btn.disabled = false; m.innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; return null; });
    }
    $("#dn-zap", j.el).onclick = function () {
      var btn = this, p = $("#dn-p", j.el).value.trim();
      if (p && /@/.test(p)) { A.avisar("Isso é um e-mail. Use o botão de e-mail ou digite um telefone.", "erro"); return; }
      links(btn).then(function (us) {
        if (!us) return; guardarDestino(p);
        var txt = msgBase(us);
        A.abrirZap(A.soDigitos(p).length >= 10 ? A.linkZap(p, txt) : "https://wa.me/?text=" + encodeURIComponent(txt));
        A.avisar(A.soDigitos(p).length >= 10 ? "WhatsApp aberto com a mensagem pronta." : "WhatsApp aberto: escolha o contato.", "ok");
      });
    };
    $("#dn-mail", j.el).onclick = function () {
      var btn = this, p = $("#dn-p", j.el).value.trim();
      if (p && !/@/.test(p)) { A.avisar("Isso não parece e-mail. Digite o e-mail do destinatário.", "erro"); return; }
      links(btn).then(function (us) {
        if (!us) return; guardarDestino(p);
        var assunto = ls.length === 1 ? ls[0].nome + " – " + de : "Documentos – " + de;
        var a = document.createElement("a");
        a.href = "mailto:" + encodeURIComponent(p).replace(/%40/g, "@") + "?subject=" + encodeURIComponent(assunto) + "&body=" + encodeURIComponent(msgBase(us));
        document.body.appendChild(a); a.click(); a.remove();
        A.avisar(p ? "E-mail aberto com os links." : "E-mail aberto: falta digitar o destinatário.", "ok");
      });
    };
    $("#dn-share", j.el).onclick = function () {
      var btn = this, m = $("#dn-msg", j.el);
      if (!navigator.share) { m.innerHTML = '<div class="aviso">Este aparelho não tem a lista de compartilhar (comum no computador). Use WhatsApp ou e-mail com links.</div>'; return; }
      m.innerHTML = '<span class="carregando"></span> Preparando os arquivos...'; btn.disabled = true;
      Promise.all(ls.map(function (d) {
        return link(d, 300).then(function (u) { return fetch(u); }).then(function (r) { if (!r.ok) throw new Error("Não consegui baixar " + d.nome); return r.blob(); })
          .then(function (b) { return new File([b], nomeArq(d), { type: d.tipo || b.type }); });
      })).then(function (arqs) {
        btn.disabled = false; m.textContent = "";
        var ok = false; try { ok = !!(navigator.canShare && navigator.canShare({ files: arqs })); } catch (e) { ok = false; }
        if (!ok) { m.innerHTML = '<div class="aviso">Este aparelho não aceita anexar arquivos pelo Compartilhar. Use WhatsApp ou e-mail com links.</div>'; return; }
        guardarDestino($("#dn-p", j.el).value);
        // o toque de "Compartilhar" já foi gasto baixando os arquivos: o celular pode pedir um toque novo
        return navigator.share({ files: arqs, title: de, text: "Documentos da " + de }).then(function () { j.fechar(); }, function (e) {
          if (e && e.name === "AbortError") return;
          m.innerHTML = '<div class="aviso">O celular pediu um novo toque. <button id="dn-de-novo" class="prim peq">📤 Compartilhar agora</button></div>';
          $("#dn-de-novo", j.el).onclick = function () { navigator.share({ files: arqs, title: de, text: "Documentos da " + de }).then(function () { j.fechar(); }, function () { /* fechou */ }); };
        });
      }).catch(function (e) { btn.disabled = false; m.innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; });
    };
  }

  window.AGE_DOCS = { ver: ver };
})();
