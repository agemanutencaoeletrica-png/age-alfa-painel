-- 📅 Feriados e horários das lojas (planilha que o cliente manda): uma linha por loja e por feriado.
-- Rode uma vez no SQL Editor do Supabase da AGE. Pode repetir sem problema.
create table if not exists public.feriados_horarios (
  id        uuid primary key default gen_random_uuid(),
  data      date not null,
  feriado   text,
  codigo    integer,                 -- nº da loja na planilha (vazio para CD, escritório...)
  local     text,
  cidade    text,
  fecha     time,                    -- horário de fechamento (vazio quando a loja fica fechada)
  fechada   boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists feriados_horarios_data_idx on public.feriados_horarios (data, codigo);
alter table public.feriados_horarios enable row level security;
drop policy if exists admin_tudo on public.feriados_horarios;
create policy admin_tudo on public.feriados_horarios for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.feriados_horarios to authenticated;

-- a equipe (link pessoal, sem login) recebe os feriados dos próximos 30 dias, já ligados à loja cadastrada
create or replace function public.func_feriados(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  f public.funcionarios;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  f := public._func_por_token(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'data', h.data, 'feriado', h.feriado, 'codigo', h.codigo, 'local', h.local, 'cidade', h.cidade,
             'fecha', h.fecha, 'fechada', h.fechada,
             'loja_id', (select l.id from public.lojas l
                         where l.tipo = 'loja' and l.ativo and h.codigo is not null
                           and length(regexp_replace(coalesce(l.codigo, ''), '\D', '', 'g')) between 1 and 6
                           and regexp_replace(l.codigo, '\D', '', 'g')::int = h.codigo
                         order by l.criado_em limit 1))
           order by h.data, h.codigo)
    from public.feriados_horarios h
    where h.data between v_hoje and v_hoje + 30
  ), '[]'::jsonb);
end $$;
revoke all on function public.func_feriados(text) from public;
grant execute on function public.func_feriados(text) to anon, authenticated;
notify pgrst, 'reload schema';
