# Planos e próximos passos (AGE)

Anotações combinadas com o dono para retomar depois. Quando ele pedir, ler este arquivo e lembrar.

## Regras permanentes do dono (valem para TODO projeto e toda mudança)
- **Nada digitado pode se perder.** Todo formulário/janela guarda rascunho no aparelho (atualizar a página, fechar sem querer ou reiniciar o app não apaga o que foi preenchido) e só limpa ao salvar, cancelar ou descartar. No painel isso já é automático em toda `A.janela` (servicos/comum.js, chaves `age_rascunhos_v1`); em formulários novos fora de `A.janela`, fazer o mesmo.
- **Memória de preenchimento:** o que já foi digitado (cidade, e-mail, telefone, endereço, cliente, empresa) vira sugestão nos campos parecidos (`age_memoria_v1`), para não pedir de novo. Preferir também preencher sozinho por CNPJ (BrasilAPI) e CEP (ViaCEP), sem apagar o que já está escrito.
- Caixas de texto crescem sozinhas; telefones ficam no formato (31) 99999-9999.
- Nunca guardar senha, chave ou token em rascunho/memória.

## Ordem combinada
1. **Criar tudo e deixar funcionando** (AGE, Anuncia Aí, AGE Conecta e o AGEstor).
2. **Captar clientes** (primeiras empresas testando, depois pagantes).
3. **Só então lançar na Play Store** (quando o dono pedir: "me lembre da Play Store").

## 📱 Play Store (guardado em 29/10/2026 — fazer só quando o dono pedir)
- Os apps já são PWA: viram app da Play Store com **TWA (Trusted Web Activity)**, sem reescrever.
  Atualizações no site aparecem no app na hora, sem mandar versão nova para a loja.
