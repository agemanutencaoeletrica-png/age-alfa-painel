# App de Serviços — AGE Elétrica e Pintura

Dois endereços:

| Quem | Página | O que faz |
|---|---|---|
| **Você (dono)** | `servicos/index.html` | Entra com e-mail e senha. Cadastra equipe, cria serviços (partes de **elétrica** e **pintura** separadas), vê o **cartão de ponto** com fotos e GPS, lê os relatórios, faz os **orçamentos** (só você vê valores) e cuida das **OS de prefeituras** (fotos antes/depois, assinatura do fiscal, relatório fotográfico e medição). |
| **Funcionário** | `servicos/funcionario.html#t=...` | Abre pelo link pessoal que você manda no WhatsApp. Vê só os serviços dele, registra **chegada**, **foto do serviço** e **saída** (foto + GPS) e envia **relatório com materiais**. Nunca vê preços. |

**Separado do AGE BOT:** este app não usa nada do bot — banco de dados, login, arquivos e
endereço próprios (tudo dentro da pasta `servicos/`). O bot e o `index.html` da raiz não são alterados.

Custo: **R$ 0** no plano gratuito do Supabase (banco + fotos) e do GitHub Pages (site).
O plano grátis guarda 1 GB de fotos (≈ 6.000 fotos de ponto) e pausa o projeto se ficar
**7 dias sem nenhum acesso** — com uso diário isso não acontece.

---

## Instalação (uma vez, ~15 minutos)

### 1. Criar o banco no Supabase
1. Entre em <https://supabase.com> → **Start your project** → crie a conta (pode ser com o GitHub).
2. **New project** → nome `age-servicos`, crie uma senha do banco (guarde), região **South America (São Paulo)**.
3. Espere o projeto ficar pronto (1–2 min).

### 2. Criar as tabelas
1. No menu da esquerda: **SQL Editor** → **New query**.
2. Copie **todo** o conteúdo do arquivo `servicos/supabase.sql`, cole e clique **Run**.
   Deve aparecer *Success*.

### 3. Ligar o app ao banco
1. No Supabase: **Project Settings** → **API** (ou **Data API**).
2. Copie a **Project URL** e a chave **anon public**.
3. No GitHub, abra `servicos/config.js` → lápis (editar) → cole em `SUPABASE_URL` e `SUPABASE_ANON_KEY`.
   Preencha também os dados da empresa (CNPJ, telefone...) que saem no orçamento impresso → **Commit changes**.

> A chave *anon* é pública por natureza. **Nunca** cole a chave `service_role`.

### 4. Criar o seu login de administrador
1. Supabase → **Authentication** → **Users** → **Add user** → **Create new user**:
   seu e-mail e uma senha forte, marque **Auto Confirm User**.
2. **Authentication** → **Sign In / Providers** (ou *Settings*) → **desligue "Allow new users to sign up"**
   (assim ninguém mais cria conta).
3. Volte no **SQL Editor** e rode (com o seu e-mail):
   ```sql
   insert into public.admins (email) values ('seu-email@exemplo.com') on conflict do nothing;
   ```

### 5. Publicar o site (GitHub Pages)
1. No GitHub: repositório → **Settings** → **Pages**.
2. *Source*: **Deploy from a branch** → branch **main**, pasta **/(root)** → **Save**.
3. Em 1–2 minutos o painel fica em:
   `https://agemanutencaoeletrica-png.github.io/age-alfa-painel/servicos/`

> O site precisa estar em **https** (o GitHub Pages já é) — sem isso o celular não libera câmera nem GPS.

---

## Instalar como aplicativo

Não precisa de Play Store: o app instala direto pelo navegador e ganha ícone próprio.

- **Android (dono e funcionários):** abra o endereço no **Chrome** → toque em **📲 Instalar** no topo
  (ou menu ⋮ → **Instalar app** / *Adicionar à tela inicial*). O funcionário faz isso depois de abrir o link
  pessoal; o app instalado já entra direto na conta dele.
- **Notebook (Windows/Mac):** abra o painel no **Chrome** ou **Edge** → botão **📲 Instalar app** no topo
  (ou o ícone de instalar na barra de endereço). Ele abre em janela própria, como programa, e fica no menu Iniciar.
- O app se atualiza sozinho quando o sistema é atualizado. Sem internet ele abre, mas só registra/salva com internet.

---

## Uso no dia a dia

1. **Equipe** → *+ Novo funcionário* (nome, WhatsApp, área) → **📲 Enviar link**.
   O funcionário abre o link e usa *Adicionar à tela inicial* para virar um ícone de app.
2. **Serviços** → *+ Novo serviço* → dados do cliente → marque **Parte ELÉTRICA** e/ou
   **Parte PINTURA**, escolha o funcionário de cada parte → salvar → **Avisar no WhatsApp**.
   **Serviço que não estava cadastrado** (o cliente pediu na hora): o próprio funcionário toca em
   **➕ Serviço não cadastrado** no app, informa o nº da loja (o endereço entra sozinho) ou o cliente, e o que
   vai fazer. No painel ele aparece marcado **“criado pela equipe”**, com aviso na aba **Hoje** e o filtro
   **Criados pela equipe** em Serviços.
   **Assinatura do responsável (só quando você liberar):** vem **desligada** em todo serviço — o funcionário não vê
   quadro nem botão de assinatura, e ninguém aborda o gerente da loja para assinar. Para um cliente avulso que deve
   assinar, marque no serviço **✍️ Liberar assinatura do responsável neste serviço** (na criação ou depois, em
   Serviços → abrir a parte). Só nesses serviços, ao marcar **Serviço concluído**, o cliente assina com o dedo na tela
   e o funcionário escreve o nome. No painel a assinatura aparece no relatório, com nome, data e hora. Se o responsável
   não estiver, o funcionário marca “Responsável não está no local” e o relatório aparece como **sem assinatura**.
   (Nas OS da prefeitura a assinatura do fiscal já vem ligada; dá para desligar do mesmo jeito.)
3. O funcionário, na obra: **📍 Chegada** → tira a foto → enviar. Durante o serviço: **📷 Foto do serviço**.
   No fim: **📝 Relatório e materiais** (o que fez, medidas, lista de materiais, fotos, "concluído")
   e **🏁 Saída**.
4. Você acompanha em **Hoje** (quem chegou, horas, fotos) e em **Ponto** (período, total de horas,
   planilha CSV que abre no Excel).
5. **Relatórios** → abrir → **💲 Gerar orçamento**: os materiais que o funcionário pediu já entram
   como itens; você só coloca os preços, a mão de obra e o desconto. Para mandar ao cliente:
   - **📤 Enviar PDF** (Android e Windows): abre a lista de apps → escolha WhatsApp, Gmail, Outlook... e o PDF vai anexado.
   - **📲 WhatsApp do cliente**: abre a conversa com o número do cliente já com o resumo e o total.
   - **✉ E-mail do cliente**: baixa o PDF e abre o e-mail já preenchido (destinatário, assunto e texto); é só anexar o PDF.
   - **📄 Baixar PDF** / **🖨 Imprimir**.

### 📣 Divulgar nas redes sociais
1. No cliente/serviço marque **📣 Cliente autorizou divulgar fotos deste serviço nas redes sociais** (em Novo serviço, em
   Serviços → Editar, ou na OS da prefeitura). Se não estiver marcado, o app pergunta antes de divulgar.
2. **Relatórios** → abra o relatório com fotos → **📣 Divulgar**. Escolha 1 foto ou 2 (**antes e depois**), confira o título e
   a legenda e toque **🖼 Montar imagem**. A imagem sai no formato do Instagram (1080x1350) com o nome e o telefone da AGE;
   o carimbo das fotos (GPS, nome do funcionário e do cliente) é cortado e o endereço não aparece.
3. **📤 Postar** (no celular) abre a lista de apps: Instagram, Facebook, WhatsApp/Status, Telegram, TikTok... A legenda já
   vai copiada: cole no post se ela não aparecer. No computador: **⬇ Baixar imagem** e cole a legenda.

### Veículos (placa e KM)
1. **🚗 Veículos** → *+ Veículo*: placa e modelo de cada carro da empresa.
2. No app do funcionário aparece o botão **🚗 Veículo: registrar KM**. Ao **pegar o carro** ele escolhe a placa, marca
   **Início**, escreve o KM do painel e tira a **foto do painel** (sai carimbada com placa, KM, hora e GPS). Ao
   **devolver**, faz o mesmo com **Fim**. O app já sugere o carro e o momento certo; o KM final menor que o inicial é recusado.
3. No painel: a aba **Hoje** mostra, em cada funcionário, o carro, o KM de início e de fim e os **km rodados**; a aba
   **🚗 Veículos** mostra o histórico por período, veículo e funcionário, com as fotos do painel, o mapa (GPS) e a
   planilha para Excel. Os lugares visitados aparecem no **Ponto** (chegada e saída com GPS).
4. Carro vendido ou parado: abra o veículo e desmarque **Ativo** (o histórico fica guardado).

### Mandar serviços pelo celular (dono e outra pessoa)
O painel funciona no celular igual ao notebook. No **Chrome do celular** abra
`https://agemanutencaoeletrica-png.github.io/age-alfa-painel/servicos/`, entre com e-mail e senha e use
menu ⋮ → **Instalar app** (ou *Adicionar à tela inicial*). Para **outra pessoa** também mandar serviços, crie um login
para ela: Supabase → **Authentication → Users → Add user → Create new user** (e-mail dela, senha, *Auto Confirm User*) e,
no **SQL Editor**, rode `insert into public.admins (email) values ('email-dela@...') on conflict do nothing;`.
Ela passa a ver tudo o que você vê (inclusive orçamentos). Para tirar o acesso: no **SQL Editor** rode
`delete from public.admins where lower(email) = lower('email-dela@...');` (corta na hora) e apague o usuário em Authentication → Users.
Só vale como admin o login com e-mail **confirmado** (por isso o *Auto Confirm User*).

### Lojas e rotas (lojas próximas no mesmo dia)
1. **Rode de novo o `supabase.sql`** (SQL Editor → colar tudo → Run). Ele cria as tabelas de lojas e rotas sem apagar nada.
2. **Lojas → ⬆ Atualizar lojas (Word ou planilha)** → escolha o documento **DADOS DAS LOJAS** do jeito que ele é
   (Word `.doc` ou `.docx`). O app lê o documento e, **antes de gravar**, mostra:
   - 🆕 lojas novas · ✏️ lojas com dados alterados (com o “antes → depois”) · ✔ lojas sem mudança;
   - ❓ lojas que não estão mais no documento (só desativa se você marcar).

   **Sempre que chegar uma versão nova do documento, é só repetir este passo.** Nada é duplicado (as lojas são
   reconhecidas pelo CNPJ ou pelo número), e loja que mudou de endereço é localizada de novo no mapa.
   O documento precisa manter o modelo atual: empresa e nº da loja na 1ª linha, endereço com “Nº”, “B:” e CEP
   na 2ª, CNPJ na 3ª, e uma linha em branco entre as lojas. Também aceita a planilha `lojas-supermercados-bh.csv`.
   As lojas **não ficam no GitHub** (o repositório é público): ficam só no seu banco de dados.
3. Depois de atualizar, o app oferece **📍 Localizar no mapa** (só as lojas que ainda não estão no mapa): procura cada loja pelo endereço (se não achar, pelo CEP,
   bairro e por último a cidade). É grátis e devagar de propósito (1 consulta por segundo): 434 lojas levam ~10 a 20 min,
   e pode pausar e continuar. Lojas marcadas “só cidade”/“bairro” ficam com local aproximado.
4. Para acertar o local de uma loja: abra a loja → cole o link do Google Maps (ou as coordenadas) ou, estando na loja,
   toque **📍 Estou na loja: usar meu GPS**. E sozinho: quando o funcionário registra **chegada** com GPS bom num serviço
   ligado à loja, o local da loja é corrigido automaticamente.
5. Ao criar um serviço, escolha a loja no campo **Loja da rede** (preenche cliente e endereço e liga o serviço à loja).
6. **Rotas → 🧭 Montar rota**:
   - *Saindo de*: sua localização, a base (opcional, `BASE` no `config.js`) ou uma loja;
   - *Quais lojas*: as com serviço aberto, as que você escolher (filtro por cidade/região) ou todas num raio de X km;
   - *Máximo de lojas por dia* e *Só junta no mesmo dia lojas a até X km* (padrão 40 km): lojas longe umas das outras
     **nunca** caem no mesmo dia; cada dia sai na melhor ordem (menos quilômetros).
   - Cada dia mostra o mapa, a ordem, os km estimados, o botão **Google Maps** (com todas as paradas) e
     **💾 Salvar / enviar ao funcionário**: a rota vai para o app dele (botões *Ir* e *Waze* em cada loja) e pelo WhatsApp.

### Serviços para prefeituras (aba 🏛️ Prefeitura)
Para OS de prefeituras e outros órgãos públicos: prédios públicos, iluminação pública e obras/reformas.
**É uma área separada:** as OS da prefeitura ficam só nesta aba (não se misturam com os clientes particulares e as lojas da aba
Serviços). A aba **Hoje** mostra o quadro **🏛️ Prefeitura** com as OS em aberto, **Relatórios** tem o filtro *Só prefeitura* /
*Só particulares*, e no app do funcionário elas aparecem na seção própria **🏛️ Serviços da prefeitura**.
**Antes de usar, rode de novo o `supabase.sql`** (cria as tabelas de prefeituras, contratos e medições sem apagar nada).

1. **Prefeituras** → *+ Nova prefeitura* (nome, CNPJ, cidade, contato). Cadastre quantas precisar.
2. **Contratos** → *+ Novo contrato* (ou ata de registro de preços): nº, processo/licitação, objeto, vigência,
   valor total e BDI. Na **planilha de itens**, copie do Excel e cole as 5 colunas nesta ordem:
   **código · descrição · unidade · quantidade contratada · preço unitário**. O app mostra a prévia antes de salvar.
   O funcionário vê só a descrição dos itens (nunca o preço) para lançar as quantidades.
3. **Ordens de serviço** → *+ Nova OS*: prefeitura, contrato, **nº da OS/protocolo**, tipo (prédio público,
   iluminação pública, obra/reforma), secretaria, local, referência (nº do poste, sala, bloco), endereço e **fiscal**.
   Marque as partes (elétrica/pintura) e o funcionário de cada uma — a assinatura do fiscal já vem ligada. Avise pelo WhatsApp.
4. **No app do funcionário** a OS aparece com a prefeitura, o nº e o fiscal. No relatório ele tira as
   **fotos de ANTES** (no começo — pode mandar um relatório só com elas) e as **fotos de DEPOIS**, lança as quantidades
   escolhendo os itens do contrato e, ao concluir, colhe a **assinatura do fiscal** na tela. As fotos saem carimbadas com
   ANTES/DEPOIS, nº da OS, data/hora e GPS. **Sem foto de antes e de depois a OS não pode ser concluída.**
5. Na lista de OS você vê o que falta em cada uma (✔/✖ fotos antes, fotos depois, assinatura do fiscal, medida ou não)
   e gera o **📄 Relatório fotográfico (PDF)**: dados da OS, execução (chegada/saída com GPS), serviços, quantidades,
   fotos antes e depois e a assinatura do fiscal.
6. **Medições** → *+ Medição* no contrato: escolha o período, as OS concluídas já vêm marcadas, toque
   **⬇ Puxar quantidades dos relatórios** (entra com o preço do contrato), confira e ajuste. O app calcula BDI,
   acumulado anterior, saldo de cada item e saldo do contrato. Gera o **PDF do boletim de medição** (com campos de
   assinatura da AGE, fiscal e gestor) e a **planilha para Excel**. Uma OS medida não entra em outra medição.

### Licitações (Prefeitura → Licitações e Documentos)
1. **Documentos** → *Cadastrar a lista padrão* (contrato social, CNDs, FGTS, trabalhista, balanço, CREA/CFT, atestados...).
   Abra cada um e coloque **até quando vale** e, se quiser, o link do arquivo (Google Drive). A aba **Hoje** avisa
   quando um documento venceu ou vence em até 15 dias.
2. **Licitações** → *+ Nova licitação*: órgão, modalidade, nº do edital, objeto, link do edital, **data de abertura**,
   visita técnica, prazo para dúvidas e valor estimado. Toque **📅 Pôr na agenda** para lembrar no celular.
   A aba **Hoje** avisa as licitações que abrem nos próximos 7 dias.
3. **Checklist de documentos**: marque o que já está separado (a validade de cada um aparece ao lado) e inclua o que
   o edital pedir a mais.
4. **Proposta**: cole a planilha do Excel (código · descrição · unidade · quantidade · preço **sem** BDI) e informe o BDI.
   O app calcula o preço unitário com BDI, o valor global e quanto fica abaixo (ou acima) do estimado.
   **📄 Proposta em PDF** gera a proposta de preços com validade, prazo, declaração e campo de assinatura.
5. Resultado: mude a situação. Se **ganhou**, toque **🏆 Ganhou: criar o contrato** — o contrato já nasce com os itens e
   os preços da proposta (com o BDI incluído), pronto para as OS e as medições.

