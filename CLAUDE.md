# Instruções do projeto (lidas a cada sessão)

Dono: AGE Elétrica e Pintura. Idioma: **português do Brasil**. Estilo pedido: profissional, objetivo, sincero,
buscar o melhor resultado e **não cometer erros**. Não afirmar que algo funciona sem ter testado; dizer o que foi
testado e o que não foi.

## Como trabalhamos
- O dono usa o app pelo celular/PC, faz o **merge das PRs** e **roda os SQLs** sozinho. Eu implemento, testo, empurro a
  branch e abro a PR (via `gh api`, sem `gh pr`). Nunca criar PR sem o dono pedir ou já ser o combinado da tarefa.
- Branch de trabalho: `claude/<assunto>`. Commits terminam com `Co-Authored-By` e `Claude-Session` (ver sistema).
- Depois do merge o dono diz "Já fiz o merge, pode seguir": conferir `merged` e seguir para a próxima tarefa.
- **Nunca** pedir nem guardar chaves secretas (service_role, tokens do Mercado Pago/Brevo/Asaas/Nuvem Fiscal). Elas ficam só nos
  segredos do Supabase. A chave anon/publishable pode ficar nos `config.js`.
- Dados pessoais e do cliente não vão para serviços externos.

## Regra permanente (dono, 12/12/2026)
**Tudo que envolver documento, nota, comprovante ou qualquer arquivo a anexar/baixar deve ter leitura automática e preenchimento dos campos** (foto ou PDF),
com os campos editáveis e aviso "confira antes de salvar". Use `AGE_PAG.lerArquivo` (PDF/foto → texto, OCR no próprio aparelho) + um leitor próprio do documento
(ex.: `lerCnh` em `admin.js`). Não guardar a foto quando só os dados bastam (privacidade). Dizer ao dono que a leitura de foto depende da qualidade da imagem.

## Regra permanente (dono, 13/12/2026): como enviar vídeos
**Sempre que eu enviar um vídeo ao dono**, escrever na mensagem, para cada arquivo: o **nome do arquivo**, se está **SEM SOM** ou **COM SOM** (voz) e, se for para
**trocar no app**, o **nome final exato do arquivo no repositório** (o arquivo já sai salvo com esse nome, para ele só copiar/substituir) e **em que parte do app entra**
(ex.: aba 🎬 Como usar, `apresentacao.html`, vendas do Anuncia Aí). Vídeo só para ver/aprovar: dizer que ainda não entra no app. Não mudar o nome sem avisar
(mudou o vídeo = nome novo para furar o cache; dizer o nome antigo que sai).

## `servicos/` — painel AGE (PWA estática, sem build)
- Módulos em IIFE `window.AGE_*`; helper comum `window.AGE` (esc, $, $$, janela, avisar, confirmar, dinheiro, lerNumero…);
  no admin o contexto é `P` (P.sb, P.S, P.q, P.rota…).
- **Toda mudança em arquivo servido exige subir `CACHE` em `servicos/sw.js` (`age-servicos-vNNN`)**. Ao empilhar PRs há conflito
  nessa linha: merge da main e ficar com o **maior** número.
- Menu: lista `ABAS` e `COR_ABA` em `admin.js`; ordem/trava/ocultar em `configuracoes.js`. Nova aba = rota em `admin.js` + item em `ABAS`
  (+ `ABAS_PERMITIDAS` dos parceiros se for liberar para eles).
- Estado sem SQL novo: tabela `app_config` (chave/valor, RLS de admin). Chaves em uso: `cadastro_caixaescolar`, `abas_ordem`,
  `abas_trava`, `abas_ocultas`, `bh_interessados`, `fotos_portal360`, `avisos_bh`, `boletos_bh`, `modelos_email`, `auditoria_ponto`, `reserva_config`.
  Fotos no bucket `fotos` (`admin/...`).
- Pasta de fotos no PC (File System Access API) precisa de gesto do usuário a cada sessão do navegador (banner "Liberar e salvar").
- Suporte GEDia/SuperMec-BH: `suporte.html/js`; tabelas `gedia_*`, coluna `produto` ('gedia'|'supermec'); aba **Parceiros BH**
  (interessados com data de retorno, R$ 300,00 de instalação + R$ 180,00/mês (mensalidade padrão desde 12/12/2026; parceiros já cadastrados mantêm o valor que está na ficha deles)).
