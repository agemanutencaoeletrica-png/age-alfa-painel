# Pendências do dono — tudo num lugar só (atualizado em 14/12/2026)

Faça de cima para baixo. Ao terminar um bloco, diga "Já fiz o merge, pode seguir" (ou o que fez) e eu confiro e sigo.

## 1) Merges das PRs (GitHub → Pull requests → abrir → Merge pull request)
Na ordem: **#314** (contagem de chamados), **#315** (ponto, saída da loja, KM e combustível, nº do funcionário, iniciar atendimento, busca no topo, orçamentos por coordenador), **#316** (app da casa: lista de compras, receitas, lembretes, orçamento, manutenção, metas, documentos, kit `casa-app/`).
Se der conflito em `servicos/sw.js`: eu resolvo ficando com o maior número.

## 2) SQLs (você roda; eu não acesso o banco)
Como rodar qualquer um: **Supabase → projeto `age-servicos` → SQL Editor → New query → colar o conteúdo do arquivo → Run.**

| Arquivo (pasta `servicos/`) | Sem ele… | Obrigatório? |
|---|---|---|
| `km-combustivel.sql` | o combustível e a "Saída da loja" com KM não são guardados | sim (depois da #315) |
| `numero-funcionario.sql` | some só o "Nº" do funcionário no app dele e na Equipe | sim (depois da #315) |
| `agenda-iniciar.sql` | o compromisso iniciado pelo app não vira "feito" na Agenda do painel | opcional |
| `numero-servico.sql` | os serviços externos ficam sem o "Nº 0001" | conferir se já rodou |

Anuncia Aí (projeto Supabase **`anuncia-ai`**, repositório `anuncia-ai`): `supabase/teste-30-dias.sql` (30 dias grátis na campanha); conferir `supabase/grupo-extra-telegram.sql` + colar de novo o código da função `smart-action`. Depois de **15/01/2027**: voltar a 7 dias (comando comentado no mesmo SQL) e trocar os textos "30 dias".

O app da casa (#316) **não precisa de SQL novo** no seu projeto. No projeto de cada família rodam-se `supabase.sql` e `contas-comuns.sql` (ver `casa-app/README.md`).

## 3) Perguntas para você responder (eu assumi o que está escrito)
- Nº do funcionário: assumi **sequência automática** (1, 2, 3…). Quer outro número (matrícula) editável?
- Nº de serviço externo: assumi que o primeiro é **0001**.
- Contas comuns da casa: assumi divisão **50/50** (botão "Divisão padrão" muda).
- Lembretes do app da casa: o alarme só toca **com o app aberto**. Para tocar com o celular bloqueado é preciso notificação push por servidor (não feito; me diga se quer).
- Receitas: o app troca sozinho a "receita do dia" e o cardápio da semana dentro do catálogo (39 receitas) e aceita as da família. Receitas novas vindas da internet/IA não foram feitas (teriam custo e chave).

## 4) Coisas que dependem de você ou de terceiros
- **Testar no celular real** (nada foi testado em aparelho real): app do funcionário, KM/combustível, agenda com rota, lista de compras, lembretes com som.
- Parceiros BH: me mande **URL do Supabase + chave anon** do parceiro para eu gerar o app dele (`parceiros-bh/gerar.mjs`).
- Vídeo da Mobelli (GEDia): pendente.
- Primeiro teste do app da casa: sugiro com a Elaine e 5–10 famílias (um projeto Supabase por família). Antes de vender: Termos e LGPD revisados por advogado.
- Início de 2027: plano pago do Supabase (um projeto por parceiro/cliente). Quando assinar, me avise e eu preparo o roteiro.
- Dados da empresa: conferir endereço; Cadastro Caixa Escolar: corrigir itens e anexar documentos.
- Anuncia Aí: apagar a linha `===` das legendas de pintura; robô do Telegram dentro do grupo.
- **Não** coloque documentos confidenciais (ex.: PDF de valor da empresa) no repositório: anexe em 📁 Documentos da firma.
