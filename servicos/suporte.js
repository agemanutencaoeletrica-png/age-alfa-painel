// 🛟 Suporte GEDia — página separada do painel (suporte.html). Só administrador entra (mesmo login do painel).
// Guarda no banco da AGE: clientes do GEDia, cobranças (mensalidade e implantação) e chamados.
// NÃO acessa os dados dos clientes: cada cliente tem o próprio banco e nunca pedimos senha nem chave secreta.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  // nome da Edge Function de cobrança como foi publicada no Supabase da AGE (o código dela é o gedia-funcoes/gedia-cobrar.ts)
  var FN_COBRAR = "dynamic-endpoint";
  var app = $("#app"), sb = null;
  var D = { cli: [], cob: [], cha: [], ind: [], ctr: [], leads: [], leadsExiste: false };
  var F = { cliProd: "gedia", cliSt: "ativos", cliBusca: "", cobSt: "receber", cobMes: "", chaSt: "abertos", ctrSt: "assinado", ctrCli: "" };

  // Módulos que o dono pode liberar a cada cliente (Hoje, Dados da empresa e Lixeira são fixos). Mantenha igual ao ABAS do GEDia.
  var MODS = [["agenda", "📅 Agenda"], ["clientes", "👥 Clientes"], ["caixaserv", "📊 Caixa da empresa"], ["estoque", "📦 Estoque"], ["pedidos", "📋 Pedidos"], ["calculadora", "🧮 Calculadora"],
    ["compras", "🧾 Compras"], ["ferramentas", "🧰 Ferramentas"], ["equipe", "Equipe"], ["contratos", "📜 Contratos"], ["propostas", "📑 Propostas prontas"], ["orcamentos", "Orçamentos"],
    ["docs", "📁 Documentos da firma"], ["impostos", "🧾 Impostos e dívidas"], ["faturamento", "💼 Notas e resultado"], ["socios", "👔 Sócios"], ["parceiros", "🤝 Parceiros"],
    ["relatorios", "Relatórios"], ["precos", "💲 Preços"], ["veiculos", "🚗 Veículos"], ["ponto", "Ponto"], ["pagamentos", "💰 Pagamentos"], ["acessos", "🔑 Acessos"], ["catalogo", "🪑 Catálogo"]];
  var COTAS = { basico: 10, medio: 15, completo: null };   // quantos módulos escolhidos por plano (completo = todos); acima disso: R$ 30/mês cada
  var STATUS_CLI = { implantacao: "Em implantação", ativo: "Ativo", pausado: "Pausado", cancelado: "Cancelado" };
  var COR_CLI = { implantacao: "atencao", ativo: "bom", pausado: "", cancelado: "critico" };
  var STATUS_CHA = { aberto: "Aberto", andamento: "Em andamento", resolvido: "Resolvido" };
  var COR_CHA = { aberto: "critico", andamento: "atencao", resolvido: "bom" };
  var CHECK = [["conta", "Criou a conta no Supabase"], ["projeto", "Criou o projeto"], ["sql", "Rodou o código de instalação (SQL)"],
    ["login", "Criou o login e liberou como administrador"], ["dados", "Enviou a URL do projeto e a chave pública"],
    ["endereco", "Recebeu o endereço do GEDia"], ["instalou", "Instalou no celular e abriu"], ["treino", "Treinamento / conferência feita"], ["pago1", "Pagou a implantação"]];
  var PRODUTO = "GEDia";
  // produtos que a AGE aluga: o GEDia e o app dos parceiros dos Supermercados BH (abreviado SuperMec-BH)
  var PRODUTOS = { gedia: "GEDia", supermec: "Parceiros SuperMec-BH" };
  function prod(x) { return PRODUTOS[x && x.produto] || PRODUTO; }

  function q(p) { return p.then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function falhou(e) { var m = A.msgErro(e); if (/does not exist|schema cache|gedia_/i.test(m)) m = "Rode no Supabase o arquivo suporte-gedia.sql (ou o supabase.sql atualizado) e toque em ↻."; A.avisar(m, "erro"); }
  function hoje() { return A.isoLocal(new Date()); }
  function porId(l, id) { for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function cliNome(id) { var c = porId(D.cli, id); return c ? c.nome : "(cliente apagado)"; }
  function num(v) { return A.lerNumero(v); }
  function nulo(v) { v = String(v == null ? "" : v).trim(); return v === "" ? null : v; }
  function copiar(t) {
    var ok = function () { A.avisar("Copiado", "ok"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { A.avisar("Não consegui copiar. Selecione o texto e copie.", "erro"); });
    else { var x = document.createElement("textarea"); x.value = t; document.body.appendChild(x); x.select(); try { document.execCommand("copy"); ok(); } catch (e) { A.avisar("Selecione o texto e copie.", "erro"); } x.remove(); }
  }
  function atrasada(c) { return !c.pago_em && c.vencimento < hoje(); }

  // ---------- login ----------
  function campoSenha(id) {
    return '<label for="' + id + '">Senha</label><input id="' + id + '" type="password" autocomplete="current-password" required>';
  }
  function telaLogin(msg) {
    app.innerHTML = '<div class="entrada"><div class="marca-g">AGE</div><h2 style="text-align:center;margin-bottom:14px">Suporte ' + PRODUTO + '</h2>' +
      '<form class="cartao" id="f-login"><label for="l-email">E-mail</label><input id="l-email" type="email" autocomplete="username" autocapitalize="none" required>' +
      campoSenha("l-senha") + '<div id="l-msg">' + (msg ? '<div class="aviso erro">' + esc(msg) + "</div>" : "") + "</div>" +
      '<div class="acoes"><button class="prim" type="submit">Entrar</button></div>' +
      '<p class="mudo peq" style="margin:12px 0 0">É o mesmo login do painel da AGE.</p></form></div>';
    $("#f-login").onsubmit = function (ev) {
      ev.preventDefault();
      var b = $("button[type=submit]", this);
      A.ocupado(b, true, "Entrando...");
      sb.auth.signInWithPassword({ email: $("#l-email").value.trim().toLowerCase(), password: $("#l-senha").value }).then(function (r) {
        if (r.error) throw r.error;
        return verificar();
      }).catch(function (e) {
        A.ocupado(b, false);
        var m = A.msgErro(e);
        if (/Invalid login/i.test(m)) m = "E-mail ou senha errados.";
        $("#l-msg").innerHTML = '<div class="aviso erro">' + esc(m) + "</div>";
      });
    };
  }
  function verificar() {
    app.innerHTML = '<div class="vazio">Carregando...</div>';
    return q(sb.rpc("eh_admin")).then(function (ok) {
      if (!ok) return sb.auth.signOut().then(function () { telaLogin("Este e-mail não está autorizado como administrador."); });
      return carregar().then(montar);
    }).catch(function (e) { telaLogin(A.msgErro(e)); });
  }
  function carregar() {
    D.sem = false;
    return Promise.all([
      q(sb.from("gedia_clientes").select("*").order("nome")).catch(function (e) { D.sem = true; falhou(e); return []; }),
      q(sb.from("gedia_cobrancas").select("*").order("vencimento", { ascending: false }).limit(3000)).catch(function () { return []; }),
      q(sb.from("gedia_chamados").select("*").order("aberto_em", { ascending: false }).limit(2000)).catch(function () { return []; }),
      q(sb.from("gedia_indicacoes").select("*").order("criado_em", { ascending: false }).limit(1000)).catch(function () { D.semInd = true; return []; }),
      q(sb.from("gedia_contratos").select("*").order("gerado_em", { ascending: false }).limit(2000)).catch(function () { D.semCtr = true; return []; }),
      q(sb.from("app_config").select("*").eq("chave", CH_LEADS)).catch(function () { return []; })
    ]).then(function (r) {
      D.cli = r[0]; D.cob = r[1]; D.cha = r[2]; D.ind = r[3]; D.ctr = r[4];
      var c = r[5] && r[5][0]; D.leadsExiste = !!c; D.leads = c && c.valor && Array.isArray(c.valor.itens) ? c.valor.itens : [];
    });
  }

  // ---------- estrutura ----------
  var ABAS = [["resumo", "📊 Resumo"], ["clientes", "👥 Clientes"], ["bh", "🏪 Parceiros BH"], ["cobrancas", "💳 Cobranças"], ["chamados", "🛟 Chamados"], ["indicacoes", "🎁 Indicações"], ["contratos", "📜 Contratos"]];
  function montar() {
    app.innerHTML = '<div class="topo"><div class="marca">AGE</div><div><div class="nome">Suporte ' + PRODUTO + ' · SuperMec-BH</div><div class="sub">Gestão dos clientes do GEDia e dos Parceiros SuperMec-BH</div></div>' +
      '<div class="dir"><button class="leve peq oculto" id="b-instalar">📲 Instalar app</button><a class="botao leve peq" href="index.html" id="b-painel">↩ Painel AGE</a>' +
      '<button class="leve peq" id="b-recarregar" aria-label="Atualizar">↻</button><button class="leve peq" id="b-sair">Sair</button></div></div>' +
      '<nav class="abas" id="abas"></nav><main id="conteudo"></main>';
    A.ligarInstalar($("#b-instalar"));
    $("#b-sair").onclick = function () { sb.auth.signOut(); };
    $("#b-recarregar").onclick = function () { carregar().then(function () { rota(); A.avisar("Atualizado"); }); };
    window.removeEventListener("hashchange", rota); window.addEventListener("hashchange", rota);
    rota();
  }
  function rota() {
    var h = location.hash.slice(1) || "resumo";
    if (!ABAS.some(function (a) { return a[0] === h; })) h = "resumo";
    var aberto = D.cha.filter(function (c) { return c.status !== "resolvido"; }).length, atr = D.cob.filter(atrasada).length, novosLeads = D.ind.filter(function (l) { return l.status === "lead"; }).length, retBH = D.leads.filter(function (l) { return leadAberto(l) && l.retorno && l.retorno <= hoje(); }).length;
    $("#abas").innerHTML = ABAS.map(function (a) {
      return '<a href="#' + a[0] + '" class="' + (a[0] === h ? "ativa" : "") + '">' + a[1] +
        (a[0] === "chamados" && aberto ? '<span class="cont">' + aberto + "</span>" : "") +
        (a[0] === "cobrancas" && atr ? '<span class="cont">' + atr + "</span>" : "") +
        (a[0] === "indicacoes" && novosLeads ? '<span class="cont">' + novosLeads + "</span>" : "") +
        (a[0] === "bh" && retBH ? '<span class="cont" title="Interessados para retornar hoje ou atrasados">' + retBH + "</span>" : "") + "</a>";
    }).join("");
    var c = $("#conteudo");
    c.innerHTML = D.sem ? '<div class="aviso erro">As tabelas do Suporte ainda não existem. No Supabase: SQL Editor → cole o conteúdo do arquivo <b>suporte-gedia.sql</b> → Run. Depois toque em ↻.</div>' : "";
    var d = document.createElement("div"); c.appendChild(d);
    ({ resumo: vResumo, clientes: vClientes, cobrancas: vCobrancas, chamados: vChamados, indicacoes: vIndicacoes, contratos: vContratos, bh: vBH })[h](d);
  }

  // ---------- 🏪 PARCEIROS BH: interessados (antes de virar cliente) e parceiros ativos, separados dos clientes do GEDia ----------
  var CH_LEADS = "bh_interessados";           // guardado em app_config do banco da AGE (não precisa de SQL)
  var PRECO_MENSAL = 200, PRECO_SETUP = 300;  // valores combinados para os parceiros do BH
  var ST_LEAD = { interessado: "Interessado", negociando: "Negociando", fechado: "Virou parceiro", descartado: "Sem interesse" };
  var COR_LEAD = { interessado: "atencao", negociando: "atencao", fechado: "bom", descartado: "" };
  function leadAberto(l) { return l.status === "interessado" || l.status === "negociando"; }
  function gravarLeads() {
    try { localStorage.setItem("age_bh_interessados", JSON.stringify(D.leads)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: { itens: D.leads }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(D.leadsExiste ? sb.from("app_config").update(d).eq("chave", CH_LEADS) : sb.from("app_config").insert(Object.assign({ chave: CH_LEADS }, d)))
      .then(function (r) { if (r && r.error) throw r.error; D.leadsExiste = true; });
  }
  function foneZap(t) { var d = String(t || "").replace(/\D/g, ""); if (!d) return ""; return "https://wa.me/" + (d.length <= 11 ? "55" + d : d); }
  function msgBH(nome, tipo) {
    var n = (nome || "").split(" ")[0] || "tudo bem", vid = "https://agemanutencaoeletrica-png.github.io/age-alfa-painel/servicos/apresentacao.html", din = function (v) { return A.dinheiro(v); };
    if (tipo === "retorno") return "Olá, " + n + "! Tudo bem? Passando para saber se você conseguiu ver o app dos prestadores dos Supermercados BH que te apresentei. Veja em vídeos curtos: " + vid + "\nPosso te mostrar rapidinho como funciona? Instalação " + din(PRECO_SETUP) + " (uma vez) e " + din(PRECO_MENSAL) + " por mês.";
    return "Olá, " + n + "! Aqui é da AGE Elétrica e Pintura. Montei um app para nós, prestadores dos Supermercados BH, controlarmos os chamados sem planilha nem papel:\n" +
      "• Importa os chamados do portal do BH (é só colar a lista ou enviar o PDF)\n• Avisos de pagamento e pedidos de nota do BH num lugar só\n• Fotos dos serviços organizadas por loja, chamado e data\n" +
      "• Agenda, rotas, lojas e ponto da equipe\n• Faturamento, notas e mensagem pronta para o seu contador\n\n" +
      "Os dados ficam só no seu app (banco próprio): nada se mistura com outro prestador.\n\n🎬 Veja em vídeos curtos como funciona: " + vid + "\n\nValores: " + din(PRECO_SETUP) + " de instalação (uma vez) + " + din(PRECO_MENSAL) + " por mês.\nPosso te mostrar? É só me responder.";
  }
  function janelaMsg(nome, zapNum) {
    var ms = [["Apresentação", msgBH(nome, "apresentacao")], ["Retorno (lembrar)", msgBH(nome, "retorno")]];
    var j = A.janela('<select id="bm-ms">' + ms.map(function (m, i) { return '<option value="' + i + '">' + esc(m[0]) + "</option>"; }).join("") + '</select><textarea id="bm-t" rows="12"></textarea>' +
      '<div class="acoes"><button id="bm-c">📋 Copiar</button><a class="botao zap" id="bm-z" target="_blank" rel="noopener">📲 WhatsApp</a></div>', { titulo: "💬 Mensagem para o prestador do BH", larga: true });
    var el = j.el;
    function mostrar() {
      var t = ms[Number($("#bm-ms", el).value)][1]; $("#bm-t", el).value = t;
      var base = foneZap(zapNum); $("#bm-z", el).href = (base || "https://wa.me/") + "?text=" + encodeURIComponent($("#bm-t", el).value);
    }
    $("#bm-ms", el).onchange = mostrar; $("#bm-t", el).oninput = function () { var base = foneZap(zapNum); $("#bm-z", el).href = (base || "https://wa.me/") + "?text=" + encodeURIComponent(this.value); };
    $("#bm-c", el).onclick = function () { copiar($("#bm-t", el).value); };
    mostrar();
  }
  function linhaLead(l) {
    var r = l.retorno, d = r ? A.dataSimples(r) : "", cls = !r ? "" : r < hoje() ? "critico" : r === hoje() ? "atencao" : "bom";
    return '<div class="cartao clic" data-lead="' + l.id + '"><div class="linha"><b>' + esc(l.empresa || l.nome) + '</b> <span class="selo ' + COR_LEAD[l.status] + '">' + ST_LEAD[l.status] + "</span>" +
      '<span class="dir">' + (r ? '<span class="selo ' + cls + '">' + (r < hoje() ? "🔴 retornar (atrasado " + d + ")" : r === hoje() ? "🟠 retornar HOJE" : "📅 retornar " + d) + "</span>" : '<span class="mudo peq">sem data de retorno</span>') + "</span></div>" +
      '<div class="mudo peq">' + esc([l.empresa ? l.nome : "", l.whatsapp, l.servico].filter(Boolean).join(" · ")) + (l.obs ? " — " + esc(String(l.obs).slice(0, 100)) : "") + "</div></div>";
  }
  function vBH(c) {
    var abertos = D.leads.filter(leadAberto).sort(function (a, b) { return String(a.retorno || "9999").localeCompare(String(b.retorno || "9999")); });
    var arquivados = D.leads.filter(function (l) { return !leadAberto(l); });
    var parceiros = D.cli.filter(function (x) { return x.produto === "supermec" && x.status !== "cancelado"; });
    var hojeRet = abertos.filter(function (l) { return l.retorno && l.retorno <= hoje(); }).length, mens = parceiros.filter(function (x) { return x.status === "ativo"; }).reduce(function (t, x) { return t + (Number(x.mensalidade) || 0); }, 0);
    c.innerHTML = '<div class="cab-secao"><h2>🏪 Parceiros BH</h2><span><button class="prim" id="bh-novo">➕ Novo interessado</button> <button id="bh-msg">💬 Mensagem de apresentação</button></span></div>' +
      '<p class="mudo peq">Todos os prestadores do BH num lugar só, separados dos clientes do GEDia. Instalação ' + A.dinheiro(PRECO_SETUP) + " + " + A.dinheiro(PRECO_MENSAL) + " por mês.</p>" +
      '<div class="grade">' + kpi("Interessados", abertos.length, "") + kpi("Retornar hoje ou atrasados", hojeRet, hojeRet ? "critico" : "") + kpi("Parceiros", parceiros.length, "") + kpi("Mensalidade dos ativos", A.dinheiro(mens), "bom") + "</div>" +
      '<h3>📞 Interessados (para retornar)</h3>' + (abertos.length ? abertos.map(linhaLead).join("") : '<p class="mudo">Nenhum interessado em aberto. Toque em ➕ Novo interessado para anotar quem você abordar.</p>') +
      '<div class="cab-secao"><h3 style="margin:14px 0 4px">🏪 Parceiros</h3><button id="bh-novop">➕ Novo parceiro (já fechou)</button></div>' +
      (parceiros.length ? parceiros.map(function (x) {
        var ab = D.cha.filter(function (h) { return h.cliente_id === x.id && h.status !== "resolvido"; }).length, atr = D.cob.filter(function (h) { return h.cliente_id === x.id && atrasada(h); }).length;
        var feitos = CHECK.filter(function (k) { return (x.checklist || {})[k[0]]; }).length;
        return '<div class="cartao clic" data-cli="' + x.id + '"><div class="linha"><b>' + esc(x.nome) + '</b> <span class="selo ' + COR_CLI[x.status] + '">' + STATUS_CLI[x.status] + '</span><span class="dir mudo peq">' + (x.mensalidade ? A.dinheiro(x.mensalidade) + "/mês" : "") + "</span></div>" +
          '<div class="mudo peq">' + esc([x.responsavel, x.whatsapp || x.telefone, x.email].filter(Boolean).join(" · ")) + '</div><div class="peq">' + (x.status === "implantacao" ? "Implantação: " + feitos + "/" + CHECK.length + " · " : "") +
          (ab ? '<span class="selo atencao">' + ab + " chamado(s)</span> " : "") + (atr ? '<span class="selo critico">' + atr + " atrasada(s)</span>" : "") + "</div></div>";
      }).join("") : '<p class="mudo">Nenhum parceiro ainda. Quando um interessado fechar, toque nele e em “✅ Virou parceiro”.</p>') +
      (arquivados.length ? '<details style="margin-top:12px"><summary class="mudo">Arquivados (' + arquivados.length + ")</summary>" + arquivados.map(linhaLead).join("") + "</details>" : "");
    $("#bh-novo", c).onclick = function () { editarLead(null); };
    $("#bh-msg", c).onclick = function () { janelaMsg("", ""); };
    $("#bh-novop", c).onclick = function () { editarCliente(null, { produto: "supermec", mensalidade: PRECO_MENSAL, taxa_setup: PRECO_SETUP }); };
    $$("[data-lead]", c).forEach(function (el) { el.onclick = function () { editarLead(porId(D.leads, el.dataset.lead)); }; });
    $$("[data-cli]", c).forEach(function (el) { el.onclick = function () { editarCliente(porId(D.cli, el.dataset.cli)); }; });
  }
  function editarLead(l) {
    var novo = !l; l = l || { id: A.uuid(), status: "interessado", retorno: "", criado_em: new Date().toISOString() };
    var j = A.janela('<label for="el-emp">Empresa do prestador</label><input id="el-emp" maxlength="160" placeholder="Ex.: Elétrica Silva">' +
      '<div class="grade"><div><label for="el-nome">Contato (nome) *</label><input id="el-nome" maxlength="160"></div><div><label for="el-zap">WhatsApp</label><input id="el-zap" type="tel" maxlength="40"></div></div>' +
      '<label for="el-serv">O que ele faz</label><input id="el-serv" maxlength="160" placeholder="Ex.: elétrica, hidráulica, refrigeração">' +
      '<div class="grade"><div><label for="el-st">Situação</label><select id="el-st">' + Object.keys(ST_LEAD).map(function (k) { return '<option value="' + k + '">' + ST_LEAD[k] + "</option>"; }).join("") + '</select></div><div><label for="el-ret">Data para retornar</label><input id="el-ret" type="date"></div></div>' +
      '<label for="el-obs">Anotações</label><textarea id="el-obs" rows="3" maxlength="1000" placeholder="Ex.: pediu para ver na semana que vem; tem 3 lojas no contrato"></textarea>' +
      '<div class="acoes"><button class="prim" id="el-salvar">💾 Salvar</button><button id="el-msg">💬 Mensagem</button>' + (novo ? "" : '<button id="el-virou">✅ Virou parceiro</button><button class="perigo dir" id="el-apagar">🗑 Apagar</button>') + "</div>",
      { titulo: novo ? "➕ Novo interessado" : "📞 " + (l.empresa || l.nome), larga: true, semRascunho: true });
    var el = j.el;
    $("#el-emp", el).value = l.empresa || ""; $("#el-nome", el).value = l.nome || ""; $("#el-zap", el).value = l.whatsapp || ""; $("#el-serv", el).value = l.servico || "";
    $("#el-st", el).value = l.status; $("#el-ret", el).value = l.retorno || ""; $("#el-obs", el).value = l.obs || "";
    function ler() {
      l.empresa = $("#el-emp", el).value.trim(); l.nome = $("#el-nome", el).value.trim(); l.whatsapp = $("#el-zap", el).value.trim(); l.servico = $("#el-serv", el).value.trim();
      l.status = $("#el-st", el).value; l.retorno = $("#el-ret", el).value; l.obs = $("#el-obs", el).value.trim();
    }
    function guardar() {
      ler(); if (!l.nome && !l.empresa) { A.avisar("Escreva o nome do contato ou da empresa.", "erro"); return null; }
      if (!l.nome) l.nome = l.empresa;
      var i = D.leads.findIndex(function (x) { return x.id === l.id; }); if (i >= 0) D.leads[i] = l; else D.leads.unshift(l);
      return gravarLeads();
    }
    $("#el-salvar", el).onclick = function () {
      var p = guardar(); if (!p) return; var b = this; A.ocupado(b, true, "Salvando...");
      p.then(function () { j.fechar(); A.avisar("Salvo", "ok"); rota(); }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    $("#el-msg", el).onclick = function () { ler(); janelaMsg(l.nome, l.whatsapp); };
    if (!novo) {
      $("#el-apagar", el).onclick = function () {
        if (!A.confirmar("Apagar este interessado?")) return;
        D.leads = D.leads.filter(function (x) { return x.id !== l.id; });
        gravarLeads().then(function () { j.fechar(); A.avisar("Apagado", "ok"); rota(); }).catch(falhou);
      };
      $("#el-virou", el).onclick = function () {   // cria o parceiro (produto SuperMec-BH, com os valores combinados) e marca o interessado como fechado
        ler(); if (!A.confirmar("Criar " + (l.empresa || l.nome) + " como parceiro do BH (instalação " + A.dinheiro(PRECO_SETUP) + " + " + A.dinheiro(PRECO_MENSAL) + "/mês)?")) return;
        var b = this; A.ocupado(b, true, "Criando...");
        q(sb.from("gedia_clientes").insert({ nome: l.empresa || l.nome, responsavel: l.nome, whatsapp: nulo(l.whatsapp), ramo: nulo(l.servico), origem: "Interessado (Parceiros BH)", produto: "supermec",
          mensalidade: PRECO_MENSAL, taxa_setup: PRECO_SETUP, status: "implantacao", entrada: hoje(), checklist: {}, obs: nulo(l.obs) }).select().single()).then(function (n) {
          D.cli.push(n); D.cli.sort(function (a, b2) { return String(a.nome).localeCompare(String(b2.nome), "pt-BR"); });
          l.status = "fechado"; l.cliente_id = n.id; return gravarLeads();
        }).then(function () { j.fechar(); A.avisar("Parceiro criado. Siga a lista de implantação na ficha dele.", "ok"); rota(); }).catch(function (e) { A.ocupado(b, false); falhou(e); });
      };
    }
  }

  // ---------- indicações ----------
  // Uma aba só: contato → ficha → 1ª mensalidade paga → mês grátis ganho → mês grátis usado. Agrupado por quem indicou.
  var ST_IND = { lead: "Novo contato", cliente: "Virou cliente", pago: "Pagou (mês grátis dado)", descartado: "Descartado" };
  var ST_CLI = { implantacao: "em implantação", ativo: "ativo", pausado: "pausado", cancelado: "cancelado" };
  var OBS_GRATIS = "Mês grátis (indicação)";
  function primeiroPago(cid) {
    var d = D.cob.filter(function (h) { return h.cliente_id === cid && h.pago_em && Number(h.valor) > 0 && !/implanta/i.test(h.referencia || ""); }).map(function (h) { return h.pago_em; }).sort();
    return d[0] || "";
  }
  function passo(ok, titulo, det) { return '<span class="selo ' + (ok ? "bom" : "") + '" style="' + (ok ? "" : "opacity:.55;") + '">' + (ok ? "✔ " : "○ ") + titulo + (det ? " · " + det : "") + "</span>"; }
  function vIndicacoes(c) {
    if (D.semInd) { c.innerHTML = '<div class="aviso erro">Rode no Supabase o arquivo <b>suporte-gedia-indicacao.sql</b> e toque em ↻.</div>'; return; }
    var vinc = {}, itens = [];
    D.ind.forEach(function (l) {
      if (l.indicado_id) vinc[l.indicado_id] = 1;
      if (l.status === "descartado") return;
      itens.push({ ind: l.indicador_id, nome: l.empresa || l.nome, quem: l.nome, zap: l.whatsapp, lead: l, cli: l.indicado_id ? porId(D.cli, l.indicado_id) : null, data: String(l.criado_em).slice(0, 10) });
    });
    D.cli.forEach(function (x) { if (x.indicado_por && !vinc[x.id]) itens.push({ ind: x.indicado_por, nome: x.nome, quem: x.responsavel || "", zap: x.whatsapp || "", lead: null, cli: x, data: String(x.criado_em || "").slice(0, 10) }); });
    itens.forEach(function (i) { i.pago = i.cli && i.cli.indicacao_creditada ? (primeiroPago(i.cli.id) || "ok") : ""; });
    var grupos = {};
    itens.forEach(function (i) { (grupos[i.ind] = grupos[i.ind] || []).push(i); });
    var ids = Object.keys(grupos).sort(function (a, b) { return cliNome(a).localeCompare(cliNome(b)); });
    var tGanhos = 0, tUsados = 0, tSaldo = 0;
    var blocos = ids.map(function (id) {
      var g = grupos[id], dono = porId(D.cli, id);
      var ganhos = g.filter(function (i) { return i.pago; }).sort(function (a, b) { return String(a.pago).localeCompare(String(b.pago)); });
      var usos = D.cob.filter(function (h) { return h.cliente_id === id && h.obs === OBS_GRATIS; }).sort(function (a, b) { return String(a.vencimento).localeCompare(String(b.vencimento)); });
      var saldo = dono ? Number(dono.meses_gratis) || 0 : 0;
      tGanhos += ganhos.length; tUsados += usos.length; tSaldo += saldo;
      ganhos.forEach(function (i, n) { i.uso = usos[n] || null; });
      g.sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); });
      return '<div class="cartao"><div class="linha"><b>🎁 ' + esc(cliNome(id)) + '</b><span class="dir peq">' + g.length + " indicado(s) · ganhou <b>" + ganhos.length + "</b> · usou <b>" + usos.length + "</b> · saldo <b>" + saldo + "</b></span></div>" +
        (saldo > 0 ? '<div class="acoes" style="margin-top:6px"><span class="mudo peq">O sistema aplica sozinho na próxima cobrança em aberto.</span><button class="peq" data-usar="' + esc(id) + '"' + (dono && dono.asaas_subscription_id ? "" : " disabled") + '>Aplicar agora</button></div>' + (dono && dono.asaas_subscription_id ? "" : '<div class="mudo peq">Sem cobrança automática ativa: aplica quando for ativada.</div>') : "") +
        g.map(function (i) {
          var l = i.lead, cli = i.cli;
          var uso = i.uso ? "usado em " + esc(String(i.uso.referencia)) : (i.pago ? (saldo > 0 ? "a usar" : "") : "");
          return '<div style="border-top:1px solid var(--borda,#0002);margin-top:8px;padding-top:8px"' + (l ? ' data-ind="' + esc(l.id) + '"' : "") + '><div class="linha"><b>' + esc(i.nome) + "</b>" + (i.quem && i.quem !== i.nome ? '<span class="mudo peq"> · ' + esc(i.quem) + "</span>" : "") + "</div>" +
            '<div class="mudo peq">' + esc(i.zap) + (i.data ? " · " + A.dataSimples(i.data) : "") + (l ? "" : " · indicação direta (sem formulário)") + "</div>" +
            '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">' + passo(true, "Contato") + passo(!!cli, "Ficha", cli ? ST_CLI[cli.status] || cli.status : "") +
            passo(!!i.pago, "Pagou 1ª mensalidade", i.pago && i.pago !== "ok" ? A.dataSimples(i.pago) : "") + passo(!!i.uso, "Mês grátis", i.pago ? (i.uso ? uso : "ganho, " + (uso || "no saldo")) : "") + "</div>" +
            (l && l.status === "lead" ? '<div class="acoes"><a class="botao zap peq" target="_blank" rel="noopener" href="' + esc(A.linkZap(l.whatsapp, "Olá, " + l.nome.split(" ")[0] + "! Aqui é da AGE. Você pediu informações sobre o GEDia por indicação de " + cliNome(l.indicador_id) + ". Posso te explicar rapidinho?")) + '">📲 Chamar</a><button class="peq prim" data-ficha>➕ Criar ficha do cliente</button><button class="peq" data-desc>Descartar</button></div>' : "") + "</div>";
        }).join("") + "</div>";
    });
    var nLeads = itens.filter(function (i) { return i.lead && i.lead.status === "lead"; }).length;
    c.innerHTML = '<div class="cab-secao"><h2>🎁 Indicações</h2></div>' +
      '<div class="grade">' + kpi("Indicados", itens.length) + kpi("Novos contatos", nLeads, nLeads ? "atencao" : "") + kpi("Viraram cliente", itens.filter(function (i) { return i.cli; }).length) + kpi("Já pagaram", itens.filter(function (i) { return i.pago; }).length, "bom") +
      kpi("Meses ganhos", tGanhos) + kpi("Meses usados", tUsados) + kpi("Meses a usar", tSaldo, tSaldo ? "atencao" : "") + "</div>" +
      '<p class="mudo peq">Fluxo: contato → ficha → pagou a 1ª mensalidade (quem indicou ganha +1 mês) → o mês grátis é aplicado sozinho na próxima cobrança.</p>' +
      (blocos.length ? blocos.join("") : '<div class="cartao vazio">Nenhuma indicação ainda. Copie o link de cada cliente na ficha dele (seção 🎁 Indicação).</div>');
    $$("[data-usar]", c).forEach(function (b) {
      b.onclick = function () {
        var dono = porId(D.cli, b.dataset.usar);
        if (!A.confirmar("Aplicar 1 mês grátis de " + dono.nome + " agora? A próxima cobrança em aberto será removida no Asaas e a assinatura avança 1 mês.")) return;
        A.ocupado(b, true, "Aplicando...");
        sb.functions.invoke(FN_COBRAR, { body: { cliente_id: dono.id, acao: "usar_credito" } }).then(function (r) {
          if (r.error) { var cx = r.error.context; return (cx && cx.json ? cx.json() : Promise.resolve({})).then(function (jj) { throw new Error(jj.erro || r.error.message || "Falha ao falar com o Asaas."); }); }
          return carregar().then(function () { A.avisar("Mês grátis aplicado: cobrança de " + A.dataSimples(r.data.pulada) + " removida", "ok"); rota(); });
        }).catch(function (e) { A.ocupado(b, false); A.avisar(e.message, "erro"); });
      };
    });
    $$("[data-ind]", c).forEach(function (el) {
      var l = porId(D.ind, el.dataset.ind);
      if ($("[data-desc]", el)) $("[data-desc]", el).onclick = function () { q(sb.from("gedia_indicacoes").update({ status: "descartado" }).eq("id", l.id)).then(function () { l.status = "descartado"; rota(); }).catch(falhou); };
      if ($("[data-ficha]", el)) $("[data-ficha]", el).onclick = function () {
        var b = this; A.ocupado(b, true, "Criando...");
        q(sb.from("gedia_clientes").insert({ nome: l.empresa || l.nome, responsavel: l.nome, whatsapp: l.whatsapp, origem: "Indicação de " + cliNome(l.indicador_id), indicado_por: l.indicador_id, status: "implantacao" }).select().single()).then(function (n) {
          return q(sb.from("gedia_indicacoes").update({ status: "cliente", indicado_id: n.id }).eq("id", l.id)).then(function () { return carregar(); }).then(function () { A.avisar("Ficha criada. Complete os dados do cliente.", "ok"); rota(); editarCliente(porId(D.cli, n.id)); });
        }).catch(function (e) { A.ocupado(b, false); falhou(e); });
      };
    });
  }

  // ---------- contratos de locação ----------
  var ST_CTR = { enviado: "Aguardando assinatura", assinado: "Fechado (assinado)", cancelado: "Cancelado" };
  var COR_CTR = { enviado: "atencao", assinado: "bom", cancelado: "critico" };
  function modsDe(x) { var l = x.modulos_lista || []; return MODS.filter(function (m) { return l.indexOf(m[0]) >= 0; }); }
  function fichaAge() { return D.cli.filter(function (x) { return String(x.nome).trim().toUpperCase() === "AGE"; })[0] || null; }
  function numeroNovo() { var ano = hoje().slice(0, 4), n = D.ctr.filter(function (k) { return String(k.numero).indexOf("CT-" + ano + "-") === 0; }).length + 1; return "CT-" + ano + "-" + ("00" + n).slice(-3); }
  function imprimirContrato(k) {
    var w = window.open("", "_blank");
    if (!w) { A.avisar("O navegador bloqueou a janela. Libere pop-ups para esta página.", "erro"); return; }
    w.document.write(window.GEDIA_CONTRATO.html(window.GEDIA_CONTRATO.ler(k.texto), "Contrato " + k.numero + " - " + cliNome(k.cliente_id))); w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) { /* o usuário imprime pelo menu */ } }, 400);
  }
  function abrirContrato(k) {
    var cli = porId(D.cli, k.cliente_id) || {};
    var j = A.janela('<p class="mudo peq">' + esc(cliNome(k.cliente_id)) + " · " + esc(k.numero) + " · gerado em " + A.dataSimples(k.gerado_em) + (k.assinado_em ? " · assinado em " + A.dataSimples(k.assinado_em) : "") + '</p>' +
      '<div class="acoes"><button class="prim" id="ct-pdf">🖨 Imprimir / salvar PDF</button><button id="ct-cp">📋 Copiar texto</button><a class="botao zap" id="ct-zap" target="_blank" rel="noopener">📲 Avisar o cliente</a></div>' +
      '<div class="acoes" id="ct-st"></div>' +
      '<pre style="white-space:pre-wrap;font:13px/1.5 inherit;font-family:inherit;margin-top:10px;max-height:46vh;overflow:auto" id="ct-tx"></pre>', { titulo: "📜 Contrato", larga: true, semRascunho: true });
    var el = j.el;
    $("#ct-tx", el).textContent = k.texto;
    $("#ct-pdf", el).onclick = function () { imprimirContrato(k); };
    $("#ct-cp", el).onclick = function () { copiar(k.texto); };
    var msg = "Olá" + (cli.responsavel ? ", " + String(cli.responsavel).split(" ")[0] : "") + "! Segue o contrato de locação do GEDia (" + k.numero + ") para a sua leitura. Ele inclui a cláusula de suporte remoto. Se estiver de acordo, responda esta mensagem com: “Li e concordo com o contrato " + k.numero + "”. Qualquer dúvida, estou à disposição.";
    $("#ct-zap", el).href = cli.whatsapp ? A.linkZap(cli.whatsapp, msg) : "#";
    $("#ct-zap", el).onclick = function (ev) { if (!cli.whatsapp) { ev.preventDefault(); A.avisar("Cadastre o WhatsApp do cliente.", "erro"); } };
    var pintarSt = function () {
      var b = $("#ct-st", el);
      b.innerHTML = (k.status === "enviado" ? '<label style="width:100%">Data da assinatura / aceite</label><input type="date" id="ct-data" style="max-width:180px"><button class="prim" id="ct-ass">✅ Marcar como assinado</button>' : "") +
        (k.status !== "cancelado" ? '<button id="ct-can">⛔ Cancelar contrato</button>' : "") + (k.status !== "assinado" ? '<button id="ct-del">🗑 Apagar</button>' : "");
      if ($("#ct-data", el)) $("#ct-data", el).value = hoje();
      var mudar = function (dados, ok) { q(sb.from("gedia_contratos").update(dados).eq("id", k.id)).then(function () { Object.assign(k, dados); A.avisar(ok, "ok"); j.fechar(); rota(); }).catch(falhou); };
      if ($("#ct-ass", el)) $("#ct-ass", el).onclick = function () { var d = $("#ct-data", el).value; if (!d) { A.avisar("Informe a data.", "erro"); return; } F.ctrSt = "assinado"; mudar({ status: "assinado", assinado_em: d }, "Contrato fechado"); };
      if ($("#ct-can", el)) $("#ct-can", el).onclick = function () { if (A.confirmar("Cancelar este contrato? O texto continua guardado.")) mudar({ status: "cancelado" }, "Contrato cancelado"); };
      if ($("#ct-del", el)) $("#ct-del", el).onclick = function () { if (!A.confirmar("Apagar este contrato? Não tem volta.")) return; q(sb.from("gedia_contratos").delete().eq("id", k.id)).then(function () { D.ctr = D.ctr.filter(function (z) { return z.id !== k.id; }); A.avisar("Apagado", "ok"); j.fechar(); rota(); }).catch(falhou); };
    };
    pintarSt();
  }
  function novoContrato() {
    var ops = D.cli.filter(function (x) { return x.status !== "cancelado" && String(x.nome).trim().toUpperCase() !== "AGE"; });
    if (!ops.length) { A.avisar("Cadastre um cliente primeiro.", "erro"); return; }
    var j = A.janela('<label for="nc-cli">Cliente</label><select id="nc-cli">' + ops.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.nome) + "</option>"; }).join("") + '</select>' +
      '<div id="nc-av"></div><p class="mudo peq">O contrato é montado com os dados da ficha (valores, plano, módulos, datas) e a cláusula de suporte remoto. Confira o texto antes de enviar.</p>' +
      '<div class="acoes"><button class="prim" id="nc-ok">📜 Gerar contrato</button></div>', { titulo: "Novo contrato de locação", semRascunho: true });
    var el = j.el;
    var montar = function () { var x = porId(D.cli, $("#nc-cli", el).value); return window.GEDIA_CONTRATO.gerar(x, fichaAge(), modsDe(x), { numero: numeroNovo() }); };
    var aviso = function () {
      var r = montar(), ag = fichaAge();
      $("#nc-av", el).innerHTML = (r.pendencias.length ? '<div class="aviso erro">Faltam dados na ficha (aparecem como [PREENCHER] no texto): ' + esc(r.pendencias.join(", ")) + ". Complete a ficha antes de enviar ao cliente.</div>" : "") +
        (ag ? "" : '<div class="aviso erro">Cadastre uma ficha chamada “AGE” com o CNPJ e o endereço da AGE para preencher a parte contratada.</div>');
    };
    $("#nc-cli", el).onchange = aviso; aviso();
    $("#nc-ok", el).onclick = function () {
      var b = this, x = porId(D.cli, $("#nc-cli", el).value), r = montar();
      A.ocupado(b, true, "Gerando...");
      q(sb.from("gedia_contratos").insert({ cliente_id: x.id, numero: numeroNovo(), texto: r.texto, status: "enviado", gerado_em: hoje() }).select().single()).then(function (n) {
        D.ctr.unshift(n); F.ctrSt = "enviado"; j.fechar(); rota(); abrirContrato(n);
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
  }
  function vContratos(c) {
    if (D.semCtr) { c.innerHTML = '<div class="aviso erro">Rode no Supabase o arquivo <b>suporte-gedia-contratos.sql</b> e toque em ↻.</div>'; return; }
    var lista = D.ctr.filter(function (k) { return (F.ctrSt === "todos" || k.status === F.ctrSt) && (!F.ctrCli || k.cliente_id === F.ctrCli); });
    var fechados = {}; D.ctr.forEach(function (k) { if (k.status === "assinado") fechados[k.cliente_id] = 1; });
    var sem = D.cli.filter(function (x) { return (x.status === "ativo" || x.status === "implantacao") && String(x.nome).trim().toUpperCase() !== "AGE" && !fechados[x.id]; });
    c.innerHTML = '<div class="cab-secao"><h2>📜 Contratos</h2><button class="prim" id="ct-novo">➕ Novo contrato</button></div>' +
      (sem.length ? '<div class="aviso">Sem contrato fechado: <b>' + sem.map(function (x) { return esc(x.nome); }).join(", ") + "</b></div>" : "") +
      '<div class="grade"><div><label for="ct-fs">Mostrar</label><select id="ct-fs">' + [["assinado", "Fechados (assinados)"], ["enviado", "Aguardando assinatura"], ["cancelado", "Cancelados"], ["todos", "Todos"]].map(function (o) { return '<option value="' + o[0] + '"' + (F.ctrSt === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select></div>' +
      '<div><label for="ct-fc">Cliente</label><select id="ct-fc"><option value="">Todos</option>' + D.cli.map(function (x) { return '<option value="' + esc(x.id) + '"' + (F.ctrCli === x.id ? " selected" : "") + ">" + esc(x.nome) + "</option>"; }).join("") + "</select></div></div>" +
      (lista.length ? lista.map(function (k) {
        return '<div class="cartao" data-ct="' + esc(k.id) + '" style="cursor:pointer"><div class="linha"><b>' + esc(cliNome(k.cliente_id)) + '</b><span class="dir selo ' + COR_CTR[k.status] + '">' + esc(ST_CTR[k.status]) + "</span></div>" +
          '<div class="mudo peq">' + esc(k.numero) + " · gerado em " + A.dataSimples(k.gerado_em) + (k.assinado_em ? " · assinado em " + A.dataSimples(k.assinado_em) : "") + "</div></div>";
      }).join("") : '<div class="cartao vazio">Nenhum contrato neste filtro.</div>');
    $("#ct-novo", c).onclick = novoContrato;
    $("#ct-fs", c).onchange = function () { F.ctrSt = this.value; rota(); };
    $("#ct-fc", c).onchange = function () { F.ctrCli = this.value; rota(); };
    $$("[data-ct]", c).forEach(function (el) { el.onclick = function () { abrirContrato(porId(D.ctr, el.dataset.ct)); }; });
  }

  // ---------- resumo ----------
  function kpi(t, v, cls) { return '<div class="cartao"><div class="mudo peq">' + t + '</div><div style="font-size:22px;font-weight:800' + (cls ? ";color:var(--" + cls + ")" : "") + '">' + v + "</div></div>"; }
  function vResumo(c) {
    var ativos = D.cli.filter(function (x) { return x.status === "ativo"; }), impl = D.cli.filter(function (x) { return x.status === "implantacao"; });
    var mrr = ativos.reduce(function (s, x) { return s + Number(x.mensalidade || 0); }, 0);
    var atr = D.cob.filter(atrasada), atrV = atr.reduce(function (s, x) { return s + Number(x.valor); }, 0);
    var ab = D.cha.filter(function (x) { return x.status !== "resolvido"; });
    var mes = hoje().slice(0, 7), recMes = D.cob.filter(function (x) { return x.pago_em && x.pago_em.slice(0, 7) === mes; }).reduce(function (s, x) { return s + Number(x.valor); }, 0);
    c.innerHTML = '<div class="cab-secao"><h2>Resumo</h2></div><div class="grade">' +
      kpi("Clientes ativos", ativos.length) + kpi("Em implantação", impl.length) + kpi("Mensalidades (ativos)", A.dinheiro(mrr)) +
      kpi("Recebido neste mês", A.dinheiro(recMes), "bom") + kpi("Atrasado", A.dinheiro(atrV), atr.length ? "critico" : "") + kpi("Chamados abertos", ab.length, ab.length ? "atencao" : "") + "</div>" +
      '<h3>💳 Cobranças atrasadas</h3>' + (atr.length ? atr.slice().sort(function (a, b) { return a.vencimento < b.vencimento ? -1 : 1; }).slice(0, 10).map(linhaCob).join("") : '<p class="mudo">Nenhuma atrasada.</p>') +
      '<h3>🛟 Chamados em aberto</h3>' + (ab.length ? ab.slice(0, 10).map(linhaCha).join("") : '<p class="mudo">Nenhum chamado em aberto.</p>');
    ligarLinhas(c);
  }

  // ---------- clientes ----------
  function vClientes(c) {
    var lista = D.cli.filter(function (x) {
      if (F.cliProd && (x.produto || "gedia") !== F.cliProd) return false;
      if (F.cliSt === "ativos" && (x.status === "cancelado")) return false;
      if (F.cliSt !== "ativos" && F.cliSt !== "todos" && x.status !== F.cliSt) return false;
      var b = F.cliBusca.trim().toLowerCase();
      return !b || (x.nome + " " + (x.responsavel || "") + " " + (x.slug || "") + " " + (x.documento || "") + " " + (x.cidade || "") + " " + (x.ramo || "") + " " + (x.whatsapp || "") + " " + (x.telefone || "") + " " + (x.email || "")).toLowerCase().indexOf(b) >= 0;
    });
    c.innerHTML = '<div class="cab-secao"><h2>Clientes</h2><button class="prim" id="c-novo">➕ Novo cliente</button></div>' +
      '<div class="linha" style="margin-bottom:10px"><input id="c-busca" placeholder="Buscar por nome, telefone, e-mail, cidade ou CNPJ" style="flex:1;min-width:180px" value="' + esc(F.cliBusca) + '">' +
      '<select id="c-prod" style="width:auto"><option value="">Todos os produtos</option>' + Object.keys(PRODUTOS).map(function (k) { return '<option value="' + k + '">' + PRODUTOS[k] + "</option>"; }).join("") + '</select>' +
      '<select id="c-st" style="width:auto"><option value="ativos">Todos (sem cancelados)</option>' + Object.keys(STATUS_CLI).map(function (k) { return '<option value="' + k + '">' + STATUS_CLI[k] + "</option>"; }).join("") + '<option value="todos">Todos</option></select></div>' +
      (lista.length ? lista.map(function (x) {
        var abertos = D.cha.filter(function (h) { return h.cliente_id === x.id && h.status !== "resolvido"; }).length;
        var atr = D.cob.filter(function (h) { return h.cliente_id === x.id && atrasada(h); }).length;
        var feitos = CHECK.filter(function (k) { return (x.checklist || {})[k[0]]; }).length;
        return '<div class="cartao clic" data-cli="' + x.id + '"><div class="linha"><b>' + esc(x.nome) + '</b> <span class="selo ' + COR_CLI[x.status] + '">' + STATUS_CLI[x.status] + "</span>" + (x.produto === "supermec" ? ' <span class="selo atencao">🏪 SuperMec-BH</span>' : "") +
          '<span class="dir mudo peq">' + (x.mensalidade ? A.dinheiro(x.mensalidade) + "/mês" : "") + "</span></div>" +
          '<div class="mudo peq">' + esc([x.responsavel, x.whatsapp || x.telefone, x.email, x.cidade].filter(Boolean).join(" · ")) + "</div>" +
          '<div class="peq">' + (x.status === "implantacao" ? "Implantação: " + feitos + "/" + CHECK.length + " · " : "") +
          (abertos ? '<span class="selo atencao">' + abertos + " chamado(s)</span> " : "") + (atr ? '<span class="selo critico">' + atr + " atrasada(s)</span>" : "") + "</div></div>";
      }).join("") : '<p class="mudo">Nenhum cliente por aqui. Toque em ➕ Novo cliente.</p>');
    $("#c-st").value = F.cliSt; $("#c-prod").value = F.cliProd;
    $("#c-busca").oninput = function () { F.cliBusca = this.value; var p = this.selectionStart; vClientes(c); var n = $("#c-busca"); n.focus(); try { n.setSelectionRange(p, p); } catch (e) { /* ok */ } };
    $("#c-st").onchange = function () { F.cliSt = this.value; vClientes(c); };
    $("#c-prod").onchange = function () { F.cliProd = this.value; vClientes(c); };
    $("#c-novo").onclick = function () { editarCliente(null); };
    $$("[data-cli]", c).forEach(function (el) { el.onclick = function () { editarCliente(porId(D.cli, el.dataset.cli)); }; });
  }

  function msgs(x) {
    var nome = (x.responsavel || x.nome || "").split(" ")[0] || "tudo bem";
    var PR = prod(x), url = x.url_app || "(endereço do seu " + PR + ")";
    return [
      ["Boas-vindas", "Olá, " + nome + "! Que bom ter você no " + PR + (PR === PRODUTO ? " (Gestão Empresarial em Dia)" : "") + ". Vou te acompanhar na instalação, passo a passo. Segue o Manual do Cliente. Qualquer dúvida, é só me chamar aqui."],
      ["Pedir URL e chave", "Olá, " + nome + "! Para ligar o seu " + PR + ", me envie, por favor:\n• URL do projeto (algo como https://xxxx.supabase.co)\n• Chave pública (anon / publishable)\n\nNão envie senha do banco nem a chave service_role."],
      ["Enviar o endereço", "Olá, " + nome + "! Seu " + PR + " está pronto: " + url + "\nEntre com o e-mail e a senha que você criou. No celular, abra no Chrome e toque em Instalar app. Me avise se der tudo certo!"],
      ["Chamado resolvido", "Olá, " + nome + "! Resolvido o que você pediu. Dá uma olhada e me diga se ficou certo. Se ainda aparecer algo, me mande um print da tela."],
      ["Lembrete de pagamento", "Olá, " + nome + "! Passando para lembrar da mensalidade do " + PR + " (" + (x.mensalidade ? A.dinheiro(x.mensalidade) : "valor combinado") + ")" + (x.vencimento_dia ? ", com vencimento no dia " + x.vencimento_dia : "") + ". Obrigado!"]
    ];
  }

  function editarCliente(x, pre) {
    var novo = !x; x = x || Object.assign({ status: "implantacao", checklist: {}, entrada: hoje() }, pre || {});
    var ck = JSON.parse(JSON.stringify(x.checklist || {}));
    var ms = novo ? [] : msgs(x);
    var j = A.janela(
      '<label for="ec-prod">Produto</label><select id="ec-prod"><option value="gedia">GEDia</option><option value="supermec">Parceiros SuperMec-BH (app dos prestadores dos Supermercados BH)</option></select>' +
      '<label for="ec-nome">Empresa do cliente *</label><input id="ec-nome" maxlength="160">' +
      '<div class="grade"><div><label for="ec-doc">CNPJ ou CPF</label><input id="ec-doc" inputmode="numeric" maxlength="20"></div><div><label for="ec-ramo">Ramo de atividade</label><input id="ec-ramo" maxlength="120" placeholder="Ex.: marcenaria, elétrica"></div></div>' +
      '<h3>📞 Contato</h3><div class="grade"><div><label for="ec-resp">Responsável</label><input id="ec-resp" maxlength="160"></div><div><label for="ec-zap">WhatsApp</label><input id="ec-zap" type="tel" maxlength="40"></div></div>' +
      '<div class="grade"><div><label for="ec-tel">Telefone fixo / outro</label><input id="ec-tel" type="tel" maxlength="40"></div><div><label for="ec-email">E-mail</label><input id="ec-email" type="email" maxlength="200"></div></div>' +
      '<div class="grade"><div><label for="ec-c2n">2º contato (nome)</label><input id="ec-c2n" maxlength="160" placeholder="Ex.: sócio, contador, secretária"></div><div><label for="ec-c2t">2º contato (telefone)</label><input id="ec-c2t" type="tel" maxlength="40"></div></div>' +
      '<div class="grade"><div><label for="ec-site">Site / Instagram</label><input id="ec-site" maxlength="200"></div><div><label for="ec-como">Como conheceu</label><input id="ec-como" maxlength="120" placeholder="Indicação, Instagram..."></div></div>' +
      '<h3>📍 Endereço</h3><label for="ec-end">Rua, número e bairro</label><input id="ec-end" maxlength="300">' +
      '<div class="grade"><div><label for="ec-cid">Cidade / UF</label><input id="ec-cid" maxlength="100"></div><div><label for="ec-cep">CEP</label><input id="ec-cep" inputmode="numeric" maxlength="12"></div></div>' +
      '<h3>💻 GEDia do cliente</h3><div class="grade"><div><label for="ec-slug">Código do cliente (?c=)</label><input id="ec-slug" maxlength="60" placeholder="minha-empresa"></div><div><label for="ec-login">E-mail do login dele</label><input id="ec-login" type="email" maxlength="200"></div></div>' +
      '<label for="ec-sburl">URL do projeto dele no Supabase (não é segredo)</label><input id="ec-sburl" maxlength="200" placeholder="https://xxxx.supabase.co">' +
      '<label for="ec-url">Endereço do ' + PRODUTO + ' dele</label><input id="ec-url" maxlength="400" placeholder="https://.../?c=minha-empresa">' +
      '<h3>💳 Contrato e cobrança</h3><div class="grade"><div><label for="ec-st">Situação</label><select id="ec-st">' + Object.keys(STATUS_CLI).map(function (k) { return '<option value="' + k + '">' + STATUS_CLI[k] + "</option>"; }).join("") + '</select></div>' +
      '<div><label for="ec-plano">Plano</label><input id="ec-plano" maxlength="60" placeholder="Ex.: Mensal"></div></div>' +
      '<label for="ec-forma">Forma de pagamento</label><select id="ec-forma"><option value="">—</option><option>Pix</option><option>Boleto</option><option>Cartão</option><option>Transferência</option><option>Dinheiro</option></select>' +
      '<div class="grade"><div><label for="ec-mens">Mensalidade (R$)</label><input id="ec-mens" inputmode="decimal"></div><div><label for="ec-setup">Implantação (R$)</label><input id="ec-setup" inputmode="decimal"></div>' +
      '<div><label for="ec-dia">Vence todo dia</label><input id="ec-dia" type="number" min="1" max="31"></div><div><label for="ec-ent">Entrada</label><input id="ec-ent" type="date"></div></div>' +
      '<div class="grade"><div><label for="ec-teste">Fim do teste grátis (10 dias)</label><input id="ec-teste" type="date"></div><div><label for="ec-lib">Cortesia: liberado até</label><input id="ec-lib" type="date"></div></div>' +
      '<p class="mudo peq">Sem pagamento, o app trava 5 dias depois do fim do teste, ou 5 dias depois do vencimento de uma mensalidade. Pagou, destrava na hora. A cortesia libera o app mesmo com atraso, até a data escolhida.</p>' +
      (novo ? "" : '<div class="cartao" id="ec-asaas" style="background:var(--fundo,#f6f7f9)"></div>') +
      '<h3>🎁 Indicação</h3><label for="ec-ipor">Indicado por</label><select id="ec-ipor"><option value="">— ninguém —</option>' +
      D.cli.filter(function (h) { return h.id !== x.id; }).map(function (h) { return '<option value="' + esc(h.id) + '">' + esc(h.nome) + "</option>"; }).join("") + "</select>" +
      (novo ? "" : '<div class="cartao" id="ec-ind" style="background:var(--fundo,#f6f7f9)"></div>') +
      '<h3>🧩 Módulos do cliente</h3><label for="ec-pid">Plano do GEDia</label><select id="ec-pid"><option value="">Padrão do arquivo do cliente (não controlar aqui)</option><option value="basico">Básico — 10 módulos</option><option value="medio">Médio — 15 módulos</option><option value="completo">Completo — todos</option></select>' +
      '<div id="ec-mods" class="grade" style="margin-top:8px">' + MODS.map(function (m) { return '<label style="display:flex;gap:8px;align-items:center;font-weight:600;margin:4px 0"><input type="checkbox" style="width:auto" data-mod="' + m[0] + '"> ' + esc(m[1]) + "</label>"; }).join("") + "</div>" +
      '<p class="mudo peq" id="ec-modinfo"></p><p class="mudo peq">Hoje, Dados da empresa e Lixeira são de todos e não contam. Só você libera módulos: o cliente não altera. Ao salvar, o app dele atualiza sozinho na próxima abertura.</p>' +
      '<label for="ec-mod">Observação sobre módulos</label><input id="ec-mod" maxlength="600" placeholder="Ex.: Sócios liberado como cortesia">' +
      '<h3>✅ Implantação</h3><div id="ec-ck">' + CHECK.map(function (k) { return '<label style="display:flex;gap:8px;align-items:center;font-weight:600;margin:6px 0"><input type="checkbox" style="width:auto" data-ck="' + k[0] + '"> ' + esc(k[1]) + "</label>"; }).join("") + "</div>" +
      '<label for="ec-obs">Anotações</label><textarea id="ec-obs" rows="3" maxlength="3000"></textarea>' +
      (novo ? "" : '<h3>💬 Mensagens prontas</h3><select id="ec-ms">' + ms.map(function (m, i) { return '<option value="' + i + '">' + esc(m[0]) + "</option>"; }).join("") + '</select><textarea id="ec-mt" rows="5"></textarea>' +
        '<div class="acoes"><button id="ec-mc">📋 Copiar</button><a class="botao zap" id="ec-mz" target="_blank" rel="noopener">📲 WhatsApp</a></div>' +
        '<div class="acoes"><button id="ec-setupcob">💳 Lançar cobrança da implantação</button><button id="ec-novocha">🛟 Novo chamado</button></div>') +
      '<div class="acoes"><button class="prim" id="ec-salvar">💾 Salvar</button><button id="ec-cancelar">Cancelar</button>' + (novo ? "" : '<button class="perigo dir" id="ec-apagar">🗑 Apagar</button>') + "</div>",
      { titulo: novo ? "➕ Novo cliente" : "👤 " + x.nome, larga: true });
    var el = j.el;
    $("#ec-prod", el).value = x.produto || "gedia"; $("#ec-nome", el).value = x.nome || ""; $("#ec-resp", el).value = x.responsavel || ""; $("#ec-zap", el).value = x.whatsapp || ""; $("#ec-email", el).value = x.email || "";
    $("#ec-slug", el).value = x.slug || ""; $("#ec-doc", el).value = x.documento || ""; $("#ec-ramo", el).value = x.ramo || ""; $("#ec-tel", el).value = x.telefone || "";
    $("#ec-c2n", el).value = x.contato2_nome || ""; $("#ec-c2t", el).value = x.contato2_tel || ""; $("#ec-site", el).value = x.site || ""; $("#ec-como", el).value = x.origem || "";
    $("#ec-end", el).value = x.endereco || ""; $("#ec-cid", el).value = x.cidade || ""; $("#ec-cep", el).value = x.cep || ""; $("#ec-login", el).value = x.email_login || "";
    $("#ec-sburl", el).value = x.supabase_url || ""; $("#ec-forma", el).value = x.forma_pgto || ""; $("#ec-url", el).value = x.url_app || ""; $("#ec-st", el).value = x.status; $("#ec-plano", el).value = x.plano || "";
    $("#ec-mens", el).value = x.mensalidade ? String(x.mensalidade).replace(".", ",") : ""; $("#ec-setup", el).value = x.taxa_setup ? String(x.taxa_setup).replace(".", ",") : "";
    $("#ec-dia", el).value = x.vencimento_dia || ""; $("#ec-ent", el).value = x.entrada || ""; $("#ec-teste", el).value = x.teste_ate || ""; $("#ec-lib", el).value = x.liberado_ate || ""; $("#ec-mod", el).value = x.modulos || ""; $("#ec-obs", el).value = x.obs || "";
    $$("[data-ck]", el).forEach(function (c) { c.checked = !!ck[c.dataset.ck]; c.onchange = function () { ck[c.dataset.ck] = c.checked; }; });
    $("#ec-slug", el).oninput = function () { this.value = this.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-"); };
    if (!novo) {
      var pintarAsaas = function () {
        var ok = !!x.asaas_subscription_id;
        $("#ec-asaas", el).innerHTML = '<b>💳 Cobrança automática (Asaas)</b><p class="mudo peq" style="margin:4px 0 8px">' + (ok ? "✔ Ativa: o Asaas gera a mensalidade todo mês (Pix, cartão ou boleto), avisa o app quando o cliente paga e o acesso é liberado sozinho." : "Salve antes o CNPJ/CPF, a mensalidade e o fim do teste. A 1ª cobrança vence no fim do teste grátis; as próximas, todo mês no mesmo dia.") + '</p><button id="ec-asaas-b">' + (ok ? "🔄 Sincronizar cobranças" : "💳 Ativar cobrança automática") + "</button>";
        $("#ec-asaas-b", el).onclick = function () {
          var b = this; if (!ok && !A.confirmar("Ativar a cobrança automática de " + x.nome + "? O cliente receberá o link de pagamento todo mês.")) return;
          A.ocupado(b, true, "Conectando ao Asaas...");
          sb.functions.invoke(FN_COBRAR, { body: { cliente_id: x.id } }).then(function (r) {
            if (r.error) { var c = r.error.context; return (c && c.json ? c.json() : Promise.resolve({})).then(function (j) { throw new Error(j.erro || r.error.message || "Falha ao falar com o Asaas."); }); }
            x.asaas_subscription_id = r.data.assinatura; x.vencimento_dia = r.data.vencimento_dia;
            return carregar().then(function () { A.avisar(ok ? "Cobranças sincronizadas" : "Cobrança automática ativada", "ok"); j.fechar(); rota(); });
          }).catch(function (e) { A.ocupado(b, false); A.avisar(/Failed to send|NetworkError|not found|404/i.test(e.message) ? "A função de cobrança (" + FN_COBRAR + ") ainda não foi publicada no Supabase. Veja o passo a passo do Asaas." : e.message, "erro"); });
        };
      };
      pintarAsaas();
      var pintarInd = function () {
        var link = x.codigo_indicacao ? new URL("indicar.html?r=" + x.codigo_indicacao, location.href).href : "", saldo = Number(x.meses_gratis) || 0;
        var msg = "Olá! Conheça o GEDia, o sistema de gestão que uso na minha empresa. Faça o teste grátis por 10 dias: " + link;
        $("#ec-ind", el).innerHTML = '<b>Link de indicação de ' + esc(x.nome) + "</b>" + (link ? '<p class="peq" style="word-break:break-all;margin:6px 0">' + esc(link) + '</p><div class="acoes"><button id="ec-ind-c">📋 Copiar link</button><a class="botao zap" id="ec-ind-z" target="_blank" rel="noopener" href="' + esc(A.linkZap("", msg)) + '">📲 Mensagem pronta</a></div>' : '<p class="mudo peq">Rode o suporte-gedia-indicacao.sql no Supabase para gerar o link.</p>') +
          '<p style="margin:10px 0 4px"><b>🎁 Meses grátis acumulados: ' + saldo + '</b></p>' +
          (saldo > 0 ? '<button id="ec-ind-u"' + (x.asaas_subscription_id ? "" : " disabled") + '>Usar 1 mês grátis (pular próxima cobrança)</button>' + (x.asaas_subscription_id ? "" : '<p class="mudo peq">Ative a cobrança automática para usar.</p>') : '<p class="mudo peq" style="margin:0">Cada indicado que pagar a 1ª mensalidade soma +1 mês.</p>');
        if ($("#ec-ind-c", el)) $("#ec-ind-c", el).onclick = function () { copiar(link); };
        if ($("#ec-ind-u", el)) $("#ec-ind-u", el).onclick = function () {
          var b = this; if (!A.confirmar("Usar 1 mês grátis de " + x.nome + "? A próxima cobrança em aberto será removida no Asaas e a assinatura avança 1 mês.")) return;
          A.ocupado(b, true, "Aplicando no Asaas...");
          sb.functions.invoke(FN_COBRAR, { body: { cliente_id: x.id, acao: "usar_credito" } }).then(function (r) {
            if (r.error) { var c = r.error.context; return (c && c.json ? c.json() : Promise.resolve({})).then(function (jj) { throw new Error(jj.erro || r.error.message || "Falha ao falar com o Asaas."); }); }
            return carregar().then(function () { A.avisar("Mês grátis aplicado: cobrança de " + A.dataSimples(r.data.pulada) + " removida", "ok"); j.fechar(); rota(); });
          }).catch(function (e) { A.ocupado(b, false); A.avisar(e.message, "erro"); });
        };
      };
      pintarInd();
      var pre = function () {
        var m = ms[Number($("#ec-ms", el).value)];
        $("#ec-mt", el).value = m[1];
        $("#ec-mz", el).href = x.whatsapp ? A.linkZap(x.whatsapp, m[1]) : "#";
      };
      $("#ec-ms", el).onchange = pre; pre();
      $("#ec-mt", el).oninput = function () { $("#ec-mz", el).href = x.whatsapp ? A.linkZap(x.whatsapp, this.value) : "#"; };
      $("#ec-mc", el).onclick = function () { copiar($("#ec-mt", el).value); };
      $("#ec-mz", el).onclick = function (ev) { if (!x.whatsapp) { ev.preventDefault(); A.avisar("Cadastre o WhatsApp do cliente.", "erro"); } };
      $("#ec-setupcob", el).onclick = function () {
        var v = num($("#ec-setup", el).value);
        if (!(v > 0)) { A.avisar("Informe o valor da implantação e salve antes.", "erro"); return; }
        j.fechar(); editarCobranca({ cliente_id: x.id, referencia: "Implantação", valor: v, vencimento: hoje() });
      };
      $("#ec-novocha", el).onclick = function () { j.fechar(); editarChamado({ cliente_id: x.id }); };
      $("#ec-apagar", el).onclick = function () {
        var n = D.cob.filter(function (h) { return h.cliente_id === x.id; }).length + D.cha.filter(function (h) { return h.cliente_id === x.id; }).length;
        if (!A.confirmar("Apagar " + x.nome + (n ? " e também as " + n + " cobrança(s)/chamado(s) dele" : "") + "? Não tem volta. Se ele só parou de usar, mude a situação para Cancelado.")) return;
        q(sb.from("gedia_clientes").delete().eq("id", x.id)).then(function () {
          D.cli = D.cli.filter(function (h) { return h.id !== x.id; }); D.cob = D.cob.filter(function (h) { return h.cliente_id !== x.id; }); D.cha = D.cha.filter(function (h) { return h.cliente_id !== x.id; });
          j.fechar(); A.avisar("Apagado", "ok"); rota();
        }).catch(falhou);
      };
    }
    $("#ec-ipor", el).value = x.indicado_por || "";
    $("#ec-pid", el).value = x.plano_id || "";
    $$("[data-mod]", el).forEach(function (cb) { cb.checked = (x.modulos_lista || []).indexOf(cb.dataset.mod) >= 0; });
    function contaMods() {
      var pid = $("#ec-pid", el).value, marc = $$("[data-mod]", el).filter(function (cb) { return cb.checked; }).length, cota = COTAS[pid];
      $("#ec-mods", el).style.display = pid ? "" : "none";
      if (pid === "completo") $$("[data-mod]", el).forEach(function (cb) { cb.checked = true; });
      $$("[data-mod]", el).forEach(function (cb) { cb.disabled = pid === "completo"; });
      var info = $("#ec-modinfo", el);
      if (!pid) { info.textContent = "Sem plano marcado aqui, vale o plano do arquivo do cliente."; info.style.color = ""; return; }
      if (cota === null || cota === undefined) { info.textContent = "Todos os módulos liberados (inclusive os novos)."; info.style.color = ""; return; }
      var extra = Math.max(0, marc - cota);
      info.textContent = marc + " de " + cota + " módulos" + (extra ? " — " + extra + " a mais: +" + A.dinheiro(extra * 30) + "/mês (R$ 30 cada)" : "");
      info.style.color = extra ? "var(--atencao)" : "";
    }
    $("#ec-pid", el).onchange = contaMods; $("#ec-mods", el).addEventListener("change", contaMods); contaMods();
    $("#ec-cancelar", el).onclick = function () { j.fechar(); };
    $("#ec-salvar", el).onclick = function () {
      var nome = $("#ec-nome", el).value.trim();
      if (!nome) { A.avisar("Escreva o nome da empresa do cliente.", "erro"); return; }
      var dia = $("#ec-dia", el).value ? Number($("#ec-dia", el).value) : null;
      if (dia !== null && (dia < 1 || dia > 31)) { A.avisar("O dia do vencimento vai de 1 a 31.", "erro"); return; }
      var dados = { nome: nome, responsavel: nulo($("#ec-resp", el).value), whatsapp: nulo($("#ec-zap", el).value), email: nulo($("#ec-email", el).value),
        slug: nulo($("#ec-slug", el).value), documento: nulo($("#ec-doc", el).value), ramo: nulo($("#ec-ramo", el).value), telefone: nulo($("#ec-tel", el).value),
        contato2_nome: nulo($("#ec-c2n", el).value), contato2_tel: nulo($("#ec-c2t", el).value), site: nulo($("#ec-site", el).value), origem: nulo($("#ec-como", el).value),
        endereco: nulo($("#ec-end", el).value), cidade: nulo($("#ec-cid", el).value), cep: nulo($("#ec-cep", el).value), email_login: nulo($("#ec-login", el).value),
        supabase_url: nulo($("#ec-sburl", el).value), forma_pgto: nulo($("#ec-forma", el).value), url_app: nulo($("#ec-url", el).value), status: $("#ec-st", el).value, plano: nulo($("#ec-plano", el).value),
        mensalidade: num($("#ec-mens", el).value), taxa_setup: num($("#ec-setup", el).value), vencimento_dia: dia, entrada: nulo($("#ec-ent", el).value),
        teste_ate: nulo($("#ec-teste", el).value), liberado_ate: nulo($("#ec-lib", el).value),
        modulos: nulo($("#ec-mod", el).value), obs: nulo($("#ec-obs", el).value), checklist: ck };
      var pidv = $("#ec-pid", el).value;
      if (pidv || x.plano_id) {   // só mexe nestas colunas quando o dono usa os módulos (evita erro se o SQL ainda não foi rodado)
        dados.plano_id = pidv || null;
        dados.modulos_lista = pidv ? $$("[data-mod]", el).filter(function (cb) { return cb.checked; }).map(function (cb) { return cb.dataset.mod; }) : null;
      }
      if ($("#ec-prod", el).value !== (x.produto || "gedia")) dados.produto = $("#ec-prod", el).value;   // só quando muda (evita erro se o suporte-produto.sql ainda não foi rodado)
      if ($("#ec-ipor", el).value !== (x.indicado_por || "")) dados.indicado_por = $("#ec-ipor", el).value || null;   // só quando muda (evita erro se o SQL de indicação ainda não foi rodado)
      var cancelaAsaas = !novo && dados.status === "cancelado" && x.status !== "cancelado" && !!x.asaas_subscription_id;
      if (cancelaAsaas && !A.confirmar("Cancelar " + x.nome + "? O app dele será travado e a cobrança automática no Asaas será encerrada (as cobranças em aberto são removidas; as já pagas ficam).")) return;
      var b = this; A.ocupado(b, true, "Salvando...");
      q(novo ? sb.from("gedia_clientes").insert(dados).select().single() : sb.from("gedia_clientes").update(dados).eq("id", x.id).select().single()).then(function (n) {
        var i = D.cli.findIndex(function (h) { return h.id === n.id; }); if (i >= 0) D.cli[i] = n; else D.cli.push(n);
        D.cli.sort(function (a, b2) { return String(a.nome).localeCompare(String(b2.nome), "pt-BR"); });
        if (!cancelaAsaas) { j.fechar(); A.avisar("Salvo", "ok"); rota(); return; }
        // cancelado: salvo primeiro (trava o app); agora encerra a assinatura no Asaas
        return sb.functions.invoke(FN_COBRAR, { body: { cliente_id: x.id, acao: "cancelar" } }).then(function (r) {
          if (r.error) { var c = r.error.context; return (c && c.json ? c.json() : Promise.resolve({})).then(function (jj) { throw new Error(jj.erro || r.error.message || "Falha ao falar com o Asaas."); }); }
          return carregar().then(function () { j.fechar(); A.avisar("Cancelado: app travado e cobrança encerrada no Asaas", "ok"); rota(); });
        }).catch(function (e) {
          carregar().then(function () { j.fechar(); rota(); });
          A.avisar("Cliente salvo como Cancelado, mas NÃO foi possível encerrar a cobrança no Asaas (" + e.message + "). Cancele a assinatura manualmente no Asaas: Cobranças > Assinaturas.", "erro");
        });
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
  }

  // ---------- cobranças ----------
  function linhaCob(c) {
    var cl = porId(D.cli, c.cliente_id), atr = atrasada(c);
    return '<div class="cartao clic" data-cob="' + c.id + '"><div class="linha"><b>' + esc(cliNome(c.cliente_id)) + '</b> <span class="mudo peq">' + esc(c.referencia) + "</span>" +
      '<span class="dir"><b>' + A.dinheiro(c.valor) + "</b></span></div><div class=\"peq\">" +
      (c.pago_em ? '<span class="selo bom">Pago em ' + A.dataSimples(c.pago_em) + "</span>" : '<span class="selo ' + (atr ? "critico" : "atencao") + '">' + (atr ? "Atrasada · venceu " : "Vence ") + A.dataSimples(c.vencimento) + "</span>") +
      (c.link_pgto && !c.pago_em ? ' <a class="botao peq" target="_blank" rel="noopener" href="' + esc(c.link_pgto) + '">🔗 Link de pagamento</a>' : "") + (cl && cl.whatsapp && !c.pago_em ? ' <a class="botao zap peq" data-zap="' + c.id + '" target="_blank" rel="noopener" href="' + esc(A.linkZap(cl.whatsapp, msgCobranca(cl, c))) + '">📲 Cobrar</a>' : "") + "</div></div>";
  }
  function msgCobranca(cl, c) {
    var nome = (cl.responsavel || cl.nome || "").split(" ")[0] || "tudo bem";
    return "Olá, " + nome + "! Passando para lembrar do pagamento do " + prod(cl) + " (" + c.referencia + "): " + A.dinheiro(c.valor) + ", " + (atrasada(c) ? "que venceu em " : "com vencimento em ") + A.dataSimples(c.vencimento) + "." + (c.link_pgto ? "\n\nPague por Pix, cartão ou boleto neste link: " + c.link_pgto : "") + "\n\nQualquer dúvida, é só chamar. Obrigado!";
  }
  function ligarLinhas(c) {
    $$("[data-cob]", c).forEach(function (el) { el.onclick = function (ev) { if (ev.target.closest("a")) return; editarCobranca(porId(D.cob, el.dataset.cob)); }; });
    $$("[data-cha]", c).forEach(function (el) { el.onclick = function () { editarChamado(porId(D.cha, el.dataset.cha)); }; });
  }
  function vCobrancas(c) {
    var meses = []; D.cob.forEach(function (x) { var m = x.vencimento.slice(0, 7); if (meses.indexOf(m) < 0) meses.push(m); }); meses.sort().reverse();
    var lista = D.cob.filter(function (x) {
      if (F.cobSt === "receber" && x.pago_em) return false;
      if (F.cobSt === "pagas" && !x.pago_em) return false;
      return !F.cobMes || x.vencimento.slice(0, 7) === F.cobMes;
    }).sort(function (a, b) { return a.vencimento < b.vencimento ? 1 : -1; });
    var total = lista.reduce(function (s, x) { return s + Number(x.valor); }, 0);
    c.innerHTML = '<div class="cab-secao"><h2>Cobranças</h2><button id="b-gerar">⚙ Gerar mensalidades do mês</button><button class="prim" id="b-nova">➕ Nova cobrança</button></div>' +
      '<div class="linha" style="margin-bottom:10px"><select id="f-st" style="width:auto"><option value="receber">A receber</option><option value="pagas">Pagas</option><option value="todas">Todas</option></select>' +
      '<select id="f-mes" style="width:auto"><option value="">Todos os meses</option>' + meses.map(function (m) { return '<option value="' + m + '">' + m.slice(5) + "/" + m.slice(0, 4) + "</option>"; }).join("") + '</select>' +
      '<span class="dir mudo peq">' + lista.length + " · " + A.dinheiro(total) + "</span></div>" +
      (lista.length ? lista.map(linhaCob).join("") : '<p class="mudo">Nenhuma cobrança neste filtro.</p>');
    $("#f-st").value = F.cobSt; $("#f-mes").value = F.cobMes;
    $("#f-st").onchange = function () { F.cobSt = this.value; vCobrancas(c); };
    $("#f-mes").onchange = function () { F.cobMes = this.value; vCobrancas(c); };
    $("#b-nova").onclick = function () { editarCobranca({}); };
    $("#b-gerar").onclick = gerarMes;
    ligarLinhas(c);
  }
  function gerarMes() {
    var hj = new Date(), ref = hj.getFullYear() + "-" + String(hj.getMonth() + 1).padStart(2, "0");
    var ult = new Date(hj.getFullYear(), hj.getMonth() + 1, 0).getDate();
    var novos = D.cli.filter(function (x) { return x.status === "ativo" && x.mensalidade > 0 && x.vencimento_dia; }).filter(function (x) {
      return !D.cob.some(function (c) { return c.cliente_id === x.id && c.referencia === ref; });
    }).map(function (x) { return { cliente_id: x.id, referencia: ref, valor: x.mensalidade, vencimento: ref + "-" + String(Math.min(x.vencimento_dia, ult)).padStart(2, "0") }; });
    if (!novos.length) { A.avisar("Nada a gerar: todos os clientes ativos (com mensalidade e dia de vencimento) já têm a cobrança de " + ref.slice(5) + "/" + ref.slice(0, 4) + ".", "ok"); return; }
    if (!A.confirmar("Gerar " + novos.length + " mensalidade(s) de " + ref.slice(5) + "/" + ref.slice(0, 4) + " para os clientes ativos?")) return;
    q(sb.from("gedia_cobrancas").insert(novos).select()).then(function (r) { D.cob = r.concat(D.cob); A.avisar(r.length + " mensalidade(s) gerada(s)", "ok"); F.cobMes = ""; rota(); }).catch(falhou);
  }
  function editarCobranca(x) {
    var novo = !x.id;
    var j = A.janela('<label for="eb-cli">Cliente *</label><select id="eb-cli">' + D.cli.map(function (c) { return '<option value="' + c.id + '">' + esc(c.nome) + "</option>"; }).join("") + "</select>" +
      '<div class="grade"><div><label for="eb-ref">Referência *</label><input id="eb-ref" maxlength="60" placeholder="2026-12 ou Implantação"></div><div><label for="eb-val">Valor (R$) *</label><input id="eb-val" inputmode="decimal"></div></div>' +
      '<div class="grade"><div><label for="eb-venc">Vencimento *</label><input id="eb-venc" type="date"></div><div><label for="eb-pago">Pago em</label><input id="eb-pago" type="date"></div></div>' +
      '<label for="eb-obs">Anotação</label><input id="eb-obs" maxlength="500">' +
      '<div class="acoes"><button class="prim" id="eb-salvar">💾 Salvar</button>' + (novo ? "" : '<button class="bom" id="eb-pagar">✅ Marcar pago hoje</button>') + '<button id="eb-cancelar">Cancelar</button>' + (novo ? "" : '<button class="perigo dir" id="eb-apagar">🗑 Apagar</button>') + "</div>",
      { titulo: novo ? "➕ Nova cobrança" : "💳 Cobrança" });
    var el = j.el;
    if (!D.cli.length) { j.fechar(); A.avisar("Cadastre um cliente primeiro.", "erro"); return; }
    $("#eb-cli", el).value = x.cliente_id || D.cli[0].id; $("#eb-ref", el).value = x.referencia || hoje().slice(0, 7); $("#eb-val", el).value = x.valor ? String(x.valor).replace(".", ",") : "";
    $("#eb-venc", el).value = x.vencimento || hoje(); $("#eb-pago", el).value = x.pago_em || ""; $("#eb-obs", el).value = x.obs || "";
    function gravar(extra, btn) {
      var ref = $("#eb-ref", el).value.trim(), v = num($("#eb-val", el).value), venc = $("#eb-venc", el).value;
      if (!ref || !(v > 0) || !venc) { A.avisar("Preencha cliente, referência, valor e vencimento.", "erro"); return; }
      var d = { cliente_id: $("#eb-cli", el).value, referencia: ref, valor: v, vencimento: venc, pago_em: nulo($("#eb-pago", el).value), obs: nulo($("#eb-obs", el).value) };
      if (extra) for (var k in extra) d[k] = extra[k];
      A.ocupado(btn, true, "Salvando...");
      q(novo ? sb.from("gedia_cobrancas").insert(d).select().single() : sb.from("gedia_cobrancas").update(d).eq("id", x.id).select().single()).then(function (n) {
        var i = D.cob.findIndex(function (h) { return h.id === n.id; }); if (i >= 0) D.cob[i] = n; else D.cob.unshift(n);
        j.fechar(); A.avisar("Salvo", "ok"); rota();
      }).catch(function (e) { A.ocupado(btn, false); falhou(e); });
    }
    $("#eb-salvar", el).onclick = function () { gravar(null, this); };
    $("#eb-cancelar", el).onclick = function () { j.fechar(); };
    if (!novo) {
      $("#eb-pagar", el).onclick = function () { $("#eb-pago", el).value = hoje(); gravar(null, this); };
      $("#eb-apagar", el).onclick = function () {
        if (!A.confirmar("Apagar esta cobrança? Se o cliente já pagou, prefira marcar como paga.")) return;
        q(sb.from("gedia_cobrancas").delete().eq("id", x.id)).then(function () { D.cob = D.cob.filter(function (h) { return h.id !== x.id; }); j.fechar(); A.avisar("Apagada", "ok"); rota(); }).catch(falhou);
      };
    }
  }

  // ---------- chamados ----------
  function linhaCha(h) {
    return '<div class="cartao clic" data-cha="' + h.id + '"><div class="linha"><b>' + esc(h.titulo) + '</b> <span class="selo ' + COR_CHA[h.status] + '">' + STATUS_CHA[h.status] + "</span>" +
      (h.prioridade === "alta" ? ' <span class="selo critico">Alta</span>' : "") + '<span class="dir mudo peq">' + (h.aberto_em ? A.dataSimples(h.aberto_em.slice(0, 10)) : "") + "</span></div>" +
      '<div class="mudo peq">' + esc(cliNome(h.cliente_id)) + (porId(D.cli, h.cliente_id) && porId(D.cli, h.cliente_id).produto === "supermec" ? " · 🏪 SuperMec-BH" : "") + (h.descricao ? " · " + esc(h.descricao.slice(0, 90)) : "") + "</div></div>";
  }
  function vChamados(c) {
    var lista = D.cha.filter(function (h) { return F.chaSt === "todos" || (F.chaSt === "abertos" ? h.status !== "resolvido" : h.status === "resolvido"); });
    c.innerHTML = '<div class="cab-secao"><h2>Chamados</h2><button class="prim" id="h-novo">➕ Novo chamado</button></div>' +
      '<div class="linha" style="margin-bottom:10px"><select id="h-st" style="width:auto"><option value="abertos">Em aberto</option><option value="resolvidos">Resolvidos</option><option value="todos">Todos</option></select></div>' +
      (lista.length ? lista.map(linhaCha).join("") : '<p class="mudo">Nenhum chamado neste filtro.</p>');
    $("#h-st").value = F.chaSt;
    $("#h-st").onchange = function () { F.chaSt = this.value; vChamados(c); };
    $("#h-novo").onclick = function () { editarChamado({}); };
    ligarLinhas(c);
  }
  function editarChamado(x) {
    var novo = !x.id;
    if (!D.cli.length) { A.avisar("Cadastre um cliente primeiro.", "erro"); return; }
    var j = A.janela('<label for="eh-cli">Cliente *</label><select id="eh-cli">' + D.cli.map(function (c) { return '<option value="' + c.id + '">' + esc(c.nome) + "</option>"; }).join("") + "</select>" +
      '<label for="eh-tit">O que ele pediu *</label><input id="eh-tit" maxlength="200">' +
      '<label for="eh-desc">Detalhes</label><textarea id="eh-desc" rows="3" maxlength="4000"></textarea>' +
      '<div class="grade"><div><label for="eh-st">Situação</label><select id="eh-st">' + Object.keys(STATUS_CHA).map(function (k) { return '<option value="' + k + '">' + STATUS_CHA[k] + "</option>"; }).join("") + '</select></div>' +
      '<div><label for="eh-pri">Prioridade</label><select id="eh-pri"><option value="baixa">Baixa</option><option value="normal">Normal</option><option value="alta">Alta</option></select></div></div>' +
      '<label for="eh-resp">Resposta / o que foi feito</label><textarea id="eh-resp" rows="3" maxlength="4000"></textarea>' +
      '<div class="acoes"><button class="prim" id="eh-salvar">💾 Salvar</button><button id="eh-cancelar">Cancelar</button>' + (novo ? "" : '<button class="perigo dir" id="eh-apagar">🗑 Apagar</button>') + "</div>",
      { titulo: novo ? "➕ Novo chamado" : "🛟 Chamado" });
    var el = j.el;
    $("#eh-cli", el).value = x.cliente_id || D.cli[0].id; $("#eh-tit", el).value = x.titulo || ""; $("#eh-desc", el).value = x.descricao || "";
    $("#eh-st", el).value = x.status || "aberto"; $("#eh-pri", el).value = x.prioridade || "normal"; $("#eh-resp", el).value = x.resposta || "";
    $("#eh-cancelar", el).onclick = function () { j.fechar(); };
    $("#eh-salvar", el).onclick = function () {
      var tit = $("#eh-tit", el).value.trim();
      if (!tit) { A.avisar("Escreva o que o cliente pediu.", "erro"); return; }
      var st = $("#eh-st", el).value;
      var d = { cliente_id: $("#eh-cli", el).value, titulo: tit, descricao: nulo($("#eh-desc", el).value), status: st, prioridade: $("#eh-pri", el).value, resposta: nulo($("#eh-resp", el).value),
        resolvido_em: st === "resolvido" ? (x.resolvido_em || new Date().toISOString()) : null };
      var b = this; A.ocupado(b, true, "Salvando...");
      q(novo ? sb.from("gedia_chamados").insert(d).select().single() : sb.from("gedia_chamados").update(d).eq("id", x.id).select().single()).then(function (n) {
        var i = D.cha.findIndex(function (h) { return h.id === n.id; }); if (i >= 0) D.cha[i] = n; else D.cha.unshift(n);
        j.fechar(); A.avisar("Salvo", "ok"); rota();
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    if (!novo) $("#eh-apagar", el).onclick = function () {
      if (!A.confirmar("Apagar este chamado?")) return;
      q(sb.from("gedia_chamados").delete().eq("id", x.id)).then(function () { D.cha = D.cha.filter(function (h) { return h.id !== x.id; }); j.fechar(); A.avisar("Apagado", "ok"); rota(); }).catch(falhou);
    };
  }

  // ---------- início ----------
  function iniciar() {
    if (!A.configurado()) { A.telaSemConfig(app); return; }
    try { sb = A.cliente(); } catch (e) { app.innerHTML = '<div class="entrada"><div class="aviso erro">' + esc(A.msgErro(e)) + "</div></div>"; return; }
    sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT") telaLogin(); });
    sb.auth.getSession().then(function (r) { if (r.data && r.data.session) verificar(); else telaLogin(); }).catch(function () { telaLogin(); });
  }
  iniciar();
})();