- SQLs ficam em `servicos/*.sql` e são **rodados pelo dono**; ao criar um, avisar e dizer o nome do arquivo.

- **Dados da empresa / titular + leitura de documentos** (14/12/2026, sem SQL novo; `empresa.js`, `leitor-docs-firma.js` = `window.AGE_LERDOC`): em 🏢 Dados da empresa cada linha tem 📋 Copiar e 📤 Compartilhar (menu do celular; no PC abre o WhatsApp), mais "📤 Compartilhar tudo", "💳 Dados bancários" (bloco pronto: razão social, CNPJ, banco, agência, conta, titular, Pix) e "📄 Ler documento" (só os dados, o arquivo não é guardado). Grupo novo "Dados pessoais do titular". Em 📁 Documentos da firma o arquivo é lido ao anexar: sugere nome, categoria e validade e mostra os dados em caixas editáveis ("confira antes de salvar"; marcadas só o que é novo/diferente) que vão para `empresa_dados` ao guardar. Reconhece Cartão CNPJ, dados bancários/comprovante, CNH (nome, CPF, nº, categoria, validade) e certidões (validade). Testado com texto simulado e Supabase simulado; **não** com PDF/foto real nem no celular (o leitor do Cartão CNPJ lê por rótulos; o layout real pode variar). Vale para AGE e parceiros BH (mesmos arquivos).

- **Acordo de dívida (banco/cartão) em 🧾 Impostos e dívidas** (14/12/2026, sem SQL novo; `lerAcordo`/`lerAcordos` em `impostos.js`): botão "🤝 Acordo" e também reconhecido pelo "📷 Escanear" (`tipoDoc` = "acordo"; acordo **nunca** é lançado sozinho, sempre abre a tela de conferência). Lê credor, produto, nº do contrato, valor atualizado, desconto, valor do acordo, entrada, N x de R$, vencimento da entrada e a lista de parcelas (as "Pagas" com a data de pagamento); completa as parcelas que o print cortou pela regra (entrada + demais no mesmo dia do mês); mostra a soma contra o valor do acordo e recusa contrato já cadastrado. Cadastra o parcelamento (`numero` = contrato) com todas as parcelas e as pagas já baixadas. Testado só com o texto digitado do print do Inter (Cartão CDPJ) e dados simulados; OCR real e outros bancos não testados.

- **Contas de casa: mais modelos de print** (14/12/2026, `lerConta` em `contas-casa.js`): boleto pelo **código de barras de 44 dígitos** (valor e vencimento pelo fator; pode quebrar a linha), "Total R$ 297" sem centavos, vencimento "15/dez" (sem ano) e rótulo/data em colunas separadas, **único valor em reais da tela** (conta de operadora "Detalhes da conta"), "Fixo + Banda Larga" = Internet, Protev = Carro (editável), nome pela linha acima de "CNPJ:". Tela de **limite do cartão** não vira conta: avisa para enviar a "Fatura do cartão". Testado com o texto digitado dos 3 prints do dono (telefonia, boleto Protev/Bradesco, limite do cartão) e dados simulados; OCR real não testado.

## `parceiros-bh/` — kit dos parceiros do BH
- Cada parceiro tem **o próprio Supabase** e o próprio link; `gerar.mjs` (um) e `gerar-todos.mjs` (lista `parceiros.json`) montam o app em `dist/`.
- Modo `parceiro-bh` e `ABAS_PERMITIDAS` em `config.js`. Abas padrão do parceiro definidas pelo dono (ver `gerar.mjs`);
  ficam só na AGE: Prefeitura, Cadastro Caixa Escolar, Orçamentos de materiais, Ficha da obra, Parceiros, Custo de obras, Reserva,
  Contas de casa, Prospecção, Lava-jato, Tabela de preço, Suporte GEDia.
- Para gerar o app de um parceiro: URL do Supabase + chave anon dele.

## Como testar
- Playwright (já instalado no ambiente) com Supabase simulado (stub) e `python3 -m http.server` na pasta. **Testar o HTML renderizado**
  (um `+ +` já gerou "NaN" no menu). Dizer ao dono que o teste foi com dados simulados.