### Segurança e controle do ponto
- A **hora** de cada registro é a do servidor, não a do celular (não dá para adiantar o relógio).
- Toda foto sai **carimbada** com tipo, nome, data/hora e coordenadas; no ponto o app pede foto tirada na hora e recusa foto antiga da galeria (quando o celular informa a data do arquivo).
- Registro **sem GPS** é aceito (para não travar o funcionário), mas aparece em **vermelho** para você.
- Foto enviada muito depois de tirada (internet ruim) aparece marcada com o horário real da foto.
- Funcionário perdeu o celular ou saiu da empresa: **Equipe → Editar → Gerar novo link** ou desmarque **Ativo**.
  O link antigo para de funcionar na hora. Os registros dele continuam guardados.
- As fotos ficam em pasta **privada**: o funcionário consegue enviar, mas não consegue ver nem apagar.

### Dúvidas comuns
- **"Este e-mail não está autorizado"** → faltou o passo 4.3 (ou o e-mail está diferente).
- **"Falta configurar"** → faltou o passo 3.
- **Funcionário diz que o GPS não funciona** → no celular, ligar *Localização*; no navegador, permitir localização para o site.
- **Esqueci a senha** → no Supabase, **SQL Editor** → **+**, troque `NovaSenha123` e o e-mail e rode (vale na hora, sem e-mail e sem limite de tentativas):
  `update auth.users set encrypted_password = extensions.crypt('NovaSenha123', extensions.gen_salt('bf')) where email = 'seu-email@exemplo.com';`
- **Trocar a senha** (já dentro do painel) → botão **⚙** no topo → **Trocar minha senha** (pede a senha atual).
- **Trava com digital/rosto** → botão **⚙** no topo → **Ativar trava com digital**. Vale só para aquele aparelho; ao abrir o painel
  (ou voltar para ele depois de 2 minutos) ele pede a digital. Se falhar, dá para entrar com e-mail e senha.


## 📋 Chamados do Supermercados BH (BH 360)
Na aba **Serviços → 📋 Chamados BH** fica uma **caixa de chamados**:
1. Cole quantas vezes quiser: **cada página** de *Meus chamados* e de *Ordens de serviço* (selecione a tabela, Ctrl+C) e a tela **Detalhes** de um chamado.
   Tudo entra na caixa **sem repetir** (mesmo nº = mesmo chamado; os detalhes completam a descrição). A caixa fica guardada neste computador até você lançar.
2. Confira: ficam **desmarcados** os já **orçados/feitos** (situação Orçada, Finalizada, Executada, Concluída, Cancelada) e os de **outro prestador**;
   aparecem como **já lançado** os que já estão no app. **Loja não cadastrada também entra** (como "Centro P623"); cadastre a loja depois para entrar nas rotas.
3. Clique em **Lançar**. Os serviços entram sem funcionário; direcione na aba Serviços ou monte a rota.

## ✅ Executados
Aba **✅ Executados**: serviços concluídos agrupados pelo **dia da execução** (mais recente primeiro), com loja/cliente, nº do chamado,
funcionário, horário, o que foi feito e as **fotos de antes e depois** do relatório. Filtros: período, área, funcionário e busca.
Quando o serviço de uma loja é concluído, ela **sai da rota** no app do funcionário; no painel, a rota salva mostra a loja riscada (✔ x de y feitas).

## 🧾 Visita de orçamento
No relatório, o funcionário marca **"Foi só a visita para o orçamento"** quando o serviço ainda não foi feito (vem marcado
sozinho quando a descrição diz "fazer orçamento" ou "orçar"). O serviço fica **Orçamento feito (aguardando aprovação)**:
sai da lista do funcionário e da rota, **não** vai para Executados e aparece no Hoje e no filtro da aba Serviços.
Quando o cliente aprovar, abra o serviço, volte a situação para **Aberto** e escolha o funcionário.

## Chamados da mesma loja
Na caixa de chamados e na aba Serviços, os chamados da mesma loja ficam juntos. Ao escolher o funcionário de um chamado,
os outros chamados abertos da mesma loja e da mesma área que estão **sem funcionário** vão para ele também
(os que já têm outro funcionário não mudam), e a mensagem do WhatsApp lista todos.

## Situação do chamado no portal (Detalhes)
Cole na caixa as abas da tela **Detalhes** do chamado (Histórico, Ordens de serviço, Requisições de compra), uma de cada vez ou juntas.
O app lê a **OS da AGE** e a situação dela (pendente, orçada, aprovada, executada, reprovada), o **valor negociado**, as
**requisições de compra** e se a loja **reprovou** a execução (com nota e motivo). Ao atualizar, o serviço mostra a etapa
(ex.: "🔧 aprovado: executar", "💲 R$ 800,00"); o reprovado volta para **Aberto** e aparece em vermelho no Hoje.
Reclamação da loja no histórico ("não veio ninguém", "continua apagada"...) gera **alerta vermelho** ao colar, no serviço e no Hoje.
Antes de finalizar no portal, o serviço avisa se falta **registro de chegada** ou **foto de depois**.

## Pendências, revisão e atualização automática
- Colar os **Detalhes** de um chamado que já está no app **atualiza na hora** (sem botão): descrição, etapa, reprovação/reclamação.
- Se o chamado é de **outro prestador** (vale a última OS que ainda vale), sai da caixa com o aviso "não pertence à AGE";
  se já estava lançado, o serviço é **cancelado** sozinho.
- **📌 Pendências** (tela Hoje e no serviço): OS pendente sem funcionário, visita feita sem orçamento lançado, aprovado sem
  funcionário, executado no app e não finalizado no portal, cancelado no portal, não é da AGE. Somem sozinhas quando você
  cola os Detalhes novos ou muda o serviço no app.
- **🔍 Revisão**: lista os chamados lançados que nunca foram conferidos no portal (cole os Detalhes de cada um).

## Finalizados e atualização automática
- Cole a lista **Ordens de serviço** do portal (cada página): o app lê nº da OS, nº do chamado, centro, valor negociado e
  situação. Chamado **já no app** e **Finalizado** no portal: o serviço vira **concluído** sozinho e guarda o valor.
  Finalizados que nunca entraram no app: botão **📥 Registrar finalizados no histórico** (entram concluídos).
- Aba **✅ Executados**: filtro **Finalizados no portal / Falta finalizar no portal** e total do valor negociado.
- O painel se **atualiza sozinho** a cada minuto e ao voltar para a aba (não atualiza com uma janela aberta ou
  enquanto você digita). O app do funcionário, a cada 2 minutos.

## 📤 Compartilhar e 📥 receber (WhatsApp e outros apps)
- **Enviar:** botão **📤 Compartilhar** no serviço, no relatório (com as fotos) e nas rotas salvas do painel, e em cada serviço
  no app do funcionário. Abre a lista do celular (WhatsApp, Telegram, e-mail...). O link pessoal do funcionário não vai junto.
- **Receber (Android, app instalado na tela inicial):** no WhatsApp, toque em Compartilhar → **AGE Ponto** (funcionário) para
  anexar fotos/texto ao relatório de um serviço (marcadas "recebida por compartilhamento"), ou → **AGE Painel** para colocar
  o texto na caixa de chamados ou criar um serviço. Depois de atualizar o app, reinstale o ícone se ele não aparecer na lista.

## 💰 Pagamentos da equipe (Pix e dinheiro)
1. Em **Equipe**, cadastre a **Chave Pix** de cada funcionário (telefone, CPF, e-mail ou chave aleatória).
2. No app do banco, abra o comprovante e toque em **Compartilhar → AGE Painel** (pode mandar vários), ou na aba
   **💰 Pagamentos** toque em **📥 Comprovante Pix** e escolha as imagens/PDFs. O app lê valor, data, horário e quem
   recebeu, e separa por funcionário (pela chave Pix, CPF, telefone ou nome). Confira e salve. O mesmo Pix não entra duas vezes.
3. Pagamento em **dinheiro**: parte **💵 Dinheiro (espécie)** → **Novo pagamento em dinheiro**.
4. Relatório: por período e funcionário, separado **por semana** (seg a dom) com total de cada um, Pix e dinheiro;
   ⬇ planilha (CSV) e 📤 compartilhar. Precisa rodar o **supabase.sql** de novo (cria a tabela de pagamentos).

## 🧾 Compras de material (notas e cupons)
Aba **🧾 Compras**: **📷 Nota / cupom** (foto ou PDF; no celular, Compartilhar → AGE Painel → 🧾) ou **➕ Lançar à mão**.
O app lê o valor total, a data, a loja e os itens (cupom NFC-e, DANFE, pré-venda; foto deitada também); quando não acha o
"TOTAL" com clareza, avisa para conferir. Você completa: **área** (⚡ elétrica, 🖌️ pintura ou ➗ as duas, dividindo pelos
materiais), **para onde foi** (obra/loja/chamado ou estoque), **tipo de serviço** e os materiais. Os totais de elétrica e pintura,
o total geral e o resumo **por destino** são somados na hora; ⬇ planilha e 📤 compartilhar. A loja é lembrada pelo CNPJ.
Precisa rodar o **supabase.sql** de novo (cria a tabela de compras).
- Partes da aba Compras: **Tudo · 🧱 Material de obra · ⛽ Despesas avulsas** (combustível, manutenção de veículo, lanche,
  pedágio, ferramentas; com o veículo) **· 💳 A pagar** (boleto/a prazo, com vencimento e botão ✔ Pago).
  Resumo **por loja**: tudo somado, com o que falta pagar em cada uma.

## 🏪 Orçamentos de materiais (acervo de materiais e 📈 histórico de preços)

- Aba **🏪 Orçamentos de materiais** → **📥 Lançar orçamento**: escolha o PDF (ou vários), a foto ou o XML da nota. O PDF e o XML
  **salvam sozinhos**; a foto passa antes pela conferência (a leitura de foto pode errar).
- **Cada orçamento fica separado** (loja pelo CNPJ, nº, data, validade, total, itens e o arquivo da loja).
- **✍️ Lançar à mão**: digite loja, nº, data e os itens (➕ acrescenta linha, ✕ tira). Quando o app **não acha os materiais**
  num arquivo, aparece **✍️ Digitar os itens**, já com a loja, o total lido e o arquivo guardado junto.
- **✏️ Editar** (dentro do orçamento): corrige loja, nº, data e itens; os preços corrigidos vão para o acervo e o 📈 histórico.
- Foto/print de **pedido de balcão** ("DOCUMENTO NÃO FISCAL": `código - descrição qtd unitário R$total`) é lido; print muito pequeno
  pode vir com o nome aproximado — corrija na conferência antes de salvar.
- **Validade**: é a que a loja escreveu no orçamento (até essa data ela garante os preços). Vencida fica em vermelho.
- **🗑 Excluir** em cada cartão (e dentro do orçamento). Se foi lançado por engano, marque para tirar também do acervo os materiais
  que entraram por ele (só os que ainda estão com o preço dele) e os preços dele no 📈 histórico.
- **⛔ Não aceita repetido**: o mesmo arquivo, a mesma chave da NF-e, a mesma loja + nº ou (sem nº) a mesma loja, data, total e itens.
  O banco também trava (dois aparelhos ao mesmo tempo). No orçamento do cliente os itens entram, mas o orçamento da loja não é guardado de novo.
- Os materiais que **ainda não estão no app** entram sozinhos no acervo da 💲 tabela e aparecem na lista **🆕 Materiais que ainda não
  tinham no app** (com 📋 Copiar). O que já está fica com o **preço mais novo** (orçamento mais antigo vai só para o histórico).
- Ao abrir um orçamento: cada item com o **menor preço visto em outra loja** (vermelho = aqui está mais caro), ver o arquivo da loja,
  **🧾 Usar num orçamento de cliente** (abre o orçamento de materiais com os itens para pôr o acréscimo), copiar a lista e apagar.
- Todo preço fica no **📈 histórico** (loja, nº e data); em 💲 Preços, ao abrir um material, aparecem todos e o **menor**.
- No **orçamento do cliente**, o 📷 Ler nota ou orçamento da loja também guarda o orçamento da loja aqui e mostra o último preço de cada material.
- A comparação entre lojas é pelo **nome igual** do material (cada loja escreve de um jeito).
- Precisa rodar uma vez o **supabase.sql** atualizado (tabelas `orcamentos_loja` e `precos_historico`). Sem elas, o acervo salva do mesmo jeito e o app avisa.

## 💲 Como o cliente vê os valores do orçamento
No orçamento, em **O que vai para o cliente (PDF, impressão e WhatsApp)**, escolha:
- **Cada item com o seu valor:** valor unitário e subtotal de cada item (como sempre foi).
- **Só o valor total:** o cliente recebe a **lista dos itens com as quantidades, sem o valor de cada um**, e o total. O valor de cada item continua só no app, para você.
A escolha fica gravada no orçamento. Em **Ajuste fino** dá para separar o valor dos serviços e o dos materiais.

## 💲 Forma de pagamento pronta (ou manual) e envio do PDF
- No orçamento, abaixo da **Forma de pagamento**, escolha uma condição pronta e o app **escreve os valores sozinho** pelos materiais e pela mão de obra do orçamento (e refaz se você mudar os itens ou o desconto):
  - **100% dos materiais + 50% da mão de obra na aprovação, 50% da mão de obra na entrega** (o desconto sai da mão de obra);
  - **50% na aprovação e 50% na entrega**; **à vista**; **a combinar**.
- **✍️ Manual:** deixe em Manual e escreva do seu jeito. Se você digitar no campo depois de escolher uma condição pronta, o app volta para Manual e **não mexe mais no seu texto**.
- **📤 Enviar PDF:** no celular abre a lista de compartilhar com o PDF anexado e a mensagem pronta ("Olá, Fulano! Segue em anexo o orçamento nº ..."). No computador baixa o PDF e abre a conversa do cliente no WhatsApp
  com a mensagem; é só clicar no clipe 📎 → Documento e escolher o PDF. O WhatsApp não permite que um app anexe o arquivo sozinho.

## ✍ Corretor de português
O app corrige o texto **ao sair do campo** (toque fora) e mostra o que mudou ("✍ Corrigido: ..."): **acentos** (instalacao → instalação, portao → portão, nao → não), erros comuns de
digitação (comado → comando, nessecario → necessário, afim de → a fim de, contatado que → constatado que), **espaços e vírgulas** fora do lugar, palavra repetida ("de de") e **letra
maiúscula** no começo do campo e de cada linha.
- Vale para: itens, laudo (vistoria e solução), observações, forma de pagamento e prazo do orçamento, propostas prontas, "O que fazer" e observações dos serviços, legenda do post de
  divulgação, relatório e observações do funcionário. **Não mexe** no nome do cliente, endereço, números, medidas (2,5 mm), siglas (NBR, LED), e-mails e sites.
- Funciona **sem internet** e o texto não sai do aparelho. Ele **não** corrige concordância ("2 fotocélula" → "2 fotocélulas") nem crase: isso precisa de uma revisão de verdade; confira o que
  é de cliente antes de enviar. Notou uma palavra que ele deixa passar? Me avise para entrar na lista.

## 🔍 Modelos de laudo técnico (no orçamento)
No orçamento, em **🔍 Laudo técnico**, o campo **📑 Usar um modelo de laudo...** traz o texto pronto de **vistoria** e **solução**; edite à vontade para o cliente.
- **Modelos prontos** (não mudam): rede principal e chuveiro, **portão automático** (motor bifásico, 2 fotocélulas, fechadura automática, interfone com visor, botoeira
  e acionamento remoto), **câmeras de segurança (CFTV)**, **interfone** e **TI** (rede e computadores).
- **💾 Salvar como modelo** guarda o laudo que você escreveu com o nome que escolher e ele passa a aparecer na lista de todos os orçamentos. Escolheu um modelo seu,
  editou e quer **atualizá-lo**? Salve com o **mesmo nome**: o app pergunta e atualiza (não cria outro). **🗑 Apagar modelo** tira da lista (os orçamentos já feitos não mudam).
- Precisa da tabela `modelos_laudo` (já está no `supabase.sql`); sem ela o modelo fica só no aparelho.

## 📑 Propostas prontas (orçamentos técnicos que você já escreveu)
Aba **📑 Propostas prontas** do painel: um lugar para **guardar, editar e reusar** os orçamentos técnicos (como os da DEVA: pintura, lavagem, lava-jato).
- **📥 Importar proposta (PDF)** (pode escolher vários; também lê foto): o app separa **cliente, CNPJ, telefone, endereço, data, serviço, o que será feito,
  itens com valores e condições**. Confira os campos, corrija o que precisar e **💾 Salvar**. **✍️ Escrever à mão** abre a mesma ficha em branco.
- Proposta com mais de um serviço (ex.: "1. Lavagem… Valor do serviço: R$ 700,00 / 2. Pintura… R$ 1.100,00") vira **um item por serviço**.
- **📝 Usar no orçamento**: abre o **orçamento do app já preenchido** (cliente, itens e valores, o texto do serviço no 🔍 laudo técnico — "vistoria" e "solução" — e as
  condições nas observações). Daí em diante é o orçamento de sempre: ajusta, salva e gera o **PDF igual aos outros orçamentos**, ou manda pelo WhatsApp.
