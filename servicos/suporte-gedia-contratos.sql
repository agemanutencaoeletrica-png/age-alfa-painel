-- GEDia · CONTRATOS DE LOCAÇÃO por cliente (aba Contratos do Suporte). Rode no Supabase da AGE. Pode rodar de novo sem perder nada.
-- Guarda o texto do contrato como foi gerado (congelado), o estado (enviado, assinado, cancelado) e as datas.

create table if not exists public.gedia_contratos (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.gedia_clientes(id) on delete cascade,
  numero      text not null check (length(trim(numero)) between 1 and 40),
  texto       text not null check (length(texto) between 1 and 60000),
  status      text not null default 'enviado' check (status in ('enviado', 'assinado', 'cancelado')),
  gerado_em   date not null default current_date,
  assinado_em date,
  obs         text check (obs is null or length(obs) <= 500),
  criado_em   timestamptz not null default now()
);
create index if not exists gedia_contratos_cli_idx on public.gedia_contratos (cliente_id, gerado_em desc);
alter table public.gedia_contratos enable row level security;
drop policy if exists admin_tudo on public.gedia_contratos;
create policy admin_tudo on public.gedia_contratos for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.gedia_contratos to authenticated;

notify pgrst, 'reload schema';
select item, case when ok then '✔ ok' else '✘ FALTA — rode de novo e veja se apareceu erro' end as situacao
from (values ('Contratos dos clientes', to_regclass('public.gedia_contratos') is not null)) as t(item, ok);