## Decisões já tomadas (não reabrir sem motivo)
- Endereço usado em documentos/propostas e Caixa Escolar: **R. das Petúnias, 1319, Belo Horizonte - MG, 30690-020** (confirmar CEP no Cartão CNPJ).
  O endereço do site público ainda não foi alterado (pergunta em aberto).
- Orçamentos: "📐 Orçamentos dos clientes" (serviço) e "🏪 Orçamentos de materiais" (lojas); a tabela se chama "💲 Tabela de preço de material".
  Não criar outro módulo no lugar: o dono pediu **só trocar os nomes**.
- Página de propaganda do porteiro eletrônico: `site/portaria/` (link em Dados da empresa → Sites e links).

## Pendências conhecidas
- Dono: conferir endereço em Dados da empresa; corrigir itens e anexar documentos no Cadastro Caixa Escolar (status do registro no CREA/CAU).
- Parceiros BH: gerar o primeiro app quando o parceiro mandar URL + chave anon.
- NFS-e (Nuvem Fiscal) fase 2: bloqueada/não iniciada.
- Perguntas abertas ao dono: separar aba de preço de material vs. serviço; acesso de suporte separado para parceiros.

- **Plano pago do Supabase (início de 2027, decisão do dono):** o dono vai assinar um plano pago (ele citou US$ 47/mês; Pro costuma ser ~US$ 25 + computação por projeto extra: conferir preço na página do Supabase) para ter cada parceiro BH e cada cliente GEDia (inclui a Mobelli) com **projeto próprio dentro da conta dele**, sem o limite de 2 projetos grátis. **Quando ele avisar que assinou:** preparar o roteiro de criação dos projetos (SQL + link do app, `gerar.mjs`/`gedia-instalar.sql`) e deixar o passo a passo pronto no repositório. Avisar sobre LGPD (acesso da AGE aos dados dos clientes) nos termos. Até lá, nada a fazer.
- `supabase.sql` com a regra de motorista/CNH já rodado no `age-servicos` (12/12/2026); GEDia: rodar `gedia-instalar.sql` no projeto de cada cliente quando existir.

