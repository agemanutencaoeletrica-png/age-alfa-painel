-- 👷 Equipe no serviço (20/12/2026). Rode no Supabase → projeto age-servicos → SQL Editor.
-- Cada serviço pode ter, além do funcionário titular (quem está com o veículo):
--   • ajudante: só registra Chegada e Saída (sem foto do serviço, sem relatório);
--   • profissional: segundo eletricista/pintor, com o app completo (fotos e relatório próprios).
-- Sem este arquivo a aba/janela da equipe avisa para rodá-lo e tudo segue como antes.

create table if not exists public.servico_equipe (
  id             uuid primary key default gen_random_uuid(),
  servico_id     uuid not null references public.servicos(id) on delete cascade,
  funcionario_id uuid not null references public.funcionarios(id) on delete cascade,
  papel          text not null check (papel in ('ajudante', 'profissional')),
  criado_em      timestamptz not null default now(),
  unique (servico_id, funcionario_id)
);
alter table public.servico_equipe enable row level security;
drop policy if exists servico_equipe_admin on public.servico_equipe;
create policy servico_equipe_admin on public.servico_equipe for all to authenticated
  using (public.eh_admin()) with check (public.eh_admin());
create index if not exists servico_equipe_func on public.servico_equipe (funcionario_id);

-- papel de uma pessoa num serviço: 'titular' | 'profissional' | 'ajudante' | null
create or replace function public._papel_servico(p_func uuid, p_servico uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.servicos s where s.id = p_servico and s.funcionario_id = p_func) then 'titular'
    else (select e.papel from public.servico_equipe e where e.servico_id = p_servico and e.funcionario_id = p_func)
  end
$$;
revoke execute on function public._papel_servico(uuid, uuid) from public, anon, authenticated;

-- serviços em que a pessoa está na equipe (para o app dela) + a equipe dos serviços em que ela é titular
create or replace function public.func_equipe(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return jsonb_build_object(
    'comigo', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'categoria', s.categoria, 'descricao', s.descricao,
               'data_prevista', s.data_prevista, 'status', s.status, 'pede_assinatura', s.pede_assinatura, 'etapa', s.etapa,
               'cliente', o.cliente, 'telefone', o.telefone, 'endereco', o.endereco, 'observacoes', o.observacoes,
               'prefeitura', pf.nome, 'protocolo', o.protocolo, 'secretaria', o.secretaria,
               'tipo_publico', o.tipo_publico, 'referencia', o.referencia, 'fiscal', o.fiscal,
               'contrato_id', o.contrato_id, 'loja_id', o.loja_id,
               'papel', e.papel, 'titular', (select t.nome from public.funcionarios t where t.id = s.funcionario_id),
               'colegas', coalesce((select jsonb_agg(jsonb_build_object('nome', x.nome, 'papel', e2.papel))
                                    from public.servico_equipe e2 join public.funcionarios x on x.id = e2.funcionario_id
                                    where e2.servico_id = s.id and e2.funcionario_id <> f.id), '[]'::jsonb))
             order by s.data_prevista nulls last, s.criado_em)
      from public.servico_equipe e
      join public.servicos s on s.id = e.servico_id join public.obras o on o.id = s.obra_id
      left join public.prefeituras pf on pf.id = o.prefeitura_id
      where e.funcionario_id = f.id and s.status in ('aberto', 'em_andamento')
    ), '[]'::jsonb),
    'meus', coalesce((
      select jsonb_object_agg(x.servico_id, x.lista) from (
        select e.servico_id, jsonb_agg(jsonb_build_object('nome', p.nome, 'papel', e.papel)) as lista
        from public.servico_equipe e join public.funcionarios p on p.id = e.funcionario_id
        join public.servicos s on s.id = e.servico_id
        where s.funcionario_id = f.id and s.status in ('aberto', 'em_andamento')
        group by e.servico_id) x
    ), '{}'::jsonb)
  );
end $$;
grant execute on function public.func_equipe(text) to anon, authenticated;

