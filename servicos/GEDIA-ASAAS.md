# GEDia — cobrança automática com Asaas

Fluxo: o dono cadastra o cliente (com CNPJ/CPF, mensalidade e fim do teste) → botão **💳 Ativar cobrança automática** → o Asaas gera a mensalidade todo mês (cliente escolhe Pix, cartão ou boleto no link) → quando paga, o Asaas avisa e o app do cliente destrava sozinho. 10 dias de teste grátis; atraso de mais de 5 dias trava o app.

## Passo a passo (uma vez)
1. **Conta Asaas** (em nome da AGE): primeiro no **Sandbox** (testes, sem dinheiro real): https://sandbox.asaas.com — depois a conta de produção.
2. **Chave de API**: Asaas › Integrações › Chaves de API › gerar. Produção começa com `$aact_prod_`, sandbox com `$aact_hmlg_`. Nunca mande a chave para ninguém.
3. **Supabase da AGE › Edge Functions › Secrets**, criar:
   - `ASAAS_API_KEY` = a chave
   - `ASAAS_ENV` = `sandbox` (testes) ou `producao`
   - `ASAAS_WEBHOOK_TOKEN` = uma senha longa inventada por você (32+ caracteres)
4. **Edge Functions › Deploy a new function › Via Editor**:
   - nome `gedia-cobrar`, colar `gedia-funcoes/gedia-cobrar.ts`, Deploy (deixe "Verify JWT" ligado).
   - nome `gedia-asaas-webhook`, colar `gedia-funcoes/gedia-asaas-webhook.ts`, **desligar "Verify JWT"**, Deploy.
5. **Webhook no Asaas** (Integrações › Webhooks › novo): URL = `https://SEU-PROJETO.supabase.co/functions/v1/gedia-asaas-webhook`, **Token de autenticação** = o mesmo `ASAAS_WEBHOOK_TOKEN`, versão de API v3, eventos de **Cobranças** marcados, fila ativa.
6. Rodar no SQL Editor: `suporte-gedia-controle.sql` e `suporte-gedia-asaas.sql` (ou o `supabase.sql` atualizado).
7. Testar no Sandbox: cadastrar um cliente de teste → Ativar cobrança → abrir o link → pagar pelo simulador do Sandbox → conferir "Pago" na aba Cobranças.
8. Ir para produção: trocar `ASAAS_API_KEY` e `ASAAS_ENV`, criar o webhook também na conta de produção e ativar os clientes reais.

## Regras
- 1ª cobrança vence no **fim do teste grátis**; as próximas, todo mês no mesmo dia (o app grava esse dia em "Vence todo dia").
- Nada é cobrado pelo app: quem cobra é o Asaas; o app só cria a assinatura e recebe o aviso de pagamento.
- Mudou o valor? Altere também no Asaas (a assinatura vive lá). Cancelou? Na ficha, mude a Situação para Cancelado e salve: o app trava e a assinatura é encerrada no Asaas sozinha (cobranças em aberto removidas; as pagas ficam). É preciso republicar a função de cobrança (dynamic-endpoint) com o código novo.

## 🎁 Campanha de indicação
- Cada cliente tem um link próprio (ficha do cliente > 🎁 Indicação > Copiar link). Quem abre o link preenche nome, empresa e WhatsApp e vira um contato na aba **🎁 Indicações**.
- Você toca em **Chamar** (WhatsApp) e, se fechar, em **Criar ficha do cliente**: a ficha já nasce marcada com quem indicou.
- Quando o indicado paga a **1ª mensalidade** (a implantação não conta), quem indicou ganha **+1 mês grátis**, sem limite (acumula). Acontece sozinho, tanto por pagamento no Asaas quanto por baixa manual.
- Para usar o mês grátis: ficha de quem indicou > **Usar 1 mês grátis**. A função remove a próxima cobrança em aberto no Asaas e avança a assinatura 1 mês. Republique a função `dynamic-endpoint` com o código novo e **teste no Sandbox antes de usar em produção**.
- SQL: `suporte-gedia-indicacao.sql` (banco da AGE). Página pública: `indicar.html`.

### 🎁 Mês grátis automático

Quando o indicado paga a 1ª mensalidade, o webhook (`clever-processor`) dá o crédito a quem indicou (gatilho do banco) e chama a função de cobrança (`dynamic-endpoint`) com o cabeçalho interno `x-gedia-interno` (= `ASAAS_WEBHOOK_TOKEN`), que remove a próxima cobrança em aberto e avança a assinatura 1 mês. Se não houver cobrança em aberto no momento, o crédito fica no saldo e é aplicado quando nascer a próxima cobrança. O botão manual continua como reserva. Se o nome da função de cobrança for diferente de `dynamic-endpoint`, cadastre o segredo `GEDIA_FN_COBRAR` no Supabase. **Publique de novo as duas funções** (`gedia-cobrar.ts` e `gedia-asaas-webhook.ts`).
