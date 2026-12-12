-- Observações da CNH (ex.: EAR). Rodar uma vez no SQL Editor do Supabase; pode rodar de novo.
alter table public.funcionarios add column if not exists cnh_obs text;
notify pgrst, 'reload schema';
