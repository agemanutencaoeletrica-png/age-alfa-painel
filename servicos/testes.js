// 🧪 Testes do app: lista de verificação para a fase de testes (a partir de 16/12/2026). Sem SQL novo.
// Cada item: ⬜ não testado · ✅ aprovado · ❌ precisa de reparo (com anotação). Estado em app_config "testes_app" + cópia no aparelho.
// "📋 Copiar o que precisa de reparo" monta o texto para colar na conversa com o assistente (ele não lê o seu banco).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "testes_app", LOCAL = "age_testes_app";
  // [id, grupo, título, como testar, aba do painel (opcional), PR]
  var ITENS = [
    ["p-pontuacao", "🖥️ Painel do dono", "Pontuação dos chamados", "Abrir 🏆 Pontuação: deve mostrar o índice geral, as lojas em ordem e os funcionários; em uma loja aberta, escolher quem fez o serviço deve atualizar a pontuação do funcionário."],
    ["p-dados-portal", "🖥️ Painel do dono", "Dados do chamado no portal", "Ler o PDF de um chamado finalizado (📥 Ler arquivo) e abrir o serviço: o quadro \"📋 Dados do chamado no portal\" deve mostrar encerramento, árvore, atendente, totais, requisição e avaliação."],
    ["p-resumo-chamados", "🖥️ Painel do dono", "Resumo ao lançar chamados", "Colar a lista de chamados do BH na caixa e tocar em Lançar: a janela \"Chamados lançados\" deve mostrar data, nº do chamado e loja de cada um."],
    ["p-braga-casa", "🖥️ Painel do dono", "Compras de material da casa (Braga)", "🏠 Contas de casa → 🏡 Contas comuns → 🧱 Compras de material (Braga): lançar uma nota (ler ou digitar), conferir que vira conta comum 50/50 com vencimento dia 5 do mês seguinte; 💸 Paguei o fiado: ler o Pix, marcar as notas (a soma tem que fechar) e dar baixa; conferir que NADA aparece em 🧾 Compras nem nas somas da firma."],
    ["p-mascara-dinheiro", "🖥️ Painel do dono", "Campos de valor em R$ com máscara", "Em Notas e resultado → ➕ Lançar à mão: digitar 173460 no valor bruto deve mostrar R$ 1.734,60; apagar com a tecla volta um dígito; campos de % e quantidade ficam como eram. Conferir também no celular (teclado) e em Impostos, Pagamentos e Serviço combinado."],
    ["f-equipe-servico", "👥 Equipe e funcionário", "Equipe no serviço (ajudante) e quem foi no veículo", "Janela do serviço → 👷 Equipe: incluir ajudante (só quem tem função ajudante) e outro profissional; no app do ajudante só Chegada/Saída (sem foto nem relatório); em 🚗 Veículos aparece \"Foram junto\". Precisa do SQL equipe-servico.sql.", "servicos", ""],
    ["f-docs-equipe", "👥 Equipe e funcionário", "Documentos da equipe + liberar para trabalhar", "Equipe → 📂 Documentos: anexar ASO/NR-10/NR-35 (foto ou PDF), conferir a leitura da validade, ver os selos; ✅ Liberar / ⛔ Bloquear; no app do funcionário não liberado a Chegada fica bloqueada. Precisa do SQL funcionario-liberacao.sql.", "equipe", ""],
    ["f-experiencia", "👥 Equipe e funcionário", "Período de experiência + guia Como funciona", "Equipe → Editar funcionário → Dias de experiência (ex.: 30): selo 🧪 aparece na Equipe; no app do funcionário aparece a faixa 🧪 (aguardando o 1º serviço, depois dia X de N) e o botão 📖 Como funciona o app (parte do carro marcada como \"ainda não liberado\" se ele não dirige). Precisa do SQL funcionario-experiencia.sql.", "equipe", ""],
    ["p-tel-lojas", "🖥️ Painel do dono", "Telefones das lojas (PDF, foto ou texto)", "Lojas → 📞 Telefones: enviar a lista, conferir (nº da loja → telefone) e salvar; abrir o app do funcionário e ver 📞 Ligar no cartão da loja; no serviço, ➕ Incluir telefone.", "lojas"],
    ["f-passos", "📱 App do funcionário (celular)", "Passo a passo do dia", "Abrir o app do funcionário: o cartão 🧭 mostra o próximo passo certo (saída do veículo → destino → chegada → foto → relatório → saída → volta à empresa).", "", "#342"],
    ["f-saida-carro", "📱 App do funcionário (celular)", "Saída do veículo com foto do painel (KM + combustível)", "Registrar a saída do carro: pede KM e nível de combustível; aparece no painel (Hoje / 🚗 Veículos).", "veiculos", ""],
    ["f-destino", "📱 App do funcionário (celular)", "Para onde agora? e rota (Maps/Waze)", "Depois da saída: escolher outra loja da rota ou 🏢 Voltar para a empresa (Rua das Canárias, 249); testar os botões de rota.", "", "#340"],
    ["f-meus-dias", "📱 App do funcionário (celular)", "Meus dias trabalhados (só ver)", "Tocar em 📅 Meus dias trabalhados: lista por mês com entrada, saída e onde; sem botão de PDF/copiar. Conferir com o Ponto do painel.", "ponto", ""],
    ["f-chegada", "📱 App do funcionário (celular)", "Chegada na loja sem duplicar", "Registrar chegada com foto; tentar registrar de novo na mesma loja: deve recusar.", "ponto", ""],
    ["f-relatorio", "📱 App do funcionário (celular)", "Relatório: concluir, “não terminei” e só orçamento", "Enviar um relatório de cada tipo; conferir o aviso “CONTINUA EM ANDAMENTO” e o botão “Concluir agora”.", "relatorios", "#340"],
    ["f-abastecimento", "📱 App do funcionário (celular)", "Abastecimento (valor por litro, litros, comprovante do posto)", "Marcar \"Abasteci\", ler o comprovante (foto/PDF) ou digitar dois dos três valores; aparece em 🚗 Veículos (R$, litros, R$/km). Precisa do abastecimento.sql.", "veiculos", ""],
    ["p-combustivel", "🖥️ Painel do dono", "Combustível firma (gasto por mês e por carro)", "Abrir ⛽ Combustível firma: ver o gasto do mês, por carro, lançar um abastecimento à mão ou por comprovante.", "combustivel", ""],
    ["f-saida-loja", "📱 App do funcionário (celular)", "Saída da loja com KM e combustível", "Registrar a saída; KM do trecho aparece no painel (ponto a ponto).", "veiculos", ""],
    ["f-pendencias", "📱 App do funcionário (celular)", "📋 Pendências para fechar", "Sair da loja sem relatório: a faixa aparece com botão; enviar o relatório e ela some. (Em outro celular só vale depois do SQL relatorios-hoje.)", "", "#341/#343"],
    ["f-cartao-loja", "📱 App do funcionário (celular)", "Um cartão por loja (vários chamados)", "Loja com 2+ chamados (ex.: Loja 175): um cartão só, chegada/saída uma vez, cada chamado com foto e relatório.", "", "#344"],
    ["f-registros", "📱 App do funcionário (celular)", "Registros de hoje mostram o nome do local", "Concluir um serviço e conferir que o registro do dia ainda mostra o nome da loja.", "", "#347"],
    ["f-busca", "📱 App do funcionário (celular)", "Busca no topo", "Buscar por nº da loja, nº do chamado, cliente e endereço.", "", ""],
    ["f-agenda", "📱 App do funcionário (celular)", "Minha agenda: rota e Iniciar atendimento", "Compromisso com responsável aparece no app; “Ir agora” abre a rota; “Iniciar atendimento” cria o serviço e a chegada.", "agenda", ""],
    ["f-numeros", "📱 App do funcionário (celular)", "Nº do funcionário e Nº do serviço externo", "Aparecem “Nº 07” no topo e “Nº 0001” nos serviços sem chamado/loja (precisa dos SQLs numero-*.sql).", "equipe", ""],
    ["f-ocorrencia", "📱 App do funcionário (celular)", "Problema ou batida no veículo", "Registrar uma ocorrência com foto; aparece em vermelho na tela Hoje (SQL ocorrencias-veiculo.sql).", "veiculos", ""],
    ["f-coleta", "📱 App do funcionário (celular)", "Material liberado para coleta", "Chamado com aviso do BH mostra a faixa 📦 no app do funcionário.", "", ""],

    ["p-hoje", "🖥️ Painel do dono", "Tela Hoje: contagem de chamados e pendências", "Quadros de chamados abertos/concluídos conferem com Serviços BH; faixa de pendências dos chamados.", "hoje", ""],
    ["p-veic-manut", "🖥️ Painel do dono", "Manutenção do carro e combustível", "Lançar a etiqueta de troca; alerta na Hoje quando faltar ≤ 1.000 km; combustível reserva/1/4 vem do app do funcionário.", "veiculos", "#339"],
    ["p-historico", "🖥️ Painel do dono", "📅 Histórico de visitas por loja", "Abrir um serviço da Loja 175 → Histórico de visitas: dias, quem foi, chegada, saída, chamados e relatórios batem com o real.", "servicos", "#345"],
    ["p-osvalor", "🖥️ Painel do dono", "💲 OS e valor aprovado", "Gravar OS 42271 / R$ 600,00 e OS 43921 / R$ 1.200,00; depois atualizar chamados pelo portal e conferir que a linha continua.", "servicos", "#345"],
    ["p-caixa", "🖥️ Painel do dono", "Colar chamados do portal, caixa e lançamento", "Colar lista do portal, lançar, conferir mesmo funcionário por loja, urgente e finalizados automáticos.", "servicos", ""],
    ["p-material", "🖥️ Painel do dono", "Aguardando material / Não terminei / Retorno", "Testar os três botões na janela do serviço (e as fotos antes/depois do retorno).", "servicos", ""],
    ["p-coleta-motorista", "🖥️ Painel do dono", "Coleta de material pelo motorista", "Em 🚚 Coletas de material: criar a coleta (motorista, local, chamados, lista), conferir no app do motorista (peguei/parte/faltou + fotos) e anotar nos serviços.", "coletas", ""],
    ["p-req-material", "🖥️ Painel do dono", "Aguardando material: requisição do portal", "Em 📦 Aguardando material, colar o texto da requisição do portal (ou foto/PDF): os materiais e quantidades devem preencher; conferir a O.S.", "servicos", ""],
    ["p-coord", "🖥️ Painel do dono", "Orçamentos por coordenador e mensagem", "Filtro de coordenador e botão “📋 Coordenador” montam a mensagem certa.", "servicos", ""],
    ["p-agenda", "🖥️ Painel do dono", "Agenda: tipos, endereço automático, enviar ao app, virar serviço", "Criar tipo “Retorno”; digitar “Retorno na Primax Betim” e ver o endereço; “Salvar e enviar ao app”; “Virar serviço”.", "agenda", ""],
    ["p-desfazer", "🖥️ Painel do dono", "↩ Desfazer e 🔙 voltar de tela", "Editar/apagar algo e desfazer; voltar para a aba anterior (PR #336 precisa estar mesclada).", "", "#336"],
    ["p-empresa", "🖥️ Painel do dono", "Dados da empresa no celular", "Linhas legíveis, valor com largura toda, copiar e compartilhar funcionam.", "empresa", "#338"],
    ["p-aparelhos", "🖥️ Painel do dono", "📱 Aparelhos: bloquear e liberar", "Rodar aparelhos.sql; entrar com um celular de teste; bloquear pelo computador; conferir que ele cai na tela de bloqueio em até 1 minuto; liberar.", "aparelhos", "#346"],
    ["p-esposa", "🖥️ Painel do dono", "Login da esposa com acesso total", "Criar o login no Supabase, adicionar em 📱 Aparelhos → Pessoas com acesso total, instalar no celular dela e entrar.", "aparelhos", "#346"],
    ["p-orc-previa", "🖥️ Painel do dono", "Prévia do orçamento e laudo para o portal", "Abrir a prévia em PDF antes de enviar; gerar o laudo (300 caracteres).", "orcamentos", ""],

    ["l-contas", "📄 Leitura de arquivos reais (foto/PDF)", "Contas de casa: fatura, boleto, Cemig, Detran", "Ler 1 conta de cada tipo com foto/PDF real; conferir valor, vencimento e nome.", "casa", ""],
    ["l-acordo", "📄 Leitura de arquivos reais (foto/PDF)", "Acordo de dívida (Inter)", "Ler o print/PDF real do acordo; conferir as parcelas.", "casa", ""],
    ["l-pix", "📄 Leitura de arquivos reais (foto/PDF)", "Comprovante de Pix: saída, de conta da casa e recebido", "Ler um de cada; o recebido dá baixa na nota (ex.: Primax).", "pagamentos", "#335/#337"],
    ["l-demo", "📄 Leitura de arquivos reais (foto/PDF)", "Pix de parceiro/funcionário vai direto para 📄 Demonstrativos e gera o PDF", "Ler o comprovante de um parceiro (com serviço em andamento): deve reconhecer pelo CNPJ/nome, dar baixa no pagamento combinado e abrir o demonstrativo; gerar a prévia/PDF com o comprovante anexado. Pix para a esposa: pede \"💍 É o cônjuge\"; para outra pessoa fica em aberto.", "demonstrativos", ""],
    ["f-luzes", "App do funcionário", "Luzes de alerta do painel na tela de KM", "Em Veículo — KM, marque uma luz (ex.: óleo) ou \"Nenhuma luz acesa\" e envie. É opcional: dá para enviar sem marcar nada. No painel (Hoje e 🚗 Veículos) a luz aparece; luz grave em vermelho. Combustível na reserva = URGENTE. Precisa do servicos/luzes-painel.sql.", "veiculos", ""],
    ["f-ordem", "App do funcionário", "Ordem do dia obrigatória (não pula passo)", "Tente registrar a Chegada sem a Saída do veículo (motorista), a Foto ou Saída sem a Chegada, e a Saída sem enviar o Relatório: o app deve mostrar \"🔒 Siga a ordem do dia\". Na ordem certa deve deixar. Funcionário que não dirige não tem os passos do carro.", "ponto", ""],
    ["f-ajuda", "App do funcionário", "🆘 Botão de ajuda (carro com problema)", "No celular do motorista toque em \"Preciso de ajuda\": confira 192/193/190, \"Ligar\" (abre a chamada) e \"WhatsApp com localização\" (leva o link do mapa). Antes, rode o emergencia.sql e cadastre os contatos em Veículos.", "veiculos", ""],
    ["f-kmimp", "App do funcionário", "KM impossível é bloqueado", "Na Saída ou no Fim, digite um KM com um dígito a mais (ex.: 478500 quando o último é 47850): o app não deixa enviar e pede para conferir.", "veiculos", ""],
    ["p-agenda", "Painel", "Agenda: ✅ Concluído / Reabrir", "Marque um compromisso como \"✓ Concluir\": aparece o selo verde \"Concluído\" e o botão vira \"↩ Reabrir\".", "agenda", ""],
    ["f-orcperto", "App do funcionário", "Orçamentos por perto (fazer ou não)", "Depois de registrar a saída, em “Para onde agora?” aparecem, pelo GPS, orçamentos sem responsável até 10 km, com a hora, km e minutos estimados. “Vou fazer” reserva o orçamento para você (aparece em Meus serviços); “Agora não” esconde até amanhã. Precisa rodar orcamentos-perto.sql.", "servicos", ""],
    ["p-semfunc", "Painel", "Alerta: chamados sem funcionário", "Na tela Hoje, a faixa vermelha “N chamados sem funcionário” (aprovados em destaque). Tocar abre Serviços já filtrado; escolha o funcionário na própria linha (leva junto os outros da mesma loja se confirmar).", "hoje", ""],
    ["p-etapapdf", "Painel", "PDF do portal troca a etapa para executar", "Jogue em 📥 Ler arquivo o PDF de um chamado com OS Aprovada que está como 📐 Orçamento: o app guarda OS, valor e situação e troca a etapa para 🔧 Serviço.", "servicos", ""],
    ["f-orcconcl", "App do funcionário", "Concluir serviço marcado como orçamento avisa", "Em um serviço 📐 Orçamento, tente concluir o relatório: o app avisa que é só orçamento e pergunta antes. Marcando “só a visita para o orçamento”, o serviço vai para 🧾 Orçamento feito.", "", ""],
    ["p-aprovaaguard", "Painel", "PDF com OS aprovada reabre o orçamento feito", "Com um serviço em 🧾 Orçamento feito (aguardando aprovação), jogue o PDF do chamado com OS Aprovada: o serviço volta a Aberto como 🔧 Serviço e aparece para o funcionário executar.", "servicos", ""],
    ["p-cancportal", "Painel", "Chamado cancelado no portal sai do app e avisa", "Jogue o PDF/Detalhes de um chamado CANCELADO que já está no app: ele é retirado (sem serviço executado) ou fica como cancelado (com OS Executada) e a tela Hoje mostra o aviso vermelho com o valor, até você tocar em Entendi.", "hoje", ""],
    ["a-semfunctg", "Avisos/Telegram", "Telegram lista chamados sem funcionário", "Depois de rodar chamados-sem-funcionario-telegram.sql: às 08:00 e 14:00 a mensagem de atualização dos chamados traz a linha 👷 com os números sem funcionário. O menu Serviços BH mostra a bolinha vermelha com a quantidade.", "", ""],
    ["p-lupaserv", "Painel", "Lupa 🔎 em Serviços BH (chamado ou loja)", "Em Serviços BH, digite no campo 🔎 o nº do chamado (ex.: 15521 ou só 155) ou o nº da loja (320 ou 0320): a lista mostra só aquela loja/chamado. Se for concluído, aparece o botão para procurar em todos.", "servicos", ""],
    ["p-orcconf", "Painel", "Orçamento: conferência dos itens ao salvar", "Num orçamento, ponha um cabo com unidade m² e a descrição \"Cabo de 4,mm\" e outro item todo em MAIÚSCULAS; ao salvar ou ver a prévia o app deve trocar para m, \"4 mm\" e minúsculas e avisar o que mudou.", "orcamentos", ""],
    ["p-filtrocentro", "Painel", "Colar página do portal com filtro \"Selecione uma opção\"", "Cole uma página da lista do portal 360 que mostre o filtro \"Centro / Selecione uma opção\": o app não deve criar chamado nem serviço com esse nome.", "servicos", ""],
    ["f-kmchegada", "App do funcionário", "Motorista: chegada e saída com KM e foto do painel", "Motorista: ao tocar em Chegada abre o KM (loja, KM, combustível, foto do painel tirada na hora) e isso já vale como chegada, com GPS, sem foto do local. Ao enviar o relatório e tocar em Saída, abre o KM da saída (vale como saída) e depois \"Para onde agora?\". No painel (Ponto e Veículos) aparecem a chegada, a saída e o KM de cada trecho. Precisa do SQL km-chegada.sql.", "veiculos", ""],
    ["f-rotacompleta", "App do funcionário", "Rota sugerida das paradas e orçamentos no caminho", "Depois de registrar a saída de uma loja, em \"Para onde agora?\" confira o quadro \"🗺️ Rota sugerida\" (ordem, km, total e o botão do Maps com todas as paradas) e, em \"Orçamentos por perto\", o selo \"🛣️ no seu caminho\" nos que ficam na volta para a empresa.", "servicos", ""],
    ["p-notasorc", "Painel", "📥 Notas e orçamentos juntos (separar, recusar o resto, guardar por CNPJ)", "Em Notas e resultado toque em 📥 Notas e orçamentos e escolha de uma vez notas fiscais, orçamentos e um arquivo qualquer (ex.: declaração). Confira: o resumo separa notas e orçamentos e RECUSA o resto; nota já lançada aparece como \"Já lançada\"; orçamento repetido é recusado; depois toque em 📁 Por CNPJ e veja notas e orçamentos, o que está sem nota e o que está sem orçamento.", "faturamento", ""],
    ["p-combinado", "Painel", "📋 Serviço combinado (entrada, saldo, recibo e repasses)", "Abra 📋 Serviço combinado e toque em ➕ Novo: cliente, serviço, valor total (ex.: R$ 5.000), entrada 50% e, em \"Sócio ou parceiro\", um sócio e um parceiro com o %. Lance a entrada (✍️ ou 📥 comprovante Pix do cliente) e confira: recibo em PDF (prévia), mensagem de cobrança do saldo com o Pix da empresa e o saldo certo. Lance o saldo: o serviço vira QUITADO e abre 💸 Repasses; toque em ✔ Lançar repasses e confira em 👔 Sócios e em 🤝 Parceiros › Serviços fechados (a parte de cada um). Um 2º clique em Lançar repasses NÃO duplica. Mande de novo o mesmo comprovante: deve ser recusado. Um Pix recebido no 📥 Ler arquivo de cliente com serviço combinado em aberto abre a conferência do pagamento.", "combinado", ""],
    ["p-aluguel", "Painel", "🏠 Aluguel casa: contrato, vistoria com fotos e PDF", "Abra 🏠 Aluguel casa → Novo contrato. Preencha locadora/locatário (teste 📷 Ler RG com a foto do RG), condições e, na vistoria, tire fotos de um cômodo. Toque em 👁 Prévia do contrato (PDF): confira o texto, os dados e as fotos no Anexo I. Confira também se faltas aparecem no topo.", "aluguel", ""],
    ["p-lupatela", "Painel", "Lupa 🔎 flutuante em qualquer tela", "Toque no botão azul 🔎 (canto da tela) em qualquer aba, no app do funcionário ou dentro de uma janela: digite parte de um nome, número ou valor; o que não bate some, o texto achado fica marcado e ▲ ▼ vão de um em um. ✕ limpa tudo.", "servicos", ""],
    ["l-nota", "📄 Leitura de arquivos reais (foto/PDF)", "NFS-e e boleto da AGE", "Ler a nota real (PDF/Word) e o boleto ligado a ela.", "faturamento", ""],
    ["l-docs", "📄 Leitura de arquivos reais (foto/PDF)", "CNH, Cartão CNPJ e certidões", "Ler os documentos reais; conferir os campos.", "docs", ""],
    ["a-comunicado", "Painel", "Avisos do BH: comunicados somem depois da data", "Cole um comunicado do BH (horário de Natal/recesso): as linhas viram 📢 comunicado, com \"some após dd/mm\", e saem sozinhas depois da data. Pedido de nota de verdade (com nº da nota ou chamado) nunca é apagado.", "avisosbh", ""],
    ["l-bh", "📄 Leitura de arquivos reais (foto/PDF)", "Avisos do BH: despesa (SAS), coleta de material, PDF do chamado", "Ler cada tipo com arquivo real.", "avisosbh", ""],
    ["l-seguro", "📄 Leitura de arquivos reais (foto/PDF)", "Apólice e CRLV (seguro dos veículos)", "Ler a apólice real; conferir vigência e telefones.", "seguro", ""],

    ["a-push", "🔔 Avisos e Telegram", "Lembretes com o app fechado (push)", "Seguir servicos/lembretes-funcoes/LEIA-ME.md; lembrete para daqui a 2 minutos com o app fechado.", "lembretes", ""],
    ["a-telegram", "🔔 Avisos e Telegram", "Telegram: impostos, chamados 08h/14h, agenda e carro", "Rodar cada fluxo em GitHub → Actions → Run workflow e ver se a mensagem chega (carro: manutencao-telegram.sql primeiro).", "", "#339"],
    ["a-videos", "🔔 Avisos e Telegram", "Vídeos da aba Como usar e página de apresentação", "Ver os vídeos com som; conferir a legenda e o link público.", "videos", ""],
  ];
  var cfg = { itens: {}, extras: [] }, P = null, existe = false, filtro = "pend";

  function carregar(depois) {
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0]; existe = !!c;
      if (c && c.valor && typeof c.valor === "object") cfg = c.valor;
      else { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null") || cfg; } catch (e) { /* sem cópia */ } }
    }).catch(function () { try { cfg = JSON.parse(localStorage.getItem(LOCAL) || "null") || cfg; } catch (e) { /* sem cópia */ } }).then(function () {
      cfg.itens = cfg.itens || {}; cfg.extras = cfg.extras || []; depois();
    });
  }
  function gravar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(cfg)); } catch (e) { /* sem armazenamento */ }
    var reg = { chave: CH, valor: cfg, atualizado_em: new Date().toISOString() };
    return Promise.resolve(P.sb.from("app_config").upsert(reg, { onConflict: "chave" })).then(function (r) { if (r && r.error) throw r.error; existe = true; })
      .catch(function (e) { A.avisar("Não salvou no servidor (ficou só neste aparelho): " + A.msgErro(e), "erro"); });
  }
  function todos() {
    return ITENS.concat((cfg.extras || []).map(function (x) { return [x.id, "➕ Itens meus", x.t, x.c || "", "", ""]; }));
  }
  function est(id) { return cfg.itens[id] || { s: "" }; }
  function txtItem(it) {
    var e = est(it[0]);
    return (e.s === "ok" ? "✅ " : e.s === "ruim" ? "❌ " : "⬜ ") + it[2] + (it[5] ? " [" + it[5] + "]" : "") + (e.nota ? "\n   Anotação: " + e.nota : "") + (e.em ? "  (" + e.em.slice(8, 10) + "/" + e.em.slice(5, 7) + ")" : "");
  }
  function relatorio(so) {
    var ls = todos().filter(function (it) { var s = est(it[0]).s; return so === "ruim" ? s === "ruim" : so === "pend" ? s !== "ok" : true; });
    if (!ls.length) return "";
    var gr = {}, ordem = [];
    ls.forEach(function (it) { if (!gr[it[1]]) { gr[it[1]] = []; ordem.push(it[1]); } gr[it[1]].push(it); });
    var tot = todos(), ok = tot.filter(function (it) { return est(it[0]).s === "ok"; }).length, ruim = tot.filter(function (it) { return est(it[0]).s === "ruim"; }).length;
    return "🧪 Testes do app AGE — " + ok + " aprovados, " + ruim + " para reparo, " + (tot.length - ok - ruim) + " sem testar (de " + tot.length + ")\n\n" +
      ordem.map(function (g) { return g + "\n" + gr[g].map(txtItem).join("\n"); }).join("\n\n");
  }
  function copiar(t) {
    if (!t) { A.avisar("Nada para copiar com este filtro.", "erro"); return; }
    var fim = function () { A.avisar("📋 Copiado. Cole na conversa com o assistente.", "ok"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(fim, function () { A.compartilhar({ titulo: "Testes do app", texto: t }); });
    else A.compartilhar({ titulo: "Testes do app", texto: t });
  }

  // 📱 relatórios enviados do app do funcionário (modo teste) — servicos/testes-campo.sql
  function carregarCampo(box) {
    if (!box) return;
    Promise.resolve(P.sb.from("testes_campo_relatorios").select("*").order("dia", { ascending: false }).limit(14)).then(function (r) {
      if (r.error) { box.innerHTML = /testes_campo_relatorios|schema cache|does not exist/i.test(r.error.message || "") ? '<div class="cartao"><b>📱 Relatórios de campo</b><div class="peq mudo">Para o app do funcionário enviar os testes para cá, rode o <b>testes-campo.sql</b> no Supabase (projeto age-servicos).</div></div>' : ""; return; }
      var rs = r.data || [];
      if (!rs.length) { box.innerHTML = '<div class="cartao"><b>📱 Relatórios de campo</b><div class="peq mudo">Nenhum relatório enviado ainda. No app do funcionário (com <b>&amp;teste=1</b> no link): 🧪 Testes de campo → 💾 Enviar ao painel do dono.</div></div>'; return; }
      var caminhos = []; rs.forEach(function (x) { (x.fotos || []).forEach(function (f) { caminhos.push(f); }); });
      var p = caminhos.length ? Promise.resolve(P.sb.storage.from("fotos").createSignedUrls(caminhos, 3600)).then(function (l) { var m = {}; ((l && l.data) || []).forEach(function (u) { if (u.path) m[u.path] = u.signedUrl; }); return m; }).catch(function () { return {}; }) : Promise.resolve({});
      p.then(function (urls) {
        var nome = function (id) { var f = ((P.S && P.S.func) || []).filter(function (z) { return z.id === id; })[0]; return f ? f.nome : "Funcionário"; };
        box.innerHTML = rs.map(function (x) {
          var it = (x.dados && x.dados.itens) || [], er = (x.dados && x.dados.erros) || [];
          var ok = it.filter(function (i) { return i.s === "ok"; }), ruim = it.filter(function (i) { return i.s === "ruim"; }), falta = it.filter(function (i) { return !i.s; });
          return '<div class="cartao"><div class="linha"><b>📱 Relatório de campo — ' + esc(A.dataSimples(x.dia)) + " · " + esc(nome(x.funcionario_id)) + '</b></div>' +
            '<div class="peq mudo">Enviado em ' + esc(A.dataHora(x.atualizado_em)) + '</div>' +
            '<div class="linha" style="gap:8px;flex-wrap:wrap;margin:6px 0"><span class="selo bom">✅ ' + ok.length + ' funcionaram</span><span class="selo critico">❌ ' + ruim.length + ' com problema</span><span class="selo">⏳ ' + falta.length + ' sem testar</span>' + (er.length ? '<span class="selo critico">⚠️ ' + er.length + " erro(s) do app</span>" : "") + "</div>" +
            (ruim.length ? "<b>❌ Precisa de reparo</b>" + ruim.map(function (i) { return '<div style="border-left:4px solid var(--critico,#b91c1c);padding:4px 10px;margin:6px 0"><b>' + esc(i.titulo) + "</b>" + (i.nota ? "<div>" + esc(i.nota) + "</div>" : "") +
              '<div class="linha" style="gap:6px;flex-wrap:wrap">' + (i.fotos || []).map(function (f) { return urls[f] ? '<a target="_blank" rel="noopener" href="' + esc(urls[f]) + '"><img alt="foto" style="height:72px;border-radius:6px" src="' + esc(urls[f]) + '"></a>' : ""; }).join("") + "</div></div>"; }).join("") : "") +
            (er.length ? "<b>⚠️ Erros que o app mostrou</b>" + er.slice(0, 10).map(function (e) { return '<div class="peq">' + esc(A.dataHora(e.em)) + " — " + esc(e.t) + "</div>"; }).join("") : "") +
            (ok.length ? "<details><summary><b>✔ Confirmados (" + ok.length + ")</b></summary>" + ok.map(function (i) { return '<div class="peq">✅ ' + esc(i.titulo) + (i.nota ? " — " + esc(i.nota) : "") + "</div>"; }).join("") + "</details>" : "") +
            (falta.length ? "<details><summary>⏳ Sem testar (" + falta.length + ")</summary>" + falta.map(function (i) { return '<div class="peq">' + esc(i.titulo) + "</div>"; }).join("") + "</details>" : "") +
            '<div class="acoes"><button class="peq" data-tc-copiar="' + x.id + '">📋 Copiar para o assistente</button></div></div>';
        }).join("");
        $$("[data-tc-copiar]", box).forEach(function (b) { b.onclick = function () {
          var x = rs.filter(function (z) { return z.id === b.dataset.tcCopiar; })[0], it = x.dados.itens || [], er = x.dados.erros || [];
          var t = "TESTES DE CAMPO — " + A.dataSimples(x.dia) + "\n\n❌ PRECISA DE REPARO\n" + (it.filter(function (i) { return i.s === "ruim"; }).map(function (i) { return "• " + i.titulo + " — " + (i.nota || "sem anotação") + ((i.fotos || []).length ? " (" + i.fotos.length + " foto(s))" : ""); }).join("\n") || "nenhum") +
            "\n\n✅ CONFIRMADOS\n" + (it.filter(function (i) { return i.s === "ok"; }).map(function (i) { return "• " + i.titulo; }).join("\n") || "nenhum") + "\n\n⚠️ ERROS\n" + (er.slice(0, 15).map(function (e) { return "• " + e.t; }).join("\n") || "nenhum");
          copiar(t);
        }; });
      });
    }).catch(function () { box.innerHTML = ""; });
  }

  function desenhar(c) {
    var tot = todos(), ok = tot.filter(function (it) { return est(it[0]).s === "ok"; }).length, ruim = tot.filter(function (it) { return est(it[0]).s === "ruim"; }).length;
    var pct = tot.length ? Math.round(ok * 100 / tot.length) : 0;
    var vis = tot.filter(function (it) { var s = est(it[0]).s; return filtro === "todos" || (filtro === "pend" && s !== "ok") || (filtro === "ruim" && s === "ruim") || (filtro === "ok" && s === "ok"); });
    var gr = {}, ordem = [];
    vis.forEach(function (it) { if (!gr[it[1]]) { gr[it[1]] = []; ordem.push(it[1]); } gr[it[1]].push(it); });
    c.innerHTML = '<div id="ts-campo"></div><div class="cartao"><h3 style="margin-top:0">🧪 Testes do app</h3>' +
      '<p class="mudo peq" style="margin-top:0">Marque cada item depois de testar: <b>✅ Aprovado</b> ou <b>❌ Precisa de reparo</b> (anote o que deu errado). O assistente <b>não vê</b> o seu banco: para ele corrigir, toque em <b>📋 Copiar o que precisa de reparo</b> e cole na conversa (junto com prints, se puder).</p>' +
      '<div class="linha" style="gap:8px;flex-wrap:wrap"><span class="selo bom">✅ ' + ok + ' aprovados</span><span class="selo critico">❌ ' + ruim + ' para reparo</span><span class="selo">⬜ ' + (tot.length - ok - ruim) + ' sem testar</span><b class="dir">' + pct + "%</b></div>" +
      '<div style="height:8px;background:var(--borda);border-radius:6px;margin:8px 0"><div style="height:8px;width:' + pct + '%;background:var(--bom,#15803d);border-radius:6px"></div></div>' +
      '<div class="acoes"><select id="ts-f"><option value="pend">Falta testar / reparo</option><option value="ruim">Só os que precisam de reparo</option><option value="ok">Só os aprovados</option><option value="todos">Todos</option></select>' +
      '<button class="prim" id="ts-rep">📋 Copiar o que precisa de reparo</button><button id="ts-pend">📋 Copiar o que falta</button><button id="ts-todos">📋 Copiar tudo</button><button id="ts-comp">📤 Compartilhar</button></div></div>' +
      (ordem.length ? ordem.map(function (g) {
        return '<div class="cartao"><h3 style="margin-top:0">' + esc(g) + "</h3>" + gr[g].map(function (it) {
          var e = est(it[0]), cor = e.s === "ok" ? "var(--bom,#15803d)" : e.s === "ruim" ? "var(--critico,#b91c1c)" : "var(--borda)";
          return '<div style="border-left:4px solid ' + cor + ';padding:6px 10px;margin:8px 0;background:var(--fundo2,transparent)"><div><b>' + esc(it[2]) + "</b>" + (it[5] ? ' <span class="selo">' + esc(it[5]) + "</span>" : "") + "</div>" +
            (it[3] ? '<div class="peq mudo">' + esc(it[3]) + "</div>" : "") +
            '<div class="acoes" style="margin-top:6px"><button class="peq ' + (e.s === "ok" ? "bom" : "") + '" data-ts="ok|' + esc(it[0]) + '">✅ Aprovado</button><button class="peq ' + (e.s === "ruim" ? "perigo" : "") + '" data-ts="ruim|' + esc(it[0]) + '">❌ Precisa de reparo</button>' +
            (e.s ? '<button class="peq" data-ts="|' + esc(it[0]) + '">⬜ Limpar</button>' : "") + (it[4] ? '<a class="botao peq" href="#' + esc(it[4]) + '">Abrir a aba</a>' : "") + "</div>" +
            '<input class="peq" data-tn="' + esc(it[0]) + '" placeholder="O que deu errado / observação" value="' + esc(e.nota || "") + '" style="width:100%;margin-top:4px"></div>';
        }).join("") + "</div>";
      }).join("") : '<div class="cartao vazio">Nada neste filtro.</div>') +
      '<div class="cartao"><h3 style="margin-top:0">➕ Item meu</h3><div class="acoes"><input id="ts-novo" placeholder="O que testar (ex.: botão X no celular da esposa)" style="min-width:260px"><button id="ts-add">Adicionar</button></div></div>';
    carregarCampo($("#ts-campo", c));
    $("#ts-f", c).value = filtro;
    $("#ts-f", c).onchange = function () { filtro = this.value; desenhar(c); };
    $("#ts-rep", c).onclick = function () { copiar(relatorio("ruim")); };
    $("#ts-pend", c).onclick = function () { copiar(relatorio("pend")); };
    $("#ts-todos", c).onclick = function () { copiar(relatorio("todos")); };
    $("#ts-comp", c).onclick = function () { var t = relatorio("pend"); if (t) A.compartilhar({ titulo: "Testes do app AGE", texto: t }); };
    $$("[data-ts]", c).forEach(function (b) {
      b.onclick = function () {
        var p = b.dataset.ts.split("|"), id = p[1], e = cfg.itens[id] || {};
        if (!p[0]) delete cfg.itens[id];
        else { e.s = p[0]; e.em = A.isoLocal(new Date()); cfg.itens[id] = e; }
        var pos = window.scrollY; gravar().then(function () { desenhar(c); window.scrollTo(0, pos); });
      };
    });
    $$("[data-tn]", c).forEach(function (i) {
      i.onchange = function () { var id = i.dataset.tn, e = cfg.itens[id] || { s: "" }; e.nota = i.value.trim(); if (!e.em) e.em = A.isoLocal(new Date()); cfg.itens[id] = e; gravar(); };
    });
    $("#ts-add", c).onclick = function () {
      var t = $("#ts-novo", c).value.trim(); if (!t) return;
      cfg.extras.push({ id: "x-" + Date.now(), t: t }); gravar().then(function () { desenhar(c); });
    };
  }
  function ver(c, ctx) { P = ctx; c.innerHTML = '<div class="cartao">Carregando...</div>'; carregar(function () { desenhar(c); }); }
  window.AGE_TESTES = { ver: ver, itens: ITENS };
})();
