// 🔁 Assinaturas e domínios: apps, sites, domínios, hospedagem, banco de dados etc. (mensal ou anual).
// Sem SQL novo: app_config "assinaturas_firma" = { itens: [...] }. Guarda dados e avisa o vencimento. NÃO paga nada, NÃO guarda senha.
// Item: { id, escopo:'firma'|'casa', nome, tipo, empresa, valor, meses (ciclo: 1, 12, 36…), venc (próximo vencimento, AAAA-MM-DD), inicio,
//         renova (valor da renovação, se for diferente), auto (renova sozinho), pagto, conta (e-mail/usuário, sem senha), link, obs, ativo,
//         hist:[{data, valor, comp_id}] }
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "assinaturas_firma", LOCAL = "age_assinaturas";
  var P = null, cfg = null, filtro = "todos";
  var DIAS_AVISO = 30;

  var TIPOS = ["Domínio", "Site / hospedagem", "App / software", "Nuvem / banco de dados", "Marketing / redes", "Comunicação (e-mail, telefonia)", "Seguro / associação", "Outro"];
  var CICLOS = [[1, "Mensal"], [3, "Trimestral"], [6, "Semestral"], [12, "Anual"], [24, "A cada 2 anos"], [36, "A cada 3 anos"], [60, "A cada 5 anos"], [120, "A cada 10 anos"]];
  var PAGTOS = ["Cartão de crédito", "Pix", "Boleto", "Débito automático", "Outro"];
  // lista de apoio: serviços que normalmente existem (sem valor: cada um preenche o seu). Escolher abre o cadastro já com nome, tipo e empresa.
  var MODELOS = [
    ["Domínio do site (Wix)", "Domínio", "Wix", 12], ["Plano do site (Wix)", "Site / hospedagem", "Wix", 12], ["Domínio .com.br (Registro.br)", "Domínio", "Registro.br", 12],
    ["Supabase (banco de dados do app)", "Nuvem / banco de dados", "Supabase", 1], ["GitHub (guarda o app)", "Nuvem / banco de dados", "GitHub", 1],
    ["Claude (assistente)", "App / software", "Anthropic", 1, 110, 10], ["Google Workspace / e-mail profissional", "Comunicação (e-mail, telefonia)", "Google", 1],
    ["Brevo (e-mails)", "Comunicação (e-mail, telefonia)", "Brevo", 1], ["Nuvem Fiscal (notas)", "App / software", "Nuvem Fiscal", 1], ["Asaas (cobranças)", "App / software", "Asaas", 1],
    ["CapCut / edição de vídeo", "Marketing / redes", "CapCut", 1], ["Canva", "Marketing / redes", "Canva", 1], ["Anúncios (Meta / Google)", "Marketing / redes", "Meta", 1],
    ["Windows / Office / antivírus", "App / software", "Microsoft", 12], ["Plano de celular da empresa", "Comunicação (e-mail, telefonia)", "", 1], ["Internet da oficina", "Comunicação (e-mail, telefonia)", "", 1],
    ["Seguro do carro da empresa", "Seguro / associação", "", 1], ["Contador", "Outro", "", 1]
  ];

  function r2(n) { return Math.round(n * 100) / 100; }
  function din(n) { return A.dinheiro(n); }
  function norm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
  function hojeIso() { return A.isoLocal(new Date()); }
  function dias(iso) { var a = String(iso || "").split("-"); if (a.length < 3) return 9999; return Math.round((new Date(+a[0], +a[1] - 1, +a[2]) - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 864e5); }
  function addMeses(iso, n) {
    var a = String(iso).split("-").map(Number), d = new Date(a[0], a[1] - 1 + n, 1), ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(a[2] || 1, ult)); return A.isoLocal(d);
  }
  // próxima data com o dia do mês informado (hoje conta)
  function proxDia(dia) { var h = new Date(), d = new Date(h.getFullYear(), h.getMonth(), dia); if (d < new Date(h.getFullYear(), h.getMonth(), h.getDate())) d = new Date(h.getFullYear(), h.getMonth() + 1, dia); return A.isoLocal(d); }
  function br(iso) { return String(iso || "").split("-").reverse().join("/"); }
  // mesmas frases de Impostos e dívidas
  function quando(iso) { var d = dias(iso); return d < 0 ? "venceu em " + br(iso) + " — " + (-d) + " dia" + (d === -1 ? "" : "s") + " de atraso" : d === 0 ? "vence HOJE (" + br(iso) + ")" : "vence em " + br(iso) + (d === 1 ? " (amanhã)" : " (em " + d + " dias)"); }
  function cicloTxt(m) { var c = CICLOS.filter(function (x) { return x[0] === Number(m); })[0]; return c ? c[1] : "a cada " + m + " meses"; }

  function carregar(cb) {
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      if (c && c.valor && Array.isArray(c.valor.itens)) cfg = c.valor;
      else { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { cfg = null; } }
    }).catch(function () { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { cfg = null; } }).then(function () { cfg = cfg || { itens: [] }; cfg.itens = cfg.itens || []; cb(); });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ }
    return Promise.resolve(P.sb.from("app_config").upsert({ chave: CH, valor: cfg, atualizado_em: new Date().toISOString() }, { onConflict: "chave" })).then(function (r) { if (r && r.error) throw r.error; });
  }
  function ativos(escopo) { return (cfg ? cfg.itens : []).filter(function (x) { return x.ativo !== false && (!escopo || (x.escopo || "firma") === escopo); }); }
  // custo mensal equivalente (valor ÷ meses do ciclo)
  function porMes(x) { return Number(x.valor) > 0 && Number(x.meses) > 0 ? Number(x.valor) / Number(x.meses) : 0; }
  function proximoValor(x) { return Number(x.renova) > 0 ? Number(x.renova) : Number(x.valor) || 0; }
  function urgentes(escopo) { return ativos(escopo).filter(function (x) { return x.venc && dias(x.venc) <= DIAS_AVISO; }).sort(function (a, b) { return a.venc < b.venc ? -1 : 1; }); }
  function contar() { return cfg ? urgentes("firma").filter(function (x) { return dias(x.venc) <= 7; }).length : 0; }

  // duplicidade: mesmo nome (e empresa) ainda ativo, ou mesmo ID de comprovante
  function repetido(n, idAtual) {
    return (cfg.itens || []).filter(function (x) {
      if (x.id === idAtual) return false;
      if (n.comp_id && (x.hist || []).some(function (h) { return h.comp_id && h.comp_id === n.comp_id; })) return true;
      return x.ativo !== false && norm(x.nome) === norm(n.nome) && (x.escopo || "firma") === (n.escopo || "firma") && norm(x.conta) === norm(n.conta);
    })[0];
  }

  // ---------- leitura de fatura/comprovante (PDF ou foto) ----------
  var CONHECIDOS = [["wix", "Wix"], ["supabase", "Supabase"], ["github", "GitHub"], ["anthropic", "Anthropic"], ["claude", "Anthropic"], ["google", "Google"], ["registro br", "Registro.br"], ["hostinger", "Hostinger"], ["godaddy", "GoDaddy"], ["brevo", "Brevo"], ["canva", "Canva"], ["capcut", "CapCut"], ["microsoft", "Microsoft"], ["meta", "Meta"], ["nuvem fiscal", "Nuvem Fiscal"], ["asaas", "Asaas"], ["mercado pago", "Mercado Pago"]];
  function lerFatura(texto) {
    var t = String(texto || ""), n = norm(t), d = {};
    var px = window.AGE_PAG && window.AGE_PAG.lerPix ? window.AGE_PAG.lerPix(t) : {};
    // total a pagar: "Total R$ 145,31" tem prioridade sobre o primeiro valor da página
    var mt = t.match(/total[^\n\d]{0,25}R\s?\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i);
    d.valor = mt ? A.lerNumero(mt[1]) : (px.valor || 0);
    if (px.data) d.data = px.data;
    if (px.id) d.comp_id = String(px.id).replace(/\s/g, "").toUpperCase();
    var mr = t.match(/renova[^\n\d]{0,20}R\s?\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})\s*\/\s*(ano|m[eê]s)/i);
    if (mr) { d.renova = A.lerNumero(mr[1]); d.renovaCiclo = /ano/i.test(mr[2]) ? 12 : 1; }
    var mp = n.match(/\b(\d{1,2}) anos?\b/) || null;
    if (mp && /(periodo|assinatura|dominio|plano)/.test(n)) d.meses = Number(mp[1]) * 12;
    else if (/mensal|por mes|\/m[eê]s/i.test(t)) d.meses = 1; else if (/anual|por ano|\/ano/i.test(t)) d.meses = 12;
    var md = t.match(/([a-z0-9][a-z0-9-]*\.(?:com\.br|com|net|org|app|dev|online|site|store|br))\b/i);
    if (md && /dom[ií]nio|domain/i.test(t)) { d.nome = "Domínio " + md[1].toLowerCase(); d.tipo = "Domínio"; }
    CONHECIDOS.some(function (k) { if (n.indexOf(k[0]) >= 0) { d.empresa = k[1]; return true; } return false; });
    if (!d.nome && d.empresa) d.nome = d.empresa;
    return d;
  }

  // ---------- formulário ----------
  function form(pre, aoSalvar) {
    var x0 = pre.item || null, d = Object.assign({ escopo: "firma", meses: 12, ativo: true, pagto: "Cartão de crédito", auto: true }, pre.lido || {}, x0 || {});
    var j = A.janela(
      '<p class="mudo peq" style="margin-top:0">Cadastre o que você paga todo mês ou todo ano (site, domínio, app, banco de dados…). O app avisa antes de vencer. <b>Não guarde senha aqui</b>: só o e-mail/usuário da conta. <b>Confira antes de salvar.</b></p>' +
      '<div class="acoes" style="margin:0 0 6px"><label class="botao" style="cursor:pointer">📄 Ler fatura / comprovante (PDF ou foto)<input type="file" id="as-arq" class="oculto" accept="image/*,.pdf,.docx,application/pdf"></label></div><div id="as-st" class="peq mudo"></div>' +
      '<label for="as-nome">Nome *</label><input id="as-nome" maxlength="120" value="' + esc(d.nome || "") + '" placeholder="ex.: Domínio age-pinturas.com">' +
      '<div class="duas"><div><label for="as-tipo">Tipo</label><select id="as-tipo">' + TIPOS.map(function (t) { return "<option" + (t === d.tipo ? " selected" : "") + ">" + t + "</option>"; }).join("") + '</select></div>' +
      '<div><label for="as-emp">Empresa (quem cobra)</label><input id="as-emp" maxlength="80" value="' + esc(d.empresa || "") + '"></div></div>' +
      '<div class="duas"><div><label for="as-val">Valor de cada cobrança (R$) *</label><input id="as-val" inputmode="decimal" value="' + (d.valor ? String(d.valor).replace(".", ",") : "") + '"></div>' +
      '<div><label for="as-ciclo">Cobrado</label><select id="as-ciclo">' + CICLOS.map(function (c) { return '<option value="' + c[0] + '"' + (Number(d.meses) === c[0] ? " selected" : "") + ">" + c[1] + "</option>"; }).join("") + '</select></div></div>' +
      '<div class="duas"><div><label for="as-venc">Próximo vencimento *</label><input type="date" id="as-venc" value="' + esc(d.venc || "") + '"></div>' +
      '<div><label for="as-ren">Valor da renovação (se mudar)</label><input id="as-ren" inputmode="decimal" value="' + (d.renova ? String(d.renova).replace(".", ",") : "") + '" placeholder="ex.: 108,99"></div></div>' +
      '<div id="as-calc" class="aviso" style="margin:6px 0"></div>' +
      '<div class="duas"><div><label for="as-pg">Como paga</label><select id="as-pg">' + PAGTOS.map(function (t) { return "<option" + (t === d.pagto ? " selected" : "") + ">" + t + "</option>"; }).join("") + '</select></div>' +
      '<div><label for="as-esc">De quem é</label><select id="as-esc"><option value="firma"' + (d.escopo !== "casa" ? " selected" : "") + '>🏢 Firma (AGE)</option><option value="casa"' + (d.escopo === "casa" ? " selected" : "") + '>🏠 Casa</option></select></div></div>' +
      '<label class="linha" style="gap:6px;font-weight:400"><input type="checkbox" id="as-auto"' + (d.auto ? " checked" : "") + '> Renova sozinho (cobra no cartão/débito sem eu fazer nada)</label>' +
      '<label for="as-conta">Conta / usuário (e-mail, sem senha)</label><input id="as-conta" maxlength="120" value="' + esc(d.conta || "") + '">' +
      '<label for="as-link">Link do painel / fatura</label><input id="as-link" maxlength="300" value="' + esc(d.link || "") + '" placeholder="https://…">' +
      '<label for="as-obs">Observação</label><textarea id="as-obs" rows="2" maxlength="500">' + esc(d.obs || "") + "</textarea>" +
      '<div class="acoes"><button class="prim" id="as-ok">💾 Salvar</button><button id="as-x">Cancelar</button></div>', { titulo: x0 ? "✏️ " + (x0.nome || "Assinatura") : "🔁 Nova assinatura / domínio", larga: true, fixa: true });
    var el = j.el, lido = {};
    function calc() {
      var v = A.lerNumero($("#as-val", el).value) || 0, m = Number($("#as-ciclo", el).value) || 12, r = A.lerNumero($("#as-ren", el).value) || 0;
      $("#as-calc", el).innerHTML = v > 0 ? "≈ <b>" + din(v / m) + " por mês</b> · <b>" + din(v / m * 12) + " por ano</b>" + (r > 0 && Math.abs(r - v) > 0.009 ? " · depois renova por <b>" + din(r) + "</b> (≈ " + din(r / m) + " por mês)" : "") : "Informe o valor para ver quanto dá por mês e por ano.";
    }
    $$("#as-val,#as-ciclo,#as-ren", el).forEach(function (i2) { i2.oninput = calc; i2.onchange = calc; }); calc();
    $("#as-x", el).onclick = function () { j.fechar(); };
    $("#as-arq", el).onchange = function () {
      var f = this.files && this.files[0]; this.value = ""; if (!f) return;
      if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) { A.avisar("Leitor de arquivos indisponível.", "erro"); return; }
      $("#as-st", el).textContent = "📖 Lendo o arquivo...";
      window.AGE_PAG.lerArquivo(f).then(function (r) {
        lido = lerFatura(r.texto || ""); $("#as-st", el).textContent = "";
        var pre2 = function (id, v) { if (v !== undefined && v !== "" && v !== 0) $(id, el).value = v; };
        if (lido.nome && !$("#as-nome", el).value.trim()) pre2("#as-nome", lido.nome);
        if (lido.tipo) pre2("#as-tipo", lido.tipo); if (lido.empresa && !$("#as-emp", el).value.trim()) pre2("#as-emp", lido.empresa);
        if (lido.valor) pre2("#as-val", String(lido.valor).replace(".", ","));
        if (lido.renova) pre2("#as-ren", String(lido.renova).replace(".", ","));
        if (lido.meses) { var sel = $("#as-ciclo", el); if (Array.prototype.some.call(sel.options, function (o) { return Number(o.value) === lido.meses; })) sel.value = String(lido.meses); }
        if (lido.data && !$("#as-venc", el).value) { var m = Number($("#as-ciclo", el).value) || 12; $("#as-venc", el).value = addMeses(lido.data, m); }
        calc(); A.avisar("Li o arquivo. Confira os campos (principalmente valor e vencimento) antes de salvar. Foto depende da qualidade.", "ok");
      }).catch(function (e) { $("#as-st", el).textContent = ""; A.avisar("Não consegui ler: " + A.msgErro(e) + ". Preencha à mão.", "erro"); });
    };
    $("#as-ok", el).onclick = function () {
      var n = {
        id: x0 ? x0.id : A.uuid(), nome: $("#as-nome", el).value.trim(), tipo: $("#as-tipo", el).value, empresa: $("#as-emp", el).value.trim(), valor: A.lerNumero($("#as-val", el).value) || 0,
        meses: Number($("#as-ciclo", el).value) || 12, venc: $("#as-venc", el).value, renova: A.lerNumero($("#as-ren", el).value) || 0, pagto: $("#as-pg", el).value, escopo: $("#as-esc", el).value,
        auto: $("#as-auto", el).checked, conta: $("#as-conta", el).value.trim(), link: $("#as-link", el).value.trim(), obs: $("#as-obs", el).value.trim(), ativo: x0 ? x0.ativo !== false : true,
        hist: x0 ? x0.hist || [] : [], inicio: x0 ? x0.inicio || "" : hojeIso(), comp_id: lido.comp_id || ""
      };
      if (!n.nome) { A.avisar("Informe o nome.", "erro"); return; }
      if (!(n.valor > 0)) { A.avisar("Informe o valor de cada cobrança.", "erro"); return; }
      if (!n.venc) { A.avisar("Informe o próximo vencimento.", "erro"); return; }
      if (/https?:/i.test(n.conta) === false && /senha|password|pass:|pwd/i.test(n.conta + " " + n.obs)) { A.avisar("Parece que há uma senha escrita. Tire: não guarde senha aqui.", "erro"); return; }
      var rep = repetido(n, n.id); if (rep) { A.avisar("⛔ Já cadastrado: " + rep.nome + (n.comp_id ? " (mesmo comprovante)" : "") + ". Edite o que já existe.", "erro"); return; }
      var comp = n.comp_id; delete n.comp_id;
      if (!x0 && comp) n.hist.push({ data: lido.data || hojeIso(), valor: n.valor, comp_id: comp });
      var b = this, ant = cfg.itens.slice(); A.ocupado(b, true, "Salvando...");
      cfg.itens = x0 ? cfg.itens.map(function (y) { return y.id === n.id ? n : y; }) : [n].concat(cfg.itens);
      gravar().then(function () { j.fechar(); A.avisar("Salvo.", "ok"); if (aoSalvar) aoSalvar(); }).catch(function (e) { cfg.itens = ant; A.ocupado(b, false); A.avisar("Não salvei: " + A.msgErro(e), "erro"); });
    };
  }

  // ✔ Paguei / Renovei: registra e avança o vencimento pelo ciclo
  function pagar(x, aoSalvar) {
    var j = A.janela('<p>Registrar o pagamento de <b>' + esc(x.nome) + '</b> (vencimento ' + esc(br(x.venc)) + ').</p><div class="duas"><div><label for="ap-val">Valor pago (R$)</label><input id="ap-val" inputmode="decimal" value="' + String(proximoValor(x)).replace(".", ",") + '"></div>' +
      '<div><label for="ap-data">Data</label><input type="date" id="ap-data" value="' + hojeIso() + '"></div></div><label for="ap-id">ID da transação / nº do pedido (opcional)</label><input id="ap-id" maxlength="60">' +
      '<p class="peq mudo">O próximo vencimento passa para <b id="ap-prox"></b> (' + esc(cicloTxt(x.meses)) + ').</p><div class="acoes"><button class="prim" id="ap-ok">✔ Registrar</button><button id="ap-x">Cancelar</button></div>', { titulo: "✔ Paguei / renovei", fixa: true });
    var el = j.el; $("#ap-prox", el).textContent = br(addMeses(x.venc, Number(x.meses) || 12));
    $("#ap-x", el).onclick = function () { j.fechar(); };
    $("#ap-ok", el).onclick = function () {
      var v = A.lerNumero($("#ap-val", el).value) || 0, id = $("#ap-id", el).value.trim().toUpperCase();
      if (!(v > 0)) { A.avisar("Informe o valor pago.", "erro"); return; }
      if (id && cfg.itens.some(function (y) { return (y.hist || []).some(function (h) { return h.comp_id === id; }); })) { A.avisar("⛔ Este ID já foi registrado.", "erro"); return; }
      var ant = cfg.itens.slice(), b = this; A.ocupado(b, true, "Salvando...");
      cfg.itens = cfg.itens.map(function (y) { if (y.id !== x.id) return y; var n = Object.assign({}, y); n.hist = (y.hist || []).concat([{ data: $("#ap-data", el).value || hojeIso(), valor: v, comp_id: id }]); n.venc = addMeses(y.venc, Number(y.meses) || 12); if (Number(y.renova) > 0) n.valor = Number(y.renova); return n; });
      gravar().then(function () { j.fechar(); A.avisar("Pagamento registrado. Próximo vencimento: " + br(addMeses(x.venc, Number(x.meses) || 12)) + ".", "ok"); aoSalvar(); }).catch(function (e) { cfg.itens = ant; A.ocupado(b, false); A.avisar("Não salvei: " + A.msgErro(e), "erro"); });
    };
  }

  function relacaoTexto(escopo) {
    var l = ativos(escopo).sort(function (a, b) { return a.venc < b.venc ? -1 : 1; });
    var tm = l.reduce(function (t, x) { return t + porMes(x); }, 0);
    return (escopo === "casa" ? "🏠 Assinaturas da casa" : "🏢 Assinaturas e domínios da AGE") + " — " + A.data(new Date()) + "\n\n" +
      l.map(function (x) { return "• " + x.nome + (x.empresa ? " (" + x.empresa + ")" : "") + " — " + din(x.valor) + " " + cicloTxt(x.meses).toLowerCase() + " — " + quando(x.venc) + (x.auto ? " — renova sozinho" : " — pagar à mão") + (Number(x.renova) > 0 ? " — renova por " + din(x.renova) : ""); }).join("\n") +
      "\n\nTotal por mês (equivalente): " + din(r2(tm)) + "\nTotal por ano (equivalente): " + din(r2(tm * 12));
  }
  function csv() {
    var q = function (s) { return '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"'; };
    var l = [["Nome", "Tipo", "Empresa", "De quem", "Valor", "Ciclo", "Por mês", "Próximo vencimento", "Renova por", "Renova sozinho", "Como paga", "Conta", "Link"].join(";")];
    (cfg.itens || []).forEach(function (x) { l.push([x.nome, x.tipo, x.empresa, x.escopo || "firma", String(x.valor).replace(".", ","), cicloTxt(x.meses), String(r2(porMes(x))).replace(".", ","), br(x.venc), x.renova ? String(x.renova).replace(".", ",") : "", x.auto ? "sim" : "não", x.pagto, x.conta, x.link].map(q).join(";")); });
    var b = new Blob(["﻿" + l.join("\n")], { type: "text/csv;charset=utf-8" }), a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = "assinaturas-" + hojeIso() + ".csv"; document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- aba ----------
  function ver(c, ctx) {
    P = ctx;
    if (cfg === null) { c.innerHTML = '<p class="carregando-txt">Carregando…</p>'; carregar(function () { ver(c, ctx); }); return; }
    var fi = ativos("firma"), ca = ativos("casa");
    var tm = r2(fi.reduce(function (t, x) { return t + porMes(x); }, 0)), tmCasa = r2(ca.reduce(function (t, x) { return t + porMes(x); }, 0));
    var urg = urgentes("firma").concat(urgentes("casa"));
    var lista = (cfg.itens || []).filter(function (x) { return filtro === "todos" ? x.ativo !== false : filtro === "firma" || filtro === "casa" ? x.ativo !== false && (x.escopo || "firma") === filtro : filtro === "inativos" ? x.ativo === false : x.ativo !== false && x.tipo === filtro; }).sort(function (a, b) { return a.venc < b.venc ? -1 : 1; });
    // próximos 12 meses: quanto vai sair por mês de calendário
    var meses = [], now = new Date();
    for (var i = 0; i < 12; i++) { var dm = new Date(now.getFullYear(), now.getMonth() + i, 1); meses.push({ k: dm.getFullYear() + "-" + String(dm.getMonth() + 1).padStart(2, "0"), t: 0 }); }
    fi.forEach(function (x) { var dt = x.venc, n = 0; while (dt && n < 130) { var k = dt.slice(0, 7), m = meses.filter(function (z) { return z.k === k; })[0]; if (m) m.t += (n === 0 ? Number(x.valor) : proximoValor(x)); if (!meses.some(function (z) { return z.k > k; }) && !m) break; dt = addMeses(dt, Number(x.meses) || 12); n++; if (dt.slice(0, 7) > meses[11].k) break; } });
    c.innerHTML =
      '<h2 style="margin:0 0 4px">🔁 Assinaturas e domínios</h2><p class="mudo peq" style="margin:0 0 10px">Tudo o que você paga por mês ou por ano em apps, sites, domínios e banco de dados. O app avisa antes de vencer (aqui, na tela ☀️ Hoje e na bolinha do menu). Não paga nem guarda senha.</p>' +
      (urg.length ? '<div class="aviso erro" style="margin-bottom:10px"><b>⚠️ Em destaque: vencendo ou vencido</b>' + urg.map(function (x) { var d = dias(x.venc); return '<div style="margin:6px 0;padding:6px 8px;border-radius:8px;background:' + (d <= 7 ? "#fee2e2" : "#fef3c7") + '"><b>' + (x.escopo === "casa" ? "🏠 " : "") + esc(x.nome) + "</b> — " + din(proximoValor(x)) + " — " + esc(quando(x.venc)) + (x.auto ? " · renova sozinho (confira o cartão)" : " · <b>pagar à mão</b>") + ' <button class="peq" data-as-pg="' + x.id + '">✔ Paguei</button></div>'; }).join("") + "</div>" : '<div class="aviso" style="margin-bottom:10px">✅ Nada vencendo nos próximos ' + DIAS_AVISO + " dias.</div>") +
      '<div class="resumo-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:10px">' +
      '<div class="cartao"><div class="peq mudo">Firma por mês (equivalente)</div><b style="font-size:1.3em">' + din(tm) + '</b></div>' +
      '<div class="cartao"><div class="peq mudo">Firma por ano (equivalente)</div><b style="font-size:1.3em">' + din(r2(tm * 12)) + '</b></div>' +
      '<div class="cartao"><div class="peq mudo">Itens da firma</div><b style="font-size:1.3em">' + fi.length + "</b></div>" +
      (ca.length ? '<div class="cartao"><div class="peq mudo">🏠 Casa por mês (separado)</div><b style="font-size:1.3em">' + din(tmCasa) + "</b></div>" : "") + "</div>" +
      '<details style="margin-bottom:10px"><summary><b>📆 O que vai sair nos próximos 12 meses (firma)</b></summary><div style="margin-top:6px">' + meses.map(function (m) { return '<div class="linha" style="justify-content:space-between;border-bottom:1px dashed #ddd;padding:2px 0"><span>' + m.k.slice(5) + "/" + m.k.slice(0, 4) + "</span><b>" + (m.t ? din(r2(m.t)) : "—") + "</b></div>"; }).join("") + "</div></details>" +
      '<div class="acoes" style="margin-bottom:8px"><button class="prim" id="as-novo">➕ Nova assinatura / domínio</button><button id="as-modelos">📋 Escolher da lista de sugestões</button><button id="as-copiar">📋 Copiar relação</button><button id="as-comp">📤 Compartilhar</button><button id="as-csv">⬇️ Planilha (CSV)</button></div>' +
      '<div class="acoes" style="margin-bottom:8px">' + ["todos", "firma", "casa"].concat(TIPOS.filter(function (t) { return (cfg.itens || []).some(function (x) { return x.tipo === t && x.ativo !== false; }); })).concat((cfg.itens || []).some(function (x) { return x.ativo === false; }) ? ["inativos"] : []).map(function (f) { return '<button class="peq' + (f === filtro ? " prim" : "") + '" data-as-f="' + esc(f) + '">' + esc(f === "todos" ? "Todos" : f === "firma" ? "🏢 Firma" : f === "casa" ? "🏠 Casa" : f === "inativos" ? "Encerrados" : f) + "</button>"; }).join("") + "</div>" +
      (lista.length ? lista.map(function (x) {
        var d = dias(x.venc), cor = d < 0 ? "#b91c1c" : d <= 7 ? "#c2410c" : d <= DIAS_AVISO ? "#a16207" : "#15803d";
        return '<div class="cartao" style="margin:8px 0;border-left:4px solid ' + cor + '"><div class="linha" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>' + (x.escopo === "casa" ? "🏠 " : "") + esc(x.nome) + '</b><span style="color:' + cor + ';font-weight:600">' + esc(quando(x.venc)) + "</span></div>" +
          '<div class="peq mudo">' + esc(x.tipo || "") + (x.empresa ? " · " + esc(x.empresa) : "") + " · " + din(x.valor) + " " + esc(cicloTxt(x.meses).toLowerCase()) + " (≈ " + din(porMes(x)) + "/mês)" + (Number(x.renova) > 0 ? " · renova por " + din(x.renova) : "") + " · " + (x.auto ? "renova sozinho" : "pagar à mão") + (x.pagto ? " · " + esc(x.pagto) : "") + (x.conta ? " · conta: " + esc(x.conta) : "") + "</div>" +
          (x.obs ? '<div class="peq">' + esc(x.obs) + "</div>" : "") +
          ((x.hist || []).length ? '<div class="peq mudo">Pagamentos: ' + x.hist.slice(-3).reverse().map(function (h) { return br(h.data) + " " + din(h.valor); }).join(" · ") + "</div>" : "") +
          '<div class="acoes" style="margin-top:6px">' + (x.ativo === false ? "" : '<button class="peq prim" data-as-pg="' + x.id + '">✔ Paguei / renovei</button>') + (x.link ? '<a class="botao peq" target="_blank" rel="noopener" href="' + esc(x.link) + '">🔗 Abrir</a>' : "") + '<button class="peq" data-as-ed="' + x.id + '">✏️ Editar</button><button class="peq" data-as-at="' + x.id + '">' + (x.ativo === false ? "↩️ Reativar" : "⏹ Encerrei") + '</button><button class="peq perigo" data-as-ap="' + x.id + '">🗑</button></div></div>';
      }).join("") : '<p class="mudo">Nada cadastrado' + (filtro !== "todos" ? " neste filtro" : " ainda") + ". Toque em ➕ ou escolha da lista de sugestões (ex.: Domínio do site, Supabase, Claude).</p>");
    var rd = function () { ver(c, ctx); };
    $("#as-novo", c).onclick = function () { form({}, rd); };
    $("#as-modelos", c).onclick = function () {
      var j = A.janela('<p class="mudo peq" style="margin-top:0">Serviços que normalmente existem. Toque para cadastrar (você preenche valor e vencimento). Se já existir, o app recusa a repetição.</p>' + MODELOS.map(function (m, i) { var ja = ativos().some(function (x) { return norm(x.nome) === norm(m[0]); }); return '<button class="peq" style="margin:3px" data-as-m="' + i + '"' + (ja ? " disabled" : "") + ">" + (ja ? "✔ " : "") + esc(m[0]) + "</button>"; }).join(""), { titulo: "📋 Sugestões", fixa: true });
      $$("[data-as-m]", j.el).forEach(function (b) { b.onclick = function () { var m = MODELOS[Number(b.dataset.asM)]; j.fechar(); form({ lido: { nome: m[0], tipo: m[1], empresa: m[2], meses: m[3], valor: m[4] || 0, venc: m[5] ? proxDia(m[5]) : "" } }, rd); }; });
    };
    $("#as-copiar", c).onclick = function () { var t = relacaoTexto("firma"); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { A.avisar("Relação copiada.", "ok"); }, function () { A.avisar("Não consegui copiar.", "erro"); }); };
    $("#as-comp", c).onclick = function () { var t = relacaoTexto("firma"); if (navigator.share) navigator.share({ text: t }).catch(function () {}); else window.open("https://wa.me/?text=" + encodeURIComponent(t), "_blank"); };
    $("#as-csv", c).onclick = csv;
    $$("[data-as-f]", c).forEach(function (b) { b.onclick = function () { filtro = b.dataset.asF; rd(); }; });
    $$("[data-as-pg]", c).forEach(function (b) { b.onclick = function () { var x = cfg.itens.filter(function (y) { return y.id === b.dataset.asPg; })[0]; if (x) pagar(x, rd); }; });
    $$("[data-as-ed]", c).forEach(function (b) { b.onclick = function () { var x = cfg.itens.filter(function (y) { return y.id === b.dataset.asEd; })[0]; if (x) form({ item: x }, rd); }; });
    $$("[data-as-at]", c).forEach(function (b) { b.onclick = function () { var ant = cfg.itens.slice(); cfg.itens = cfg.itens.map(function (y) { return y.id === b.dataset.asAt ? Object.assign({}, y, { ativo: y.ativo === false }) : y; }); gravar().then(rd).catch(function (e) { cfg.itens = ant; A.avisar(A.msgErro(e), "erro"); }); }; });
    $$("[data-as-ap]", c).forEach(function (b) { b.onclick = function () { var x = cfg.itens.filter(function (y) { return y.id === b.dataset.asAp; })[0]; if (!x || !A.confirmar("Apagar " + x.nome + " e o histórico de pagamentos dele? (Se só parou de pagar, use ⏹ Encerrei.)")) return; var ant = cfg.itens.slice(); cfg.itens = cfg.itens.filter(function (y) { return y.id !== x.id; }); gravar().then(rd).catch(function (e) { cfg.itens = ant; A.avisar(A.msgErro(e), "erro"); }); }; });
  }

  // faixa na tela Hoje
  function aviso(el, ctx) {
    if (!el) return; P = ctx;
    var mostrar = function () {
      var l = urgentes("firma");
      if (!l.length) { el.innerHTML = ""; return; }
      el.innerHTML = '<div class="aviso' + (l.some(function (x) { return dias(x.venc) <= 7; }) ? " erro" : "") + '" style="margin-bottom:12px;cursor:pointer" id="as-av" role="button" tabindex="0">' + l.slice(0, 4).map(function (x) { return "<div>🔁 " + esc(x.nome) + " — " + din(proximoValor(x)) + " — " + esc(quando(x.venc)) + (x.auto ? "" : " · pagar à mão") + "</div>"; }).join("") + (l.length > 4 ? "<div>… e mais " + (l.length - 4) + "</div>" : "") + "</div>";
      $("#as-av", el).onclick = function () { location.hash = "#assinaturas"; };
    };
    if (cfg === null) carregar(mostrar); else mostrar();
  }

  window.AGE_ASSIN = { ver: ver, aviso: aviso, contar: contar, _lerFatura: lerFatura, _addMeses: addMeses, _repetido: function (n) { return repetido(n, n.id); }, _cfg: function () { return cfg; } };
})();
