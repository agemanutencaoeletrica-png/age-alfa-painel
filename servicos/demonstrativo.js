// Painel do dono — 📄 DEMONSTRATIVOS DE PAGAMENTO (funcionários e parceiros). Sem SQL novo.
// O comprovante Pix lido em 📥 Ler arquivo / 💰 Pagamentos já vai direto para a pessoa certa (reconhecida pelo CNPJ/CPF/chave Pix ou pelo nome).
// Só vale conta da própria pessoa ou do CÔNJUGE cadastrado (nunca filho nem quem não tem vínculo): o que não bate fica EM ABERTO até você marcar o cônjuge.
// Daqui sai o PDF: serviço, o que foi combinado, valor, entrada/adiantamento, pagamentos, saldo e os comprovantes anexados.
// Estado em app_config: parceiro_comprovantes {itens:{<pagamento_id>:{c,id,em}}}, demonstrativos_conjuges {itens:[...]}, demonstrativos_acordos {itens:{<tipo:id>:{...}}}.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, carregado = false, pendente = null;
  var CH_C = "parceiro_comprovantes", CH_J = "demonstrativos_conjuges", CH_A = "demonstrativos_acordos", CH_U = "demonstrativos_auditoria";
  var aud = { hist: [] }, QUEM = "", filaAud = Promise.resolve();
  var cfg = { comp: { itens: {} }, conj: { itens: [] }, acordo: { itens: {} } };
  var TIPOS_PARC = { entrada: "Entrada", adiantamento: "Adiantamento", restante: "Restante", parcela: "Parcela" };
  var TIPOS_FUNC = { diaria: "Diária", salario: "Salário", adiantamento: "Adiantamento", vale: "Vale", reembolso: "Reembolso", combustivel: "Combustível", outro: "Outro" };

  function num(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function din(v) { return A.dinheiro(num(v)); }
  function norm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
  function dig(x) { return String(x || "").replace(/\D/g, ""); }
  function tokens(n) { return norm(n).split(" ").filter(function (w) { return w.length >= 3 && !/^(dos|das|del|ltda|epp|eireli)$/.test(w); }); }
  // mesmo nome: 2+ palavras iguais, ou primeiro e último nome iguais (um nome só não basta: confunde gente diferente)
  function nomeBate(a, b) {
    var ta = tokens(a), tb = tokens(b); if (ta.length < 2 || tb.length < 2) return false;
    var n = ta.filter(function (w) { return tb.indexOf(w) >= 0; }).length;
    return n >= 2 || (ta[0] === tb[0] && ta[ta.length - 1] === tb[tb.length - 1]);
  }
  // CPF/CNPJ do comprovante vem mascarado ("***.123.456-**"): confere os dígitos visíveis contra o número completo
  function docConfere(visivel, completo) {
    var v = dig(visivel), d = dig(completo);
    return (d.length === 11 || d.length === 14) && v.length >= 5 && (v === d || d.indexOf(v) >= 0);
  }
  function chaveIgual(a, b) {
    a = String(a || "").trim().toLowerCase(); b = String(b || "").trim().toLowerCase();
    if (!a || !b) return false;
    if (/[a-z@]/.test(a) || /[a-z@]/.test(b)) return a.replace(/\s/g, "") === b.replace(/\s/g, "");
    var da = dig(a), db = dig(b); return da.length >= 8 && da === db;
  }

  // ---------------- estado no banco ----------------
  function lerCh(ch, pad) {
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", ch)).then(function (r) {
      var c = !r.error && r.data && r.data[0]; return c && c.valor ? c.valor : pad;
    }).catch(function () { return pad; });
  }
  function gravarCh(ch, v) {
    return Promise.resolve(P.sb.from("app_config").upsert({ chave: ch, valor: v, atualizado_em: new Date().toISOString() }, { onConflict: "chave" })).then(function (r) { if (r && r.error) throw r.error; });
  }
  function carregar(ctx) {
    if (ctx) P = ctx;
    if (carregado) return Promise.resolve();
    try { Promise.resolve(P.sb.auth.getUser()).then(function (u) { QUEM = (u && u.data && u.data.user && u.data.user.email) || ""; }).catch(function () {}); } catch (e) { /* sem login */ }
    return Promise.all([lerCh(CH_C, { itens: {} }), lerCh(CH_J, { itens: [] }), lerCh(CH_A, { itens: {} }), lerCh(CH_U, { hist: [] })]).then(function (v) {
      aud = v[3]; aud.hist = Array.isArray(aud.hist) ? aud.hist : [];
      cfg.comp = v[0]; cfg.comp.itens = cfg.comp.itens || {};
      cfg.conj = v[1]; cfg.conj.itens = Array.isArray(cfg.conj.itens) ? cfg.conj.itens : [];
      cfg.acordo = v[2]; cfg.acordo.itens = cfg.acordo.itens || {};
      carregado = true;
    });
  }

  // ---------------- 🔎 auditoria (só acrescenta; nada é apagado nem editado pelo app) ----------------
  // reg = { acao, tipo:'func'|'parc', id, nome, servico?, antes?, depois? }. Guarda quem, quando, o que mudou (antes → depois).
  function auditar(ctx, reg) {
    if (ctx) P = ctx;
    filaAud = filaAud.then(function () { return carregar(); }).then(function () {
      reg.em = new Date().toISOString(); reg.por = QUEM || "";
      aud.hist.push(reg); if (aud.hist.length > 5000) aud.hist = aud.hist.slice(-5000);
      return gravarCh(CH_U, aud);
    }).catch(function () { A.avisar("⚠ O que você fez foi salvo, mas não consegui gravar o histórico de auditoria. Confira sua conexão.", "erro"); });
    return filaAud;
  }
  // só os campos que mudaram: { antes:{campo:valor}, depois:{campo:valor} } (ou null se nada mudou)
  function difer(a, b, campos) {
    var ant = {}, dep = {}, mudou = false;
    campos.forEach(function (c) {
      var x = JSON.stringify(a && a[c] === undefined ? null : a ? a[c] : null), y = JSON.stringify(b && b[c] === undefined ? null : b ? b[c] : null);
      if (x !== y) { ant[c] = a ? a[c] : null; dep[c] = b ? b[c] : null; mudou = true; }
    });
    return mudou ? { antes: ant, depois: dep } : null;
  }
  function textoDif(o) {
    if (!o) return "";
    return Object.keys(o).map(function (k) { var v = o[k]; return k + ": " + (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v)); }).join(" · ");
  }
  function hash12(obj) {
    var t = new TextEncoder().encode(JSON.stringify(obj));
    if (!(window.crypto && crypto.subtle)) return Promise.resolve("SEM-HASH");
    return crypto.subtle.digest("SHA-256", t).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("").slice(0, 12).toUpperCase(); });
  }

  // ---------------- quem é o destinatário do Pix ----------------
  function parceiros() { return (P && P.S.parceiros) || []; }
  function servicosAbertos(pid) { return ((P && P.S.parcServ) || []).filter(function (s) { return s.parceiro_id === pid && s.status === "aberto"; }); }
  function pagsDe(sid) {
    return ((P && P.S.parcPag) || []).filter(function (x) { return x.servico_id === sid; })
      .sort(function (a, b) { return ((a.data || "9999") + (a.hora || "")) < ((b.data || "9999") + (b.hora || "")) ? -1 : 1; });
  }
  function contasServ(s) {
    var ps = pagsDe(s.id), pago = 0;
    ps.forEach(function (x) { if (x.pago_em) pago += Number(x.valor); });
    return { ps: ps, pago: num(pago), falta: num(Math.max(0, Number(s.valor_total) - pago)) };
  }
  function chavePessoa(tipo, id) { return tipo + ":" + id; }
  function pessoa(tipo, id) {
    if (tipo === "func") { var f = P.porId(P.S.func, id); return f ? { tipo: "func", id: id, nome: f.nome, doc: f.pix || "", ref: f } : null; }
    var p = P.porId(P.S.parceiros || [], id); return p ? { tipo: "parc", id: id, nome: p.nome + (p.empresa ? " (" + p.empresa + ")" : ""), doc: p.cnpj || "", ref: p } : null;
  }
  // it = { favorecido, chave, cpf, valor, id }. Devolve { tipo:'func'|'parc', id, por, conjuge, conjNome } ou null (fica em aberto)
  function achar(it) {
    if (!P || !it || it.forma === "especie" || !(it.favorecido || it.chave || it.cpf)) return null;
    // 1) o próprio parceiro, pelo CNPJ
    var r = null;
    parceiros().forEach(function (p) {
      if (r || !p.cnpj) return;
      if ((it.chave && dig(it.chave) === dig(p.cnpj) && dig(p.cnpj).length === 14) || ((it.cnpj || it.cpf) && dig(p.cnpj).length === 14 && docConfere(it.cnpj || it.cpf, p.cnpj))) r = { tipo: "parc", id: p.id, por: "CNPJ", conjuge: false };
    });
    if (r) return r;
    // 2) cônjuge cadastrado (chave/CPF ou nome completo)
    cfg.conj.itens.forEach(function (c) {
      if (r) return;
      var porChave = it.chave && c.chave && chaveIgual(it.chave, c.chave);
      var porCpf = it.cpf && c.cpf && dig(it.cpf).length >= 5 && dig(it.cpf) === dig(c.cpf);
      if (porChave || porCpf || (it.favorecido && c.nome && nomeBate(it.favorecido, c.nome))) r = { tipo: c.tipo, id: c.id, por: porChave ? "chave Pix do cônjuge" : porCpf ? "CPF do cônjuge" : "nome do cônjuge", conjuge: true, conjNome: c.nome };
    });
    if (r && pessoa(r.tipo, r.id)) return r;
    r = null;
    // 3) o próprio parceiro, pelo nome (ou nome da empresa)
    parceiros().forEach(function (p) {
      if (r) return;
      if (it.favorecido && (nomeBate(it.favorecido, p.nome) || (p.empresa && nomeBate(it.favorecido, p.empresa)))) r = { tipo: "parc", id: p.id, por: "nome", conjuge: false };
    });
    return r;
  }
  function registrarConjuge(tipo, id, it) {
    var ja = cfg.conj.itens.filter(function (c) { return c.tipo === tipo && c.id === id && c.nome && it.favorecido && nomeBate(c.nome, it.favorecido); })[0];
    if (ja) return Promise.resolve();
    cfg.conj.itens.push({ tipo: tipo, id: id, nome: it.favorecido || "", chave: it.chave || "", cpf: it.cpf || "", em: new Date().toISOString() });
    return gravarCh(CH_J, cfg.conj).then(function () { return auditar(null, { acao: "cônjuge cadastrado", tipo: tipo, id: id, nome: (pessoa(tipo, id) || {}).nome || "", depois: { nome: it.favorecido || "", cpf: it.cpf || "", chave: it.chave || "" } }); });
  }

  // ---------------- cartão dentro do comprovante lido (💰 Pagamentos) ----------------
  // devolve o HTML do bloco "para quem vai" e guarda em it as escolhas (it.dm_*)
  function cartao(it, recFunc) {
    if (it.forma === "especie" || recFunc) return "";
    if (it.dm_dest === undefined) it.dm_dest = achar(it) || null;
    var d = it.dm_dest, h = "";
    if (d && d.tipo === "parc") {
      var p = pessoa("parc", d.id); if (!p) return "";
      var ss = servicosAbertos(d.id);
      if (it.dm_ok === undefined) it.dm_ok = ss.length > 0;
      if (it.dm_serv === undefined || !ss.some(function (s) { return s.id === it.dm_serv; })) it.dm_serv = ss[0] ? ss[0].id : "";
      var s = ss.filter(function (x) { return x.id === it.dm_serv; })[0];
      var plan = s ? pagsDe(s.id).filter(function (x) { return !x.pago_em && Math.abs(Number(x.valor) - Number(it.valor || 0)) < 0.005; }) : [];
      if (it.dm_pag === undefined || (it.dm_pag && !plan.some(function (x) { return x.id === it.dm_pag; }))) it.dm_pag = plan[0] ? plan[0].id : "";
      it.parc_id = it.dm_ok ? d.id : "";
      h = '<div class="aviso" style="border-left:4px solid #15803d">🤝 <b>Parceiro reconhecido: ' + esc(p.nome) + '</b> <span class="selo bom">pelo ' + esc(d.por) + "</span>" +
        (d.conjuge ? " · 💍 conta do cônjuge (" + esc(d.conjNome) + ")" : "") +
        (ss.length ? '<label class="marca-linha" style="margin-top:4px"><input type="checkbox" data-k="dm_ok"' + (it.dm_ok ? " checked" : "") + "> Encaminhar para o demonstrativo deste parceiro (não lança em Pagamentos da equipe)</label>" +
          (it.dm_ok ? '<label>Serviço</label><select data-k="dm_serv">' + ss.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === it.dm_serv ? " selected" : "") + ">" + esc(x.descricao) + " · combinado " + din(x.valor_total) + "</option>"; }).join("") + "</select>" +
            '<label>Pagamento combinado</label><select data-k="dm_pag"><option value="">➕ Novo pagamento (' + din(it.valor || 0) + ")</option>" + plan.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === it.dm_pag ? " selected" : "") + ">Dar baixa em: " + esc(TIPOS_PARC[x.tipo] || x.tipo) + " " + din(x.valor) + (x.data ? " · " + esc(A.dataSimples(x.data)) : "") + "</option>"; }).join("") + "</select>" : "")
          : '<div class="peq" style="color:var(--critico)">⚠ Este parceiro não tem serviço <b>em andamento</b>: cadastre o serviço em 🤝 Parceiros › 💼 Serviços fechados e leia o comprovante de novo.</div>') + "</div>";
      return h;
    }
    if (d && d.tipo === "func") {
      // cônjuge de funcionário: já escolhe o funcionário
      var fu = pessoa("func", d.id);
      if (fu && it.funcionario_id === undefined) { it.funcionario_id = d.id; it.achadoPor = "cônjuge (" + (d.conjNome || "") + ")"; }
      return fu && d.conjuge ? '<div class="aviso" style="border-left:4px solid #15803d">💍 Conta do <b>cônjuge</b> de <b>' + esc(fu.nome) + "</b> (" + esc(d.conjNome) + "): vai para ele(a).</div>" : "";
    }
    return h;
  }
  // true = o recebedor não é a pessoa nem cônjuge cadastrado: fica em aberto até marcar "é o cônjuge"
  function precisaConjuge(it) {
    if (it.forma === "especie" || it.quita || !(it.favorecido || it.chave)) return false;
    if (it.parc_id) return false;                    // parceiro reconhecido já foi conferido por CNPJ/nome/cônjuge
    var alvo = it.funcionario_id; if (!alvo) return false;
    if (it.achadoPor) return false;                  // funcionário reconhecido (chave Pix, CPF, telefone, nome) ou cônjuge
    var f = P.porId(P.S.func, alvo);                 // escolhido à mão ou aberto pela Equipe: confere se o recebedor é mesmo a pessoa
    if (f && ((it.favorecido && nomeBate(it.favorecido, f.nome)) || (it.chave && chaveIgual(it.chave, f.pix)) || (it.cpf && f.pix && docConfere(it.cpf, f.pix)))) return false;
    return true;
  }
  function terceiro(it) { return precisaConjuge(it) && !it.dm_conj; }
  function avisoAberto(it) {
    if (!precisaConjuge(it)) return "";
    return '<div class="aviso' + (it.dm_conj ? "" : " erro") + '">' + (it.dm_conj ? "💍" : "🔒 <b>Em aberto:</b> o recebedor <b>" + esc(it.favorecido || it.chave || "") + "</b> não é a pessoa escolhida nem um cônjuge cadastrado. Só aceitamos conta da própria pessoa ou do <b>cônjuge</b> (nunca filhos nem quem não tem vínculo).") +
      '<label class="marca-linha" style="margin-top:4px"><input type="checkbox" data-k="dm_conj"' + (it.dm_conj ? " checked" : "") + "> 💍 É o(a) <b>cônjuge</b> desta pessoa (guardar nome e CPF/chave para as próximas)</label></div>";
  }
  function podeSalvar(it) { return !terceiro(it); }

  // ---------------- gravar no parceiro ----------------
  function gravarParceiro(it) {
    return carregar().then(function () {
      var tx = it.id && Object.keys(cfg.comp.itens).filter(function (k) { return cfg.comp.itens[k].id === it.id; })[0];
      if (tx) throw new Error("Este comprovante (mesmo ID da transação) já foi usado em outro pagamento de parceiro.");
      var s = P.porId(P.S.parcServ, it.dm_serv); if (!s) throw new Error("Escolha o serviço do parceiro.");
      var pCom = !it.imagem ? Promise.resolve(null) : A.prepararFoto(it.imagem, [], 1600).then(function (bl) {
        var cam = "admin/pagamentos/" + it.data + "-" + A.uuid() + ".jpg";
        return P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: "image/jpeg" })).then(function () { return cam; });
      }).catch(function () { return null; });
      return pCom.then(function (cam) {
        var dados = { valor: it.valor, data: it.data || null, hora: it.hora || null, pago_em: it.data };
        var gravou;
        if (it.dm_pag) gravou = P.q(P.sb.from("parceiro_pagamentos").update(dados).eq("id", it.dm_pag).select().single()).then(function (n) { P.trocar(P.S.parcPag, n); return n; });
        else {
          var c = contasServ(s);
          dados.servico_id = s.id; dados.tipo = !c.ps.length ? "entrada" : (Number(it.valor) >= c.falta - 0.005 ? "restante" : "parcela");
          if (it.descricao) dados.obs = String(it.descricao).slice(0, 500);
          gravou = P.q(P.sb.from("parceiro_pagamentos").insert(dados).select().single()).then(function (n) { P.S.parcPag.push(n); return n; });
        }
        return gravou.then(function (n) {
          if (!cam && !it.id) return n;
          cfg.comp.itens[n.id] = { c: cam || null, id: it.id || null, em: new Date().toISOString() };
          return gravarCh(CH_C, cfg.comp).then(function () {
            return auditar(null, { acao: it.dm_pag ? "baixa no pagamento combinado (comprovante Pix)" : "pagamento lançado (comprovante Pix)", tipo: "parc", id: s.parceiro_id, nome: (pessoa("parc", s.parceiro_id) || {}).nome || "", servico: s.descricao,
              depois: { tipo: n.tipo, valor: n.valor, data: n.data, hora: n.hora, recebedor_no_comprovante: it.favorecido || "", id_transacao: it.id || "", comprovante: cam ? "anexado" : "sem imagem" } });
          }).then(function () { return n; });
        });
      });
    });
  }
  // chamado por 💰 Pagamentos depois de salvar: abre o demonstrativo se foi tudo para uma só pessoa
  function aposLancar(ctx, alvos) {
    P = ctx;
    var ks = {}; (alvos || []).forEach(function (a) { ks[chavePessoa(a.tipo, a.id)] = a; });
    var lista = Object.keys(ks);
    if (lista.length !== 1) return false;
    pendente = ks[lista[0]]; location.hash = "#demonstrativos"; return true;
  }

  // ---------------- PDF ----------------
  function tx(v) {
    return String(v === null || v === undefined ? "" : v).replace(/[\u2212\u2013\u2014]/g, "-").replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2018\u2019]/g, "'").replace(/\u2022/g, "-").replace(/\u202f/g, " ").replace(/[^\x00-\xff]/g, "");
  }
  function urlsDe(caminhos) {
    if (!caminhos.length) return Promise.resolve({});
    return P.q(P.sb.storage.from("fotos").createSignedUrls(caminhos, 600)).then(function (l) { var m = {}; (l || []).forEach(function (x) { if (x.signedUrl) m[x.path] = x.signedUrl; }); return m; });
  }
  function imagemDe(url) {
    return fetch(url).then(function (r) { return r.blob(); }).then(function (bl) {
      return new Promise(function (ok, no) {
        var im = new Image(), u = URL.createObjectURL(bl);
        im.onload = function () {
          var m = 1500, k = Math.min(1, m / Math.max(im.width, im.height)), cv = document.createElement("canvas");
          cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
          cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
          ok({ data: cv.toDataURL("image/jpeg", 0.85), w: cv.width, h: cv.height });
        };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error("imagem")); };
        im.src = u;
      });
    });
  }
  // d = { dest:{nome,doc,rotulo}, servico, itens:[{descricao,valor}], combinado, obs, periodo, pags:[{quando,tipo,forma,valor,comp,obs}] }
  function montarPdf(d) {
    var caminhos = d.pags.map(function (p) { return p.comp; }).filter(Boolean);
    return Promise.all([P.carregarJsPdf(), urlsDe(caminhos)]).then(function (r) {
      var JsPDF = r[0], urls = r[1], E = A.CFG.EMPRESA || {};
      var doc = new JsPDF({ unit: "mm", format: "a4" }), L = 15, R = 195, y = 18;
      function fonte(p, t) { doc.setFont("helvetica", p); doc.setFontSize(t); }
      function azul() { doc.setTextColor(20, 50, 92); } function preto() { doc.setTextColor(20, 20, 20); }
      function espaco(alt) { if (y + alt > 280) { doc.addPage(); y = 18; } }
      var total = 0, adiant = 0, nAnexo = 0;
      d.pags.forEach(function (p) { total += Number(p.valor) || 0; if (/adiant|entrada|vale/i.test(p.tipo)) adiant += Number(p.valor) || 0; p.anexo = p.comp && urls[p.comp] ? ++nAnexo : 0; });
      total = num(total); adiant = num(adiant);
      var saldo = d.combinado != null ? num(d.combinado - total) : null;
      // cabeçalho
      fonte("bold", 16); azul(); doc.text(tx(E.nome || "AGE Elétrica e Pintura"), L, y);
      fonte("bold", 12); preto(); doc.text("DEMONSTRATIVO DE PAGAMENTO", R, y, { align: "right" });
      fonte("normal", 10); doc.text("Emitido em " + A.data(new Date()), R, y + 6, { align: "right" });
      fonte("normal", 9); var yi = y + 6;
      [E.documento, E.telefone, E.email, E.endereco, E.cidade].filter(Boolean).forEach(function (l) { doc.text(tx(l), L, yi); yi += 4.5; });
      y = Math.max(yi, y + 12) + 1; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.8); doc.line(L, y, R, y); y += 7;
      // destinatário e serviço
      var blocos = [["Pago a: ", d.dest.nome], [d.dest.rotulo ? d.dest.rotulo + ": " : "", d.dest.doc], ["Serviço: ", d.servico], ["Período: ", d.periodo]].filter(function (b) { return b[1]; });
      var linhas = blocos.map(function (b) { return { r: b[0], v: doc.splitTextToSize(tx(b[1]), 150) }; });
      var alt = linhas.reduce(function (s, c) { return s + c.v.length * 5; }, 0) + 5;
      doc.setFillColor(243, 245, 248); doc.roundedRect(L, y - 4, R - L, alt, 2, 2, "F"); y += 1.5;
      linhas.forEach(function (c) { fonte("bold", 10); preto(); doc.text(tx(c.r), L + 3, y); fonte("normal", 10); doc.text(c.v, L + 24, y); y += c.v.length * 5; });
      y += 6;
      // o que foi combinado
      if ((d.itens || []).length || d.combinado != null) {
        espaco(20); fonte("bold", 11); azul(); doc.text("O QUE FOI COMBINADO", L, y); y += 2; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.4); doc.line(L, y, R, y); y += 5.5;
        fonte("normal", 10); preto();
        (d.itens || []).forEach(function (it) {
          var t = doc.splitTextToSize("- " + tx(it.descricao), 135); espaco(t.length * 5 + 2);
          doc.text(t, L + 1, y); if (it.valor) doc.text(tx(din(it.valor)), R - 1, y, { align: "right" }); y += t.length * 5;
        });
        if (d.combinado != null) { fonte("bold", 10); espaco(8); doc.text("Valor combinado", L + 1, y + 1); doc.text(tx(din(d.combinado)), R - 1, y + 1, { align: "right" }); y += 7; }
        y += 2;
      }
      // pagamentos
      espaco(24); fonte("bold", 11); azul(); doc.text("PAGAMENTOS", L, y); y += 2; doc.line(L, y, R, y); y += 5;
      fonte("bold", 8); doc.setTextColor(90, 90, 90);
      doc.text("DATA / HORA", L + 1, y); doc.text("TIPO", L + 38, y); doc.text("FORMA", L + 80, y); doc.text("COMPROVANTE", L + 105, y); doc.text("VALOR", R - 1, y, { align: "right" }); y += 2;
      doc.setDrawColor(200); doc.setLineWidth(0.3); doc.line(L, y, R, y); y += 4.8;
      d.pags.forEach(function (p) {
        espaco(8); fonte("normal", 10); preto();
        doc.text(tx(p.quando), L + 1, y); doc.text(tx(p.tipo), L + 38, y); doc.text(tx(p.forma), L + 80, y);
        doc.text(p.anexo ? "Anexo " + p.anexo : "-", L + 105, y); fonte("bold", 10); doc.text(tx(din(p.valor)), R - 1, y, { align: "right" }); y += 5.5;
        if (p.obs) { fonte("normal", 8); doc.setTextColor(90, 90, 90); var o = doc.splitTextToSize(tx(p.obs), 150); espaco(o.length * 4); doc.text(o, L + 38, y - 1); y += o.length * 4; preto(); }
      });
      if (!d.pags.length) { fonte("normal", 10); doc.text("Nenhum pagamento no período.", L + 1, y); y += 6; }
      y += 3; espaco(34); doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.6); doc.line(L, y, R, y); y += 6;
      function linhaRes(rot, val, forte) { fonte(forte ? "bold" : "normal", forte ? 12 : 10); preto(); doc.text(tx(rot), L + 1, y); doc.text(tx(val), R - 1, y, { align: "right" }); y += forte ? 7 : 5.5; }
      if (d.combinado != null) linhaRes("Valor combinado", din(d.combinado));
      if (adiant > 0) linhaRes("Entradas / adiantamentos (incluídos no total pago)", din(adiant));
      linhaRes("Total pago", din(total), saldo === null);
      if (saldo !== null) { linhaRes(saldo > 0.004 ? "Saldo a pagar" : saldo < -0.004 ? "Pago a mais" : "Quitado", din(Math.abs(saldo)), true); }
      if (d.obs) { y += 2; fonte("normal", 9); var ob = doc.splitTextToSize(tx("Obs.: " + d.obs), R - L); espaco(ob.length * 4.5); doc.text(ob, L, y); y += ob.length * 4.5; }
      y += 6; espaco(24); fonte("normal", 9); doc.setTextColor(90, 90, 90);
      doc.text((nAnexo ? "Os pagamentos acima constam nos comprovantes anexados nas próximas páginas." : "Sem comprovantes anexados."), L, y); y += 16;
      doc.setDrawColor(120); doc.setLineWidth(0.3); doc.line(L, y, L + 80, y); doc.line(R - 80, y, R, y); y += 4.5;
      doc.text(tx(E.nome || "AGE"), L, y); doc.text(tx(d.dest.nome), R - 80, y);
      if (d.codigo) { doc.setPage(1); fonte("normal", 7.5); doc.setTextColor(110, 110, 110); doc.text(tx("Emitido por " + (d.emitidoPor || "-") + " em " + d.emitidoEm + " - Codigo de verificacao: " + d.codigo), L, 291); }
      // anexos: um comprovante por página
      var fila = d.pags.filter(function (p) { return p.anexo; });
      return fila.reduce(function (pr, p) {
        return pr.then(function () {
          return imagemDe(urls[p.comp]).catch(function () { return null; }).then(function (im) {
            doc.addPage(); fonte("bold", 12); azul(); doc.text("Anexo " + p.anexo + " - comprovante", L, 18);
            fonte("normal", 10); preto(); doc.text(tx(p.quando + " - " + p.tipo + " - " + din(p.valor)), L, 25);
            if (!im) { doc.text("Não foi possível carregar a imagem deste comprovante.", L, 36); return; }
            var mw = R - L, mh = 245, k = Math.min(mw / im.w, mh / im.h);
            doc.addImage(im.data, "JPEG", L, 30, im.w * k, im.h * k, undefined, "FAST");
          });
        });
      }, Promise.resolve()).then(function () { return doc.output("blob"); });
    });
  }
  function nomeArquivo(d) {
    var c = norm(d.dest.nome).replace(/ /g, "-"); return "Demonstrativo-" + (c || "pagamento") + "-" + A.isoLocal(new Date()) + ".pdf";
  }
  function entregar(blob, nome, texto) {
    var arq = new File([blob], nome, { type: "application/pdf" });
    function baixar() { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); }
    var pode = false; try { pode = !!(navigator.canShare && navigator.canShare({ files: [arq] })); } catch (e) { pode = false; }
    if (!pode) { baixar(); A.avisar("PDF baixado. Anexe no WhatsApp pelo clipe 📎 → Documento.", "ok"); return Promise.resolve(); }
    return navigator.share({ files: [arq], title: "Demonstrativo de pagamento", text: texto }).catch(function (e) { if (!e || e.name !== "AbortError") baixar(); });
  }

  // ---------------- a aba ----------------
  function ver(c, ctx) {
    P = ctx;
    c.innerHTML = '<div class="cab-secao"><h2>📄 Demonstrativos de pagamento</h2></div>' +
      '<p class="mudo peq" style="margin-top:-4px">Cada comprovante Pix lido em <b>📥 Ler arquivo</b> ou <b>💰 Pagamentos</b> vem para cá, na pessoa certa (reconhecida pelo CNPJ, CPF/chave Pix ou nome). Abra a pessoa, confira e gere o <b>PDF</b> com o serviço, o combinado, os pagamentos, o saldo e os comprovantes. Só vale conta da própria pessoa ou do <b>cônjuge</b>.</p>' +
      '<div class="filtros"><input type="search" id="dm-busca" placeholder="🔍 Buscar pessoa"> <button id="dm-aud">🔎 Auditoria geral</button></div><div id="dm-lista"><p class="mudo">Carregando…</p></div>';
    carregar(ctx).then(function () {
      function listar() {
        var b = norm($("#dm-busca", c).value), linhas = [];
        (P.S.parceiros || []).forEach(function (p) {
          var ss = ((P.S.parcServ) || []).filter(function (s) { return s.parceiro_id === p.id && s.status !== "cancelado"; }); if (!ss.length) return;
          var comb = 0, pago = 0; ss.forEach(function (s) { var k = contasServ(s); comb += Number(s.valor_total); pago += k.pago; });
          linhas.push({ tipo: "parc", id: p.id, nome: p.nome, sub: "🤝 Parceiro · " + ss.length + " serviço(s) · combinado " + din(comb) + " · pago " + din(pago) });
        });
        (P.S.func || []).forEach(function (f) {
          var ps = (P.S.pag || []).filter(function (x) { return x.funcionario_id === f.id; }); if (!ps.length) return;
          var t = 0; ps.forEach(function (x) { if (x.tipo !== "reembolso") t += Number(x.valor); });
          linhas.push({ tipo: "func", id: f.id, nome: f.nome, sub: "👷 Funcionário · " + ps.length + " pagamento(s) · total " + din(t) });
        });
        linhas = linhas.filter(function (l) { return !b || norm(l.nome).indexOf(b) >= 0; }).sort(function (a, b2) { return a.nome.localeCompare(b2.nome); });
        $("#dm-lista", c).innerHTML = linhas.length ? linhas.map(function (l) {
          return '<div class="cartao clic" data-dm="' + l.tipo + ":" + esc(l.id) + '" style="cursor:pointer"><b>' + esc(l.nome) + '</b><div class="peq mudo">' + esc(l.sub) + "</div></div>";
        }).join("") : '<div class="cartao vazio">Nenhuma pessoa com pagamento ou serviço fechado ainda.</div>';
        $$("[data-dm]", c).forEach(function (el) { el.onclick = function () { var k = el.dataset.dm.split(":"); abrir(k[0], k.slice(1).join(":")); }; });
      }
      $("#dm-busca", c).oninput = listar; $("#dm-aud", c).onclick = function () { historico(null, null, ""); }; listar();
      if (pendente) { var pd = pendente; pendente = null; abrir(pd.tipo, pd.id); }
    });
  }

  function quando(iso) { return A.dataHora(iso); }
  function historico(tipo, id, nome) {
    var ls = aud.hist.filter(function (h) { return !tipo || (h.tipo === tipo && h.id === id); }).slice().reverse();
    var q = function (v) { return '"' + String(v === null || v === undefined ? "" : v).replace(/"/g, '""') + '"'; };
    var j = A.janela('<p class="mudo peq">Cada alteração fica registrada com <b>quem</b> fez, <b>quando</b> e o que era <b>antes → depois</b>. O histórico só cresce: o app não tem como apagar nem editar um registro.</p>' +
      (ls.length ? '<div class="tabela-caixa"><table style="width:100%"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Antes</th><th>Depois</th></tr></thead><tbody>' + ls.slice(0, 300).map(function (h) {
        return "<tr><td>" + esc(quando(h.em)) + "</td><td>" + esc(h.por || "—") + "</td><td>" + esc(h.acao) + (tipo ? "" : "<br><b>" + esc(h.nome || "") + "</b>") + (h.servico ? '<div class="peq mudo">' + esc(h.servico) + "</div>" : "") + (h.codigo ? '<div class="peq mudo">cód. ' + esc(h.codigo) + "</div>" : "") + "</td><td class=\"peq\">" + esc(textoDif(h.antes)) + "</td><td class=\"peq\">" + esc(textoDif(h.depois)) + "</td></tr>";
      }).join("") + "</tbody></table></div>" : '<div class="cartao vazio">Nenhum registro ainda.</div>') +
      '<div class="acoes"><button id="au-csv">⬇ Baixar CSV</button><button id="au-fecha">Fechar</button></div>', { titulo: "🔎 Auditoria" + (nome ? " — " + nome : " geral"), larga: true, semRascunho: true });
    $("#au-fecha", j.el).onclick = j.fechar;
    $("#au-csv", j.el).onclick = function () {
      var linhas = [["Quando", "Quem", "Pessoa", "Ação", "Serviço", "Antes", "Depois", "Código"].map(q).join(";")].concat(ls.map(function (h) { return [quando(h.em), h.por, h.nome, h.acao, h.servico, textoDif(h.antes), textoDif(h.depois), h.codigo].map(q).join(";"); }));
      var bl = new Blob(["\ufeff" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" }), a = document.createElement("a");
      a.href = URL.createObjectURL(bl); a.download = "auditoria-demonstrativos.csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    };
  }

  function abrir(tipo, id) {
    var pes = pessoa(tipo, id); if (!pes) { A.avisar("Pessoa não encontrada.", "erro"); return; }
    var chave = chavePessoa(tipo, id), est = { servico: "", marcados: null };
    var j = A.janela('<div id="dm-corpo"></div>', { titulo: "📄 " + pes.nome, larga: true, semRascunho: true }), el = j.el;
    function acordo() { return cfg.acordo.itens[chave] || { servico: "", combinado: "", obs: "" }; }
    function dadosPags() {
      if (tipo === "parc") {
        var ss = ((P.S.parcServ) || []).filter(function (s) { return s.parceiro_id === id && s.status !== "cancelado"; }).sort(function (a, b) { return (a.status === "aberto" ? 0 : 1) - (b.status === "aberto" ? 0 : 1); });
        if (!est.servico || !ss.some(function (s) { return s.id === est.servico; })) est.servico = ss[0] ? ss[0].id : "";
        var s = ss.filter(function (x) { return x.id === est.servico; })[0];
        return { ss: ss, s: s, pags: s ? pagsDe(s.id).map(function (x) {
          var cm = cfg.comp.itens[x.id];
          return { id: x.id, quando: (x.pago_em ? A.dataSimples(x.pago_em) : x.data ? A.dataSimples(x.data) : "sem data") + (x.hora ? " " + String(x.hora).slice(0, 5) : ""), tipo: TIPOS_PARC[x.tipo] || x.tipo, forma: "Pix", valor: Number(x.valor), pago: !!x.pago_em, comp: cm && cm.c || null, obs: x.obs || "" };
        }) : [] };
      }
      var lim = Date.now() - 45 * 864e5;
      var ps = (P.S.pag || []).filter(function (x) { return x.funcionario_id === id && x.tipo !== "reembolso"; }).sort(function (a, b) { return String(a.pago_em).localeCompare(String(b.pago_em)); });
      if (!est.marcados) { est.marcados = {}; ps.forEach(function (x) { est.marcados[x.id] = new Date(x.pago_em).getTime() >= lim; }); }
      return { pags: ps.map(function (x) {
        return { id: x.id, quando: A.data(x.pago_em) + " " + A.hora(x.pago_em), tipo: TIPOS_FUNC[x.tipo] || x.tipo, forma: x.forma === "especie" ? "Dinheiro" : "Pix", valor: Number(x.valor), pago: true, comp: x.comprovante || null, obs: x.descricao || "", marc: !!est.marcados[x.id] };
      }) };
    }
    function totalHtml(dp, tot) {
      var comb = tipo === "parc" ? (dp.s ? Number(dp.s.valor_total) : null) : lerComb();
      return "<b>Total pago: " + din(tot) + "</b>" + (comb === null ? "" : " · combinado " + din(comb) + " · <b>" + (comb - tot > 0.004 ? "saldo a pagar " + din(comb - tot) : comb - tot < -0.004 ? "pago a mais " + din(tot - comb) : "quitado") + "</b>");
    }
    function totalPago(dp) { return num(dp.pags.filter(function (x) { return tipo === "parc" ? x.pago : x.marc; }).reduce(function (s, x) { return s + x.valor; }, 0)); }
    function desenhar() {
      var dp = dadosPags(), ac = acordo(), h = "";
      if (tipo === "parc") {
        h += dp.ss.length ? '<label>Serviço</label><select id="dm-serv">' + dp.ss.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === est.servico ? " selected" : "") + ">" + esc(s.descricao) + " · " + esc(s.status === "aberto" ? "em andamento" : s.status) + "</option>"; }).join("") + "</select>" : '<div class="aviso">Sem serviço fechado com este parceiro. Cadastre em 🤝 Parceiros › 💼 Serviços fechados.</div>';
        if (dp.s) h += '<div class="cartao peq"><b>Combinado:</b> ' + din(dp.s.valor_total) + ((dp.s.itens || []).length ? "<br>" + dp.s.itens.map(function (x) { return "• " + esc(x.descricao || "—") + " — " + din(x.valor); }).join("<br>") : "") + (dp.s.obs ? "<br>📌 " + esc(dp.s.obs) : "") + "</div>";
      } else {
        h += '<div class="cartao"><b>Serviço e combinado</b> <span class="peq mudo">(vai no PDF; fica guardado para esta pessoa)</span>' +
          '<label>Serviço realizado</label><input id="dm-fs" maxlength="300" value="' + esc(ac.servico) + '" placeholder="Ex.: Pintura da fachada — obra Primax Betim">' +
          '<div class="duas"><div><label>Valor combinado (R$)</label><input id="dm-fv" inputmode="decimal" value="' + esc(ac.combinado) + '" placeholder="vazio = sem saldo"></div><div><label>Observação</label><input id="dm-fo" maxlength="300" value="' + esc(ac.obs) + '"></div></div></div>';
      }
      var sel = dp.pags.filter(function (x) { return tipo === "parc" ? x.pago : x.marc; }), tot = num(sel.reduce(function (s, x) { return s + x.valor; }, 0));
      h += '<div class="tabela-caixa"><table style="width:100%"><thead><tr>' + (tipo === "func" ? "<th></th>" : "") + '<th>Data</th><th>Tipo</th><th class="num">Valor</th><th>Comprovante</th></tr></thead><tbody>' +
        (dp.pags.map(function (x) {
          return "<tr>" + (tipo === "func" ? '<td><input type="checkbox" data-dm-m="' + esc(x.id) + '"' + (x.marc ? " checked" : "") + "></td>" : "") + "<td>" + esc(x.quando) + "</td><td>" + esc(x.tipo) + (x.pago ? "" : ' <span class="selo atencao">a pagar</span>') + '</td><td class="num"><b>' + din(x.valor) + "</b></td><td>" +
            (x.comp ? '<button class="peq" data-dm-c="' + esc(x.comp) + '">🧾 Ver</button>' : tipo === "parc" && x.pago ? '<button class="peq" data-dm-anexar="' + esc(x.id) + '">📎 Anexar</button>' : '<span class="peq mudo">sem comprovante</span>') + "</td></tr>";
        }).join("") || '<tr><td colspan="5" class="mudo">Nenhum pagamento.</td></tr>') + "</tbody></table></div>" +
        '<input type="file" id="dm-arq" accept="image/*" class="oculto">' +
        '<div class="cartao" id="dm-tot" style="margin-top:8px">' + totalHtml(dp, tot) + "</div>" +
        '<div class="acoes"><button class="prim" id="dm-pdf">👁 Prévia e PDF</button><button id="dm-comp">📤 Enviar o PDF</button><button id="dm-hist">🔎 Histórico (auditoria)</button><button id="dm-fechar">Fechar</button></div>';
      $("#dm-corpo", el).innerHTML = h;
      if (tipo === "parc" && $("#dm-serv", el)) $("#dm-serv", el).onchange = function () { est.servico = this.value; desenhar(); };
      if (tipo === "func") {
        ["dm-fs", "dm-fv", "dm-fo"].forEach(function (k) { $("#" + k, el).onchange = guardarAcordo; });
        $$("[data-dm-m]", el).forEach(function (b) { b.onchange = function () { est.marcados[b.dataset.dmM] = b.checked; desenhar(); }; });
      }
      $$("[data-dm-c]", el).forEach(function (b) {
        b.onclick = function () { P.infoFoto[b.dataset.dmC] = "Comprovante · " + esc(pes.nome); var jj = A.janela('<div class="fotos">' + P.htmlFoto(b.dataset.dmC, "comprovante") + "</div>", { titulo: "🧾 Comprovante" }); P.hidratarFotos(jj.el); };
      });
      $$("[data-dm-anexar]", el).forEach(function (b) {
        b.onclick = function () { var inp = $("#dm-arq", el); inp.value = ""; inp.onchange = function () { if (inp.files[0]) anexar(b.dataset.dmAnexar, inp.files[0]); }; inp.click(); };
      });
      $("#dm-fechar", el).onclick = j.fechar;
      $("#dm-hist", el).onclick = function () { historico(tipo, id, pes.nome); };
      $("#dm-pdf", el).onclick = function () { gerar(this, false); };
      $("#dm-comp", el).onclick = function () { gerar(this, true); };
    }
    function lerComb() { var e = $("#dm-fv", el), v = e ? e.value : acordo().combinado; return String(v || "").trim() ? A.lerNumero(String(v)) : null; }
    function guardarAcordo() {
      var antes = cfg.acordo.itens[chave] || { servico: "", combinado: "", obs: "" };
      var novo = { servico: $("#dm-fs", el).value.trim(), combinado: $("#dm-fv", el).value.trim(), obs: $("#dm-fo", el).value.trim() }, df = difer(antes, novo, ["servico", "combinado", "obs"]);
      cfg.acordo.itens[chave] = novo;
      gravarCh(CH_A, cfg.acordo).then(function () { var dp2 = dadosPags(); $("#dm-tot", el).innerHTML = totalHtml(dp2, totalPago(dp2)); return df ? auditar(null, { acao: "serviço/valor combinado alterado", tipo: tipo, id: id, nome: pes.nome, antes: df.antes, depois: df.depois }) : null; }).catch(P.falhou);
    }
    function anexar(pagId, arq) {
      A.prepararFoto(arq, [], 1600).then(function (bl) {
        var cam = "admin/pagamentos/" + A.isoLocal(new Date()) + "-" + A.uuid() + ".jpg";
        return P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: "image/jpeg" })).then(function () { cfg.comp.itens[pagId] = { c: cam, id: (cfg.comp.itens[pagId] || {}).id || null, em: new Date().toISOString() }; return gravarCh(CH_C, cfg.comp).then(function () { return auditar(null, { acao: "comprovante anexado", tipo: tipo, id: id, nome: pes.nome, depois: { pagamento: pagId, arquivo: cam } }); }); });
      }).then(function () { A.avisar("Comprovante anexado", "ok"); desenhar(); }).catch(P.falhou);
    }
    function gerar(btn, enviar) {
      var dp = dadosPags(), ac = acordo();
      if (tipo === "func") { var fv = lerComb(); ac = { servico: $("#dm-fs", el).value.trim(), combinado: fv, obs: $("#dm-fo", el).value.trim() }; }
      var pags = dp.pags.filter(function (x) { return tipo === "parc" ? x.pago : x.marc; });
      if (!pags.length) { A.avisar("Marque ao menos um pagamento pago.", "erro"); return; }
      var d = tipo === "parc" ? { dest: { nome: pes.nome, doc: pes.ref.cnpj || "", rotulo: "CNPJ" }, servico: dp.s ? dp.s.descricao : "", itens: dp.s ? dp.s.itens || [] : [], combinado: dp.s ? Number(dp.s.valor_total) : null, obs: dp.s && dp.s.obs || "", pags: pags }
        : { dest: { nome: pes.nome, doc: "", rotulo: "" }, servico: ac.servico, itens: [], combinado: ac.combinado, obs: ac.obs, pags: pags };
      d.periodo = pags[0].quando.slice(0, 10) + (pags.length > 1 ? " a " + pags[pags.length - 1].quando.slice(0, 10) : "");
      A.ocupado(btn, true, "Montando o PDF...");
      var snap = { pessoa: pes.nome, servico: d.servico, itens: d.itens, combinado: d.combinado, pagamentos: pags.map(function (x) { return { id: x.id, quando: x.quando, tipo: x.tipo, valor: x.valor, comprovante: x.comp || null }; }) };
      hash12(snap).then(function (cod) {
        d.codigo = cod; d.emitidoPor = QUEM || ""; d.emitidoEm = A.data(new Date()) + " " + A.hora(new Date());
        return montarPdf(d).then(function (b) { return auditar(null, { acao: enviar ? "PDF gerado para envio" : "PDF gerado (prévia)", tipo: tipo, id: id, nome: pes.nome, servico: d.servico, codigo: cod, depois: snap }).then(function () { return b; }); });
      }).then(function (blob) {
        A.ocupado(btn, false);
        var msg = "Olá, " + String(pes.nome).split(" ")[0] + "! Segue o demonstrativo de pagamento" + (d.servico ? " do serviço “" + d.servico + "”" : "") + ", com os comprovantes em anexo.\n" + ((A.CFG.EMPRESA || {}).nome || "AGE");
        if (enviar) { entregar(blob, nomeArquivo(d), msg); return; }
        P.previaPdf(blob, "👁 Prévia — demonstrativo de " + pes.nome, { enviar: function () { entregar(blob, nomeArquivo(d), msg); }, baixar: function () { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nomeArquivo(d); document.body.appendChild(a); a.click(); a.remove(); } });
      }).catch(function (e) { A.ocupado(btn, false); P.falhou(e); });
    }
    desenhar();
  }

  window.AGE_DEMO = { ver: ver, carregar: carregar, achar: achar, cartao: cartao, avisoAberto: avisoAberto, podeSalvar: podeSalvar, terceiro: terceiro, gravarParceiro: gravarParceiro, registrarConjuge: registrarConjuge, aposLancar: aposLancar, auditar: auditar, difer: difer, nomeBate: nomeBate, abrir: abrir };
})();
