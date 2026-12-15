-- Agenda: liberar tipos de compromisso criados por você (ex.: "Retorno").
-- Rodar no Supabase → projeto age-servicos → SQL Editor → New query → colar → Run.
-- Sem este arquivo a Agenda continua funcionando com os 6 tipos de sempre, mas não salva um tipo novo.
alter table public.agenda_eventos drop constraint if exists agenda_eventos_tipo_check;
