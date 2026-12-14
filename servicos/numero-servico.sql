-- 🔢 Número de identificação dos serviços FORA do BH (sem nº de chamado e sem loja): 1, 2, 3... (aparece como Nº 0001).
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL o app do funcionário continua funcionando, só não mostra o número (a busca por loja/chamado não depende dele).
create sequence if not exists public.servicos_numero_seq start 1;
alter table public.servicos add column if not exists numero_ident bigint;
create unique index if not exists servicos_numero_ident_uq on public.servicos (numero_ident) where numero_ident is not null;

-- serviço novo sem chamado e sem loja recebe o próximo número
create or replace function public._servico_numero() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.numero_ident is null and exists (
       select 1 from public.obras o where o.id = new.obra_id and o.chamado is null and o.loja_id is null) then
    new.numero_ident := nextval('public.servicos_numero_seq');
  end if;
  return new;
end $$;
drop trigger if exists servico_numero on public.servicos;
create trigger servico_numero before insert on public.servicos for each row execute function public._servico_numero();

-- serviços que já existem (do mais antigo ao mais novo), sem repetir número
do $$
declare r record;
begin
  for r in select s.id from public.servicos s join public.obras o on o.id = s.obra_id
           where s.numero_ident is null and o.chamado is null and o.loja_id is null order by s.criado_em, s.id loop
    update public.servicos set numero_ident = nextval('public.servicos_numero_seq') where id = r.id;
  end loop;
end $$;

-- o app do funcionário lê os números dos serviços dele
create or replace function public.func_numeros(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return coalesce((
    select jsonb_object_agg(s.id::text, s.numero_ident)
    from public.servicos s
    where s.funcionario_id = f.id and s.numero_ident is not null and s.status in ('aberto', 'em_andamento')
  ), '{}'::jsonb);
end $$;
revoke all on function public.func_numeros(text) from public;
grant execute on function public.func_numeros(text) to anon, authenticated;
