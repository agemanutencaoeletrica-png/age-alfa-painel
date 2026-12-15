-- 🧪 Relatório dos testes de campo no painel do dono: o app do funcionário (modo teste) envia o que funcionou, o que deu problema, as fotos e os erros.
-- Rodar uma vez: Supabase -> projeto age-servicos -> SQL Editor -> New query -> colar -> Run. Pode rodar de novo.
-- Sem este arquivo o app do funcionário continua com a lista de testes, mas o botão "Enviar ao painel" avisa que falta rodar o arquivo
-- (use "Compartilhar" ou "Copiar texto") e a aba 🧪 Testes do painel não mostra os relatórios de campo.
create table if not exists public.testes_campo_relatorios (
  id             uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.funcionarios (id) on delete cascade,
  dia            date not null,
  dados          jsonb not null,
  fotos          text[] not null default '{}',
  atualizado_em  timestamptz not null default now(),
  unique (funcionario_id, dia)
);
alter table public.testes_campo_relatorios enable row level security;
drop policy if exists admin_tudo on public.testes_campo_relatorios;
create policy admin_tudo on public.testes_campo_relatorios for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- o funcionário (pelo link dele) guarda/atualiza o relatório do dia; as fotos já estão na pasta dele no bucket fotos
create or replace function public.func_testes_salvar(p_token text, p_dia date, p_dados jsonb, p_fotos text[] default '{}')
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f public.funcionarios; x text;
begin
  f := public._func_por_token(p_token);
  if p_dia is null or p_dia < current_date - 3 or p_dia > current_date + 1 then raise exception 'Dia inválido.'; end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or length(p_dados::text) > 200000 then raise exception 'Relatório inválido ou grande demais.'; end if;
  p_fotos := coalesce(p_fotos, '{}');
  if cardinality(p_fotos) > 40 then raise exception 'No máximo 40 fotos.'; end if;
  foreach x in array p_fotos loop
    if split_part(x, '/', 1) <> p_token or not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = x) then
      raise exception 'Uma das fotos não chegou ao servidor. Tente de novo.';
    end if;
  end loop;
  insert into public.testes_campo_relatorios (funcionario_id, dia, dados, fotos, atualizado_em)
  values (f.id, p_dia, p_dados, p_fotos, now())
  on conflict (funcionario_id, dia) do update set dados = excluded.dados, fotos = excluded.fotos, atualizado_em = now();
  return jsonb_build_object('ok', true, 'em', now());
end $$;
revoke all on function public.func_testes_salvar(text, date, jsonb, text[]) from public;
grant execute on function public.func_testes_salvar(text, date, jsonb, text[]) to anon, authenticated;
notify pgrst, 'reload schema';
