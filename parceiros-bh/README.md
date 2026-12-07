# App para parceiros do BH

Mesmo código do painel AGE (`servicos/`), configurado para **outros prestadores de serviço dos Supermercados BH**.
Cada prestador tem **o seu próprio Supabase** e o seu próprio link (modelo GEDia): dados nunca se misturam.

## O que o parceiro recebe (fase 1)
Chamados/OS do BH (importar PDF), Entrada de arquivos, Avisos do BH (pagamentos/pedidos de nota), Feriados e horários,
lojas, faturamento, fechamento, assistente de NFS-e e **📤 Contador** (mensagem ao contador pelo WhatsApp com dados bancários).
Sem nada da AGE: dados, banco, CNPJ, suporte GEDia e links ficam fora (o `gerar.mjs` exclui e configura).

## Criar um parceiro
1. Parceiro cria um projeto no Supabase (grátis) e roda no SQL Editor, na ordem, os `.sql` da pasta `servicos/` usados pelo painel (os mesmos da AGE: schema base, `reserva.sql`, `feriados.sql`…). Cria o usuário admin dele.
2. Copie `modelo.json` para `clientes/<slug>.json` e preencha: empresa, CNPJ (`identidade`, como o BH escreve o nome dele), banco, URL e chave **anon/publishable** do Supabase (nunca a service_role), abas.
3. `node parceiros-bh/gerar.mjs parceiros-bh/clientes/<slug>.json` → gera `parceiros-bh/dist/<slug>/`.
4. Publique a pasta (GitHub Pages/Netlify/Cloudflare Pages, um site por parceiro).
5. Parceiro abre o link, instala no celular, e preenche “Dados da empresa”.

Atualização: gere de novo e republique (o cache do app é por parceiro).

## Fase 2 — emissão real de NFS-e (Nuvem Fiscal)
Opcional, por parceiro. Sem ligar, vale o fluxo da fase 1 (preparar os dados e enviar ao contador / Emissor Nacional).
Ligado, o assistente de nota (orçamento › 🧾 Nota fiscal) ganha **🚀 Emitir pelo app** e **⚙️ Configuração e notas emitidas**.

**Como funciona:** o app chama a Edge Function `nfse-emitir` no Supabase **do prestador**; só ela fala com a Nuvem Fiscal.
Client ID/Secret ficam nos segredos da função. O certificado A1 e a senha da prefeitura são enviados pela tela de configuração
direto para a Nuvem Fiscal (passam pela função, não ficam no banco nem no aparelho). Cada nota fica em `nfse_emitidas`
com uma referência única: tocar duas vezes, ou a internet cair no meio, **não emite em dobro**.

**Ligar para um parceiro:**
1. O prestador cria a conta dele em nuvemfiscal.com.br e gera as credenciais de API (Client ID e Client Secret).
2. No Supabase dele, SQL Editor: rodar `parceiros-bh/funcoes/nfse.sql` (depois do `supabase.sql`).
3. Supabase › Edge Functions › nova função chamada **`nfse-emitir`**: colar o conteúdo de `parceiros-bh/funcoes/nfse-emitir.ts` e publicar.
4. Supabase › Edge Functions › Secrets:
   - `NUVEMFISCAL_CLIENT_ID`, `NUVEMFISCAL_CLIENT_SECRET`
   - `NFSE_CNPJ` = CNPJ do prestador, só números (a função só emite por este CNPJ)
   - `NUVEMFISCAL_ENV` = `sandbox` (padrão) ou `producao`
   - `NFSE_AMBIENTE` = `homologacao` (padrão, nota de teste) ou `producao` (nota de verdade; só vale com `NUVEMFISCAL_ENV=producao`)
   - `NFSE_PROVEDOR` = `padrao` (sistema da prefeitura, padrão) ou `nacional` (Sistema Nacional NFS-e) — confirmar com o contador/prefeitura
5. Em `clientes/<slug>.json`: `"nfse": { "emissao": true, "funcao": "nfse-emitir" }`. Gerar de novo e republicar.
6. No app: orçamento › 🧾 Nota fiscal › ⚙️ Configuração: (1) empresa, (2) Simples, série e **próximo número do RPS**, (3) certificado A1.
   A tela mostra o provedor do município e o tipo de acesso que ele pede (certificado, login/senha ou token).
7. **Testar em homologação** (emitir, consultar, PDF, cancelar). Só então trocar os segredos para produção.
   Notas de teste não entram no resultado; nota de produção autorizada tem o botão **Registrar no resultado**.

**Cuidados:** o próximo número do RPS só deve ser trocado se a prefeitura recusar por numeração (número repetido = nota recusada).
Código do serviço, ISS e município de incidência continuam sendo conferência do contador.

**Testes da função** (Nuvem Fiscal e banco simulados): `node --test parceiros-bh/funcoes/nfse-emitir.test.mjs` (Node 22.18+).
Ainda **não foi testada contra a Nuvem Fiscal de verdade**: o primeiro teste real é o passo 7, em homologação.