## Outro projeto do dono
`anuncia-ai` (repo separado, Supabase próprio): app de artes com assinatura (Mercado Pago). Tem o seu próprio `CLAUDE.md`.
- **Arquivo de fotos → portal 360** (auditável): cada serviço mostra o nº do chamado (ou "OS" da prefeitura; "sem nº de chamado" se não houver) e o selo ⏳/✅ de lançamento das fotos no portal 360 do BH, com data editável. Chave `fotos_portal360` em `app_config` (sem SQL novo) = `{lancado: {id_do_serviço: {data, em, por}}, hist: [{sid, acao, data, em, por, loja, num}]}`. **Todo** ato (marcar, mudar data, desmarcar) entra em `hist` com e-mail de quem fez e hora; nunca é apagado (máx. 3000). Aba mostra a tabela de auditoria e baixa CSV; filtro "Portal 360" (falta lançar / já lançados).
- **Laudo para o portal** (`servicos/laudo-portal.js`, `window.AGE_LAUDO`): botão "📝 Laudo para o portal" na janela do serviço; formulário (problema, itens com quantidade — perfilado, eletroduto, circuito com tipo e bitola, disjuntor, pontos, quadro, pintura —, prazo, observações) que monta o texto da Descrição do portal 360 com redação revisada; editável, copia. No app do parceiro a assinatura do laudo é a da empresa dele (`config.js` → EMPRESA). O portal aceita **no máximo 300 caracteres** na Descrição: o texto sai compacto por padrão, com contador (limite editável) e aviso ao copiar se passar; "versão completa" opcional. Não grava nada.
- **Não terminei / preciso voltar** (sem SQL novo): no app do funcionário (`funcionario.js`, relatório) a caixa "↩️ Não terminei: preciso voltar" pede data e o que falta; envia o relatório **sem concluir** (serviço segue em andamento, o chamado fica aberto) com a marca `↩️ NÃO TERMINEI — voltar em dd/mm/aaaa. Falta: …` no início da descrição. O dono tem o botão "↩️ Não terminei: voltar" na janela do serviço (grava a linha `↩️ dd/mm/aaaa: visita feita, serviço NÃO terminado. Falta: …. Voltar em dd/mm/aaaa.` na descrição e põe a data prevista). `voltaDe`/`seloVolta` em `admin.js` leem as duas formas: selo na lista e na janela do serviço e aviso em "Pendências dos chamados" (Hoje); some quando sai um relatório mais novo ou o serviço é concluído. Não mexer nesses textos sem ajustar a leitura.
- **Mesmo funcionário por loja**: chamado novo de loja que já tem chamado aberto/em andamento da mesma área com funcionário ativo vai para o mesmo (`funcionarioDaLoja` em `admin.js`; mesma `loja_id` ou mesmo nome de cliente; prefeituras ficam de fora). Em "Novo serviço" vem pré-selecionado com dica (editável); no lançamento em lote do portal já sai atribuído, com aviso. Sem SQL novo.
- **Arquivo de fotos → editar**: cada serviço tem "✏️ Editar este serviço": corrige o nº do chamado (ou OS da prefeitura) da obra e apaga o serviço duplicado (relatórios/fotos continuam guardados; `relatorios.servico_id` fica nulo). Sem SQL novo.
- **Colar chamados do portal**: página de uma loja só (título "0320 - NOME - Loja", linhas sem o centro) usa o centro do título (`lerListaChamados`/`lerLinhas` em `admin.js`).
- **Retroativos na caixa de chamados**: a tabela "Retroativos ignorados" tem o botão "➕ Incluir mesmo assim" por chamado (libera o nº em `age_chamados_liberados` e põe na caixa).
- **Chamados no app do parceiro**: `EH_AGE` em `admin.js` vem de `IDENTIDADE` (CNPJ/nomes do `config.js`; padrão AGE). Chamado/OS em nome de outra firma = "outro prestador" e sai da caixa. Parceiro sem `chamadosDesde` aceita chamados de qualquer data (só a AGE usa corte em 22/10/2026). A tabela de retroativos sai ordenada por data.
- **Aba Finalizados/Cancelados do portal**: colar a lista (colunas ... Centro, "Encerramento"/"Cancelamento") é reconhecido (`lerLinhas`, modo `fin`/`canc`; centro só em números). Finalizados ignoram o corte de data e vão para "📥 Registrar finalizados no histórico" (aba Executados, com a data de encerramento).
- **Finalizados automáticos**: ao colar a lista na caixa, os finalizados do portal que não estão no app são registrados sozinhos no histórico (aba Executados), sem trocar de tela (`registrarFinAuto` + parâmetro `auto` de `lancarCaixa`). Outros prestadores e cancelados não entram. O botão "📥 Registrar finalizados" continua para o que sobrar. **Mais de 10 finalizados de uma vez pedem confirmação** (`A.confirmar`); se cancelar, ficam na caixa e o botão registra depois.

