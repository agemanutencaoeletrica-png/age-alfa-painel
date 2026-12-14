// Painel do dono — 🏢 DADOS DA EMPRESA: um lugar só com as informações da firma (CNPJ, inscrições, endereço, banco, contador...)
// para consultar e copiar na hora, sem ficar procurando. NÃO guarde senhas aqui. Tabela empresa_dados (grupo, rótulo, valor).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null, dados = null, semTabela = false, filtro = "";
  var GRUPOS = ["Identificação", "Fiscal", "Endereço e contato", "Banco", "Dados pessoais do titular", "Contador e responsável técnico", "Sites e links", "Perfis e canais", "Outros"];
  // o que já sabemos da AGE (entra sozinho na primeira vez; depois tudo é editável)
  var PADRAO = [
    ["Identificação", "Nome fantasia", "AGE Elétrica e Pintura", 10],
    ["Identificação", "Razão social", "AGE SOLUCOES E MANUTENCOES ELETRICAS E CIVIL ELETR", 20],
    ["Identificação", "CNPJ", "17.134.491/0001-66", 30],
    ["Identificação", "Data de abertura", "08/11/2012", 40],
    ["Fiscal", "Inscrição estadual", "20553960040", 10],
    ["Fiscal", "Inscrição municipal", "4694270019", 20],
    ["Fiscal", "Regime", "Simples Nacional (optante), Anexo III", 30],
    ["Fiscal", "Emissor de NFS-e", "https://www.nfse.gov.br/EmissorNacional/", 40],
    ["Endereço e contato", "Endereço", "R. das Petúnias, 1319", 10],
    ["Endereço e contato", "Cidade / CEP", "Belo Horizonte - MG, 30690-020", 20],
    ["Endereço e contato", "Telefone / WhatsApp", "(31) 98858-9772", 30],
    ["Endereço e contato", "E-mail", "agemanutencaoeletrica@gmail.com", 40],
    ["Banco", "Banco / agência / conta", "Itaú · agência 9748 · conta 99892-0", 10],
    ["Contador e responsável técnico", "Contador", "Altaca Contabilidade", 10],
    ["Contador e responsável técnico", "Responsável técnica (projetos)", "Ana Carolina Silva Castro, Engenheira Eletricista, CREA-MG 0000238532D-MG", 20]
  ];
  // links e canais de divulgação: entram também em quem já tinha a lista (só os que ainda não existem)
  var LINKS = [
    ["Sites e links", "Pintura (serviços, obras, segurança/TI/manutenção)", "https://pintura.ageeletrica.com.br/", 10],
    ["Sites e links", "Porteiro eletrônico, motor de portão e interfone", "https://pintura.ageeletrica.com.br/portaria/", 15],
    ["Sites e links", "Elétrica", "https://ageeletrica.com.br/", 20],
    ["Sites e links", "Vagas (Trabalhe conosco)", "https://pintura.ageeletrica.com.br/#trabalhe", 30],
    ["Sites e links", "Anuncia Aí (apresentação e preços)", "https://agemanutencaoeletrica-png.github.io/anuncia-ai/", 40],
    ["Sites e links", "Anuncia Aí (guia de empresas)", "https://agemanutencaoeletrica-png.github.io/anuncia-ai/guia.html", 50],
    ["Sites e links", "Anuncia Aí (cadastro, 7 dias grátis)", "https://agemanutencaoeletrica-png.github.io/anuncia-ai/app.html", 60],
    ["Sites e links", "Apresentação do app AGE em vídeos (enviar ao cliente BH: começa pela apresentação)", "https://agemanutencaoeletrica-png.github.io/age-alfa-painel/servicos/apresentacao.html", 70],
    ["Perfis e canais", "Instagram", "https://www.instagram.com/ageeletricaepintura/", 10],
    ["Perfis e canais", "Telegram (canal)", "https://t.me/ageeletricaepintura", 20],
    ["Perfis e canais", "WhatsApp", "https://wa.me/5531988589772", 30],
    ["Perfis e canais", "WhatsApp com mensagem pronta", "https://wa.me/5531988589772?text=Ol%C3%A1!%20Gostaria%20de%20um%20or%C3%A7amento.", 40]
  ];

  // dados bancários separados (para copiar um por um); só entram se ainda não existirem (grupo + nome)
  var NOVOS = [
    ["Banco", "Banco", "Itaú", 11],
    ["Banco", "Agência", "9748", 12],
    ["Banco", "Conta", "99892-0", 13]
  ];

  // app dos parceiros do BH: começa só com o nome/CNPJ da própria empresa (nada da AGE)
  if ((A.CFG && A.CFG.MODO) === "parceiro-bh") {
    var E = A.CFG.EMPRESA || {};
    PADRAO.length = 0; LINKS.length = 0; NOVOS.length = 0;
    [["Identificação", "Nome fantasia", E.nome || "", 10], ["Identificação", "CNPJ", String(E.documento || "").replace(/^CNPJ\s*/i, ""), 30], ["Banco", "Banco / agência / conta", A.CFG.BANCO_PADRAO || "", 10]]
      .forEach(function (x) { if (x[2]) PADRAO.push(x); });
  }
  function semT(e) { return /does not exist|schema cache|PGRST205|42P01/i.test(String((e && (e.message || e.code)) || e)); }
  function copiar(t, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar(msg || "Copiado", "ok"); }, function () { window.prompt("Copie:", t); });
    else window.prompt("Copie:", t);
  }

  // grava os links que ainda não estão na lista (compara pelo endereço)
  function faltamLinks() {
    var tem = {}, temK = {}; dados.forEach(function (x) { tem[String(x.valor || "").trim()] = 1; temK[x.grupo + "|" + x.rotulo] = 1; });
    var falta = LINKS.filter(function (x) { return !tem[x[2]]; }).concat(NOVOS.filter(function (x) { return !temK[x[0] + "|" + x[1]]; }));
    if (!falta.length) return null;
    return Promise.resolve(P.sb.from("empresa_dados").insert(falta.map(function (x) { return { grupo: x[0], rotulo: x[1], valor: x[2], ordem: x[3] }; })).select()).then(function (r) {
      if (r.error) return null;
      dados = dados.concat(r.data || []);
    }, function () { return null; });
  }

  function carregar(depois) {
    Promise.resolve(P.sb.from("empresa_dados").select("*").order("ordem").limit(500)).then(function (r) {
      if (r.error) throw r.error;
      if (!(r.data || []).length && PADRAO.length) {
        // primeira vez: grava o que já sabemos da AGE
        return Promise.resolve(P.sb.from("empresa_dados").insert(PADRAO.map(function (x) { return { grupo: x[0], rotulo: x[1], valor: x[2], ordem: x[3] }; })).select()).then(function (r2) {
          if (r2.error && !/duplicate|unique|23505/i.test(String(r2.error.message || r2.error.code))) throw r2.error;
          return Promise.resolve(P.sb.from("empresa_dados").select("*").order("ordem").limit(500));
        });
      }
      return r;
    }).then(function (r) { if (r.error) throw r.error; dados = r.data || []; semTabela = false; return faltamLinks(); })
      .catch(function (e) {
        dados = PADRAO.concat(LINKS, NOVOS).map(function (x, i) { return { id: "p" + i, grupo: x[0], rotulo: x[1], valor: x[2], ordem: x[3], padrao: true }; });
        semTabela = semT(e); if (!semTabela) A.avisar(A.msgErro ? A.msgErro(e) : e.message, "erro");
      }).then(depois);
  }

  function ver(c, ctx) {
    P = ctx;
    if (dados === null) { c.innerHTML = '<div class="cartao vazio">Carregando os dados da empresa...</div>'; carregar(function () { ver(c, P); }); return; }
    var b = String(filtro || "").toLowerCase().trim();
    var ls = dados.filter(function (x) { return !b || (x.rotulo + " " + x.valor + " " + x.grupo).toLowerCase().indexOf(b) >= 0; });
    var grupos = GRUPOS.concat(dados.map(function (x) { return x.grupo; }).filter(function (g, i, a) { return GRUPOS.indexOf(g) < 0 && a.indexOf(g) === i; }));
    c.innerHTML = '<div class="cab-secao"><h2>🏢 Dados da empresa</h2><span><button class="prim" id="em-novo">+ Novo dado</button> <button id="em-lerdoc">📄 Ler documento</button> <button id="em-banco">💳 Dados bancários</button> <button id="em-tudo">📋 Copiar tudo</button> <button id="em-tudo-c">📤 Compartilhar tudo</button></span></div>' +
      '<p class="mudo peq" style="margin-top:-4px">Um lugar só com as informações da firma, para consultar e <b>copiar</b> sem ficar procurando. <b>Não guarde senhas aqui.</b></p>' +
      (semTabela ? '<div class="aviso">Para guardar e editar, rode no Supabase o <b>supabase.sql</b> atualizado (tabela <b>empresa_dados</b>). Enquanto isso, esta tela mostra os dados já conhecidos, só para copiar.</div>' : "") +
      '<input id="em-busca" type="search" placeholder="🔍 Buscar (ex.: inscrição, CNPJ, banco)" style="margin-bottom:8px">' +
      grupos.map(function (g) {
        var gs = ls.filter(function (x) { return x.grupo === g; }); if (!gs.length) return "";
        return '<h3 style="margin:14px 0 4px">' + esc(g) + '</h3><div class="cartao tabela-caixa"><table><tbody>' + gs.map(function (x) {
          return '<tr><td style="width:34%"><b>' + esc(x.rotulo) + '</b></td><td style="word-break:break-word">' + (/^https?:\/\//.test(x.valor || "") ? '<a href="' + esc(x.valor) + '" target="_blank" rel="noopener">' + esc(x.valor) + "</a>" : esc(x.valor || "—")) +
            '</td><td style="white-space:nowrap"><button class="peq" data-em-cp="' + x.id + '">📋 Copiar</button> <button class="peq" data-em-sh="' + x.id + '" title="Compartilhar">📤</button>' + (semTabela ? "" : ' <button class="peq" data-em-ed="' + x.id + '">Editar</button>') + "</td></tr>";
        }).join("") + "</tbody></table></div>";
      }).join("") + (ls.length ? "" : '<div class="cartao vazio">Nada com essa busca.</div>');
    $("#em-busca", c).value = filtro;
    $("#em-busca", c).oninput = function () { filtro = this.value; var pos = this.selectionStart; ver(c, P); var n = $("#em-busca", c); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* sem seleção */ } };
    $("#em-novo", c).onclick = function () { if (semTabela) { A.avisar("Rode o supabase.sql no Supabase para poder editar.", "erro"); return; } form(c, null); };
    $("#em-tudo", c).onclick = function () { copiar(textoTudo(grupos), "Todos os dados copiados"); };
    $("#em-tudo-c", c).onclick = function () { compartilhar(textoTudo(grupos)); };
    $("#em-banco", c).onclick = function () { blocoBanco(); };
    $("#em-lerdoc", c).onclick = function () {
      if (semTabela) { A.avisar("Rode o supabase.sql no Supabase para poder guardar os dados lidos.", "erro"); return; }
      if (!window.AGE_LERDOC || !window.AGE_PAG) { A.avisar("Leitor de documentos indisponível.", "erro"); return; }
      var inp = document.createElement("input"); inp.type = "file"; inp.multiple = true; inp.accept = "image/*,application/pdf,.pdf";
      inp.onchange = function () { var fs = Array.prototype.slice.call(inp.files || []); if (fs.length) window.AGE_LERDOC.janelaDados(fs, P, function () { dados = null; ver(c, P); }); };
      inp.click();
    };
    $$("[data-em-sh]", c).forEach(function (bt) { bt.onclick = function () { var x = dados.filter(function (y) { return String(y.id) === bt.dataset.emSh; })[0]; compartilhar(x.rotulo + ": " + (x.valor || "")); }; });
    $$("[data-em-cp]", c).forEach(function (bt) { bt.onclick = function () { var x = dados.filter(function (y) { return String(y.id) === bt.dataset.emCp; })[0]; copiar(x.valor || "", x.rotulo + " copiado"); }; });
    $$("[data-em-ed]", c).forEach(function (bt) { bt.onclick = function () { form(c, dados.filter(function (y) { return String(y.id) === bt.dataset.emEd; })[0]); }; });
  }

  function textoTudo(grupos) {
    return ((A.CFG.EMPRESA || {}).nome || "AGE") + " — dados da empresa\n" + grupos.map(function (g) {
      var gs = dados.filter(function (x) { return x.grupo === g; }); return gs.length ? "\n" + g + "\n" + gs.map(function (x) { return x.rotulo + ": " + (x.valor || ""); }).join("\n") : "";
    }).join("\n");
  }
  // 📤 menu de compartilhar do celular; no computador abre o WhatsApp com o texto pronto
  function compartilhar(t) {
    if (navigator.share) navigator.share({ text: t }).catch(function () { /* cancelou */ });
    else A.abrirZap("https://wa.me/?text=" + encodeURIComponent(t));
  }
  function valorDe(g, r) { var x = dados.filter(function (y) { return y.grupo === g && y.rotulo === r; })[0]; return x && x.valor ? x.valor : ""; }
  // bloco pronto para mandar a quem vai pagar/transferir: razão social, CNPJ e dados do banco
  function blocoBanco() {
    var linhas = [], rs = valorDe("Identificação", "Razão social") || valorDe("Identificação", "Nome fantasia"), cn = valorDe("Identificação", "CNPJ");
    if (rs) linhas.push(rs); if (cn) linhas.push("CNPJ: " + cn);
    var bc = valorDe("Banco", "Banco"), ag = valorDe("Banco", "Agência"), ct = valorDe("Banco", "Conta");
    if (bc || ag || ct) { if (bc) linhas.push("Banco: " + bc); if (ag) linhas.push("Agência: " + ag); if (ct) linhas.push("Conta: " + ct); }
    else { var junto = valorDe("Banco", "Banco / agência / conta"); if (junto) linhas.push(junto); }
    var tt = valorDe("Banco", "Titular da conta"); if (tt) linhas.push("Titular: " + tt);
    var px = valorDe("Banco", "Chave Pix"); if (px) linhas.push("Pix: " + px);
    if (!linhas.length) { A.avisar("Nenhum dado bancário cadastrado ainda.", "erro"); return; }
    var t = "Dados para pagamento\n" + linhas.join("\n");
    var j = A.janela('<pre style="white-space:pre-wrap;word-break:break-word;margin:0">' + esc(t) + '</pre><div class="acoes"><button class="prim" id="eb-cp">📋 Copiar</button><button id="eb-sh">📤 Compartilhar</button></div>', { titulo: "💳 Dados bancários" });
    $("#eb-cp", j.el).onclick = function () { copiar(t, "Dados bancários copiados"); };
    $("#eb-sh", j.el).onclick = function () { compartilhar(t); };
  }

  function form(c, x) {
    var j = A.janela('<label for="ef2-g">Grupo</label><select id="ef2-g">' + GRUPOS.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + "</option>"; }).join("") + "</select>" +
      '<label for="ef2-r">Nome do dado *</label><input id="ef2-r" maxlength="80" placeholder="Ex.: Inscrição estadual">' +
      '<label for="ef2-v">Valor</label><textarea id="ef2-v" rows="3" maxlength="1000"></textarea>' +
      '<p class="mudo peq">Não coloque senhas nem chaves secretas.</p>' +
      '<div class="acoes"><button class="prim" id="ef2-ok">Salvar</button>' + (x ? '<button class="perigo" id="ef2-del">Apagar</button>' : "") + "</div>", { titulo: x ? "Editar dado" : "Novo dado", semRascunho: true }), el = j.el;
    $("#ef2-g", el).value = x ? x.grupo : "Outros"; $("#ef2-r", el).value = x ? x.rotulo : ""; $("#ef2-v", el).value = x ? x.valor || "" : "";
    function fim(r) { if (r && r.error) throw r.error; dados = null; j.fechar(); ver(c, P); }
    $("#ef2-ok", el).onclick = function () {
      var r = $("#ef2-r", el).value.trim(); if (!r) { A.avisar("Dê um nome ao dado.", "erro"); return; }
      var d = { grupo: $("#ef2-g", el).value, rotulo: r, valor: $("#ef2-v", el).value.trim() || null, atualizado_em: new Date().toISOString() };
      Promise.resolve(x ? P.sb.from("empresa_dados").update(d).eq("id", x.id) : P.sb.from("empresa_dados").insert(Object.assign(d, { ordem: 100 }))).then(fim)
        .catch(function (e) { A.avisar(/duplicate|unique|23505/i.test(String((e && (e.message || e.code)) || e)) ? "Já existe um dado com esse nome nesse grupo." : (A.msgErro ? A.msgErro(e) : e.message), "erro"); });
    };
    if (x) $("#ef2-del", el).onclick = function () { if (!A.confirmar("Apagar “" + x.rotulo + "”?")) return; Promise.resolve(P.sb.from("empresa_dados").delete().eq("id", x.id)).then(fim).catch(function (e) { A.avisar(A.msgErro ? A.msgErro(e) : e.message, "erro"); }); };
  }

  // dados da empresa para outras telas (contratos...): carrega (e grava a lista inicial na 1ª vez) e devolve [{grupo, rotulo, valor}]
  function lista(ctx) {
    if (!P) P = ctx;
    return new Promise(function (ok) { if (dados) { ok(dados); return; } carregar(function () { ok(dados || []); }); });
  }
  window.AGE_EMPRESA = { ver: ver, lista: lista, recarregar: function () { dados = null; } };
})();