- **Conta Google Play Console:** taxa única de US$ 25 (https://play.google.com/console/signup).
  - Pessoa física: mais rápida, mas conta pessoal nova exige **teste fechado com 12+ pessoas por 14 dias**.
  - Empresa (CNPJ): precisa do número **D-U-N-S** (grátis, Dun & Bradstreet), sem o teste de 12 pessoas.
- **Domínio próprio** para cada app (o arquivo de verificação `/.well-known/assetlinks.json` precisa ficar na raiz):
  ex.: `anuncia.ageeletrica.com.br`, `app.ageeletrica.com.br`, `agestor.com.br` (CNAME no Wix → GitHub Pages, como o `pintura`).
- **Página da loja:** ícone 512, prints, descrição curta/longa e **política de privacidade** em link público.
- **Gerar o app:** PWABuilder (https://www.pwabuilder.com) → endereço do site → Package for Android → enviar o `.aab` no Play Console.
- ⚠️ **Cobrança:** assinatura de serviço digital vendida dentro do app deve usar o **faturamento do Google Play (15%)**.
  Saída comum: no app da loja a empresa entra e testa; o pagamento é feito no site (Mercado Pago).
  **Conferir a política em vigor no Brasil antes de publicar.**
- Apps da AGE (painel/funcionário) não cobram: podem ir como app normal ou **privado** só para a equipe.
- Ordem sugerida: **Anuncia Aí** primeiro (traz clientes); depois AGE e AGEstor.

## 🛠️ AGEstor (nome escolhido) — o gestor da sua empresa de serviços
- Produto para outras empresas de manutenção/elétrica/pintura, a partir do app da AGE (que continua funcionando igual).
- **Dono cria:** repositório `agestor` no GitHub (público) + dar acesso ao app Claude; projeto `agestor` no Supabase (São Paulo).
- **Base:** várias empresas no mesmo sistema (cada uma só vê os próprios dados; AGE = primeira cliente), cadastro sozinho,
  cobrança Mercado Pago (reaproveitar o Anuncia Aí), LGPD (termos, privacidade, exportar/apagar, backup).
- **Cada empresa configura sem mexer no código:** marca (logo, cores, CNPJ, frase do orçamento), áreas ligadas/desligadas,
  ramos e tabela de serviços/materiais, orçamento/PDF (garantia, laudos), campos próprios, equipe (cargos, diária, fechamento),
  nomes na tela (ex.: "Chamado" → "Ordem de serviço").
- **Primeira versão:** serviços/OS + app do funcionário, orçamentos, equipe e pagamentos, compras com leitura de nota.
  Depois: prefeitura/licitações (extra pago), prospecção, veículos, rotas. Portal Supermercados BH fica só na AGE.
- **Preço sugerido:** Básico R$ 79 (3 usuários) · Profissional R$ 149 (10) · Empresa R$ 249 (ilimitado + prefeitura); anual com 2 meses grátis.
- **Primeiros clientes:** 5 empresas beta (2 meses grátis), lista de espera do Anuncia Aí (aba ✨ Interessados), AGE Conecta.

## 🏷️ Marcas
- **AGE Conecta** — rede de empresas do Anuncia Aí ("Empresas que se indicam e crescem juntas").
- **AGEstor** — app de gestão.
- Registrar no **INPI** (classes 9, 35 e 42) no nome de quem será o dono final; conferir domínio no Registro.br.
- Se abrir **CNPJ próprio** depois: trocar a conta do Mercado Pago (chave no Supabase), termos/privacidade, transferir domínio e marca.

## 📦 GEDia — versão para clientes (decisões de 03/12/2026)
- **Nome:** **GEDia** ("gê-dê-ia"), slogan **Gestão Empresarial em Dia**. Conferir domínio (`gedia.com.br`), INPI (classe 42) e Instagram.
  ✅ **Decidido em 03/12/2026:** o **GEDia substitui o AGEstor** (um Supabase por cliente, sem multi-empresa no mesmo sistema). A seção AGEstor acima fica só como histórico.
  🛟 **Suporte GEDia:** página separada `servicos/suporte.html` (aberta a partir do painel AGE, mesmo login) com clientes, cobranças, chamados e checklist de implantação. Não acessa dados dos clientes.
- **Modelo (caminho C):** um app só, cada cliente com o **próprio Supabase** (conta dele, no e-mail dele); o app lê `?c=<cliente>` e carrega
  o banco e os módulos dele. Quem melhora o app, melhora para todos. Os dados ficam com o cliente.
- **Espelho do app AGE** (nada mudou além do que está abaixo), com o **repositório novo e PRIVADO** (a AGE continua como está).
  Repositório privado + GitHub Pages exige plano pago (GitHub Pro, ~US$ 4/mês) ou hospedagem alternativa (ex.: Cloudflare Pages, grátis,
  mas o endereço muda). Trocar também a chave do bot do Telegram (`/revoke` no BotFather e atualizar `TELEGRAM_BOT_TOKEN`).
- **Fora da versão do cliente (código nem entra):** Prefeituras, Contas de casa, Orçamentos das lojas, Ficha da obra, Prospecção,
  Custo de obras e Lava-jato. Efeitos: somem da Calculadora a comparação com obras feitas e o preço sugerido pela média; sem modelos de
  contrato do lava-jato; sem aviso de contas de casa no Telegram.
- **Opcionais, ligados/desligados pelo dono por cliente:** Notas e resultado, Supermercados BH (Lojas, Rotas, Executados, Fechamento),
  Sócios, Parceiros, Ferramentas e os demais.
- **Contratos e Propostas prontas:** na versão do cliente vêm **vazios**, com um modelo de exemplo; o cliente cria e salva os dele.
  Os da AGE ficam só no app da AGE.
- **Caixa da empresa:** ganha o botão **➕ Lançar entrada** (valor, data, obra e descrição, sem impostos/retenções), para funcionar sem a aba
  Notas e resultado.
- **Áreas de trabalho editáveis pelo cliente** (hoje o app tem Elétrica e Pintura fixas no ponto, serviços, compras e equipes; no GEDia
  viram uma lista que o cliente edita: hidráulica, ar-condicionado etc.). É a parte que mais pede teste.
- **Sem tipo de cliente fixo:** o primeiro cliente pode ser de qualquer ramo; ele edita e acrescenta funções, como a AGE faz.
- **Limpar tudo da AGE** da versão do cliente: nomes, preços, textos, modelos, logo, CNPJ, avisos.
- **Instalação de um cliente (30 a 40 min):** conta Supabase dele → projeto → **um único SQL** → login e administrador → ele envia a URL e a
  chave pública (anon) → você cadastra o cliente → tela de conferência. Nunca pedir a chave `service_role` nem a senha do banco.
- **Fases:** (1) separar por cliente `?c=`; (2) módulos ligados/desligados e identidade (nome/logo nos PDFs); (3) SQL único e tela de
  conferência; (4) guia de instalação em PDF; (5) limpeza dos dados da AGE e áreas editáveis. Começar quando o notebook novo chegar.
- **Preço para teste:** R$ 150 a R$ 300/mês por cliente + instalação R$ 300 a R$ 600. Suporte com horário definido; contrato simples de
  licença com advogado.
- **Manual do cliente (PDF "inteligente"):** sumário clicável, links diretos (Supabase, Chrome), blocos de código para copiar e
  checklist de conferência. Rascunho v0.1 em 03/12/2026; ajustar ao final da construção.

### 🪚 GEDia · 1º cliente: marcenaria (pedido de 04/12/2026)
- **Cliente:** **Mobelli Coleman's** — Rua das Canárias, 249, Palmeiras, Ibirité/MG (conferir: é o mesmo endereço cadastrado da AGE). Identidade padrão do app dele: preto e laranja, como na placa (laranja aprox. `#E2682F`, preto `#1D1A17`); pedir o logo original em arquivo.
O primeiro GEDia a ser montado é para uma **marcenaria**. Entra no que já foi decidido, como módulos do GEDia (ligados por cliente):
- **📦 Estoque (ícone/aba nova):**
  - **Lista de materiais:** nome, categoria (editável: madeira/MDF, ferragens, colas, parafusos, tintas e vernizes, acabamento...), unidade
    (chapa, m, m², un, kg, L), quantidade atual, estoque mínimo, custo unitário, fornecedor e local. Aviso de estoque baixo e valor total em estoque.
  - **Entradas e saídas:** entrada (compra: fornecedor, nota, quantidade, custo; pode vir da aba Compras) e saída (para um pedido, perda/sobra
    ou uso interno). O saldo é calculado pelas movimentações, com histórico por material.
- **🧰 Listagem de ferramentas:** já existe a aba Ferramentas (quem está com cada uma, estado, manutenção); entra na versão da marcenaria.
- **👥 Cadastro de clientes:** a aba Clientes já existe; entra.
- **🧾 Pedidos:** pedido do cliente (móvel/serviço, itens, medidas, prazo de entrega, valor, sinal), situação (orçado, aprovado, em produção,
  pronto, entregue), materiais usados (a saída do estoque fica ligada ao pedido) e custo x valor = sobra do pedido. Os recebimentos entram
  em **➕ Lançar entrada** do Caixa da empresa.
- A definir com o cliente: se "pedidos entrada e saída" quer dizer só o estoque (entrada e saída de material) ou também pedidos de compra ao fornecedor.
- **Instalação no computador do cliente (feita pelo dono):** usar a conta e o e-mail do **cliente** (nunca o do dono); anotar o cadastro no
  Suporte GEDia. Levantar as informações da ficha abaixo antes de ir.
- **Ficha de levantamento do cliente:** empresa (nome, CNPJ/CPF, endereço, telefone, e-mail Gmail, logo e cores); como trabalha (tipos de
  móvel/serviço, unidades, categorias de material); dados para carregar (materiais com quantidade e custo, fornecedores, ferramentas, clientes
  atuais, pedidos em andamento); equipe (nomes, WhatsApp, função, diária); financeiro (sinal e parcelas, formas de pagamento, nota/imposto,
  validade, garantia, textos próprios de orçamento e contrato); técnico (computador, Chrome, internet, celular, quem usa e quantos logins);
  comercial (plano, instalação, mensalidade, vencimento, contato de suporte).

## Pendências do dono (lembrar)
- Contrato junto com o orçamento: responder (1) quem compra o material, (2) dias de garantia (mín. 90), (3) foro (Ibirité/MG?).
- Renovação automática do domínio ageeletrica.com.br (Wix/BC Marketing ou Elaine; vence 08/04/2027).
- Equipe: há dois cadastros "AntonioCarlos da costa Henriques" — desativar o de teste.
