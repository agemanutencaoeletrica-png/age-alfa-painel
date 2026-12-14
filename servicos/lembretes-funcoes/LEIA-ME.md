# Avisos dos lembretes com o app fechado

Sem isto o alarme só toca com o app aberto. Com isto o servidor manda um aviso (notificação) ao celular na hora do lembrete, mesmo com o app fechado e o celular bloqueado.
Cada projeto Supabase (a AGE, cada família) faz uma vez. Tudo pelo navegador, sem terminal.

1. **Chaves:** abra `gerar-chaves-push.html` (no próprio app: `.../servicos/gerar-chaves-push.html`) → "Gerar as chaves". Guarde a pública e a privada (a privada só vai no passo 3).
2. **Tabela:** Supabase → projeto do app → SQL Editor → New query → colar o `lembretes-push.sql` → Run.
3. **Função:** Supabase → Edge Functions → Deploy a new function → nome `lembretes-push` → colar o conteúdo de `lembretes-push.ts` → Deploy. Em **Details**, desligue **Verify JWT**. Em **Secrets** crie: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (as chaves do passo 1), `CRON_SECRET` (invente uma frase longa) e, se quiser, `VAPID_CONTATO` (`mailto:seu@email`).
4. **Chave no app:** no `config.js` do app preencha `VAPID_PUBLIC_KEY: "<chave pública>"` (o app da família: campo `vapidPublicKey` no arquivo da família antes de gerar). Publicar de novo.
5. **Agendar:** abra `lembretes-push-agendar.sql`, troque `SEU-PROJETO` e `SUA-FRASE-SECRETA` (a mesma do `CRON_SECRET`) e rode no SQL Editor.
6. **Em cada celular:** abrir o app → ⏰ Lembretes → "📲 Avisos com o app fechado" → permitir notificações. No iPhone precisa **instalar o app na tela de início** (iOS 16.4 ou mais) e abrir por esse ícone.

Como funciona: a cada minuto o servidor confere os lembretes do dia; no horário manda o aviso e repete até 3 vezes (a cada 5 min) se ninguém confirmou. Tocar no aviso abre o app, onde toca o alarme e se confirma "✔ Feito" (isso entra na auditoria). O aviso do servidor usa o som padrão do aparelho; o som escolhido pelo cliente (bipe, sino, voz…) toca quando o app abre.
Limites: depende do aparelho não bloquear notificações nem economizar bateria a ponto de barrar o app; o horário é o de Brasília (`TZ_APP` muda).