- O **mesmo arquivo não entra duas vezes** (nem a mesma proposta: cliente, serviço, data e valor iguais). **🗑 Excluir** apaga a proposta e o arquivo guardado;
  os orçamentos que já usaram a proposta não mudam.
- No orçamento (e na proposta), o campo **Área** tem agora **Manutenção**, **TI**, **Câmeras** e **Interfones**, além de Elétrica, Pintura e Elétrica e pintura.
  O botão **✏️ Áreas**, ao lado do campo, deixa você **acrescentar** áreas novas (ex.: Segurança eletrônica), **renomear** e **tirar**. Elétrica, Pintura e
  Elétrica e pintura são fixas (a lista de preços depende delas). Tirar uma área que já foi usada não muda os orçamentos antigos, só a área sai da lista.
- Precisa rodar uma vez o **supabase.sql** atualizado (tabelas `propostas` e `areas_orcamento`). Sem a tabela das áreas, valem Manutenção, TI, Câmeras e Interfones, mas
  não dá para editar.

## 📝 Rascunho e memória (em todas as janelas)

- **Nada que você digita se perde:** o que você escreve numa janela (cadastro, orçamento, serviço...) fica guardado neste aparelho. Se fechar sem querer (X, Esc, clique fora), atualizar a página ou reiniciar o app, ao abrir de novo o texto volta, com o aviso "📝 Recuperei o que você tinha preenchido" e o botão **Descartar**.
- O rascunho some quando você **salva**, toca em **Cancelar** ou **Descartar**, e depois de 7 dias.
- **Memória:** cidade, e-mail, telefone, endereço, cliente e empresa que você já digitou aparecem como sugestão nos campos parecidos (toque no campo para ver).
- Senhas e chaves nunca são guardadas. Rascunho e memória ficam só neste aparelho (não passam para outro celular ou computador).

## 💰 Comprovantes Pix que o app lê (Itaú, Neon, PicPay e outros)

- Em **💰 Pagamentos → 📥 Comprovante Pix**, escolha **uma ou várias** fotos ou PDFs. O app lê **valor, data, hora, código do Pix, chave Pix, nome de quem recebeu e CPF/CNPJ parcial**, e acha o funcionário pela chave Pix, pelo CPF ou pelo nome.
- **PicPay (PDF):** lê a data escrita ("28/out/2026"), a hora ("15:26:51"), a chave Pix na linha de baixo e o nome em duas linhas ("Mateus Henrique Silva" / "de Paula").
- **Quem pagou:** quando o comprovante mostra o pagador e ele **não é a AGE** (ex.: o Antonio pagando pelo PicPay dele), o app anota **"Pago por ..."** na observação.
- **Pix para loja ou marketplace** (que não é funcionário) vem **sem funcionário**: você escolhe quem é, ou desmarca "Salvar este".
- **Já lançado pelo extrato?** O comprovante do mesmo Pix (mesmo valor, até 4 dias) **completa** aquele lançamento (hora, código e foto) em vez de duplicar. O mesmo código de Pix nunca entra duas vezes.

## 📐 Proposta de projeto (SPDA, aterramento, unifilar) para mandar ao cliente

- Em **Orçamentos → 📐 Proposta de projeto**: monta a **proposta técnico-comercial em PDF** com os dados da AGE (nome, CNPJ, telefone, e-mail e endereço do `config.js`).
- Preencha o **contratante**, o **local**, a **data da proposta** (pode mudar), o **valor** e a **condição de pagamento**. Os **9 serviços** (levantamento dimensional, análise de risco, projeto de SPDA, aterramento, memorial, lista de materiais, ART, diagrama unifilar com o nº de quadros e etiquetas) vêm marcados: desmarque os que não entram, ou acrescente outro. As **responsabilidades do contratante** e os **itens não contemplados** vêm prontos e dá para editar.
- O PDF traz o escopo em tabela, o valor com o **valor por extenso**, a validade, as disposições finais e a assinatura do **responsável técnico** e do contratante.
- **Responsável técnico (para a ART):** digite o nome e o CREA do engenheiro(a) **uma vez**: o app lembra neste aparelho. A ART só pode ser emitida por profissional habilitado: sem nome e CREA, o PDF sai com a linha em branco para preencher à mão.
- **📄 Gerar PDF** baixa o arquivo; **📤 Enviar ao cliente** abre o compartilhar com o PDF anexado (no computador, baixa e abre o WhatsApp para você anexar).

## 🏦 Extrato do ano: Pix antigos com nome cortado

- Em extratos antigos, alguns Pix vêm **sem a coluna "Razão Social"** e com o nome cortado na descrição ("PIX ENVIADO ANTONIO CARL", "MARCELO EZAQ", "52.799.167 E"). O app agora **lê esses Pix também** e liga ao funcionário ou sócio pelo começo do nome (ou pelo CNPJ). Confira sempre na lista antes de lançar.

## 👔 Sócios e 💵 Caixa (sem misturar valores)

- Aba **👔 Sócios**: cadastre cada sócio com o **CPF**, a **parte dele (%)** nos serviços fechados e as **outras contas que contam para ele** (ex.: a esposa: “Nome; CPF”). Pix para qualquer uma dessas contas conta como repasse **ao sócio**.
- **➕ Serviço fechado:** data, cliente, valor, % (vazio = o do sócio) e, se quiser, a **nota de serviço** ligada. O app calcula a parte dele.
- **Repasses:** por **📥 Comprovante Pix** (foto ou PDF: o app lê valor, data, hora e ID, e você confere), por **🏦 Extrato do banco** (os Pix ao sócio e à conta ligada vêm marcados como repasse) ou **✍ à mão**. Também há o tipo **“sócio pagou pela empresa”** (quando o sócio paga algo da empresa com o dinheiro dele): ele **soma a favor do sócio**.
- Cartão do sócio: **serviços fechados · parte do sócio · já repassado · falta repassar** (ou “repassado a mais”).
- **Repasse a sócio não é pagamento da equipe e não entra no “Resultado por obra”.** Ele aparece só em **💼 Notas e resultado → 💵 Caixa**, em linha separada.
- **💵 Caixa** (por período): **entrou** (notas recebidas) · **equipe** (por pessoa, com data, hora e valor) · **material e despesas pagas** · **sobra da empresa** · **repassado a sócios** · **saldo do caixa**. Notas ainda a receber ficam fora do caixa.
- **Comprovante depois do extrato:** se você lançou os Pix pelo extrato e depois manda o comprovante do mesmo Pix (mesmo valor, até 4 dias), o app **completa o lançamento** (hora, ID e foto) em vez de duplicar.
- Para ativar, rode de novo o `servicos/supabase.sql` no projeto age-servicos (cria `socios`, `socio_servicos` e `socio_repasses`).

## 🏛 Imposto de cada nota: quanto vai para o governo

- Em **💼 Notas e resultado**, toque em **⚙ Simples** e informe o **anexo** do Simples Nacional (pergunte ao contador) e o **faturamento dos últimos 12 meses (RBT12)**, que aparece no PGDAS-D. O app mostra a faixa e a **alíquota efetiva**.
- Ao abrir ou lançar uma nota, o quadro **🏛 Para o governo** mostra: **ISS retido pelo cliente** (valor e %, que o cliente paga à prefeitura), **retenções federais** (IR, INSS, PIS, COFINS, CSLL), o **DAS estimado** do Simples (que você paga no mês seguinte) e o **total para o governo** dessa nota.
- Quando o cliente **retém o ISS**, o app **tira a parte do ISS do DAS** (o contador faz isso no PGDAS-D; sem isso o ISS seria pago duas vezes). No Anexo V o app não separa o ISS: confira no PGDAS-D.
- O campo **Imposto da empresa** já vem preenchido com o DAS estimado quando está vazio; se você digitar outro valor, o app respeita. **🧮 Calcular nas notas sem imposto** preenche todas as notas antigas de uma vez.
- **É uma estimativa.** O valor oficial do DAS é o do PGDAS-D: confirme com o contador. O RBT12 muda todo mês: atualize em ⚙ Simples.

## 🧮 Honorário do contador (separado, só para controle)

- Em **💼 Notas e resultado → 🧮 Contador**: o app soma, por mês, o **valor fixo** (começa em R$ 600,00) mais a **porcentagem do contador sobre cada nota emitida no mês**. Em **⚙ Contador** você informa o fixo, a **porcentagem** e se ela é sobre o valor **bruto** ou **líquido** da nota.
- Mostra o mês escolhido nota a nota (valor e porcentagem de cada uma), o **total do contador no mês**, uma tabela **mês a mês** dos últimos 12 meses e **📤 Enviar resumo**.
- Fica **à parte**: não entra no imposto da nota, no "Ficou para a empresa" nem no resultado das obras. Recebimento avulso (serviço sem nota) não conta.
- A configuração fica neste aparelho (como o ⚙ Simples).

## 📊 Código de barras da NF-e (DANFE)

- Em **🧾 Compras → 📷 Nota / cupom**, para foto de **DANFE** (nota fiscal de produto), o app agora **lê o código de barras** e tira dele a **chave de acesso de 44 números** (já conferindo o dígito verificador). Com a chave vêm certos o **nº da nota**, o **CNPJ da loja** e a **recusa de nota repetida**. Aparece o aviso "✔ Chave de acesso lida pelo código de barras".
- Se o app **não conseguir ler o TOTAL** da nota (foto torta, letra de mão), ele **não salva só com a soma dos itens lidos**: pede para você digitar o valor total.

## 🧾 Compras: ler várias notas de uma vez e recusar as repetidas

- Em **🧾 Compras → 📷 Nota / cupom** dá para escolher **uma ou mais fotos/PDF/XML** de uma vez (até 20). O app abre uma nota por vez: "Depois desta: mais N nota(s)".
- **Repetidas são recusadas:** o mesmo arquivo escolhido duas vezes na seleção é ignorado, e uma foto/arquivo que **já foi lançado** antes é recusado (o aviso diz a loja, o valor e a data da compra que já existe). Além disso, continua valendo a recusa por chave de acesso, número da nota ou mesma loja, valor e data.
- **Nota manuscrita** (letra de mão): o leitor do app não consegue ler o total e a data. Nesse caso o **Valor total** fica **vazio e destacado**: digite o total escrito na nota e confira a data. A foto continua guardada com a compra.
- Para ativar a recusa da mesma foto em notas futuras, rode de novo o `servicos/supabase.sql` no projeto age-servicos (cria a coluna `arquivo_hash`). Sem isso as compras continuam sendo salvas, só não há recusa da mesma foto depois.

## 🏦 Extrato do banco (PDF): pagamentos da equipe e baixa das notas

- Em **💰 Pagamentos** ou **Equipe**, toque em **🏦 Ler extrato do banco** e escolha o **PDF do extrato** (do app do banco; testado com o Itaú).
- O app lê todas as páginas e mostra **quem recebeu cada Pix enviado**, com data, valor e CPF/CNPJ. Quem já é funcionário (pelo CPF/chave Pix cadastrados ou pelo nome completo) vem **marcado**; o resto vem desmarcado. **Marque só quem é da equipe**: loja, posto, padaria e fornecedor ficam de fora.
- Para quem ainda não está na Equipe, o app **cadastra o funcionário** (com o CPF como chave Pix, para reconhecer os próximos comprovantes). Escolha o tipo dos pagamentos (diária, adiantamento...) e a área dos novos.
- Cada Pix vira um **pagamento com a data do extrato**. Pagamentos que você já lançou pelo comprovante (mesmo valor, até 4 dias de diferença) são **pulados**, e importar o mesmo extrato de novo **não duplica**. O Pix para a própria empresa é ignorado.
- Sobrenome igual não basta para juntar pessoas: parentes com o mesmo sobrenome continuam separados.
- As **entradas** do mesmo extrato (Pix recebidos de clientes) dão **baixa nas notas** de **💼 Notas e resultado**: toque em **💼 Dar baixa nas notas pelas entradas** (é a mesma tela de 💰 Recebi um depósito).
- **Notas de material pagas:** se um débito do extrato for **exatamente a soma de notas que estavam “a pagar”** na mesma loja (em 🧾 Compras, sem o “Já pago”), o app mostra **“🧾 Notas de material que este extrato pagou”**. Marcadas, elas passam a **pagas**, na data do extrato. Exemplo: Pix de R$ 1.491,30 ao Depósito do Braga = nota de R$ 685,80 + nota de R$ 805,50. Para isso, lance as notas em Compras com o valor total e **sem** marcar “Já pago”.
- Confira sempre a lista antes de lançar.

## 🗑 Lixeira (recuperar o que foi apagado)

- Quando você apaga um **orçamento, parceiro, prospecção, fornecedor, pagamento, compra, nota/receita ou modelo de laudo**, o item **não some**: uma cópia vai para a aba **🗑 Lixeira** e fica lá por **30 dias**.
- Na lixeira: **↩ Restaurar** devolve o item ao lugar de origem (o orçamento volta com o mesmo número), **🗑 Apagar de vez** e **Esvaziar a lixeira**. Dá para buscar e filtrar por tipo.
- Se a cópia para a lixeira falhar, **nada é apagado**.
- **Não passam pela lixeira** (apagar leva fotos e registros ligados junto): serviços, obras, lojas, rotas, equipe, prefeitura, preços, propostas prontas e orçamentos das lojas.
- Para ativar: rode de novo o `servicos/supabase.sql` no projeto age-servicos (cria a tabela `lixeira` e a função de restaurar). Enquanto isso não for feito, apagar continua definitivo e o app avisa.

## 🤝 Parceiros (contatos e envio de documentos)

Aba **🤝 Parceiros**: guarda os contatos e as informações de quem trabalha com você (eletricistas, pintores, engenheiros, TI e câmeras, fornecedores, clientes parceiros).

- **Cadastro:** nome (obrigatório), empresa, tipo, WhatsApp, telefone, e-mail, cidade, endereço e informações (especialidade, valores combinados, documentos que a pessoa pede). Avisa se o WhatsApp ou o e-mail já existir em outro parceiro.
- **Busca e filtro** por nome, número, texto das informações e tipo.
- **WhatsApp** e **E-mail**: abrem a conversa direto com o parceiro. Ficam desligados quando o contato não foi preenchido.
- **📤 Enviar documentos** (projetos, plantas, orçamentos, fotos, qualquer arquivo): escolha os arquivos, ajuste a mensagem e envie.
  - **No celular:** abre o menu de compartilhar com os arquivos já anexados (WhatsApp, e-mail, etc.).
  - **No computador:** baixa os arquivos e abre a conversa do WhatsApp ou o e-mail; é só arrastar os arquivos baixados para a mensagem. (O WhatsApp e o e-mail não permitem que um site anexe arquivos sozinho.)
  - Para vários parceiros: marque os cartões e use **Enviar para os marcados**. O e-mail vai em cópia oculta, para um não ver o contato do outro.
- **Preenchimento automático:** digite o **CNPJ** e o sistema busca na Receita (BrasilAPI) e preenche empresa, nome, telefone, e-mail e endereço. Digite o **CEP** e ele preenche o endereço e a cidade (ViaCEP). Só entram nos campos vazios, nunca apagam o que você escreveu. WhatsApp e telefone ficam no formato (31) 99999-9999. Se estiver sem internet, preencha à mão.
- **Caixas de texto crescem sozinhas** em todo o painel, conforme você escreve.
- **✏️ Editar funções** (Eletricista, Pintor...): acrescente, renomeie ou tire funções. Renomear muda também nos parceiros que têm a função. Uma função nova digitada no cadastro entra sozinha na lista. Também há o botão **✏️ Editar lista de funções** dentro do cadastro.
- Os arquivos **não ficam guardados** no painel; só o contato e a data do último envio.
- Para ativar: rode de novo o `servicos/supabase.sql` no SQL Editor do projeto age-servicos (cria a tabela `parceiros`, visível só para o dono).

## 📊 Fechamento mensal dos chamados (Supermercados BH)
Aba **✅ Executados → 📊 Fechamento mensal**: cada chamado concluído no mês com data, chamado, loja, serviço realizado, OS,
situação no portal e **valor**; total do mês, o que falta finalizar e o que está sem valor. **📋 Colar do portal**: cole as
páginas de **Ordens de serviço** (valores) e **Finalizados** (data de encerramento) e o app atualiza tudo. 💲 corrige um valor à mão.
- **Nota repetida não entra:** pela **chave de acesso** (44 números da NF-e/NFC-e, conferida pelo dígito verificador) ou pelo
  **número da nota + CNPJ** da loja. Mesma loja, valor e data: o app avisa e só salva se você confirmar (outra compra igual).
- **Materiais da nota:** o app lê cada material com **quantidade, valor unitário e total** (DANFE, cupom, pré-venda) e confere
  a soma com o total da nota. Digitando à mão, quantidade × unitário dá o total sozinho.
- **📊 Comparar preços:** cada material com o preço unitário em cada loja e data, o mais barato marcado e a diferença em %.

