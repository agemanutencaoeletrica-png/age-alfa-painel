// Painel do dono — 👥 CLIENTES: quem já pediu serviço ou orçamento, desde quando e de que tipo.
// Não tem cadastro à parte: junta os clientes que já estão no painel (obras/serviços e orçamentos) por nome, mostra a data em que
// cada um apareceu pela primeira vez e separa o que cada um pediu (Elétrica, Pintura, Câmeras, TI...). Só lê os dados: não grava nada.
// Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null;
  var filtro = { busca: "", tipo: "", de: "", ate: "" };
  var raiz = null, fila = Promise.resolve();

  // o que já foi gravado em minúsculas aparece com a maiúscula inicial (nome: cada palavra; observação: cada linha)
  function nm(t) { return P && P.nomeProprio ? P.nomeProprio(t, true) : String(t || ""); }
  function ob(t) { return P && P.maiusculaInicial ? P.maiusculaInicial(t, true) : String(t || ""); }
  function semAcento(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }
  function chave(nome) { return semAcento(nome).replace(/[^a-z0-9]/g, ""); }
  function dia(v) { return v ? A.isoLocal(new Date(v)) : ""; }   // data local (AAAA-MM-DD) de um instante
  var STATUS_SERV = { aberto: "Aberto", em_andamento: "Em andamento", aguardando: "Aguardando aprovação", concluido: "Concluído", cancelado: "Cancelado" };
  var STATUS_ORC = { rascunho: "Rascunho", enviado: "Enviado", aprovado: "Aprovado", recusado: "Recusado" };

  // tipos de serviço de uma área (a de orçamento "eletrica_pintura" vale pelas duas)
  function tiposDe(cat) {
    if (!cat) return ["Sem tipo"];
    if (cat === "eletrica_pintura" || cat === "ambos") return ["Elétrica", "Pintura"];
    return [P.catNome ? P.catNome(cat) : (A.CATEG[cat] ? A.CATEG[cat].nome : String(cat))];
  }

  // monta a lista de clientes a partir do que já existe no painel
  function montar() {
    var S = P.S, mapa = {}, obraChave = {}, fora = {};
    function cli(nome) {
      var k = chave(nome); if (!k) return null;
      if (!mapa[k]) mapa[k] = { k: k, nome: String(nome).trim(), tel: "", doc: "", end: "", desde: "", itens: [] };
      return mapa[k];
    }
    function desde(c, d) { if (d && (!c.desde || d < c.desde)) c.desde = d; }
    (S.obras || []).forEach(function (o) {
      // lojas da rede (Supermercados BH, postos...) e prefeituras não são clientes: ficam nas abas Lojas e Prefeitura
      if (o.loja_id || o.prefeitura_id || o.chamado) { fora[o.id] = 1; return; }
      var c = cli(o.cliente); if (!c) return;
      obraChave[o.id] = c.k;
      desde(c, dia(o.criado_em)); c.cadastro = true;
      c.tel = c.tel || o.telefone || ""; c.end = c.end || o.endereco || ""; c.email = c.email || o.email || "";
    });
    (S.serv || []).forEach(function (s) {
      var k = obraChave[s.obra_id], c = k && mapa[k]; if (!c) return;
      var d = dia(s.criado_em); desde(c, d);
      tiposDe(s.categoria).forEach(function (t) {
        c.itens.push({ origem: "Serviço", data: d, tipo: t, texto: String(s.descricao || "").split("\n")[0].slice(0, 90), status: STATUS_SERV[s.status] || s.status || "" });
      });
    });
    (S.orc || []).forEach(function (o) {
      if (o.obra_id && fora[o.obra_id]) return;
      var k = o.obra_id && obraChave[o.obra_id], c = k ? mapa[k] : cli(o.cliente); if (!c) return;
      var d = dia(o.criado_em); desde(c, d);
      c.tel = c.tel || o.telefone || ""; c.doc = c.doc || o.documento || ""; c.end = c.end || o.endereco || ""; c.email = c.email || o.email || "";
      tiposDe(o.categoria).forEach(function (t, i) {
        c.itens.push({ oid: o.id, origem: "Orçamento nº " + String(o.numero || "").padStart(4, "0"), data: d, tipo: t, texto: o.status ? STATUS_ORC[o.status] || o.status : "",
          status: i === 0 && o.status === "aprovado" ? A.dinheiro(o.total || 0) : "", aprovado: i === 0 && o.status === "aprovado" ? Number(o.total) || 0 : 0 });
      });
    });
    // ficha editada por você: vale a data de cadastro e os tipos de serviço que você escolheu; cliente só da ficha também aparece
    (S.fichas || []).forEach(function (f) {
      var c = mapa[f.chave] || (mapa[f.chave] = { k: f.chave, nome: String(f.nome || "").trim(), tel: "", doc: "", end: "", desde: "", itens: [] }); if (!c.nome && !f.nome) return;
      if (f.nome) c.nome = f.nome;   // o nome que você corrigiu vale (os serviços e orçamentos antigos continuam com o nome de antes)
      c.ficha = f; c.manual = !c.cadastro && !c.itens.length;
      if (f.cadastrado_em) c.desde = f.cadastrado_em;
      if (!c.desde) c.desde = dia(f.criado_em);
      c.tel = f.telefone || c.tel; c.obs = f.obs || ""; c.end = f.endereco || c.end;
      c.email = f.email || c.email || ""; c.doc = f.documento || c.doc || "";
      c.nf = f.nota_fiscal && typeof f.nota_fiscal === "object" ? f.nota_fiscal : null;
      if (Array.isArray(f.tipos)) c.tiposEdit = f.tipos;
      c.oculto = !!f.oculto;
    });
    var lista = Object.keys(mapa).map(function (k) {
      var c = mapa[k], tipos = {};
      c.itens.sort(function (a, b) { return a.data < b.data ? 1 : a.data > b.data ? -1 : 0; });
      c.itens.forEach(function (i) { tipos[i.tipo] = (tipos[i.tipo] || 0) + 1; });
      c.tiposAuto = tipos;
      if (c.tiposEdit) { tipos = {}; c.tiposEdit.forEach(function (n) { tipos[n] = c.tiposAuto[n] || 0; }); }
      c.tipos = tipos;
      c.nServ = c.itens.filter(function (i) { return i.origem === "Serviço"; }).length;
      var oids = {}; c.itens.forEach(function (i) { if (i.oid) oids[i.oid] = 1; }); c.nOrc = Object.keys(oids).length;
      c.aprovado = c.itens.reduce(function (s, i) { return s + (i.aprovado || 0); }, 0);
      c.ultima = c.itens.length ? c.itens[0].data : c.desde;
      return c;
    });
    return lista;
  }

  function csv(lista) {
    if (!lista.length) { A.avisar("Nada para exportar com este filtro."); return; }
    var cel = function (t) { t = String(t === null || t === undefined ? "" : t); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    var linhas = [["Cliente", "Telefone", "CPF/CNPJ", "Cliente desde", "Tipos de serviço", "Serviços", "Orçamentos", "Aprovado (R$)", "Última atividade"]];
    lista.forEach(function (c) {
      linhas.push([c.nome, c.tel, c.doc, A.dataSimples(c.desde), Object.keys(c.tipos).join(" / "), c.nServ, c.nOrc, c.aprovado ? String(c.aprovado.toFixed(2)).replace(".", ",") : "", A.dataSimples(c.ultima)]);
    });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + linhas.map(function (l) { return l.map(cel).join(";"); }).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = "clientes-" + A.isoLocal(new Date()) + ".csv";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  // ---------------- endereço no Google Maps: abrir, copiar o link e compartilhar ----------------
  function linkMapa(end) { return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(String(end || "").trim()); }
  function semEndereco(end) { if (String(end || "").trim()) return false; A.avisar("Escreva o endereço do cliente primeiro.", "erro"); return true; }
  function abrirMapa(end) { if (semEndereco(end)) return; window.open(linkMapa(end), "_blank", "noopener"); }
  function copiarMapa(end) {
    if (semEndereco(end)) return;
    var url = linkMapa(end);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { A.avisar("Link do mapa copiado", "ok"); }, function () { window.prompt("Copie o link:", url); });
    else window.prompt("Copie o link:", url);
  }
  function compartilharMapa(nome, end) {
    if (semEndereco(end)) return;
    var url = linkMapa(end), texto = (nome ? nome + "\n" : "") + String(end).trim() + "\n" + url;
    if (navigator.share) navigator.share({ title: "Endereço" + (nome ? " — " + nome : ""), text: (nome ? nome + " — " : "") + String(end).trim(), url: url }).catch(function () { /* cancelado */ });
    else window.open("https://wa.me/?text=" + encodeURIComponent(texto), "_blank", "noopener");
  }

  function ver(c, ctx) {
    P = ctx; raiz = c;
    var todosAll = montar().sort(function (a, b) { return a.desde < b.desde ? 1 : a.desde > b.desde ? -1 : a.nome.localeCompare(b.nome); });
    var todos = todosAll.filter(function (x) { return !x.oculto; });   // os apagados da lista não entram nas contas
    var tiposTodos = {};
    todos.forEach(function (x) { Object.keys(x.tipos).forEach(function (t) { tiposTodos[t] = (tiposTodos[t] || 0) + 1; }); });
    var nomesTipos = Object.keys(tiposTodos).sort(function (a, b) { return tiposTodos[b] - tiposTodos[a]; });
    var hoje = new Date(), lim30 = A.isoLocal(new Date(hoje.getTime() - 30 * 864e5));
    var novos30 = todos.filter(function (x) { return x.desde >= lim30; }).length;
    // novos clientes por mês (últimos 6)
    var meses = [], i;
    for (i = 5; i >= 0; i--) { var m = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1); meses.push({ k: m.getFullYear() + "-" + String(m.getMonth() + 1).padStart(2, "0"), rot: String(m.getMonth() + 1).padStart(2, "0") + "/" + m.getFullYear(), n: 0 }); }
    todos.forEach(function (x) { meses.forEach(function (mm) { if (x.desde.slice(0, 7) === mm.k) mm.n++; }); });
    var maxM = Math.max.apply(null, meses.map(function (mm) { return mm.n; }).concat([1]));

    c.innerHTML = '<div class="cab-secao"><h2>👥 Clientes</h2><span><button class="prim" id="cl-novo">+ Novo cliente</button> <button id="cl-csv" title="Baixa a lista filtrada para abrir no Excel">⬇ Planilha (CSV)</button></span></div>' +
      '<p class="mudo peq" style="margin-top:-4px">Reúne os clientes que já estão no painel (serviços e orçamentos), com a <b>data em que apareceram pela primeira vez</b> e o <b>tipo de serviço</b> que pediram. Não precisa cadastrar de novo.</p>' +
      '<div class="cartao"><b>' + todos.length + "</b> cliente(s) · <b>" + novos30 + "</b> novo(s) nos últimos 30 dias" +
      (nomesTipos.length ? '<div style="margin-top:8px">' + nomesTipos.map(function (t) { return '<button class="peq" data-tipo="' + esc(t) + '">' + esc(t) + " · " + tiposTodos[t] + "</button> "; }).join("") + "</div>" : "") +
      '<div class="peq" style="margin-top:10px"><b>Novos clientes por mês</b>' + meses.map(function (mm) {
        return '<div style="display:flex;align-items:center;gap:8px;margin-top:3px"><span style="width:64px">' + mm.rot + '</span><span style="background:var(--prim,#14325c);height:10px;border-radius:5px;width:' + Math.round(mm.n / maxM * 160) + 'px;min-width:' + (mm.n ? 6 : 0) + 'px"></span><span>' + mm.n + "</span></div>";
      }).join("") + "</div></div>" +
      '<div class="filtros"><input type="search" id="cl-busca" placeholder="🔍 Buscar nome, telefone ou CPF/CNPJ" value="' + esc(filtro.busca) + '"><select id="cl-tipo" aria-label="Tipo de serviço"><option value="">Todos os tipos de serviço</option>' +
      nomesTipos.map(function (t) { return '<option value="' + esc(t) + '"' + (filtro.tipo === t ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("") + "</select>" +
      '<label class="peq"><input type="checkbox" id="cl-ocultos"' + (filtro.ocultos ? " checked" : "") + '> Mostrar apagados da lista (' + todosAll.filter(function (x) { return x.oculto; }).length + ')</label><label class="peq">Desde <input type="date" id="cl-de" value="' + esc(filtro.de) + '"></label><label class="peq">até <input type="date" id="cl-ate" value="' + esc(filtro.ate) + '"></label></div>' +
      '<div id="cl-lista"></div>';

    function listar() {
      var b = semAcento(filtro.busca), dd = String(filtro.busca || "").replace(/\D/g, "");
      var ls = (filtro.ocultos ? todosAll : todos).filter(function (x) {
        if (filtro.tipo && !x.tipos[filtro.tipo]) return false;
        if (filtro.de && x.desde < filtro.de) return false;
        if (filtro.ate && x.desde > filtro.ate) return false;
        if (!b) return true;
        return semAcento(x.nome).indexOf(b) >= 0 || (dd.length >= 3 && (String(x.tel || "").replace(/\D/g, "").indexOf(dd) >= 0 || String(x.doc || "").replace(/\D/g, "").indexOf(dd) >= 0));
      });
      var r = $("#cl-lista", c);
      if (!ls.length) { r.innerHTML = '<div class="cartao mudo">Nenhum cliente com este filtro.</div>'; r._ls = ls; return; }
      r._ls = ls;
      r.innerHTML = ls.map(function (x) {
        var fone = String(x.tel || "").replace(/\D/g, "");
        return '<div class="cartao"><div style="float:right"><button class="peq" data-ed="' + esc(x.k) + '">✏️ Editar</button></div><div><b>' + esc(nm(x.nome)) + "</b> " + (x.oculto ? '<span class="selo atencao">apagado da lista</span> ' : "") + Object.keys(x.tipos).map(function (t) { return '<span class="selo">' + esc(t) + (x.tipos[t] > 1 ? " ×" + x.tipos[t] : "") + "</span>"; }).join(" ") + "</div>" +
          '<div class="peq mudo">Cliente desde <b>' + esc(A.dataSimples(x.desde)) + "</b> · " + x.nServ + " serviço(s) · " + x.nOrc + " orçamento(s)" + (x.aprovado ? " · aprovado " + A.dinheiro(x.aprovado) : "") +
          (x.ultima && x.ultima !== x.desde ? " · última atividade " + esc(A.dataSimples(x.ultima)) : "") + "</div>" +
          (x.tel || x.doc || x.end ? '<div class="peq">' + [x.tel ? (fone.length >= 10 ? '<a href="https://wa.me/' + (fone.length <= 11 ? "55" : "") + fone + '" target="_blank" rel="noopener">📲 ' + esc(x.tel) + "</a>" : esc(x.tel)) : "", x.doc ? esc(x.doc) : "", x.end ? "📍 " + esc(x.end) : ""].filter(Boolean).join(" · ") + "</div>" : "") +
          (x.end ? '<div class="acoes" style="margin-top:4px"><button class="peq" data-mapa="' + esc(x.k) + '">📍 Mapa</button><button class="peq" data-copiar="' + esc(x.k) + '">📋 Copiar link</button><button class="peq" data-comp="' + esc(x.k) + '">📤 Compartilhar endereço</button></div>' : "") +
          (x.obs ? '<div class="obs-destaque">📌 ' + esc(ob(x.obs)) + "</div>" : "") +
          (x.itens.length ? '<details class="peq" style="margin-top:6px"><summary>Ver o que pediu</summary>' + x.itens.map(function (i) {
            return "<div>" + esc(A.dataSimples(i.data)) + " · <b>" + esc(i.tipo) + "</b> · " + esc(i.origem) + (i.texto ? " · " + esc(i.texto) : "") + (i.status ? " · " + esc(i.status) : "") + "</div>";
          }).join("") + "</details>" : "") + "</div>";
      }).join("");
      var achar = function (k) { return ls.filter(function (y) { return y.k === k; })[0]; };
      $$("[data-mapa]", r).forEach(function (bt) { bt.onclick = function () { abrirMapa(achar(bt.dataset.mapa).end); }; });
      $$("[data-copiar]", r).forEach(function (bt) { bt.onclick = function () { copiarMapa(achar(bt.dataset.copiar).end); }; });
      $$("[data-comp]", r).forEach(function (bt) { bt.onclick = function () { var y = achar(bt.dataset.comp); compartilharMapa(nm(y.nome), y.end); }; });
      $$("[data-ed]", r).forEach(function (bt) { bt.onclick = function () { editar(ls.filter(function (y) { return y.k === bt.dataset.ed; })[0]); }; });
    }
    $("#cl-busca", c).oninput = function () { filtro.busca = this.value; listar(); };
    $("#cl-tipo", c).onchange = function () { filtro.tipo = this.value; listar(); };
    $("#cl-ocultos", c).onchange = function () { filtro.ocultos = this.checked; listar(); };
    $("#cl-de", c).onchange = function () { filtro.de = this.value; listar(); };
    $("#cl-ate", c).onchange = function () { filtro.ate = this.value; listar(); };
    $$("[data-tipo]", c).forEach(function (bt) { bt.onclick = function () { filtro.tipo = filtro.tipo === bt.dataset.tipo ? "" : bt.dataset.tipo; $("#cl-tipo", c).value = filtro.tipo; listar(); }; });
    $("#cl-novo", c).onclick = function () { editar({ k: "", nome: "", tel: "", desde: A.isoLocal(new Date()), tiposAuto: {}, itens: [], novo: true }); };
    $("#cl-csv", c).onclick = function () { csv($("#cl-lista", c)._ls || []); };
    listar();
  }

  // ---------------- editar: salva sozinho a cada mudança ----------------
  // a ficha não tem "id": a chave (nome sem acento e sem espaços) identifica o cliente
  function guardarFicha(n) {
    var i = (P.S.fichas || []).findIndex(function (x) { return x.chave === n.chave; });
    if (i >= 0) P.S.fichas[i] = n; else P.S.fichas.push(n);
  }
  function gravar(c, dados) {
    var r = fila.then(function () {
      var f = (P.S.fichas || []).filter(function (x) { return x.chave === c.k; })[0], d = Object.assign({ chave: c.k, nome: c.nome }, dados);
      function enviar(dd) { return P.q(f ? P.sb.from("clientes_ficha").update(dd).eq("chave", c.k).select().single() : P.sb.from("clientes_ficha").insert(dd).select().single()); }
      return enviar(d).catch(function (e) {
        // banco ainda sem as colunas de e-mail e CPF/CNPJ (rode o supabase.sql): grava o resto e avisa uma vez
        var m = A.msgErro(e) + " " + (e && e.message);
        if (/email|documento|nota_fiscal/.test(m) && ("email" in d || "documento" in d || "nota_fiscal" in d)) {
          var d2 = Object.assign({}, d); delete d2.email; delete d2.documento; delete d2.nota_fiscal;
          if (!P.S.avisouFichaExtra) { P.S.avisouFichaExtra = true; A.avisar("Para guardar e-mail, CPF/CNPJ e dados de nota fiscal na aba Clientes, rode no Supabase o SQL novo (colunas email, documento e nota_fiscal da tabela clientes_ficha).", "erro"); }
          return enviar(d2);
        }
        throw e;
      }).then(function (n) { guardarFicha(n); return n; });
    });
    fila = r.catch(function () { /* o erro já vai para quem chamou; a fila segue */ });
    return r;
  }
  function editar(c) {
    if (P.S.semFichas) { A.avisar("Para editar, rode o supabase.sql no Supabase (tabela clientes_ficha). Depois recarregue o painel.", "erro"); return; }
    var nomes = {}; (P.tiposServico ? P.tiposServico() : []).concat(Object.keys(c.tiposAuto || {}), c.tiposEdit || []).forEach(function (n) { if (n && n !== "Sem tipo") nomes[n] = 1; });
    var marcados = c.tiposEdit ? c.tiposEdit.slice() : Object.keys(c.tiposAuto || {}).filter(function (n) { return n !== "Sem tipo"; });
    marcados.forEach(function (n) { nomes[n] = 1; });
    var j = A.janela(('<label for="cl-nome">Nome do cliente *</label><input id="cl-nome" maxlength="200" autocomplete="off">') +
      '<label for="cl-desde">Cliente desde (data de cadastro)</label><input type="date" id="cl-desde">' +
      '<label for="cl-tel">Telefone / WhatsApp</label><input id="cl-tel" type="tel" maxlength="40">' +
      '<label for="cl-doc">CPF ou CNPJ</label><input id="cl-doc" inputmode="numeric" maxlength="20" data-sem-correcao>' +
      '<label for="cl-email">E-mail</label><input id="cl-email" type="email" maxlength="200" data-sem-correcao>' +
      '<label for="cl-end">Endereço do cliente</label><input id="cl-end" maxlength="300" placeholder="Rua, número, bairro, cidade" autocomplete="off">' +
      '<div class="linha" style="margin:4px 0 0"><button type="button" class="peq" id="cl-mapa">📍 Abrir no Google Maps</button><button type="button" class="peq" id="cl-copiar">📋 Copiar link do mapa</button><button type="button" class="peq" id="cl-comp">📤 Compartilhar</button></div>' +
            '<details id="cl-nf" class="cartao" style="margin:8px 0"><summary><b>🧾 Dados para nota fiscal</b> <span class="peq mudo">· o assistente de nota usa estes dados</span></summary>' +
      '<label for="cf-razao">Razão social</label><input id="cf-razao" maxlength="200" data-sem-correcao>' +
      '<div class="duas"><div><label for="cf-cep">CEP</label><input id="cf-cep" inputmode="numeric" maxlength="9" data-sem-correcao></div><div><label for="cf-fone">Fone</label><input id="cf-fone" type="tel" maxlength="40" data-sem-correcao></div></div>' +
      '<label for="cf-log">Logradouro</label><input id="cf-log" maxlength="200">' +
      '<div class="duas"><div><label for="cf-num">Número</label><input id="cf-num" maxlength="20" data-sem-correcao></div><div><label for="cf-comp">Complemento</label><input id="cf-comp" maxlength="120"></div></div>' +
      '<div class="duas"><div><label for="cf-bairro">Bairro</label><input id="cf-bairro" maxlength="120"></div><div><label for="cf-cid">Cidade / UF</label><input id="cf-cid" maxlength="80" placeholder="Contagem - MG"></div></div>' +
      '<label for="cf-mail">E-mail(s) para a nota</label><input id="cf-mail" maxlength="300" data-sem-correcao></details>' +
'<label>Tipos de serviço</label><div id="cl-tipos"></div>' +
      '<div class="linha" style="margin-top:6px"><input id="cl-outro" maxlength="60" placeholder="Outro tipo (ex.: Ar-condicionado)" style="flex:1"><button class="peq" id="cl-add">+ Acrescentar</button></div>' +
      '<label for="cl-obs">Observações</label><textarea id="cl-obs" rows="3" maxlength="3000"></textarea>' +
      '<p class="peq mudo" id="cl-st" style="margin:8px 0 0">' + (c.novo ? "Escreva o nome para começar a salvar." : "Salva sozinho a cada mudança. Se preferir, toque em Salvar.") + "</p>" +
      '<div class="acoes">' + (c.tiposEdit ? '<button id="cl-auto" title="Volta a mostrar os tipos que o painel acha pelos serviços e orçamentos">↺ Tipos automáticos</button>' : "") + '<button class="prim" id="cl-salvar">💾 Salvar</button><button id="cl-fechar">Fechar</button>' + (c.novo && !c.k ? "" : c.oculto ? '<button id="cl-apagar" title="Mostra o cliente de novo na lista">↩ Mostrar de novo na lista</button>' : '<button class="perigo" id="cl-apagar">🗑 Apagar</button>') + "</div>",
      { titulo: c.novo ? "Novo cliente" : "Cliente: " + nm(c.nome), semRascunho: true, aoFechar: function () { clearTimeout(timer); if (pend) salvar(); if (raiz) fila.then(function () { ver(raiz, P); }); } });
    var el = j.el, timer = null, pend = false, el_ = el;
    function desenharTipos() {
      $("#cl-tipos", el).innerHTML = Object.keys(nomes).map(function (n) {
        return '<label class="marca-linha" style="font-weight:400"><input type="checkbox" data-t="' + esc(n) + '"' + (marcados.indexOf(n) >= 0 ? " checked" : "") + "> " + esc(n) + "</label>";
      }).join("");
      $$("[data-t]", el).forEach(function (cx) { cx.onchange = function () { marcados = $$("[data-t]", el).filter(function (z) { return z.checked; }).map(function (z) { return z.dataset.t; }); agendar(); }; });
    }
    function st(txt, erro) { var s = $("#cl-st", el); s.textContent = txt; s.className = "peq " + (erro ? "" : "mudo"); s.style.color = erro ? "var(--critico,#b00020)" : ""; }
    function salvar() {
      pend = false;
      var nm = $("#cl-nome", el).value.trim();
      if (!nm) { st("Escreva o nome do cliente.", true); return Promise.resolve(false); }
      var k = chave(nm); if (!k) { st("Nome inválido.", true); return Promise.resolve(false); }
      if (!c.k) c.k = k;   // cliente novo: o primeiro nome escrito vira a chave; depois só muda o nome mostrado
      c.nome = nm;
      st("Salvando...");
      return gravar(c, { nome: nm, telefone: $("#cl-tel", el).value.trim() || null, nota_fiscal: lerNF(), email: $("#cl-email", el).value.trim() || null, documento: A.soDigitos($("#cl-doc", el).value) || null, endereco: $("#cl-end", el).value.trim() || null, cadastrado_em: $("#cl-desde", el).value || null, tipos: marcados, obs: $("#cl-obs", el).value.trim() || null })
        .then(function () { c.tiposEdit = marcados; st("✓ Salvo às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })); return true; })
        .catch(function (e) { st("Não salvou: " + A.msgErro(e) + ". Toque em Salvar para tentar de novo.", true); return false; });
    }
    function lerNF() {
      var v = { razao: $("#cf-razao", el).value.trim(), cep: A.soDigitos($("#cf-cep", el).value), fone: A.soDigitos($("#cf-fone", el).value), logradouro: $("#cf-log", el).value.trim(), numero: $("#cf-num", el).value.trim(), complemento: $("#cf-comp", el).value.trim(), bairro: $("#cf-bairro", el).value.trim(), cidade: $("#cf-cid", el).value.trim(), email: $("#cf-mail", el).value.trim() };
      return Object.keys(v).some(function (k) { return v[k]; }) ? v : null;
    }
    function agendar() { pend = true; clearTimeout(timer); timer = setTimeout(salvar, 600); }
    if (P.ligarNome) { P.ligarNome($("#cl-nome", el)); P.ligarMaiuscula($("#cl-outro", el)); P.ligarMaiuscula($("#cl-obs", el), true); }
    $("#cl-nome", el).value = nm(c.nome); $("#cl-desde", el).value = c.desde || ""; $("#cl-tel", el).value = c.tel || ""; $("#cl-end", el).value = c.end || ""; $("#cl-doc", el).value = c.doc || ""; $("#cl-email", el).value = c.email || ""; $("#cl-obs", el).value = ob(c.obs);
    var nf0 = c.nf || {}; $("#cf-razao", el).value = nf0.razao || ""; $("#cf-cep", el).value = nf0.cep || ""; $("#cf-fone", el).value = nf0.fone || ""; $("#cf-log", el).value = nf0.logradouro || ""; $("#cf-num", el).value = nf0.numero || ""; $("#cf-comp", el).value = nf0.complemento || ""; $("#cf-bairro", el).value = nf0.bairro || ""; $("#cf-cid", el).value = nf0.cidade ? nf0.cidade + (nf0.uf ? " - " + nf0.uf : "") : ""; $("#cf-mail", el).value = nf0.email || "";
    if (c.nf) $("#cl-nf", el).open = true;
    desenharTipos();
    ["#cl-desde", "#cl-tel", "#cl-end", "#cl-doc", "#cl-email", "#cl-obs", "#cl-nome", "#cf-razao", "#cf-cep", "#cf-fone", "#cf-log", "#cf-num", "#cf-comp", "#cf-bairro", "#cf-cid", "#cf-mail"].forEach(function (s) { if ($(s, el)) { $(s, el).oninput = agendar; $(s, el).onchange = agendar; } });
    $("#cl-add", el).onclick = function () {
      var n = $("#cl-outro", el).value.trim(); if (!n) return;
      n = n.charAt(0).toUpperCase() + n.slice(1); nomes[n] = 1; if (marcados.indexOf(n) < 0) marcados.push(n);
      $("#cl-outro", el).value = ""; desenharTipos(); agendar();
    };
    if ($("#cl-auto", el)) $("#cl-auto", el).onclick = function () {
      gravar(c, { tipos: null }).then(function () { c.tiposEdit = null; j.fechar(); }).catch(function (e) { st("Não salvou: " + A.msgErro(e), true); });
    };
    if ($("#cl-apagar", el)) $("#cl-apagar", el).onclick = function () {
      var temReg = (c.itens || []).length > 0 || c.cadastro;
      if (c.oculto) { gravar(c, { oculto: false }).then(function () { c.oculto = false; j.fechar(); A.avisar("Cliente de volta na lista", "ok"); }).catch(function (e) { st("Não salvou: " + A.msgErro(e), true); }); return; }
      if (!A.confirmar(temReg
        ? "Apagar " + c.nome + " da lista de Clientes?\n\nOs serviços e orçamentos dele NÃO são apagados: continuam nas abas deles. Só some desta lista (dá para ver de novo em “Mostrar apagados da lista”)."
        : "Apagar " + c.nome + " da lista de Clientes?\n\nEste cadastro não tem serviço nem orçamento, então é apagado de vez.")) return;
      var f = (P.S.fichas || []).filter(function (x) { return x.chave === c.k; })[0];
      clearTimeout(timer); pend = false;
      fila = fila.catch(function () {}).then(function () {
        if (!temReg) return f ? P.q(P.sb.from("clientes_ficha").delete().eq("chave", c.k)).then(function () { P.S.fichas = P.S.fichas.filter(function (x) { return x.chave !== c.k; }); }) : null;
        var d = { chave: c.k, nome: c.nome, oculto: true };
        return P.q(f ? P.sb.from("clientes_ficha").update(d).eq("chave", c.k).select().single() : P.sb.from("clientes_ficha").insert(d).select().single()).then(function (n) { guardarFicha(n); });
      }).then(function () { j.fechar(); A.avisar("Apagado da lista de Clientes", "ok"); }).catch(function (e) { st("Não apagou: " + A.msgErro(e), true); });
    };
    if (P.ligarMaiuscula) P.ligarMaiuscula($("#cl-end", el));
    $("#cl-mapa", el).onclick = function () { abrirMapa($("#cl-end", el).value); };
    $("#cl-copiar", el).onclick = function () { copiarMapa($("#cl-end", el).value); };
    $("#cl-comp", el).onclick = function () { compartilharMapa(c.nome, $("#cl-end", el).value); };
    $("#cl-salvar", el).onclick = function () { clearTimeout(timer); salvar(); };
    $("#cl-fechar", el).onclick = function () { j.fechar(); };
  }


  // 🔎 usado por outras telas (Gerar PDF da Calculadora e editor de orçamento): ao escolher/escrever o nome de um cliente da lista,
  // traz telefone, e-mail, endereço e CPF/CNPJ dele para os campos que estiverem VAZIOS (nunca troca o que você já escreveu).
  // campos = { nome, tel, email, end, doc } (elementos de formulário; só nome é obrigatório)
  function ligarBusca(ctx, campos) {
    P = ctx;
    if (!campos || !campos.nome) return;
    var lista = montar().filter(function (c) { return !c.oculto && String(c.nome || "").trim(); }).sort(function (a, b) { return a.nome.localeCompare(b.nome, "pt-BR"); });
    var id = "dl-cli-" + Math.random().toString(36).slice(2, 7), dl = document.createElement("datalist");
    dl.id = id; dl.innerHTML = lista.map(function (c) { return '<option value="' + esc(nm(c.nome)) + '">'; }).join("");
    campos.nome.parentNode.appendChild(dl); campos.nome.setAttribute("list", id); campos.nome.setAttribute("autocomplete", "off");
    function achar(v) { var k = chave(v); return k ? lista.filter(function (c) { return c.k === k; })[0] : null; }
    function preencher(el, v) { if (el && v && !String(el.value || "").trim()) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); return true; } return false; }
    function aplicar() {
      var c = achar(campos.nome.value); if (!c) return;
      var n = [preencher(campos.tel, c.tel), preencher(campos.email, c.email), preencher(campos.end, c.end), preencher(campos.doc, c.doc)].filter(Boolean).length;
      if (n) A.avisar("👥 Dados de " + nm(c.nome) + " trazidos da aba Clientes (" + n + " campo(s)).", "ok");
    }
    campos.nome.addEventListener("change", aplicar);
    campos.nome.addEventListener("input", function (ev) { if (ev.inputType === "insertReplacementText" || !ev.inputType) aplicar(); });   // escolher da lista
  }

  // 👥 ao salvar um orçamento: o cliente entra na aba Clientes sem duplicar (mesmo nome = mesmo cliente).
  // Cliente sem ficha: grava a ficha com o que já se sabe dele + o que veio do orçamento. Cliente que já tinha: só completa o que estava em branco
  // (telefone, endereço, e-mail, CPF/CNPJ), nunca troca o que já existia. d = { nome, tel, end, email, doc }.
  // Devolve { primeiro, completou: [campos], voltou } ou null se não havia nada a gravar.
  function salvarDoOrcamento(ctx, d) {
    P = ctx;
    var nome = String((d && d.nome) || "").replace(/\s+/g, " ").trim(), k = chave(nome);
    if (!k || P.S.semFichas) return Promise.resolve(null);
    // o cliente COMO ERA antes deste orçamento (senão o que veio dele já contaria como "já existia")
    var salvos = P.S.orc, lista;
    try { if (d.id) P.S.orc = (salvos || []).filter(function (o) { return o.id !== d.id; }); lista = montar(); } finally { P.S.orc = salvos; }
    var c = lista.filter(function (x) { return x.k === k; })[0] || { k: k, nome: nm(nome), itens: [] };
    var f = (P.S.fichas || []).filter(function (x) { return x.chave === k; })[0] || null;
    var novo = { telefone: String(d.tel || "").trim(), endereco: String(d.end || "").trim(), email: String(d.email || "").trim(), documento: String(d.doc || "").replace(/\D/g, "") };
    var atual = { telefone: c.tel, endereco: c.end, email: c.email, documento: c.doc }, rot = { telefone: "telefone", endereco: "endereço", email: "e-mail", documento: "CPF/CNPJ" };
    var dados = {}, completou = [];
    Object.keys(novo).forEach(function (col) {
      var tem = String(atual[col] || "").trim();
      if (novo[col] && !tem) { dados[col] = novo[col]; completou.push(rot[col]); }
      else if (!f && tem) dados[col] = col === "documento" ? String(tem).replace(/\D/g, "") : tem;   // sem ficha ainda: guarda na ficha o que já aparecia para ele
    });
    if (!f) dados.cadastrado_em = c.desde || A.isoLocal(new Date());
    var voltou = !!c.oculto; if (voltou) dados.oculto = false;
    if (!Object.keys(dados).length) return Promise.resolve(null);
    var primeiro = !f && !c.cadastro && !(c.itens || []).length;
    return gravar(c, dados).then(function () { return { primeiro: primeiro, completou: completou, voltou: voltou }; });
  }

  function fmtCep(t) { var d = String(t || "").replace(/\D/g, ""); return d.length === 8 ? d.slice(0, 5) + "-" + d.slice(5) : d; }
  function partesCid(cid) { var m = String(cid || "").match(/^(.*?)\s*[-\/]\s*([A-Za-z]{2})$/); return m ? { cidade: m[1].trim(), uf: m[2].toUpperCase() } : { cidade: String(cid || "").trim(), uf: "" }; }
  // 🧾 dados para nota fiscal do cliente (ficha da aba Clientes): { razao, cnpj, email, fone, enderecoCompleto, municipio } ou null
  function notaFiscalDe(ctx, nome) {
    P = ctx; var k = chave(nome); if (!k) return null;
    var c = montar().filter(function (x) { return x.k === k; })[0]; if (!c || !c.nf) return null;
    var nf = c.nf, pc = partesCid(nf.cidade), uf = nf.uf || pc.uf, cidade = pc.cidade;
    var rua = [nf.logradouro, nf.numero].filter(Boolean).join(", "), compl = nf.complemento ? " - " + nf.complemento : "";
    var end = [rua + compl, nf.bairro, cidade ? cidade + (uf ? "/" + uf : "") : "", nf.cep ? "CEP " + fmtCep(nf.cep) : ""].filter(function (x) { return String(x).trim(); }).join(" - ");
    return { razao: nf.razao || "", cnpj: c.doc || "", email: nf.email || c.email || "", fone: nf.fone || c.tel || "", enderecoCompleto: end, municipio: cidade ? cidade + (uf ? "/" + uf : "") : "" };
  }
  // todos os dados do cadastro do cliente para preencher um orçamento: { nome, tel, email, end, doc } ou null se não houver cadastro
  function dadosDe(ctx, nome) {
    P = ctx; var k = chave(nome); if (!k) return null;
    var c = montar().filter(function (x) { return x.k === k; })[0]; if (!c) return null;
    return { nome: nm(c.nome), tel: c.tel || (c.nf && c.nf.fone) || "", email: c.email || (c.nf && c.nf.email) || "", end: c.end || "", doc: c.doc || "" };
  }
  window.AGE_CLI = { notaFiscalDe: notaFiscalDe, dadosDe: dadosDe, salvarDoOrcamento: salvarDoOrcamento, ligarBusca: ligarBusca, ver: ver, _montar: function (ctx) { P = ctx; return montar(); } };
})();
