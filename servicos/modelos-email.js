// Painel do dono — ✉️ MODELOS DE E-MAIL (dentro de Notas e resultado): textos prontos para enviar ao cliente
// (nota fiscal, nota + boleto, cobrança, orçamento...). Você escolhe o modelo, marca as notas, e o app preenche
// número da nota, pedido de compra, valores, total, dados bancários e assinatura. Copie ou abra direto no e-mail.
// Os modelos podem ser editados, criados e apagados. Guarda em app_config (chave modelos_email): não precisa de SQL.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, modelos = null, existe = false, carregando = false, emp = null;
  var CH = "modelos_email", LOCAL = "age_modelos_email", ULT = "age_modelo_email_ult";

  var VARS = "{saudacao} {cliente} {notas} {total} {qtd} {vencimento} {banco} {assinatura}";
  var PADRAO = [
    { id: "p-nota", nome: "Enviar nota fiscal ao cliente", para: "",
      assunto: "NFS-e {numeros} - AGE Elétrica e Pintura",
      corpo: "{saudacao},\n\nSegue em anexo a nota fiscal de serviço referente ao trabalho realizado.\n\n{notas}\n\nValor total: {total}\nVencimento: {vencimento}\n\n{banco}\n\nQualquer dúvida, estou à disposição.\n\nAtenciosamente,\n{assinatura}" },
    { id: "p-primax", nome: "Primax - nota fiscal (regras do pedido de compra)", para: "nfe.primax@primax.com.br",
      assunto: "NFS-e {numeros} - {pedidos} - AGE",
      corpo: "{saudacao},\n\nSeguem as notas fiscais referentes aos pedidos de compra fechados abaixo.\n\n{notas}\n\nValor total: {total}\nData de vencimento: {vencimento}\n\nPrestador: {prestador}\nTomador: {tomador}\n\n{banco}\n\nEm anexo: as notas fiscais em PDF.\n\nFico à disposição.\n\nAtenciosamente,\n{assinatura}" },
    { id: "p-bh", nome: "Supermercados BH - nota e boleto", para: "",
      assunto: "NFS-e {numeros} e boleto - AGE Elétrica e Pintura",
      corpo: "{saudacao},\n\nSegue em anexo a nota fiscal de serviço e o boleto referentes ao chamado atendido.\n\n{notas}\n\nValor total: {total}\nVencimento do boleto: {vencimento}\n\nSe preferir pagar por Pix ou transferência:\n{banco}\n\nAtenciosamente,\n{assinatura}" },
    { id: "p-cobranca", nome: "Lembrete de pagamento (nota vencida)", para: "",
      assunto: "Lembrete de pagamento - NFS-e {numeros} - AGE",
      corpo: "{saudacao},\n\nNão identificamos o pagamento da(s) nota(s) abaixo. Poderia verificar, por favor?\n\n{notas}\n\nValor total: {total}\nVencimento: {vencimento}\n\n{banco}\n\nSe o pagamento já foi feito, por favor desconsidere e nos envie o comprovante.\n\nAtenciosamente,\n{assinatura}" },
    { id: "p-orc", nome: "Envio de orçamento", para: "",
      assunto: "Orçamento - AGE Elétrica e Pintura",
      corpo: "{saudacao}, {cliente}.\n\nConforme combinado, segue em anexo o orçamento do serviço.\n\nA proposta tem validade de 15 dias. Qualquer dúvida ou ajuste, é só me chamar.\n\nAtenciosamente,\n{assinatura}" }
  ];

  function menu() { /* sem contador */ }
  function carregar(depois) {
    if (carregando) return; carregando = true;
    var local = function () { try { modelos = JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { modelos = null; } };
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0]; existe = !!c;
      modelos = c && c.valor && Array.isArray(c.valor.itens) ? c.valor.itens : null;
      if (!modelos) local();
    }).catch(local).then(function () {
      if (!modelos || !modelos.length) modelos = JSON.parse(JSON.stringify(PADRAO));
      return Promise.resolve(P.sb.from("empresa_dados").select("*").limit(500)).then(function (r) { emp = (r && r.data) || []; }, function () { emp = []; });
    }).then(function () { carregando = false; depois(); });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(modelos)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: { itens: modelos }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existe = true; });
  }

  // ---------------- dados para preencher ----------------
  function achar(grupoRe, rotuloRe) {
    var x = (emp || []).filter(function (l) { return (!grupoRe || grupoRe.test(l.grupo || "")) && (!rotuloRe || rotuloRe.test(l.rotulo || "")); })[0];
    return x ? String(x.valor || "").trim() : "";
  }
  function fmtCnpj(t) { var d = String(t || "").replace(/\D/g, ""); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : String(t || ""); }
  function dataBr(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || ""); }
  function din(v) { return A.dinheiro(Number(v) || 0); }
  function saudacao() { var h = new Date().getHours(); return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"; }
  function presta() { return (A.CFG && A.CFG.EMPRESA) || {}; }
  function assinatura() {
    var e = presta(), tel = achar(/contato|endere/i, /telefone|whats/i) || e.telefone || "", mail = achar(/contato|endere/i, /e-?mail/i) || e.email || "";
    return [e.nome || "AGE", tel, mail].filter(Boolean).join("\n");
  }
  function blocoBanco() {
    var cfg = (A.CFG && A.CFG.BANCO_PADRAO) || "", banco = achar(/banco/i, /banco/i) || cfg;
    var razao = achar(/identifica/i, /raz[ãa]o/i) || presta().nome || "", cnpj = achar(/identifica/i, /^cnpj$/i) || fmtCnpj(String(presta().documento || "").replace(/^CNPJ\s*/i, ""));
    var pix = achar(null, /pix/i);
    if (!banco && !pix) return "";
    return "DADOS BANCÁRIOS PARA PAGAMENTO\n" + (banco ? banco + "\n" : "") + (razao ? "Titular: " + razao + "\n" : "") + (cnpj ? "CNPJ: " + cnpj + "\n" : "") + (pix ? "Chave Pix: " + pix + "\n" : "");
  }
  // descrição curta da nota: "PEDIDO DE COMPRAS 118684 - Serviços ..." → pedido + resto
  function pedidoDe(n) { var m = String(n.descricao || "").match(/(?:PEDIDO(?:\s+DE\s+COMPRAS?)?|PC)\s*[-:]?\s*(\d{4,8})/i); return m ? m[1] : ""; }
  function linhaNota(n, i, tot) {
    var pc = pedidoDe(n), d = String(n.descricao || "").replace(/^\s*PEDIDO(?:\s+DE\s+COMPRAS?)?\s*[-:]?\s*\d{4,8}\s*[-–:]?\s*/i, "").trim();
    return (tot > 1 ? (i + 1) + ") " : "") + "NFS-e nº " + (n.numero_nota || "s/nº") + (pc ? " - Pedido de compra PC " + pc : "") + "\n" + (d ? "Serviço: " + d + "\n" : "") + "Emissão: " + dataBr(n.emitida_em) + "\nValor: " + din(n.valor_bruto || n.valor) + "\n";
  }
  function preencher(txt, ctx) {
    var ns = ctx.notas, total = ns.reduce(function (t, n) { return t + (Number(n.valor_bruto) || Number(n.valor) || 0); }, 0);
    var tom = ns.length ? (ns[0].cliente || "") + (ns[0].tomador_cnpj ? " - CNPJ " + fmtCnpj(ns[0].tomador_cnpj) : "") : "";
    var e = presta(), prest = (achar(/identifica/i, /raz[ãa]o/i) || e.nome || "") + " - " + (e.documento || "");
    var venc = ctx.venc || "__/__/____";
    var m = {
      saudacao: saudacao(), cliente: ctx.cliente || "", notas: ns.length ? ns.map(function (n, i) { return linhaNota(n, i, ns.length); }).join("\n").trim() : "(marque as notas ao lado)",
      total: din(total), qtd: String(ns.length), vencimento: venc, banco: blocoBanco().trim(), assinatura: assinatura(),
      numeros: ns.map(function (n) { return n.numero_nota || "s/nº"; }).join(", ") || "__",
      pedidos: ns.map(pedidoDe).filter(Boolean).map(function (p) { return "PC " + p; }).join(", ") || "pedido de compra",
      prestador: prest, tomador: tom
    };
    return String(txt || "").replace(/\{(\w+)\}/g, function (all, k) { return m.hasOwnProperty(k) ? m[k] : all; });
  }

  // ---------------- tela ----------------
  function ver(r, ctx) {
    P = ctx;
    if (modelos === null) { r.innerHTML = '<p class="mudo">Carregando modelos...</p>'; carregar(function () { desenhar(r); }); } else desenhar(r);
  }
  function copiar(t, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar(msg || "Copiado", "ok"); }, function () { window.prompt("Copie:", t); });
    else window.prompt("Copie:", t);
  }
  var estado = { id: "", cliente: "", venc: "", sel: {}, para: null, busca: "" };
  function desenhar(r) {
    var ult = ""; try { ult = localStorage.getItem(ULT) || ""; } catch (e) { /* sem armazenamento */ }
    if (!estado.id || !modelos.some(function (m) { return m.id === estado.id; })) estado.id = (modelos.some(function (m) { return m.id === ult; }) ? ult : modelos[0].id);
    var mod = modelos.filter(function (m) { return m.id === estado.id; })[0];
    var recentes = (P.S.receitas || []).slice().sort(function (a, b) { return String(b.emitida_em).localeCompare(String(a.emitida_em)) || String(b.numero_nota).localeCompare(String(a.numero_nota)); });
    var b = estado.busca.toLowerCase();
    var lista = recentes.filter(function (n) { return !b || [n.numero_nota, n.cliente, n.descricao].join(" ").toLowerCase().indexOf(b) >= 0; }).slice(0, 40);
    r.innerHTML = '<div class="cab-secao" style="margin-top:0"><h3 style="margin:0">✉️ Modelos de e-mail</h3><span><button id="me-novo">➕ Novo modelo</button> <button id="me-ed">✏️ Editar este</button></span></div>' +
      '<p class="mudo peq" style="margin-top:0">Escolha o modelo, marque as notas e o app monta o e-mail pronto: número da nota, pedido de compra, valores, total, dados bancários e assinatura. Depois é só copiar ou abrir no e-mail (anexe os PDFs).</p>' +
      '<label for="me-mod">Modelo</label><select id="me-mod">' + modelos.map(function (m) { return '<option value="' + esc(m.id) + '"' + (m.id === estado.id ? " selected" : "") + ">" + esc(m.nome) + "</option>"; }).join("") + "</select>" +
      '<div class="linha" style="gap:8px;flex-wrap:wrap"><label style="flex:1;min-width:200px">Para<input id="me-para" type="email" value="' + esc(estado.para === null ? mod.para || "" : estado.para) + '" placeholder="e-mail do cliente"></label>' +
      '<label style="flex:1;min-width:160px">Nome do cliente<input id="me-cli" value="' + esc(estado.cliente) + '"></label>' +
      '<label style="width:150px">Vencimento<input id="me-venc" value="' + esc(estado.venc) + '" placeholder="dd/mm/aaaa"></label></div>' +
      '<div class="cartao" style="margin:6px 0"><b class="peq">Notas neste e-mail</b> <input type="search" id="me-busca" placeholder="Buscar nota, cliente ou pedido" value="' + esc(estado.busca) + '" style="margin-left:6px">' +
      '<div style="max-height:190px;overflow:auto;margin-top:6px">' + (lista.length ? lista.map(function (n) {
        return '<label class="marca-linha" style="display:block"><input type="checkbox" data-me-n="' + esc(n.id) + '"' + (estado.sel[n.id] ? " checked" : "") + "> NFS-e " + esc(n.numero_nota || "s/nº") + " · " + esc(n.cliente || "") + " · " + din(n.valor_bruto || n.valor) + " · " + esc(dataBr(n.emitida_em).slice(0, 5)) + (n.recebido ? " · ✅ recebida" : "") + "</label>";
      }).join("") : '<span class="mudo peq">Nenhuma nota lançada.</span>') + "</div></div>" +
      '<label for="me-ass">Assunto</label><input id="me-ass"><label for="me-cor">Mensagem (pode ajustar antes de copiar)</label><textarea id="me-cor" rows="16" style="font-family:inherit"></textarea>' +
      '<div class="acoes"><button class="prim" id="me-cp">📋 Copiar mensagem</button><button id="me-cpa">📋 Copiar assunto</button><button id="me-cpp">📋 Copiar e-mail do destinatário</button><button id="me-abrir">✉️ Abrir no e-mail</button></div>';
    var notasSel = function () { return recentes.filter(function (n) { return estado.sel[n.id]; }).sort(function (x, y) { return (Number(x.numero_nota) || 0) - (Number(y.numero_nota) || 0) || String(x.emitida_em).localeCompare(String(y.emitida_em)); }); };
    var montar = function () {
      var c = { notas: notasSel(), cliente: estado.cliente || (notasSel()[0] && notasSel()[0].cliente) || "", venc: estado.venc };
      $("#me-ass", r).value = preencher(mod.assunto, c); $("#me-cor", r).value = preencher(mod.corpo, c);
    };
    montar();
    $("#me-mod", r).onchange = function () { estado.id = this.value; estado.para = null; try { localStorage.setItem(ULT, estado.id); } catch (e) { /* sem armazenamento */ } desenhar(r); };
    $("#me-para", r).oninput = function () { estado.para = this.value; };
    $("#me-cli", r).oninput = function () { estado.cliente = this.value; montar(); };
    $("#me-venc", r).oninput = function () { estado.venc = this.value; montar(); };
    $("#me-busca", r).onchange = function () { estado.busca = this.value; desenhar(r); };
    $$("[data-me-n]", r).forEach(function (x) { x.onchange = function () { estado.sel[x.dataset.meN] = x.checked; montar(); }; });
    $("#me-cp", r).onclick = function () { copiar($("#me-cor", r).value, "Mensagem copiada"); };
    $("#me-cpa", r).onclick = function () { copiar($("#me-ass", r).value, "Assunto copiado"); };
    $("#me-cpp", r).onclick = function () { var p = $("#me-para", r).value.trim(); if (!p) { A.avisar("Digite o e-mail do destinatário.", "erro"); return; } copiar(p, "E-mail copiado"); };
    $("#me-abrir", r).onclick = function () {
      var p = $("#me-para", r).value.trim();
      location.href = "mailto:" + encodeURIComponent(p).replace(/%40/g, "@") + "?subject=" + encodeURIComponent($("#me-ass", r).value) + "&body=" + encodeURIComponent($("#me-cor", r).value);
    };
    $("#me-novo", r).onclick = function () { editar(null, r); };
    $("#me-ed", r).onclick = function () { editar(mod, r); };
  }
  function editar(m, r) {
    var novo = !m; m = m || { id: "m-" + A.uuid(), nome: "", para: "", assunto: "", corpo: "" };
    var j = A.janela('<label>Nome do modelo<input id="mm-nome" value="' + esc(m.nome) + '" maxlength="80"></label>' +
      '<label>E-mail do destinatário (opcional, já vem preenchido)<input id="mm-para" type="email" value="' + esc(m.para || "") + '"></label>' +
      '<label>Assunto<input id="mm-ass" value="' + esc(m.assunto) + '"></label><label>Mensagem<textarea id="mm-cor" rows="14">' + esc(m.corpo) + "</textarea></label>" +
      '<p class="peq mudo">O app troca estes códigos pelos dados: <code>' + esc(VARS) + "</code> e, no assunto ou na mensagem, <code>{numeros}</code> (nº das notas), <code>{pedidos}</code> (pedidos de compra), <code>{prestador}</code> e <code>{tomador}</code>.</p>" +
      '<div class="acoes"><button class="prim" id="mm-ok">Salvar</button>' + (novo ? "" : '<button class="perigo" id="mm-del">Apagar</button>') + '<button id="mm-pad">↺ Restaurar modelos padrão</button></div>', { titulo: novo ? "Novo modelo de e-mail" : "Editar modelo", larga: true, semRascunho: true }), el = j.el;
    $("#mm-ok", el).onclick = function () {
      var nome = $("#mm-nome", el).value.trim(), cor = $("#mm-cor", el).value;
      if (!nome || !cor.trim()) { A.avisar("Informe o nome e a mensagem.", "erro"); return; }
      m.nome = nome; m.para = $("#mm-para", el).value.trim(); m.assunto = $("#mm-ass", el).value.trim(); m.corpo = cor;
      if (novo) modelos.push(m);
      estado.id = m.id; estado.para = null;
      gravar().then(function () { j.fechar(); desenhar(r); }).catch(P.falhou);
    };
    if (!novo) $("#mm-del", el).onclick = function () {
      if (modelos.length < 2) { A.avisar("Deixe ao menos um modelo.", "erro"); return; }
      if (!A.confirmar("Apagar o modelo “" + m.nome + "”?")) return;
      modelos = modelos.filter(function (x) { return x !== m; }); estado.id = "";
      gravar().then(function () { j.fechar(); desenhar(r); }).catch(P.falhou);
    };
    $("#mm-pad", el).onclick = function () {
      if (!A.confirmar("Voltar aos modelos padrão? Os seus modelos e edições serão apagados.")) return;
      modelos = JSON.parse(JSON.stringify(PADRAO)); estado.id = "";
      gravar().then(function () { j.fechar(); desenhar(r); }).catch(P.falhou);
    };
  }

  window.AGE_EMAILS = { ver: ver, preencher: preencher, padrao: PADRAO, usar: function (ctx, dados) { P = ctx; return null; } };
})();