## 🏛 Impostos embutidos no orçamento (só você vê)
No editor do orçamento, abra **🏛 Impostos embutidos**. Ao buscar o CNPJ do cliente (🔎 Buscar CNPJ) o app pega o **município** e preenche o **ISS** dele (começa com Belo Horizonte 2,70% e Betim 2,80%, das notas emitidas; município novo: digite o percentual uma vez e ele fica guardado neste aparelho). **🧮 Usar o DAS do Simples** põe o percentual do DAS (precisa do anexo e do RBT12 em Notas e resultado → ⚙ Simples).
- **Valores SEM impostos**: você digita o valor líquido; o app divide por (1 − imposto%) e cada valor que o cliente vê já vem com o imposto dentro. O total do PDF/WhatsApp/impressão é o total com imposto, **sem nenhuma linha de imposto**.
- **Valores COM impostos**: o total não muda; o app só mostra para você quanto é imposto e quanto sobra.
Só você vê, no editor: imposto embutido e líquido. Os itens guardam o valor digitado (líquido). Percentuais são estimativa: confirme com o contador. Rode o `supabase.sql` (coluna `orcamentos.impostos`).

## 💰 Diária do funcionário e link de pagamentos
- **Equipe → Editar**: campo **Valor da diária (R$)**. Em **Pagamentos**, cada funcionário mostra "diária R$ X · N diária(s) paga(s)" (soma dos pagamentos do tipo Diária ÷ valor da diária) e o mesmo aparece no relatório compartilhado.
- **Pagamentos → botão 🔗 Link** na linha do funcionário: copia o link pessoal `meus-pagamentos.html#t=…` (e mostra 📲 WhatsApp com a mensagem pronta). A página abre no celular dele e mostra só os pagamentos dele (por semana, total, diárias pagas), sempre atualizada. Se gerar novo link do funcionário (Equipe → 🔄), o link de pagamentos antigo também para de funcionar.
- Rode o `supabase.sql` (coluna `funcionarios.diaria` e função `func_pagamentos`).

## 📅 Pagamentos por semana, quinzena ou mês (e como enviar ao funcionário)
- Em **Pagamentos** há o seletor **Por semana / Por quinzena / Por mês**: a lista, os totais de cada período e o relatório compartilhado seguem a sua escolha.
- O botão **🔗 Link** abre **Enviar pagamentos**: escolha semana, quinzena ou mês e envie o **link** (página do funcionário, sempre atualizada, com botões Semana/Quinzena/Mês) ou o **resumo em texto** (copiar ou WhatsApp) com os valores do período filtrado na tela.
- O Simples já começa com o **PGDAS-D de 10/2026** (Anexo III, RBT12 R$ 314.350,00 → alíquota efetiva 8,22%; confere com o DAS: R$ 2.800 → R$ 230,23 e R$ 22.800 com ISS retido → R$ 1.274,81). O RBT12 muda todo mês: atualize em Notas e resultado → ⚙ Simples.

## 🧮 A pagar pelo ponto (por hora ou por dia)
Em **Pagamentos**, o quadro **A pagar pelo ponto** mostra, para cada funcionário com **valor da diária** (Equipe → Editar), no período escolhido: dias e horas do **ponto** (chegada → saída), quanto deveria receber, quanto já foi pago e quanto **falta** (ou "a mais").
- **Por hora trabalhada**: horas × (diária ÷ 8 h). Ex.: diária R$ 180 → R$ 22,50/h; diária R$ 280 → R$ 35,00/h (cada um usa a própria diária).
- **Por dia**: dias com ponto × diária inteira.
- Dias e horas podem ser corrigidos à mão (campos do quadro; ficam guardados neste aparelho). Chegada sem saída não conta horas e aparece em vermelho. Reembolso não entra no "pago".
- O resumo em texto enviado ao funcionário inclui essa conta quando ela estiver calculada na tela. O ponto lido vai até ~2 meses para trás quando o período é "Tudo".

## 🧾 Nota fiscal (assistente de NFS-e)
No editor do orçamento, **🧾 Preparar nota fiscal** monta os dados da nota: tomador (CNPJ/nome/endereço do cliente), município, **código do serviço** (BH 31.01.01 e Betim 07.02.01, das notas já emitidas; município novo: digite uma vez e fica guardado), descrição do serviço (itens do orçamento), valor (o **total do orçamento**, já com o imposto embutido) e ISS do município, com opção de **ISS retido pelo cliente**.
- Cada campo tem **📋 Copiar**, e **Copiar tudo** copia a nota inteira. **🌐 Abrir o Emissor Nacional** abre o portal oficial (nfse.gov.br).
- **O app não emite a nota sozinho**: a emissão é feita no portal, com o login/certificado da AGE. Depois de emitir, toque em **✅ Registrar a nota emitida**: abre a nota em Notas e resultado já preenchida (tomador, valor bruto, ISS retido), para você colocar o número e salvar. Aí entram o DAS, o resultado e os recebimentos.
- Emissão automática (sem abrir o portal) exige um serviço pago de emissão (Focus NFe, eNotas, PlugNotas) e o certificado digital A1; fica para uma próxima etapa, se você quiser.

## 📈 Fluxo de caixa projetado
Em **Notas e resultado → 📈 Fluxo de caixa**: o saldo do banco que você informar (🏦) + entradas previstas − saídas previstas, semana a semana e lançamento a lançamento, olhando 30, 60 ou 90 dias para frente.
- **Entram sozinhos**: notas emitidas ainda não recebidas (na data da emissão + prazo médio, padrão 30 dias; atrasadas contam como recebidas hoje), compras a pagar (no vencimento) e o **DAS estimado** (dia 20 do mês seguinte, estimativa; dá para desligar em ⚙ Ajustes).
- **Você lança**: ➕ entradas e ➖ saídas previstas (aluguel, parcelamento, DARF, contador, equipe, combinados), que podem **repetir** toda semana, a cada 15 dias ou todo mês. **✔ Já foi feito** tira da projeção.
- Avisa em vermelho se o saldo ficar **negativo** e quando; mostra o menor saldo do período. Atualize o saldo do banco de vez em quando.
- Não inclui sozinho o pagamento da equipe pelo ponto nem o honorário do contador: lance como saída repetida.
- Rode o `supabase.sql` (tabela `fluxo_previsto`); o arquivo `fluxo-de-caixa.sql` tem só essa parte.

## ✉ E-mail do funcionário
Em **Equipe → Editar** há o campo **E-mail** (confere o formato e grava em minúsculas). Com e-mail cadastrado, a linha do funcionário mostra o e-mail e o botão **✉ Enviar por e-mail**, que abre o seu e-mail com o link pessoal pronto. Rode o `supabase.sql` (coluna `funcionarios.email`); sem ela o app avisa e grava o resto.

## 🛒 Supermercados BH dentro de Orçamentos (valor de cada chamado por loja)
Em **Orçamentos → 🛒 Supermercados BH · chamados por loja**: só os chamados do Supermercados BH, **separados dos outros orçamentos**, agrupados **loja por loja** com chamado, data de abertura, serviço, situação (aberto, em andamento, concluído, finalizado no portal) e o **valor de cada chamado**, com subtotal por loja e total geral.
- **💲 informar** (ou o valor): digita o valor do chamado. Ele é gravado no mesmo lugar do **📊 Fechamento mensal**, então os dois mostram sempre o mesmo valor.
- Se o chamado tem um orçamento ligado, aparece o nº e o total dele, e **↳ usar R$ …** copia esse total para o valor do chamado.
- Filtros por mês, situação (em aberto, concluídos, finalizados, sem valor) e busca por loja/chamado/serviço; **📋 Colar do portal** atualiza valores e finalizados; **⬇ Planilha (CSV)** e **📤 Compartilhar por loja**.
- Não precisa rodar SQL.

## 💾 Propostas de projeto salvas
Em **Orçamentos → 📐 Proposta de projeto** há agora **💾 Salvar proposta**: guarda **todos os campos da tela** (cliente, local, serviços marcados, nº de quadros, valor, pagamento, prazo, responsável técnico...) na nuvem, para abrir em qualquer aparelho.
- **📂 Propostas salvas**: lista com cliente, valor e data; **Abrir** (continua a editar e **💾 Salvar** atualiza a mesma), **📋 Usar como modelo** (mantém serviços e condições, limpa o cliente) e 🗑 apagar.
- **📋 Salvar como nova** cria outra proposta a partir da que está aberta. Depois, **📄 Gerar PDF** / **📤 Enviar ao cliente** como antes.
- Rode o `supabase.sql` (tabela `propostas_projeto`); o arquivo `propostas-de-projeto.sql` tem só essa parte.

## ✅ Acertado até hoje + conta ligada ao Cartão de ponto
No quadro **🧮 A pagar pelo ponto** (aba Pagamentos), dias e horas vêm do **Cartão de ponto** (chegada → saída). Cada funcionário tem **📅 Cartão de ponto** dia a dia (chegada, saída, horas; "sem saída" em vermelho) e o atalho **🕒 Abrir o Cartão de ponto**. Só se faltar ponto você corrige dias/horas à mão.
- **✅ Acertado até hoje**: marca tudo o que veio antes como pago/combinado; a conta de quanto falta pagar **recomeça de amanhã** (ponto e pagamentos anteriores deixam de contar). Também dá para definir a data em **Equipe → Editar → "Contar o que falta pagar a partir de"**.
- Rode o `supabase.sql` (coluna `funcionarios.conta_desde`; o arquivo `atualizacoes-2026-11.sql` já inclui). Sem a coluna, o app guarda só neste aparelho e avisa.

## 📐 Proposta de projeto: responsável técnico e três assinaturas no PDF
O PDF da proposta traz agora, em **6. Disposições Finais**, o parágrafo "Os serviços de engenharia serão executados sob a responsabilidade técnica de (nome, profissão, CREA), contratado(a) pela AGE", e a ART emitida pelo responsável técnico. As **assinaturas** são três: **a AGE** (campo novo "Responsável pela AGE"), **o responsável técnico** (nome, profissão e CREA) e **o contratante** (nome e CNPJ/CPF).
- O campo **Título** é a **profissão** (ex.: Engenheira Eletricista). Se tiver um nome de pessoa, o app avisa e não põe no PDF.
- O CREA não repete o "CREA:" e o ponto no fim do nome é tirado.

## 🏢 Dados da empresa (um lugar só para consultar e copiar)
Aba **🏢 Dados da empresa**: CNPJ, **inscrição estadual** e **municipal**, regime, endereço, telefone, e-mail, banco, contador e responsável técnica, tudo em grupos, com **📋 Copiar** em cada linha, **📋 Copiar tudo**, busca e **✏** para editar. **+ Novo dado** acrescenta o que você quiser (alvará, número da ART, etc.). **Não guarde senhas aqui.**
- Na primeira abertura o app grava o que já sabemos da AGE (IE 20553960040, IM 4694270019...). Rode o `supabase.sql` (tabela `empresa_dados`); o arquivo `atualizacoes-2026-11.sql` já inclui.
- As inscrições também saem no cabeçalho do PDF da **Proposta de projeto**.

## 📐 "Condição para a execução" na proposta de projeto
O PDF da proposta de projeto traz, em **6. Disposições Finais**, a frase: a execução do aterramento e SPDA só começa depois do projeto concluído, da ART emitida e das informações do contratante, e terá orçamento e prazo próprios.

## 💵 Entrada antes de começar (proposta de projeto)
O PDF da proposta de projeto traz, em **Disposições Finais**, "Início dos trabalhos": o início do projeto e a contagem do prazo de entrega dependem da **confirmação do pagamento da primeira parcela (entrada)** prevista na condição de pagamento.

## ⚡🎨 Cartão de ponto separado por área (elétrica x pintura)
No **Cartão de ponto** há o filtro **Área** (Todas, ⚡ Elétrica, 🎨 Pintura). A área de cada dia vem do **serviço em que o ponto foi batido**. Cada dia mostra o selo da área, e o **resumo do período** separa as horas de cada funcionário em Elétrica, Pintura e Misto/sem serviço. Dia com serviços das duas áreas aparece como "Elétrica + pintura" e as horas não são divididas entre elas. A planilha (CSV) ganhou a coluna **Área**. Não precisa de SQL.

## ⚡🎨 Equipes separadas no Ponto e nos Pagamentos
No **Cartão de ponto** e em **Pagamentos** há o filtro **Equipe** (Todas, ⚡ Equipe Elétrica, 🎨 Equipe Pintura). A equipe vem da **área do funcionário** (Equipe → Editar → Área); quem é "Elétrica e pintura" aparece nas duas equipes. A lista de funcionários, os totais, o quadro **A pagar pelo ponto** e a planilha seguem a equipe escolhida. Em "Todas", os totais vêm **agrupados por equipe**, com o subtotal de cada uma em Pagamentos. Não precisa de SQL.

## 👔👷 Sócio e funcionário cada um no seu lugar
- Em **Sócios**, o que a empresa pagou ao sócio (ou à conta ligada, como a esposa) fica em **💸 Repasses ao sócio**. O que o **sócio pagou do próprio bolso pela empresa** (ex.: Pix da Neon a um funcionário) fica separado em **🧾 Pagos pelo sócio pela empresa**, com o funcionário marcado "👷". Não é repasse ao sócio e não entra no "Já repassado".
- **Repasse a funcionário é barrado** em Sócios (à mão e por comprovante): o app avisa para lançar em **Pagamentos (equipe)**. O contrário também: **sócio escolhido como funcionário em Pagamentos é barrado** ("é SÓCIO: lance em Sócios").
- Correção: o reconhecimento de sócio ao ler comprovantes e extrato em Pagamentos só funcionava depois de abrir a aba Sócios; agora funciona sempre.

## 🔐 Apagar funcionário pede a senha
Em **Equipe → Editar → Apagar**, o app mostra o aviso (quantos pagamentos e serviços ficam sem funcionário) e pede a **sua senha do painel** (a mesma de entrar). Senha errada ou em branco: **nada é apagado**. Se ele já tem ponto ou relatórios, o sistema não deixa apagar: desmarque **Ativo**. A função `confirmarComSenha` serve para outras ações perigosas.

## 🔀 Juntar funcionários repetidos
- Em **Ponto → Funcionários → editar**, o botão **🔀 Juntar com outro funcionário** move ponto, relatórios, km, pagamentos, rotas e serviços do cadastro repetido para o que fica, completa telefone/Pix/e-mail/diária que faltarem e apaga o repetido. Pede a senha do painel.
- Requer rodar o `supabase.sql` (função `juntar_funcionarios`).
- O app **não aceita** o mesmo nome com o mesmo telefone (últimos 9 dígitos). Mesmo nome com outro telefone pergunta se é a mesma pessoa.

## Orçamento da Líder Tintas (PDF) agora é lido
O leitor reconhece o formato "código, descrição, unid., qtd, unitário, total, nº" e o total impresso como "1.099,78 TOTAL:" (antes pegava o "Total Desconto").

## 📋 Apresentação e escopo técnico + o que vai para o cliente
- Todo orçamento (inclusive o de materiais) tem a área **📋 Apresentação e escopo técnico**: texto próprio, que sai no PDF, na impressão e no WhatsApp antes dos itens, com tópicos (linhas começando com - ou •). Fica no mesmo campo do laudo no banco: não precisa rodar SQL.
- No orçamento de materiais, o botão **👷 Incluir mão de obra** vira orçamento completo (os materiais e o escopo ficam).
- Em **O que vai para o cliente**, no orçamento completo: **Tudo com valor**, **Só o valor total**, **Só a lista de materiais sem valores e o total**, **Só o valor da mão de obra** ou **Só o valor dos materiais**. Em todos, o total inclui materiais e mão de obra; só muda o que aparece com valor. "Só mão de obra no orçamento" mantém o modo antigo (materiais por conta do cliente, fora do total).

## 👥 Clientes
Nova aba **Clientes**: reúne quem já está no painel (serviços e orçamentos), com a **data em que apareceu pela primeira vez** ("cliente desde") e os **tipos de serviço** que pediu (Elétrica, Pintura, Câmeras, TI...). Filtros por tipo, por período de cadastro e busca; resumo de novos clientes por mês; baixa em planilha (CSV). Em **✏️ Editar** você muda a data de cadastro, o telefone, as observações e os **tipos de serviço** (marca/desmarca ou acrescenta um tipo novo); **salva sozinho** a cada mudança, e **↺ Tipos automáticos** volta ao que o painel acha pelos serviços e orçamentos. **+ Novo cliente** cadastra quem ainda não tem serviço nem orçamento. Precisa rodar o `supabase.sql` (tabela `clientes_ficha`) para editar. Clientes com o mesmo nome (sem acento e sem diferença de maiúsculas) viram um só.

- Lojas da rede (Supermercados BH, postos), chamados e prefeituras **não aparecem como cliente**: ficam nas abas Lojas e Prefeitura.
- **🗑 Apagar** (dentro de ✏️ Editar): cliente cadastrado à mão é apagado de vez; cliente que já tem serviço ou orçamento só **some da lista de Clientes** (os serviços e orçamentos dele continuam nas abas deles). Para ver de novo, marque **Mostrar apagados da lista** e toque em **↩ Mostrar de novo na lista**. Rode o `supabase.sql` de novo (coluna `oculto`).