-- registrar_ponto: aceita serviço da equipe; ajudante só chegada/saída
create or replace function public.registrar_ponto(
  p_token        text,
  p_tipo         text,
  p_foto         text,
  p_servico_id   uuid             default null,
  p_lat          double precision default null,
  p_lng          double precision default null,
  p_precisao     double precision default null,
  p_capturado_em timestamptz      default null,
  p_observacao   text             default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f        public.funcionarios;
  v_id     uuid;
  v_quando timestamptz;
begin
  f := public._func_por_token(p_token);
  if p_tipo is null or p_tipo not in ('chegada', 'servico', 'saida') then
    raise exception 'Tipo de registro inválido.';
  end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> p_token then
    raise exception 'A foto é obrigatória.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = p_foto) then
    raise exception 'A foto não chegou ao servidor. Tente de novo.';
  end if;
  if exists (select 1 from public.pontos where foto = p_foto) then
    raise exception 'Este registro já foi enviado.';
  end if;
  if p_servico_id is not null and public._papel_servico(f.id, p_servico_id) is null then
    raise exception 'Este serviço não está com você.';
  end if;
  -- ajudante da equipe: só chegada e saída (sem foto do serviço)
  if p_servico_id is not null and p_tipo = 'servico' and public._papel_servico(f.id, p_servico_id) = 'ajudante' then
    raise exception 'O ajudante registra só a chegada e a saída. A foto do serviço é do profissional.';
  end if;
  if (p_lat is null) <> (p_lng is null)
     or coalesce(p_lat not between -90 and 90, false)
     or coalesce(p_lng not between -180 and 180, false) then
    raise exception 'Localização inválida.';
  end if;

  insert into public.pontos (funcionario_id, servico_id, tipo, foto, lat, lng, precisao, capturado_em, observacao)
  values (f.id, p_servico_id, p_tipo, p_foto, p_lat, p_lng, p_precisao, p_capturado_em, left(nullif(trim(p_observacao), ''), 1000))
  returning id, criado_em into v_id, v_quando;

  if p_servico_id is not null and p_tipo in ('chegada', 'servico') then
    update public.servicos set status = 'em_andamento' where id = p_servico_id and status = 'aberto';
  end if;
  -- uma chegada vale para todos os chamados dele na mesma loja (não precisa de uma foto por chamado)
  if p_servico_id is not null and p_tipo = 'chegada' then
    update public.servicos s2 set status = 'em_andamento'
    from public.servicos s join public.obras o on o.id = s.obra_id, public.obras o2
    where s.id = p_servico_id and o.loja_id is not null and o2.id = s2.obra_id and o2.loja_id = o.loja_id
      and s2.funcionario_id = f.id and s2.status = 'aberto';
  end if;

  -- Chegada com GPS bom numa loja: melhora a localização da loja (para as rotas).
  -- Só troca se a loja não tem local, ou se o novo ponto está a menos de 3 km
  -- do atual (evita estragar com um serviço escolhido errado).
  if p_tipo = 'chegada' and p_servico_id is not null and p_lat is not null and coalesce(p_precisao, 999) <= 60 then
    update public.lojas l set lat = p_lat, lng = p_lng, geo_precisao = 'gps'
    from public.servicos s join public.obras o on o.id = s.obra_id
    where s.id = p_servico_id and l.id = o.loja_id
      and coalesce(l.geo_precisao, '') not in ('gps', 'manual')
      and (l.lat is null
           or 6371 * 2 * asin(sqrt(power(sin(radians(p_lat - l.lat) / 2), 2)
              + cos(radians(l.lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - l.lng) / 2), 2))) < 3);
  end if;

  return jsonb_build_object('id', v_id, 'criado_em', v_quando);
end $$;

