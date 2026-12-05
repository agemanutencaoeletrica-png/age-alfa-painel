-- GEDia · MÓDULOS POR CLIENTE — banco da AGE. Rode depois do suporte-gedia-controle.sql. Pode rodar de novo sem perder nada.
-- Só o dono da AGE escolhe os módulos de cada cliente (na ficha do cliente). O app do cliente recebe a lista pela função gedia_status.

alter table public.gedia_clientes add column if not exists plano_id text check (plano_id is null or plano_id in ('basico', 'medio', 'completo'));
alter table public.gedia_clientes add column if not exists modulos_lista text[];   -- módulos escolhidos (null = vale o plano do arquivo clientes/<slug>.json)

-- a função de status que já existia passa a se chamar _gedia_status_base; a nova junta a ela o plano e os módulos
do $$
begin
  if to_regprocedure('public._gedia_status_base(text)') is null then
    alter function public.gedia_status(text) rename to _gedia_status_base;
  end if;
end $$;
revoke all on function public._gedia_status_base(text) from public, anon, authenticated;

create or replace function public.gedia_status(p_slug text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; c public.gedia_clientes%rowtype;
begin
  r := public._gedia_status_base(p_slug);
  select * into c from public.gedia_clientes where lower(slug) = lower(coalesce(p_slug, '')) limit 1;
  if found and c.modulos_lista is not null then
    r := r || jsonb_build_object('plano', c.plano_id, 'modulos', to_jsonb(c.modulos_lista));
  end if;
  return r;
end $$;
revoke all on function public.gedia_status(text) from public;
grant execute on function public.gedia_status(text) to anon, authenticated;

notify pgrst, 'reload schema';
select '✔ ok' as situacao where to_regprocedure('public._gedia_status_base(text)') is not null and to_regprocedure('public.gedia_status(text)') is not null;
