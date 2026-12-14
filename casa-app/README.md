# App doméstico (kit de teste)

Mesmo código do painel AGE (`servicos/`), mas só com as abas da casa e **um Supabase por família** (como o kit dos parceiros do BH).
Nada da firma entra: sem serviços, ponto, financeiro ou suporte.

## O que a família recebe
🏠 Contas de casa (contas de cada pessoa, 🏡 contas comuns com divisão, fatura de cartão, supermercado, leitura de boleto/fatura/comprovante),
🛒 Lista de compras (lista grande por seção, marca o que falta, modo mercado, imprimir/copiar/compartilhar), 🍽 Receitas (do dia, cardápio da semana, especial de fim de semana, ingredientes direto na lista), ⏰ Lembretes (remédio, escola etc., com som escolhido e auditoria; só toca com o app aberto),
💵 Orçamento do mês por categoria, 📅 Agenda, 🔧 Manutenção da casa, 🎯 Metas, 📁 Documentos da casa (validade), 🗑 Lixeira.

## Criar uma família
1. A família cria um projeto no Supabase (grátis) e roda no SQL Editor, nesta ordem: `supabase.sql` e `contas-comuns.sql` (vêm na pasta gerada). Cria o usuário admin (e o segundo usuário, adicionado também como admin).
2. Copie `modelo.json` para `clientes/<slug>.json` e preencha: nome, as duas pessoas, URL e chave **anon/publishable** (nunca a service_role).
3. `node casa-app/gerar.mjs casa-app/clientes/<slug>.json` → `casa-app/dist/<slug>/`.
4. Publique a pasta (um site por família) e abra o link no celular → instalar na tela inicial.

## Limites desta versão (teste)
- Um projeto Supabase por família: serve para poucas famílias. Para vender em escala é preciso a base multi-família (um banco, famílias separadas por regras).
- Avisos de vencimento no Telegram não estão ligados (a rotina é da AGE).
- Os nomes "Antônio/Elaine" e "Minhas" são trocados pelos nomes da família na geração.
- Termos de uso e LGPD precisam de revisão de advogado antes de qualquer venda.
