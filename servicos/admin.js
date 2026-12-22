// Painel do dono: serviços, ponto, relatórios, orçamentos e equipe.
// Só entra quem tem login E está na tabela "admins" (ver supabase.sql).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var app = $("#app");
  var sb = null;
  var S = { func: [], obras: [], serv: [], rel: [], orc: [], lojas: [], rotas: [], pref: [], contr: [], med: [], lic: [], docs: [], veic: [], semPref: false, semVeic: false };
  var urls = {};        // caminho da foto -> { url, vence }
  var infoFoto = {};    // caminho da foto -> html com detalhes (hora, GPS...)
  var filtroServ = { cat: "", st: "ativos", func: "", busca: "", ordem: "recentes" };
  var filtroPonto = null;
  var filtroRel = "nao_lidos", filtroRelTipo = "";
  // ↕ caixas de texto crescem sozinhas conforme você escreve (até 70% da tela; depois rola)
  (function () {
    function cresce(t) {
      if (!t || t.tagName !== "TEXTAREA" || !t.scrollHeight) return;
      var max = Math.round(window.innerHeight * 0.7);
      t.style.height = "auto";
      var h = t.scrollHeight + 2;
      t.style.height = Math.min(h, max) + "px"; t.style.overflowY = h > max ? "auto" : "hidden";
    }
    document.addEventListener("input", function (e) { cresce(e.target); }, true);
    if (window.MutationObserver) new MutationObserver(function (ms) {
      var novas = [];
      ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) {
        if (n.nodeType !== 1) return;
        if (n.tagName === "TEXTAREA") novas.push(n); else if (n.querySelectorAll) Array.prototype.push.apply(novas, n.querySelectorAll("textarea"));
      }); });
      if (novas.length) requestAnimationFrame(function () { novas.forEach(cresce); });
    }).observe(document.body, { childList: true, subtree: true });
  })();

  var ABAS = [["hoje", "☀️ Hoje"], ["agenda", "📅 Agenda"], ["servicos", "🔧 Serviços BH"], ["avisosbh", "📬 Avisos do BH"], ["executados", "✅ Executados"], ["pontuacao", "🏆 Pontuação"], ["arqfotos", "🖼 Arquivo de fotos"], ["prefeitura", "🏛️ Prefeitura"], ["cadcaixa", "📋 Cadastro Caixa Escolar"], ["rotas", "🗺️ Rotas"], ["lojas", "🏬 Lojas"], ["ponto", "⏱️ Ponto"], ["pagamentos", "💰 Pagamentos"], ["demonstrativos", "📄 Demonstrativos"], ["casa", "🏠 Contas de casa"], ["aluguel", "🏠 Aluguel casa"], ["compras", "🧾 Compras"], ["orclojas", "🏪 Orçamentos de materiais"], ["faturamento", "💼 Notas e resultado"], ["caixaserv", "📊 Caixa da empresa"], ["reserva", "🏦 Reserva de fim de ano"], ["ficha", "🗂 Ficha da obra"], ["impostos", "🧾 Impostos e dívidas"], ["prospeccao", "🎯 Prospecção"], ["veiculos", "🚗 Veículos"], ["coletas", "🚚 Coletas de material"], ["combustivel", "⛽ Combustível firma"], ["seguro", "🛡 Seguro dos veículos"], ["relatorios", "📄 Relatórios"], ["clientes", "👥 Clientes"], ["orcamentos", "📐 Orçamentos dos clientes"], ["propostas", "📑 Propostas prontas"], ["contratos", "📜 Contratos"], ["parceiros", "🤝 Parceiros"], ["precos", "💲 Tabela de preço de material"], ["calculadora", "🧮 Calculadora"], ["custos", "📈 Custo de obras"], ["lavajato", "🚛 Lava-jato"], ["socios", "👔 Sócios"], ["ferramentas", "🧰 Ferramentas"], ["empresa", "🏢 Dados da empresa"], ["docs", "📁 Documentos da firma"], ["equipe", "👷 Equipe"], ["adiantamentos", "💵 Adiantamentos de clientes"], ["combinado", "📋 Serviço combinado"], ["assinaturas", "🔁 Assinaturas e domínios"], ["aparelhos", "📱 Aparelhos"], ["testes", "🧪 Testes do app"], ["lixeira", "🗑 Lixeira"], ["videos", "🎬 Como usar"], ["listacompras", "🛒 Lista de compras"], ["receitas", "🍽 Receitas"], ["lembretes", "⏰ Lembretes"], ["orccasa", "💵 Orçamento do mês"], ["manutcasa", "🔧 Manutenção da casa"], ["metascasa", "🎯 Metas"], ["docscasa", "📁 Documentos da casa"]];
  // ✍ corretor de português (acentos, erros comuns, espaços e pontuação): corretor.js. Corrige ao sair dos campos de texto livre
  function corrigirTexto(t) { return window.AGE_CORR.corrigir(t); }
  window.AGE_CORR.automatico("#eo2-obs, #eo2-pag, #eo2-prazo, [id^='ns-'][id$='-desc'], #ns-obs, #eo-obs, #es-desc, #dv-leg, #os-obs, #md-obs, #kc-obs, #kc-obj, #lc-obj, #lc-obs, .pp-tit, .pp-intro, .pp-esc, .pp-cond, .it-desc, #pa-obs, #en-msg", A.avisar);
  window.AGE_CORR.global(A.avisar);   // correção automática em todos os campos de texto do app
  // 🔍 laudo técnico do orçamento (vistoria e solução): modelo pronto + os que o dono salvar
  var MODELOS_LAUDO = [{
    id: "padrao-fachada-condominio", padrao: true, titulo: "Pintura de fachada de condomínio (blocos)",
    vistoria: "Na visita técnica realizada em [DATA], vistoriamos as fachadas externas dos blocos do condomínio. Constatamos: [CONFIRME NA VISITA: tinta desbotada, sujeira e mofo, pontos de tinta solta ou craquelada, trincas e fissuras no reboco, infiltrações]. " +
      "Esses pontos reduzem a proteção da fachada contra a chuva e a umidade e prejudicam a aparência do conjunto. As quantidades e os pontos de reparo constam do orçamento e serão confirmados na medição no local.",
    solucao: "• Lavar as fachadas com lavadora de alta pressão, removendo sujeira, mofo e partes soltas, e aguardar a secagem completa.\n" +
      "• Raspar e remover a tinta solta ou craquelada.\n" +
      "• Tratar as trincas e fissuras com selante, tela e massa, conforme o caso.\n" +
      "• Aplicar fundo selador acrílico nas partes soltas e nos reparos.\n" +
      "• Corrigir os pequenos reparos com massa acrílica e lixar.\n" +
      "• Aplicar duas demãos de tinta acrílica para fachada, na cor definida com o condomínio, respeitando o intervalo entre demãos e as condições de tempo (superfície seca, sem chuva) da ficha técnica do fabricante.\n" +
      "• Proteger esquadrias, vidros, pisos e jardins durante o serviço e fazer a limpeza ao final.\n" +
      "• Executar o trabalho em altura (andaime, balancim ou corda) com equipamentos adequados e equipe capacitada conforme a NR-35, isolando e sinalizando a área de trabalho."
  }, {
    id: "padrao-rede-chuveiro", padrao: true, titulo: "Rede principal e chuveiro com cabo inadequado",
    vistoria: "Na visita técnica ao local, constatamos que o cabo da rede principal, que vai do padrão de entrada até o quadro de luz (QL), é de 6 mm² e de baixa qualidade. " +
      "Por isso, ele aquece e pode queimar com facilidade, com risco de desligamentos e de incêndio. O mesmo problema foi encontrado no circuito do chuveiro.",
    solucao: "• Substituir a rede principal (do padrão até o QL) de 6 mm² por cabo de 10 mm², conforme a norma técnica ABNT NBR 5410.\n" +
      "• Substituir o circuito do chuveiro (127 V) por cabo de 6 mm² de boa qualidade, certificado pelo Inmetro.\n" +
      "• Conferir os disjuntores e as conexões dos circuitos trocados e testar o funcionamento ao final."
  }, {
    id: "padrao-portao-automatico", padrao: true, titulo: "Portão automático: motor, fotocélulas, fechadura, interfone e acionamento",
    vistoria: "Conforme a vistoria técnica realizada no local, há necessidade da instalação de um motor bifásico para o portão, de 2 fotocélulas de segurança, de uma fechadura automática, " +
      "de um interfone porteiro com visor, de um interruptor próximo ao portão para o acionamento e de comando de acionamento remoto a partir da sala de segurança.",
    solucao: "• Instalar o motor bifásico no portão, com regulagem do curso e da força.\n" +
      "• Instalar 2 fotocélulas de segurança, que impedem o fechamento do portão quando há pessoa, veículo ou objeto na passagem.\n" +
      "• Instalar a fechadura automática, acionada junto com o portão.\n" +
      "• Instalar o interfone porteiro com visor, para atender e identificar quem chama.\n" +
      "• Instalar um interruptor (botoeira) próximo ao portão, para o acionamento no local.\n" +
      "• Instalar o comando de acionamento remoto na sala de segurança, para abrir e fechar o portão à distância.\n" +
      "• Passar a fiação e os eletrodutos necessários, ligar a alimentação e os comandos, testar todos os acionamentos e orientar o responsável no uso."
  }, {
    id: "padrao-cameras", padrao: true, titulo: "Câmeras de segurança (CFTV)",
    vistoria: "Conforme a vistoria técnica realizada no local, há necessidade da instalação de câmeras de segurança para monitorar os pontos de acesso e as áreas de circulação, com gravação das imagens e acesso remoto.",
    solucao: "• Instalar as câmeras nos pontos definidos na vistoria, com suporte e proteção contra chuva.\n" +
      "• Instalar o gravador (DVR/NVR) e o HD para guardar as imagens.\n" +
      "• Passar o cabeamento e a alimentação das câmeras, com fonte e proteção.\n" +
      "• Configurar a gravação e o acesso às imagens pelo celular.\n" +
      "• Testar o enquadramento e a qualidade das imagens e orientar o responsável no uso."
  }, {
    id: "padrao-interfone", padrao: true, titulo: "Interfone",
    vistoria: "Conforme a vistoria técnica realizada no local, há necessidade da instalação (ou da troca) de interfone para atendimento e identificação de quem chama na entrada.",
    solucao: "• Instalar o porteiro eletrônico na entrada e o(s) aparelho(s) interno(s) nos pontos definidos.\n" +
      "• Passar a fiação entre a entrada e os aparelhos internos.\n" +
      "• Ligar o acionamento da fechadura ou do portão, quando houver.\n" +
      "• Testar o atendimento, o áudio (e a imagem, nos modelos com visor) e orientar o responsável no uso."
  }, {
    id: "padrao-ti", padrao: true, titulo: "TI: rede e computadores",
    vistoria: "Conforme a vistoria técnica realizada no local, há necessidade de serviço de TI na rede e nos equipamentos, para o funcionamento estável de computadores, internet e impressoras.",
    solucao: "• Verificar a rede, o roteador, os pontos de rede e o cabeamento.\n" +
      "• Instalar ou ajustar os equipamentos de rede e os pontos necessários.\n" +
      "• Configurar os computadores, a impressora e o acesso à internet.\n" +
      "• Testar a conexão em cada ponto e orientar o responsável no uso."
  }, {
    id: "padrao-sinal-viaria", padrao: true, titulo: "Sinalização horizontal: repintura com tinta de demarcação viária (vagas e vias)",
    vistoria: "Conforme a vistoria técnica realizada nas áreas de estacionamento e circulação (piso asfáltico, ao ar livre, com tráfego de veículos e de pedestres), a sinalização horizontal está desgastada, com tinta solta ou craquelada em vários pontos e com a identificação das vagas apagada em parte delas. " +
      "A sinalização perdeu visibilidade e aderência e precisa ser repintada para voltar a orientar o trânsito e as vagas com segurança. As quantidades de cada item constam do orçamento e serão confirmadas na medição no local.",
    solucao: "• Limpar o piso e remover a tinta solta e craquelada, com o piso seco.\n" +
      "• Marcar as medidas e proteger as bordas com fita crepe, para as linhas e as letras ficarem retas e limpas.\n" +
      "• Aplicar duas demãos de tinta de demarcação viária para asfalto, nas cores definidas no orçamento, respeitando o intervalo entre demãos, a diluição e as condições de tempo (piso seco, sem chuva) da ficha técnica do fabricante.\n" +
      "• Misturar microesfera de vidro na tinta, quando prevista no orçamento, para a sinalização ser visível à noite com a luz dos faróis.\n" +
      "• Retirar a fita no tempo indicado pelo fabricante e conferir o acabamento.\n" +
      "• Trabalhar por setores, combinados com a administração, e liberar cada trecho ao tráfego só depois do tempo de secagem da ficha técnica.\n" +
      "• Referências para a conferência do serviço: Manual Brasileiro de Sinalização de Trânsito (CONTRAN), volume IV, e ABNT NBR 9050 (vagas e símbolo de acesso para pessoas com deficiência)."
  }, {
    id: "padrao-sinal-epoxi", padrao: true, titulo: "Sinalização horizontal: repintura com tinta epóxi (vagas e vias)",
    vistoria: "Conforme a vistoria técnica realizada nas áreas de estacionamento e circulação, a sinalização horizontal está desgastada, com tinta solta ou craquelada em vários pontos e com a identificação das vagas apagada em parte delas. " +
      "A sinalização perdeu visibilidade e aderência e precisa ser repintada para voltar a orientar o trânsito e as vagas com segurança. As quantidades de cada item constam do orçamento e serão confirmadas na medição no local.",
    solucao: "• Limpar o piso e remover a tinta solta e craquelada, com o piso seco.\n" +
      "• Marcar as medidas e proteger as bordas com fita crepe, para as linhas e as letras ficarem retas e limpas.\n" +
      "• Usar tinta epóxi bicomponente (partes A e B) indicada pelo fabricante para o tipo de piso e para o ambiente do serviço.\n" +
      "• Misturar as partes A e B na proporção do fabricante e diluir com o diluente próprio para epóxi, quando indicado.\n" +
      "• Aplicar duas demãos, respeitando o intervalo entre demãos e o tempo de uso da mistura, conforme a ficha técnica.\n" +
      "• Retirar a fita no tempo indicado pelo fabricante e conferir o acabamento.\n" +
      "• Trabalhar por setores, combinados com a administração, e liberar cada trecho ao tráfego só depois da secagem e da cura indicadas pelo fabricante (a cura total do epóxi é mais longa que a secagem ao toque).\n" +
      "• Referências para a conferência do serviço: Manual Brasileiro de Sinalização de Trânsito (CONTRAN), volume IV, e ABNT NBR 9050 (vagas e símbolo de acesso para pessoas com deficiência)."
  }];
  // primeira letra maiúscula (do campo, ou de cada linha nos textos longos) enquanto você digita
  function maiusculaInicial(t, linhas) {
    var up = function (c) { return c.toLocaleUpperCase("pt-BR"); };
    return linhas ? String(t || "").replace(/(^|\n)([ \t]*[•\-–✓✔*]?[ \t]*)([a-zà-ÿ])/g, function (m, a, b, c) { return a + b + up(c); })
      : String(t || "").replace(/^(\s*)([a-zà-ÿ])/, function (m, a, c) { return a + up(c); });
  }
  function ligarMaiuscula(inp, linhas) {
    if (!inp) return;
    inp.setAttribute("autocapitalize", "sentences");
    inp.addEventListener("input", function () {
      var v = this.value, n = maiusculaInicial(v, linhas);
      if (n === v) return;
      var a = this.selectionStart, b = this.selectionEnd; this.value = n;
      try { this.setSelectionRange(a, b); } catch (e) { /* campo sem cursor */ }
    });
  }
  // nome de pessoa/empresa: cada palavra começa com maiúscula (menos de, da, do, das, dos, e); o que já está em maiúscula não muda
  function nomeProprio(t, fim) {
    // a 1ª palavra vira maiúscula na hora; as outras quando terminam (espaço depois) ou ao sair do campo, para "da" não virar "Da" enquanto se digita o "d"
    return String(t || "").replace(/(^|[\s\-\/(])([a-zà-ÿ])([a-zà-ÿ'’]*)(?=[\s\-\/)]|$)?/g, function (m, a, c, resto, pos) {
      var palavra = c + resto, inicio = pos === 0, seguido = pos + m.length < t.length;
      if (!inicio && /^(de|da|do|das|dos|e)$/.test(palavra)) return m;
      if (!inicio && !fim && !seguido) return m;
      return a + c.toLocaleUpperCase("pt-BR") + resto;
    });
  }
  function ligarNome(inp) {
    if (!inp) return;
    inp.setAttribute("autocapitalize", "words");
    var aplicar = function (fim) {
      var v = inp.value, n = nomeProprio(v, fim);
      if (n === v) return;
      var a = inp.selectionStart, b = inp.selectionEnd; inp.value = n;
      try { inp.setSelectionRange(a, b); } catch (e) { /* campo sem cursor */ }
    };
    inp.addEventListener("input", function () { aplicar(false); });
    inp.addEventListener("blur", function () { aplicar(true); inp.dispatchEvent(new Event("change", { bubbles: true })); });
  }
  // 🔀 organizar itens: parecidos juntos (mesma "família", ex.: Cabo PP) e em ordem de medida (2x1,5 → 2x2,5 → 3x1,5...)
  var PALAVRAS_SOLTAS = /^(de|da|do|das|dos|para|p|com|e|em|mm|mm2|a|v|w|kw|cv|m|cm|x|pol|kg|l|un|ou)$/;
  function familiaItem(d) {
    return semAcento(d).replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/)
      .filter(function (w) { return w && !/\d/.test(w) && !PALAVRAS_SOLTAS.test(w); }).join(" ");
  }
  function medidasItem(d) { return (String(d || "").replace(/(\d)\s*,\s*(\d)/g, "$1.$2").match(/\d+(?:\.\d+)?/g) || []).map(Number); }
  function compararMedidas(a, b) {
    for (var k = 0; k < Math.max(a.length, b.length); k++) {
      if (a[k] === undefined) return -1; if (b[k] === undefined) return 1;
      if (a[k] !== b[k]) return a[k] - b[k];
    }
    return 0;
  }
  var ORDEM_TIPO = { material: 0, ambos: 1, servico: 2 };
  function organizarLista(itens) {
    return itens.map(function (i, n) { return { i: i, n: n, f: familiaItem(i.descricao), m: medidasItem(i.descricao) }; }).sort(function (a, b) {
      return ((ORDEM_TIPO[a.i.tipo] || 0) - (ORDEM_TIPO[b.i.tipo] || 0)) || ((!a.f) - (!b.f)) || a.f.localeCompare(b.f, "pt") || compararMedidas(a.m, b.m) ||
        semAcento(a.i.descricao).localeCompare(semAcento(b.i.descricao), "pt") || a.n - b.n;
    }).map(function (x) { return x.i; });
  }
  function temLaudo(o) { return !!(o && o.laudo && (String(o.laudo.vistoria || "").trim() || String(o.laudo.solucao || "").trim())); }
  // texto do laudo em parágrafos e tópicos (linhas que começam com •, -, ✓ ou *)
  function linhasLaudo(t) {
    return String(t || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var top = /^[•\-–✓✔*▪]/.test(l);
      return { topico: top, texto: top ? l.replace(/^[•\-–✓✔*▪]+\s*/, "") : l };
    });
  }
  var LAUDO_PARTES = [["vistoria", "Vistoria técnica"], ["solucao", "Solução"]];
  // 📋 apresentação e escopo técnico: texto próprio, guardado junto do laudo (mesmo campo no banco), com título próprio no PDF
  function temEscopo(o) { return !!(o && o.laudo && String(o.laudo.escopo || "").trim()); }
  function copiaLaudo(l) { l = l || {}; return { vistoria: l.vistoria || "", solucao: l.solucao || "", escopo: l.escopo || "" }; }
  function temAlgo(o) { return temLaudo(o) || temEscopo(o); }
  function modelosLaudo() { return MODELOS_LAUDO.concat(S.modelosLaudo || []); }
  // salvar/apagar modelos de laudo (usado pela Calculadora; o orçamento tem o seu próprio botão)
  function salvarModeloLaudo(titulo, vistoria, solucao) {
    titulo = String(titulo || "").trim().slice(0, 120);
    if (!titulo) return Promise.reject(new Error("Dê um nome ao modelo."));
    if (modelosLaudo().some(function (y) { return y.padrao && semAcento(y.titulo).trim() === semAcento(titulo).trim(); })) return Promise.reject(new Error("Já existe um modelo pronto com este nome. Escolha outro nome."));
    var dados = { titulo: titulo, vistoria: vistoria || null, solucao: solucao || null }, igual = (S.modelosLaudo || []).filter(function (y) { return semAcento(y.titulo).trim() === semAcento(titulo).trim(); })[0];
    function local() {
      if (igual) { Object.assign(igual, dados); guardarModelosLocal(); return igual; }
      var n = Object.assign({ id: "local-" + Date.now(), local: true }, dados); S.modelosLaudo.push(n); guardarModelosLocal(); return n;
    }
    var pr = S.semModLaudo || (igual && igual.local) ? Promise.resolve(local())
      : igual ? q(sb.from("modelos_laudo").update(dados).eq("id", igual.id).select().single()).then(function (n) { trocar(S.modelosLaudo, n); return n; })
      : q(sb.from("modelos_laudo").insert(dados).select().single()).then(function (n) { S.modelosLaudo.push(n); return n; });
    return pr.catch(function (e) {
      if (!/modelos_laudo|relation|does not exist|schema cache|not find/i.test(A.msgErro(e) + " " + (e && e.message))) throw e;
      S.semModLaudo = true; A.avisar("Modelo guardado só neste aparelho. Para usar em todos, rode o supabase.sql no Supabase (tabela modelos_laudo).", "erro");
      return local();
    }).then(function (n) { return { modelo: n, atualizou: !!igual }; });
  }
  function apagarModeloLaudo(id) {
    var m = modelosLaudo().filter(function (y) { return y.id === id; })[0];
    if (!m) return Promise.reject(new Error("Escolha na lista o modelo que quer apagar."));
    if (m.padrao) return Promise.reject(new Error("O modelo pronto não pode ser apagado (ele não muda: o que você edita fica só no orçamento)."));
    return (m.local ? Promise.resolve() : q(sb.from("modelos_laudo").delete().eq("id", m.id))).then(function () { tirar(S.modelosLaudo, m.id); guardarModelosLocal(); return m; });
  }
  function guardarModelosLocal() { try { localStorage.setItem("age_modelos_laudo", JSON.stringify((S.modelosLaudo || []).filter(function (m) { return m.local; }))); } catch (e) { /* sem armazenamento */ } }
  function lerModelosLocal() { try { return JSON.parse(localStorage.getItem("age_modelos_laudo") || "[]"); } catch (e) { return []; } }
  var GRUPO_MAT_ORC = "Materiais (dos orçamentos)", GRUPO_MAT_NOTA = "Materiais (das notas e orçamentos das lojas)";
  // item da 💲 tabela que é material (lista de materiais ou aprendido de orçamento)
  function ehMaterialPreco(x) { return /^Materiais/.test(String((x && x.grupo) || "")); }
  function soMateriais(o) { return o && o.tipo === "materiais"; }
  function nomeOrc(o, maiusc) { var t = soMateriais(o) ? "Orçamento de materiais" : "Orçamento"; return maiusc ? t.toUpperCase() : t; }
  var STATUS_ORC = { rascunho: "Rascunho", enviado: "Enviado", aprovado: "Aprovado", recusado: "Recusado" };
  var COR_ORC = { rascunho: "", enviado: "atencao", aprovado: "bom", recusado: "critico" };
  var BASE_ORC = { eletrica: "Elétrica", pintura: "Pintura", eletrica_pintura: "Elétrica e pintura" };   // fixas: a lista de preços e os chamados dependem delas
  var AREAS_PADRAO = [{ chave: "manutencao", nome: "Manutenção", ordem: 10 }, { chave: "ti", nome: "TI", ordem: 20 }, { chave: "cameras", nome: "Câmeras", ordem: 30 }, { chave: "interfones", nome: "Interfones", ordem: 40 }];
  var CAT_ORC = Object.assign({}, BASE_ORC);   // as fixas + as áreas que o dono acrescentou (monta em montarAreas)
  function montarAreas() {
    Object.keys(CAT_ORC).forEach(function (k) { delete CAT_ORC[k]; });
    Object.keys(BASE_ORC).forEach(function (k) { CAT_ORC[k] = BASE_ORC[k]; });
    (S.areasOrc || AREAS_PADRAO).slice().sort(function (a, b) { return (a.ordem - b.ordem) || String(a.nome).localeCompare(String(b.nome), "pt-BR"); })
      .forEach(function (x) { if (!BASE_ORC[x.chave]) CAT_ORC[x.chave] = x.nome; });
  }
  // nome da área; uma área que o dono tirou depois de usar continua aparecendo pelo código
  function catNome(k) {
    if (!k) return "";
    var p = AREAS_PADRAO.filter(function (x) { return x.chave === k; })[0];
    return CAT_ORC[k] || (p && p.nome) || String(k).replace(/_/g, " ").replace(/^./, function (c) { return c.toUpperCase(); });
  }
  var UNIDADES = ["un", "m", "m²", "barra", "rolo", "L", "galão", "lata", "balde", "kg", "cx", "pç", "par", "cento", "kit", "serv", "h", "dia", "vb"];

  // 🔎 conferência dos itens do orçamento (unidade de cabo em m², "4,mm", descrição toda em MAIÚSCULAS): corrige e avisa o que mudou
  function conferirItemOrc(i) {
    var f = [], d = String(i.descricao || ""), un = i.un;
    var d2 = d.replace(/(\d)\s*,\s*(mm²|mm2|mm|cm)(?![a-zà-ú])/gi, function (m, n, u) { return n + " " + u.replace(/2$/, "²"); });
    if (d2 !== d) { f.push("medida \"" + d.match(/\d\s*,\s*(mm²|mm2|mm|cm)/i)[0] + "\" → \"" + d2.match(/\d \S*(mm²|mm|cm)/i)[0] + "\""); d = d2; }
    d2 = d.replace(/(\d)(mm²|mm2|mm)(?![a-zà-ú])/gi, function (m, n, u) { return n + " " + u.replace(/2$/, "²"); });
    d = d2;
    if (un === "m²" && /\b(cabo|fio|mangueira|eletroduto|conduíte|conduite|cordoalha|corda|fita|cabinho)s?\b/i.test(d) && !/\b(pintura|piso|parede|teto|área|area|reboco|massa)\b/i.test(d)) { un = "m"; f.push("unidade m² → m (" + d.split(" ").slice(0, 3).join(" ") + ")"); }
    var letras = d.replace(/[^A-Za-zÀ-ú]/g, "");
    if (letras.length >= 6 && letras === letras.toUpperCase()) {
      var sig = ["3M", "PVC", "LED", "DR", "DPS", "IP", "NBR", "UV", "CA", "BR", "AC", "DC", "CFTV", "RJ", "USB", "HDMI", "TV", "QDC", "QL"];
      var t = d.toLowerCase().replace(/\b(\d+)\s*mts?\b/g, "$1 m").replace(/\bisol\b/g, "isolante").replace(/[a-zà-ú0-9]+/gi, function (w) { var u = w.toUpperCase(); return sig.indexOf(u) >= 0 ? u : w; });
      d = t.charAt(0).toUpperCase() + t.slice(1); f.push("descrição em maiúsculas → minúsculas");
    }
    return { descricao: d, un: un, feitas: f };
  }
  // ---------- utilidades ----------
  function q(p) { return p.then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function falhou(e) {
    var m = A.msgErro(e);
    A.avisar(m, "erro");
    if (/sessão expirou/.test(m)) telaLogin();
  }
  function porId(lista, id) { for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i]; return null; }
  function trocar(lista, item) { var i = lista.findIndex(function (x) { return x.id === item.id; }); if (i >= 0) lista[i] = item; else lista.unshift(item); }
  function tirar(lista, id) { var i = lista.findIndex(function (x) { return x.id === id; }); if (i >= 0) lista.splice(i, 1); }
  // serviço/obra de prefeitura fica só na aba Prefeitura
  function ehPrefObra(o) { return !!(o && o.prefeitura_id); }
  function ehPrefServ(s) { return ehPrefObra(porId(S.obras, s.obra_id)); }
  function nomeFunc(id) { var f = porId(S.func, id); return f ? nomeProprio(f.nome, true) : "—"; }
  function carregando() { return '<div class="vazio"><span class="carregando"></span> Carregando...</div>'; }
  function val(el, sel) { var x = $(sel, el); return x ? x.value.trim() : ""; }
  function nulo(t) { return t === "" ? null : t; }
  function linkFunc(f) { return new URL("funcionario.html", location.href).href.split("#")[0].split("?")[0] + "#t=" + f.token; }
  function novoToken() {
    var b = crypto.getRandomValues(new Uint8Array(16));
    return Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
  }
  function copiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(texto).then(function () { A.avisar("Link copiado", "ok"); }, function () { window.prompt("Copie o link:", texto); });
    }
    window.prompt("Copie o link:", texto);
    return Promise.resolve();
  }

  // Horas trabalhadas: soma cada período chegada -> saída. Se ainda não saiu, conta até "ate".
  function calcHoras(pontos, ate) {
    var total = 0, inicio = null;
    pontos.slice().sort(function (a, b) { return new Date(a.criado_em) - new Date(b.criado_em); }).forEach(function (p) {
      var t = new Date(p.criado_em).getTime();
      if (p.tipo === "chegada" && inicio === null) inicio = t;
      else if (p.tipo === "saida" && inicio !== null) { total += t - inicio; inicio = null; }
    });
    var emAberto = inicio !== null;
    if (emAberto && ate) total += Math.max(0, ate - inicio);
    return { total: total, emAberto: emAberto };
  }

  // chegada repetida: nova "chegada" na mesma loja/serviço sem saída no meio (o app antigo deixava bater duas vezes). Fica a 1ª.
  function chaveLocal(p) {   // mesma loja (ou mesmo cliente) = mesmo local, mesmo com chamados diferentes
    var sv = p.servico_id ? porId(S.serv, p.servico_id) : null, o = sv ? porId(S.obras, sv.obra_id) : null;
    return o ? (o.loja_id ? "L" + o.loja_id : "C" + String(o.cliente || "").trim().toLowerCase()) : "S" + (p.servico_id || "");
  }
  function pontosRepetidos(pontos) {
    var ord = pontos.slice().sort(function (a, b) { return new Date(a.criado_em) - new Date(b.criado_em); }), dentro = {}, rep = [];
    ord.forEach(function (p) {
      var k = p.funcionario_id;
      if (p.tipo === "saida") { dentro[k] = null; return; }
      if (p.tipo !== "chegada") return;
      var d = dentro[k];
      if (d && chaveLocal(d) === chaveLocal(p)) rep.push(p);
      else dentro[k] = p;
    });
    return rep;
  }
  function removerRepetidos(rep, depois) {
    if (!rep.length) return;
    if (!A.confirmar("Remover " + rep.length + " chegada(s) repetida(s)? Fica a primeira de cada loja; a remoção entra no histórico de ajustes.")) return;
    var ids = rep.map(function (p) { return p.id; });
    q(sb.from("pontos").delete().in("id", ids).select()).then(function (r) {
      var feitos = r && r.length !== undefined ? r.length : ids.length;
      if (!window.AGE_PONTOAUD || !window.AGE_PONTOAUD.anotar) return feitos;
      return rep.reduce(function (pr, p) {
        return pr.then(function () { return window.AGE_PONTOAUD.anotar(P, { em: new Date().toISOString(), func: p.funcionario_id, nome: nomeFunc(p.funcionario_id), dia: A.isoLocal(new Date(p.criado_em)), acao: "apagou", tipo: p.tipo, de: A.hora(p.criado_em), para: "", motivo: "Chegada repetida na mesma loja (duplicidade)", ponto: p.id }); });
      }, Promise.resolve()).then(function () { return feitos; });
    }).then(function (n) { A.avisar(n + " chegada(s) repetida(s) removida(s)", "ok"); if (depois) depois(); }).catch(falhou);
  }

  // ---------- fotos (pasta privada; links temporários de 1 hora) ----------
  function htmlFoto(caminho, etiqueta) {
    if (/^manual\//.test(String(caminho))) return '<span class="selo atencao" title="Registro lançado pelo responsável, sem foto">✍ ' + esc(etiqueta || "Lançado pelo responsável") + "</span>";
    return '<button class="foto" data-foto="' + esc(caminho) + '" aria-label="Ver foto"><img alt=""><span class="et">' + esc(etiqueta || "") + "</span></button>";
  }
  function registrarInfoPonto(p) {
    var s = p.servico_id ? porId(S.serv, p.servico_id) : null, o = s ? porId(S.obras, s.obra_id) : null;
    var h = "<b>" + esc(A.TIPO_PONTO[p.tipo]) + "</b> · " + esc(nomeFunc(p.funcionario_id)) + "<br>" + A.dataHora(p.criado_em) + " (hora do servidor)";
    if (o) h += "<br>" + A.seloCategoria(s.categoria) + " " + esc(o.cliente);
    h += "<br>" + (p.lat !== null ? '<a href="' + A.linkMapa(p.lat, p.lng) + '" target="_blank" rel="noopener">📍 Ver no mapa</a> <span class="mudo peq">(precisão ±' +
      Math.round(p.precisao || 0) + " m)</span>" : '<span class="selo critico">sem GPS</span>');
    var dif = p.capturado_em ? Math.abs(new Date(p.criado_em) - new Date(p.capturado_em)) / 60000 : 0;
    if (dif > 10) h += '<br><span class="selo atencao">foto tirada às ' + A.hora(p.capturado_em) + ", enviada " + Math.round(dif) + " min depois</span>";
    if (p.observacao) h += '<p style="white-space:pre-wrap">' + esc(p.observacao) + "</p>";
    infoFoto[p.foto] = h;
  }
  function hidratarFotos(raiz) {
    var botoes = $$("[data-foto]", raiz);
    if (!botoes.length) return;
    var agora = Date.now(), faltam = [];
    botoes.forEach(function (b) {
      var c = b.dataset.foto;
      if ((!urls[c] || urls[c].vence < agora) && faltam.indexOf(c) < 0) faltam.push(c);
      b.onclick = function () { abrirFoto(c); };
    });
    var pronto = faltam.length ? q(sb.storage.from("fotos").createSignedUrls(faltam, 3600)).then(function (lista) {
      (lista || []).forEach(function (x) { if (x.signedUrl) urls[x.path] = { url: x.signedUrl, vence: agora + 55 * 60000 }; });
    }) : Promise.resolve();
    pronto.then(function () {
      botoes.forEach(function (b) { var u = urls[b.dataset.foto]; if (u) $("img", b).src = u.url; });
    }).catch(falhou);
  }
  function abrirFoto(caminho) {
    var u = urls[caminho];
    var j = A.janela((u ? '<a href="' + esc(u.url) + '" target="_blank" rel="noopener"><img class="foto-grande" alt="Foto" src="' + esc(u.url) + '"></a>' : '<div class="vazio">Foto indisponível.</div>') +
      '<div style="margin-top:10px">' + (infoFoto[caminho] || "") + "</div>" +
      (u ? '<div class="acoes"><button class="peq" id="af-comp">📤 Compartilhar</button><button class="peq" id="af-baixar">⬇️ Baixar</button></div>' : ""), { titulo: "Foto", larga: true });
    var txt = String(infoFoto[caminho] || "").replace(/<[^>]*>/g, "");
    if (u) { $("#af-comp", j.el).onclick = function () { compartilharFotos([caminho], "Foto", txt, this); }; $("#af-baixar", j.el).onclick = function () { baixarFotos([caminho], "foto", this); }; }
    return j;
  }
  // ---------- tirar as fotos do app: compartilhar (WhatsApp...) ou baixar ----------
  function nomeArq(t) { return semAcento(t).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "foto"; }
  // o portal 360 só aceita imagem de 200 a 2000 px: foto maior é reduzida (o carimbo já faz parte da imagem); as demais saem iguais
  function limitarParaPortal(b) {
    if (!/^image\/(jpeg|png|webp)/.test(b.type) || !window.createImageBitmap) return b;
    return createImageBitmap(b, { imageOrientation: "from-image" }).then(function (img) {
      var w = img.width, h = img.height, m = Math.max(w, h);
      if (m <= 2000) { if (img.close) img.close(); return b; }
      var k = 1900 / m, cv = document.createElement("canvas"); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); if (img.close) img.close();
      return new Promise(function (ok) { cv.toBlob(function (n) { ok(n || b); }, "image/jpeg", 0.92); });
    }).catch(function () { return b; });
  }
  function arquivosDasFotos(caminhos, prefixo) {
    return q(sb.storage.from("fotos").createSignedUrls(caminhos, 600)).then(function (lista) {
      return Promise.all((lista || []).map(function (x, i) {
        if (!x.signedUrl) return null;
        return fetch(x.signedUrl).then(function (r) { return r.blob(); }).then(limitarParaPortal).then(function (b) {
          return new File([b], nomeArq(prefixo) + "-" + (i + 1) + ".jpg", { type: /^image\//.test(b.type) ? b.type : "image/jpeg" });
        }).catch(function () { return null; });
      }));
    }).then(function (fs) { return fs.filter(Boolean); });
  }
  function baixarFotos(caminhos, prefixo, b) {
    if (b) A.ocupado(b, true, "Baixando...");
    return arquivosDasFotos(caminhos, prefixo).then(function (fs) {
      if (b) A.ocupado(b, false);
      if (!fs.length) { A.avisar("Não consegui baixar as fotos.", "erro"); return; }
      fs.forEach(function (f, i) { setTimeout(function () { baixar(f, f.name); }, i * 400); });   // uma por vez (o navegador pode pedir para permitir vários downloads)
      A.avisar("⬇️ " + fs.length + " foto" + (fs.length > 1 ? "s" : "") + " baixada" + (fs.length > 1 ? "s" : ""), "ok");
    }).catch(function (e) { if (b) A.ocupado(b, false); falhou(e); });
  }
  function compartilharFotos(caminhos, titulo, texto, b) {
    if (b) A.ocupado(b, true, "Preparando...");
    return arquivosDasFotos(caminhos, titulo).then(function (fs) {
      if (b) A.ocupado(b, false);
      if (!fs.length) { A.avisar("Não consegui pegar as fotos.", "erro"); return; }
      var pode = false;
      try { pode = !!(navigator.share && navigator.canShare && navigator.canShare({ files: fs })); } catch (e) { pode = false; }
      // computador que não compartilha arquivo: baixa as fotos para você anexar no WhatsApp Web
      if (!pode) { fs.forEach(function (f, i) { setTimeout(function () { baixar(f, f.name); }, i * 400); }); A.avisar("Este navegador não compartilha fotos direto: baixei " + fs.length + " foto" + (fs.length > 1 ? "s" : "") + " para você anexar.", "ok"); return; }
      return A.compartilhar({ titulo: titulo, texto: texto, arquivos: fs });
    }).catch(function (e) { if (b) A.ocupado(b, false); falhou(e); });
  }

  // ---------- entrada ----------
  function iniciar() {
    if (!A.configurado()) { A.telaSemConfig(app); return; }
    try { sb = A.cliente(window.AGE_APAR ? { global: { headers: window.AGE_APAR.cabecalho() } } : undefined); if (window.AGE_LIXO) window.AGE_LIXO.ligar(sb); if (window.AGE_DESF) window.AGE_DESF.ligar(sb); } catch (e) { app.innerHTML = '<div class="entrada"><div class="aviso erro">' + esc(A.msgErro(e)) + "</div></div>"; return; }
    sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT" && !window.__aparelhoBloqueado) telaLogin(); });
    sb.auth.getSession().then(function (r) {
      if (r.data && r.data.session) { if (travaAtiva()) bloquear(verificarAdmin); else verificarAdmin(); }
      else telaLogin();
    }).catch(function () { telaLogin(); });
  }

  // =================================================================
  // TRAVA COM DIGITAL / ROSTO (só neste aparelho)
  // Usa o desbloqueio do próprio celular/computador (WebAuthn). A digital nunca
  // sai do aparelho; o app só guarda o "id" da chave criada aqui.
  // =================================================================
  var CHAVE_TRAVA = "age_trava", TRAVA_MIN = 2, saiuEm = 0;
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function deB64(t) { t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return Uint8Array.from(atob(t), function (c) { return c.charCodeAt(0); }); }
  function aleatorio(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function lerTrava() { try { return JSON.parse(localStorage.getItem(CHAVE_TRAVA) || "null"); } catch (e) { return null; } }
  function travaAtiva() { return !!(lerTrava() && window.PublicKeyCredential); }
  function travaDisponivel() {
    if (!window.PublicKeyCredential || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return Promise.resolve(false);
    return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
  }
  function ativarTrava() {
    return sb.auth.getSession().then(function (r) {
      var se = r.data && r.data.session, email = (se && se.user && se.user.email) || "dono";
      return navigator.credentials.create({ publicKey: {
        rp: { name: "AGE Painel" }, challenge: aleatorio(32),
        user: { id: aleatorio(16), name: email, displayName: email },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        timeout: 60000, attestation: "none"
      } });
    }).then(function (cred) {
      localStorage.setItem(CHAVE_TRAVA, JSON.stringify({ id: b64(cred.rawId), criada: new Date().toISOString() }));
    });
  }
  function conferirDigital() {
    var t = lerTrava();
    return navigator.credentials.get({ publicKey: {
      challenge: aleatorio(32), allowCredentials: [{ type: "public-key", id: deB64(t.id), transports: ["internal", "hybrid"] }],
      userVerification: "required", timeout: 60000
    } });
  }
  function msgTrava(e) {
    var n = e && e.name;
    if (n === "NotAllowedError") return "Desbloqueio cancelado ou não reconhecido. Toque de novo.";
    if (n === "InvalidStateError") return "Este aparelho já tem a trava. Desative e ative de novo.";
    if (n === "SecurityError") return "A trava só funciona pelo endereço oficial do painel (https).";
    return A.msgErro(e);
  }
  // tela de bloqueio por cima de tudo; "depois" roda quando desbloquear
  function bloquear(depois) {
    if ($("#trava")) return;
    var d = document.createElement("div");
    d.id = "trava";
    d.setAttribute("style", "position:fixed;inset:0;z-index:200;background:var(--fundo,#f3f4f7);display:flex;align-items:center;justify-content:center;padding:20px");
    d.innerHTML = '<div class="entrada" style="margin:0;width:100%;text-align:center"><div class="marca-g">AGE</div>' +
      '<h2 style="margin-bottom:6px">🔒 Painel travado</h2><p class="mudo">Use a digital ou o rosto deste aparelho.</p>' +
      '<div id="trava-msg"></div><div class="acoes" style="flex-direction:column"><button class="prim grande" id="trava-ok" style="min-height:56px;font-size:17px">👆 Desbloquear</button>' +
      '<button class="texto peq" id="trava-senha">Entrar com e-mail e senha</button></div></div>';
    document.body.appendChild(d);
    document.body.style.overflow = "hidden";
    function abrir() {
      var b = $("#trava-ok");
      $("#trava-msg").innerHTML = "";
      A.ocupado(b, true, "Aguardando a digital...");
      conferirDigital().then(function () {
        d.remove();
        if (!$(".fundo-modal")) document.body.style.overflow = "";
        if (depois) depois();
      }).catch(function (e) {
        A.ocupado(b, false);
        $("#trava-msg").innerHTML = '<div class="aviso erro">' + esc(msgTrava(e)) + "</div>";
      });
    }
    $("#trava-ok").onclick = abrir;
    $("#trava-senha").onclick = function () { d.remove(); document.body.style.overflow = ""; sb.auth.signOut(); };
    abrir();  // já pede a digital (se o navegador exigir um toque, o botão resolve)
  }
  // volta para o app depois de alguns minutos fora: trava de novo
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { saiuEm = Date.now(); return; }
    if (saiuEm && travaAtiva() && $("#abas") && Date.now() - saiuEm >= TRAVA_MIN * 60000) bloquear(null);
    saiuEm = 0;
  });
  function janelaTrava() {
    travaDisponivel().then(function (ok) {
      var ativa = travaAtiva();
      var j = A.janela('<h3 style="margin:0 0 6px">👆 Trava com digital</h3>' + (!ok ? '<div class="aviso">Este aparelho ou navegador não tem desbloqueio por digital/rosto disponível (ou não está configurado no celular). ' +
        "Cadastre a digital nas configurações do celular e abra o painel pelo Chrome.</div>" :
        '<p>' + (ativa ? "✅ A trava está <b>ativa neste aparelho</b>." : "Ao abrir o painel (ou voltar para ele depois de " + TRAVA_MIN + " minutos), ele pede a <b>digital ou o rosto</b> do celular.") + "</p>" +
        '<p class="mudo peq">Vale só para este aparelho. A digital fica no celular, o app nunca recebe. Se a digital falhar, dá para entrar com e-mail e senha.</p>' +
        '<div id="tv-msg"></div><div class="acoes">' + (ativa ? '<button id="tv-testar">👆 Testar</button><button class="perigo" id="tv-desativar">Desativar trava</button>' :
          '<button class="prim" id="tv-ativar">🔒 Ativar trava com digital</button>') + "</div>") +
        '<hr class="sep"><h3 style="margin:0 0 6px">🔑 Senha</h3><div class="acoes" style="margin-top:6px"><button id="tv-senha">Trocar minha senha</button></div>',
        { titulo: "⚙ Conta" });
      var el = j.el;
      $("#tv-senha", el).onclick = function () { j.fechar(); trocarSenha(); };
      var msg = function (t, tipo) { if ($("#tv-msg", el)) $("#tv-msg", el).innerHTML = '<div class="aviso ' + (tipo || "erro") + '">' + esc(t) + "</div>"; };
      if ($("#tv-ativar", el)) $("#tv-ativar", el).onclick = function () {
        var b = this; A.ocupado(b, true, "Confirme com a digital...");
        ativarTrava().then(function () { j.fechar(); A.avisar("Trava ativada. Da próxima vez o painel pede a digital.", "ok"); atualizarBotaoTrava(); })
          .catch(function (e) { A.ocupado(b, false); msg(msgTrava(e)); });
      };
      if ($("#tv-testar", el)) $("#tv-testar", el).onclick = function () {
        conferirDigital().then(function () { msg("Digital reconhecida. A trava está funcionando.", "ok"); }).catch(function (e) { msg(msgTrava(e)); });
      };
      if ($("#tv-desativar", el)) $("#tv-desativar", el).onclick = function () {
        localStorage.removeItem(CHAVE_TRAVA); j.fechar(); A.avisar("Trava desativada neste aparelho."); atualizarBotaoTrava();
      };
    });
  }
  function atualizarBotaoTrava() {
    var b = $("#b-trava");
    if (!b) return;
    b.textContent = travaAtiva() ? "⚙🔒" : "⚙";
    b.title = travaAtiva() ? "Conta (trava com digital ativa)" : "Conta: trava com digital e senha";
  }
  // depois de entrar com senha, oferece a trava uma vez por aparelho
  function oferecerTrava() {
    if (!$("#abas") || travaAtiva() || localStorage.getItem("age_trava_oferecida")) return;
    travaDisponivel().then(function (ok) {
      if (!ok) return;
      localStorage.setItem("age_trava_oferecida", "1");
      janelaTrava();
    });
  }

  // campo de senha com o botão 👁 para ver o que foi digitado
  function campoSenha(id, rotulo, auto) {
    return '<label for="' + id + '">' + rotulo + '</label><div style="position:relative">' +
      '<input id="' + id + '" type="password" autocomplete="' + auto + '" autocapitalize="none" autocorrect="off" spellcheck="false" required style="padding-right:52px">' +
      '<button type="button" class="texto" data-ver-senha="' + id + '" aria-label="Mostrar a senha" title="Mostrar a senha" ' +
      'style="position:absolute;right:2px;top:50%;transform:translateY(-50%);min-height:0;padding:8px 10px;font-size:20px;line-height:1">👁</button></div>';
  }
  function ligarVerSenha(raiz) {
    $$("[data-ver-senha]", raiz).forEach(function (b) {
      b.onclick = function () {
        var i = $("#" + b.dataset.verSenha), ver = i.type === "password";
        i.type = ver ? "text" : "password";
        b.textContent = ver ? "🙈" : "👁";
        b.setAttribute("aria-label", ver ? "Esconder a senha" : "Mostrar a senha");
        i.focus();
      };
    });
  }
  // ⚙ → Trocar minha senha (já logado; confere a senha atual antes)
  function trocarSenha() {
    var j = A.janela(campoSenha("ts-atual", "Senha atual", "current-password") +
      campoSenha("ts-nova", "Senha nova (mínimo 8 letras ou números)", "new-password") +
      campoSenha("ts-nova2", "Repita a senha nova", "new-password") +
      '<div id="ts-msg"></div><div class="acoes"><button class="prim" id="ts-ok">Salvar senha nova</button></div>', { titulo: "🔑 Trocar minha senha" });
    var el = j.el;
    ligarVerSenha(el);
    $("#ts-ok", el).onclick = function () {
      var b = this, atual = $("#ts-atual", el).value, s1 = $("#ts-nova", el).value, s2 = $("#ts-nova2", el).value;
      var erro = function (m) { $("#ts-msg", el).innerHTML = '<div class="aviso erro">' + esc(m) + "</div>"; };
      if (!atual) { erro("Digite a senha atual."); return; }
      if (s1.length < 8) { erro("A senha nova precisa ter pelo menos 8 letras ou números."); return; }
      if (s1 !== s2) { erro("As duas senhas novas estão diferentes. Toque no 👁 para conferir."); return; }
      if (s1 === atual) { erro("A senha nova é igual à atual."); return; }
      A.ocupado(b, true, "Salvando...");
      sb.auth.getSession().then(function (r) {
        var se = r.data && r.data.session, email = se && se.user && se.user.email;
        if (!email) throw new Error("Sua sessão expirou. Entre de novo.");
        return sb.auth.signInWithPassword({ email: email, password: atual }).then(function (x) {
          if (x.error) throw new Error(/Invalid login/i.test(x.error.message || "") ? "A senha atual está errada. Toque no 👁 para conferir." : A.msgErro(x.error));
          return sb.auth.updateUser({ password: s1 });
        });
      }).then(function (r) {
        if (r.error) throw r.error;
        j.fechar(); A.avisar("Senha trocada. Use a senha nova da próxima vez.", "ok");
      }).catch(function (e) {
        A.ocupado(b, false);
        var m = A.msgErro(e);
        if (/different from the old/i.test(m)) m = "A senha nova é igual à atual.";
        erro(m);
      });
    };
  }

  function telaLogin(msg) {
    window.removeEventListener("hashchange", rota);
    app.innerHTML = '<div class="entrada"><div class="marca-g">AGE</div><h2 style="text-align:center;margin-bottom:14px">Painel AGE Elétrica e Pintura</h2>' +
      '<form class="cartao" id="f-login"><label for="l-email">E-mail</label><input id="l-email" type="email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required>' +
      campoSenha("l-senha", "Senha", "current-password") +
      '<div id="l-msg">' + (msg ? '<div class="aviso erro">' + esc(msg) + "</div>" : "") + "</div>" +
      '<div class="acoes"><button class="prim" type="submit">Entrar</button></div>' +
      '<p class="mudo peq" style="margin:12px 0 0">Esqueceu a senha? Ela é trocada no Supabase (veja o LEIA-ME, “Esqueci a senha”). Depois de entrar, use ⚙ → Trocar minha senha.</p></form></div>';
    ligarVerSenha(app);
    $("#f-login").onsubmit = function (ev) {
      ev.preventDefault();
      var b = $("button[type=submit]", this);
      A.ocupado(b, true, "Entrando...");
      sb.auth.signInWithPassword({ email: $("#l-email").value.trim().toLowerCase(), password: $("#l-senha").value }).then(function (r) {
        if (r.error) throw r.error;
        return verificarAdmin().then(oferecerTrava);
      }).catch(function (e) {
        A.ocupado(b, false);
        var m = A.msgErro(e);
        if (/Invalid login/i.test(m)) m = "E-mail ou senha errados. Toque no 👁 para ver a senha digitada (atenção a letras maiúsculas).";
        $("#l-msg").innerHTML = '<div class="aviso erro">' + esc(m) + "</div>";
      });
    };
  }

  function verificarAdmin() {
    app.innerHTML = carregando();
    return (window.AGE_APAR ? window.AGE_APAR.vigiar(sb) : Promise.resolve("ok")).then(function (ap) {
      if (ap === "bloqueado") return null;   // tela de bloqueio já mostrada
      return q(sb.rpc("eh_admin"));
    }).then(function (ok) {
      if (window.__aparelhoBloqueado) return;
      if (!ok) {
        return sb.auth.signOut().then(function () {
          telaLogin("Este e-mail entrou, mas não está autorizado como administrador. Veja o passo 4 do LEIA-ME.md.");
        });
      }
      return carregarBase().then(montar);
    }).catch(function (e) { telaLogin(A.msgErro(e)); });
  }

  // atualiza os dados sozinho: a cada minuto com a tela aberta e ao voltar para a aba do navegador.
  // Não atualiza com uma janela aberta nem enquanto você digita, para não atrapalhar.
  var autoAt = { timer: null, ultima: Date.now(), indo: false };
  function podeAtualizar() {
    var a = document.activeElement;
    return document.visibilityState === "visible" && !document.querySelector(".fundo-modal") &&
      !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  // "impressão digital" dos dados carregados: se nada mudou desde a última busca, a tela nem é redesenhada (nada pisca nem volta ao topo)
  function assinaturaBase() { try { return JSON.stringify(S); } catch (e) { return String(Date.now()); } }
  function atualizarSozinho() {
    if (autoAt.indo || !podeAtualizar()) return;
    autoAt.indo = true;
    var antes = assinaturaBase();
    carregarBase().then(function () { autoAt.ultima = Date.now(); if (podeAtualizar() && !/^(calculadora|agenda)$/.test(location.hash.slice(1)) && assinaturaBase() !== antes) rota(); })
      .catch(function () { /* sem internet: tenta de novo no próximo minuto */ })
      .then(function () { autoAt.indo = false; });
  }
  function iniciarAtualizacaoAutomatica() {
    if (autoAt.timer) return;
    autoAt.timer = setInterval(atualizarSozinho, 60000);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && Date.now() - autoAt.ultima > 20000) atualizarSozinho(); });
  }
  function carregarBase() {
    return Promise.all([
      q(sb.from("funcionarios").select("*").order("nome")),
      q(sb.from("obras").select("*").order("criado_em", { ascending: false })),
      q(sb.from("servicos").select("*").order("criado_em", { ascending: false })),
      q(sb.from("relatorios").select("*").order("criado_em", { ascending: false }).limit(500)),
      q(sb.from("orcamentos").select("*").order("numero", { ascending: false }).limit(500)),
      q(sb.from("lojas").select("*").limit(5000)),
      q(sb.from("rotas").select("*").order("criado_em", { ascending: false }).limit(300)),
      // prefeituras: se o supabase.sql novo ainda não foi rodado, o resto do painel continua funcionando
      Promise.all([
        q(sb.from("prefeituras").select("*").order("nome")),
        q(sb.from("contratos").select("*").order("criado_em", { ascending: false })),
        q(sb.from("medicoes").select("*").order("numero", { ascending: false }).limit(500)),
        q(sb.from("licitacoes").select("*").order("abertura", { ascending: false }).limit(500)),
        q(sb.from("documentos").select("*").order("nome"))
      ]).catch(function () { return null; }),
      q(sb.from("veiculos").select("*").order("placa")).catch(function () { return null; }),
      q(sb.from("pagamentos").select("*").order("pago_em", { ascending: false })).catch(function (e) { S.erroPag = A.msgErro(e); return null; }),
      q(sb.from("compras").select("*").order("comprado_em", { ascending: false })).catch(function (e) { S.erroCompras = A.msgErro(e); return null; }),
      q(sb.from("fornecedores").select("*").order("nome")).catch(function (e) { S.erroForn = A.msgErro(e); return null; }),
      q(sb.from("receitas").select("*").order("emitida_em", { ascending: false })).catch(function (e) { S.erroReceitas = A.msgErro(e); return null; }),
      q(sb.from("prospects").select("*").order("criado_em", { ascending: false })).catch(function (e) { S.erroProsp = A.msgErro(e); return null; }),
      q(sb.from("servicos").select("etapa").limit(1)).then(function () { return true; }).catch(function () { return false; }),
      q(sb.from("precos").select("*").order("descricao")).catch(function (e) { S.erroPrecos = A.msgErro(e); return null; }),
      q(sb.from("candidatos").select("*").order("criado_em", { ascending: false }).limit(500)).catch(function () { return null; }),
      q(sb.from("modelos_laudo").select("*").order("titulo")).catch(function () { return null; }),
      q(sb.from("precos_historico").select("*").order("data", { ascending: false }).limit(10000)).catch(function () { return null; }),
      q(sb.from("orcamentos_loja").select("*").order("data", { ascending: false }).limit(2000)).catch(function () { return null; }),
      q(sb.from("propostas").select("*").order("data", { ascending: false }).limit(1000)).catch(function () { return null; }),
      q(sb.from("areas_orcamento").select("*").order("ordem").order("nome")).catch(function () { return null; }),
      q(sb.from("parceiros").select("*").order("nome")).catch(function () { return null; }),
      q(sb.from("parceiros_tipos").select("*").order("ordem").order("nome")).catch(function () { return null; }),
      q(sb.from("socios").select("*").order("nome")).catch(function () { return null; }),
      q(sb.from("socio_servicos").select("*").order("data", { ascending: false }).limit(3000)).catch(function () { return null; }),
      q(sb.from("socio_repasses").select("*").order("pago_em", { ascending: false }).limit(3000)).catch(function () { return null; }),
      q(sb.from("clientes_ficha").select("*").order("nome")).catch(function () { return null; }),
      q(sb.from("impostos_parcelamentos").select("*").order("nome")).catch(function () { return null; }),
      q(sb.from("impostos_parcelas").select("*").order("vencimento").limit(5000)).catch(function () { return null; }),
      q(sb.from("parceiro_servicos").select("*").order("fechado_em", { ascending: false }).limit(2000)).catch(function () { return null; }),
      q(sb.from("parceiro_pagamentos").select("*").order("data").limit(10000)).catch(function () { return null; }),
      q(sb.from("impostos_comprovantes").select("*").limit(10000)).catch(function () { return null; })
    ]).then(function (r) {
      S.func = r[0]; S.obras = r[1]; S.serv = r[2]; S.rel = r[3]; S.orc = r[4]; S.lojas = r[5]; S.rotas = r[6]; ordenarLojas();
      S.semPref = !r[7]; S.pref = r[7] ? r[7][0] : []; S.contr = r[7] ? r[7][1] : []; S.med = r[7] ? r[7][2] : [];
      S.semVeic = !r[8]; S.veic = r[8] || [];
      S.semPag = !r[9]; S.pag = r[9] || [];
      S.semCompras = !r[10]; S.compras = r[10] || [];
      S.semForn = !r[11]; S.forn = r[11] || [];
      S.semReceitas = !r[12]; S.receitas = r[12] || [];
      S.semProsp = !r[13]; S.prosp = r[13] || [];
      S.semEtapa = !r[14];   // banco ainda sem a coluna servicos.etapa (rode o bloco do supabase.sql)
      S.semPrecos = !r[15]; S.precos = r[15] || [];
      S.semCand = !r[16]; S.cand = r[16] || [];
      // modelos de laudo: sem a tabela (SQL não rodado), ficam neste aparelho
      S.semModLaudo = !r[17]; S.modelosLaudo = r[17] || lerModelosLocal().map(function (m) { m.local = true; return m; });
      S.lic = r[7] ? r[7][3] : []; S.docs = r[7] ? r[7][4] : [];
      S.semHist = !r[18]; S.precosHist = r[18] || [];   // 📈 histórico de preços das lojas
      S.semOrcLoja = !r[19]; S.orcLoja = r[19] || [];   // 🏪 orçamentos das lojas (cada um separado)
      S.semPropostas = !r[20]; S.propostas = r[20] || [];   // 📑 propostas prontas (orçamentos técnicos guardados)
      S.semParceiros = !r[22]; S.parceiros = r[22] || []; S.tiposParc = r[23] || null;
      S.semComprov = !r[32]; S.impComprov = r[32] || [];   // 🧾 comprovantes de impostos já lidos
      S.semParcServ = !r[30] || !r[31]; S.parcServ = r[30] || []; S.parcPag = r[31] || [];   // 💼 serviços fechados com parceiros
      S.semImpostos = !r[28] || !r[29]; S.impDividas = r[28] || []; S.impParcelas = r[29] || [];   // 🧾 impostos e dívidas
      S.semFichas = !r[27]; S.fichas = r[27] || [];   // 👥 ficha dos clientes (data e tipos de serviço editados)
      S.semSocios = !r[24] || !r[25] || !r[26]; S.socios = r[24] || []; S.socServ = r[25] || []; S.socRep = r[26] || [];   // 👔 sócios   // 🤝 parceiros (contatos para mandar documentos e projetos)
      S.semAreas = !r[21]; S.areasOrc = r[21] || null; montarAreas();   // áreas de serviço do orçamento (sem a tabela: Manutenção, TI e Câmeras padrão)
    });
  }

  function montar() {
    app.innerHTML = '<div class="topo"><div class="marca">AGE</div><div><div class="nome">AGE Elétrica e Pintura</div><div class="sub">Painel do responsável</div></div>' +
      '<div class="relogio" title="Hora do aparelho, atualizada sozinha"><b data-rel="hora"></b><span data-rel="data"></span></div>' +
      '<div class="dir"><button class="leve peq" id="b-lerarq" aria-label="Ler arquivo" title="Ler qualquer arquivo: o app reconhece e manda para o lugar certo (contas, acordos, documentos...)">📥<span class="so-larga"> Ler arquivo</span></button><button class="leve peq" id="b-calc" aria-label="Calculadora" title="Calculadora">🧮</button><button class="leve peq oculto" id="b-instalar">📲 Instalar app</button><a class="botao leve peq" href="suporte.html" target="_blank" rel="noopener" id="b-suporte" title="Suporte aos clientes do GEDia e dos Parceiros SuperMec-BH (abre em outra aba)" aria-label="Suporte GEDia e Parceiros SuperMec-BH">🛟<span class="so-larga"> Suporte GEDia · SuperMec-BH ↗</span></a><button class="leve peq" id="b-trava" aria-label="Conta: trava com digital e senha">⚙</button>' +
      '<button class="leve peq" id="b-recarregar" aria-label="Atualizar">↻</button><button class="leve peq" id="b-sair">Sair</button></div></div>' +
      '<div class="menu-wrap" id="menu-wrap"><div class="barra-menu" id="barra-menu"><button class="prim peq" id="b-menu" aria-expanded="false" aria-controls="abas">☰ Menu<span class="cont" id="menu-cont" hidden></span></button><b id="menu-atual"></b>' +
      '<button class="leve peq dir" id="b-voltar" aria-label="Voltar para a tela anterior" title="Voltar para a aba em que você estava">🔙<span class="so-larga"> Voltar</span></button><button class="leve peq" id="b-desfazer" aria-label="Desfazer alteração" title="Desfazer alterações já salvas">↩️<span class="so-larga"> Desfazer</span></button><button class="leve peq" id="b-busca" aria-label="Buscar no menu" title="Localizar rápido uma função do menu">🔍<span class="so-larga"> Buscar</span></button><button class="texto peq" id="b-fixar"></button></div><nav class="abas" id="abas"></nav></div><main id="conteudo"></main>';
    window.AGE_AGENDA.relogio();
    ligarMenu();
    A.ligarInstalar($("#b-instalar"));
    $("#b-sair").onclick = function () { sb.auth.signOut(); };
    $("#b-desfazer").onclick = function () { if (window.AGE_DESF) window.AGE_DESF.abrir(P); else A.avisar("Atualize o app (feche e abra).", "erro"); };
    if (window.AGE_DESF) window.AGE_DESF.contador();
    $("#b-voltar").onclick = function () {
      if (!pilhaAbas.length) { A.avisar("Não há tela anterior."); return; }
      voltando = true; location.hash = "#" + pilhaAbas.pop();
    };
    $("#b-lerarq").onclick = function () { if (window.AGE_ENTRADA) window.AGE_ENTRADA.abrir(P); else A.avisar("Atualize o app (feche e abra).", "erro"); };
    $("#b-calc").onclick = function () { window.AGE_CALCR.abrir(); };
    if (A.CFG.MODO === "parceiro-bh" && $("#b-suporte")) $("#b-suporte").style.display = "none";   // suporte do GEDia é só da AGE
    if (A.CFG.MODO === "parceiro-bh") {   // o app do parceiro leva o nome do parceiro, não o da AGE
      var enome = String((A.CFG.EMPRESA || {}).nome || "").trim();
      if (enome && $(".topo .nome")) { $(".topo .nome").textContent = enome; $(".topo .marca").textContent = enome.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0); }).join("").toUpperCase(); }
    }
    $("#b-trava").onclick = janelaTrava;
    atualizarBotaoTrava();
    $("#b-recarregar").onclick = function () {
      carregarBase().then(function () { rota(); A.avisar("Atualizado"); }).catch(falhou);
    };
    iniciarAtualizacaoAutomatica();
    setTimeout(geoSemanal, 15000);   // lojas no mapa: atualização automática uma vez por semana
    if (/[?&]recebido=1/.test(location.search)) { history.replaceState(null, "", location.pathname + location.hash); abrirRecebido(); }
    window.removeEventListener("hashchange", rota);
    window.addEventListener("hashchange", rota);
    (window.AGE_CONF ? window.AGE_CONF.carregar(P) : Promise.resolve()).then(function () { rota(); });
  }

  // menu = abas do app (menos as que você escondeu) + abas personalizadas + ⚙ Configurações (configuracoes.js)
  function abasMenu() { return window.AGE_CONF ? window.AGE_CONF.menu(ABAS) : ABAS; }
  window.AGE_ABAS_BASE = ABAS;
  window.AGE_BH_HOOKS = { ler: function (t) { return lerChamado(t); }, chamados: function (ini) { importarChamado(ini); }, lojas: function (f) { importarLojas(f); }, reconheceChamados: function (t) { var c = lerChamado(t); return !!(c.numero && c.detalhes) || lerListaChamados(t).length > 0; } };
  window.AGE_REDESENHAR_ABAS = function () { desenharAbas(location.hash.slice(1) || "hoje"); };
  // ☰ menu recolhido: só aparece ao tocar em Menu (ou fica sempre à mostra se você tocar em 📌 Fixar menu; vale neste aparelho)
  var CHAVE_MENU = "age_menu_fixo";
  function menuFixo() { try { return localStorage.getItem(CHAVE_MENU) === "1"; } catch (e) { return false; } }
  function aplicarMenu(aberto) {
    var fixo = menuFixo(), nav = $("#abas"), w = $("#menu-wrap");
    if (!nav || !w) return;
    w.classList.toggle("fixo", fixo);
    nav.classList.toggle("suspenso", !fixo);
    nav.classList.toggle("aberto", !fixo && !!aberto);
    $("#b-menu").setAttribute("aria-expanded", !fixo && aberto ? "true" : "false");
    $("#b-menu").innerHTML = (!fixo && aberto ? "✕ Fechar" : "☰ Menu") + '<span class="cont" id="menu-cont" hidden></span>';
    $("#b-fixar").textContent = fixo ? "📌 Recolher menu" : "📌 Fixar menu";
    $("#b-fixar").title = fixo ? "Esconder o menu e mostrar só ao tocar em Menu" : "Deixar o menu sempre à mostra";
    contarMenu();
  }
  function contarMenu() {
    var n = 0, c = $("#menu-cont"); if (!c) return;
    $$("#abas .cont").forEach(function (x) { n += Number(x.textContent) || 0; });
    c.hidden = !n || menuFixo(); c.textContent = n;
  }
  function ligarMenu() {
    aplicarMenu(false);
    $("#b-menu").onclick = function () { aplicarMenu(!$("#abas").classList.contains("aberto")); };
    $("#b-busca").onclick = abrirBusca;
    $("#b-fixar").onclick = function () { try { localStorage.setItem(CHAVE_MENU, menuFixo() ? "0" : "1"); } catch (e) { A.avisar("Não consegui guardar esta escolha neste aparelho.", "erro"); } aplicarMenu(false); };
    $("#abas").addEventListener("click", function (ev) { var l = ev.target.closest("a"); if (l) { guardarBusca("", l.getAttribute("href").slice(1)); aplicarMenu(false); } });
    document.addEventListener("click", function (ev) { var n = $("#abas"); if (n && n.classList.contains("aberto") && !ev.target.closest("#menu-wrap")) aplicarMenu(false); });
    document.addEventListener("keydown", function (ev) { var n = $("#abas"); if (ev.key === "Escape" && n && n.classList.contains("aberto") && !document.querySelector(".fundo-modal")) aplicarMenu(false); });
  }
  // 🔍 lupa do menu: acha uma função pelo nome (sem acento/maiúscula, com apelidos) e guarda as pesquisas e as abas abertas neste aparelho
  var CHAVE_BUSCA = "age_busca_menu";
  var APELIDOS = { combustivel: "firma gasolina etanol diesel abastecimento posto litros gasto carro", hoje: "inicio resumo pendencias", agenda: "compromissos calendario", servicos: "chamados bh obras", avisosbh: "aviso nota pedido despesa", pagamentos: "pix comprovante pagar", casa: "contas de casa luz agua cemig", comuns: "contas comuns divisao", compras: "notas fornecedor", faturamento: "nota de servico nfse receber", impostos: "das darf divida acordo", equipe: "funcionario motorista cnh bloquear", ponto: "cartao de ponto horas", veiculos: "carro km combustivel batida ocorrencia", seguro: "seguradora apolice sinistro acionar", empresa: "cnpj dados bancarios pix titular", docs: "documentos certidao", listacompras: "supermercado mercado", config: "configuracoes ordem ocultar", relatorios: "relatorio fotos", adiantamentos: "adiantamento entrada sinal 50 por cento cliente saldo", assinaturas: "assinatura dominio site wix supabase claude mensal anual vencimento renovar app hospedagem", combinado: "servico combinado recibo cobranca saldo repasse socio parceiro quitado comprovante cliente", testes: "teste aprovar aprovado reparo checklist verificar", aparelhos: "celular perdido roubado bloquear acesso esposa senha pessoas", boletos: "boleto" };
  function semAcento(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function lerBusca() { try { var o = JSON.parse(localStorage.getItem(CHAVE_BUSCA) || "{}"); return { termos: o.termos || [], abas: o.abas || [] }; } catch (e) { return { termos: [], abas: [] }; } }
  function gravarBusca(o) { try { localStorage.setItem(CHAVE_BUSCA, JSON.stringify(o)); } catch (e) { /* sem armazenamento: segue sem guardar */ } }
  function guardarBusca(termo, chave) {
    var o = lerBusca(), t = String(termo || "").trim();
    if (t.length >= 2) o.termos = [t].concat(o.termos.filter(function (x) { return semAcento(x) !== semAcento(t); })).slice(0, 8);
    if (chave) o.abas = [chave].concat(o.abas.filter(function (x) { return x !== chave; })).slice(0, 6);
    gravarBusca(o);
  }
  function abrirBusca() {
    var abas = abasMenu();
    var j = A.janela('<input type="search" id="mb-q" placeholder="Digite o que procura (ex.: boleto, funcionário, seguro…)" autocomplete="off" style="width:100%;margin-bottom:8px"><div id="mb-rec"></div><div id="mb-res"></div>', { titulo: "🔍 Buscar no menu" });
    var q = j.el.querySelector("#mb-q"), res = j.el.querySelector("#mb-res"), rec = j.el.querySelector("#mb-rec");
    function item(a) { return '<a href="#' + a[0] + '" data-mb="' + a[0] + '" style="display:block;padding:10px 12px;margin:4px 0;border-radius:8px;border:1px solid var(--borda);border-left:5px solid ' + (COR_ABA[a[0]] || "var(--borda)") + ';text-decoration:none;color:var(--texto)">' + A.esc(a[1]) + "</a>"; }
    function desenhar() {
      var t = semAcento(q.value).trim(), o = lerBusca();
      if (!t) {
        var porChave = {}; abas.forEach(function (a) { porChave[a[0]] = a; });
        var ult = o.abas.filter(function (k) { return porChave[k]; }).map(function (k) { return porChave[k]; });
        rec.innerHTML = (o.termos.length ? '<div style="margin:6px 0 4px;font-size:13px;opacity:.75">Pesquisas recentes</div>' + o.termos.map(function (x) { return '<button class="leve peq" data-mt="' + A.esc(x) + '" style="margin:0 6px 6px 0">🔍 ' + A.esc(x) + "</button>"; }).join("") + ' <button class="texto peq" id="mb-lim">limpar</button>' : "") +
          (ult.length ? '<div style="margin:6px 0 4px;font-size:13px;opacity:.75">Abertas por último</div>' + ult.map(item).join("") : "");
        res.innerHTML = o.termos.length || ult.length ? "" : '<p class="dica">Digite parte do nome da função. As pesquisas e as abas que você abrir ficam guardadas aqui, neste aparelho.</p>';
        return;
      }
      rec.innerHTML = "";
      var palavras = t.split(/\s+/);
      var ach = abas.filter(function (a) { var alvo = semAcento(a[1] + " " + a[0] + " " + (APELIDOS[a[0]] || "")); return palavras.every(function (w) { return alvo.indexOf(w) >= 0; }); });
      res.innerHTML = ach.length ? ach.map(item).join("") : '<p class="dica">Nada encontrado para “' + A.esc(q.value.trim()) + "”. Tente outra palavra.</p>";
    }
    q.oninput = desenhar;
    q.onkeydown = function (ev) { if (ev.key === "Enter") { var p = res.querySelector("a[data-mb]"); if (p) p.click(); } };
    j.el.addEventListener("click", function (ev) {
      var a = ev.target.closest("a[data-mb]"), mt = ev.target.closest("[data-mt]");
      if (a) { guardarBusca(q.value, a.getAttribute("data-mb")); j.fechar(); return; }
      if (mt) { q.value = mt.getAttribute("data-mt"); desenhar(); q.focus(); return; }
      if (ev.target.id === "mb-lim") { var o = lerBusca(); o.termos = []; gravarBusca(o); desenhar(); }
    });
    desenhar(); setTimeout(function () { q.focus(); }, 50);
  }

  // cor de cada grupo de abas no menu: dia a dia (azul), prefeitura/portais (roxo), dinheiro (verde), vendas (laranja), obra/técnico (azul-petróleo), empresa (rosa)
  var COR_ABA = (function () {
    var m = {};
    [["#2563eb", "hoje agenda servicos avisosbh executados arqfotos rotas lojas ponto videos"], ["#7c3aed", "prefeitura cadcaixa"],
     ["#15803d", "pagamentos demonstrativos casa aluguel comuns compras orclojas faturamento caixaserv reserva impostos adiantamentos combinado assinaturas"], ["#c2410c", "prospeccao clientes orcamentos propostas contratos parceiros precos"],
     ["#0e7490", "ficha custos calculadora lavajato veiculos coletas combustivel seguro ferramentas relatorios listacompras receitas lembretes orccasa manutcasa metascasa docscasa testes pontuacao"], ["#be185d", "socios empresa docs equipe lixeira config aparelhos"]]
      .forEach(function (g) { g[1].split(" ").forEach(function (k) { m[k] = g[0]; }); });
    return m;
  })();
  function desenharAbas(atual) {
    var novos = S.rel.filter(function (r) { return !r.lido; }).length;
    var aPagar = window.AGE_COMPRAS && S.compras ? window.AGE_COMPRAS.naoQuitadas(S).length : 0;
    var aReceber = (window.AGE_FAT ? window.AGE_FAT.aReceber(S).length : 0) + (window.AGE_BOLETOS ? window.AGE_BOLETOS.contar() : 0);
    var semFunc = chamadosSemFuncionario().length;
    var avisosBH = window.AGE_BH && window.AGE_BH.abertos ? window.AGE_BH.abertos() : 0;
    var retornos = window.AGE_PROSP && S.prosp ? window.AGE_PROSP.retornarHoje(S).length : 0;
    $("#abas").innerHTML = abasMenu().map(function (a) {
      return '<a href="#' + a[0] + '" class="' + (a[0] === atual ? "ativa" : "") + '"' + (COR_ABA[a[0]] ? ' style="--c:' + COR_ABA[a[0]] + '"' : "") + ">" + a[1] +
        (a[0] === "servicos" && semFunc ? '<span class="cont" style="background:var(--critico)" title="Chamados abertos sem funcionário">' + semFunc + "</span>" : "") +
        (a[0] === "assinaturas" && window.AGE_ASSIN && window.AGE_ASSIN.contar() ? '<span class="cont" style="background:var(--atencao)" title="Assinaturas vencendo em até 7 dias">' + window.AGE_ASSIN.contar() + "</span>" : "") +
        (a[0] === "relatorios" && novos ? '<span class="cont">' + novos + "</span>" : "") +
        (a[0] === "compras" && aPagar ? '<span class="cont" title="Notas não quitadas">' + aPagar + "</span>" : "") +
        (a[0] === "faturamento" && aReceber ? '<span class="cont" style="background:var(--atencao)" title="Notas de serviço a receber e boletos vencidos ou perto de vencer">' + aReceber + "</span>" : "") +
        (a[0] === "avisosbh" && avisosBH ? '<span class="cont" style="background:var(--atencao)" title="Avisos do BH em aberto (pagamentos a conferir e pedidos de nota)">' + avisosBH + "</span>" : "") +
        (a[0] === "prospeccao" && retornos ? '<span class="cont" style="background:var(--atencao)" title="Empresas para retornar hoje">' + retornos + "</span>" : "") + "</a>";
    }).join("");
    // celular: a barra desliza de lado; a aba aberta fica sempre à vista
    var at = $("#abas a.ativa");
    if (at && at.scrollIntoView && menuFixo()) at.scrollIntoView({ block: "nearest", inline: "nearest" });
    var nome = abasMenu().filter(function (x) { return x[0] === atual; })[0];
    if ($("#menu-atual")) $("#menu-atual").textContent = nome ? nome[1] : "";
    contarMenu();
  }

  var ultimaAba = null, pilhaAbas = [], voltando = false;
  function segurarRolagem(y) { window.AGE_ROLAGEM(y); }   // (comum.js) segura a rolagem no lugar até a tela voltar a ter altura
  function rota() {
    var aba = location.hash.slice(1) || "hoje";
    if (!abasMenu().some(function (a) { return a[0] === aba; })) aba = abasMenu().some(function (a) { return a[0] === "hoje"; }) ? "hoje" : abasMenu()[0][0];   // app só da casa: abre na 1ª aba liberada
    desenharAbas(aba);
    if (window.AGE_LEMBRETES) window.AGE_LEMBRETES.iniciar(P);   // alarmes do app da casa (só roda se a aba estiver liberada)
    var c = $("#conteudo");
    if (!c) return;
    // trocou de aba: começa no topo. Mesma aba (salvou, atualizou sozinho...): a tela fica onde você está.
    var mudouAba = aba !== ultimaAba;
    if (mudouAba && ultimaAba && !voltando) { pilhaAbas.push(ultimaAba); if (pilhaAbas.length > 20) pilhaAbas.shift(); }
    voltando = false; ultimaAba = aba;
    var yAntes = window.pageYOffset || 0;
    if (mudouAba) window.scrollTo(0, 0);
    (/^x-/.test(aba) ? function (c2) { window.AGE_CONF.verAba(c2, P, aba.slice(2)); } : ({ config: function (c2) { window.AGE_CONF.ver(c2, P); }, hoje: verHoje, agenda: function (c2) { window.AGE_AGENDA.ver(c2, P); }, servicos: verServicos, avisosbh: function (c2) { window.AGE_BH.ver(c2, P); }, executados: verExecutados, pontuacao: function (c2) { window.AGE_SCORE.ver(c2, P); }, arqfotos: function (c2) { window.AGE_ARQFOTOS.ver(c2, P); }, prefeitura: function (c2) { window.AGE_PREF.ver(c2, P); }, cadcaixa: function (c2) { window.AGE_PREF.cadastroCaixa(c2, P); }, rotas: verRotas, lojas: verLojas, ponto: verPonto, pagamentos: function (c2) { window.AGE_PAG.ver(c2, P); }, demonstrativos: function (c2) { window.AGE_DEMO.ver(c2, P); }, casa: function (c2) { window.AGE_CASA.ver(c2, P); }, aluguel: function (c2) { window.AGE_ALUGUEL.ver(c2, P); }, comuns: function (c2) { window.AGE_COMUNS.ver(c2, P); }, compras: function (c2) { window.AGE_COMPRAS.ver(c2, P); }, orclojas: function (c2) { window.AGE_ORCLOJA.ver(c2, P); }, faturamento: function (c2) { window.AGE_FAT.ver(c2, P); }, caixaserv: function (c2) { window.AGE_CXS.ver(c2, P); }, reserva: function (c2) { window.AGE_RESERVA.ver(c2, P); }, ficha: function (c2) { window.AGE_FICHA.ver(c2, P); }, impostos: function (c2) { window.AGE_IMP.ver(c2, P); }, prospeccao: function (c2) { window.AGE_PROSP.ver(c2, P); }, veiculos: verVeiculos, coletas: function (c2) { window.AGE_COLETAM.ver(c2, P); }, seguro: function (c2) { window.AGE_SEGURO.ver(c2, P); }, combustivel: function (c2) { window.AGE_COMB.ver(c2, P); }, relatorios: verRelatorios, clientes: function (c2) { window.AGE_CLI.ver(c2, P); }, orcamentos: verOrcamentos, propostas: function (c2) { window.AGE_PROP.ver(c2, P); }, contratos: function (c2) { window.AGE_CONTR.ver(c2, P); }, parceiros: function (c2) { window.AGE_PARC.ver(c2, P); }, empresa: function (c2) { window.AGE_EMPRESA.ver(c2, P); }, docs: function (c2) { window.AGE_DOCS.ver(c2, P); }, adiantamentos: function (c2) { window.AGE_ADIANT.ver(c2, P); }, combinado: function (c2) { window.AGE_COMBINADO.ver(c2, P); }, assinaturas: function (c2) { window.AGE_ASSIN.ver(c2, P); }, aparelhos: function (c2) { window.AGE_APAR.ver(c2, P); }, testes: function (c2) { window.AGE_TESTES.ver(c2, P); }, lixeira: function (c2) { window.AGE_LIXO.ver(c2, P); }, videos: function (c2) { window.AGE_VIDEOS.ver(c2, P); }, socios: function (c2) { window.AGE_SOC.ver(c2, P); }, ferramentas: function (c2) { window.AGE_FERR.ver(c2, P); }, precos: function (c2) { window.AGE_PRECOS.ver(c2, P); }, calculadora: function (c2) { window.AGE_CALC.ver(c2, P); }, custos: function (c2) { window.AGE_CUSTOS.ver(c2, P); }, lavajato: function (c2) { window.AGE_LJ.ver(c2, P); }, equipe: verEquipe, listacompras: function (c2) { window.AGE_LISTA.ver(c2, P); }, receitas: function (c2) { window.AGE_RECEITAS.ver(c2, P); }, lembretes: function (c2) { window.AGE_LEMBRETES.ver(c2, P); }, orccasa: function (c2) { window.AGE_CASAX.orcamento(c2, P); }, manutcasa: function (c2) { window.AGE_CASAX.manutencao(c2, P); }, metascasa: function (c2) { window.AGE_CASAX.metas(c2, P); }, docscasa: function (c2) { window.AGE_CASAX.docs(c2, P); } })[aba])(c);
    if (!mudouAba) segurarRolagem(yAntes);
  }

  // =================================================================
  // HOJE
  // =================================================================
  // Hoje: rota do dia sugerida (1º dia do plano automático das lojas com serviço aberto)
  function cartaoRotaHoje() {
    try {
      var a = planoAutomatico();
      if (!a || !a.plano.dias.length || !a.plano.dias[0].paradas.length) return "";
      var d = a.plano.dias[0], nd = a.plano.dias.length;
      return '<div class="cartao" style="margin-bottom:12px;border-left:4px solid var(--prim,#2563eb)"><div class="linha"><h3 style="margin:0">🧭 Rota sugerida de hoje</h3>' +
        '<span class="mudo peq dir">' + d.paradas.length + " paradas · ≈ " + A.numero(d.kmEstrada, 0) + " km" + (nd > 1 ? " · mais " + (nd - 1) + (nd - 1 === 1 ? " dia" : " dias") + " pela frente" : "") + "</span></div>" +
        '<ol class="peq" style="padding-left:22px;margin:6px 0">' + d.paradas.slice(0, 6).map(function (p) { return "<li>" + esc(nomeLoja(p)) + "</li>"; }).join("") + (d.paradas.length > 6 ? "<li>… e mais " + (d.paradas.length - 6) + "</li>" : "") + "</ol>" +
        '<div class="acoes"><a class="botao prim" href="#rotas">Ver, ajustar e enviar ao funcionário</a></div></div>';
    } catch (e) { return ""; }
  }
  function verHoje(c) {
    c.innerHTML = carregando();
    var ini = A.inicioDia(new Date());
    Promise.all([
      q(sb.from("pontos").select("*").gte("criado_em", ini.toISOString()).order("criado_em")),
      S.semVeic ? Promise.resolve([]) : q(sb.from("km_registros").select("*").gte("criado_em", ini.toISOString()).order("criado_em")).catch(function () { return []; })
    ]).then(function (rr) {
      var pts = rr[0], kms = rr[1];
      kms.forEach(registrarInfoKm);
      var ativosTodos = S.serv.filter(function (s) { return s.status === "aberto" || s.status === "em_andamento"; });
      var ativos = ativosTodos.filter(function (s) { return !ehPrefServ(s); });
      var osPref = S.obras.filter(function (o) { return ehPrefObra(o) && ativosTodos.some(function (s) { return s.obra_id === o.id; }); }).length;
      var abE = ativos.filter(function (s) { return s.categoria === "eletrica"; }).length;
      var abP = ativos.filter(function (s) { return s.categoria === "pintura"; }).length;
      var novos = S.rel.filter(function (r) { return !r.lido; }).length;
      var aguard = S.orc.filter(function (o) { return o.status === "enviado"; });
      var visitasOrc = S.serv.filter(function (s) { return s.status === "aguardando"; }).length;
      var probl = S.obras.filter(function (o) { return problemaPortal(o.portal); }), reprov = probl.length, pend = pendencias();
      var h = '<div id="fer-aviso"></div><div id="cp-aviso"></div><div id="oc-aviso"></div><div id="cm-aviso"></div><div id="sg-aviso"></div><div id="as-aviso"></div><div id="mv-aviso"></div><div id="col-aviso"></div><div id="bh-aviso"></div><div id="bl-aviso"></div><div id="pf-aviso"></div>' + (probl.length ? '<div class="aviso erro" style="margin-bottom:12px">' + probl.map(function (o) {
          var pr = o.portal.reprovado || o.portal.reclamacao, sv = S.serv.filter(function (x) { return x.obra_id === o.id; })[0];
          return '<div style="margin:2px 0' + (sv ? ';cursor:pointer" data-h-prob="' + sv.id + '" role="button" tabindex="0"' : '"') + '>🚨 <b>' + esc(o.cliente) + "</b> · chamado " + esc(o.chamado || "") + " · " +
            (o.portal.reprovado ? "REPROVADO" : "RECLAMAÇÃO") + " em " + esc(pr.data || "") + ": “" + esc(String(pr.motivo || pr.txt || "").slice(0, 160)) + "”</div>";
        }).join("") + "</div>" : "") +
        htmlAtualizacao() + htmlSemFuncionario() +
        (pend.length ? '<div class="cartao" style="margin-bottom:12px;border-left:4px solid var(--atencao)"><h3 style="margin:0 0 6px">📌 Pendências dos chamados (' + pend.length + ")</h3>" + pend.map(function (x) {
          return '<div class="peq" style="margin:4px 0;cursor:pointer" data-h-prob="' + x.serv.id + '" role="button" tabindex="0"><span class="selo ' + x.cor + '">' + esc(x.txt) + "</span> <b>" + esc(x.obra.cliente) + "</b> · chamado " + esc(x.obra.chamado) + "</div>";
        }).join("") + '<div class="mudo peq" style="margin-top:6px">Some sozinha quando você atualiza o chamado (colando os Detalhes) ou muda o serviço no app.</div></div>' : "") +
        htmlRevisao(semConferir()) +
        (window.AGE_COMPRAS && S.compras ? window.AGE_COMPRAS.htmlAlerta(S) : "") +
        '<div class="grade">' +
        '<div class="ladrilho"><div class="r">⚡ Elétrica</div><div class="v">' + abE + '</div><div class="d">serviços ativos</div></div>' +
        '<div class="ladrilho"><div class="r">🖌️ Pintura</div><div class="v">' + abP + '</div><div class="d">serviços ativos</div></div>' +
        (S.pref.length || osPref ? '<a class="ladrilho" href="#prefeitura" style="text-decoration:none;color:inherit"><div class="r">🏛️ Prefeitura</div><div class="v">' + osPref + '</div><div class="d">OS em aberto</div></a>' : "") +
        '<div class="ladrilho"><div class="r">Relatórios</div><div class="v">' + novos + '</div><div class="d">novos para ler</div></div>' +
        '<div class="ladrilho"><div class="r">Orçamentos</div><div class="v">' + aguard.length + '</div><div class="d">' +
        A.dinheiro(aguard.reduce(function (t, o) { return t + Number(o.total); }, 0)) + " aguardando cliente</div></div>" +
        (reprov ? '<a class="ladrilho" href="#servicos" id="h-reprov" style="text-decoration:none;color:inherit;border:2px solid var(--critico)"><div class="r">🚨 Reprovados / reclamações</div><div class="v">' + reprov + '</div><div class="d">voltar e refazer</div></a>' : "") +
        tilesChamados() +
        (visitasOrc ? '<a class="ladrilho" href="#servicos" id="h-visitas-orc" style="text-decoration:none;color:inherit"><div class="r">🧾 Visitas de orçamento</div><div class="v">' + visitasOrc + '</div><div class="d">aguardando aprovação</div></a>' : "") + "</div>";
      var daEquipe = S.serv.filter(function (s) { return s.criado_pelo_funcionario && new Date(s.criado_em) >= ini; });
      if (daEquipe.length) h += '<div class="aviso">🆕 A equipe cadastrou ' + (daEquipe.length === 1 ? "1 serviço" : daEquipe.length + " serviços") +
        ' hoje: ' + daEquipe.slice(0, 5).map(function (s) { var o = porId(S.obras, s.obra_id); return esc((o ? o.cliente : "") + " (" + nomeFunc(s.funcionario_id) + ")"); }).join(", ") +
        '. Veja em <a href="#servicos">Serviços</a>.</div>';
      if (window.AGE_PREF) h += window.AGE_PREF.avisosHoje(S);
      if (window.AGE_PROSP && S.prosp) h += window.AGE_PROSP.avisoHoje(S);
      h += cartaoRotaHoje();
      h += '<div class="cab-secao"><h2>Equipe hoje</h2><span class="mudo peq">' + A.data(new Date()) + "</span></div>";
      var equipe = S.func.filter(function (f) { return f.ativo || pts.some(function (p) { return p.funcionario_id === f.id; }) || kms.some(function (k) { return k.funcionario_id === f.id; }); });
      if (!equipe.length) h += '<div class="cartao vazio">Cadastre sua equipe na aba <a href="#equipe">Equipe</a>.</div>';
      equipe.forEach(function (f) {
        var meus = pts.filter(function (p) { return p.funcionario_id === f.id; });
        var hr = calcHoras(meus, Date.now()), ult = meus[meus.length - 1];
        var chegada = meus.filter(function (p) { return p.tipo === "chegada"; })[0];
        var est = !meus.length ? '<span class="selo atencao">não registrou chegada</span>' :
          ult.tipo === "saida" ? '<span class="selo">saiu às ' + A.hora(ult.criado_em) + "</span>" : '<span class="selo bom">trabalhando</span>';
        var s = ult && ult.servico_id ? porId(S.serv, ult.servico_id) : null, o = s ? porId(S.obras, s.obra_id) : null;
        meus.forEach(registrarInfoPonto);
        h += '<div class="cartao"><div class="linha"><h3>' + esc(f.nome) + "</h3>" + est +
          (meus.some(function (p) { return p.lat === null; }) ? '<span class="selo critico">sem GPS</span>' : "") +
          (pontosRepetidos(meus).length ? '<span class="selo atencao" title="Remova em Ponto → 🧹 Remover repetidas">⚠️ ' + pontosRepetidos(meus).length + ' chegada(s) repetida(s)</span>' : "") +
          '<span class="dir forte">' + (meus.length ? A.duracao(hr.total) + (hr.emAberto ? " até agora" : "") : "") + "</span></div>" +
          (chegada ? '<div class="peq mudo">Chegada ' + A.hora(chegada.criado_em) + (o ? " · último local: " + esc(o.cliente) : "") + "</div>" : "") +
          usosKm(kms.filter(function (k) { return k.funcionario_id === f.id; })).reverse().map(linhaUsoHoje).join("") +
          (meus.length || kms.some(function (k) { return k.funcionario_id === f.id; }) ? '<div class="fotos">' + meus.map(function (p) { return htmlFoto(p.foto, (pontosRepetidos(meus).indexOf(p) >= 0 ? "⚠ repetida " : "") + A.TIPO_PONTO[p.tipo] + " " + A.hora(p.criado_em)); }).join("") +
            kms.filter(function (k) { return k.funcionario_id === f.id; }).map(function (k) { return htmlFoto(k.foto, "🚗 KM " + A.hora(k.criado_em)); }).join("") + "</div>" : "") +
          "</div>";
      });
      c.innerHTML = h;
      if (window.AGE_FER) window.AGE_FER.preencher($("#fer-aviso", c), P);
      avisoCanceladosPortal($("#cp-aviso", c));
      if (window.AGE_OCVEIC) window.AGE_OCVEIC.aviso($("#oc-aviso", c), P);
      if (window.AGE_COLETAM) window.AGE_COLETAM.aviso($("#cm-aviso", c), P);
      if (window.AGE_SEGURO) window.AGE_SEGURO.aviso($("#sg-aviso", c), P);
      if (window.AGE_ASSIN) window.AGE_ASSIN.aviso($("#as-aviso", c), P);
      if (window.AGE_MANVEIC) window.AGE_MANVEIC.aviso($("#mv-aviso", c), P);
      if (window.AGE_COLETA) window.AGE_COLETA.aviso($("#col-aviso", c), P);
      if (window.AGE_BH) window.AGE_BH.aviso($("#bh-aviso", c), P);
      if (window.AGE_BOLETOS) window.AGE_BOLETOS.aviso($("#bl-aviso", c), P);
      if (window.AGE_PASTA) window.AGE_PASTA.auto(P, $("#pf-aviso", c));
      ligarContagemChamados(c);
      if ($("#h-semfunc", c)) $("#h-semfunc", c).onclick = function () { filtroServ.st = "ativos"; filtroServ.func = "-"; filtroServ.cat = ""; filtroServ.busca = ""; filtroServ.coord = ""; };
      if ($("#h-visitas-orc")) $("#h-visitas-orc").onclick = function () { filtroServ.st = "aguardando"; };
      if ($("#h-reprov")) $("#h-reprov").onclick = function () { filtroServ.st = "reprovados"; };
      $$("[data-h-prob]", c).forEach(function (d) { d.onclick = function () { abrirServico(d.dataset.hProb); }; });
      if ($("#h-atual-ir", c)) $("#h-atual-ir", c).onclick = function () { location.hash = "#servicos"; rota(); };
      if ($("#h-atual-ok", c)) $("#h-atual-ok", c).onclick = function () { marcarAtualizacao(); rota(); };
      if (window.AGE_COMPRAS) window.AGE_COMPRAS.ligarAlerta(c, P, rota);
      $$("[data-pr-hoje]", c).forEach(function (a) { a.onclick = function () { window.AGE_PROSP.irRetornar(); }; });
      hidratarFotos(c);
    }).catch(function (e) { c.innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; });
  }

  // =================================================================
  // SERVIÇOS (obra/cliente com partes de elétrica e pintura)
  // =================================================================
  function opcoesFunc(cat, atual) {
    var h = '<option value="">— definir depois —</option>';
    S.func.filter(function (f) { return (f.ativo && (!cat || f.area === cat || f.area === "ambos")) || f.id === atual; }).forEach(function (f) {
      h += '<option value="' + f.id + '"' + (f.id === atual ? " selected" : "") + ">" + esc(f.nome) + (f.ativo ? "" : " (desativado)") + "</option>";
    });
    return h;
  }

  // ---------- 👷 equipe no serviço (servicos/equipe-servico.sql): ajudante (só chegada e saída) e profissional extra (app completo) ----------
  function ehAjudante(f) { var x = funcaoDe(f); return !!(x && /^ajud/.test(x.f || "")); }
  function blocoEquipe(el, sv) {
    var caixa = $("#es-equipe", el); if (!caixa) return;
    function desenhar(lista) {
      var titular = porId(S.func, sv.funcionario_id);
      var ja = {}; lista.forEach(function (m) { ja[m.funcionario_id] = 1; });
      var cand = S.func.filter(function (f) { return f.ativo && f.id !== sv.funcionario_id && !ja[f.id]; });
      var ajs = cand.filter(ehAjudante), pros = cand.filter(function (f) { return !ehAjudante(f); });
      function opc(l) { return l.map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + "</option>"; }).join(""); }
      caixa.innerHTML = '<label>👷 Equipe neste serviço</label>' +
        '<div class="peq mudo" style="margin-bottom:4px">Quem está com o veículo é o “Funcionário” acima (' + (titular ? esc(titular.nome) : "defina primeiro") + '). O <b>ajudante</b> só registra chegada e saída no app dele (sem fotos nem relatório). Outro <b>profissional</b> tem o app completo.</div>' +
        (lista.length ? lista.map(function (m) {
          var f = porId(S.func, m.funcionario_id);
          return '<div class="linha" style="padding:3px 0"><span>' + (m.papel === "ajudante" ? "👷 Ajudante" : "🔧 Profissional") + ": <b>" + esc(f ? f.nome : "?") + '</b></span><button class="peq perigo dir" data-eq-tirar="' + m.id + '">Tirar</button></div>';
        }).join("") : '<div class="peq mudo">Sem equipe: o serviço é só do funcionário acima.</div>') +
        (sv.funcionario_id ? '<div class="duas" style="margin-top:6px"><div><select id="eq-aj"><option value="">➕ Incluir ajudante…</option>' + opc(ajs) + '</select>' + (ajs.length ? "" : '<div class="peq mudo">Nenhum ajudante livre: cadastre a função “Ajudante…” em Equipe.</div>') + '</div>' +
        '<div><select id="eq-pr"><option value="">➕ Incluir outro profissional…</option>' + opc(pros) + "</select></div></div>" : "");
      function incluir(id, papel) {
        if (!id) return;
        q(sb.from("servico_equipe").insert({ servico_id: sv.id, funcionario_id: id, papel: papel }).select().single()).then(function (n) {
          lista.push(n); var f = porId(S.func, id);
          if (P.auditarFunc) P.auditarFunc([{ id: id, nome: f ? f.nome : "", campo: "equipe", antes: "", depois: (papel === "ajudante" ? "ajudante" : "profissional") + " no serviço " + (sv.descricao || "").slice(0, 60) }]);
          A.avisar("✅ " + (f ? f.nome : "Pessoa") + " incluído na equipe. Ele(a) vê o serviço no app dele.", "ok"); desenhar(lista);
        }).catch(function (e) { A.avisar(/servico_equipe|schema cache|does not exist/i.test(A.msgErro(e)) ? "Rode o servicos/equipe-servico.sql no Supabase para usar a equipe." : A.msgErro(e), "erro"); });
      }
      var a = $("#eq-aj", caixa), b = $("#eq-pr", caixa);
      if (a) a.onchange = function () { incluir(a.value, "ajudante"); };
      if (b) b.onchange = function () { incluir(b.value, "profissional"); };
      $$("[data-eq-tirar]", caixa).forEach(function (bt) {
        bt.onclick = function () {
          q(sb.from("servico_equipe").delete().eq("id", bt.dataset.eqTirar)).then(function () {
            var i = lista.findIndex(function (m) { return m.id === bt.dataset.eqTirar; }); var m = lista[i]; if (i >= 0) lista.splice(i, 1);
            var f = m && porId(S.func, m.funcionario_id);
            if (m && P.auditarFunc) P.auditarFunc([{ id: m.funcionario_id, nome: f ? f.nome : "", campo: "equipe", antes: (m.papel === "ajudante" ? "ajudante" : "profissional") + " no serviço " + (sv.descricao || "").slice(0, 60), depois: "tirado" }]);
            desenhar(lista);
          }).catch(function (e) { A.avisar(A.msgErro(e), "erro"); });
        };
      });
    }
    caixa.innerHTML = carregando();
    (S.funcao ? Promise.resolve() : carregarFuncoes()).then(function () { return q(sb.from("servico_equipe").select("*").eq("servico_id", sv.id)); }).then(desenhar).catch(function (e) {
      caixa.innerHTML = /servico_equipe|schema cache|does not exist/i.test(A.msgErro(e)) ? '<div class="aviso">👷 Para montar equipe (ajudante), rode o <b>servicos/equipe-servico.sql</b> no Supabase.</div>' : '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>";
    });
  }

  // ---------- etapa do serviço: 📐 orçamento (visita para orçar, fotos do local) ou 🔧 serviço (executar; fecha só com foto do serviço feito) ----------
  var ETAPAS = { orcamento: "📐 Orçamento", servico: "🔧 Serviço" };
  var RE_ORC = /fazer\s+or[cç]amento|\(\s*fazer\s+or|\bor[cç]ar\b|levantamento|visita\s+(t[eé]cnica|para\s+or)/i;
  function etapaPelaDescricao(t) { return RE_ORC.test(t || "") ? "orcamento" : "servico"; }
  function etapaDe(s) { return s.etapa || (s.status === "aguardando" ? "orcamento" : etapaPelaDescricao(s.descricao)); }
  function seloEtapa(s) {
    var e = etapaDe(s);
    return '<span class="selo ' + (e === "orcamento" ? "atencao" : "bom") + '" title="' + (e === "orcamento" ? "Visita para orçamento: fotos do local e medidas" : "Executar o serviço: fecha só com foto do serviço feito") + '">' + ETAPAS[e] + "</span>";
  }
  // orçamento aprovado: volta para aberto como serviço a executar (mesmo funcionário, se tiver)
  // 🔎 busca em Serviços BH: cada palavra precisa bater. Número: nº do chamado (3+ dígitos: trecho; 1–2 dígitos: exato), nº da loja (0320 = 320),
  // OS/protocolo; texto: cliente, endereço, telefone (sem acento/maiúscula).
  function bateBuscaServ(o, termo) {
    var l = o.loja_id ? porId(S.lojas, o.loja_id) : null, p = o.portal || {};
    var nl = l ? parseInt(String(l.codigo || "").replace(/\D/g, ""), 10) : NaN;
    var ml = String(o.cliente || "").match(/(?:loja|l|posto|p)\s*0*(\d{1,5})\b/i);
    var lojas = [];
    if (!isNaN(nl)) lojas.push(String(nl));
    if (ml) lojas.push(String(parseInt(ml[1], 10)));
    var numeros = [String(o.chamado || ""), String(p.os || ""), String(o.protocolo || "")].filter(Boolean);
    (p.req || []).forEach(function (x) { if (x && x.n) numeros.push(String(x.n)); });
    var txt = semAcento((o.cliente || "") + " " + (o.endereco || "") + " " + (o.telefone || ""));
    return semAcento(termo).split(/\s+/).filter(Boolean).every(function (t) {
      if (/^\d+$/.test(t)) {
        var sem0 = t.replace(/^0+/, "") || "0";
        if (lojas.indexOf(sem0) >= 0) return true;
        return numeros.some(function (n) { return t.length >= 3 ? n.indexOf(t) >= 0 : n === t; }) || (t.length >= 3 && txt.indexOf(t) >= 0);
      }
      return txt.indexOf(t) >= 0;
    });
  }
  function aprovarOrcamento(sid) {
    var dados = { status: "aberto", concluido_em: null };
    if (!S.semEtapa) dados.etapa = "servico";
    return q(sb.from("servicos").update(dados).eq("id", sid).select().single()).then(function (n) { trocar(S.serv, n); A.avisar("✅ Orçamento aprovado: agora é serviço a executar" + (n.funcionario_id ? " (" + nomeFunc(n.funcionario_id) + ")" : " — escolha o funcionário"), "ok"); return n; });
  }
  // 📋 quantos chamados do BH (serviços com nº de chamado) estão abertos e quantos já foram concluídos
  function contagemChamados() {
    var r = { aberto: 0, andamento: 0, aguardando: 0, concluido: 0, cancelado: 0 };
    S.serv.forEach(function (x) {
      var o = porId(S.obras, x.obra_id); if (!o || !o.chamado) return;
      if (x.status === "aberto") r.aberto++; else if (x.status === "em_andamento") r.andamento++; else if (x.status === "aguardando") r.aguardando++;
      else if (x.status === "concluido") r.concluido++; else if (x.status === "cancelado") r.cancelado++;
    });
    r.abertos = r.aberto + r.andamento + r.aguardando;
    return r;
  }
  // 👷 chamados do BH abertos que ainda não têm funcionário: alerta na tela Hoje; tocar leva a Serviços já filtrado em "Sem funcionário"
  function chamadosSemFuncionario() {
    var vistos = {}, lista = [];
    S.serv.forEach(function (x) {
      if (x.funcionario_id || (x.status !== "aberto" && x.status !== "em_andamento")) return;
      var o = porId(S.obras, x.obra_id); if (!o || !o.chamado || ehPrefObra(o) || vistos[o.chamado]) return;
      vistos[o.chamado] = 1;
      var p = o.portal || {};
      lista.push({ obra: o, serv: x, aprovado: /aprov/i.test(p.osSit || "") && !problemaPortal(p), valor: Number(p.valor) || 0 });
    });
    return lista.sort(function (a, b) { return (b.aprovado ? 1 : 0) - (a.aprovado ? 1 : 0) || dataObra(a.obra) - dataObra(b.obra); });
  }
  function htmlSemFuncionario() {
    var l = chamadosSemFuncionario(); if (!l.length) return "";
    var ap = l.filter(function (x) { return x.aprovado; });
    return '<a href="#servicos" id="h-semfunc" class="cartao" style="display:block;margin-bottom:12px;border-left:4px solid var(--critico);text-decoration:none;color:inherit">' +
      '<h3 style="margin:0 0 4px">👷 ' + l.length + " chamado" + (l.length > 1 ? "s" : "") + " sem funcionário</h3>" +
      '<div class="peq"><b>Chamados:</b> ' + l.slice(0, 14).map(function (x) { return esc(x.obra.chamado); }).join(", ") + (l.length > 14 ? " e mais " + (l.length - 14) : "") + "</div>" +
      (ap.length ? '<div class="peq" style="margin-top:4px"><span class="selo critico">já aprovados: precisam de funcionário para executar</span> ' + ap.map(function (x) { return "<b>" + esc(x.obra.chamado) + "</b>" + (x.valor ? " (" + esc(A.dinheiro(x.valor)) + ")" : ""); }).join(", ") + "</div>" : "") +
      '<div class="peq mudo" style="margin-top:4px">Toque para abrir a lista e escolher o funcionário de cada um.</div></a>';
  }
  function tilesChamados() {
    var n = contagemChamados();
    return '<a class="ladrilho" href="#servicos" data-cc="ativos" style="text-decoration:none;color:inherit;border-left:4px solid var(--atencao)"><div class="r">📋 Chamados abertos</div><div class="v">' + n.abertos + '</div><div class="d">' +
      n.aberto + " novos · " + n.andamento + " em andamento" + (n.aguardando ? " · " + n.aguardando + " aguardando aprovação" : "") + '</div></a>' +
      '<a class="ladrilho" href="#servicos" data-cc="concluido" style="text-decoration:none;color:inherit;border-left:4px solid var(--bom)"><div class="r">✅ Chamados concluídos</div><div class="v">' + n.concluido + '</div><div class="d">' + (n.cancelado ? n.cancelado + " cancelados (não contam)" : "no histórico") + "</div></a>";
  }
  function htmlContagemChamados() { return '<div class="grade" style="margin:0 0 12px">' + tilesChamados() + "</div>"; }
  function ligarContagemChamados(c) { $$("[data-cc]", c).forEach(function (a) { a.onclick = function () { filtroServ.st = a.dataset.cc; }; }); }
  function verServicos(c) {
    var F = filtroServ;
    var h = '<div class="cab-secao"><h2>Serviços BH</h2><span><button class="prim" id="b-entrada">📥 Entrada de arquivos</button> <button id="b-contador">📤 Contador</button> <button id="b-chamado">📋 Chamados BH' + (lerCaixa().length ? " (" + lerCaixa().length + " na caixa)" : "") + '</button> <button id="b-feriados">📅 Feriados</button> <button class="prim" id="b-novo-serv">+ Novo serviço</button></span></div><div id="fer-aviso"></div>' +
      htmlContagemChamados() +
      '<div class="busca-lupa" style="display:flex;align-items:center;gap:8px;margin:0 0 10px;padding:8px 12px;border:2px solid var(--prim,#1d4ed8);border-radius:12px;background:var(--cartao,#fff)"><span style="font-size:1.4em" aria-hidden="true">🔎</span>' +
      '<input id="fs-busca" type="search" inputmode="search" autocomplete="off" style="flex:1;border:0;outline:0;background:transparent;font-size:1.05em;min-width:0" aria-label="Buscar por número do chamado ou da loja" placeholder="Nº do chamado ou da loja (ex.: 63668 ou 710) · nome · endereço"></div>' +
      '<div class="filtros"><select id="fs-cat" aria-label="Categoria"><option value="">Elétrica e pintura</option><option value="eletrica">⚡ Só elétrica</option><option value="pintura">🖌️ Só pintura</option></select>' +
      '<select id="fs-st" aria-label="Situação"><option value="ativos">Abertos, em andamento e orçamentos</option><option value="aberto">Abertos</option><option value="em_andamento">Em andamento</option>' +
      '<option value="aguardando">🧾 Orçamento feito (aguardando aprovação)</option><option value="reprovados">🚨 Reprovados / reclamações da loja</option>' +
      '<option value="concluido">Concluídos</option><option value="cancelado">Cancelados</option><option value="equipe">Criados pela equipe</option><option value="todos">Todos</option></select>' +
      '<select id="fs-func" aria-label="Funcionário"><option value="">Todos os funcionários</option><option value="-">Sem funcionário</option>' +
      S.func.map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + "</option>"; }).join("") + "</select>" +
      '<select id="fs-coord" aria-label="Coordenador do BH"><option value="">Coordenador (orçamentos feitos)</option></select>' +
      '<select id="fs-ordem" aria-label="Ordem"><option value="recentes">📅 Mais recentes primeiro</option><option value="antigos">📅 Mais antigos primeiro</option><option value="loja">🏪 Por nº da loja</option></select>' +
      '</div>' +
      (S.pref.length ? '<p class="mudo peq" style="margin:-4px 0 10px">Aqui ficam os clientes particulares e as lojas. As OS da prefeitura ficam na aba <a href="#prefeitura">🏛️ Prefeitura</a>.</p>' : "") +
      '<div id="barra-coord" style="margin:0 0 10px"></div><div id="lista-serv"></div>';
    c.innerHTML = h;
    ligarContagemChamados(c);
    $("#fs-cat").value = F.cat; $("#fs-st").value = F.st; $("#fs-func").value = F.func; $("#fs-busca").value = F.busca; $("#fs-ordem").value = F.ordem || "recentes";
    (function () {   // coordenadores lidos nos chamados (com a quantidade de chamados de cada um)
      var cont = {}, nomes = {}, sem = 0;
      S.obras.forEach(function (o) { if (!o.chamado || ehPrefObra(o) || !S.serv.some(function (x) { return x.obra_id === o.id && x.status === "aguardando"; })) return; var cd = coordenadorObra(o); if (!cd) { sem++; return; } cont[cd.chave] = (cont[cd.chave] || 0) + 1; nomes[cd.chave] = nomes[cd.chave] || cd.nome; });
      $("#fs-coord").innerHTML = '<option value="">Coordenador (orçamentos feitos)</option>' + Object.keys(cont).sort().map(function (k) { return '<option value="' + esc(k) + '">👤 ' + esc(nomes[k]) + " (" + cont[k] + ")</option>"; }).join("") +
        (sem ? '<option value="-">Orçados sem coordenador lido (' + sem + ")</option>" : "");
      $("#fs-coord").value = F.coord || "";
      if ($("#fs-coord").value !== (F.coord || "")) F.coord = "";
    })();
    ["#fs-cat", "#fs-st", "#fs-func", "#fs-ordem", "#fs-coord"].forEach(function (s) {
      $(s).onchange = function () {
        // escolher um coordenador mostra os chamados em que a AGE já fez o orçamento (muda a situação se estava em "abertos")
        if (s === "#fs-coord" && $("#fs-coord").value && $("#fs-st").value === "ativos") $("#fs-st").value = "aguardando";
        lerFiltro(); listar();
      };
    });
    $("#fs-busca").oninput = function () { lerFiltro(); listar(); };
    $("#b-novo-serv").onclick = function () { novoServico(null); };
    $("#b-chamado").onclick = function () { importarChamado(); };
    $("#b-contador").onclick = function () { if (window.AGE_CONTADOR) window.AGE_CONTADOR.abrir(P); else A.avisar("Atualize o app (feche e abra).", "erro"); };
    $("#b-entrada").onclick = function () { if (window.AGE_ENTRADA) window.AGE_ENTRADA.abrir(P); else A.avisar("Atualize o app (feche e abra).", "erro"); };
    $("#b-feriados").onclick = function () { if (window.AGE_FER) window.AGE_FER.ver(P); };
    if (window.AGE_FER) window.AGE_FER.preencher($("#fer-aviso"), P, function () { if ($("#lista-serv")) listar(); });
    function lerFiltro() { F.ordem = $("#fs-ordem").value; F.cat = $("#fs-cat").value; F.st = $("#fs-st").value; F.func = $("#fs-func").value; F.coord = $("#fs-coord").value; F.busca = $("#fs-busca").value.trim(); }

    function passa(s) {
      if (F.cat && s.categoria !== F.cat) return false;
      if (F.st === "ativos" && !(s.status === "aberto" || s.status === "em_andamento" || s.status === "aguardando")) return false;
      if (F.st === "equipe" && !s.criado_pelo_funcionario) return false;
      if (F.st === "reprovados") { var ob = porId(S.obras, s.obra_id); if (!(ob && problemaPortal(ob.portal))) return false; }
      if (F.st !== "ativos" && F.st !== "todos" && F.st !== "equipe" && F.st !== "reprovados" && s.status !== F.st) return false;
      if (F.func === "-" && s.funcionario_id) return false;
      if (F.func && F.func !== "-" && s.funcionario_id !== F.func) return false;
      return true;
    }
    function listar() {
      var obras = S.obras.filter(function (o) {
        if (ehPrefObra(o)) return false;
        if (F.coord) { var cdo = coordenadorObra(o); if (F.coord === "-" ? (cdo || !o.chamado) : (!cdo || cdo.chave !== F.coord)) return false; }
        if (F.busca && !bateBuscaServ(o, F.busca)) return false;
        var partes = S.serv.filter(function (s) { return s.obra_id === o.id; });
        if (!partes.length) return F.st === "todos" && !F.cat && !F.func;
        return partes.some(passa);
      });
      obras.sort(function (a, b) {
        if (F.ordem === "loja") {
          var la = a.loja_id ? porId(S.lojas, a.loja_id) : null, lb = b.loja_id ? porId(S.lojas, b.loja_id) : null;
          var na = la ? parseInt(la.codigo, 10) : NaN, nb = lb ? parseInt(lb.codigo, 10) : NaN;
          if (isNaN(na) !== isNaN(nb)) return isNaN(na) ? 1 : -1;
          if (na !== nb && !isNaN(na)) return na - nb;
        }
        var d = dataObra(b) - dataObra(a);
        return F.ordem === "antigos" ? -d : d;
      });
      // chamados diferentes da mesma loja ficam juntos (o grupo fica na posição do mais recente/antigo)
      var grupos = {}, ordemG = [];
      obras.forEach(function (o) {
        var k = o.loja_id ? "l:" + o.loja_id : "c:" + String(o.cliente || "").trim().toLowerCase();
        if (!grupos[k]) { grupos[k] = []; ordemG.push(k); }
        grupos[k].push(o);
      });
      var l = $("#lista-serv");
      var bc = $("#barra-coord");
      if (bc) {
        var nomeSel = F.coord && F.coord !== "-" && obras.length ? (coordenadorObra(obras[0]) || {}).nome : "";
        bc.innerHTML = nomeSel ? '<button class="prim" id="b-msg-coord">📋 Mensagem para ' + esc(nomeSel.split(" ")[0]) + " com estes " + obras.length + " chamado(s)</button>" : "";
        if (nomeSel) $("#b-msg-coord").onclick = function () { mensagemCoordenador(obras.slice().sort(function (a, b) { return dataObra(a) - dataObra(b); }), nomeSel); };
      }
      if (!obras.length) {
        var dica = F.busca && F.st !== "todos" ? ' <button class="peq" id="fs-todos">🔎 Procurar em todos (inclusive concluídos e cancelados)</button>' : "";
        l.innerHTML = '<div class="cartao vazio">Nenhum serviço com este filtro.' + dica + "</div>";
        if ($("#fs-todos", l)) $("#fs-todos", l).onclick = function () { F.st = "todos"; F.cat = ""; F.func = ""; $("#fs-st").value = "todos"; $("#fs-cat").value = ""; $("#fs-func").value = ""; listar(); };
        return;
      }
      l.innerHTML = ordemG.map(function (k) {
        var g = grupos[k];
        return (g.length > 1 ? '<div class="peq mudo" style="margin:12px 0 4px;font-weight:600">🏪 ' + esc(g[0].cliente) + " · " + g.length + " nesta loja</div>" : "") +
          g.map(cartaoObra).join("");
      }).join("");
      function cartaoObra(o) {
        var partes = S.serv.filter(function (s) { return s.obra_id === o.id && passa(s); });
        return '<div class="cartao"><div class="linha"><h3>' + esc(o.cliente) + "</h3>" + seloOS(o) + seloChamado(o) + (coordenadorObra(o) ? '<span class="selo" title="Coordenador do BH">👤 ' + esc(coordenadorObra(o).nome) + "</span>" : "") +
          '<span class="dir">' + (coordenadorObra(o) ? '<button class="peq" data-msg-coord="' + o.id + '" title="Mensagem para o coordenador">📋 Coordenador</button> ' : "") + '<button class="peq" data-parte="' + o.id + '">+ Parte</button> <button class="peq" data-orc-obra="' + o.id + '">💲 Orçamento</button> ' +
          '<button class="peq" data-obra="' + o.id + '">Editar</button></span></div>' +
          (o.endereco ? '<div class="peq"><a href="' + A.linkEndereco(o.endereco) + '" target="_blank" rel="noopener">📍 ' + esc(o.endereco) + "</a></div>" : "") +
          seloFeriado(o) +
          (o.telefone || o.email ? '<div class="peq mudo">' + (o.telefone ? "📞 " + esc(o.telefone) + " " : "") + (o.email ? "✉ " + esc(o.email) : "") + "</div>" : "") +
          partes.map(function (s) {
            return '<div class="parte ' + s.categoria + '" data-serv="' + s.id + '" role="button" tabindex="0"><div class="linha">' + A.seloCategoria(s.categoria) + A.seloStatus(s.status) + seloNum(s) + seloUrgente(s) + (o.prefeitura_id ? "" : seloEtapa(s)) + seloVolta(s) + seloSemMaterial(s) + seloOSValor(s) + seloRetorno(s) + (window.AGE_COLETA ? window.AGE_COLETA.selo(s) : "") +
              (s.status === "aguardando" ? '<button class="peq bom" data-aprovar="' + s.id + '" title="O cliente aprovou o orçamento">✅ Aprovado → executar</button>' : "") +
              (s.criado_pelo_funcionario ? '<span class="selo atencao">criado pela equipe</span>' : "") +
              '<span class="peq">' + (s.funcionario_id ? "👷 " + esc(nomeFunc(s.funcionario_id)) : '<span class="selo critico">sem funcionário</span>') + "</span>" +
              (!s.funcionario_id && (s.status === "aberto" || s.status === "em_andamento") ? escolherFuncionario(o, s) : "") +
              (s.pede_assinatura ? '<span class="selo">✍️ pede assinatura</span>' : "") +
              (s.data_prevista ? '<span class="dir peq mudo">📅 ' + A.dataSimples(s.data_prevista) + "</span>" : "") + "</div>" +
              (s.descricao ? '<div class="peq" style="margin-top:4px;white-space:pre-wrap">' + esc(s.descricao.length > 220 ? s.descricao.slice(0, 220) + "…" : s.descricao) + "</div>" : "") +
              "</div>";
          }).join("") + "</div>";
      }
      $$("[data-serv]", l).forEach(function (d) {
        d.onclick = function () { abrirServico(d.dataset.serv); };
        d.onkeydown = function (ev) { if (ev.key === "Enter") abrirServico(d.dataset.serv); };
      });
      $$("[data-escolher]", l).forEach(function (sel) {
        sel.onclick = function (ev) { ev.stopPropagation(); };
        sel.onchange = function (ev) { ev.stopPropagation(); if (sel.value) atribuirFuncionario(sel.dataset.escolher, sel.value, listar); };
      });
      $$("[data-aprovar]", l).forEach(function (b) {
        b.onclick = function (ev) { ev.stopPropagation(); A.ocupado(b, true, "..."); aprovarOrcamento(b.dataset.aprovar).then(function () { listar(); }).catch(function (e) { A.ocupado(b, false); falhou(e); }); };
      });
      $$("[data-msg-coord]", l).forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); var o = porId(S.obras, b.dataset.msgCoord); if (o) mensagemCoordenador([o], coordenadorObra(o).nome); }; });
      $$("[data-parte]", l).forEach(function (b) { b.onclick = function () { novoServico(b.dataset.parte); }; });
      $$("[data-obra]", l).forEach(function (b) { b.onclick = function () { editarObra(b.dataset.obra); }; });
      $$("[data-orc-obra]", l).forEach(function (b) { b.onclick = function () { orcamentoDaObra(b.dataset.orcObra); }; });
    }
    listar();
  }

  // data de abertura do chamado (ou, se não houver, quando o serviço entrou no app)
  function aberturaChamado(o) {
    if (o.chamado_aberto) return new Date(o.chamado_aberto + "T12:00:00");
    var srv = S.serv.filter(function (x) { return x.obra_id === o.id; });
    for (var i = 0; i < srv.length; i++) {
      var m = String(srv[i].descricao || "").match(/aberto em (\d{2})\/(\d{2})\/(\d{4})/);
      if (m) return new Date(m[3] + "-" + m[2] + "-" + m[1] + "T12:00:00");
    }
    return null;
  }
  function dataObra(o) {
    var a = o.chamado ? aberturaChamado(o) : null;
    if (a) return a.getTime();
    var t = new Date(o.criado_em || 0).getTime();
    S.serv.forEach(function (x) { if (x.obra_id === o.id) t = Math.max(t, new Date(x.criado_em || 0).getTime()); });
    return t;
  }
  // coordenador do BH que cuida do chamado: vem da tela Detalhes do portal e fica na descrição ("· Coordenador: Ramon ·")
  function coordenadorObra(o) {
    if (!o) return null;
    var textos = [o.observacoes].concat(S.serv.filter(function (x) { return x.obra_id === o.id; }).map(function (x) { return x.descricao; }));
    for (var i = 0; i < textos.length; i++) {
      var m = String(textos[i] || "").match(/Coordenador:\s*([^·\n]+)/i);
      if (m && m[1].trim()) { var nome = m[1].trim().replace(/\s+/g, " "); return { nome: nome, chave: semAcento(nome).toLowerCase() }; }
    }
    return null;
  }
  // mensagem para o coordenador do BH com os chamados orçados (copiar ou compartilhar); lista = obras
  function mensagemCoordenador(lista, nomeCoord) {
    var primeiro = String(nomeCoord || "").split(" ")[0] || "";
    var motivos = { mat: "estão aguardando os materiais, que ainda não chegaram", apr: "estão aguardando a aprovação do orçamento", lista: "" };
    var linhaDe = function (o) {
      var sv = S.serv.filter(function (x) { return x.obra_id === o.id; })[0], d = sv ? String(sv.descricao || "") : "", ab = aberturaChamado(o);
      var txt = d.split("\n").slice(1).join(" ").split(" · ")[0].trim() || d.split("\n")[0].replace(/^Chamado n[ºo]\s*\d+\s*(\([^)]*\))?\s*/i, "").split(" · ")[0].trim();
      return "• " + o.cliente + (o.chamado ? " · Chamado " + o.chamado : "") + (ab ? " · aberto " + A.data(ab) : "") + (txt ? " — " + (txt.length > 110 ? txt.slice(0, 110) + "…" : txt) : "");
    };
    var j = A.janela('<label for="mc-mot">Assunto</label><select id="mc-mot"><option value="mat">📦 Os materiais não chegaram</option><option value="apr">🧾 Aguardando aprovação do orçamento</option><option value="lista">📋 Só a lista dos chamados</option></select>' +
      '<div id="mc-lista" style="margin:8px 0">' + lista.map(function (o, i) { return '<label class="marca-linha"><input type="checkbox" data-mc="' + i + '" checked> ' + esc(o.cliente) + (o.chamado ? " · " + esc(o.chamado) : "") + "</label>"; }).join("") + "</div>" +
      '<label for="mc-txt">Mensagem (pode editar)</label><textarea id="mc-txt" rows="10"></textarea>' +
      '<div class="acoes"><button class="prim" id="mc-comp">📤 Compartilhar (WhatsApp)</button><button id="mc-cop">📋 Copiar</button></div>', { titulo: "Mensagem para " + (nomeCoord || "o coordenador") });
    var el = j.el;
    function montar() {
      var m = $("#mc-mot", el).value, esc2 = lista.filter(function (o, i) { return $('[data-mc="' + i + '"]', el).checked; });
      $("#mc-txt", el).value = (primeiro ? "Olá, " + primeiro + "! " : "Olá! ") + (m === "lista" ? "Segue a lista dos chamados em que a AGE já fez o orçamento:" : "Os chamados abaixo, em que a AGE já fez o orçamento, " + motivos[m] + ":") +
        "\n\n" + esc2.map(linhaDe).join("\n") + (m === "mat" ? "\n\nPode verificar, por favor? Assim que os materiais chegarem, a AGE executa." : m === "apr" ? "\n\nPode verificar a aprovação, por favor?" : "") + "\n\nObrigado.";
    }
    $("#mc-mot", el).onchange = montar;
    $$("[data-mc]", el).forEach(function (c) { c.onchange = montar; });
    montar();
    $("#mc-comp", el).onclick = function () { A.compartilhar({ titulo: "Chamados AGE", texto: $("#mc-txt", el).value }); };
    $("#mc-cop", el).onclick = function () {
      var t = $("#mc-txt", el).value;
      (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { A.avisar("Mensagem copiada. Cole no WhatsApp.", "ok"); }, function () { window.prompt("Copie a mensagem:", t); });
    };
  }
  function seloChamado(o) {
    if (!o || !o.chamado) return "";
    var a = aberturaChamado(o);
    return '<span class="selo">📋 Chamado ' + esc(o.chamado) + (a ? " · aberto " + A.data(a) : "") + "</span>" + seloPortal(o.portal);
  }
  function isoDeBR(d) { var m = String(d || "").match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + "-" + m[2] + "-" + m[1] : null; }

  function seloOS(o) {
    if (!o || !o.prefeitura_id) return "";
    var p = porId(S.pref, o.prefeitura_id);
    return '<span class="selo">🏛️ ' + esc(p ? p.nome : "Prefeitura") + (o.protocolo ? " · OS " + esc(o.protocolo) : "") + "</span>";
  }

  // semLink: para compartilhar com outras pessoas (o link pessoal do funcionário não vai junto)
  function msgServico(s, juntos, semLink) {
    var o = porId(S.obras, s.obra_id), f = porId(S.func, s.funcionario_id);
    var t = "*AGE Elétrica e Pintura*\nServiço de " + (A.CATEG[s.categoria].icone + " *" + A.CATEG[s.categoria].nome.toUpperCase()) + "*\n\n" +
      (o.prefeitura_id ? "🏛️ " + ((porId(S.pref, o.prefeitura_id) || {}).nome || "Prefeitura") + (o.protocolo ? " · OS/Protocolo " + o.protocolo : "") + "\n" +
        (o.fiscal ? "Fiscal: " + o.fiscal + "\n" : "") : "") +
      "Cliente: " + o.cliente + "\n" + (o.chamado ? "Chamado nº " + o.chamado + "\n" : "") + (o.referencia ? "Referência: " + o.referencia + "\n" : "") + (o.endereco ? "Endereço: " + o.endereco + "\n" : "") + (o.telefone ? "Telefone: " + o.telefone + "\n" : "") +
      (s.data_prevista ? "Data: " + A.dataSimples(s.data_prevista) + "\n" : "") + (s.descricao ? "\nO que fazer:\n" + s.descricao + "\n" : "") +
      (o.prefeitura_id ? "\n📷 Fotos de ANTES e de DEPOIS são obrigatórias (no relatório do app).\n" : "") +
      (s.pede_assinatura ? "\n✍️ Ao concluir, colher a ASSINATURA do " + (o.prefeitura_id ? "FISCAL" : "responsável no local") + " (no relatório do app).\n" : "");
    if (juntos && juntos.length) t += "\nTambém nesta loja (" + juntos.length + "):\n" + juntos.map(function (x) {
      var ox = porId(S.obras, x.obra_id) || {};
      return "• " + (ox.chamado ? "Chamado nº " + ox.chamado + ": " : "") + resumoServ(x, 140);
    }).join("\n") + "\n";
    if (f && !semLink) t += "\nRegistre a chegada, as fotos do serviço e a saída pelo seu link:\n" + linkFunc(f);
    if (semLink && o.endereco) t += "\n📍 " + A.linkEndereco(o.endereco);
    return t;
  }
  function botaoZap(s, juntos) {
    var f = porId(S.func, s.funcionario_id);
    if (!f) return "";
    if (!f.telefone) return '<span class="mudo peq">Cadastre o telefone de ' + esc(f.nome) + " para avisar pelo WhatsApp.</span>";
    return '<a class="botao zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(f.telefone, msgServico(s, juntos))) + '">📲 Avisar ' + esc(f.nome.split(" ")[0]) + " no WhatsApp</a>";
  }

  // mesma loja: mesma loja cadastrada ou, sem loja, o mesmo nome de cliente (prefeituras ficam de fora)
  function mesmaLoja(a, b) {
    if (!a || !b || ehPrefObra(a) || ehPrefObra(b)) return false;
    if (a.loja_id || b.loja_id) return a.loja_id === b.loja_id;
    var ca = String(a.cliente || "").trim().toLowerCase();
    return !!ca && ca === String(b.cliente || "").trim().toLowerCase();
  }
  // chamado novo de uma loja que já tem chamado ABERTO da mesma área com um funcionário: vai para o mesmo (o do chamado aberto mais recente).
  // Só funcionário ativo e da área. Devolve o id ou "" (loja sem chamado aberto com funcionário). Prefeituras ficam de fora (mesmaLoja).
  // lista para escolher o funcionário direto na linha do serviço (só os ativos da área; o que já atende a loja vem marcado)
  function escolherFuncionario(o, s) {
    var sug = funcionarioDaLoja(o, s.categoria);
    var fs = S.func.filter(function (f) { return f.ativo && (f.area === s.categoria || f.area === "ambos"); });
    if (!fs.length) return "";
    return '<select class="peq" data-escolher="' + s.id + '" aria-label="Escolher o funcionário" style="max-width:190px"><option value="">👷 Escolher funcionário…</option>' +
      fs.map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + (f.id === sug ? " ⭐ já atende esta loja" : "") + "</option>"; }).join("") + "</select>";
  }
  // grava o funcionário; os outros chamados abertos da mesma loja e da mesma área que também estão sem funcionário vão junto (mesma visita)
  function atribuirFuncionario(servId, funcId, depois) {
    var s = porId(S.serv, servId), o = s && porId(S.obras, s.obra_id), f = porId(S.func, funcId); if (!s || !f) return;
    var outros = S.serv.filter(function (x) {
      return x.id !== s.id && !x.funcionario_id && x.categoria === s.categoria && (x.status === "aberto" || x.status === "em_andamento") && mesmaLoja(o, porId(S.obras, x.obra_id));
    });
    var alvo = [s];
    if (outros.length && A.confirmar("Levar também para " + nomeProprio(f.nome, true) + " os outros " + outros.length + " chamado(s) sem funcionário desta loja (mesma área)?")) alvo = alvo.concat(outros);
    Promise.all(alvo.map(function (x) { return q(sb.from("servicos").update({ funcionario_id: f.id }).eq("id", x.id).select().single()).then(function (n) { trocar(S.serv, n); }); }))
      .then(function () { A.avisar(alvo.length + " chamado" + (alvo.length > 1 ? "s" : "") + " para " + nomeProprio(f.nome, true) + ". Já aparece no app dele.", "ok"); depois(); })
      .catch(function (e) { falhou(e); depois(); });
  }
  function funcionarioDaLoja(obra, cat) {
    if (!obra || !cat) return "";
    var ok = function (id) { var f = porId(S.func, id); return !!f && f.ativo && (f.area === cat || f.area === "ambos"); };
    var ls = S.serv.filter(function (x) {
      return x.categoria === cat && x.funcionario_id && (x.status === "aberto" || x.status === "em_andamento") && ok(x.funcionario_id) && mesmaLoja(obra, porId(S.obras, x.obra_id));
    }).sort(function (a, b) { return String(b.criado_em || "").localeCompare(String(a.criado_em || "")); });
    return ls.length ? ls[0].funcionario_id : "";
  }
  // ao escolher o funcionário de um serviço, os outros chamados abertos da mesma loja e da mesma área
  // que estão sem funcionário vão para ele também. Devolve { porServ: {id: [levados]}, outro: n }
  function levarChamadosDaLoja(lista) {
    var alvo = {}, porServ = {}, outro = 0, ids = lista.map(function (s) { return s.id; });
    lista.forEach(function (s) {
      if (!s.funcionario_id || (s.status !== "aberto" && s.status !== "em_andamento")) return;
      var o = porId(S.obras, s.obra_id);
      S.serv.forEach(function (x) {
        if (ids.indexOf(x.id) >= 0 || alvo[x.id] || x.categoria !== s.categoria || (x.status !== "aberto" && x.status !== "em_andamento")) return;
        if (!mesmaLoja(o, porId(S.obras, x.obra_id))) return;
        if (x.funcionario_id) { if (x.funcionario_id !== s.funcionario_id) outro++; return; }
        alvo[x.id] = s; (porServ[s.id] = porServ[s.id] || []).push(x);
      });
    });
    var grupos = {};
    Object.keys(alvo).forEach(function (id) { var f = alvo[id].funcionario_id; (grupos[f] = grupos[f] || []).push(id); });
    return Promise.all(Object.keys(grupos).map(function (f) {
      return q(sb.from("servicos").update({ funcionario_id: f }).in("id", grupos[f]).select()).then(function (ns) { ns.forEach(function (n) { trocar(S.serv, n); }); });
    })).then(function () {
      Object.keys(porServ).forEach(function (k) { porServ[k] = porServ[k].map(function (x) { return porId(S.serv, x.id) || x; }); });
      var n = Object.keys(alvo).length;
      if (n) A.avisar(n + " outro" + (n > 1 ? "s chamados" : " chamado") + " desta loja também " + (n > 1 ? "foram" : "foi") + " para " + nomeFunc(lista.filter(function (s) { return porServ[s.id]; })[0].funcionario_id) + ".", "ok");
      if (outro) A.avisar(outro + " chamado" + (outro > 1 ? "s" : "") + " desta loja já " + (outro > 1 ? "estão" : "está") + " com outro funcionário (não mudei).");
      return { porServ: porServ, outro: outro };
    });
  }

  function formParte(cat, rotulo) {
    return '<div class="cartao" style="margin:10px 0 0;border-left:4px solid var(--' + cat + ')">' +
      '<label class="marca-linha" style="margin:0"><input type="checkbox" id="ns-' + cat + '"> ' + rotulo + "</label>" +
      '<div id="ns-' + cat + '-campos" class="oculto"><div class="duas"><div><label for="ns-' + cat + '-func">Funcionário</label><select id="ns-' + cat + '-func">' + opcoesFunc(cat, null) + '</select><div id="ns-' + cat + '-dica" class="peq" style="color:var(--bom,#15803d)"></div></div>' +
      '<div><label for="ns-' + cat + '-data">Data prevista</label><input type="date" id="ns-' + cat + '-data"></div></div>' +
      '<label for="ns-' + cat + '-desc">O que fazer</label><textarea id="ns-' + cat + '-desc" rows="3"></textarea>' +
      '<label class="marca-linha" style="font-weight:400"><input type="checkbox" id="ns-' + cat + '-assin"> ✍️ Liberar assinatura do responsável neste serviço <span class="mudo peq">(desligado: o funcionário não vê o quadro de assinatura)</span></label></div></div>';
  }

  // ---------- chamado repetido: o mesmo nº de chamado nunca pode ser lançado duas vezes ----------
  var lancando = {};   // nºs de chamado sendo gravados agora (duplo toque / duas telas)
  function numDoTexto(t) { var m = String(t || "").match(/chamado\s*n[º°o]?\s*(\d{3,})/i); return m ? m[1] : ""; }
  function numChamadoServ(x) { var o = porId(S.obras, x.obra_id); return (o && o.chamado) || numDoTexto(x.descricao); }
  // serviço já existente (não cancelado) com este nº de chamado; cat = só da mesma área
  function servicoDoChamado(num, cat) {
    if (!num) return null;
    return S.serv.filter(function (x) { return x.status !== "cancelado" && (!cat || x.categoria === cat) && numChamadoServ(x) === String(num) && !/^🔁 RETORNO/.test(String(x.descricao || "").split("\n")[0]); })[0] || null;
  }
  function novoServico(obraId, pre) {
    var obra = obraId ? porId(S.obras, obraId) : null;
    pre = pre || {};
    var j = A.janela(
      (obra ? '<div class="cartao" style="margin:0"><b>' + esc(obra.cliente) + "</b><div class=\"peq mudo\">" + esc(obra.endereco || "") + "</div></div>" :
        (S.lojas.length ? '<label for="ns-loja">Loja da rede (opcional)</label><input id="ns-loja" list="ns-dl-lojas" placeholder="Digite o número, nome ou cidade da loja">' +
          '<datalist id="ns-dl-lojas">' + S.lojas.filter(function (l) { return l.ativo; }).map(function (l) { return '<option value="' + esc(rotuloLoja(l)) + '">'; }).join("") + "</datalist>" : "") +
        '<label for="ns-cli">Cliente *</label><input id="ns-cli" maxlength="200" required>' +
        '<div class="duas"><div><label for="ns-tel">WhatsApp do cliente</label><input id="ns-tel" type="tel" maxlength="40"></div>' +
        '<div><label for="ns-email">E-mail do cliente</label><input id="ns-email" type="email" maxlength="200"></div></div>' +
        '<label for="ns-end">Endereço</label><input id="ns-end" maxlength="300">' +
        '<label for="ns-obs">Observações (o funcionário vê)</label><textarea id="ns-obs" rows="2" placeholder="Ex.: chave com o porteiro, cachorro no quintal"></textarea>' +
        '<label class="marca-linha" style="font-weight:400"><input type="checkbox" id="ns-divulgar"> 📣 Cliente autorizou divulgar fotos deste serviço nas redes sociais</label>') +
      '<p class="peq mudo" style="margin:12px 0 0">Marque as partes do serviço. Cada parte vai para o funcionário daquela área.</p>' +
      formParte("eletrica", "⚡ Parte ELÉTRICA") + formParte("pintura", "🖌️ Parte PINTURA") +
      '<div id="ns-erro"></div><div class="acoes"><button class="prim" id="ns-salvar">Salvar serviço</button></div>',
      { titulo: obra ? "Nova parte do serviço" : "Novo serviço", fixa: true });
    var el = j.el;
    var lojaEscolhida = null;
    if ($("#ns-loja", el)) $("#ns-loja", el).onchange = function () {
      lojaEscolhida = lojaPorRotulo(this.value);
      if (!lojaEscolhida) return;
      $("#ns-cli", el).value = nomeLoja(lojaEscolhida);
      $("#ns-end", el).value = enderecoLoja(lojaEscolhida);
      if (lojaEscolhida.telefone) $("#ns-tel", el).value = lojaEscolhida.telefone;
    };
    // funcionário sugerido: o que já atende chamado aberto da mesma loja e área (só preenche se estiver em branco e você não escolheu)
    var sugerir = function () {
      var tmp = obra || { loja_id: lojaEscolhida ? lojaEscolhida.id : null, cliente: $("#ns-cli", el) ? $("#ns-cli", el).value : "" };
      ["eletrica", "pintura"].forEach(function (cat) {
        var sel = $("#ns-" + cat + "-func", el), dica = $("#ns-" + cat + "-dica", el); if (!sel || sel.dataset.man) return;
        var f = funcionarioDaLoja(tmp, cat);
        sel.value = f || ""; dica.textContent = f ? "👷 Sugerido: " + nomeFunc(f) + " (já atende outro chamado desta loja)" : "";
      });
    };
    ["eletrica", "pintura"].forEach(function (cat) {
      $("#ns-" + cat, el).onchange = function () { $("#ns-" + cat + "-campos", el).classList.toggle("oculto", !this.checked); };
      $("#ns-" + cat + "-func", el).addEventListener("change", function () { this.dataset.man = "1"; $("#ns-" + cat + "-dica", el).textContent = ""; });
    });
    if ($("#ns-cli", el)) $("#ns-cli", el).addEventListener("input", sugerir);
    if ($("#ns-loja", el)) $("#ns-loja", el).addEventListener("change", sugerir);
    // vindo de um chamado: loja, área e descrição já preenchidas
    if (pre.loja && $("#ns-loja", el)) { $("#ns-loja", el).value = rotuloLoja(pre.loja); $("#ns-loja", el).onchange(); }
    else if (pre.cliente && $("#ns-cli", el)) $("#ns-cli", el).value = pre.cliente;
    if (pre.obs && $("#ns-obs", el)) $("#ns-obs", el).value = pre.obs;
    if (pre.cat) { $("#ns-" + pre.cat, el).checked = true; $("#ns-" + pre.cat, el).onchange(); $("#ns-" + pre.cat + "-desc", el).value = pre.desc || ""; }
    // vindo da Agenda: endereço, funcionário e data já preenchidos
    if (pre.end && $("#ns-end", el)) $("#ns-end", el).value = pre.end;
    if (pre.cat && pre.func && $("#ns-" + pre.cat + "-func", el)) { $("#ns-" + pre.cat + "-func", el).value = pre.func; $("#ns-" + pre.cat + "-func", el).dataset.man = "1"; }
    if (pre.cat && pre.data && $("#ns-" + pre.cat + "-data", el)) $("#ns-" + pre.cat + "-data", el).value = pre.data;
    sugerir();
    $("#ns-salvar", el).onclick = function () {
      var b = this, erro = $("#ns-erro", el);
      var cats = ["eletrica", "pintura"].filter(function (cat) { return $("#ns-" + cat, el).checked; });
      if (!obra && !val(el, "#ns-cli")) { erro.innerHTML = '<div class="aviso erro">Informe o cliente.</div>'; return; }
      if (!cats.length) { erro.innerHTML = '<div class="aviso erro">Marque a parte elétrica, a de pintura ou as duas.</div>'; return; }
      var rep = null;
      cats.forEach(function (cat) {
        if (rep) return;
        var d = val(el, "#ns-" + cat + "-desc"), num = pre.chamado || (obra && obra.chamado) || numDoTexto(d);
        if (/^🔁 RETORNO/.test(d)) return;
        var ja = servicoDoChamado(num, cat); if (ja) rep = { num: num, ja: ja };
      });
      if (rep) { erro.innerHTML = '<div class="aviso erro">⚠️ O chamado nº <b>' + esc(rep.num) + '</b> já está lançado nesta área (' + esc(A.STATUS[rep.ja.status] || rep.ja.status) + "). O app não lança o mesmo nº de chamado duas vezes: use o serviço que já existe" + "." + "</div>"; return; }
      A.ocupado(b, true, "Salvando...");
      var pObra = obra ? Promise.resolve(obra) : q(sb.from("obras").insert({
        cliente: val(el, "#ns-cli"), telefone: nulo(val(el, "#ns-tel")), email: nulo(val(el, "#ns-email")), endereco: nulo(val(el, "#ns-end")), observacoes: nulo(val(el, "#ns-obs")),
        autoriza_divulgar: $("#ns-divulgar", el).checked ? true : undefined,
        loja_id: lojaEscolhida && $("#ns-loja", el).value === rotuloLoja(lojaEscolhida) ? lojaEscolhida.id : null,
        chamado: pre.chamado || undefined, chamado_aberto: pre.aberto || undefined
      }).select().single()).then(function (o) { S.obras.unshift(o); obra = o; return o; });
      pObra.then(function (o) {
        return q(sb.from("servicos").insert(cats.map(function (cat) {
          return { obra_id: o.id, categoria: cat, funcionario_id: nulo(val(el, "#ns-" + cat + "-func")),
            data_prevista: nulo(val(el, "#ns-" + cat + "-data")), descricao: nulo(val(el, "#ns-" + cat + "-desc")),
            pede_assinatura: $("#ns-" + cat + "-assin", el).checked };
        })).select());
      }).then(function (novos) {
        novos.forEach(function (s) { S.serv.unshift(s); });
        j.fechar();
        A.avisar("Serviço salvo", "ok");
        if (pre.aoSalvar) { try { pre.aoSalvar(novos); } catch (e) { /* segue */ } }
        return levarChamadosDaLoja(novos).catch(function (e) { falhou(e); return { porServ: {} }; }).then(function (lv) { return { novos: novos, lv: lv }; });
      }).then(function (r) {
        if (!r) return;
        var novos = r.novos;
        rota();
        var zaps = novos.map(function (s) { return botaoZap(s, r.lv.porServ[s.id]); }).filter(Boolean);
        if (zaps.length) A.janela("<p>Avise a equipe:</p>" + zaps.map(function (z) { return '<div class="acoes">' + z + "</div>"; }).join(""), { titulo: "Serviço salvo" });
      }).catch(function (e) {
        // se a obra foi criada e as partes falharam, a próxima tentativa usa a mesma obra
        A.ocupado(b, false);
        erro.innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>";
      });
    };
  }

  // ---- chamados do cliente (ex.: app do Supermercados BH): cola o texto e vira um serviço ----
  // Formato reconhecido:  "37377 - 29/09/2026 07:41 / L320 - Normal / Elétrica/Gerador | Iluminação | Luminárias queimadas"
  // Detalhes do chamado no portal (abas Histórico, Ordens de serviço e Requisições de compra):
  // OS da AGE e a situação dela, valor, requisições de compra, reprovação pela loja e comentários.
  // Campo ausente = a aba colada não diz (ao juntar colagens, não apaga o que outra aba trouxe).
  function lerPortal(t, ls, stChamado) {
    var p = { outros: [], comentarios: [] }, m, i, osAge = {}, reqAge = {}, sitOS = {}, sitReq = {}, prest = {}, ordem = {};
    var re = /n[uú]mero\s*'(\d+)'\s*criada\.?\s*para o prestador\s*'([^']*)'/gi;
    while ((m = re.exec(t))) {
      if (!(m[1] in ordem)) ordem[m[1]] = m.index;
      if (EH_AGE.test(m[2])) { osAge[m[1]] = 1; p.os = m[1]; } else { prest[m[1]] = m[2]; if (p.outros.indexOf(m[1]) < 0) p.outros.push(m[1]); }
    }
    // situação das OS, na ordem do histórico (duas formas de escrever no portal)
    var ev = [];
    re = /ordem (?:de )?servi[cç]o de n[uú]mero\s*'(\d+)'\s*foi alterad[oa](?: de)?(?: para)?\s*'([^']+)'/gi;
    while ((m = re.exec(t))) ev.push([m.index, m[1], m[2]]);
    re = /ordem de servi[cç]o\s*n[º°o]?\.?\s*(\d+)\s*foi alterad[oa](?: de)?\s*para\s*'([^']+)'/gi;
    while ((m = re.exec(t))) ev.push([m.index, m[1], m[2]]);
    ev.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (e) { sitOS[e[1]] = e[2]; });
    // requisições de compra da AGE (criadas para ela ou desdobradas de uma dela)
    re = /requisi[cç][aã]o de compras? de n[uú]mero\s*'(\d+)'\s*foi criada para o prestador\s*'([^']*)'/gi;
    while ((m = re.exec(t))) if (EH_AGE.test(m[2])) reqAge[m[1]] = 1;
    re = /requisi[cç][aã]o de compras? n[º°o]?\.?\s*(\d+),\s*a requisi[cç][aã]o de n[º°o]?\.?\s*(\d+)/gi;
    while ((m = re.exec(t))) if (reqAge[m[1]]) reqAge[m[2]] = 1;
    re = /requisi[cç][aã]o de compras? de n[uú]mero\s*'(\d+)'[^'\n]*?(?:status alterado para|foi alterad[oa] para)\s*'([^']+)'/gi;
    while ((m = re.exec(t))) sitReq[m[1]] = m[2];
    // abas em tabela: Ordens de serviço "10744 · usuário · prestador · tipo · valor · valor negociação · (situação na linha de baixo)"
    // e Requisições "OS · nº · emissão · usuário · prestador · (situação)"
    var lin = t.split("\n");
    function situacaoDepois(cel, k, idx) {
      if (cel[k]) return cel[k];
      for (var n = idx + 1; n < lin.length && n < idx + 4; n++) { var x = lin[n].trim(); if (x) return /^[A-Za-zÀ-ú ]{3,30}$/.test(x) ? x : ""; }
      return "";
    }
    for (i = 0; i < lin.length; i++) {
      var cel = lin[i].split("\t").map(function (x) { return x.trim(); });
      if (cel.length < 4 || !/^\d{3,8}$/.test(cel[0])) continue;
      if (/^\d{2,8}$/.test(cel[1]) && /^\d{2}\/\d{2}\/\d{4}$/.test(cel[2])) {
        if (osAge[cel[0]] || EH_AGE.test(cel[4] || "")) {
          reqAge[cel[1]] = 1; var sr = situacaoDepois(cel, 5, i); if (sr) sitReq[cel[1]] = sr;
          if (EH_AGE.test(cel[4] || "")) { osAge[cel[0]] = 1; if (!p.os) p.os = cel[0]; }   // a aba só de requisições também diz a OS da AGE
        }
      } else if (EH_AGE.test(cel[2] || "")) {
        osAge[cel[0]] = 1; p.os = cel[0]; if (!(cel[0] in ordem)) ordem[cel[0]] = Number(cel[0]);
        var vs = cel.slice(4, 6).filter(function (x) { return /^\d{1,3}(\.\d{3})*,\d{2}$/.test(x); });
        if (vs.length) p.valor = A.lerNumero(vs[vs.length - 1]);
        var so = situacaoDepois(cel, 6, i); if (so) sitOS[cel[0]] = so;
      } else if (cel[2]) {
        prest[cel[0]] = cel[2]; if (p.outros.indexOf(cel[0]) < 0) p.outros.push(cel[0]); if (!(cel[0] in ordem)) ordem[cel[0]] = Number(cel[0]);
        var so2 = situacaoDepois(cel, 6, i); if (so2) sitOS[cel[0]] = so2;
      }
    }
    if (p.os && sitOS[p.os]) p.osSit = sitOS[p.os];
    // de quem é o chamado: vale a última OS criada que ainda está valendo (não cancelada nem reprovada)
    var vale = function (n) { return !/cancel|reprov/i.test(sitOS[n] || ""); };
    var todas = Object.keys(osAge).concat(p.outros).filter(vale).sort(function (a, b) { return (ordem[a] || 0) - (ordem[b] || 0); });
    var dono = todas[todas.length - 1];
    if (todas.length) p.outroPrest = "";
    if (dono && !osAge[dono]) p.outroPrest = "OS " + dono + " · " + String(prest[dono] || "outro prestador").replace(/\s*-\s*\(\d[\d./-]*\).*$/, "");
    var reqs = Object.keys(reqAge).map(function (n) { return { n: n, sit: sitReq[n] || "" }; });
    if (reqs.length) p.req = reqs;
    if (stChamado) p.status = stChamado;
    // histórico: cada registro é o texto seguido da linha "dd/mm/aaaa hh:mm:ss - autor"
    var iH = -1; for (i = 0; i < ls.length; i++) if (semAcento(ls[i]) === "historico") { iH = i; break; }
    var regs = [], buf = [];
    if (iH >= 0) ls.slice(iH + 1).forEach(function (x) {
      var mt = x.match(/^(\d{2}\/\d{2}\/\d{4})\s+(\d{1,2}:\d{2})(?::\d{2})?\s*-\s*(.*)$/);
      if (mt) { regs.push({ txt: buf.join(" ").trim(), data: mt[1], hora: mt[2], autor: mt[3] }); buf = []; }
      else if (!/^(ordens de servi[cç]o|requisi[cç][oõ]es de compra|visualizar|descri[cç][aã]o|enviar|com)$/i.test(x)) buf.push(x);
    });
    // 2º formato do portal: "autor / texto / dd/mm/aaaa hh:mm:ss" (a data vem DEPOIS do texto); o último registro pode vir sem data
    if (!regs.length && iH >= 0) {
      var bf = [];
      ls.slice(iH + 1).forEach(function (x) {
        var md = x.match(/^(\d{2}\/\d{2}\/\d{4})\s+(\d{1,2}:\d{2})(?::\d{2})?$/);
        if (md) { var tx = bf.filter(function (y) { return !/^(visualizar|ordens de servi[cç]o|requisi[cç][oõ]es de compra|hist[oó]rico|com)$/i.test(y); }); if (tx.length >= 2) regs.push({ txt: tx.slice(1).join(" ").trim(), data: md[1], hora: md[2], autor: tx[0] }); bf = []; }
        else bf.push(x.replace(/Detalhes$/, "").trim());
      });
      var rest = bf.filter(function (y) { return y && !/^(visualizar|detalhes)$/i.test(y); });
      if (rest.length >= 2 && /chamado aprovado|status foi alterado/i.test(rest[1])) regs.push({ txt: rest.slice(1).join(" ").trim(), data: "", hora: "", autor: rest[0] });
    }
    if (regs.length) {
      var auto = /^(status |a? ?ordem de servi|requisi|a requisi|foi gerada|pedido criado|chamado reprovado)/i;
      // avaliação da loja ao finalizar: "Chamado aprovado. Status foi alterado para 'Finalizado'. Nota:4. comentário"
      regs.forEach(function (r) {
        var ma = /chamado aprovado[^\n]*?nota:?\s*(\d+)\.?\s*(.*)$/i.exec(r.txt);
        if (ma) p.avaliacao = { nota: Number(ma[1]), por: r.autor, data: r.data, hora: r.hora || "", comentario: String(ma[2] || "").replace(/^[.\s]+/, "").slice(0, 300) };
      });
      // linha do tempo (sem repetir a avaliação), para ver no serviço
      p.hist = regs.map(function (r) { return { d: r.data, h: r.hora || "", a: String(r.autor || "").slice(0, 40), t: String(r.txt || "").slice(0, 240) }; }).slice(-60);
      p.comentarios = regs.filter(function (r) { return r.txt && !auto.test(r.txt); }).map(function (r) { return r.txt; });
      // reprovado pela loja e ainda não concluído de novo
      var ir = -1; regs.forEach(function (r, k) { if (/chamado reprovado/i.test(r.txt)) ir = k; });
      var refeito = ir >= 0 && regs.slice(ir + 1).some(function (r) { return /servi[cç]o conclu[ií]do/i.test(r.txt); });
      if (ir >= 0 && !refeito) {
        var rr = regs[ir], nota = (rr.txt.match(/nota:\s*(\d+)/i) || [])[1];
        var motivo = [ir > 0 && !auto.test(regs[ir - 1].txt) ? regs[ir - 1].txt : "",
          rr.txt.replace(/chamado reprovado\.?/i, "").replace(/status alterado para\s*'[^']*'\.?/i, "").replace(/nota:\s*\d+\.?/i, "").trim()].filter(Boolean).join(" ");
        p.reprovado = { data: rr.data, por: rr.autor, nota: nota ? Number(nota) : null, motivo: motivo.slice(0, 400) };
      } else p.reprovado = false;
      // reclamação da loja no histórico ("não veio ninguém", "continua com defeito"...) ainda sem novo "Serviço concluído"
      var ic = -1;
      regs.forEach(function (r, k) { if (r.txt && !auto.test(r.txt) && !EH_AGE.test(r.autor) && RECLAMA.test(semAcento(r.txt))) ic = k; });
      var resolvida = ic >= 0 && regs.slice(ic + 1).some(function (r) { return /servi[cç]o conclu[ií]do/i.test(r.txt); });
      p.reclamacao = ic >= 0 && !resolvida ? { data: regs[ic].data, por: regs[ic].autor, txt: regs[ic].txt.slice(0, 400) } : false;
    }
    p.lido_em = new Date().toISOString();
    return p;
  }
  // frases de reclamação da loja (comparadas sem acento)
  var RECLAMA = new RegExp(["nao veio ninguem", "ninguem (veio|apareceu|compareceu|esteve)", "nao (compareceu|apareceu|vieram|veio|esteve)",
    "nao (foi|esta|estao|ficou) (feito|feita|realizad|executad|resolvid|funcionando|pronto|concluid)", "nao (resolveu|funciona|ficou bom)",
    "continua (com|sem|dando|parad|queimad|o mesmo|a mesma|desligad|apagad)", "persiste", "mal feito", "malfeito", "reclama", "insatisf",
    "pessimo", "nao estou ciente", "voltou a (dar|queimar|desarmar|parar|vazar|apagar)", "mesmo problema", "servico incompleto"].join("|"));
  // chamado com problema na loja: reprovado ou com reclamação
  function problemaPortal(p) { return !!(p && (p.reprovado || p.reclamacao)); }
  // o que falta fazer em um chamado, pela situação no portal e no app. Calculado na hora:
  // ao colar os Detalhes novos (Atualizar) ou mudar o serviço no app, a pendência some sozinha.
  // "não terminei, preciso voltar": vem do relatório do funcionário (marca "↩️ NÃO TERMINEI — voltar em dd/mm/aaaa. Falta: …") ou do registro do dono na janela do serviço.
  // Vale enquanto o serviço está aberto e nenhum relatório mais novo (do serviço, não de orçamento) o substituiu.
  function voltaDe(s) {
    if (!s || (s.status !== "aberto" && s.status !== "em_andamento")) return null;
    var rl = S.rel.filter(function (x) { return x.servico_id === s.id && !x.orcamento; }).sort(function (a, b) { return String(b.criado_em).localeCompare(String(a.criado_em)); });
    var ult = rl[0], iso = function (d, m, a) { return a + "-" + m + "-" + d; };
    var m = ult && String(ult.descricao || "").match(/↩️ NÃO TERMINEI — voltar em (\d{2})\/(\d{2})\/(\d{4})\. Falta: ([^\n]*)/);
    if (m) return { data: iso(m[1], m[2], m[3]), falta: m[4], por: ult.funcionario_id ? nomeFunc(ult.funcionario_id) : "", visita: A.isoLocal(new Date(ult.criado_em)) };
    var linhas = String(s.descricao || "").split("\n"), l = "";
    linhas.forEach(function (x) { if (/^↩️ \d{2}\/\d{2}\/\d{4}: visita feita, serviço NÃO terminado/.test(x)) l = x; });
    var d = l.match(/^↩️ (\d{2})\/(\d{2})\/(\d{4}): .*?(?:Falta: (.*?)\. )?Voltar em (\d{2})\/(\d{2})\/(\d{4})\.$/);
    if (!d) return null;
    var visita = iso(d[1], d[2], d[3]);
    if (ult && A.isoLocal(new Date(ult.criado_em)) > visita) return null;   // já houve relatório depois da visita
    return { data: iso(d[5], d[6], d[7]), falta: d[4] || "", por: "", visita: visita };
  }
  function seloVolta(s) {
    var v = voltaDe(s); if (!v) return "";
    var atras = v.data < A.isoLocal(new Date());
    return '<span class="selo ' + (atras ? "critico" : "atencao") + '" title="' + esc(v.falta || "") + '">↩️ ' + (atras ? "voltar (atrasado): " : "voltar em ") + esc(A.dataSimples(v.data)) + "</span>";
  }
  // 📦 aguardando material (sem SQL novo): linha "📦 dd/mm/aaaa: AGUARDANDO MATERIAL: …" na descrição do serviço aberto;
  // vale até o dono registrar "✔ dd/mm/aaaa: material disponível — retomar". O serviço e o chamado continuam abertos.
  var RE_SEMMAT = /^📦 (\d{2}\/\d{2}\/\d{4}): AGUARDANDO MATERIAL(?:: (.*))?$/, RE_MATOK = /^✔ \d{2}\/\d{2}\/\d{4}: material disponível/;
  function semMaterial(s) {
    if (!s || s.status === "concluido" || s.status === "cancelado") return null;   // vale também em "Orçamento feito (aguardando aprovação)": o aviso não pode sumir (e o botão voltar a registrar de novo)
    var r = null;
    String(s.descricao || "").split("\n").forEach(function (l) { var m = l.match(RE_SEMMAT); if (m) r = { data: m[1], falta: m[2] || "" }; else if (RE_MATOK.test(l)) r = null; });
    return r;
  }
  // 💲 OS da AGE e valor aprovado no portal (linha na descrição, sem SQL): "💲 OS 42271 — Aprovada — R$ 600,00 (registrado em dd/mm/aaaa)"
  var RE_OSVAL = /^💲 OS (\S+) — ([^—]+) — R\$ ?([\d.]+,\d{2})(?: \(registrado em (\d{2}\/\d{2}\/\d{4})\))?$/;
  function osValor(s) { var r = null; String(s && s.descricao || "").split("\n").forEach(function (l) { var m = l.match(RE_OSVAL); if (m) r = { os: m[1], sit: m[2].trim(), valor: m[3], em: m[4] || "" }; }); return r; }
  function seloOSValor(s) { var v = osValor(s); return v ? '<span class="selo' + (/aprov/i.test(v.sit) && !/n[aã]o|aguard/i.test(v.sit) ? " bom" : " atencao") + '" title="OS ' + esc(v.os) + " · " + esc(v.sit) + '">💲 OS ' + esc(v.os) + " · R$ " + esc(v.valor) + " · " + esc(v.sit.toLowerCase()) + "</span>" : ""; }
  // 🔁 RETORNO: novo serviço na mesma obra/loja para reparar serviço já feito que o cliente reclamou (1ª linha da descrição começa com "🔁 RETORNO")
  function ehRetorno(s) { return !!(s && /^🔁 RETORNO/.test(String(s.descricao || "").split("\n")[0])); }
  function seloRetorno(s) { return ehRetorno(s) ? '<span class="selo critico" title="Retorno: reparo de serviço já feito">🔁 retorno</span>' : ""; }
  function seloSemMaterial(s) { var m = semMaterial(s); return m ? '<span class="selo critico" title="' + esc(m.falta) + '">📦 aguardando material · ' + esc(m.data.slice(0, 5)) + "</span>" : ""; }
  // 🔁 fotos do retorno: ANTES (você cola/anexa a foto da reclamação) e DEPOIS (o funcionário envia no relatório). Sem SQL: antes em app_config "retorno_fotos" = { <servico_id>: [{c: caminho, em: ISO}] }
  var retFotos = null, retExiste = false;
  function carregarRetFotos(depois) {
    if (retFotos !== null) { depois(); return; }
    Promise.resolve(sb.from("app_config").select("*").eq("chave", "retorno_fotos")).then(function (r) {
      var c = !r.error && r.data && r.data[0]; retExiste = !!c; retFotos = c && c.valor && c.valor.f ? c.valor.f : {};
    }).catch(function () { retFotos = {}; }).then(depois);
  }
  function gravarRetFotos() {
    var d = { valor: { f: retFotos }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(retExiste ? sb.from("app_config").update(d).eq("chave", "retorno_fotos") : sb.from("app_config").insert(Object.assign({ chave: "retorno_fotos" }, d)))
      .then(function (r) { if (r && r.error) throw r.error; retExiste = true; });
  }
  function secaoRetorno(el, s, o) {
    var box = $("#es-retfotos", el); if (!box) return;
    function depoisDe() { var l = []; S.rel.filter(function (x) { return x.servico_id === s.id && !x.orcamento; }).sort(function (a, b) { return String(a.criado_em).localeCompare(String(b.criado_em)); }).forEach(function (x) { l = l.concat(x.fotos || []); }); return l; }
    function desenhar() {
      var antes = (retFotos[s.id] || []), depois = depoisDe();
      box.innerHTML = '<div class="cartao" style="border-left:4px solid var(--critico)"><b>🔁 Retorno: antes e depois</b>' +
        '<p class="peq mudo" style="margin:4px 0">ANTES: a foto da reclamação, que você cola (Ctrl+V) ou anexa aqui. DEPOIS: o funcionário envia no relatório (para concluir o retorno a foto do serviço feito é obrigatória).</p>' +
        '<div class="duas"><div><div class="peq"><b>ANTES</b> (reclamação)</div><div class="fotos" id="rf-antes">' + (antes.length ? antes.map(function (f, i) { return '<div>' + htmlFoto(f.c, "antes") + '<button class="peq perigo" data-rf-del="' + i + '" title="Tirar esta foto">✖</button></div>'; }).join("") : '<span class="mudo peq">Nenhuma foto ainda.</span>') + "</div>" +
        '<div class="acoes"><button class="peq" id="rf-add">📎 Anexar / colar foto de ANTES</button><input type="file" id="rf-arq" accept="image/*" multiple class="oculto"></div></div>' +
        '<div><div class="peq"><b>DEPOIS</b> (' + esc(nomeFunc(s.funcionario_id) || "funcionário") + ")</div><div class=\"fotos\" id=\"rf-depois\">" + (depois.length ? depois.map(function (c) { return htmlFoto(c, "depois"); }).join("") : '<span class="mudo peq">⏳ Aguardando o funcionário enviar a foto do depois.</span>') + "</div></div></div>" +
        (antes.length && depois.length ? '<div class="acoes"><button class="peq" id="rf-comp">📤 Compartilhar antes e depois</button><button class="peq" id="rf-baixar">⬇️ Baixar as fotos</button></div>' : "") + "</div>";
      hidratarFotos(box);
      $("#rf-add", box).onclick = function () { $("#rf-arq", box).click(); };
      $("#rf-arq", box).onchange = function () { enviar(Array.prototype.slice.call(this.files)); this.value = ""; };
      $$("[data-rf-del]", box).forEach(function (b) { b.onclick = function () {
        if (!A.confirmar("Tirar esta foto de ANTES?")) return;
        var f = (retFotos[s.id] || []).splice(Number(b.dataset.rfDel), 1)[0];
        gravarRetFotos().then(function () { if (f) sb.storage.from("fotos").remove([f.c]); desenhar(); }).catch(falhou);
      }; });
      if ($("#rf-comp", box)) $("#rf-comp", box).onclick = function () { compartilharFotos(antes.map(function (f) { return f.c; }).concat(depois), "Antes e depois", "Antes e depois do reparo — " + (o ? o.cliente : ""), this); };
      if ($("#rf-baixar", box)) $("#rf-baixar", box).onclick = function () { baixarFotos(antes.map(function (f) { return f.c; }).concat(depois), "retorno", this); };
    }
    function enviar(arqs) {
      arqs = arqs.filter(function (f) { return /^image\//.test(f.type); });
      if (!arqs.length) { A.avisar("Escolha ou cole uma imagem.", "erro"); return Promise.resolve(); }
      A.avisar("Enviando a foto de ANTES…", "ok");
      return arqs.reduce(function (ant, f) {
        return ant.then(function () {
          return A.prepararFoto(f, ["ANTES — reclamação do cliente", A.data(new Date().toISOString())]).then(function (bl) {
            var cam = "admin/retorno/" + s.id + "-" + A.uuid() + ".jpg";
            return q(sb.storage.from("fotos").upload(cam, bl, { contentType: "image/jpeg" })).then(function () {
              (retFotos[s.id] = retFotos[s.id] || []).push({ c: cam, em: new Date().toISOString() });
            });
          });
        });
      }, Promise.resolve()).then(gravarRetFotos).then(function () { A.avisar("✔ Foto de ANTES guardada.", "ok"); desenhar(); }).catch(falhou);
    }
    // colar a imagem (Ctrl+V / colar no celular) enquanto esta janela está aberta
    function colar(ev) {
      if (!el.isConnected) { document.removeEventListener("paste", colar); return; }
      var itens = (ev.clipboardData && ev.clipboardData.items) || [], arqs = [];
      for (var i = 0; i < itens.length; i++) if (itens[i].kind === "file" && /^image\//.test(itens[i].type)) { var f = itens[i].getAsFile(); if (f) arqs.push(f); }
      if (!arqs.length) return;
      ev.preventDefault(); enviar(arqs);
    }
    document.addEventListener("paste", colar);
    carregarRetFotos(desenhar);
  }

  // 🚨 URGENTE: marca na 1ª linha da descrição do serviço (sem SQL novo). O dono marca/tira na caixa de chamados ou na janela do serviço.
  var RE_URG = /🚨 URGENTE/;
  function ehUrgente(s) { return !!(s && s.status !== "concluido" && s.status !== "cancelado" && RE_URG.test(String(s.descricao || "").split("\n")[0])); }
  function seloNum(s) { return s && s.numero_ident !== undefined && s.numero_ident !== null ? '<span class="selo" title="Número de identificação (serviço fora do BH)">Nº ' + ("0000" + s.numero_ident).slice(-4) + "</span>" : ""; }
  function seloUrgente(s) { return ehUrgente(s) ? '<span class="selo critico">🚨 URGENTE</span>' : ""; }
  function comUrgencia(linha1, on) {
    var l = String(linha1 || "").replace(/(?: · )?🚨 URGENTE/g, "").trim();
    return on ? (l ? l + " · " : "") + "🚨 URGENTE" : l;
  }
  function urgenteNaCaixa(c) { return c.urgente === undefined || c.urgente === null ? /^(urgente|emergencial|cr[ií]tica)$/i.test(String(c.prioridade || "")) : !!c.urgente; }
  function pendenciaChamado(o) {
    if (!o || !o.chamado || ehPrefObra(o)) return null;
    var p = o.portal || {}, st = String(p.status || ""), os = String(p.osSit || "");
    if (problemaPortal(p) || /finaliz/i.test(st + " " + os)) return null;   // reprovado/reclamação já tem o alerta vermelho
    var sv = S.serv.filter(function (x) { return x.obra_id === o.id && x.status !== "cancelado"; });
    if (!sv.length) return null;
    var abertos = sv.filter(function (x) { return x.status === "aberto" || x.status === "em_andamento"; });
    var aguard = sv.filter(function (x) { return x.status === "aguardando"; });
    var semFunc = abertos.filter(function (x) { return !x.funcionario_id; });
    var r = function (txt, cor, x) { return { obra: o, serv: x || sv[0], txt: txt, cor: cor }; };
    var comVolta = abertos.filter(function (x) { return voltaDe(x); })[0];
    var comSemMat = abertos.filter(function (x) { return semMaterial(x); })[0];
    if (comSemMat && !problemaPortal(p) && !comVolta) { var sm = semMaterial(comSemMat); return r("📦 aguardando material (" + sm.data.slice(0, 5) + ")" + (sm.falta ? ": " + sm.falta : "") + " — não finalize o chamado", "atencao", comSemMat); }
    if (comVolta && !problemaPortal(p)) { var vv = voltaDe(comVolta); return r("↩️ não terminado: voltar em " + A.dataSimples(vv.data) + (vv.falta ? " (falta: " + vv.falta + ")" : "") + " — não finalize o chamado", vv.data < A.isoLocal(new Date()) ? "critico" : "atencao", comVolta); }
    if (p.outroPrest && (abertos.length || aguard.length)) return r("✖ não pertence à AGE (" + p.outroPrest + "): cancele o serviço", "critico", abertos[0] || aguard[0]);
    if (/cancel/i.test(st) && (abertos.length || aguard.length)) return r("✖ chamado cancelado no portal: cancele o serviço no app", "critico", abertos[0] || aguard[0]);
    if (/reprov/i.test(os) && (abertos.length || aguard.length)) return r("✖ orçamento reprovado no portal: renegocie ou cancele", "critico", abertos[0] || aguard[0]);
    if (/aprov/i.test(os) && aguard.length) return r("🔧 aprovado no portal: volte o serviço para Aberto e escolha o funcionário", "atencao", aguard[0]);
    if (aguard.length && (!os || /pendente/i.test(os))) return r("🧾 visita de orçamento feita: lance o orçamento no portal", "atencao", aguard[0]);
    if (/aprov/i.test(os) && semFunc.length) return r("🔧 aprovado: escolha o funcionário para executar", "atencao", semFunc[0]);
    if (/pendente/i.test(os) && semFunc.length) return r("🧾 OS pendente: mande alguém fazer o orçamento", "atencao", semFunc[0]);
    var concl = sv.every(function (x) { return x.status === "concluido"; });
    if (concl && !/execut/i.test(os) && !/avalia/i.test(st)) {
      var ult = sv.map(function (x) { return x.concluido_em || ""; }).sort().pop();
      // sem situação do portal, só lembra dos concluídos nos últimos 30 dias
      if (o.portal || (ult && Date.now() - new Date(ult).getTime() < 30 * 86400000))
        return r("✅ executado no app: finalize o chamado no portal" + (provaFalta(sv[0], null).length ? " (⚠️ confira: sem foto de depois)" : ""), "atencao");
    }
    return null;
  }
  function pendencias() { return S.obras.map(pendenciaChamado).filter(Boolean); }
  // revisão: chamados lançados, com serviço em aberto, que ainda não foram conferidos no portal (Detalhes nunca colados)
  function semConferir() {
    return S.obras.filter(function (o) {
      return o.chamado && !ehPrefObra(o) && !o.portal && S.serv.some(function (x) { return x.obra_id === o.id && (x.status === "aberto" || x.status === "em_andamento" || x.status === "aguardando"); });
    }).sort(function (a, b) { return dataObra(b) - dataObra(a); });
  }
  function htmlRevisao(lista) {
    if (!lista.length) return "";
    return '<details class="cartao" style="margin:10px 0"><summary><b>🔍 Revisão: ' + lista.length + " chamado" + (lista.length > 1 ? "s lançados ainda não conferidos" : " lançado ainda não conferido") + " no portal</b></summary>" +
      '<p class="peq mudo" style="margin:6px 0">Abra cada um no portal, copie a tela <b>Detalhes</b> e cole na caixa de chamados. O app confere se é da AGE (os que não forem, cancela) e a etapa.</p>' +
      '<div class="peq">' + lista.map(function (o) { return "<b>" + esc(o.chamado) + "</b> " + esc(o.cliente); }).join(" · ") + "</div></details>";
  }
  // etapa do chamado no portal, para o selo
  function etapaPortal(p) {
    if (!p) return null;
    var st = String(p.status || ""), os = String(p.osSit || "");
    if (/finaliz/i.test(st) || /finaliz/i.test(os)) return { txt: "✅ finalizado no portal", cor: "bom" };
    if (/cancel/i.test(st)) return { txt: "✖ chamado cancelado", cor: "critico" };
    if (p.reprovado) return { txt: "⚠️ REPROVADO pela loja" + (p.reprovado.nota !== null && p.reprovado.nota !== undefined ? " · nota " + p.reprovado.nota : ""), cor: "critico" };
    if (p.reclamacao) return { txt: "🚨 RECLAMAÇÃO da loja", cor: "critico" };
    if (/avalia/i.test(st)) return { txt: "⏳ em avaliação pela loja", cor: "atencao" };
    if (/execut/i.test(os)) return { txt: "✔ executado no portal", cor: "bom" };
    // material: requisição de compra da AGE ainda em compra/análise, ou já comprada
    var reqs = (p.req || []).filter(function (r) { return !/cancel/i.test(r.sit); });
    var emCompra = reqs.some(function (r) { return /compra|an[aá]lise|pendente|aberta/i.test(r.sit) || !r.sit; });
    var comprado = reqs.length && reqs.every(function (r) { return /finaliz|entreg|atendid/i.test(r.sit); });
    if (emCompra && !/reprov|cancel/i.test(os)) return { txt: "🛒 " + (/aprov/i.test(os) ? "aprovado · " : "") + "material em compra", cor: "atencao" };
    if (/aprov/i.test(os)) return { txt: "🔧 aprovado" + (comprado ? " · material comprado" : "") + ": executar", cor: "atencao" };
    if (/or[cç]ad/i.test(os)) return { txt: "💲 orçado: aguardando aprovação", cor: "" };
    if (/reprov/i.test(os)) return { txt: "✖ orçamento reprovado", cor: "critico" };
    if (/cancel/i.test(os)) return { txt: "✖ OS cancelada", cor: "critico" };
    if (/pendente/i.test(os)) return { txt: "🧾 OS pendente: orçar", cor: "atencao" };
    if (p.os) return { txt: "OS " + p.os, cor: "" };
    return null;
  }
  function seloPortal(p) {
    var e = etapaPortal(p);
    if (!e) return "";
    return '<span class="selo ' + e.cor + '" title="Situação no portal do cliente">' + esc(e.txt) + "</span>" + (p.valor ? ' <span class="selo">💲 ' + esc(A.dinheiro(p.valor)) + "</span>" : "");
  }
  // junta o que duas colagens (abas diferentes dos Detalhes) disseram do mesmo chamado
  function juntarPortal(velho, novo) {
    if (!novo) return velho || null;
    var r = Object.assign({}, velho || {});
    Object.keys(novo).forEach(function (k) { if (novo[k] !== undefined && !Array.isArray(novo[k])) r[k] = novo[k]; });
    // listas: junta as duas (requisições pelo número, ficando a situação mais nova)
    var req = (r.req || []).map(function (x) { return Object.assign({}, x); });
    (novo.req || []).forEach(function (x) { var e = req.filter(function (y) { return y.n === x.n; })[0]; if (e) { if (x.sit) e.sit = x.sit; } else req.push(Object.assign({}, x)); });
    if (req.length) r.req = req;
    r.outros = (r.outros || []).concat((novo.outros || []).filter(function (x) { return (r.outros || []).indexOf(x) < 0; }));
    if (novo.hist && novo.hist.length) r.hist = novo.hist;
    return r;
  }
  // prestador da AGE no portal do BH: CNPJ, "AGE SOLUCOES..." ou o nome do Antônio
  // prestador desta instalação (config.js → IDENTIDADE: CNPJ e nomes); padrão = AGE. No app de um parceiro vale o CNPJ/nome DELE:
  // chamado/OS em nome de outra firma é "de outro prestador" e sai da caixa.
  var EH_AGE = (function () {
    var id = (A.CFG && A.CFG.IDENTIDADE) || {}, p = [], c = String(id.cnpj || "").replace(/\D/g, "");
    if (c.length === 14) p.push(c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1\\.$2\\.$3"));
    (id.nomes || []).forEach(function (n) { n = String(n).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); if (n) p.push("\\b" + n + "\\b"); });
    if (c === "17134491000166" || !p.length) p.push("17\\.134\\.491", "\\bage\\b", "ant[oô]nio");   // AGE (padrão)
    return new RegExp(p.join("|"), "i");
  })();
  // PDF "CHAMADO MANUTENÇÃO Nº ..." (impressão da tela de um chamado no portal): devolve o mesmo formato da tela Detalhes
  function lerChamadoPdf(texto) {
    var t = String(texto || "").replace(/\r/g, ""), mN = /CHAMADO MANUTEN[CÇ][AÃ]O\s*N[º°o]?\.?\s*(\d+)/i.exec(t);
    if (!mN) return null;
    var ls = t.split("\n").filter(function (x) { return x.trim(); });
    function cels(l) { return String(l || "").trim().split(/\t|\s{2,}/).map(function (x) { return x.trim(); }).filter(Boolean); }
    function achar(rot, a) { for (var i = a || 0; i < ls.length; i++) { var c = cels(ls[i]); if (c.length && semAcento(c[0]).replace(/\s+/g, " ") === rot) return i; } return -1; }
    var SIT = /^(Pendente|Aprovada|Or[cç]ada|Reprovada|Finalizada|Executada|Conclu[ií]da|Cancelada|Em atendimento|Em execu[cç][aã]o)$/i, DIN = /^\d{1,3}(\.\d{3})*,\d{2}$/;
    var p = { outros: [], comentarios: [] }, iC = achar("centro"), iS = achar("solicitante"), iD = achar("descricao"), cC = iC >= 0 ? cels(ls[iC + 1]) : [], cS = iS >= 0 ? cels(ls[iS + 1]) : [];
    // linha do centro: "centro+local | árvore de serviços | prioridade" (3 células) ou com o local separado (4)
    var PRIO = /^(Normal|Alta|Urgente|Baixa|Emergencial|Cr[ií]tica)$/i, prioPdf = cC.filter(function (x) { return PRIO.test(x); })[0] || "";
    var arvPdf = cC.filter(function (x) { return x.indexOf("|") >= 0; })[0] || "", cCl = cC.filter(function (x, k) { return k === 0 || (x !== arvPdf && !PRIO.test(x)); });
    // nome do solicitante cortado cola no do coordenador ("Erica de Jesus Francisca R Gustavo Moreira"): vêm só 3 células; o status é sempre a última
    var cS4 = cS.length >= 4, status = cS4 ? (cS[3] || "") : (cS.length && /^(Em atendimento|Em andamento|Aguardando|Aberto|Novo|Pendente|Finalizado|Cancelado)/i.test(cS[cS.length - 1]) ? cS[cS.length - 1] : "");
    if (iS >= 0 && ls[iS + 2] && /^[a-zà-ú]{3,20}$/.test(ls[iS + 2].trim())) status += " " + ls[iS + 2].trim();   // "Em" + "atendimento" em duas linhas
    // descrição: da linha abaixo do rótulo até "Ordens de serviço"; só a 1ª coluna (as de baixo são totais e datas). A 1ª data é a abertura.
    var dsc = [], abertura = "", i, iO0 = achar("ordens de servico", iD + 1), fimD = iO0 > iD ? Math.min(iO0, iD + 8) : iD + 6;
    for (i = iD + 1; iD >= 0 && i < ls.length && i < fimD; i++) {
      var cd = cels(ls[i]), ix = cd.findIndex(function (x) { return /^(R\$|total |encerramento|\d{2}\/\d{2}\/\d{4}$|\d{1,3}(\.\d{3})*,\d{2}$)/i.test(x); });
      dsc = dsc.concat((ix >= 0 ? cd.slice(0, ix) : cd).filter(function (x) { return !/^[-–]$/.test(x); }));
      var md = ls[i].match(/(\d{2}\/\d{2}\/\d{4})/);
      if (md && !abertura) abertura = md[1];
    }
    var enc = "", iE = ls.findIndex(function (x) { return /encerramento/i.test(x); });
    for (i = iE; iE >= 0 && i < ls.length && i < iE + 3; i++) { var me = ls[i].match(/(\d{2}\/\d{2}\/\d{4})/); if (me && me[1] !== abertura) { enc = me[1]; break; } }
    // totais (R$) e quem avaliou
    var tot = []; for (i = iD + 1; iD >= 0 && i < ls.length && i < iD + 6; i++) { var rr = /R\$\s*(-|\d{1,3}(?:\.\d{3})*,\d{2})/g, mr; while ((mr = rr.exec(ls[i]))) tot.push(mr[1] === "-" ? 0 : A.lerNumero(mr[1])); if (tot.length >= 2) break; }
    if (tot.length) { p.totalOS = tot[0]; if (tot.length > 1) p.totalMat = tot[1]; }
    if (enc) p.finalizado_em = isoDeBR(enc);
    var mAv = /Avaliado por:\s*(.+?)\s+em\s+(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{1,2}:\d{2}))?/i.exec(t);
    if (mAv) p.avaliacao = { nota: null, por: mAv[1].trim(), data: mAv[2], hora: mAv[3] || "", comentario: "" };
    if (arvPdf) p.arvore = arvPdf.replace(/\s*\|\s*/g, " | ");
    if (cS4 && cS[2]) p.atendente = cS[2];
    if (cS4 && cS[1]) p.coordenador = cS[1];
    if (cS[0]) p.solicitante = cS[0];
    if (abertura) p.aberto_em = isoDeBR(abertura);
    // ordens de serviço
    var iO = achar("ordens de servico"), osAge = {}, prest = {}, sitOS = {}, ordem = {};
    for (i = iO + 1; iO >= 0 && i < ls.length; i++) {
      var cl = cels(ls[i]).reduce(function (o, x) { var m = /^(\d{1,3}(?:\.\d{3})*,\d{2})\s+(Pendente|Aprovada|Or[cç]ada|Reprovada|Finalizada|Executada|Conclu[ií]da|Cancelada)$/i.exec(x); return o.concat(m ? [m[1], m[2]] : [x]); }, []);   // "1.500,00 Aprovada" numa célula só
      if (cl.length && /^(total|requisi)/i.test(semAcento(cl[0]))) break;
      if (!cl.length || !/^\d{3,8}$/.test(cl[0]) || cl.length < 3) continue;
      var TIPO_OS = /^(Avulso|Contrato|Or[cç]amento|Emergencial|Preventiv\w*|Corretiv\w*)$/i, junto = /\b(age\s+solu|age\s+manut|17\.134\.491)/i.test(cl[1] || ""),   // usuário e prestador na mesma célula ("Nayara ... R Age Solucoes e Manut Elet e C - (")
        n = cl[0], pr = (junto ? cl[1] : cl[2]) + " " + (/^\(?\d{2}\.\d{3}/.test((ls[i + 1] || "").trim()) ? ls[i + 1].trim() : ""), so = cl.filter(function (x) { return SIT.test(x); }).pop() || "", vs = cl.filter(function (x) { return DIN.test(x); });
      ordem[n] = Number(n); if (so) sitOS[n] = so;
      if (EH_AGE.test(pr) || junto) { var tp = cl.filter(function (x) { return TIPO_OS.test(x); })[0] || ((/\b(Avulso|Contrato|Or[cç]amento|Emergencial|Preventiv\w*|Corretiv\w*)\s*$/i.exec(cl[1] || "") || [])[1]); if (tp) p.osTipo = tp; }
      if (EH_AGE.test(pr)) { osAge[n] = 1; p.os = n; if (vs.length) p.valor = A.lerNumero(vs[vs.length - 1]); }
      else { prest[n] = cl[2]; if (p.outros.indexOf(n) < 0) p.outros.push(n); }
    }
    if (p.os && sitOS[p.os]) p.osSit = sitOS[p.os];
    var vale = function (x) { return !/cancel|reprov/i.test(sitOS[x] || ""); };
    var todas = Object.keys(osAge).concat(p.outros).filter(vale).sort(function (a, b) { return (ordem[a] || 0) - (ordem[b] || 0); }), dono = todas[todas.length - 1];
    if (todas.length) p.outroPrest = "";
    if (dono && !osAge[dono]) p.outroPrest = "OS " + dono + " · " + String(prest[dono] || "outro prestador").replace(/\s*-\s*\(\d[\d./-]*\).*$/, "");
    // requisições de compra (só as da AGE)
    var iR = achar("requisicoes de compra"), reqs = [];
    for (i = iR + 1; iR >= 0 && i < ls.length; i++) {
      var cr = cels(ls[i]);
      if (cr.length && /^gerado/i.test(cr[0])) break;
      if (cr.length >= 2 && /^\d{2,8}$/.test(cr[0]) && /^\d{2}\/\d{2}\/\d{4}$/.test(cr[1])) {
        var blocoR = ls.slice(i, i + 3).join(" ");
        if (EH_AGE.test(blocoR)) reqs.push({ n: cr[0], sit: (blocoR.match(/\b(Finalizada|Pendente|Aprovada|Cancelada|Em atendimento)\b/i) || [])[1] || "", emissao: cr[1], qtde: /^\d{1,5}$/.test(cr[cr.length - 1]) ? Number(cr[cr.length - 1]) : undefined });
      }
    }
    if (reqs.length) p.req = reqs;
    if (status) p.status = status;
    p.lido_em = new Date().toISOString();
    var cod = (String(cC[0] || "").match(/^\s*([LP]?\s*\d{1,5})\b/i) || [])[1] || cC[0] || "", nomeLoja = String(cC[0] || "").replace(/^\s*[LP]?\s*\d{1,5}\s*-?\s*/i, "").trim();
    var sit = p.osSit || "";
    if (/finaliz|cancel/i.test(status)) sit = status;
    var sa = semAcento(dsc.join(" ")), local = cCl[1] || "";
    return { numero: mN[1], data: abertura, loja: String(cod).replace(/\s+/g, ""), prioridade: prioPdf || cC[3] || "",
      desc: [dsc.join(" "), nomeLoja ? "Loja: " + nomeLoja : "", local ? "Local: " + local : "", cS[0] ? "Solicitante: " + cS[0] : "", cS4 && cS[1] ? "Coordenador: " + cS[1] : "", p.os ? "OS da AGE: " + p.os : ""].filter(Boolean).join(" · "),
      situacao: sit, outro: !!p.outroPrest, detalhes: true, portal: p, encerramento: enc,
      cat: /pintura|pintar|parede|piso|alvenaria/.test(sa) && !/tomada|eletric|ilumina|lumin|quadro|disjuntor|cabo|fio/.test(sa) ? "pintura" : "eletrica" };
  }
  // print da tela Detalhes: os rótulos ficam numa linha e os valores na de baixo ("Prioridade Número Status Locais Árvore Abertura Solicitante Centro Coordenador").
  // Reescreve no formato "rótulo / valor", que o resto do leitor já entende.
  function verticalizarDetalhes(t) {
    var ls = t.split("\n"), saida = [], ok = false;
    for (var i = 0; i < ls.length; i++) {
      var l = ls[i].trim();
      if (/^Prioridade\s+N[úu]mero\s+Status\b/i.test(l)) {
        var j = i + 1; while (j < ls.length && !ls[j].trim()) j++;
        var m = (ls[j] || "").trim().match(/^(Normal|Alta|Urgente|Baixa|Emergencial|Cr[ií]tica)\s+(\d{3,8})\s+(.+?)\s+(\d{2}\/\d{2}\/\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)\s+(.+?)\s+(\d{3,4})(?:\s+(.+))?$/i);
        var ms = m && m[3].match(/^(Em atendimento|Em andamento|Aguardando\s+\S+|Aberto|Novo|Pendente|Finalizado|Cancelado)\s+(.*)$/i);
        if (m && ms) {
          var rest = ms[2], k = rest.indexOf("|"), loc = rest, arv = "";
          if (k > 0) { var antes = rest.slice(0, k).trim(), sp = antes.lastIndexOf(" "); loc = sp > 0 ? antes.slice(0, sp).trim() : ""; arv = (sp > 0 ? antes.slice(sp + 1) : antes) + rest.slice(k).replace(/\s+/g, " "); arv = arv.replace(/\s*\|\s*/g, " | ").replace(" | ", " | "); }
          saida.push("Prioridade", m[1], "N\u00famero", m[2], "Status", ms[1], "Status Chamado", ms[1], "Locais", loc, "\u00c1rvore", arv.trim(), "Abertura", m[4], "Solicitante", m[5], "Centro", m[6], "Coordenador", m[7] || "");
          ok = true; i = j; continue;
        }
      }
      if (ok && /^Atendente\s+Motivo\b/i.test(l)) {
        var j2 = i + 1; while (j2 < ls.length && !ls[j2].trim()) j2++;
        var v = (ls[j2] || "").trim(), mo = v.match(/^(.+?)\s+(Outros|Corretiva|Preventiva|[A-ZÀ-Ú][a-zà-ú]+)$/);
        if (mo) { saida.push("Atendente", mo[1], "Motivo", mo[2]); i = j2; continue; }
      }
      saida.push(ls[i]);
    }
    return ok ? saida.join("\n") : t;
  }
  function lerChamado(texto) {
    var t = verticalizarDetalhes(String(texto || "").replace(/\r/g, ""));
    var pdfCh = lerChamadoPdf(t); if (pdfCh && pdfCh.numero) return pdfCh;   // PDF "CHAMADO MANUTENÇÃO Nº ..."
    // tela "Detalhes" do portal: rótulo numa linha e valor na linha seguinte
    var ls = t.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    function campo(rot) {
      for (var i = 0; i < ls.length - 1; i++) if (semAcento(ls[i]) === rot) return ls[i + 1];
      return "";
    }
    // a página da lista traz o filtro "Número / 0 ... Centro / Selecione uma opção": isso não é a tela Detalhes
    if (/^\d*[1-9]\d*$/.test(campo("numero")) && /^[a-z]?\s*\d/i.test(campo("centro"))) {
      var p = lerPortal(t, ls, campo("status chamado"));
      // comentários do histórico (sem as linhas automáticas do portal)
      var histTxt = p.comentarios.join(" / ");
      if (histTxt.length > 500) histTxt = histTxt.slice(0, 500) + "…";
      var dsc = campo("descricao"), loc = campo("locais"), desc = [dsc, loc ? "Local: " + loc : "", campo("solicitante") ? "Solicitante: " + campo("solicitante") : "",
        campo("coordenador") ? "Coordenador: " + campo("coordenador") : "", p.os ? "OS da AGE: " + p.os : "", histTxt ? "Histórico: " + histTxt : ""].filter(Boolean).join(" · ");
      var sa = semAcento(dsc), stCh = campo("status chamado"), sitOS = p.osSit || "";
      if (/finaliz|cancel/i.test(stCh)) sitOS = stCh;
      if (problemaPortal(p)) sitOS = "";   // reprovado ou reclamação: tem que voltar lá, não é "já executado"
      delete p.comentarios;
      if (campo("atendente")) p.atendente = campo("atendente");
      if (campo("coordenador")) p.coordenador = campo("coordenador");
      if (campo("solicitante")) p.solicitante = campo("solicitante");
      if (campo("arvore")) p.arvore = campo("arvore");
      if (isoDeBR(campo("abertura"))) p.aberto_em = isoDeBR(campo("abertura"));
      if (/finaliz/i.test(stCh) && !p.finalizado_em) { var dUlt = p.avaliacao && p.avaliacao.data ? p.avaliacao.data : ((p.hist || []).filter(function (x) { return x.d; }).pop() || {}).d; if (dUlt) p.finalizado_em = isoDeBR(dUlt); }
      return { numero: campo("numero").replace(/\D/g, ""), data: campo("abertura"), loja: campo("centro"), prioridade: campo("prioridade"), desc: desc,
        situacao: sitOS, outro: !!p.outroPrest, detalhes: true, portal: p,
        cat: /pintura|pintar|parede|piso|alvenaria/.test(sa) && !/tomada|eletric|ilumina|lumin|quadro|disjuntor|cabo|fio/.test(sa) ? "pintura" : "eletrica" };
    }
    var m = t.match(/(\d{3,8})\s*[-–]\s*(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{1,2}:\d{2}))?/);
    var ml = t.match(/\bL\s*0*(\d{1,4})\b(?:\s*[-–]\s*([A-Za-zÀ-ú]+))?/);
    var linhas = t.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var desc = linhas.filter(function (x) { return x.indexOf("|") >= 0; }).join(" ") ||
      linhas.filter(function (x) { return !(m && x.indexOf(m[1]) >= 0) && !(ml && /^L\s*\d/.test(x)); }).join(" ");
    var semAc = semAcento(desc);
    var cat = /pintura|civil|alvenaria|parede|piso/.test(semAc) && !/eletric|gerador|ilumina|tomada|quadro|disjuntor/.test(semAc) ? "pintura" : "eletrica";
    return { numero: m ? m[1] : "", data: m ? m[2] + (m[3] ? " " + m[3] : "") : "", loja: ml ? ml[1] : "", prioridade: ml && ml[2] ? ml[2] : "", desc: desc.replace(/\s+/g, " ").trim(), cat: cat };
  }
  // centro do cliente -> loja cadastrada. "L320"/"320" = loja; "P623" = posto
  function lojaPorCodigo(cod) {
    var t = String(cod || "").trim().toUpperCase(), pre = (t.match(/^[A-Z]/) || [""])[0], n = parseInt(t.replace(/\D/g, ""), 10);
    if (isNaN(n)) return null;
    var tipo = pre === "P" ? "posto" : pre === "L" || !pre ? "loja" : null;
    if (!tipo) return null;
    for (var i = 0; i < S.lojas.length; i++) {
      var l = S.lojas[i];
      if ((l.tipo || "loja") === tipo && parseInt(String(l.codigo || "").replace(/\D/g, ""), 10) === n) return l;
    }
    return null;
  }
  // lista copiada do portal (Meus chamados ou Ordens de serviço): uma linha por chamado
  // lista "Ordens de serviço" do portal (só OS da AGE): nº da OS, nº do chamado, prioridade, emissão, centro,
  // solicitante, tipo, coordenador, valor negociado e situação — cada OS ocupa várias linhas
  function lerListaOS(t) {
    var re = /(?:^|\n)\s*(\d{3,8})[\t ]*\n\s*(\d{3,8})[\t ]*\n\s*(Normal|Alta|Urgente|Baixa|Emergencial|Cr[ií]tica)?[\t ]*\n?\s*(\d{2}\/\d{2}\/\d{4})\t+((?:[LP]\s*)?\d{1,4})\t([^\n]*)\n\s*([A-Za-zÀ-ú][A-Za-zÀ-ú ]{2,30})/g, m, r = [], vistos = {};
    while ((m = re.exec(t))) {
      if (vistos[m[2]]) continue;
      vistos[m[2]] = 1;
      var cel = m[6].split("\t").map(function (x) { return x.trim(); }), valor = cel.filter(function (x) { return /^\d{1,3}(\.\d{3})*,\d{2}$/.test(x); }).pop();
      var sit = m[7].trim(), portal = { os: m[1], osSit: sit, outros: [], lido_em: new Date().toISOString() };
      if (valor) portal.valor = A.lerNumero(valor);
      if (/finaliz/i.test(sit)) portal.status = "Finalizado";
      r.push({ numero: m[2], data: m[4], centro: m[5].replace(/\s/g, ""), prioridade: m[3] || "", situacao: sit, portal: portal });
    }
    return r;
  }
  function lerListaChamados(texto) {
    var vistos = {}, t = String(texto || "");
    var listaOS = lerListaOS(t.replace(/\r/g, ""));
    if (listaOS.length) return listaOS;
    // página de uma loja só: o centro vem apenas no título ("0320 - VIA MINERIO - Loja") e as linhas não repetem o centro
    var tit = t.match(/^\s*0*(\d{3,4})\s*-\s*[^\n]{2,80}?\s*-\s*Loja\b/i), padrao = tit ? "L" + tit[1] : "";
    // abas do portal com data no fim da linha: "Encerramento" = Finalizados; "Cancelamento" = Cancelados
    var modo = /\bEncerramento\b/i.test(t) ? "fin" : /\bCancelamento\b/i.test(t) ? "canc" : "";
    var porLinha = lerLinhas(t.split(/\n+/), padrao, modo);
    if (porLinha.length >= 2 || (padrao && porLinha.length)) return porLinha;
    // tabela copiada com uma célula por linha: junta cada chamado a partir da data de abertura
    vistos = {};
    var blocos = t.split(/(?=\b(?:Normal|Alta|Urgente|Baixa|Emergencial|Cr[ií]tica)\b\s+\d{2}\/\d{2}\/\d{4})/i).map(function (b) { return b.replace(/\s+/g, " "); });
    if (lerLinhas(blocos).length < 2) blocos = t.split(/(?=^\s*\d{2}\/\d{2}\/\d{4}\s*\n\s*\d{3,8}\s*$)/m).map(function (b) { return b.replace(/\s+/g, " "); });
    return lerLinhas(blocos, padrao, modo);
  }
  function lerLinhas(linhas, padrao, modo) {
    var vistos = {};
    return linhas.map(function (linha) {
      var md = linha.match(/(\d{2}\/\d{2}\/\d{4})/), mc = linha.match(/\b([LP])\s*0*(\d{1,4})\b/);
      // lista do portal em que o centro vem só em números no fim da linha ("... Carlos Alves de Oliveira  0711"): é uma loja (L)
      if (md && !mc) { var mf = linha.slice(md.index + md[0].length).match(/\s0*(\d{3,4})\s*$/); if (mf) mc = { 0: "L" + mf[1], 1: "L", 2: mf[1], index: linha.length - mf[0].length + 1 }; }
      // aba Finalizados/Cancelados: "... Atendente  0086  04/12/2025" (centro só em números, depois a data de encerramento)
      if (md && !mc) { var base = md.index + md[0].length, m2 = linha.slice(base).match(/\s(\d{3,4})\s+(\d{2}\/\d{2}\/\d{4})\s*$/); if (m2) mc = { 0: m2[1], 1: "L", 2: String(Number(m2[1])), index: base + m2.index + 1 }; }
      if (md && !mc && padrao) mc = { 0: padrao, 1: "L", 2: padrao.slice(1), index: linha.length };   // centro do título da página
      if (!md || !mc) return null;
      var antes = linha.slice(0, md.index), depois = linha.slice(md.index + md[0].length);
      var num = (depois.match(/^\D*?\b(\d{3,8})\b/) || [])[1];
      if (!num) { var nums = antes.match(/\b\d{3,8}\b/g) || []; num = nums[nums.length - 1]; }
      if (!num || vistos[num]) return null;
      vistos[num] = true;
      var prio = (linha.match(/\b(Normal|Alta|Urgente|Baixa|Emergencial|Cr[ií]tica)\b/i) || [])[1] || "";
      var sit = (linha.match(/\b(Pendente|Or[cç]ada|Aprovada|Finalizada|Executada|Conclu[ií]da|Cancelada|Em atendimento|Em execu[cç][aã]o)\b/i) || [])[1] || "";
      // aba Finalizados: tem a data de encerramento depois do centro
      // aba Finalizados: a data de encerramento vem depois do centro (vira a data do fechamento do mês)
      var mfim = linha.slice(mc.index + mc[0].length).match(/(\d{2}\/\d{2}\/\d{4})/), item = { numero: num, data: md[1], centro: mc[1] + mc[2], prioridade: prio, situacao: sit };
      if (!sit && mfim && modo === "canc") item.situacao = "Cancelada";
      else if (!sit && mfim) { item.situacao = "Finalizado"; item.portal = { status: "Finalizado", finalizado_em: isoDeBR(mfim[1]), outros: [], lido_em: new Date().toISOString() }; }
      return item;
    }).filter(Boolean);
  }
  // ---- caixa de chamados: junta várias colagens (páginas da lista, telas de detalhes), organiza e só então lança ----
  var CHAVE_CAIXA = "age_caixa_chamados", caixaMem = null;
  function lerCaixa() {
    if (caixaMem) return caixaMem;
    try { caixaMem = JSON.parse(localStorage.getItem(CHAVE_CAIXA) || "[]"); } catch (e) { caixaMem = []; }
    return caixaMem;
  }
  function gravarCaixa(l) { caixaMem = l; try { localStorage.setItem(CHAVE_CAIXA, JSON.stringify(l)); } catch (e) { /* sem armazenamento: fica só na memória */ } }
  // junta na caixa: mesmo nº = mesmo chamado (completa o que faltava, não duplica)
  // chamado aberto antes da data de corte (config CHAMADOS_DESDE) e que ainda não está no app: retroativo, não entra
  function corteChamados() { return (A.CFG && A.CFG.CHAMADOS_DESDE) || ""; }
  function retroativo(c) {
    var d = isoDeBR(c.data), corte = corteChamados();
    if (/finaliz/i.test(c.situacao || "")) return false;   // finalizado no portal: entra para ser registrado no histórico (Executados)
    return !!(corte && d && d < corte && !liberados()[c.numero] && !S.obras.some(function (o) { return o.chamado === c.numero; }));
  }
  // chamados anteriores ao corte que o dono mandou incluir mesmo assim (ex.: PDF das OS pendentes/aprovadas)
  var CHAVE_LIB = "age_chamados_liberados";
  function liberados() { try { return JSON.parse(localStorage.getItem(CHAVE_LIB) || "{}") || {}; } catch (e) { return {}; } }
  function liberar(lista) { var l = liberados(); lista.forEach(function (c) { l[c.numero] = 1; }); try { localStorage.setItem(CHAVE_LIB, JSON.stringify(l)); } catch (e) { /* sem armazenamento: vale só agora */ } }
  function centroLixo(c) {
    var t = String((c && (c.centro || c.loja)) || "") + " " + String((c && c.desc) || "").slice(0, 80);
    return /selecione\s+uma\s+op/i.test(t) || /^\s*0+\s*$/.test(String((c && (c.centro || c.loja)) || "x"));
  }
  function juntarNaCaixa(itens) {
    var cx = lerCaixa().slice().filter(function (c) { return !retroativo(c); }), novos = 0, atual = 0, antigos = 0, listaNovos = [], listaAntigos = [];
    itens.forEach(function (it) {
      if (!/^\d*[1-9]\d*$/.test(String(it.numero || ""))) return;
      if (centroLixo(it)) return;   // filtro da página do portal ("0 Centro / Selecione uma opção"), não é chamado
      if (retroativo(it)) { antigos++; listaAntigos.push(it); return; }
      var ex = cx.filter(function (c) { return c.numero === it.numero; })[0];
      var limpo = {}; Object.keys(it).forEach(function (k) { if (it[k] !== "" && it[k] !== null && it[k] !== undefined && it[k] !== false) limpo[k] = it[k]; });
      if (ex) {
        var pv = juntarPortal(ex.portal, it.portal);
        // a aba Ordens de serviço não traz os comentários: não troca uma descrição mais completa
        if (limpo.desc && /Histórico:/.test(ex.desc || "") && !/Histórico:/.test(limpo.desc)) delete limpo.desc;
        Object.assign(ex, limpo);
        if (pv) ex.portal = pv;
        if (problemaPortal(pv)) ex.situacao = "";
        if (it.outro === false && it.detalhes) ex.outro = false;
        atual++;
      }
      else { var nv = Object.assign({ marcado: null }, limpo); cx.push(nv); novos++; listaNovos.push(nv); }
    });
    gravarCaixa(cx);
    return { novos: novos, atual: atual, antigos: antigos, listaNovos: listaNovos, listaAntigos: listaAntigos };
  }
  // situação do item na caixa: já lançado, ignorado (com motivo) ou pronto
  // palavras que identificam o pedido ("ventiladores" -> "ventil"), sem as que aparecem em quase todo chamado
  var PALAVRA_COMUM = /^(solici|instal|servic|favor|necess|precis|estamo|fazer|orcame|orcar|verifi|manute|urgent|quanta|materi|execuc|horas|setor|local|loja|para|dentr|todos|todas|esta|estao|nesse|nessa|ainda|outro|outra|sendo|tambe|pois)/;
  function chavesPedido(t) {
    var r = [];
    semAcento(String(t || "").split(" · ")[0].replace(/^Chamado nº[^\n]*\n?/, "")).split(/[^a-z0-9]+/).forEach(function (w) {
      if (w.length < 5 || /^\d+$/.test(w)) return;
      var k = w.slice(0, 6);
      if (!PALAVRA_COMUM.test(k) && r.indexOf(k) < 0) r.push(k);
    });
    return r;
  }
  // serviço já cadastrado na mesma loja, sem nº de chamado, pedindo a mesma coisa (lançado à mão antes do chamado)
  function servicoParecido(c) {
    var l = lojaPorCodigo(c.centro || c.loja), ch = chavesPedido(c.desc);
    if (!l || !ch.length) return null;
    var achou = null;
    S.obras.forEach(function (o) {
      if (achou || o.loja_id !== l.id || o.chamado) return;
      S.serv.forEach(function (x) {
        if (achou || x.obra_id !== o.id || x.status === "cancelado") return;
        var cx = chavesPedido(x.descricao);
        if (ch.some(function (k) { return cx.indexOf(k) >= 0; })) achou = { obra: o, serv: x };
      });
    });
    return achou;
  }
  function avaliarItem(c) {
    if (S.obras.some(function (o) { return o.chamado === c.numero; })) {
      if (c.outro && c.detalhes) return { ja: true, atualizar: true, naoAge: true, txt: "✖ lançado no app, mas não pertence à AGE", cor: "critico" };
      return c.desc && c.detalhes ? { ja: true, atualizar: true, txt: "já lançado · descrição nova", cor: "atencao" } : { ja: true, txt: "já lançado", cor: "" };
    }
    if (c.outro) return { ignorar: true, txt: "OS de outro prestador", cor: "critico" };
    if (c.situacao && /or[cç]ad|finaliz|execut|conclu|cancel/i.test(c.situacao)) return { ignorar: true, txt: "já " + c.situacao.toLowerCase(), cor: "critico" };
    var par = servicoParecido(c);
    if (par) return { dup: par, txt: "⚠️ parece repetido: já existe na loja “" + resumoServ(par.serv, 50) + "” (" + A.STATUS[par.serv.status] + ")", cor: "critico" };
    return { ok: true, txt: lojaPorCodigo(c.centro || c.loja) ? "novo" : "novo · loja não cadastrada", cor: lojaPorCodigo(c.centro || c.loja) ? "bom" : "atencao" };
  }
  // apaga (sem perguntar) as obras de chamados cancelados e guarda um registro do que foi apagado neste aparelho
  function apagarCancelados(lista) {
    if (!lista.length) return Promise.resolve();
    var ids = lista.map(function (g) { return g.o.id; });
    return q(sb.from("obras").delete().in("id", ids)).then(function () {
      S.serv = S.serv.filter(function (x) { return ids.indexOf(x.obra_id) < 0; });
      S.obras = S.obras.filter(function (o) { return ids.indexOf(o.id) < 0; });
      try {
        var reg = JSON.parse(localStorage.getItem("age_chamados_apagados") || "[]");
        lista.forEach(function (g) { reg.unshift({ em: new Date().toISOString(), chamado: g.o.chamado, cliente: g.o.cliente, motivo: g.motivo || "cancelado no portal" }); });
        localStorage.setItem("age_chamados_apagados", JSON.stringify(reg.slice(0, 300)));
      } catch (e) { /* sem armazenamento: só não guarda o registro */ }
    });
  }
  // 🚫 Cancelado no portal 360 = referência: o app obedece. Sem serviço executado: apaga (como antes). Com serviço concluído ou OS "Executada":
  // o serviço é marcado como CANCELADO (sai das listas, contagens e do que se fatura; o histórico fica) e o dono é AVISADO na tela Hoje.
  // Registro auditável em app_config "cancelados_portal" = {hist:[{em, chamado, cliente, os, valor, osSit, acao, aviso, visto}]}
  var CH_CP = "cancelados_portal", cpExiste = false;
  function cpLer() {
    return Promise.resolve(sb.from("app_config").select("*").eq("chave", CH_CP)).then(function (r) {
      var c = !r.error && r.data && r.data[0]; cpExiste = !!c; return c && c.valor && c.valor.hist ? c.valor.hist : [];
    }).catch(function () { return []; });
  }
  function cpGravar(hist) {
    var d = { valor: { hist: hist.slice(-1000) }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(cpExiste ? sb.from("app_config").update(d).eq("chave", CH_CP) : sb.from("app_config").insert(Object.assign({ chave: CH_CP }, d)))
      .then(function (r) { if (r && r.error) throw r.error; cpExiste = true; });
  }
  var MARCA_CANC = "CANCELADO NO PORTAL 360";
  var cpEmCurso = {};
  function retirarCancelados(lista) {
    // o mesmo chamado pode chegar por dois caminhos (Detalhes/PDF e resumo da lista): processa uma vez só
    lista = lista.filter(function (g) {
      if (cpEmCurso[g.o.id] || !S.obras.some(function (o) { return o.id === g.o.id; })) return false;
      var sv = S.serv.filter(function (x) { return x.obra_id === g.o.id; });
      if (sv.length && sv.every(function (x) { return x.status === "cancelado" && String(x.descricao || "").indexOf(MARCA_CANC) >= 0; })) return false;
      cpEmCurso[g.o.id] = 1; return true;
    });
    if (!lista.length) return Promise.resolve({ soft: [], apagados: [] });
    var agora = new Date().toISOString(), dia = new Date().toLocaleDateString("pt-BR"), apagar = [], soft = [], regs = [];
    lista.forEach(function (g) {
      var o = g.o, sv = S.serv.filter(function (x) { return x.obra_id === o.id; }), pv = juntarPortal(o.portal, g.c && g.c.portal) || o.portal || {};
      var exec = sv.some(function (x) { return x.status === "concluido"; }) || /execut|finaliz|conclu/i.test(pv.osSit || "");
      var reg = { em: agora, chamado: o.chamado, cliente: o.cliente || "", os: pv.os || "", valor: pv.valor || 0, osSit: pv.osSit || "", acao: exec ? "cancelado" : "apagado", aviso: exec, visto: false };
      regs.push(reg);
      (exec ? soft : apagar).push({ o: o, c: g.c, sv: sv, pv: pv, reg: reg, motivo: g.motivo });
    });
    var tarefas = soft.map(function (g) {
      var linha = "✖ " + dia + ": " + MARCA_CANC + (g.pv.os ? " (OS " + g.pv.os + (g.pv.osSit ? " " + g.pv.osSit : "") + (g.pv.valor ? " · " + A.dinheiro(g.pv.valor) : "") + ")" : "") + ". Retirado do sistema; o portal é a referência.";
      return Promise.all(g.sv.filter(function (x) { return x.status !== "cancelado"; }).map(function (x) {
        return q(sb.from("servicos").update({ status: "cancelado", descricao: String(x.descricao || "") + (String(x.descricao || "").indexOf(MARCA_CANC) < 0 ? "\n" + linha : "") }).eq("id", x.id).select().single()).then(function (n) { trocar(S.serv, n); });
      })).then(function () {
        if (!g.c || !g.c.portal) return;
        return q(sb.from("obras").update({ portal: g.pv }).eq("id", g.o.id).select().single()).then(function (n) { trocar(S.obras, n); }).catch(function () { return null; });
      });
    });
    return Promise.all(tarefas).then(function () { return apagarCancelados(apagar.map(function (g) { return { o: g.o, motivo: g.motivo || "cancelado no portal" }; })); })
      .then(function () { return cpLer(); }).then(function (h) { return cpGravar(h.concat(regs)); }).catch(function () { return null; })
      .then(function () {
        if (soft.length) A.avisar("⚠️ " + soft.length + " chamado(s) CANCELADO(S) no portal 360 já tinham serviço executado: retirados do sistema. Veja o aviso na tela Hoje.", "erro");
        return { soft: soft, apagados: apagar };
      });
  }
  function avisoCanceladosPortal(el) {
    if (!el) return;
    cpLer().then(function (h) {
      var l = h.filter(function (x) { return x.aviso && !x.visto; });
      if (!l.length) { el.innerHTML = ""; return; }
      var tot = l.reduce(function (t, x) { return t + (Number(x.valor) || 0); }, 0);
      el.innerHTML = '<div class="aviso erro" style="margin-bottom:12px"><b>⚠️ ' + l.length + " chamado" + (l.length > 1 ? "s" : "") + " CANCELADO" + (l.length > 1 ? "S" : "") + " no portal 360 com serviço já executado</b> (retirado" + (l.length > 1 ? "s" : "") + " do sistema)" +
        l.map(function (x) { return '<div class="peq" style="margin:4px 0">• <b>' + esc(x.chamado) + "</b> " + esc(x.cliente) + (x.os ? " · OS " + esc(x.os) + " " + esc(x.osSit) : "") + (x.valor ? " · <b>" + A.dinheiro(x.valor) + "</b>" : "") + "</div>"; }).join("") +
        '<div class="peq">' + (tot ? "Total: <b>" + A.dinheiro(tot) + "</b>. " : "") + "O portal manda: o serviço ficou como cancelado no app (histórico guardado). Confirme com o coordenador se esse serviço será pago.</div>" +
        '<div class="acoes"><button class="peq" id="cp-ok">✔ Entendi</button></div></div>';
      $("#cp-ok", el).onclick = function () {
        cpLer().then(function (h2) { h2.forEach(function (x) { if (x.aviso) x.visto = true; }); return cpGravar(h2); }).then(function () { el.innerHTML = ""; }).catch(falhou);
      };
    });
  }
  function txtApagados(lista) { return lista.map(function (g) { return esc(g.o.chamado) + " (" + esc(g.o.cliente || "") + ")"; }).join(", "); }
  // lista do portal com situação: cancelados saem da caixa (e, se já estavam no app sem serviço concluído, são apagados depois de você confirmar);
  // finalizados são informados (os que estão abertos no app já foram marcados como concluídos acima)
  function resumoPortal(itens, msg, redesenhar) {
    var canc = itens.filter(function (c) { return /cancel/i.test(c.situacao || ""); });
    var fin = itens.filter(function (c) { return !/cancel/i.test(c.situacao || "") && /finaliz|execut|conclu/i.test(c.situacao || ""); });
    if (!canc.length && !fin.length) return;
    var obrasDe = function (c) { return S.obras.filter(function (o) { return o.chamado === c.numero; }); };
    var lista = function (ls) { return ls.map(function (c) { return esc(c.numero); }).join(", "); };
    var html = "";
    if (canc.length) {
      gravarCaixa(lerCaixa().filter(function (c) { return !canc.some(function (x) { return x.numero === c.numero; }); }));
      var apagar = [];
      canc.forEach(function (c) { obrasDe(c).forEach(function (o) { apagar.push({ o: o, c: c, motivo: "cancelado no portal" }); }); });
      html += '<div class="peq" style="margin-top:6px">🗑 <b>' + canc.length + " cancelado" + (canc.length > 1 ? "s" : "") + " no portal</b> (" + lista(canc) + "): saíram da caixa" +
        (apagar.length ? "; <b>" + apagar.length + " estava" + (apagar.length > 1 ? "m" : "") + " lançado" + (apagar.length > 1 ? "s" : "") + " no app</b> (retirado" + (apagar.length > 1 ? "s" : "") + ")." : "; nenhum estava lançado no app.") + "</div>";
      if (apagar.length) {
        retirarCancelados(apagar).then(function (r) {
          if (!r) return;
          A.avisar("🗑 " + apagar.length + " chamado(s) cancelado(s) no portal retirado(s) do app.", "ok");
          if (msg) msg.insertAdjacentHTML("beforeend", '<div class="peq">🗑 <b>Retirados do app (cancelados no portal):</b> ' + txtApagados(apagar) + ".</div>" +
            (r.soft.length ? '<div class="aviso erro peq">⚠️ Já tinham serviço executado (ficaram como cancelados, com aviso na tela Hoje): ' + txtApagados(r.soft) + ".</div>" : ""));
          redesenhar();
        }).catch(falhou);
      }
    }
    if (fin.length) {
      var noApp = fin.filter(function (c) { return obrasDe(c).length; }), fora = fin.filter(function (c) { return !obrasDe(c).length; });
      var foraAnt = fora.filter(retroativo), foraCx = fora.filter(function (c) { return !retroativo(c); });
      html += '<div class="peq" style="margin-top:6px">✅ <b>' + fin.length + " finalizado" + (fin.length > 1 ? "s" : "") + " no portal</b> (" + lista(fin) + ")" +
        (noApp.length ? ": " + noApp.length + " já estava" + (noApp.length > 1 ? "m" : "") + " no app (os abertos foram marcados como concluídos)" : "") +
        (foraCx.length ? (noApp.length ? "; " : ": ") + foraCx.length + " não " + (foraCx.length > 1 ? "estão" : "está") + " no app: use <b>📥 Registrar finalizados no histórico</b> abaixo" : "") +
        (foraAnt.length ? ((noApp.length || foraCx.length) ? "; " : ": ") + foraAnt.length + " (" + lista(foraAnt) + ") " + (foraAnt.length > 1 ? "são anteriores" : "é anterior") + " a " + esc(A.dataSimples(corteChamados())) + " e " + (foraAnt.length > 1 ? "ficaram" : "ficou") + " de fora" : "") + ".</div>";
    }
    if (msg) msg.insertAdjacentHTML("beforeend", html);
  }
  // 🧹 limpeza: lê a lista do portal de novo (todas as páginas que você colar), compara com o que está lançado no app e apaga os cancelados
  function limparChamados() {
    var lidos = {};   // nº do chamado -> item lido do portal
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Cole aqui <b>a lista completa</b> de <b>Ordens de serviço</b> do portal (cada página, com Ctrl+C na tabela), mesmo que os chamados já estejam lançados. ' +
      "O app compara com o que está no app e <b>retira sozinho</b> o que foi <b>cancelado no portal</b> (o portal é a referência). Se já havia serviço <b>executado</b>, ele fica como cancelado e você é avisado na tela Hoje.</p>" +
      '<textarea id="lp-txt" rows="3" placeholder="Cole aqui (Ctrl+V)"></textarea><div id="lp-msg" class="peq" style="margin:4px 0"></div><div id="lp-res"></div>',
      { titulo: "🧹 Limpar chamados cancelados", larga: true });
    var el = j.el;
    function obrasComServicos(o) { return S.serv.filter(function (x) { return x.obra_id === o.id; }); }
    function candidatos() {
      var r = [], vistos = {};
      Object.keys(lidos).forEach(function (n) {
        if (!/cancel/i.test(lidos[n].situacao || "")) return;
        S.obras.filter(function (o) { return o.chamado === n; }).forEach(function (o) {
          var sv = obrasComServicos(o), feito = sv.some(function (x) { return x.status === "concluido"; });
          vistos[o.id] = 1; r.push({ o: o, motivo: "cancelado no portal", feito: feito });
        });
      });
      // já marcados como cancelados no app (todos os serviços da obra cancelados)
      S.obras.forEach(function (o) {
        if (vistos[o.id] || !o.chamado) return;
        var sv = obrasComServicos(o);
        if (sv.length && sv.every(function (x) { return x.status === "cancelado"; }) && !sv.some(function (x) { return String(x.descricao || "").indexOf(MARCA_CANC) >= 0; })) { vistos[o.id] = 1; r.push({ o: o, motivo: "já cancelado no app", feito: false }); }
      });
      return r;
    }
    function desenhar() {
      var ls = Object.keys(lidos).map(function (n) { return lidos[n]; });
      var canc = ls.filter(function (c) { return /cancel/i.test(c.situacao || ""); }), fin = ls.filter(function (c) { return /finaliz/i.test(c.situacao || ""); });
      var noApp = canc.filter(function (c) { return S.obras.some(function (o) { return o.chamado === c.numero; }); });
      var cand = candidatos();
      $("#lp-msg", el).innerHTML = ls.length ? '<span class="selo bom">✔ ' + ls.length + " chamado(s) lido(s)</span> · 🗑 " + canc.length + " cancelado(s) no portal (" + noApp.length + " lançado(s) no app) · ✅ " + fin.length + " finalizado(s)" : "";
      if (!cand.length) { $("#lp-res", el).innerHTML = '<div class="cartao vazio">' + (ls.length ? "Nada para limpar: nenhum chamado cancelado está lançado no app." : "Cole a lista do portal acima. Se houver serviços já marcados como cancelados no app, eles aparecem aqui.") + "</div>"; return; }
      $("#lp-res", el).innerHTML = '<div class="tabela-caixa"><table><thead><tr><th></th><th>Chamado</th><th>Cliente</th><th>Situação</th></tr></thead><tbody>' +
        cand.map(function (g) {
          return '<tr><td><input type="checkbox" data-lp="' + esc(g.o.id) + '" checked></td><td><b>' + esc(g.o.chamado) + "</b></td><td>" + esc(g.o.cliente || "") + '</td><td class="peq">' + esc(g.motivo) +
            (g.feito ? ' · <b>tinha serviço concluído: fica como cancelado, com aviso</b>' : "") + "</td></tr>";
        }).join("") + '</tbody></table></div><div class="acoes"><button class="perigo" id="lp-apagar">🗑 Apagar os marcados</button></div>';
      $("#lp-apagar", el).onclick = function () {
        var ids = $$("[data-lp]", el).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.lp; });
        if (!ids.length) { A.avisar("Marque o que quer apagar.", "erro"); return; }
        if (!A.confirmar("Apagar " + ids.length + " serviço(s) cancelado(s)?\n\nO serviço e as partes dele são apagados (os registros de ponto e as fotos continuam guardados). Não vai para a lixeira.")) return;
        var b = this; A.ocupado(b, true, "Apagando...");
        retirarCancelados(candidatos().filter(function (g) { return ids.indexOf(g.o.id) >= 0; })).then(function () {
          gravarCaixa(lerCaixa().filter(function (c) { return !canc.some(function (x) { return x.numero === c.numero; }); }));
          A.avisar("🗑 " + ids.length + " serviço(s) apagado(s).", "ok"); j.fechar(); rota();
        }).catch(function (e) { A.ocupado(b, false); falhou(e); });
      };
    }
    $("#lp-txt", el).oninput = function () {
      var t = this.value; if (!t.trim()) return;
      var it = lerListaChamados(t.replace(/\r/g, ""));
      this.value = "";
      if (!it.length) { $("#lp-msg", el).innerHTML = '<span class="selo critico">não reconheci chamados neste texto</span>'; return; }
      it.forEach(function (c) { lidos[c.numero] = Object.assign(lidos[c.numero] || {}, c); });
      // cancelado no portal (ou já cancelado no app) e sem serviço concluído: apaga sozinho
      var auto = candidatos();
      var cancLidos = Object.keys(lidos).filter(function (n) { return /cancel/i.test(lidos[n].situacao || ""); });
      if (!auto.length) { desenhar(); return; }
      retirarCancelados(auto.map(function (g) { return { o: g.o, c: lidos[g.o.chamado], motivo: g.motivo }; })).then(function () {
        gravarCaixa(lerCaixa().filter(function (c) { return cancLidos.indexOf(c.numero) < 0; }));
        desenhar();
        $("#lp-msg", el).insertAdjacentHTML("beforeend", '<div class="peq" style="margin-top:4px">🗑 <b>' + auto.length + " apagado" + (auto.length > 1 ? "s" : "") + " automaticamente:</b> " + txtApagados(auto) + ".</div>");
        A.avisar("🗑 " + auto.length + " cancelado(s) apagado(s) do app.", "ok"); rota();
      }).catch(falhou);
    };
    desenhar();
  }
  function importarChamado(inicial) {
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Cole aqui quantas vezes quiser: <b>cada página</b> de <b>Meus chamados</b> ou de <b>Ordens de serviço</b> (selecione a tabela e Ctrl+C) ' +
      "e a tela <b>Detalhes</b> de um chamado (completa a descrição). Tudo vai para a caixa abaixo, sem repetir. Depois confira e lance.</p>" +
      (corteChamados() ? '<p class="peq mudo" style="margin:0 0 4px">⏭ Só entram chamados abertos a partir de <b>' + esc(A.dataSimples(corteChamados())) + "</b> (os retroativos são ignorados; os que já estão no app continuam sendo atualizados).</p>" : "") +
      '<div class="acoes" style="margin:0 0 6px"><button class="peq" id="ch-pdf">📄 Ler PDF das OS do portal</button> <button class="peq" id="ch-limpar">🧹 Limpar cancelados</button><input type="file" id="ch-pdf-arq" accept=".pdf,application/pdf" multiple class="oculto"><span class="peq mudo">arquivo “Consulta de ordens de serviço” exportado do portal</span></div>' +
      '<textarea id="ch-txt" rows="3" placeholder="Cole aqui (Ctrl+V)"></textarea><div id="ch-msg" class="peq" style="margin-top:4px"></div><div id="cx-rev"></div><div id="cx"></div>',
      { titulo: "📋 Chamados do BH", larga: true, aoFechar: function () { if (/^(servicos|executados)$/.test(location.hash.slice(1))) rota(); } });
    var el = j.el;
    if (lerCaixa().some(retroativo)) gravarCaixa(lerCaixa().filter(function (c) { return !retroativo(c); }));   // retroativos que já estavam na caixa saem
    // PDF exportado do portal (uma OS por linha): entra na mesma caixa; os abertos antes do corte só entram se você confirmar
    $("#ch-limpar", el).onclick = function () { j.fechar(); limparChamados(); };
    $("#ch-pdf", el).onclick = function () { $("#ch-pdf-arq", el).value = ""; $("#ch-pdf-arq", el).click(); };
    $("#ch-pdf-arq", el).onchange = function (ev, arqs) {
      var fs = arqs || Array.prototype.slice.call(this.files || []);
      if (!fs.length) return;
      if (!window.AGE_OSPDF) { A.avisar("Atualize o app (feche e abra) para ler PDF.", "erro"); return; }
      $("#ch-msg", el).textContent = "📖 Lendo o PDF...";
      fs.reduce(function (pr, f) { return pr.then(function (acc) { return window.AGE_OSPDF.ler(f).then(function (l) { return acc.concat(l); }); }); }, Promise.resolve([])).then(function (itens) {
        if (!itens.length) {   // não é a lista de OS: tenta como tela de um chamado (PDF "CHAMADO MANUTENÇÃO Nº")
          if (!window.AGE_BH_TEXTO) { $("#ch-msg", el).innerHTML = '<span class="selo critico">não achei chamados neste PDF</span>'; return; }
          return fs.reduce(function (pr, f) { return pr.then(function (n) { return window.AGE_BH_TEXTO(f).then(function (t) {
            if (!lerChamado(t).numero) return n;
            $("#ch-txt", el).value = t; $("#ch-txt", el).oninput(); return n + 1;
          }); }); }, Promise.resolve(0)).then(function (n) { $("#ch-msg", el).innerHTML = n ? '<span class="selo bom">✔ ' + n + " PDF(s) de chamado lido(s)</span> Confira abaixo e lance." : '<span class="selo critico">não achei chamados neste PDF</span>'; });
        }
        var r = juntarNaCaixa(itens), inc = 0;
        if (r.listaAntigos.length && A.confirmar(r.listaAntigos.length + " chamado(s) são de antes de " + A.dataSimples(corteChamados()) + " (" + r.listaAntigos.map(function (c) { return c.numero; }).join(", ") + "). Incluir mesmo assim na caixa?")) {
          liberar(r.listaAntigos); var r2 = juntarNaCaixa(r.listaAntigos); inc = r2.novos;
        }
        var ign = r.antigos - inc;
        $("#ch-msg", el).innerHTML = '<span class="selo bom">✔ PDF lido: ' + itens.length + " chamado(s) — " + (r.novos + inc) + " novo(s) na caixa" + (r.atual ? ", " + r.atual + " já estava(m)" : "") + "</span>" +
          (ign > 0 ? ' <span class="selo">⏭ ' + ign + " retroativo(s) ficaram de fora</span>" : "") + " Confira abaixo e lance.";
        desenhar();
      }).catch(function (e) { $("#ch-msg", el).innerHTML = '<span class="selo critico">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</span>"; });
    };
    $("#ch-txt", el).oninput = function () {
      var t = this.value, c, itens = [];
      if (!t.trim()) return;
      c = lerChamado(t);
      if (c.detalhes && c.numero) itens = [Object.assign({ centro: c.loja }, c)];      // tela Detalhes
      else itens = lerListaChamados(t);                                                  // páginas da lista
      if (!itens.length && c.numero) itens = [Object.assign({ centro: c.loja ? "L" + c.loja : "" }, c)];  // texto do app no celular
      if (!itens.length) { $("#ch-msg", el).innerHTML = '<span class="selo critico">não reconheci chamados neste texto</span>'; return; }
      var r = juntarNaCaixa(itens);
      this.value = "";
      // chamado de outro prestador (sem OS da AGE): sai da caixa e avisa
      var naoAge = itens.filter(function (it) { return it.outro && !S.obras.some(function (o) { return o.chamado === it.numero; }); });
      if (naoAge.length) gravarCaixa(lerCaixa().filter(function (c) { return !naoAge.some(function (it) { return it.numero === c.numero; }); }));
      var naoAgeLanc = itens.filter(function (it) { return it.outro && it.detalhes && S.obras.some(function (o) { return o.chamado === it.numero; }); });
      var alertas = lerCaixa().filter(function (c) { return itens.some(function (it) { return it.numero === c.numero; }) && problemaPortal(c.portal); });
      // quais chamados entraram (e quais retroativos ficaram de fora): loja, abertura, nº e serviço, para identificar cada um
      var tabCh = function (ls, tit, incl) {
        ls = ls.slice().sort(function (x, y) { return String(isoDeBR(y.data)).localeCompare(String(isoDeBR(x.data))); });   // por data (mais recente primeiro)
        return ls.length ? '<details open style="margin-top:6px"><summary class="peq"><b>' + tit + " (" + ls.length + ")</b></summary>" +
          '<div class="tabela-caixa"><table><thead><tr><th>Chamado</th><th>Abertura</th><th>Loja</th><th>Serviço</th>' + (incl ? "<th></th>" : "") + '</tr></thead><tbody>' +
          ls.map(function (c) { var l = lojaPorCodigo(c.centro || c.loja); return "<tr><td><b>" + esc(c.numero) + "</b></td><td>" + esc(c.data || "—") + "</td><td>" + esc(l ? nomeLoja(l) : c.centro || c.loja || "—") + '</td><td class="peq">' + esc(String(c.desc || "").replace(/\s+/g, " ").slice(0, 120)) + "</td>" + (incl ? '<td><button class="peq prim" data-incl="' + esc(c.numero) + '">➕ Incluir mesmo assim</button></td>' : "") + "</tr>"; }).join("") +
          "</tbody></table></div></details>" : "";
      };
      $("#ch-msg", el).innerHTML = '<span class="selo bom">✔ ' + (r.novos ? r.novos + " adicionado" + (r.novos > 1 ? "s" : "") : "") + (r.novos && r.atual ? ", " : "") +
        (r.atual ? r.atual + " já estava" + (r.atual > 1 ? "m" : "") + " na caixa (completado" + (r.atual > 1 ? "s" : "") + ")" : "") + "</span> Pode colar a próxima página." +
        (r.antigos ? ' <span class="selo">⏭ ' + r.antigos + " retroativo" + (r.antigos > 1 ? "s" : "") + " ignorado" + (r.antigos > 1 ? "s" : "") + " (abertos antes de " + esc(A.dataSimples(corteChamados())) + ")</span>" : "") +
        tabCh(r.listaNovos, "🆕 Adicionados à caixa") + tabCh(r.listaAntigos, "⏭ Retroativos ignorados", true) +
        naoAgeLanc.map(function (it) {
          return '<div class="aviso erro" style="margin-top:6px">✖ <b>Chamado ' + esc(it.numero) + " já está lançado no app, mas não pertence à AGE</b>" + (it.portal && it.portal.outroPrest ? " (" + esc(it.portal.outroPrest) + ")" : "") + ". O serviço foi cancelado.</div>";
        }).join("") +
        naoAge.map(function (it) {
          return '<div class="aviso erro" style="margin-top:6px">✖ <b>Chamado ' + esc(it.numero) + " não pertence à AGE</b>" + (it.portal && it.portal.outroPrest ? " (" + esc(it.portal.outroPrest) + ")" : " (OS de outro prestador)") + ". Retirado da caixa.</div>";
        }).join("") +
        alertas.map(function (c) {
          var pr = c.portal.reprovado || c.portal.reclamacao;
          return '<div class="aviso erro" style="margin-top:6px">🚨 <b>Chamado ' + esc(c.numero) + ": " + (c.portal.reprovado ? "REPROVADO pela loja" : "RECLAMAÇÃO da loja") + "</b> em " + esc(pr.data || "") +
            ": “" + esc(String(pr.motivo || pr.txt || "").slice(0, 200)) + "”</div>";
        }).join("");
      // retroativo que o dono quer lançar mesmo assim: libera o nº e põe na caixa
      $$("[data-incl]", $("#ch-msg", el)).forEach(function (b) {
        b.onclick = function () {
          var c = r.listaAntigos.filter(function (x) { return x.numero === b.dataset.incl; })[0]; if (!c) return;
          liberar([c]); juntarNaCaixa([c]); desenhar();
          A.avisar("Chamado " + c.numero + " incluído na caixa. Confira abaixo e lance.", "ok");
          var tr = b.closest("tr"); if (tr) tr.remove();
        };
      });
      // Detalhes de chamado que já está no app: atualiza na hora (descrição, etapa, reprovação, não é da AGE)
      var jaNoApp = lerCaixa().filter(function (c) { return c.portal && itens.some(function (it) { return it.numero === c.numero && it.portal; }) && S.obras.some(function (o) { return o.chamado === c.numero; }); });
      if (jaNoApp.length) atualizarJaLancados(null, jaNoApp, desenhar);
      desenhar();
      resumoPortal(itens, $("#ch-msg", el), desenhar);
      registrarFinAuto();
    };
    // finalizados no portal que ainda não estão no app: entram sozinhos no histórico (aba Executados) ao colar a lista
    var finEmCurso = false;
    function registrarFinAuto() {
      if (finEmCurso) return;
      var lst = lerCaixa().filter(function (c) { return /finaliz/i.test(c.situacao || "") && !c.outro && avaliarItem(c).ignorar; });
      if (!lst.length) return;
      if (lst.length > 10 && !A.confirmar("A lista trouxe " + lst.length + " chamados finalizados que ainda não estão no app.\n\nRegistrar todos no histórico (aba Executados) agora?\n\nOK = registrar · Cancelar = deixar na caixa (você registra depois pelo botão \"Registrar finalizados no histórico\").")) return;
      finEmCurso = true;
      lancarCaixa(null, lst, $("#cx-cat", el) ? $("#cx-cat", el).value : "eletrica", j, true, undefined, function (ok, n) {
        finEmCurso = false;
        if (ok) { A.avisar("✅ " + n + " finalizado" + (n > 1 ? "s registrados" : " registrado") + " automaticamente no histórico (aba Executados).", "ok"); $("#ch-msg", el).insertAdjacentHTML("beforeend", '<div class="aviso ok peq" style="margin-top:6px">✅ ' + n + " finalizado" + (n > 1 ? "s" : "") + " registrado" + (n > 1 ? "s" : "") + " automaticamente no histórico (aba <b>Executados</b>, filtro “Finalizados no portal”).</div>"); }
        desenhar();
      });
    }
    function desenhar() {
      $("#cx-rev", el).innerHTML = htmlRevisao(semConferir());
      var cx = lerCaixa().slice().sort(function (a, b) { return String(isoDeBR(b.data)).localeCompare(String(isoDeBR(a.data))); });
      if (!cx.length) { $("#cx", el).innerHTML = '<div class="cartao vazio" style="margin-top:10px">A caixa está vazia.</div>'; return; }
      // chamados da mesma loja juntos: o grupo fica na posição do chamado mais recente
      var chaveLoja = function (c) { var t = String(c.centro || c.loja || "").toUpperCase(), n = parseInt(t.replace(/\D/g, ""), 10); return isNaN(n) ? "?" + c.numero : (t.match(/^P/) ? "P" : "L") + n; };
      var gr = {}, ordG = [];
      cx.forEach(function (c) { var k = chaveLoja(c); if (!gr[k]) { gr[k] = []; ordG.push(k); } gr[k].push(c); });
      cx = [].concat.apply([], ordG.map(function (k) { return gr[k]; }));
      var qtdLoja = function (c) { return gr[chaveLoja(c)].length; };
      var av = cx.map(avaliarItem), marc = function (c, a) { return a.ja ? false : c.marcado === null || c.marcado === undefined ? !!a.ok : c.marcado; };
      var nSel = cx.filter(function (c, i) { return marc(c, av[i]); }).length;
      var ign = av.filter(function (a) { return a.ignorar; }).length, ja = av.filter(function (a) { return a.ja; }).length;
      var marcAt = function (c, a) { return a.atualizar && c.atualizar !== false; };
      var nAt = cx.filter(function (c, i) { return marcAt(c, av[i]); }).length;
      var nFin = cx.filter(function (c, i) { return av[i].ignorar && /finaliz/i.test(c.situacao || "") && !c.outro; }).length;
      var botao = function (id) {
        return (nFin && id === "cx-lancar-topo" ? '<button class="peq" id="cx-hist">📥 Registrar ' + nFin + " finalizado" + (nFin > 1 ? "s" : "") + " no histórico</button>" : "") + (nSel ? '<button class="prim" id="' + id + '">Lançar ' + nSel + " selecionado" + (nSel > 1 ? "s" : "") + "</button>" : "") +
          (nAt ? '<button class="bom" id="' + id + '-at">✏️ Atualizar descrição de ' + nAt + " já lançado" + (nAt > 1 ? "s" : "") + "</button>" : "");
      };
      $("#cx", el).innerHTML = '<div class="cab-secao" style="margin-top:12px"><h2>Caixa: ' + cx.length + " chamado" + (cx.length > 1 ? "s" : "") + "</h2>" +
        '<span class="mudo peq">' + nSel + " selecionado" + (nSel > 1 ? "s" : "") + (ign ? " · " + ign + " ignorado" + (ign > 1 ? "s" : "") : "") + (ja ? " · " + ja + " já lançado" + (ja > 1 ? "s" : "") : "") + "</span></div>" +
        '<div class="acoes" style="margin-top:0">' + botao("cx-lancar-topo") + '<button class="peq" id="cx-limpar">🗑 Esvaziar caixa</button></div>' +
        '<div class="tabela-caixa"><table><thead><tr><th></th><th>Chamado</th><th>Abertura</th><th>Loja</th><th>O que fazer</th><th>Situação</th></tr></thead><tbody>' +
        cx.map(function (c, i) {
          var a = av[i], l = lojaPorCodigo(c.centro || c.loja), q = qtdLoja(c);
          var cab = q > 1 && (i === 0 || chaveLoja(cx[i - 1]) !== chaveLoja(c)) ?
            '<tr class="grupo-loja"><td colspan="6" class="peq" style="font-weight:600;background:rgba(127,127,127,.12)">🏪 ' + esc(l ? nomeLoja(l) : c.centro || c.loja) + " · " + q + " chamados nesta loja</td></tr>" : "";
          return cab + "<tr><td>" + (a.ja ? (a.atualizar ? '<input type="checkbox" data-cxa="' + esc(c.numero) + '"' + (marcAt(c, a) ? " checked" : "") + ' aria-label="Atualizar ' + esc(c.numero) + '">' : "") : '<input type="checkbox" data-cx="' + esc(c.numero) + '"' + (marc(c, a) ? " checked" : "") + ' aria-label="Lançar ' + esc(c.numero) + '">') + "</td><td>" + esc(c.numero) +
            "</td><td>" + esc(c.data || "") + "</td><td>" + (l ? esc(nomeLoja(l)) : esc(c.centro || c.loja || "—")) + '</td><td class="peq">' + esc(String(c.desc || "").slice(0, 70)) +
            "</td><td>" + '<label class="peq" style="white-space:nowrap;font-weight:400"><input type="checkbox" data-cx-urg="' + esc(c.numero) + '"' + (urgenteNaCaixa(c) ? " checked" : "") + '> 🚨 urgente</label> <span class="selo ' + a.cor + '">' + esc(a.txt) + "</span>" + (a.dup ? ' <button class="peq bom" data-cx-vinc="' + esc(c.numero) + '">🔗 Vincular a esse serviço</button>' : "") + (c.portal ? " " + seloPortal(c.portal) : c.situacao && !a.ignorar ? ' <span class="peq mudo">' + esc(c.situacao) + "</span>" : "") + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
        '<div class="duas"><div><label for="cx-cat">Área (para os que não dizem)</label><select id="cx-cat"><option value="eletrica">⚡ Elétrica</option><option value="pintura">🖌️ Pintura</option></select></div>' +
        (S.semEtapa ? "<div></div>" : '<div><label for="cx-etapa">Etapa (o que o funcionário vai fazer)</label><select id="cx-etapa"><option value="auto">Automático: “fazer orçamento” → 📐 Orçamento; o resto → 🔧 Serviço</option><option value="orcamento">📐 Orçamento (visita para orçar)</option><option value="servico">🔧 Serviço (executar)</option></select></div>') + "</div>" +
        '<p class="peq mudo">Ficam desmarcados os <b>já orçados/feitos</b> e os de <b>outro prestador</b> (marque se quiser lançar). Loja não cadastrada entra com o código do centro; cadastre a loja depois para entrar nas rotas. ' +
        "Os serviços entram sem funcionário: depois, direcione na aba Serviços.</p>" +
        '<div class="acoes">' + botao("cx-lancar") + "</div>";
      $$("[data-cx]", el).forEach(function (cb) {
        cb.onchange = function () { var l = lerCaixa(); l.forEach(function (c) { if (c.numero === cb.dataset.cx) c.marcado = cb.checked; }); gravarCaixa(l); desenhar(); };
      });
      $$("[data-cx-urg]", el).forEach(function (cb) {
        cb.onchange = function () { var l = lerCaixa(); l.forEach(function (c) { if (c.numero === cb.dataset.cxUrg) c.urgente = cb.checked; }); gravarCaixa(l); desenhar(); };
      });
      $$("[data-cx-vinc]", el).forEach(function (bt) {
        bt.onclick = function () {
          var i = cx.map(function (c) { return c.numero; }).indexOf(bt.dataset.cxVinc);
          vincularChamado(bt, cx[i], av[i].dup.obra, desenhar);
        };
      });
      $("#cx-limpar", el).onclick = function () { if (A.confirmar("Esvaziar a caixa? (os chamados já lançados não são apagados)")) { gravarCaixa([]); desenhar(); } };
      $$("[data-cxa]", el).forEach(function (cb) {
        cb.onchange = function () { var l = lerCaixa(); l.forEach(function (c) { if (c.numero === cb.dataset.cxa) c.atualizar = cb.checked; }); gravarCaixa(l); desenhar(); };
      });
      var atualizar = function () { atualizarJaLancados(this, cx.filter(function (c, i) { return marcAt(c, av[i]); }), desenhar); };
      ["#cx-lancar-at", "#cx-lancar-topo-at"].forEach(function (id) { if ($(id, el)) $(id, el).onclick = atualizar; });
      var lancar = function () { lancarCaixa(this, cx.filter(function (c, i) { return marc(c, av[i]); }), $("#cx-cat", el).value, j, false, $("#cx-etapa", el) ? $("#cx-etapa", el).value : null); };
      // finalizados no portal que nunca entraram no app: entram já concluídos (aparecem em Executados, com o valor)
      if ($("#cx-hist", el)) $("#cx-hist", el).onclick = function () {
        lancarCaixa(this, cx.filter(function (c, i) { return av[i].ignorar && /finaliz/i.test(c.situacao || "") && !c.outro; }), $("#cx-cat", el).value, j, true);
      };
      if ($("#cx-lancar", el)) $("#cx-lancar", el).onclick = lancar;
      if ($("#cx-lancar-topo", el)) $("#cx-lancar-topo", el).onclick = lancar;
    }
    desenhar();
    $("#ch-txt", el).focus();
    // entrada única (📥 Entrada de arquivos): processa na hora o que já veio lido
    if (inicial) {
      var tx = $("#ch-txt", el);
      (inicial.textos || []).forEach(function (t) { tx.value = t; tx.oninput(); });
      if ((inicial.pdfs || []).length) $("#ch-pdf-arq", el).onchange.call($("#ch-pdf-arq", el), null, inicial.pdfs);
    }
  }
  // chamado que já virou serviço: troca o "o que fazer" pela descrição completa da tela Detalhes
  function atualizarJaLancados(b, sel, redesenhar) {
    var tarefas = [], obrasAt = [], reabrir = 0, cancelados = 0, finalizados = 0, etapasAt = 0, paraCancelar = [];
    sel.forEach(function (c) {
      S.obras.filter(function (o) { return o.chamado === c.numero; }).forEach(function (o) {
        // chamado CANCELADO no portal 360 (o portal é a referência): retira do app e avisa
        if (c.portal && /cancel/i.test(c.portal.status || "") && !c.outro) { paraCancelar.push({ o: o, c: c, motivo: "cancelado no portal" }); return; }
        var pv = juntarPortal(o.portal, c.portal);
        if (pv) obrasAt.push({ obra: o, portal: pv });
        S.serv.filter(function (x) { return x.obra_id === o.id; }).forEach(function (x) {
          var d = String(x.descricao || ""), l1 = /^Chamado nº/.test(d) ? d.split("\n")[0] : "Chamado nº " + c.numero + (c.data ? " (aberto em " + c.data + ")" : "");
          if (c.urgente === true || c.urgente === false) l1 = comUrgencia(l1, c.urgente);   // só mexe se o dono marcou/desmarcou na caixa
          var corpo = !c.desc || (/Histórico:/.test(d) && !/Histórico:/.test(c.desc)) ? d.split("\n").slice(/^Chamado nº/.test(d) ? 1 : 0).join("\n") : c.desc;
          var colLn = d.split("\n").filter(function (z) { return /^(📦 MATERIAL LIBERADO|✔ Material coletado|📦 \d{2}\/\d{2}\/\d{4}: AGUARDANDO MATERIAL|✔ \d{2}\/\d{2}\/\d{4}: material disponível|💲 OS )/.test(z) && corpo.indexOf(z) < 0; });   // avisos de coleta de material não se perdem
          var dados = { descricao: l1 + "\n" + corpo + (colLn.length ? "\n" + colLn.join("\n") : "") };
          // finalizado no portal: o serviço que ainda estava aberto no app passa a concluído
          if (pv && (/finaliz/i.test(pv.status || "") || /finaliz/i.test(pv.osSit || "")) && !problemaPortal(pv) && x.status !== "concluido" && x.status !== "cancelado") {
            dados.status = "concluido"; dados.concluido_em = new Date().toISOString(); finalizados++;
          }
          // OS aprovada no portal: o serviço passa a ser de EXECUTAR (antes ficava marcado como orçamento e o funcionário só orçava de novo); se estava "orçamento feito, aguardando", volta a Aberto para o funcionário executar (igual ao botão ✅ Aprovado → executar)
          if (pv && /aprov/i.test(pv.osSit || "") && !problemaPortal(pv) && !/finaliz|cancel/i.test((pv.status || "") + " " + (pv.osSit || "")) && x.status !== "concluido" && x.status !== "cancelado" && !c.outro && etapaDe(x) !== "servico") { if (!S.semEtapa) dados.etapa = "servico"; if (x.status === "aguardando") { dados.status = "aberto"; dados.concluido_em = null; } etapasAt++; }
          // revisão: o chamado é de outro prestador — cancela o que ainda não foi feito
          if (c.outro && x.status !== "concluido" && x.status !== "cancelado") { dados.status = "cancelado"; dados.descricao = l1 + "\nNão pertence à AGE" + (pv && pv.outroPrest ? " (" + pv.outroPrest + ")" : "") + ".\n" + corpo; cancelados++; return tarefas.push({ serv: x, dados: dados }); }
          // reprovado pela loja: o serviço volta a ficar aberto para a equipe voltar lá
          if (problemaPortal(pv) && (x.status === "concluido" || x.status === "aguardando")) { dados.status = "aberto"; dados.concluido_em = null; reabrir++; }
          tarefas.push({ serv: x, dados: dados });
        });
      });
    });
    if (!tarefas.length && !obrasAt.length && !paraCancelar.length) return;
    if (b) A.ocupado(b, true, "Atualizando...");
    Promise.all(obrasAt.map(function (t) {
      return q(sb.from("obras").update({ portal: t.portal }).eq("id", t.obra.id).select().single()).then(function (n) { trocar(S.obras, n); });
    }).concat(tarefas.map(function (t) {
      return q(sb.from("servicos").update(t.dados).eq("id", t.serv.id).select().single()).then(function (n) { trocar(S.serv, n); });
    })).concat(paraCancelar.length ? [retirarCancelados(paraCancelar)] : [])).then(function () {
      var feitos = {}; sel.forEach(function (c) { feitos[c.numero] = 1; });
      gravarCaixa(lerCaixa().filter(function (c) { return !feitos[c.numero]; }));
      if (tarefas.length) A.avisar(tarefas.length + " serviço" + (tarefas.length > 1 ? "s" : "") + " atualizado" + (tarefas.length > 1 ? "s" : ""), "ok");
      if (finalizados) A.avisar("✅ " + finalizados + " serviço" + (finalizados > 1 ? "s finalizados" : " finalizado") + " no portal: marcado" + (finalizados > 1 ? "s" : "") + " como concluído no app.", "ok");
      if (cancelados) A.avisar("✖ " + cancelados + " serviço" + (cancelados > 1 ? "s cancelados" : " cancelado") + ": o chamado não pertence à AGE.", "erro");
      if (etapasAt) A.avisar("🔧 " + etapasAt + " serviço" + (etapasAt > 1 ? "s aprovados" : " aprovado") + " no portal: etapa trocada de orçamento para executar.", "ok");
      if (reabrir) A.avisar("⚠️ " + reabrir + " serviço" + (reabrir > 1 ? "s reprovados voltaram" : " reprovado voltou") + " para Aberto: a loja reprovou ou reclamou.", "erro");
      redesenhar();
    }).catch(function (e) { if (b) A.ocupado(b, false); falhou(e); });
  }
  // chamado que já tinha serviço lançado à mão na loja: grava o nº do chamado nesse serviço em vez de criar outro
  function vincularChamado(b, c, obra, redesenhar) {
    var dadosObra = { chamado: c.numero, chamado_aberto: isoDeBR(c.data) };
    if (c.portal) dadosObra.portal = c.portal;
    A.ocupado(b, true, "Vinculando...");
    q(sb.from("obras").update(dadosObra).eq("id", obra.id).select().single()).then(function (o) {
      trocar(S.obras, o);
      var l1 = comUrgencia("Chamado nº " + c.numero + (c.data ? " (aberto em " + c.data + ")" : "") + (c.prioridade ? " · prioridade " + c.prioridade : ""), urgenteNaCaixa(c));
      return Promise.all(S.serv.filter(function (x) { return x.obra_id === o.id; }).map(function (x) {
        var antes = String(x.descricao || "").trim();
        return q(sb.from("servicos").update({ descricao: l1 + "\n" + (c.desc || "") + (antes ? "\nAnotação anterior: " + antes : "") }).eq("id", x.id).select().single()).then(function (n) { trocar(S.serv, n); });
      }));
    }).then(function () {
      gravarCaixa(lerCaixa().filter(function (x) { return x.numero !== c.numero; }));
      A.avisar("Chamado " + c.numero + " vinculado ao serviço que já existia (sem criar outro).", "ok");
      redesenhar();
    }).catch(function (e) { A.ocupado(b, false); falhou(e); });
  }
  // 🔄 duas atualizações por dia dos chamados do BH (manhã a partir das 08:00, tarde a partir das 14:00): lembrete na tela Hoje até colar a lista do portal
  function slotAtualizacao() { var d = new Date(), h = d.getHours(); return h < 8 ? "" : A.isoLocal(d) + (h < 14 ? "-m" : "-t"); }
  function atualizacaoFeita() { try { return localStorage.getItem("age_atual_chamados") || ""; } catch (e) { return ""; } }
  function marcarAtualizacao() { var sl = slotAtualizacao(); if (!sl) return; try { localStorage.setItem("age_atual_chamados", sl); } catch (e) { /* sem armazenamento */ } }
  function htmlAtualizacao() {
    var sl = slotAtualizacao(); if (!sl || atualizacaoFeita() >= sl) return "";
    return '<div class="cartao" style="margin-bottom:12px;border-left:4px solid var(--prim,#1d4ed8)"><h3 style="margin:0 0 4px">🔄 Atualização dos chamados do BH (' + (/-m$/.test(sl) ? "manhã" : "tarde") + ")</h3>" +
      '<div class="peq">Copie a lista do portal e cole em <b>Entrada de arquivos</b> / caixa de chamados. O app junta os chamados novos da mesma loja e já passa para o funcionário que atende a loja (mesma área).</div>' +
      '<div class="acoes"><button class="prim peq" id="h-atual-ir">📥 Atualizar agora</button> <button class="peq" id="h-atual-ok">✔ Já atualizei</button></div></div>';
  }
  function lancarCaixa(b, sel, catPadrao, janela, historico, etapaPadrao, auto) {
    marcarAtualizacao();
    sel = sel.filter(function (c) { return /^\d*[1-9]\d*$/.test(String(c.numero || "")) && !centroLixo(c); });   // nunca lança "chamado nº 0"
    // nunca lança o mesmo nº duas vezes: repetido na seleção, já existente no app ou sendo gravado agora
    var vistos = {}, jaTem = [];
    sel = sel.filter(function (c) {
      var n = String(c.numero);
      if (vistos[n]) return false; vistos[n] = 1;
      if (lancando[n] || S.obras.some(function (o) { return o.chamado === n; })) { jaTem.push(n); return false; }
      return true;
    });
    if (jaTem.length) A.avisar("⚠️ Chamado" + (jaTem.length > 1 ? "s" : "") + " " + jaTem.join(", ") + " já lançado" + (jaTem.length > 1 ? "s" : "") + ": não foi lançado de novo.", "erro");
    if (!sel.length) { if (auto) auto(false, 0); return; }
    sel.forEach(function (c) { lancando[String(c.numero)] = 1; });
    var soltar = function () { sel.forEach(function (c) { delete lancando[String(c.numero)]; }); };
    A.ocupado(b, true, "Lançando...");
    var mesmoFunc = {};   // quantos chamados foram direto para o funcionário que já atende a loja
    q(sb.from("obras").insert(sel.map(function (c) {
      var l = lojaPorCodigo(c.centro || c.loja);
      return { cliente: l ? nomeLoja(l) : "Centro " + (c.centro || c.loja || "?"), endereco: l ? nulo(enderecoLoja(l)) : null, telefone: l ? nulo(l.telefone) : null,
        loja_id: l ? l.id : null, chamado: c.numero, chamado_aberto: isoDeBR(c.data) };
    }).map(function (o, k) { if (sel[k].portal) o.portal = sel[k].portal; return o; })).select()).then(function (obras) {
      obras.forEach(function (o) { S.obras.unshift(o); });
      return q(sb.from("servicos").insert(obras.map(function (o) {
        var c = sel.filter(function (x) { return x.numero === o.chamado; })[0];
        var fin = c.portal && /finaliz/i.test((c.portal.status || "") + " " + (c.portal.osSit || "")) || /finaliz/i.test(c.situacao || "");
        var sv = { obra_id: o.id, categoria: c.cat && c.desc ? c.cat : catPadrao, status: fin ? "concluido" : "aberto", concluido_em: fin ? ((c.portal && c.portal.finalizado_em) || isoDeBR(c.data) || A.isoLocal(new Date())) + "T12:00:00" : null,
          descricao: comUrgencia("Chamado nº " + c.numero + (c.data ? " (aberto em " + c.data + ")" : "") + (c.prioridade ? " · prioridade " + c.prioridade : ""), urgenteNaCaixa(c)) + "\n" +
            (c.desc || "Ver a descrição do problema no portal do cliente.") };
        if (!S.semEtapa && etapaPadrao) sv.etapa = fin ? "servico" : etapaPadrao === "auto" ? etapaPelaDescricao(c.desc) : etapaPadrao;
        // mesma loja com chamado aberto: vai para o mesmo funcionário (não mexe nos já finalizados)
        if (!fin) { var fl = funcionarioDaLoja(o, sv.categoria); if (fl) { sv.funcionario_id = fl; mesmoFunc[fl] = (mesmoFunc[fl] || 0) + 1; } }
        return sv;
      })).select());
    }).then(function (serv) {
      serv.forEach(function (x) { S.serv.unshift(x); });
      // chamados antigos da mesma loja que estavam sem funcionário vão junto com os novos (mesma visita)
      return levarChamadosDaLoja(serv.filter(function (x) { return x.funcionario_id && x.status === "aberto"; })).catch(function () { return null; }).then(function () { return serv; });
    }).then(function (serv) {
      var feitos = {}; sel.forEach(function (c) { feitos[c.numero] = 1; });
      // resumo do que foi lançado: data de abertura, nº do chamado e loja (para conferir)
      var resumo = serv.map(function (x) {
        var ob = porId(S.obras, x.obra_id) || {}, c = sel.filter(function (y) { return String(y.numero) === String(ob.chamado); })[0] || {};
        return { data: c.data || "", num: ob.chamado || c.numero || "", loja: ob.cliente || "" };
      });
      var resumoTxt = resumo.map(function (r) { return (r.data || "sem data") + " · chamado " + r.num + " · " + r.loja; }).join("\n");
      var resumoHtml = '<div class="cartao tabela-caixa" style="margin:8px 0"><table><thead><tr><th>Data</th><th>Chamado</th><th>Loja</th></tr></thead><tbody>' +
        resumo.map(function (r) { return "<tr><td>" + (r.data ? esc(r.data) : '<span class="mudo">sem data</span>') + "</td><td><b>" + esc(r.num) + "</b></td><td>" + esc(r.loja) + "</td></tr>"; }).join("") + "</tbody></table></div>";
      gravarCaixa(lerCaixa().filter(function (c) { return !feitos[c.numero]; }));
      if (historico && auto) { auto(true, serv.length); return; }   // registro automático ao colar: fica na caixa, sem trocar de tela
      if (historico) {
        janela.fechar(); filtroExec.dias = ""; filtroExec.portal = "fin"; location.hash = "#executados"; rota();
        A.avisar("✅ " + serv.length + " finalizado" + (serv.length > 1 ? "s registrados" : " registrado") + " no histórico (aba Executados).", "ok");
        A.janela("<p><b>" + serv.length + " finalizado" + (serv.length > 1 ? "s registrados" : " registrado") + " no histórico.</b></p>" + resumoHtml, { titulo: "Chamados registrados" });
        return;
      }
      janela.fechar(); filtroServ.func = "-";
      location.hash = "#servicos"; rota();
      var jr = A.janela("<p><b>" + serv.length + " chamado" + (serv.length > 1 ? "s" : "") + " lançado" + (serv.length > 1 ? "s" : "") + ".</b></p>" + resumoHtml + "<p>Agora direcione cada um a um funcionário (lista filtrada em “Sem funcionário”) ou monte a rota do dia com as lojas mais próximas umas das outras.</p>" +
        (Object.keys(mesmoFunc).length ? '<div class="aviso ok peq">👷 Já direcionados ao funcionário que atende a loja: ' + Object.keys(mesmoFunc).map(function (k) { return mesmoFunc[k] + " para " + esc(nomeFunc(k)); }).join(", ") + ". Troque na lista se precisar.</div>" : "") +
        '<div class="acoes"><button class="prim" id="cl-rota">🧭 Montar rota com as lojas</button><button id="cl-dir">Direcionar agora</button></div>', { titulo: "Chamados lançados" });
      $("#cl-dir", jr.el).onclick = function () { jr.fechar(); };
      $("#cl-rota", jr.el).onclick = function () { jr.fechar(); R.modo = "servicos"; R.cat = ""; location.hash = "#rotas"; };
    }).then(function (r) { soltar(); return r; }, function (e) { soltar(); throw e; }).catch(function (e) { A.ocupado(b, false); falhou(e); if (auto) auto(false, 0); });
  }

  function editarObra(id) {
    var o = porId(S.obras, id);
    var j = A.janela('<label for="eo-cli">Cliente *</label><input id="eo-cli" maxlength="200" value="' + esc(o.cliente) + '">' +
      '<div class="duas"><div><label for="eo-tel">WhatsApp</label><input id="eo-tel" type="tel" maxlength="40" value="' + esc(o.telefone || "") + '"></div>' +
      '<div><label for="eo-email">E-mail</label><input id="eo-email" type="email" maxlength="200" value="' + esc(o.email || "") + '"></div></div>' +
      '<label for="eo-end">Endereço</label><input id="eo-end" maxlength="300" value="' + esc(o.endereco || "") + '">' +
      '<label for="eo-obs">Observações (o funcionário vê)</label><textarea id="eo-obs" rows="3">' + esc(o.observacoes || "") + "</textarea>" +
      '<label class="marca-linha" style="font-weight:400"><input type="checkbox" id="eo-divulgar"> 📣 Cliente autorizou divulgar fotos deste serviço nas redes sociais</label>' +
      '<div class="acoes"><button class="prim" id="eo-salvar">Salvar</button><button class="perigo" id="eo-apagar">Apagar cliente e partes</button></div>',
      { titulo: "Cliente / obra" });
    var el = j.el;
    $("#eo-divulgar", el).checked = !!o.autoriza_divulgar;
    $("#eo-salvar", el).onclick = function () {
      if (!val(el, "#eo-cli")) { A.avisar("Informe o cliente.", "erro"); return; }
      var b = this; A.ocupado(b, true, "Salvando...");
      var dadosObra = { cliente: val(el, "#eo-cli"), telefone: nulo(val(el, "#eo-tel")), email: nulo(val(el, "#eo-email")), endereco: nulo(val(el, "#eo-end")), observacoes: nulo(val(el, "#eo-obs")) };
      if ($("#eo-divulgar", el).checked !== !!o.autoriza_divulgar) dadosObra.autoriza_divulgar = $("#eo-divulgar", el).checked;
      q(sb.from("obras").update(dadosObra)
        .eq("id", id).select().single()).then(function (n) { trocar(S.obras, n); j.fechar(); A.avisar("Salvo", "ok"); rota(); })
        .catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    $("#eo-apagar", el).onclick = function () {
      if (!A.confirmar("Apagar " + o.cliente + " e todas as partes do serviço? Os registros de ponto e as fotos continuam guardados.")) return;
      q(sb.from("obras").delete().eq("id", id)).then(function () {
        S.serv = S.serv.filter(function (s) { return s.obra_id !== id; });
        tirar(S.obras, id); j.fechar(); A.avisar("Apagado", "ok"); rota();
      }).catch(falhou);
    };
  }

  // feriado: a loja está aberta, já fechou ou fica fechada? (planilha importada em 📅 Feriados)
  function seloFeriado(o) {
    var l = o && o.loja_id && window.AGE_FER ? porId(S.lojas, o.loja_id) : null, t = l ? window.AGE_FER.selo(l) : "";
    return t ? '<div style="margin:4px 0">' + t + "</div>" : "";
  }
  // ---------- 📅 Histórico de visitas por loja/cliente (só no painel do dono; sem SQL novo) ----------
  // Junta os registros de ponto (chegada/saída) de todos os serviços da mesma loja/cliente, por dia e funcionário,
  // com os chamados atendidos e os relatórios enviados no dia. Lê só; nada é gravado.
  function historicoVisitas(obra) {
    var servs = S.serv.filter(function (x) { var ox = porId(S.obras, x.obra_id); return ox && (ox.id === obra.id || mesmaLoja(ox, obra)); });
    var ids = servs.map(function (x) { return x.id; });
    var j = A.janela('<div id="hv-corpo">' + carregando() + "</div>", { titulo: "📅 Histórico de visitas · " + (obra.cliente || ""), larga: true });
    var dia = function (t) { return A.isoLocal(new Date(t)).slice(0, 10); };
    (ids.length ? q(sb.from("pontos").select("*").in("servico_id", ids).order("criado_em").limit(5000)) : Promise.resolve([])).then(function (pts) {
      var grupos = {};
      var grupo = function (d, f) { var k = d + "|" + (f || ""); return grupos[k] || (grupos[k] = { dia: d, func: f, chegada: null, saida: null, chamados: {}, rels: [] }); };
      pts.forEach(function (p) {
        var g = grupo(dia(p.criado_em), p.funcionario_id), sv = porId(S.serv, p.servico_id), ob = sv && porId(S.obras, sv.obra_id);
        if (p.tipo === "chegada" && (!g.chegada || p.criado_em < g.chegada)) g.chegada = p.criado_em;
        if (p.tipo === "saida" && (!g.saida || p.criado_em > g.saida)) g.saida = p.criado_em;
        if (ob) g.chamados[ob.chamado ? "nº " + ob.chamado : "sem nº"] = 1;
      });
      S.rel.filter(function (r) { return ids.indexOf(r.servico_id) >= 0; }).forEach(function (r) { grupo(dia(r.criado_em), r.funcionario_id).rels.push(r); });
      var lista = Object.keys(grupos).map(function (k) { return grupos[k]; }).sort(function (a, b) { return a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : 0; });
      var dias = {}; lista.forEach(function (g) { if (g.chegada || g.saida) dias[g.dia] = 1; });
      var corpo = '<div class="peq mudo" style="margin-bottom:8px">' + servs.length + " serviço(s)/chamado(s) desta loja no painel · <b>" + Object.keys(dias).length + "</b> dia(s) com visita registrada. Dados do ponto do app do funcionário e dos relatórios enviados.</div>";
      if (!lista.length) corpo += '<div class="cartao vazio">Nenhuma visita registrada (nem chegada, nem relatório) para esta loja.</div>';
      else corpo += '<div class="cartao tabela-caixa"><table><thead><tr><th>Dia</th><th>Quem</th><th>Chegada</th><th>Saída</th><th>Chamados</th><th>Relatórios</th></tr></thead><tbody>' + lista.map(function (g) {
        var dt = new Date(g.dia + "T12:00:00");
        return "<tr><td>" + dt.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }) + "</td><td>" + esc(nomeFunc(g.func)) + "</td>" +
          "<td>" + (g.chegada ? A.hora(g.chegada) : '<span class="mudo">—</span>') + "</td><td>" + (g.saida ? A.hora(g.saida) : '<span class="mudo">—</span>') + "</td>" +
          "<td>" + (Object.keys(g.chamados).map(esc).join(", ") || '<span class="mudo">—</span>') + "</td>" +
          "<td>" + (g.rels.length ? g.rels.map(function (r) { return '<a href="#" data-hv-rel="' + r.id + '">' + (r.orcamento ? "🧾 orçamento" : r.concluido ? "✔ concluído" : "sem concluir") + "</a>"; }).join(" · ") : '<span class="mudo">—</span>') + "</td></tr>";
      }).join("") + "</tbody></table></div>" + '<div class="peq mudo" style="margin-top:6px">Dia sem chegada: só há relatório (o funcionário não bateu a chegada). Só entram os 500 relatórios mais recentes.</div>';
      var el = $("#hv-corpo", j.el); el.innerHTML = corpo;
      $$("[data-hv-rel]", el).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); abrirRelatorio(a.dataset.hvRel); }; });
    }).catch(function (e) { $("#hv-corpo", j.el).innerHTML = '<div class="aviso erro">' + esc(e && e.message || e) + "</div>"; });
  }

  // 📞 telefone da loja: aparece no painel (ligar) e no app do funcionário (o app lê obras.telefone). Vale para todos os serviços/obras da mesma loja.
  function fmtTel(t) {
    var d = String(t || "").replace(/\D/g, "");
    if (d.length === 11) return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    if (d.length === 10) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    return String(t || "").trim();
  }
  function htmlTelLoja(o) {
    var d = String(o.telefone || "").replace(/\D/g, "");
    return d ? '📞 <a href="tel:' + esc(d) + '">' + esc(o.telefone) + '</a> <a class="botao peq prim" href="tel:' + esc(d) + '">Ligar</a> <button class="peq" type="button" data-es-tel="1">✏️ Alterar</button>'
      : '📞 <span class="mudo">sem telefone</span> <button class="peq prim" type="button" data-es-tel="1">➕ Incluir telefone da loja</button>';
  }
  function gravarTelLoja(o, tel) {
    var alvo = S.obras.filter(function (x) { return x.id === o.id || mesmaLoja(x, o); });
    var seq = Promise.resolve();
    alvo.forEach(function (x) { seq = seq.then(function () { return q(sb.from("obras").update({ telefone: tel }).eq("id", x.id)); }).then(function () { x.telefone = tel; }); });
    if (o.loja_id) seq = seq.then(function () { return q(sb.from("lojas").update({ telefone: tel }).eq("id", o.loja_id)); }).then(function () { var l = porId(S.lojas, o.loja_id); if (l) l.telefone = tel; });
    return seq.then(function () { return alvo.length; });
  }
  function editarTelLoja(o, depois) {
    var j = A.janela('<p class="mudo peq">Telefone de <b>' + esc(o.cliente) + '</b>. Vale para todos os serviços desta loja' + (o.loja_id ? " e para o cadastro da loja" : "") + ' e aparece no app do funcionário, para ligar com um toque.</p>' +
      '<label for="tl-tel">Telefone (com DDD)</label><input id="tl-tel" type="tel" inputmode="tel" maxlength="40" placeholder="(31) 3333-4444" value="' + esc(o.telefone || "") + '">' +
      '<div class="acoes"><button class="prim grande" id="tl-ok">Salvar</button>' + (o.telefone ? '<button class="perigo" id="tl-limpar">Tirar o telefone</button>' : "") + "</div>", { titulo: "📞 Telefone da loja" });
    var el = j.el;
    function salvar(tel, b) {
      A.ocupado(b, true, "Salvando...");
      gravarTelLoja(o, tel).then(function (n) { j.fechar(); A.avisar(tel ? "Telefone salvo" + (n > 1 ? " em " + n + " serviços desta loja" : "") : "Telefone retirado", "ok"); if (depois) depois(); })
        .catch(function (e) { A.ocupado(b, false); falhou(e); });
    }
    $("#tl-ok", el).onclick = function () {
      var v = val(el, "#tl-tel"), d = v.replace(/\D/g, "");
      if (d.length < 8 || d.length > 13) { A.avisar("Informe o telefone com DDD (10 ou 11 números).", "erro"); return; }
      salvar(fmtTel(v), this);
    };
    if (o.telefone) $("#tl-limpar", el).onclick = function () { if (A.confirmar("Tirar o telefone desta loja?")) salvar(null, this); };
  }
  // quadro "Dados do chamado no portal" na janela do serviço: tudo que o portal do BH informa sobre o chamado (lido do PDF ou dos Detalhes)
  function htmlDadosPortal(o) {
    var p = o && o.portal; if (!p) return "";
    var L = [], d = function (iso) { return iso ? A.dataSimples(iso) : ""; };
    function lin(rot, v) { if (v !== undefined && v !== null && v !== "") L.push("<tr><td class=\"mudo\" style=\"white-space:nowrap;padding-right:10px\">" + rot + "</td><td>" + v + "</td></tr>"); }
    lin("Situação do chamado", p.status ? esc(p.status) : "");
    lin("Aberto em", esc(d(p.aberto_em)));
    lin(/cancel/i.test(String(p.status || "")) ? "Cancelado em" : "Encerrado em", esc(d(p.finalizado_em)));
    lin("Serviço (árvore)", esc(p.arvore || ""));
    lin("Solicitante", esc(p.solicitante || ""));
    lin("Coordenador", esc(p.coordenador || ""));
    lin("Atendente", esc(p.atendente || ""));
    if (p.os) lin("Ordem de serviço", "<b>" + esc(p.os) + "</b>" + (p.osTipo ? " · " + esc(p.osTipo) : "") + (p.osSit ? " · " + esc(p.osSit) : "") + (p.valor ? " · " + esc(A.dinheiro(p.valor)) : ""));
    if (p.totalOS !== undefined) lin("Total das ordens", esc(A.dinheiro(p.totalOS)));
    if (p.totalMat !== undefined) lin("Total de materiais", esc(A.dinheiro(p.totalMat)));
    (p.req || []).forEach(function (r) { lin("Requisição de compra", "<b>" + esc(r.n) + "</b>" + (r.emissao ? " · emitida " + esc(r.emissao) : "") + (r.sit ? " · " + esc(r.sit) : "") + (r.qtde !== undefined ? " · " + r.qtde + " material(is)" : "")); });
    if (p.outroPrest) lin("Outro prestador", esc(p.outroPrest));
    var av = p.avaliacao;
    if (av) lin("Avaliação da loja", (av.nota !== null && av.nota !== undefined ? "<b>nota " + esc(av.nota) + "</b> · " : "") + "por " + esc(av.por || "") + (av.data ? " em " + esc(av.data) + (av.hora ? " " + esc(av.hora) : "") : "") + (av.comentario ? ": “" + esc(av.comentario) + "”" : ""));
    var h = (p.hist || []).map(function (x) { return "<li><span class=\"mudo\">" + esc(x.d || "") + (x.h ? " " + esc(x.h) : "") + "</span> <b>" + esc(x.a || "") + "</b>: " + esc(x.t || "") + "</li>"; }).join("");
    if (!L.length && !h) return "";
    return '<details class="cartao" style="margin:6px 0;padding:8px 10px"><summary style="cursor:pointer"><b>📋 Dados do chamado no portal</b>' + (p.lido_em ? ' <span class="peq mudo">lido em ' + esc(A.data(p.lido_em)) + "</span>" : "") + "</summary>" +
      '<table class="peq" style="margin-top:6px;border-collapse:collapse">' + L.join("") + "</table>" +
      (h ? '<details style="margin-top:6px"><summary class="peq" style="cursor:pointer">Histórico do portal (' + (p.hist || []).length + ")</summary><ul class=\"peq\" style=\"margin:4px 0 0 16px;padding:0\">" + h + "</ul></details>" : "") + "</details>";
  }
  function abrirServico(id) {
    var s = porId(S.serv, id), o = porId(S.obras, s.obra_id);
    var j = A.janela(
      '<div class="linha">' + A.seloCategoria(s.categoria) + A.seloStatus(s.status) + seloNum(s) + seloUrgente(s) + seloVolta(s) + seloSemMaterial(s) + seloOSValor(s) + seloRetorno(s) + (window.AGE_COLETA ? window.AGE_COLETA.selo(s) : "") +
      (s.criado_pelo_funcionario ? '<span class="selo atencao">criado pela equipe' + (s.funcionario_id ? " (" + esc(nomeFunc(s.funcionario_id)) + ")" : "") + "</span>" : "") +
      '<span class="dir mudo peq">criado ' + A.data(s.criado_em) + "</span></div>" +
      "<h3 style=\"margin-top:8px\">" + esc(o.cliente) + "</h3>" + seloOS(o) + seloChamado(o) + seloFeriado(o) +
      htmlDadosPortal(o) +
      (window.AGE_COLETA ? window.AGE_COLETA.htmlServico(P, s) : "") +
      (pendenciaChamado(o) ? '<div class="aviso" style="margin:6px 0">📌 <b>Pendente:</b> ' + esc(pendenciaChamado(o).txt) + "</div>" : "") +
      (o.portal && o.portal.reprovado ? '<div class="aviso erro" style="margin:6px 0">⚠️ <b>A loja reprovou a execução</b> em ' + esc(o.portal.reprovado.data || "") +
        (o.portal.reprovado.nota !== null && o.portal.reprovado.nota !== undefined ? " (nota " + esc(o.portal.reprovado.nota) + ")" : "") + (o.portal.reprovado.motivo ? ": “" + esc(o.portal.reprovado.motivo) + "”" : "") +
        ". Volte à loja, faça o serviço com registro de chegada e fotos de depois.</div>" : "") +
      (o.portal && o.portal.reclamacao && !o.portal.reprovado ? '<div class="aviso erro" style="margin:6px 0">🚨 <b>Reclamação da loja</b> em ' + esc(o.portal.reclamacao.data || "") +
        (o.portal.reclamacao.por ? " (" + esc(o.portal.reclamacao.por) + ")" : "") + ": “" + esc(o.portal.reclamacao.txt) + "”. Resolva e responda no portal.</div>" : "") +
      (o.chamado && s.status === "concluido" ? '<div id="es-prova" class="aviso" style="margin:6px 0">Serviço concluído: lembre de <b>finalizar o chamado ' + esc(o.chamado) + "</b> no app do cliente.</div>" : "") +
      (s.status === "aguardando" ? '<div class="aviso" style="margin:6px 0">🧾 Visita de orçamento feita: o serviço <b>ainda não foi executado</b>. ' + (o.chamado ? "Lance o orçamento do chamado " + esc(o.chamado) + " no portal. " : "") +
        'Quando o cliente aprovar: <button class="peq bom" id="es-aprovar">✅ Aprovado → executar</button></div>' : "") +
      (o.endereco ? '<div class="peq"><a href="' + A.linkEndereco(o.endereco) + '" target="_blank" rel="noopener">📍 ' + esc(o.endereco) + "</a></div>" : "") +
      '<div class="peq" id="es-tel-linha">' + htmlTelLoja(o) + "</div>" +
      '<div class="duas"><div><label for="es-func">Funcionário</label><select id="es-func">' + opcoesFunc(s.categoria, s.funcionario_id) + "</select></div>" +
      '<div><label for="es-data">Data prevista</label><input type="date" id="es-data" value="' + esc(s.data_prevista || "") + '"></div></div>' +
      '<div id="es-equipe" style="margin:6px 0"></div>' +
      '<div class="duas"><div><label for="es-st">Situação</label><select id="es-st">' + Object.keys(A.STATUS).map(function (k) {
        return '<option value="' + k + '"' + (k === s.status ? " selected" : "") + ">" + A.STATUS[k] + "</option>";
      }).join("") + "</select></div>" +
      (o.prefeitura_id || S.semEtapa ? "<div></div>" : '<div><label for="es-etapa">Etapa (o que o funcionário vai fazer)</label><select id="es-etapa"><option value="orcamento">📐 Orçamento — visita, fotos do local e medidas</option><option value="servico">🔧 Serviço — executar (fecha só com foto do serviço feito)</option></select></div>') + "</div>" +
      '<label for="es-desc">O que fazer</label><textarea id="es-desc" rows="4">' + esc(s.descricao || "") + "</textarea>" +
      '<label class="marca-linha" style="font-weight:400"><input type="checkbox" id="es-assin"' + (s.pede_assinatura ? " checked" : "") + '> ✍️ Liberar assinatura do responsável neste serviço <span class="mudo peq">(desligado: o funcionário não vê o quadro de assinatura)</span></label>' +
      '<div class="acoes"><button class="prim" id="es-salvar">Salvar</button><span id="es-zap">' + botaoZap(s) + '</span><button id="es-comp">📤 Compartilhar</button><button id="es-hist" title="Todas as visitas desta loja: dia, quem foi, chegada, saída, chamados e relatórios">📅 Histórico de visitas</button><button id="es-voltar" title="Fui à loja, não terminei: o serviço e o chamado continuam abertos, com a data de volta">↩️ Não terminei: voltar</button><button id="es-retorno" title="Abre um novo serviço nesta mesma obra/loja para reparar o que o cliente reclamou (pode ser o mesmo funcionário ou outro)">🔁 Abrir retorno (reparo)</button><button id="es-semmat" class="' + (semMaterial(s) ? "" : "atencao") + '" title="Serviço aguardando material: ele e o chamado continuam abertos, com o aviso">' + (semMaterial(s) ? "✔ Material chegou: retomar" : "📦 Aguardando material") + '</button><button id="es-osval" title="Grava o nº da OS da AGE e o valor aprovado no portal (fica na descrição; não muda a situação do serviço)">' + (osValor(s) ? "💲 Editar OS e valor" : "💲 OS e valor aprovado") + '</button><button id="es-laudo" title="Monta o texto da Descrição (laudo técnico) para colar no portal do cliente">📝 Laudo para o portal</button><button class="perigo" id="es-apagar">Apagar parte</button></div>' +
      (s.status === "concluido" || s.status === "cancelado" ? "" : '<div class="acoes"><button id="es-urg" class="' + (ehUrgente(s) ? "" : "perigo") + '">' + (ehUrgente(s) ? "✔ Tirar a marca de urgente" : "🚨 Marcar como URGENTE") + "</button></div>") +
      '<hr class="sep"><h3>Registros de ponto neste serviço</h3><div id="es-pontos">' + carregando() + "</div>" +
      (ehRetorno(s) ? '<div id="es-retfotos" style="margin-top:10px"></div>' : "") + '<hr class="sep"><h3>Relatórios</h3><div id="es-rels"></div>',
      { titulo: "Serviço de " + A.CATEG[s.categoria].nome, larga: true });
    var el = j.el;
    if ($("#es-etapa", el)) $("#es-etapa", el).value = etapaDe(s);
    if ($("#es-aprovar", el)) $("#es-aprovar", el).onclick = function () { aprovarOrcamento(s.id).then(function () { j.fechar(); rota(); abrirServico(s.id); }).catch(falhou); };

    if (ehRetorno(s)) secaoRetorno(el, s, o);
    var rels = S.rel.filter(function (r) { return r.servico_id === id; });
    $("#es-rels", el).innerHTML = rels.length ? rels.map(htmlCartaoRel).join("") : '<div class="mudo peq">Nenhum relatório ainda.</div>';
    $$("[data-rel]", el).forEach(function (d) { d.onclick = function () { abrirRelatorio(d.dataset.rel); }; });

    // chegada registrada em outro chamado da mesma loja, no mesmo dia, também vale
    var irmaos = o.loja_id ? S.serv.filter(function (x) { var ox = porId(S.obras, x.obra_id); return x.id !== id && ox && ox.loja_id === o.loja_id; }).map(function (x) { return x.id; }) : [];
    Promise.all([q(sb.from("pontos").select("*").eq("servico_id", id).order("criado_em")),
      irmaos.length ? q(sb.from("pontos").select("*").in("servico_id", irmaos).eq("tipo", "chegada").order("criado_em")).catch(function () { return []; }) : Promise.resolve([])
    ]).then(function (r) {
      var pts = r[0], dia = function (t) { return A.isoLocal(new Date(t)).slice(0, 10); };
      var dias = pts.map(function (p) { return dia(p.criado_em); }).concat(rels.map(function (x) { return dia(x.criado_em); }));
      if (!pts.some(function (p) { return p.tipo === "chegada"; })) {
        var outra = r[1].filter(function (p) { return dias.indexOf(dia(p.criado_em)) >= 0; })[0];
        if (outra) { outra = Object.assign({}, outra, { daMesmaLoja: true }); pts = [outra].concat(pts); }
      }
      pts.forEach(registrarInfoPonto);
      // antes de finalizar no portal: tem prova de que a equipe esteve lá e fez?
      var prova = $("#es-prova", el);
      if (prova) {
        var falta = provaFalta(s, pts);
        if (falta.length) { prova.className = "aviso erro"; prova.innerHTML = "⚠️ <b>Antes de finalizar o chamado " + esc(o.chamado) + " no portal</b>, confira: " + esc(falta.join(" e ")) + ". Sem prova, a loja pode reprovar (\"não veio ninguém\")."; }
        else prova.innerHTML = "✔ Tem registro de chegada e foto de depois. Pode <b>finalizar o chamado " + esc(o.chamado) + "</b> no app do cliente.";
      }
      $("#es-pontos", el).innerHTML = pts.length ? '<div class="fotos">' + pts.map(function (p) {
        return htmlFoto(p.foto, A.TIPO_PONTO[p.tipo] + (p.daMesmaLoja ? " (outro chamado da loja)" : "") + " " + A.data(p.criado_em).slice(0, 5) + " " + A.hora(p.criado_em));
      }).join("") + "</div>" : '<div class="mudo peq">Nenhum registro ainda.</div>';
      hidratarFotos($("#es-pontos", el));
    }).catch(function (e) { $("#es-pontos", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; });

    $("#es-laudo", el).onclick = function () { window.AGE_LAUDO.abrir(P, s, o); };
    if (window.AGE_COLETA) window.AGE_COLETA.ligar(el, P, s, function () { j.fechar(); rota(); abrirServico(s.id); });
    if ($("#es-urg", el)) $("#es-urg", el).onclick = function () {
      var b = this, on = !ehUrgente(s), ls = String(s.descricao || "").split("\n");
      ls[0] = comUrgencia(ls[0], on);
      A.ocupado(b, true, "Salvando...");
      q(sb.from("servicos").update({ descricao: ls.join("\n") }).eq("id", s.id).select().single()).then(function (n) {
        trocar(S.serv, n); A.avisar(on ? "🚨 Serviço marcado como URGENTE." : "Marca de urgente retirada.", "ok"); j.fechar(); rota(); abrirServico(s.id);
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    // visitei a loja e não terminei: o serviço NÃO é concluído (o chamado segue aberto), ganha a data de volta e um registro na descrição
    $("#es-voltar", el).onclick = function () {
      var hojeIso = A.isoLocal(new Date()), amanha = new Date(); amanha.setDate(amanha.getDate() + 1);
      var jv = A.janela('<p class="mudo peq" style="margin-top:0">Use quando você foi à loja e <b>não terminou</b>. O serviço continua <b>aberto</b> (o chamado não deve ser finalizado no portal) e fica com a data de volta.</p>' +
        '<div class="duas"><div><label for="vv-dia">Dia da visita</label><input type="date" id="vv-dia" value="' + hojeIso + '"></div>' +
        '<div><label for="vv-volta">Voltar em</label><input type="date" id="vv-volta" value="' + A.isoLocal(amanha) + '"></div></div>' +
        '<label for="vv-falta">O que falta fazer</label><textarea id="vv-falta" rows="3" placeholder="ex.: faltou material (disjuntor 20 A) / loja não liberou o acesso ao quadro"></textarea>' +
        '<div class="acoes"><button class="prim" id="vv-ok">💾 Registrar e manter aberto</button><button id="vv-x">Cancelar</button></div>', { titulo: "↩️ Não terminei: voltar" });
      $("#vv-x", jv.el).onclick = function () { jv.fechar(); };
      $("#vv-ok", jv.el).onclick = function () {
        var b = this, dia = $("#vv-dia", jv.el).value, volta = $("#vv-volta", jv.el).value, falta = $("#vv-falta", jv.el).value.trim();
        if (!dia || !volta) { A.avisar("Informe o dia da visita e a data de volta.", "erro"); return; }
        if (volta < dia) { A.avisar("A data de volta não pode ser antes do dia da visita.", "erro"); return; }
        var br = function (iso) { return iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4); };
        var linha = "↩️ " + br(dia) + ": visita feita, serviço NÃO terminado" + (falta ? ". Falta: " + falta.replace(/\s*\n+\s*/g, " ") : "") + ". Voltar em " + br(volta) + ".";
        var dados = { status: "em_andamento", data_prevista: volta, concluido_em: null, descricao: ((s.descricao || "").trim() ? (s.descricao || "").trim() + "\n" : "") + linha };
        A.ocupado(b, true, "Salvando...");
        q(sb.from("servicos").update(dados).eq("id", id).select().single()).then(function (n) {
          trocar(S.serv, n); s = n; jv.fechar();
          $("#es-desc", el).value = n.descricao || ""; $("#es-data", el).value = n.data_prevista || ""; $("#es-st", el).value = n.status;
          A.avisar("Registrado: o serviço continua aberto e volta em " + br(volta).slice(0, 5) + ".", "ok"); rota();
        }).catch(function (e) { A.ocupado(b, false); falhou(e); });
      };
    };
    // 🔁 retorno: novo serviço na mesma obra, mesma área, já com o mesmo funcionário (dá para trocar) e a descrição do que o cliente reclamou
    $("#es-retorno", el).onclick = function () {
      var quando = s.concluido_em ? A.data(s.concluido_em) : A.data(s.criado_em), chamado = String(s.descricao || "").split("\n")[0].match(/^Chamado nº (\S+)/);
      j.fechar();
      novoServico(o.id, { cat: s.categoria, func: s.funcionario_id || "", end: o.endereco || "",
        desc: "🔁 RETORNO — reparo de serviço já feito (" + (s.concluido_em ? "concluído em " : "criado em ") + quando + (chamado ? ", chamado nº " + chamado[1] : "") + ").\nO que o cliente reclamou: " });
    };
    // 📦 materiais que já foram orçados na visita (orçamento do app da mesma obra e lista de materiais dos relatórios do funcionário)
    function materiaisJaOrcados() {
      var fmt = function (i) { var q0 = i.qtd != null && i.qtd !== "" ? String(i.qtd).replace(".", ",") : ""; return ((q0 ? q0 + " " : "") + (i.un && i.un !== "un" ? i.un + " " : "") + (i.descricao || i.item || "")).replace(/\s+/g, " ").trim(); };
      var fontes = [], obraId = s.obra_id, idsServ = S.serv.filter(function (x) { return x.obra_id === obraId; }).map(function (x) { return x.id; });
      (S.orc || []).filter(function (x) { return x.obra_id === obraId && x.status !== "recusado"; }).forEach(function (x) {
        var l = []; (x.itens || []).forEach(function (i) { if (i.tipo === "material" || i.tipo === "ambos") l.push(fmt(i)); });
        if (l.length) fontes.push({ rot: "Orçamento nº " + String(x.numero).padStart(4, "0") + " (" + A.data(x.criado_em) + ")", txt: l.filter(Boolean).join("; ") });
      });
      (S.rel || []).filter(function (r) { return idsServ.indexOf(r.servico_id) >= 0; }).forEach(function (r) {
        var l = []; (Array.isArray(r.materiais) ? r.materiais : []).forEach(function (m) { if (m && m.item) l.push(fmt(m)); });
        if (l.length) fontes.push({ rot: "Relatório da visita de " + A.data(r.criado_em) + " (" + nomeFunc(r.funcionario_id) + ")", txt: l.join("; ") });
      });
      return fontes;
    }
    // 📦 aguardando material (o serviço NÃO é concluído nem cancelado; o chamado continua aberto)
    $("#es-semmat", el).onclick = function () {
      // só serviço APROVADO (etapa 🔧 Serviço ou OS aprovada no portal) pode ficar "aguardando material"; para retomar não exige nada
      if (!semMaterial(s) && !(etapaDe(s) === "servico" || /aprov/i.test(((porId(S.obras, s.obra_id) || {}).portal || {}).osSit || ""))) {
        A.avisar("📦 Aguardando material é só para serviço APROVADO. Este ainda é orçamento: quando o cliente aprovar, use “✅ Aprovado → executar” (ou jogue o PDF do chamado com a OS aprovada).", "erro"); return;
      }
      var br = function (iso) { return iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4); }, hojeIso = A.isoLocal(new Date());
      function gravarLinha(linha, extra, aviso, jj) {
        var dados = Object.assign({ status: "em_andamento", concluido_em: null, descricao: ((s.descricao || "").trim() ? (s.descricao || "").trim() + "\n" : "") + linha }, extra || {});
        return q(sb.from("servicos").update(dados).eq("id", id).select().single()).then(function (n) {
          trocar(S.serv, n); s = n; if (jj) jj.fechar(); j.fechar(); A.avisar(aviso, "ok"); rota(); abrirServico(s.id);
        });
      }
      if (semMaterial(s)) {
        if (!A.confirmar("O material chegou? Isso tira o aviso de falta de material e o serviço volta a ser executado.")) return;
        var bt = this; A.ocupado(bt, true, "Salvando...");
        gravarLinha("✔ " + br(hojeIso) + ": material disponível — retomar o serviço.", null, "✔ Registrado: material disponível.").catch(function (e) { A.ocupado(bt, false); falhou(e); });
        return;
      }
      var fontesMat = materiaisJaOrcados();
      var jm = A.janela('<p class="mudo peq" style="margin-top:0">Use quando o serviço está <b>aguardando material</b> (não deu para fazer por falta dele). O serviço continua <b>aberto</b> (não conclui, não cancela e o chamado não deve ser finalizado no portal) e fica com o aviso 📦.</p>' +
        '<div class="duas"><div><label for="sm-dia">Dia</label><input type="date" id="sm-dia" value="' + hojeIso + '"></div><div><label for="sm-volta">Voltar em <span class="peq mudo">(se já souber)</span></label><input type="date" id="sm-volta"></div></div>' +
        '<details id="sm-reqbox" style="margin:6px 0"' + (fontesMat.length ? "" : " open") + '><summary><b>📋 Ler a requisição de material do portal</b> <span class="peq mudo">(colar o texto, foto ou PDF)</span></summary>' +
        '<textarea id="sm-req" rows="3" placeholder="Cole aqui o texto da requisição (Número, Número O.S, Emissão, Situação, Árvore, Material, Embalagem, Qtde.)"></textarea>' +
        '<div class="acoes"><button id="sm-req-ler">📖 Ler o texto colado</button><label class="botao" style="cursor:pointer">📷 Foto ou PDF<input type="file" id="sm-reqf" accept="image/*,application/pdf" hidden></label></div><div id="sm-reqmsg" class="peq" style="margin:4px 0"></div></details>' +
        (fontesMat.length ? '<div id="sm-fontes" style="margin:6px 0;padding:6px 8px;border-radius:8px;background:#fef3c7"><b>📋 Já orçado na visita:</b> ' + (fontesMat.length > 1 ? '<select id="sm-fonte">' + fontesMat.map(function (f, k) { return '<option value="' + k + '">' + esc(f.rot) + "</option>"; }).join("") + "</select>" : esc(fontesMat[0].rot)) + ' <span class="peq mudo">— preenchido abaixo; confira e tire o que não falta.</span></div>' : '<p class="peq mudo" style="margin:4px 0">Nenhum orçamento/lista de materiais desta obra foi encontrado: escreva o que falta.</p>') +
        '<label for="sm-falta">Que material falta *</label><textarea id="sm-falta" rows="4" placeholder="ex.: disjuntor 20 A, 30 m de cabo 2,5 mm"></textarea>' +
        '<div class="acoes"><button class="prim" id="sm-ok">💾 Registrar e manter aberto</button><button id="sm-coleta" title="Cria um pedido de coleta para um motorista, com os chamados e a lista de material">🚚 Enviar para coleta</button><button id="sm-x">Cancelar</button></div>', { titulo: "📦 Aguardando material" });
      $("#sm-x", jm.el).onclick = function () { jm.fechar(); };
      $("#sm-coleta", jm.el).onclick = function () {
        var itensTxt = $("#sm-falta", jm.el).value.replace(/\s*\(requisi[cç][aã]o[^)]*\)\s*$/i, "").trim(), rq = ($("#sm-falta", jm.el).value.match(/requisi[cç][aã]o (\d+)/i) || [])[1] || "";
        var cham = (String(s.descricao || "").match(/Chamado nº (\S+)/) || [])[1] || (porId(S.obras, s.obra_id) || {}).chamado || "", osS = ((String(s.descricao || "").match(/OS da AGE\s*(\d+)/i) || [])[1]) || ((osValor(s) || {}).os || "");
        if (!itensTxt) { A.avisar("Escreva ou leia primeiro a lista de material.", "erro"); return; }
        var loja = (porId(S.obras, s.obra_id) || {}).cliente || "";
        jm.fechar(); j.fechar();
        window.AGE_COLETAM.nova(P, { chamados: cham ? cham + (loja ? " — " + loja : "") : "", itens: itensTxt.split(/;\s*/).join("\n"), requisicao: rq, os: osS }, function () { location.hash = "#coletas"; });
      };
      var osDoServico = ((String(s.descricao || "").match(/OS da AGE\s*(\d+)/i) || [])[1]) || ((osValor(s) || {}).os || "");
      function aplicarReq(texto) {
        var r = lerRequisicaoPortal(texto), msg = $("#sm-reqmsg", jm.el);
        if (!r.itens.length) { msg.innerHTML = '<span style="color:#b91c1c">Não achei itens de material neste texto. Confira se copiou a tabela inteira (Árvore, Material, Embalagem, Qtde.).</span>'; return; }
        var aviso = r.os && osDoServico && r.os !== osDoServico ? ' <b style="color:#b91c1c">⚠️ A O.S. da requisição (' + esc(r.os) + ") é diferente da deste serviço (" + esc(osDoServico) + "): confira se é a obra certa.</b>" : "";
        $("#sm-falta", jm.el).value = textoRequisicao(r) + (r.req ? " (requisição " + r.req + (r.situacao ? ", " + r.situacao.toLowerCase() : "") + ")" : "");
        msg.innerHTML = '<span style="color:#166534">✔ ' + r.itens.length + " itens lidos" + (r.req ? " da requisição " + esc(r.req) : "") + (r.os ? " (O.S. " + esc(r.os) + ")" : "") + ". Confira e tire o que não falta.</span>" + aviso;
      }
      $("#sm-req-ler", jm.el).onclick = function () { aplicarReq($("#sm-req", jm.el).value); };
      $("#sm-req", jm.el).onpaste = function () { var ta = this; setTimeout(function () { aplicarReq(ta.value); }, 50); };
      $("#sm-reqf", jm.el).onchange = function () {
        var f = this.files[0]; if (!f) return;
        if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) { A.avisar("Leitor de arquivos indisponível: atualize a página (Ctrl+F5) ou cole o texto.", "erro"); return; }
        $("#sm-reqmsg", jm.el).textContent = "📖 Lendo o arquivo... (a 1ª vez demora)";
        window.AGE_PAG.lerArquivo(f, { psm: "6" }).then(function (tx) { tx = typeof tx === "string" ? tx : (tx && tx.texto) || ""; $("#sm-req", jm.el).value = tx; aplicarReq(tx); }).catch(function (e) { $("#sm-reqmsg", jm.el).innerHTML = '<span style="color:#b91c1c">' + esc(A.msgErro ? A.msgErro(e) : (e && e.message) || "Não consegui ler o arquivo.") + "</span>"; });
      };
      if (fontesMat.length) {
        var poeMat = function () { $("#sm-falta", jm.el).value = fontesMat[$("#sm-fonte", jm.el) ? Number($("#sm-fonte", jm.el).value) : 0].txt; };
        poeMat(); if ($("#sm-fonte", jm.el)) $("#sm-fonte", jm.el).onchange = poeMat;
      }
      $("#sm-ok", jm.el).onclick = function () {
        var b = this, dia = $("#sm-dia", jm.el).value, volta = $("#sm-volta", jm.el).value, falta = $("#sm-falta", jm.el).value.trim().replace(/\s*\n+\s*/g, " ");
        if (!dia) { A.avisar("Informe o dia.", "erro"); return; }
        if (!falta) { A.avisar("Escreva que material falta.", "erro"); return; }
        if (volta && volta < dia) { A.avisar("A data de volta não pode ser antes do dia.", "erro"); return; }
        A.ocupado(b, true, "Salvando...");
        gravarLinha("📦 " + br(dia) + ": AGUARDANDO MATERIAL: " + falta + (volta ? ". Voltar em " + br(volta) + "." : ""), volta ? { data_prevista: volta } : null, "📦 Registrado: aguardando material (o serviço continua aberto).", jm).catch(function (e) { A.ocupado(b, false); falhou(e); });
      };
    };
    $("#es-hist", el).onclick = function () { historicoVisitas(o); };
    blocoEquipe(el, s);
    $("#es-tel-linha", el).onclick = function (e) {
      if (!e.target.closest || !e.target.closest("[data-es-tel]")) return;
      editarTelLoja(o, function () { $("#es-tel-linha", el).innerHTML = htmlTelLoja(o); });
    };
    $("#es-osval", el).onclick = function () {
      var v = osValor(s) || {}, jo = A.janela('<p class="mudo peq" style="margin-top:0">Anote a <b>OS da AGE</b> e o <b>valor</b> como está no portal do cliente. Só grava uma linha na descrição; o serviço continua como está.</p>' +
        '<div class="duas"><div><label for="ov-os">Nº da OS *</label><input id="ov-os" inputmode="numeric" value="' + esc(v.os || "") + '"></div><div><label for="ov-val">Valor (R$) *</label><input id="ov-val" inputmode="decimal" placeholder="600,00" value="' + esc(v.valor || "") + '"></div></div>' +
        '<label for="ov-sit">Situação no portal</label><select id="ov-sit"><option>Aprovada</option><option>Aguardando aprovação</option><option>Reprovada</option></select>' +
        '<div class="acoes"><button class="prim" id="ov-ok">💾 Gravar</button><button id="ov-x">Cancelar</button></div>', { titulo: "💲 OS e valor aprovado" });
      if (v.sit) $("#ov-sit", jo.el).value = v.sit;
      $("#ov-x", jo.el).onclick = function () { jo.fechar(); };
      $("#ov-ok", jo.el).onclick = function () {
        var b = this, os = $("#ov-os", jo.el).value.trim().replace(/\D/g, ""), n = A.lerNumero($("#ov-val", jo.el).value);
        if (!os) { A.avisar("Informe o nº da OS (só números).", "erro"); return; }
        if (!(n > 0)) { A.avisar("Informe o valor.", "erro"); return; }
        var hoje = A.isoLocal(new Date()), br = hoje.slice(8, 10) + "/" + hoje.slice(5, 7) + "/" + hoje.slice(0, 4);
        var linha = "💲 OS " + os + " — " + $("#ov-sit", jo.el).value + " — R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " (registrado em " + br + ")";
        var resto = String(s.descricao || "").split("\n").filter(function (l) { return !RE_OSVAL.test(l); }).join("\n").trim();
        A.ocupado(b, true, "Salvando...");
        q(sb.from("servicos").update({ descricao: (resto ? resto + "\n" : "") + linha }).eq("id", id).select().single()).then(function (nv) {
          trocar(S.serv, nv); s = nv; jo.fechar(); j.fechar(); A.avisar("💲 OS e valor gravados.", "ok"); rota(); abrirServico(s.id);
        }).catch(function (e) { A.ocupado(b, false); falhou(e); });
      };
    };
    $("#es-comp", el).onclick = function () { A.compartilhar({ titulo: "Serviço · " + (o.cliente || ""), texto: msgServico(s, null, true) }); };
    $("#es-salvar", el).onclick = function () {
      var b = this, st = $("#es-st", el).value;
      var dados = { funcionario_id: nulo($("#es-func", el).value), data_prevista: nulo($("#es-data", el).value), status: st, descricao: nulo(val(el, "#es-desc")),
        pede_assinatura: $("#es-assin", el).checked };
      if ($("#es-etapa", el)) dados.etapa = $("#es-etapa", el).value;
      // concluido_em = quando terminou o serviço ou a visita de orçamento
      var fim = function (x) { return x === "concluido" || x === "aguardando"; };
      if (fim(st) && st !== s.status) dados.concluido_em = new Date().toISOString();
      if (!fim(st)) dados.concluido_em = null;
      var trocouFunc = dados.funcionario_id && dados.funcionario_id !== s.funcionario_id;
      A.ocupado(b, true, "Salvando...");
      q(sb.from("servicos").update(dados).eq("id", id).select().single()).then(function (n) {
        trocar(S.serv, n); s = n;
        A.ocupado(b, false);
        A.avisar("Salvo", "ok");
        $("#es-zap", el).innerHTML = botaoZap(n);
        if (!trocouFunc) { rota(); return; }
        A.avisar("Avise o novo funcionário pelo botão do WhatsApp.");
        return levarChamadosDaLoja([n]).then(function (lv) { $("#es-zap", el).innerHTML = botaoZap(n, lv.porServ[n.id]); rota(); }, function (e) { rota(); falhou(e); });
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    $("#es-apagar", el).onclick = function () {
      if (!A.confirmar("Apagar esta parte do serviço? Os registros de ponto e relatórios continuam guardados.")) return;
      q(sb.from("servicos").delete().eq("id", id)).then(function () { tirar(S.serv, id); j.fechar(); A.avisar("Apagado", "ok"); rota(); }).catch(falhou);
    };
  }

  // =================================================================
  // PONTO (cartão de ponto com fotos e GPS)
  // =================================================================
  function verPonto(c) {
    if (!filtroPonto) {
      var hoje = new Date(), seg = new Date(hoje);
      seg.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
      filtroPonto = { func: "", equipe: "", area: "", de: A.isoLocal(seg), ate: A.isoLocal(hoje) };
    }
    var F = filtroPonto;
    c.innerHTML = '<div class="cab-secao"><h2>Cartão de ponto</h2><span><button id="bp-aud" title="Ajustes feitos no ponto pelo responsável">📋 Histórico de ajustes</button> <button id="bp-csv">⬇ Planilha (CSV)</button></span></div>' +
      '<div class="filtros"><select id="fp-eq" aria-label="Equipe"><option value="">Todas as equipes</option><option value="eletrica">⚡ Equipe Elétrica</option><option value="pintura">🎨 Equipe Pintura</option></select><select id="fp-func" aria-label="Funcionário"><option value="">Todos os funcionários</option>' +
      S.func.filter(function (f) { return !F.equipe || f.area === F.equipe || f.area === "ambos"; }).map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + "</option>"; }).join("") + "</select>" +
      '<select id="fp-area" aria-label="Serviço"><option value="">Serviço: todos</option><option value="eletrica">⚡ Elétrica</option><option value="pintura">🎨 Pintura</option></select>' +
      '<input type="date" id="fp-de" aria-label="De"><input type="date" id="fp-ate" aria-label="Até"></div><div id="lista-ponto">' + carregando() + "</div>";
    if (F.func && !S.func.some(function (f) { return f.id === F.func && (!F.equipe || f.area === F.equipe || f.area === "ambos"); })) F.func = "";
    $("#fp-eq").value = F.equipe || ""; $("#fp-func").value = F.func; $("#fp-area").value = F.area || ""; $("#fp-de").value = F.de; $("#fp-ate").value = F.ate;
    $("#fp-eq").onchange = function () { F.equipe = this.value; verPonto(c); };
    ["#fp-func", "#fp-area", "#fp-de", "#fp-ate"].forEach(function (s) {
      $(s).onchange = function () { F.func = $("#fp-func").value; F.area = $("#fp-area").value; F.de = $("#fp-de").value; F.ate = $("#fp-ate").value; carregar(); };
    });
    var dias = [];
    $("#bp-csv").onclick = function () { baixarCsv(dias); };
    $("#bp-aud").onclick = function () { if (window.AGE_PONTOAUD) window.AGE_PONTOAUD.historico(P, F.func || ""); else A.avisar("Atualize a página (Ctrl+Shift+R).", "erro"); };

    function carregar() {
      var l = $("#lista-ponto");
      if (!F.de || !F.ate || F.de > F.ate) { l.innerHTML = '<div class="aviso">Escolha um período válido.</div>'; return; }
      l.innerHTML = carregando();
      var ini = new Date(F.de + "T00:00:00"), fim = new Date(F.ate + "T00:00:00");
      fim.setDate(fim.getDate() + 1);
      var cons = sb.from("pontos").select("*").gte("criado_em", ini.toISOString()).lt("criado_em", fim.toISOString()).order("criado_em").limit(5000);
      if (F.func) cons = cons.eq("funcionario_id", F.func);
      q(cons).then(function (pts) {
        pts.forEach(registrarInfoPonto);
        // área de cada ponto: a do serviço em que foi batido (elétrica ou pintura); sem serviço = sem área
        var areaDe = function (p) { var sv = p.servico_id ? porId(S.serv, p.servico_id) : null; return sv && (sv.categoria === "eletrica" || sv.categoria === "pintura") ? sv.categoria : ""; };
        var grupos = {};
        pts.forEach(function (p) {
          var k = A.isoLocal(new Date(p.criado_em)) + "|" + p.funcionario_id;
          (grupos[k] = grupos[k] || []).push(p);
        });
        var hojeIso = A.isoLocal(new Date());
        dias = Object.keys(grupos).map(function (k) {
          var ps = grupos[k], dia = k.split("|")[0];
          var hr = calcHoras(ps, dia === hojeIso ? Date.now() : null);
          var ch = ps.filter(function (p) { return p.tipo === "chegada"; }), sa = ps.filter(function (p) { return p.tipo === "saida"; });
          var ars = ps.map(areaDe).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
          return { dia: dia, func: ps[0].funcionario_id, repetidos: pontosRepetidos(ps), areas: ars, area: ars.length === 1 ? ars[0] : ars.length ? "misto" : "", pontos: ps, horas: hr, chegada: ch[0], saida: sa[sa.length - 1], semGps: ps.filter(function (p) { return p.lat === null && !/^manual\//.test(p.foto); }).length };
        }).sort(function (a, b) { return a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : nomeFunc(a.func).localeCompare(nomeFunc(b.func)); });

        var todosDias = dias;
        var daEquipe = function (fid) { var fu = porId(S.func, fid); return !F.equipe || !!fu && (fu.area === F.equipe || fu.area === "ambos"); };
        dias = dias.filter(function (d) { return daEquipe(d.func); });
        if (F.area) dias = dias.filter(function (d) { return d.areas.indexOf(F.area) >= 0; });   // dia em que houve ponto em serviço dessa área
        if (!dias.length) { l.innerHTML = '<div class="cartao vazio">Nenhum registro neste período' + (F.equipe ? " na equipe " + (F.equipe === "eletrica" ? "Elétrica" : "Pintura") : "") + (F.area ? " na área " + (F.area === "eletrica" ? "Elétrica" : "Pintura") : "") + ".</div>"; return; }
        var tot = {};
        dias.forEach(function (d) { var t = tot[d.func] = tot[d.func] || { ms: 0, dias: 0, eletrica: 0, pintura: 0, misto: 0, sem: 0 }; t.ms += d.horas.total; t.dias++; t[d.area === "eletrica" ? "eletrica" : d.area === "pintura" ? "pintura" : d.area === "misto" ? "misto" : "sem"] += d.horas.total; });
        var nomeArea = function (a) { return a === "eletrica" ? "⚡ Elétrica" : a === "pintura" ? "🎨 Pintura" : a === "misto" ? "Elétrica + pintura" : "Sem serviço"; };
        var h = '<div class="cartao"><h3>Resumo do período' + (F.area ? " · " + (F.area === "eletrica" ? "⚡ Elétrica" : "🎨 Pintura") : "") + '</h3><div class="tabela-caixa"><table><thead><tr><th>Funcionário</th><th class="num">Dias</th><th class="num">Horas</th><th class="num">⚡ Elétrica</th><th class="num">🎨 Pintura</th><th class="num">Misto/sem</th></tr></thead><tbody>' +
          (function () {
            var ar = function (fid) { var fu = porId(S.func, fid); return fu && fu.area ? fu.area : "ambos"; }, ordemEq = { eletrica: 0, pintura: 1, ambos: 2 }, ult = null;
            return Object.keys(tot).sort(function (a, b) { return (ordemEq[ar(a)] - ordemEq[ar(b)]) || nomeFunc(a).localeCompare(nomeFunc(b)); }).map(function (fid) {
              var cab = "";
              if (!F.equipe && ar(fid) !== ult) { ult = ar(fid); cab = '<tr><td colspan="6" style="background:var(--sup2);font-weight:700">' + (ult === "eletrica" ? "⚡ Equipe Elétrica" : ult === "pintura" ? "🎨 Equipe Pintura" : "⚡🎨 Elétrica e pintura") + "</td></tr>"; }
              var t = tot[fid];
              return cab + "<tr><td>" + esc(nomeFunc(fid)) + '</td><td class="num">' + t.dias + '</td><td class="num">' + A.duracao(t.ms) + '</td><td class="num">' + A.duracao(t.eletrica) + '</td><td class="num">' + A.duracao(t.pintura) + '</td><td class="num">' + A.duracao(t.misto + t.sem) + "</td></tr>";
            }).join("");
          })() + '</tbody></table></div><p class="mudo peq" style="margin:6px 0 0">A área vem do serviço em que o ponto foi batido. Dia com serviços de elétrica e de pintura aparece como "Elétrica + pintura" (as horas não são divididas entre as duas).</p></div>';
        var diaAtual = null;
        dias.forEach(function (d) {
          if (d.dia !== diaAtual) {
            diaAtual = d.dia;
            var dt = new Date(d.dia + "T12:00:00");
            h += '<h3 style="margin:16px 0 8px">' + esc(dt.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })) + "</h3>";
          }
          h += '<div class="cartao"><div class="linha"><b>' + esc(nomeFunc(d.func)) + "</b>" + '<span class="selo ' + (d.area === "eletrica" ? "eletrica" : d.area === "pintura" ? "pintura" : "") + '">' + nomeArea(d.area) + "</span>" +
            '<span class="peq">Chegada <b>' + (d.chegada ? A.hora(d.chegada.criado_em) : "—") + "</b> · Saída <b>" + (d.saida ? A.hora(d.saida.criado_em) : "—") + "</b></span>" +
            (d.horas.emAberto ? '<span class="selo atencao">' + (d.dia === hojeIso ? "ainda trabalhando" : "sem saída") + "</span>" : "") +
            (d.semGps ? '<span class="selo critico">' + d.semGps + " sem GPS</span>" : "") +
            (d.repetidos.length ? '<span class="selo atencao">⚠️ ' + d.repetidos.length + " chegada(s) repetida(s)</span> " + '<button class="peq" data-pt-rep="' + esc(d.dia + "|" + d.func) + '">🧹 Remover repetidas</button>' : "") +
            (d.horas.emAberto && d.dia !== hojeIso && d.chegada ? '<button class="peq" data-pt-saida="' + esc(d.dia + "|" + d.func) + '">➕ Lançar saída</button>' : "") +
            '<button class="peq" data-pt-ajustar="' + esc(d.dia + "|" + d.func) + '" title="Conferir e corrigir chegada e saída (fica registrado)">🛠 Ajustar</button>' +
            '<span class="dir forte">' + A.duracao(d.horas.total) + "</span></div>" +
            '<div class="fotos">' + d.pontos.map(function (p) { return htmlFoto(p.foto, (d.repetidos.indexOf(p) >= 0 ? "⚠ repetida " : "") + A.TIPO_PONTO[p.tipo] + " " + A.hora(p.criado_em)); }).join("") + "</div></div>";
        });
        l.innerHTML = h;
        $$("[data-pt-rep]", l).forEach(function (b) {
          b.onclick = function () {
            var par = b.dataset.ptRep.split("|"), d = dias.filter(function (x) { return x.dia === par[0] && x.func === par[1]; })[0];
            if (d) removerRepetidos(d.repetidos, carregar);
          };
        });
        hidratarFotos(l);
        // auditoria: corrigir hora, acrescentar ou apagar registro lançado pelo responsável (com motivo e histórico)
        $$("[data-pt-ajustar]", l).forEach(function (b) {
          b.onclick = function () {
            var par = b.dataset.ptAjustar.split("|"), d = dias.filter(function (x) { return x.dia === par[0] && x.func === par[1]; })[0];
            if (!window.AGE_PONTOAUD) { A.avisar("Atualize a página (Ctrl+Shift+R).", "erro"); return; }
            window.AGE_PONTOAUD.ajustar(P, par[0], par[1], d ? d.pontos : [], carregar);
          };
        });
        // esqueceu de bater a saída: o responsável lança a hora (fica marcado como lançado por você, sem foto)
        $$("[data-pt-saida]", l).forEach(function (b) {
          b.onclick = function () {
            var par = b.dataset.ptSaida.split("|"), dia = par[0], fid = par[1];
            var ch = dias.filter(function (x) { return x.dia === dia && x.func === fid; })[0];
            if (!ch || !ch.chegada) return;
            var j = A.janela('<p class="peq mudo" style="margin-top:0"><b>' + esc(nomeFunc(fid)) + "</b> · " + esc(A.dataSimples(dia)) + " · chegada às <b>" + A.hora(ch.chegada.criado_em) + "</b>. Informe a hora em que ele realmente saiu.</p>" +
              '<label for="ls-hora">Hora da saída</label><input id="ls-hora" type="time">' +
              '<label for="ls-obs">Observação</label><input id="ls-obs" value="Saída não registrada; lançada pelo responsável." maxlength="200">' +
              '<div id="ls-erro"></div><div class="acoes"><button class="prim" id="ls-ok">Lançar saída</button></div>', { titulo: "➕ Lançar saída", semRascunho: true }), el = j.el;
            $("#ls-ok", el).onclick = function () {
              var hora = $("#ls-hora", el).value;
              if (!hora) { $("#ls-erro", el).innerHTML = '<div class="aviso erro">Informe a hora da saída.</div>'; return; }
              var quando = new Date(dia + "T" + hora + ":00");
              if (isNaN(quando) || quando <= new Date(ch.chegada.criado_em)) { $("#ls-erro", el).innerHTML = '<div class="aviso erro">A saída precisa ser depois da chegada (' + esc(A.hora(ch.chegada.criado_em)) + ").</div>"; return; }
              if (quando > new Date()) { $("#ls-erro", el).innerHTML = '<div class="aviso erro">A hora não pode estar no futuro.</div>'; return; }
              A.ocupado(this, true, "Lançando...");
              var btn = this;
              q(sb.from("pontos").insert({ funcionario_id: fid, tipo: "saida", foto: "manual/" + A.uuid(), criado_em: quando.toISOString(), observacao: ($("#ls-obs", el).value.trim() || "Saída lançada pelo responsável.") }).select().single())
                .then(function () { j.fechar(); A.avisar("Saída lançada", "ok"); carregar(); })
                .catch(function (e) { A.ocupado(btn, false); falhou(e); });
            };
          };
        });
      }).catch(function (e) { l.innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; });
    }
    carregar();
  }

  function baixarCsv(dias) {
    if (!dias || !dias.length) { A.avisar("Nada para exportar neste período."); return; }
    var cel = function (t) { t = String(t === null || t === undefined ? "" : t); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    var linhas = [["Data", "Funcionário", "Primeira chegada", "Última saída", "Horas trabalhadas", "Registros", "Sem GPS", "Situação", "Área"]];
    dias.slice().sort(function (a, b) { return a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : nomeFunc(a.func).localeCompare(nomeFunc(b.func)); }).forEach(function (d) {
      linhas.push([A.dataSimples(d.dia), nomeFunc(d.func), d.chegada ? A.hora(d.chegada.criado_em) : "", d.saida ? A.hora(d.saida.criado_em) : "",
        A.duracao(d.horas.total), d.pontos.length, d.semGps, d.horas.emAberto ? "sem saída" : "ok", d.area === "eletrica" ? "Elétrica" : d.area === "pintura" ? "Pintura" : d.area === "misto" ? "Elétrica e pintura" : "Sem serviço"]);
    });
    var csv = "﻿" + linhas.map(function (l) { return l.map(cel).join(";"); }).join("\r\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "ponto-" + filtroPonto.de + "-a-" + filtroPonto.ate + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  // =================================================================
  // VEÍCULOS (placa e KM: início e fim do uso, com foto do painel e GPS)
  // =================================================================
  var filtroVeic = null;
  function placaVeic(id) { var v = porId(S.veic, id); return v ? v.placa : "—"; }
  function nomeComb(c) { return { reserva: "reserva", "1/4": "1/4", "1/2": "1/2", "3/4": "3/4", cheio: "cheio" }[c] || String(c || ""); }
  // KM de ponto a ponto: diferença entre registros seguidos (saída do carro → loja A → loja B → fim)
  function trechosUso(u) {
    var seq = [u.ini].concat(u.lojas || [], [u.fim]).filter(Boolean), t = [];
    for (var i = 1; i < seq.length; i++) {
      var a = seq[i - 1], b = seq[i], d = b.km - a.km;
      t.push({ de: a, para: b, km: d, ruim: d < 0,
        nome: (a.tipo === "inicio" ? "Saída do carro" : (a.tipo === "chegada" ? "Chegada " : "Saída ") + (lojaDoKm(a) || "loja")) + " → " + (b.tipo === "fim" ? "fim (devolveu)" : (b.tipo === "chegada" ? "chegada " : "saída ") + (lojaDoKm(b) || "loja")) });
    }
    return t;
  }
  function htmlTrechos(u) {
    var t = trechosUso(u);
    if (!t.length) return "";
    return '<div class="peq" style="margin-top:4px"><b>KM ponto a ponto:</b><br>' + t.map(function (x) { return esc(x.nome) + ": <b>" + (x.ruim ? "KM inconsistente" : A.numero(x.km, 0) + " km") + "</b>"; }).join("<br>") + "</div>";
  }
  // ⛽ abastecimentos lançados nos registros de KM do uso (servicos/abastecimento.sql)
  function abastDe(u) { return [u.ini].concat(u.lojas || [], [u.fim]).filter(function (k) { return k && Number(k.abast_total) > 0; }); }
  function htmlAbast(u) {
    var a = abastDe(u); if (!a.length) return "";
    return '<div class="peq" style="margin-top:4px">' + a.map(function (k) { return "⛽ Abasteceu <b>" + A.dinheiro(Number(k.abast_total)) + "</b> (" + A.numero(Number(k.abast_litros), 2) + " L × " + A.dinheiro(Number(k.abast_preco_litro)) + "/L) · " + A.hora(k.criado_em) + ((k.tipo === "loja" || k.tipo === "chegada") && lojaDoKm(k) ? " · " + esc(lojaDoKm(k)) : ""); }).join("<br>") + "</div>";
  }
  // 🚦 luzes de alerta marcadas pelo motorista (servicos/luzes-painel.sql)
  function luzesDe(u) { return [u.ini].concat(u.lojas || [], [u.fim]).filter(function (k) { return k && Array.isArray(k.luzes) && k.luzes.length; }); }
  function htmlLuzes(u) {
    var a = luzesDe(u); if (!a.length || !window.AGE_LUZES) return "";
    return '<div class="peq" style="margin-top:4px">' + a.map(function (k) { var g = window.AGE_LUZES.temGrave(k.luzes); return '<span class="selo ' + (g ? "critico" : "atencao") + '">🚦 ' + (g ? "luz GRAVE" : "luz acesa") + "</span> " + esc(window.AGE_LUZES.txt(k.luzes)) + " · " + A.hora(k.criado_em); }).join("<br>") + "</div>";
  }
  function refUso(u) { return u.ini || u.fim || (u.lojas && u.lojas[0]); }
  function lojaDoKm(k) { var s = k && k.servico_id ? porId(S.serv, k.servico_id) : null, o = s ? porId(S.obras, s.obra_id) : null; return o ? o.cliente : ""; }
  function registrarInfoKm(k) {
    infoFoto[k.foto] = "<b>🚗 " + esc(placaVeic(k.veiculo_id)) + " · " + (k.tipo === "fim" ? "fim do uso" : k.tipo === "loja" ? "saída da loja / serviço" : k.tipo === "chegada" ? "chegada na loja / serviço" : "início do uso") + "</b> · " + esc(nomeFunc(k.funcionario_id)) +
      "<br>KM informado: <b>" + A.numero(k.km, 0) + "</b>" + (k.combustivel ? " · ⛽ combustível: <b>" + esc(nomeComb(k.combustivel)) + "</b>" : "") + (Array.isArray(k.luzes) && k.luzes.length && window.AGE_LUZES ? " · 🚦 " + esc(window.AGE_LUZES.txt(k.luzes)) : "") + " · " + A.dataHora(k.criado_em) + " (hora do servidor)<br>" +
      (k.lat !== null ? '<a href="' + A.linkMapa(k.lat, k.lng) + '" target="_blank" rel="noopener">📍 Ver no mapa</a> <span class="mudo peq">(precisão ±' + Math.round(k.precisao || 0) + " m)</span>" :
        '<span class="selo critico">sem GPS</span>');
  }
  // junta cada início com o fim seguinte do mesmo funcionário e veículo
  function usosKm(regs) {
    var usos = [], abertos = {};
    regs.slice().sort(function (a, b) { return new Date(a.criado_em) - new Date(b.criado_em); }).forEach(function (k) {
      var c = k.funcionario_id + "|" + k.veiculo_id;
      if (k.tipo === "inicio") {
        if (abertos[c]) usos.push(abertos[c]);
        abertos[c] = { func: k.funcionario_id, veic: k.veiculo_id, ini: k, fim: null, lojas: [] };
      } else if (k.tipo === "loja" || k.tipo === "chegada") {
        if (!abertos[c]) abertos[c] = { func: k.funcionario_id, veic: k.veiculo_id, ini: null, fim: null, lojas: [] };
        abertos[c].lojas.push(k);
      } else if (abertos[c]) { abertos[c].fim = k; usos.push(abertos[c]); delete abertos[c]; }
      else usos.push({ func: k.funcionario_id, veic: k.veiculo_id, ini: null, fim: k, lojas: [] });
    });
    Object.keys(abertos).forEach(function (c) { usos.push(abertos[c]); });
    usos.forEach(function (u) { u.km = u.ini && u.fim ? u.fim.km - u.ini.km : null; });
    return usos.sort(function (a, b) { return new Date(refUso(b).criado_em) - new Date(refUso(a).criado_em); });
  }
  function linhaUsoHoje(u) {
    return '<div class="peq" style="margin-top:4px">🚗 <b>' + esc(placaVeic(u.veic)) + "</b> · " +
      (u.ini ? "início " + A.hora(u.ini.criado_em) + " (" + A.numero(u.ini.km, 0) + " km" + (u.ini.combustivel ? ", ⛽ " + esc(nomeComb(u.ini.combustivel)) : "") + ")" : "sem início") +
      (u.lojas || []).map(function (k) { return (k.tipo === "chegada" ? " → 📍 chegada " : " → 🏪 saída ") + (lojaDoKm(k) ? esc(lojaDoKm(k)) + " " : "") + A.hora(k.criado_em) + " (" + A.numero(k.km, 0) + " km" + (k.combustivel ? ", ⛽ " + esc(nomeComb(k.combustivel)) : "") + ")"; }).join("") + " → " +
      (u.fim ? "fim " + A.hora(u.fim.criado_em) + " (" + A.numero(u.fim.km, 0) + " km" + (u.fim.combustivel ? ", ⛽ " + esc(nomeComb(u.fim.combustivel)) : "") + ")" : '<span class="selo atencao">em uso</span>') +
      (u.km !== null ? " · <b>" + A.numero(u.km, 0) + " km rodados</b>" : "") + "</div>" + (u.lojas && u.lojas.length ? htmlTrechos(u) : "");
  }

  function verVeiculos(c) {
    if (S.semVeic) {
      c.innerHTML = '<div class="cab-secao"><h2>🚗 Veículos</h2></div><div class="aviso">Para usar esta área, rode de novo o arquivo <b>supabase.sql</b> no Supabase (SQL Editor → colar tudo → Run). Depois toque em ↻.</div>';
      return;
    }
    if (!filtroVeic) { var h0 = new Date(), d7 = new Date(); d7.setDate(d7.getDate() - 6); filtroVeic = { de: A.isoLocal(d7), ate: A.isoLocal(h0), veic: "", func: "" }; }
    var F = filtroVeic, usos = [];
    c.innerHTML = '<div class="cab-secao"><h2>🚗 Veículos</h2><button class="prim" id="bv-novo">+ Veículo</button></div>' +
      (S.veic.length ? '<div class="grade">' + S.veic.map(function (v) {
        return '<button class="ladrilho" data-veic="' + v.id + '" style="text-align:left;cursor:pointer;white-space:normal;display:block;min-width:0' + (v.ativo ? "" : ";opacity:.55") + '"><div class="r">' + esc(v.modelo || "Veículo") +
          (v.ativo ? "" : " · inativo") + '</div><div class="v" style="font-size:22px">' + esc(v.placa) + '</div><div class="d" id="bv-ult-' + v.id + '">…</div></button>';
      }).join("") + "</div>" : '<div class="cartao vazio">Cadastre os veículos da empresa (placa e modelo). Eles aparecem no app dos funcionários para registrar o KM.</div>') +
      '<div class="filtros"><input type="date" id="fv-de" aria-label="De"><input type="date" id="fv-ate" aria-label="Até">' +
      '<select id="fv-veic" aria-label="Veículo"><option value="">Todos os veículos</option>' + S.veic.map(function (v) { return '<option value="' + v.id + '">' + esc(v.placa) + "</option>"; }).join("") + "</select>" +
      '<select id="fv-func" aria-label="Funcionário"><option value="">Todos os funcionários</option>' + S.func.map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + "</option>"; }).join("") + "</select>" +
      '<button id="bv-csv">⬇ Planilha (Excel)</button></div><div id="em-contatos"></div><div id="oc-lista"></div><div id="mv-lista"></div><div id="lista-km">' + carregando() + "</div>";
    if (window.AGE_OCVEIC) window.AGE_OCVEIC.secao($("#oc-lista", c), P);
    if (window.AGE_OCVEIC && window.AGE_OCVEIC.contatos) window.AGE_OCVEIC.contatos($("#em-contatos", c), P);
    if (window.AGE_MANVEIC) window.AGE_MANVEIC.secao($("#mv-lista", c), P);
    $("#fv-de").value = F.de; $("#fv-ate").value = F.ate; $("#fv-veic").value = F.veic; $("#fv-func").value = F.func;
    ["#fv-de", "#fv-ate", "#fv-veic", "#fv-func"].forEach(function (s) { $(s).onchange = function () { F.de = $("#fv-de").value; F.ate = $("#fv-ate").value; F.veic = $("#fv-veic").value; F.func = $("#fv-func").value; carregar(); }; });
    $("#bv-novo").onclick = function () { editarVeiculo(null); };
    $$("[data-veic]", c).forEach(function (b) { b.onclick = function () { editarVeiculo(b.dataset.veic); }; });
    $("#bv-csv").onclick = function () { csvKm(usos); };
    if (S.veic.length) q(sb.from("km_registros").select("veiculo_id,km,criado_em").order("criado_em", { ascending: false }).limit(300)).then(function (ult) {
      S.veic.forEach(function (v) {
        var x = ult.filter(function (k) { return k.veiculo_id === v.id; })[0], el = $("#bv-ult-" + v.id);
        if (el) el.textContent = x ? "último KM " + A.numero(x.km, 0) + " · " + A.data(x.criado_em) : "sem registro";
      });
    }).catch(function () { /* só o resumo */ });
    function carregar() {
      var l = $("#lista-km");
      if (!F.de || !F.ate) { l.innerHTML = '<div class="aviso">Escolha o período.</div>'; return; }
      var ini = new Date(F.de + "T00:00:00"), fim = new Date(F.ate + "T00:00:00"); fim.setDate(fim.getDate() + 1);
      var cons = sb.from("km_registros").select("*").gte("criado_em", ini.toISOString()).lt("criado_em", fim.toISOString()).order("criado_em");
      if (F.veic) cons = cons.eq("veiculo_id", F.veic);
      if (F.func) cons = cons.eq("funcionario_id", F.func);
      l.innerHTML = carregando();
      var eqP = Promise.all([
        q(sb.from("servico_equipe").select("servico_id,funcionario_id,papel").limit(3000)).catch(function () { return []; }),
        q(sb.from("pontos").select("funcionario_id,servico_id,tipo,criado_em").in("tipo", ["chegada", "saida"]).gte("criado_em", ini.toISOString()).lt("criado_em", fim.toISOString()).limit(5000)).catch(function () { return []; })
      ]);
      q(cons).then(function (regs) { return eqP.then(function (e) { equipeKm = { eq: e[0], pt: e[1] }; return regs; }); }).then(function (regs) {
        regs.forEach(registrarInfoKm);
        usos = usosKm(regs);
        if (!usos.length) { l.innerHTML = '<div class="cartao vazio">Nenhum registro de KM neste período.</div>'; return; }
        var tot = {};
        usos.forEach(function (u) {
          var ab = abastDe(u); if (u.km === null && !ab.length) return;
          var t = tot[u.veic] = tot[u.veic] || { km: 0, usos: 0, rs: 0, lt: 0 };
          if (u.km !== null) { t.km += u.km; t.usos++; }
          ab.forEach(function (k) { t.rs += Number(k.abast_total); t.lt += Number(k.abast_litros) || 0; });
        });
        l.innerHTML = (Object.keys(tot).length ? '<div class="cartao"><h3>Total no período</h3>' + Object.keys(tot).map(function (vid) {
          return '<div class="linha"><b>' + esc(placaVeic(vid)) + '</b><span class="dir">' + A.numero(tot[vid].km, 0) + " km · " + tot[vid].usos + " uso(s)</span></div>" +
            (tot[vid].rs > 0 ? '<div class="peq mudo">⛽ Combustível no período: <b>' + A.dinheiro(tot[vid].rs) + "</b> · " + A.numero(tot[vid].lt, 1) + " L" + (tot[vid].km > 0 ? " · " + A.dinheiro(tot[vid].rs / tot[vid].km) + " por km rodado (gasto lançado ÷ km do período)" : "") + "</div>" : "");
        }).join("") + "</div>" : "") +
        usos.map(function (u) {
          var dia = refUso(u).criado_em;
          return '<div class="cartao"><div class="linha"><b>🚗 ' + esc(placaVeic(u.veic)) + "</b><span>" + esc(nomeFunc(u.func)) + "</span>" +
            (u.km !== null ? '<span class="dir forte">' + A.numero(u.km, 0) + " km</span>" : '<span class="dir selo atencao">' + (u.ini ? "sem registro de fim" : "sem registro de início") + "</span>") + "</div>" +
            '<div class="peq mudo">' + A.data(dia) + " · " + (u.ini ? "início " + A.hora(u.ini.criado_em) + " com " + A.numero(u.ini.km, 0) + " km" + (u.ini.combustivel ? " · ⛽ " + esc(nomeComb(u.ini.combustivel)) : "") + (u.ini.lat === null ? " (sem GPS)" : "") : "—") +
            " → " + (u.fim ? "fim " + A.hora(u.fim.criado_em) + " com " + A.numero(u.fim.km, 0) + " km" + (u.fim.combustivel ? " · ⛽ " + esc(nomeComb(u.fim.combustivel)) : "") + (u.fim.lat === null ? " (sem GPS)" : "") : "—") + "</div>" +
            (u.lojas && u.lojas.length ? '<div class="peq" style="margin-top:4px">' + u.lojas.map(function (k) { return (k.tipo === "chegada" ? "📍 Chegada " : "🏪 Saída ") + (lojaDoKm(k) ? esc(lojaDoKm(k)) + " " : "") + A.hora(k.criado_em) + " · " + A.numero(k.km, 0) + " km" + (k.combustivel ? " · ⛽ " + esc(nomeComb(k.combustivel)) : ""); }).join("<br>") + "</div>" : "") + htmlTrechos(u) + htmlAbast(u) + htmlLuzes(u) + htmlQuemFoi(u) +
            '<div class="fotos">' + [u.ini].concat(u.lojas || [], [u.fim]).filter(Boolean).map(function (k) { return htmlFoto(k.foto, (k.tipo === "fim" ? "Fim " : k.tipo === "loja" ? "Saída loja " : k.tipo === "chegada" ? "Chegada loja " : "Início ") + A.hora(k.criado_em)); }).join("") + "</div></div>";
        }).join("") + '<p class="mudo peq">Toque na foto para ver o painel do carro e o local (GPS). Os lugares visitados aparecem no <a href="#ponto">Ponto</a> (chegada e saída com GPS).</p>';
        hidratarFotos(l);
      }).catch(function (e) { l.innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; });
    }
    carregar();
  }
  var equipeKm = { eq: [], pt: [] };
  // 👥 quem foi no carro: ajudantes e outros profissionais dos serviços que o motorista atendeu naquele dia
  function htmlQuemFoi(u) {
    var dia = A.isoLocal(new Date(refUso(u).criado_em));
    var meus = equipeKm.pt.filter(function (p) { return p.funcionario_id === u.func && p.servico_id && A.isoLocal(new Date(p.criado_em)) === dia; });
    var ids = {}; meus.forEach(function (p) { ids[p.servico_id] = 1; });
    var gente = {};
    equipeKm.eq.forEach(function (m) {
      if (!ids[m.servico_id]) return;
      var g = gente[m.funcionario_id] = gente[m.funcionario_id] || { papel: m.papel, lojas: [] };
      var sv = porId(S.serv, m.servico_id), ob = sv && porId(S.obras, sv.obra_id), nome = ob ? ob.cliente : "";
      var pt = equipeKm.pt.filter(function (p) { return p.funcionario_id === m.funcionario_id && p.servico_id === m.servico_id && p.tipo === "chegada" && A.isoLocal(new Date(p.criado_em)) === dia; })[0];
      var txt = nome + (pt ? " (chegou " + A.hora(pt.criado_em) + ")" : " (sem chegada registrada)");
      if (g.lojas.indexOf(txt) < 0) g.lojas.push(txt);
    });
    var ks = Object.keys(gente);
    if (!ks.length) return "";
    return '<div class="peq" style="margin-top:4px">👥 <b>Foram junto:</b> ' + ks.map(function (id) {
      return esc(nomeFunc(id)) + " (" + (gente[id].papel === "ajudante" ? "ajudante" : "profissional") + ") — " + gente[id].lojas.map(esc).join("; ");
    }).join(" · ") + "</div>";
  }
  function csvKm(usos) {
    if (!usos || !usos.length) { A.avisar("Nada para exportar neste período."); return; }
    var cel = function (t) { t = String(t === null || t === undefined ? "" : t); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    var linhas = [["Data", "Veículo", "Funcionário", "Início (hora)", "KM início", "Combustível início", "Fim (hora)", "KM fim", "Combustível fim", "KM rodados", "Paradas em lojas (hora, KM, combustível)", "KM ponto a ponto", "Abastecimento (R$)", "Litros", "R$ por litro"]];
    usos.slice().reverse().forEach(function (u) {
      linhas.push([A.data(refUso(u).criado_em), placaVeic(u.veic), nomeFunc(u.func), u.ini ? A.hora(u.ini.criado_em) : "", u.ini ? u.ini.km : "", u.ini ? nomeComb(u.ini.combustivel) : "",
        u.fim ? A.hora(u.fim.criado_em) : "", u.fim ? u.fim.km : "", u.fim ? nomeComb(u.fim.combustivel) : "", u.km === null ? "" : u.km,
        (u.lojas || []).map(function (k) { return (lojaDoKm(k) ? lojaDoKm(k) + " " : "") + A.hora(k.criado_em) + " " + k.km + " km " + nomeComb(k.combustivel); }).join(" | "), trechosUso(u).map(function (x) { return x.nome + " " + x.km + " km"; }).join(" | "),
        abastDe(u).reduce(function (t, k) { return t + Number(k.abast_total); }, 0) || "", abastDe(u).reduce(function (t, k) { return t + Number(k.abast_litros); }, 0) || "", abastDe(u).map(function (k) { return k.abast_preco_litro; }).join(" | ")]);
    });
    var csv = "﻿" + linhas.map(function (l) { return l.map(cel).join(";"); }).join("\r\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "km-veiculos-" + filtroVeic.de + "-a-" + filtroVeic.ate + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function editarVeiculo(id) {
    var v = id ? porId(S.veic, id) : null;
    var j = A.janela('<label for="ev-placa">Placa *</label><input id="ev-placa" maxlength="10" placeholder="ABC1D23" style="text-transform:uppercase">' +
      '<label for="ev-mod">Modelo</label><input id="ev-mod" maxlength="80" placeholder="Ex.: Fiat Strada branca">' +
      (v ? '<label class="marca-linha"><input type="checkbox" id="ev-ativo"> Ativo (aparece no app dos funcionários)</label>' : "") +
      '<div class="acoes"><button class="prim" id="ev-salvar">Salvar</button>' + (v ? '<button class="perigo" id="ev-apagar">Apagar</button>' : "") + "</div>",
      { titulo: v ? "Veículo " + v.placa : "Novo veículo" });
    var el = j.el;
    if (v) { $("#ev-placa", el).value = v.placa; $("#ev-mod", el).value = v.modelo || ""; $("#ev-ativo", el).checked = v.ativo; }
    $("#ev-salvar", el).onclick = function () {
      var placa = val(el, "#ev-placa").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (placa.length < 6) { A.avisar("Informe a placa (ex.: ABC1D23).", "erro"); return; }
      var b = this, dados = { placa: placa, modelo: nulo(val(el, "#ev-mod")) };
      if (v) dados.ativo = $("#ev-ativo", el).checked;
      A.ocupado(b, true, "Salvando...");
      q(v ? sb.from("veiculos").update(dados).eq("id", v.id).select().single() : sb.from("veiculos").insert(dados).select().single()).then(function (n) {
        trocar(S.veic, n); S.veic.sort(function (a, b2) { return a.placa.localeCompare(b2.placa); }); j.fechar(); A.avisar("Salvo", "ok"); rota();
      }).catch(function (e) {
        A.ocupado(b, false);
        if (/duplicate|unique/i.test(A.msgErro(e))) A.avisar("Esta placa já está cadastrada.", "erro"); else falhou(e);
      });
    };
    if (v) $("#ev-apagar", el).onclick = function () {
      if (!A.confirmar("Apagar o veículo " + v.placa + "? Só é possível se ainda não tiver registros de KM.")) return;
      q(sb.from("veiculos").delete().eq("id", v.id)).then(function () { tirar(S.veic, v.id); j.fechar(); A.avisar("Apagado", "ok"); rota(); }).catch(function (e) {
        if (/foreign key|violates/i.test(A.msgErro(e))) A.avisar("Este veículo já tem registros de KM. Desmarque “Ativo” em vez de apagar.", "erro"); else falhou(e);
      });
    };
  }

  // =================================================================
  // RELATÓRIOS (enviados pelos funcionários)
  // =================================================================
  function htmlCartaoRel(r) {
    var s = porId(S.serv, r.servico_id), o = s ? porId(S.obras, s.obra_id) : null;
    return '<div class="cartao clic" data-rel="' + r.id + '"' + (r.lido ? "" : ' style="border-left:4px solid var(--critico)"') + '><div class="linha">' +
      (s ? A.seloCategoria(s.categoria) : "") + (r.lido ? "" : '<span class="selo critico">novo</span>') + (r.concluido ? '<span class="selo bom">concluído</span>' : "") + (r.orcamento ? '<span class="selo atencao">🧾 visita de orçamento</span>' : "") +
      (r.assinatura ? '<span class="selo bom">✍️ assinado</span>' : (r.concluido && s && s.pede_assinatura ? '<span class="selo atencao">sem assinatura</span>' : "")) +
      '<span class="dir mudo peq">' + A.dataHora(r.criado_em) + "</span></div>" +
      '<div style="margin-top:6px"><b>' + esc(r.tipo_servico || "Relatório") + "</b> · " + esc(o ? o.cliente : "serviço apagado") + "</div>" +
      '<div class="peq mudo">👷 ' + esc(nomeFunc(r.funcionario_id)) + " · " + (r.materiais || []).length + " materiais · " +
        ((r.fotos_antes || []).length ? (r.fotos_antes || []).length + " fotos antes · " + (r.fotos || []).length + " depois" : (r.fotos || []).length + " fotos") + "</div></div>";
  }

  // =================================================================
  // 📣 DIVULGAR nas redes (Instagram, Facebook, WhatsApp, Telegram...)
  // Monta uma imagem 1080x1350 com as fotos do serviço (sem o carimbo de GPS/
  // nome do cliente), o nome e o telefone da AGE, e uma legenda pronta.
  // Só para clientes que autorizaram divulgar.
  // =================================================================
  function fotosDaObra(o) {
    var ids = S.serv.filter(function (s) { return s.obra_id === o.id; }).map(function (s) { return s.id; }), lista = [];
    S.rel.filter(function (r) { return ids.indexOf(r.servico_id) >= 0; }).slice().reverse().forEach(function (r) {
      (r.fotos_antes || []).forEach(function (f) { lista.push({ c: f, tipo: "antes", linhas: 4 }); });
      (r.fotos || []).forEach(function (f) { lista.push({ c: f, tipo: "depois", linhas: o.prefeitura_id ? 4 : 2 }); });
    });
    return lista;
  }
  // carrega a foto e corta a faixa do carimbo (mesma conta do A.prepararFoto)
  function fotoSemCarimbo(url, linhas) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error("Não consegui abrir a foto."); return r.blob(); })
      .then(function (b) { return createImageBitmap(b); })
      .then(function (img) {
        var fs = Math.max(14, Math.round(Math.min(img.width, img.height) / 30)), pad = Math.round(fs * 0.5);
        var corte = Math.ceil(linhas * fs * 1.3 + pad * 2) + 2;
        return { img: img, w: img.width, h: Math.max(10, img.height - corte) };
      });
  }
  function desenharCobrindo(cx, f, x, y, w, h) {
    var k = Math.max(w / f.w, h / f.h), sw = w / k, sh = h / k;
    cx.drawImage(f.img, (f.w - sw) / 2, (f.h - sh) / 2, sw, sh, x, y, w, h);
  }
  function retArred(cx, x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
  function montarDivulgacao(fotos, titulo, categoria) {
    var E = A.CFG.EMPRESA || {}, W = 1080, H = 1350, cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var cx = cv.getContext("2d");
    cx.fillStyle = "#14325c"; cx.fillRect(0, 0, W, H);
    cx.fillStyle = "#fff"; cx.textBaseline = "middle";
    cx.font = "bold 60px sans-serif"; cx.fillText(E.nome || "AGE Elétrica e Pintura", 50, 92, W - 100);
    if (categoria) {
      cx.font = "bold 30px sans-serif";
      var tw = cx.measureText(categoria).width + 44;
      cx.fillStyle = "#f5b800"; retArred(cx, W - 50 - tw, 160, tw, 52, 26); cx.fill();
      cx.fillStyle = "#14325c"; cx.fillText(categoria, W - 50 - tw + 22, 187);
    }
    var y0 = 230, alt = 860, gap = 14;
    var larg = fotos.length === 2 ? (W - 100 - gap) / 2 : W - 100;
    fotos.forEach(function (f, i) {
      var x = 50 + i * (larg + gap);
      cx.save(); retArred(cx, x, y0, larg, alt, 22); cx.clip(); desenharCobrindo(cx, f, x, y0, larg, alt); cx.restore();
      if (fotos.length === 2) {
        var rot = i === 0 ? "ANTES" : "DEPOIS";
        cx.font = "bold 34px sans-serif";
        var rw = cx.measureText(rot).width + 40;
        cx.fillStyle = i === 0 ? "rgba(0,0,0,.72)" : "#1f9d55"; retArred(cx, x + 18, y0 + 18, rw, 58, 29); cx.fill();
        cx.fillStyle = "#fff"; cx.fillText(rot, x + 38, y0 + 47);
      }
    });
    cx.fillStyle = "#fff"; cx.font = "bold 48px sans-serif";
    cx.fillText(titulo || "Serviço realizado", 50, 1160, W - 100);
    cx.font = "36px sans-serif"; cx.fillStyle = "#dbe6f5";
    cx.fillText((E.telefone ? "📞 " + E.telefone + "  ·  " : "") + "Orçamento sem compromisso", 50, 1236, W - 100);
    cx.font = "28px sans-serif"; cx.fillStyle = "#9fb4d3";
    cx.fillText("Elétrica · Pintura · Manutenção", 50, 1294, W - 100);
    return new Promise(function (ok, falha) { cv.toBlob(function (b) { b ? ok(b) : falha(new Error("Falha ao montar a imagem.")); }, "image/jpeg", 0.9); });
  }
  function legendaPadrao(titulo, cat) {
    var E = A.CFG.EMPRESA || {};
    var tags = cat === "pintura" ? "#pintura #pintor #pinturaresidencial #reforma" : "#eletricista #eletrica #instalacaoeletrica #manutencaoeletrica";
    return (cat === "pintura" ? "🖌️ " : "⚡ ") + (titulo || "Serviço realizado") + " — mais um serviço entregue pela " + (E.nome || "AGE Elétrica e Pintura") + "!\n\n" +
      "✅ Trabalho com garantia e acabamento caprichado.\n" +
      (E.telefone ? "📲 Orçamento sem compromisso: " + E.telefone + " (WhatsApp)\n" : "") + "\n" + tags + " #belohorizonte #bh #contagem #betim";
  }
  function divulgar(r) {
    var s = porId(S.serv, r.servico_id), o = s ? porId(S.obras, s.obra_id) : null;
    if (!o) { A.avisar("Serviço apagado.", "erro"); return; }
    if (!o.autoriza_divulgar) {
      if (!A.confirmar("O cliente “" + o.cliente + "” autorizou divulgar as fotos nas redes sociais?\n\nSó divulgue com autorização (principalmente lojas da rede e prefeituras).")) return;
      q(sb.from("obras").update({ autoriza_divulgar: true }).eq("id", o.id).select().single()).then(function (n) { trocar(S.obras, n); divulgar(r); }).catch(falhou);
      return;
    }
    var lista = fotosDaObra(o);
    if (!lista.length) { A.avisar("Este serviço ainda não tem fotos de relatório.", "erro"); return; }
    var antes = lista.filter(function (f) { return f.tipo === "antes"; })[0], depois = lista.filter(function (f) { return f.tipo === "depois"; }).pop();
    var escolha = antes && depois ? [antes, depois] : [lista[lista.length - 1]];
    var titulo0 = r.tipo_servico || (s.descricao || A.CATEG[s.categoria].nome).split("\n")[0].slice(0, 60);
    var j = A.janela('<p class="mudo peq" style="margin-top:0">Toque nas fotos para escolher (1 foto, ou 2 para <b>antes e depois</b>). O carimbo com GPS e nome do cliente é cortado; o endereço não aparece.</p>' +
      '<div class="fotos" id="dv-fotos"></div>' +
      '<label for="dv-tit">Título na imagem</label><input id="dv-tit" maxlength="60">' +
      '<label for="dv-leg">Legenda do post</label><textarea id="dv-leg" rows="6"></textarea>' +
      '<div id="dv-prev" style="margin-top:10px"></div><div id="dv-msg"></div>' +
      '<div class="acoes"><button class="prim" id="dv-gerar">🖼 Montar imagem</button></div>' +
      '<div class="acoes oculto" id="dv-acoes">' + (P_compartilha() ? '<button class="prim" id="dv-comp">📤 Postar (Instagram, Facebook, WhatsApp, Telegram...)</button>' : "") +
      '<button id="dv-baixar">⬇ Baixar imagem</button><button id="dv-copiar">📋 Copiar legenda</button></div>',
      { titulo: "📣 Divulgar nas redes", larga: true, fixa: true });
    var el = j.el, blob = null;
    $("#dv-tit", el).value = titulo0; $("#dv-leg", el).value = legendaPadrao(titulo0, s.categoria);
    function desenharEscolha() {
      $("#dv-fotos", el).innerHTML = lista.map(function (f, i) {
        var n = escolha.indexOf(f);
        return '<button class="foto" data-dv="' + i + '" data-foto="' + esc(f.c) + '" style="' + (n >= 0 ? "outline:4px solid var(--prim);outline-offset:1px" : "opacity:.6") + '" aria-label="Escolher foto">' +
          '<img alt=""><span class="et">' + (n >= 0 ? (escolha.length === 2 ? (n === 0 ? "1º ANTES" : "2º DEPOIS") : "✔ escolhida") : f.tipo) + "</span></button>";
      }).join("");
      hidratarFotos($("#dv-fotos", el));
      $$("[data-dv]", el).forEach(function (b) {
        b.onclick = function (ev) {
          ev.stopImmediatePropagation(); ev.preventDefault();
          var f = lista[Number(b.dataset.dv)], n = escolha.indexOf(f);
          if (n >= 0) escolha.splice(n, 1); else { escolha.push(f); if (escolha.length > 2) escolha.shift(); }
          blob = null; $("#dv-acoes", el).classList.add("oculto"); $("#dv-prev", el).innerHTML = "";
          desenharEscolha();
        };
      });
    }
    desenharEscolha();
    function nomeArq() { return "AGE-" + String($("#dv-tit", el).value || "servico").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) + ".jpg"; }
    $("#dv-tit", el).oninput = function () { blob = null; $("#dv-acoes", el).classList.add("oculto"); };
    $("#dv-gerar", el).onclick = function () {
      var b = this;
      if (!escolha.length) { $("#dv-msg", el).innerHTML = '<div class="aviso erro">Escolha pelo menos 1 foto.</div>'; return; }
      $("#dv-msg", el).innerHTML = ""; A.ocupado(b, true, "Montando...");
      q(sb.storage.from("fotos").createSignedUrls(escolha.map(function (f) { return f.c; }), 600)).then(function (us) {
        return Promise.all(escolha.map(function (f) {
          var u = (us || []).filter(function (x) { return x.path === f.c; })[0];
          if (!u || !u.signedUrl) throw new Error("Não consegui abrir a foto.");
          return fotoSemCarimbo(u.signedUrl, f.linhas);
        }));
      }).then(function (fs) {
        return montarDivulgacao(fs, $("#dv-tit", el).value.trim(), s.categoria === "pintura" ? "PINTURA" : "ELÉTRICA");
      }).then(function (bl) {
        blob = bl; A.ocupado(b, false); b.innerHTML = "↻ Montar de novo";
        $("#dv-prev", el).innerHTML = '<img alt="Prévia da divulgação" src="' + URL.createObjectURL(bl) + '" style="width:100%;max-width:360px;display:block;margin:0 auto;border-radius:10px">';
        $("#dv-acoes", el).classList.remove("oculto");
      }).catch(function (e) { A.ocupado(b, false); $("#dv-msg", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; });
    };
    function copiarLegenda(aviso) {
      var t = $("#dv-leg", el).value;
      return (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { if (aviso) A.avisar(aviso, "ok"); },
        function () { window.prompt("Copie a legenda:", t); });
    }
    $("#dv-baixar", el).onclick = function () { if (blob) { baixar(blob, nomeArq()); copiarLegenda("Imagem baixada e legenda copiada. Cole a legenda no post (Ctrl+V)."); } };
    $("#dv-copiar", el).onclick = function () { copiarLegenda("Legenda copiada."); };
    if ($("#dv-comp", el)) $("#dv-comp", el).onclick = function () {
      if (!blob) return;
      var t = $("#dv-leg", el).value, arq = new File([blob], nomeArq(), { type: "image/jpeg" });
      // o Instagram ignora o texto do compartilhamento: a legenda vai copiada para colar
      copiarLegenda().then(function () {
        return navigator.share({ files: [arq], text: t, title: $("#dv-tit", el).value });
      }).then(function () { A.avisar("Pronto! A legenda está copiada: cole no post se ela não aparecer.", "ok"); })
        .catch(function (e) { if (!e || e.name !== "AbortError") A.avisar("Não consegui abrir o compartilhar. Use ⬇ Baixar imagem.", "erro"); });
    };
  }
  function P_compartilha() {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.jpg", { type: "image/jpeg" })] })); } catch (e) { return false; }
  }

  // =================================================================
  // SERVIÇOS EXECUTADOS (por dia de execução, com loja e fotos)
  // =================================================================
  var filtroExec = { dias: "30", cat: "", func: "", busca: "", portal: "" };
  // o que falta para provar a execução: registro de chegada e foto de depois (relatório)
  function provaFalta(s, pts) {
    var falta = [];
    if (pts && !pts.some(function (p) { return p.tipo === "chegada"; })) falta.push("sem registro de chegada");
    if (!S.rel.some(function (r) { return r.servico_id === s.id && !r.orcamento && (r.fotos || []).length; })) falta.push("sem foto do serviço realizado (as fotos do orçamento não contam)");
    return falta;
  }
  function dataExecucao(s) {
    if (s.concluido_em) return new Date(s.concluido_em);
    var rs = S.rel.filter(function (r) { return r.servico_id === s.id && r.concluido; });
    return rs.length ? new Date(rs[0].criado_em) : new Date(s.criado_em);
  }
  function verExecutados(c) {
    var F = filtroExec;
    // duas visões: por dia (com fotos) e o fechamento mensal dos chamados (valores do portal)
    var trocaModo = '<div class="filtros"><button class="' + (F.modo !== "fech" ? "prim" : "") + '" data-exmodo="dia">📅 Por dia</button><button class="' + (F.modo === "fech" ? "prim" : "") + '" data-exmodo="fech">📊 Fechamento mensal (chamados)</button></div>';
    if (F.modo === "fech") {
      c.innerHTML = trocaModo + '<div id="fx-fech"></div>';
      window.AGE_FECH.ver($("#fx-fech"), P);
      $$("[data-exmodo]", c).forEach(function (b) { b.onclick = function () { F.modo = b.dataset.exmodo; verExecutados(c); }; });
      return;
    }
    c.innerHTML = trocaModo + '<div class="cab-secao"><h2>✅ Serviços executados</h2><span><button id="fx-pasta" title="Salvar as fotos numa pasta do computador (Chrome ou Edge)">📁 Fotos no computador</button></span></div>' +
      '<div class="filtros"><select id="fx-dias" aria-label="Período"><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="365">Último ano</option><option value="">Tudo</option></select>' +
      '<select id="fx-cat" aria-label="Área"><option value="">Elétrica e pintura</option><option value="eletrica">⚡ Só elétrica</option><option value="pintura">🖌️ Só pintura</option></select>' +
      '<select id="fx-func" aria-label="Funcionário"><option value="">Todos os funcionários</option>' + S.func.map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + "</option>"; }).join("") + "</select>" +
      '<select id="fx-portal" aria-label="Portal"><option value="">Finalizados ou não no portal</option><option value="fin">✅ Finalizados no portal</option><option value="falta">⏳ Falta finalizar no portal</option></select>' +
      '<input id="fx-busca" type="search" placeholder="Buscar loja, cliente ou nº do chamado"></div><div id="fx-res"></div>';
    $$("[data-exmodo]", c).forEach(function (b) { b.onclick = function () { F.modo = b.dataset.exmodo; verExecutados(c); }; });
    if ($("#fx-pasta")) $("#fx-pasta").onclick = function () { if (window.AGE_PASTA) window.AGE_PASTA.abrir(P); else A.avisar("Atualize a página (Ctrl+Shift+R).", "erro"); };
    $("#fx-dias").value = F.dias; $("#fx-cat").value = F.cat; $("#fx-func").value = F.func; $("#fx-busca").value = F.busca; $("#fx-portal").value = F.portal || "";
    ["#fx-dias", "#fx-cat", "#fx-func", "#fx-portal"].forEach(function (id) { $(id).onchange = function () { ler(); listar(); }; });
    $("#fx-busca").oninput = function () { ler(); listar(); };
    function ler() { F.portal = $("#fx-portal").value; F.dias = $("#fx-dias").value; F.cat = $("#fx-cat").value; F.func = $("#fx-func").value; F.busca = semAcento($("#fx-busca").value.trim()); }
    function listar() {
      var limite = F.dias ? Date.now() - Number(F.dias) * 864e5 : 0;
      var lista = S.serv.filter(function (s) {
        if (s.status !== "concluido") return false;
        if (F.cat && s.categoria !== F.cat) return false;
        if (F.func && s.funcionario_id !== F.func) return false;
        if (dataExecucao(s).getTime() < limite) return false;
        var o = porId(S.obras, s.obra_id);
        if (F.busca && semAcento([o && o.cliente, o && o.endereco, o && o.chamado, o && o.protocolo].join(" ")).indexOf(F.busca) < 0) return false;
        var fin = !!(o && o.portal && /finaliz/i.test((o.portal.status || "") + " " + (o.portal.osSit || "")));
        if (F.portal === "fin" && !fin) return false;
        if (F.portal === "falta" && (fin || !(o && o.chamado))) return false;
        return true;
      }).sort(function (a, b) { return dataExecucao(b) - dataExecucao(a); });
      var r = $("#fx-res");
      if (!lista.length) { r.innerHTML = '<div class="cartao vazio">Nenhum serviço executado neste período.</div>'; return; }
      var dias = {}, ordem = [];
      lista.forEach(function (s) { var d = A.isoLocal(dataExecucao(s)); if (!dias[d]) { dias[d] = []; ordem.push(d); } dias[d].push(s); });
      var obrasL = {}; lista.forEach(function (s) { obrasL[s.obra_id] = porId(S.obras, s.obra_id); });
      var total = Object.keys(obrasL).reduce(function (t, k) { var o = obrasL[k]; return t + (o && o.portal && o.portal.valor ? Number(o.portal.valor) : 0); }, 0);
      r.innerHTML = '<p class="mudo peq" style="margin:-4px 0 10px">' + lista.length + " serviço" + (lista.length > 1 ? "s" : "") + " executado" + (lista.length > 1 ? "s" : "") + " em " + ordem.length + " dia" + (ordem.length > 1 ? "s" : "") +
        (total ? " · <b>" + esc(A.dinheiro(total)) + "</b> em valor negociado no portal" : "") + ".</p>" +
        ordem.map(function (d) {
          var ss = dias[d], lojas = {};
          ss.forEach(function (s) { var o = porId(S.obras, s.obra_id); lojas[(o && (o.loja_id || o.id)) || s.id] = 1; });
          return '<div class="cab-secao" style="margin-top:14px"><h2>📅 ' + A.dataSimples(d) + "</h2><span class=\"mudo peq\">" + ss.length + " serviço" + (ss.length > 1 ? "s" : "") +
            " · " + Object.keys(lojas).length + " local" + (Object.keys(lojas).length > 1 ? "is" : "") + "</span></div>" + ss.map(cartaoExecutado).join("");
        }).join("");
      hidratarFotos(r);
      $$("[data-exec-rel]", r).forEach(function (b) { b.onclick = function () { abrirRelatorio(b.dataset.execRel); }; });
      $$("[data-exec-serv]", r).forEach(function (b) { b.onclick = function () { abrirServico(b.dataset.execServ); }; });
      $$("[data-exec-comp]", r).forEach(function (b) {
        b.onclick = function () {
          var s = porId(S.serv, b.dataset.execComp), o = porId(S.obras, s.obra_id) || {};
          var dOrc = !!b.dataset.orc;
          compartilharFotos(fotosDoServico(s.id, dOrc), (o.cliente || "Serviço") + (dOrc ? " orcamento" : ""), ((A.CFG.EMPRESA || {}).nome || "AGE") + " — " + (dOrc ? "📐 ORÇAMENTO · " : "🔧 SERVIÇO REALIZADO · ") + (o.cliente || "") + (o.chamado ? " · chamado " + o.chamado : "") + "\n" + resumoServ(s, 160) + "\n" + A.dataSimples(A.isoLocal(dataExecucao(s))), b);
        };
      });
      $$("[data-exec-baixar]", r).forEach(function (b) {
        b.onclick = function () { var s = porId(S.serv, b.dataset.execBaixar), o = porId(S.obras, s.obra_id) || {}; baixarFotos(fotosDoServico(s.id, !!b.dataset.orc), (o.cliente || "servico") + (b.dataset.orc ? "-orcamento" : "") + "-" + A.isoLocal(dataExecucao(s)), b); };
      });
    }
    function cartaoExecutado(s) {
      var o = porId(S.obras, s.obra_id) || {}, rels = S.rel.filter(function (x) { return x.servico_id === s.id; });
      // fotos do relatório de ORÇAMENTO (visita para orçar) ficam separadas das do SERVIÇO realizado
      var antes = [], depois = [], orc = [];
      rels.forEach(function (x) { if (x.orcamento) orc = orc.concat(x.fotos_antes || [], x.fotos || []); else { antes = antes.concat(x.fotos_antes || []); depois = depois.concat(x.fotos || []); } });
      rels.forEach(function (x) {
        (x.fotos_antes || []).concat(x.orcamento ? x.fotos || [] : []).forEach(function (f) { infoFoto[f] = (x.orcamento ? "📐 Foto do ORÇAMENTO · " : "Foto ANTES · ") + esc(o.cliente || "") + " · " + A.dataHora(x.criado_em); });
        if (!x.orcamento) (x.fotos || []).forEach(function (f) { infoFoto[f] = "🔧 Foto do SERVIÇO · " + esc(o.cliente || "") + " · " + A.dataHora(x.criado_em); });
      });
      var fotos = antes.slice(0, 3).map(function (f) { return htmlFoto(f, "antes"); }).concat(depois.slice(0, antes.length ? 3 : 6).map(function (f) { return htmlFoto(f, antes.length ? "depois" : ""); }));
      var mais = antes.length + depois.length - fotos.length;
      return '<div class="cartao"><div class="linha"><h3>' + esc(o.cliente || "Serviço") + "</h3>" + seloOS(o) + seloChamado(o) +
        '<span class="dir mudo peq">' + A.hora(dataExecucao(s)) + "</span></div>" +
        '<div class="linha">' + A.seloCategoria(s.categoria) + '<span class="peq">👷 ' + esc(nomeFunc(s.funcionario_id) || "—") + "</span>" +
        (o.chamado && !(o.portal && /finaliz/i.test((o.portal.status || "") + " " + (o.portal.osSit || ""))) ? (provaFalta(s, null).length ? '<span class="selo critico">⚠️ sem foto de depois: confira antes de finalizar o chamado ' + esc(o.chamado) + "</span>" :
          '<span class="selo atencao">finalizar chamado ' + esc(o.chamado) + " no portal</span>") : "") + "</div>" +
        (o.endereco ? '<div class="peq mudo">📍 ' + esc(o.endereco) + "</div>" : "") +
        (s.descricao ? '<div class="peq" style="margin-top:4px">' + esc(resumoServ(s, 160)) + "</div>" : "") +
        (orc.length ? '<div class="peq" style="margin-top:8px"><b>📐 Fotos do orçamento</b></div><div class="fotos">' + orc.slice(0, 4).map(function (f) { return htmlFoto(f, "orçamento"); }).join("") + "</div>" : "") +
        (fotos.length ? (orc.length ? '<div class="peq" style="margin-top:8px"><b>🔧 Fotos do serviço realizado</b></div>' : "") + '<div class="fotos" style="margin-top:' + (orc.length ? 0 : 8) + 'px">' + fotos.join("") + "</div>" + (mais > 0 ? '<div class="peq mudo">+ ' + mais + " foto" + (mais > 1 ? "s" : "") + " no relatório</div>" : "") :
          '<div class="peq mudo" style="margin-top:6px">' + (orc.length ? "Ainda sem foto do serviço realizado." : "Sem fotos no relatório.") + "</div>") +
        '<div class="acoes">' + (rels.length ? '<button class="peq" data-exec-rel="' + rels[0].id + '">📝 Ver relatório</button>' : "") + '<button class="peq" data-exec-serv="' + s.id + '">Abrir serviço</button>' +
        (antes.length + depois.length ? '<button class="peq" data-exec-comp="' + s.id + '">📤 Fotos do serviço (' + (antes.length + depois.length) + ')</button><button class="peq" data-exec-baixar="' + s.id + '">⬇️ Baixar fotos do serviço</button>' : "") +
        (orc.length ? '<button class="peq" data-exec-comp="' + s.id + '" data-orc="1">📤 Fotos do orçamento (' + orc.length + ')</button><button class="peq" data-exec-baixar="' + s.id + '" data-orc="1">⬇️ Baixar fotos do orçamento</button>' : "") + "</div></div>";
    }
    // fotos do serviço executado: as de antes primeiro, depois as de depois
    function fotosDoServico(sid, doOrcamento) {
      var antes = [], depois = [];
      S.rel.filter(function (x) { return x.servico_id === sid && !!x.orcamento === !!doOrcamento; }).forEach(function (x) { antes = antes.concat(x.fotos_antes || []); depois = depois.concat(x.fotos || []); });
      return antes.concat(depois);
    }
    listar();
  }

  function verRelatorios(c) {
    var lista = S.rel.filter(function (r) {
      if (filtroRel !== "todos" && r.lido) return false;
      if (!filtroRelTipo) return true;
      var s = porId(S.serv, r.servico_id), pr = !!(s && ehPrefServ(s));
      return filtroRelTipo === "prefeitura" ? pr : !pr;
    });
    c.innerHTML = '<div class="cab-secao"><h2>Relatórios da equipe</h2>' +
      (S.pref.length ? '<select id="fr-tipo-f" style="width:auto" aria-label="Tipo"><option value="">Particulares e prefeitura</option><option value="particulares">Só particulares</option><option value="prefeitura">🏛️ Só prefeitura</option></select>' : "") +
      '<select id="fr-filtro" style="width:auto" aria-label="Filtro">' +
      '<option value="nao_lidos">Novos</option><option value="todos">Todos</option></select></div>' +
      (lista.length ? lista.map(htmlCartaoRel).join("") : '<div class="cartao vazio">' + (filtroRel === "todos" ? "Nenhum relatório ainda." : "Nenhum relatório novo.") + "</div>");
    $("#fr-filtro").value = filtroRel;
    if ($("#fr-tipo-f")) { $("#fr-tipo-f").value = filtroRelTipo; $("#fr-tipo-f").onchange = function () { filtroRelTipo = this.value; verRelatorios(c); }; }
    $("#fr-filtro").onchange = function () { filtroRel = this.value; verRelatorios(c); };
    $$("[data-rel]", c).forEach(function (d) { d.onclick = function () { abrirRelatorio(d.dataset.rel); }; });
  }

  function abrirRelatorio(id) {
    var r = porId(S.rel, id), s = porId(S.serv, r.servico_id), o = s ? porId(S.obras, s.obra_id) : null;
    var mats = r.materiais || [], pref = !!(o && o.prefeitura_id);
    var j = A.janela(
      '<div class="linha">' + (s ? A.seloCategoria(s.categoria) : "") + (r.concluido ? '<span class="selo bom">funcionário marcou como concluído</span>' : "") + (r.orcamento ? '<span class="selo atencao">🧾 só a visita de orçamento (serviço ainda não feito)</span>' : "") +
      '<span class="dir mudo peq">' + A.dataHora(r.criado_em) + "</span></div>" +
      (pref ? seloOS(o) : "") + '<p><b>Cliente:</b> ' + esc(o ? o.cliente : "serviço apagado") + (o && o.endereco ? " · " + esc(o.endereco) : "") + "<br><b>Funcionário:</b> " + esc(nomeFunc(r.funcionario_id)) +
      "<br><b>Tipo de serviço:</b> " + esc(r.tipo_servico || "—") + "</p>" +
      (r.descricao ? '<div class="cartao" style="white-space:pre-wrap">' + esc(r.descricao) + "</div>" : "") +
      "<h3>Materiais pedidos</h3>" + (mats.length ? '<div class="tabela-caixa"><table><thead><tr><th>Material</th><th class="num">Qtd</th><th>Un</th></tr></thead><tbody>' +
        mats.map(function (m) { return "<tr><td>" + esc(m.item) + '</td><td class="num">' + A.numero(m.qtd) + "</td><td>" + esc(m.un) + "</td></tr>"; }).join("") +
        "</tbody></table></div>" : '<p class="mudo peq">Nenhum material.</p>') +
      ((r.fotos_antes || []).length ? '<h3 style="margin-top:12px">Fotos ANTES</h3><div class="fotos">' + r.fotos_antes.map(function (f) { return htmlFoto(f, "antes"); }).join("") + "</div>" : "") +
      ((r.fotos || []).length ? '<h3 style="margin-top:12px">' + (pref ? "Fotos DEPOIS" : "Fotos") + '</h3><div class="fotos">' + r.fotos.map(function (f) { return htmlFoto(f, pref ? "depois" : ""); }).join("") + "</div>" : "") +
      (r.assinatura ? '<h3 style="margin-top:12px">✍️ Assinatura ' + (pref ? "do fiscal" : "do responsável") + "</h3>" + '<div class="linha"><button class="foto" data-foto="' + esc(r.assinatura) +
        '" style="width:220px;height:110px;background:#fff" aria-label="Ver assinatura"><img alt="Assinatura" style="object-fit:contain"></button>' +
        '<div class="peq"><b>' + esc(r.assinado_por || "") + "</b><br>" + (r.assinado_em ? A.dataHora(r.assinado_em) : "") + "</div></div>"
        : (r.concluido && s && s.pede_assinatura ? '<div class="aviso" style="margin-top:12px">Este serviço pedia assinatura, mas foi concluído <b>sem assinatura</b> (responsável não estava no local).</div>' : "")) +
      '<div class="acoes"><button class="prim" id="er-orc">💲 Gerar orçamento</button>' + (s ? '<button id="er-serv">Abrir serviço</button>' : "") + '<button id="er-comp">📤 Compartilhar' + ((r.fotos || []).length + (r.fotos_antes || []).length ? " com fotos" : "") + "</button>" +
      ((r.fotos || []).length || (r.fotos_antes || []).length ? '<button id="er-div">📣 Divulgar</button>' : "") +
      (o && (A.CFG.EMPRESA || {}).avaliacao ? '<button id="er-aval">⭐ Pedir avaliação</button>' : "") +
      '<button id="er-lido">' + (r.lido ? "Marcar como novo" : "Marcar como lido") + "</button></div>",
      { titulo: "Relatório", larga: true, aoFechar: function () { if (location.hash.slice(1) === "relatorios") rota(); } });
    var el = j.el;
    (r.fotos || []).forEach(function (f) { infoFoto[f] = (pref ? "Foto DEPOIS" : "Foto do relatório") + " · " + esc(nomeFunc(r.funcionario_id)) + " · " + A.dataHora(r.criado_em); });
    (r.fotos_antes || []).forEach(function (f) { infoFoto[f] = "Foto ANTES · " + esc(nomeFunc(r.funcionario_id)) + " · " + A.dataHora(r.criado_em); });
    if (r.assinatura) infoFoto[r.assinatura] = "<b>Assinatura</b> de " + esc(r.assinado_por || "") + " · " + (r.assinado_em ? A.dataHora(r.assinado_em) : "") +
      " · coletada por " + esc(nomeFunc(r.funcionario_id));
    hidratarFotos(el);
    function marcar(lido) {
      return q(sb.from("relatorios").update({ lido: lido }).eq("id", id).select().single()).then(function (n) { trocar(S.rel, n); r = n; });
    }
    if (!r.lido) marcar(true).then(function () { $("#er-lido", el).textContent = "Marcar como novo"; desenharAbas(location.hash.slice(1) || "hoje"); }).catch(falhou);
    $("#er-lido", el).onclick = function () { marcar(!r.lido).then(function () { j.fechar(); rota(); }).catch(falhou); };
    if ($("#er-serv", el)) $("#er-serv", el).onclick = function () { j.fechar(); abrirServico(s.id); };
    if ($("#er-div", el)) $("#er-div", el).onclick = function () { divulgar(r); };
    $("#er-comp", el).onclick = function () { compartilharRelatorio(this, r); };
    if ($("#er-aval", el)) $("#er-aval", el).onclick = function () { pedirAvaliacao(o); };
    $("#er-orc", el).onclick = function () {
      j.fechar();
      var itens = mats.map(function (m) { return { tipo: "material", descricao: m.item, qtd: Number(m.qtd) || 1, un: m.un || "un", valor: 0 }; });
      itens.push({ tipo: "servico", descricao: (r.tipo_servico || "Mão de obra") + (s ? " (" + A.CATEG[s.categoria].nome.toLowerCase() + ")" : ""), qtd: 1, un: "serv", valor: 0 });
      editarOrcamento(null, {
        obra_id: o ? o.id : null, relatorio_id: r.id, cliente: o ? o.cliente : "", telefone: o ? o.telefone : "", email: o ? o.email : "", endereco: o ? o.endereco : "",
        categoria: s ? s.categoria : "", itens: itens, observacoes: r.descricao || ""
      });
    };
  }

  // relatório para o WhatsApp do gerente/coordenador: resumo + fotos de antes e depois (até 10)
  function textoRelatorio(r) {
    var s = porId(S.serv, r.servico_id), o = s ? porId(S.obras, s.obra_id) : null, mats = r.materiais || [];
    return "*" + ((A.CFG.EMPRESA || {}).nome || "AGE") + " — Relatório*\n" + (o ? o.cliente + "\n" : "") + (o && o.chamado ? "Chamado nº " + o.chamado + "\n" : "") +
      "Data: " + A.dataHora(r.criado_em) + " · " + nomeFunc(r.funcionario_id) + "\n" + (r.tipo_servico ? "Serviço: " + r.tipo_servico + "\n" : "") +
      (r.concluido ? "✅ Serviço concluído\n" : r.orcamento ? "🧾 Visita de orçamento\n" : "") + (r.descricao ? "\n" + r.descricao + "\n" : "") +
      (mats.length ? "\nMateriais:\n" + mats.map(function (m) { return "• " + m.item + (m.qtd ? " — " + A.numero(m.qtd) + " " + (m.un || "") : ""); }).join("\n") + "\n" : "");
  }
  function compartilharRelatorio(b, r) {
    var cam = (r.fotos_antes || []).concat(r.fotos || []).slice(0, 10), txt = b.textContent;
    A.ocupado(b, true, cam.length ? "Preparando as fotos..." : "Abrindo...");
    var pFotos = !cam.length ? Promise.resolve([]) : q(sb.storage.from("fotos").createSignedUrls(cam, 600)).then(function (us) {
      return Promise.all(cam.map(function (c, i) {
        var u = (us || []).filter(function (x) { return x.path === c; })[0];
        if (!u || !u.signedUrl) return null;
        return fetch(u.signedUrl).then(function (res) { return res.blob(); }).then(function (bl) {
          return new File([bl], "AGE-" + ((r.fotos_antes || []).indexOf(c) >= 0 ? "antes" : "foto") + "-" + (i + 1) + ".jpg", { type: bl.type || "image/jpeg" });
        }).catch(function () { return null; });
      }));
    }).then(function (fs) { return fs.filter(Boolean); });
    pFotos.catch(function () { return []; }).then(function (fs) {
      A.ocupado(b, false); b.textContent = txt;
      return A.compartilhar({ titulo: "Relatório AGE", texto: textoRelatorio(r), arquivos: fs });
    });
  }

  // o que chegou pelo "Compartilhar → AGE Painel" do Android
  function abrirRecebido() {
    A.lerRecebido().then(function (rc) {
      // ZIP compartilhado (várias fotos do WhatsApp): abre antes de perguntar o que fazer
      return rc && rc.arquivos && rc.arquivos.some(A.ehZip) ? A.abrirZips(rc.arquivos).then(function (fs) { rc.arquivos = fs; return rc; }).catch(function (e) { A.avisar(A.msgErro(e), "erro"); return rc; }) : rc;
    }).then(function (rc) {
      if (!rc || (!rc.texto && !rc.arquivos.length)) return;
      var j = A.janela('<div class="aviso peq" style="margin-top:0">⚠ Só continue se foi <b>você</b> que acabou de compartilhar isto com o app. Se esta janela abriu sozinha (depois de abrir algum site), feche sem escolher nada.</div>' +
        (rc.texto ? '<div class="cartao peq" style="white-space:pre-wrap;max-height:220px;overflow:auto">' + esc(rc.texto.slice(0, 3000)) + "</div>" : "") +
        (rc.arquivos.length ? '<p class="peq">📎 ' + rc.arquivos.length + " arquivo" + (rc.arquivos.length > 1 ? "s" : "") + " recebido" + (rc.arquivos.length > 1 ? "s" : "") +
          ". Escolha o que é. Foto de serviço: compartilhe pelo app do funcionário (<b>AGE Ponto</b>).</p>" : "") +
        '<div class="acoes">' +
        (window.AGE_FAT && !S.semReceitas && (rc.arquivos.length || /nfs-?e|nota\s+fiscal/i.test(rc.texto || "")) ? '<button id="rc-nfse">🧾 Nota fiscal de serviço (que a AGE emitiu)</button>' : "") +
        (window.AGE_FAT && !S.semReceitas && (rc.arquivos.length || /pix|comprovante|transfer|recebido|dep[oó]sito/i.test(rc.texto || "")) ? '<button id="rc-dep">💵 Depósito que recebi (dá baixa na nota)</button>' : "") +
        (rc.arquivos.length || /pix|comprovante|transfer/i.test(rc.texto || "") ? '<button id="rc-pix">💰 Pagamento que fiz à equipe (Pix)</button>' : "") +
        (rc.arquivos.length || /nota|cupom|nfc|cnpj|total/i.test(rc.texto || "") ? '<button id="rc-nota">🧾 Registrar nota de compra</button>' : "") +
        (rc.texto ? '<button' + (rc.arquivos.length ? "" : ' class="prim"') + ' id="rc-cx">📋 Colocar na caixa de chamados</button><button id="rc-novo">➕ Novo serviço com este texto</button>' +
          '<button id="rc-orc" title="Separa a lista de materiais, o escopo e o laudo nos campos do orçamento">📝 Novo orçamento com este texto</button>' : "") +
        '<button id="rc-copiar">Copiar o texto</button></div>', { titulo: "📥 Recebido pelo compartilhamento" });
      if ($("#rc-nota", j.el)) $("#rc-nota", j.el).onclick = function () { j.fechar(); location.hash = "#compras"; window.AGE_COMPRAS.receber(rc, P); };
      var aposFat = function () { if (location.hash.slice(1) === "faturamento") rota(); else location.hash = "#faturamento"; };
      if ($("#rc-nfse", j.el)) $("#rc-nfse", j.el).onclick = function () { j.fechar(); location.hash = "#faturamento"; window.AGE_FAT.notasCompartilhadas(P, rc, aposFat); };
      if ($("#rc-dep", j.el)) $("#rc-dep", j.el).onclick = function () { j.fechar(); location.hash = "#faturamento"; window.AGE_FAT.depositosCompartilhados(P, rc, aposFat); };
      if ($("#rc-pix", j.el)) $("#rc-pix", j.el).onclick = function () { j.fechar(); location.hash = "#pagamentos"; window.AGE_PAG.receber(rc, P); };
      if ($("#rc-cx", j.el)) $("#rc-cx", j.el).onclick = function () {
        j.fechar(); location.hash = "#servicos"; importarChamado();
        var t = $("#ch-txt"); if (t) { t.value = rc.texto; t.dispatchEvent(new Event("input")); }
      };
      if ($("#rc-orc", j.el)) $("#rc-orc", j.el).onclick = function () { j.fechar(); location.hash = "#orcamentos"; editarOrcamento(null, { _texto: rc.texto }); };
      if ($("#rc-novo", j.el)) $("#rc-novo", j.el).onclick = function () { j.fechar(); novoServico(null, { obs: rc.texto.slice(0, 2000), desc: rc.texto.slice(0, 2000) }); };
      $("#rc-copiar", j.el).onclick = function () { copiar(rc.texto || ""); A.avisar("Texto copiado", "ok"); };
    });
  }

  // mensagem pronta pedindo ao cliente uma avaliação da AGE no Google
  function msgAvaliacao(o) {
    var nome = String((o && o.cliente) || "").trim().split(/\s+/)[0];
    return "Olá" + (nome ? ", " + nome : "") + "! Aqui é da " + ((A.CFG.EMPRESA || {}).nome || "AGE") + ". Obrigado pela confiança no nosso serviço! 🙏\n\n" +
      "Se puder, deixe sua avaliação no Google — leva 1 minuto e ajuda muito a gente:\n⭐ " + A.CFG.EMPRESA.avaliacao;
  }
  function pedirAvaliacao(o) {
    var texto = msgAvaliacao(o);
    if (o && o.telefone) A.abrirZap(A.linkZap(o.telefone, texto));
    else copiar(texto).then(function () { A.avisar("Cliente sem WhatsApp cadastrado: mensagem copiada para você colar onde quiser.", "ok"); });
  }

  // =================================================================
  // ORÇAMENTOS (só o dono vê)
  // =================================================================
  var buscaOrc = "", tipoOrcFiltro = "";
  // busca por número, cliente, endereço ou qualquer item (sem ligar para acento e maiúscula)
  function orcBate(o, b) {
    if (!b) return true;
    var txt = semAcento([String(o.numero).padStart(4, "0"), o.cliente, o.documento, soDig(o.documento), o.endereco, o.telefone, catNome(o.categoria)].concat((o.itens || []).map(function (i) { return i.descricao; })).join(" "));
    return b.split(/\s+/).every(function (p) { return txt.indexOf(p) >= 0; });
  }
  var modoOrc = "lista";   // "lista" (orçamentos) ou "smbh" (chamados do Supermercados BH, separados)
  function verOrcamentos(c) {
    var troca = '<div class="filtros"><button class="' + (modoOrc !== "smbh" ? "prim" : "") + '" data-ormodo="lista">📄 Orçamentos</button><button class="' + (modoOrc === "smbh" ? "prim" : "") + '" data-ormodo="smbh">🛒 Supermercados BH · chamados por loja</button></div>';
    if (modoOrc === "smbh" && window.AGE_FECH && window.AGE_FECH.porLoja) {
      c.innerHTML = troca + '<div id="ob-smbh"></div>';
      window.AGE_FECH.porLoja($("#ob-smbh"), P);
      $$("[data-ormodo]", c).forEach(function (b) { b.onclick = function () { modoOrc = b.dataset.ormodo; verOrcamentos(c); }; });
      return;
    }
    modoOrc = "lista";
    c.innerHTML = '<div class="cab-secao"><h2>📐 Orçamentos dos clientes</h2><span><button class="prim" id="bo-novo">+ Novo orçamento</button> <button id="bo-mat">🧱 + Orçamento de materiais</button> <button id="bo-proj" title="Proposta técnico-comercial em PDF: SPDA, aterramento, diagrama unifilar...">📐 Proposta de projeto</button></span></div>' +
      '<p class="mudo peq" style="margin-top:-6px">Só você vê esta área. Os funcionários nunca veem valores.</p>' +
      (S.orc.length ? '<div class="filtros">' + [["", "Todos"], ["servico", "🔧 Serviços"], ["materiais", "🧱 Materiais"]].map(function (f) {
        return '<button class="' + (tipoOrcFiltro === f[0] ? "prim" : "") + '" data-orctipo="' + f[0] + '">' + f[1] + "</button>";
      }).join("") + "</div>" + '<input id="bo-busca" type="search" placeholder="🔍 Buscar orçamento: cliente, nº, endereço ou item (ex.: refletor, quadro)" style="margin-bottom:8px">' +
        '<p class="mudo peq" style="margin:-2px 0 8px">Ache um orçamento parecido e toque em <b>📋 Usar como modelo</b>: abre um novo com os mesmos itens e preços, é só trocar o cliente e ajustar o que mudou.</p>' +
        '<div class="cartao tabela-caixa"><table><thead><tr><th>Nº</th><th>Cliente</th><th class="esconde-cel">Área</th><th>Situação</th><th class="num">Total</th><th class="esconde-cel">Data</th><th></th></tr></thead><tbody id="bo-lista"></tbody></table></div>' +
        '<div id="bo-nada" class="vazio oculto">Nenhum orçamento com essa busca.</div>'
        : '<div class="cartao vazio">Nenhum orçamento ainda. Crie um aqui ou a partir do relatório de um funcionário.</div>');
    c.insertAdjacentHTML("afterbegin", troca);
    $$("[data-ormodo]", c).forEach(function (b) { b.onclick = function () { modoOrc = b.dataset.ormodo; verOrcamentos(c); }; });
    $("#bo-novo").onclick = function () { editarOrcamento(null, {}); };
    $("#bo-mat").onclick = function () { editarOrcamento(null, { tipo: "materiais" }); };
    if ($("#bo-proj")) $("#bo-proj").onclick = function () { window.AGE_PROJ.abrir(P); };
    if (!S.orc.length) return;
    $$("[data-orctipo]", c).forEach(function (b) { b.onclick = function () { tipoOrcFiltro = b.dataset.orctipo; verOrcamentos(c); }; });
    function lista() {
      var b = semAcento(buscaOrc).trim(), ls = S.orc.filter(function (o) {
        return orcBate(o, b) && (!tipoOrcFiltro || (tipoOrcFiltro === "materiais") === soMateriais(o));
      });
      $("#bo-lista", c).innerHTML = ls.map(function (o) {
        return '<tr class="clic" data-orc="' + o.id + '" style="cursor:pointer"><td>' + String(o.numero).padStart(4, "0") + "</td><td>" + esc(o.cliente) + (soMateriais(o) ? ' <span class="selo">🧱 materiais</span>' : "") + '</td><td class="esconde-cel">' +
          esc(catNome(o.categoria)) + '</td><td><span class="selo ' + COR_ORC[o.status] + '">' + STATUS_ORC[o.status] + '</span></td><td class="num">' + A.dinheiro(o.total) +
          '</td><td class="esconde-cel">' + A.data(o.criado_em) + '</td><td><button class="peq" data-dup="' + o.id + '" title="Abre um orçamento novo com os mesmos itens">📋 Usar como modelo</button> ' +
          '<button class="peq perigo" data-apagar-orc="' + o.id + '" title="Apagar este orçamento" aria-label="Apagar orçamento nº ' + String(o.numero).padStart(4, "0") + '">🗑 Apagar</button></td></tr>';
      }).join("");
      $("#bo-nada", c).classList.toggle("oculto", ls.length > 0);
      $$("[data-orc]", c).forEach(function (t) { t.onclick = function () { editarOrcamento(porId(S.orc, t.dataset.orc)); }; });
      $$("[data-dup]", c).forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); usarComoModelo(porId(S.orc, b.dataset.dup)); }; });
      $$("[data-apagar-orc]", c).forEach(function (b) {
        b.onclick = function (ev) {
          ev.stopPropagation();
          var o = porId(S.orc, b.dataset.apagarOrc); if (!o) return;
          if (!A.confirmar("Apagar o " + nomeOrc(o).toLowerCase() + " nº " + String(o.numero).padStart(4, "0") + " de " + o.cliente + " (" + A.dinheiro(o.total) + ")?\nEle vai para a 🗑 Lixeira e fica lá 30 dias, para o caso de precisar recuperar.")) return;
          A.ocupado(b, true, "Apagando...");
          q(sb.from("orcamentos").delete().eq("id", o.id)).then(function () {
            tirar(S.orc, o.id);
            try { localStorage.removeItem("age_rascunho_orc_" + o.id); } catch (e) { /* sem armazenamento */ }
            A.avisar("Orçamento nº " + String(o.numero).padStart(4, "0") + " apagado", "ok"); verOrcamentos(c);
          }).catch(function (e) { A.ocupado(b, false); falhou(e); });
        };
      });
    }
    $("#bo-busca", c).value = buscaOrc;
    $("#bo-busca", c).oninput = function () { buscaOrc = this.value; lista(); };
    lista();
  }
  // orçamento novo a partir de um antigo: mesmos itens, preços e condições; cliente em branco
  function usarComoModelo(o) {
    if (!o) return;
    editarOrcamento(null, {
      categoria: o.categoria || "", itens: JSON.parse(JSON.stringify(o.itens || [])), desconto: Number(o.desconto) || 0,
      pagamento: o.pagamento || "", prazo: o.prazo || "", validade_dias: o.validade_dias || 15, observacoes: o.observacoes || "",
      valores_cliente: o.valores_cliente || "itens", materiais_cliente: o.materiais_cliente === true, tipo: o.tipo || "servico",
      laudo: temAlgo(o) ? copiaLaudo(o.laudo) : null
    });
    A.avisar("📋 Itens do orçamento nº " + String(o.numero).padStart(4, "0") + " copiados. Preencha o cliente e ajuste o que mudou.", "ok");
  }

  // orçamento de materiais a partir de um de serviço: mesmos dados do cliente, só os materiais (com o preço do app)
  function materiaisDoOrcamento(o) {
    var itens = [];
    (o.itens || []).forEach(function (i) {
      if (i.tipo === "material") itens.push({ tipo: "material", descricao: i.descricao, qtd: i.qtd, un: i.un, valor: Number(i.valor) || 0 });
      else if (i.tipo === "ambos") itens.push({ tipo: "material", descricao: i.descricao, qtd: i.qtd, un: i.un, valor: Number(i.valor_mat) || 0 });
    });
    if (!itens.length) { A.avisar("Este orçamento não tem materiais.", "erro"); return; }
    editarOrcamento(null, {
      tipo: "materiais", obra_id: o.obra_id || null, cliente: o.cliente, documento: o.documento || "", telefone: o.telefone || "", email: o.email || "",
      endereco: o.endereco || "", categoria: o.categoria || "", itens: itens, pagamento: o.pagamento || "", validade_dias: o.validade_dias || 15
    });
    A.avisar("🧱 Orçamento de materiais criado a partir do nº " + String(o.numero).padStart(4, "0") + ". Confira os preços e salve.", "ok");
  }

  function orcamentoDaObra(obraId) {
    var o = porId(S.obras, obraId);
    var cats = S.serv.filter(function (s) { return s.obra_id === obraId; }).map(function (s) { return s.categoria; });
    var cat = cats.indexOf("eletrica") >= 0 && cats.indexOf("pintura") >= 0 ? "eletrica_pintura" : cats[0] || "";
    editarOrcamento(null, { obra_id: o.id, cliente: o.cliente, telefone: o.telefone, email: o.email, endereco: o.endereco, categoria: cat });
  }

  // tipos de item: material (só quantidade para o cliente; o valor fica no app), mão de obra, e material + mão de obra
  var TIPOS_ITEM = { material: "Material", servico: "Mão de obra", ambos: "Material + mão de obra" };
  // orçamento antigo (antes das opções) continua como era: materiais com valor para o cliente
  // CPF / CNPJ do cliente: confere os dígitos e formata
  function soDig(t) { return String(t || "").replace(/\D/g, ""); }
  function cpfValido(c) {
    c = soDig(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    var dv = function (n) { var s = 0; for (var i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); var r = (s * 10) % 11; return r === 10 ? 0 : r; };
    return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
  }
  function cnpjValido(c) {
    c = soDig(c); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
    var dv = function (n) { var s = 0, p = n - 7; for (var i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; } var r = s % 11; return r < 2 ? 0 : 11 - r; };
    return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
  }
  function fmtDoc(t) {
    var d = soDig(t);
    if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
    if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
    return String(t || "").trim();
  }
  function rotuloDoc(t) { var d = soDig(t); return d.length === 14 ? "CNPJ" : d.length === 11 ? "CPF" : "CPF/CNPJ"; }
  // valores em reais sempre com 2 casas (ex.: 100,00)
  function reais2(v) { return Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function matCliente(o) { return o.materiais_cliente !== false; }
  // orçamento de materiais: o cliente recebe o valor de cada material ('itens'), só o total ('total') ou só a lista, sem valores ('nenhum')
  var MODOS_MAT = { itens: "Com o valor de cada material", total: "Só o valor total (sem o valor de cada material)", nenhum: "Sem valores: só o nome e a quantidade dos materiais" };
  function modoMat(o) { return MODOS_MAT[o.valores_cliente] ? o.valores_cliente : "itens"; }
  function semValores(o) { return soMateriais(o) && modoMat(o) === "nenhum"; }
  // orçamento completo (materiais + mão de obra): o que o cliente vê com valor. t_total = só o total; t_mao = valor da mão de obra; t_mat = valor dos materiais;
  // "itens" = tudo com valor. (Nos três primeiros os materiais entram no total.)
  function modoVis(o) { return !soMateriais(o) && /^t_(total|mao|mat|lista|servicos|sep)$/.test(o.valores_cliente || "") ? o.valores_cliente : null; }
  function valoresCliente(o) { var mv = modoVis(o); return soMateriais(o) ? modoMat(o) === "itens" : mv ? mv === "t_mao" : o.valores_cliente !== "total"; }
  // linhas de subtotal que o cliente vê acima do total, conforme o modo
  function linhasSub(o, t) {
    var mv = modoVis(o), l = [];
    if (mv === "t_total" || mv === "t_lista" || mv === "t_servicos" || mv === "t_sep") return l;   // t_servicos: só os serviços sem valores e o total (materiais embutidos, não aparecem)
    if (mv !== "t_mao" && t.mc && t.mat) l.push(["Materiais", t.mat]);
    if (mv !== "t_mat" && t.serv) l.push(["Mão de obra", t.serv]);
    return l;
  }
  // 🏛 impostos embutidos (só o dono vê): modo "sem" = os valores digitados são líquidos e o app soma ISS + DAS em cada valor do cliente;
  // modo "com" = os valores já têm imposto (total não muda; só mostra quanto é imposto). O cliente nunca vê as linhas de imposto.
  var CHAVE_ISS = "age_iss_municipios_v1", ISS_BASE = { "BELO HORIZONTE/MG": 2.7, "BETIM/MG": 2.8 };
  function chaveMun(m) { return semAcento(String(m || "")).toUpperCase().replace(/\s+/g, " ").replace(/\s*\/\s*/, "/").trim(); }
  function tabIss() { var o = {}; try { o = JSON.parse(localStorage.getItem(CHAVE_ISS) || "{}") || {}; } catch (e) { o = {}; } return Object.assign({}, ISS_BASE, o); }
  function issDe(m) {
    var k = chaveMun(m), t = tabIss(); if (!k) return null;
    if (t[k] !== undefined) return Number(t[k]);
    var ach = Object.keys(t).filter(function (x) { return x.split("/")[0] === k.split("/")[0] && (!/\//.test(k) || x === k); });   // "Betim" sem a UF
    return ach.length === 1 ? Number(t[ach[0]]) : null;
  }
  function guardarIss(m, v) {
    var k = chaveMun(m); if (!k || !(v > 0)) return;
    try { var o = JSON.parse(localStorage.getItem(CHAVE_ISS) || "{}") || {}; o[k] = v; localStorage.setItem(CHAVE_ISS, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ }
  }
  function pcBr(v) { return String(Math.round((Number(v) || 0) * 100) / 100).replace(".", ",") + "%"; }
  // valor em reais digitado: "13.500" = 13500 (ponto de milhar), "13.500,50" e "13500" também valem
  function numDinheiro(t) { t = String(t || "").replace(/R\$|\s/g, ""); if (/,/.test(t)) return A.lerNumero(t); if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, "")); return A.lerNumero(t); }
  function pctImp(im) { return im ? Math.max(0, (Number(im.iss) || 0) + (Number(im.outros) || 0)) : 0; }
  // valor final digitado (impostos.final): o valor de cada item é ajustado na mesma proporção para fechar nesse total; senão, o fator do imposto embutido
  function fatorImp(o) {
    var im = o && o.impostos, t = pctImp(im), fin = im && Number(im.final) > 0 ? Number(im.final) : 0;
    if (fin > 0) {
      var mc = matCliente(o), net = 0;
      (o.itens || []).forEach(function (i) {
        var q = Number(i.qtd) || 0, v = Number(i.valor) || 0, vm = Number(i.valor_mat) || 0;
        if (i.tipo === "material") { if (mc) net += q * v; } else { net += q * v; if (i.tipo === "ambos" && mc) net += q * vm; }
      });
      net -= Number(o.desconto) || 0;
      if (net > 0) return fin / net;
    }
    return im && im.modo === "sem" && t > 0 && t < 100 ? 1 / (1 - t / 100) : 1;
  }
  function calcOrc(M) {
    var r2 = function (v) { return Math.round(v * 100) / 100; }, f = fatorImp(M), g = function (v) { return f === 1 ? v : r2(v * f); };
    var mat = 0, serv = 0, matN = 0, servN = 0;
    M.itens.forEach(function (i) {
      var q = Number(i.qtd) || 0, v = Number(i.valor) || 0, vm = Number(i.valor_mat) || 0;
      if (i.tipo === "material") { mat += q * g(v); matN += q * v; }
      else { serv += q * g(v); servN += q * v; if (i.tipo === "ambos") { mat += q * g(vm); matN += q * vm; } }
    });
    var mc = matCliente(M), desc = Number(M.desconto) || 0, descC = g(desc);
    var cliente = serv + (mc ? mat : 0), total = Math.max(0, cliente - descC), custo = Math.max(0, matN + servN - desc);
    var im = M.impostos, imp = 0, fin = im && Number(im.final) > 0 ? Number(im.final) : 0;
    // valor final digitado: fecha exatamente no valor (a diferença de centavos do arredondamento vai para a mão de obra)
    if (fin > 0 && total > 0 && Math.abs(total - fin) < 1) { var dif = fin - total; serv += dif; cliente += dif; total = fin; }
    if (fin > 0) imp = im.modo ? total * pctImp(im) / 100 : 0;
    else if (f !== 1) imp = total - Math.max(0, servN + (mc ? matN : 0) - desc);
    else if (im && im.modo === "com") imp = total * pctImp(im) / 100;
    imp = Math.max(0, imp);
    return { mat: r2(mc ? mat : matN), serv: r2(serv), cliente: r2(cliente), mc: mc, total: r2(total), custo: r2(custo), liq: r2(Math.max(0, total - imp)), imposto: r2(imp) };
  }
  // valor unitário que o cliente vê (no "material + mão de obra", só a mão de obra, a não ser que os materiais vão para o cliente)
  function unCliente(i, o) {
    var f = fatorImp(o), g = function (v) { return f === 1 ? v : Math.round(v * f * 100) / 100; };
    return g(Number(i.valor) || 0) + (i.tipo === "ambos" && matCliente(o) ? g(Number(i.valor_mat) || 0) : 0);
  }

  function opcoesAreas() { return Object.keys(CAT_ORC).map(function (k) { return '<option value="' + esc(k) + '">' + esc(CAT_ORC[k]) + "</option>"; }).join(""); }
  function chaveArea(nome, usadas) {
    var k = semAcento(nome).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 36) || "area", b = k, n = 2;
    while (usadas.indexOf(k) >= 0) k = b + "_" + (n++);
    return k;
  }
  // ✏️ áreas de serviço do orçamento: acrescentar (TI, Câmeras...), renomear e tirar. Elétrica, Pintura e Elétrica e pintura são fixas.
  function editarAreas(depois) {
    var L = (S.areasOrc || AREAS_PADRAO).slice().sort(function (x, y) { return (x.ordem - y.ordem) || String(x.nome).localeCompare(String(y.nome), "pt-BR"); })
      .map(function (x) { return { id: x.id || null, chave: x.chave, nome: x.nome, ordem: x.ordem, novo: false }; });
    var tirados = [];
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Fixas (não mudam): ' + Object.keys(BASE_ORC).map(function (k) { return "<b>" + esc(BASE_ORC[k]) + "</b>"; }).join(", ") + ".</p>" +
      (S.semAreas ? '<div class="aviso">Para acrescentar, renomear ou tirar áreas, rode no Supabase o <b>supabase.sql</b> atualizado (tabela <b>areas_orcamento</b>). Até lá, valem Manutenção, TI e Câmeras.</div>' : "") +
      '<div id="ar-lista"></div><div class="acoes"><button class="peq" id="ar-mais"' + (S.semAreas ? " disabled" : "") + '>➕ Acrescentar área</button></div>' +
      '<div class="acoes"><button class="prim" id="ar-salvar"' + (S.semAreas ? " disabled" : "") + '>💾 Salvar áreas</button><button id="ar-cancelar">Cancelar</button></div>', { titulo: "✏️ Áreas de serviço" });
    function desenhar() {
      $("#ar-lista", j.el).innerHTML = L.map(function (x, n) {
        return '<div class="linha" data-ar="' + n + '" style="gap:6px;margin-bottom:6px"><input class="ar-nome" maxlength="60" style="flex:1" placeholder="Nome da área"' + (S.semAreas ? " disabled" : "") +
          '><button class="peq perigo" data-ar-tirar aria-label="Tirar a área"' + (S.semAreas ? " disabled" : "") + ">🗑</button></div>";
      }).join("") || '<p class="peq mudo">Nenhuma área acrescentada. Toque em ➕ Acrescentar área.</p>';
      $$("[data-ar]", j.el).forEach(function (d) {
        var x = L[Number(d.dataset.ar)];
        $(".ar-nome", d).value = x.nome;
        $(".ar-nome", d).oninput = function () { x.nome = this.value; };
        $("[data-ar-tirar]", d).onclick = function () { L.splice(Number(d.dataset.ar), 1); if (x.id) tirados.push(x); desenhar(); };
      });
    }
    desenhar();
    $("#ar-cancelar", j.el).onclick = function () { j.fechar(); };
    $("#ar-mais", j.el).onclick = function () { L.push({ id: null, chave: null, nome: "", ordem: 100 + L.length, novo: true }); desenhar(); var u = $$(".ar-nome", j.el); u[u.length - 1].focus(); };
    $("#ar-salvar", j.el).onclick = function () {
      var b = this, nomes = L.map(function (x) { return String(x.nome).trim(); });
      if (nomes.some(function (n) { return !n; })) { A.avisar("Escreva o nome de cada área ou tire a linha vazia.", "erro"); return; }
      var todosNomes = nomes.concat(Object.keys(BASE_ORC).map(function (k) { return BASE_ORC[k]; })).map(semAcento);
      if (todosNomes.some(function (n, i) { return todosNomes.indexOf(n) !== i; })) { A.avisar("Há duas áreas com o mesmo nome.", "erro"); return; }
      var emUso = tirados.map(function (x) { return { x: x, n: S.orc.filter(function (o) { return o.categoria === x.chave; }).length + (S.propostas || []).filter(function (o) { return o.categoria === x.chave; }).length }; }).filter(function (y) { return y.n > 0; });
      if (emUso.length && !A.confirmar("Há orçamentos/propostas na área " + emUso.map(function (y) { return "“" + y.x.nome + "” (" + y.n + ")"; }).join(", ") + ". Eles continuam como estão, só a área sai da lista. Tirar mesmo?")) return;
      A.ocupado(b, true, "Salvando...");
      var usadas = Object.keys(BASE_ORC).concat(L.filter(function (x) { return x.chave; }).map(function (x) { return x.chave; }), tirados.map(function (x) { return x.chave; }));
      var ops = [];
      tirados.forEach(function (x) { ops.push(q(sb.from("areas_orcamento").delete().eq("id", x.id))); });
      L.forEach(function (x, n) {
        var nome = String(x.nome).trim();
        if (x.novo) { var k = chaveArea(nome, usadas); usadas.push(k); ops.push(q(sb.from("areas_orcamento").insert({ chave: k, nome: nome, ordem: 100 + n }))); }
        else if (x.id) ops.push(q(sb.from("areas_orcamento").update({ nome: nome, ordem: 100 + n }).eq("id", x.id)));
      });
      Promise.all(ops).then(function () { return q(sb.from("areas_orcamento").select("*").order("ordem").order("nome")); }).then(function (rs) {
        S.areasOrc = rs || []; S.semAreas = false; montarAreas(); j.fechar(); A.avisar("✏️ Áreas salvas", "ok"); if (depois) depois();
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
  }

  // 💲 texto da forma de pagamento calculado pelo total do orçamento (também usado pela Calculadora ao gerar o PDF)
  // t = { total, mat, mc }; q = { ent (% de entrada), meses (duração), dias (parcela a cada N dias) }
  function textoCondicao(k, t, q) {
    var R = function (v) { return A.dinheiro(Math.round(v * 100) / 100); }, total = t.total, matC = t.mc ? Math.min(t.mat, total) : 0, mo = Math.max(0, total - matC);
    if (k === "matmo" && matC > 0) { var ap = matC + Math.round(mo / 2 * 100) / 100; return "Na aprovação: " + R(ap) + " (100% dos materiais + 50% da mão de obra). Na entrega do serviço: " + R(total - ap) + " (50% da mão de obra)."; }
    if (k === "matmo" || k === "50") { var m1 = Math.round(total / 2 * 100) / 100; return "50% na aprovação (" + R(m1) + ") e 50% na entrega do serviço (" + R(total - m1) + ")."; }
    if (k === "quin") {
      var ent = Math.min(100, Math.max(0, Number(q.ent) || 0)), meses = Number(q.meses) || 0, dias = Math.max(1, Number(q.dias) || 15);
      var vEnt = Math.round(total * ent) / 100, resto = Math.round((total - vEnt) * 100) / 100, n = Math.max(1, Math.floor(meses * 30 / dias)), base = Math.floor(resto / n * 100) / 100, ult = Math.round((resto - base * (n - 1)) * 100) / 100;
      var pc = A.numero(ent, 1).replace(/,0$/, ""), pcParc = total > 0 ? A.numero(base / total * 100, 1).replace(/,0$/, "") : "0";
      var txt = "Entrada de " + pc + "% na aprovação (" + R(vEnt) + ") e o restante em " + n + " parcelas, uma a cada " + dias + " dias durante os " + A.numero(meses, 1).replace(/,0$/, "") + " meses de execução: " + (Math.abs(ult - base) < 0.005 ? n + " de " + R(base) : (n - 1) + " de " + R(base) + " e a última de " + R(ult)) + ". Cada parcela corresponde a cerca de " + pcParc + "% do total.";
      // cronograma: com datas reais se houver data da aprovação; sem data, "na aprovação" e "N dias após a aprovação" (orçamento ainda não fechado). O PDF desenha como tabela
      if (total > 0) {
        var comData = q.ini && /^\d{4}-\d{2}-\d{2}$/.test(q.ini);
        var quandoQ = function (n) { if (comData) { var dt = new Date(q.ini + "T12:00:00"); dt.setDate(dt.getDate() + n); return A.dataSimples(A.isoLocal(dt)); } return n <= 0 ? "na aprovação" : n + " dias após a aprovação"; };
        var pct = function (v) { return A.numero(v / total * 100, 1).replace(/,0$/, "") + "%"; }, lin = ["Entrada — " + quandoQ(0) + " — " + R(vEnt) + " (" + pct(vEnt) + ")"];
        for (var i = 1; i <= n; i++) { var v = i < n ? base : ult; lin.push("Parcela " + i + " — " + quandoQ(i * dias) + " — " + R(v) + " (" + pct(v) + ")"); }
        txt += "\n\nCronograma de pagamento:\n" + lin.join("\n");
      }
      return txt;
    }
    if (k === "pct") {
      // etapas por porcentagem (ex.: 30% na aprovação, 40% no meio da obra, 30% na entrega); q.rows = [{ rot, pct, dias }], q.ini = data da aprovação
      var rs = (q.rows || []).filter(function (r) { return Number(r.pct) > 0; });
      if (!rs.length || !(total > 0)) return "A combinar.";
      var somaP = rs.reduce(function (s, r) { return s + Number(r.pct); }, 0), fecha = Math.abs(somaP - 100) < 0.005, ac = 0;
      var pcts = function (p) { return A.numero(p, 1).replace(/,0$/, "") + "%"; };
      var vals = rs.map(function (r, i) {
        var v = fecha && i === rs.length - 1 ? Math.round((total - ac) * 100) / 100 : Math.round(total * Number(r.pct)) / 100;
        ac = Math.round((ac + v) * 100) / 100; return v;
      });
      var rot = function (r, i) { return String(r.rot || "").trim() || (i === 0 ? "Entrada" : "Etapa " + (i + 1)); };
      var quando = function (r) { var d = Math.round(Number(r.dias) || 0); return d <= 0 ? "na aprovação" : "" + d + " dias após a aprovação"; };
      var txt2 = "Pagamento em " + rs.length + " etapas: " + rs.map(function (r, i) { return pcts(Number(r.pct)) + " (" + R(vals[i]) + ") " + quando(r); }).join("; ") + "." + (fecha ? "" : " Atenção: as porcentagens somam " + pcts(somaP) + ", e não 100%.");
      var comData2 = q.ini && /^\d{4}-\d{2}-\d{2}$/.test(q.ini);
      var lin2 = rs.map(function (r, i) {
        var n2 = Math.round(Number(r.dias) || 0), quando2 = comData2 ? (function () { var dt = new Date(q.ini + "T12:00:00"); dt.setDate(dt.getDate() + n2); return A.dataSimples(A.isoLocal(dt)); })() : (n2 <= 0 ? "na aprovação" : n2 + " dias após a aprovação");
        return rot(r, i).replace(/ — /g, " - ") + " — " + quando2 + " — " + R(vals[i]) + " (" + pcts(Number(r.pct)) + ")";
      });
      txt2 += "\n\nCronograma de pagamento:\n" + lin2.join("\n");
      return txt2;
    }
    if (k === "vista") return "À vista na aprovação (" + R(total) + ").";
    return "A combinar.";
  }

  function editarOrcamento(orc, base) {
    var cbSalvar = base && base._aoSalvar;   // quem abriu (Calculadora) é avisado quando o orçamento é salvo (para ligar a cotação ao orçamento)
    var M = orc ? JSON.parse(JSON.stringify(orc)) : Object.assign({
      id: null, numero: null, obra_id: null, relatorio_id: null, cliente: "", telefone: "", email: "", endereco: "", categoria: "", itens: [],
      desconto: 0, pagamento: "50% na aprovação e 50% na entrega do serviço", prazo: "", validade_dias: 15, observacoes: "", status: "rascunho",
      valores_cliente: "itens", materiais_cliente: false, tipo: "servico"
    }, base || {});
    // orçamento só de materiais: valores dos materiais vão para o cliente, sem mão de obra
    delete M._aoSalvar;
    var acaoPre = M._acao; delete M._acao;   // vindo da Calculadora: já gera o PDF / envia ao abrir
    var notaPre = M._nota; delete M._nota;   // nota de 🧾 Compras para ler logo ao abrir
    var textoPre = M._texto; delete M._texto;   // texto compartilhado com o app: separa nos campos logo ao abrir
    M.laudo = copiaLaudo(M.laudo);
    if (soMateriais(M)) { M.materiais_cliente = true; M.valores_cliente = modoMat(M); if (!base || !base.pagamento) M.pagamento = M.pagamento === "50% na aprovação e 50% na entrega do serviço" ? "À vista na aprovação" : M.pagamento; }
    M.itens = (M.itens || []).map(function (i) { return Object.assign({ tipo: "material", descricao: "", qtd: 1, un: "un", valor: 0 }, i); });
    if (soMateriais(M)) M.itens.forEach(function (i) { i.tipo = "material"; });
    if (!M.itens.length) M.itens.push(soMateriais(M) ? { tipo: "material", descricao: "", qtd: 1, un: "un", valor: 0 } : { tipo: "servico", descricao: "", qtd: 1, un: "serv", valor: 0 });
    M.materiais_cliente = matCliente(M); M.valores_cliente = soMateriais(M) ? modoMat(M) : modoVis(M) ? M.valores_cliente : valoresCliente(M) ? "itens" : "total";
    var visSel = modoVis(M);

    var j = A.janela(
      '<label for="eo2-cli">Cliente *</label><input id="eo2-cli" maxlength="200">' +
      '<label for="eo2-doc">CPF ou CNPJ do cliente</label><div class="linha"><input id="eo2-doc" inputmode="numeric" maxlength="20" placeholder="Só os números ou com pontos" style="flex:1">' +
      '<button class="peq" id="eo2-doc-busca" title="Com CNPJ, busca a razão social e o endereço na Receita">🔎 Buscar CNPJ</button></div><div id="eo2-doc-msg" class="peq"></div>' +
      '<div class="duas"><div><label for="eo2-tel">WhatsApp do cliente</label><input id="eo2-tel" type="tel" maxlength="40"></div><div><label for="eo2-email">E-mail do cliente</label><input id="eo2-email" type="email" maxlength="200"></div></div>' +
      '<div class="duas"><div><label for="eo2-end">Endereço</label><input id="eo2-end" maxlength="300"></div><div><label for="eo2-cat">Área</label><div class="linha" style="gap:6px"><select id="eo2-cat" style="flex:1"><option value="">—</option>' +
      opcoesAreas() + '</select><button type="button" class="peq" id="eo2-areas" title="Acrescentar, renomear ou tirar áreas (TI, Câmeras...)">✏️ Áreas</button></div></div></div>' +
      '<details class="cartao" id="eo2-esc-cx" style="margin-top:12px"' + (temEscopo(M) ? " open" : "") + '><summary><b>📋 Apresentação e escopo técnico</b> <span class="peq mudo">· opcional, vai no PDF antes dos itens</span></summary>' +
        '<label for="eo2-escopo">O que a proposta contempla e o que será feito</label><textarea id="eo2-escopo" rows="8" spellcheck="true" lang="pt-BR" maxlength="6000" placeholder="Apresentação da proposta e, abaixo, os serviços incluídos. Comece a linha com - ou • para virar tópico."></textarea></details>' +
      (soMateriais(M) ? "" : '<details class="cartao" id="eo2-laudo-cx" style="margin-top:12px"' + (temLaudo(M) ? " open" : "") + '><summary><b>🔍 Laudo técnico (vistoria e solução)</b> <span class="peq mudo">· opcional, vai no PDF antes dos itens</span></summary>' +
        '<div class="linha" style="margin-top:8px"><select id="eo2-lmod" aria-label="Modelo de laudo" style="flex:1 1 100%"></select><button class="peq" id="eo2-lsalvar" title="Guarda este laudo para usar em outros orçamentos">💾 Salvar como modelo</button>' +
        '<button class="peq" id="eo2-lapagar" title="Apaga o modelo escolhido na lista">🗑 Apagar modelo</button></div>' +
        '<label for="eo2-vist">Vistoria técnica (o que foi constatado)</label><textarea id="eo2-vist" rows="4" spellcheck="true" lang="pt-BR" maxlength="4000"></textarea>' +
        '<label for="eo2-sol">Solução (o que será feito)</label><textarea id="eo2-sol" rows="4" spellcheck="true" lang="pt-BR" maxlength="4000"></textarea>' +
        '<p class="mudo peq" style="margin:4px 0 0">Comece a linha com • ou - para virar tópico no PDF. Escolha um modelo e edite à vontade: o modelo não muda.</p></details>') +
      '<h3 style="margin-top:14px">Itens</h3><div id="eo2-itens"></div><datalist id="eo2-dl-precos"></datalist>' +
      '<div class="linha" style="margin-top:8px"><button class="peq" id="eo2-mais-mat">+ Material</button>' + (soMateriais(M) ? '<button class="peq" id="eo2-virar" title="Vira um orçamento completo: os materiais ficam e você acrescenta a mão de obra">👷 Incluir mão de obra</button>' : '<button class="peq" id="eo2-mais-serv">+ Mão de obra / serviço</button><button class="peq" id="eo2-mais-ambos">+ Material + mão de obra</button>') + '<button class="peq" id="eo2-lista-mat" title="Escolher vários materiais da lista de uma vez">📋 Escolher da lista</button><button class="peq" id="eo2-ler-nota" title="Materiais da nota fiscal ou do orçamento da loja (foto, PDF, XML, lista colada ou nota já lançada em Compras)">📷 Ler nota / orçamento da loja</button><button class="peq" id="eo2-colar" title="Cole a lista de materiais, o escopo dos serviços ou a vistoria: o app separa cada coisa no seu campo">📝 Colar texto</button><button class="peq" id="eo2-maiusc" title="Deixa a descrição de todos os itens em letra maiúscula (toque de novo para desfazer)">🔠 MAIÚSCULAS</button>' +
        '<button class="peq" id="eo2-organizar" title="Põe os itens parecidos um embaixo do outro, em ordem de medida (ex.: Cabo PP 2x1,5, 2x2,5, 3x1,5). Para mudar um item de lugar, segure o ⠿ e arraste.">🔀 Organizar itens</button></div>' +
      '<div class="duas"><div><label for="eo2-desc">Desconto (R$)</label><input id="eo2-desc" inputmode="decimal"></div><div><label for="eo2-val">Validade (dias)</label><input id="eo2-val" type="number" min="1" max="365"></div></div>' +
      '<div class="cartao' + (soMateriais(M) ? " oculto" : "") + '" style="margin-top:10px"><b>O que vai para o cliente (PDF, impressão e WhatsApp)</b>' +
      '<div class="acoes" style="margin-top:6px"><button type="button" class="peq" id="eo2-q-junto">📦 Tudo junto: só os serviços e o total</button><button type="button" class="peq" id="eo2-q-sep">✂ Separados: mão de obra + lista de materiais</button></div>' +
      '<p id="eo2-q-info" class="mudo peq" style="margin:4px 0 0"></p>' +
      '<label class="marca-linha" style="font-weight:400"><input type="radio" name="eo2-vmodo" value="itens"> <b>Tudo com valor</b>: materiais e mão de obra, cada item com o seu valor</label>' +
      '<label class="marca-linha" style="font-weight:400"><input type="radio" name="eo2-vmodo" value="t_total"> <b>Só o valor total</b> (a lista dos itens vai sem valores)</label>' +
      '<label class="marca-linha" style="font-weight:400"><input type="radio" name="eo2-vmodo" value="t_servicos"> <b>Só os serviços (sem valores) e o valor total</b> (os materiais <u>não aparecem</u> e entram no total)</label>' +
      '<label class="marca-linha" style="font-weight:400"><input type="radio" name="eo2-vmodo" value="t_sep"> <b>Só a mão de obra (sem valores) e o total dela</b> (a lista de materiais vai em outro PDF; os materiais não entram no total)</label>' +
      '<label class="marca-linha" style="font-weight:400"><input type="radio" name="eo2-vmodo" value="t_lista"> <b>Só a lista de materiais, sem valores, e o valor total</b> (a mão de obra não aparece em linha; o total inclui tudo)</label>' +
      '<label class="marca-linha" style="font-weight:400"><input type="radio" name="eo2-vmodo" value="t_mao"> <b>Só o valor da mão de obra</b> (materiais só a lista; o total inclui os materiais)</label>' +
      '<label class="marca-linha" style="font-weight:400"><input type="radio" name="eo2-vmodo" value="t_mat"> <b>Só o valor dos materiais</b> (mão de obra sem valor; o total inclui a mão de obra)</label>' +
      '<label class="marca-linha" style="font-weight:400"><input type="radio" name="eo2-vmodo" value="total"> <b>Só mão de obra no orçamento</b> (os materiais ficam por conta do cliente, fora do total)</label>' +
      '<details style="margin-top:6px"><summary class="mudo peq">Ajuste fino (serviços e materiais separados)</summary>' +
      '<label class="marca-linha" style="font-weight:400"><input type="checkbox" id="eo2-vitens"> Mostrar o valor de cada serviço de mão de obra</label>' +
      '<label class="marca-linha" style="font-weight:400"><input type="checkbox" id="eo2-mcli"> Enviar também o valor dos materiais</label>' +
      '<p class="mudo peq" style="margin:4px 0 0">Desmarcado: os materiais vão só com a quantidade e o valor deles fica só no app. Para mandar os materiais com preço, use <b>🧱 Orçamento de materiais</b>.</p></details></div>' +
      (soMateriais(M) ? '<div class="cartao" style="margin-top:10px"><b>O que vai para o cliente (PDF, impressão e WhatsApp)</b>' +
        Object.keys(MODOS_MAT).map(function (k) { return '<label class="marca-linha" style="font-weight:400"><input type="radio" name="eo2-mmodo" value="' + k + '"> ' + MODOS_MAT[k] + "</label>"; }).join("") +
        '<p class="mudo peq" style="margin:4px 0 0">Os valores continuam guardados no app; aqui você escolhe se o cliente vê ou não.</p></div>' : "") +
      '<details class="cartao" id="eo2-imp" style="margin-top:10px"><summary><b>🏛 Impostos embutidos</b> <span class="selo">só você vê</span> <span class="mudo peq" id="eo2-imp-res"></span></summary>' +
      '<label for="eo2-imp-modo">Os valores que digitei nos itens...</label><select id="eo2-imp-modo"><option value="">Não embutir imposto</option><option value="sem">estão SEM impostos: o app soma o imposto no valor do cliente</option><option value="com">já estão COM impostos: só mostra quanto é imposto</option></select>' +
      '<div class="duas"><div><label for="eo2-imp-mun">Município do cliente</label><input id="eo2-imp-mun" maxlength="80" placeholder="Ex.: Belo Horizonte/MG"></div><div><label for="eo2-imp-iss">ISS do município (%)</label><input id="eo2-imp-iss" inputmode="decimal" placeholder="Ex.: 2,70"></div></div>' +
      '<div class="duas"><div><label for="eo2-imp-out">Outros impostos (%) — DAS do Simples</label><input id="eo2-imp-out" inputmode="decimal" placeholder="0"></div><div><label>&nbsp;</label><button class="peq" id="eo2-imp-das" type="button">🧮 Usar o DAS do Simples</button></div></div>' +
      '<label class="marca-linha" style="font-weight:400;margin-top:6px"><input type="checkbox" id="eo2-imp-mostrar"> Mostrar no PDF quanto do total é imposto <span class="peq mudo">(o total não muda: só aparece uma linha informando)</span></label>' +
      '<div id="eo2-imp-msg" class="peq mudo"></div>' +
      '<p class="mudo peq" style="margin:4px 0 0">O município vem do CNPJ do cliente (botão 🔎 Buscar CNPJ). O cliente recebe só o valor total, sem linha de imposto. Percentuais são estimativa: confirme com o contador.</p></details>' +
      (soMateriais(M) ? "" : '<details class="cartao" id="eo2-parc-cx" style="margin-top:10px"><summary><b>🤝 Parceiro que vai executar</b> <span class="selo">só você vê</span></summary><div id="eo2-parc" style="margin-top:8px"></div></details>') +
      '<div class="cartao" style="margin-top:10px"><b>🎯 Valor final para o cliente</b> <span class="peq mudo">(opcional)</span><p class="peq mudo" style="margin:2px 0 6px">Escreva o valor que quer cobrar (por exemplo, arredondado). O app ajusta o valor de cada item na mesma proporção para fechar nesse total. O imposto acima continua valendo como porcentagem do total.</p>' +
      '<div class="linha" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><label style="width:210px">Valor final (R$)<input id="eo2-final" inputmode="decimal" placeholder="vazio = valor calculado"></label><button type="button" class="peq" id="eo2-final-x">↺ Voltar ao valor calculado</button></div><div id="eo2-final-msg" class="peq" style="margin-top:4px"></div></div>' +
      '<div class="cartao" style="margin-top:10px" id="eo2-totais"></div>' +
      '<div class="duas"><div><label for="eo2-pag">Forma de pagamento</label><textarea id="eo2-pag" rows="3" maxlength="2000"></textarea></div><div><label for="eo2-prazo">Prazo de execução</label><input id="eo2-prazo" maxlength="200" placeholder="Ex.: 5 dias úteis"></div></div>' +
      '<div class="linha" style="margin-top:4px"><select id="eo2-cond" aria-label="Condição de pagamento pronta" style="flex:1 1 100%"><option value="">✍️ Manual: eu escrevo a forma de pagamento</option>' +
        '<option value="matmo">💲 100% dos materiais + 50% da mão de obra na aprovação, 50% da mão de obra na entrega (calcula sozinho)</option>' +
        '<option value="50">💲 50% na aprovação e 50% na entrega (calcula sozinho)</option>' +
        '<option value="quin">💲 Entrada + parcelas a cada 15 dias durante a obra (calcula sozinho)</option>' +
        '<option value="vista">💲 À vista na aprovação (calcula sozinho)</option>' +
        '<option value="combinar">A combinar</option></select></div>' +
      '<div id="eo2-quin" class="oculto cartao" style="margin:6px 0 0"><div class="linha" style="gap:8px"><label style="width:130px">Entrada (%)<input class="q-ent" inputmode="decimal" value="50"></label><label style="width:150px">Duração da obra (meses)<input class="q-mes" inputmode="decimal" value="3"></label><label style="width:130px">Parcela a cada (dias)<input class="q-dia" inputmode="decimal" value="15"></label><label style="width:200px">Data da aprovação <span class="peq mudo">(opcional)</span><input type="date" class="q-ini" value=""></label></div><span class="peq mudo">A entrada é paga na aprovação e o restante é dividido em parcelas iguais durante a duração da obra. O prazo de execução é preenchido com a duração.</span><div class="acoes" style="margin-top:6px"><button type="button" class="peq" id="eo2-pag-msalvar">💾 Salvar esta condição como modelo</button><button type="button" class="peq perigo" id="eo2-pag-mapagar">🗑 Apagar o modelo escolhido</button></div></div>' +
      '<p class="mudo peq" id="eo2-cond-dica" style="margin:2px 0 0">Escolha uma condição pronta e o app escreve os valores sozinho (e refaz se você mudar os itens), ou deixe em Manual e escreva do seu jeito. Pode corrigir o texto à mão quando quiser.</p>' +
      '<div id="eo2-prazo-reg"></div><label for="eo2-obs">Observações <span class="peq mudo">(vão no PDF do cliente)</span></label><div id="eo2-obs-mod" style="margin:2px 0 6px"></div><textarea id="eo2-obs" rows="4"></textarea>' +
      '<label for="eo2-st">Situação</label><select id="eo2-st">' + Object.keys(STATUS_ORC).map(function (k) { return '<option value="' + k + '">' + STATUS_ORC[k] + "</option>"; }).join("") + "</select>" +
      '<p class="peq" id="eo2-auto" style="position:sticky;bottom:0;z-index:2;margin:8px -16px 0;padding:8px 16px;background:var(--sup2);border-top:1px solid var(--borda);font-weight:600">💾 O orçamento salva sozinho enquanto você digita (com o cliente preenchido).</p>' +
      '<div class="acoes"><button class="prim" id="eo2-salvar">Salvar</button>' +
      ('<button class="prim" id="eo2-compartilhar">📤 Enviar PDF (WhatsApp, e-mail...)</button>') +
      '<button id="eo2-previa" title="Ver como o PDF vai ficar, sem enviar nada">👁 Ver prévia</button><button id="eo2-pdf">📄 Baixar PDF</button></div>' +
      '<div class="acoes" style="margin-top:8px"><button class="zap" id="eo2-zap">📲 WhatsApp do cliente</button><button id="eo2-email-b">✉ E-mail do cliente</button>' +
      '<button id="eo2-imprimir">🖨 Imprimir</button>' + (!soMateriais(M) ? '<button id="eo2-nfse" title="Monta os dados da nota fiscal para copiar no emissor">🧾 Preparar nota fiscal</button>' : "") + '' + (!soMateriais(M) ? '<button id="eo2-gmat">🧱 Gerar orçamento de materiais</button>' : "") + '<button id="eo2-dup">📋 Usar como modelo</button>' + (M.id ? '<button class="perigo" id="eo2-apagar">Apagar</button>' : "") + "</div>",
      { titulo: M.numero ? nomeOrc(M) + " nº " + String(M.numero).padStart(4, "0") : soMateriais(M) ? "Novo orçamento de materiais" : "Novo orçamento", larga: true, fixa: true,
        // fechou a janela: grava na hora o que ainda não foi para o servidor
        aoFechar: function () { document.removeEventListener("visibilitychange", aoSumir); salvarJa(); } });
    var el = j.el;
    function marcarModoValores() {
      var v = $("#eo2-vitens", el), m = $("#eo2-mcli", el); if (!v || !m) return;
      var temMat = (M.itens || []).some(function (i) { return i.tipo === "material" || i.tipo === "ambos"; }), mv = m.checked || !temMat;   // sem materiais, o ajuste dos materiais não conta
      $$('input[name="eo2-vmodo"]', el).forEach(function (r) { r.checked = visSel ? r.value === visSel : (r.value === "itens" && v.checked && mv) || (r.value === "total" && !v.checked && !m.checked); });
    }
    function preencher() {
      $("#eo2-doc", el).value = M.documento ? fmtDoc(M.documento) : "";
      $("#eo2-cli", el).value = M.cliente || ""; $("#eo2-tel", el).value = M.telefone || ""; $("#eo2-email", el).value = M.email || ""; $("#eo2-end", el).value = M.endereco || "";
      $("#eo2-cat", el).value = M.categoria || ""; $("#eo2-desc", el).value = M.desconto ? reais2(M.desconto) : "";
      $("#eo2-val", el).value = M.validade_dias || 15; $("#eo2-pag", el).value = M.pagamento || ""; $("#eo2-prazo", el).value = M.prazo || "";
      $("#eo2-obs", el).value = M.observacoes || ""; $("#eo2-st", el).value = M.status;
      if (window.AGE_CLI && window.AGE_CLI.ligarBusca) window.AGE_CLI.ligarBusca(P, { nome: $("#eo2-cli", el), tel: $("#eo2-tel", el), email: $("#eo2-email", el), end: $("#eo2-end", el), doc: $("#eo2-doc", el) });
      if (window.AGE_OBS && $("#eo2-obs-mod", el)) window.AGE_OBS.ligar($("#eo2-obs-mod", el), $("#eo2-obs", el), P);
      if (window.AGE_PRAZO && $("#eo2-prazo-reg", el)) window.AGE_PRAZO.ligar($("#eo2-prazo-reg", el), P, {
        obter: function () { lerCampos(); return M.id ? Promise.resolve(M.id) : salvar().then(function (n) { return n.id; }); },
        idAtual: function () { return M.id || null; }, prazoAtual: function () { return val(el, "#eo2-prazo"); },
        aoColocar: function (t) {
          var ta = $("#eo2-obs", el), atual = ta.value.replace(/(^|\n\n)Prazo da obra:[^\n]*/g, "").trim();
          ta.value = (atual ? atual + "\n\n" : "") + t; ta.dispatchEvent(new Event("input", { bubbles: true })); A.avisar("📝 Prazo e prorrogações colocados nas observações.", "ok");
        }
      });
      var imp0 = M.impostos || {}; $("#eo2-imp-modo", el).value = imp0.modo || ""; $("#eo2-imp-mostrar", el).checked = !!imp0.mostrar; $("#eo2-final", el).value = imp0.final ? reais2(imp0.final) : ""; $("#eo2-imp-mun", el).value = imp0.municipio || ""; $("#eo2-imp-iss", el).value = imp0.iss ? reais2(imp0.iss) : ""; $("#eo2-imp-out", el).value = imp0.outros ? reais2(imp0.outros) : "";
      if (imp0.modo) $("#eo2-imp", el).open = true;
      $("#eo2-vitens", el).checked = visSel ? visSel === "t_mao" : M.valores_cliente !== "total"; $("#eo2-mcli", el).checked = !!M.materiais_cliente; marcarModoValores();
      $$('input[name="eo2-mmodo"]', el).forEach(function (r) { r.checked = r.value === modoMat(M); });
      $("#eo2-escopo", el).value = M.laudo.escopo || "";
      if ($("#eo2-vist", el)) { $("#eo2-vist", el).value = M.laudo.vistoria || ""; $("#eo2-sol", el).value = M.laudo.solucao || ""; }
    }
    preencher();
    var secParc = null;
    if ($("#eo2-parc", el) && window.AGE_PARCSERV) {
      var cx = $("#eo2-parc-cx", el);
      var montarParc = function () {
        if (secParc) { secParc.atualizar && secParc.atualizar(); return; }
        secParc = window.AGE_PARCSERV.secaoOrcamento($("#eo2-parc", el), { P: P, orc: function () { return M; },
          garantirSalvo: function () { lerCampos(); return M.id ? Promise.resolve(M) : salvar(true); }, maoObraCliente: function () { lerCampos(); return calcOrc(M).serv; }, liquido: function () { lerCampos(); return calcOrc(M).liq; } });
      };
      cx.addEventListener("toggle", function () { if (cx.open) montarParc(); });
      if (M.id && (S.parcServ || []).some(function (s) { return s.orcamento_id === M.id; })) { cx.open = true; montarParc(); }
    }
    ["#eo2-cli", "#eo2-end", "#eo2-pag", "#eo2-prazo"].forEach(function (k) { ligarMaiuscula($(k, el)); });
    ["#eo2-obs", "#eo2-vist", "#eo2-sol", "#eo2-escopo"].forEach(function (k) { if ($(k, el)) ligarMaiuscula($(k, el), true); });

    // rascunho no aparelho: o que foi digitado e ainda não foi salvo volta se a página recarregar, fechar ou cair a internet
    var chaveRasc = "age_rascunho_orc_" + (M.id || "novo"), tRasc = null, rascPronto = false;
    function temAlgo() {
      return !!(M.cliente || M.telefone || M.endereco || temAlgo(M) || M.itens.some(function (i) { return (i.descricao && i.descricao !== "Mão de obra") || Number(i.valor); }));
    }
    function guardarRasc() {
      if (!rascPronto) return;
      clearTimeout(tRasc);
      tRasc = setTimeout(function () {
        lerCampos();
        // igual ao que está salvo: não há o que recuperar
        if (assinatura() === salvoSig) { apagarRasc(); return; }
        try { if (temAlgo()) localStorage.setItem(chaveRasc, JSON.stringify({ em: Date.now(), M: M })); } catch (e) { /* sem armazenamento */ }
        agendarAuto();
      }, 400);
    }
    // gravação automática no servidor (com o cliente preenchido): ao reabrir, em qualquer aparelho, já vem tudo atualizado
    var tAuto = null, gravando = false, deNovo = false;
    function agendarAuto() {
      clearTimeout(tAuto);
      if (!M.cliente) { mostrarAuto("✏️ Preencha o cliente para o orçamento ser salvo sozinho no servidor (até lá, o rascunho fica neste aparelho)."); return; }
      tAuto = setTimeout(function () {
        if (!document.body.contains(el)) return;
        if (gravando) { deNovo = true; return; }
        lerCampos();
        if (assinatura() === salvoSig) return;
        gravando = true; mostrarAuto("💾 Salvando...");
        salvar(true).then(function () {
          mostrarAuto("✅ Salvo automaticamente às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
        }).catch(function (e) {
          // mostra o motivo real (sem internet, sessão vencida, banco...) para não parecer salvo quando não está
          mostrarAuto("⚠ Não salvou no servidor: " + A.msgErro(e) + " — o rascunho está guardado neste aparelho; tento de novo na próxima alteração.");
        }).then(function () { gravando = false; if (deNovo) { deNovo = false; agendarAuto(); } });
      }, 2000);
    }
    // gravação imediata (fechar a janela, trocar de aba/app, minimizar): não espera os 2 segundos
    var apagado = false;
    function salvarJa() {
      if (!rascPronto || apagado) return;
      clearTimeout(tAuto); clearTimeout(tRasc);
      lerCampos();
      if (assinatura() === salvoSig) return;
      try { if (temAlgo()) localStorage.setItem(chaveRasc, JSON.stringify({ em: Date.now(), M: M })); } catch (e) { /* sem armazenamento */ }
      if (!M.cliente) return;
      if (gravando) { deNovo = true; return; }
      gravando = true;
      salvar(true).then(function () { mostrarAuto("✅ Salvo automaticamente às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })); },
        function (e) { mostrarAuto("⚠ Não salvou no servidor: " + A.msgErro(e) + " — o rascunho está guardado neste aparelho."); A.avisar("⚠ O orçamento não foi salvo no servidor (" + A.msgErro(e) + "). O rascunho ficou neste aparelho.", "erro"); })
        .then(function () { gravando = false; if (deNovo) { deNovo = false; if (document.body.contains(el)) agendarAuto(); else salvarJa(); } });
    }
    function aoSumir() { if (document.visibilityState === "hidden") salvarJa(); }
    document.addEventListener("visibilitychange", aoSumir);
    function mostrarAuto(t) { var x = $("#eo2-auto", el); if (x) x.textContent = t; }
    function assinatura() {
      return JSON.stringify([M.documento, M.cliente, M.telefone, M.email, M.endereco, M.categoria, M.desconto, M.validade_dias, M.pagamento, M.prazo, M.observacoes, M.status,
        M.valores_cliente, M.materiais_cliente, (M.laudo || {}).vistoria || "", (M.laudo || {}).solucao || "", (M.laudo || {}).escopo || "",
        M.itens.map(function (i) { return [i.tipo, i.descricao, Number(i.qtd) || 0, i.un, Number(i.valor) || 0, Number(i.valor_mat) || 0]; })]);
    }
    var salvoSig = null;
    function apagarRasc(k) { try { localStorage.removeItem(k || chaveRasc); } catch (e) { /* sem armazenamento */ } }
    function conferirDoc(mostrarOk) {
      var v = val(el, "#eo2-doc"), d = soDig(v), m = $("#eo2-doc-msg", el);
      if (!d) { m.textContent = ""; return; }
      var ok = d.length === 11 ? cpfValido(d) : d.length === 14 ? cnpjValido(d) : false;
      if (ok) { $("#eo2-doc", el).value = fmtDoc(d); m.innerHTML = mostrarOk ? '<span style="color:var(--bom)">✔ ' + rotuloDoc(d) + " válido</span>" : ""; }
      else m.innerHTML = '<span style="color:var(--critico)">⚠ ' + (d.length === 11 || d.length === 14 ? rotuloDoc(d) + " com dígito errado — confira os números." : "CPF tem 11 números e CNPJ tem 14.") + "</span>";
    }
    $("#eo2-doc", el).addEventListener("blur", function () { conferirDoc(true); });
    $("#eo2-doc-busca", el).onclick = function () {
      var d = soDig(val(el, "#eo2-doc")), b = this, m = $("#eo2-doc-msg", el);
      if (d.length !== 14 || !cnpjValido(d)) { conferirDoc(); if (d.length !== 14) m.innerHTML = '<span style="color:var(--critico)">A busca é só para CNPJ (14 números).</span>'; return; }
      if (!window.AGE_FORN) return;
      A.ocupado(b, true, "Buscando...");
      window.AGE_FORN.consultar(d).then(function (r) {
        A.ocupado(b, false);
        if (!r) { m.innerHTML = '<span style="color:var(--atencao)">Não achei esse CNPJ agora (sem internet ou fora do ar). Preencha à mão.</span>'; return; }
        // só preenche o que está vazio; o que você já escreveu fica
        var feitos = [];
        if (!val(el, "#eo2-cli")) { $("#eo2-cli", el).value = r.razao_social; feitos.push("cliente"); }
        var end = [r.endereco, r.bairro, r.cidade && r.uf ? r.cidade + "/" + r.uf : r.cidade, r.cep].filter(Boolean).join(" - ");
        if (!val(el, "#eo2-end") && end) { $("#eo2-end", el).value = end; feitos.push("endereço"); }
        if (!val(el, "#eo2-email") && r.email) { $("#eo2-email", el).value = r.email; feitos.push("e-mail"); }
        if (!val(el, "#eo2-tel") && (r.whatsapp || r.telefone)) { $("#eo2-tel", el).value = r.whatsapp || r.telefone; feitos.push("telefone"); }
        if (r.cidade) { $("#eo2-imp-mun", el).value = r.cidade + (r.uf ? "/" + r.uf : ""); ligarIss(); }
        m.innerHTML = '<span style="color:var(--bom)">✔ ' + esc(r.razao_social) + (feitos.length ? " — preenchi: " + feitos.join(", ") : " — os campos já estavam preenchidos") + "</span>";
        totais();
      });
    };
    el.addEventListener("input", function () { guardarRasc(); });
    el.addEventListener("change", function () { guardarRasc(); });

    var desenhando = false;
    function desenharItens() {
      // tirar o campo com foco dispara o "change" dele no meio do redesenho: a linha antiga é ignorada (ver abaixo)
      desenhando = true;
      try { $("#eo2-itens", el).innerHTML = htmlItens(); } finally { desenhando = false; }
      ligarItens();
    }
    function htmlItens() {
      return M.itens.map(function (i, n) {
        return '<div class="item-orc" data-i="' + n + '"><div class="l1"><button type="button" class="peq i-arrastar" title="Segure e arraste para mudar a posição (ou use as setas ↑ ↓ do teclado)" aria-label="Mover o item ' + (n + 1) + '">⠿</button><select class="i-tipo" aria-label="Tipo">' +
          Object.keys(TIPOS_ITEM).filter(function (k) { return !soMateriais(M) || k === "material"; }).map(function (k) { return '<option value="' + k + '">' + TIPOS_ITEM[k] + "</option>"; }).join("") + "</select>" +
          '<input class="i-desc" list="eo2-dl-precos" maxlength="300" spellcheck="true" lang="pt-BR" autocorrect="on" placeholder="' + (soMateriais(M) ? "Nome do material: digite e escolha na lista (elétrica e pintura)" : "Descrição: digite e escolha na lista de serviços e materiais (elétrica e pintura)") + '" aria-label="Descrição"></div>' +
          '<div class="l2' + (i.tipo === "ambos" ? " ambos" : "") + '"><label>Qtd<input class="i-qtd" inputmode="decimal"></label>' +
          '<label>Un<select class="i-un">' + UNIDADES.concat(UNIDADES.indexOf(i.un) < 0 && i.un ? [i.un] : []).map(function (u) { return "<option>" + esc(u) + "</option>"; }).join("") + "</select></label>" +
          (i.tipo === "ambos" ? '<label>Material un. (R$)<input class="i-vmat" inputmode="decimal"></label>' : "") +
          '<label>' + (i.tipo === "material" ? "Valor un. (R$)" + (M.materiais_cliente && !semValores(M) ? "" : " · só no app") : i.tipo === "ambos" ? "Mão de obra un. (R$)" : "Valor un. (R$)") +
          '<input class="i-valor" inputmode="decimal" placeholder="0,00"></label><div class="i-sub forte"></div>' +
          '<div class="i-aviso aviso erro peq oculto" style="grid-column:1/-1;margin:4px 0 0">Neste campo vai só o número (ex.: 250 ou 12,50). O nome do serviço ou do material vai no campo grande ao lado do tipo.</div>' +
          '<button class="peq i-tirar" aria-label="Remover item">✕</button></div></div>';
      }).join("");
    }
    function ligarItens() {
      $$("#eo2-itens .item-orc", el).forEach(function (tr) {
        var i = M.itens[Number(tr.dataset.i)];
        $(".i-tipo", tr).value = i.tipo; $(".i-desc", tr).value = i.descricao; $(".i-qtd", tr).value = A.numero(i.qtd, 3);
        $(".i-un", tr).value = i.un; $(".i-valor", tr).value = i.valor ? reais2(i.valor) : "";
        if ($(".i-vmat", tr)) $(".i-vmat", tr).value = i.valor_mat ? reais2(i.valor_mat) : "";
        // ao sair do campo de valor, formata com 2 casas (10 → 10,00)
        [".i-valor", ".i-vmat"].forEach(function (k) {
          var x = $(k, tr); if (!x) return;
          x.addEventListener("blur", function () { if (/[A-Za-zÀ-ÿ]/.test(x.value) || !String(x.value).trim()) return; var v = A.lerNumero(x.value); x.value = v ? reais2(v) : ""; });
        });
        ligarMaiuscula($(".i-desc", tr));
        ligarArrastar(tr);
        tr.oninput = tr.onchange = function (ev) {
          // linha já redesenhada (o "change" do campo antigo chega depois): ignora
          if (desenhando || !tr.isConnected) return;
          var tipoAntes = i.tipo;
          i.tipo = $(".i-tipo", tr).value; i.descricao = $(".i-desc", tr).value; i.qtd = A.lerNumero($(".i-qtd", tr).value);
          i.un = $(".i-un", tr).value; i.valor = A.lerNumero($(".i-valor", tr).value);
          if ($(".i-vmat", tr)) i.valor_mat = A.lerNumero($(".i-vmat", tr).value);
          // letra no campo de valor: avisa (é comum digitar a descrição ali)
          var letras = [$(".i-valor", tr), $(".i-vmat", tr)].some(function (x) { return x && /[A-Za-zÀ-ÿ]/.test(x.value); });
          $(".i-aviso", tr).classList.toggle("oculto", !letras);
          // trocou o tipo: redesenha para mostrar (ou tirar) o campo do valor do material
          if (i.tipo !== tipoAntes) { desenharItens(); return; }
          // serviço escolhido da 💲 tabela de preços: vira mão de obra e traz a unidade e o preço
          var pc = ev && ev.target && ev.target.classList.contains("i-desc") ? acharSugestao(i.descricao) : null;
          if (pc) {
            // a descrição fica como foi escrita (ex.: em MAIÚSCULAS): da tabela vêm só o tipo, a unidade e o preço
            var tipo = soMateriais(M) ? "material" : i.tipo === "ambos" ? "ambos" : ehMaterialPreco(pc) ? "material" : "servico", un = pc.un || i.un;
            var valor = pc.valor !== null && pc.valor !== undefined && !i.valor ? Number(pc.valor) : i.valor;
            if (tipo !== i.tipo || un !== i.un || valor !== i.valor) { i.tipo = tipo; i.un = un; i.valor = valor; desenharItens(); return; }
          }
          totais();
        };
        $(".i-tirar", tr).onclick = function () { M.itens.splice(Number(tr.dataset.i), 1); desenharItens(); };
        // ao sair do campo, corrige acentos e erros comuns (ex.: BIFASICA → BIFÁSICA)
        $(".i-desc", tr).addEventListener("blur", function () {
          var r = corrigirTexto(this.value);
          if (!r.feitas.length) return;
          this.value = i.descricao = r.texto; totais();
          A.avisar("✍ Corrigido: " + r.feitas.join(", "), "ok");
        });
      });
      totais();
    }
    // 🔠 descrição dos itens em maiúscula; tocar de novo volta ao texto de antes
    var antesMaiusc = null;
    // ⠿ segurar e arrastar (mouse ou dedo) para mudar o item de lugar; ↑ ↓ no teclado também
    function moverItem(de, para) {
      if (de === para || para < 0 || para >= M.itens.length) return;
      var x = M.itens.splice(de, 1)[0]; M.itens.splice(para, 0, x);
      antesOrganizar = null; botaoOrganizar(); desenharItens(); guardarRasc();
    }
    function ligarArrastar(tr) {
      var h = $(".i-arrastar", tr); if (!h) return;
      h.addEventListener("keydown", function (ev) {
        var n = Number(tr.dataset.i), d = ev.key === "ArrowUp" ? -1 : ev.key === "ArrowDown" ? 1 : 0;
        if (!d || n + d < 0 || n + d >= M.itens.length) return;
        ev.preventDefault(); moverItem(n, n + d);
        var b = $$("#eo2-itens .i-arrastar", el)[n + d]; if (b) b.focus();
      });
      h.addEventListener("pointerdown", function (ev) {
        if (ev.button !== 0) return;
        ev.preventDefault();
        var de = Number(tr.dataset.i), pos = de, linhas = $$("#eo2-itens .item-orc", el), rolagem = el.closest(".fundo-modal"), moveu = false;
        try { h.setPointerCapture(ev.pointerId); } catch (e) { /* sem captura */ }
        tr.classList.add("arrastando");
        function limpar() { linhas.forEach(function (l) { l.classList.remove("alvo-cima", "alvo-baixo"); }); }
        function mover(e) {
          moveu = true; limpar(); pos = linhas.length;
          for (var k = 0; k < linhas.length; k++) { var r = linhas[k].getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { pos = k; break; } }
          if (pos < linhas.length) linhas[pos].classList.add("alvo-cima"); else linhas[linhas.length - 1].classList.add("alvo-baixo");
          // perto da borda da tela, rola a janela
          if (rolagem) { if (e.clientY < 70) rolagem.scrollTop -= 14; else if (e.clientY > window.innerHeight - 70) rolagem.scrollTop += 14; }
        }
        function soltar() {
          h.removeEventListener("pointermove", mover); h.removeEventListener("pointerup", soltar); h.removeEventListener("pointercancel", soltar);
          limpar(); tr.classList.remove("arrastando");
          if (moveu) moverItem(de, pos > de ? pos - 1 : pos);
        }
        h.addEventListener("pointermove", mover); h.addEventListener("pointerup", soltar); h.addEventListener("pointercancel", soltar);
      });
    }
    // 🔀 organizar: parecidos juntos, em ordem de medida; tocar de novo desfaz
    var antesOrganizar = null;
    function botaoOrganizar() { var b = $("#eo2-organizar", el); if (b) b.textContent = antesOrganizar ? "↩ Desfazer organização" : "🔀 Organizar itens"; }
    function organizarItens(avisar) {
      var novo = organizarLista(M.itens);
      if (novo.every(function (x, k) { return x === M.itens[k]; })) { if (avisar) A.avisar("Os itens já estão organizados.", "ok"); return false; }
      antesOrganizar = M.itens.slice(); M.itens = novo; botaoOrganizar(); desenharItens(); guardarRasc();
      if (avisar) A.avisar("🔀 Itens organizados: parecidos juntos e em ordem de medida. Para mudar um de lugar, segure o ⠿ e arraste.", "ok");
      return true;
    }
    $("#eo2-organizar", el).onclick = function () {
      if (!antesOrganizar) { organizarItens(true); return; }
      var a = antesOrganizar; antesOrganizar = null;
      M.itens = a.filter(function (x) { return M.itens.indexOf(x) >= 0; }).concat(M.itens.filter(function (x) { return a.indexOf(x) < 0; }));
      botaoOrganizar(); desenharItens(); guardarRasc();
    };
    function botaoMaiusc() { $("#eo2-maiusc", el).textContent = antesMaiusc ? "↩ Desfazer maiúsculas" : "🔠 MAIÚSCULAS"; }
    $("#eo2-maiusc", el).onclick = function () {
      if (antesMaiusc) {
        // guardado por item (não pela posição): continua certo depois de arrastar ou organizar
        antesMaiusc.forEach(function (par) { if (M.itens.indexOf(par[0]) >= 0 && par[0].descricao === String(par[1]).toLocaleUpperCase("pt-BR")) par[0].descricao = par[1]; });
        antesMaiusc = null;
      } else {
        antesMaiusc = M.itens.map(function (i) { return [i, i.descricao || ""]; });
        M.itens.forEach(function (i) { i.descricao = String(i.descricao || "").toLocaleUpperCase("pt-BR"); });
      }
      botaoMaiusc(); desenharItens();
    };
    // sugestões da descrição: a 💲 tabela de preços e, do que ainda não foi carregado nela, as listas base do app
    // (materiais e serviços de elétrica e pintura) — assim o nome aparece para escolher mesmo sem carregar a lista
    function sugestoesOrc() {
      var cat = $("#eo2-cat", el) ? $("#eo2-cat", el).value : M.categoria, cs = cat === "eletrica" || cat === "pintura" ? [cat] : ["eletrica", "pintura"];
      var tab = window.AGE_PRECOS ? window.AGE_PRECOS.paraOrcamento(S, cat) : [], vistos = {}, base = [];
      tab.forEach(function (x) { vistos[semAcento(x.descricao).trim()] = 1; });
      // o que já foi escrito em orçamentos anteriores (aparece na hora, antes mesmo de ir para a tabela)
      (S.orc || []).forEach(function (o) {
        if ((cat === "eletrica" || cat === "pintura") && o.categoria && o.categoria !== cat && o.categoria !== "eletrica_pintura") return;
        (o.itens || []).forEach(function (i) {
          var k = semAcento(i.descricao).trim(); if (!k || vistos[k]) return; vistos[k] = 1;
          base.push({ id: "orc-" + o.id + "-" + k, categoria: o.categoria, grupo: i.tipo === "material" ? GRUPO_MAT_ORC : "Serviços (dos orçamentos)", descricao: i.descricao,
            un: i.un || "un", valor: Number(i.valor) || null, ativo: true, base: true });
        });
      });
      cs.forEach(function (c) {
        [[window.AGE_MATERIAIS_BASE, "m"], [window.AGE_PRECOS_BASE, "s"]].forEach(function (L) {
          var lista = L[0] && L[0][c] ? L[0][c].itens : [];
          lista.forEach(function (x, n) {
            var k = semAcento(x.descricao).trim(); if (vistos[k]) return; vistos[k] = 1;
            base.push({ id: "base-" + L[1] + "-" + c + "-" + n, categoria: c, grupo: x.grupo, descricao: x.descricao, un: x.un || "un",
              valor: L[1] === "s" && x.valor !== undefined ? x.valor : null, ativo: true, base: true, ehMat: L[1] === "m" });
          });
        });
      });
      return tab.concat(base).filter(function (x) { return !soMateriais(M) || ehMaterialPreco(x); });
    }
    function acharSugestao(desc) {
      var d = semAcento(desc).trim(); if (!d) return null;
      return sugestoesOrc().filter(function (x) { return semAcento(x.descricao).trim() === d; })[0] || null;
    }
    function listaPrecos() {
      $("#eo2-dl-precos", el).innerHTML = sugestoesOrc().map(function (x) {
        var rh = window.AGE_PRECOS && ehMaterialPreco(x) && window.AGE_PRECOS.resumoHist(S, x.descricao);
        return '<option value="' + esc(x.descricao) + '">' + esc((x.un || "") + (x.valor !== null && x.valor !== undefined ? " · " + A.dinheiro(Number(x.valor)) : " · a definir") +
          (rh ? " · último " + window.AGE_PRECOS.textoPreco(rh.ultimo) + (rh.n > 1 && rh.menor.valor < rh.ultimo.valor ? " · menor " + window.AGE_PRECOS.textoPreco(rh.menor) : "") : "")) + "</option>";
      }).join("");
    }
    function lerCampos() {
      M.documento = soDig(val(el, "#eo2-doc")) ? fmtDoc(val(el, "#eo2-doc")) : "";
      M.cliente = val(el, "#eo2-cli"); M.telefone = val(el, "#eo2-tel"); M.email = val(el, "#eo2-email"); M.endereco = val(el, "#eo2-end"); M.categoria = $("#eo2-cat", el).value;
      M.desconto = A.lerNumero($("#eo2-desc", el).value); M.validade_dias = Math.max(1, parseInt($("#eo2-val", el).value, 10) || 15);
      M.pagamento = val(el, "#eo2-pag"); M.prazo = val(el, "#eo2-prazo"); M.observacoes = val(el, "#eo2-obs"); M.status = $("#eo2-st", el).value;
      M.valores_cliente = $("#eo2-vitens", el).checked ? "itens" : "total"; M.materiais_cliente = $("#eo2-mcli", el).checked;
      if (visSel && !soMateriais(M)) { M.valores_cliente = visSel; M.materiais_cliente = visSel !== "t_sep"; }
      if (soMateriais(M)) { var rm = $('input[name="eo2-mmodo"]:checked', el); M.valores_cliente = rm ? rm.value : "itens"; M.materiais_cliente = true; }
      var mImp = $("#eo2-imp-modo", el).value;
      var finV = numDinheiro($("#eo2-final", el).value) || 0;
      M.impostos = (mImp || finV > 0) ? { modo: mImp, final: finV > 0 ? Math.round(finV * 100) / 100 : 0, mostrar: $("#eo2-imp-mostrar", el).checked, municipio: val(el, "#eo2-imp-mun"), iss: A.lerNumero($("#eo2-imp-iss", el).value) || 0, outros: A.lerNumero($("#eo2-imp-out", el).value) || 0 } : null;
      if ($("#eo2-vist", el)) M.laudo = Object.assign(copiaLaudo(M.laudo), { vistoria: $("#eo2-vist", el).value.trim(), solucao: $("#eo2-sol", el).value.trim() });
      if ($("#eo2-escopo", el)) M.laudo = Object.assign(copiaLaudo(M.laudo), { escopo: $("#eo2-escopo", el).value.trim() });
    }
    // 💲 forma de pagamento pronta: o app calcula pelos materiais e pela mão de obra do orçamento; "Manual" não mexe no que você escreve
    var condAuto = "", prazoAuto = "";
    function textoCond(k, t) {
      return textoCondicao(k, t, { ent: A.lerNumero($(".q-ent", el).value) || 0, meses: A.lerNumero($(".q-mes", el).value) || 0, dias: A.lerNumero($(".q-dia", el).value) || 15, ini: $(".q-ini", el).value });
    }
    function aplicarCond() {
      if (!condAuto) return;
      var t = calcOrc(M), txt = textoCond(condAuto, t);
      if (condAuto === "matmo" && !(t.mc && t.mat > 0)) $("#eo2-cond-dica", el).textContent = "Sem materiais no valor do cliente: usei 50% na aprovação e 50% na entrega.";
      $("#eo2-pag", el).value = txt; M.pagamento = txt;
      if (condAuto === "quin") {
        var mm = A.numero(A.lerNumero($(".q-mes", el).value) || 0, 1).replace(/,0$/, ""), pz = $("#eo2-prazo", el).value.trim();
        if (!pz || pz === prazoAuto) { var novoPz = mm + (mm === "1" ? " mês" : " meses"); $("#eo2-prazo", el).value = novoPz; M.prazo = novoPz; prazoAuto = novoPz; }
      }
    }
    // modelos de pagamento salvos (ex.: 30% de entrada e o resto a cada 15 dias): entram na lista e recalculam pelo total deste orçamento
    function listaPagMod() {
      if (!window.AGE_PAGMOD) return;
      var sel = $("#eo2-cond", el), v = sel.value;
      $$("option[data-pm]", sel).forEach(function (o) { o.remove(); });
      window.AGE_PAGMOD.lista().forEach(function (m) { var o = document.createElement("option"); o.value = "m:" + m.id; o.dataset.pm = "1"; o.textContent = "💾 " + m.titulo + " (" + m.ent + "% + a cada " + m.dias + " dias)"; sel.insertBefore(o, sel.querySelector('option[value="vista"]')); });
      sel.value = v;
    }
    if (window.AGE_PAGMOD) window.AGE_PAGMOD.carregar(P).then(listaPagMod);
    $("#eo2-cond", el).addEventListener("change", function () {
      if (!/^m:/.test(this.value)) return;
      var m = window.AGE_PAGMOD.lista().filter(function (x) { return "m:" + x.id === this.value; }, this)[0]; if (!m) return;
      $(".q-ent", el).value = String(m.ent).replace(".", ","); $(".q-dia", el).value = String(m.dias);
      var d = window.AGE_PRAZO ? window.AGE_PRAZO.diasDoTexto(val(el, "#eo2-prazo")) : 0; if (d) $(".q-mes", el).value = String(Math.round(d / 30 * 10) / 10).replace(".", ",");
    });
    $("#eo2-pag-msalvar", el).onclick = function () {
      var t = window.prompt("Nome do modelo (ex.: Entrada de 30% e parcelas a cada 15 dias).\nSe já existir um modelo seu com este nome, ele é atualizado:", ""); if (t === null) return;
      window.AGE_PAGMOD.salvar({ titulo: t, ent: A.lerNumero($(".q-ent", el).value) || 0, dias: A.lerNumero($(".q-dia", el).value) || 15 }).then(function (r) { listaPagMod(); $("#eo2-cond", el).value = "m:" + r.modelo.id; A.avisar("💾 Modelo “" + r.modelo.titulo + "” " + (r.atualizou ? "atualizado" : "salvo") + ".", "ok"); }).catch(falhou);
    };
    $("#eo2-pag-mapagar", el).onclick = function () {
      var v = $("#eo2-cond", el).value; if (!/^m:/.test(v)) { A.avisar("Escolha na lista um modelo seu (com 💾) para apagar.", "erro"); return; }
      if (!A.confirmar("Apagar este modelo de pagamento?")) return;
      window.AGE_PAGMOD.apagar(v.slice(2)).then(function () { $("#eo2-cond", el).value = ""; listaPagMod(); A.avisar("Modelo apagado", "ok"); }).catch(falhou);
    };
    $("#eo2-cond", el).addEventListener("change", function () { condAuto = /^m:/.test(this.value) ? "quin" : this.value; $("#eo2-quin", el).classList.toggle("oculto", condAuto !== "quin"); if (condAuto) { aplicarCond(); totais(); } });
    $$("#eo2-quin input", el).forEach(function (i) { i.addEventListener("input", function () { if (condAuto === "quin") { aplicarCond(); totais(); } }); });
    $("#eo2-pag", el).addEventListener("input", function (ev) { if (ev.isTrusted && condAuto) { condAuto = ""; $("#eo2-cond", el).value = ""; $("#eo2-quin", el).classList.add("oculto"); } });   // digitou à mão: volta para Manual
    function totais() {
      lerCampos(); aplicarCond(); marcarModoValores(); guardarRasc();
      M.itens.forEach(function (i, n) {
        var c = $('#eo2-itens .item-orc[data-i="' + n + '"] .i-sub', el);
        if (c) c.textContent = A.dinheiro((Number(i.qtd) || 0) * ((Number(i.valor) || 0) + (i.tipo === "ambos" ? Number(i.valor_mat) || 0 : 0)));
      });
      var t = calcOrc(M);
      $("#eo2-totais", el).innerHTML = '<div class="linha"><span>🧱 Materiais' + (t.mc ? "" : ' <span class="selo">só no app</span>') + '</span><span class="dir">' + A.dinheiro(t.mat) + "</span></div>" +
        (soMateriais(M) ? "" : '<div class="linha"><span>👷 Mão de obra / serviços</span><span class="dir">' + A.dinheiro(t.serv) + "</span></div>") +
        (M.desconto ? '<div class="linha"><span>Desconto</span><span class="dir">− ' + A.dinheiro(M.desconto) + "</span></div>" : "") +
        '<div class="linha forte" style="font-size:18px;margin-top:4px"><span>' + (semValores(M) ? "Total (só no app: o cliente recebe a lista sem valores)" : "Total para o cliente") + '</span><span class="dir">' + A.dinheiro(t.total) + "</span></div>" +
        (!t.mc && t.mat ? '<div class="linha mudo peq"><span>Custo total com os materiais (só no app)</span><span class="dir">' + A.dinheiro(t.custo) + "</span></div>" : "") +
        (t.imposto > 0 ? '<div class="linha mudo peq" style="margin-top:6px"><span>🏛 Só você vê: imposto embutido (ISS ' + pcBr(M.impostos.iss) + " + outros " + pcBr(M.impostos.outros) + ')</span><span class="dir">' + A.dinheiro(t.imposto) + '</span></div><div class="linha mudo peq"><span>🏛 Líquido para a AGE (sem imposto)</span><span class="dir">' + A.dinheiro(t.liq) + "</span></div>" : "");
      $("#eo2-imp-res", el).textContent = t.imposto > 0 ? "— imposto " + A.dinheiro(t.imposto) + " · líquido " + A.dinheiro(t.liq) : "";
      var fm = $("#eo2-final-msg", el);
      if (fm) {
        var imF = M.impostos && Number(M.impostos.final) > 0, calc = imF ? calcOrc(Object.assign({}, M, { impostos: Object.assign({}, M.impostos, { final: 0 }) })) : t, dif2 = Math.round((t.total - calc.total) * 100) / 100;
        fm.innerHTML = imF ? "Valor calculado: <b>" + A.dinheiro(calc.total) + "</b> · valor final: <b>" + A.dinheiro(t.total) + "</b> · diferença: <b style=\"color:" + (dif2 < 0 ? "var(--atencao,#b7791f)" : "var(--bom,#1b7f3b)") + "\">" + (dif2 < 0 ? "− " : "+ ") + A.dinheiro(Math.abs(dif2)) + " (" + (calc.total ? (dif2 / calc.total * 100 >= 0 ? "+" : "−") + A.numero(Math.abs(dif2 / calc.total * 100), 2) : "0") + "%)</b>" : "Valor calculado: <b>" + A.dinheiro(t.total) + "</b>";
      }
    }
    $("#eo2-desc", el).oninput = totais;
    ["#eo2-imp-modo", "#eo2-imp-iss", "#eo2-imp-out", "#eo2-imp-mostrar", "#eo2-final"].forEach(function (k) { $(k, el).addEventListener("input", totais); $(k, el).addEventListener("change", totais); });
    $("#eo2-final", el).addEventListener("blur", function () { var v = numDinheiro(this.value); this.value = v > 0 ? reais2(v) : ""; });
    $("#eo2-final-x", el).onclick = function () { $("#eo2-final", el).value = ""; totais(); };
    $("#eo2-imp-mun", el).addEventListener("blur", function () { ligarIss(); });
    $("#eo2-imp-iss", el).addEventListener("blur", function () { var v = A.lerNumero(this.value); this.value = v ? reais2(v) : ""; guardarIss(val(el, "#eo2-imp-mun"), v); });
    $("#eo2-imp-out", el).addEventListener("blur", function () { var v = A.lerNumero(this.value); this.value = v ? reais2(v) : ""; });
    $("#eo2-imp-das", el).onclick = function () {
      var d = window.AGE_FAT && window.AGE_FAT.dasPct && window.AGE_FAT.dasPct(), m = $("#eo2-imp-msg", el);
      if (!d) { m.innerHTML = '<span style="color:var(--atencao)">Configure o anexo e o RBT12 em Notas e resultado → ⚙ Simples para usar o DAS.</span>'; return; }
      $("#eo2-imp-out", el).value = reais2(d.pct); if (!$("#eo2-imp-modo", el).value) $("#eo2-imp-modo", el).value = "sem";
      m.innerHTML = "DAS estimado " + pcBr(d.pct) + (d.semIss ? " (sem a parte do ISS, que o cliente retém)" : ""); totais();
    };
    // município → ISS: tabela guardada neste aparelho (começa com BH e Betim, das notas emitidas)
    function ligarIss() {
      var mun = val(el, "#eo2-imp-mun"), i = issDe(mun), m = $("#eo2-imp-msg", el);
      if (!mun) return;
      $("#eo2-imp", el).open = true;
      if (i !== null) { if (!A.lerNumero($("#eo2-imp-iss", el).value)) { $("#eo2-imp-iss", el).value = reais2(i); if (!$("#eo2-imp-modo", el).value) $("#eo2-imp-modo", el).value = "sem"; } m.textContent = "ISS de " + mun + ": " + pcBr(i) + " (editável; fica guardado para os próximos orçamentos)."; }
      else m.innerHTML = '<span style="color:var(--atencao)">Não tenho o ISS de ' + esc(mun) + ': digite o percentual (fica guardado).</span>';
      totais();
    }
    $("#eo2-desc", el).addEventListener("blur", function () { var v = A.lerNumero(this.value); this.value = v ? reais2(v) : ""; });
    $("#eo2-cat", el).addEventListener("change", listaPrecos); listaPrecos();
    $("#eo2-areas", el).onclick = function () {
      editarAreas(function () { var sel = $("#eo2-cat", el), v = sel.value; sel.innerHTML = '<option value="">—</option>' + opcoesAreas(); if (!CAT_ORC[v] && v) sel.insertAdjacentHTML("beforeend", '<option value="' + esc(v) + '">' + esc(catNome(v)) + "</option>"); sel.value = v; });
    };
    $("#eo2-mais-mat", el).onclick = function () { M.itens.push({ tipo: "material", descricao: "", qtd: 1, un: "un", valor: 0 }); desenharItens(); focarUltimo(); };
    if ($("#eo2-virar", el)) $("#eo2-virar", el).onclick = function () {
      lerCampos();
      if (!M.cliente) { A.avisar("Informe o cliente antes.", "erro"); return; }
      if (!A.confirmar("Este orçamento passa a ser um orçamento completo (materiais + mão de obra). Os materiais e os preços ficam. Continuar?")) return;
      M.tipo = "servico"; M.materiais_cliente = true; M.valores_cliente = "t_total"; visSel = "t_total";
      salvar(true).then(function (n) { j.fechar(); editarOrcamento(porId(S.orc, n.id) || n); }).catch(function (e) { M.tipo = "materiais"; A.avisar(A.msgErro(e), "erro"); });
    };
    if ($("#eo2-mais-serv", el)) $("#eo2-mais-serv", el).onclick = function () { M.itens.push({ tipo: "servico", descricao: "", qtd: 1, un: "serv", valor: 0 }); desenharItens(); focarUltimo(); };
    if ($("#eo2-mais-ambos", el)) $("#eo2-mais-ambos", el).onclick = function () { M.itens.push({ tipo: "ambos", descricao: "", qtd: 1, un: "un", valor: 0, valor_mat: 0 }); desenharItens(); focarUltimo(); };
    // trocar a opção dos materiais muda o rótulo do valor e o total para o cliente
    $("#eo2-mcli", el).addEventListener("change", function () { lerCampos(); desenharItens(); });
    $("#eo2-vitens", el).addEventListener("change", function () { visSel = null; marcarModoValores(); totais(); });
    $("#eo2-mcli", el).addEventListener("change", function () { visSel = null; marcarModoValores(); });
    // 💲 como o cliente vê os valores: cada item com valor (como estava) ou só o total com a lista dos itens e quantidades
    $$('input[name="eo2-vmodo"]', el).forEach(function (r) {
      r.addEventListener("change", function () {
        var vv = this.value, novo = /^t_/.test(vv);
        $("#eo2-vitens", el).checked = novo ? vv === "t_mao" : vv !== "total"; $("#eo2-mcli", el).checked = vv !== "total" && vv !== "t_sep";
        $("#eo2-vitens", el).dispatchEvent(new Event("change", { bubbles: true })); $("#eo2-mcli", el).dispatchEvent(new Event("change", { bubbles: true }));
        visSel = novo ? vv : null; marcarModoValores(); lerCampos(); totais();
      });
    });
    // atalhos: tudo junto (um PDF só, com os serviços sem valores e o total) ou separados (mão de obra num PDF e a lista de materiais em outro)
    function escolherModo(v, info) {
      var r = $$('input[name="eo2-vmodo"]', el).filter(function (x) { return x.value === v; })[0];
      if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
      $("#eo2-q-info", el).textContent = info;
    }
    if ($("#eo2-q-junto", el)) $("#eo2-q-junto", el).onclick = function () { escolherModo("t_servicos", "Um PDF só: os serviços (sem valores e sem os materiais) e apenas o valor total, que já inclui materiais e mão de obra."); };
    if ($("#eo2-q-sep", el)) $("#eo2-q-sep", el).onclick = function () { escolherModo("t_sep", "Este PDF leva só a mão de obra (serviços sem valores e o total deles); os materiais não aparecem e ficam fora do total. Para a lista de materiais, toque em 🧱 Gerar orçamento de materiais (você escolhe se leva valores ou só nomes e quantidades) e envie junto ou depois."); };
    $$('input[name="eo2-mmodo"]', el).forEach(function (r) { r.addEventListener("change", function () { lerCampos(); desenharItens(); }); });
    function focarUltimo() { var x = $$(".i-desc", el); if (x.length) x[x.length - 1].focus(); }
    desenharItens();
    if (M.id) { lerCampos(); salvoSig = assinatura(); }
    rascPronto = true;
    if (notaPre) lerNotaLoja(notaPre);
    if (textoPre) colarTexto(textoPre);
    (function oferecerRasc() {
      var r = null;
      try { r = JSON.parse(localStorage.getItem(chaveRasc) || "null"); } catch (e) { r = null; }
      if (!r || !r.M || Date.now() - r.em > 30 * 864e5) return;
      if (M.id && r.em <= Date.parse(M.atualizado_em || M.criado_em || 0)) { apagarRasc(); return; }
      var av = document.createElement("div");
      av.className = "aviso"; av.id = "eo2-rasc";
      av.innerHTML = "📝 Há um rascunho <b>não salvo</b> deste orçamento" + (r.M.cliente ? " (" + esc(r.M.cliente) + ")" : "") + ", de " +
        esc(new Date(r.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })) + "." +
        '<div class="acoes" style="margin-top:6px"><button class="prim peq" id="eo2-rasc-sim">↩ Recuperar</button><button class="peq" id="eo2-rasc-nao">Descartar</button></div>';
      el.insertBefore(av, el.firstChild);
      $("#eo2-rasc-sim", el).onclick = function () {
        var id = M.id, numero = M.numero;
        M = Object.assign(M, r.M, { id: id, numero: numero });
        M.laudo = copiaLaudo(M.laudo);
        M.itens = (M.itens || []).map(function (i) { return Object.assign({ tipo: "material", descricao: "", qtd: 1, un: "un", valor: 0 }, i); });
        if (!M.itens.length) M.itens.push({ tipo: "servico", descricao: "", qtd: 1, un: "serv", valor: 0 });
        preencher(); listaPrecos(); desenharItens(); av.remove(); A.avisar("Rascunho recuperado. Clique em Salvar para guardar.", "ok");
      };
      $("#eo2-rasc-nao", el).onclick = function () { if (!window.confirm("Descartar o rascunho? O que não foi salvo será perdido.")) return; apagarRasc(); av.remove(); };
    })();

    // itens novos com preço entram sozinhos na 💲 tabela de preços (e aparecem como sugestão nos próximos orçamentos);
    // os que já vieram de um orçamento ficam com o último preço usado; os da tabela base/ABRAPP não mudam
    // o que você digita fica guardado (com ou sem preço) e aparece como sugestão nas próximas vezes;
    // área sem elétrica/pintura definida: decide pelo nome do item (ex.: tinta → pintura)
    var aprendendo = S.aprendendo || (S.aprendendo = {});
    function aprenderItens(itens, cat) {
      if (S.semPrecos || !window.AGE_PRECOS) return;
      var novos = [], mudar = [], vistos = {};
      itens.forEach(function (i) {
        var v = Math.round((Number(i.valor) || 0) * 100) / 100, d = String(i.descricao || "").trim(), chave = semAcento(d).trim();
        var c = cat === "eletrica" || cat === "pintura" ? cat : (window.AGE_COMPRAS && window.AGE_COMPRAS.areaPelosItens([{ item: d }])) || "eletrica";
        if (d.length < 3 || !/[A-Za-zÀ-ú]{3,}/.test(d) || vistos[c + chave] || aprendendo[c + chave]) return;
        vistos[c + chave] = 1;
        var ja = window.AGE_PRECOS.acharServico(S, c, d);
        if (!ja) { aprendendo[c + chave] = 1; novos.push({ categoria: c, grupo: i.tipo === "material" ? GRUPO_MAT_ORC : "Serviços (dos orçamentos)", descricao: d.slice(0, 300), un: i.un || "un", valor: v || null, fonte: "Orçamento" }); }
        else if (v && (ja.valor === null || ja.valor === undefined || (ja.fonte === "Orçamento" && Number(ja.valor) !== v))) mudar.push({ id: ja.id, valor: v });
      });
      if (!novos.length && !mudar.length) return;
      var ps = [];
      if (novos.length) ps.push(q(sb.from("precos").insert(novos).select()).then(function (ns) { ns.forEach(function (n) { trocar(S.precos, n); }); })
        .then(function () { novos.forEach(function (n) { delete aprendendo[n.categoria + semAcento(n.descricao).trim()]; }); },
          function (e) { novos.forEach(function (n) { delete aprendendo[n.categoria + semAcento(n.descricao).trim()]; }); throw e; }));
      mudar.forEach(function (m) { ps.push(q(sb.from("precos").update({ valor: m.valor, atualizado_em: new Date().toISOString() }).eq("id", m.id).select().single()).then(function (n) { trocar(S.precos, n); })); });
      Promise.all(ps).then(function () {
        listaPrecos();
        if (novos.length) A.avisar(novos.length + " item(ns) novo(s) guardado(s) na 💲 tabela de preços", "ok");
      }).catch(function () { /* o orçamento já foi salvo; a tabela tenta de novo no próximo salvamento */ });
    }
    function salvar(auto) {
      lerCampos();
      if (!M.cliente) return Promise.reject(new Error("Informe o cliente."));
      if (!auto) {
        // ao salvar pelo botão, o corretor passa em todos os itens (inclusive os escritos antes dele existir)
        var corr = [];
        M.itens.forEach(function (i) { var r = corrigirTexto(i.descricao); if (r.feitas.length) { i.descricao = r.texto; corr = corr.concat(r.feitas); } });
        M.itens.forEach(function (i) { var r = conferirItemOrc(i); if (r.feitas.length) { i.descricao = r.descricao; i.un = r.un; corr = corr.concat(r.feitas); } });
        if (corr.length) A.avisar("✍ Corrigido: " + corr.join("; "), "ok");
      }
      var itens = M.itens.filter(function (i) { return i.descricao.trim(); }).map(function (i) {
        var x = { tipo: i.tipo, descricao: maiusculaInicial(i.descricao.trim()), qtd: Number(i.qtd) || 0, un: i.un, valor: Math.round((Number(i.valor) || 0) * 100) / 100 };
        if (i.tipo === "ambos") x.valor_mat = Math.round((Number(i.valor_mat) || 0) * 100) / 100;
        return x;
      });
      var dados = { obra_id: M.obra_id, relatorio_id: M.relatorio_id, cliente: M.cliente, documento: nulo(M.documento), telefone: nulo(M.telefone), email: nulo(M.email), endereco: nulo(M.endereco), categoria: nulo(M.categoria),
        itens: itens, desconto: Math.round((M.desconto || 0) * 100) / 100, total: calcOrc({ itens: itens, desconto: M.desconto, materiais_cliente: M.materiais_cliente, impostos: M.impostos }).total,
        pagamento: nulo(M.pagamento), prazo: nulo(M.prazo), validade_dias: M.validade_dias, observacoes: nulo(M.observacoes), status: M.status };
      if (!S.semOpcOrc) { dados.valores_cliente = M.valores_cliente; dados.materiais_cliente = !!M.materiais_cliente; }
      if (S.semDocOrc) delete dados.documento;
      if (!S.semImpOrc) dados.impostos = M.impostos && (M.impostos.modo || Number(M.impostos.final) > 0) ? M.impostos : null;
      if (!S.semTipoOrc) dados.tipo = M.tipo || "servico";
      if (!S.semLaudoOrc) dados.laudo = temAlgo(M) ? copiaLaudo(M.laudo) : null;
      function gravar(d) { return q(M.id ? sb.from("orcamentos").update(d).eq("id", M.id).select().single() : sb.from("orcamentos").insert(d).select().single()); }
      return gravar(dados).catch(function (e) {
        // banco ainda sem as colunas novas: grava sem elas e avisa uma vez para rodar o SQL
        var msg = A.msgErro(e) + " " + (e && e.message), opc = /valores_cliente|materiais_cliente/.test(msg), doc = /documento/.test(msg), tp = /'tipo' column|column "?tipo"?/.test(msg), ld = /laudo/.test(msg), ip = /impostos/.test(msg);
        if ((!opc || S.semOpcOrc) && (!doc || S.semDocOrc) && (!tp || S.semTipoOrc) && (!ld || S.semLaudoOrc) && (!ip || S.semImpOrc)) throw e;
        if (ip) { S.semImpOrc = true; delete dados.impostos; }
        if (ld) { S.semLaudoOrc = true; delete dados.laudo; }
        if (tp) { S.semTipoOrc = true; delete dados.tipo; }
        if (opc) { S.semOpcOrc = true; delete dados.valores_cliente; delete dados.materiais_cliente; }
        if (doc) { S.semDocOrc = true; delete dados.documento; }
        A.avisar("Parte do orçamento (" + [ip ? "impostos embutidos" : "", ld ? "laudo técnico" : "", opc ? "opções do que vai ao cliente" : "", doc ? "CPF/CNPJ" : "", tp ? "tipo" : ""].filter(Boolean).join(", ") +
          ") não foi gravada no servidor: rode o supabase.sql no Supabase (colunas novas do orçamento).", "erro");
        return gravar(dados);
      }).then(function (n) {
        if (S.semOpcOrc) { n.valores_cliente = M.valores_cliente; n.materiais_cliente = !!M.materiais_cliente; }
        if (S.semDocOrc) n.documento = M.documento;
        if (S.semImpOrc) n.impostos = M.impostos;
        if (S.semTipoOrc) n.tipo = M.tipo;
        if (S.semLaudoOrc) n.laudo = temAlgo(M) ? M.laudo : null;
        trocar(S.orc, n);
        if (cbSalvar) { try { cbSalvar(n); } catch (e) { /* segue */ } }
        // 👥 salvando pelo botão (não a gravação automática enquanto digita): o cliente entra na aba Clientes, sem duplicar
        if (!auto && window.AGE_CLI && window.AGE_CLI.salvarDoOrcamento && String(n.cliente || "").trim()) {
          window.AGE_CLI.salvarDoOrcamento(P, { id: n.id, nome: n.cliente, tel: n.telefone, end: n.endereco, email: n.email, doc: n.documento }).then(function (r) {
            if (!r) return;
            if (r.primeiro) A.avisar("👥 " + n.cliente + " cadastrado na aba Clientes.", "ok");
            else if (r.completou.length) A.avisar("👥 Completei os dados de " + n.cliente + " na aba Clientes: " + r.completou.join(", ") + ".", "ok");
            else if (r.voltou) A.avisar("👥 " + n.cliente + " voltou para a lista de Clientes.", "ok");
          }).catch(function () { /* a ficha é um extra: não atrapalha o orçamento */ });
        }
        S.orc.sort(function (a, b) { return b.numero - a.numero; });
        var titulo = el.closest(".modal").querySelector(".cab h2");
        if (auto) {
          // gravação automática: não redesenha a tela (quem está digitando não perde o campo)
          M.id = n.id; M.numero = n.numero; M.criado_em = n.criado_em; M.atualizado_em = n.atualizado_em;
          apagarRasc(); apagarRasc("age_rascunho_orc_novo"); chaveRasc = "age_rascunho_orc_" + n.id;
          // aprende só os itens que não estão sendo digitados agora
          var ativo = document.activeElement && document.activeElement.closest ? document.activeElement.closest(".item-orc") : null;
          var ai = ativo ? Number(ativo.dataset.i) : -1;
          aprenderItens(M.itens.filter(function (y, k) { return k !== ai && String(y.descricao || "").trim(); }).map(function (y) {
            return { tipo: y.tipo, descricao: y.descricao.trim(), un: y.un, valor: Math.round((Number(y.valor) || 0) * 100) / 100 };
          }), M.categoria);
          salvoSig = assinatura();
          titulo.textContent = nomeOrc(M) + " nº " + String(n.numero).padStart(4, "0");
          if (location.hash.slice(1) === "orcamentos") rota();
          return n;
        }
        M = Object.assign(M, n);
        M.laudo = copiaLaudo(M.laudo);
        // salvo no servidor: o rascunho deste aparelho não é mais necessário
        clearTimeout(tRasc); apagarRasc(); apagarRasc("age_rascunho_orc_novo"); chaveRasc = "age_rascunho_orc_" + n.id;
        aprenderItens(itens, M.categoria);
        desenharItens();
        lerCampos(); salvoSig = assinatura();
        titulo.textContent = nomeOrc(M) + " nº " + String(n.numero).padStart(4, "0");
        if (location.hash.slice(1) === "orcamentos") rota();
        return n;
      });
    }
    $("#eo2-salvar", el).onclick = function () {
      var b = this; A.ocupado(b, true, "Salvando...");
      salvar().then(function (n) { A.ocupado(b, false); A.avisar("Orçamento nº " + String(n.numero).padStart(4, "0") + " salvo", "ok"); mostrarAuto("✅ Salvo às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })); })
        .catch(function (e) { A.ocupado(b, false); falhou(e); mostrarAuto("⚠ Não salvou: " + A.msgErro(e)); });
    };
    if ($("#eo2-nfse", el)) $("#eo2-nfse", el).onclick = function () {
      lerCampos();
      if (!window.AGE_NFSE) { A.avisar("O assistente de nota não carregou: atualize a página (Ctrl+Shift+R).", "erro"); return; }
      var t = calcOrc(M), linhas = M.itens.filter(function (i) { return String(i.descricao || "").trim() && (i.tipo !== "material" || t.mc); }).map(function (i) {
        return "- " + String(i.descricao).trim() + " (" + A.numero(i.qtd, 3) + " " + (i.un || "un") + ")"; });
      if (!(t.total > 0)) { A.avisar("O orçamento está sem valor: preencha os itens antes de preparar a nota.", "erro"); return; }
      // município: o do bloco de impostos; senão, o "Cidade/UF" que está no endereço (vem da busca do CNPJ)
      var mun = M.impostos && M.impostos.municipio || "", cid = !mun && String(M.endereco || "").match(/([A-Za-zÀ-ú][A-Za-zÀ-ú' .]+?)\s*\/\s*([A-Z]{2})\b/);
      if (cid) mun = cid[1].trim() + "/" + cid[2];
      // 👥 dados para nota fiscal guardados na ficha do cliente (razão social, CNPJ, endereço completo e município) valem mais que o que está digitado aqui
      var nfc = window.AGE_CLI && window.AGE_CLI.notaFiscalDe ? window.AGE_CLI.notaFiscalDe(P, M.cliente) : null;
      if (nfc && nfc.municipio && !(M.impostos && M.impostos.municipio)) mun = nfc.municipio;
      var iss0 = M.impostos && M.impostos.iss || (mun ? issDe(mun) || 0 : 0);
      window.AGE_NFSE.abrir(P, { cliente: nfc && nfc.razao || M.cliente, documento: nfc && nfc.cnpj || M.documento, endereco: nfc && nfc.enderecoCompleto || M.endereco, municipio: mun, iss: iss0,
        valor: t.total, descricao: "Serviços de " + (CAT_ORC[M.categoria] || "manutenção").toLowerCase() + " conforme orçamento" + (M.numero ? " nº " + String(M.numero).padStart(4, "0") : "") + ":\n" + linhas.join("\n") });
    };
    $("#eo2-imprimir", el).onclick = function () {
      var w = window.open("", "_blank");
      if (!w) { A.avisar("O navegador bloqueou a janela. Permita pop-ups para este site.", "erro"); return; }
      w.document.write('<p style="font-family:sans-serif">Preparando orçamento...</p>');
      salvar().then(function (n) { escreverImpressao(w, n); }).catch(function (e) { w.close(); falhou(e); });
    };
    $("#eo2-zap", el).onclick = function () {
      lerCampos();
      if (A.soDigitos(M.telefone).length < 10) { A.avisar("Informe o WhatsApp do cliente com DDD.", "erro"); return; }
      var b = this; A.ocupado(b, true, "Salvando...");
      salvar().then(function (n) { A.ocupado(b, false); A.abrirZap(A.linkZap(n.telefone, textoOrcamento(n))); })
        .catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    carregarJsPdf().catch(function () { /* tenta de novo ao clicar */ });
    if (acaoPre) setTimeout(function () { var bt = $("#eo2-" + (acaoPre === "compartilhar" ? "compartilhar" : acaoPre === "zap" ? "zap" : acaoPre === "previa" ? "previa" : "pdf"), el); if (bt) bt.click(); }, 500);
    function prepararPdf(b) {
      A.ocupado(b, true, "Gerando PDF...");
      return salvar().then(function (n) {
        return gerarPdf(n).then(function (blob) { A.ocupado(b, false); return { orc: n, blob: blob }; });
      }).catch(function (e) { A.ocupado(b, false); throw e; });
    }
    $("#eo2-previa", el).onclick = function () {
      prepararPdf(this).then(function (r) {
        previaPdf(r.blob, "👁 Prévia — orçamento nº " + String(r.orc.numero).padStart(4, "0"), {
          enviar: function () { compartilharPdf(r.orc, r.blob); }, baixar: function () { baixar(r.blob, nomePdf(r.orc)); } });
      }).catch(falhou);
    };
    $("#eo2-pdf", el).onclick = function () {
      prepararPdf(this).then(function (r) { baixar(r.blob, nomePdf(r.orc)); A.avisar("PDF baixado", "ok"); }).catch(falhou);
    };
    if ($("#eo2-compartilhar", el)) $("#eo2-compartilhar", el).onclick = function () {
      prepararPdf(this).then(function (r) { compartilharPdf(r.orc, r.blob); }).catch(falhou);
    };
    $("#eo2-email-b", el).onclick = function () {
      lerCampos();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(M.email)) { A.avisar("Informe um e-mail válido do cliente.", "erro"); return; }
      prepararPdf(this).then(function (r) {
        baixar(r.blob, nomePdf(r.orc));
        var o = r.orc, E = A.CFG.EMPRESA || {};
        var assunto = "Orçamento nº " + String(o.numero).padStart(4, "0") + " - " + (E.nome || "AGE Elétrica e Pintura");
        var corpo = textoOrcamento(o, true) + "\n\n(O orçamento completo vai em PDF, anexo.)";
        A.janela('<p>O PDF <b>' + esc(nomePdf(o)) + '</b> foi baixado. Clique abaixo para abrir o e-mail já preenchido para <b>' + esc(o.email) +
          "</b> e <b>anexe o PDF</b> (fica na pasta Downloads).</p>" +
          '<div class="acoes"><a class="botao prim" id="ok-email" href="mailto:' + encodeURIComponent(o.email) + "?subject=" + encodeURIComponent(assunto) +
          "&body=" + encodeURIComponent(corpo.replace(/\n/g, "\r\n")) + '">✉ Abrir e-mail</a></div>', { titulo: "Enviar por e-mail" });
      }).catch(falhou);
    };
    $("#eo2-lista-mat", el).onclick = function () { escolherMateriais(); };
    $("#eo2-ler-nota", el).onclick = function () { lerNotaLoja(); };
    $("#eo2-colar", el).onclick = function () { colarTexto(); };

    // 🔍 laudo técnico: escolher modelo, salvar o atual como modelo, apagar modelo
    function listaModelos(sel) {
      var x = $("#eo2-lmod", el); if (!x) return;
      x.innerHTML = '<option value="">📑 Usar um modelo de laudo...</option>' + modelosLaudo().map(function (m) {
        return '<option value="' + esc(m.id) + '">' + esc(m.titulo) + (m.padrao ? " (modelo pronto)" : "") + "</option>";
      }).join("");
      x.value = sel || "";
    }
    if ($("#eo2-lmod", el)) {
      listaModelos();
      $("#eo2-lmod", el).onchange = function () {
        var m = modelosLaudo().filter(function (y) { return y.id === this.value; }, this)[0];
        if (!m) return;
        lerCampos();
        if (temLaudo(M) && !A.confirmar("Trocar o laudo que está escrito pelo modelo “" + m.titulo + "”?")) { this.value = ""; return; }
        $("#eo2-vist", el).value = m.vistoria || ""; $("#eo2-sol", el).value = m.solucao || "";
        lerCampos(); guardarRasc(); A.avisar("📑 Modelo “" + m.titulo + "” colocado. Edite o que precisar para este cliente.", "ok");
      };
      $("#eo2-lsalvar", el).onclick = function () {
        lerCampos();
        if (!temLaudo(M)) { A.avisar("Escreva a vistoria ou a solução antes de salvar como modelo.", "erro"); return; }
        var sug = (M.laudo.solucao || M.laudo.vistoria).replace(/^[•\-–✓✔*\s]+/, "").split(/[\n.]/)[0].slice(0, 60);
        var escolhido = modelosLaudo().filter(function (y) { return y.id === $("#eo2-lmod", el).value; })[0];
        if (escolhido && !escolhido.padrao) sug = escolhido.titulo;   // modelo seu em uso: mantém o nome para atualizar
        var titulo = window.prompt("Nome do modelo de laudo (para achar na lista).\nSe já existir um modelo seu com este nome, ele é atualizado:", sug);
        if (titulo === null) return;
        titulo = String(titulo).trim().slice(0, 120) || sug || "Modelo de laudo";
        var dados = { titulo: titulo, vistoria: M.laudo.vistoria || null, solucao: M.laudo.solucao || null }, b = this;
        var igual = (S.modelosLaudo || []).filter(function (y) { return semAcento(y.titulo).trim() === semAcento(titulo).trim(); })[0];
        if (!igual && modelosLaudo().some(function (y) { return y.padrao && semAcento(y.titulo).trim() === semAcento(titulo).trim(); })) { A.avisar("Já existe um modelo pronto com este nome. Escolha outro nome.", "erro"); return; }
        if (igual && !A.confirmar("Já existe o modelo “" + igual.titulo + "”. Atualizar com o texto que está escrito agora?")) return;
        function local() {
          if (igual) { Object.assign(igual, dados); guardarModelosLocal(); return igual; }
          var n = Object.assign({ id: "local-" + Date.now(), local: true }, dados); S.modelosLaudo.push(n); guardarModelosLocal(); return n;
        }
        var pr = S.semModLaudo || (igual && igual.local) ? Promise.resolve(local())
          : igual ? q(sb.from("modelos_laudo").update(dados).eq("id", igual.id).select().single()).then(function (n) { trocar(S.modelosLaudo, n); return n; })
          : q(sb.from("modelos_laudo").insert(dados).select().single()).then(function (n) { S.modelosLaudo.push(n); return n; })
          .catch(function (e) {
            if (!/modelos_laudo|relation|does not exist|schema cache|not find/i.test(A.msgErro(e) + " " + (e && e.message))) throw e;
            S.semModLaudo = true; A.avisar("Modelo guardado só neste aparelho. Para usar em todos, rode o supabase.sql no Supabase (tabela modelos_laudo).", "erro");
            return local();
          });
        A.ocupado(b, true, "Salvando...");
        pr.then(function (n) { A.ocupado(b, false); listaModelos(n.id); A.avisar("💾 Modelo de laudo “" + n.titulo + "” " + (igual ? "atualizado" : "salvo"), "ok"); })
          .catch(function (e) { A.ocupado(b, false); falhou(e); });
      };
      $("#eo2-lapagar", el).onclick = function () {
        var id = $("#eo2-lmod", el).value, m = modelosLaudo().filter(function (y) { return y.id === id; })[0];
        if (!m) { A.avisar("Escolha na lista o modelo que quer apagar.", "erro"); return; }
        if (m.padrao) { A.avisar("O modelo pronto não pode ser apagado (ele não muda: o que você edita fica só no orçamento).", "erro"); return; }
        if (!A.confirmar("Apagar o modelo de laudo “" + m.titulo + "”? Os orçamentos que já usaram continuam iguais.")) return;
        var pr = m.local ? Promise.resolve() : q(sb.from("modelos_laudo").delete().eq("id", m.id));
        pr.then(function () { tirar(S.modelosLaudo, m.id); guardarModelosLocal(); listaModelos(); A.avisar("Modelo apagado", "ok"); }).catch(falhou);
      };
      // corretor nos campos do laudo
      ["#eo2-vist", "#eo2-sol"].forEach(function (k) {
        $(k, el).addEventListener("blur", function () {
          var r = corrigirTexto(this.value.replace(/\bfoi contatado que\b/gi, function (w) { return w.replace(/contatado/i, function (c) { return c[0] === "C" ? "Constatado" : "constatado"; }); }));
          if (r.texto === this.value) return;
          this.value = r.texto; lerCampos(); guardarRasc();
          if (r.feitas.length) A.avisar("✍ Corrigido: " + r.feitas.join(", "), "ok");
        });
      });
    }

    // 📝 texto colado ou compartilhado: lista de materiais, escopo dos serviços e laudo vão cada um para o seu campo
    function colarTexto(pre) {
      lerCampos();
      if (!window.AGE_LERTXT) { A.avisar("O leitor de texto não carregou. Recarregue a página.", "erro"); return; }
      var jt = A.janela('<p class="peq mudo" style="margin-top:0">Cole a <b>lista de materiais</b>, o <b>escopo dos serviços</b> e a <b>vistoria / solução</b> (do WhatsApp, do e-mail ou de um documento). ' +
        "O app separa: materiais e serviços viram itens com quantidade e unidade" + (soMateriais(M) ? "" : ", a vistoria e a solução vão para o laudo técnico") + " e o título vai para as observações. Você confere antes de colocar.</p>" +
        '<textarea id="ct-txt" rows="8" placeholder="Ex.:\n- 24 metros de eletroduto PVC 3/4&quot;;\n- 01 Disjuntor DIN 32 A;\nESCOPO DOS SERVIÇOS\n- Instalação do quadro"></textarea>' +
        '<div class="acoes" style="margin-top:4px"><button class="prim" id="ct-ler">🔎 Separar nos campos</button></div><div id="ct-prev"></div>',
        { titulo: "📝 Colar texto no orçamento", larga: true });
      var R = null;
      function separar() {
        R = window.AGE_LERTXT.ler($("#ct-txt", jt.el).value);
        var itens = R.itens, temL = !soMateriais(M) && (R.laudo.vistoria || R.laudo.solucao);
        if (!itens.length && !temL && !R.titulo) { $("#ct-prev", jt.el).innerHTML = '<div class="aviso erro" style="margin-top:8px">Não achei itens nem laudo neste texto. Uma linha por material, com a quantidade no começo (ex.: 10 Tomada 20 A).</div>'; return; }
        itens.forEach(function (x) {
          x.ok = !x.repetido && (!soMateriais(M) || x.tipo === "material");
          if (soMateriais(M)) x.tipo = x.tipo === "material" ? "material" : "servico";
          // preço da 💲 tabela, se o item já estiver lá
          var pc = window.AGE_PRECOS && !x.valor ? window.AGE_PRECOS.acharServico(S, M.categoria, x.descricao) : null;
          if (pc && pc.valor !== null && pc.valor !== undefined) x.valor = Number(pc.valor);
        });
        var nS = itens.filter(function (x) { return x.tipo !== "material"; }).length, nM = itens.length - nS, sq = itens.filter(function (x) { return x.semQtd; }).length;
        $("#ct-prev", jt.el).innerHTML = '<div class="cartao" style="margin-top:8px">' +
          (itens.length ? "<b>" + nM + " material(is)" + (nS ? " e " + nS + " serviço(s)" : "") + "</b>" +
            (sq ? ' <span class="selo atencao">' + sq + " sem quantidade no texto: confira</span>" : "") +
            (soMateriais(M) && nS ? '<p class="peq mudo" style="margin:4px 0 0">Os serviços vêm desmarcados: este é um orçamento só de materiais.</p>' : "") +
            '<div class="tabela-caixa" style="margin-top:6px"><table><thead><tr><th></th><th>Tipo</th><th>Descrição</th><th class="num">Qtd</th><th>Un</th><th class="num">Valor un.</th></tr></thead><tbody>' +
            itens.map(function (x, n) {
              return '<tr data-ct="' + n + '"><td><input type="checkbox" class="ct-ok" aria-label="Usar"></td><td><select class="ct-tipo" aria-label="Tipo" style="min-width:130px">' +
                Object.keys(TIPOS_ITEM).filter(function (k) { return k !== "ambos" && (!soMateriais(M) || k === "material"); }).map(function (k) { return '<option value="' + k + '">' + TIPOS_ITEM[k] + "</option>"; }).join("") +
                '</select></td><td><input class="ct-desc" maxlength="300" style="min-width:200px">' + (x.repetido ? ' <span class="selo">repetido</span>' : "") + "</td>" +
                '<td><input class="ct-qtd" inputmode="decimal" style="width:70px' + (x.semQtd ? ";border-color:var(--atencao)" : "") + '"' + (x.semQtd ? ' title="Sem quantidade no texto: confira"' : "") + "></td>" +
                '<td><select class="ct-un" aria-label="Unidade">' + UNIDADES.concat(UNIDADES.indexOf(x.un) < 0 ? [x.un] : []).map(function (u) { return "<option>" + esc(u) + "</option>"; }).join("") + "</select></td>" +
                '<td><input class="ct-val" inputmode="decimal" placeholder="0,00" style="width:90px"></td></tr>';
            }).join("") + "</tbody></table></div>" : "") +
          (temL ? '<label class="marca-linha" style="font-weight:400"><input type="checkbox" id="ct-laudo" checked> Colocar no 🔍 laudo técnico a ' + [R.laudo.vistoria ? "vistoria" : "", R.laudo.solucao ? "solução" : ""].filter(Boolean).join(" e ") + " do texto</label>" : "") +
          (R.titulo ? '<label class="marca-linha" style="font-weight:400"><input type="checkbox" id="ct-tit" checked> Colocar nas observações: <i>' + esc(R.titulo) + "</i></label>" : "") +
          '<div class="acoes"><button class="prim" id="ct-ok">Colocar no orçamento</button></div></div>';
        $$("#ct-prev tr[data-ct]", jt.el).forEach(function (tr) {
          var x = itens[Number(tr.dataset.ct)];
          $(".ct-ok", tr).checked = x.ok; $(".ct-tipo", tr).value = x.tipo === "material" ? "material" : "servico"; $(".ct-desc", tr).value = x.descricao;
          $(".ct-qtd", tr).value = A.numero(x.qtd, 3); $(".ct-un", tr).value = x.un; $(".ct-val", tr).value = x.valor ? reais2(x.valor) : "";
          tr.oninput = tr.onchange = function () {
            x.ok = $(".ct-ok", tr).checked; x.tipo = $(".ct-tipo", tr).value; x.descricao = $(".ct-desc", tr).value.trim();
            x.qtd = A.lerNumero($(".ct-qtd", tr).value); x.un = $(".ct-un", tr).value; x.valor = A.lerNumero($(".ct-val", tr).value);
          };
        });
        $("#ct-ok", jt.el).onclick = aplicar;
      }
      function aplicar() {
        var usar = R.itens.filter(function (x) { return x.ok && x.descricao; }), feito = [];
        if (usar.length) {
          M.itens = M.itens.filter(function (i) { return String(i.descricao || "").trim() || Number(i.valor); });
          usar.forEach(function (x) {
            var d = corrigirTexto(x.descricao).texto;
            M.itens.push({ tipo: soMateriais(M) ? "material" : x.tipo, descricao: d, qtd: Number(x.qtd) || 1, un: x.un || "un", valor: Math.round((Number(x.valor) || 0) * 100) / 100 });
          });
          feito.push(usar.length + " item(ns)");
        }
        if ($("#ct-laudo", jt.el) && $("#ct-laudo", jt.el).checked) {
          ["vistoria", "solucao"].forEach(function (k) {
            var novo = corrigirTexto(String(R.laudo[k] || "").replace(/\bfoi contatado que\b/gi, "foi constatado que")).texto;
            if (novo) M.laudo[k] = M.laudo[k] ? M.laudo[k] + "\n" + novo : novo;
          });
          var cx = $("#eo2-laudo-cx", el); if (cx) cx.open = true;
          feito.push("laudo técnico");
        }
        if ($("#ct-tit", jt.el) && $("#ct-tit", jt.el).checked && R.titulo) {
          // título em MAIÚSCULAS vira frase normal, sem perder siglas e medidas (CV, LED, PVC, IP65, 220 V)
          var tit = R.titulo.split(/\s+/).map(function (w, k) {
            if (/\d/.test(w) || /^(CV|LED|PVC|DIN|QL|QGBT|QDC|DR|DPS|NBR|ABNT|CFTV|SPDA|IP\d*)$/.test(w.replace(/[^A-Z0-9]/g, ""))) return w;
            var lw = w.toLocaleLowerCase("pt-BR"); return k ? lw : lw.charAt(0).toLocaleUpperCase("pt-BR") + lw.slice(1);
          }).join(" ");
          M.observacoes = M.observacoes ? tit + "\n" + M.observacoes : tit;
          feito.push("observações");
        }
        if (!feito.length) { A.avisar("Marque pelo menos um item.", "erro"); return; }
        jt.fechar(); preencher(); desenharItens(); guardarRasc(); if (usar.length > 1) organizarItens();
        A.avisar("📝 Colocado no orçamento: " + feito.join(", ") + ". Confira os valores.", "ok");
      }
      $("#ct-ler", jt.el).onclick = separar;
      $("#ct-txt", jt.el).addEventListener("paste", function () { setTimeout(separar, 0); });
      if (pre) { $("#ct-txt", jt.el).value = pre; separar(); }
      else if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) {
        if (t && !$("#ct-txt", jt.el).value && window.AGE_LERTXT.ler(t).itens.length) { $("#ct-txt", jt.el).value = t; separar(); }
      }).catch(function () { /* sem permissão: você cola com Ctrl+V */ });
    }
    // 📷 materiais da nota fiscal ou do orçamento da loja (foto, PDF, XML, lista colada ou nota já lançada em 🧾 Compras):
    // entram no orçamento com a quantidade e o preço (com acréscimo, se quiser) e o preço da loja fica na 💲 tabela para as outras áreas
    function lerNotaLoja(pre) {
      lerCampos();
      var CP = window.AGE_COMPRAS;
      if (!CP) { A.avisar("O leitor de notas não carregou. Recarregue a página.", "erro"); return; }
      var notas = (S.compras || []).filter(function (c) { return c.tipo !== "despesa" && (c.itens || []).length; })
        .sort(function (a, b) { return String(b.comprado_em).localeCompare(String(a.comprado_em)); });
      var jn = A.janela(
        '<p class="peq mudo" style="margin-top:0">Leia a <b>nota fiscal</b> ou o <b>orçamento da loja</b> (foto, PDF ou o XML do e-mail), cole a lista ou use uma nota já lançada em 🧾 Compras. ' +
        "Os materiais entram com a quantidade e o preço de cada item.</p>" +
        '<div class="acoes" style="margin-top:0"><button class="prim" id="ln-foto">📷 Foto, PDF ou XML</button><button id="ln-colar">📋 Colar lista</button></div>' +
        '<input type="file" id="ln-arq" accept="image/*,application/pdf,.pdf,.xml,text/xml,application/xml" class="oculto">' +
        '<div id="ln-cx-colar" class="oculto"><textarea id="ln-txt" rows="5" placeholder="Uma linha por material: 10 | Cabo flexível 2,5 mm | 3,20"></textarea>' +
        '<div class="acoes" style="margin-top:4px"><button class="peq" id="ln-ler-txt">Ler a lista</button></div></div>' +
        (notas.length ? '<details style="margin-top:8px"' + (pre ? "" : " open") + '><summary><b>🧾 Notas já lançadas em Compras (' + notas.length + ")</b></summary>" +
          '<input id="ln-busca" type="search" placeholder="🔍 Buscar loja ou material" style="margin-top:6px"><div id="ln-notas" style="max-height:30vh;overflow:auto;margin-top:6px"></div></details>' : "") +
        '<div id="ln-status" class="peq" style="margin-top:8px"></div><div id="ln-prev"></div>',
        { titulo: "📷 Ler nota ou orçamento da loja", larga: true });
      var lidos = [], info = {}, arquivo = null;   // arquivo lido (orçamento da loja): fica guardado em 🏪 Orçamentos de materiais
      function status(t, tipo) { $("#ln-status", jn.el).innerHTML = t ? '<span style="color:var(--' + (tipo || "texto") + ')">' + esc(t) + "</span>" : ""; }
      var UN_NOTA = { und: "un", unid: "un", u: "un", pc: "pç", pca: "pç", peca: "pç", "peça": "pç", mt: "m", mts: "m", metro: "m", m2: "m²", rl: "rolo", rolos: "rolo", gl: "galão", galao: "galão", br: "barra", brs: "barra" };
      function mostrar(itens, inf) {
        info = inf || {};
        lidos = (itens || []).map(function (x) {
          var qtd = Number(x.qtd) || 1, unit = Number(x.unit) || (Number(x.valor) > 0 ? Math.round(x.valor / qtd * 100) / 100 : 0), un = String(x.un || "un").toLowerCase().replace(/\.$/, "");
          return { ok: true, descricao: String(x.item || x.descricao || "").replace(/\s+/g, " ").trim(), qtd: qtd, un: UN_NOTA[un] || un || "un", unit: unit };
        }).filter(function (x) { return x.descricao; });
        if (!lidos.length) { $("#ln-prev", jn.el).innerHTML = ""; status("Não achei materiais. Tente uma foto mais reta e de perto, o PDF ou o XML da nota, ou cole a lista.", "critico"); return; }
        status("");
        var cat = M.categoria === "eletrica" || M.categoria === "pintura" ? M.categoria : info.area === "eletrica" || info.area === "pintura" ? info.area : CP.areaPelosItens(lidos.map(function (x) { return { item: x.descricao }; })) || "eletrica";
        $("#ln-prev", jn.el).innerHTML = '<div class="cartao" style="margin-top:8px"><b>' + lidos.length + " material(is)" + (info.loja ? " · " + esc(info.loja) : "") + (info.data ? " · " + esc(A.dataSimples(info.data)) : "") + "</b>" +
          '<p class="peq mudo" style="margin:2px 0 6px">Confira o nome, a quantidade e o preço (a leitura de foto pode errar) e desmarque o que não vai.</p>' +
          '<div class="tabela-caixa"><table><thead><tr><th></th><th>Material</th><th class="num">Qtd</th><th>Un</th><th class="num">Preço da loja (un.)</th><th class="num">Último preço guardado</th></tr></thead><tbody>' +
          lidos.map(function (x, n) {
            var rh = window.AGE_PRECOS && window.AGE_PRECOS.resumoHist(S, x.descricao), u = rh && rh.ultimo, dif = u && x.unit ? Math.round((x.unit - u.valor) / u.valor * 100) : 0;
            return '<tr data-ln="' + n + '"><td><input type="checkbox" class="ln-ok" checked aria-label="Usar"></td><td><input class="ln-desc" maxlength="300" style="min-width:180px"></td>' +
              '<td><input class="ln-qtd" inputmode="decimal" style="width:70px"></td><td>' + esc(x.un) + '</td><td><input class="ln-unit" inputmode="decimal" style="width:100px" placeholder="0,00"></td>' +
              '<td class="num peq">' + (u ? esc(window.AGE_PRECOS.textoPreco(u)) + (dif ? ' <span class="selo ' + (dif > 0 ? "critico" : "bom") + '">' + (dif > 0 ? "+" : "") + dif + "%</span>" : "") +
                (rh.n > 1 && rh.menor.valor < u.valor ? '<div class="mudo">menor: ' + esc(window.AGE_PRECOS.textoPreco(rh.menor)) + "</div>" : "") : '<span class="mudo">novo</span>') + "</td></tr>";
          }).join("") + "</tbody></table></div>" +
          '<div class="duas"><div><label for="ln-margem">Acréscimo sobre o preço da loja (%)</label><input id="ln-margem" inputmode="decimal" placeholder="0"></div>' +
          '<div><label for="ln-cat">Guardar os preços na 💲 tabela de</label><select id="ln-cat"' + (S.semPrecos ? " disabled" : "") + '><option value="eletrica">⚡ Elétrica</option><option value="pintura">🖌️ Pintura</option><option value="">Não guardar</option></select></div></div>' +
          '<p class="peq mudo" style="margin:4px 0 0">No acervo da 💲 tabela fica o <b>preço da loja</b> (sem o acréscimo): material novo entra, o que já tem fica com o preço mais novo e todo preço vai para o 📈 histórico (loja e data). O orçamento salva sozinho.</p>' +
          '<div class="acoes"><button class="prim" id="ln-ok">Adicionar ao orçamento</button></div></div>';
        $("#ln-cat", jn.el).value = S.semPrecos ? "" : cat;
        $$("#ln-prev tr[data-ln]", jn.el).forEach(function (tr) {
          var x = lidos[Number(tr.dataset.ln)];
          $(".ln-desc", tr).value = x.descricao; $(".ln-qtd", tr).value = A.numero(x.qtd, 3); $(".ln-unit", tr).value = x.unit ? reais2(x.unit) : "";
          tr.oninput = tr.onchange = function () {
            x.ok = $(".ln-ok", tr).checked; x.descricao = $(".ln-desc", tr).value.trim(); x.qtd = A.lerNumero($(".ln-qtd", tr).value); x.unit = A.lerNumero($(".ln-unit", tr).value);
          };
        });
        $("#ln-ok", jn.el).onclick = function () {
          var usar = lidos.filter(function (x) { return x.ok && x.descricao; });
          if (!usar.length) { A.avisar("Marque pelo menos um material.", "erro"); return; }
          var mg = Math.max(0, A.lerNumero($("#ln-margem", jn.el).value) || 0), cat2 = $("#ln-cat", jn.el).value;
          M.itens = M.itens.filter(function (i) { return String(i.descricao || "").trim() || Number(i.valor); });
          usar.forEach(function (x) { M.itens.push({ tipo: "material", descricao: x.descricao, qtd: Number(x.qtd) || 1, un: x.un, valor: Math.round((Number(x.unit) || 0) * (1 + mg / 100) * 100) / 100 }); });
          if (!M.categoria && cat2) { M.categoria = cat2; $("#eo2-cat", el).value = cat2; }
          jn.fechar(); desenharItens(); guardarRasc(); if (usar.length > 1) organizarItens();
          A.avisar(usar.length + " material(is) adicionado(s) ao orçamento" + (mg ? " com " + A.numero(mg) + "% de acréscimo" : "") + ".", "ok");
          // lido de um arquivo: o orçamento da loja (com os itens marcados) fica guardado separado e o acervo é atualizado
          if (arquivo && window.AGE_ORCLOJA && (cat2 === "eletrica" || cat2 === "pintura")) guardarOrcLoja(usar, cat2);
          else guardarPrecosLoja(usar, cat2, info);
        };
      }
      $("#ln-foto", jn.el).onclick = function () { $("#ln-arq", jn.el).value = ""; $("#ln-arq", jn.el).click(); };
      $("#ln-arq", jn.el).onchange = function () {
        var f = this.files[0]; if (!f) return;
        arquivo = null;
        $("#ln-prev", jn.el).innerHTML = "";
        status("🔎 Lendo " + f.name + "... (foto pode levar até 1 minuto)");
        CP.lerUmaNota(f, function (t) { status(t); }).then(function (r) {
          var d = (r && r.dados) || {}, PR = window.AGE_PRECOS;
          return (PR ? PR.nomeLoja(S, d) : Promise.resolve(d.fornecedor)).then(function (loja) {
            arquivo = f;
            mostrar(d.itens, { loja: loja, cnpj: d.cnpj, data: d.data, numero: PR ? PR.numeroOrc(r.bruto) || d.numero : d.numero, total: d.valor,
              validade: window.AGE_ORCLOJA ? window.AGE_ORCLOJA.validadeDoTexto(r.bruto) : null, chave: d.chave || null, origem: r.bruto && /<infNFe/i.test(r.bruto) ? "nota" : "orcamento_loja" });
          });
        }).catch(function (e) { status("Não consegui ler o arquivo: " + A.msgErro(e), "critico"); });
      };
      $("#ln-colar", jn.el).onclick = function () { $("#ln-cx-colar", jn.el).classList.remove("oculto"); $("#ln-txt", jn.el).focus(); };
      $("#ln-ler-txt", jn.el).onclick = function () {
        var tx = $("#ln-txt", jn.el).value, L = CP.lerLista(tx).itens;
        // lista sem preço ("24 metros de eletroduto", "- 01 Disjuntor;"): o leitor de texto entende melhor
        if (window.AGE_LERTXT && !L.some(function (x) { return Number(x.unit) > 0 || Number(x.valor) > 0; })) {
          L = window.AGE_LERTXT.ler(tx).itens.filter(function (x) { return x.tipo === "material"; }).map(function (x) { return { item: x.descricao, qtd: x.qtd, un: x.un, unit: x.valor || 0 }; });
        }
        mostrar(L, {});
      };
      function desenharNotas() {
        var b = semAcento($("#ln-busca", jn.el).value).trim();
        var ls = notas.filter(function (c) { return !b || b.split(/\s+/).every(function (p2) { return semAcento((c.fornecedor || "") + " " + (c.itens || []).map(function (y) { return y.item; }).join(" ")).indexOf(p2) >= 0; }); }).slice(0, 60);
        $("#ln-notas", jn.el).innerHTML = ls.map(function (c) {
          return '<button class="peq" data-lnota="' + c.id + '" style="display:block;width:100%;text-align:left;margin:0 0 4px">' + esc(A.dataSimples(c.comprado_em)) + " · <b>" + esc(c.fornecedor || "Loja não informada") + "</b> · " +
            c.itens.length + " material(is) · " + A.dinheiro(Number(c.valor) || 0) + "</button>";
        }).join("") || '<div class="vazio">Nada com essa busca.</div>';
        $$("[data-lnota]", jn.el).forEach(function (bt) { bt.onclick = function () { usarNota(porId(S.compras, bt.dataset.lnota)); }; });
      }
      function guardarOrcLoja(usar, cat2) {
        var OL = window.AGE_ORCLOJA, o = Object.assign({}, info, { area: cat2, data: String(info.data || A.isoLocal(new Date())).slice(0, 10) });
        OL.guardar(P, o, usar.map(function (x) { return { descricao: x.descricao, qtd: Number(x.qtd) || 1, un: x.un, unit: Number(x.unit) || 0, valor: Math.round((Number(x.qtd) || 1) * (Number(x.unit) || 0) * 100) / 100 }; }), arquivo)
          .then(function (r) {
            listaPrecos();
            // repetido: os itens entram no orçamento do cliente, mas o orçamento da loja não é guardado de novo (nem mexe no acervo)
            if (r.repetido) { A.avisar("⛔ Orçamento da loja repetido: já estava em 🏪 Orçamentos de materiais (lançado em " + A.dataSimples(String(r.repetido.criado_em || r.repetido.data).slice(0, 10)) + "). Não foi guardado de novo.", "ok"); return; }
            A.avisar("💲 Acervo: " + (r.novos || r.atualizados ? r.novos + " material(is) novo(s), " + r.atualizados + " com preço atualizado" : "os materiais já estavam com este preço") +
              (r.reg ? " · orçamento da loja guardado em 🏪 Orçamentos de materiais" : "") + ".", "ok");
          }).catch(function (e) { A.avisar("Os materiais entraram no orçamento, mas o acervo não salvou: " + A.msgErro(e), "erro"); });
      }
      function usarNota(c) { if (c) mostrar(c.itens, { loja: c.fornecedor, cnpj: c.cnpj || null, data: c.comprado_em, area: c.area, origem: "nota" }); }
      if (notas.length) { $("#ln-busca", jn.el).oninput = desenharNotas; desenharNotas(); }
      if (pre) usarNota(pre);
    }
    // preço da loja na 💲 tabela: material novo entra; o que estava sem preço (ou veio de outra nota) fica com o preço desta nota
    function guardarPrecosLoja(lista, cat, info) {
      if (!window.AGE_PRECOS) return;
      window.AGE_PRECOS.guardarDaLoja(P, lista, cat, info).then(function (r) {
        if (!r.linhas.length) return;
        listaPrecos();
        A.avisar("💲 Acervo: " + (r.novos || r.atualizados ? r.novos + " material(is) novo(s), " + r.atualizados + " com preço atualizado" : "os materiais já estavam com este preço") + (r.semHist ? " (📈 histórico: rode o supabase.sql)" : "; preços no 📈 histórico") + ".", "ok");
      }).catch(function (e) { A.avisar("Os materiais entraram no orçamento, mas a 💲 tabela não salvou: " + A.msgErro(e), "erro"); });
    }
    // escolher vários materiais da 💲 tabela de uma vez (com busca e grupos)
    function escolherMateriais() {
      lerCampos();
      var cat = M.categoria === "eletrica" || M.categoria === "pintura" ? M.categoria : "";
      var todos = sugestoesOrc().filter(function (x) { return x.ativo !== false && ehMaterialPreco(x) && (!cat || x.categoria === cat); })
        .sort(function (a, b) { return String(a.grupo).localeCompare(String(b.grupo), "pt") || String(a.descricao).localeCompare(String(b.descricao), "pt"); });
      if (!todos.length) { A.avisar("Nenhum material na 💲 tabela" + (cat ? " de " + CAT_ORC[cat].toLowerCase() : "") + ". Em 💲 Preços, toque em 📥 Carregar lista de materiais.", "erro"); return; }
      var marc = {};
      var jl = A.janela('<input id="em-busca" type="search" placeholder="🔍 Buscar material (ex.: cabo 2,5, disjuntor, tinta)">' +
        '<div id="em-lista" style="max-height:55vh;overflow:auto;margin-top:8px"></div><div class="acoes"><button class="prim" id="em-ok">Adicionar selecionados</button></div>',
        { titulo: "📋 Escolher materiais" + (cat ? " · " + CAT_ORC[cat] : ""), larga: true });
      function desenha() {
        var b = semAcento($("#em-busca", jl.el).value).trim(), g = null, h = "";
        todos.filter(function (x) { return !b || b.split(/\s+/).every(function (p) { return semAcento(x.descricao + " " + x.grupo).indexOf(p) >= 0; }); }).slice(0, 400).forEach(function (x) {
          if (x.grupo !== g) { g = x.grupo; h += '<h3 style="margin:10px 0 4px">' + esc(String(g).replace(/^Materiais – /, "")) + "</h3>"; }
          h += '<label class="marca-linha" style="font-weight:400"><input type="checkbox" data-em="' + x.id + '"' + (marc[x.id] ? " checked" : "") + "> " + esc(x.descricao) +
            ' <span class="peq mudo">· ' + esc(x.un || "un") + (x.valor !== null && x.valor !== undefined ? " · " + A.dinheiro(Number(x.valor)) : " · a definir") + "</span></label>";
        });
        $("#em-lista", jl.el).innerHTML = h || '<div class="vazio">Nada com essa busca.</div>';
        $$("[data-em]", jl.el).forEach(function (cb) { cb.onchange = function () { if (cb.checked) marc[cb.dataset.em] = 1; else delete marc[cb.dataset.em]; $("#em-ok", jl.el).textContent = "Adicionar selecionados (" + Object.keys(marc).length + ")"; }; });
      }
      $("#em-busca", jl.el).oninput = desenha; desenha();
      $("#em-ok", jl.el).onclick = function () {
        var ids = Object.keys(marc); if (!ids.length) { A.avisar("Marque pelo menos um material.", "erro"); return; }
        // tira a linha vazia do começo, se houver
        M.itens = M.itens.filter(function (i) { return String(i.descricao || "").trim() || Number(i.valor); });
        var sug = sugestoesOrc();
        ids.forEach(function (id) { var x = porId(sug, id); if (x) M.itens.push({ tipo: "material", descricao: x.descricao, qtd: 1, un: x.un || "un", valor: x.valor === null || x.valor === undefined ? 0 : Number(x.valor) }); });
        jl.fechar(); desenharItens(); guardarRasc(); if (ids.length > 1) organizarItens(); A.avisar(ids.length + " material(is) adicionado(s). Ajuste as quantidades.", "ok");
      };
    }
    if ($("#eo2-gmat", el)) $("#eo2-gmat", el).onclick = function () {
      var b = this; A.ocupado(b, true, "Gerando...");
      salvar().then(function (n) { A.ocupado(b, false); j.fechar(); materiaisDoOrcamento(n); }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    if ($("#eo2-dup", el)) $("#eo2-dup", el).onclick = function () {
      // salva o que está na tela antes de copiar
      var b = this; A.ocupado(b, true, "Copiando...");
      salvar().then(function (n) { A.ocupado(b, false); j.fechar(); usarComoModelo(n); }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    if ($("#eo2-apagar", el)) $("#eo2-apagar", el).onclick = function () {
      if (!A.confirmar("Apagar este orçamento?")) return;
      q(sb.from("orcamentos").delete().eq("id", M.id)).then(function () { tirar(S.orc, M.id); apagado = true; apagarRasc(); j.fechar(); A.avisar("Apagado", "ok"); rota(); }).catch(falhou);
    };
  }

  function gruposCliente(o) {
    var mc = matCliente(o), vi = valoresCliente(o), soLista = modoVis(o) === "t_lista", semMat = /^t_(servicos|sep)$/.test(modoVis(o) || "");   // t_lista: só a lista de materiais, sem valores, e o total; t_servicos: sem lista de materiais (entram só no total)
    return [
      { titulo: "Materiais", itens: semMat ? [] : o.itens.filter(function (i) { return i.tipo === "material" || (soLista && i.tipo === "ambos"); }), comValor: soMateriais(o) ? vi : modoVis(o) ? modoVis(o) === "t_mat" : mc },
      { titulo: "Mão de obra / serviços", itens: soLista ? [] : o.itens.filter(function (i) { return i.tipo !== "material"; }), comValor: vi }
    ].filter(function (g) { return g.itens.length; });
  }
  function textoOrcamento(o, semNegrito) {
    var E = A.CFG.EMPRESA || {};
    var t = "Olá, " + o.cliente.split(" ")[0] + "! Segue o " + (soMateriais(o) ? "orçamento de materiais" : "orçamento") + " solicitado.\n\n*" + (E.nome || "AGE Elétrica e Pintura") + "*\n" + nomeOrc(o) + " nº " +
      String(o.numero).padStart(4, "0") + " — " + A.data(o.criado_em) + "\n\nCliente: " + o.cliente + "\n" + (o.documento ? rotuloDoc(o.documento) + ": " + fmtDoc(o.documento) + "\n" : "");
    if (o.endereco) t += "Local: " + o.endereco + "\n";
    t += "\n";
    if (temEscopo(o)) t += "*📋 Apresentação e escopo técnico*\n" + linhasLaudo(o.laudo.escopo).map(function (x) { return (x.topico ? "• " : "") + x.texto; }).join("\n") + "\n\n";
    if (temLaudo(o)) {
      t += "*🔍 Laudo técnico*\n";
      LAUDO_PARTES.forEach(function (pt) {
        var ls = linhasLaudo(o.laudo[pt[0]]); if (!ls.length) return;
        t += "*" + pt[1] + ":*\n" + ls.map(function (x) { return (x.topico ? "• " : "") + x.texto; }).join("\n") + "\n\n";
      });
    }
    var tc = calcOrc(o);
    gruposCliente(o).forEach(function (g) {
      t += "*" + g.titulo + "*\n";
      g.itens.forEach(function (i) {
        var u = unCliente(i, o);
        t += "• " + i.descricao + " — " + A.numero(i.qtd, 3) + " " + i.un + (g.comValor ? " × " + A.dinheiro(u) + " = " + A.dinheiro(i.qtd * u) : "") + "\n";
      });
      t += "\n";
    });
    // lista de materiais sem valores: sem os totais
    if (!semValores(o)) {
      linhasSub(o, tc).forEach(function (l) { t += l[0] + ": " + A.dinheiro(l[1]) + "\n"; });
      if (Number(o.desconto)) t += "Desconto: − " + A.dinheiro(o.desconto) + "\n";
      t += "*Total: " + A.dinheiro(tc.total) + "*\n";
    }
    if (o.pagamento) t += "Pagamento: " + o.pagamento + "\n";
    if (o.prazo) t += "Prazo: " + o.prazo + "\n";
    t += "Validade: " + o.validade_dias + " dias";
    if (o.observacoes) t += "\n\n" + o.observacoes;
    if (E.fraseOrcamento) t += "\n\n" + E.fraseOrcamento + (E.telefone ? "\n📲 " + E.telefone : "");
    else if (E.telefone) t += "\n\nDúvidas: " + E.telefone;
    return semNegrito ? t.replace(/\*/g, "") : t;
  }

  // ---------- PDF do orçamento ----------
  var jsPdfPronto = null;
  function carregarJsPdf() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (!jsPdfPronto) {
      jsPdfPronto = new Promise(function (ok, falha) {
        var sc = document.createElement("script");
        sc.src = "https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js";
        sc.onload = function () { if (window.jspdf && window.jspdf.jsPDF) ok(window.jspdf.jsPDF); else { jsPdfPronto = null; falha(new Error("Falha ao carregar o gerador de PDF.")); } };
        sc.onerror = function () { jsPdfPronto = null; sc.remove(); falha(new Error("Sem internet para gerar o PDF. Tente de novo.")); };
        document.head.appendChild(sc);
      });
    }
    return jsPdfPronto;
  }
  function nomePdf(o) {
    var c = String(o.cliente || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return "Orcamento-" + String(o.numero).padStart(4, "0") + (c ? "-" + c : "") + ".pdf";
  }
  function baixar(blob, nome) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  function podeCompartilharArquivo() {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.pdf", { type: "application/pdf" })] })); } catch (e) { return false; }
  }
  // mensagem que acompanha o PDF (o orçamento completo vai anexo)
  function msgPdf(o) {
    var E = A.CFG.EMPRESA || {}, num = String(o.numero).padStart(4, "0");
    return "Olá, " + String(o.cliente || "").split(" ")[0] + "! Segue em anexo o orçamento nº " + num + " (PDF), com validade de " + (o.validade_dias || 15) + " dias." +
      "\nQualquer dúvida, é só chamar." + (E.nome ? "\n" + E.nome : "") + (E.telefone ? " · " + E.telefone : "");
  }
  // 👁 prévia do PDF antes de enviar: desenha cada página na tela (pdf.js; funciona no celular) ou, sem ele, mostra o PDF direto
  function previaPdf(blob, titulo, ac) {
    ac = ac || {};
    var j = A.janela('<div id="pv-corpo" style="background:#8a8f98;padding:8px;border-radius:8px;max-height:68vh;overflow:auto;text-align:center"><p style="color:#fff">Preparando a prévia…</p></div>' +
      '<p class="peq mudo" style="margin:6px 0">Confira os dados, os valores e o texto. Se algo estiver errado, feche, corrija e veja de novo. <b>Nada foi enviado.</b></p>' +
      '<div class="acoes">' + (ac.enviar ? '<button class="prim" id="pv-env">' + (ac.rotuloEnviar || "📤 Enviar ao cliente") + "</button>" : "") + (ac.imprimir ? '<button id="pv-imp">🖨 Imprimir</button>' : "") + (ac.baixar ? '<button id="pv-bx">📄 Baixar PDF</button>' : "") + '<button id="pv-fecha">✖ Fechar</button></div>', { titulo: titulo || "👁 Prévia do PDF", larga: true });
    var corpo = j.el.querySelector("#pv-corpo");
    if (j.el.querySelector("#pv-env")) j.el.querySelector("#pv-env").onclick = function () { j.fechar(); ac.enviar(); };
    if (j.el.querySelector("#pv-bx")) j.el.querySelector("#pv-bx").onclick = ac.baixar;
    if (j.el.querySelector("#pv-imp")) j.el.querySelector("#pv-imp").onclick = ac.imprimir;
    j.el.querySelector("#pv-fecha").onclick = j.fechar;
    function embutido() {
      var url = URL.createObjectURL(blob);
      corpo.innerHTML = '<iframe src="' + url + '" style="width:100%;height:66vh;border:0;background:#fff" title="Prévia do PDF"></iframe>';
    }
    if (!window.AGE_PAG || !window.AGE_PAG.carregarPdfjs) { embutido(); return; }
    window.AGE_PAG.carregarPdfjs().then(function () { return blob.arrayBuffer(); })
      .then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; })
      .then(function (doc) {
        corpo.innerHTML = "";
        var ant = Promise.resolve();
        for (var n = 1; n <= doc.numPages; n++) (function (n) {
          ant = ant.then(function () { return doc.getPage(n); }).then(function (pg) {
            var larg = Math.max(300, Math.min(corpo.clientWidth - 16 || 700, 900)), v0 = pg.getViewport({ scale: 1 }), esc2 = larg / v0.width * (window.devicePixelRatio > 1 ? 1.5 : 1.2);
            var vp = pg.getViewport({ scale: esc2 }), cv = document.createElement("canvas");
            cv.width = vp.width; cv.height = vp.height; cv.style.cssText = "width:" + larg + "px;max-width:100%;height:auto;margin:0 auto 8px;display:block;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4)";
            corpo.appendChild(cv);
            return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
          });
        })(n);
        return ant;
      }).catch(function () { embutido(); });
  }
  function compartilharPdf(o, blob) {
    var arq = new File([blob], nomePdf(o), { type: "application/pdf" }), texto = msgPdf(o);
    var dados = { files: [arq], title: "Orçamento nº " + String(o.numero).padStart(4, "0"), text: texto };
    // sem compartilhar arquivo (computador): baixa o PDF e abre a conversa do cliente já com a mensagem; é só anexar o arquivo baixado
    function manual() {
      baixar(blob, arq.name);
      var tel = A.soDigitos(o.telefone), link = tel.length >= 10 ? A.linkZap(tel, texto) : "https://wa.me/?text=" + encodeURIComponent(texto);
      var j = A.janela('<p>O PDF <b>' + esc(arq.name) + '</b> foi baixado (pasta Downloads).</p><ol class="peq"><li>Toque em <b>Abrir a conversa</b>' + (tel.length >= 10 ? " do cliente" : " e escolha o contato") +
        '.</li><li>No WhatsApp, clique no <b>clipe 📎 → Documento</b> e escolha o PDF.</li><li>Envie.</li></ol>' +
        '<div class="acoes"><a class="botao zap" id="ok-zap" target="_blank" rel="noopener" href="' + esc(link) + '">📲 Abrir a conversa</a><button id="ok-baixar2">📄 Baixar de novo</button></div>', { titulo: "Enviar PDF pelo WhatsApp" });
      $("#ok-baixar2", j.el).onclick = function () { baixar(blob, arq.name); };
      $("#ok-zap", j.el).onclick = function () { setTimeout(j.fechar, 400); };
    }
    if (!navigator.share || !podeCompartilharArquivo()) { manual(); return Promise.resolve(); }
    return navigator.share(dados).catch(function (e) {
      if (e && e.name === "AbortError") return;           // a pessoa fechou a janela de compartilhar
      // o navegador exige um toque novo depois de gerar o PDF
      var j = A.janela('<p>PDF pronto. Toque para escolher WhatsApp, Gmail ou outro app.</p><div class="acoes"><button class="prim" id="ok-comp">📤 Compartilhar PDF</button>' +
        '<button id="ok-baixar">📄 Baixar</button></div>', { titulo: "Enviar PDF" });
      $("#ok-comp", j.el).onclick = function () { navigator.share(dados).then(j.fechar, function (e2) { if (!e2 || e2.name !== "AbortError") falhou(e2); }); };
      $("#ok-baixar", j.el).onclick = function () { baixar(blob, arq.name); j.fechar(); };
    });
  }

  // Texto em A4, nítido e leve (não é foto da tela).
  function gerarPdf(o) {
    return carregarJsPdf().then(function (JsPDF) {
      var doc = new JsPDF({ unit: "mm", format: "a4" }), E = A.CFG.EMPRESA || {}, t = calcOrc(o);
      var L = 15, R = 195, y = 18, num = String(o.numero).padStart(4, "0");
      function tx(v) {
        return String(v === null || v === undefined ? "" : v).replace(/[\u2212\u2013\u2014]/g, "-").replace(/[\u201c\u201d]/g, '"')
          .replace(/[\u2018\u2019]/g, "'").replace(/\u2022/g, "-").replace(/\u202f/g, " ").replace(/[^\x00-\xff]/g, "");
      }
      function azul() { doc.setTextColor(20, 50, 92); }
      function preto() { doc.setTextColor(20, 20, 20); }
      function fonte(peso, tam) { doc.setFont("helvetica", peso); doc.setFontSize(tam); }
      var comValorTab = true;
      function cabeTabela() {
        fonte("bold", 8); doc.setTextColor(90, 90, 90);
        doc.text("DESCRIÇÃO", L + 1, y); doc.text("QTD", 122, y, { align: "right" }); doc.text("UN", 125, y);
        if (comValorTab) { doc.text("VALOR UN.", 162, y, { align: "right" }); doc.text("SUBTOTAL", R - 1, y, { align: "right" }); }
        y += 2; doc.setDrawColor(200); doc.setLineWidth(0.3); doc.line(L, y, R, y); y += 4.5;
      }
      function espaco(alt) { if (y + alt > 278) { doc.addPage(); y = 18; return true; } return false; }

      // cabeçalho
      fonte("bold", 16); azul(); doc.text(tx(E.nome || "AGE Elétrica e Pintura"), L, y);
      fonte("bold", 13); preto(); doc.text(nomeOrc(o, true) + " Nº " + num, R, y, { align: "right" });
      var validade = new Date(o.criado_em); validade.setDate(validade.getDate() + Number(o.validade_dias || 15));
      fonte("normal", 10); doc.text("Data: " + A.data(o.criado_em), R, y + 6, { align: "right" }); doc.text("Válido até: " + A.data(validade), R, y + 11, { align: "right" });
      fonte("normal", 9); var yi = y + 6;
      [E.documento, E.telefone, E.email, E.endereco, E.cidade].filter(Boolean).forEach(function (l) { doc.text(tx(l), L, yi); yi += 4.5; });
      y = Math.max(yi, y + 14) + 1;
      doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.8); doc.line(L, y, R, y); y += 6;

      // cliente
      var cli = [["Cliente: ", o.cliente], [rotuloDoc(o.documento) + ": ", o.documento ? fmtDoc(o.documento) : ""], ["WhatsApp: ", o.telefone], ["E-mail: ", o.email], ["Local: ", o.endereco], ["Serviço: ", catNome(o.categoria)]]
        .filter(function (c) { return c[1]; });
      var linhasCli = cli.map(function (c) { return { r: c[0], v: doc.splitTextToSize(tx(c[1]), 150) }; });
      var altCli = linhasCli.reduce(function (s2, c) { return s2 + c.v.length * 5; }, 0) + 5;
      doc.setFillColor(243, 245, 248); doc.roundedRect(L, y - 4, R - L, altCli, 2, 2, "F");
      y += 1.5;
      linhasCli.forEach(function (c) {
        fonte("bold", 10); preto(); doc.text(c.r, L + 3, y);
        fonte("normal", 10); doc.text(c.v, L + 23, y); y += c.v.length * 5;
      });
      y += 5;

      // apresentação e escopo técnico
      if (temEscopo(o)) {
        espaco(24);
        fonte("bold", 12); azul(); doc.text("APRESENTAÇÃO E ESCOPO TÉCNICO", L, y); y += 1.8;
        doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.5); doc.line(L, y, R, y); y += 5.5;
        linhasLaudo(o.laudo.escopo).forEach(function (x) {
          fonte("normal", 10); preto();
          var rec = x.topico ? 9 : 0, d = doc.splitTextToSize(tx(x.texto), R - L - rec);
          espaco(d.length * 4.6 + 1);
          if (x.topico) { doc.setFillColor(20, 50, 92); doc.circle(L + 5.5, y - 1.2, 0.8, "F"); }
          doc.text(d, L + rec, y); y += d.length * 4.6 + 1.6;
        });
        y += 4;
      }
      // laudo técnico (vistoria e solução)
      if (temLaudo(o)) {
        espaco(24);
        fonte("bold", 12); azul(); doc.text("LAUDO TÉCNICO", L, y); y += 1.8;
        doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.5); doc.line(L, y, R, y); y += 5.5;
        LAUDO_PARTES.forEach(function (pt) {
          var ls = linhasLaudo(o.laudo[pt[0]]); if (!ls.length) return;
          espaco(14);
          doc.setFillColor(20, 50, 92); doc.rect(L, y - 3, 1.6, 4, "F");
          fonte("bold", 10.5); azul(); doc.text(pt[1], L + 4, y); y += 5.5;
          ls.forEach(function (x) {
            fonte("normal", 10); preto();
            var rec = x.topico ? 9 : 4, d = doc.splitTextToSize(tx(x.texto), R - L - rec);
            espaco(d.length * 4.6 + 1);
            if (x.topico) { doc.setFillColor(20, 50, 92); doc.circle(L + 5.5, y - 1.2, 0.8, "F"); }
            doc.text(d, L + rec, y); y += d.length * 4.6 + 1.6;
          });
          y += 2.5;
        });
        y += 2;
      }

      // itens
      gruposCliente(o).forEach(function (g) {
        var itens = g.itens; comValorTab = g.comValor;
        espaco(20);
        fonte("bold", 12); azul(); doc.text(tx(g.titulo), L, y); y += 6;
        cabeTabela();
        itens.forEach(function (i) {
          fonte("normal", 9.5); preto();
          var u = unCliente(i, o), d = doc.splitTextToSize(tx(i.descricao), g.comValor ? 88 : 91), alt = d.length * 4.4 + 2.4;
          if (espaco(alt)) cabeTabela();
          fonte("normal", 9.5); preto();
          doc.text(d, L + 1, y);
          doc.text(tx(A.numero(i.qtd, 3)), 122, y, { align: "right" }); doc.text(tx(i.un), 125, y);
          if (g.comValor) { doc.text(tx(A.dinheiro(u)), 162, y, { align: "right" }); doc.text(tx(A.dinheiro(i.qtd * u)), R - 1, y, { align: "right" }); }
          y += alt - 2.4; doc.setDrawColor(225); doc.setLineWidth(0.2); doc.line(L, y - 1.6, R, y - 1.6); y += 3.2;
        });
        y += 3;
      });

      // totais (a lista de materiais sem valores não leva)
      var xt = 120;
      if (!semValores(o)) {
      espaco(32);
      fonte("normal", 10); preto();
      linhasSub(o, t).concat(Number(o.desconto) ? [["Desconto", -Number(o.desconto)]] : []).forEach(function (l) {
        doc.text(l[0], xt, y); doc.text((l[1] < 0 ? "- " : "") + tx(A.dinheiro(Math.abs(l[1]))), R, y, { align: "right" }); y += 5.5;
      });
      doc.setDrawColor(20, 50, 92); doc.setLineWidth(0.6); doc.line(xt, y - 2.5, R, y - 2.5); y += 3;
      fonte("bold", 14); doc.text("TOTAL", xt, y); doc.text(tx(A.dinheiro(t.total)), R, y, { align: "right" }); y += 10;
      if (o.impostos && o.impostos.mostrar && t.imposto > 0 && t.total > 0) {
        fonte("normal", 9); doc.setTextColor(90, 90, 90);
        doc.text(tx("Valor total com impostos incluídos (impostos: " + A.dinheiro(t.imposto) + ", cerca de " + A.numero(t.imposto / t.total * 100, 1) + "% do total)."), R, y - 5, { align: "right" }); preto(); y += 2;
      }
      }

      // condições
      [["Forma de pagamento: ", o.pagamento], ["Prazo de execução: ", o.prazo], ["Observações: ", o.observacoes]].forEach(function (c) {
        if (!c[1]) return;
        // cronograma de pagamento (linhas "Parcela 1 — 25/12/2026 — R$ 1.000,00 (8,3%)"): desenha como tabela com as datas
        var corte = String(c[1]).indexOf("\n\nCronograma de pagamento:\n"), cron = [];
        if (corte >= 0) {
          String(c[1]).slice(corte).split("\n").forEach(function (l) { var m = l.match(/^(.+?) — (\d{2}\/\d{2}\/\d{4}|na aprovação|\d+ dias após a aprovação) — (R\$\s?[\d.,]+) \(([\d,]+%)\)$/); if (m) cron.push([m[1], m[2], m[3], m[4]]); });
        }
        var texto = cron.length ? String(c[1]).slice(0, corte) : c[1];
        var linhas = doc.splitTextToSize(tx(texto), R - L);
        espaco(6 + linhas.length * 4.6);
        fonte("bold", 10); preto(); doc.text(c[0], L, y); y += 5;
        fonte("normal", 10); doc.text(linhas, L, y); y += linhas.length * 4.6 + 3;
        if (cron.length) {
          espaco(14); fonte("bold", 9.5); azul(); doc.text("Cronograma de pagamento", L, y); y += 5; preto();
          function cabCron() { doc.setFillColor(235, 238, 244); doc.rect(L, y - 4, R - L, 6.4, "F"); fonte("bold", 9); doc.text("Parcela", L + 2, y); doc.text("Vencimento", L + 70, y); doc.text("Valor", L + 140, y, { align: "right" }); doc.text("% do total", R - 2, y, { align: "right" }); y += 6; }
          cabCron();
          cron.forEach(function (r) {
            if (y > 275) { doc.addPage(); y = 20; cabCron(); }
            fonte("normal", 9.5); preto(); doc.text(tx(r[0]), L + 2, y); doc.text(r[1], L + 70, y); doc.text(tx(r[2]), L + 140, y, { align: "right" }); doc.text(r[3], R - 2, y, { align: "right" });
            doc.setDrawColor(210, 214, 222); doc.line(L, y + 1.8, R, y + 1.8); y += 6;
          });
          y += 2;
        }
      });

      // frase de atendimento
      if (E.fraseOrcamento) {
        var fr = doc.splitTextToSize(tx(E.fraseOrcamento + (E.telefone ? "  WhatsApp: " + E.telefone : "")), R - L);
        espaco(6 + fr.length * 5); fonte("bold", 10.5); azul(); doc.text(fr, 105, y, { align: "center" }); y += fr.length * 5 + 2; preto();
      }
      // assinaturas
      if (espaco(30)) {
        // as assinaturas caíram sozinhas numa página nova: um cabeçalho diz de que orçamento são
        fonte("bold", 10.5); azul(); doc.text(tx("Aceite do " + nomeOrc(o, true).toLowerCase() + " nº " + num + " - " + (o.cliente || "") + " - Total " + A.dinheiro(t.total)), L, y); preto(); y += 20;
      } else y += 18;
      doc.setDrawColor(60); doc.setLineWidth(0.3);
      doc.line(L, y, 95, y); doc.line(115, y, R, y);
      fonte("normal", 9); doc.text(tx(E.nome || "AGE Elétrica e Pintura"), 55, y + 4.5, { align: "center" }); doc.text("Cliente - de acordo", 155, y + 4.5, { align: "center" });

      var n = doc.getNumberOfPages();
      for (var pg = 1; pg <= n; pg++) {
        doc.setPage(pg); fonte("normal", 8); doc.setTextColor(130);
        doc.text("Orçamento nº " + num + "  ·  página " + pg + " de " + n, 105, 290, { align: "center" });
      }
      doc.setProperties({ title: "Orçamento " + num + " - " + tx(o.cliente), author: tx(E.nome || "AGE Elétrica e Pintura") });
      return doc.output("blob");
    });
  }

  function escreverImpressao(w, o) {
    var E = A.CFG.EMPRESA || {}, t = calcOrc(o);
    function bloco(g) {
      return "<h3>" + esc(g.titulo) + '</h3><table><thead><tr><th>Descrição</th><th class="n">Qtd</th><th>Un</th>' + (g.comValor ? '<th class="n">Valor un.</th><th class="n">Subtotal</th>' : "") + "</tr></thead><tbody>" +
        g.itens.map(function (i) {
          var u = unCliente(i, o);
          return "<tr><td>" + esc(i.descricao) + '</td><td class="n">' + A.numero(i.qtd, 3) + "</td><td>" + esc(i.un) + "</td>" +
            (g.comValor ? '<td class="n">' + A.dinheiro(u) + '</td><td class="n">' + A.dinheiro(i.qtd * u) + "</td>" : "") + "</tr>";
        }).join("") + "</tbody></table>";
    }
    var validade = new Date(o.criado_em); validade.setDate(validade.getDate() + Number(o.validade_dias || 15));
    var html = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Orçamento ' +
      String(o.numero).padStart(4, "0") + " - " + esc(o.cliente) + "</title><style>" +
      "body{font:14px/1.45 Arial,Helvetica,sans-serif;color:#111;margin:0;padding:28px;max-width:800px;margin:0 auto}" +
      ".cab{display:flex;justify-content:space-between;gap:16px;border-bottom:3px solid #14325c;padding-bottom:12px}" +
      ".emp b{font-size:20px;color:#14325c}.num{text-align:right}.num b{font-size:18px}" +
      ".cli{background:#f3f5f8;border-radius:8px;padding:10px 12px;margin:16px 0}" +
      "h3{color:#14325c;margin:18px 0 6px;font-size:15px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ddd;padding:6px;text-align:left}" +
      "th{font-size:12px;text-transform:uppercase;color:#555}.n{text-align:right;white-space:nowrap}" +
      ".tot{margin-left:auto;width:300px;margin-top:14px}.tot div{display:flex;justify-content:space-between;padding:3px 0}.tot .g{font-size:18px;font-weight:bold;border-top:2px solid #14325c;padding-top:6px}" +
      ".laudo{border-left:4px solid #14325c;background:#f7f9fc;border-radius:0 8px 8px 0;padding:4px 14px 8px;margin:14px 0}.laudo h3{margin-top:8px;text-transform:uppercase;letter-spacing:.5px}" +
      ".laudo h4{color:#14325c;margin:10px 0 4px;font-size:14px}.laudo p{margin:4px 0}.laudo ul{margin:4px 0;padding-left:20px}.laudo li{margin:3px 0}" +
      ".cond{margin-top:18px}.ass{margin-top:60px;display:flex;gap:40px}.ass div{flex:1;border-top:1px solid #333;text-align:center;padding-top:4px;font-size:12px}" +
      "@media print{body{padding:0}button{display:none}}button{padding:10px 16px;font-size:15px;margin:0 0 16px;cursor:pointer}</style></head><body>" +
      '<button onclick="window.print()">🖨 Imprimir / salvar PDF</button>' +
      '<div class="cab"><div class="emp"><b>' + esc(E.nome || "AGE Elétrica e Pintura") + "</b><br>" +
      [E.documento, E.telefone, E.email, E.endereco, E.cidade].filter(Boolean).map(esc).join("<br>") + "</div>" +
      '<div class="num"><b>' + nomeOrc(o, true) + " Nº " + String(o.numero).padStart(4, "0") + "</b><br>Data: " + A.data(o.criado_em) + "<br>Válido até: " + A.data(validade) + "</div></div>" +
      '<div class="cli"><b>Cliente:</b> ' + esc(o.cliente) + (o.documento ? " · <b>" + rotuloDoc(o.documento) + ":</b> " + esc(fmtDoc(o.documento)) : "") + (o.telefone ? " · " + esc(o.telefone) : "") + (o.email ? " · " + esc(o.email) : "") + (o.endereco ? "<br><b>Local:</b> " + esc(o.endereco) : "") +
      (o.categoria ? "<br><b>Serviço:</b> " + esc(catNome(o.categoria)) : "") + "</div>" +
      (temEscopo(o) ? '<div class="laudo"><h3>Apresentação e escopo técnico</h3>' + (function () {
        var h = "", aberto = false;
        linhasLaudo(o.laudo.escopo).forEach(function (x) {
          if (x.topico && !aberto) { h += "<ul>"; aberto = true; }
          if (!x.topico && aberto) { h += "</ul>"; aberto = false; }
          h += x.topico ? "<li>" + esc(x.texto) + "</li>" : "<p>" + esc(x.texto) + "</p>";
        });
        return h + (aberto ? "</ul>" : "");
      })() + "</div>" : "") +
      (temLaudo(o) ? '<div class="laudo"><h3>Laudo técnico</h3>' + LAUDO_PARTES.map(function (pt) {
        var ls = linhasLaudo(o.laudo[pt[0]]); if (!ls.length) return "";
        var h = "<h4>" + pt[1] + "</h4>", aberto = false;
        ls.forEach(function (x) {
          if (x.topico && !aberto) { h += "<ul>"; aberto = true; }
          if (!x.topico && aberto) { h += "</ul>"; aberto = false; }
          h += x.topico ? "<li>" + esc(x.texto) + "</li>" : "<p>" + esc(x.texto) + "</p>";
        });
        return h + (aberto ? "</ul>" : "");
      }).join("") + "</div>" : "") +
      gruposCliente(o).map(bloco).join("") +
      (semValores(o) ? "" : '<div class="tot">' + linhasSub(o, t).map(function (l) { return "<div><span>" + l[0] + "</span><span>" + A.dinheiro(l[1]) + "</span></div>"; }).join("") +
      (Number(o.desconto) ? "<div><span>Desconto</span><span>− " + A.dinheiro(o.desconto) + "</span></div>" : "") +
      '<div class="g"><span>Total</span><span>' + A.dinheiro(t.total) + "</span></div>" + (o.impostos && o.impostos.mostrar && t.imposto > 0 && t.total > 0 ? '<div class="peq" style="color:#555;font-size:11px;text-align:right">Valor total com impostos incluídos (impostos: ' + A.dinheiro(t.imposto) + ", cerca de " + A.numero(t.imposto / t.total * 100, 1) + "% do total).</div>" : "") + "</div>") +
      '<div class="cond">' + (o.pagamento ? '<p style="white-space:pre-wrap"><b>Forma de pagamento:</b> ' + esc(o.pagamento) + "</p>" : "") + (o.prazo ? "<p><b>Prazo de execução:</b> " + esc(o.prazo) + "</p>" : "") +
      (o.observacoes ? '<p><b>Observações:</b><br><span style="white-space:pre-wrap">' + esc(o.observacoes) + "</span></p>" : "") + "</div>" +
      (E.fraseOrcamento ? '<p style="text-align:center;font-weight:bold;color:#14325c;margin-top:18px">' + esc(E.fraseOrcamento) + (E.telefone ? " · WhatsApp: " + esc(E.telefone) : "") + "</p>" : "") +
      '<div class="ass"><div>' + esc(E.nome || "AGE Elétrica e Pintura") + "</div><div>Cliente — de acordo</div></div>" +
      "<script>setTimeout(function(){window.print()},400)<\/script></body></html>";
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  // =================================================================
  // LOJAS (endereços da rede de clientes)
  // =================================================================
  var G = window.AGE_GEO;
  var PRECISAO = { endereco: ["bom", "endereço"], gps: ["bom", "GPS"], manual: ["bom", "conferido"], cep: ["", "CEP"], bairro: ["atencao", "bairro"], cidade: ["atencao", "só cidade"] };
  var NIVEL = { cidade: 1, bairro: 2, cep: 3, endereco: 4, gps: 5, manual: 6 };
  var CORES_DIA = ["#1f62d0", "#d1495b", "#2a9d8f", "#e08a00", "#7b4fd6", "#3c8d2f", "#c2185b", "#00838f", "#6d4c41", "#455a64"];
  var filtroLojas = { busca: "", cidade: "", regiao: "", local: "" }, limiteLojas = 150;

  function semAcento(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function ordenarLojas() {
    S.lojas.sort(function (a, b) {
      var na = parseInt(a.codigo, 10), nb = parseInt(b.codigo, 10);
      if (isNaN(na) !== isNaN(nb)) return isNaN(na) ? 1 : -1;
      return (na - nb) || String(a.nome).localeCompare(String(b.nome));
    });
  }
  function nomeLoja(l) { return (l.codigo ? (l.tipo === "loja" ? "Loja " : "") + l.codigo + " – " : "") + l.nome; }
  function rotuloLoja(l) { return nomeLoja(l) + (l.cidade ? " (" + l.cidade + ")" : ""); }
  function lojaPorRotulo(t) { for (var i = 0; i < S.lojas.length; i++) if (rotuloLoja(S.lojas[i]) === t) return S.lojas[i]; return null; }
  function enderecoLoja(l) {
    return [[l.endereco, l.numero].filter(Boolean).join(", "), l.complemento, l.bairro, l.cidade ? l.cidade + (l.uf ? "/" + l.uf : "") : ""].filter(Boolean).join(" - ");
  }
  // 📍 endereço pelo nome: acha, no texto digitado (ex.: "Retorno na Primax Betim"), um cliente/loja/obra já cadastrado e devolve o endereço guardado.
  // Fontes: aba Clientes, Lojas da rede e obras. Casa quando todas as palavras do nome (sem "loja", "de", "ltda"…) aparecem no texto.
  var PAL_FRACA = /^(de|da|do|dos|das|e|a|o|na|no|em|loja|lojas|supermercado|supermercados|mercado|ltda|me|epp|sa|cliente|posto|unidade|filial)$/;
  function palavrasChave(t) {
    return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(function (w) { return w && !PAL_FRACA.test(w); });
  }
  function acharEndereco(texto) {
    var tw = palavrasChave(texto); if (!tw.length) return [];
    var cand = [], vistos = {};
    function add(nome, end, origem) {
      end = String(end || "").trim(); if (!nome || !end) return;
      var k = palavrasChave(nome).join(" ") + "|" + palavrasChave(end).join(" "); if (vistos[k]) return; vistos[k] = 1;
      cand.push({ nome: String(nome).trim(), end: end, origem: origem });
    }
    try { if (window.AGE_CLI && window.AGE_CLI._montar) window.AGE_CLI._montar(P).forEach(function (c) { add(c.nome, c.end, "cliente"); }); } catch (e) { /* segue sem a aba Clientes */ }
    (S.lojas || []).forEach(function (l) { add(nomeLoja(l), enderecoLoja(l), "loja"); add(l.nome, enderecoLoja(l), "loja"); });
    (S.obras || []).forEach(function (o) { add(o.cliente, o.endereco, "obra"); });
    var ach = [];
    cand.forEach(function (c) {
      var cw = palavrasChave(c.nome); if (!cw.length) return;
      var ok = cw.every(function (w) { return tw.some(function (x) { return x === w || (w.length >= 4 && x.length >= 4 && (x.indexOf(w) === 0 || w.indexOf(x) === 0)); }); });
      var pontos = cw.join("").length;
      if (ok && pontos >= 4) { c.pontos = pontos; ach.push(c); }
    });
    ach.sort(function (a, b) { return b.pontos - a.pontos; });
    // só fica o(s) de maior pontuação (ex.: "Primax Betim" ganha de "Primax")
    return ach.filter(function (c) { return c.pontos === (ach[0] || {}).pontos; }).slice(0, 5);
  }
  function seloLocal(l) {
    if (!G.temLocal(l)) return '<span class="selo critico">sem local</span>';
    var p = PRECISAO[l.geo_precisao] || ["", "?"];
    return '<span class="selo ' + p[0] + '">📍 ' + p[1] + "</span>";
  }
  function opcoesUnicas(campo) {
    var vistos = {};
    S.lojas.forEach(function (l) { if (l[campo]) vistos[l[campo]] = 1; });
    return Object.keys(vistos).sort(function (a, b) { return a.localeCompare(b); });
  }
  function filtrarLojas(F) {
    var b = semAcento(F.busca);
    return S.lojas.filter(function (l) {
      if (F.local === "desativadas") { if (l.ativo) return false; } else if (!l.ativo) return false;
      if (F.cidade && l.cidade !== F.cidade) return false;
      if (F.regiao && l.regiao !== F.regiao) return false;
      if (F.local === "sem" && G.temLocal(l)) return false;
      if (F.local === "aprox" && !(G.temLocal(l) && NIVEL[l.geo_precisao] <= 2)) return false;
      if (F.local === "bom" && !(G.temLocal(l) && NIVEL[l.geo_precisao] >= 3)) return false;
      if (b && semAcento([l.codigo, l.nome, l.bairro, l.cidade, l.endereco, l.cnpj].join(" ")).indexOf(b) < 0) return false;
      return true;
    });
  }
  function htmlFiltrosLojas(pref, F) {
    return '<div class="filtros"><input id="' + pref + '-busca" type="search" placeholder="Buscar nº, nome, bairro, cidade" value="' + esc(F.busca) + '">' +
      '<select id="' + pref + '-cidade" aria-label="Cidade"><option value="">Todas as cidades</option>' +
      opcoesUnicas("cidade").map(function (c) { return '<option' + (c === F.cidade ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select>" +
      '<select id="' + pref + '-regiao" aria-label="Região"><option value="">Todas as regiões</option>' +
      opcoesUnicas("regiao").map(function (c) { return '<option' + (c === F.regiao ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select></div>";
  }
  function ligarFiltrosLojas(raiz, pref, F, depois) {
    $("#" + pref + "-busca", raiz).oninput = function () { F.busca = this.value.trim(); depois(); };
    $("#" + pref + "-cidade", raiz).onchange = function () { F.cidade = this.value; depois(); };
    $("#" + pref + "-regiao", raiz).onchange = function () { F.regiao = this.value; depois(); };
  }

  function verLojas(c) {
    var F = filtroLojas, ativas = S.lojas.filter(function (l) { return l.ativo; });
    var sem = ativas.filter(function (l) { return !G.temLocal(l); }).length;
    var aprox = ativas.filter(function (l) { return G.temLocal(l) && NIVEL[l.geo_precisao] <= 2; }).length;
    c.innerHTML = '<div class="cab-secao"><h2>Lojas</h2><button id="bl-imp">⬆ Atualizar lojas (Word ou planilha)</button><button id="bl-tel">📞 Telefones (PDF, foto ou texto)</button><button id="bl-geo">📍 Localizar no mapa</button>' +
      '<button class="prim" id="bl-nova">+ Nova loja</button></div>' +
      '<p class="peq mudo" style="margin-top:-6px">' + ativas.length + " lojas · " + (sem ? '<b style="color:var(--critico)">' + sem + " sem local</b> · " : "") +
      (aprox ? aprox + " com local aproximado · " : "") + (ativas.length - sem - aprox) + " com local bom</p>" +
      htmlFiltrosLojas("fl", F).replace('</div>', '<select id="fl-local" aria-label="Localização"><option value="">Todas</option><option value="sem">Sem local</option>' +
        '<option value="aprox">Local aproximado</option><option value="bom">Local bom</option><option value="desativadas">Desativadas</option></select></div>') +
      '<div id="lista-lojas"></div><input type="file" id="bl-arq" accept=".doc,.docx,.csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv" class="oculto">';
    $("#fl-local").value = F.local;
    $("#fl-local").onchange = function () { F.local = this.value; listar(); };
    ligarFiltrosLojas(c, "fl", F, function () { limiteLojas = 150; listar(); });
    $("#bl-nova").onclick = function () { editarLoja(null); };
    $("#bl-geo").onclick = function () { localizarLojas(); };
    $("#bl-tel").onclick = function () { if (window.AGE_TELLOJAS) window.AGE_TELLOJAS.abrir(P); else A.avisar("Atualize a página (Ctrl+F5).", "erro"); };
    $("#bl-imp").onclick = function () { $("#bl-arq").value = ""; $("#bl-arq").click(); };
    $("#bl-arq").onchange = function () { var f = this.files && this.files[0]; if (f) importarLojas(f); };
    function listar() {
      var lista = filtrarLojas(F), l = $("#lista-lojas");
      if (!S.lojas.length) {
        l.innerHTML = '<div class="cartao vazio">Nenhuma loja cadastrada. Toque em <b>⬆ Atualizar lojas</b> e escolha o documento <b>DADOS DAS LOJAS</b> (Word) ou a planilha <b>lojas-supermercados-bh.csv</b>.</div>';
        return;
      }
      if (!lista.length) { l.innerHTML = '<div class="cartao vazio">Nenhuma loja com este filtro.</div>'; return; }
      l.innerHTML = '<div class="cartao tabela-caixa"><table><thead><tr><th>Nº</th><th>Loja</th><th class="esconde-cel">Bairro</th><th>Cidade</th><th>Local</th></tr></thead><tbody>' +
        lista.slice(0, limiteLojas).map(function (x) {
          return '<tr data-loja="' + x.id + '" style="cursor:pointer"><td>' + esc(x.codigo || "") + "</td><td>" + esc(x.nome) +
            (x.tipo !== "loja" ? ' <span class="selo">' + esc(x.tipo === "cd" ? "CD" : x.tipo === "posto" ? "posto" : "outro") + "</span>" : "") +
            '</td><td class="esconde-cel">' + esc(x.bairro || "") + "</td><td>" + esc(x.cidade || "") + "</td><td>" + seloLocal(x) + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
        (lista.length > limiteLojas ? '<div class="acoes"><button id="bl-mais">Mostrar mais (' + (lista.length - limiteLojas) + ")</button></div>" : "");
      $$("[data-loja]", l).forEach(function (tr) { tr.onclick = function () { editarLoja(tr.dataset.loja); }; });
      if ($("#bl-mais")) $("#bl-mais").onclick = function () { limiteLojas += 300; listar(); };
    }
    listar();
  }

  function posicaoAtual(precisa) {
    return new Promise(function (ok, falha) {
      if (!navigator.geolocation) { falha(new Error("Este aparelho não informa a localização.")); return; }
      navigator.geolocation.getCurrentPosition(function (p) { ok({ lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy }); },
        function (e) { falha(new Error(e.code === 1 ? "Localização bloqueada: libere a localização para este site." : "Não consegui pegar a localização. Tente de novo.")); },
        { enableHighAccuracy: !!precisa, timeout: 20000, maximumAge: precisa ? 0 : 120000 });
    });
  }

  function editarLoja(id) {
    var l = id ? porId(S.lojas, id) : { tipo: "loja", uf: "MG", ativo: true, nome: "" };
    var geo = { lat: l.lat, lng: l.lng, geo_precisao: l.geo_precisao };
    var campo = function (k, rot, extra) { return '<div><label for="lj-' + k + '">' + rot + '</label><input id="lj-' + k + '" ' + (extra || "") + ' value="' + esc(l[k] || "") + '"></div>'; };
    var j = A.janela(
      '<div class="duas">' + campo("codigo", "Nº / código", 'maxlength="20"') + '<div><label for="lj-tipo">Tipo</label><select id="lj-tipo"><option value="loja">Loja</option>' +
      '<option value="cd">Centro de distribuição</option><option value="posto">Posto</option><option value="outro">Outro</option></select></div></div>' +
      '<label for="lj-nome">Nome *</label><input id="lj-nome" maxlength="200" value="' + esc(l.nome) + '">' +
      '<div class="duas">' + campo("endereco", "Rua / avenida", 'maxlength="300"') + campo("numero", "Número", 'maxlength="40"') + "</div>" +
      '<div class="duas">' + campo("complemento", "Complemento", 'maxlength="100"') + campo("bairro", "Bairro", 'maxlength="120"') + "</div>" +
      '<div class="duas">' + campo("cidade", "Cidade", 'maxlength="120"') + '<div class="duas"><div><label for="lj-uf">UF</label><input id="lj-uf" maxlength="2" value="' + esc(l.uf || "MG") + '"></div>' +
      campo("cep", "CEP", 'inputmode="numeric" maxlength="10"') + "</div></div>" +
      '<div class="duas">' + campo("telefone", "Telefone da loja", 'type="tel" maxlength="40"') + campo("cnpj", "CNPJ", 'maxlength="20"') + "</div>" +
      '<div class="duas">' + campo("regiao", "Região", 'maxlength="120"') + campo("empresa", "Empresa", 'maxlength="200"') + "</div>" +
      '<h3 style="margin-top:14px">Localização no mapa</h3><div id="lj-geo-txt" class="peq" style="margin:6px 0"></div>' +
      '<label for="lj-coord">Coordenadas ou link do Google Maps</label><input id="lj-coord" placeholder="-19.9167, -43.9345  ou cole o link do Google Maps">' +
      '<div class="acoes"><button id="lj-gps">📍 Estou na loja: usar meu GPS</button><button id="lj-buscar">🔎 Buscar pelo endereço</button></div>' +
      '<label class="marca-linha"><input type="checkbox" id="lj-ativo"> Ativa</label>' +
      '<div class="acoes"><button class="prim" id="lj-salvar">Salvar</button>' + (id ? '<button class="perigo" id="lj-apagar">Apagar</button>' : "") + "</div>",
      { titulo: id ? nomeLoja(l) : "Nova loja", fixa: true });
    var el = j.el;
    $("#lj-tipo", el).value = l.tipo || "loja";
    $("#lj-ativo", el).checked = l.ativo !== false;
    function mostrarGeo() {
      $("#lj-geo-txt", el).innerHTML = G.temLocal(geo) ? seloLocal(geo) + ' <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' +
        geo.lat + "," + geo.lng + '">ver no mapa</a> <span class="mudo">(' + geo.lat.toFixed(5) + ", " + geo.lng.toFixed(5) + ")</span>" : seloLocal(geo);
      $("#lj-coord", el).value = G.temLocal(geo) ? geo.lat.toFixed(6) + ", " + geo.lng.toFixed(6) : "";
    }
    mostrarGeo();
    $("#lj-coord", el).onchange = function () {
      if (!this.value.trim()) { geo = { lat: null, lng: null, geo_precisao: null }; mostrarGeo(); return; }
      var c = G.lerCoordenadas(this.value);
      if (!c) { A.avisar("Não entendi as coordenadas. Ex.: -19.9167, -43.9345", "erro"); return; }
      geo = { lat: c.lat, lng: c.lng, geo_precisao: "manual" }; mostrarGeo();
    };
    $("#lj-gps", el).onclick = function () {
      var b = this; A.ocupado(b, true, "Pegando GPS...");
      posicaoAtual(true).then(function (p) {
        A.ocupado(b, false);
        if (p.precisao > 100 && !A.confirmar("O GPS está impreciso (±" + Math.round(p.precisao) + " m). Usar mesmo assim?")) return;
        geo = { lat: p.lat, lng: p.lng, geo_precisao: "gps" }; mostrarGeo();
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    $("#lj-buscar", el).onclick = function () {
      var b = this; A.ocupado(b, true, "Buscando...");
      G.localizar(lerForm()).then(function (r) {
        A.ocupado(b, false);
        if (!r) { A.avisar("Endereço não encontrado no mapa. Cole as coordenadas ou use o GPS na loja.", "erro"); return; }
        geo = r; mostrarGeo();
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    function lerForm() {
      var d = {};
      ["codigo", "nome", "endereco", "numero", "complemento", "bairro", "cidade", "cep", "telefone", "cnpj", "regiao", "empresa"].forEach(function (k) { d[k] = nulo(val(el, "#lj-" + k)); });
      d.uf = (val(el, "#lj-uf") || "MG").toUpperCase(); d.tipo = $("#lj-tipo", el).value; d.ativo = $("#lj-ativo", el).checked;
      return d;
    }
    $("#lj-salvar", el).onclick = function () {
      var d = lerForm();
      if (!d.nome) { A.avisar("Informe o nome da loja.", "erro"); return; }
      d.lat = G.temLocal(geo) ? geo.lat : null; d.lng = G.temLocal(geo) ? geo.lng : null; d.geo_precisao = G.temLocal(geo) ? geo.geo_precisao : null;
      var b = this; A.ocupado(b, true, "Salvando...");
      q(id ? sb.from("lojas").update(d).eq("id", id).select().single() : sb.from("lojas").insert(d).select().single()).then(function (n) {
        var tel0 = l.telefone || null, tel1 = n.telefone || null, prop = Promise.resolve();
        if (id && tel1 && tel1 !== tel0) S.obras.filter(function (x) { return x.loja_id === id && x.telefone !== tel1; }).forEach(function (x) { prop = prop.then(function () { return q(sb.from("obras").update({ telefone: tel1 }).eq("id", x.id)); }).then(function () { x.telefone = tel1; }); });
        return prop.then(function () { trocar(S.lojas, n); ordenarLojas(); j.fechar(); A.avisar("Loja salva", "ok"); rota(); });
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    if (id) $("#lj-apagar", el).onclick = function () {
      if (!A.confirmar("Apagar " + nomeLoja(l) + "? Os serviços dessa loja continuam, só perdem o vínculo. Para só esconder, desmarque “Ativa”.")) return;
      q(sb.from("lojas").delete().eq("id", id)).then(function () {
        tirar(S.lojas, id); S.obras.forEach(function (o) { if (o.loja_id === id) o.loja_id = null; });
        j.fechar(); A.avisar("Apagada", "ok"); rota();
      }).catch(falhou);
    };
  }

  // Planilha CSV (separada por ; ou ,) com cabeçalho: codigo;tipo;nome;endereco;numero;complemento;bairro;cidade;uf;cep;cnpj;regiao;empresa[;telefone;lat;lng]
  function lerCsv(texto) {
    texto = texto.replace(/^﻿/, "");
    var prim = texto.split(/\r?\n/)[0] || "", sep = prim.split(";").length >= prim.split(",").length ? ";" : ",";
    var linhas = [], campoAtual = "", linha = [], aspas = false;
    for (var i = 0; i < texto.length; i++) {
      var ch = texto[i];
      if (aspas) {
        if (ch === '"') { if (texto[i + 1] === '"') { campoAtual += '"'; i++; } else aspas = false; } else campoAtual += ch;
      } else if (ch === '"') aspas = true;
      else if (ch === sep) { linha.push(campoAtual); campoAtual = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && texto[i + 1] === "\n") i++; linha.push(campoAtual); linhas.push(linha); linha = []; campoAtual = ""; }
      else campoAtual += ch;
    }
    if (campoAtual || linha.length) { linha.push(campoAtual); linhas.push(linha); }
    linhas = linhas.filter(function (l) { return l.some(function (x) { return x.trim(); }); });
    if (!linhas.length) return [];
    var cab = linhas.shift().map(function (h) { return semAcento(h).trim().replace(/[^a-z_]/g, ""); });
    return linhas.map(function (l) { var o = {}; cab.forEach(function (h, k) { o[h] = (l[k] || "").trim(); }); return o; });
  }
  // ---------- atualizar lojas pelo documento do Word (.doc/.docx) ou planilha (.csv) ----------
  var CAMPOS_LOJA = ["codigo", "tipo", "nome", "empresa", "endereco", "numero", "complemento", "bairro", "cidade", "uf", "cep", "cnpj", "regiao", "telefone"];
  var CAMPOS_ENDERECO = ["endereco", "numero", "bairro", "cidade", "uf", "cep"];
  var NOME_CAMPO = { codigo: "nº", tipo: "tipo", nome: "nome", empresa: "empresa", endereco: "rua", numero: "número", complemento: "complemento", bairro: "bairro",
    cidade: "cidade", uf: "UF", cep: "CEP", cnpj: "CNPJ", regiao: "região", telefone: "telefone", ativo: "situação" };
  var cfbPronto = null;
  function carregarCfb() {
    if (window.CFB && window.CFB.read) return Promise.resolve(window.CFB);
    if (!cfbPronto) {
      cfbPronto = new Promise(function (ok, falha) {
        var sc = document.createElement("script");
        sc.src = "https://cdn.jsdelivr.net/npm/cfb@1.2.2/dist/cfb.min.js";
        sc.onload = function () { if (window.CFB && window.CFB.read) ok(window.CFB); else { cfbPronto = null; falha(new Error("Falha ao carregar o leitor do Word.")); } };
        sc.onerror = function () { cfbPronto = null; sc.remove(); falha(new Error("Sem internet para ler o documento. Tente de novo.")); };
        document.head.appendChild(sc);
      });
    }
    return cfbPronto;
  }
  function lerArquivoLojas(arquivo) {
    var nome = arquivo.name.toLowerCase();
    if (/\.docx?$/.test(nome)) {
      return Promise.all([carregarCfb(), arquivo.arrayBuffer()]).then(function (r) {
        var D = window.AGE_LOJAS_DOC, lojas;
        try { lojas = D.extrairLojas(D.textoDoWord(new Uint8Array(r[1]), r[0])); }
        catch (e) { throw new Error("Não consegui ler o documento: " + A.msgErro(e)); }
        if (!lojas.length) throw new Error("Não achei lojas neste documento. Ele precisa seguir o modelo do DADOS DAS LOJAS (empresa e nº da loja, endereço com CEP e CNPJ).");
        return lojas;
      });
    }
    if (/\.csv$/.test(nome) || /csv/.test(arquivo.type)) {
      return arquivo.text().then(function (texto) {
        var linhas = lerCsv(texto);
        if (!linhas.length || !("nome" in linhas[0]) && !("codigo" in linhas[0])) throw new Error("Planilha sem as colunas esperadas (nome, codigo, endereco, cidade...).");
        return linhas;
      });
    }
    return Promise.reject(new Error("Escolha o documento do Word (.doc ou .docx) ou uma planilha .csv."));
  }
  function plural(n, um, varios) { return n + " " + (n === 1 ? um : varios); }
  function compararLojas(registros) {
    var porCnpj = {}, porCodigo = {}, usados = {};
    S.lojas.forEach(function (l) { if (l.cnpj) porCnpj[A.soDigitos(l.cnpj)] = l; if (l.codigo) porCodigo[l.tipo + "|" + l.codigo] = l; });
    var R2 = { novas: [], alteradas: [], iguais: 0, repetidas: 0, comLocal: [], sumidas: [] };
    registros.forEach(function (r) {
      var d = {};
      CAMPOS_LOJA.forEach(function (k) { d[k] = nulo(String(r[k] === null || r[k] === undefined ? "" : r[k]).trim()); });
      if (!d.nome && !d.codigo) return;
      d.tipo = ["loja", "cd", "posto", "outro"].indexOf(d.tipo) >= 0 ? d.tipo : "loja";
      d.nome = d.nome || "Loja " + d.codigo;
      d.uf = (d.uf || "MG").toUpperCase().slice(0, 2);
      var la = Number(String(r.lat || "").replace(",", ".")), ln = Number(String(r.lng || r.lon || "").replace(",", "."));
      var temCoord = r.lat && r.lng && isFinite(la) && isFinite(ln) && la && ln;
      var ex = (d.cnpj && porCnpj[A.soDigitos(d.cnpj)]) || (d.codigo && porCodigo[d.tipo + "|" + d.codigo]) || null;
      if (ex && usados[ex.id]) { R2.repetidas++; return; }
      if (!ex) { R2.novas.push(d); if (temCoord) R2.comLocal.push({ d: d, lat: la, lng: ln }); return; }
      usados[ex.id] = 1;
      var mud = {}, n = 0;
      CAMPOS_LOJA.forEach(function (k) {
        // campo vazio no documento não apaga o que já está no app
        if (d[k] !== null && d[k] !== (ex[k] === undefined ? null : ex[k])) { mud[k] = [ex[k], d[k]]; n++; }
      });
      if (!ex.ativo) { mud.ativo = [false, true]; n++; }
      if (temCoord) R2.comLocal.push({ id: ex.id, lat: la, lng: ln });
      if (!n) { R2.iguais++; return; }
      var endMudou = CAMPOS_ENDERECO.some(function (k) { return k in mud; });
      R2.alteradas.push({ loja: ex, mud: mud, endMudou: endMudou });
    });
    R2.sumidas = S.lojas.filter(function (l) { return l.ativo && !usados[l.id] && (l.cnpj || l.codigo); });
    return R2;
  }
  function importarLojas(arquivo) {
    lerArquivoLojas(arquivo).then(function (registros) {
      var C = compararLojas(registros);
      var lista = function (itens, fmt, max) {
        max = max || 80;
        return '<ul class="peq" style="max-height:260px;overflow:auto;margin:6px 0;padding-left:20px">' + itens.slice(0, max).map(fmt).join("") +
          (itens.length > max ? "<li>… e mais " + (itens.length - max) + "</li>" : "") + "</ul>";
      };
      var h = "<p>Arquivo <b>" + esc(arquivo.name) + "</b>: <b>" + registros.length + "</b> lojas lidas.</p>";
      h += '<details' + (C.novas.length && C.novas.length <= 30 ? " open" : "") + '><summary><b>🆕 ' + plural(C.novas.length, "loja nova", "lojas novas") + "</b></summary>" +
        (C.novas.length ? lista(C.novas, function (d) { return "<li>" + esc(rotuloLoja(d)) + (d.endereco ? " — " + esc(enderecoLoja(d)) : ' — <span style="color:var(--critico)">sem endereço no documento</span>') + "</li>"; }) : "") + "</details>";
      h += '<details' + (C.alteradas.length && C.alteradas.length <= 30 ? " open" : "") + '><summary><b>✏️ ' + plural(C.alteradas.length, "loja com dados alterados", "lojas com dados alterados") + "</b></summary>" +
        (C.alteradas.length ? lista(C.alteradas, function (a) {
          return "<li><b>" + esc(rotuloLoja(a.loja)) + "</b>: " + Object.keys(a.mud).map(function (k) {
            var v = a.mud[k];
            if (k === "ativo") return "volta a ficar ativa";
            return esc(NOME_CAMPO[k] || k) + ' "' + esc(v[0] || "") + '" → "' + esc(v[1] || "") + '"';
          }).join("; ") + (a.endMudou ? ' <span class="selo atencao">endereço mudou: localizar de novo</span>' : "") + "</li>";
        }) : "") + "</details>";
      h += "<p>✔ " + plural(C.iguais, "loja sem mudança", "lojas sem mudança") + (C.repetidas ? " · " + C.repetidas + " repetidas no arquivo (ignoradas)" : "") + "</p>";
      if (C.sumidas.length) {
        h += "<details><summary><b>❓ " + plural(C.sumidas.length, "loja do app não está neste arquivo", "lojas do app não estão neste arquivo") + "</b></summary>" +
          lista(C.sumidas, function (l) { return "<li>" + esc(rotuloLoja(l)) + "</li>"; }) + "</details>" +
          '<label class="marca-linha"><input type="checkbox" id="imp-desativar"> ' + (C.sumidas.length === 1 ? "Desativar essa loja" : "Desativar essas " + C.sumidas.length + " lojas") + " (some das rotas; dá para reativar)</label>";
      }
      var nada = !C.novas.length && !C.alteradas.length && !C.comLocal.length;
      h += '<div class="acoes"><button class="prim" id="ok-imp">' + (nada && !C.sumidas.length ? "Fechar" : "Atualizar lojas") + "</button></div>";
      var j = A.janela(h, { titulo: "Atualizar lojas", larga: true });
      $("#ok-imp", j.el).onclick = function () {
        var desativar = $("#imp-desativar", j.el) && $("#imp-desativar", j.el).checked;
        if (nada && !desativar) { j.fechar(); return; }
        var b = this; A.ocupado(b, true, "Atualizando...");
        var passos = Promise.resolve();
        for (var i = 0; i < C.novas.length; i += 200) {
          (function (lote) { passos = passos.then(function () { return q(sb.from("lojas").insert(lote).select()); }); })(C.novas.slice(i, i + 200));
        }
        C.alteradas.forEach(function (a) {
          var dados = {};
          Object.keys(a.mud).forEach(function (k) { dados[k] = a.mud[k][1]; });
          if (a.endMudou) { dados.lat = null; dados.lng = null; dados.geo_precisao = null; }
          passos = passos.then(function () { return q(sb.from("lojas").update(dados).eq("id", a.loja.id).select()); });
        });
        if (desativar) {
          var ids = C.sumidas.map(function (l) { return l.id; });
          passos = passos.then(function () { return q(sb.from("lojas").update({ ativo: false }).in("id", ids).select()); });
        }
        passos.then(function () {
          return q(sb.from("lojas").select("*").limit(5000)).then(function (todas) {
            S.lojas = todas; ordenarLojas();
            // coordenadas que vieram na planilha (se tiver)
            var porChave = {};
            todas.forEach(function (l) { if (l.cnpj) porChave["c" + A.soDigitos(l.cnpj)] = l; if (l.codigo) porChave["k" + l.tipo + "|" + l.codigo] = l; });
            return C.comLocal.reduce(function (p, x) {
              var l = x.id ? porId(S.lojas, x.id) : (x.d.cnpj && porChave["c" + A.soDigitos(x.d.cnpj)]) || porChave["k" + x.d.tipo + "|" + x.d.codigo];
              if (!l) return p;
              return p.then(function () { return q(sb.from("lojas").update({ lat: x.lat, lng: x.lng, geo_precisao: "manual" }).eq("id", l.id).select().single()).then(function (n) { trocar(S.lojas, n); }); });
            }, Promise.resolve());
          });
        }).then(function () {
          j.fechar(); ordenarLojas(); rota();
          A.avisar("Lojas atualizadas: " + plural(C.novas.length, "nova", "novas") + ", " + plural(C.alteradas.length, "alterada", "alteradas") + (desativar ? ", " + plural(C.sumidas.length, "desativada", "desativadas") : ""), "ok");
          var sem = S.lojas.filter(function (l) { return l.ativo && !G.temLocal(l); }).length;
          if (sem && A.confirmar(sem + " lojas ainda não estão no mapa. Localizar agora pelo endereço? (leva cerca de " + Math.max(1, Math.ceil(sem * 2.5 / 60)) + " min; pode deixar rodando)")) localizarLojas();
        }).catch(function (e) {
          A.ocupado(b, false); falhou(e);
          // recarrega para mostrar o que já foi gravado antes do erro
          q(sb.from("lojas").select("*").limit(5000)).then(function (todas) { S.lojas = todas; ordenarLojas(); }).catch(function () { /* fica a lista atual */ });
        });
      };
    }).catch(falhou);
  }

  // ---------- 🗺️ lojas no mapa: atualização automática semanal ----------
  // Uma vez por semana, ao abrir o painel, procura em segundo plano as lojas sem local (e tenta melhorar as aproximadas).
  // Loja nova ou com endereço mudado: toda semana. Não achada e sem mudança: só a cada 4 semanas (não repete à toa).
  var GEO_SEMANA = 7 * 864e5, GEO_REPETIR = 28 * 864e5, geoRodando = false;
  function geoLer(k, padrao) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v === null ? padrao : v; } catch (e) { return padrao; } }
  function geoGravar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } }
  function geoChave(l) { return [l.endereco, l.numero, l.cep, l.bairro, l.cidade, l.uf].map(function (x) { return String(x || "").trim().toLowerCase(); }).join("|"); }
  function geoMarcar(l) { var t = geoLer("age_geo_tent", {}); t[l.id] = { em: Date.now(), k: geoChave(l) }; geoGravar("age_geo_tent", t); }
  function geoPendentes() {
    var t = geoLer("age_geo_tent", {}), agora = Date.now();
    var precisa = function (l) { var x = t[l.id]; return !x || x.k !== geoChave(l) || agora - x.em > GEO_REPETIR; };
    return S.lojas.filter(function (l) { return l.ativo && (!G.temLocal(l) || NIVEL[l.geo_precisao] <= 2) && precisa(l); });
  }
  function geoSemanal() {
    if (geoRodando || !S.lojas || !S.lojas.length) return;
    if (Date.now() - geoLer("age_geo_ultima", 0) < GEO_SEMANA) return;
    if (Date.now() - geoLer("age_geo_lock", 0) < 30000) return;   // outra aba já está fazendo
    var lista = geoPendentes();
    if (!lista.length) { geoGravar("age_geo_ultima", Date.now()); return; }
    geoRodando = true;
    var parar = false, feitas = 0, achadas = 0, chip = document.createElement("div");
    chip.id = "geo-chip";
    chip.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:40;background:var(--sup);border:1px solid var(--borda);border-radius:12px;padding:8px 10px;box-shadow:0 4px 14px rgba(0,0,0,.15);font-size:13px;display:flex;gap:8px;align-items:center;max-width:92vw";
    chip.innerHTML = '<span id="geo-chip-t"></span><button class="peq" id="geo-chip-p">Pausar</button>';
    document.body.appendChild(chip);
    $("#geo-chip-p").onclick = function () { parar = true; };
    (function proxima(i) {
      geoGravar("age_geo_lock", Date.now());
      var tt = $("#geo-chip-t"); if (tt) tt.textContent = "🗺️ Atualizando lojas no mapa (semanal): " + feitas + " de " + lista.length + " · achadas " + achadas;
      if (parar || i >= lista.length) {
        geoRodando = false; geoGravar("age_geo_lock", 0);
        if (i >= lista.length) {
          geoGravar("age_geo_ultima", Date.now());
          A.avisar("🗺️ Lojas no mapa atualizadas: " + achadas + " de " + lista.length + " localizadas ou melhoradas.", "ok");
          if (location.hash.slice(1) === "lojas" || location.hash.slice(1) === "rotas") rota();
        } else A.avisar("🗺️ Atualização das lojas pausada. Ela continua da próxima vez que você abrir o painel.", "ok");
        setTimeout(function () { chip.remove(); }, 4000);
        return;
      }
      var l = lista[i];
      if (!porId(S.lojas, l.id)) { proxima(i + 1); return; }
      G.localizar(l).then(function (r) {
        feitas++; geoMarcar(l);
        if (!r || (G.temLocal(l) && NIVEL[r.geo_precisao] <= NIVEL[l.geo_precisao])) return;
        achadas++;
        return q(sb.from("lojas").update({ lat: r.lat, lng: r.lng, geo_precisao: r.geo_precisao }).eq("id", l.id).select().single()).then(function (n) { trocar(S.lojas, n); });
      }).then(function () { proxima(i + 1); }, function () {
        // serviço de mapas pediu para esperar (ou sem internet): para e tenta de novo na próxima abertura
        parar = true; proxima(i);
      });
    })(0);
  }

  // Localiza no mapa as lojas sem coordenadas (1 consulta por segundo, regra do serviço gratuito)
  function localizarLojas() {
    if (geoRodando) { A.avisar("A atualização semanal das lojas já está rodando (veja no canto da tela). Espere terminar ou toque em Pausar.", "erro"); return; }
    var semLocal = S.lojas.filter(function (l) { return l.ativo && !G.temLocal(l); });
    var aproximadas = S.lojas.filter(function (l) { return l.ativo && G.temLocal(l) && NIVEL[l.geo_precisao] <= 2; });
    var parar = false, rodando = false;
    var j = A.janela('<p><b>' + semLocal.length + "</b> lojas sem local e <b>" + aproximadas.length + "</b> com local aproximado.</p>" +
      '<label class="marca-linha"><input type="checkbox" id="lg-aprox"> Tentar melhorar também as aproximadas</label>' +
      '<p class="peq mudo">Usa o mapa gratuito OpenStreetMap: procura pelo endereço; se não achar, pelo CEP, bairro e por último a cidade. ' +
      "É devagar de propósito (regra do serviço gratuito). Pode deixar a tela aberta. O que for achado já fica salvo.</p>" +
      '<p class="peq">🔁 <b>Automático toda semana:</b> ao abrir o painel, o app atualiza sozinho em segundo plano' +
      (geoLer("age_geo_ultima", 0) ? " (última vez em " + A.data(new Date(geoLer("age_geo_ultima", 0))) + "; próxima a partir de " + A.data(new Date(geoLer("age_geo_ultima", 0) + GEO_SEMANA)) + ")" : "") + ".</p>" +
      '<div class="cartao" id="lg-prog" style="display:none"><div class="linha"><b id="lg-txt"></b></div>' +
      '<div style="height:8px;background:var(--sup2);border-radius:4px;margin-top:8px;overflow:hidden"><div id="lg-barra" style="height:100%;width:0;background:var(--prim)"></div></div>' +
      '<div class="peq mudo" id="lg-ult" style="margin-top:6px"></div></div>' +
      '<div class="acoes"><button class="prim" id="lg-ir">Começar</button></div>',
      { titulo: "Localizar lojas no mapa", fixa: true, aoFechar: function () { parar = true; } });
    var el = j.el;
    $("#lg-ir", el).onclick = function () {
      if (rodando) { parar = true; return; }
      var lista = semLocal.concat($("#lg-aprox", el).checked ? aproximadas : []).filter(function (l) { return porId(S.lojas, l.id); });
      if (!lista.length) { A.avisar("Nada para localizar."); return; }
      parar = false; rodando = true; this.textContent = "⏸ Pausar";
      $("#lg-prog", el).style.display = "";
      var b = this, feitas = 0, achadas = 0, falhas = 0;
      (function proxima(i) {
        $("#lg-txt", el).textContent = feitas + " de " + lista.length + " · achadas " + achadas + (falhas ? " · não achadas " + falhas : "");
        $("#lg-barra", el).style.width = (feitas / lista.length * 100) + "%";
        if (parar || i >= lista.length) {
          rodando = false; b.textContent = i >= lista.length ? "Concluído" : "▶ Continuar";
          if (i >= lista.length) { b.disabled = true; geoGravar("age_geo_ultima", Date.now()); A.avisar("Localização concluída: " + achadas + " lojas no mapa", "ok"); }
          semLocal = lista.slice(i); aproximadas = [];
          if (location.hash.slice(1) === "lojas" || location.hash.slice(1) === "rotas") rota();
          return;
        }
        var l = lista[i];
        $("#lg-ult", el).textContent = "Procurando " + nomeLoja(l) + " (" + (l.cidade || "?") + ")...";
        G.localizar(l).then(function (r) {
          feitas++; geoMarcar(l);
          if (!r || (G.temLocal(l) && NIVEL[r.geo_precisao] <= NIVEL[l.geo_precisao])) { if (!r) falhas++; return; }
          achadas++;
          return q(sb.from("lojas").update({ lat: r.lat, lng: r.lng, geo_precisao: r.geo_precisao }).eq("id", l.id).select().single()).then(function (n) { trocar(S.lojas, n); });
        }).then(function () { proxima(i + 1); }, function (e) {
          A.avisar(A.msgErro(e), "erro");
          parar = true; proxima(i);
        });
      })(0);
    };
  }

  // =================================================================
  // ROTAS (lojas próximas no mesmo dia, na melhor ordem)
  // =================================================================
  var R = { partida: "gps", partidaLoja: "", modo: "servicos", cat: "", raio: 15, porDia: 6, juntar: 40, voltar: false, escolhidas: {}, plano: null, origem: null, mapa: null };

  // "📋 3338 · acréscimo de tomada..." (sem a linha automática "Chamado nº ... aberto em ...")
  function resumoServ(s, max) {
    var o = porId(S.obras, s.obra_id), d = String(s.descricao || "");
    if (o && o.chamado) d = d.replace(/^Chamado nº[^\n]*\n?/, "").replace(/^Ver a descrição do problema no portal do cliente\.?$/, "");
    d = d.replace(/\s+/g, " ").trim();
    max = max || 70;
    return (o && o.chamado ? "📋 " + o.chamado + (d ? " · " : "") : "") + (d.length > max ? d.slice(0, max) + "…" : d);
  }
  function lojasComServico(cat, etapa) {
    var mapa = {};
    S.serv.forEach(function (s) {
      if (!(s.status === "aberto" || s.status === "em_andamento") || (cat && s.categoria !== cat) || (etapa && etapaDe(s) !== etapa)) return;
      var o = porId(S.obras, s.obra_id), l = o && o.loja_id ? porId(S.lojas, o.loja_id) : null;
      if (!l) return;
      (mapa[l.id] = mapa[l.id] || { loja: l, servicos: [] }).servicos.push(s);
    });
    return Object.keys(mapa).map(function (k) { return mapa[k]; });
  }

  // base da AGE: a do config.js ou a salva neste aparelho (botão "Salvar como base")
  function baseRotas() {
    if (A.CFG.BASE && G.temLocal(A.CFG.BASE)) return A.CFG.BASE;
    try { var b = JSON.parse(localStorage.getItem("age_base_rota") || "null"); return b && G.temLocal(b) ? b : null; } catch (e) { return null; }
  }
  // Rota automática: com "Lojas com serviço aberto", o plano sai pronto ao abrir a aba (e no cartão de Hoje), sem clicar em "Montar rota".
  // Partida: a escolhida, se já conhecida sem perguntar nada (base, loja ou localização recente); senão começa na 1ª loja.
  function partidaSemPerguntar() {
    if (R.partida === "base") { var b = baseRotas(); return b ? { nome: b.nome || "Base da AGE", lat: Number(b.lat), lng: Number(b.lng) } : null; }
    if (R.partida === "loja") { var l = lojaPorRotulo(R.partidaLoja); return l && G.temLocal(l) ? { nome: nomeLoja(l), lat: l.lat, lng: l.lng, lojaId: l.id } : null; }
    if (R.partida === "gps" && R.gps && Date.now() - R.gps.quando < 10 * 60000) return { nome: "Minha localização", lat: R.gps.lat, lng: R.gps.lng, gps: true };
    var b2 = R.partida === "gps" ? baseRotas() : null;
    return b2 ? { nome: b2.nome || "Base da AGE", lat: Number(b2.lat), lng: Number(b2.lng) } : null;
  }
  function planoAutomatico() {
    var lojas = lojasComServico(R.cat, R.etapa).map(function (x) { return Object.assign({}, x.loja, { servicos: x.servicos }); });
    if (!lojas.length) return null;
    var partida = partidaSemPerguntar();
    if (partida && partida.lojaId) lojas = lojas.filter(function (l) { return l.id !== partida.lojaId; });
    return { partida: partida, plano: G.planejar(partida, lojas, { porDia: R.porDia, voltar: R.voltar, raioRegiao: R.juntar }) };
  }
  function montarAuto() {
    if (R.modo !== "servicos" || R.editado) return false;
    var a = planoAutomatico();
    if (!a) { R.plano = null; R.auto = false; return false; }
    R.origem = a.partida; R.plano = a.plano; R.auto = true;
    return true;
  }
  function verRotas(c) {
    var base = baseRotas();
    c.innerHTML = '<div class="cab-secao"><h2>Rotas</h2></div>' +
      (S.lojas.length ? "" : '<div class="aviso">Cadastre ou importe as lojas na aba <a href="#lojas">Lojas</a> para montar rotas.</div>') +
      '<div class="cartao"><div class="duas"><div><label for="rt-partida">Saindo de</label><select id="rt-partida"><option value="gps">📍 Minha localização agora</option>' +
      (base ? '<option value="base">🏠 ' + esc(base.nome || "Base da AGE") + "</option>" : "") + '<option value="loja">🏪 Uma loja...</option>' +
      '<option value="nenhuma">— sem ponto de partida (começa na 1ª loja)</option></select>' +
      '<input id="rt-partida-loja" list="rt-dl-lojas" class="oculto" style="margin-top:6px" placeholder="Digite a loja de partida"><div id="rt-gps" class="peq" style="margin-top:4px"></div></div>' +
      '<div><label for="rt-modo">Quais lojas</label><select id="rt-modo"><option value="servicos">Lojas com serviço aberto</option>' +
      '<option value="escolher">Escolher as lojas</option><option value="raio">Todas as lojas perto da partida</option></select>' +
      '<div id="rt-modo-extra" style="margin-top:6px"></div></div></div>' +
      '<div class="duas"><div><label for="rt-pordia">Máximo de lojas por dia</label><input id="rt-pordia" type="number" min="1" max="40" value="' + R.porDia + '"></div>' +
      '<div><label for="rt-juntar">Só junta no mesmo dia lojas a até (km)</label><input id="rt-juntar" type="number" min="1" max="500" value="' + R.juntar + '"></div></div>' +
      '<label class="marca-linha"><input type="checkbox" id="rt-voltar"> Voltar ao ponto de partida no fim do dia</label>' +
      '<datalist id="rt-dl-lojas">' + S.lojas.filter(function (l) { return l.ativo && G.temLocal(l); }).map(function (l) { return '<option value="' + esc(rotuloLoja(l)) + '">'; }).join("") + "</datalist>" +
      '<div class="acoes"><button class="prim" id="rt-montar">🧭 Montar rota</button></div></div>' +
      '<div id="rt-resultado"></div>' +
      '<div class="cab-secao" style="margin-top:18px"><h2>Rotas salvas</h2></div><div id="rt-salvas"></div>';
    $("#rt-partida").value = R.partida === "base" && !base ? "gps" : R.partida;
    $("#rt-partida-loja").value = R.partidaLoja;
    $("#rt-modo").value = R.modo; $("#rt-voltar").checked = R.voltar;
    // localização atual: pega já ao abrir a aba, para a rota sair daqui
    function pegarGps(forcar) {
      var x = $("#rt-gps");
      if (!x || $("#rt-partida").value !== "gps") { if (x) x.innerHTML = ""; return; }
      if (R.gps && !forcar && Date.now() - R.gps.quando < 10 * 60000) { mostrarGps(); return; }
      x.innerHTML = '<span class="mudo">📍 Pegando sua localização...</span>';
      posicaoAtual(true).then(function (p) { R.gps = { lat: p.lat, lng: p.lng, precisao: p.precisao, quando: Date.now() }; mostrarGps(); if (R.auto && !R.editado && $("#rt-resultado") && montarAuto()) desenharResultado(); })
        .catch(function (e) { x.innerHTML = '<span class="selo critico">' + esc(e.message) + '</span> <button class="peq" id="rt-gps-de-novo">↻ Tentar de novo</button>'; $("#rt-gps-de-novo").onclick = function () { pegarGps(true); }; });
    }
    function mostrarGps() {
      var x = $("#rt-gps"), g = R.gps;
      x.innerHTML = '<span class="selo bom">📍 Localização incluída' + (g.precisao ? " (±" + Math.round(g.precisao) + " m)" : "") + "</span> " +
        '<a href="https://www.google.com/maps?q=' + g.lat + "," + g.lng + '" target="_blank" rel="noopener">ver no mapa</a> · <button class="peq" id="rt-gps-at">↻ Atualizar</button> <button class="peq" id="rt-gps-base">🏠 Salvar como base</button>' +
        (g.precisao > 1000 ? '<div class="mudo">No computador a localização é aproximada (pela internet). Para mais precisão, salve a base ou use o celular.</div>' : "");
      $("#rt-gps-at").onclick = function () { pegarGps(true); };
      $("#rt-gps-base").onclick = function () {
        if (!A.confirmar("Salvar este ponto como a base da AGE neste aparelho? Ele aparece como opção “🏠 Base da AGE” em Saindo de.")) return;
        try { localStorage.setItem("age_base_rota", JSON.stringify({ nome: "Base da AGE", lat: g.lat, lng: g.lng })); } catch (e) { /* sem armazenamento */ }
        A.avisar("Base salva", "ok"); rota();
      };
    }
    function extras() {
      $("#rt-partida-loja").classList.toggle("oculto", $("#rt-partida").value !== "loja");
      pegarGps(false);
      var m = $("#rt-modo").value, x = $("#rt-modo-extra");
      if (m === "servicos") {
        x.innerHTML = '<select id="rt-cat" aria-label="Área"><option value="">Elétrica e pintura</option><option value="eletrica">⚡ Só elétrica</option><option value="pintura">🖌️ Só pintura</option></select>' +
          '<select id="rt-etapa" aria-label="Etapa"><option value="">📐 Orçamentos e 🔧 serviços</option><option value="orcamento">📐 Só orçamentos (visitas para orçar)</option><option value="servico">🔧 Só serviços (executar)</option></select>' +
          '<div class="peq mudo" style="margin-top:4px">' + lojasComServico(R.cat, R.etapa).length + " lojas com serviço aberto (serviços ligados a uma loja)</div>";
        $("#rt-cat").value = R.cat; $("#rt-etapa").value = R.etapa || "";
        $("#rt-cat").onchange = function () { R.cat = this.value; R.editado = false; extras(); if (montarAuto() || R.plano === null) desenharResultado(); };
        $("#rt-etapa").onchange = function () { R.etapa = this.value; R.editado = false; extras(); if (montarAuto() || R.plano === null) desenharResultado(); };
      } else if (m === "escolher") {
        x.innerHTML = '<button id="rt-esc">✔ Escolher lojas (' + Object.keys(R.escolhidas).length + " escolhidas)</button>";
        $("#rt-esc").onclick = escolherLojas;
      } else {
        x.innerHTML = '<div class="linha"><input id="rt-raio" type="number" min="1" max="500" value="' + R.raio + '" style="width:90px"> <span>km de distância</span></div>';
        $("#rt-raio").oninput = function () { R.raio = Number(this.value) || 15; };
      }
    }
    extras();
    $("#rt-partida").onchange = function () { R.partida = this.value; extras(); };
    $("#rt-partida-loja").onchange = function () { R.partidaLoja = this.value; };
    $("#rt-modo").onchange = function () { R.modo = this.value; R.auto = false; if (R.modo === "servicos") R.editado = false; extras(); if (montarAuto()) desenharResultado(); };
    $("#rt-pordia").oninput = function () { R.porDia = Math.max(1, Math.min(40, parseInt(this.value, 10) || 6)); if (R.auto && montarAuto()) desenharResultado(); };
    $("#rt-juntar").oninput = function () { R.juntar = Math.max(1, Number(this.value) || 40); if (R.auto && montarAuto()) desenharResultado(); };
    $("#rt-voltar").onchange = function () { R.voltar = this.checked; if (R.auto && montarAuto()) desenharResultado(); };
    $("#rt-montar").onclick = function () { montarRota(this); };
    function escolherLojas() {
      var F = { busca: "", cidade: "", regiao: "" };
      var j = A.janela(htmlFiltrosLojas("re", F) + '<div class="linha" style="margin-bottom:8px"><button class="peq" id="re-todas">Marcar as da lista</button>' +
        '<button class="peq" id="re-nenhuma">Desmarcar as da lista</button><span class="dir forte" id="re-cont"></span></div><div id="re-lista"></div>' +
        '<div class="acoes"><button class="prim" id="re-ok">Concluir</button></div>', { titulo: "Escolher lojas", larga: true, aoFechar: extras });
      var el = j.el;
      function listar() {
        var lista = filtrarLojas(F);
        $("#re-cont", el).textContent = Object.keys(R.escolhidas).length + " escolhidas";
        $("#re-lista", el).innerHTML = lista.slice(0, 600).map(function (l) {
          return '<label class="marca-linha" style="font-weight:400;margin:4px 0"><input type="checkbox" data-esc="' + l.id + '"' + (R.escolhidas[l.id] ? " checked" : "") + "> " +
            esc(rotuloLoja(l)) + " " + seloLocal(l) + "</label>";
        }).join("") || '<div class="vazio">Nenhuma loja com este filtro.</div>';
        $$("[data-esc]", el).forEach(function (cb) {
          cb.onchange = function () { if (this.checked) R.escolhidas[this.dataset.esc] = 1; else delete R.escolhidas[this.dataset.esc]; $("#re-cont", el).textContent = Object.keys(R.escolhidas).length + " escolhidas"; };
        });
      }
      ligarFiltrosLojas(el, "re", F, listar);
      $("#re-todas", el).onclick = function () { filtrarLojas(F).forEach(function (l) { R.escolhidas[l.id] = 1; }); listar(); };
      $("#re-nenhuma", el).onclick = function () { filtrarLojas(F).forEach(function (l) { delete R.escolhidas[l.id]; }); listar(); };
      $("#re-ok", el).onclick = function () { j.fechar(); };
      listar();
    }
    montarAuto();
    desenharResultado();
    desenharSalvas();
  }

  function obterPartida() {
    var tipo = R.partida;
    if (tipo === "nenhuma") return Promise.resolve(null);
    if (tipo === "base") { var b = baseRotas(); return Promise.resolve({ nome: b.nome || "Base da AGE", lat: Number(b.lat), lng: Number(b.lng) }); }
    if (tipo === "loja") {
      var l = lojaPorRotulo(R.partidaLoja);
      if (!l || !G.temLocal(l)) return Promise.reject(new Error("Escolha a loja de partida (precisa estar localizada no mapa)."));
      return Promise.resolve({ nome: nomeLoja(l), lat: l.lat, lng: l.lng, lojaId: l.id });
    }
    if (R.gps && Date.now() - R.gps.quando < 10 * 60000) return Promise.resolve({ nome: "Minha localização", lat: R.gps.lat, lng: R.gps.lng, gps: true });
    return posicaoAtual(false).then(function (p) { R.gps = { lat: p.lat, lng: p.lng, precisao: p.precisao, quando: Date.now() }; return { nome: "Minha localização", lat: p.lat, lng: p.lng, gps: true }; });
  }

  function montarRota(b) {
    A.ocupado(b, true, "Montando...");
    obterPartida().then(function (partida) {
      var lojas;
      if (R.modo === "servicos") {
        lojas = lojasComServico(R.cat, R.etapa).map(function (x) { return Object.assign({}, x.loja, { servicos: x.servicos }); });
        if (!lojas.length) throw new Error("Nenhuma loja com serviço aberto. Ao criar o serviço, escolha a loja no campo “Loja da rede”.");
      } else if (R.modo === "escolher") {
        lojas = Object.keys(R.escolhidas).map(function (id) { return porId(S.lojas, id); }).filter(Boolean);
        if (!lojas.length) throw new Error("Escolha as lojas primeiro.");
      } else {
        if (!partida) throw new Error("Para “lojas perto”, escolha de onde vai sair.");
        lojas = G.perto(partida, S.lojas.filter(function (l) { return l.ativo; }), R.raio);
        if (!lojas.length) throw new Error("Nenhuma loja localizada a até " + R.raio + " km.");
      }
      if (partida && partida.lojaId) lojas = lojas.filter(function (l) { return l.id !== partida.lojaId; });
      R.origem = partida; R.auto = false; R.editado = false;
      R.plano = G.planejar(partida, lojas, { porDia: R.porDia, voltar: R.voltar, raioRegiao: R.juntar });
      A.ocupado(b, false);
      desenharResultado();
      var res = $("#rt-resultado"); if (res) res.scrollIntoView({ behavior: "smooth", block: "start" });
    }).catch(function (e) { A.ocupado(b, false); falhou(e); });
  }

  // botões para mudar a ordem, tirar ou passar a parada para outro dia (dia = índice no plano; null nas rotas salvas)
  function botoesParada(i, n, dia, nDias) {
    return '<span class="dir" style="display:inline-flex;gap:4px;align-items:center;flex-wrap:nowrap">' +
      '<button class="peq" type="button" data-pmv="' + (dia === null ? "" : dia) + ":" + i + ':-1" title="Subir"' + (i ? "" : " disabled") + ">⬆️</button>" +
      '<button class="peq" type="button" data-pmv="' + (dia === null ? "" : dia) + ":" + i + ':1" title="Descer"' + (i < n - 1 ? "" : " disabled") + ">⬇️</button>" +
      (nDias > 1 ? '<select class="peq" style="width:auto;min-height:34px;padding:4px 6px;font-size:13px" data-pdia="' + dia + ":" + i + '" title="Passar para outro dia"><option value="">→ dia</option>' +
        Array.apply(null, { length: nDias }).map(function (x, k) { return k === dia ? "" : '<option value="' + k + '">Dia ' + (k + 1) + "</option>"; }).join("") + "</select>" : "") +
      '<button class="peq perigo" type="button" data-prm="' + (dia === null ? "" : dia) + ":" + i + '" title="Tirar da rota">✕</button></span>';
  }
  function htmlParada(p, i, ant, dia, n, nDias) {
    var d = ant ? G.km(ant, p) * G.FATOR_ESTRADA : null;
    return '<li style="margin:6px 0"><div class="linha" style="gap:6px"><span><b>' + esc(nomeLoja(p)) + "</b> " + (NIVEL[p.geo_precisao] <= 2 ? '<span class="selo atencao">local aproximado</span>' : "") +
      (d !== null ? ' <span class="mudo peq">+' + A.numero(d, 1) + " km</span>" : "") + "</span>" + (n ? botoesParada(i, n, dia, nDias) : "") + "</div>" +
      '<div class="peq mudo">' + esc(enderecoLoja(p)) + "</div>" +
      (p.servicos ? '<div class="peq">' + p.servicos.map(function (s) { return '<div style="display:flex;gap:6px;align-items:center;margin:2px 0;flex-wrap:wrap">' + A.seloCategoria(s.categoria) + seloEtapa(s) + " <span>" + esc(resumoServ(s)) + "</span>" +
        (n ? ' <button class="peq" type="button" data-sfeito="' + s.id + '" title="Marcar este serviço como executado">✔ Já feito</button>' : "") + "</div>"; }).join("") + "</div>" : "") + "</li>";
  }
  // serviço já executado (que ainda estava aberto no app): marca como concluído
  function marcarFeito(sid) {
    var sv = porId(S.serv, sid);
    if (!sv || !A.confirmar("Marcar como EXECUTADO: " + resumoServ(sv, 80) + "?")) return Promise.resolve(null);
    return q(sb.from("servicos").update({ status: "concluido", concluido_em: new Date().toISOString() }).eq("id", sid).select().single())
      .then(function (n) { trocar(S.serv, n); A.avisar("✅ Serviço marcado como executado", "ok"); return n; });
  }

  function desenharResultado() {
    var c = $("#rt-resultado");
    if (!c) return;
    if (R.mapa) { try { R.mapa.remove(); } catch (e) { /* mapa já removido */ } R.mapa = null; }
    var P = R.plano;
    if (!P) { c.innerHTML = ""; return; }
    var total = P.dias.reduce(function (t, d) { return t + d.kmEstrada; }, 0);
    var h = (R.auto ? '<div class="aviso" style="margin-top:14px">🧭 <b>Rota montada automaticamente</b> com as lojas que têm serviço aberto' + (R.origem ? " (saindo de " + esc(R.origem.nome) + ")" : " (começa na 1ª loja; escolha “Saindo de” e clique em Montar rota para sair de um ponto)") + '. Mude a ordem, tire paradas ou passe de dia à vontade; <b>Montar rota</b> refaz tudo.</div>' : "") + '<div class="cab-secao" style="margin-top:14px"><h2>' + P.dias.length + (P.dias.length === 1 ? " dia" : " dias") + " · " +
      P.dias.reduce(function (t, d) { return t + d.paradas.length; }, 0) + " paradas</h2><span class=\"mudo peq\">≈ " + A.numero(total, 0) + " km no total (estimado)</span></div>";
    if (P.semLocal.length) h += '<div class="aviso">⚠ ' + P.semLocal.length + " loja(s) ficaram de fora por não estarem no mapa: " +
      P.semLocal.slice(0, 8).map(function (l) { return esc(nomeLoja(l)); }).join(", ") + (P.semLocal.length > 8 ? "…" : "") + '. Localize na aba <a href="#lojas">Lojas</a>.</div>';
    h += '<div id="rt-mapa" style="height:340px;border-radius:12px;margin-bottom:12px;background:var(--sup2)"></div>';
    P.dias.forEach(function (d, i) {
      var links = G.linksGoogle(R.origem && !R.origem.gps ? R.origem : null, d.paradas, R.voltar);
      h += '<div class="cartao" style="border-left:5px solid ' + CORES_DIA[i % CORES_DIA.length] + '"><div class="linha"><h3>Dia ' + (i + 1) + "</h3>" +
        '<span class="mudo peq">' + d.paradas.length + " paradas · ≈ " + A.numero(d.kmEstrada, 0) + " km</span></div>" +
        (R.origem ? '<div class="peq mudo" style="margin-top:4px">Saída: ' + esc(R.origem.nome) + "</div>" : "") +
        '<ol style="padding-left:22px;margin:6px 0">' + d.paradas.map(function (p, k) { return htmlParada(p, k, k ? d.paradas[k - 1] : R.origem, i, d.paradas.length, P.dias.length); }).join("") + "</ol>" +
        (d.paradas.length ? "" : '<div class="peq mudo">Sem paradas neste dia.</div>') +
        '<div class="acoes">' + links.map(function (u, k) {
          return '<a class="botao" target="_blank" rel="noopener" href="' + esc(u) + '">🗺 Google Maps' + (links.length > 1 ? " (parte " + (k + 1) + ")" : "") + "</a>";
        }).join("") + '<button class="prim" data-salvar-dia="' + i + '">💾 Salvar / enviar ao funcionário</button></div></div>';
    });
    c.innerHTML = h;
    $$("[data-salvar-dia]", c).forEach(function (b) { b.onclick = function () { salvarRota(Number(b.dataset.salvarDia)); }; });
    // mudar a ordem, tirar ou passar para outro dia: recalcula os km e redesenha (mapa e links do Google Maps acompanham)
    var recalc = function (d) { d.km = G.comprimento(R.origem, d.paradas, R.voltar); d.kmEstrada = d.km * G.FATOR_ESTRADA; };
    var depois = function () { R.editado = true; R.auto = false; P.dias.forEach(recalc); P.dias = P.dias.filter(function (d) { return d.paradas.length; }); desenharResultado(); };
    $$("[data-pmv]", c).forEach(function (b) {
      b.onclick = function () {
        var a = b.dataset.pmv.split(":").map(Number), ps = P.dias[a[0]].paradas, k = a[1] + a[2];
        if (k < 0 || k >= ps.length) return;
        var t = ps[a[1]]; ps[a[1]] = ps[k]; ps[k] = t; depois();
      };
    });
    $$("[data-prm]", c).forEach(function (b) {
      b.onclick = function () { var a = b.dataset.prm.split(":").map(Number), p = P.dias[a[0]].paradas.splice(a[1], 1)[0]; A.avisar("✕ " + nomeLoja(p) + " saiu da rota", "ok"); depois(); };
    });
    // ✔ Já feito: o serviço sai da rota; a loja sem mais nada aberto sai junto
    $$("[data-sfeito]", c).forEach(function (b) {
      b.onclick = function () {
        marcarFeito(b.dataset.sfeito).then(function (n) {
          if (!n) return;
          P.dias.forEach(function (d) {
            d.paradas.forEach(function (p) { if (p.servicos) p.servicos = p.servicos.filter(function (x) { return x.id !== n.id; }); });
            d.paradas = d.paradas.filter(function (p) { return !p.servicos || p.servicos.length; });
          });
          depois();
        }).catch(falhou);
      };
    });
    $$("[data-pdia]", c).forEach(function (s2) {
      s2.onchange = function () {
        if (this.value === "") return;
        var a = s2.dataset.pdia.split(":").map(Number), p = P.dias[a[0]].paradas.splice(a[1], 1)[0];
        P.dias[Number(this.value)].paradas.push(p); A.avisar(nomeLoja(p) + " → dia " + (Number(this.value) + 1), "ok"); depois();
      };
    });
    desenharMapa($("#rt-mapa"), P.dias, R.origem);
  }

  var leafletPronto = null;
  function carregarLeaflet() {
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (!leafletPronto) {
      leafletPronto = new Promise(function (ok, falha) {
        var css = document.createElement("link");
        css.rel = "stylesheet"; css.href = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(css);
        var sc = document.createElement("script");
        sc.src = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js";
        sc.onload = function () { ok(window.L); };
        sc.onerror = function () { leafletPronto = null; sc.remove(); falha(new Error("Mapa indisponível sem internet.")); };
        document.head.appendChild(sc);
      });
    }
    return leafletPronto;
  }
  function desenharMapa(caixa, dias, origem) {
    if (!caixa) return;
    carregarLeaflet().then(function (L) {
      if (!document.body.contains(caixa)) return;
      var m = L.map(caixa, { scrollWheelZoom: false });
      R.mapa = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
      var todos = [];
      if (origem) {
        L.circleMarker([origem.lat, origem.lng], { radius: 8, color: "#111", fillColor: "#fff", fillOpacity: 1, weight: 3 }).addTo(m).bindTooltip("Saída: " + esc(origem.nome));
        todos.push([origem.lat, origem.lng]);
      }
      dias.forEach(function (d, i) {
        var cor = CORES_DIA[i % CORES_DIA.length];
        var linha = (origem ? [[origem.lat, origem.lng]] : []).concat(d.paradas.map(function (p) { return [p.lat, p.lng]; }));
        L.polyline(linha, { color: cor, weight: 3, opacity: .8 }).addTo(m);
        d.paradas.forEach(function (p, k) {
          todos.push([p.lat, p.lng]);
          L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12],
            html: '<div style="width:24px;height:24px;border-radius:50%;background:' + cor + ';color:#fff;font:700 12px/24px sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4)">' + (k + 1) + "</div>" }) })
            .addTo(m).bindTooltip("Dia " + (i + 1) + " · " + (k + 1) + ". " + esc(nomeLoja(p)));
        });
      });
      if (todos.length) m.fitBounds(todos, { padding: [24, 24], maxZoom: 15 });
    }).catch(function (e) { caixa.innerHTML = '<div class="vazio">' + esc(A.msgErro(e)) + "</div>"; });
  }

  function paradaParaSalvar(p) {
    return { loja_id: p.id, codigo: p.codigo, tipo: p.tipo, nome: p.nome, endereco: p.endereco, numero: p.numero, complemento: p.complemento,
      bairro: p.bairro, cidade: p.cidade, uf: p.uf, lat: p.lat, lng: p.lng, geo_precisao: p.geo_precisao };
  }
  function msgRota(r, semLink) {
    var f = porId(S.func, r.funcionario_id);
    r = Object.assign({}, r, { paradas: r.id ? (r.paradas || []).filter(function (p) { return !paradaFeita(p, r); }) : r.paradas });
    var t = "*AGE Elétrica e Pintura — " + r.nome + "*\n" + (r.data ? "Data: " + A.dataSimples(r.data) + "\n" : "") + r.paradas.length + " paradas, na ordem:\n\n";
    var abertos = {};
    lojasComServico("").forEach(function (x) { abertos[x.loja.id] = x.servicos; });
    r.paradas.forEach(function (p, i) {
      t += (i + 1) + ". " + nomeLoja(p) + "\n   " + enderecoLoja(p) + "\n";
      (abertos[p.id] || []).forEach(function (s) { t += "   " + A.CATEG[s.categoria].icone + " " + (etapaDe(s) === "orcamento" ? "📐 ORÇAMENTO (fotos e medidas): " : "🔧 SERVIÇO: ") + resumoServ(s, 90) + "\n"; });
      t += "   " + G.linkNavegar(p) + "\n";
    });
    var links = G.linksGoogle(r.partida && G.temLocal(r.partida) ? r.partida : null, r.paradas, false);
    t += "\nRota completa no Google Maps" + (links.length > 1 ? " (em partes)" : "") + ":\n" + links.join("\n");
    if (f && !semLink) t += "\n\nA rota também aparece no seu app:\n" + linkFunc(f);
    return t;
  }
  function salvarRota(i) {
    var d = R.plano.dias[i], hoje = A.isoLocal(new Date());
    var j = A.janela('<label for="sr-nome">Nome da rota</label><input id="sr-nome" maxlength="120" value="' + esc("Rota " + A.data(new Date()) + " – dia " + (i + 1)) + '">' +
      '<div class="duas"><div><label for="sr-data">Data</label><input id="sr-data" type="date" value="' + hoje + '"></div>' +
      '<div><label for="sr-func">Funcionário</label><select id="sr-func">' + opcoesFunc(null, null) + "</select></div></div>" +
      '<p class="peq mudo">O funcionário vê a rota no app (do dia marcado em diante) com botões para navegar até cada loja.</p>' +
      '<div class="acoes"><button class="prim" id="sr-ok">Salvar</button></div>', { titulo: "Salvar rota" });
    var el = j.el;
    $("#sr-ok", el).onclick = function () {
      var b = this; A.ocupado(b, true, "Salvando...");
      var partida = R.origem && !R.origem.gps ? { nome: R.origem.nome, lat: R.origem.lat, lng: R.origem.lng } : null;
      q(sb.from("rotas").insert({ nome: val(el, "#sr-nome") || "Rota", data: nulo($("#sr-data", el).value), funcionario_id: nulo($("#sr-func", el).value),
        partida: partida, paradas: d.paradas.map(paradaParaSalvar), km: Math.round(d.kmEstrada * 10) / 10 }).select().single()).then(function (n) {
        S.rotas.unshift(n); j.fechar(); desenharSalvas(); A.avisar("Rota salva", "ok");
        var f = porId(S.func, n.funcionario_id);
        if (f && f.telefone) A.janela('<p>Rota salva para ' + esc(f.nome) + ".</p>" + '<div class="acoes"><a class="botao zap" target="_blank" rel="noopener" href="' +
          esc(A.linkZap(f.telefone, msgRota(n))) + '">📲 Enviar a rota no WhatsApp</a></div>', { titulo: "Rota salva" });
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
  }
  // rota salva: mudar a ordem ou tirar paradas (o funcionário vê a ordem nova no app)
  function editarParadas(r) {
    var ps = (r.paradas || []).slice(), partida = r.partida && G.temLocal(r.partida) ? r.partida : null;
    var j = A.janela('<div id="ep-lista"></div><div class="acoes"><button class="prim" id="ep-ok">💾 Salvar ordem</button></div>', { titulo: "✏️ " + r.nome, larga: true });
    var el = j.el;
    function desenhar() {
      $("#ep-lista", el).innerHTML = ps.length ? '<ol style="padding-left:22px;margin:6px 0">' + ps.map(function (p, k) {
        var abertos = (lojasComServico("").filter(function (x) { return x.loja.id === p.loja_id; })[0] || {}).servicos || [];
        return '<li style="margin:6px 0"><div class="linha" style="gap:6px"><span><b>' + esc(nomeLoja(p)) + "</b>" + (paradaFeita(p, r) ? ' <span class="selo bom">✔ feita</span>' : "") + "</span>" + botoesParada(k, ps.length, null, 1) + "</div>" +
          '<div class="peq mudo">' + esc(enderecoLoja(p)) + "</div>" +
          abertos.map(function (sv) { return '<div class="peq" style="display:flex;gap:6px;align-items:center;margin:2px 0">' + A.seloCategoria(sv.categoria) + " <span>" + esc(resumoServ(sv)) + '</span> <button class="peq" type="button" data-sfeito="' + sv.id + '">✔ Já feito</button></div>'; }).join("") + "</li>";
      }).join("") + '</ol><div class="peq mudo">≈ ' + A.numero(G.comprimento(partida, ps.filter(G.temLocal), false) * G.FATOR_ESTRADA, 0) + " km</div>" : '<div class="aviso">Sem paradas: para apagar a rota inteira, use “Apagar” na lista.</div>';
      $$("[data-pmv]", el).forEach(function (b) { b.onclick = function () { var a = b.dataset.pmv.split(":"), i = Number(a[1]), k = i + Number(a[2]); if (k < 0 || k >= ps.length) return; var t = ps[i]; ps[i] = ps[k]; ps[k] = t; desenhar(); }; });
      $$("[data-prm]", el).forEach(function (b) { b.onclick = function () { ps.splice(Number(b.dataset.prm.split(":")[1]), 1); desenhar(); }; });
      $$("[data-sfeito]", el).forEach(function (b) { b.onclick = function () { marcarFeito(b.dataset.sfeito).then(function (n) { if (n) { desenhar(); desenharSalvas(); } }).catch(falhou); }; });
      $("#ep-ok", el).disabled = !ps.length;
    }
    desenhar();
    $("#ep-ok", el).onclick = function () {
      var b = this; A.ocupado(b, true, "Salvando...");
      q(sb.from("rotas").update({ paradas: ps, km: Math.round(G.comprimento(partida, ps.filter(G.temLocal), false) * G.FATOR_ESTRADA * 10) / 10 }).eq("id", r.id).select().single())
        .then(function (n) {
          trocar(S.rotas, n); j.fechar(); desenharSalvas(); A.avisar("Rota atualizada", "ok");
          var f = porId(S.func, n.funcionario_id);
          if (f && f.telefone) A.janela("<p>A ordem nova já aparece no app de " + esc(f.nome) + '. Quer avisar pelo WhatsApp?</p><div class="acoes"><a class="botao zap" target="_blank" rel="noopener" href="' +
            esc(A.linkZap(f.telefone, msgRota(n))) + '">📲 Enviar a rota atualizada</a></div>', { titulo: "Rota atualizada" });
        }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
  }
  // loja da rota já atendida: serviço dela concluído depois que a rota foi criada e nada mais aberto
  function paradaFeita(p, r) {
    if (!p.loja_id) return false;
    var feito = false, aberto = false;
    S.serv.forEach(function (x) {
      var o = porId(S.obras, x.obra_id);
      if (!o || o.loja_id !== p.loja_id) return;
      if (x.status === "aberto" || x.status === "em_andamento") aberto = true;
      else if ((x.status === "concluido" || x.status === "aguardando") && x.concluido_em && x.concluido_em >= r.criado_em) feito = true;
    });
    return feito && !aberto;
  }
  function desenharSalvas() {
    var c = $("#rt-salvas");
    if (!c) return;
    if (!S.rotas.length) { c.innerHTML = '<div class="cartao vazio">Nenhuma rota salva.</div>'; return; }
    c.innerHTML = S.rotas.slice(0, 60).map(function (r) {
      var f = porId(S.func, r.funcionario_id), pend = (r.paradas || []).filter(function (p) { return !paradaFeita(p, r); });
      var links = G.linksGoogle(r.partida && G.temLocal(r.partida) ? r.partida : null, pend, false), feitas = (r.paradas || []).length - pend.length;
      return '<div class="cartao"' + (!pend.length ? ' style="opacity:.75"' : "") + '><div class="linha"><h3>' + esc(r.nome) + "</h3>" + (r.data ? '<span class="selo">📅 ' + A.dataSimples(r.data) + "</span>" : "") +
        (!pend.length ? '<span class="selo bom">✅ concluída</span>' : feitas ? '<span class="selo atencao">✔ ' + feitas + " de " + (r.paradas || []).length + " feitas</span>" : "") +
        '<span class="dir mudo peq">' + (r.paradas || []).length + " paradas" + (r.km ? " · ≈ " + A.numero(r.km, 0) + " km" : "") + "</span></div>" +
        '<div class="peq">' + (f ? "👷 " + esc(f.nome) : '<span class="mudo">sem funcionário</span>') + " · " +
        (r.paradas || []).map(function (p) { var t = esc(p.codigo || p.nome); return paradaFeita(p, r) ? "<s>" + t + "</s> ✔" : t; }).join(" → ") +
        (feitas ? ' <span class="mudo">(as feitas saíram do app do funcionário e estão em <a href="#executados">✅ Executados</a>)</span>' : "") + "</div>" +
        '<div class="acoes">' + links.map(function (u, k) { return '<a class="botao peq" target="_blank" rel="noopener" href="' + esc(u) + '">🗺 Google Maps' + (links.length > 1 ? " " + (k + 1) : "") + "</a>"; }).join("") +
        (f && f.telefone ? '<a class="botao peq zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(f.telefone, msgRota(r))) + '">📲 WhatsApp</a>' : "") +
        '<button class="peq" data-rota-comp="' + r.id + '">📤 Compartilhar</button><button class="peq" data-rota-ed="' + r.id + '">✏️ Editar paradas</button>' +
        '<button class="peq perigo" data-apagar-rota="' + r.id + '">Apagar</button></div></div>';
    }).join("");
    $$("[data-rota-comp]", c).forEach(function (b) {
      b.onclick = function () { var r = porId(S.rotas, b.dataset.rotaComp); if (r) A.compartilhar({ titulo: r.nome, texto: msgRota(r, true) }); };
    });
    $$("[data-rota-ed]", c).forEach(function (b) { b.onclick = function () { editarParadas(porId(S.rotas, b.dataset.rotaEd)); }; });
    $$("[data-apagar-rota]", c).forEach(function (b) {
      b.onclick = function () {
        if (!A.confirmar("Apagar esta rota?")) return;
        q(sb.from("rotas").delete().eq("id", b.dataset.apagarRota)).then(function () { tirar(S.rotas, b.dataset.apagarRota); desenharSalvas(); }).catch(falhou);
      };
    });
  }

  // =================================================================
  // EQUIPE (funcionários e links)
  // =================================================================
  function msgLink(f) {
    return "Olá, " + f.nome.split(" ")[0] + "! Este é o seu link do app da *AGE Elétrica e Pintura*.\n\n" +
      "Por ele você vê seus serviços, registra a CHEGADA, as FOTOS do serviço e a SAÍDA (com foto e GPS) e envia o relatório com os materiais.\n\n" +
      linkFunc(f) + "\n\nDica: abra o link no navegador e use \"Adicionar à tela inicial\". Não passe este link para ninguém.";
  }

  // 👕 uniforme: números de cada um e total por tamanho (para encomendar)
  function uniformeTxt(f) {
    var p = [];
    if (f.tam_camisa) p.push("camisa " + f.tam_camisa); if (f.tam_calca) p.push("calça " + f.tam_calca); if (f.tam_calcado) p.push("calçado " + f.tam_calcado); if (f.tam_obs) p.push(f.tam_obs);
    return p.join(" · ");
  }
  function janelaUniformes() {
    var L = S.func.filter(function (f) { return f.ativo; });
    function total(campo) {
      var m = {}; L.forEach(function (f) { var t = String(f[campo] || "").trim().toUpperCase(); if (t) m[t] = (m[t] || 0) + 1; });
      var ks = Object.keys(m).sort(function (x, y) { var nx = Number(x), ny = Number(y); return isNaN(nx) || isNaN(ny) ? x.localeCompare(y, "pt-BR", { numeric: true }) : nx - ny; });
      return ks.length ? ks.map(function (k) { return m[k] + "× " + k; }).join(", ") : "—";
    }
    var faltam = L.filter(function (f) { return !f.tam_camisa || !f.tam_calca || !f.tam_calcado; });
    var texto = "*Uniforme da equipe AGE*\n\n" + L.map(function (f) { return "• " + f.nome + ": camisa " + (f.tam_camisa || "?") + " · calça " + (f.tam_calca || "?") + " · calçado " + (f.tam_calcado || "?") + (f.tam_obs ? " · " + f.tam_obs : ""); }).join("\n") +
      "\n\n*Total para encomendar* (" + L.length + " pessoas)\nCamisas: " + total("tam_camisa") + "\nCalças: " + total("tam_calca") + "\nCalçados: " + total("tam_calcado");
    var j = A.janela(L.length ? '<table class="tabela"><thead><tr><th>Nome</th><th>Camisa</th><th>Calça</th><th>Calçado</th><th>Outros</th></tr></thead><tbody>' +
      L.map(function (f) { return "<tr><td>" + esc(f.nome) + "</td><td>" + esc(f.tam_camisa || "—") + "</td><td>" + esc(f.tam_calca || "—") + "</td><td>" + esc(f.tam_calcado || "—") + "</td><td>" + esc(f.tam_obs || "") + "</td></tr>"; }).join("") + "</tbody></table>" +
      '<div class="aviso ok"><b>Total para encomendar (' + L.length + " pessoas)</b><br>Camisas: " + esc(total("tam_camisa")) + "<br>Calças: " + esc(total("tam_calca")) + "<br>Calçados: " + esc(total("tam_calcado")) + "</div>" +
      (faltam.length ? '<div class="aviso">Faltam números de: ' + esc(faltam.map(function (f) { return f.nome.split(" ")[0]; }).join(", ")) + ". Toque em Editar no cadastro de cada um.</div>" : "") +
      '<div class="acoes"><button id="un-copiar">📋 Copiar lista (WhatsApp)</button><a class="botao zap" id="un-zap" target="_blank" rel="noopener" href="' + esc(A.linkZap("", texto).replace("https://wa.me/55?", "https://wa.me/?")) + '">📲 Enviar no WhatsApp</a></div>' : '<p class="mudo">Nenhum funcionário ativo.</p>', { titulo: "👕 Uniformes da equipe", larga: true });
    var b = j.el.querySelector("#un-copiar"); if (b) b.onclick = function () { copiar(texto.replace(/\*/g, "")); };
  }

  function verEquipe(c) {
    c.innerHTML = '<div class="cab-secao"><h2>Equipe</h2><span><button id="be-extrato" title="Lê o extrato do banco (PDF) e lança os Pix enviados como pagamentos da equipe">🏦 Ler extrato do banco</button> <button id="be-unif" title="Números de camisa, calça e calçado da equipe, com o total por tamanho para encomendar">👕 Uniformes</button> <button class="prim" id="be-novo">+ Novo funcionário</button></span></div>' +
      (S.func.length ? S.func.map(function (f) {
        return '<div class="cartao"' + (f.ativo ? "" : ' style="opacity:.6"') + '><div class="linha"><h3>' + (f.numero ? '<span class="selo">Nº ' + esc(String(f.numero).padStart(2, "0")) + "</span> " : "") + esc(f.nome) + "</h3>" +
          '<span class="selo ' + (f.area === "ambos" ? "" : f.area) + '">' + esc(A.AREA[f.area]) + "</span>" + (f.ativo ? "" : '<span class="selo critico">desativado</span>') + seloFuncao(f) + seloCnh(f) + seloExperiencia(f) + (window.AGE_DOCSEQ ? window.AGE_DOCSEQ.selos(f) : "") +
          '<span class="dir peq mudo">' + esc(f.telefone || "sem telefone") + (f.email ? " · " + esc(f.email) : "") + "</span></div>" +
          (uniformeTxt(f) ? '<div class="peq mudo" style="margin:2px 0 4px">👕 ' + esc(uniformeTxt(f)) + "</div>" : "") +
          (f.ativo ? '<div class="acoes"><button class="peq" data-copiar="' + f.id + '">🔗 Copiar link</button>' +
            (f.telefone ? '<a class="botao peq zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(f.telefone, msgLink(f))) + '">📲 Enviar link</a>' : "") +
            (f.email ? '<a class="botao peq" href="mailto:' + esc(f.email) + "?subject=" + encodeURIComponent("Seu link do app da AGE") + "&body=" + encodeURIComponent(msgLink(f).replace(/\*/g, "")) + '">✉ Enviar por e-mail</a>' : "") +
            '<button class="peq" data-editar="' + f.id + '">Editar</button>' + (window.AGE_DOCSEQ ? '<button class="peq" data-docs="' + f.id + '" title="Exames médicos, cursos e certificados; liberar para trabalhar">📂 Documentos</button>' : "") + botaoPagtos(f) + '<button class="peq perigo" data-bloq="' + f.id + '" title="Desativa: não recebe mais serviço e o link dele para de funcionar">🚫 Bloquear</button></div>' : '<div class="acoes"><button class="peq" data-bloq="' + f.id + '">✅ Reativar</button><button class="peq" data-editar="' + f.id + '">Editar / apagar</button>' + botaoPagtos(f) + "</div>") + "</div>";
      }).join("") : '<div class="cartao vazio">Cadastre o primeiro funcionário.</div>') +
      '<p class="mudo peq">Cada funcionário tem um link próprio e secreto. Se alguém perder o celular ou sair da empresa, use “Editar” → “Gerar novo link” ou desative: o link antigo para de funcionar na hora.</p>' +
      '<div class="acoes"><button class="peq" id="be-aud">🔎 Auditoria de área e função</button></div>' +
      htmlCandidatos();
    $("#be-aud").onclick = function () { janelaAuditoriaFunc(null); };
    $("#be-novo").onclick = function () { editarFunc(null); };
    carregarExperiencias(c);
    if (!S.funcaoLida) { S.funcaoLida = true; carregarFuncoes().then(function () { if (c.isConnected && Object.keys(S.funcao || {}).length) verEquipe(c); }); }
    $("#be-unif").onclick = janelaUniformes;
    if ($("#be-extrato")) $("#be-extrato").onclick = function () { window.AGE_PAG.escolherExtrato(P); };
    ligarCandidatos(c);
    $$("[data-copiar]", c).forEach(function (b) { b.onclick = function () { copiar(linkFunc(porId(S.func, b.dataset.copiar))); }; });
    $$("[data-editar]", c).forEach(function (b) { b.onclick = function () { editarFunc(b.dataset.editar); }; });
    $$("[data-docs]", c).forEach(function (b) { b.onclick = function () { window.AGE_DOCSEQ.abrir(P, porId(S.func, b.dataset.docs), function () { if (c.isConnected) verEquipe(c); }); }; });
    if (window.AGE_DOCSEQ && !S.docsLidos) { S.docsLidos = true; window.AGE_DOCSEQ.carregar(P).then(function () { if (c.isConnected) verEquipe(c); }); }
    // 🚫 Bloquear / ✅ Reativar (campo "ativo": inativo não recebe serviço novo, some das listas de escolha e o link para de funcionar)
    $$("[data-bloq]", c).forEach(function (b) {
      b.onclick = function () {
        var f = porId(S.func, b.dataset.bloq); if (!f) return;
        var abertos = S.serv.filter(function (s) { return s.funcionario_id === f.id && (s.status === "aberto" || s.status === "em_andamento"); }).length;
        var msg = f.ativo ? "Bloquear " + f.nome + "?\n\n• Não recebe mais serviço (some da lista de escolha e dos envios automáticos).\n• O link dele para de funcionar na hora.\n" + (abertos ? "• Ele tem " + abertos + " serviço(s) em aberto: continuam ligados a ele; escolha outro funcionário na janela de cada serviço.\n" : "") + "\nVocê pode reativar quando quiser." : "Reativar " + f.nome + "? Ele volta a receber serviços e o link dele volta a funcionar.";
        if (!A.confirmar(msg)) return;
        A.ocupado(b, true, "Salvando...");
        q(sb.from("funcionarios").update({ ativo: !f.ativo }).eq("id", f.id).select().single()).then(function (n) { trocar(S.func, n); A.avisar(n.ativo ? "✅ Funcionário reativado." : "🚫 Funcionário bloqueado.", "ok"); rota(); })
          .catch(function (e) { A.ocupado(b, false); falhou(e); });
      };
    });
    $$("[data-pagtos]", c).forEach(function (b) { b.onclick = function () { window.AGE_PAG.extrato(porId(S.func, b.dataset.pagtos), P); }; });
  }
  // 💰 comprovantes e fechamento do funcionário (semana, quinzena, mês) com o total do mês corrente no botão
  function botaoPagtos(f) {
    if (!window.AGE_PAG || S.semPag) return "";
    var hoje = new Date(), ini = new Date(hoje.getFullYear(), hoje.getMonth(), 1), tot = 0;
    (S.pag || []).forEach(function (p) { if (p.funcionario_id === f.id && p.tipo !== "reembolso" && new Date(p.pago_em) >= ini) tot += Number(p.valor) || 0; });
    return '<button class="peq" data-pagtos="' + f.id + '" title="Comprovantes de pagamento e adiantamento, e o fechamento da semana, quinzena e mês">💰 Pagamentos' + (tot ? " · " + A.dinheiro(tot) + " no mês" : "") + "</button>";
  }

  // ---------- candidatos que se cadastraram no site ("Trabalhe com a gente") ----------
  var FUNCOES_CAND = { pintor: "Pintor", ajudante_pintura: "Ajudante de pintura", eletricista: "Eletricista", ajudante_eletrica: "Ajudante de eletricista", cordeiro: "Cordeiro / alpinista (cadeirinha)", limpeza_vidros: "Limpeza de vidros em altura" };
  var SIT_CAND = { novo: "🆕 Novo", contato: "💬 Conversando", entrevista: "📅 Entrevista / teste", contratado: "✅ Contratado", descartado: "🚫 Não serve agora" };
  var filtroCand = "abertos";
  function htmlCandidatos() {
    if (S.semCand) return '<hr class="sep"><h3>👷 Candidatos do site</h3><div class="aviso peq">Para receber os cadastros do “Trabalhe com a gente” do site, rode no Supabase o <b>supabase.sql</b> atualizado (bloco “Candidatos”) e depois <code>notify pgrst, \'reload schema\';</code></div>';
    var ls = S.cand.filter(function (x) { return filtroCand === "todos" || (filtroCand === "abertos" ? x.situacao !== "descartado" && x.situacao !== "contratado" : x.situacao === filtroCand); });
    var novos = S.cand.filter(function (x) { return x.situacao === "novo"; }).length;
    var link = sitePintura() + "#trabalhe";
    return '<hr class="sep"><div class="cab-secao"><h3 style="margin:0">👷 Candidatos do site' + (novos ? ' <span class="selo critico">' + novos + " novo" + (novos > 1 ? "s" : "") + "</span>" : "") + '</h3>' +
      '<span><button class="peq" id="cd-link">🔗 Copiar link da vaga</button> <button class="peq zap" id="cd-divulgar">📣 Divulgar a vaga</button></span></div>' +
      '<div class="filtros">' + [["abertos", "Em aberto"], ["novo", "🆕 Novos"], ["entrevista", "📅 Entrevista"], ["contratado", "✅ Contratados"], ["descartado", "🚫 Não serve"], ["todos", "Todos"]].map(function (f) {
        return '<button class="peq ' + (filtroCand === f[0] ? "prim" : "") + '" data-cdf="' + f[0] + '">' + f[1] + "</button>"; }).join("") + "</div>" +
      (ls.length ? ls.map(function (x) {
        // o site grava sempre um envio novo (quem não fez login não altera cadastro): junta os do mesmo número
        var mesmos = S.cand.filter(function (y) { return y.whatsapp === x.whatsapp; }).sort(function (a, b) { return String(a.criado_em).localeCompare(String(b.criado_em)); });
        var outro = mesmos.length > 1 ? (mesmos[0].id === x.id ? '<span class="selo atencao">📨 ' + mesmos.length + " envios deste número</span>" :
          '<span class="selo atencao">📨 reenvio · 1º envio em ' + esc(A.dataSimples(String(mesmos[0].criado_em).slice(0, 10))) + " (" + esc(SIT_CAND[mesmos[0].situacao] || mesmos[0].situacao) + ")</span>") : "";
        return '<div class="cartao"><div class="linha"><h3 style="margin:0">' + esc(x.nome) + "</h3>" + outro + (x.funcoes || []).map(function (f) { return '<span class="selo">' + esc(FUNCOES_CAND[f] || f) + "</span>"; }).join("") +
          (x.nrs || []).map(function (n) { return '<span class="selo bom">' + esc(n.toUpperCase().replace("NR", "NR-")) + "</span>"; }).join("") + '<span class="dir peq mudo">' + esc(A.dataSimples(String(x.criado_em).slice(0, 10))) + "</span></div>" +
          '<div class="peq mudo">' + esc([x.cidade, x.experiencia && "experiência: " + x.experiencia, x.disponibilidade].filter(Boolean).join(" · ")) + "</div>" +
          (x.obs ? '<div class="peq">' + esc(x.obs) + "</div>" : "") + (x.notas ? '<div class="peq">📝 ' + esc(x.notas) + "</div>" : "") +
          '<div class="acoes"><a class="botao peq zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(x.whatsapp, "Olá, " + String(x.nome).split(" ")[0] + "! Aqui é da " + ((A.CFG.EMPRESA || {}).nome || "AGE") + ". Recebemos seu cadastro no site para a vaga. Podemos conversar?")) + '">💬 ' + esc(x.whatsapp) + "</a>" +
          '<select class="peq" data-cds="' + x.id + '">' + Object.keys(SIT_CAND).map(function (k) { return '<option value="' + k + '"' + (k === x.situacao ? " selected" : "") + ">" + SIT_CAND[k] + "</option>"; }).join("") + "</select>" +
          '<button class="peq" data-cdn="' + x.id + '">📝 Anotar</button>' + (x.situacao === "contratado" && !S.func.some(function (f) { return A.soDigitos(f.telefone).slice(-9) === String(x.whatsapp).slice(-9); }) ? '<button class="peq prim" data-cdc="' + x.id + '">➕ Cadastrar na equipe</button>' : "") + "</div></div>";
      }).join("") : '<div class="cartao vazio peq">Nenhum candidato neste filtro. Divulgue o link da vaga (botão 📣) em grupos de WhatsApp e Facebook da sua região.</div>') +
      '<p class="mudo peq">Link do formulário: <a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(link) + "</a></p>";
  }
  function sitePintura() { return (A.CFG.EMPRESA && A.CFG.EMPRESA.sitePintura) || new URL("../site/", location.href).href; }
  function ligarCandidatos(c) {
    var link = sitePintura() + "#trabalhe";
    if ($("#cd-link", c)) $("#cd-link", c).onclick = function () { copiar(link); };
    if ($("#cd-divulgar", c)) $("#cd-divulgar", c).onclick = function () {
      A.compartilhar({ titulo: "Vaga AGE", texto: "👷 *A " + ((A.CFG.EMPRESA || {}).nome || "AGE") + " está contratando!*\n*Vagas temporárias, por obra* (diária ou empreitada pelo período do serviço) para pintor, ajudante de pintura, eletricista, ajudante e profissional de cadeirinha (acesso por corda / limpeza de vidros em altura) em BH e região.\n\nCadastre-se aqui: " + link });
    };
    $$("[data-cdf]", c).forEach(function (b) { b.onclick = function () { filtroCand = b.dataset.cdf; verEquipe(c); }; });
    $$("[data-cds]", c).forEach(function (s) {
      s.onchange = function () { q(sb.from("candidatos").update({ situacao: s.value, atualizado_em: new Date().toISOString() }).eq("id", s.dataset.cds).select().single()).then(function (n) { trocar(S.cand, n); verEquipe(c); }).catch(falhou); };
    });
    $$("[data-cdn]", c).forEach(function (b) {
      b.onclick = function () {
        var x = porId(S.cand, b.dataset.cdn), t = window.prompt("Anotação sobre " + x.nome + ":", x.notas || "");
        if (t === null) return;
        q(sb.from("candidatos").update({ notas: t.trim() || null, atualizado_em: new Date().toISOString() }).eq("id", x.id).select().single()).then(function (n) { trocar(S.cand, n); verEquipe(c); }).catch(falhou);
      };
    });
    $$("[data-cdc]", c).forEach(function (b) {
      b.onclick = function () {
        var x = porId(S.cand, b.dataset.cdc), fs = x.funcoes || [];
        var el = editarFunc(null);
        $("#ef-nome", el).value = x.nome; $("#ef-tel", el).value = x.whatsapp;
        var ele = fs.some(function (f) { return /eletric/.test(f); }), pin = fs.some(function (f) { return !/eletric/.test(f); });
        $("#ef-area", el).value = ele && pin ? "ambos" : ele ? "eletrica" : "pintura";
      };
    });
  }

  // ação perigosa: pede a SENHA DE LOGIN do painel (a mesma de entrar) antes de executar. fazer() devolve uma promessa.
  function confirmarComSenha(titulo, avisoHtml, rotuloBotao, fazer) {
    var j = A.janela(avisoHtml + '<label for="cs-senha">Digite a sua senha do painel para confirmar</label><input id="cs-senha" type="password" autocomplete="current-password" maxlength="100"><div id="cs-msg"></div>' +
      '<div class="acoes"><button class="perigo" id="cs-ok">' + esc(rotuloBotao) + '</button><button id="cs-cancelar">Cancelar</button></div>', { titulo: titulo, semRascunho: true });
    var el = j.el;
    $("#cs-cancelar", el).onclick = function () { j.fechar(); };
    function erro(m) { $("#cs-msg", el).innerHTML = '<div class="aviso erro">' + esc(m) + "</div>"; }
    $("#cs-senha", el).addEventListener("keydown", function (ev) { if (ev.key === "Enter") $("#cs-ok", el).click(); });
    $("#cs-ok", el).onclick = function () {
      var senha = $("#cs-senha", el).value, b = this; if (!senha) { erro("Digite a senha para confirmar."); return; }
      A.ocupado(b, true, "Conferindo...");
      sb.auth.getSession().then(function (r) {
        var se = r.data && r.data.session, email = se && se.user && se.user.email;
        if (!email) throw new Error("Sua sessão expirou. Entre de novo.");
        return sb.auth.signInWithPassword({ email: email, password: senha });
      }).then(function (x) {
        if (x.error) throw new Error(/Invalid login/i.test(x.error.message || "") ? "Senha errada. Nada foi apagado." : A.msgErro(x.error));
        j.fechar(); return fazer();
      }).catch(function (e) { A.ocupado(b, false); erro(A.msgErro(e)); });
    };
    setTimeout(function () { $("#cs-senha", el).focus(); }, 50);
  }
  // 🔀 junta dois cadastros da mesma pessoa: ponto, relatórios, pagamentos, rotas, serviços e km vão para o cadastro que fica; o repetido é apagado (pede a senha)
  function juntarFunc(f, janelaEdicao) {
    var outros = S.func.filter(function (x) { return x.id !== f.id; });
    if (!outros.length) { A.avisar("Não há outro funcionário para juntar.", "erro"); return; }
    var jj = A.janela('<p>Tudo de <b>' + esc(f.nome) + '</b> (ponto, relatórios, pagamentos, rotas, serviços) passa para o cadastro que você escolher, e <b>este cadastro é apagado</b>. Não tem volta.</p>' +
      '<label for="jf-para">Cadastro que FICA</label><select id="jf-para"><option value="">— escolha —</option>' + outros.map(function (x) { return '<option value="' + x.id + '">' + esc(x.nome) + (x.telefone ? " · " + esc(x.telefone) : "") + (x.ativo ? "" : " (desativado)") + "</option>"; }).join("") + "</select>" +
      '<p class="mudo peq">Os dados do cadastro que fica não mudam (telefone, Pix, diária, link). Só preenche o que estiver vazio nele.</p><div id="jf-msg"></div>' +
      '<div class="acoes"><button class="perigo" id="jf-ok">Continuar</button><button id="jf-cancelar">Cancelar</button></div>', { titulo: "🔀 Juntar funcionários", semRascunho: true });
    var el = jj.el;
    $("#jf-cancelar", el).onclick = function () { jj.fechar(); };
    $("#jf-ok", el).onclick = function () {
      var para = $("#jf-para", el).value; if (!para) { $("#jf-msg", el).innerHTML = '<div class="aviso erro">Escolha o cadastro que fica.</div>'; return; }
      var alvo = porId(S.func, para); jj.fechar();
      confirmarComSenha("🔀 Juntar funcionários", "<p><b>" + esc(f.nome) + "</b> será juntado em <b>" + esc(alvo.nome) + "</b> e apagado.</p>", "Juntar e apagar", function () {
        return q(sb.rpc("juntar_funcionarios", { p_de: f.id, p_para: para })).then(function () {
          if (janelaEdicao) janelaEdicao.fechar();
          A.avisar("Juntado em " + alvo.nome, "ok");
          return carregarBase().then(function () { rota(); });
        }).catch(function (e) {
          var m = A.msgErro(e);
          A.avisar(/juntar_funcionarios|schema cache|does not exist|PGRST202/i.test(m) ? "Rode o supabase.sql no Supabase (função juntar_funcionarios) para poder juntar." : m, "erro");
        });
      });
    };
  }
  // CNH do motorista: "ok" | "vence" (até 30 dias) | "vencida" | "sem" (não é motorista)
  function hojeISO() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function estadoCnh(f) {
    if (!f || !f.motorista) return { k: "sem" };
    var v = f.cnh_validade ? String(f.cnh_validade).slice(0, 10) : "", h = hojeISO();
    if (!v || v < h) return { k: "vencida", v: v };
    var dias = Math.round((new Date(v + "T12:00:00") - new Date(h + "T12:00:00")) / 86400000);
    return { k: dias <= 30 ? "vence" : "ok", v: v, dias: dias };
  }
  // lê o texto da CNH (foto ou PDF) e devolve só o que achou com segurança: { numero, categoria, validade (aaaa-mm-dd) }
  function lerCnh(texto) {
    var t = String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase(), r = {}, ano = new Date().getFullYear();
    function dataDe(s) {
      var m = /(\d{2})\s*[\/.\-]\s*(\d{2})\s*[\/.\-]\s*(\d{4})/.exec(s);
      if (!m || +m[1] < 1 || +m[1] > 31 || +m[2] < 1 || +m[2] > 12 || +m[3] < 2000 || +m[3] > ano + 12) return "";
      return m[3] + "-" + m[2] + "-" + m[1];
    }
    // a validade é a data mais distante da CNH (nascimento, 1ª habilitação e emissão são sempre anteriores); nunca pegar "a primeira data depois do rótulo" (em alguns modelos a emissão vem antes)
    (t.match(/\d{2}\s*[\/.\-]\s*\d{2}\s*[\/.\-]\s*\d{4}/g) || []).forEach(function (d) { var x = dataDe(d); if (x && x > (r.validade || "")) r.validade = x; });
    // nº do registro: 11 dígitos com os 2 dígitos verificadores corretos (o rótulo costuma sair borrado na foto; o código de segurança e outros números não passam na conferência)
    function registroOk(n) {
      var d = n.split("").map(Number), v = 0, i, dsc = 0, d1, d2;
      for (i = 0; i < 9; i++) v += d[i] * (9 - i);
      d1 = v % 11; if (d1 >= 10) { d1 = 0; dsc = 2; }
      v = 0; for (i = 0; i < 9; i++) v += d[i] * (1 + i);
      d2 = (v % 11) - dsc; if (d2 < 0) d2 += 11; if (d2 >= 10) d2 = 0;
      return d1 === d[9] && d2 === d[10];
    }
    var cand = (t.match(/(?:^|\D)(\d{11})(?!\d)/g) || []).map(function (x) { return x.replace(/\D/g, ""); }).filter(registroOk);
    if (cand.length) {
      r.numero = cand[0];
      var apos = t.slice(t.indexOf(cand[0]) + 11, t.indexOf(cand[0]) + 30), mc = /^[\s|\]\[!]*\b(ACC|AB|AC|AD|AE|A|B|C|D|E)\b/.exec(apos);   // modelo novo: a categoria vem na mesma linha, logo depois do nº
      if (mc) r.categoria = mc[1];
    }
    // categoria: "CAT. HAB. B" ou, na foto, a letra solta na caixa abaixo do rótulo ("| B |")
    var c = /CAT\.?\s*HAB\.?[^A-Z0-9]{0,6}(ACC|AB|AC|AD|AE|A|B|C|D|E)(?![A-Z0-9])/.exec(t);
    if (c) r.categoria = c[1];
    else if (!r.categoria) {
      var ic = t.search(/C[A-Z]{1,2}\s*[.,]?\s*H[A-Z]{1,3}/), bloco = ic >= 0 ? t.slice(ic, ic + 140) : "", caixas = [], mm, re = /\|\s*(AB|AC|AD|AE|A|B|C|D|E)\s*\|/g;
      while ((mm = re.exec(bloco))) caixas.push(mm[1]);
      if (caixas.length === 1) r.categoria = caixas[0];
    }
    return r;
  }
  window.AGE_LER_CNH = lerCnh;
  // lê as caixas da CNH pela posição do rótulo (a letra da categoria e as observações são pequenas demais para o OCR da página inteira)
  function lerCnhCaixas(img) {
    var T = window.Tesseract, B = "https://cdn.jsdelivr.net/npm/", out = {}, w = null, bmp = null;
    if (!T || !window.createImageBitmap) return Promise.resolve(out);
    function recorta(x0, y0, x1, y1, k) {
      x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(bmp.width, Math.round(x1)); y1 = Math.min(bmp.height, Math.round(y1));
      var cv = document.createElement("canvas"); cv.width = Math.max(1, (x1 - x0) * k); cv.height = Math.max(1, (y1 - y0) * k);
      var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, x0, y0, x1 - x0, y1 - y0, 0, 0, cv.width, cv.height);
      return new Promise(function (ok) { cv.toBlob(ok, "image/png"); });
    }
    function semA(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase(); }
    function palavras(r) {
      var ps = []; ((r.data && r.data.blocks) || []).forEach(function (bl) { (bl.paragraphs || []).forEach(function (pa) { (pa.lines || []).forEach(function (l) { (l.words || []).forEach(function (x) { ps.push(x); }); }); }); });
      return ps;
    }
    function ler(blob, psm) { return w.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: "" }).then(function () { return w.recognize(blob); }).then(function (r) { return String(r.data.text || ""); }); }
    // tenta uma lista de recortes até um servir
    function primeiro(lista, serve) {
      return lista.reduce(function (pr, it) {
        return pr.then(function (ok) { if (ok) return ok; return recorta.apply(null, it.c).then(function (b) { return ler(b, it.psm); }).then(serve); });
      }, Promise.resolve(null));
    }
    // vários recortes: só vale a letra que 2 leituras diferentes deram igual (uma leitura só pode estar errada)
    function votos(lista, serve) {
      var cont = {};
      return lista.reduce(function (pr, it) {
        return pr.then(function () { return recorta.apply(null, it.c).then(function (b) { return ler(b, it.psm); }).then(function (t) { var v = serve(t); if (v) cont[v] = (cont[v] || 0) + 1; }); });
      }, Promise.resolve()).then(function () {
        var k = Object.keys(cont).sort(function (a, b2) { return cont[b2] - cont[a]; });
        return k.length && cont[k[0]] >= 2 && (k.length === 1 || cont[k[0]] > cont[k[1]]) ? k[0] : null;
      });
    }
    return T.createWorker("por", 1, { workerPath: B + "tesseract.js@5.1.1/dist/worker.min.js", corePath: B + "tesseract.js-core@5.1.1", langPath: B + "@tesseract.js-data/por@1.0.0/4.0.0_best_int" })
      .then(function (wk) { w = wk; return createImageBitmap(img); })
      .then(function (bm) {
        bmp = bm;
        var cat = null, obs = null, hab = null;
        // acha os rótulos pela posição; se a 1ª leitura não pegar, tenta outros modos
        return ["11", "12", "6"].reduce(function (pr, psm) {
          return pr.then(function () {
            if (cat && obs) return;
            return w.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: "" }).then(function () { return w.recognize(img, {}, { blocks: true }); }).then(function (r) {
              var pals = palavras(r);
              pals.forEach(function (x) {
                var t = semA(x.text);
                if (!cat && /^CA[A-Z][.,]HA[A-Z][.,]*$/.test(t)) cat = x;
                // rótulo em duas palavras ("CAT." + "HAB"): só vale com "HAB" logo à direita, na mesma linha
                if (!cat && /^CAT[.,]?$/.test(t) && pals.some(function (y) { var dy = Math.abs(y.bbox.y0 - x.bbox.y0), dx = y.bbox.x0 - x.bbox.x1; return /^HAB/.test(semA(y.text)) && dy < (x.bbox.y1 - x.bbox.y0) && dx > -5 && dx < (x.bbox.x1 - x.bbox.x0) * 3; })) cat = x;
                if (!obs && /^OBSERVA/.test(t)) obs = x;
                if (!hab && /^HABILITA/.test(t) && x.bbox.y0 > bmp.height * 0.3 && x.bbox.x0 > bmp.width * 0.5) hab = x;   // só o "1ª HABILITAÇÃO" do modelo antigo (o título do topo não serve)
              });
            });
          });
        }, Promise.resolve()).then(function () {
          var pr = Promise.resolve();
          // rótulo CAT.HAB. ilegível: na CNH ele fica acima e à direita de "1ª HABILITAÇÃO" (posição medida no modelo padrão)
          if (!cat && hab) { var wh = Math.max(40, hab.bbox.x1 - hab.bbox.x0), y1c = hab.bbox.y0 - wh * 0.65; cat = { bbox: { x0: hab.bbox.x0 + wh * 1.29, x1: hab.bbox.x0 + wh * 2.07, y0: y1c - wh * 0.14, y1: y1c } }; }
          if (cat) {
            var h = Math.max(10, cat.bbox.y1 - cat.bbox.y0), wd = Math.max(h * 2, cat.bbox.x1 - cat.bbox.x0), x0 = cat.bbox.x0 - wd * 0.15, x1 = cat.bbox.x1 + wd * 0.15, y = cat.bbox.y1;
            pr = pr.then(function () {
              var cx = (cat.bbox.x0 + cat.bbox.x1) / 2 - wd * 0.1;
              return votos([{ c: [cx - wd * 0.28, y + h * 0.6, cx + wd * 0.28, y + h * 2.8, 4], psm: "10" }, { c: [cx - wd * 0.28, y + h * 0.6, cx + wd * 0.28, y + h * 2.8, 4], psm: "7" }, { c: [x0, y + h * 0.4, x1, y + h * 3.2, 3], psm: "7" }, { c: [x0, y + h * 0.2, x1, y + h * 4, 3], psm: "10" }, { c: [x0 + wd * 0.2, y + h * 0.6, x1 - wd * 0.2, y + h * 3, 4], psm: "10" }], function (t) {
                var l = t.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^8$/, "B"); return /^(ACC|AB|AC|AD|AE|A|B|C|D|E)$/.test(l) ? l : null;
              });
            }).then(function (c) { if (c) out.categoria = c; });
          }
          if (obs) {
            var ho = Math.max(10, obs.bbox.y1 - obs.bbox.y0), xo = obs.bbox.x0, yo = obs.bbox.y1;
            pr = pr.then(function () {
              return primeiro([{ c: [xo - ho * 0.9, yo + ho * 1.6, xo + ho * 7, yo + ho * 3.7, 3], psm: "7" }, { c: [xo - ho * 0.7, yo + ho * 1.2, xo + ho * 10, yo + ho * 4.2, 3], psm: "7" }, { c: [xo - ho * 0.7, yo + ho * 1.2, xo + ho * 10, yo + ho * 4.2, 3], psm: "6" }], function (t) {
                var ls = t.toUpperCase().split(/\n/).map(function (x) { return x.replace(/[^A-Z0-9 ;.,]/g, "").trim(); });   // várias linhas (o fundo da CNH gera ruído): vale a 1ª que parece um código
                for (var i = 0; i < ls.length; i++) if (/^[A-Z]{3,}[A-Z ]{0,30}\s*[;.,]?$/.test(ls[i])) return ls[i].replace(/[;,.\s]+$/, "");
                return null;
              });
            }).then(function (o) { if (o) out.obs = o; });
          }
          return pr;
        });
      }).then(function () { if (bmp && bmp.close) bmp.close(); return w.terminate().then(function () { return out; }); }, function () { try { if (w) w.terminate(); } catch (e) { /* segue */ } return out; });
  }
  // foto/scan com o documento pequeno no meio de uma folha branca: recorta só a área com conteúdo e amplia (o OCR lê muito melhor)
  function recortaConteudo(img) {
    if (!window.createImageBitmap) return Promise.resolve(img);
    return createImageBitmap(img).then(function (bmp) {
      var k = Math.min(1, 700 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
      var cv = document.createElement("canvas"); cv.width = w; cv.height = h; var cx = cv.getContext("2d"); cx.drawImage(bmp, 0, 0, w, h);
      var px = cx.getImageData(0, 0, w, h).data, lin = new Array(h).fill(0), col = new Array(w).fill(0), x, y;
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var i = (y * w + x) * 4; if (px[i] + px[i + 1] + px[i + 2] < 690) { lin[y]++; col[x]++; } }
      var minL = w * 0.12, minC = h * 0.12, y0 = lin.findIndex(function (v) { return v > minL; }), y1 = h - 1 - lin.slice().reverse().findIndex(function (v) { return v > minL; });
      var x0 = col.findIndex(function (v) { return v > minC; }), x1 = w - 1 - col.slice().reverse().findIndex(function (v) { return v > minC; });
      if (y0 < 0 || x0 < 0 || y1 <= y0 || x1 <= x0 || (x1 - x0) * (y1 - y0) > w * h * 0.7) { if (bmp.close) bmp.close(); return img; }   // já ocupa a imagem toda: não recorta
      var m = 0.02, sx = Math.max(0, (x0 / w - m)) * bmp.width, sy = Math.max(0, (y0 / h - m)) * bmp.height, sw = Math.min(1 - sx / bmp.width, (x1 - x0) / w + 2 * m) * bmp.width, sh = Math.min(1 - sy / bmp.height, (y1 - y0) / h + 2 * m) * bmp.height;
      var up = Math.min(3, 2400 / sw), c2 = document.createElement("canvas"); c2.width = Math.round(sw * up); c2.height = Math.round(sh * up);
      var c2x = c2.getContext("2d"); c2x.fillStyle = "#fff"; c2x.fillRect(0, 0, c2.width, c2.height); c2x.drawImage(bmp, sx, sy, sw, sh, 0, 0, c2.width, c2.height);
      if (bmp.close) bmp.close();
      return new Promise(function (ok) { c2.toBlob(function (b) { ok(b ? new File([b], "cnh-recorte.png", { type: "image/png" }) : img); }, "image/png"); });
    }, function () { return img; });
  }
  // lê a CNH tentando mais de uma forma e juntando o que cada leitura achou (a foto/PDF muda muito o resultado do OCR)
  function lerCnhArquivo(arq, aviso) {
    var L = window.AGE_PAG, d = {}, fonte = null, ehPdf = /pdf/.test(arq.type) || /\.pdf$/i.test(arq.name || "");
    function junta(t) { var x = lerCnh(t); ["numero", "categoria", "validade"].forEach(function (k) { if (!d[k] && x[k]) d[k] = x[k]; }); }
    function completo() { return d.numero && d.categoria && d.validade; }
    function tenta(img, modos) {
      fonte = img;
      return modos.reduce(function (pr, psm) {
        return pr.then(function () {
          if (completo()) return;
          aviso("leitura " + psm);
          return L.lerArquivo(img, { psm: psm, giro: 0 }).then(function (r) { junta(r.texto); }, function () { /* tenta o próximo modo */ });
        });
      }, Promise.resolve());
    }
    function caixas() {   // categoria e observações (EAR): leitura pela posição do rótulo
      if (!fonte) return d;
      aviso("categoria e observações");
      return lerCnhCaixas(fonte).then(function (c) { if (!d.categoria && c.categoria) d.categoria = c.categoria; if (c.obs) d.obs = c.obs; return d; }, function () { return d; });
    }
    if (!ehPdf) return recortaConteudo(arq).then(function (im) { return tenta(im, ["6", "3", "4"]); }).then(caixas);
    // PDF: primeiro o texto do próprio PDF; se faltar algo (CNH escaneada), desenha a página como imagem e lê por OCR
    return L.lerArquivo(arq, {}).then(function (r) { junta(r.texto); }, function () { /* segue para a imagem */ }).then(function () {
      return L.carregarPdfjs().then(function () { return arq.arrayBuffer(); }).then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; })
        .then(function (doc) { return doc.getPage(1); }).then(function (pg) {
          var vp = pg.getViewport({ scale: Math.min(3, 3000 / Math.max(pg.getViewport({ scale: 1 }).width, pg.getViewport({ scale: 1 }).height)) }), cv = document.createElement("canvas");
          cv.width = vp.width; cv.height = vp.height;
          return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise.then(function () {
            return new Promise(function (ok) { cv.toBlob(function (b) { ok(new File([b], "cnh.png", { type: "image/png" })); }, "image/png"); });
          });
        }).then(recortaConteudo).then(function (img) { return tenta(img, ["6", "3", "4"]); }).then(caixas, function () { return d; });
    });
  }

  function seloCnh(f) {
    var e = estadoCnh(f);
    if (e.k === "sem") return "";
    if (e.k === "vencida") return '<span class="selo critico" title="Sem acesso ao veículo até renovar a CNH">🚗 CNH vencida' + (e.v ? " em " + esc(A.dataSimples(e.v)) : "") + "</span>";
    if (e.k === "vence") return '<span class="selo atencao">🚗 CNH vence em ' + e.dias + " dia" + (e.dias === 1 ? "" : "s") + "</span>";
    return '<span class="selo bom" title="CNH válida até ' + esc(A.dataSimples(e.v)) + '">🚗 Motorista</span>';
  }
  // 👷 Função (ajudante de eletricista/pintor...) + auditoria de ÁREA e FUNÇÃO. Sem SQL, em app_config:
  // "funcionarios_funcao" = {<id>: {f, desde}} e "funcionarios_auditoria" = {hist:[{em, por, id, nome, campo, antes, depois}]} (só acrescenta; o app não apaga nem edita).
  var FUNCOES = [["", "— sem função definida —"], ["eletricista", "Eletricista"], ["ajud_eletricista", "Ajudante de eletricista"], ["pintor", "Pintor"], ["ajud_pintor", "Ajudante de pintor"], ["eletricista_pintor", "Eletricista e pintor"], ["outra", "Outra função"]];
  var FUNC_AREA = { eletricista: "eletrica", ajud_eletricista: "eletrica", pintor: "pintura", ajud_pintor: "pintura", eletricista_pintor: "ambos" };
  function funcaoNome(k) { var x = FUNCOES.filter(function (y) { return y[0] === k; })[0]; return x && k ? x[1] : ""; }
  function cfgLerChave(chave) {
    return Promise.resolve(sb.from("app_config").select("*").eq("chave", chave)).then(function (r) {
      if (r.error) return { erro: true }; var c = r.data && r.data[0]; return { existe: !!c, valor: c && c.valor ? c.valor : null };
    }).catch(function () { return { erro: true }; });
  }
  function cfgGravarChave(chave, existe, valor) {
    var d = { valor: valor, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? sb.from("app_config").update(d).eq("chave", chave) : sb.from("app_config").insert(Object.assign({ chave: chave }, d))).then(function (r) { if (r && r.error) throw r.error; });
  }
  function carregarFuncoes() { return cfgLerChave("funcionarios_funcao").then(function (c) { S.funcao = !c.erro && c.valor && typeof c.valor === "object" ? c.valor : (S.funcao || {}); }); }
  function funcaoDe(f) { return f && S.funcao && S.funcao[f.id] ? S.funcao[f.id] : null; }
  function seloFuncao(f) {
    var x = funcaoDe(f); if (!x || !x.f) return "";
    return '<span class="selo ' + (/pint/.test(x.f) ? "pintura" : "eletrica") + '" title="' + (x.desde ? "Nesta função desde " + esc(A.dataSimples(x.desde)) : "") + '">👷 ' + esc(funcaoNome(x.f)) + "</span>";
  }
  // acrescenta linhas ao histórico (quem = e-mail logado, quando = agora). Só acrescenta.
  function auditarFunc(regs) {
    if (!regs.length) return Promise.resolve();
    return sb.auth.getSession().then(function (r) { var se = r.data && r.data.session; return (se && se.user && se.user.email) || "dono"; }).then(function (por) {
      return cfgLerChave("funcionarios_auditoria").then(function (c) {
        if (c.erro) throw new Error("sem leitura");
        var hist = c.valor && Array.isArray(c.valor.hist) ? c.valor.hist : [], agora = new Date().toISOString();
        regs.forEach(function (x) { x.em = agora; x.por = por; hist.push(x); });
        return cfgGravarChave("funcionarios_auditoria", c.existe, { hist: hist.slice(-5000) });
      });
    });
  }
  // grava o que mudou de área/função com quem, quando (hoje, automático) e o antes → depois
  function registrarMudancasFunc(f, n, fnNova, antes) {
    var regs = [], fnAntes = antes ? antes.funcao : (funcaoDe(f) || {}).f || "", hoje = A.isoLocal(new Date());
    if (!f) regs.push({ id: n.id, nome: n.nome, campo: "cadastro", antes: "", depois: "Área: " + A.AREA[n.area] + (fnNova ? " · Função: " + funcaoNome(fnNova) : "") });
    else {
      var areaAntes = antes ? antes.area : f.area;
      if (areaAntes !== n.area) regs.push({ id: n.id, nome: n.nome, campo: "área", antes: A.AREA[areaAntes] || areaAntes || "", depois: A.AREA[n.area] || n.area });
      if (fnAntes !== (fnNova || "")) regs.push({ id: n.id, nome: n.nome, campo: "função", antes: funcaoNome(fnAntes) || "—", depois: funcaoNome(fnNova) || "—" });
    }
    S.funcao = S.funcao || {};
    if (fnAntes !== (fnNova || "")) { if (fnNova) S.funcao[n.id] = { f: fnNova, desde: hoje }; else delete S.funcao[n.id]; }
    else if (!f && fnNova) S.funcao[n.id] = { f: fnNova, desde: hoje };
    if (!regs.length) return Promise.resolve();
    return auditarFunc(regs).then(function () {
      if (fnAntes === (fnNova || "") && !(!f && fnNova)) return;
      return cfgLerChave("funcionarios_funcao").then(function (c) {
        if (c.erro) throw new Error("sem leitura");
        var v = c.valor && typeof c.valor === "object" ? c.valor : {};
        if (fnNova) v[n.id] = S.funcao[n.id]; else delete v[n.id];
        return cfgGravarChave("funcionarios_funcao", c.existe, v);
      });
    });
  }
  function janelaAuditoriaFunc(soId) {
    cfgLerChave("funcionarios_auditoria").then(function (c) {
      var hist = (c.valor && c.valor.hist || []).filter(function (x) { return !soId || x.id === soId; }).slice().reverse();
      var linhas = hist.map(function (x) { return "<tr><td>" + esc(A.dataHora(x.em)) + "</td><td>" + esc(x.por || "") + "</td><td>" + esc(x.nome || "") + "</td><td>" + esc(x.campo) + "</td><td>" + esc(x.antes || "—") + "</td><td>" + esc(x.depois || "—") + "</td></tr>"; }).join("");
      var j = A.janela((c.erro ? '<p class="aviso erro">Não consegui ler o histórico agora. Confira a conexão.</p>' : "") + (hist.length ? '<table class="tabela"><thead><tr><th>Quando</th><th>Quem alterou</th><th>Funcionário</th><th>O que</th><th>Antes</th><th>Depois</th></tr></thead><tbody>' + linhas + "</tbody></table>" +
        '<div class="acoes"><button id="fa-csv">⬇️ Baixar planilha (CSV)</button></div>' : '<p class="mudo">Nenhuma mudança de área ou função registrada ainda.</p>') +
        '<p class="mudo peq">O histórico só acrescenta: o app não apaga nem edita nenhuma linha. A data e o e-mail de quem alterou são gravados sozinhos.</p>', { titulo: "🔎 Auditoria de área e função", larga: true });
      var b = j.el.querySelector("#fa-csv");
      if (b) b.onclick = function () {
        var csv = "Quando;Quem alterou;Funcionário;O que;Antes;Depois\n" + hist.map(function (x) { return [A.dataHora(x.em), x.por, x.nome, x.campo, x.antes, x.depois].map(function (v) { return '"' + String(v || "").replace(/"/g, '""') + '"'; }).join(";"); }).join("\n");
        var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })); a.download = "auditoria-area-funcao.csv"; a.click();
      };
    });
  }
  // 🧪 selo do período de experiência. Começo = data digitada ou a 1ª chegada dele (carregada depois, em carregarExperiencias)
  function seloExperiencia(f) {
    if (!f || !f.teste_dias) return "";
    var ini = f.teste_inicio ? String(f.teste_inicio).slice(0, 10) : (S.expIni && S.expIni[f.id]) || "";
    var x = A.experiencia(f.teste_dias, ini);
    if (x.k === "aguarda") return '<span class="selo atencao" data-exp="' + f.id + '" title="Começa no dia da 1ª chegada dele">🧪 experiência de ' + x.dias + " dias · começa no 1º serviço</span>";
    if (x.k === "andamento") return '<span class="selo atencao" title="Termina em ' + esc(A.dataSimples(x.fim)) + '">🧪 experiência: dia ' + x.dia + " de " + x.dias + " · faltam " + x.resta + "</span>";
    if (x.k === "terminou") return '<span class="selo critico" title="Terminou em ' + esc(A.dataSimples(x.fim)) + '">🧪 experiência terminou em ' + esc(A.dataSimples(x.fim)) + " · decidir</span>";
    return "";
  }
  // descobre o dia da 1ª chegada de quem está em experiência sem data de início e redesenha só se achar
  function carregarExperiencias(c) {
    var L = S.func.filter(function (f) { return f.teste_dias && !f.teste_inicio && !(S.expIni && S.expIni[f.id]); });
    if (!L.length) return;
    S.expIni = S.expIni || {};
    Promise.all(L.map(function (f) {
      return q(sb.from("pontos").select("criado_em").eq("funcionario_id", f.id).eq("tipo", "chegada").order("criado_em").limit(1)).then(function (r) { S.expIni[f.id] = r && r[0] ? A.isoLocal(new Date(r[0].criado_em)) : ""; }, function () { S.expIni[f.id] = ""; });
    })).then(function () { if (L.some(function (f) { return S.expIni[f.id]; }) && c && c.isConnected) verEquipe(c); });
  }
  function editarFunc(id) { carregarFuncoes().then(function () { editarFuncReal(id); }); }
  function editarFuncReal(id) {
    var f = id ? porId(S.func, id) : null;
    var j = A.janela('<label for="ef-nome">Nome *</label><input id="ef-nome" maxlength="120">' +
      '<label for="ef-tel">WhatsApp (com DDD)</label><input id="ef-tel" type="tel" maxlength="40" placeholder="(11) 91234-5678">' +
      '<label for="ef-desde">Contar o que falta pagar a partir de (o que veio antes já está acertado)</label><input type="date" id="ef-desde">' +
      '<label for="ef-email">E-mail</label><input id="ef-email" type="email" inputmode="email" autocapitalize="none" maxlength="160" placeholder="nome@exemplo.com">' +
      '<label for="ef-pix">Chave Pix (para o app reconhecer os comprovantes)</label><input id="ef-pix" maxlength="120" placeholder="Telefone, CPF, e-mail ou chave aleatória">' +
      '<label for="ef-diaria">Valor da diária (R$)</label><input id="ef-diaria" inputmode="decimal" placeholder="Ex.: 150,00">' +
      '<h3 style="margin:14px 0 4px">👕 Uniforme (números)</h3><div class="grade"><div><label for="ef-ucam">Camisa</label><input id="ef-ucam" maxlength="20" placeholder="Ex.: M, G ou 42"></div><div><label for="ef-ucal">Calça</label><input id="ef-ucal" maxlength="20" placeholder="Ex.: 42"></div><div><label for="ef-ucalc">Calçado</label><input id="ef-ucalc" inputmode="numeric" maxlength="20" placeholder="Ex.: 40"></div></div>' +
      '<label for="ef-uobs">Outras medidas (bota, jaqueta, boné, capacete...)</label><input id="ef-uobs" maxlength="200">' +
      '<h3 style="margin:14px 0 4px">🚗 Veículo da empresa</h3><label class="marca-linha"><input type="checkbox" id="ef-motorista"> Autorizado a dirigir o veículo da empresa</label>' +
      '<div class="acoes" style="margin:6px 0"><button type="button" class="peq" id="ef-cnhler">📄 Ler a CNH (foto ou PDF) e preencher</button><input type="file" id="ef-cnharq" accept="image/*,application/pdf" hidden></div><div id="ef-cnhst" class="peq mudo"></div>' +
      '<div id="ef-cnhbox" style="display:none"><div class="grade"><div><label for="ef-cnhnum">Nº da CNH *</label><input id="ef-cnhnum" inputmode="numeric" maxlength="20"></div><div><label for="ef-cnhcat">Categoria</label><input id="ef-cnhcat" maxlength="5" placeholder="Ex.: B" style="text-transform:uppercase"></div><div><label for="ef-cnhval">Validade *</label><input type="date" id="ef-cnhval"></div></div>' +
      '<label for="ef-cnhobs">Observações da CNH (ex.: EAR = exerce atividade remunerada)</label><input id="ef-cnhobs" maxlength="80">' +
      '<p class="mudo peq">Só entra a CNH dentro da validade. Sem motorista autorizado, o funcionário não vê a área do veículo no app.</p></div>' +
      '<h3 style="margin:14px 0 4px">🧪 Período de experiência</h3><div class="grade"><div><label for="ef-tdias">Dias de experiência</label><input id="ef-tdias" type="number" inputmode="numeric" min="1" max="365" placeholder="Ex.: 30 (vazio = não está em experiência)"></div><div><label for="ef-tini">Começa em (opcional)</label><input type="date" id="ef-tini"></div></div>' +
      '<p class="mudo peq">Se deixar a data vazia, a experiência começa sozinha no dia da 1ª chegada que ele registrar no app. O app dele mostra “dia X de N” e o guia “Como funciona”; aqui na Equipe aparece o selo.</p>' +
      '<label for="ef-area">Área</label><select id="ef-area"><option value="eletrica">Elétrica</option><option value="pintura">Pintura</option><option value="ambos">Elétrica e pintura</option></select>' +
      '<label for="ef-funcao">Função</label><select id="ef-funcao">' + FUNCOES.map(function (x) { return '<option value="' + x[0] + '">' + esc(x[1]) + "</option>"; }).join("") + "</select>" +
      '<p class="mudo peq" id="ef-funcao-dica">Ao escolher a função, a Área acima é ajustada sozinha (pode trocar). Qualquer mudança de área ou função fica registrada com a data de hoje e o seu e-mail.' + (f ? ' <a href="#" id="ef-aud">🔎 Ver histórico desta pessoa</a>' : "") + "</p>" +
      (f ? '<label class="marca-linha"><input type="checkbox" id="ef-ativo"> Ativo (pode usar o link)</label>' : "") +
      '<div class="acoes"><button class="prim" id="ef-salvar">Salvar</button>' +
      (f ? '<button id="ef-token">🔄 Gerar novo link</button><button id="ef-juntar" title="Passa o ponto, os relatórios e os pagamentos deste cadastro para outro e apaga este">🔀 Juntar com outro funcionário</button><button class="perigo" id="ef-apagar">Apagar</button>' : "") + "</div>",
      { titulo: f ? "Editar funcionário" : "Novo funcionário" });
    var el = j.el;
    ligarNome($("#ef-nome", el));
    $("#ef-nome", el).value = f ? nomeProprio(f.nome, true) : ""; $("#ef-tel", el).value = f ? f.telefone || "" : ""; $("#ef-area", el).value = f ? f.area : "eletrica"; $("#ef-pix", el).value = f ? f.pix || "" : "";
    $("#ef-email", el).value = f ? f.email || "" : ""; $("#ef-desde", el).value = f && f.conta_desde ? String(f.conta_desde).slice(0, 10) : "";
    $("#ef-diaria", el).value = f && f.diaria ? Number(f.diaria).toFixed(2).replace(".", ",") : "";
    $("#ef-ucam", el).value = f && f.tam_camisa || ""; $("#ef-ucal", el).value = f && f.tam_calca || ""; $("#ef-ucalc", el).value = f && f.tam_calcado || ""; $("#ef-uobs", el).value = f && f.tam_obs || "";
    if (f) $("#ef-ativo", el).checked = f.ativo;
    $("#ef-funcao", el).value = (funcaoDe(f) || {}).f || "";
    $("#ef-funcao", el).onchange = function () { var a = FUNC_AREA[this.value]; if (a) $("#ef-area", el).value = a; };
    if ($("#ef-aud", el)) $("#ef-aud", el).onclick = function (e) { e.preventDefault(); janelaAuditoriaFunc(f.id); };
    $("#ef-tdias", el).value = f && f.teste_dias ? f.teste_dias : ""; $("#ef-tini", el).value = f && f.teste_inicio ? String(f.teste_inicio).slice(0, 10) : "";
    $("#ef-motorista", el).checked = !!(f && f.motorista); $("#ef-cnhnum", el).value = f && f.cnh_numero || ""; $("#ef-cnhcat", el).value = f && f.cnh_categoria || ""; $("#ef-cnhobs", el).value = f && f.cnh_obs || "";
    $("#ef-cnhval", el).value = f && f.cnh_validade ? String(f.cnh_validade).slice(0, 10) : "";
    function mostraCnh() { $("#ef-cnhbox", el).style.display = $("#ef-motorista", el).checked ? "" : "none"; }
    $("#ef-motorista", el).onchange = mostraCnh; mostraCnh();
    // leitura automática: a foto/PDF é lida no próprio aparelho e NÃO é guardada; só nº, categoria e validade vão para os campos (conferir antes de salvar)
    $("#ef-cnhler", el).onclick = function () { $("#ef-cnharq", el).click(); };
    $("#ef-cnharq", el).onchange = function () {
      var arq = this.files && this.files[0], st = $("#ef-cnhst", el); this.value = "";
      if (!arq) return;
      if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) { st.textContent = "Leitor indisponível: atualize a página (Ctrl+F5) ou digite os dados."; return; }
      st.textContent = "📖 Lendo a CNH... (na 1ª vez demora um pouco)";
      lerCnhArquivo(arq, function (n) { st.textContent = "📖 Lendo a CNH... (" + n + ")"; }).then(function (d) {
        var ach = [];
        if (d.numero) { $("#ef-cnhnum", el).value = d.numero; ach.push("nº " + d.numero); }
        if (d.categoria) { $("#ef-cnhcat", el).value = d.categoria; ach.push("categoria " + d.categoria); }
        if (d.obs) { $("#ef-cnhobs", el).value = d.obs; ach.push("obs. " + d.obs); }
        if (d.validade) { $("#ef-cnhval", el).value = d.validade; ach.push("validade " + A.dataSimples(d.validade)); }
        if (ach.length) { $("#ef-motorista", el).checked = true; mostraCnh(); }
        var falta = [!d.numero && "nº", !d.categoria && "categoria", !d.validade && "validade"].filter(Boolean);
        st.innerHTML = ach.length ? "✅ Lido: " + esc(ach.join(" · ")) + ". <b>Confira com o documento antes de salvar.</b>" + (falta.length ? " Não consegui ler: " + esc(falta.join(", ")) + " (digite)." : "") +
          (d.validade && d.validade < hojeISO() ? ' <b style="color:#b00020">Essa validade já passou: confira no documento (a leitura pode ter pego outra data). CNH vencida não é aceita.</b>' : "")
          : "Não consegui ler a CNH. Tente uma foto reta, com boa luz e sem reflexo, ou digite os dados.";
      }, function (e) { st.textContent = "Não consegui ler: " + A.msgErro(e); });
    };
    $("#ef-salvar", el).onclick = function () {
      var nome = val(el, "#ef-nome");
      if (!nome) { A.avisar("Informe o nome.", "erro"); return; }
      var eMot = $("#ef-motorista", el).checked, cnhNum = val(el, "#ef-cnhnum"), cnhVal = $("#ef-cnhval", el).value;
      if (eMot) {
        if (!cnhNum) { A.avisar("Informe o número da CNH para liberar o veículo.", "erro"); return; }
        if (!cnhVal) { A.avisar("Informe a validade da CNH.", "erro"); return; }
        if (cnhVal < hojeISO()) { A.avisar("CNH vencida (" + A.dataSimples(cnhVal) + "): não pode ser cadastrada como motorista.", "erro"); return; }
      }
      if (S.semMotorista && eMot) { A.avisar("Rode o supabase.sql atualizado no Supabase (colunas da CNH) antes de marcar motorista.", "erro"); return; }
      // a mesma pessoa não entra duas vezes: mesmo nome + mesmo telefone é barrado; mesmo nome com telefone diferente pede confirmação
      var nomeK = semAcento(nome).replace(/[^a-z]/g, ""), telK = A.soDigitos(val(el, "#ef-tel")).slice(-9);
      var igual = S.func.filter(function (x) { return (!f || x.id !== f.id) && semAcento(x.nome).replace(/[^a-z]/g, "") === nomeK; })[0];
      if (igual) {
        var telIg = A.soDigitos(igual.telefone || "").slice(-9);
        if (telK === telIg) { A.avisar("Já existe " + igual.nome + " com esse mesmo telefone" + (igual.ativo ? "" : " (desativado)") + ". Se for outro cadastro da mesma pessoa, use 🔀 Juntar com outro funcionário.", "erro"); return; }
        if (!A.confirmar("Já existe " + igual.nome + " com outro telefone (" + (igual.telefone || "sem telefone") + "). É a MESMA pessoa?\nSe for, não cadastre de novo: use 🔀 Juntar com outro funcionário.\n\nÉ outra pessoa com o mesmo nome? Toque em OK para salvar assim mesmo.")) return;
      }
      var b = this; A.ocupado(b, true, "Salvando...");
      var dados = { nome: nome, telefone: nulo(val(el, "#ef-tel")), area: $("#ef-area", el).value };
      if (val(el, "#ef-pix") || (f && f.pix)) dados.pix = nulo(val(el, "#ef-pix"));
      var em = val(el, "#ef-email").toLowerCase();
      if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { A.ocupado(b, false); A.avisar("E-mail inválido: confira (ex.: nome@gmail.com).", "erro"); return; }
      if (!S.semEmailFunc && (em || (f && f.email))) dados.email = nulo(em);
      if (!S.semDesdeFunc && ($("#ef-desde", el).value || (f && f.conta_desde))) dados.conta_desde = $("#ef-desde", el).value || null;
      var dia = A.lerNumero($("#ef-diaria", el).value) || 0;
      if (!S.semDiaria && (dia > 0 || (f && f.diaria))) dados.diaria = dia > 0 ? Math.round(dia * 100) / 100 : null;
      [["tam_camisa", "#ef-ucam"], ["tam_calca", "#ef-ucal"], ["tam_calcado", "#ef-ucalc"], ["tam_obs", "#ef-uobs"]].forEach(function (u) {
        var t = val(el, u[1]);
        if (!S.semUniforme && (t || (f && f[u[0]]))) dados[u[0]] = nulo(t);
      });
      if (f) dados.ativo = $("#ef-ativo", el).checked;
      var tDias = Math.round(A.lerNumero($("#ef-tdias", el).value) || 0), tIni = $("#ef-tini", el).value || null;
      if (tDias && (tDias < 1 || tDias > 365)) { A.ocupado(b, false); A.avisar("Dias de experiência: informe de 1 a 365.", "erro"); return; }
      if (tIni && !tDias) { A.ocupado(b, false); A.avisar("Você escolheu a data de início da experiência: informe também os dias.", "erro"); return; }
      if (!S.semExperiencia && (tDias || (f && f.teste_dias))) { dados.teste_dias = tDias || null; dados.teste_inicio = tDias ? tIni : null; }
      if (!S.semMotorista && (eMot || (f && f.motorista))) {
        dados.motorista = eMot; dados.cnh_numero = eMot ? cnhNum : (f && f.cnh_numero) || null;
        dados.cnh_categoria = eMot ? nulo(val(el, "#ef-cnhcat").toUpperCase()) : (f && f.cnh_categoria) || null; dados.cnh_validade = eMot ? cnhVal : (f && f.cnh_validade) || null;
        if (!S.semCnhObs) dados.cnh_obs = eMot ? nulo(val(el, "#ef-cnhobs").toUpperCase()) : (f && f.cnh_obs) || null;
      }
      var funcaoNova = $("#ef-funcao", el).value, antesF = f ? { area: f.area, funcao: (funcaoDe(f) || {}).f || "" } : null;
      function gravarF(d) { return q(f ? sb.from("funcionarios").update(d).eq("id", f.id).select().single() : sb.from("funcionarios").insert(d).select().single()); }
      gravarF(dados).catch(function (e) {
        // banco ainda sem a coluna da diária: grava o resto e avisa para rodar o SQL
        var msgE = A.msgErro(e) + " " + (e && e.message), faltou = ["diaria", "email", "conta_desde"].filter(function (k) { return k in dados && new RegExp(k).test(msgE); });
        var faltouUnif = /tam_(camisa|calca|calcado|obs)/.test(msgE);
        if (/teste_(dias|inicio)/.test(msgE)) { S.semExperiencia = true; delete dados.teste_dias; delete dados.teste_inicio; A.avisar("O período de experiência não foi gravado: rode no Supabase o SQL funcionario-experiencia.sql.", "erro"); if (!/cnh_|'motorista'|tam_|diaria|email|conta_desde/.test(msgE)) return gravarF(dados); }
        if (/cnh_obs/.test(msgE) && !/cnh_(numero|categoria|validade)|'motorista'/.test(msgE)) { S.semCnhObs = true; delete dados.cnh_obs; A.avisar("As observações da CNH não foram gravadas: rode no Supabase o SQL cnh-obs.sql.", "erro"); return gravarF(dados); }
        if (/motorista|cnh_/.test(msgE) && !/CNH (vencida|n)|Informe/.test(msgE)) { S.semMotorista = true; ["motorista", "cnh_numero", "cnh_categoria", "cnh_validade"].forEach(function (k) { delete dados[k]; }); A.avisar("Os dados da CNH não foram gravados: rode o supabase.sql atualizado no Supabase.", "erro"); if (!faltouUnif && !faltou.length) return gravarF(dados); }
        if (faltouUnif) { S.semUniforme = true; ["tam_camisa", "tam_calca", "tam_calcado", "tam_obs"].forEach(function (k) { delete dados[k]; }); A.avisar("As medidas do uniforme não foram gravadas: rode no Supabase o SQL das medidas de uniforme (veja o LEIA-ME, Equipe).", "erro"); }
        if (!faltou.length && faltouUnif) return gravarF(dados);
        if (!faltou.length) throw e;
        faltou.forEach(function (k) { if (k === "diaria") S.semDiaria = true; else if (k === "email") S.semEmailFunc = true; else S.semDesdeFunc = true; delete dados[k]; });
        A.avisar("Parte do cadastro (" + faltou.map(function (k) { return k === "diaria" ? "diária" : k === "email" ? "e-mail" : "contar a partir de"; }).join(", ") + ") não foi gravada: rode o supabase.sql no Supabase (colunas novas dos funcionários).", "erro");
        return gravarF(dados);
      }).then(function (n) {
        var regP = registrarMudancasFunc(f, n, funcaoNova, antesF).catch(function () { A.avisar("⚠ O funcionário foi salvo, mas não consegui gravar o histórico de área/função (sem registro). Confira a conexão e avise o assistente.", "erro"); });
        trocar(S.func, n);
        S.func.sort(function (a, b2) { return a.nome.localeCompare(b2.nome); });
        j.fechar(); rota();
        if (!f) {
          A.janela('<p>Funcionário cadastrado. Envie o link pessoal para ' + esc(n.nome) + ":</p>" + (n.liberado === false ? '<div class="aviso erro">⛔ Ele ainda <b>não está liberado</b> para trabalhar. Em Equipe → 📂 Documentos, anexe os exames e cursos e toque em “Liberar para trabalhar”.</div>' : "") +
            '<div class="acoes">' + (n.telefone ? '<a class="botao zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(n.telefone, msgLink(n))) + '">📲 Enviar no WhatsApp</a>' : "") +
            '<button id="ok-copiar">🔗 Copiar link</button></div>', { titulo: "Pronto" }).el.querySelector("#ok-copiar").onclick = function () { copiar(linkFunc(n)); };
        } else A.avisar("Salvo", "ok");
      }).catch(function (e) { A.ocupado(b, false); falhou(e); });
    };
    if (!f) return el;
    $("#ef-token", el).onclick = function () {
      if (!A.confirmar("Gerar um novo link para " + f.nome + "? O link antigo para de funcionar e você precisa enviar o novo.")) return;
      q(sb.from("funcionarios").update({ token: novoToken() }).eq("id", f.id).select().single()).then(function (n) {
        trocar(S.func, n); j.fechar(); rota();
        A.janela('<p>Novo link criado. Envie para ' + esc(n.nome) + ":</p>" +
          '<div class="acoes">' + (n.telefone ? '<a class="botao zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(n.telefone, msgLink(n))) + '">📲 Enviar no WhatsApp</a>' : "") +
          '<button id="ok-copiar">🔗 Copiar link</button></div>', { titulo: "Novo link" }).el.querySelector("#ok-copiar").onclick = function () { copiar(linkFunc(n)); };
      }).catch(falhou);
    };
    $("#ef-juntar", el).onclick = function () { juntarFunc(f, j); };
    $("#ef-apagar", el).onclick = function () {
      var nPag = (S.pag || []).filter(function (x) { return x.funcionario_id === f.id; }).length, nServ = S.serv.filter(function (x) { return x.funcionario_id === f.id; }).length;
      var aviso = "<p>Apagar <b>" + esc(f.nome) + "</b> não tem volta.</p>" +
        (nPag ? '<div class="aviso erro">⚠️ Ele tem <b>' + nPag + " pagamento(s)</b> lançado(s): eles ficam <b>sem funcionário</b> e saem dos totais da equipe. Prefira desmarcar “Ativo”.</div>" : "") +
        (nServ ? '<div class="aviso">Tem ' + nServ + " serviço(s) ligado(s) a ele: ficam sem funcionário.</div>" : "") +
        '<p class="mudo peq">Se ele já tem ponto ou relatórios, o sistema não deixa apagar: nesse caso desmarque “Ativo”.</p>';
      confirmarComSenha("🗑 Apagar funcionário", aviso, "Apagar " + f.nome.split(" ")[0], function () { return q(sb.from("funcionarios").delete().eq("id", f.id)).then(function () {
        tirar(S.func, f.id);
        S.serv.forEach(function (s) { if (s.funcionario_id === f.id) s.funcionario_id = null; });
        (S.pag || []).forEach(function (x) { if (x.funcionario_id === f.id) x.funcionario_id = null; });
        j.fechar(); A.avisar("Apagado", "ok"); rota();
      }).catch(function (e) {
        if (/foreign key|violates/i.test(A.msgErro(e))) A.avisar("Ele já tem ponto ou relatórios, então não dá para apagar. Se for a MESMA pessoa cadastrada duas vezes, use 🔀 Juntar com outro funcionário; senão, desmarque “Ativo”.", "erro");
        else falhou(e);
      }); });
    };    return el;
  }

  // o módulo da prefeitura (prefeitura.js) usa as mesmas funções do painel
    // 📋 requisição de material do portal do BH ("Número / Número O.S / Emissão / Situação" + tabela Árvore, Material, Embalagem, Qtde.): colada, foto ou PDF
    function lerRequisicaoPortal(texto) {
      var L = String(texto || "").replace(/\r/g, "").split("\n").map(function (x) { return x.replace(/\s+/g, " ").trim(); }).filter(Boolean), r = { itens: [] };
      var campo = function (rot) { for (var i = 0; i < L.length - 1; i++) if (rot.test(L[i]) && L[i].length < 22) { var v = L[i + 1]; if (v && !/^(n[uú]mero|emiss|usu[aá]rio|situa|[aá]rvore)/i.test(v)) return v; } return ""; };
      r.req = (campo(/^n[uú]mero$/i).match(/\d+/) || [""])[0]; r.os = (campo(/^n[uú]mero o\.?s\.?$/i).match(/\d+/) || [""])[0];
      r.emissao = campo(/^emiss[aã]o$/i); r.situacao = campo(/^situa[cç][aã]o$/i);
      var i0 = 0; for (var k = 0; k < L.length; k++) if (/^[aá]rvore\b.*material|^qtde\.?$|^embalagem$/i.test(L[k])) i0 = k + 1;
      var UN = "metros?|unidades?|caixas?|pacotes?|rolos?|pe[cç]as?|kg|litros?|barras?|pares?|jogos?|latas?|gal[oõ]es|galao|sacos?|fardos?|conjuntos?|m|un|cx|pc|l", desc = [], un = null;
      var ruido = /^(adicionar|cancelar|salvar|salvar e enviar manuten[cç][aã]o|material n[aã]o encontrado|-|[aá]rvore|material|embalagem|qtde\.?)$/i;
      var arv = /^[A-Za-zÀ-ú ]{3,20}\/[A-Za-zÀ-ú ]{2,20}$/;
      var abrev = function (u) { u = u.toLowerCase(); return /^metro/.test(u) ? "m" : /^unidade|^un$/.test(u) ? "un" : u.replace(/s$/, ""); };
      var fecha = function (u, q) { var d = desc.join(" ").replace(/\s*material n[aã]o encontrado\s*/ig, " ").replace(/\s+/g, " ").trim(); if (d) r.itens.push({ descricao: d, un: abrev(u), qtd: q }); desc = []; un = null; };
      for (var i = i0; i < L.length; i++) {
        var x = L[i].replace(/^[A-Za-zÀ-ú]{3,20}\/[A-Za-zÀ-ú]{2,20}\s+/, "");
        if (!x || ruido.test(x) || arv.test(x)) continue;
        var m = x.match(new RegExp("^(.*?)\\s*(?:material n[aã]o encontrado)?\\s*\\b(" + UN + ")\\s+(\\d+(?:[.,]\\d+)?)\\s*-?$", "i"));
        if (m) { if (m[1]) desc.push(m[1]); fecha(m[2], m[3].replace(",", ".")); continue; }
        if (new RegExp("^(" + UN + ")$", "i").test(x)) { un = x; continue; }
        if (un && /^\d+(?:[.,]\d+)?$/.test(x)) { fecha(un, x.replace(",", ".")); continue; }
        if (!un) desc.push(x);
      }
      return r;
    }
    function textoRequisicao(r) {
      return r.itens.map(function (i) { return ((i.qtd ? i.qtd.replace(".", ",") + " " : "") + (i.un && i.un !== "un" ? i.un + " " : "") + i.descricao).trim(); }).join("; ");
    }
  var P = {
    get sb() { return sb; }, S: S, q: q, catNome: catNome, ligarMaiuscula: ligarMaiuscula, ligarNome: ligarNome, nomeProprio: nomeProprio, maiusculaInicial: maiusculaInicial,
    tiposServico: function () { return Object.keys(CAT_ORC).filter(function (k) { return k !== "eletrica_pintura"; }).map(catNome); }, porId: porId, trocar: trocar, tirar: tirar, falhou: falhou, nomeFunc: nomeFunc, carregando: carregando,
    val: val, nulo: nulo, htmlFoto: htmlFoto, hidratarFotos: hidratarFotos, infoFoto: infoFoto, registrarInfoPonto: registrarInfoPonto,
    opcoesFunc: opcoesFunc, formParte: formParte, botaoZap: botaoZap, seloOS: seloOS, abrirServico: abrirServico, abrirRelatorio: abrirRelatorio,
    novoServico: function (obraId, pre) { novoServico(obraId, pre); },
    cfgLerChave: cfgLerChave, cfgGravarChave: cfgGravarChave, auditarFunc: auditarFunc, funcaoDe: funcaoDe, funcaoNome: funcaoNome, carregarFuncoes: carregarFuncoes,
    carregarJsPdf: carregarJsPdf, previaPdf: previaPdf, baixarFotos: baixarFotos, compartilharFotos: compartilharFotos, rota: rota, recarregar: function () { return carregarBase().then(function () { rota(); }); }, atualizarAbas: function () { desenharAbas(location.hash.slice(1) || "hoje"); }, resumoServ: resumoServ, importarChamado: importarChamado, carregarJsPdf: carregarJsPdf, baixar: baixar, baixarFotos: baixarFotos, compartilharFotos: compartilharFotos, podeCompartilharArquivo: podeCompartilharArquivo, UNIDADES: UNIDADES, carregarLeaflet: carregarLeaflet,
    // 🧾 Compras → orçamento de materiais com os itens de uma nota
    // 📑 Propostas prontas → orçamento do app já preenchido
    calcOrc: function (o) { return calcOrc(o); }, textoCondicao: textoCondicao,
    laudos: { lista: function () { return modelosLaudo(); }, salvar: salvarModeloLaudo, apagar: apagarModeloLaudo },
    acharEndereco: acharEndereco,
    semMaterial: semMaterial, linkFunc: linkFunc, lerRequisicaoPortal: lerRequisicaoPortal, textoRequisicao: textoRequisicao,
    novoOrcamento: function (base) { editarOrcamento(null, base || {}); }, editarOrcamento: function (o, base) { editarOrcamento(o, base || {}); },
    areas: function () { return CAT_ORC; }, editarAreas: function (depois) { editarAreas(depois); },
    orcMateriais: function (c) { editarOrcamento(null, { tipo: "materiais", categoria: c.area === "eletrica" || c.area === "pintura" ? c.area : "", _nota: c }); }
  };

  iniciar();
})();
