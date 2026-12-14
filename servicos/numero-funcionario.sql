-- 🔢 Número de cada funcionário (Nº 01, 02, 03...), mostrado no app dele e na aba Equipe do painel.
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL o app do funcionário e o painel continuam funcionando, só não mostram o número.
create sequence if not exists public.funcionarios_numero_seq start 1;
alter table public.funcionarios add column if not exists numero integer;
create unique index if not exists funcionarios_numero_uq on public.funcionarios (numero) where numero is not null;

-- funcionário novo recebe o próximo número
create or replace function public._func_numero() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.numero is null then new.numero := nextval('public.funcionarios_numero_seq'); end if;
  return new;
end $$;
drop trigger if exists func_numero on public.funcionarios;
create trigger func_numero before insert on public.funcionarios for each row execute function public._func_numero();

-- quem já existe (do mais antigo ao mais novo)
do $$
declare r record;
begin
  for r in select id from public.funcionarios where numero is null order by criado_em, id loop
    update public.funcionarios set numero = nextval('public.funcionarios_numero_seq') where id = r.id;
  end loop;
end $$;

-- o app do funcionário lê o número dele
create or replace function public.func_numero(p_token text) returns integer
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return f.numero;
end $$;
revoke all on function public.func_numero(text) from public;
grant execute on function public.func_numero(text) to anon, authenticated;
