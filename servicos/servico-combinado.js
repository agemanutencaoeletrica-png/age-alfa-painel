// 📋 Serviço combinado: do combinado ao repasse. Sem SQL novo: app_config "servicos_combinados" = { itens: [...] }.
// FIRMA. Fluxo: (1) você cadastra o serviço combinado com o cliente (valor total, % de entrada, quem recebe que parte);
// (2) cada comprovante Pix do cliente (📥 Ler arquivo / aqui) vira um pagamento do serviço, com RECIBO em PDF e a mensagem de cobrança do saldo;
// (3) quando o saldo zera, o serviço é quitado e a parte de cada sócio/parceiro (em %) é lançada em 👔 Sócios (socio_servicos) e
// 🤝 Parceiros › Serviços fechados (parceiro_servicos + parceiro_pagamentos), com a mensagem pronta para cada um.
// Não paga Pix, não envia WhatsApp sozinho (você toca em enviar) e NÃO é nota fiscal: não entra em notas, resultado nem imposto.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "servicos_combinados", LOCAL = "age_servicos_combinados";
  var P = null, cfg = { itens: [] }, banco = null;

  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function din(n) { return A.dinheiro(r2(n)); }
  function hoje() { return A.isoLocal(new Date()); }
  function norm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
  function dig(t) { return String(t || "").replace(/\D/g, ""); }
  function mesmoNome(a, b) {
    var ws = function (t) { return norm(t).split(" ").filter(function (w) { return w.length > 2; }); };
    var x = ws(a), y = ws(b); if (!x.length || !y.length) return false;
    return x.filter(function (w) { return y.indexOf(w) >= 0; }).length >= Math.min(2, x.length, y.length);
  }
  function carregar(ctx) {
    if (ctx) P = ctx;
    var cp = function () { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null") || cfg; } catch (e) { /* sem cópia */ } };
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0];
      if (c && c.valor && Array.isArray(c.valor.itens)) cfg = c.valor; else cp();
    }).catch(cp).then(function () { cfg.itens = cfg.itens || []; });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ }
    return Promise.resolve(P.sb.from("app_config").upsert({ chave: CH, valor: cfg, atualizado_em: new Date().toISOString() }, { onConflict: "chave" })).then(function (r) { if (r && r.error) throw r.error; });
  }
  function recebido(it) { return r2((it.pagamentos || []).reduce(function (t, x) { return t + Number(x.valor || 0); }, 0)); }
  function saldo(it) { return Math.max(0, r2(it.total - recebido(it))); }
  function achar(id) { return cfg.itens.filter(function (x) { return x.id === id; })[0]; }
  function compUsado(id, exceto) {
    if (!id) return null;
    for (var i = 0; i < cfg.itens.length; i++) { var p = (cfg.itens[i].pagamentos || []).filter(function (x) { return x.comp_id === id && x.id !== exceto; })[0]; if (p) return { it: cfg.itens[i], p: p }; }
    return null;
  }

  // ---------- pessoas que recebem parte ----------
  function pessoas() {
    var so = ((P.S.socios) || []).filter(function (x) { return x.ativo !== false; }).map(function (x) { return { k: "s", id: x.id, nome: x.nome, pct: Number(x.percentual) || 0, fone: x.whatsapp || x.telefone || "" }; });
    var pa = ((P.S.parceiros) || []).filter(function (x) { return x.ativo !== false; }).map(function (x) { return { k: "p", id: x.id, nome: x.nome, pct: 0, fone: x.whatsapp || x.telefone || "" }; });
    return so.concat(pa);
  }
  function pessoaDe(pt) { return pessoas().filter(function (x) { return x.k === pt.k && x.id === pt.id; })[0] || { k: pt.k, id: pt.id, nome: pt.nome, fone: "" }; }
  function r4(n) { return Math.round((Number(n) || 0) * 10000) / 10000; }
  function pctTxt(n) { return String(r4(n)).replace(".", ","); }
  function descParte(pt) { return pt && pt.desc && Number(pt.desc.v) > 0 ? r2(Number(pt.desc.v)) : 0; }
  function parteBase(it, pt) { return Number(pt.fixo) > 0 ? r2(Number(pt.fixo)) : r2(it.total * (Number(pt.pct) || 0) / 100); }
  function parteValor(it, pt) { return Math.max(0, r2(parteBase(it, pt) - descParte(pt))); }
  // "50%" ou "valor fixo de R$ 1.500,00"
  function rotParte(pt) { return Number(pt.fixo) > 0 ? "valor fixo de " + din(pt.fixo) : pctTxt(pt.pct) + "%"; }
  var CLAUSULA = "Clausula: se o parceiro errar no orcamento (servico ou material nao previsto), ele arca com o prejuizo, que e descontado da sua parte, conforme combinado.";

  // ---------- formulário do serviço combinado ----------
  // rascunho do formulário NOVO: guarda sozinho o que foi digitado (neste aparelho) e volta na próxima abertura
  var RASC = "age_combinado_rascunho";
  function lerRasc() { try { var r = JSON.parse(localStorage.getItem(RASC) || "null"); return r && typeof r === "object" ? r : null; } catch (e) { return null; } }
  function gravarRasc(r) { try { if (r) localStorage.setItem(RASC, JSON.stringify(r)); else localStorage.removeItem(RASC); } catch (e) { /* sem armazenamento */ } }
  function ultimoDoCliente(nome) { var n = norm(nome); if (!n) return null; return cfg.itens.concat((cfg.apagados || []).map(function (z) { return z.item; })).filter(function (x) { return x && norm(x.cliente) === n; }).sort(function (a, b) { return String(b.criado_em || "").localeCompare(String(a.criado_em || "")); })[0] || null; }

  function form(it0, depois) {
    var rasc = it0 ? null : lerRasc(), doRasc = !!(rasc && (rasc.cliente || rasc.servico || rasc.total || rasc.obs || (rasc.partes || []).length));
    var d = Object.assign({ pct_entrada: 50, partes: [] }, it0 || {}), partes = (d.partes || []).map(function (x) { return Object.assign({}, x); });
    if (doRasc) { d = Object.assign(d, { cliente: rasc.cliente || "", servico: rasc.servico || "", total: A.lerNumero(rasc.total) || 0, pct_entrada: A.lerNumero(rasc.pct) || 50, obs: rasc.obs || "" }); partes = (rasc.partes || []).map(function (x) { return Object.assign({}, x); }); }
    var clientes = [], servicosAnt = [];
    cfg.itens.concat((cfg.apagados || []).map(function (z) { return z.item; })).forEach(function (x) { if (x && x.cliente && clientes.indexOf(x.cliente) < 0) clientes.push(x.cliente); if (x.servico && servicosAnt.indexOf(x.servico) < 0) servicosAnt.push(x.servico); });
    var ps = pessoas();
    var j = A.janela(
      '<p class="mudo peq" style="margin-top:0">O que foi combinado com o cliente. Cada pagamento que ele fizer entra aqui, gera o recibo e, quando quitar, a parte de cada pessoa abaixo é lançada. <b>Não é nota fiscal.</b></p>' +
      '<label for="cb-cli">Cliente *</label><input id="cb-cli" maxlength="160" list="cb-clis" autocomplete="off" value="' + esc(d.cliente || "") + '"><datalist id="cb-clis">' + clientes.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + "</datalist>" +
      '<label for="cb-srv">Serviço combinado * (ex.: pintura, lavagem…)</label><textarea id="cb-srv" rows="2" maxlength="600">' + esc(d.servico || "") + "</textarea>" +
      '<div class="duas"><div><label for="cb-tot">Valor total (R$) *</label><input id="cb-tot" inputmode="decimal" value="' + (d.total ? String(d.total).replace(".", ",") : "") + '"></div>' +
      '<div><label for="cb-pct">Entrada combinada (%) — 0 = sem entrada</label><input id="cb-pct" inputmode="decimal" value="' + esc(pctTxt(d.pct_entrada == null ? 50 : d.pct_entrada)) + '"></div></div>' +
      '<label for="cb-entv">…ou a entrada em R$ (o app calcula o %)</label><input id="cb-entv" inputmode="decimal" placeholder="ex.: 500,00">' +
      '<div id="cb-ent" class="peq mudo" style="margin:4px 0"></div>' +
      "<b>Quem recebe parte quando o cliente quitar</b> <span class=\"peq mudo\">(sócio: % · parceiro: % ou valor fixo em R$)</span>" +
      '<div id="cb-partes"></div><div class="linha" style="justify-content:space-between"><button type="button" class="peq" id="cb-mais">➕ Sócio ou parceiro</button><span id="cb-soma" class="peq"></span></div>' +
      '<label for="cb-obs">Observação</label><input id="cb-obs" maxlength="300" value="' + esc(d.obs || "") + '">' +
      (it0 ? "" : '<p id="cb-rasc" class="peq mudo" style="margin:6px 0">' + (doRasc ? "📝 Voltei com o que você tinha digitado. " : "📝 O que você digita fica guardado até salvar. ") + '<a href="#" id="cb-limpa">🧹 Começar do zero</a></p>') +
      '<div class="acoes"><button class="prim" id="cb-ok">💾 Salvar</button><button id="cb-x">Cancelar</button></div>', { titulo: it0 ? "✏️ Serviço combinado" : "📋 Novo serviço combinado", larga: true, fixa: true });
    var el = j.el;
    function opcoes(sel) {
      var so = ps.filter(function (x) { return x.k === "s"; }), pa = ps.filter(function (x) { return x.k === "p"; });
      var o = function (x) { return '<option value="' + x.k + ":" + esc(x.id) + '"' + (sel === x.k + ":" + x.id ? " selected" : "") + ">" + esc(x.nome) + "</option>"; };
      return '<option value="">— escolher —</option>' + (so.length ? '<optgroup label="👔 Sócios">' + so.map(o).join("") + "</optgroup>" : "") + (pa.length ? '<optgroup label="🤝 Parceiros">' + pa.map(o).join("") + "</optgroup>" : "");
    }
    function desenharPartes() {
      $("#cb-partes", el).innerHTML = partes.map(function (x, i) {
        return '<div class="linha" style="gap:6px;margin:6px 0" data-pt="' + i + '"><select class="pt-sel" style="flex:1 1 55%">' + opcoes(x.k ? x.k + ":" + x.id : "") + '</select><input class="pt-pct" inputmode="decimal" style="width:84px" placeholder="%" value="' + esc(x.pct && !x.fixo ? pctTxt(x.pct) : (x.fixo ? pctTxt(x.pct) : "")) + '"><input class="pt-fixo" inputmode="decimal" style="width:110px" placeholder="ou R$ fixo" value="' + esc(x.fixo ? String(x.fixo).replace(".", ",") : "") + '"><button type="button" class="peq pt-del" title="Tirar">✕</button></div>' +
          (x.k === "p" ? '<div class="linha" style="gap:6px;margin:0 0 8px 12px" data-pd="' + i + '"><span class="peq mudo" style="flex:0 0 auto">⚖️ Descontar do parceiro (erro dele no orçamento):</span><input class="pd-v" inputmode="decimal" style="width:100px" placeholder="R$" value="' + esc(x.desc && x.desc.v ? String(x.desc.v).replace(".", ",") : "") + '"><input class="pd-m" maxlength="160" style="flex:1 1 40%" placeholder="motivo (ex.: cabo que ficou fora do orçamento)" value="' + esc(x.desc && x.desc.motivo ? x.desc.motivo : "") + '"></div>' : "");
      }).join("") || '<p class="peq mudo">Ninguém por enquanto (todo o valor fica com a AGE).</p>';
      $$("[data-pt]", el).forEach(function (row) {
        var i = Number(row.dataset.pt);
        $(".pt-sel", row).onchange = function () { var v = this.value.split(":"), p = ps.filter(function (z) { return z.k === v[0] && z.id === v[1]; })[0]; if (p) { partes[i].k = p.k; partes[i].id = p.id; partes[i].nome = p.nome; if (!partes[i].pct && p.k === "s" && p.pct) { partes[i].pct = p.pct; $(".pt-pct", row).value = String(p.pct).replace(".", ","); } } desenharPartes(); };
        $(".pt-pct", row).oninput = function () { partes[i].pct = A.lerNumero(this.value) || 0; delete partes[i].fixo; $(".pt-fixo", row).value = ""; soma(); };
        $(".pt-fixo", row).oninput = function () {
          var f = A.lerNumero(this.value) || 0, t = A.lerNumero($("#cb-tot", el).value) || 0;
          if (f > 0) { partes[i].fixo = f; partes[i].pct = t > 0 ? r4(f / t * 100) : 0; $(".pt-pct", row).value = t > 0 ? pctTxt(partes[i].pct) : ""; } else { delete partes[i].fixo; }
          soma();
        };
        $(".pt-del", row).onclick = function () { partes.splice(i, 1); desenharPartes(); soma(); };
      });
      $$("[data-pd]", el).forEach(function (row) {
        var i = Number(row.dataset.pd);
        function lerDesc() { var v = A.lerNumero($(".pd-v", row).value) || 0, m = $(".pd-m", row).value.trim(); if (v > 0) partes[i].desc = { v: v, motivo: m }; else delete partes[i].desc; guardarRasc(); }
        $(".pd-v", row).oninput = lerDesc; $(".pd-m", row).oninput = lerDesc;
      });
      soma();
    }
    function soma() {
      var t = r2(partes.reduce(function (s, x) { return s + (Number(x.pct) || 0); }, 0)), v = A.lerNumero($("#cb-tot", el).value) || 0;
      $("#cb-soma", el).innerHTML = "Soma: <b>" + String(t).replace(".", ",") + "%</b>" + (v > 0 ? " · fica com a AGE: <b>" + din(v * Math.max(0, 100 - t) / 100) + "</b>" : "") + (t > 100 ? ' <span style="color:var(--critico)">passa de 100%</span>' : "");
      var pc = A.lerNumero($("#cb-pct", el).value) || 0;
      guardarRasc();
      $("#cb-ent", el).textContent = v > 0 && pc > 0 ? "Entrada de " + din(v * pc / 100) + " · saldo de " + din(v - r2(v * pc / 100)) : "";
    }
    function sincEntrada(deValor) {
      var t = A.lerNumero($("#cb-tot", el).value) || 0, ev = $("#cb-entv", el);
      if (deValor) { var v = A.lerNumero(ev.value) || 0; if (t > 0 && v >= 0) $("#cb-pct", el).value = pctTxt(v / t * 100); }
      else { var pc0 = A.lerNumero($("#cb-pct", el).value) || 0; ev.value = t > 0 && pc0 > 0 ? String(r2(t * pc0 / 100)).replace(".", ",") : ""; }
    }
    $("#cb-tot", el).oninput = function () {
      var t = A.lerNumero(this.value) || 0;
      partes.forEach(function (x) { if (Number(x.fixo) > 0) x.pct = t > 0 ? r4(x.fixo / t * 100) : 0; });
      $$("[data-pt]", el).forEach(function (row) { var x = partes[Number(row.dataset.pt)]; if (x && Number(x.fixo) > 0) $(".pt-pct", row).value = pctTxt(x.pct); });
      sincEntrada(false); soma();
    };
    $("#cb-pct", el).oninput = function () { sincEntrada(false); soma(); };
    $("#cb-entv", el).oninput = function () { sincEntrada(true); soma(); };
    sincEntrada(false);
    function guardarRasc() {
      if (it0) return;
      gravarRasc({ cliente: $("#cb-cli", el).value, servico: $("#cb-srv", el).value, total: $("#cb-tot", el).value, pct: $("#cb-pct", el).value, obs: $("#cb-obs", el).value, partes: partes.filter(function (x) { return x.k && x.id; }) });
    }
    if (!it0) {
      ["#cb-cli", "#cb-srv", "#cb-tot", "#cb-pct", "#cb-obs"].forEach(function (s) { $(s, el).addEventListener("input", guardarRasc); });
      el.addEventListener("change", guardarRasc);
      // cliente já conhecido: repete a entrada, o serviço e quem recebe parte do último serviço dele (só se ainda estiver em branco)
      $("#cb-cli", el).addEventListener("change", function () {
        var u = ultimoDoCliente(this.value); if (!u) return;
        var srv = $("#cb-srv", el), semPartes = !partes.length, usou = [];
        if (!srv.value.trim() && u.servico) { srv.value = u.servico; usou.push("serviço"); }
        if (semPartes && (u.partes || []).length) { partes = u.partes.map(function (x) { return Object.assign({}, x); }); desenharPartes(); usou.push("quem recebe parte"); }
        if (u.pct_entrada && A.lerNumero($("#cb-pct", el).value) === 50 && Number(u.pct_entrada) !== 50) { $("#cb-pct", el).value = String(u.pct_entrada).replace(".", ","); usou.push("entrada"); }
        if (usou.length) { A.avisar("Repeti do último serviço de " + u.cliente + ": " + usou.join(", ") + ". Confira e mude o que precisar.", "ok"); soma(); guardarRasc(); }
      });
      $("#cb-limpa", el).onclick = function (ev) { ev.preventDefault(); gravarRasc(null); j.fechar(); form(null, depois); };
    }
    $("#cb-mais", el).onclick = function () { if (!ps.length) { A.avisar("Cadastre antes o sócio (👔 Sócios) ou o parceiro (🤝 Parceiros).", "erro"); return; } partes.push({ k: "", id: "", nome: "", pct: 0 }); desenharPartes(); };
    desenharPartes();
    $("#cb-x", el).onclick = function () { j.fechar(); };
    $("#cb-ok", el).onclick = function () {
      var b = this, cli = $("#cb-cli", el).value.trim(), srv = $("#cb-srv", el).value.trim(), tot = A.lerNumero($("#cb-tot", el).value), pc = $("#cb-pct", el).value.trim() === "" ? 50 : A.lerNumero($("#cb-pct", el).value);
      if (!cli) { A.avisar("Informe o cliente.", "erro"); return; }
      if (!srv) { A.avisar("Escreva o serviço combinado.", "erro"); return; }
      if (!(tot > 0)) { A.avisar("Informe o valor total.", "erro"); return; }
      pc = r4(pc);
      if (pc < 0 || pc > 100) { A.avisar("A entrada deve ficar entre 0% (sem entrada) e 100%.", "erro"); return; }
      var pts = partes.filter(function (x) { return x.k && x.id; });
      if (partes.length !== pts.length) { A.avisar("Escolha a pessoa de cada linha ou tire a linha.", "erro"); return; }
      var ids = pts.map(function (x) { return x.k + x.id; });
      if (ids.some(function (x, i) { return ids.indexOf(x) !== i; })) { A.avisar("A mesma pessoa está duas vezes.", "erro"); return; }
      if (pts.some(function (x) { return !(Number(x.pct) > 0) && !(Number(x.fixo) > 0); })) { A.avisar("Informe o % (ou o valor fixo em R$) de cada pessoa.", "erro"); return; }
      if (pts.some(function (x) { return x.desc && Number(x.desc.v) > 0 && !String(x.desc.motivo || "").trim(); })) { A.avisar("Escreva o motivo do desconto do parceiro.", "erro"); return; }
      if (pts.some(function (x) { return x.desc && Number(x.desc.v) > 0 && Number(x.desc.v) > (Number(x.fixo) > 0 ? Number(x.fixo) : tot * Number(x.pct) / 100) + 0.005; })) { A.avisar("O desconto não pode passar da parte do parceiro.", "erro"); return; }
      if (r2(pts.reduce(function (s, x) { return s + (Number(x.fixo) > 0 ? Number(x.fixo) / tot * 100 : Number(x.pct)); }, 0)) > 100.0001) { A.avisar("A soma dos percentuais passa de 100%.", "erro"); return; }
      var rep = cfg.itens.filter(function (x) { return (!it0 || x.id !== it0.id) && !x.quitado_em && norm(x.cliente) === norm(cli) && norm(x.servico) === norm(srv) && Math.abs(x.total - tot) < 0.01; })[0];
      if (rep) { A.avisar("Este serviço combinado já está cadastrado (" + rep.cliente + ", " + din(rep.total) + ").", "erro"); return; }
      var n = Object.assign({ pagamentos: [], gerados: {} }, it0 || {}, { id: (it0 && it0.id) || A.uuid(), cliente: cli, servico: srv, total: tot, pct_entrada: pc, partes: pts.map(function (x) { var q = { k: x.k, id: x.id, nome: x.nome, pct: Number(x.fixo) > 0 ? r4(Number(x.fixo) / tot * 100) : Number(x.pct) }; if (Number(x.fixo) > 0) q.fixo = r2(Number(x.fixo)); if (x.k === "p" && x.desc && Number(x.desc.v) > 0) q.desc = { v: r2(Number(x.desc.v)), motivo: String(x.desc.motivo || "").slice(0, 160) }; return q; }), obs: $("#cb-obs", el).value.trim(), criado_em: (it0 && it0.criado_em) || new Date().toISOString() });
      registrarDivisao(P, n, it0 ? divTxt(it0) : "", it0 ? "alterada na edição" : "definida ao criar");
      var ant = cfg.itens.slice(); A.ocupado(b, true, "Salvando...");
      cfg.itens = it0 ? cfg.itens.map(function (x) { return x.id === n.id ? n : x; }) : [n].concat(cfg.itens);
      gravar().then(function () { if (!it0) gravarRasc(null); j.fechar(); A.avisar("📋 Serviço combinado salvo.", "ok"); if (depois) depois(n); }).catch(function (e) { cfg.itens = ant; A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
  }

  // divisão auditável: guarda no próprio serviço (só acrescenta) e no histórico geral (com e-mail)
  function divTxt(n) { var t = r2((n.partes || []).reduce(function (a, x) { return a + (Number(x.pct) || 0); }, 0)); return "AGE " + String(r2(100 - t)).replace(".", ",") + "% (" + din(n.total * (100 - t) / 100) + ")" + (n.partes || []).map(function (x) { return " · " + x.nome + " " + String(x.pct).replace(".", ",") + "% (" + din(n.total * x.pct / 100) + ")"; }).join(""); }
  function registrarDivisao(P, n, antes, motivo) {
    var dep = divTxt(n); if (antes === dep) return;
    n.divisao_hist = (n.divisao_hist || []).concat([{ em: new Date().toISOString(), motivo: motivo, antes: antes || "", depois: dep, total: n.total }]);
    if (window.AGE_DEMO && window.AGE_DEMO.auditar) try { window.AGE_DEMO.auditar(P, { acao: "divisão do serviço combinado: " + motivo, tipo: "parc", id: n.id, nome: n.cliente, servico: n.servico, antes: antes || "", depois: dep }); } catch (e) { /* auditoria opcional */ }
  }

  // ---------- orçamento da AGE (PDF/foto) → serviço combinado ----------
  function lerOrcamentoTexto(t) {
    t = String(t || ""); var o = (window.AGE_ORCARQ && window.AGE_ORCARQ.lerTexto) ? window.AGE_ORCARQ.lerTexto(t) : { cliente: "", cnpj: "", data: "", valor: 0, descricao: "" };
    var m = t.match(/(?:OBJETO|Objeto|objeto)\s+(?:DO|Do|do)\s+(?:OR[ÇC]AMENTO|Or[çc]amento|or[çc]amento)\s*\n+([\s\S]*?)(?=\n[ \t]*(?:\d{1,2}\.\s|[A-ZÁÂÃÀÉÊÍÓÔÕÚÇ][A-ZÁÂÃÀÉÊÍÓÔÕÚÇ0-9 \/\-]{7,}[ \t]*(?:\n|$))|$)/), srv = m ? m[1].replace(/\s+/g, " ").trim() : (o.descricao || "");
    var cnpj = o.cnpj ? (window.AGE_ORCARQ.fmtCnpj ? window.AGE_ORCARQ.fmtCnpj(o.cnpj) : o.cnpj) : "";
    var mh = t.match(/(?:^|\n)[ \t]*CLIENTE[ \t]+DATA[^\n]*\n+[ \t]*([^\n]+)/i), cli = o.cliente || "";
    if (mh) { var nm = mh[1].replace(/\s*\d{1,2}\/\d{2}\/\d{4}\s*$/, "").replace(/\s{2,}.*$/, "").trim(); if (nm) cli = nm.slice(0, 120); }
    return { cliente: cli, servico: srv.slice(0, 1500), total: o.valor || 0, data: o.data || "", cnpj: cnpj, reconhecido: !!(window.AGE_ORCARQ && window.AGE_ORCARQ.reconhece && window.AGE_ORCARQ.reconhece(t)) };
  }
  function repetido(d, exceto) {
    return cfg.itens.filter(function (x) {
      if (x === exceto) return false;
      var mesmoCli = norm(x.cliente) === norm(d.cliente), mesmoVal = Math.abs(Number(x.total) - Number(d.total)) < 0.01;
      return (mesmoCli && mesmoVal && norm(x.servico).slice(0, 40) === norm(d.servico).slice(0, 40)) ||
        (d.arq && x.orc_arq === d.arq) ||                                                          // o mesmo arquivo (nome + tamanho) já virou serviço
        (mesmoCli && mesmoVal && d.data && x.orc_data === d.data);                                  // mesmo cliente, valor e data de orçamento
    })[0];
  }
  function porOrcamentos(files) {
    files = Array.prototype.slice.call(files || []); if (!files.length) return;
    if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) { A.avisar("Leitor de arquivos indisponível.", "erro"); return; }
    var linhas = [], j = A.janela('<p class="mudo peq" style="margin-top:0"><b>Confira antes de salvar.</b> O app leu o orçamento; o arquivo não é guardado, só os dados. Quem recebe parte (sócio/parceiro) você escolhe depois em ✏️ Editar.</p><div id="oc-st" class="peq mudo">Lendo ' + files.length + " arquivo(s)…</div><div id=\"oc-lista\"></div>" +
      '<div class="acoes"><button class="prim" id="oc-ok">💾 Criar serviço(s) combinado(s)</button><button id="oc-x">Cancelar</button></div>', { titulo: "📄 Orçamento → serviço combinado", larga: true, fixa: true });
    var el = j.el;
    $("#oc-x", el).onclick = function () { j.fechar(); };
    function status(l) {
      if (linhas.some(function (o) { return o !== l && linhas.indexOf(o) < linhas.indexOf(l) && o.f.name === l.f.name && o.f.size === l.f.size; })) return { t: "⛔ Arquivo repetido nesta seleção (já está acima)", bom: false, rep: true };
      if (!l.ok) return { t: "⚠️ Não consegui ler este arquivo. Preencha à mão ou use ➕ Novo serviço combinado.", bom: false };
      if (repetido(l.d)) return { t: "⛔ Já cadastrado (mesmo cliente, serviço e valor)", bom: false, rep: true };
      if (linhas.some(function (o) { return o !== l && o.marcado && linhas.indexOf(o) < linhas.indexOf(l) && repetido(l.d, { cliente: o.d.cliente, total: o.d.total, servico: o.d.servico }) && norm(o.d.cliente) === norm(l.d.cliente) && Math.abs(o.d.total - l.d.total) < 0.01 && norm(o.d.servico).slice(0, 40) === norm(l.d.servico).slice(0, 40); })) return { t: "⛔ Repetido neste envio", bom: false, rep: true };
      if (!l.d.reconhecido) return { t: "⚠️ Não parece um orçamento da AGE — confira tudo.", bom: false };
      return { t: "✔ Lido do orçamento" + (l.d.data ? " de " + A.dataSimples(l.d.data) : "") + (l.d.cnpj ? " · CNPJ " + l.d.cnpj : ""), bom: true };
    }
    function opcoesPessoa(sel) {
      var ps = pessoas(), so = ps.filter(function (x) { return x.k === "s"; }), pa = ps.filter(function (x) { return x.k === "p"; });
      var o = function (x) { return '<option value="' + x.k + ":" + esc(x.id) + '"' + (sel === x.k + ":" + x.id ? " selected" : "") + ">" + esc(x.nome) + "</option>"; };
      return '<option value="">— ninguém —</option>' + (so.length ? '<optgroup label="👔 Sócios">' + so.map(o).join("") + "</optgroup>" : "") + (pa.length ? '<optgroup label="🤝 Parceiros">' + pa.map(o).join("") + "</optgroup>" : "");
    }
    function desenhar() {
      $("#oc-lista", el).innerHTML = linhas.map(function (l, i) {
        var st = status(l);
        return '<div class="cartao" style="margin:8px 0"><label class="linha" style="gap:6px"><input type="checkbox" data-oc-m="' + i + '"' + (l.marcado && !st.rep ? " checked" : "") + (st.rep ? " disabled" : "") + '> <b>' + esc(l.f.name || "arquivo") + "</b></label>" +
          '<div class="peq ' + (st.bom ? "" : "mudo") + '" style="margin:4px 0;' + (st.bom ? "" : "color:var(--critico)") + '">' + esc(st.t) + "</div>" +
          '<label>Cliente *</label><input data-oc-c="' + i + '" maxlength="160" value="' + esc(l.d.cliente) + '">' +
          '<label>Serviço combinado *</label><textarea data-oc-s="' + i + '" rows="2" maxlength="600">' + esc(l.d.servico) + "</textarea>" +
          '<div class="duas"><div><label>Valor total (R$) *</label><input data-oc-v="' + i + '" inputmode="decimal" value="' + (l.d.total ? String(l.d.total).replace(".", ",") : "") + '"></div><div><label>Entrada (%) — 0 = sem entrada</label><input data-oc-p="' + i + '" inputmode="decimal" value="' + esc(String(l.d.pct).replace(".", ",")) + '"></div></div>' +
          '<label>Quem recebe parte (opcional)</label><div class="linha" style="gap:6px"><select data-oc-q="' + i + '" style="flex:1 1 55%">' + opcoesPessoa(l.d.pessoa || "") + '</select><input data-oc-r="' + i + '" inputmode="decimal" style="width:84px" placeholder="%" value="' + esc(l.d.pessoaPct ? String(l.d.pessoaPct).replace(".", ",") : "") + '"></div><div class="peq" data-oc-age="' + i + '" style="margin-top:4px"></div></div>';
      }).join("");
      function linhaAge(i) { var l = linhas[i], e = $('[data-oc-age="' + i + '"]', el); if (!e) return; var pc = Number(l.d.pessoaPct) || 0, tot = Number(l.d.total) || 0; e.innerHTML = l.d.pessoa && pc > 0 && pc <= 100 ? "🏢 <b>AGE fica com " + String(r2(100 - pc)).replace(".", ",") + "%" + (tot > 0 ? " (" + din(tot * (100 - pc) / 100) + ")" : "") + "</b> · parte do outro: " + String(pc).replace(".", ",") + "%" + (tot > 0 ? " (" + din(tot * pc / 100) + ")" : "") + " · fica registrado com data e e-mail." : l.d.pessoa ? "Informe o % de quem recebe parte." : "Sem sócio/parceiro: todo o valor fica com a AGE."; }
      linhas.forEach(function (l, i) { linhaAge(i); });
      var campo = { c: "cliente", s: "servico" };
      Object.keys(campo).forEach(function (k) { $$("[data-oc-" + k + "]", el).forEach(function (inp) { inp.onchange = function () { linhas[Number(inp.getAttribute("data-oc-" + k))].d[campo[k]] = inp.value; desenhar(); }; }); });
      $$("[data-oc-v]", el).forEach(function (inp) { inp.onchange = function () { linhas[Number(inp.getAttribute("data-oc-v"))].d.total = A.lerNumero(inp.value) || 0; desenhar(); }; });
      $$("[data-oc-p]", el).forEach(function (inp) { inp.onchange = function () { linhas[Number(inp.getAttribute("data-oc-p"))].d.pct = inp.value.trim() === "" ? 50 : A.lerNumero(inp.value); }; });
      $$("[data-oc-q]", el).forEach(function (sl) { sl.onchange = function () { var l = linhas[Number(sl.getAttribute("data-oc-q"))], v = sl.value.split(":"), p = pessoas().filter(function (z) { return z.k === v[0] && z.id === v[1]; })[0]; l.d.pessoa = sl.value; l.d.pessoaPct = sl.value ? (p && p.k === "s" && p.pct ? p.pct : (Number(l.d.pessoaPct) > 0 ? l.d.pessoaPct : 50)) : 0; desenhar(); }; });
      $$("[data-oc-r]", el).forEach(function (inp) { inp.oninput = function () { var k = Number(inp.getAttribute("data-oc-r")); linhas[k].d.pessoaPct = A.lerNumero(inp.value) || 0; linhaAge(k); }; });
      $$("[data-oc-m]", el).forEach(function (cb) { cb.onchange = function () { linhas[Number(cb.getAttribute("data-oc-m"))].marcado = cb.checked; }; });
    }
    carregar(P).then(function () {
      return files.reduce(function (pr, f) {
        return pr.then(function () {
          return window.AGE_PAG.lerArquivo(f).then(function (r) { var d = lerOrcamentoTexto(r.texto); d.pct = 50; d.arq = f.name + "|" + f.size; linhas.push({ f: f, d: d, ok: true, marcado: true, texto: r.texto }); },
            function () { linhas.push({ f: f, d: { cliente: "", servico: "", total: 0, pct: 50, reconhecido: false }, ok: false, marcado: false }); });
        });
      }, Promise.resolve());
    }).then(function () {
      if (linhas.length === 1 && !linhas[0].d.reconhecido && window.AGE_CARTAO && window.AGE_CARTAO.pareceCartao(linhas[0].texto)) {
        j.fechar(); A.avisar("Este arquivo parece um cartão de visita, não um orçamento. Cadastre o sócio ou parceiro em 👔 Sócios / 🤝 Parceiros.", "erro"); return;
      }
      $("#oc-st", el).textContent = "Confira os dados de cada orçamento antes de salvar."; linhas.forEach(function (l) { if (!status(l).bom && status(l).rep) l.marcado = false; }); desenhar(); });
    $("#oc-ok", el).onclick = function () {
      var b = this, sel = linhas.filter(function (l) { return l.marcado; });
      if (!sel.length) { A.avisar("Marque ao menos um orçamento.", "erro"); return; }
      var ruim = sel.filter(function (l) { var d = l.d; return status(l).rep || !String(d.cliente).trim() || !String(d.servico).trim() || !(Number(d.total) > 0) || !(Number(d.pct) >= 0 && Number(d.pct) <= 100); });
      if (ruim.length) { A.avisar("Corrija ou desmarque: " + ruim.map(function (l) { return l.f.name; }).join(", ") + " (falta cliente, serviço ou valor, ou é repetido).", "erro"); return; }
      sel.forEach(function (l) { if (l.d.pessoa && !(Number(l.d.pessoaPct) > 0)) l.d.pessoaPct = 50; });
      var semPct = sel.filter(function (l) { return l.d.pessoa && !(Number(l.d.pessoaPct) > 0 && Number(l.d.pessoaPct) <= 100); });
      if (semPct.length) { A.avisar("Informe o % de quem recebe parte (1 a 100) em: " + semPct.map(function (l) { return l.f.name; }).join(", ") + ".", "erro"); return; }
      var ant = cfg.itens.slice(), novos = sel.map(function (l) { var v = (l.d.pessoa || "").split(":"), pe = l.d.pessoa ? pessoas().filter(function (z) { return z.k === v[0] && z.id === v[1]; })[0] : null; return { id: A.uuid(), cliente: String(l.d.cliente).trim(), servico: String(l.d.servico).trim(), total: Number(l.d.total), pct_entrada: Number(l.d.pct), partes: pe ? [{ k: pe.k, id: pe.id, nome: pe.nome, pct: Number(l.d.pessoaPct) }] : [], pagamentos: [], gerados: {}, obs: l.d.data ? "Orçamento de " + A.dataSimples(l.d.data) : "", orc_arq: l.d.arq || "", orc_data: l.d.data || "", criado_em: new Date().toISOString() }; });
      novos.forEach(function (n) { registrarDivisao(P, n, "", "definida ao criar (orçamento)"); });
      A.ocupado(b, true, "Salvando...");
      cfg.itens = novos.concat(cfg.itens);
      gravar().then(function () { j.fechar(); A.avisar("📋 " + novos.length + " serviço(s) combinado(s) criado(s). Agora escolha quem recebe parte em ✏️ Editar.", "ok"); desenharAtual(); }).catch(function (e) { cfg.itens = ant; A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
  }

  // ---------- comprovante do cliente → pagamento ----------
  // comprovante em que quem PAGOU é a própria AGE (transferência de saída, ex.: repasse a parceiro): não é pagamento de cliente
  function pagouAGE(texto, pagador) {
    var t = String(texto || ""), pg = String(pagador || "");
    if (/(^|\b)AGE\s+(SOLU|ELETR|MANUT)/i.test(pg) || /AGE SOLU[CÇ][OÕ]ES/i.test(pg)) return true;
    return /pagador[\s\S]{0,220}?17\.?134\.?491\s*\/?\s*0001[-\s]?66/i.test(t) && /recebedor|favorecido|benefici[aá]rio/i.test(t);
  }
  function lerComprovante(f) {
    return window.AGE_PAG.lerArquivo(f).then(function (r) {
      var px = window.AGE_PAG.lerPix(r.texto || "");
      if (pagouAGE(r.texto, px.pagador)) { var er0 = new Error("Este comprovante é de um pagamento feito pela AGE (saída), não de um cliente. Para pagar sócio ou parceiro, use 📄 Relatório do repasse."); er0.recusa = true; throw er0; }
      return { valor: px.valor || 0, data: px.data || "", id: px.id ? String(px.id).replace(/\s/g, "").toUpperCase() : "", pagador: px.pagador || "", texto: r.texto || "" };
    });
  }
  // irmãos = outros serviços em aberto do mesmo cliente (podem receber parte do mesmo comprovante)
  function irmaos(x) { return cfg.itens.filter(function (y) { return y.id !== x.id && !y.quitado_em && (norm(y.cliente) === norm(x.cliente) || mesmoNome(y.cliente, x.cliente)); }); }
  // divisão sugerida do valor entre os serviços: pelas entradas combinadas (se somam o valor); senão proporcional ao saldo
  function dividir(its, v) {
    var ent = its.map(function (x) { return (x.pagamentos || []).length ? saldo(x) : r2(x.total * x.pct_entrada / 100); });
    var soma = r2(ent.reduce(function (t, n) { return t + n; }, 0));
    if (Math.abs(soma - v) < 0.01) return ent;
    var base = its.map(saldo), tb = base.reduce(function (t, n) { return t + n; }, 0) || 1, out = [], acum = 0;
    its.forEach(function (x, i) { var n = i === its.length - 1 ? r2(v - acum) : r2(v * base[i] / tb); acum = r2(acum + n); out.push(n); });
    return out;
  }
  // janela de conferência do pagamento (valor, data, ID); aoOutro = "não é deste serviço"
  function janelaPagamento(it, lido, aoOutro) {
    lido = lido || {};
    var abertos = cfg.itens.filter(function (x) { return !x.quitado_em; });
    var j = A.janela(
      '<p class="mudo peq" style="margin-top:0"><b>Confira antes de salvar.</b> O arquivo não é guardado, só os dados.</p>' +
      '<label for="pg-it">Serviço combinado</label><select id="pg-it">' + abertos.map(function (x) { return '<option value="' + x.id + '"' + (it && x.id === it.id ? " selected" : "") + ">" + esc(x.cliente) + " · " + esc(String(x.servico).slice(0, 40)) + " · saldo " + din(saldo(x)) + "</option>"; }).join("") + "</select>" +
      (lido._pos ? '<p class="peq"><b>📄 Comprovante ' + esc(lido._pos) + "</b></p>" : "") + (lido.pagador ? '<p class="peq mudo">Pix de <b>' + esc(lido.pagador) + "</b></p>" : "") +
      '<div class="duas"><div><label for="pg-val">Valor recebido (R$) *</label><input id="pg-val" inputmode="decimal" value="' + (lido.valor ? String(lido.valor).replace(".", ",") : "") + '"></div>' +
      '<div><label for="pg-data">Data *</label><input type="date" id="pg-data" value="' + esc(lido.data || hoje()) + '"></div></div>' +
      '<div id="pg-grupo"></div>' +
      '<div id="pg-info" class="aviso" style="margin:6px 0"></div>' + (lido.id ? '<p class="peq mudo">ID da transação: ' + esc(lido.id) + "</p>" : "") +
      '<div class="acoes"><button class="prim" id="pg-ok">✔ Registrar pagamento</button>' + (aoOutro ? '<button id="pg-outro">Não é deste serviço</button>' : "") + '<button id="pg-x">Cancelar</button></div>', { titulo: "💰 Pagamento do cliente", larga: true, fixa: true, aoFechar: function () { if (lido._depois) { var d = lido._depois; lido._depois = null; setTimeout(d, 50); } } });
    var el = j.el, marcados = {}, valores = {}, tocou = false, ultimo = "";
    function atual() { return achar($("#pg-it", el).value); }
    // serviços que recebem o comprovante: o escolhido + os irmãos marcados
    function grupo() { var x = atual(); if (!x) return []; return [x].concat(irmaos(x).filter(function (y) { return marcados[y.id] !== false; })); }
    function desenharGrupo() {
      var x = atual(), ir = x ? irmaos(x) : [], box = $("#pg-grupo", el);
      if (!ir.length) { box.innerHTML = ""; return; }
      var its = grupo(), v = A.lerNumero($("#pg-val", el).value) || 0;
      if (!tocou && v > 0) { var d = dividir(its, v); its.forEach(function (y, i) { valores[y.id] = d[i]; }); }
      box.innerHTML = '<div class="aviso" style="margin:6px 0"><b>🔗 Juntar com os outros serviços de ' + esc(x.cliente) + '</b><div class="peq mudo">Um comprovante só, dividido entre os serviços marcados, com <b>um recibo só</b>. Ajuste o valor de cada um se precisar; a soma tem que fechar com o valor recebido.</div>' +
        '<div class="peq" style="margin-top:4px">✔ <b>' + esc(String(x.servico).slice(0, 60)) + '</b> (saldo ' + din(saldo(x)) + ') <input class="pg-v" data-pg-v="' + x.id + '" inputmode="decimal" style="width:110px" value="' + (valores[x.id] ? String(valores[x.id]).replace(".", ",") : "") + '"></div>' +
        ir.map(function (y) { var on = marcados[y.id] !== false; return '<div class="peq" style="margin-top:4px"><label><input type="checkbox" data-pg-m="' + y.id + '"' + (on ? " checked" : "") + "> <b>" + esc(String(y.servico).slice(0, 60)) + "</b> (saldo " + din(saldo(y)) + ")</label> " + (on ? '<input class="pg-v" data-pg-v="' + y.id + '" inputmode="decimal" style="width:110px" value="' + (valores[y.id] ? String(valores[y.id]).replace(".", ",") : "") + '">' : "") + "</div>"; }).join("") +
        '<div class="peq" id="pg-soma" style="margin-top:4px"></div></div>';
      $$("[data-pg-m]", box).forEach(function (cb) { cb.onchange = function () { marcados[cb.dataset.pgM] = cb.checked; tocou = false; desenharGrupo(); info(); }; });
      $$("[data-pg-v]", box).forEach(function (inp) { inp.oninput = function () { valores[inp.dataset.pgV] = A.lerNumero(inp.value) || 0; tocou = true; somaGrupo(); }; });
      somaGrupo();
    }
    function somaGrupo() {
      var its = grupo(), s = $("#pg-soma", el); if (!s || its.length < 2) { if (s) s.textContent = ""; return; }
      var v = A.lerNumero($("#pg-val", el).value) || 0, t = r2(its.reduce(function (n, y) { return n + (valores[y.id] || 0); }, 0));
      s.innerHTML = "Soma dos serviços <b>" + din(t) + "</b> · valor recebido <b>" + din(v) + "</b> · " + (Math.abs(t - v) < 0.01 ? '<span style="color:var(--ok,#15803d)">✔ fecha</span>' : '<b style="color:var(--critico)">diferença ' + din(v - t) + "</b>");
    }
    function info() {
      var x = atual(), v = A.lerNumero($("#pg-val", el).value) || 0; if (!x) { $("#pg-info", el).textContent = "Sem serviço combinado em aberto."; return; }
      if (grupo().length > 1) { $("#pg-info", el).innerHTML = "Pagamento dividido entre <b>" + grupo().length + " serviços</b> de " + esc(x.cliente) + " · um recibo só."; return; }
      var falta = r2(saldo(x) - v);
      $("#pg-info", el).innerHTML = "Combinado <b>" + din(x.total) + "</b> · já recebido <b>" + din(recebido(x)) + "</b> · este pagamento <b>" + din(v) + "</b> · " + (v > 0 && falta <= 0.004 ? "<b>QUITA o serviço</b>" + (falta < -0.004 ? " (passa " + din(-falta) + ")" : "") : "saldo depois: <b>" + din(Math.max(0, falta)) + "</b>");
    }
    $("#pg-it", el).onchange = function () { marcados = {}; valores = {}; tocou = false; desenharGrupo(); info(); };
    $("#pg-val", el).oninput = function () { if (this.value !== ultimo) { ultimo = this.value; tocou = false; } desenharGrupo(); info(); };
    desenharGrupo(); info();
    $("#pg-x", el).onclick = function () { j.fechar(); };
    if ($("#pg-outro", el)) $("#pg-outro", el).onclick = function () { j.fechar(); aoOutro(); };
    $("#pg-ok", el).onclick = function () {
      var x = atual(), v = A.lerNumero($("#pg-val", el).value), dt = $("#pg-data", el).value, b = this;
      if (!x) { A.avisar("Cadastre ou escolha o serviço combinado.", "erro"); return; }
      if (!(v > 0)) { A.avisar("Informe o valor recebido.", "erro"); return; }
      if (!dt) { A.avisar("Informe a data.", "erro"); return; }
      var u = compUsado(lido.id); if (u) { A.avisar("Este comprovante já foi lançado (" + u.it.cliente + ", " + din(u.p.valor) + ").", "erro"); return; }
      var its = grupo();
      if (its.length > 1) {
        var partes = its.map(function (y) { return { it: y, v: r2(valores[y.id] || 0) }; });
        if (partes.some(function (q) { return !(q.v > 0); })) { A.avisar("Informe o valor de cada serviço marcado (ou desmarque o que não recebeu).", "erro"); return; }
        var tt = r2(partes.reduce(function (n, q) { return n + q.v; }, 0));
        if (Math.abs(tt - v) >= 0.01) { A.avisar("A soma dos serviços (" + din(tt) + ") não fecha com o valor recebido (" + din(v) + ").", "erro"); return; }
        var acima = partes.filter(function (q) { return q.v > saldo(q.it) + 0.004; });
        if (acima.length && !A.confirmar("Passa do saldo em: " + acima.map(function (q) { return q.it.servico.slice(0, 30) + " (saldo " + din(saldo(q.it)) + ")"; }).join("; ") + ". Lançar mesmo assim?")) return;
        A.ocupado(b, true, "Salvando...");
        lancarGrupo(partes, { data: dt, comp_id: lido.id || null, pagador: lido.pagador || "" }).then(function (r) { j.fechar(); posGrupo(r); }).catch(function (e) { A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
        return;
      }
      var dupe = (x.pagamentos || []).filter(function (p) { return p.data === dt && Math.abs(p.valor - v) < 0.01; })[0];
      if (dupe && !lido.id && !A.confirmar("Já existe um pagamento de " + din(v) + " em " + A.dataSimples(dt) + " neste serviço. Lançar mesmo assim?")) return;
      if (v > saldo(x) + 0.004 && !A.confirmar("Este valor passa do saldo (" + din(saldo(x)) + "). Lançar mesmo assim?")) return;
      A.ocupado(b, true, "Salvando...");
      lancar(x, { valor: v, data: dt, comp_id: lido.id || null, pagador: lido.pagador || "" }).then(function (r) { j.fechar(); posPagamento(x, r); }).catch(function (e) { A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
  }
  // aplica um pagamento no serviço (sem gravar); devolve o registro e se quitou
  function aplicar(it, d, grupoId, grupoTotal) {
    var nPag = (it.pagamentos || []).length, p = { id: A.uuid(), tipo: nPag === 0 ? "entrada" : "parcial", valor: r2(d.valor), data: d.data, comp_id: d.comp_id || null, pagador: d.pagador || "", em: new Date().toISOString() };
    if (grupoId) { p.grupo = grupoId; p.grupo_total = r2(grupoTotal); }
    it.pagamentos = (it.pagamentos || []).concat([p]);
    var quitou = saldo(it) <= 0.004;
    if (quitou) { p.tipo = nPag === 0 ? "total" : "saldo"; it.quitado_em = d.data; }
    return { it: it, p: p, quitou: quitou };
  }
  function lancar(it, d) {
    var ant = JSON.stringify(it), r = aplicar(it, d);
    return gravar().then(function () { return { p: r.p, quitou: r.quitou }; }).catch(function (e) { Object.assign(it, JSON.parse(ant)); throw e; });
  }
  // um comprovante dividido entre vários serviços do mesmo cliente: grava tudo de uma vez (ou nada)
  function lancarGrupo(partes, d) {
    var gid = A.uuid(), total = r2(partes.reduce(function (n, q) { return n + q.v; }, 0)), antes = partes.map(function (q) { return JSON.stringify(q.it); });
    var res = partes.map(function (q) { return aplicar(q.it, { valor: q.v, data: d.data, comp_id: d.comp_id, pagador: d.pagador }, gid, total); });
    return gravar().then(function () { return res; }).catch(function (e) { partes.forEach(function (q, i) { Object.assign(q.it, JSON.parse(antes[i])); }); throw e; });
  }
  function posGrupo(res) {
    var total = r2(res.reduce(function (n, r) { return n + r.p.valor; }, 0)), cli = res[0].it.cliente;
    var j = A.janela(
      '<p style="margin-top:0">✔ <b>' + din(total) + "</b> registrado em <b>" + res.length + " serviços</b> de <b>" + esc(cli) + "</b>.</p>" +
      res.map(function (r) { return '<div class="peq">• ' + esc(String(r.it.servico).slice(0, 70)) + " — <b>" + din(r.p.valor) + "</b> (" + esc(r.p.tipo) + ") · " + (r.quitou ? "<b>QUITADO</b>" : "saldo " + din(saldo(r.it))) + "</div>"; }).join("") +
      '<div class="acoes" style="margin-top:10px"><button class="prim" id="pp-rec">🧾 Recibo único em PDF</button><button id="pp-x">Fechar</button></div>', { titulo: "💰 Pagamento registrado (juntos)" });
    $("#pp-rec", j.el).onclick = function () { reciboGrupo(res.map(function (r) { return { it: r.it, p: r.p }; })); };
    $("#pp-x", j.el).onclick = function () { j.fechar(); if (location.hash === "#combinado") desenharAtual(); };
  }
  function posPagamento(it, r) {
    var p = r.p, falta = saldo(it);
    var j = A.janela(
      '<p style="margin-top:0">✔ <b>' + din(p.valor) + "</b> registrado em <b>" + esc(it.cliente) + "</b> (" + esc(p.tipo) + ").</p>" +
      '<div class="peq">Combinado ' + din(it.total) + " · recebido " + din(recebido(it)) + " · " + (r.quitou ? "<b>QUITADO</b>" : "saldo <b>" + din(falta) + "</b>") + "</div>" +
      '<div class="acoes" style="margin-top:10px"><button class="prim" id="pp-rec">🧾 Recibo em PDF</button>' + (falta > 0.004 ? '<button id="pp-cob">📋 Mensagem de cobrança do saldo</button>' : "") + (r.quitou && (it.partes || []).length ? '<button id="pp-rep">💸 Repasses (sócios e parceiros)</button>' : "") + '<button id="pp-x">Fechar</button></div>', { titulo: r.quitou ? "✅ Serviço quitado" : "💰 Pagamento registrado" });
    $("#pp-rec", j.el).onclick = function () { recibo(it, p); };
    if ($("#pp-cob", j.el)) $("#pp-cob", j.el).onclick = function () { cobranca(it); };
    if ($("#pp-rep", j.el)) $("#pp-rep", j.el).onclick = function () { j.fechar(); repasses(it); };
    $("#pp-x", j.el).onclick = function () { j.fechar(); if (location.hash === "#combinado") desenharAtual(); };
  }

  // ---------- mensagens ----------
  function copiar(t, ok) {
    var f = function () { A.avisar(ok || "Copiado", "ok"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(f).catch(function () { A.avisar("Não consegui copiar. Selecione o texto e copie.", "erro"); });
    else { var a = document.createElement("textarea"); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand("copy"); f(); } catch (e) { A.avisar("Não consegui copiar.", "erro"); } a.remove(); }
  }
  function compartilhar(t, fone) {
    var d = dig(fone);
    if (d.length === 10 || d.length === 11) d = "55" + d;
    if (navigator.share && !d) navigator.share({ text: t }).catch(function () { /* cancelou */ });
    else A.abrirZap("https://wa.me/" + (d.length >= 12 ? d : "") + "?text=" + encodeURIComponent(t));
  }
  function dadosBanco() {
    if (banco !== null) return Promise.resolve(banco);
    return Promise.resolve(P.sb.from("empresa_dados").select("*")).then(function (r) {
      var ds = (r && r.data) || [], v = function (g, k) { var x = ds.filter(function (y) { return y.grupo === g && y.rotulo === k; })[0]; return x && x.valor ? x.valor : ""; };
      var l = [], rs = v("Identificação", "Razão social") || v("Identificação", "Nome fantasia"), cn = v("Identificação", "CNPJ");
      if (rs) l.push(rs); if (cn) l.push("CNPJ: " + cn);
      var bc = v("Banco", "Banco"), ag = v("Banco", "Agência"), ct = v("Banco", "Conta");
      if (bc) l.push("Banco: " + bc); if (ag) l.push("Agência: " + ag); if (ct) l.push("Conta: " + ct);
      if (!bc && !ag && !ct) { var jt = v("Banco", "Banco / agência / conta"); if (jt) l.push(jt); }
      var tt = v("Banco", "Titular da conta"); if (tt) l.push("Titular: " + tt);
      var px = v("Banco", "Chave Pix"); if (px) l.push("Pix: " + px);
      banco = l.join("\n"); return banco;
    }).catch(function () { return ""; });
  }
  function empresaNome() { return (A.CFG.EMPRESA || {}).nome || "AGE Elétrica e Pintura"; }
  function primeiro(n) { return String(n || "").trim().split(/\s+/)[0] || ""; }
  function cobranca(it) {
    dadosBanco().then(function (bc) {
      var rec = it.pagamentos && it.pagamentos[it.pagamentos.length - 1];
      var t = "Olá" + (primeiro(it.cliente) ? ", " + primeiro(it.cliente) : "") + "! Recebemos " + din(rec ? rec.valor : 0) + " referente ao serviço: " + it.servico + ".\n\n" +
        "Valor combinado: " + din(it.total) + "\nJá pago: " + din(recebido(it)) + "\nSaldo a pagar: " + din(saldo(it)) + "\n\n" +
        (bc ? "Dados para pagamento:\n" + bc + "\n\n" : "") + "Quando pagar, é só nos enviar o comprovante. Obrigado!\n" + empresaNome();
      var j = A.janela('<textarea id="cc-t" rows="14" style="width:100%">' + esc(t) + "</textarea>" + (bc ? "" : '<p class="peq" style="color:var(--critico)">Não há dados bancários cadastrados em 🏢 Dados da empresa: o texto ficou sem o Pix.</p>') +
        '<div class="acoes"><button class="prim" id="cc-cp">📋 Copiar</button><button id="cc-sh">📤 Enviar (WhatsApp)</button></div>', { titulo: "📋 Cobrança do saldo" });
      $("#cc-cp", j.el).onclick = function () { copiar($("#cc-t", j.el).value, "Mensagem copiada"); };
      $("#cc-sh", j.el).onclick = function () { compartilhar($("#cc-t", j.el).value, ""); };
    });
  }

  // ---------- recibo em PDF ----------
  function tx(v) { return String(v === null || v === undefined ? "" : v).replace(/[−–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x00-\xff]/g, ""); }
  // número de identificação dos documentos (sequência própria por tipo, começa em 1; só avança, nunca repete)
  function nn(n) { return String(n).padStart(4, "0"); }
  function numerar(objs, tipo) {
    var tem = objs.filter(function (o) { return o && o.numero; })[0];
    if (tem) { objs.forEach(function (o) { if (o && !o.numero) o.numero = tem.numero; }); return Promise.resolve(tem.numero); }
    var antSeq = cfg.seq; cfg.seq = Object.assign({}, cfg.seq || {}); var n = (Number(cfg.seq[tipo]) || 0) + 1; cfg.seq[tipo] = n;
    return gravar().then(function () { objs.forEach(function (o) { if (o) o.numero = n; }); return n; }, function (e) { cfg.seq = antSeq; throw e; });
  }
  function recibo(it, p) {
    return numerar([p], "recibo").then(function () { return P.carregarJsPdf(); }).then(function (JsPDF) {
      var E = A.CFG.EMPRESA || {}, doc = new JsPDF({ unit: "mm", format: "a4" }), L = 15, R = 195, y = 20;
      var f = function (s, t) { doc.setFont("helvetica", s); doc.setFontSize(t); };
      f("bold", 16); doc.setTextColor(20, 50, 92); doc.text(tx(E.nome || "AGE Elétrica e Pintura"), L, y);
      f("bold", 14); doc.setTextColor(20, 20, 20); doc.text("RECIBO N\u00ba " + nn(p.numero), R, y, { align: "right" });
      f("normal", 9); var yi = y + 6; [E.documento, E.telefone, E.email, E.endereco, E.cidade].filter(Boolean).forEach(function (l) { doc.text(tx(l), L, yi); yi += 4.5; });
      doc.text("Emitido em " + A.data(new Date()), R, y + 6, { align: "right" });
      y = Math.max(yi, y + 12) + 2; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.8); doc.line(L, y, R, y); y += 12;
      f("normal", 12); doc.setTextColor(20, 20, 20);
      var tipo = p.tipo === "entrada" ? "ENTRADA" : p.tipo === "saldo" ? "SALDO (quitação)" : p.tipo === "total" ? "PAGAMENTO TOTAL" : "PAGAMENTO PARCIAL";
      var corpo = doc.splitTextToSize(tx("Recebemos de " + it.cliente + " a quantia de " + din(p.valor) + ", em " + A.dataSimples(p.data) + ", referente a " + tipo + " do serviço combinado:"), R - L);
      doc.text(corpo, L, y); y += corpo.length * 6 + 2;
      f("bold", 12); var sv = doc.splitTextToSize(tx(it.servico), R - L - 6); doc.setFillColor(243, 245, 248); doc.roundedRect(L, y - 5, R - L, sv.length * 6 + 4, 2, 2, "F"); doc.text(sv, L + 3, y); y += sv.length * 6 + 10;
      var linha = function (r, v, forte) { f(forte ? "bold" : "normal", forte ? 13 : 11); doc.text(tx(r), L + 1, y); doc.text(tx(v), R - 1, y, { align: "right" }); y += forte ? 8 : 6.5; };
      linha("Valor combinado do serviço", din(it.total));
      var ate = (it.pagamentos || []).filter(function (x) { return x.em <= p.em; }).reduce(function (t, x) { return t + x.valor; }, 0);
      linha("Recebido antes deste recibo", din(Math.max(0, ate - p.valor)));
      linha("Valor deste recibo", din(p.valor), true);
      linha("Total recebido até aqui", din(ate));
      var sd = Math.max(0, r2(it.total - ate)); linha(sd > 0.004 ? "Saldo a pagar" : "Situação", sd > 0.004 ? din(sd) : "QUITADO", true);
      if (p.comp_id) { y += 2; f("normal", 9); doc.setTextColor(90, 90, 90); doc.text(tx("ID da transação (Pix): " + p.comp_id), L + 1, y); y += 6; doc.setTextColor(20, 20, 20); }
      y += 22; doc.setDrawColor(120); doc.setLineWidth(0.3); doc.line(R - 85, y, R, y); y += 5; f("normal", 9); doc.text(tx(E.nome || "AGE"), R - 85, y);
      f("normal", 7.5); doc.setTextColor(110, 110, 110); doc.text(tx("Recibo de pagamento de serviço - documento de controle, não substitui nota fiscal."), L, 288);
      return doc.output("blob");
    }).then(function (blob) {
      entregarPdf(blob, "Recibo-" + (norm(it.cliente).replace(/ /g, "-") || "cliente") + "-" + p.data + ".pdf", "👁 Prévia — recibo de " + it.cliente, "Recibo de " + din(p.valor) + " - " + empresaNome());
    }).catch(function (e) { A.avisar("Não consegui montar o PDF: " + A.msgErro(e), "erro"); });
  }
  function entregarPdf(blob, nome, titulo, texto, extra) {
    var bx = function () { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); };
    var env = function () {
      var arq = new File([blob], nome, { type: "application/pdf" }), pode = false; try { pode = !!(navigator.canShare && navigator.canShare({ files: [arq] })); } catch (e) { pode = false; }
      if (!pode) { bx(); A.avisar("PDF baixado. Anexe no WhatsApp pelo clipe 📎 → Documento.", "ok"); return; }
      navigator.share({ files: [arq], title: "Recibo", text: texto }).catch(function (e) { if (!e || e.name !== "AbortError") bx(); });
    };
    var imp = function () {
      var u = URL.createObjectURL(blob), fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; fr.src = u; document.body.appendChild(fr);
      fr.onload = function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { window.open(u, "_blank"); } setTimeout(function () { fr.remove(); URL.revokeObjectURL(u); }, 60000); };
    };
    P.previaPdf(blob, titulo, Object.assign({ enviar: env, baixar: bx }, extra || {}, { imprimir: imp }));
  }
  // recibo ÚNICO de um comprovante dividido entre vários serviços do mesmo cliente: partes = [{it, p}]
  function reciboGrupo(partes) {
    var cli = partes[0].it.cliente, p0 = partes[0].p, total = r2(partes.reduce(function (n, q) { return n + q.p.valor; }, 0));
    var combTotal = r2(partes.reduce(function (n, q) { return n + Number(q.it.total || 0); }, 0)), somaTxt = partes.map(function (q) { return din(q.it.total); }).join(" + ");
    return numerar(partes.map(function (q) { return q.p; }), "recibo").then(function () { return P.carregarJsPdf(); }).then(function (JsPDF) {
      var E = A.CFG.EMPRESA || {}, doc = new JsPDF({ unit: "mm", format: "a4" }), L = 15, R = 195, y = 20;
      var f = function (s, t) { doc.setFont("helvetica", s); doc.setFontSize(t); };
      var nova = function (min) { if (y > 280 - min) { doc.addPage(); y = 20; } };
      f("bold", 16); doc.setTextColor(20, 50, 92); doc.text(tx(E.nome || "AGE Elétrica e Pintura"), L, y);
      f("bold", 14); doc.setTextColor(20, 20, 20); doc.text("RECIBO N\u00ba " + nn(p0.numero), R, y, { align: "right" });
      f("normal", 9); var yi = y + 6; [E.documento, E.telefone, E.email, E.endereco, E.cidade].filter(Boolean).forEach(function (l) { doc.text(tx(l), L, yi); yi += 4.5; });
      doc.text("Emitido em " + A.data(new Date()), R, y + 6, { align: "right" });
      y = Math.max(yi, y + 12) + 2; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.8); doc.line(L, y, R, y); y += 12;
      f("normal", 12); doc.setTextColor(20, 20, 20);
      var corpo = doc.splitTextToSize(tx("Recebemos de " + cli + " a quantia de " + din(total) + ", em " + A.dataSimples(p0.data) + ", referente aos " + partes.length + " serviços combinados abaixo (valores combinados: " + somaTxt + " = " + din(combTotal) + "), em um único pagamento:"), R - L);
      doc.text(corpo, L, y); y += corpo.length * 6 + 4;
      partes.forEach(function (q, i) {
        var it = q.it, p = q.p, ate = (it.pagamentos || []).filter(function (x) { return x.em <= p.em; }).reduce(function (t, x) { return t + x.valor; }, 0), sd = Math.max(0, r2(it.total - ate));
        var sv = doc.splitTextToSize(tx((i + 1) + ") " + it.servico), R - L - 6); nova(sv.length * 6 + 40);
        f("bold", 11.5); doc.setFillColor(243, 245, 248); doc.roundedRect(L, y - 5, R - L, sv.length * 6 + 4, 2, 2, "F"); doc.text(sv, L + 3, y); y += sv.length * 6 + 8;
        var linha = function (r, v, forte) { f(forte ? "bold" : "normal", forte ? 12 : 10.5); doc.text(tx(r), L + 1, y); doc.text(tx(v), R - 1, y, { align: "right" }); y += forte ? 7 : 6; };
        linha("Valor combinado do serviço", din(it.total));
        linha("Recebido antes deste recibo", din(Math.max(0, ate - p.valor)));
        linha("Valor deste serviço neste recibo", din(p.valor), true);
        linha(sd > 0.004 ? "Saldo a pagar deste serviço" : "Situação", sd > 0.004 ? din(sd) : "QUITADO");
        y += 5;
      });
      nova(50); doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.5); doc.line(L, y, R, y); y += 8;
      var recTot = r2(partes.reduce(function (n, q) { return n + (q.it.pagamentos || []).filter(function (x) { return x.em <= q.p.em; }).reduce(function (t, x) { return t + x.valor; }, 0); }, 0));
      f("normal", 11); doc.text("Valor combinado dos " + partes.length + " servicos (" + tx(somaTxt) + ")", L + 1, y); doc.text(tx(din(combTotal)), R - 1, y, { align: "right" }); y += 7;
      doc.text("Total recebido ate este recibo", L + 1, y); doc.text(tx(din(recTot)), R - 1, y, { align: "right" }); y += 7;
      doc.text("Saldo a pagar dos servicos", L + 1, y); doc.text(tx(din(Math.max(0, r2(combTotal - recTot)))), R - 1, y, { align: "right" }); y += 9;
      f("bold", 13); doc.text("TOTAL DESTE RECIBO", L + 1, y); doc.text(tx(din(total)), R - 1, y, { align: "right" }); y += 9;
      if (p0.comp_id) { f("normal", 9); doc.setTextColor(90, 90, 90); doc.text(tx("ID da transação (Pix): " + p0.comp_id), L + 1, y); y += 6; doc.setTextColor(20, 20, 20); }
      y += 18; doc.setDrawColor(120); doc.setLineWidth(0.3); doc.line(R - 85, y, R, y); y += 5; f("normal", 9); doc.text(tx(E.nome || "AGE"), R - 85, y);
      f("normal", 7.5); doc.setTextColor(110, 110, 110); doc.text(tx("Recibo de pagamento de serviço - documento de controle, não substitui nota fiscal."), L, 288);
      return doc.output("blob");
    }).then(function (blob) {
      entregarPdf(blob, "Recibo-" + (norm(cli).replace(/ /g, "-") || "cliente") + "-" + p0.data + "-" + partes.length + "-servicos.pdf", "👁 Prévia — recibo único de " + cli, "Recibo de " + din(total) + " - " + empresaNome());
    }).catch(function (e) { A.avisar("Não consegui montar o PDF: " + A.msgErro(e), "erro"); });
  }

  // ---------- repasses (sócios e parceiros) ----------
  function gerar(it, pt) {
    var chave = pt.k + pt.id; it.gerados = it.gerados || {};
    if (it.gerados[chave]) return Promise.resolve(false);
    var parte = parteValor(it, pt), data = it.quitado_em || hoje(), desc = "Serviço combinado — " + it.servico;
    if (pt.k === "s") {
      return P.q(P.sb.from("socio_servicos").insert({ socio_id: pt.id, data: data, cliente: String(it.cliente).slice(0, 200), descricao: desc.slice(0, 1000), valor: it.total, percentual: pt.pct, receita_id: null }).select().single()).then(function (n) {
        P.S.socServ = P.S.socServ || []; P.trocar(P.S.socServ, n); it.gerados[chave] = n.id; return true;
      });
    }
    return P.q(P.sb.from("parceiro_servicos").insert({ parceiro_id: pt.id, descricao: ("Combinado — " + it.cliente + " — " + it.servico).slice(0, 300), valor_total: parte, fechado_em: data, obs: ("Parte: " + rotParte(pt) + (descParte(pt) ? ", menos desconto de " + din(descParte(pt)) + " (" + ((pt.desc && pt.desc.motivo) || "erro no orçamento") + ")" : "") + " — serviço de " + din(it.total) + " (cliente " + it.cliente + ").").slice(0, 3000), itens: [{ descricao: String(it.servico).slice(0, 300), valor: parte }] }).select().single()).then(function (n) {
      P.S.parcServ = P.S.parcServ || []; P.trocar(P.S.parcServ, n);
      return P.q(P.sb.from("parceiro_pagamentos").insert({ servico_id: n.id, tipo: "restante", valor: parte, data: data }).select().single()).then(function (pg) {
        P.S.parcPag = P.S.parcPag || []; P.S.parcPag.push(pg); it.gerados[chave] = n.id;
        if (window.AGE_DEMO && window.AGE_DEMO.auditar) try { window.AGE_DEMO.auditar(P, { acao: "serviço fechado criado (pelo serviço combinado)", tipo: "parc", id: pt.id, nome: pt.nome, servico: n.descricao, depois: { valor_total: parte } }); } catch (e) { /* auditoria opcional */ }
        return true;
      });
    });
  }
  function msgParte(it, pt) {
    var pe = pessoaDe(pt);
    return "Olá, " + primeiro(pt.nome) + "! O cliente " + it.cliente + " pagou o serviço (" + it.servico + "), total de " + din(it.total) + ".\nSua parte (" + rotParte(pt) + (descParte(pt) ? ", menos " + din(descParte(pt)) + " de desconto: " + ((pt.desc && pt.desc.motivo) || "erro no orçamento") : "") + ") é de " + din(parteValor(it, pt)) + ". Vou fazer o repasse e te aviso com o comprovante.\n" + empresaNome();
  }
  // acompanhamento ao sócio/parceiro em qualquer fase (WhatsApp): serviço, valores, o que já entrou e a parte dele
  function msgAcompanha(it, pt) {
    var rec = recebido(it), sd = saldo(it), parte = parteValor(it, pt);
    return "Olá, " + primeiro(pt.nome) + "! Segue o andamento do serviço combinado:\n\n" +
      "Cliente: " + it.cliente + "\nServiço: " + it.servico + "\n" +
      "Valor combinado: " + din(it.total) + (Number(it.pct_entrada) > 0 ? " (entrada " + String(it.pct_entrada).replace(".", ",") + "% = " + din(it.total * it.pct_entrada / 100) + ")" : " (sem entrada)") + "\n" +
      ((it.pagamentos || []).length ? "Já recebido: " + din(rec) + "\n" + it.pagamentos.map(function (x) { return "• " + A.dataSimples(x.data) + " — " + din(x.valor) + " (" + x.tipo + ")"; }).join("\n") + "\n" : "Ainda não houve pagamento do cliente.\n") +
      (it.quitado_em ? "Situação: QUITADO\n" : "Saldo a receber: " + din(sd) + "\n") +
      "\nSua parte: " + rotParte(pt) + (Number(pt.fixo) > 0 ? "" : " do total") + (descParte(pt) ? " − desconto " + din(descParte(pt)) + " (" + ((pt.desc && pt.desc.motivo) || "erro no orçamento") + ")" : "") + " = " + din(parte) + (it.quitado_em ? "" : " (a acertar quando o cliente quitar)") + ".\n" + empresaNome();
  }
  function avisarSocios(it) {
    var pts = it.partes || [];
    if (!pts.length) { A.avisar("Este serviço não tem sócio nem parceiro. Escolha em ✏️ Editar.", "erro"); return; }
    var j = A.janela('<p class="mudo peq" style="margin-top:0">Escolha quem vai receber o resumo do serviço de <b>' + esc(it.cliente) + "</b>. A mensagem abre no WhatsApp para você revisar e tocar em enviar (o app não envia sozinho).</p><div id=\"as-l\"></div>", { titulo: "📲 Avisar sócio no WhatsApp", larga: true });
    $("#as-l", j.el).innerHTML = pts.map(function (pt, i) { var pe = pessoaDe(pt); return '<div class="cartao" style="margin:6px 0"><div class="linha"><b>' + esc(pt.nome) + "</b> · " + (pt.k === "s" ? "👔 sócio" : "🤝 parceiro") + ' <span class="dir">' + (Number(pt.fixo) > 0 ? "fixo " : pctTxt(pt.pct) + "% = ") + din(parteValor(it, pt)) + '</span></div><button class="peq prim" data-as="' + i + '">📲 ' + (pe.fone ? "WhatsApp de " + esc(primeiro(pt.nome)) : "Mensagem") + "</button>" + (pe.fone ? "" : ' <span class="peq mudo">Sem telefone cadastrado: abre sem destinatário.</span>') + "</div>"; }).join("");
    $$("[data-as]", j.el).forEach(function (b) { b.onclick = function () {
      var pt = pts[Number(b.dataset.as)], pe = pessoaDe(pt);
      var jm = A.janela('<textarea id="am-t" rows="13" style="width:100%">' + esc(msgAcompanha(it, pt)) + '</textarea><div class="acoes"><button class="prim" id="am-sh">📲 ' + (pe.fone ? "Enviar para " + esc(primeiro(pt.nome)) : "Enviar") + '</button><button id="am-cp">📋 Copiar</button></div>', { titulo: "📲 Mensagem para " + pt.nome });
      $("#am-cp", jm.el).onclick = function () { copiar($("#am-t", jm.el).value, "Mensagem copiada"); };
      $("#am-sh", jm.el).onclick = function () { compartilhar($("#am-t", jm.el).value, pe.fone); };
    }; });
  }
  function repasses(it) {
    var pts = it.partes || [];
    if (!pts.length) { A.avisar("Este serviço não tem sócio nem parceiro com parte.", "erro"); return; }
    var j = A.janela('<p class="mudo peq" style="margin-top:0">Serviço de <b>' + esc(it.cliente) + "</b> quitado: <b>" + din(it.total) + "</b>. Ao confirmar, a parte de cada um é lançada em <b>👔 Sócios</b> (serviço fechado) ou <b>🤝 Parceiros › Serviços fechados</b> (restante a pagar). Quando você pagar, o comprovante Pix lido dá baixa como sempre. <b>O app não paga o Pix.</b></p>" +
      '<div id="rp-l"></div><div class="acoes"><button class="prim" id="rp-ok">✔ Lançar repasses</button><button id="rp-x">Fechar</button></div>', { titulo: "💸 Repasses do serviço", larga: true });
    var el = j.el;
    function desenhar() {
      var tot = 0;
      $("#rp-l", el).innerHTML = pts.map(function (pt, i) {
        var parte = parteValor(it, pt), ja = !!(it.gerados || {})[pt.k + pt.id]; tot += parte;
        return '<div class="cartao" style="margin:6px 0"><div class="linha"><b>' + esc(pt.nome) + "</b> · " + (pt.k === "s" ? "👔 sócio" : "🤝 parceiro") + ' <span class="dir"><b>' + din(parte) + "</b> (" + String(pt.pct).replace(".", ",") + "%)</span></div>" +
          (ja ? '<span class="selo bom">✔ lançado</span> ' : '<span class="selo atencao">falta lançar</span> ') + '<button class="peq" data-rp-m="' + i + '">📤 Mensagem</button></div>';
      }).join("") + '<div class="peq" style="margin-top:6px">Total repassado: <b>' + din(tot) + "</b> · fica com a AGE: <b>" + din(it.total - tot) + "</b></div>";
      $$("[data-rp-m]", el).forEach(function (b) { b.onclick = function () { var pt = pts[Number(b.dataset.rpM)], pe = pessoaDe(pt); var jm = A.janela('<textarea id="rm-t" rows="7" style="width:100%">' + esc(msgParte(it, pt)) + '</textarea><div class="acoes"><button class="prim" id="rm-cp">📋 Copiar</button><button id="rm-sh">📤 ' + (pe.fone ? "WhatsApp de " + esc(primeiro(pt.nome)) : "Enviar") + "</button></div>" + (pe.fone ? "" : '<p class="peq mudo">Sem telefone cadastrado: o WhatsApp abre sem destinatário.</p>'), { titulo: "📤 Mensagem para " + pt.nome }); $("#rm-cp", jm.el).onclick = function () { copiar($("#rm-t", jm.el).value, "Mensagem copiada"); }; $("#rm-sh", jm.el).onclick = function () { compartilhar($("#rm-t", jm.el).value, pe.fone); }; }; });
    }
    desenhar();
    $("#rp-x", el).onclick = function () { j.fechar(); if (location.hash === "#combinado") desenharAtual(); };
    $("#rp-ok", el).onclick = function () {
      var b = this, falta = pts.filter(function (pt) { return !(it.gerados || {})[pt.k + pt.id]; });
      if (!falta.length) { A.avisar("Todos os repasses já foram lançados.", "ok"); return; }
      A.ocupado(b, true, "Lançando...");
      falta.reduce(function (pr, pt) { return pr.then(function () { return gerar(it, pt); }); }, Promise.resolve()).then(function () { return gravar(); }).then(function () { A.ocupado(b, false); A.avisar("💸 Repasses lançados.", "ok"); desenhar(); })
        .catch(function (e) { A.ocupado(b, false); gravar().catch(function () { /* o que já foi lançado fica marcado */ }); A.avisar("Não lancei tudo: " + A.msgErro(e), "erro"); desenhar(); });
    };
  }


  // ---------- relatório do repasse (o que foi combinado + forma de pagamento + comprovante AGE → sócio/parceiro) ----------
  var FORMAS = ["Pix", "TED/transferência", "Dinheiro", "Outra"];
  function fmForma(f) { return f === "Dinheiro" ? "Dinheiro (em especie)" : (f || "-"); }
  function urlComp(cam) { return cam ? P.q(P.sb.storage.from("fotos").createSignedUrls([cam], 600)).then(function (r) { var x = (r || [])[0]; return (x && x.signedUrl) || ""; }).catch(function () { return ""; }) : Promise.resolve(""); }
  function imagemUrl(url) {
    if (!url) return Promise.resolve(null);
    return fetch(url).then(function (r) { return r.blob(); }).then(function (bl) {
      return new Promise(function (ok) {
        var im = new Image(), u = URL.createObjectURL(bl);
        im.onload = function () { var k = Math.min(1, 1500 / Math.max(im.width, im.height)), cv = document.createElement("canvas"); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); ok({ data: cv.toDataURL("image/jpeg", 0.85), w: cv.width, h: cv.height }); };
        im.onerror = function () { URL.revokeObjectURL(u); ok(null); };
        im.src = u;
      });
    }).catch(function () { return null; });
  }
  function repasseUsado(id, it, chave) {
    if (!id) return null;
    for (var i = 0; i < cfg.itens.length; i++) { var r = cfg.itens[i].repasses || {}; for (var k in r) { if (r[k] && !(cfg.itens[i].id === it.id && k === chave) && (r[k].comp_id === id || (r[k].extras || []).some(function (e) { return e.comp_id === id; }))) return { it: cfg.itens[i], nome: k }; } }
    return compUsado(id);
  }
  function relatorioRepasse(it) {
    var pts = it.partes || [];
    if (!pts.length) { A.avisar("Este serviço não tem sócio nem parceiro. Escolha em ✏️ Editar.", "erro"); return; }
    if (pts.length === 1) { janelaRelatorio(it, pts[0]); return; }
    var j = A.janela('<p class="mudo peq" style="margin-top:0">Escolha para quem é o relatório do serviço de <b>' + esc(it.cliente) + "</b>.</p>" + pts.map(function (pt, i) { return '<button class="prim" style="display:block;width:100%;margin:6px 0" data-rr="' + i + '">' + (pt.k === "s" ? "👔 " : "🤝 ") + esc(pt.nome) + " · " + din(parteValor(it, pt)) + "</button>"; }).join(""), { titulo: "📄 Relatório do repasse" });
    $$("[data-rr]", j.el).forEach(function (b) { b.onclick = function () { j.fechar(); janelaRelatorio(it, pts[Number(b.dataset.rr)]); }; });
  }
  // repasses já feitos a esta pessoa em OUTROS serviços (mais recente primeiro)
  function repassesDaPessoa(it, chave) {
    var l = [];
    cfg.itens.forEach(function (x) { var r = (x.repasses || {})[chave]; if (x.id !== it.id && r && r.valor) l.push({ it: x, r: r }); });
    return l.sort(function (a, b) { return String(b.r.em || "").localeCompare(String(a.r.em || "")); });
  }
  // parte da pessoa = % dela sobre o LÍQUIDO (serviço - mão de obra paga - imposto opcional, só sócio)
  function calcRel(it, pt, rp) {
    var mo = r2((rp.mo || []).reduce(function (t, x) { return t + (Number(x.valor) || 0); }, 0)), pc = pt.k === "s" ? Number(rp.imp_pct) || 0 : 0, imp = pc > 0 ? r2(it.total * pc / 100) : 0, liq = r2(it.total - mo - imp);
    var base = Number(pt.fixo) > 0 ? r2(Number(pt.fixo)) : r2(liq * (Number(pt.pct) || 0) / 100), ds = descParte(pt);
    return { bruto: it.total, mo: mo, imp: imp, pcImp: pc, liq: liq, base: base, desc: ds, descMotivo: ds ? ((pt.desc && pt.desc.motivo) || "") : "", fixo: Number(pt.fixo) > 0, parte: Math.max(0, r2(base - ds)) };
  }
  // ID de depósito/TED/boleto: rótulos que o leitor de Pix não cobre (autenticação, nº do documento, protocolo, NSU...)
  function idDeposito(texto) {
    var ls = String(texto || "").replace(/\r/g, "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    var rot = /^(n[\u00ba\u00b0o.]*\s*(do\s+)?(documento|doc|controle|operacao|opera\u00e7\u00e3o|transa)|numero\s+d[oa]\s+(documento|operacao|transa)|n\u00famero\s+d[oa]\s+(documento|opera|transa)|documento|protocolo|nsu|c\u00f3digo\s+d[ea]\s+(autentica|opera|transa)|codigo\s+d[ea]\s+(autentica|opera|transa)|autentica|c\u00f3d\.?\s*autentica|id\b|identifica)/i;
    for (var i = 0; i < ls.length; i++) {
      var sa = ls[i].normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (!rot.test(sa) && !rot.test(ls[i])) continue;
      var resto = ls[i].replace(/^[^:]*[:\-]?\s*/, ""), cand = resto.replace(/[^0-9A-Za-z]/g, "");
      if (cand.length < 5 && ls[i + 1]) cand = ls[i + 1].replace(/[^0-9A-Za-z]/g, "");
      if (cand.length >= 5 && /\d{2}/.test(cand) && !/^[A-Za-z]{6,}$/.test(cand)) return cand.slice(0, 60).toUpperCase();
    }
    return "";
  }
  function janelaRelatorio(it, pt) {
    var chave = pt.k + pt.id, outros = repassesDaPessoa(it, chave), propio = (it.repasses || {})[chave], ultimo = outros[0];
    var rp = Object.assign({ mo: [], imp_pct: 0, valor: parteValor(it, pt), data: hoje(), forma: ultimo ? ultimo.r.forma : "Pix", comp_id: "", comp: "", recebedor: ultimo ? ultimo.r.recebedor || "" : "" }, propio || {}), nova = null, parte = parteValor(it, pt);
    var extras = ((propio && propio.extras) || []).map(function (x) { return Object.assign({}, x); });
    if (extras.length) rp.valor = Math.max(0, r2((Number(rp.valor) || 0) - extras.reduce(function (t, x) { return t + (Number(x.valor) || 0); }, 0)));
    var j = A.janela(
      '<div class="cartao" style="margin:0 0 8px"><b>' + esc(pt.nome) + "</b> · " + (pt.k === "s" ? "👔 sócio" : "🤝 parceiro") + "<br>Cliente: " + esc(it.cliente) + "<br>Serviço: " + esc(it.servico) + "<br>Valor combinado: <b>" + din(it.total) + "</b> · entrada " + String(it.pct_entrada).replace(".", ",") + "% · recebido " + din(recebido(it)) + (it.quitado_em ? " (quitado)" : " · saldo " + din(saldo(it))) + "</div><div id=\"rr-calc\" class=\"cartao\" style=\"margin:0 0 8px\"></div>" +
      "<b>👷 Mão de obra paga aos funcionários neste serviço</b>" +
      '<p class="peq mudo" style="margin:4px 0">Pague antes os funcionários em 💰 Pagamentos (Pix ou depósito, com o comprovante). Aqui você escolhe os pagamentos deste serviço: o valor é descontado antes de calcular a parte e vai no relatório com os comprovantes anexados.</p>' +
      '<div id="rr-mo"></div><div class="acoes" style="margin:6px 0"><button id="rr-mo-add">➕ Escolher pagamentos já lançados</button><button id="rr-mo-man">✍️ Adicionar à mão</button></div>' +
      (pt.k === "s" ? '<label for="rr-imp">Imposto sobre o serviço (%) — opcional</label><input id="rr-imp" inputmode="decimal" placeholder="deixe vazio para não descontar" value="' + (Number(rp.imp_pct) > 0 ? String(rp.imp_pct).replace(".", ",") : "") + '">' : "") +
      '<b>Transferência da AGE para ' + esc(primeiro(pt.nome)) + "</b>" +
      (!propio && ultimo ? '<p class="peq mudo" style="margin:4px 0">↺ Forma e recebedor vieram do último repasse a ' + esc(primeiro(pt.nome)) + " (" + esc(ultimo.it.cliente) + "). Valor, data e comprovante são de cada transferência.</p>" : "") +
      (outros.filter(function (o) { return o.r.comp_id || o.r.comp; }).length ? '<div class="acoes" style="margin:6px 0"><select id="rr-mesmo" style="flex:1 1 60%"><option value="">🔁 Mesmo comprovante de outro serviço (um Pix pagou vários)…</option>' + outros.filter(function (o) { return o.r.comp_id || o.r.comp; }).map(function (o, i) { return '<option value="' + i + '">' + esc(o.it.cliente) + " · " + A.dataSimples(o.r.data) + " · " + din(o.r.valor) + "</option>"; }).join("") + "</select></div>" : "") +
      '<div class="acoes" style="margin:6px 0"><label class="botao" style="cursor:pointer">📥 Ler comprovante da transferência (foto ou PDF)<input type="file" id="rr-arq" class="oculto" multiple accept="image/*,.pdf,.docx,application/pdf"></label></div>' +
      '<p class="peq mudo" style="margin:2px 0">Pagou em mais de um Pix (ex.: entrada + restante)? Escolha <b>todos os comprovantes de uma vez</b>: o app lê cada um e soma.</p>' +
      '<div id="rr-st" class="peq mudo" aria-live="polite"></div>' +
      '<div class="duas"><div><label for="rr-val">Valor repassado (R$) <span class="peq mudo" id="rr-val-n"></span></label><input id="rr-val" inputmode="decimal" value="' + String(rp.valor || "").replace(".", ",") + '"></div><div><label for="rr-data">Data</label><input id="rr-data" type="date" value="' + esc(rp.data || "") + '"></div></div>' +
      '<div class="duas"><div><label for="rr-forma">Forma</label><select id="rr-forma">' + FORMAS.map(function (f) { return "<option" + (f === rp.forma ? " selected" : "") + ">" + f + "</option>"; }).join("") + '</select></div><div><label for="rr-id">ID da transação</label><input id="rr-id" maxlength="60" value="' + esc(rp.comp_id || "") + '"></div></div>' +
      '<div id="rr-ex"></div><div class="acoes" style="margin:4px 0"><button id="rr-add">➕ Lançar outro pagamento à mão (sem arquivo)</button></div><p class="peq mudo" style="margin:2px 0">Pagou em <b>dinheiro (espécie)</b>? Escolha a forma <b>Dinheiro</b> e deixe o ID em branco: o relatório diz que foi pago em espécie. O ID é opcional.</p><div id="rr-av" class="peq" style="margin:6px 0"></div>' +
      '<p class="peq mudo">⚠️ Confira antes de salvar: a leitura pode errar (principalmente em foto). O comprovante fica guardado e vai anexado no PDF.</p>' +
      '<div class="acoes"><button class="prim" id="rr-pdf">📄 Gerar relatório (PDF) · imprimir / assinar</button><button id="rr-sv">💾 Só guardar</button>' + (propio ? '<button id="rr-del" style="color:#b91c1c">🗑 Apagar este relatório</button>' : "") + '<button id="rr-x">Fechar</button></div>' +
      '<div class="cartao" style="margin:10px 0 0"><b>✍️ Documento assinado</b><p class="peq mudo" style="margin:4px 0">Imprima o PDF, colha a assinatura de ' + esc(primeiro(pt.nome)) + ', escaneie (ou fotografe) e anexe aqui. O arquivo fica guardado neste serviço.</p><div id="rr-ass" class="peq"></div>' +
      '<div id="rr-dig" class="peq" style="margin:6px 0"></div><div class="acoes"><button id="rr-tela">✍️ Assinar na tela (dedo ou mouse)</button><label class="botao" style="cursor:pointer">📎 Anexar documento assinado (foto ou PDF)<input type="file" id="rr-assf" class="oculto" accept="image/*,.pdf,application/pdf"></label></div></div>', { titulo: "📄 Relatório para " + pt.nome, larga: true, fixa: true });
    var el = j.el, valorManual = !!propio && (extras.length > 0 || Math.abs((Number(propio.valor) || 0) - calcRel(it, pt, rp).parte) > 0.009);
    function somaExtras() { return r2(extras.reduce(function (t, x) { return t + (Number(x.valor) || 0); }, 0)); }
    function pintaEx0() { var tt = $("#rr-ex .peq b", el); if (tt) tt.textContent = din(r2((A.lerNumero($("#rr-val", el).value) || 0) + somaExtras())); }
    function pintaEx() {
      var h = extras.map(function (x, i) { return '<div class="linha" style="gap:6px;margin:3px 0"><span style="flex:1 1 55%">➕ Pagamento ' + (i + 2) + " · " + esc(A.dataSimples(x.data)) + " · " + esc(x.forma || "Pix") + (x.comp_id ? " · ID " + esc(String(x.comp_id).slice(0, 14)) + "…" : " · sem ID") + ((x.img || x.comp) ? " · 📎" : "") + '</span><input data-exv="' + i + '" inputmode="decimal" style="width:100px" value="' + String(x.valor).replace(".", ",") + '"><button class="peq" data-exx="' + i + '">✖</button></div>'; }).join("");
      $("#rr-ex", el).innerHTML = h ? '<div class="cartao" style="margin:6px 0"><b>Outros pagamentos desta transferência</b>' + h + '<div class="peq">Total repassado: <b>' + din(r2((A.lerNumero($("#rr-val", el).value) || 0) + somaExtras())) + "</b></div></div>" : "";
      $("#rr-val-n", el).textContent = extras.length ? "(1º pagamento)" : "";
      $$("[data-exv]", el).forEach(function (i2) { i2.onchange = function () { extras[Number(i2.dataset.exv)].valor = A.lerNumero(i2.value) || 0; pintaEx(); aviso(); }; });
      $$("[data-exx]", el).forEach(function (b2) { b2.onclick = function () { extras.splice(Number(b2.dataset.exx), 1); pintaEx(); aviso(); }; });
    }
    function pintaCalc() {
      var c = calcRel(it, pt, rp); parte = c.parte;
      $("#rr-calc", el).innerHTML = "Valor do serviço: <b>" + din(c.bruto) + "</b>" + (c.mo ? "<br>− Mão de obra paga: <b>" + din(c.mo) + "</b>" : "") + (c.imp ? "<br>− Imposto (" + String(c.pcImp).replace(".", ",") + "%): <b>" + din(c.imp) + "</b>" : "") + ((c.mo || c.imp) ? "<br>Líquido: <b>" + din(c.liq) + "</b>" : "") + "<br>Parte dele(a): <b>" + (c.fixo ? "valor fixo " + din(c.base) : pctTxt(pt.pct) + "% = " + din(c.base)) + "</b>" + (c.desc ? "<br>− Desconto (" + esc(c.descMotivo) + "): <b>" + din(c.desc) + "</b><br>A receber: <b>" + din(c.parte) + "</b>" : "");
      if (!valorManual && !extras.length) $("#rr-val", el).value = String(c.parte).replace(".", ",");
      var h = (rp.mo || []).map(function (m, i) { return '<div class="linha" style="gap:6px;margin:3px 0"><span style="flex:1 1 50%">' + esc(m.nome) + " · " + esc(A.dataSimples(m.data)) + " · " + esc(m.forma || "") + (m.comp ? " · 📎" : "") + '</span><input data-mov="' + i + '" inputmode="decimal" style="width:100px" value="' + String(m.valor).replace(".", ",") + '"><button class="peq" data-mox="' + i + '">✖</button></div>'; }).join("");
      $("#rr-mo", el).innerHTML = h || '<div class="peq mudo">Nenhum pagamento escolhido (o relatório sai sem desconto de mão de obra).</div>';
      $$("[data-mov]", el).forEach(function (i2) { i2.onchange = function () { rp.mo[Number(i2.dataset.mov)].valor = A.lerNumero(i2.value) || 0; pintaCalc(); aviso(); }; });
      $$("[data-mox]", el).forEach(function (b2) { b2.onclick = function () { rp.mo.splice(Number(b2.dataset.mox), 1); pintaCalc(); aviso(); }; });
    }
    function aviso() {
      var v1 = A.lerNumero($("#rr-val", el).value) || 0, v = r2(v1 + somaExtras()), t = [];
      if (extras.length) t.push("💰 " + (extras.length + 1) + " pagamentos: " + [v1].concat(extras.map(function (x) { return Number(x.valor) || 0; })).map(din).join(" + ") + " = " + din(v) + " (a receber: " + din(parte) + ").");
      if (v > 0 && Math.abs(v - parte) > 0.009) t.push("⚠️ O valor repassado (" + din(v) + ") é diferente da parte combinada (" + din(parte) + ").");
      if (rp.recebedor && !mesmoNome(rp.recebedor, pt.nome)) t.push("⚠️ O comprovante mostra o recebedor “" + rp.recebedor + "”, que não bate com " + pt.nome + ". Confirme que é a conta dele(a).");
      if ($("#rr-forma", el).value === "Dinheiro" || extras.some(function (x) { return x.forma === "Dinheiro"; })) t.push("💵 Há pagamento em dinheiro (espécie): o relatório vai dizer isso. Sem comprovante, a assinatura de quem recebeu é a prova.");
      t.push((nova || rp.comp) ? "📎 Comprovante anexado." : "Sem comprovante anexado (o relatório sai sem a página do comprovante).");
      if ($("#rr-ex", el)) pintaEx0();
      $("#rr-av", el).innerHTML = t.map(function (x) { return '<div style="' + (x.indexOf("⚠️") === 0 ? "color:var(--critico)" : "") + '">' + esc(x) + "</div>"; }).join("");
    }
    $("#rr-add", el).onclick = function () {
      var jm = A.janela('<div class="duas"><div><label for="ex-v">Valor (R$)</label><input id="ex-v" inputmode="decimal"></div><div><label for="ex-d">Data</label><input id="ex-d" type="date" value="' + hoje() + '"></div></div><div class="duas"><div><label for="ex-f">Forma</label><select id="ex-f">' + FORMAS.map(function (f) { return "<option>" + f + "</option>"; }).join("") + '</select></div><div><label for="ex-i">ID da transação (opcional)</label><input id="ex-i" maxlength="60"></div></div><p class="peq mudo">À mão não tem comprovante anexado. Em dinheiro, o ID pode ficar em branco.</p><div class="acoes"><button class="prim" id="ex-ok">Adicionar</button><button id="ex-x">Cancelar</button></div>', { titulo: "➕ Outro pagamento", fixa: true });
      $("#ex-x", jm.el).onclick = function () { jm.fechar(); };
      $("#ex-ok", jm.el).onclick = function () {
        var v = A.lerNumero($("#ex-v", jm.el).value) || 0, d = $("#ex-d", jm.el).value, f = $("#ex-f", jm.el).value, id = $("#ex-i", jm.el).value.trim().toUpperCase();
        if (!(v > 0)) return A.avisar("Informe o valor.", "erro");
        if (!d) return A.avisar("Informe a data.", "erro");
        if (id && jaTem(id)) return A.avisar("Este ID de transação já está neste relatório.", "erro");
        var u = id ? repasseUsado(id, it, chave) : null; if (u) return A.avisar("Este ID já foi usado em " + u.it.cliente + ".", "erro");
        extras.push({ valor: v, data: d, forma: f, comp_id: id, comp: "", recebedor: "" });
        jm.fechar(); pintaEx(); aviso();
      };
    };
    function pintaAss() {
      var a = rp.assinado; $("#rr-ass", el).innerHTML = a ? '✅ <b>Documento oficial = o assinado</b>, anexado em ' + esc(A.dataSimples(String(a.em || "").slice(0, 10))) + ' (' + esc(a.nome || "arquivo") + ') <button class="peq" id="rr-vass">👁 Ver</button> <button class="peq perigo" id="rr-xass">🗑 Remover</button>' : "Ainda sem o documento assinado.";
      if (a) {
        $("#rr-vass", el).onclick = function () { urlComp(a.c).then(function (u) { if (u) window.open(u, "_blank"); else A.avisar("Não consegui abrir o arquivo.", "erro"); }); };
        $("#rr-xass", el).onclick = function () { (function (ok) { if (!ok) return; var ant = it.repasses; it.repasses = Object.assign({}, it.repasses); it.repasses[chave] = Object.assign({}, it.repasses[chave], { assinado: null }); gravar().then(function () { rp.assinado = null; pintaAss(); }, function (e) { it.repasses = ant; A.avisar(A.msgErro(e), "erro"); }); })(A.confirmar("Remover o documento assinado deste relatório?")); };
      }
    }
    function pintaDig() {
      var a = rp.assin; $("#rr-dig", el).innerHTML = a ? '✅ ' + esc(primeiro(pt.nome)) + ' assinou na tela em ' + esc(A.data(new Date(a.em))) + ' (a assinatura sai no PDF). <button class="peq" id="rr-xdig">🗑 Refazer</button>' : "Sem assinatura na tela.";
      if (a) $("#rr-xdig", el).onclick = function () { var ant = it.repasses; it.repasses = Object.assign({}, it.repasses); it.repasses[chave] = Object.assign({}, it.repasses[chave], { assin: null }); gravar().then(function () { rp.assin = null; pintaDig(); }, function (e) { it.repasses = ant; A.avisar(A.msgErro(e), "erro"); }); };
    }
    pintaAss(); pintaDig(); pintaEx();
    $("#rr-tela", el).onclick = function () {
      guardar().then(function () {
        var jj = A.janela('<p class="peq mudo" style="margin-top:0">' + esc(pt.nome) + ", assine no quadro abaixo (dedo no celular, mouse ou caneta no computador).</p>" +
          '<canvas id="as-cv" width="720" height="260" style="width:100%;max-width:720px;height:auto;aspect-ratio:720/260;background:#fff;border:2px dashed #94a3b8;border-radius:8px;touch-action:none;display:block"></canvas>' +
          '<div class="acoes"><button class="prim" id="as-ok">✔ Confirmar assinatura</button><button id="as-lp">🧹 Limpar</button><button id="as-x">Cancelar</button></div>', { titulo: "✍️ Assinatura de " + pt.nome, fixa: true });
        var cv = $("#as-cv", jj.el), cx = cv.getContext("2d"), desenhando = false, tocou = false, ult = null;
        function ini() { cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.strokeStyle = "#111"; cx.lineWidth = 3; cx.lineCap = "round"; cx.lineJoin = "round"; tocou = false; }
        function pos(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; }
        ini();
        cv.onpointerdown = function (e) { e.preventDefault(); desenhando = true; ult = pos(e); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* sem captura */ } cx.beginPath(); cx.moveTo(ult.x, ult.y); cx.lineTo(ult.x + 0.1, ult.y + 0.1); cx.stroke(); tocou = true; };
        cv.onpointermove = function (e) { if (!desenhando) return; e.preventDefault(); var q = pos(e); cx.beginPath(); cx.moveTo(ult.x, ult.y); cx.lineTo(q.x, q.y); cx.stroke(); ult = q; };
        cv.onpointerup = cv.onpointercancel = function () { desenhando = false; };
        $("#as-lp", jj.el).onclick = ini; $("#as-x", jj.el).onclick = function () { jj.fechar(); };
        $("#as-ok", jj.el).onclick = function () {
          if (!tocou) { A.avisar("Faça a assinatura no quadro antes de confirmar.", "erro"); return; }
          var b2 = this; A.ocupado(b2, true, "Guardando...");
          cv.toBlob(function (bl) {
            var cam = "admin/combinado/" + it.id + "/" + chave + "-assinatura-" + A.uuid() + ".png";
            P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: "image/png" })).then(function () {
              var ant = it.repasses; it.repasses = Object.assign({}, it.repasses); var em = new Date().toISOString();
              it.repasses[chave] = Object.assign({}, it.repasses[chave], { assin: { c: cam, em: em } });
              return gravar().then(function () { rp.assin = it.repasses[chave].assin; }, function (e) { it.repasses = ant; throw e; });
            }).then(function () { jj.fechar(); pintaDig(); A.avisar("Assinatura guardada. Ela sai no PDF.", "ok"); }).catch(function (e) { A.ocupado(b2, false); A.avisar("Não guardei a assinatura: " + A.msgErro(e), "erro"); });
          }, "image/png");
        };
      }).catch(function (e) { A.avisar(A.msgErro(e), "erro"); });
    };
    $("#rr-assf", el).onchange = function () {
      var f = this.files && this.files[0]; this.value = ""; if (!f) return;
      if (f.size > 15 * 1024 * 1024) { A.avisar("Arquivo grande demais (máx. 15 MB).", "erro"); return; }
      var pdf = /pdf/i.test(f.type) || /\.pdf$/i.test(f.name);
      $("#rr-st", el).textContent = "⬆️ Guardando o documento assinado...";
      guardar().then(function () {
        var pre = pdf ? Promise.resolve(f) : A.prepararFoto(f, [], 2200), cam = "admin/combinado/" + it.id + "/" + chave + "-assinado-" + A.uuid() + (pdf ? ".pdf" : ".jpg");
        return pre.then(function (bl) { return P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: pdf ? "application/pdf" : "image/jpeg" })); }).then(function () {
          var ant = it.repasses, velho = it.repasses[chave] && it.repasses[chave].assinado; it.repasses = Object.assign({}, it.repasses); it.repasses[chave] = Object.assign({}, it.repasses[chave], { assinado: { c: cam, nome: f.name || "assinado", em: new Date().toISOString() } });
          return gravar().then(function () {
            rp.assinado = it.repasses[chave].assinado;
            if (velho && velho.c) { try { Promise.resolve(P.sb.storage.from("fotos").remove([velho.c])).catch(function () {}); } catch (e0) { /* o arquivo antigo some do serviço de qualquer forma */ } }   // o assinado anterior é substituído
          }, function (e) { it.repasses = ant; throw e; });
        });
      }).then(function () { $("#rr-st", el).textContent = ""; pintaAss(); A.avisar("Documento assinado guardado: ele passa a ser o documento oficial deste repasse (substitui o anterior).", "ok"); $("#rr-vass", el) && $("#rr-vass", el).click(); }).catch(function (e) { $("#rr-st", el).textContent = ""; A.avisar("Não guardei: " + A.msgErro(e), "erro"); });
    };
    var usaveis = outros.filter(function (o) { return o.r.comp_id || o.r.comp; });
    if ($("#rr-mesmo", el)) $("#rr-mesmo", el).onchange = function () {
      var o = usaveis[Number(this.value)]; if (!o) return;
      rp.comp = o.r.comp || ""; rp.comp_id = o.r.comp_id || ""; rp.recebedor = o.r.recebedor || ""; rp.junto = true; nova = null;
      $("#rr-id", el).value = rp.comp_id; $("#rr-data", el).value = o.r.data; $("#rr-forma", el).value = o.r.forma || "Pix";
      $("#rr-val", el).value = String(parte).replace(".", ",");
      aviso(); A.avisar("Usando o mesmo comprovante. O valor é a parte deste serviço (" + din(parte) + "): ajuste se precisar.", "ok");
    };
    $("#rr-val", el).oninput = function () { valorManual = true; aviso(); }; pintaCalc(); aviso();
    if ($("#rr-imp", el)) $("#rr-imp", el).oninput = function () { rp.imp_pct = A.lerNumero(this.value) || 0; pintaCalc(); aviso(); };
    $("#rr-mo-man", el).onclick = function () {
      var jm = A.janela('<label>Funcionário</label><input id="mm-n" maxlength="120"><div class="duas"><div><label>Valor (R$)</label><input id="mm-v" inputmode="decimal"></div><div><label>Data</label><input id="mm-d" type="date" value="' + hoje() + '"></div></div><label>Forma</label><select id="mm-f"><option>Pix</option><option>Depósito</option><option>Dinheiro</option></select><p class="peq mudo">À mão não tem comprovante anexado. Prefira lançar em 💰 Pagamentos e escolher aqui.</p><div class="acoes"><button class="prim" id="mm-ok">Adicionar</button><button id="mm-x">Cancelar</button></div>', { titulo: "✍️ Mão de obra à mão", fixa: true });
      $("#mm-x", jm.el).onclick = jm.fechar;
      $("#mm-ok", jm.el).onclick = function () { var n = $("#mm-n", jm.el).value.trim(), v = A.lerNumero($("#mm-v", jm.el).value) || 0; if (!n || !(v > 0)) { A.avisar("Informe o nome e o valor.", "erro"); return; } rp.mo.push({ id: "", nome: n, valor: v, data: $("#mm-d", jm.el).value || hoje(), forma: $("#mm-f", jm.el).value, comp: "", id_trans: "" }); jm.fechar(); pintaCalc(); aviso(); };
    };
    $("#rr-mo-add", el).onclick = function () {
      var b2 = this; A.ocupado(b2, true, "Buscando...");
      Promise.resolve(P.sb.from("pagamentos").select("*").order("pago_em", { ascending: false }).limit(200)).then(function (r) {
        A.ocupado(b2, false); if (r.error) throw r.error;
        var fs = {}; ((P.S && P.S.funcionarios) || []).forEach(function (x) { fs[x.id] = x.nome; });
        var lista = (r.data || []).filter(function (g) { return g.funcionario_id; }).map(function (g) { return { g: g, nome: fs[g.funcionario_id] || g.favorecido || "Funcionário" }; });
        if (!lista.length) { A.avisar("Nenhum pagamento de funcionário lançado em 💰 Pagamentos.", "erro"); return; }
        var jl = A.janela('<input id="ml-q" placeholder="🔎 filtrar por nome" style="width:100%;margin-bottom:6px"><div id="ml-l" style="max-height:50vh;overflow:auto"></div><div class="acoes"><button class="prim" id="ml-ok">Usar os marcados</button><button id="ml-x">Cancelar</button></div>', { titulo: "👷 Pagamentos a funcionários", larga: true, fixa: true });
        function pinta() {
          var q = norm($("#ml-q", jl.el).value);
          $("#ml-l", jl.el).innerHTML = lista.filter(function (o) { return !q || norm(o.nome).indexOf(q) >= 0; }).map(function (o) { var ja = (rp.mo || []).some(function (m) { return m.id === o.g.id; }); return '<label class="linha" style="gap:8px;margin:3px 0;font-weight:400"><input type="checkbox" data-ml="' + o.g.id + '"' + (ja ? " checked disabled" : "") + "> " + esc(String(o.g.pago_em).slice(0, 10).split("-").reverse().join("/")) + " · <b>" + esc(o.nome) + "</b> · " + din(o.g.valor) + " · " + esc(o.g.forma || "") + (o.g.comprovante ? " · 📎" : " · sem comprovante") + "</label>"; }).join("") || '<div class="peq mudo">Nada encontrado.</div>';
        }
        pinta(); $("#ml-q", jl.el).oninput = pinta; $("#ml-x", jl.el).onclick = jl.fechar;
        $("#ml-ok", jl.el).onclick = function () {
          $$("[data-ml]:checked:not(:disabled)", jl.el).forEach(function (c2) { var o = lista.filter(function (z) { return z.g.id === c2.dataset.ml; })[0]; if (o) rp.mo.push({ id: o.g.id, nome: o.nome, valor: Number(o.g.valor) || 0, data: String(o.g.pago_em).slice(0, 10), forma: /especie|dinheiro/i.test(o.g.forma || "") ? "Dinheiro" : "Pix", comp: o.g.comprovante || "", id_trans: o.g.id_transacao || "" }); });
          jl.fechar(); pintaCalc(); aviso(); A.avisar("Confira o valor de cada pagamento que pertence a este serviço (dá para editar).", "ok");
        };
      }).catch(function (e) { A.ocupado(b2, false); A.avisar("Não consegui buscar os pagamentos: " + A.msgErro(e), "erro"); });
    };
    $("#rr-x", el).onclick = function () { j.fechar(); };
    if ($("#rr-del", el)) $("#rr-del", el).onclick = function () {
      if (!A.confirmar("Apagar o relatório de repasse" + (rp.numero ? " Nº " + nn(rp.numero) : "") + " de " + pt.nome + "? Valor, comprovante, mão de obra e assinatura guardados nele saem do serviço (o número não é reaproveitado). Depois dá para montar outro do zero.")) return;
      var b = this; A.ocupado(b, true, "Apagando...");
      var ant = it.repasses; it.repasses = Object.assign({}, it.repasses || {}); delete it.repasses[chave];
      gravar().then(function () { A.ocupado(b, false); j.fechar(); A.avisar("Relatório apagado.", "ok"); desenharAtual(); }, function (e) { it.repasses = ant; A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
    $("#rr-arq", el).onchange = function () {
      var fs = Array.prototype.slice.call(this.files || []); this.value = ""; if (!fs.length) return;
      if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) { A.avisar("Leitor de arquivos indisponível.", "erro"); return; }
      var lidos = [], recusados = [], n = 0;
      function jaTem(id) { return !!id && ((rp.comp_id && rp.comp_id === id) || ($("#rr-id", el).value.trim().toUpperCase() === id) || extras.some(function (x) { return x.comp_id === id; }) || lidos.some(function (x) { return x.id === id; })); }
      fs.reduce(function (cadeia, f) {
        return cadeia.then(function () {
          n++; $("#rr-st", el).textContent = "📖 Lendo o comprovante " + n + " de " + fs.length + "...";
          return window.AGE_PAG.lerArquivo(f).then(function (r) {
            var px = window.AGE_PAG.lerPix(r.texto || ""), id = px.id ? String(px.id).replace(/\s/g, "").toUpperCase() : idDeposito(r.texto || "");
            if (!px.valor && !id) { recusados.push(f.name + ": não parece um comprovante de pagamento"); return; }
            if (jaTem(id)) { recusados.push(f.name + ": já está neste relatório"); return; }
            var u = repasseUsado(id, it, chave); if (u) { recusados.push(f.name + ": já usado em " + u.it.cliente); return; }
            lidos.push({ valor: px.valor || 0, data: px.data || "", id: id || "", recebedor: px.recebedor || px.favorecido || px.destinatario || "", imagem: r.imagem || null, nome: f.name });
          }).catch(function (e) { recusados.push(f.name + ": " + A.msgErro(e)); });
        });
      }, Promise.resolve()).then(function () {
        $("#rr-st", el).textContent = "";
        lidos.sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); });
        var mainVazio = !$("#rr-id", el).value.trim() && !rp.comp && !nova;
        lidos.forEach(function (l, i) {
          if (i === 0 && mainVazio) {
            rp.junto = false;
            if (l.valor) $("#rr-val", el).value = String(l.valor).replace(".", ",");
            if (l.data) $("#rr-data", el).value = l.data;
            if (l.id) $("#rr-id", el).value = l.id;
            rp.recebedor = l.recebedor || ""; nova = l.imagem || null; valorManual = true;
          } else {
            extras.push({ valor: Number(l.valor) || 0, data: l.data || $("#rr-data", el).value || hoje(), forma: $("#rr-forma", el).value, comp_id: l.id, comp: "", img: l.imagem, recebedor: l.recebedor });
            valorManual = true;
          }
        });
        pintaEx(); aviso();
        var sv = lidos.filter(function (l) { return !l.id; }).length;
        if (lidos.length) A.avisar(lidos.length + " comprovante(s) lido(s). Confira valor, data e ID de cada um." + (sv ? " " + sv + " sem ID: digite o ID (impede usar o mesmo comprovante duas vezes)." : ""), sv ? "erro" : "ok");
        if (recusados.length) A.avisar("Não entraram: " + recusados.join("; "), "erro");
      });
    };
    function guardar() {
      var v = A.lerNumero($("#rr-val", el).value) || 0, d = $("#rr-data", el).value, id = $("#rr-id", el).value.trim().toUpperCase();
      if (!(v > 0)) return Promise.reject(new Error("Informe o valor repassado."));
      if (!d) return Promise.reject(new Error("Informe a data da transferência."));
      if (extras.some(function (x) { return !(Number(x.valor) > 0) || !x.data; })) return Promise.reject(new Error("Confira valor e data de cada pagamento extra."));
      var idsAll = [id].concat(extras.map(function (x) { return x.comp_id; })).filter(Boolean);
      if (idsAll.some(function (x, k) { return idsAll.indexOf(x) !== k; })) return Promise.reject(new Error("Dois pagamentos com o mesmo ID de transação."));
      var uEx = null; extras.forEach(function (x) { if (!uEx && x.comp_id) uEx = repasseUsado(x.comp_id, it, chave); }); if (uEx) return Promise.reject(new Error("Um dos IDs já foi usado em " + uEx.it.cliente + "."));
      var u = rp.junto && id && id === rp.comp_id ? null : repasseUsado(id, it, chave); if (u) return Promise.reject(new Error("Este ID de transação já foi usado."));
      var enviar = !nova ? Promise.resolve(rp.comp || "") : A.prepararFoto(nova, [], 1600).then(function (bl) {
        var cam = "admin/combinado/" + it.id + "/" + chave + "-" + A.uuid() + ".jpg";
        return P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: "image/jpeg" })).then(function () { return cam; });
      });
      return enviar.then(function (cam) {
        return Promise.all(extras.map(function (x) {
          if (!x.img) return Promise.resolve(x.comp || "");
          return A.prepararFoto(x.img, [], 1600).then(function (bl) { var cm = "admin/combinado/" + it.id + "/" + chave + "-" + A.uuid() + ".jpg"; return P.q(P.sb.storage.from("fotos").upload(cm, bl, { contentType: "image/jpeg" })).then(function () { return cm; }); });
        })).then(function (cams) { extras.forEach(function (x, k) { x.comp = cams[k]; delete x.img; }); return cam; });
      }).then(function (cam) {
        var ant = it.repasses; it.repasses = Object.assign({}, it.repasses || {});
        it.repasses[chave] = { extras: extras.map(function (x) { return { valor: r2(Number(x.valor)), data: x.data, forma: x.forma || "Pix", comp_id: x.comp_id || "", comp: x.comp || "", recebedor: x.recebedor || "" }; }), valor: r2(v + somaExtras()), data: d, forma: $("#rr-forma", el).value, comp_id: id, comp: cam, recebedor: rp.recebedor || "", assinado: rp.assinado || null, assin: rp.assin || null, junto: !!rp.junto, mo: (rp.mo || []).map(function (m) { return Object.assign({}, m); }), imp_pct: pt.k === "s" ? Number(rp.imp_pct) || 0 : 0, numero: rp.numero || null, em: new Date().toISOString() };
        return gravar().then(function () { rp = Object.assign({}, it.repasses[chave]); rp.valor = v; nova = null; pintaEx(); }, function (e) { it.repasses = ant; throw e; });
      });
    }
    $("#rr-sv", el).onclick = function () { var b = this; A.ocupado(b, true, "Salvando..."); guardar().then(function () { A.ocupado(b, false); A.avisar("Repasse guardado.", "ok"); aviso(); }).catch(function (e) { A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); }); };
    $("#rr-pdf", el).onclick = function () {
      if (rp.assinado && !A.confirmar("Já existe o documento ASSINADO anexado (é o oficial). Gerar o PDF de novo cria uma versão sem assinatura e NÃO altera o assinado guardado. Continuar?")) return;
      var b = this; A.ocupado(b, true, "Montando...");
      guardar().then(function () { var reg = it.repasses[chave]; return numerar([reg], "relatorio").then(function () { rp.numero = reg.numero; return pdfRepasse(it, pt, reg); }); }).then(function () { A.ocupado(b, false); }).catch(function (e) { A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
  }

  // ---------- relatório ÚNICO do repasse: vários serviços da mesma pessoa, um comprovante ----------
  function parteDe(it, pt) { var rp = (it.repasses || {})[pt.k + pt.id] || {}; return { c: calcRel(it, pt, rp), rp: rp }; }
  function relatorioJunto() {
    var mapa = {};
    cfg.itens.forEach(function (x) { (x.partes || []).forEach(function (pt) { var k = pt.k + pt.id; (mapa[k] = mapa[k] || { pt: pt, its: [] }).its.push(x); }); });
    var chaves = Object.keys(mapa);
    if (!chaves.length) { A.avisar("Nenhum serviço combinado tem sócio ou parceiro. Escolha em ✏️ Editar.", "erro"); return; }
    var j = A.janela('<p class="mudo peq" style="margin-top:0">Junte vários serviços da <b>mesma pessoa</b> num relatório só, com um comprovante só (um Pix que pagou tudo).</p>' +
      '<label for="rj-p">Pessoa</label><select id="rj-p">' + chaves.map(function (k) { return '<option value="' + esc(k) + '">' + (mapa[k].pt.k === "s" ? "👔 " : "🤝 ") + esc(mapa[k].pt.nome) + " (" + mapa[k].its.length + " serviço(s))</option>"; }).join("") + "</select>" +
      '<div id="rj-l" style="margin:8px 0"></div><div id="rj-tot" class="aviso" style="margin:6px 0"></div>' +
      '<div class="acoes" style="margin:6px 0"><label class="botao" style="cursor:pointer">📥 Ler comprovante da transferência (foto ou PDF)<input type="file" id="rj-arq" class="oculto" accept="image/*,.pdf,.docx,application/pdf"></label></div><div id="rj-st" class="peq mudo" aria-live="polite"></div>' +
      '<div class="duas"><div><label for="rj-val">Valor repassado (R$)</label><input id="rj-val" inputmode="decimal"></div><div><label for="rj-data">Data</label><input id="rj-data" type="date" value="' + hoje() + '"></div></div>' +
      '<div class="duas"><div><label for="rj-forma">Forma</label><select id="rj-forma">' + FORMAS.map(function (f) { return "<option>" + f + "</option>"; }).join("") + '</select></div><div><label for="rj-id">ID da transação</label><input id="rj-id" maxlength="60"></div></div>' +
      '<div id="rj-av" class="peq" style="margin:6px 0"></div><p class="peq mudo">⚠️ Confira antes de gerar. O comprovante fica guardado e vai anexado ao PDF. Cada serviço fica marcado como repassado.</p>' +
      '<div class="acoes"><button class="prim" id="rj-pdf">📄 Gerar relatório único (PDF)</button><button id="rj-tela">✍️ Assinar na tela e gerar o PDF</button><button id="rj-x">Fechar</button></div><div id="rj-ass" class="peq" style="margin:6px 0"></div>', { titulo: "📄 Relatório único do repasse", larga: true, fixa: true });
    var el = j.el, sel = {}, nova = null, recebedor = "", valorManual = false, lista = [];
    function chave() { return $("#rj-p", el).value; }
    function pintar() {
      var m = mapa[chave()], pt = m.pt; lista = m.its.slice();
      $("#rj-l", el).innerHTML = lista.map(function (x) {
        var d = parteDe(x, pt), ja = (x.repasses || {})[chave()];
        if (!(x.id in sel)) sel[x.id] = !(ja && ja.valor);
        return '<label class="linha" style="gap:8px;margin:4px 0;font-weight:400;align-items:flex-start"><input type="checkbox" data-rj="' + x.id + '"' + (sel[x.id] ? " checked" : "") + '> <span><b>' + esc(x.cliente) + "</b> · " + esc(String(x.servico).slice(0, 70)) + "<br><span class=\"peq mudo\">Serviço " + din(x.total) + " · " + (Number(pt.fixo) > 0 ? "valor fixo " + din(pt.fixo) : pctTxt(pt.pct) + "%") + " · parte <b>" + din(d.c.parte) + "</b>" + (ja && ja.valor ? " · já tem repasse de " + din(ja.valor) + (ja.grupo ? " (em relatório único)" : "") : "") + "</span></span></label>";
      }).join("");
      $$("[data-rj]", el).forEach(function (cb) { cb.onchange = function () { sel[cb.dataset.rj] = cb.checked; total(); }; });
      total();
    }
    function escolhidos() { return lista.filter(function (x) { return sel[x.id]; }); }
    function soma() { var pt = mapa[chave()].pt; return r2(escolhidos().reduce(function (t, x) { return t + parteDe(x, pt).c.parte; }, 0)); }
    function total() { var sm = soma(); $("#rj-tot", el).innerHTML = escolhidos().length + " serviço(s) · soma das partes: <b>" + din(sm) + "</b>"; if (!valorManual) $("#rj-val", el).value = sm ? String(sm).replace(".", ",") : ""; aviso(); }
    function aviso() {
      var v = A.lerNumero($("#rj-val", el).value) || 0, sm = soma(), pt = mapa[chave()].pt, t = [];
      if (v > 0 && Math.abs(v - sm) > 0.009) t.push("⚠️ O valor repassado (" + din(v) + ") é diferente da soma das partes (" + din(sm) + ").");
      if (recebedor && !mesmoNome(recebedor, pt.nome)) t.push("⚠️ O comprovante mostra o recebedor “" + recebedor + "”, que não bate com " + pt.nome + ". Confirme que é a conta dele(a).");
      t.push(nova ? "📎 Comprovante anexado." : "Sem comprovante anexado (o relatório sai sem a página do comprovante).");
      $("#rj-av", el).innerHTML = t.map(function (x) { return '<div style="' + (x.indexOf("⚠️") === 0 ? "color:var(--critico)" : "") + '">' + esc(x) + "</div>"; }).join("");
    }
    $("#rj-p", el).onchange = function () { sel = {}; pintar(); };
    $("#rj-val", el).oninput = function () { valorManual = true; aviso(); };
    $("#rj-x", el).onclick = function () { j.fechar(); };
    $("#rj-arq", el).onchange = function () {
      var f = this.files && this.files[0]; this.value = ""; if (!f) return;
      $("#rj-st", el).textContent = "📖 Lendo o comprovante...";
      window.AGE_PAG.lerArquivo(f).then(function (r) {
        var px = window.AGE_PAG.lerPix(r.texto || ""), id = px.id ? String(px.id).replace(/\s/g, "").toUpperCase() : idDeposito(r.texto || "");
        $("#rj-st", el).textContent = "";
        if (px.valor) { $("#rj-val", el).value = String(px.valor).replace(".", ","); valorManual = true; }
        if (px.data) $("#rj-data", el).value = px.data;
        if (id) $("#rj-id", el).value = id;
        recebedor = px.recebedor || px.favorecido || px.destinatario || "";
        if (r.imagem) nova = r.imagem; else A.avisar("Li os dados, mas não consegui guardar a imagem do comprovante.", "erro");
        aviso(); A.avisar(id ? "Comprovante lido. Confira os campos." : "Comprovante lido, mas não achei o ID: digite-o (impede usar o mesmo comprovante duas vezes).", id ? "ok" : "erro");
      }).catch(function (e) { $("#rj-st", el).textContent = ""; A.avisar("Não consegui ler: " + A.msgErro(e) + ". Digite os dados.", "erro"); });
    };
    function salvarJunto() {
      var m = mapa[chave()], pt = m.pt, its = escolhidos(), v = A.lerNumero($("#rj-val", el).value) || 0, d = $("#rj-data", el).value, id = $("#rj-id", el).value.trim().toUpperCase(), k = chave();
      if (its.length < 1) return Promise.reject(new Error("Marque ao menos um serviço."));
      if (!(v > 0)) return Promise.reject(new Error("Informe o valor repassado."));
      if (!d) return Promise.reject(new Error("Informe a data da transferência."));
      var gid = k + ":" + its.map(function (x) { return x.id; }).sort().join(",");
      if (id) { var usado = null; cfg.itens.forEach(function (x) { Object.keys(x.repasses || {}).forEach(function (kk) { var rr = x.repasses[kk]; if (rr && rr.comp_id === id && rr.grupo !== gid && !(rr.junto && sel[x.id] && kk === k)) usado = x; }); }); if (!usado) usado = compUsado(id); if (usado) return Promise.reject(new Error("Este comprovante já foi usado (" + (usado.it ? usado.it.cliente : usado.cliente) + ").")); }
      var enviar = !nova ? Promise.resolve("") : A.prepararFoto(nova, [], 1600).then(function (bl) { var cam = "admin/combinado/junto/" + A.uuid() + ".jpg"; return P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: "image/jpeg" })).then(function () { return cam; }); });
      return enviar.then(function (cam) {
        cfg.relatorios_juntos = cfg.relatorios_juntos || [];
        var reg = cfg.relatorios_juntos.filter(function (z) { return z.gid === gid; })[0];
        if (!reg) { reg = { gid: gid, pessoa: { k: pt.k, id: pt.id, nome: pt.nome }, em: new Date().toISOString() }; cfg.relatorios_juntos = cfg.relatorios_juntos.concat([reg]); }
        reg.itens = its.map(function (x) { return { id: x.id, parte: parteDe(x, pt).c.parte }; }); reg.valor = v; reg.data = d; reg.forma = $("#rj-forma", el).value; reg.comp_id = id; if (cam) reg.comp = cam; nova = null; reg.recebedor = recebedor || reg.recebedor || ""; reg.atualizado_em = new Date().toISOString();
        its.forEach(function (x) { var pe = parteDe(x, pt); x.repasses = Object.assign({}, x.repasses || {}); x.repasses[k] = Object.assign({}, pe.rp, { valor: pe.c.parte, data: d, forma: reg.forma, comp_id: id, comp: reg.comp || "", recebedor: reg.recebedor, junto: true, grupo: gid }); });
        return gravar().then(function () { return numerar([reg], "relatorio"); }).then(function () { return { reg: reg, pt: pt, its: its }; });
      });
    }
    $("#rj-pdf", el).onclick = function () {
      var b = this; A.ocupado(b, true, "Montando...");
      salvarJunto().then(function (o) { return pdfJunto(o.reg, o.pt, o.its).then(function () { A.ocupado(b, false); A.avisar("Relatório único nº " + nn(o.reg.numero) + " gerado e repasses marcados.", "ok"); desenharAtual(); }); }).catch(function (e) { A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
    $("#rj-tela", el).onclick = function () {
      var b = this; A.ocupado(b, true, "Guardando...");
      salvarJunto().then(function (o) {
        A.ocupado(b, false);
        var jj = A.janela('<p class="peq mudo" style="margin-top:0">' + esc(o.pt.nome) + ", assine no quadro abaixo (dedo no celular, mouse ou caneta no computador). A assinatura sai no PDF do relatório único.</p>" +
          '<canvas id="as-cv" width="720" height="260" style="width:100%;max-width:720px;height:auto;aspect-ratio:720/260;background:#fff;border:2px dashed #94a3b8;border-radius:8px;touch-action:none;display:block"></canvas>' +
          '<div class="acoes"><button class="prim" id="as-ok">✔ Confirmar e gerar o PDF</button><button id="as-lp">🧹 Limpar</button><button id="as-x">Cancelar</button></div>', { titulo: "✍️ Assinatura de " + o.pt.nome, fixa: true });
        var cv = $("#as-cv", jj.el), cx = cv.getContext("2d"), desenhando = false, tocou = false, ult = null;
        function ini() { cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.strokeStyle = "#111"; cx.lineWidth = 3; cx.lineCap = "round"; cx.lineJoin = "round"; tocou = false; }
        function pos(e) { var rc = cv.getBoundingClientRect(); return { x: (e.clientX - rc.left) * cv.width / rc.width, y: (e.clientY - rc.top) * cv.height / rc.height }; }
        ini();
        cv.onpointerdown = function (e) { e.preventDefault(); desenhando = true; ult = pos(e); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* sem captura */ } cx.beginPath(); cx.moveTo(ult.x, ult.y); cx.lineTo(ult.x + 0.1, ult.y + 0.1); cx.stroke(); tocou = true; };
        cv.onpointermove = function (e) { if (!desenhando) return; e.preventDefault(); var q = pos(e); cx.beginPath(); cx.moveTo(ult.x, ult.y); cx.lineTo(q.x, q.y); cx.stroke(); ult = q; };
        cv.onpointerup = cv.onpointercancel = function () { desenhando = false; };
        $("#as-lp", jj.el).onclick = ini; $("#as-x", jj.el).onclick = function () { jj.fechar(); };
        $("#as-ok", jj.el).onclick = function () {
          if (!tocou) { A.avisar("Faça a assinatura no quadro antes de confirmar.", "erro"); return; }
          var b2 = this; A.ocupado(b2, true, "Guardando...");
          cv.toBlob(function (bl) {
            var cam = "admin/combinado/junto/assinatura-" + A.uuid() + ".png", velha = o.reg.assin && o.reg.assin.c;
            P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: "image/png" })).then(function () {
              o.reg.assin = { c: cam, em: new Date().toISOString() };
              return gravar();
            }).then(function () {
              if (velha) { try { Promise.resolve(P.sb.storage.from("fotos").remove([velha])).catch(function () {}); } catch (e0) { /* arquivo antigo */ } }
              jj.fechar(); return pdfJunto(o.reg, o.pt, o.its);
            }).then(function () { A.avisar("Assinatura guardada e PDF gerado com ela.", "ok"); pintaAssJ(); desenharAtual(); }).catch(function (e) { A.ocupado(b2, false); A.avisar("Não guardei a assinatura: " + A.msgErro(e), "erro"); });
          }, "image/png");
        };
      }).catch(function (e) { A.ocupado(b, false); A.avisar(A.msgErro(e), "erro"); });
    };
    function pintaAssJ() {
      var rg = (cfg.relatorios_juntos || []).filter(function (z) { return z.gid === (chave() + ":" + escolhidos().map(function (x) { return x.id; }).sort().join(",")); })[0];
      $("#rj-ass", el).innerHTML = rg && rg.assin ? "✅ " + esc(primeiro(mapa[chave()].pt.nome)) + " assinou na tela em " + esc(A.data(new Date(rg.assin.em))) + " (a assinatura sai no PDF). Assinar de novo substitui." : "Sem assinatura na tela.";
    }
    $("#rj-p", el).addEventListener("change", pintaAssJ); el.addEventListener("change", function (e) { if (e.target && e.target.getAttribute && e.target.getAttribute("data-rj")) pintaAssJ(); });
    pintaAssJ();
    pintar();
  }
  function pdfJunto(reg, pt, its) {
    return Promise.all([P.carregarJsPdf(), urlComp(reg.comp).then(imagemUrl), reg.assin ? urlComp(reg.assin.c).then(imagemUrl) : Promise.resolve(null)]).then(function (r) {
      var JsPDF = r[0], im = r[1], ass = r[2], E = A.CFG.EMPRESA || {}, doc = new JsPDF({ unit: "mm", format: "a4" }), L = 15, R = 195, y = 20, totalPartes = 0;
      var f = function (st, t) { doc.setFont("helvetica", st); doc.setFontSize(t); };
      var esp = function (a) { if (y + a > 275) { doc.addPage(); y = 20; } };
      var linha = function (rot, v, forte) { esp(8); f(forte ? "bold" : "normal", forte ? 12 : 10.5); doc.text(tx(rot), L + 1, y); doc.text(tx(v), R - 1, y, { align: "right" }); y += forte ? 7.5 : 6; };
      var titulo = function (t) { esp(14); y += 3; f("bold", 11); doc.setTextColor(20, 50, 92); doc.text(tx(t), L, y); y += 2; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.4); doc.line(L, y, R, y); y += 6; doc.setTextColor(20, 20, 20); };
      f("bold", 16); doc.setTextColor(20, 50, 92); doc.text(tx(E.nome || "AGE Eletrica e Pintura"), L, y);
      f("bold", 12); doc.setTextColor(20, 20, 20); doc.text("RELATORIO DE REPASSE N\u00ba " + nn(reg.numero), R, y, { align: "right" });
      f("normal", 9); var yi = y + 6; [E.documento, E.telefone, E.email].filter(Boolean).forEach(function (l) { doc.text(tx(l), L, yi); yi += 4.5; });
      doc.text("Emitido em " + A.data(new Date()), R, y + 6, { align: "right" });
      y = Math.max(yi, y + 12) + 2; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.8); doc.line(L, y, R, y); y += 8;
      f("normal", 11); doc.text(tx("Para: " + pt.nome + (pt.k === "s" ? " (socio)" : " (parceiro)") + " - " + its.length + " servico(s)"), L, y); y += 6;
      var somaServ = r2(its.reduce(function (t, x) { return t + Number(x.total || 0); }, 0)), somaMo = r2(its.reduce(function (t, x) { return t + parteDe(x, pt).c.mo; }, 0)), somaImp = r2(its.reduce(function (t, x) { return t + parteDe(x, pt).c.imp; }, 0)), somaPartes = r2(its.reduce(function (t, x) { return t + parteDe(x, pt).c.parte; }, 0));
      titulo("Resumo dos " + its.length + " servicos");
      its.forEach(function (x, i) { linha((i + 1) + ". " + String(x.cliente).slice(0, 38) + " - " + String(x.servico).slice(0, 40), din(x.total)); });
      linha("VALOR TOTAL DOS " + its.length + " SERVICOS", din(somaServ), true);
      linha("Mao de obra de funcionarios", somaMo ? "- " + din(somaMo) : "nenhuma");
      if (!somaMo) { f("normal", 9.5); doc.setTextColor(90, 90, 90); var nf = doc.splitTextToSize("Os servicos foram executados sem funcionarios: nao houve pagamento de mao de obra a descontar.", R - L - 2); doc.text(nf, L + 1, y); y += nf.length * 4.5 + 1; doc.setTextColor(20, 20, 20); }
      if (somaImp) linha("Imposto descontado", "- " + din(somaImp));
      linha("Sua parte nos " + its.length + " servicos", din(somaPartes), true);
      if (pt.k === "p") { f("normal", 9.5); doc.setTextColor(60, 60, 60); var cl2 = doc.splitTextToSize(tx(CLAUSULA), R - L - 2); doc.text(cl2, L + 1, y + 1); y += cl2.length * 4.5 + 3; doc.setTextColor(0, 0, 0); }
      its.forEach(function (it, i) {
        var pe = parteDe(it, pt), cc = pe.c; totalPartes = r2(totalPartes + cc.parte);
        titulo("Servico " + (i + 1) + " de " + its.length);
        linha("Cliente", it.cliente);
        f("normal", 10.5); var sv = doc.splitTextToSize(tx("Servico: " + it.servico), R - L - 2); esp(sv.length * 5 + 4); doc.text(sv, L + 1, y); y += sv.length * 5 + 2;
        linha("Valor combinado com o cliente", din(it.total), true);
        linha("Entrada combinada", Number(it.pct_entrada) > 0 ? String(it.pct_entrada).replace(".", ",") + "% = " + din(it.total * it.pct_entrada / 100) : "sem entrada");
        linha("Recebido do cliente", din(recebido(it)) + (it.quitado_em ? " (quitado)" : " (saldo " + din(saldo(it)) + ")"));
        if (cc.mo) linha("(-) Mao de obra paga", din(cc.mo));
        if (cc.imp) linha("(-) Imposto (" + String(cc.pcImp).replace(".", ",") + "%)", din(cc.imp));
        if (cc.mo || cc.imp) linha("Valor liquido", din(cc.liq));
        linha(cc.fixo ? "Valor fixo combinado" : "Percentual combinado", cc.fixo ? din(cc.base) : pctTxt(pt.pct) + (cc.mo || cc.imp ? "% do liquido" : "% do valor total"));
        if (cc.desc) { linha("(-) Desconto", din(cc.desc)); f("normal", 9.5); doc.setTextColor(60, 60, 60); var dmo = doc.splitTextToSize(tx("Motivo do desconto (acordado): " + String(cc.descMotivo || "erro no orcamento")), R - L - 2); esp(dmo.length * 4.5 + 3); doc.text(dmo, L + 1, y + 1); y += dmo.length * 4.5 + 3; doc.setTextColor(0, 0, 0); }
        linha("Sua parte neste servico", din(cc.parte), true);
      });
      titulo("Repasse feito pela AGE (um so comprovante)");
      linha("Soma das partes", din(totalPartes), true);
      linha("Data da transferencia", A.dataSimples(reg.data));
      linha("Forma", reg.forma || "-");
      if (reg.comp_id) linha("ID da transacao", reg.comp_id);
      linha("Valor transferido", din(reg.valor), true);
      var dif = r2(reg.valor - totalPartes); if (Math.abs(dif) > 0.009) linha(dif < 0 ? "Falta repassar" : "Repassado a mais", din(Math.abs(dif))); else linha("Situacao", "Partes repassadas integralmente");
      esp(62); y += 4; f("normal", 10); var dec = doc.splitTextToSize(tx("Declaro que recebi da " + (E.nome || "AGE") + " a quantia de " + din(reg.valor) + ", em " + A.dataSimples(reg.data) + ", referente a minha parte dos " + its.length + " servicos acima, conforme este relatorio."), R - L - 2); doc.text(dec, L + 1, y); y += dec.length * 5 + 4;
      f("normal", 10); doc.text("Local e data: ____________________, ____ / ____ / ________", L + 1, y); y += 24;
      if (ass) { var ka = Math.min(60 / ass.w, 22 / ass.h); doc.addImage(ass.data, "JPEG", R - 82 + (82 - ass.w * ka) / 2, y - ass.h * ka - 1, ass.w * ka, ass.h * ka, undefined, "FAST"); }
      doc.setDrawColor(120); doc.setLineWidth(0.3); doc.line(L, y, L + 82, y); doc.line(R - 82, y, R, y); y += 5; f("normal", 9);
      doc.text(tx(E.nome || "AGE"), L, y); doc.text(tx(pt.nome), R - 82, y); y += 4.5; doc.setTextColor(110, 110, 110); doc.text("Pagador", L, y); doc.text(pt.k === "s" ? "Socio - recebedor" : "Parceiro - recebedor", R - 82, y); if (ass && reg.assin) { y += 4; doc.setFontSize(7.5); doc.text(tx("Assinado na tela em " + A.data(new Date(reg.assin.em))), R - 82, y); } doc.setTextColor(20, 20, 20);
      f("normal", 7.5); doc.setTextColor(110, 110, 110); doc.text(tx("Relatorio de controle - nao substitui nota fiscal." + (reg.comp ? " Comprovante da transferencia em anexo." : " Sem comprovante anexado.")), L, 288);
      if (im) { doc.addPage(); f("bold", 12); doc.setTextColor(20, 50, 92); doc.text("Anexo - comprovante da transferencia", L, 18); f("normal", 10); doc.setTextColor(20, 20, 20); doc.text(tx(A.dataSimples(reg.data) + " - " + (reg.forma || "") + " - " + din(reg.valor) + " - " + pt.nome), L, 25); var k = Math.min((R - L) / im.w, 245 / im.h); doc.addImage(im.data, "JPEG", L, 30, im.w * k, im.h * k, undefined, "FAST"); }
      else if (reg.comp) { doc.addPage(); f("normal", 10); doc.text("Nao foi possivel carregar a imagem do comprovante.", L, 25); }
      return doc.output("blob");
    }).then(function (blob) {
      entregarPdf(blob, "Relatorio-repasse-unico-" + (norm(pt.nome).replace(/ /g, "-") || "pessoa") + "-" + reg.data + ".pdf", "👁 Prévia — relatório único para " + pt.nome, "Relatório do repasse - " + pt.nome + " - " + empresaNome(), { rotuloEnviar: "📤 Enviar ao sócio/parceiro" });
    });
  }
  function pdfRepasse(it, pt, rp) {
    return Promise.all([P.carregarJsPdf(), urlComp(rp.comp).then(imagemUrl), rp.assin ? urlComp(rp.assin.c).then(imagemUrl) : Promise.resolve(null), Promise.all((rp.mo || []).map(function (m) { return m.comp ? urlComp(m.comp).then(imagemUrl) : Promise.resolve(null); })), Promise.all((rp.extras || []).map(function (x) { return x.comp ? urlComp(x.comp).then(imagemUrl) : Promise.resolve(null); }))]).then(function (r) {
      var JsPDF = r[0], im = r[1], ass = r[2], imsMo = r[3], imsEx = r[4], E = A.CFG.EMPRESA || {}, doc = new JsPDF({ unit: "mm", format: "a4" }), L = 15, R = 195, y = 20, cc = calcRel(it, pt, rp), parte = cc.parte;
      var f = function (st, t) { doc.setFont("helvetica", st); doc.setFontSize(t); };
      var esp = function (a) { if (y + a > 275) { doc.addPage(); y = 20; } };
      var linha = function (rot, v, forte) { esp(8); f(forte ? "bold" : "normal", forte ? 12 : 10.5); doc.text(tx(rot), L + 1, y); doc.text(tx(v), R - 1, y, { align: "right" }); y += forte ? 7.5 : 6; };
      var titulo = function (t) { esp(14); y += 3; f("bold", 11); doc.setTextColor(20, 50, 92); doc.text(tx(t), L, y); y += 2; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.4); doc.line(L, y, R, y); y += 6; doc.setTextColor(20, 20, 20); };
      f("bold", 16); doc.setTextColor(20, 50, 92); doc.text(tx(E.nome || "AGE Eletrica e Pintura"), L, y);
      f("bold", 12); doc.setTextColor(20, 20, 20); doc.text("RELATORIO DE REPASSE N\u00ba " + nn(rp.numero), R, y, { align: "right" });
      f("normal", 9); var yi = y + 6; [E.documento, E.telefone, E.email].filter(Boolean).forEach(function (l) { doc.text(tx(l), L, yi); yi += 4.5; });
      doc.text("Emitido em " + A.data(new Date()), R, y + 6, { align: "right" });
      y = Math.max(yi, y + 12) + 2; doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.8); doc.line(L, y, R, y); y += 8;
      f("normal", 11); doc.text(tx("Para: " + pt.nome + (pt.k === "s" ? " (socio)" : " (parceiro)")), L, y); y += 6;
      titulo("O que foi combinado");
      linha("Cliente", it.cliente);
      f("normal", 10.5); var sv = doc.splitTextToSize(tx("Servico: " + it.servico), R - L - 2); esp(sv.length * 5 + 4); doc.text(sv, L + 1, y); y += sv.length * 5 + 2;
      if (pt.k === "s") {
      linha("Valor combinado com o cliente", din(it.total), true);
      linha("Entrada combinada", Number(it.pct_entrada) > 0 ? String(it.pct_entrada).replace(".", ",") + "% = " + din(it.total * it.pct_entrada / 100) : "sem entrada");
      titulo("Forma de pagamento do cliente");
      if (!(it.pagamentos || []).length) { f("normal", 10.5); doc.text("Nenhum pagamento do cliente registrado.", L + 1, y); y += 6; }
      (it.pagamentos || []).forEach(function (x) { linha(A.dataSimples(x.data) + " - " + (x.tipo === "entrada" ? "entrada" : x.tipo === "saldo" ? "saldo" : x.tipo === "total" ? "pagamento total" : "pagamento parcial") + (x.comp_id ? " (Pix)" : ""), din(x.valor)); });
      linha("Total recebido", din(recebido(it)), true);
      linha(it.quitado_em ? "Situacao" : "Saldo a receber do cliente", it.quitado_em ? "QUITADO em " + A.dataSimples(it.quitado_em) : din(saldo(it)));
      }
      if ((rp.mo || []).length) {
        titulo("Mao de obra paga aos funcionarios neste servico");
        rp.mo.forEach(function (m) { linha(m.nome + " - " + A.dataSimples(m.data) + " - " + (m.forma || "") + (m.comp ? " (comprovante em anexo)" : ""), din(m.valor)); });
        linha("Total de mao de obra", din(cc.mo), true);
      }
      titulo("Calculo da sua parte");
      if (!(pt.k === "p" && cc.fixo)) linha("Valor do servico", din(cc.bruto));   // parceiro com valor fixo: nao ve o valor total do servico (so a parte dele)
      if (cc.mo) linha("(-) Mao de obra paga", din(cc.mo));
      if (cc.imp) linha("(-) Imposto (" + String(cc.pcImp).replace(".", ",") + "% do servico)", din(cc.imp));
      if (cc.mo || cc.imp) linha("Valor liquido", din(cc.liq), true);
      linha(cc.fixo ? "Valor fixo combinado" : "Percentual combinado", cc.fixo ? din(cc.base) : pctTxt(pt.pct) + (cc.mo || cc.imp ? "% do valor liquido" : "% do valor total"));
      if (cc.desc) { linha("(-) Desconto", din(cc.desc)); f("normal", 9.5); doc.setTextColor(60, 60, 60); var dmo = doc.splitTextToSize(tx("Motivo do desconto (acordado): " + String(cc.descMotivo || "erro no orcamento")), R - L - 2); esp(dmo.length * 4.5 + 3); doc.text(dmo, L + 1, y + 1); y += dmo.length * 4.5 + 3; doc.setTextColor(0, 0, 0); }
      linha("Valor da sua parte", din(parte), true);
      if (pt.k === "p") { f("normal", 9.5); doc.setTextColor(60, 60, 60); var cl1 = doc.splitTextToSize(tx(CLAUSULA), R - L - 2); esp(cl1.length * 4.5 + 3); doc.text(cl1, L + 1, y + 1); y += cl1.length * 4.5 + 3; doc.setTextColor(0, 0, 0); }
      titulo("Repasse feito pela AGE");
      var ex = rp.extras || [], v1 = r2((Number(rp.valor) || 0) - ex.reduce(function (q, x) { return q + (Number(x.valor) || 0); }, 0)), ultData = ex.reduce(function (d, x) { return String(x.data) > String(d) ? x.data : d; }, rp.data); var priData = ex.reduce(function (d, x) { return String(x.data) < String(d) ? x.data : d; }, rp.data);
      if (ex.length) {
        linha("Pagamento 1 - " + A.dataSimples(rp.data) + " - " + fmForma(rp.forma), din(v1));
        if (rp.comp_id) { f("normal", 8.5); doc.setTextColor(90, 90, 90); doc.text(tx("ID da transacao: " + rp.comp_id), L + 4, y); y += 4.5; doc.setTextColor(20, 20, 20); }
        ex.forEach(function (x, k) { linha("Pagamento " + (k + 2) + " - " + A.dataSimples(x.data) + " - " + fmForma(x.forma), din(x.valor)); if (x.comp_id) { f("normal", 8.5); doc.setTextColor(90, 90, 90); doc.text(tx("ID da transacao: " + x.comp_id), L + 4, y); y += 4.5; doc.setTextColor(20, 20, 20); } });
        linha("Total pago (" + (ex.length + 1) + " pagamentos)", din(rp.valor), true);
      } else {
        linha("Data da transferencia", A.dataSimples(rp.data));
        linha("Forma", fmForma(rp.forma));
        if (rp.comp_id) linha("ID da transacao", rp.comp_id);
        linha(rp.forma === "Dinheiro" ? "Valor pago em especie" : "Valor transferido", din(rp.valor), true);
      }
      var dif = r2(rp.valor - parte); if (Math.abs(dif) > 0.009) linha(dif < 0 ? "Falta repassar" : "Repassado a mais", din(Math.abs(dif)));
      else linha("Situacao", "Parte repassada integralmente");
      esp(62); y += 4; f("normal", 10); var dec = doc.splitTextToSize(tx("Declaro que recebi da " + (E.nome || "AGE") + " a quantia de " + din(rp.valor) + ", em " + (ex.length ? "pagamentos de " + A.dataSimples(priData) + " a " + A.dataSimples(ultData) : A.dataSimples(rp.data)) + ", referente a minha parte do servico combinado com " + it.cliente + ", conforme este relatorio." + ((rp.forma === "Dinheiro" || ex.some(function (x) { return x.forma === "Dinheiro"; })) ? " Declaro ainda que " + (ex.length ? "parte do valor (ou todo ele)" : "o valor") + " foi pago em dinheiro (especie), sem comprovante bancario." : "")), R - L - 2); doc.text(dec, L + 1, y); y += dec.length * 5 + 4;
      f("normal", 10); doc.text("Local e data: ____________________, ____ / ____ / ________", L + 1, y); y += 24;
      if (ass) { var ka = Math.min(60 / ass.w, 22 / ass.h); doc.addImage(ass.data, "JPEG", R - 82 + (82 - ass.w * ka) / 2, y - ass.h * ka - 1, ass.w * ka, ass.h * ka, undefined, "FAST"); }
      doc.setDrawColor(120); doc.setLineWidth(0.3); doc.line(L, y, L + 82, y); doc.line(R - 82, y, R, y); y += 5; f("normal", 9);
      doc.text(tx(E.nome || "AGE"), L, y); doc.text(tx(pt.nome), R - 82, y); y += 4.5; doc.setTextColor(110, 110, 110); doc.text("Pagador", L, y); doc.text(pt.k === "s" ? "Socio - recebedor" : "Parceiro - recebedor", R - 82, y); if (ass && rp.assin) { y += 4; doc.setFontSize(7.5); doc.text(tx("Assinado na tela em " + A.data(new Date(rp.assin.em))), R - 82, y); } doc.setTextColor(20, 20, 20);
      f("normal", 7.5); doc.setTextColor(110, 110, 110); doc.text(tx("Relatorio de controle - nao substitui nota fiscal." + (rp.comp ? " Comprovante da transferencia em anexo." : " Sem comprovante anexado.")), L, 288);
      if (im) { doc.addPage(); f("bold", 12); doc.setTextColor(20, 50, 92); doc.text("Anexo - comprovante " + (ex.length ? "do pagamento 1" : "da transferencia"), L, 18); f("normal", 10); doc.setTextColor(20, 20, 20); doc.text(tx(A.dataSimples(rp.data) + " - " + (rp.forma || "") + " - " + din(ex.length ? v1 : rp.valor) + " - " + pt.nome), L, 25); var k = Math.min((R - L) / im.w, 245 / im.h); doc.addImage(im.data, "JPEG", L, 30, im.w * k, im.h * k, undefined, "FAST"); }
      else if (rp.comp) { doc.addPage(); f("normal", 10); doc.text("Nao foi possivel carregar a imagem do comprovante.", L, 25); }
      ex.forEach(function (x, k) {
        if (!x.comp) return;
        doc.addPage(); f("bold", 12); doc.setTextColor(20, 50, 92); doc.text("Anexo - comprovante do pagamento " + (k + 2), L, 18); f("normal", 10); doc.setTextColor(20, 20, 20); doc.text(tx(A.dataSimples(x.data) + " - " + (x.forma || "") + " - " + din(x.valor) + " - " + pt.nome), L, 25);
        var q = imsEx[k]; if (!q) { doc.text("Nao foi possivel carregar a imagem do comprovante.", L, 36); return; }
        var kq = Math.min((R - L) / q.w, 245 / q.h); doc.addImage(q.data, "JPEG", L, 30, q.w * kq, q.h * kq, undefined, "FAST");
      });
      (rp.mo || []).forEach(function (m, i) {
        if (!m.comp) return;
        doc.addPage(); f("bold", 12); doc.setTextColor(20, 50, 92); doc.text("Anexo - comprovante de pagamento a " + tx(m.nome), L, 18); f("normal", 10); doc.setTextColor(20, 20, 20); doc.text(tx(A.dataSimples(m.data) + " - " + (m.forma || "") + " - " + din(m.valor)), L, 25);
        var q = imsMo[i]; if (!q) { doc.text("Nao foi possivel carregar a imagem do comprovante.", L, 36); return; }
        var kq = Math.min((R - L) / q.w, 245 / q.h); doc.addImage(q.data, "JPEG", L, 30, q.w * kq, q.h * kq, undefined, "FAST");
      });
      return doc.output("blob");
    }).then(function (blob) {
      entregarPdf(blob, "Relatorio-repasse-" + (norm(pt.nome).replace(/ /g, "-") || "pessoa") + "-" + rp.data + ".pdf", "👁 Prévia — relatório para " + pt.nome, "Relatório do repasse - " + it.cliente + " - " + empresaNome(), { rotuloEnviar: "📤 Enviar ao sócio/parceiro" });
    }).catch(function (e) { A.avisar("Não consegui montar o PDF: " + A.msgErro(e), "erro"); });
  }

  // ---------- Pix recebido (📥 Ler arquivo): é de um serviço combinado em aberto? ----------
  function tratarPix(ctx, c, aoOutro) {
    return carregar(ctx).then(function () {
      var u = c.id && compUsado(c.id);
      if (u) { A.avisar("Este comprovante já foi lançado em um serviço combinado (" + u.it.cliente + ", " + din(u.p.valor) + ").", "erro"); return true; }
      var it = c.pagador ? cfg.itens.filter(function (x) { return !x.quitado_em && mesmoNome(x.cliente, c.pagador); })[0] : null;
      if (!it) return false;
      janelaPagamento(it, c, aoOutro); return true;
    }).catch(function () { return false; });
  }
  // vários comprovantes de uma vez (dono, 21/12/2026): um de cada vez, a próxima conferência abre quando a anterior fecha
  function porArquivos(fs, it) {
    var lista = fs.slice(), total = lista.length, n = 0;
    (function prox() { var f = lista.shift(); if (!f) return; n++; porArquivo(f, it, lista.length ? prox : null, total > 1 ? n + " de " + total : ""); })();
  }
  function porArquivo(f, it, depois, pos) {
    var seg = function () { if (depois) depois(); };
    lerComprovante(f).then(function (c) {
      if (!c.valor && !c.id && window.AGE_CARTAO && window.AGE_CARTAO.pareceCartao(c.texto)) { A.avisar("Este arquivo parece um cartão de visita, não um comprovante. Cadastre o sócio ou parceiro em 👔 Sócios / 🤝 Parceiros.", "erro"); seg(); return; }
      if (!c.valor && !c.id) { A.avisar((f.name ? f.name + ": " : "") + "não parece um comprovante de pagamento (não achei valor nem ID). Se for um comprovante ruim, use ✍️ Lançar pagamento.", "erro"); seg(); return; }
      var u = c.id && compUsado(c.id); if (u) { A.avisar("Este comprovante já foi lançado (" + u.it.cliente + ", " + din(u.p.valor) + ").", "erro"); seg(); return; }
      var alvo = it || (c.pagador ? cfg.itens.filter(function (x) { return !x.quitado_em && mesmoNome(x.cliente, c.pagador); })[0] : null) || cfg.itens.filter(function (x) { return !x.quitado_em; })[0];
      if (!alvo) { A.avisar("Cadastre antes o serviço combinado.", "erro"); seg(); return; }
      c._depois = depois; c._pos = pos;
      janelaPagamento(alvo, c, null);
    }).catch(function (e) { A.avisar(e && e.recusa ? e.message : "Não consegui ler o comprovante. Use ✍️ Lançar pagamento.", "erro"); seg(); });
  }

  // ---------- a aba ----------
  var caixa = null;
  function ver(c, ctx) { P = ctx; caixa = c; c.innerHTML = '<div class="cartao">Carregando...</div>'; carregar(ctx).then(function () { desenhar(c); }); }
  function desenharAtual() { if (caixa) desenhar(caixa); }
  function desenhar(c) {
    caixa = c;
    var abertos = cfg.itens.filter(function (x) { return !x.quitado_em; }), quit = cfg.itens.filter(function (x) { return x.quitado_em; });
    var aRec = abertos.reduce(function (t, x) { return t + saldo(x); }, 0), jaRec = abertos.reduce(function (t, x) { return t + recebido(x); }, 0);
    function cartao(x) {
      var pts = (x.partes || []), pend = pts.filter(function (pt) { return !(x.gerados || {})[pt.k + pt.id]; }).length, rec = recebido(x);
      return '<div class="cartao" style="margin:8px 0"><div class="linha"><b>' + esc(x.cliente) + "</b> " + (x.quitado_em ? '<span class="selo bom">✔ quitado em ' + esc(A.dataSimples(x.quitado_em)) + "</span>" : '<span class="selo atencao">saldo ' + din(saldo(x)) + "</span>") + "</div>" +
        '<div class="peq">' + esc(x.servico) + "</div>" +
        '<div class="peq mudo">Combinado ' + din(x.total) + " · entrada " + String(x.pct_entrada).replace(".", ",") + "% (" + din(x.total * x.pct_entrada / 100) + ") · recebido " + din(rec) + "</div>" +
        ((x.pagamentos || []).length ? '<div class="peq" style="margin-top:4px">' + x.pagamentos.map(function (p) { return "• " + esc(A.dataSimples(p.data)) + " — " + din(p.valor) + " (" + esc(p.tipo) + ') <button class="peq" data-cb-rec="' + x.id + "|" + p.id + '">🧾 Recibo' + (p.grupo ? " (único)" : "") + '</button> <button class="peq" data-cb-id="' + x.id + "|" + p.id + '">✏️ ID</button> <button class="peq perigo" data-cb-tira="' + x.id + "|" + p.id + '">🗑 Tirar</button>'; }).join("<br>") + "</div>" : "") +
        (pts.length ? '<div class="peq mudo" style="margin-top:4px">Partes: ' + pts.map(function (pt) { return esc(primeiro(pt.nome)) + " " + (Number(pt.fixo) > 0 ? "fixo" : pctTxt(pt.pct) + "%") + " (" + din(parteValor(x, pt)) + ")"; }).join(" · ") + (x.quitado_em ? (pend ? ' · <b style="color:var(--critico)">' + pend + " repasse(s) a lançar</b>" : " · ✔ repasses lançados") : "") + "</div>" : "") +
        '<div class="acoes" style="margin-top:6px">' + (x.quitado_em ? "" : '<label class="botao peq prim" style="cursor:pointer">📥 Comprovante<input type="file" class="oculto" multiple accept="image/*,.pdf,.docx,application/pdf" data-cb-arq="' + x.id + '"></label><button class="peq" data-cb-pag="' + x.id + '">✍️ Lançar pagamento</button>') +
        (!x.quitado_em && (x.pagamentos || []).length ? '<button class="peq" data-cb-cob="' + x.id + '">📋 Cobrar saldo</button>' : "") + (x.quitado_em && pts.length ? '<button class="peq' + (pend ? " prim" : "") + '" data-cb-rep="' + x.id + '">💸 Repasses</button>' : "") + (pts.length ? '<button class="peq" data-cb-av="' + x.id + '">📲 Avisar sócio</button><button class="peq" data-cb-rel="' + x.id + '">📄 Relatório do repasse</button>' : "") +
        '<button class="peq" data-cb-ed="' + x.id + '">✏️ Editar</button><button class="peq perigo" data-cb-ap="' + x.id + '">Apagar</button></div></div>';
    }
    c.innerHTML = '<div class="cab-secao"><h2>📋 Serviço combinado</h2></div>' +
      '<p class="mudo peq" style="margin-top:-4px">Do combinado ao repasse: cadastre o serviço e o valor, jogue os comprovantes do cliente (entrada e saldo) e o app dá baixa, faz o <b>recibo em PDF</b>, monta a <b>cobrança do saldo</b> e, quando quitar, lança a parte de cada <b>sócio ou parceiro</b>. <b>Não paga Pix e não envia sozinho</b> (você toca em enviar). Não é nota fiscal: não entra em notas, resultado nem imposto.</p>' +
      '<div class="cartao"><div class="linha" style="gap:8px;flex-wrap:wrap"><span class="selo">Em aberto: ' + abertos.length + '</span><span class="selo bom">Já entrou: ' + din(jaRec) + '</span><span class="selo atencao">Saldo a receber: ' + din(aRec) + '</span></div>' +
      '<div class="acoes"><button class="prim" id="cb-novo">➕ Novo serviço combinado</button><button id="cb-rj">📄 Relatório único (2 ou mais serviços)</button><label class="botao" style="cursor:pointer">📄 Ler orçamento (PDF ou foto)<input type="file" id="cb-orc" class="oculto" multiple accept="image/*,.pdf,.docx,application/pdf"></label><label class="botao" style="cursor:pointer">📥 Ler comprovante do cliente<input type="file" id="cb-arq" class="oculto" multiple accept="image/*,.pdf,.docx,application/pdf"></label></div></div>' +
      (abertos.length ? abertos.map(cartao).join("") : '<div class="cartao vazio">Nenhum serviço combinado em aberto.</div>') +
      (quit.length ? "<details><summary><b>Quitados (" + quit.length + ")</b></summary>" + quit.map(cartao).join("") + "</details>" : "") +
      ((cfg.apagados || []).length ? "<details><summary><b>🗑 Apagados (" + cfg.apagados.length + ")</b></summary><p class=\"peq mudo\">Cópia dos últimos serviços apagados, com pagamentos, partes e repasses. Restaurar traz tudo de volta.</p>" + cfg.apagados.map(function (z) { var x = z.item || {}; return '<div class="cartao" style="margin:6px 0"><div class="linha"><b>' + esc(x.cliente || "") + "</b> <span class=\"peq mudo\">" + din(x.total) + " · apagado em " + esc(A.dataSimples(String(z.em || "").slice(0, 10))) + '</span></div><div class="peq">' + esc(String(x.servico || "").slice(0, 120)) + '</div><div class="acoes" style="margin-top:6px"><button class="peq prim" data-cb-rest="' + esc(x.id) + '">↩️ Restaurar</button></div></div>'; }).join("") + "</details>" : "");
    var rec = function () { desenhar(c); };
    $("#cb-novo", c).onclick = function () { form(null, rec); };
    $("#cb-rj", c).onclick = function () { relatorioJunto(); };
    $("#cb-orc", c).onchange = function () { var fs = this.files; var l = Array.prototype.slice.call(fs || []); this.value = ""; if (l.length) porOrcamentos(l); };
    $("#cb-arq", c).onchange = function () { var l = Array.prototype.slice.call(this.files || []); this.value = ""; if (l.length) porArquivos(l, null); };
    $$("[data-cb-arq]", c).forEach(function (i) { i.onchange = function () { var l = Array.prototype.slice.call(this.files || []); this.value = ""; if (l.length) porArquivos(l, achar(i.dataset.cbArq)); }; });
    $$("[data-cb-pag]", c).forEach(function (b) { b.onclick = function () { janelaPagamento(achar(b.dataset.cbPag), {}, null); }; });
    $$("[data-cb-cob]", c).forEach(function (b) { b.onclick = function () { cobranca(achar(b.dataset.cbCob)); }; });
    $$("[data-cb-rel]", c).forEach(function (b) { b.onclick = function () { relatorioRepasse(achar(b.dataset.cbRel)); }; });
    $$("[data-cb-av]", c).forEach(function (b) { b.onclick = function () { avisarSocios(achar(b.dataset.cbAv)); }; });
    $$("[data-cb-rep]", c).forEach(function (b) { b.onclick = function () { repasses(achar(b.dataset.cbRep)); }; });
    $$("[data-cb-id]", c).forEach(function (b) { b.onclick = function () {
      var v = b.dataset.cbId.split("|"), x = achar(v[0]), p = x && (x.pagamentos || []).filter(function (z) { return z.id === v[1]; })[0]; if (!x || !p) return;
      var jm = A.janela('<p class="peq mudo" style="margin-top:0">Pagamento de <b>' + din(p.valor) + "</b> em <b>" + esc(A.dataSimples(p.data)) + '</b>. Valor, data e recibos <b>não mudam</b>; só o ID da transação.</p><label for="pid-v">ID da transação do <b>comprovante do cliente</b> (deixe em branco se não tiver)</label><input id="pid-v" maxlength="60" value="' + esc(p.comp_id || "") + '"><p class="peq mudo">Use quando o ID gravado aqui é de outro Pix (ex.: um pagamento da AGE ao parceiro) e está bloqueando o relatório do repasse.</p><div class="acoes"><button class="prim" id="pid-ok">Salvar</button><button id="pid-x">Cancelar</button></div>', { titulo: "✏️ ID do pagamento", fixa: true });
      $("#pid-x", jm.el).onclick = function () { jm.fechar(); };
      $("#pid-ok", jm.el).onclick = function () {
        var novo = $("#pid-v", jm.el).value.trim().toUpperCase().replace(/\s/g, ""), velho = p.comp_id || "";
        if (novo === velho) { jm.fechar(); return; }
        var u = novo ? compUsado(novo) : null; if (u && u.p !== p) { A.avisar("Este ID já está em outro pagamento (" + u.it.cliente + ", " + din(u.p.valor) + ").", "erro"); return; }
        p.comp_id = novo || null; p.id_hist = (p.id_hist || []).concat([{ em: new Date().toISOString(), de: velho, para: novo }]);
        gravar().then(function () {
          if (window.AGE_DEMO && window.AGE_DEMO.auditar) try { window.AGE_DEMO.auditar(P, { acao: "ID do pagamento do cliente corrigido", tipo: "parc", id: x.id, nome: x.cliente, servico: x.servico, antes: { comp_id: velho }, depois: { comp_id: novo } }); } catch (e) { /* auditoria extra */ }
          jm.fechar(); A.avisar("ID corrigido.", "ok"); desenharAtual();
        }, function (e) { p.comp_id = velho || null; p.id_hist.pop(); A.avisar(A.msgErro(e), "erro"); });
      };
    }; });
    $$("[data-cb-tira]", c).forEach(function (b) { b.onclick = function () {
      var v = b.dataset.cbTira.split("|"), x = achar(v[0]), p = x && (x.pagamentos || []).filter(function (z) { return z.id === v[1]; })[0]; if (!x || !p) return;
      if (p.grupo) { A.avisar("Este pagamento foi lançado junto com outros serviços (recibo único). Não dá para tirar só um; me avise para ajustar.", "erro"); return; }
      if (!A.confirmar("Tirar o pagamento de " + din(p.valor) + " de " + A.dataSimples(p.data) + " do serviço de " + x.cliente + "?\n\nUse só se ele foi lançado por engano (ex.: era um Pix que a AGE fez, não um pagamento do cliente). O ID dele fica liberado e o registro da retirada fica guardado.")) return;
      var ant = { pag: x.pagamentos, q: x.quitado_em, rm: x.pag_removidos };
      x.pagamentos = (x.pagamentos || []).filter(function (z) { return z.id !== p.id; });
      x.pag_removidos = (x.pag_removidos || []).concat([{ em: new Date().toISOString(), valor: p.valor, data: p.data, tipo: p.tipo, comp_id: p.comp_id || "", pagador: p.pagador || "", motivo: "retirado por engano pelo painel" }]);
      if (x.quitado_em && saldo(x) > 0.004) x.quitado_em = null;
      gravar().then(function () {
        if (window.AGE_DEMO && window.AGE_DEMO.auditar) try { window.AGE_DEMO.auditar(P, { acao: "pagamento do cliente retirado (lançado por engano)", tipo: "parc", id: x.id, nome: x.cliente, servico: x.servico, antes: { valor: p.valor, data: p.data, comp_id: p.comp_id || "" }, depois: "retirado" }); } catch (e) { /* auditoria extra */ }
        A.avisar("Pagamento tirado. Os recibos já emitidos dele continuam como estavam.", "ok"); desenharAtual();
      }, function (e) { x.pagamentos = ant.pag; x.quitado_em = ant.q; x.pag_removidos = ant.rm; A.avisar(A.msgErro(e), "erro"); });
    }; });
    $$("[data-cb-rec]", c).forEach(function (b) { b.onclick = function () { var v = b.dataset.cbRec.split("|"), x = achar(v[0]), p = (x.pagamentos || []).filter(function (z) { return z.id === v[1]; })[0]; if (!x || !p) return; if (p.grupo) { var q = []; cfg.itens.forEach(function (z) { (z.pagamentos || []).forEach(function (pp) { if (pp.grupo === p.grupo) q.push({ it: z, p: pp }); }); }); if (q.length > 1) { reciboGrupo(q); return; } } recibo(x, p); }; });
    $$("[data-cb-ed]", c).forEach(function (b) { b.onclick = function () { form(achar(b.dataset.cbEd), rec); }; });
    $$("[data-cb-rest]", c).forEach(function (b) {
      b.onclick = function () {
        var z = (cfg.apagados || []).filter(function (w) { return w.item && w.item.id === b.dataset.cbRest; })[0]; if (!z) return;
        if (achar(z.item.id)) { A.avisar("Este serviço já está na lista.", "erro"); return; }
        var ant = cfg.itens.slice(), antAp = cfg.apagados.slice();
        cfg.itens = cfg.itens.concat([z.item]); cfg.apagados = cfg.apagados.filter(function (w) { return w !== z; });
        gravar().then(function () { A.avisar("Serviço de " + z.item.cliente + " restaurado, com pagamentos, partes e repasses.", "ok"); rec(); }).catch(function (e) { cfg.itens = ant; cfg.apagados = antAp; A.avisar(A.msgErro(e), "erro"); });
      };
    });
    $$("[data-cb-ap]", c).forEach(function (b) {
      b.onclick = function () {
        var x = achar(b.dataset.cbAp), gerou = Object.keys(x.gerados || {}).length;
        if (!A.confirmar("Apagar o serviço combinado de " + x.cliente + " (" + din(x.total) + ")?" + (gerou ? "\n\nOs repasses já lançados em Sócios/Parceiros NÃO são apagados (apague lá se for o caso)." : "") + "\n\nOs pagamentos registrados aqui somem desta lista, mas ficam numa cópia em “🗑 Apagados” para restaurar.")) return;
        var ant = cfg.itens.slice(), antAp = (cfg.apagados || []).slice(); cfg.itens = cfg.itens.filter(function (z) { return z.id !== x.id; }); cfg.apagados = [{ em: new Date().toISOString(), item: x }].concat(antAp).slice(0, 30); gravar().then(function () { A.avisar("Serviço apagado. Dá para trazer de volta em “🗑 Apagados” (no fim da lista).", "ok"); rec(); }).catch(function (e) { cfg.itens = ant; cfg.apagados = antAp; A.avisar(A.msgErro(e), "erro"); });
      };
    });
  }

  window.AGE_COMBINADO = { ver: ver, carregar: carregar, tratarPix: tratarPix, lerOrcamentoTexto: lerOrcamentoTexto, _t: { mesmoNome: mesmoNome, saldo: saldo, parteValor: parteValor } };
})();
