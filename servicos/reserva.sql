-- 🏦 Reserva de fim de ano: depósitos que o dono guardou no banco (o app calcula quanto deveria guardar a partir das notas e recebimentos).
-- Rode uma vez no SQL Editor do Supabase. Pode repetir sem problema.
create table if not exists public.reserva_depositos (
  id        uuid primary key default gen_random_uuid(),
  data      date not null,
  valor     numeric(12,2) not null check (valor > 0),
  obs       text,
  criado_em timestamptz not null default now()
);
create index if not exists reserva_depositos_data_idx on public.reserva_depositos (data);
alter table public.reserva_depositos enable row level security;
drop policy if exists admin_tudo on public.reserva_depositos;
create policy admin_tudo on public.reserva_depositos for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.reserva_depositos to authenticated;
notify pgrst, 'reload schema';