- **PDF "CHAMADO MANUTENÇÃO Nº …"** (impressão da tela de um chamado no portal): `lerChamadoPdf` em `admin.js` (chamado por `lerChamado`) devolve o mesmo formato da tela Detalhes (centro, local, descrição, abertura, status, OS e requisições da AGE, outro prestador); entra pela Entrada de arquivos ou colado. Testado com 2 PDFs reais (ativo e cancelado); cancelado antes do corte vai para "retroativos ignorados".
- **Guia DAE do Detran/Fazenda-MG em 🏠 Contas de casa** (`lerConta` em `contas-casa.js`): lê a linha digitável de convênio (4 blocos de 11 dígitos + DV, mesmo com espaço), valor (do código ou "TOTAL R$"), vencimento (campo "Validade") e nome "Detran (DAE): <histórico>", tipo Carro; "de quem é" continua pelas regras do dono. Testado com a guia real de CNH definitiva (valor, data, nome e tipo lidos) e sem mudar a leitura de 2 boletos de banco; dados simulados no Supabase.
- **Página pública de apresentação para parceiros BH** (`servicos/apresentacao.html`, sem login, noindex, mobile): `https://agemanutencaoeletrica-png.github.io/age-alfa-painel/servicos/apresentacao.html`; mesmos vídeos de `servicos/videos/`, legenda sincronizada, botão de WhatsApp com mensagem pronta e "Copiar o link deste vídeo" (âncoras `#chamados`, `#baixar-pdf`, `#avisos`, `#fotos-laudo`, `#equipe`). Sem preço na página. **Link único para o cliente** (sem `#`): abre com "Ver tudo na ordem" (botão que toca os 6 vídeos em sequência, passa sozinho para o próximo; caixa para desligar) e começa pela **Apresentação do app AGE** (`apresentacao-app-voz-feminina.mp4`, vertical 1080×1920, 48 s, técnica animada feita fora do repo + **voz feminina do CapCut (texto para fala)**, 13/12/2026; substituiu `apresentacao-app-narrado.mp4` com a voz do dono; frases separadas pelas pausas, não conferido de ouvido; só o mp4 está aqui). O link aparece em Dados da empresa → Sites e links ("Apresentação do app AGE em vídeos…", entra sozinho em quem já tinha a lista) e na mensagem do Suporte → Parceiros BH. Ordem: apresentação, chamados, baixar PDFs, avisos, equipe, fotos/laudo. A lista de vídeos/legendas está **copiada** de `videos.js`: ao mudar os vídeos, atualizar os dois. Testada com Playwright (Chromium sem H.264: vídeo não reproduz no teste); link real não aberto.
- **Relatório "Protocolo de Documentos (Despesa)" do SAS ERP** (foto, PDF ou texto, em 📬 Avisos do BH): `lerDespesa` em `avisos-bh.js` lê Loja, Núm. Doc (9 dígitos), tratado como 🧾 PEDIDO DE NOTA (dono, 12/12/2026: "aqui são pedidos de notas fiscais"; antes saía como pagamento), Fornec., Razão Social, Dt. Venc. e Valor (se estiver na página; nas fotos testadas a coluna vinha cortada). Tolerante a OCR (O/I/S/B nos números, razão social sem espaços, vencimento ilegível usa o período do cabeçalho se for um dia só). Linhas duvidosas ganham o selo "conferir"; linhas com o nome da AGE que não deu para ler aparecem num aviso. Entra pela Entrada de arquivos (`reconhece`). Testado com 3 fotos reais (123 linhas lidas, 24 "conferir"; nenhuma linha da AGE nelas) e texto simulado com linha da AGE; ainda não testado com PDF do relatório nem no navegador do celular.
- **Vídeo "App do funcionário e cartão de ponto"** (`servicos/videos/app-funcionario-ponto-voz-feminina.mp4`, 54 s, **voz feminina gerada no CapCut (texto para fala)** em 13/12/2026, substitui `app-funcionario-ponto-narrado.mp4` com a voz do dono; frases separadas pelas pausas do áudio, não conferido de ouvido; 1080×1920, técnico animado + telas reais do app do funcionário e do Cartão de ponto com dados simulados): entra na aba 🎬 Como usar e na `apresentacao.html` (agora 7 vídeos, 6º na ordem, depois de Equipe/agenda/rotas). Roteiro de 10 frases; o horário das gravações (19:57–20:02 de 12/12/2026) casou com a ordem das frases, não conferido de ouvido. Não mostra o KM do carro (só motorista com CNH válida).
- **Aba 🎬 Como usar** (`servicos/videos.js`, `window.AGE_VIDEOS`; vídeos em `servicos/videos/`: `chamados-bh-voz-feminina.mp4` e `baixar-chamados-voz-feminina.mp4` (**voz feminina do CapCut**, 13/12/2026; substituíram `chamados-bh-narrado.mp4` e `baixar-chamados-narrado.mp4`; frases separadas pelas pausas do áudio, não conferido de ouvido), `avisos-bh-voz-feminina.mp4` (**voz feminina do CapCut**, 13/12/2026; substituiu `avisos-bh-narrado.mp4`; não conferido de ouvido) e `equipe-agenda-rotas-voz-feminina.mp4` (**voz feminina do CapCut**, 13/12/2026; substituiu `equipe-agenda-rotas-narrado.mp4`; não conferido de ouvido); os vídeos antigos tinham a **narração do dono** (tom de locutor: ver `tools/voz/LEIA-ME.md` e `denoise.py`; **mudou o vídeo = nome de arquivo novo** p/ furar o cache do celular), e `fotos-laudo-voz-feminina.mp4` (87,9 s, **voz feminina do CapCut**, 13/12/2026; substituiu `fotos-laudo-narrado.mp4`, que tinha a frase 10 sem fala; 15 frases separadas pelas pausas do áudio, não conferido de ouvido); mais 4 vídeos do **controle financeiro** (voz feminina do CapCut, 13/12/2026, só na aba 🎬 Como usar, **não** na `apresentacao.html`; gravados com o tempo medido pela fala, voz inteira sem recortes; só abas que o parceiro BH e a Mobelli têm): `financeiro-pagamentos-voz-feminina.mp4` (41 s), `financeiro-compras-voz-feminina.mp4` (39 s), `financeiro-notas-caixa-voz-feminina.mp4` (43 s), `financeiro-impostos-voz-feminina.mp4` (41 s); dados simulados, não conferidos de ouvido; telas do portal/Explorer são maquetes, dados simulados): legenda `[[segundo, texto],…]` sincronizada com os tempos da montagem. `gerar.mjs` acrescenta `videos` às abas de todo parceiro (a pasta `videos/` vai junto). `sw.js` não guarda `.mp4`. No app do parceiro o cabeçalho agora usa o nome da empresa do `config.js` (antes mostrava "AGE"). A tela de login (`index.html`) ainda diz "Painel AGE".

