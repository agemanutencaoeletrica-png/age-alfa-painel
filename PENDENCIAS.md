# Pendências do dono — tudo num lugar só (atualizado em 17/12/2026)

Faça de cima para baixo. Ao terminar um bloco, diga "Já fiz o merge, pode seguir" e eu confiro e sigo.
**Legenda:** ✅ testado por mim (Chromium + dados simulados) · 🟡 testado só em parte · ❌ não testado · 📱 só vale testar no celular/banco reais (só você consegue).

## 0) ⭐ Feito nesta semana (14 a 17/12/2026) — para não esquecer
**Painel AGE**
- 📄 **Demonstrativos de pagamento** (PR #359, aberta): Pix lido vai direto para o parceiro/funcionário (CNPJ, CPF/chave ou nome), só conta própria ou de **cônjuge** (o resto fica em aberto), PDF com serviço, combinado, entrada/adiantamento, saldo e comprovantes; **🔎 auditoria** de nome, serviço combinado, pagamentos, cônjuge e PDFs (quem, quando, antes → depois; só cresce). Falta testar: foto/PDF real de comprovante, celular.
- 💰 Pix recebido **sem o ID é recusado** (PR #358, mesclada).
- 🏠 Contas de casa: acordo de dívida, comprovante dá baixa, Contas comuns, supermercado, parcelas de cartão; 📥 Ler arquivo (entrada única); NFS-e e Word; boleto ligado à nota.
- 📱 App do funcionário: agenda com rota, busca no topo, passo a passo do dia, pendências para fechar, um cartão por loja, KM/combustível/abastecimento, ocorrência do veículo, testes de campo (`&teste=1`).
- 🔧 Chamados do BH: juntar por loja, 2 atualizações por dia (Telegram), 🚨 urgente, 📦 aguardando material, 🔁 retorno com foto antes/depois, 💲 OS e valor, coordenador do BH.
- 🛡 Seguro dos veículos, 🔧 manutenção do carro, ⛽ Combustível firma, 💵 Adiantamentos de clientes, 📱 Aparelhos (bloquear celular), 🔙 Desfazer, 🧪 Testes do app.
**Anuncia Aí** (repositório `anuncia-ai`): 📈 Funil, ⭐ avaliação, 📅 definir vencimento, 8 datas novas com tema, 🗓️ Gerar a semana (PR #100 aberta), 🖼️ foto de exemplo de pintura (PR #101 aberta, depende da #100), vídeo mais leve/duração/efeitos, carrossel, lembrete por e-mail.
**Fazer / conferir esta semana**
1. Fazer o merge da #359 (painel) e, no Anuncia Aí, da #100 e depois da #101.
2. Testar de verdade: um Pix de parceiro e um de esposa em 📄 Demonstrativos; gerar o PDF e conferir o código de verificação.
3. Rodar no Supabase do Anuncia Aí o que ainda falta (ver o CLAUDE.md de lá: `empresa-contatos.sql`, `lembrete-email.sql`, etc.).
4. Confirmar as datas do Dia do Eletricista (17/10), do Pintor (18/10) e da Beleza (19/01).

## 1) Merges e SQLs — situação em 15/12/2026 (noite)
- **Mescladas:** #335 a #350 (inclui #345 histórico de visitas, #346 Aparelhos, #348 aba Testes, #338, #339, #349 Adiantamentos, #336 Desfazer/Voltar, #350 Abastecimento).
- **SQLs já rodados pelo dono (conferido por ele, 15/12):** `relatorios-hoje.sql`, `aparelhos.sql`, `manutencao-telegram.sql`, `ocorrencias-veiculo.sql`, `agenda-tipos.sql`, `abastecimento.sql`. Conferir `numero-servico.sql` (já confirmado antes). Isso só prova que entraram; **o funcionamento ainda precisa de teste real** (quadro abaixo).
- Lembretes com app fechado: ver `servicos/lembretes-funcoes/LEIA-ME.md` (chaves VAPID; enviar SÓ a pública).

## 2) Para testar na prática (a partir de 16/12, aba 🧪 Testes do app)
| Entrega | Testado por mim (simulado) | Falta (📱 celular / banco real) |
|---|---|---|
| ⛽ Abastecimento (litros, valor/litro, total, ler comprovante do posto) #350 | ✅ PDF real do Pix da DMA (lê o total R$ 100,00), envio do KM com abastecimento, painel com R$ e R$/km | 📱 saída de teste sem e com abastecimento; foto real de cupom/maquininha (OCR) |
| 💵 Adiantamentos de clientes #349 | ✅ comprovante Sicoob do Gabriel (R$ 225,00) | OCR de foto real |
| 📱 Aparelhos #346 | 🟡 tela e bloqueio simulados | **bloquear de verdade um celular de teste**; cabeçalho `x-aparelho` e CORS |
| 🧪 Aba Testes #348 | ✅ marcar/anotar/copiar | uso real a partir de 16/12 |
| 🔧 Manutenção do carro + Telegram #339 | ✅ etiqueta e alertas; script com Telegram simulado | rodar GitHub → Actions → "Alerta de manutenção do carro" → Run workflow |
| 📋 Relatórios do dia pelo servidor | 🟡 RPC simulada | conferir com funcionário real |
| 📅 Histórico de visitas, 💲 OS e valor | ✅ simulado | dados reais (OS preservada ao atualizar pelo portal) |
| 🔙 Desfazer + Voltar #336 | ✅ simulado | celular |
| Fluxo do funcionário (destino, passo a passo, pendências, cartão por loja, nome do local) | ✅ simulado | um dia inteiro de uso real |

## 3) Quadro da leva anterior (testado e falta testar)
| Entrega | PR | Testado | Falta testar |
|---|---|---|---|
| Comprovante de Pix recebido (📥 Ler arquivo e 📷 Nota de serviço) | #335/#337 (mescladas) | ✅ texto do print da Primax, nota certa escolhida | 📱 OCR da foto real |
| Desfazer + 🔙 voltar de tela | #336 | ✅ editar/apagar/lançar desfeitos, voltar de aba | 📱 celular; resolver conflito |
| Dados da empresa no celular | #338 | ✅ 390 e 1100 px sem rolagem lateral | 📱 celular real |
| Manutenção do carro + combustível + alertas | #339 | ✅ etiqueta (óleo 43.137, filtro combustível 48.137), alertas na Hoje | 📱 com KM real vindo do funcionário |
| Para onde agora? + base Rua das Canárias | #340 | ✅ lista, faixa, links Maps/Waze | 📱 rota real; aviso "Concluir agora" pós-relatório ❌ |
| Pendências para fechar | #341 | ✅ falta relatório → concluir → some | 📱 celular; alerta de chegada >4 h ❌ |
| Passo a passo do dia | #342 | ✅ 4 situações simuladas | 📱 um dia inteiro de uso real |
| Relatórios do dia pelo servidor | #343 | 🟡 RPC simulada | ❌ SQL em banco real (rodar e testar) |
| Um cartão por loja (vários chamados) | #344 | ✅ 3 chamados da mesma loja, nº repetido avisado | 📱 celular; Loja 175 real (conferir o "3º chamado") |
| 📅 Histórico de visitas por loja | #345 | ✅ 3 dias, outra loja fora | ❌ dados reais; só os 500 relatórios mais recentes |
| 💲 OS e valor aprovado | #345 | ✅ gravar, selo, editar sem duplicar | ❌ preservar ao atualizar pelo portal |
| 📱 Aparelhos + pessoas com acesso | #346 | 🟡 tela, tela de bloqueio, uso normal (Supabase simulado) | ❌ **SQL em banco real, cabeçalho `x-aparelho` e CORS**; 📱 bloquear de verdade um celular de teste |

## 4) Itens de leva anterior ainda sem teste real (📱 ou banco real)
- App do funcionário no celular: KM com combustível, saída da loja, agenda com rota, "Iniciar atendimento", busca no topo, nº 0001, Ocorrência do veículo (SQL em banco real).
- Painel: finalizados automáticos, caixa da loja 320, "Incluir mesmo assim", sugestão de funcionário em "Novo serviço", "✏️ Editar este serviço", mensagem ao coordenador, contagem de chamados.
- Leitores com OCR/PDF **reais**: contas de casa (fatura/boleto/Cemig), acordo de dívida, Cartão CNPJ/CNH, relatório de despesa do SAS, material para coleta, apólice/CRLV, comprovante de Pix de conta.
- Aviso de lembretes com app fechado (push): só a lógica e as chaves foram testadas; falta servidor + celular reais.
- Vídeos: não conferidos de ouvido (vozes do CapCut); link real da apresentação não aberto.
- Contas comuns, supermercado, parcelas de cartão, app da casa (`casa-app/`): só dados simulados.

## 5) Perguntas em aberto para você
- Pix de combustível pago pela firma: hoje não vai sozinho para 💰 Pagamentos (lançar à parte). Quer que o comprovante lido no abastecimento também lance o pagamento?
- Relatório da Primax: conferir em 📄 Relatórios se foi enviado sem marcar "Serviço concluído".

## 6) Coisas que dependem de você ou de terceiros
- **Esposa no painel:** criar o login dela (Supabase → Authentication → Users → Add user, "Auto Confirm User") e, depois do `aparelhos.sql`, adicionar o e-mail em 📱 Aparelhos → "Pessoas com acesso total". Instalar: abrir o link do painel no celular dela → "Adicionar à tela inicial".
- Parceiros BH: mandar URL do Supabase + chave anon para eu gerar o app (`parceiros-bh/gerar.mjs`).
- Vídeo da Mobelli (GEDia): pendente. NFS-e (Nuvem Fiscal) fase 2: não iniciada.
- Dados da empresa: conferir endereço; Cadastro Caixa Escolar: corrigir itens e anexar documentos.
- Anuncia Aí (projeto `anuncia-ai`): `supabase/teste-30-dias.sql`; conferir `grupo-extra-telegram.sql` + código da função; apagar a linha `===` das legendas de pintura; depois de 15/01/2027 voltar a 7 dias.
- Início de 2027: plano pago do Supabase (um projeto por parceiro/cliente); avisar quando assinar. Antes de vender: Termos e LGPD com advogado.
- **Não** colocar documentos confidenciais no repositório: anexar em 📁 Documentos da firma.