- **Clientes, editar o nome:** o nome do cliente agora pode ser corrigido em ✏️ Editar. A correção vale na aba Clientes (os serviços e orçamentos antigos continuam com o nome de antes). Há também o botão **💾 Salvar**, além do salvamento automático; se não salvar, o aviso em vermelho diz o motivo e dá para tentar de novo sem perder o que foi digitado.

## 🔠 Letras maiúsculas ao digitar
Em **Clientes** (nome, tipo novo e observações), **Parceiros** (nome, empresa e informações) e no **nome do funcionário**, o app já começa com maiúscula: nomes ficam "Maria da Silva" (de, da, do, das, dos e "e" ficam minúsculos; o que você já escreveu em MAIÚSCULAS não muda) e observações começam cada linha com maiúscula. A última palavra do nome é ajustada quando você sai do campo.

- **Maiúsculas no que já estava gravado:** nomes (clientes, parceiros, empresa e funcionários) e observações que foram digitados em minúsculas passam a **aparecer** com a inicial maiúscula na lista e ao abrir para editar; ao tocar em Salvar, o texto é gravado já corrigido.
- **Observação do cliente em destaque:** na lista de Clientes a observação aparece com 📌, em negrito, sobre fundo amarelo claro e barra laranja (e a caixa de observações ao editar também), para não passar batido.

## 🧾 Impostos e dívidas (e aviso no Telegram)
Nova aba **Impostos e dívidas**: cada parcelamento (ou dívida avulsa) separado, com **valor da dívida** (e principal/multa/juros, se tiver), **quantidade de parcelas, quantas foram pagas, quantas faltam**, quanto já pagou e quanto falta, a **próxima parcela** (com "vence em N dias" ou "atrasada") e a lista de parcelas. Marque **✅ Marcar como paga** ao pagar; data e valor de cada parcela se mudam direto na linha (salva sozinho). **+ Parcelamento / dívida** gera as parcelas (1ª parcela, demais e vencimento no último dia útil ou no mesmo dia). Dívida desativada some da lista e dos avisos.
- **Instalação:** rode o `impostos.sql` no SQL Editor do Supabase (cria as tabelas, o lembrete e já cadastra os 3 parcelamentos dos documentos de 13/11/2026: PARCSN nº 5, Parcelamento Simplificado e dívida ativa PGFN). **As datas das parcelas 2 em diante são estimadas (último dia útil do mês): confira no e-CAC e corrija.**
- **Aviso no Telegram (2 dias antes):** botão **🔔 Lembrete no Telegram** na própria aba (passo a passo). Todo dia às 8h o GitHub (`.github/workflows/lembrete-impostos.yml`) roda `scripts/lembrete-impostos.mjs`, que pergunta ao banco o que vence em até N dias (padrão 2) e manda uma mensagem; cada parcela é avisada uma vez; parcela já paga não é avisada. Precisa de 3 segredos no GitHub (Settings › Secrets and variables › Actions): `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` e `LEMBRETE_CHAVE` (a chave aparece no painel). **Token e chave são senhas: digite só no GitHub.**
- **🚗 Impostos dos veículos:** botão **🚗 + Imposto de veículo** na mesma aba: escolha o veículo (cadastrado em 🚗 Veículos), o que é (IPVA, licenciamento, seguro obrigatório DPVAT/SPVAT, multa ou outro), o valor, as cotas e o vencimento. Aparecem na seção **Veículos**, com a placa, e entram no aviso do Telegram. O app **não consulta o Detran**: os valores e datas vêm da guia que você digitar. Rode de novo o `impostos.sql`.

## 💼 Serviços fechados com cada parceiro
Na aba **Parceiros**, cada parceiro tem o botão **💼 Serviços fechados**: o que foi combinado (descrição), o **valor combinado**, a **entrada**, o **adiantamento** e o **restante**, cada um com **data e horário**. O painel mostra, por serviço e no cartão do parceiro, quanto já foi pago e quanto falta pagar. Marque cada pagamento como pago na própria linha; data, horário, valor e tipo (entrada, adiantamento, restante, parcela) se mudam ali mesmo e salvam sozinhos. O restante é calculado (combinado − entrada − adiantamento). Situação do serviço: em andamento, concluído ou cancelado. Rode de novo o `impostos.sql` (cria as tabelas `parceiro_servicos` e `parceiro_pagamentos`).

## 🤝 Parceiro dentro do orçamento (mão de obra do parceiro)
No orçamento (não no de materiais), a área **🤝 Parceiro que vai executar** (só você vê): escolha o parceiro e anote, **linha por linha**, o serviço e o **valor da mão de obra dele** (descrição e valor editáveis, **+ Linha**, ✕). O app mostra o total do parceiro e a **diferença** para o que você cobra de mão de obra do cliente. **💾 Salvar nos serviços do parceiro** grava (salvando o orçamento antes, se for novo) em **Parceiros › 💼 Serviços fechados**, ligado ao orçamento; salvar de novo **atualiza** o mesmo serviço (não duplica). Lá você lança entrada, adiantamento e restante com data e horário. Em **Serviços fechados** o serviço também se edita linha por linha (o total é a soma das linhas). Rode de novo o `impostos.sql` (novas colunas `itens` e `orcamento_id`).

## 📍 Endereço do cliente e Google Maps
Em **Clientes › ✏️ Editar** há o campo **Endereço do cliente** (salva sozinho; já vem preenchido com o endereço dos orçamentos, se tiver). Na lista e na edição: **📍 Abrir no Google Maps**, **📋 Copiar link do mapa** e **📤 Compartilhar** (no celular abre o menu do telefone com nome, endereço e link; no computador abre o WhatsApp com a mensagem pronta). O link é a pesquisa do endereço no Google Maps. Rode de novo o `clientes-ficha.sql` (nova coluna `endereco`).

## 📎 Lançar pagamento e ler comprovantes (Impostos e dívidas)
- **✅ Marcar como paga** agora abre o **lançamento do pagamento**: data, valor realmente pago, forma (Pix, boleto, débito automático...) e observação. O ✏️ da linha edita o que foi lançado; desmarcar a caixa volta a parcela para "em aberto" (pede confirmação).
- **📎 Ler comprovantes** (botão no topo da aba): escolha prints, fotos ou PDFs de comprovantes (até 20 de uma vez). O app lê **valor, data, hora, nº do documento e autenticação**, acha a parcela em aberto (primeiro pelo **nº da guia (DAS)**, depois pelo valor e pela data) e mostra tudo para você **conferir**. Só dá baixa quando você toca em **Dar baixa**. Se não achar ou houver dúvida, você escolhe a parcela na lista ou deixa sem baixa.
- **Não aceita comprovante repetido:** recusa o **mesmo arquivo** (impressão digital), o **mesmo comprovante em outro print** (mesma autenticação) e o **mesmo documento** já lançado. O banco também barra (índices únicos).
- **Guia nº:** coluna nova na lista de parcelas (DAS ou guia). Com o número preenchido, o comprovante casa com a parcela certa mesmo com valor diferente. As guias PARCSN 1ª parcela e PGFN já vêm no `impostos.sql`.
- O app **não acessa o banco**: cada comprovante precisa ser escolhido por você. A leitura de foto/print usa reconhecimento de texto (OCR) e pode errar: confira sempre antes de dar baixa. Os comprovantes não são guardados no app, só a leitura (valor, data, autenticação e a impressão digital do arquivo).
- Rode de novo o `impostos.sql` (novas colunas `forma` e `documento` e a tabela `impostos_comprovantes`).

## 📄 Ler guia (cadastrar imposto escaneando)
Botão **📄 Ler guia** na aba Impostos e dívidas: escolha a guia (**DAS do Simples, DAS de parcelamento, DARF, dívida ativa PGFN**) em **PDF ou foto**. O app lê o **nº da guia, o valor, o vencimento**, o nº da parcela ("Parcela 2/56") e o nº do parcelamento (PARCSN, SISPAR da PGFN, nº do parcelamento no DARF), acha a dívida certa e **cadastra ou atualiza a parcela**; se a guia for de uma dívida nova, cria a dívida (avulsa ou parcelamento). Você confere e pode trocar a dívida, o nº da parcela, o valor e a data antes de **Cadastrar**. O nº da guia fica na parcela e é usado para casar o comprovante de pagamento. Guia de parcela já paga é recusada como repetida; a mesma guia de uma parcela em aberto só atualiza (não duplica). PDF gerado pela Receita tem leitura confiável; foto pode errar: confira.

## 📷 Escanear (guias e comprovantes de uma vez, com lançamento automático)
Botão **📷 Escanear** (azul, no topo de Impostos e dívidas): **📷 Tirar foto** (abre a câmera do celular) ou **📁 Escolher arquivos** (PDF, print, foto; até 20 juntos, guias e comprovantes misturados). O app **lê cada um uma vez**, **separa o que é guia** (DAS, DARF) **e o que é comprovante** de pagamento e mostra o resumo ("3 guias · 3 comprovantes · 1 não identificado"). Em **Continuar** ele abre primeiro a conferência das **guias** (cadastra/atualiza as parcelas) e, ao fechar, a dos **comprovantes** (dá baixa; repetidos são recusados). Nada é salvo sem você tocar em Cadastrar / Dar baixa. Os botões 📄 Ler guia e 📎 Ler comprovantes continuam para quando você já sabe o que é.

- **Lançamento automático (padrão):** com a caixa **"Lançar sozinho o que tiver certeza"** marcada, o 📷 Escanear já **cadastra as guias e dá baixa nos comprovantes sem pedir confirmação**, e mostra o **Resultado**: ✅ lançados (cada um com **↩ Desfazer**), ⚠ para conferir (botão **Conferir**), ⛔ repetidos recusados e ❓ não identificados. **Só lança sozinho com certeza:** guia com valor, vencimento e nº da parcela lidos e a dívida achada (ou guia nova com tipo e nº do documento claros); comprovante com valor e data lidos, uma só parcela possível e **nº da guia igual** ou **valor exato com a data a até 40 dias do vencimento**. Qualquer dúvida (valor ilegível, duas parcelas iguais, data muito diferente) vai para "conferir". Desmarque a caixa para conferir tudo antes de salvar, como antes. **Desfazer** volta a parcela como estava e apaga o comprovante lido (ou apaga a parcela/dívida criada pela guia).
- **Foto de comprovante sem valor lido:** se a leitura (OCR) não achar nenhum valor em reais, o app refaz sozinho em outros modos (página inteira, colunas, cinza) e fica com o que achar. Corrige o caso do comprovante de R$ 1.844,56, cujo valor grande no topo sumia no modo padrão. Testado com o OCR real nos 4 comprovantes do dono: baixas corretas e o print repetido recusado pela impressão digital.

## 🏛 Guias da Prefeitura de BH (DRAM) e PDF sem texto
- O 📷 Escanear / 📄 Ler guia agora leem a **DRAM** (Documento de Recolhimento e Arrecadação Municipal) da Prefeitura de BH: **TFLF** (taxa de fiscalização) e **dívida ativa** (ISSQN do Simples). Usam a **linha digitável** (número do código de barras) para pegar o valor, o vencimento e o nº do documento com segurança, e o texto da guia para o nome da dívida, o total e o nº de parcelas ("Depósito inicial + 44 × R$ 50,17" = 45 parcelas, total R$ 2.257,93). A guia cria a dívida e a **parcela 1** (a entrada); as demais parcelas ficam "sem data cadastrada": o vencimento segue o dia do pagamento da entrada, então lance as datas com **+ Parcela** quando a prefeitura informar.
- **PDF sem camada de texto** (as guias da prefeitura e PDFs escaneados): o app renderiza a página em tamanho maior e lê por OCR. Demora um pouco mais.
- Testado com o OCR real nos 2 PDFs e nos 2 comprovantes do dono: 4 lançamentos automáticos corretos.

## 📅 Agenda (calendário, relógio e aviso no Telegram)
- Aba **📅 Agenda**: calendário futurista com relógio ao vivo (também no topo do app), visão de **Mês** e de **Semana**, feriados nacionais e lista do dia. Os compromissos (visita, reunião, prazo...) são seus; os **serviços com data prevista** e os **vencimentos de impostos** aparecem sozinhos. Tudo se atualiza sozinho (segundo a segundo, na virada do dia e a cada poucos minutos).
- **Aviso no Telegram:** cada compromisso tem "🔔 Avisar no Telegram" (na hora, 30 min, 1 h, 2 h ou 1 dia antes; sem horário vale 8h do dia). O GitHub (`.github/workflows/lembrete-agenda.yml`) roda `scripts/lembrete-agenda.mjs` a cada 30 minutos, das 6h às 22h, então o aviso chega em até 30 minutos do combinado. Usa os **mesmos 3 segredos** do lembrete de impostos (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `LEMBRETE_CHAVE`). Rode o `agenda.sql` no Supabase (tabela e colunas do aviso).

## 🧮 Calculadora de mão de obra
- Aba **🧮 Calculadora** (ao lado de 💲 Preços): escolha **Pintura** ou **Elétrica**, busque o serviço da tabela (ABRAPP e a sua), digite a **metragem** e o app mostra o valor. O **preço por unidade** vem na média, mas você muda como quiser (digitando, ou com os botões Mínimo / Média / Máximo e a barra de ajuste): se a tabela tem 10, 25 e 40, use 28 ou 30. **A tabela de preços não é alterada.**
- Cada serviço vai para a sua lista, onde dá para editar descrição, quantidade e preço; o app mostra o total pelo seu preço e pela média da tabela, e avisa se o preço ficou abaixo do mínimo ou acima do máximo. A lista é **salva sozinha neste aparelho**.
- **📄 Criar orçamento com esta lista** abre um orçamento já com os itens como mão de obra; **📋 Copiar** copia a lista em texto.
- **📝 Colar lista de metragens:** cole várias linhas de uma vez (`2920 m | Demarcação de vaga de garagem => texto que o cliente vê`); o app acha o serviço na tabela de cada linha, mostra a conferência (✅ da tabela / ➕ fora da tabela) e adiciona tudo à lista. **➕ Item fora da tabela** acrescenta um serviço que a tabela não tem (ex.: limpeza do piso), com o preço que você digitar.
- **Cotações salvas (referência):** a lista é **salva sozinha** (aparelho + nuvem) com o nome que você der e aparece em **📚 Cotações salvas**, com o total e os itens, para abrir, duplicar ou apagar. Ao escolher um serviço, a calculadora mostra **"Você já cobrou"**: valores de orçamentos anteriores e de cotações salvas (toque para usar o valor). Rode o `calculadora.sql` no Supabase (tabela `calc_cotacoes`).
- **📥 Importar código:** cola um código `AGE-COTACAO:...` e abre a cotação pronta (itens, preços e, ao criar o orçamento, cliente, escopo e observações).

## 🧷 A tela não volta mais ao topo
- A atualização automática (a cada minuto e ao voltar para o app) **só redesenha a tela se os dados mudaram**; e, quando redesenha ou quando você salva algo, **a rolagem fica onde você está**. Só ao **trocar de aba** a tela começa no topo. A Calculadora e a Agenda não são redesenhadas pela atualização automática.- Vale também para o **app do funcionário** (só redesenha se os dados mudaram) e para a **atualização de versão do app**: quando o app se recarrega sozinho com uma versão nova, ele volta para o mesmo ponto da tela em que você estava.

## 📦 Mão de obra + materiais: junto ou separados
- No orçamento, em **O que vai para o cliente**, dois atalhos: **📦 Tudo junto** (um PDF só: os serviços **sem valores**, os materiais **não aparecem** e só o **valor total**, que já inclui materiais e mão de obra) e **✂ Separados** (este PDF leva só a mão de obra e o total dela; a lista de materiais sai em outro PDF com **🧱 Gerar orçamento de materiais**, com valores, só o total ou só nomes e quantidades). Os dois valem para PDF, impressão e WhatsApp. Os valores dos itens continuam guardados no app.
- Novas opções na lista de modos: **Só os serviços (sem valores) e o valor total** e **Só a mão de obra (sem valores) e o total dela**.
- **Calculadora:** a lista aceita **materiais** (🧱) além da mão de obra (**➕ Item fora da tabela › Tipo: Material**, ou pelo código importado) e mostra mão de obra, materiais e **total geral**. Em **Como o cliente vê o orçamento no PDF** (padrão: só os serviços e o total), a escolha vai para o orçamento criado.
- **Editar os valores dos materiais (calculadora):** cada material mostra o **custo da loja** como referência e o campo **R$ por unidade** é o seu preço de venda: edite item por item (aparece a margem, ex.: "margem 18,3%") ou use **💹 Margem nos materiais** para aplicar um percentual sobre o custo em todos (não acumula se aplicar de novo). **↺ custo** volta um material ao custo da loja e **↺ Tudo ao custo** volta todos. Os totais mostram o custo dos materiais e a margem em R$. O orçamento criado leva o seu preço de venda.
- **📂 Materiais da loja (PDF, foto ou XML):** na calculadora, escolha o arquivo do orçamento ou da nota da loja que está no computador; o app lê os materiais (nome, quantidade, unidade e custo), você confere, define uma margem (opcional) e eles entram na lista como materiais. Funciona também no orçamento (**📷 Ler nota / orçamento da loja**). O formato do Atacadão das Tintas (código, descrição, legenda, unidade, quantidade, unitário, total, com o nome em 2 linhas) passou a ser reconhecido. **📂 Abrir arquivo de texto (.txt, .csv)** no **📝 Colar lista de metragens** traz a lista de serviços de um arquivo. Com isso o código `AGE-COTACAO:` não é mais necessário no dia a dia.

