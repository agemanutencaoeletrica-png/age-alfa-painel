-- Agenda a função "lembretes-push" para rodar A CADA MINUTO. Rodar DEPOIS de publicar a função (veja servicos/lembretes-funcoes/LEIA-ME.md).
-- ANTES DE RODAR troque os dois textos entre aspas:  SEU-PROJETO  (o código do projeto, que aparece na URL https://SEU-PROJETO.supabase.co)
--                                                     e  SUA-FRASE-SECRETA  (a MESMA frase que você pôs no segredo CRON_SECRET da função).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('lembretes-push') where exists (select 1 from cron.job where jobname = 'lembretes-push');
select cron.schedule('lembretes-push', '* * * * *', $$
  select net.http_post(
    url := 'https://SEU-PROJETO.supabase.co/functions/v1/lembretes-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'SUA-FRASE-SECRETA'),
    body := '{}'::jsonb
  );
$$);
