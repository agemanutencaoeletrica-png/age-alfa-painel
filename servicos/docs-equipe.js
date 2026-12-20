// 📂 Documentos da equipe: exames médicos (ASO), cursos e certificados (NR-10, NR-35...) de cada funcionário + "Liberar para trabalhar".
// Arquivos (PDF ou foto, até 5 MB) no bucket fotos, pasta admin/equipe/<id do funcionário>/ (só o painel lê). Lista em app_config "docs_equipe"
// = {<id>: [{id, tipo, nome, emissao, validade, estimada, arquivo, mime, obs, em}]}; exigidos por função em "docs_equipe_cfg" = {exigidos:{eletrica,pintura,outra:[tipos]}}.
// Liberação: coluna funcionarios.liberado (servicos/funcionario-liberacao.sql). Hoje é MANUAL (o dono libera); a trava automática por documentos fica para depois.
// Todo ato (anexar, editar, apagar, liberar, bloquear) vai para o histórico auditável "funcionarios_auditoria" (P.auditarFunc).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, D = { docs: {}, cfg: null, lido: false, erro: false };
  var CH_D = "docs_equipe", CH_C = "docs_equipe_cfg", LIMITE = 5 * 1024 * 1024;
  var TIPOS = [["aso", "🩺 ASO — exame médico ocupacional", 12], ["nr10", "⚡ NR-10 — segurança em eletricidade", 24], ["nr35", "🪜 NR-35 — trabalho em altura", 24],
    ["curso", "🎓 Outro curso / certificado", 0], ["exame", "🩺 Outro exame médico", 12], ["outro", "📎 Outro documento", 0]];
  var GRUPOS = [["eletrica", "Eletricista, ajudante de eletricista, eletricista e pintor"], ["pintura", "Pintor, ajudante de pintor"], ["outra", "Sem função definida / outra função"]];
  var PADRAO = { eletrica: ["aso", "nr10", "nr35"], pintura: ["aso", "nr35"], outra: ["aso"] };

  function hoje() { return A.isoLocal(new Date()); }
  function dias(a, b) { return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  function tipoNome(k) { var t = TIPOS.filter(function (x) { return x[0] === k; })[0]; return t ? t[1] : k; }
  function tipoCurto(k) { return tipoNome(k).replace(/^[^\wÀ-ú]+/, "").split(" — ")[0]; }
  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function erro(e) { A.avisar(A.msgErro ? A.msgErro(e) : (e && e.message) || String(e), "erro"); }

  // ---------- dados ----------
  function carregar(ctx) {
    P = ctx || P;
    return Promise.all([P.cfgLerChave(CH_D), P.cfgLerChave(CH_C), P.carregarFuncoes()]).then(function (r) {
      D.erro = !!(r[0].erro || r[1].erro);
      if (!r[0].erro) { D.docs = r[0].valor && typeof r[0].valor === "object" ? r[0].valor : {}; D.existeD = r[0].existe; }
      if (!r[1].erro) { D.cfg = r[1].valor && r[1].valor.exigidos ? r[1].valor : null; D.existeC = r[1].existe; }
      D.lido = true;
    });
  }
  // altera a lista lendo de novo antes (evita pisar em quem mexeu em outro aparelho)
  function mutar(fn) {
    return P.cfgLerChave(CH_D).then(function (c) {
      if (c.erro) throw new Error("Não consegui ler os documentos agora. Confira a conexão.");
      var v = c.valor && typeof c.valor === "object" ? c.valor : {};
      fn(v);
      return P.cfgGravarChave(CH_D, c.existe, v).then(function () { D.docs = v; D.existeD = true; });
    });
  }
  function exigidosDe(g) { return (D.cfg && D.cfg.exigidos && D.cfg.exigidos[g]) || PADRAO[g]; }
  function grupoDe(f) {
    var x = P.funcaoDe(f), k = x && x.f;
    if (k) return /pint/.test(k) && !/eletricista_pintor/.test(k) ? "pintura" : /eletric/.test(k) ? "eletrica" : "outra";
    return f.area === "pintura" ? "pintura" : "eletrica";
  }
  function melhor(lista) { return lista.slice().sort(function (a, b) { return String(b.validade || "9999").localeCompare(String(a.validade || "9999")); })[0]; }
  function situacao(f) {
    var ex = exigidosDe(grupoDe(f)), lista = D.docs[f.id] || [], falta = [], vencido = [], vence = [];
    ex.forEach(function (t) {
      var ds = lista.filter(function (d) { return d.tipo === t; });
      if (!ds.length) { falta.push(t); return; }
      var m = melhor(ds);
      if (m.validade) { var n = dias(hoje(), m.validade); if (n < 0) vencido.push(t); else if (n <= 30) vence.push([t, n]); }
    });
    return { falta: falta, vencido: vencido, vence: vence, ok: !falta.length && !vencido.length };
  }
  function seloDoc(d) {
    if (!d.validade) return '<span class="selo">sem validade</span>';
    var n = dias(hoje(), d.validade), e = d.estimada ? " (estimada)" : "";
    if (n < 0) return '<span class="selo critico">vencido há ' + (-n) + " dia(s)</span>";
    if (n <= 30) return '<span class="selo atencao">vence em ' + n + " dia(s)" + e + "</span>";
    return '<span class="selo bom">válido até ' + esc(A.dataSimples(d.validade)) + e + "</span>";
  }
  function selos(f) {
    if (!D.lido || D.erro) return "";
    var s = situacao(f), h = "";
    if (f.liberado === true) h += '<span class="selo bom" title="Liberado para trabalhar">✅ liberado</span>';
    else if (f.liberado === false) h += '<span class="selo critico" title="Não vê nem registra ponto no app até ser liberado">⛔ não liberado</span>';
    if (s.ok) h += '<span class="selo bom" title="Documentos exigidos em dia">📂 docs em dia</span>';
    else {
      var p = s.falta.map(tipoCurto).concat(s.vencido.map(function (t) { return tipoCurto(t) + " vencido"; }));
      h += '<span class="selo ' + (s.vencido.length ? "critico" : "atencao") + '" title="Documentos exigidos para a função dele">📂 ' + esc(p.join(", ")) + "</span>";
    }
    if (s.vence.length) h += '<span class="selo atencao">📂 vence: ' + esc(s.vence.map(function (x) { return tipoCurto(x[0]) + " em " + x[1] + "d"; }).join(", ")) + "</span>";
    return h;
  }

  // ---------- leitura automática do documento (foto ou PDF) ----------
  function isoDe(t) { var m = /(\d{2})[\/.\-](\d{2})[\/.\-](\d{4})/.exec(t); if (!m) return ""; var d = +m[1], mo = +m[2], y = +m[3]; if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return ""; return m[3] + "-" + m[2] + "-" + m[1]; }
  function maisMeses(iso, n) { var d = new Date(iso + "T12:00:00"); d.setMonth(d.getMonth() + n); return A.isoLocal(d); }
  function acharData(txt, rot) {
    var re = new RegExp("(" + rot + ")[^\\d]{0,40}(\\d{2}[\\/.\\-]\\d{2}[\\/.\\-]\\d{4})", "i"), m = re.exec(txt);
    return m ? isoDe(m[2]) : "";
  }
  function lerDoc(txt) {
    var t = String(txt || ""), n = t.normalize("NFD").replace(/[̀-ͯ]/g, ""), r = { tipo: "outro", nome: "", emissao: "", validade: "", estimada: false, aviso: "" };
    if (/atestado de saude ocupacional|\baso\b/i.test(n)) r.tipo = "aso";
    else if (/\bnr[-\s]?10\b|instalacoes e servicos em eletricidade/i.test(n)) r.tipo = "nr10";
    else if (/\bnr[-\s]?35\b|trabalho em altura/i.test(n)) r.tipo = "nr35";
    else if (/audiometria|espirometria|hemograma|exame (medico|clinico)/i.test(n)) r.tipo = "exame";
    else if (/certificado|treinamento|capacitacao|curso/i.test(n)) r.tipo = "curso";
    r.validade = acharData(n, "validade|valido ate|vencimento|vence em|valido por");
    r.emissao = acharData(n, "data do exame|data de realizacao|data de emissao|emissao|emitido em|realizado em|concluido em|conclusao|data do certificado");
    if (!r.emissao) { var todas = (n.match(/\d{2}[\/.\-]\d{2}[\/.\-]\d{4}/g) || []).map(isoDe).filter(function (x) { return x && x <= hoje(); }).sort(); if (todas.length) r.emissao = todas[0]; }
    var pad = (TIPOS.filter(function (x) { return x[0] === r.tipo; })[0] || [0, 0, 0])[2];
    if (!r.validade && r.emissao && pad) { r.validade = maisMeses(r.emissao, pad); r.estimada = true; }
    if (r.tipo === "aso") r.nome = "ASO";
    else if (r.tipo === "nr10") r.nome = "NR-10";
    else if (r.tipo === "nr35") r.nome = "NR-35";
    else { var m = /(curso|treinamento|capacitacao)\s*(de|em|:)?\s*([^\n]{5,70})/i.exec(t); r.nome = m ? (m[1] + " " + (m[2] || "") + " " + m[3]).replace(/\s+/g, " ").trim() : ""; }
    if (/\binapto\b/i.test(n)) r.aviso = "O documento parece conter a palavra INAPTO. Confira o resultado antes de liberar.";
    return r;
  }

  // ---------- janela da pessoa ----------
  function abrir(ctx, f, aoMudar) {
    P = ctx; if (!f) return;
    (D.lido ? Promise.resolve() : carregar(ctx)).then(function () { desenhar(f, aoMudar); }).catch(erro);
  }
  function desenhar(f, aoMudar) {
    var s = situacao(f), lista = (D.docs[f.id] || []).slice().sort(function (a, b) { return String(b.em || "").localeCompare(String(a.em || "")); });
    var ex = exigidosDe(grupoDe(f)).map(tipoCurto).join(", ");
    var libTxt = f.liberado === true ? '<span class="selo bom">✅ Liberado para trabalhar</span>' : f.liberado === false ? '<span class="selo critico">⛔ Não liberado (não vê nem registra ponto no app)</span>' : '<span class="selo atencao">liberação não disponível: rode o SQL funcionario-liberacao.sql</span>';
    var html = '<div class="aviso ' + (s.ok ? "ok" : "") + '"><b>Documentos exigidos (' + esc(ex) + "):</b> " +
      (s.ok ? "todos em dia." : "falta/vencido: " + esc(s.falta.map(tipoCurto).concat(s.vencido.map(function (t) { return tipoCurto(t) + " (vencido)"; })).join(", ")) + ".") + "</div>" +
      '<div class="linha" style="margin:6px 0">' + libTxt + "</div>" +
      '<div class="acoes">' + (f.liberado === true ? '<button class="perigo" id="de-bloq">⛔ Bloquear trabalho</button>' : f.liberado === false ? '<button class="prim" id="de-lib">✅ Liberar para trabalhar</button>' : "") +
      '<button class="prim" id="de-add">➕ Adicionar exame / curso / certificado</button><button id="de-cfg">⚙ Documentos exigidos por função</button><button id="de-aud">🔎 Histórico</button></div>' +
      '<input type="file" id="de-arq" multiple accept="image/*,application/pdf,.pdf" hidden>' +
      (lista.length ? '<table class="tabela"><thead><tr><th>Documento</th><th>Validade</th><th></th></tr></thead><tbody>' + lista.map(function (d) {
        return "<tr><td><b>" + esc(tipoNome(d.tipo)) + "</b><br>" + esc(d.nome || "") + (d.emissao ? '<br><span class="mudo peq">emitido em ' + esc(A.dataSimples(d.emissao)) + "</span>" : "") + (d.obs ? '<br><span class="mudo peq">' + esc(d.obs) + "</span>" : "") + "</td><td>" + seloDoc(d) +
          '</td><td style="white-space:nowrap"><button class="peq" data-ab="' + d.id + '">Abrir</button> <button class="peq" data-ed="' + d.id + '">Editar</button> <button class="peq perigo" data-ap="' + d.id + '">Apagar</button></td></tr>';
      }).join("") + "</tbody></table>" : '<p class="mudo">Nenhum documento anexado ainda.</p>') +
      '<p class="mudo peq">PDF ou foto, até 5 MB. Os arquivos ficam guardados só no painel do dono (exames médicos são dados sensíveis: não envie a terceiros). O app lê tipo e validade do documento: <b>confira antes de salvar</b>. A liberação hoje é manual; a trava automática por documentos vem depois.</p>';
    var j = A.janela(html, { titulo: "📂 Documentos — " + f.nome, larga: true }), el = j.el;
    function refazer() { j.fechar(); desenhar(f, aoMudar); if (aoMudar) aoMudar(); }
    $("#de-add", el).onclick = function () { $("#de-arq", el).value = ""; $("#de-arq", el).click(); };
    $("#de-arq", el).onchange = function () { var fs = Array.prototype.slice.call(this.files || []); this.value = ""; novos(f, fs, 0, refazer); };
    $("#de-cfg", el).onclick = function () { configurar(refazer); };
    $("#de-aud", el).onclick = function () { histFunc(f); };
    if ($("#de-lib", el)) $("#de-lib", el).onclick = function () { liberar(f, true, refazer); };
    if ($("#de-bloq", el)) $("#de-bloq", el).onclick = function () { liberar(f, false, refazer); };
    $$("[data-ab]", el).forEach(function (b) { b.onclick = function () { abrirArq(achar(f, b.dataset.ab)); }; });
    $$("[data-ed]", el).forEach(function (b) { b.onclick = function () { editar(f, achar(f, b.dataset.ed), refazer); }; });
    $$("[data-ap]", el).forEach(function (b) { b.onclick = function () { apagar(f, achar(f, b.dataset.ap), refazer); }; });
  }
  function achar(f, id) { return (D.docs[f.id] || []).filter(function (d) { return d.id === id; })[0]; }
  function resumoDoc(d) { return tipoCurto(d.tipo) + (d.nome && d.nome !== tipoCurto(d.tipo) ? " (" + d.nome + ")" : "") + (d.validade ? " — validade " + A.dataSimples(d.validade) : " — sem validade"); }

  // ---------- liberar / bloquear (auditado) ----------
  function liberar(f, sim, depois) {
    var s = situacao(f), pend = s.falta.map(tipoCurto).concat(s.vencido.map(function (t) { return tipoCurto(t) + " vencido"; }));
    var msg = sim ? "Liberar " + f.nome + " para trabalhar?" + (pend.length ? "\n\n⚠ Faltam/vencidos: " + pend.join(", ") + ".\nLiberar mesmo assim? Isso fica registrado com o seu e-mail e a data de hoje." : "\n\nFica registrado com o seu e-mail e a data de hoje.") :
      "Bloquear " + f.nome + "?\n\nEle não vê nem registra ponto no app até você liberar de novo. O que ele já fez continua guardado.";
    if (!A.confirmar(msg)) return;
    var dados = { liberado: sim, liberado_em: new Date().toISOString() };
    run(P.sb.from("funcionarios").update(dados).eq("id", f.id).select().single()).then(function (r) {
      P.trocar(P.S.func, r.data);
      Object.assign(f, r.data);
      return P.auditarFunc([{ id: f.id, nome: f.nome, campo: "liberação", antes: sim ? "bloqueado" : "liberado", depois: sim ? "LIBERADO" + (pend.length ? " com pendências: " + pend.join(", ") : " (documentos em dia)") : "BLOQUEADO" }]);
    }).then(function () { A.avisar(sim ? "✅ Liberado para trabalhar." : "⛔ Bloqueado.", "ok"); depois(); })
      .catch(function (e) { if (/liberado/.test(String((e && e.message) || e))) A.avisar("Rode no Supabase o SQL funcionario-liberacao.sql (coluna da liberação).", "erro"); else erro(e); });
  }

  // ---------- anexar (um arquivo por vez, com leitura automática) ----------
  function novos(f, fs, i, depois) {
    if (i >= fs.length) { depois(); return; }
    var arq = fs[i], pdf = /pdf/i.test(arq.type) || /\.pdf$/i.test(arq.name);
    var j = A.janela('<p class="mudo peq">Arquivo ' + (i + 1) + " de " + fs.length + ": <b>" + esc(arq.name) + "</b></p>" +
      '<div id="dn-lido" class="peq mudo"><span class="carregando"></span> Lendo o documento (na 1ª vez demora um pouco)…</div>' +
      '<label for="dn-tipo">Tipo</label><select id="dn-tipo">' + TIPOS.map(function (t) { return '<option value="' + t[0] + '">' + esc(t[1]) + "</option>"; }).join("") + "</select>" +
      '<label for="dn-nome">Nome (ex.: curso, instituição)</label><input id="dn-nome" maxlength="150">' +
      '<div class="grade"><div><label for="dn-em">Emitido em</label><input type="date" id="dn-em"></div><div><label for="dn-val">Validade</label><input type="date" id="dn-val"></div></div>' +
      '<label for="dn-obs">Observação (opcional)</label><input id="dn-obs" maxlength="200">' +
      '<div class="acoes"><button class="prim" id="dn-ok">💾 Guardar</button><button id="dn-pula">Pular este arquivo</button></div><div id="dn-msg" class="peq"></div>', { titulo: "Adicionar documento — " + f.nome });
    var el = j.el, estimada = false;
    $("#dn-val", el).oninput = function () { estimada = false; };
    if (window.AGE_LERDOC && window.AGE_LERDOC.lerTexto) {
      window.AGE_LERDOC.lerTexto(arq).then(function (t) {
        var r = lerDoc(t);
        $("#dn-tipo", el).value = r.tipo; if (r.nome) $("#dn-nome", el).value = r.nome; if (r.emissao) $("#dn-em", el).value = r.emissao; if (r.validade) $("#dn-val", el).value = r.validade; estimada = r.estimada;
        $("#dn-lido", el).innerHTML = (r.tipo !== "outro" || r.validade ? "✅ Lido: " + esc(tipoNome(r.tipo)) + (r.validade ? " · validade " + esc(A.dataSimples(r.validade)) + (r.estimada ? " (<b>estimada</b> pelo prazo padrão: confira no documento)" : "") : " · validade não encontrada (digite)") + ". <b>Confira antes de salvar.</b>" : "Não consegui identificar o documento. Escolha o tipo e digite a validade.") +
          (r.aviso ? '<div class="aviso erro">' + esc(r.aviso) + "</div>" : "");
      }).catch(function () { $("#dn-lido", el).textContent = "Não consegui ler o arquivo. Preencha à mão."; });
    } else $("#dn-lido", el).textContent = "Leitor automático indisponível: preencha à mão.";
    $("#dn-pula", el).onclick = function () { j.fechar(); novos(f, fs, i + 1, depois); };
    $("#dn-ok", el).onclick = function () {
      var b = this, tipo = $("#dn-tipo", el).value, val = $("#dn-val", el).value, em = $("#dn-em", el).value;
      if (tipo !== "outro" && tipo !== "curso" && !val) { $("#dn-msg", el).innerHTML = '<div class="aviso erro">Informe a validade (ou, no caso de um documento sem prazo, use “Outro documento”).</div>'; return; }
      if (em && val && val < em) { $("#dn-msg", el).innerHTML = '<div class="aviso erro">A validade não pode ser antes da emissão.</div>'; return; }
      b.disabled = true; $("#dn-msg", el).innerHTML = '<span class="carregando"></span> Guardando…';
      var pr = pdf ? Promise.resolve({ bl: arq, ext: "pdf", mime: "application/pdf" }) : A.prepararFoto(arq, [], 2000).then(function (bl) { return { bl: bl, ext: "jpg", mime: "image/jpeg" }; });
      pr.then(function (a) {
        if (a.bl.size > LIMITE) throw new Error("O arquivo passa de 5 MB. Reduza e tente de novo.");
        var cam = "admin/equipe/" + f.id + "/" + hoje() + "-" + A.uuid() + "." + a.ext;
        return run(P.sb.storage.from("fotos").upload(cam, a.bl, { contentType: a.mime })).then(function () {
          var d = { id: A.uuid(), tipo: tipo, nome: ($("#dn-nome", el).value || "").trim(), emissao: em || "", validade: val || "", estimada: !!(estimada && val), arquivo: cam, mime: a.mime, obs: ($("#dn-obs", el).value || "").trim(), em: new Date().toISOString() };
          return mutar(function (v) { (v[f.id] = v[f.id] || []).push(d); }).then(function () { return P.auditarFunc([{ id: f.id, nome: f.nome, campo: "documento", antes: "", depois: "Anexado: " + resumoDoc(d) }]); })
            .catch(function (e) { run(P.sb.storage.from("fotos").remove([cam])).catch(function () { /* fica órfão */ }); throw e; });
        });
      }).then(function () { A.avisar("📂 Documento guardado.", "ok"); j.fechar(); novos(f, fs, i + 1, depois); })
        .catch(function (e) { b.disabled = false; $("#dn-msg", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro ? A.msgErro(e) : (e && e.message) || e) + "</div>"; });
    };
  }
  function abrirArq(d) {
    if (!d) return;
    var w = window.open("", "_blank");
    run(P.sb.storage.from("fotos").createSignedUrls([d.arquivo], 600)).then(function (l) {
      var u = l && l.data ? l.data[0] : (l && l[0]); u = u && u.signedUrl; if (!u) throw new Error("Arquivo não encontrado no armazenamento.");
      if (w) w.location = u; else window.open(u, "_blank");
    }).catch(function (e) { if (w) w.close(); erro(e); });
  }
  function editar(f, d, depois) {
    if (!d) return;
    var j = A.janela('<label for="ee-tipo">Tipo</label><select id="ee-tipo">' + TIPOS.map(function (t) { return '<option value="' + t[0] + '"' + (d.tipo === t[0] ? " selected" : "") + ">" + esc(t[1]) + "</option>"; }).join("") + "</select>" +
      '<label for="ee-nome">Nome</label><input id="ee-nome" maxlength="150" value="' + esc(d.nome || "") + '">' +
      '<div class="grade"><div><label for="ee-em">Emitido em</label><input type="date" id="ee-em" value="' + esc(d.emissao || "") + '"></div><div><label for="ee-val">Validade</label><input type="date" id="ee-val" value="' + esc(d.validade || "") + '"></div></div>' +
      '<label for="ee-obs">Observação</label><input id="ee-obs" maxlength="200" value="' + esc(d.obs || "") + '">' +
      '<div class="acoes"><button class="prim" id="ee-ok">💾 Salvar</button></div>', { titulo: "Editar documento" });
    $("#ee-ok", j.el).onclick = function () {
      var antes = resumoDoc(d), novo = { tipo: $("#ee-tipo", j.el).value, nome: $("#ee-nome", j.el).value.trim(), emissao: $("#ee-em", j.el).value || "", validade: $("#ee-val", j.el).value || "", obs: $("#ee-obs", j.el).value.trim() };
      var dep = Object.assign({}, d, novo, { estimada: novo.validade === d.validade ? d.estimada : false });
      mutar(function (v) { var l = v[f.id] || [], i = l.map(function (x) { return x.id; }).indexOf(d.id); if (i >= 0) l[i] = dep; })
        .then(function () { return P.auditarFunc([{ id: f.id, nome: f.nome, campo: "documento", antes: antes, depois: "Editado: " + resumoDoc(dep) }]); })
        .then(function () { j.fechar(); depois(); }).catch(erro);
    };
  }
  function apagar(f, d, depois) {
    if (!d || !A.confirmar("Apagar este documento de " + f.nome + "?\n\n" + resumoDoc(d) + "\n\nO arquivo é removido. O histórico de auditoria guarda que foi apagado.")) return;
    mutar(function (v) { v[f.id] = (v[f.id] || []).filter(function (x) { return x.id !== d.id; }); })
      .then(function () { return P.auditarFunc([{ id: f.id, nome: f.nome, campo: "documento", antes: resumoDoc(d), depois: "APAGADO" }]); })
      .then(function () { run(P.sb.storage.from("fotos").remove([d.arquivo])).catch(function () { /* fica órfão */ }); depois(); }).catch(erro);
  }
  function configurar(depois) {
    var h = '<p class="mudo peq">Marque os documentos que cada função precisa ter em dia para trabalhar. (Sugestão inicial: ASO para todos, NR-10 para eletricistas, NR-35 para todos. Ajuste como a empresa exigir.)</p>' +
      GRUPOS.map(function (g) {
        return "<h3 style=\"margin:10px 0 2px\">" + esc(g[1]) + "</h3>" + TIPOS.map(function (t) { return '<label class="marca-linha"><input type="checkbox" data-g="' + g[0] + '" value="' + t[0] + '"' + (exigidosDe(g[0]).indexOf(t[0]) >= 0 ? " checked" : "") + "> " + esc(t[1]) + "</label>"; }).join("");
      }).join("") + '<div class="acoes"><button class="prim" id="dc-ok">💾 Salvar</button></div>';
    var j = A.janela(h, { titulo: "⚙ Documentos exigidos por função" });
    $("#dc-ok", j.el).onclick = function () {
      var ex = {}; GRUPOS.forEach(function (g) { ex[g[0]] = $$('[data-g="' + g[0] + '"]:checked', j.el).map(function (c) { return c.value; }); });
      P.cfgLerChave(CH_C).then(function (c) { if (c.erro) throw new Error("Não consegui ler agora."); return P.cfgGravarChave(CH_C, c.existe, { exigidos: ex }).then(function () { D.cfg = { exigidos: ex }; }); })
        .then(function () { return P.auditarFunc([{ id: "", nome: "Todos", campo: "documentos exigidos", antes: "", depois: GRUPOS.map(function (g) { return g[0] + ": " + (ex[g[0]].map(tipoCurto).join(", ") || "nenhum"); }).join(" · ") }]); })
        .then(function () { j.fechar(); A.avisar("Salvo.", "ok"); depois(); }).catch(erro);
    };
  }
  function histFunc(f) {
    P.cfgLerChave("funcionarios_auditoria").then(function (c) {
      var h = (c.valor && c.valor.hist || []).filter(function (x) { return x.id === f.id || x.campo === "documentos exigidos"; }).slice().reverse();
      A.janela(h.length ? '<table class="tabela"><thead><tr><th>Quando</th><th>Quem</th><th>O que</th><th>Antes</th><th>Depois</th></tr></thead><tbody>' + h.map(function (x) { return "<tr><td>" + esc(A.dataHora(x.em)) + "</td><td>" + esc(x.por || "") + "</td><td>" + esc(x.campo) + "</td><td>" + esc(x.antes || "—") + "</td><td>" + esc(x.depois || "—") + "</td></tr>"; }).join("") + "</tbody></table>" : '<p class="mudo">Sem registros.</p>', { titulo: "🔎 Histórico — " + f.nome, larga: true });
    });
  }
  window.AGE_DOCSEQ = { carregar: carregar, abrir: abrir, selos: selos, _t: { lerDoc: lerDoc, situacao: situacao, setP: function (p) { P = p; }, setD: function (d) { D = d; } } };
})();