## 💲 Entrada + parcelas a cada 15 dias
- No orçamento, em **Forma de pagamento**, a condição pronta **💲 Entrada + parcelas a cada 15 dias durante a obra** pede três números (padrão: entrada de **50%**, duração de **3 meses**, parcela a cada **15 dias**) e escreve sozinha: a entrada (valor) e o restante em parcelas iguais (aqui, 6 parcelas; a última absorve os centavos). O **Prazo de execução** é preenchido com a duração (se você já tinha escrito o seu, ele não é trocado). Refaz sozinha se os valores do orçamento mudarem; pode corrigir o texto à mão.

## 📜 Contratos
- Aba **📜 Contratos** (ao lado de Propostas prontas). **+ Novo contrato**: escolha o modelo e, se quiser, **traga os dados de um orçamento** (cliente, CPF/CNPJ, endereço, valor, forma de pagamento, prazo e os serviços). Modelos: **prestação de serviços com materiais**, **só mão de obra**, **instalações elétricas** (NR-10, ART quando exigida, testes), **manutenção periódica (mensal)** (vigência, reajuste pelo IPCA, atendimento), **CFTV, redes e portão eletrônico** (garantia do fabricante, LGPD) e **termo aditivo**.
- O app monta o contrato com as cláusulas principais: objeto, preço e pagamento (com o valor **por extenso**, multa e juros por atraso), prazos (chuva e impedimentos prorrogam), obrigações de cada parte, alterações de escopo por escrito, entrega e aceite, **garantia** (serviços e fabricante, com o que não cobre), subcontratação, rescisão, proteção de dados, disposições gerais e foro. O que faltar aparece entre [colchetes].
- O texto é **editável** e **salva sozinho**; **🔄 Gerar o texto com estes campos** refaz o texto a partir dos campos (pergunta antes se você tinha editado à mão). Marque a **situação** (rascunho, enviado, assinado, encerrado). **🖨 Imprimir / PDF** sai com o cabeçalho da AGE, os campos de assinatura das partes e de 2 testemunhas.
- Rode o `contratos.sql` no Supabase (tabela `contratos_servico`). São modelos de apoio: para contratos de valor alto, vale a revisão de um advogado.
- **Contratos a partir das Propostas prontas:** em cada proposta há o botão **📜 Criar contrato**: abre a aba Contratos e cria o contrato com cliente, CPF/CNPJ, endereço, telefone, e-mail, serviços, valor (por extenso) e as **condições da proposta**. Também dá para escolher a proposta em **+ Novo contrato**. O contrato leva os **dados da AGE** (🏢 Dados da empresa: razão social, CNPJ, endereço, telefone, e-mail, banco e responsável técnico) e sai no PDF com o **logo da AGE**, cabeçalho com inscrições e contato, assinaturas, 2 testemunhas e rodapé.
- **Campos importantes:** os que ainda faltam (representantes, forma de pagamento, prazo, início, foro...) ficam em amarelo, com um aviso no topo. Enquanto você não editar o texto à mão, **o contrato muda sozinho** a cada campo que você altera; se editar o texto, ele deixa de mudar sozinho (**🔄 Gerar o texto** refaz).
- **Contrato guardado para finalizar depois:** todo contrato é salvo sozinho desde o momento em que é criado e fica na lista de **📜 Contratos** (**Abrir / editar** para continuar em outro dia). A situação **⏳ Pré-aprovado (falta finalizar)** marca os que estão combinados mas incompletos, e a lista mostra **o que ainda falta preencher** em cada um. Rode o `contratos.sql` atualizado no Supabase para liberar essa situação.

## 👷 Custo da equipe (honorários) no orçamento
- Na **🧮 Calculadora**, o cartão **👷 Custo da equipe (honorários)** (só você vê) calcula quanto a equipe custa na obra: em cada linha escolha a **função** (Pintor, Meio oficial de pintura, Ajudante de pintura, Eletricista, Meio oficial de eletricista, Ajudante de eletricista, Encarregado, Servente, Técnico de TI/CFTV e outras; dá para **acrescentar funções**), o número de **pessoas** e de **dias**, a **diária** (o app lembra a diária de cada função na próxima obra) e, se quiser, o **transporte/alimentação por dia**. Se escolher um **funcionário** (opcional), a diária vem do cadastro da Equipe. Também tem **encargos e benefícios (%)** sobre as diárias e **outros honorários** (ART, responsável técnico, terceiros).
- O app soma o **custo total da equipe**, compara com a **mão de obra cobrada na lista** e mostra a **sobra** em R$ e %. Em **Sobra desejada (%)** você define a margem e ele mostra o **preço mínimo da mão de obra** para chegar nela, com aviso se o que você cobra ficou abaixo.
- Fica salvo junto da cotação e **não vai para o orçamento do cliente**.

## 📋 Modelos de compromisso (Agenda)
- Em **+ Novo compromisso**, o seletor **📋 Modelo de compromisso** preenche o formulário (título, tipo, horário, aviso do Telegram e uma pauta nas observações; o dia você escolhe). Já vêm: **Visita técnica com as lojas de tinta** (pauta: piso, compatibilidade com asfalto, rendimento, secagem, laudo e garantia, quantidades, prazo e pagamento da loja; aviso 1 dia antes), **Reunião com o síndico**, **Visita para levantamento e orçamento**, **Início da obra**, **Vistoria de entrega** e **Acerto quinzenal**.
- **⭐ Salvar como modelo** guarda o compromisso que você montou (sem o dia) para usar de novo; ele aparece com ⭐ na lista. Os seus modelos ficam neste aparelho.

## 🔔 Avisos dos serviços no Telegram (resumo do dia e véspera)
- **Resumo do dia, às 7h:** uma mensagem com os **serviços do dia por funcionário** (cliente/loja, descrição e endereço), os **compromissos da agenda** de hoje e os **serviços atrasados** (data prevista que já passou e ainda abertos). Rotina `.github/workflows/resumo-diario.yml` (`scripts/avisos-servicos.mjs resumo`).
- **Aviso dos serviços com data prevista:** os serviços marcados para **amanhã** são avisados **a partir das 18h** do dia anterior, e os marcados para **hoje depois do resumo** são avisados a partir das 8h. Roda junto da rotina da agenda (a cada 30 minutos, das 6h às 22h). Cada serviço é avisado **uma vez por data prevista**: se você mudar a data, ele é avisado de novo. Concluídos e cancelados não entram.
- Não manda nada quando não há o que avisar. Usam os **mesmos 3 segredos** do Telegram. Rode o `avisos-servicos.sql` no Supabase (coluna `servicos.aviso_data` e as funções `resumo_diario`, `lembretes_servicos`, `servicos_avisados`).
- O aviso vai para o **seu** Telegram. Para o funcionário receber o dele, ele precisaria do próprio Telegram ligado ao bot (passo à parte).

## 🏢 Fachadas de torres / prédios (calculadora)
- Na **🧮 Calculadora**, o botão **🏢 Fachadas (torres / prédios)** calcula a **área líquida** (nº de torres × perímetro × altura − janelas e portas) e a **tinta** (demãos, rendimento em m² por litro, perda e a embalagem: **lata de 18 L** ou **galão de 3,6 L**, com a outra opção mostrada para comparar), e coloca na lista: o **serviço** (m², com o preço da tabela ABRAPP "acima de 3 m", que você ajusta), a **tinta** (latas, para você preencher o preço) e um item de **acesso em altura** (andaime, balancim ou corda), com preço a definir. As últimas medidas ficam lembradas. Altura e janelas são estimativas: confirme nas elevações do projeto ou medindo uma torre no local.
- Correção: o total de **Materiais** da lista aparece assim que existe um material, mesmo antes de você digitar o preço dele.

## 🤝 Contratos com a equipe: parceiros (autônomos) e funcionários (CLT)
- Em **📜 Contratos › + Novo contrato** há um segundo grupo, **Contratos com a equipe**: **Parceiro autônomo – mão de obra por temporada**, **Funcionário CLT – contrato de experiência**, **CLT – prazo determinado (obra / serviço transitório)** e **CLT – prazo indeterminado**. Escolha o **parceiro** (aba 🤝 Parceiros) ou o **funcionário** cadastrado para trazer nome, telefone, e-mail, endereço e Pix; **CPF, RG, CTPS** e o resto você completa no contrato (campos em amarelo, texto que acompanha os campos, salva sozinho).
- **Parceiro:** contrato civil de prestação de serviços autônomos, por **diária, metro ou etapa**, durante uma **temporada** (autonomia, sem exclusividade, sem controle de jornada, pode se fazer auxiliar/substituir, tributos por conta dele, remuneração, EPIs e NR-35/NR-10, retrabalho, sigilo, seguro de acidentes marcado à mão, rescisão com aviso). **CLT:** partes, função, prazo (experiência de 45 + 45 dias, máximo 90; prazo determinado até 2 anos; ou indeterminado), jornada (padrão 44 h/semana), salário, adicionais e benefícios, obrigações de cada parte, descontos, rescisão e foro (Justiça do Trabalho).
- **Imprimir para o cartório:** 🖨 sai com o logo e os dados da AGE, as assinaturas das partes, **2 testemunhas** e, no rodapé de cada página, um espaço para **rubricas**. Imprima em **2 vias**. Reconhecimento de firma e registro em Cartório de Títulos e Documentos são opcionais (dão mais segurança sobre a assinatura e a data); contrato de trabalho não precisa de cartório.
- **Cuidado com o vínculo:** para o parceiro continuar autônomo, na prática não controle horário, pague por diária/etapa (não salário fixo), não exija exclusividade. Se ele trabalhar todos os dias, só para a AGE e sob ordens, a Justiça do Trabalho pode reconhecer vínculo mesmo com o contrato. Para CLT: exame admissional, registro na CTPS digital e no eSocial **antes do primeiro dia**, piso da categoria e adicional de periculosidade (eletricista). São modelos de apoio: confirme com o contador ou advogado.

## 📈 Custo de obras (histórico e médias)
- Aba **📈 Custo de obras**: guarda o **custo real** de cada obra para você orçar as próximas. **+ Nova obra** e preencha: a **equipe** (função, número de pessoas e diária de cada uma; ex.: 5 pintores e 5 meio oficiais), **encargos (%)**, as **etapas** com os **dias gastos** (ex.: Torre A = 15 dias, Torre B = 20 dias; **➕ Várias etapas** cria 34 torres de uma vez, com números ou letras) e **outros custos** (material, andaime, aluguel...). Opcional: a **área (m²)** de cada etapa e o **valor cobrado**, para ver a sobra.
- O app soma e mostra o **custo total da obra**, o custo de cada etapa, a média de dias por etapa, a mão de obra **por etapa, por dia e por m²** e a **sobra** sobre o valor cobrado. Tudo **salva sozinho** e fica na lista para **abrir e editar** quando quiser (e **duplicar**, para começar uma obra parecida).
- Marque a obra como **✅ Concluída** e ela entra nas **📊 Médias das obras concluídas** (dias por torre, mão de obra por torre, por dia e por m², custo total por obra e margem média). **🔮 Estimar uma obra nova** aplica essas médias a um nº de torres (e à área) para uma primeira estimativa. As diárias digitadas são lembradas por função (as mesmas da Calculadora). Rode o `custos-obras.sql` no Supabase (tabela `obras_custos`).


## 🚛 Lava-jato de caminhões (`lavajato.js`, tabela `lavajato`)
Aba para um lava-jato de caminhões (inclusive com sócio). Rode o `lavajato.sql` no Supabase.
- **🏢 Empresas** contratantes (CNPJ, contato, fechamento) com **preço combinado por serviço**; **🚛 Caminhões** com placa, marca, modelo, tipo e empresa; **👷 Lavadores** com comissão (% do valor ou R$ fixo por caminhão, dividido entre os lavadores marcados); **🧴 Serviços** (lavagem, lubrificação, outros) com preço, custo e intervalo em dias (avisa os caminhões vencidos).
- **🧽 Lavagens:** lança por dia (empresa, caminhão, lavadores, serviços, valor, pago/a receber); caminhão novo pode ser cadastrado na hora.
- **💸 Despesas** do mês e **📊 Resultado:** faturado, recebido, a receber, comissões, produtos, despesas, lucro, parte do sócio (% em ⚙) e minha parte; por empresa, lavador e serviço. Lucro sobre o valor faturado.
- **Impressão:** 🧾 extrato do mês de cada empresa (para cobrar) e 🖨 prestação de contas ao sócio.
- **📜 Contratos:** modelos `lj_frota` (empresa contratante: frota com marca/placa, tabela de preços, fechamento mensal, responsabilidades, meio ambiente) e `lj_socio` (sociedade em conta de participação: aporte, % do lucro, prestação de contas, saída). Vêm preenchidos pelo cadastro; ficam na aba 📜 Contratos.
- Os modelos são apoio: contrato de sócio e licença ambiental pedem conferência de contador/advogado.

## ⏰ Aviso de fim de contrato
Cada contrato tem o campo **Término do contrato** (calculado sozinho a partir de *Início + prazo/vigência*, e editável). Com ele o app avisa:
- na aba 📜 Contratos: faixa **amarela** a 10 dias do fim e **vermelha** a 3 dias (ou vencido), com selo no cartão do contrato;
- no **Telegram**: o app cria dois compromissos na Agenda (10 e 3 dias antes, às 8h) e o lembrete da Agenda avisa. Mudar a data do término atualiza os dois; marcar o contrato como *Encerrado*, ou apagá-lo, tira os avisos.

## 📈 Custo de obras → Calculadora
No cartão **👷 Custo da equipe** da Calculadora aparece **📈 Pela média das suas obras** (obras *Concluídas* em Custo de obras): custo médio por m² (× metragem da lista) e por dia (× dias da obra), com o preço que dá a sobra desejada. **Usar este valor** ajusta os preços dos serviços da lista, na mesma proporção (materiais não mudam).

## ✉️ Enviar contrato por e-mail
No contrato aberto, o botão **✉️ Enviar por e-mail** abre o seu programa de e-mail já com o destinatário (e-mail do cliente/parceiro do contrato), o assunto e uma mensagem pronta. O navegador não anexa arquivos sozinho: antes, use **🖨 Imprimir / salvar PDF**, salve o arquivo e anexe. Depois o app oferece marcar o contrato como "Enviado ao cliente".

## 💬 Enviar contrato pelo WhatsApp
O botão **💬 Enviar pelo WhatsApp** abre a conversa com o telefone do cliente (campo "Telefone / WhatsApp" das Partes) e a mensagem pronta. No computador o app pergunta se abre o WhatsApp Web ou o app. O PDF você anexa na conversa (📎) depois de salvar em **🖨 Imprimir / salvar PDF**.

## 🔁 Trocar os materiais antigos pelos do orçamento novo da loja
Na Calculadora, ao tocar em **📂 Materiais da loja** com materiais já na lista, o app oferece **Trocar** (tira os materiais antigos e põe os novos; serviços e mão de obra não mudam; vem marcado) ou **Acrescentar** (mantém os antigos). A margem já vem igual à dos materiais antigos.

## 🔍 Laudo técnico na Calculadora e modelos salvos
Na Calculadora há o cartão **🔍 Laudo técnico (vistoria e solução)**: escolha um modelo (os prontos de sinalização horizontal com tinta viária ou epóxi, ou os seus), edite e ele vai junto ao tocar em **📄 Criar orçamento com esta lista**. **💾 Salvar como modelo** guarda o laudo (tabela `modelos_laudo`) para usar em outras cotações e orçamentos; **🗑** apaga um modelo seu. Os mesmos modelos aparecem na lista do orçamento.

## ✏️ Equipe editável (Calculadora e Custo de obras)
No custo da equipe, **Função** e **Funcionário** agora são campos que você pode **digitar** ou escolher na lista de sugestões. Um nome igual ao do cadastro liga ao funcionário e traz a diária; um nome de fora (ajudante avulso, terceiro) fica só escrito. Uma função nova digitada entra na lista das próximas vezes. A lista de nomes não repete o mesmo funcionário duplicado no cadastro.

## 📦 Total com materiais no cartão da equipe
O cartão **Custo da equipe** passou a mostrar, quando há materiais na lista, o bloco **📦 Com os materiais**: mão de obra cobrada, materiais (valor de venda), **total do orçamento**, custo da equipe, custo dos materiais na loja e a **sobra total** (em R$ e %). Não desconta imposto, transporte do material nem outros gastos.

