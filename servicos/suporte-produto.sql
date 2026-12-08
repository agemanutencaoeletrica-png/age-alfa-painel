-- Suporte · PRODUTO do cliente — banco da AGE. Rode depois do suporte-gedia.sql. Pode rodar de novo sem perder nada.
-- Separa os clientes do GEDia dos prestadores que alugam o app "Parceiros SuperMec-BH" (Supermercados BH).
alter table public.gedia_clientes add column if not exists produto text not null default 'gedia';
alter table public.gedia_clientes drop constraint if exists gedia_clientes_produto_chk;
alter table public.gedia_clientes add constraint gedia_clientes_produto_chk check (produto in ('gedia', 'supermec'));
