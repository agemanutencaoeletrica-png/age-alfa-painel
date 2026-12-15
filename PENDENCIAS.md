# Pendências do dono — tudo num lugar só (atualizado em 15/12/2026, noite)

Faça de cima para baixo. Ao terminar um bloco, diga "Já fiz o merge, pode seguir" e eu confiro e sigo.
**Legenda:** ✅ testado por mim (Chromium + dados simulados) · 🟡 testado só em parte · ❌ não testado · 📱 só vale testar no celular/banco reais (só você consegue).

## 1) Merges (PRs abertas, nesta ordem)
1. **#340** → **#341** → **#342** → **#343** → **#344** (app do funcionário; uma empilhada na outra, **nessa ordem**).
2. **#345** (histórico de visitas + OS e valor aprovado) → **#346** (aba Aparelhos; empilhada na #345).
3. **#338** (Dados da empresa no celular) e **#339** (manutenção/combustível do carro): independentes.
4. **#336** (Desfazer + botão voltar): **com conflito no `sw.js`** — me avise que eu resolvo (ficar com o maior número).

## 2) SQLs a rodar (Supabase → projeto `age-servicos` → SQL Editor → New query → colar → Run)
| Arquivo | Sem ele |
|---|---|
| `servicos/relatorios-hoje.sql` | pendências/passo a passo valem só no aparelho do funcionário |
| `servicos/aparelhos.sql` | aba 📱 Aparelhos só avisa para rodar; sem bloqueio de celular |
| `servicos/agenda-tipos.sql` | compromisso com tipo novo (ex.: "Retorno") não salva |
| `servicos/ocorrencias-veiculo.sql` | botão "Problema ou batida no veículo" não grava |
| `servicos/numero-servico.sql` (conferir se já rodou) | some o "Nº 0001" dos serviços externos |
Lembretes com app fechado: ver `servicos/lembretes-funcoes/LEIA-ME.md` (chaves VAPID; enviar SÓ a pública).

## 3) O que já está testado e o que falta (esta leva)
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
- O app lembrar o nome do local nos "Registros de hoje" do funcionário (hoje some quando o serviço conclui)? Proposto, não respondido.
- Alerta de manutenção do carro também no Telegram?
- Relatório da Primax: conferir em 📄 Relatórios se foi enviado sem marcar "Serviço concluído".

## 6) Coisas que dependem de você ou de terceiros
- **Esposa no painel:** criar o login dela (Supabase → Authentication → Users → Add user, "Auto Confirm User") e, depois do `aparelhos.sql`, adicionar o e-mail em 📱 Aparelhos → "Pessoas com acesso total". Instalar: abrir o link do painel no celular dela → "Adicionar à tela inicial".
- Parceiros BH: mandar URL do Supabase + chave anon para eu gerar o app (`parceiros-bh/gerar.mjs`).
- Vídeo da Mobelli (GEDia): pendente. NFS-e (Nuvem Fiscal) fase 2: não iniciada.
- Dados da empresa: conferir endereço; Cadastro Caixa Escolar: corrigir itens e anexar documentos.
- Anuncia Aí (projeto `anuncia-ai`): `supabase/teste-30-dias.sql`; conferir `grupo-extra-telegram.sql` + código da função; apagar a linha `===` das legendas de pintura; depois de 15/01/2027 voltar a 7 dias.
- Início de 2027: plano pago do Supabase (um projeto por parceiro/cliente); avisar quando assinar. Antes de vender: Termos e LGPD com advogado.
- **Não** colocar documentos confidenciais no repositório: anexar em 📁 Documentos da firma.