## 📊 Comparar a cotação com uma obra já feita
Cadastre a obra feita (ex.: a da Deva, com epóxi) em **📈 Custo de obras**: equipe e diárias, dias, **metragem (área) de cada etapa**, outros custos (tinta e material) e o **valor cobrado**. Na Calculadora, o cartão **📊 Comparar com uma obra já feita** põe lado a lado, por m²: custo da mão de obra, material e despesas, custo total, valor cobrado e sobra (R$ e %), e estima quanto os m² da cotação custariam pelo custo/m² da obra. Em Custo de obras, o resumo também mostra outros custos, custo total e valor cobrado por m².

## 📥 Trazer uma obra finalizada de Notas e resultado
Em **📈 Custo de obras**, o botão **📥 Trazer de Notas e resultado** lista as obras e clientes que já têm lançamentos (ex.: DEVA) e copia: **notas** (valor cobrado), **materiais** (compras), **mão de obra paga** (pagamentos), **avulsos** e o imposto da empresa. A obra entra como **Concluída**; falta só informar a **metragem (m²)** de cada etapa, e os dias/equipe se quiser. Daí a comparação por m² (cartão **📊** da Calculadora) funciona sem digitar tudo de novo. Campo novo: **Mão de obra já paga (valor real)**, que se soma aos dias × diárias.

## ⚡ Comparar direto com uma obra finalizada (sem cadastrar)
No cartão **📊 Comparar com uma obra já feita** da Calculadora, a lista já traz as **obras finalizadas de Notas e resultado** (ex.: DEVA), sem precisar cadastrar em Custo de obras. O app usa notas, materiais, mão de obra paga, avulsos e imposto da empresa lançados e pede só a **metragem (m²)**: se existir uma cotação salva com o mesmo nome, ele usa a metragem dela; senão você digita uma vez e ela fica lembrada. As obras de Custo de obras continuam na lista, num grupo à parte.

## 🧾 Trazer pela nota fiscal ou pelo orçamento, com o detalhe
Em **📥 Trazer de Notas e resultado** cada obra mostra **Ver o que compõe** (cada nota fiscal, compra e pagamento) e deixa escolher o **valor cobrado** a usar: o das **notas fiscais** ou o de um **orçamento** do mesmo cliente. Se as notas diferem do orçamento, o app avisa o tamanho da diferença. Quando não há pagamento da equipe ligado à obra, avisa que a mão de obra vem como R$ 0,00 (sobra alta demais).

## 📋 Colar etapas com metragem e valor (Custo de obras)
Na obra, o botão **📋 Colar etapas (nome, m² e valor)** cria uma etapa por linha colada, lendo o nome, a **metragem (m²)**, o **valor cobrado (R$)** e os **dias** (os três últimos são opcionais). Cada etapa agora tem o campo **Cobrado (R$)**; sem o valor total da obra preenchido, o cobrado é a soma das etapas.

## 🗂 Ficha da obra
Aba nova que junta, por obra ou cliente (ex.: DEVA), o que já está lançado: **orçamentos** do app (pelo nome do cliente), **notas fiscais**, **materiais** (compras), **mão de obra** (pagamentos) e **avulsos**, de 💼 Notas e resultado. Mostra orçado, notas, custos, **sobra (R$ e %)** e os valores **por m²**. A **metragem** vem de Custo de obras, de uma cotação salva com o mesmo nome ou do que você digitar (fica lembrada e vale também na comparação da Calculadora). Avisa quando falta mão de obra ligada, quando as notas diferem dos orçamentos, quando falta metragem e quanto há a receber. Botões: **📈 Levar para Custo de obras (concluída)** e **📤 Compartilhar resumo**. O vínculo é pelo **mesmo nome de obra** nas compras (Para onde foi), nos pagamentos (Obra / cliente) e nas notas.

## 📐 Metragem da cotação (obras de linhas e símbolos)
No cartão **📊 Comparar com uma obra já feita** há o campo **Metragem desta cotação (m²)**. Serve para obras cujos serviços estão em metros e unidades (sinalização, faixas, vagas): digite a **área pintada** e a comparação por m² e o preço sugerido pela média passam a usar esse valor. Vazio = soma dos serviços em m². Fica salvo com a cotação (e vem no código de importação).

## 📋 Cronograma da obra na Agenda
Na **📅 Agenda**, o botão **📋 Cronograma da obra** cria compromissos **🔧 Serviço** a partir de linhas coladas no formato `S1 | o que será feito` (ou `Semana 1: ...`): informe a obra e a **data de início da semana 1**, e cada linha vira um compromisso na data da sua semana (de 7 em 7 dias). Várias linhas da mesma semana viram vários compromissos.

## 🏠 Contas de casa (`contas-casa.js`, tabelas `contas_casa_modelos` e `contas_casa`)
Aba para telefone, água, luz, internet e outras contas. Rode o `contas-casa.sql` no Supabase.
- **+ Lançar conta:** nome (com atalhos Telefone, Água, Luz, Internet, Gás, Aluguel, Condomínio, IPTU, Cartão, Escola, Plano de saúde), tipo, valor, vencimento e **avisar X dias antes**. Repetição: **só esta vez**, **todo mês** ou **todo ano** (conta fixa) ou **parcelada** em N meses.
- **Contas fixas:** criam sozinhas os vencimentos dos próximos 12 meses (3 anos nas anuais) e, toda vez que o painel abre, completam os que faltam, sem repetir e sem criar datas que já passaram. Dia 31 em mês curto vira o último dia do mês. Em **🔁 Contas fixas** dá para **parar** (apaga os lançamentos futuros não pagos) ou retomar. Ao editar uma conta fixa, dá para aplicar o novo valor nas próximas.
- **✔ Paguei** registra o valor pago e a data (e dá para desfazer). No alto aparecem as **atrasadas** de todos os meses, e o mês mostra total, pago, a pagar e por tipo.
- **Aviso no Telegram** (workflow **Contas de casa (Telegram)**, todo dia às 07:30, `scripts/avisos-contas.mjs`, mesmos segredos dos outros avisos): uma mensagem com **atrasadas** (repete a cada 3 dias até pagar), **vencem hoje** e **vencem em breve** (X dias antes, uma vez). Só marca como avisada depois que o Telegram aceita.

## 👤 Contas separadas por pessoa e balanço por mês
Cada conta tem **De quem é**: **Minhas**, **Elaine** ou **Casa (dos dois)**. No alto da aba há os botões **Todas / Minhas / Elaine / Casa**, que filtram a lista, os totais e as atrasadas. A tabela **Por pessoa** mostra, no mês, o **total, o já pago (valor realmente pago), o a pagar e as atrasadas** de cada pessoa e de tudo. Em **📊 Balanço por mês** aparecem os 12 meses do ano (total, já pago, a pagar, atrasadas e o total de cada pessoa) com a linha do ano e o botão **⬇ Planilha (CSV)**. O aviso no Telegram marca as contas da Elaine e da casa e mostra o total por pessoa.
Quem já rodou o `contas-casa.sql` antes roda também o `contas-casa-pessoas.sql` (acrescenta a coluna e atualiza o aviso); as contas antigas ficam como "Minhas".

## 📷 Ler conta e identificar de quem é (Contas de casa)
- **📷 Ler conta (boleto ou fatura):** escolha um ou vários arquivos (PDF ou foto). O app lê o texto e preenche sozinho o **valor**, o **vencimento** (do boleto, pela linha digitável, ou do texto da fatura), o **tipo** (Luz, Água, Telefone, Internet, Gás, Condomínio, IPTU, Escola, Saúde, Cartão — pelo nome da empresa) e **de quem é**. Você confere e toca em **✔ Lançar as contas marcadas**; cada linha pode virar **conta fixa (todo mês)**. Conta já lançada (mesmo nome, valor e vencimento) vem desmarcada. Foto depende da leitura do texto e pode errar: confira os valores.
- **⚙ Quem é de quem:** palavras que aparecem nas contas de cada pessoa (nome, parte do nome, CPF, nº da instalação). Ao ler a conta ou **digitar o nome** de uma conta, o app procura essas palavras (a que aparece primeiro no texto decide) e escolhe **Minhas / Elaine / Casa**.
- Ao digitar o nome de uma conta que já existe, o app também preenche **de quem é, tipo, valor e aviso** pela última conta com esse nome.
- As regras ficam salvas na nuvem se o `contas-casa-regras.sql` foi rodado; sem ele, ficam só no computador.

## 📁 Documentos da firma (`documentos-firma.js`, tabela `documentos_firma`)
- Guarda cartão CNPJ, contrato social/MEI, certidões, alvará, NR-10/NR-35, apólice etc. (PDF ou foto, até 5 MB cada). Os arquivos ficam no Storage (bucket `fotos`, pasta `admin/documentos-firma/`).
- **➕ Adicionar documento** aceita vários arquivos de uma vez; o app sugere a categoria pelo nome e você pode pôr a **validade** (certidões). Perto de vencer (30 dias) ou vencido aparece selo e aviso no topo.
- **📤 Enviar** (um documento ou vários marcados): **WhatsApp** e **e-mail** vão com links seguros que valem **7 dias**; **Compartilhar** (celular) anexa os arquivos de verdade e deixa escolher o app. Os últimos destinatários ficam na lista.
- Precisa rodar uma vez o `documentos-firma.sql` (ou o `supabase.sql` atualizado) no Supabase. Sem a tabela, o app avisa.

## 🚗 Prestações do carro e tipos de conta livres (Contas de casa)
- Atalhos novos ao lançar conta: **Prestação do carro**, Seguro do carro, IPVA, Licenciamento e Financiamento. Para a prestação, escolha **Parcelas** e o número de parcelas (ex.: 48): o app cria todos os vencimentos e avisa no Telegram.
- O campo **Tipo** agora aceita **qualquer nome**: escolha da lista ou escreva um novo. Os tipos que você criar aparecem no filtro.
- Painel **🧾 Prestações em andamento**: quantas parcelas faltam e quanto resta pagar de cada parcelamento.
- Qualquer conta lançada pode ser editada (✏️) ou apagada.

## 📊 Referência de diárias em MG (Calculadora › Custo da equipe)
- Tabela de consulta com ajudante, meio oficial e pintor em BH e região (pesquisa de dez/2026): diária de mercado e custo com encargos por dia (Prefeitura de BH, SINAPI jan/2026).
- A faixa de mercado do **meio oficial (R$ 190 a R$ 210)** é uma **estimativa** do app (média entre servente e pintor); não há valor publicado.
- O botão **➕ Usar** coloca a função na equipe com a diária sugerida (ajudante R$ 150, meio oficial R$ 180 — o que a AGE paga —, pintor R$ 250) e lembra o valor para as próximas obras. Depois é só ajustar ao que você paga de fato.
- Os valores são aproximados: confira com a convenção coletiva da construção civil de MG.

## ⚙ Configurações e abas personalizadas (`configuracoes.js`, tabelas `app_config`, `abas_custom`, `abas_custom_registros`)
- Última aba do menu. **🧩 Abas do menu:** desmarque as abas que não usa para escondê-las (não apaga dados; a aba volta ao marcar). A aba **Hoje** e a de **Configurações** não podem ser escondidas.
- **➕ Criar aba nova** (sem programar): escolha nome, ícone e campos (texto, número, valor em R$, data, sim/não, lista de opções). Há modelos prontos: Controle de ferramentas, Tarefas, Contatos úteis e Lista em branco.
- Cada aba personalizada vira uma aba do menu, com **➕ Novo registro**, busca, edição, exclusão, **soma** dos campos de número/valor e **📤 Exportar planilha** (CSV que abre no Excel).
- ✏️ Campos: dá para acrescentar, renomear ou tirar campos depois. Tirar um campo só esconde a coluna; o que foi digitado continua guardado.
- Precisa rodar uma vez o `configuracoes.sql` (ou o `supabase.sql` atualizado) no Supabase. Sem as tabelas, a tela avisa.

## 📝 Observações do orçamento com modelos salvos (`modelos-obs.js`)
- Na **Calculadora** há o cartão **📝 Observações do orçamento** (vão no PDF do cliente). O mesmo seletor de modelos aparece acima do campo **Observações** no editor de qualquer orçamento.
- **Modelos prontos:** serviço em área externa (clima e prazo), acesso ao local e condições gerais. Ao escolher um modelo com texto já escrito, o app pergunta se acrescenta no final ou substitui.
- **💾 Salvar como modelo** guarda o texto para usar em outros orçamentos (fica no banco, na tabela `app_config`, chave `modelos_obs`; sem a tabela, fica só no aparelho). **🗑** apaga um modelo seu; os prontos não mudam.
- O texto da Calculadora acompanha a cotação salva e vai para o campo Observações quando você cria o orçamento; no PDF aparece como **Observações**.

## ⏱ Duração da obra em dias ou meses (Calculadora › Custo da equipe)
- Dois campos ligados: **Duração em dias** e **ou em meses** (1 mês = 30 dias corridos). Digitar 3 meses vira 90 dias, e 120 dias aparece como 4 meses.
- Ao mudar a duração, as funções da equipe que estavam com a duração padrão acompanham e o custo da equipe é recalculado. Quem você editou à mão (por exemplo, um ajudante só 40 dias) não muda.
- Ao **criar o orçamento**, o campo **Prazo de execução** vem preenchido (ex.: "3 meses (90 dias corridos)"; se você digitou em dias: "120 dias corridos (cerca de 4 meses)"). Só preenche quando há funções na equipe e se o prazo ainda não estiver escrito.

## 📤 Gerar PDF para o cliente direto da Calculadora
- Botão **📤 Gerar PDF para o cliente** na lista da Calculadora: pede o nome do cliente (obrigatório), WhatsApp, e-mail, endereço da obra e forma de pagamento, e escolhe: **Enviar PDF** (lista do celular), **Baixar PDF** ou **WhatsApp do cliente**.
- O app salva o orçamento (aba Orçamentos) e gera o PDF já com os serviços, o **prazo** (da duração da obra) e as **observações** desta cotação. O editor do orçamento fica aberto para ajustes; o **📄 Criar orçamento com esta lista** continua existindo para quem quer revisar antes.

## 💲 Forma de pagamento com cálculo e modelos salvos; ⏱ prazo e prorrogações
- **Gerar PDF para o cliente** (Calculadora): a forma de pagamento agora é calculada pelo total (50/50, à vista, a combinar ou **entrada + parcelas a cada N dias**). Na condição quinzenal você escolhe a entrada (%), a cada quantos dias e a duração em meses (vem da Calculadora); o texto mostra a **entrada em % e em R$, o número de parcelas, o valor de cada uma e a porcentagem de cada parcela** (ex.: "Cada parcela corresponde a cerca de 11,7% do total"). O texto pode ser editado.
- **💾 Salvar esta condição como modelo:** guarda a entrada e o intervalo (ex.: "Acerto quinzenal 30%"); em outro orçamento, escolha o modelo e o valor é recalculado pelo total daquele orçamento. Aparece também no editor de orçamento, na lista de condições. Fica no banco (`app_config`, chave `modelos_pag`).
- O nome do cliente vem sugerido do nome da cotação ("Condomínio Orion – repintura..." → "Condomínio Orion").
- **⏱ Prazo e prorrogações** (editor do orçamento): data de início, duração (vem do Prazo de execução), **término previsto** (conta o dia de início) e histórico de prorrogações com dias, data, motivo e data/hora do registro. O **término atual** soma as prorrogações. **📝 Colocar no PDF** escreve o prazo e as prorrogações nas Observações (aparece no PDF; clicar de novo atualiza, sem duplicar). Fica no banco (`app_config`, chave `prazo_<id do orçamento>`).
- Sem SQL novo: usa a tabela `app_config` da aba Configurações.

## 🔎 Buscar o cliente da aba Clientes ao preencher orçamentos
- No **Gerar PDF para o cliente** (Calculadora) e no **editor de orçamento**, ao escrever ou escolher o nome na lista, o app traz **telefone, e-mail, endereço e CPF/CNPJ** do cliente (de obras, serviços, orçamentos e fichas da aba Clientes).
- Só preenche os campos que estiverem **vazios**: nunca troca o que você já escreveu. Clientes escondidos na aba Clientes não aparecem. O Gerar PDF ganhou o campo **CPF ou CNPJ** (opcional), que vai para o orçamento.

## 📅 Cronograma de pagamento com as datas reais (PDF)
- Na condição **Entrada + parcelas a cada N dias** (Gerar PDF e editor de orçamento) há o campo **Data da aprovação (entrada)**. A partir dela o app calcula a data de cada parcela (entrada no dia da aprovação e uma parcela a cada N dias, em dias corridos).
- O texto da forma de pagamento ganha o **Cronograma de pagamento** (Entrada / Parcela 1... com data, valor e % do total) e o **PDF desenha uma tabela** com as colunas Parcela, Vencimento, Valor e % do total. No WhatsApp e no e-mail, o cronograma vai como lista de linhas.
- A forma de pagamento do editor virou uma caixa de texto de várias linhas (até 2.000 caracteres).
- Os vencimentos são em dias corridos e **não** ajustam sábados, domingos e feriados: confira as datas antes de enviar.

