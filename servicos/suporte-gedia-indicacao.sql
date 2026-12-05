-- GEDia · CAMPANHA DE INDICAÇÃO — banco da AGE. Rode depois do suporte-gedia-modulos.sql. Pode rodar de novo sem perder nada.
-- Cada cliente tem um link próprio. Quem chega por ele vira "lead" (aba Indicações). Quando o indicado paga a 1ª mensalidade,
-- quem indicou ganha +1 mês grátis (acumula, sem limite).

alter table public.gedia_clientes add column if not exists codigo_indicacao    text;
alter table public.gedia_clientes add column if not exists indicado_por        uuid references public.gedia_clientes(id) on delete set null;
alter table public.gedia_clientes add column if not exists indicacao_creditada boolean not null default false;   -- o mês grátis de quem indicou já foi dado
alter table public.gedia_clientes add column if not exists meses_gratis        integer not null default 0 check (meses_gratis >= 0);

create or replace function public._gedia_codigo() returns text language sql volatile as
$$ select substr(md5(random()::text || clock_timestamp()::text), 1, 6) $$;

create or replace function public._gedia_cod_padrao() returns trigger language plpgsql as $$
declare c text; n int := 0;
begin
  if new.codigo_indicacao is null then
    loop
      c := lower(public._gedia_codigo());
      exit when not exists (select 1 from public.gedia_clientes where codigo_indicacao = c) or n > 20;
      n := n + 1;
    end loop;
    new.codigo_indicacao := c;
  end if;
  return new;
end $$;
drop trigger if exists gedia_clientes_codigo on public.gedia_clientes;
create trigger gedia_clientes_codigo before insert on public.gedia_clientes for each row execute function public._gedia_cod_padrao();
update public.gedia_clientes set codigo_indicacao = lower(public._gedia_codigo()) where codigo_indicacao is null;
create unique index if not exists gedia_clientes_codigo_idx on public.gedia_clientes (codigo_indicacao);

create table if not exists public.gedia_indicacoes (
  id           uuid primary key default gen_random_uuid(),
  indicador_id uuid not null references public.gedia_clientes(id) on delete cascade,
  nome         text not null check (length(trim(nome)) between 1 and 160),
  empresa      text check (empresa is null or length(empresa) <= 160),
  whatsapp     text not null check (length(whatsapp) between 8 and 40),
  status       text not null default 'lead' check (status in ('lead', 'cliente', 'pago', 'descartado')),
  indicado_id  uuid references public.gedia_clientes(id) on delete set null,
  criado_em    timestamptz not null default now()
);
create index if not exists gedia_indicacoes_ind_idx on public.gedia_indicacoes (indicador_id, criado_em desc);
alter table public.gedia_indicacoes enable row level security;
drop policy if exists admin_tudo on public.gedia_indicacoes;
create policy admin_tudo on public.gedia_indicacoes for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.gedia_indicacoes to authenticated;

-- página pública: mostra o nome de quem indicou (só o nome)
create or replace function public.gedia_indicador(p_codigo text) returns text
language sql security definer set search_path = public as $$
  select nome from public.gedia_clientes where codigo_indicacao = lower(trim(coalesce(p_codigo, ''))) and status in ('ativo', 'implantacao') limit 1
$$;
revoke all on function public.gedia_indicador(text) from public;
grant execute on function public.gedia_indicador(text) to anon, authenticated;

-- página pública: registra o interessado. Devolve true sempre que o pedido é válido (não revela se o contato já existia)
create or replace function public.gedia_indicar(p_codigo text, p_nome text, p_empresa text, p_whatsapp text) returns boolean
language plpgsql security definer set search_path = public as $$
declare ind uuid; tel text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
begin
  if length(trim(coalesce(p_nome, ''))) < 2 or length(p_nome) > 160 or length(coalesce(p_empresa, '')) > 160 or length(tel) not between 10 and 13 then
    raise exception 'Dados inválidos';
  end if;
  select id into ind from public.gedia_clientes where codigo_indicacao = lower(trim(coalesce(p_codigo, ''))) and status in ('ativo', 'implantacao');
  if ind is null then raise exception 'Link de indicação inválido'; end if;
  if exists (select 1 from public.gedia_indicacoes where regexp_replace(whatsapp, '\D', '', 'g') = tel and status <> 'descartado') then return true; end if;
  if (select count(*) from public.gedia_indicacoes where indicador_id = ind and criado_em > now() - interval '1 day') >= 20 then raise exception 'Muitos pedidos hoje. Tente amanhã.'; end if;
  insert into public.gedia_indicacoes (indicador_id, nome, empresa, whatsapp) values (ind, trim(p_nome), nullif(trim(coalesce(p_empresa, '')), ''), tel);
  return true;
end $$;
revoke all on function public.gedia_indicar(text, text, text, text) from public;
grant execute on function public.gedia_indicar(text, text, text, text) to anon, authenticated;

-- 1ª mensalidade paga do indicado (pelo Asaas ou baixa manual) = +1 mês grátis para quem indicou, uma única vez
create or replace function public._gedia_credita_indicacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare ind uuid; ja boolean;
begin
  if new.pago_em is null or new.valor <= 0 or new.referencia ilike '%implanta%' then return new; end if;
  if tg_op = 'UPDATE' and old.pago_em is not null then return new; end if;
  select indicado_por, indicacao_creditada into ind, ja from public.gedia_clientes where id = new.cliente_id;
  if ind is null or ja or ind = new.cliente_id then return new; end if;
  update public.gedia_clientes set indicacao_creditada = true where id = new.cliente_id;
  update public.gedia_clientes set meses_gratis = meses_gratis + 1 where id = ind;
  update public.gedia_indicacoes set status = 'pago' where indicado_id = new.cliente_id;
  return new;
end $$;
drop trigger if exists gedia_cobrancas_indicacao on public.gedia_cobrancas;
create trigger gedia_cobrancas_indicacao after insert or update of pago_em on public.gedia_cobrancas for each row execute function public._gedia_credita_indicacao();

notify pgrst, 'reload schema';
select item, case when ok then '✔ ok' else '✘ FALTA — rode de novo e veja se apareceu erro' end as situacao
from (values
  ('Código de indicação nos clientes', exists (select 1 from information_schema.columns where table_name = 'gedia_clientes' and column_name = 'codigo_indicacao')),
  ('Indicações (leads)',               to_regclass('public.gedia_indicacoes') is not null),
  ('Funções da página pública',        to_regprocedure('public.gedia_indicar(text,text,text,text)') is not null and to_regprocedure('public.gedia_indicador(text)') is not null)
) as t(item, ok);
