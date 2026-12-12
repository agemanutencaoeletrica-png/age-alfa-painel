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

## Vários parceiros de uma vez
Em vez de um arquivo por parceiro, use uma lista só:
1. Copie `parceiros.exemplo.json` para `parceiros.json` (este arquivo não vai para o GitHub) e preencha um item por prestador.
2. Rode `node parceiros-bh/gerar-todos.mjs`.
3. Quem já mandou a URL e a chave pública do Supabase é gerado em `parceiros-bh/dist/<slug>/`. Quem ainda não mandou aparece em "Faltam dados": preencha e rode de novo (os já gerados são refeitos sem problema).

## Acompanhar os parceiros no app
No **Suporte** (botão 🛟 do painel da AGE), a aba **🏪 Parceiros BH** reúne só os prestadores do BH: lista de **interessados** com data de retorno, mensagem de apresentação (instalação R$ 300,00 + R$ 180,00 por mês) e os parceiros já fechados. A aba Clientes mostra por padrão só os do GEDia.

Atualização: gere de novo e republique (o cache do app é por parceiro).

## Fase 2 — emissão real de NFS-e (não iniciada)
Precisa de: provedor de emissão (ex.: Nuvem Fiscal), certificado digital A1 de cada prestador, credenciais por parceiro
guardadas no servidor (Edge Function do Supabase dele, nunca no app) e liberação de rede para o provedor.
Até lá vale o fluxo da fase 1: preparar os dados e enviar ao contador.