## 🔗 Cotação ligada ao orçamento: atualizar mantém o mesmo número
- Quando uma cotação gera um orçamento (**📤 Gerar PDF** ou **📄 Criar orçamento**), ela fica **ligada** a ele. Da próxima vez, o Gerar PDF abre com os dados **do orçamento salvo** (cliente, WhatsApp, CPF/CNPJ, e-mail e endereço) e com a forma de pagamento que você usou (condição, entrada, intervalo, duração e data da aprovação).
- Aparece a opção **"Atualizar o orçamento nº 0020 (mantém o mesmo número)"**, já marcada. Atualizar troca os serviços, o prazo, as observações e o pagamento pelos da cotação, e **mantém** o número, a situação (rascunho, enviado...), a data de criação e a obra. Desmarque para criar um orçamento novo. O **Criar orçamento com esta lista** também pergunta.
- Se a cotação ainda não estava ligada, mas já existe orçamento **do mesmo cliente** (mesmo nome), o app encontra o mais recente e oferece atualizar. Confira o número antes de confirmar.

## 👥 Orçamento salvo alimenta a aba Clientes (sem duplicar)
- Ao **salvar** um orçamento pelo botão (Salvar, PDF, WhatsApp ou e-mail; a gravação automática enquanto você digita não conta), o cliente vai para a aba **Clientes**: **cliente novo** é cadastrado com WhatsApp, endereço, e-mail e CPF/CNPJ; **cliente que já existe** (mesmo nome, sem diferença de maiúscula, acento ou espaço) só é **completado** no que estava em branco, sem trocar o que já tinha e sem criar outro. Cliente que você tinha apagado da lista volta.
- O app avisa: "cadastrado na aba Clientes" ou "Completei os dados de ... na aba Clientes: e-mail".
- A ficha do cliente (✏️ Editar) ganhou os campos **CPF ou CNPJ** e **E-mail**. Precisa rodar uma vez o SQL das colunas `email` e `documento` da tabela `clientes_ficha` (está no `supabase.sql`); sem ele, o app grava o resto e avisa.
- Nomes escritos de forma diferente ("Cond. Orion" e "Condomínio Orion") são clientes diferentes: escolha o nome da lista ao preencher.

## 🏢 Modelo completo de orçamento de pintura de fachada de condomínio (Calculadora)
- Botão **🏢 Modelo completo: fachada de condomínio**. Pergunta o nº de blocos, perímetro, altura e a tinta (como o botão de fachadas) e monta a lista com as **etapas**: lavagem com lavadora de alta pressão, raspagem da tinta solta (% da área), tratamento de trincas, fundo selador, pequenos reparos com massa, **pintura (2 demãos)**, proteção de esquadrias e acesso em altura. Os **materiais** (tinta e selador, em latas) são calculados pela área; massa, selante, tela, fita e lona entram como verba.
- Os preços vêm da tabela de Preços quando existem (alguns são "até 3 m": confira a altura); trincas, massa, proteção e acesso ficam para você preencher. Você desmarca as etapas que não vai fazer.
- Preenche também o **laudo técnico** (modelo "Pintura de fachada de condomínio (blocos)", com [DATA] e os pontos para confirmar na visita, e NR-35) e as **observações** (escopo, medição final, etapas por bloco e reparos extras orçados à parte). O botão simples de fachadas continua como era.

## 💲 Etapas de pagamento por porcentagem (30%, 40%...)
- No **Gerar PDF**, a condição **Etapas por porcentagem** abre um editor: nome da etapa, **%** e **dias após a aprovação**, com **➕ Etapa**, ✕ e **⚖ Fechar 100% na última**. O app calcula o valor de cada etapa pelo total (a última fecha o total, no centavo), mostra a **soma** (e avisa se não for 100%) e monta o texto e a tabela de datas do PDF a partir da data da aprovação.
- **💾 Salvar como modelo** guarda as etapas (ex.: "30% / 35% / 35%") para outros orçamentos.
- Antes de gerar, o app **confere**: soma diferente de 100% e, na condição quinzenal, texto com porcentagem de entrada diferente do campo.

## 🧾 Dados para nota fiscal do cliente
- Na ficha do cliente (aba Clientes › ✏️), seção **Dados para nota fiscal**: razão social, CEP, logradouro, número, complemento, bairro, cidade/UF, e-mail e fone. Precisa rodar o SQL da coluna `nota_fiscal` da tabela `clientes_ficha` (está no `supabase.sql`).
- O **assistente de nota fiscal** do orçamento usa esses dados (razão social, CNPJ, endereço completo e município) em vez do que está digitado no orçamento. No **Gerar PDF**, o botão **👥 Usar o cadastro do cliente** troca os campos pelos do cadastro.

## ✅ Conferências do Gerar PDF (dados do cliente, telefone, prazo)
- **Cadastro x campos:** se o cadastro do cliente (aba Clientes) tem endereço, WhatsApp, CPF/CNPJ ou e-mail **diferente** do que está nos campos, aparece um aviso no topo com o botão **👥 Usar os do cadastro** (troca tudo de uma vez).
- **WhatsApp incompleto:** ao gerar, o app confere cada número (DDD + 8 ou 9 dígitos) e pergunta se continua. O campo aceita 2 números (ex.: "(31) 99356-8637 / (31) 99182-5182"; antes cortava em 30 caracteres).
- **Prazo x pagamento:** se o prazo de execução do orçamento (ex.: 120 dias) for diferente da duração do pagamento (ex.: 3 meses = 90 dias), o app avisa e oferece **usar o prazo do pagamento** no orçamento. Cancelar volta ao modal.
- **Assinaturas sozinhas na última página:** o PDF ganha um cabeçalho "Aceite do orçamento nº ... - cliente - Total ...", para a página não ficar quase em branco.

## 📄 Orçamento ainda não fechado: cronograma sem datas, escopo editável e modelos de medição e impostos
- **Data da aprovação em branco por padrão.** Sem data, o cronograma de pagamento (texto e tabela do PDF) mostra **"na aprovação"** e **"15 dias após a aprovação"**, **"30 dias após a aprovação"**... Preenchendo a data (quando o cliente aprovar), as datas reais aparecem. O app não lembra mais a data de uma vez para outra.
- **Escopo editável na Calculadora:** o cartão de laudo ganhou o campo **Escopo (apresentação da proposta)**, que vai para o orçamento e para o PDF (antes só dava para mudar no editor, e a atualização do orçamento voltava o texto antigo).
- **Novos modelos de observação:** *Medição final: valor ajustado pela quantidade medida*; *tolerância de 5% e ajuste só acima disso*; *valor fechado (a medição não altera o valor)*; *Impostos: valor com nota fiscal e impostos incluídos* e *valor sem impostos (acrescidos na nota)*. Escolha o que vale para o orçamento; nada é aplicado sozinho.

## 🔁 Trocar um texto em todos os campos da cotação (Calculadora)
- **Modelos de medição trocam o texto antigo:** ao escolher um modelo de *Medição* (ou *Valor fechado*), o app **retira** do texto a frase antiga “A medição final no local define as quantidades e o valor definitivo”, a frase de quantidades da planta e qualquer outro bloco de medição, e coloca a nova regra. Assim nunca ficam duas regras. Os outros modelos (clima, impostos, acesso) continuam sendo acrescentados.
- **Parceiro ou sócio dentro do orçamento:** no bloco **🤝 Parceiro que vai executar** há os botões **➕ Novo parceiro** (quem executa por fora, com valor de mão de obra) e **➕ Novo sócio** (já com 50%). A lista tem dois grupos: **👔 Sócios** e **🤝 Parceiros**. Ao escolher um **sócio**, o app mostra a **base** (valor do orçamento depois de retirar os impostos, editável) e a **parte dele** (% do sócio × base). O botão **💾 Lançar nos serviços do sócio** grava em **👔 Sócios › serviços fechados** (se lançar de novo o mesmo orçamento, atualiza, sem duplicar). Os repasses (Pix) a ele continuam sendo lançados na aba **👔 Sócios**.
- **Aviso “Esta caixa está vazia, mas o orçamento já tem observações”:** quando a caixa da Calculadora está vazia e o orçamento do cliente já tem observações, o PDF usa as do orçamento. O botão **📥 Trazer para cá para editar** copia esse texto para a caixa, e o que você editar ali vai no PDF.
- No cartão **📝 Observações do orçamento**: se os textos falam em **epóxi**, aparece um aviso com o botão **🔁 Trocar “tinta epóxi” por “tinta de demarcação viária”**, que troca de uma vez no **escopo, na vistoria, na solução e nas observações**.
- O botão **🔁 Trocar um texto em todos os campos...** faz o mesmo para qualquer palavra ou frase (não diferencia maiúscula de minúscula). O orçamento criado ou atualizado já sai com o texto trocado.

## 🧾 Imposto embutido: pagamento calculado sobre o total com imposto e linha opcional no PDF
- No **Gerar PDF**, a forma de pagamento (50/50, entrada + parcelas ou etapas por %) agora é calculada sobre o **total que o cliente paga**, já com o **imposto embutido** e o **desconto** do orçamento que vai ser atualizado. Antes usava o valor sem imposto, e a soma das parcelas não batia com o total do PDF.
- No bloco **Impostos** do orçamento, a opção **Mostrar no PDF quanto do total é imposto** acrescenta, logo abaixo do TOTAL, uma linha informativa: "Valor total com impostos incluídos (impostos: R$ X, cerca de Y% do total)". O total não muda. Sem a opção marcada, o cliente vê só o total, como antes.

## 🎯 Incluir ou não os impostos e editar o valor final do orçamento
- No **Gerar PDF** há o bloco **💲 Valor para o cliente**: **Impostos** (não incluir / incluir: somar o imposto ao valor dos itens / os valores já têm imposto), **Imposto (%)** e **Valor final (R$)**. Ele mostra na hora o valor calculado, o valor final com a diferença, o imposto incluído e o líquido da AGE. A forma de pagamento (50/50, entrada + parcelas, etapas por %) é calculada sobre o valor que o cliente vai pagar.
- No **editor do orçamento** há o bloco **🎯 Valor final para o cliente** (opcional) e o botão **↺ Voltar ao valor calculado**.
- **Como o valor final funciona:** o app ajusta o valor de cada item **na mesma proporção** para fechar exatamente no total digitado (a diferença de centavos do arredondamento vai para a mão de obra). O imposto, quando incluído, passa a ser a porcentagem do total final. O valor fica guardado dentro do bloco de impostos do orçamento (sem SQL novo).

## 👷 Valor de cada funcionário por dia, semana, quinzena e mês (Calculadora › Custo da equipe)
- No final do resumo da equipe, a tabela **📅 Valor de cada funcionário por período** mostra, para cada função/funcionário, o valor do **dia**, da **semana**, da **quinzena**, do **mês** e da **obra** (diária + transporte/alimentação × pessoas, sem encargos), e a soma da equipe. **Dias pagos por semana:** 7 (todos os dias corridos), 6 ou 5; a quinzena e o mês acompanham (ex.: 6 dias → quinzena de 13 dias e mês de 26). A escolha fica guardada na cotação.
- **📋 Copiar para pagar a equipe** gera o texto pronto. Só você vê; não vai para o PDF do cliente.

## 💲 Impostos e valor final direto na lista da Calculadora
- Na lista, logo acima de "Como o cliente vê o orçamento no PDF", o bloco **💲 Impostos e valor final** tem: **Impostos** (não incluir / incluir / os valores já têm imposto), **Imposto (%)** e **Valor final (R$)**, e mostra na hora o valor calculado, o valor final com a diferença, o imposto incluído e o líquido da AGE.
- O que você escolhe aqui fica guardado na cotação e vale para o **📄 Criar orçamento** e para o **📤 Gerar PDF** (que já abre com essas escolhas e calcula o pagamento sobre o valor final). "Não incluir impostos" também vale: não volta ao imposto do orçamento salvo.
- Nos campos de valor final, **"13.500"** vale 13.500 (ponto de milhar); "13.500,50" e "13500" também.

- O campo **Valor final** (na lista da Calculadora e no Gerar PDF) aparece e fica formatado com ponto de milhar e vírgula (ex.: 115.558,88), ao abrir e ao sair do campo.

## 📊 Caixa da empresa, por linha de serviço (`caixa-servicos.js`)
- Aba **📊 Caixa da empresa**: o caixa **separado por linha de serviço** (começa com ⚡ Elétrica, 🖌️ Pintura e 📦 Outros). Você cria, renomeia ou tira linhas em **⚙ Serviços** (ex.: Portão eletrônico, Câmeras, Ar-condicionado).
- **De onde vêm os números (nada é digitado de novo):** *Entrou* = notas de serviço **recebidas** (💼); *Material* e *Despesas* = compras **pagas** (🧾); *Equipe* = pagamentos (💰). *Sobrou* = entrou − material − equipe − despesas. Notas ainda **a receber** aparecem num aviso e não entram no caixa. Repasses a sócios (👔) aparecem à parte e dão o **Saldo do caixa** (só na visão da empresa).
- **Qual serviço de cada obra:** o app lê o **texto das notas**: o serviço descrito na nota de serviço (ex.: “sinalização viária com tinta” → Pintura; “quadro de distribuição e disjuntores” → Elétrica) e os itens/área das notas de compra. Vale o que pesa mais em dinheiro. Sem pista nas notas, usa o orçamento do mesmo cliente. Linhas que você cria entram pelas palavras do nome (ex.: “Portão eletrônico”). Botões na própria aba levam para lançar a nota de serviço, a nota de compra e o comprovante da equipe. Na seção **Em qual serviço cada obra entra** você troca, e vale para todo o caixa da obra. A escolha fica salva (tabela `app_config`, chaves `caixa_servicos` e `caixa_class`).
- **Período:** este mês, mês passado, este ano, tudo ou datas escolhidas.
- **Relatório de fim de obra:** escolha a **obra** no primeiro filtro. Mostra tudo que entrou e saiu daquela obra, por tipo, com gráficos. O botão **📄 PDF do relatório** baixa o PDF com resumo, tabela por serviço, gráfico de barras e a lista dos movimentos da obra.
- **Gráficos:** barras (entrou, gastou e sobrou por serviço), rosca (para onde foi o dinheiro: material, equipe, despesas) e barras mês a mês.
- Se as notas trazem DAS, o app mostra quanto de imposto da empresa há nas notas recebidas e quanto sobra **depois** dele.

## 🛟 Suporte GEDia (página separada)

Página só para você cuidar dos clientes do GEDia, fora do painel de todo dia.

- **Como abrir:** no painel, botão **🛟 Suporte GEDia ↗** (abre em outra aba), ou direto em `.../servicos/suporte.html`. Dá para guardar nos favoritos e instalar como segundo ícone no celular.
- **Login:** o mesmo do painel (só administrador).
- **1ª vez:** no Supabase, SQL Editor, cole o conteúdo de `servicos/suporte-gedia.sql` e clique em **Run**. (O mesmo bloco está no fim do `supabase.sql`.)
- **Abas:** 📊 Resumo (clientes ativos, mensalidades, recebido no mês, atrasos, chamados) · 👥 Clientes (cadastro, checklist de implantação e mensagens prontas) · 💳 Cobranças (⚙ gera as mensalidades do mês de todos os ativos; ✅ marcar pago; 📲 cobrar pelo WhatsApp) · 🛟 Chamados (o que o cliente pediu, resposta e situação).
- **Não acessa os dados dos clientes.** Cada cliente tem o próprio banco; nunca peça senha nem a chave `service_role`. O suporte é por orientação, print e WhatsApp.


## 🧮 Calculadora rápida

Botão **🧮** no topo do painel, em qualquer tela. Faz soma, subtração, multiplicação, divisão, parênteses e porcentagem, com vírgula nos decimais. Funciona por toque e pelo teclado do computador (números, `+ - * /`, Enter para o resultado, Backspace para apagar, Delete para limpar).

- **Porcentagem:** `200 + 10%` dá 220 (acrescenta 10% de 200); `200 − 10%` dá 180; `200 × 10%` dá 20.
- Depois do resultado, é só continuar a conta (`× 1,1`) sem digitar o número de novo.
- **📋 Copiar resultado** para colar em outro campo. O histórico guarda as últimas contas e, ao tocar numa delas, ela volta para a tela.

## 👕 Uniformes da equipe

Em **Equipe → Editar** de cada funcionário: camisa, calça, calçado e outras medidas (bota, jaqueta, boné...). Os números aparecem no cartão dele. O botão **👕 Uniformes** (no alto da Equipe) mostra a tabela de todos os ativos, o **total por tamanho para encomendar** (ex.: 2× M, 1× G) e quem ainda está sem número; dá para copiar a lista ou enviar pelo WhatsApp.

**1ª vez:** rode no Supabase (SQL Editor) o bloco "Equipe: números do uniforme" do fim do `supabase.sql`.

## ☰ Menu recolhido

O menu de abas fica escondido para sobrar mais tela. Toque em **☰ Menu** (a barra ao lado mostra em qual aba você está) e escolha a aba: o menu fecha sozinho. Também fecha com **Esc** ou tocando fora dele. Se houver algo pendente (relatórios novos, notas a receber...), aparece um número vermelho no botão Menu. Prefere o menu sempre à mostra, como antes? Toque em **📌 Fixar menu** (vale neste aparelho; para voltar, **📌 Recolher menu**).