-- enviar_relatorio: titular e profissional da equipe enviam relatório
create or replace function public.enviar_relatorio(
  p_token        text,
  p_servico_id   uuid,
  p_tipo_servico text,
  p_descricao    text,
  p_materiais    jsonb   default '[]'::jsonb,
  p_fotos        text[]  default '{}',
  p_concluido    boolean default false,
  p_assinatura   text    default null,
  p_assinado_por text    default null,
  p_fotos_antes  text[]  default '{}',
  p_orcamento    boolean default false
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f      public.funcionarios;
  v_id   uuid;
  v_pref boolean;
begin
  f := public._func_por_token(p_token);
  p_materiais := coalesce(p_materiais, '[]'::jsonb);
  p_fotos := coalesce(p_fotos, '{}');
  p_fotos_antes := coalesce(p_fotos_antes, '{}');
  if p_servico_id is null
     or coalesce(public._papel_servico(f.id, p_servico_id), '') not in ('titular', 'profissional') then
    raise exception 'Escolha um dos seus serviços.';
  end if;
  if coalesce(trim(p_tipo_servico), '') = '' and coalesce(trim(p_descricao), '') = '' then
    raise exception 'Descreva o serviço.';
  end if;
  if jsonb_typeof(p_materiais) <> 'array' or jsonb_array_length(p_materiais) > 200 or pg_column_size(p_materiais) > 65536 then
    raise exception 'Lista de materiais inválida.';
  end if;
  if coalesce(array_length(p_fotos, 1), 0) > 10
     or exists (select 1 from unnest(p_fotos) x where split_part(x, '/', 1) <> p_token) then
    raise exception 'Fotos inválidas.';
  end if;
  if coalesce(array_length(p_fotos_antes, 1), 0) > 10
     or exists (select 1 from unnest(p_fotos_antes) x where split_part(x, '/', 1) <> p_token) then
    raise exception 'Fotos inválidas.';
  end if;
  -- OS de prefeitura: para concluir precisa das fotos de ANTES e de DEPOIS
  select o.prefeitura_id is not null into v_pref
  from public.servicos s join public.obras o on o.id = s.obra_id where s.id = p_servico_id;
  if coalesce(p_concluido, false) and v_pref then
    if cardinality(p_fotos_antes) = 0
       and not exists (select 1 from public.relatorios r where r.servico_id = p_servico_id and cardinality(r.fotos_antes) > 0) then
      raise exception 'OS da prefeitura: falta a foto de ANTES do serviço.';
    end if;
    if cardinality(p_fotos) = 0 then
      raise exception 'OS da prefeitura: falta a foto de DEPOIS (serviço pronto).';
    end if;
  end if;
  -- fechamento só com prova: para concluir precisa da foto do serviço realizado
  if coalesce(p_concluido, false) and not coalesce(v_pref, false) and cardinality(p_fotos) = 0 then
    raise exception 'Para concluir, tire as fotos do serviço realizado.';
  end if;
  p_assinatura := nullif(trim(coalesce(p_assinatura, '')), '');
  if p_assinatura is not null then
    if split_part(p_assinatura, '/', 1) <> p_token
       or not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = p_assinatura) then
      raise exception 'A assinatura não chegou ao servidor. Tente de novo.';
    end if;
    if coalesce(trim(p_assinado_por), '') = '' then
      raise exception 'Escreva o nome de quem assinou.';
    end if;
  end if;

  insert into public.relatorios (servico_id, funcionario_id, tipo_servico, descricao, materiais, fotos, fotos_antes, concluido, orcamento,
                                 assinatura, assinado_por, assinado_em)
  values (p_servico_id, f.id, left(trim(p_tipo_servico), 200), left(trim(p_descricao), 5000),
          p_materiais, p_fotos, p_fotos_antes, coalesce(p_concluido, false), coalesce(p_orcamento, false) and not coalesce(p_concluido, false),
          p_assinatura, case when p_assinatura is not null then left(trim(p_assinado_por), 120) end,
          case when p_assinatura is not null then now() end)
  returning id into v_id;

  if coalesce(p_concluido, false) then
    update public.servicos set status = 'concluido', concluido_em = now()
    where id = p_servico_id and status <> 'cancelado';
  elsif coalesce(p_orcamento, false) then
    -- só a visita de orçamento: o serviço ainda não foi feito (sai da lista do funcionário e não conta como executado)
    update public.servicos set status = 'aguardando', concluido_em = now()
    where id = p_servico_id and status in ('aberto', 'em_andamento');
  else
    update public.servicos set status = 'em_andamento' where id = p_servico_id and status = 'aberto';
  end if;

  return jsonb_build_object('id', v_id);
end $$;

grant execute on function public.registrar_ponto(text, text, text, uuid, double precision, double precision,
                                                double precision, timestamptz, text) to anon, authenticated;
grant execute on function public.enviar_relatorio(text, uuid, text, text, jsonb, text[], boolean, text, text, text[], boolean) to anon, authenticated;
