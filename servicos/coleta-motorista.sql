-- 🚚 Coleta de material pelo motorista: o dono envia o pedido (local, nº dos chamados e lista de material) e o motorista confere no app dele
-- cada item que pegou no centro de distribuição (peguei / parte / faltou), com dia, horário e fotos do material.
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL a aba "🚚 Coletas de material" avisa que não está ligada e o app do funcionário não mostra a coleta.
create table if not exists public.coletas_material (
  id              uuid primary key default gen_random_uuid(),
  funcionario_id  uuid not null references public.funcionarios (id) on delete restrict,
  local           text not null default '',
  local_end       text,
  chamados        jsonb not null default '[]'::jsonb,   -- [{numero, loja, servico_ids}]
  requisicao      text,
  os              text,
  obs_dono        text,
  itens           jsonb not null default '[]'::jsonb,   -- [{id, descricao, qtd, un, status: pendente|ok|parcial|faltou, qtd_pegou, obs, em}]
  fotos           text[] not null default '{}',
  obs_motorista   text,
  status          text not null default 'aguardando' check (status in ('aguardando', 'em_andamento', 'concluida', 'cancelada')),
  lancado_em      timestamptz,
  criado_em       timestamptz not null default now(),
  iniciado_em     timestamptz,
  concluido_em    timestamptz
);
create index if not exists coletas_material_func_idx on public.coletas_material (funcionario_id, status);
alter table public.coletas_material enable row level security;
drop policy if exists admin_tudo on public.coletas_material;
create policy admin_tudo on public.coletas_material for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- o motorista lê as coletas dele (abertas e as concluídas nos últimos 2 dias)
create or replace function public.func_coletas(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'local', c.local, 'local_end', c.local_end, 'chamados', c.chamados, 'requisicao', c.requisicao, 'os', c.os,
      'obs_dono', c.obs_dono, 'itens', c.itens, 'fotos', to_jsonb(c.fotos), 'obs_motorista', c.obs_motorista, 'status', c.status,
      'criado_em', c.criado_em, 'iniciado_em', c.iniciado_em, 'concluido_em', c.concluido_em) order by c.criado_em)
    from public.coletas_material c
    where c.funcionario_id = f.id
      and (c.status in ('aguardando', 'em_andamento') or (c.status = 'concluida' and c.concluido_em > now() - interval '2 days'))
  ), '[]'::jsonb);
end $$;
revoke all on function public.func_coletas(text) from public;
grant execute on function public.func_coletas(text) to anon, authenticated;

-- o motorista marca cada item (o servidor carimba o horário de cada marcação), junta fotos e conclui
create or replace function public.func_coleta_salvar(p_token text, p_id uuid, p_itens jsonb, p_fotos text[], p_obs text, p_concluir boolean)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f public.funcionarios; c public.coletas_material;
  agora timestamptz := now(); novo jsonb := '[]'::jsonb; velho jsonb; it jsonb; st text; qp text;
  fotos_all text[]; x text;
begin
  f := public._func_por_token(p_token);
  select * into c from public.coletas_material where id = p_id and funcionario_id = f.id for update;
  if not found then raise exception 'Coleta não encontrada.'; end if;
  if c.status in ('concluida', 'cancelada') then raise exception 'Esta coleta já foi encerrada.'; end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then raise exception 'Itens inválidos.'; end if;
  for velho in select e from jsonb_array_elements(c.itens) e loop
    select e into it from jsonb_array_elements(p_itens) e where e->>'id' = velho->>'id' limit 1;
    if it is null then
      novo := novo || jsonb_build_array(velho);
    else
      st := it->>'status';
      if st is null or st not in ('pendente', 'ok', 'parcial', 'faltou') then st := 'pendente'; end if;
      qp := left(coalesce(it->>'qtd_pegou', ''), 20);
      if st = 'ok' and qp = '' then qp := coalesce(velho->>'qtd', ''); end if;
      if st = 'faltou' then qp := '0'; end if;
      if st = 'pendente' then qp := ''; end if;
      novo := novo || jsonb_build_array(velho || jsonb_build_object(
        'status', st, 'qtd_pegou', qp, 'obs', left(coalesce(it->>'obs', ''), 300),
        'em', case when st = 'pendente' then null
                   when velho->>'status' = st and coalesce(velho->>'qtd_pegou', '') = qp and velho->'em' is not null and velho->>'em' <> 'null' then velho->'em'
                   else to_jsonb(agora) end));
    end if;
  end loop;
  p_fotos := coalesce(p_fotos, '{}');
  fotos_all := c.fotos;
  foreach x in array p_fotos loop
    if x = any(fotos_all) then continue; end if;
    if split_part(x, '/', 1) <> p_token or not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = x) then
      raise exception 'Uma das fotos não chegou ao servidor. Tente de novo.';
    end if;
    fotos_all := fotos_all || x;
  end loop;
  if cardinality(fotos_all) > 30 then raise exception 'No máximo 30 fotos.'; end if;
  if coalesce(p_concluir, false) and exists (select 1 from jsonb_array_elements(novo) e where e->>'status' = 'pendente') then
    raise exception 'Marque cada material: peguei, peguei parte ou faltou.';
  end if;
  update public.coletas_material set
    itens = novo, fotos = fotos_all, obs_motorista = left(nullif(trim(coalesce(p_obs, '')), ''), 1000),
    status = case when coalesce(p_concluir, false) then 'concluida' else 'em_andamento' end,
    iniciado_em = coalesce(iniciado_em, agora),
    concluido_em = case when coalesce(p_concluir, false) then agora else null end
  where id = c.id;
  return jsonb_build_object('status', case when coalesce(p_concluir, false) then 'concluida' else 'em_andamento' end, 'em', agora);
end $$;
revoke all on function public.func_coleta_salvar(text, uuid, jsonb, text[], text, boolean) from public;
grant execute on function public.func_coleta_salvar(text, uuid, jsonb, text[], text, boolean) to anon, authenticated;
notify pgrst, 'reload schema';