- **Motorista com CNH válida** (sem chave nova no `app_config`; colunas em `funcionarios`: `motorista`, `cnh_numero`, `cnh_categoria`, `cnh_validade`; SQL no `supabase.sql`, bloco "Motorista autorizado + CNH válida"): só quem está marcado como motorista e com CNH dentro da validade vê/usa o veículo no app do funcionário (`func_dados` só devolve `veiculos`/`km_hoje` se `func_pode_dirigir`; `registrar_km` recusa). Trigger `_valida_motorista` recusa motorista sem nº/validade ou com CNH vencida. `editarFunc` (admin) tem a caixa "Autorizado a dirigir" + CNH; selo na Equipe (motorista / vence em ≤30 dias / vencida). **Depois de rodar o SQL ninguém dirige até ser marcado.** Não guardar foto/CPF da CNH: só nº, categoria e validade. Botão "📄 Ler a CNH (foto ou PDF)" preenche nº, categoria e validade (`lerCnhArquivo` tenta PDF-texto, OCR em vários modos; lê nº, validade (data mais distante), categoria e observações (EAR; campo `cnh_obs`, SQL `servicos/cnh-obs.sql`); recorta o documento pequeno na folha; no modelo novo (campos numerados) a categoria pode não ser lida: digitar; nunca gravar uma categoria duvidosa (só vale com 2 leituras iguais); `lerCnh`: nº validado pelos dígitos verificadores; testado com OCR local da CNH do dono, mas não no navegador do celular).

## Onde paramos (10/12/2026) — painel AGE
- Todas as PRs até a #259 estão **mescladas**; nenhuma aberta. `sw.js` em `age-servicos-v304`.
- Feito: Arquivo de fotos → portal 360 (selo, auditoria, editar/apagar duplicado); Laudo para o portal (300 caracteres); mesmo funcionário por loja; colar página
  de uma loja só; "Incluir mesmo assim" nos retroativos; identidade do prestador (CNPJ/nome) no app dos parceiros; Finalizados/Cancelados do portal e **finalizados
  registrados automaticamente** (Executados); **aba 🎬 Como usar** com vídeo dos Parceiros BH (`servicos/videos/parceiros-bh.mp4`, 42 s: colar lista, caixa, lançar, direcionar);
  cabeçalho do app do parceiro com o nome dele.
- **Ainda não testado no painel real** (só dados simulados): finalizados automáticos, caixa da loja 320, "Incluir mesmo assim", sugestão de funcionário em "Novo serviço",
  "✏️ Editar este serviço", aba Como usar (testada só num app de parceiro de exemplo gerado por `gerar.mjs`).
- Parceiros: **gerar o app de novo** (com `identidade` CNPJ/nome em `clientes/<slug>.json`) para receber a aba Como usar, o cabeçalho certo e a correção do prestador.
  A tela de login ainda diz "Painel AGE" (não alterada).
- Ideias em aberto: confirmação quando o registro automático pegar mais de 10 finalizados; ordem dos retroativos (hoje do mais recente ao mais antigo);
  vídeo de "Avisos do BH" para parceiros.
- Mobelli Coleman's (marcenaria, 1º cliente GEDia) é o repositório **`gedia`** (separado). Anuncia Aí: repo `anuncia-ai` (campanha Black Friday até 15/01/2027).
