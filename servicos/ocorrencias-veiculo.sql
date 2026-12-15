-- 🛠 Ocorrências do veículo (problema mecânico, batida, outro) relatadas pelo motorista no app, com fotos e local (GPS).
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL o botão "Problema ou batida no veículo" do app do funcionário avisa que ainda não está liberado e o painel não mostra a lista.
create table if not exists public.veiculo_ocorrencias (
  id             uuid primary key default gen_random_uuid(),
  veiculo_id     uuid not null references public.veiculos (id) on delete restrict,
  funcionario_id uuid not null references public.funcionarios (id) on delete restrict,
  tipo           text not null check (tipo in ('mecanico', 'batida', 'outro')),
  descricao      text not null,
  pode_dirigir   text not null default 'sim' check (pode_dirigir in ('sim', 'cuidado', 'nao')),
  km             integer check (km is null or km between 0 and 9999999),
  fotos          text[] not null default '{}',
  lat            double precision,
  lng            double precision,
  precisao       double precision,
  resolvido      boolean not null default false,
  resolvido_em   timestamptz,
  resolvido_obs  text,
  criado_em      timestamptz not null default now()
);
create index if not exists veic_oc_idx on public.veiculo_ocorrencias (veiculo_id, criado_em);
alter table public.veiculo_ocorrencias enable row level security;
drop policy if exists admin_tudo on public.veiculo_ocorrencias;
create policy admin_tudo on public.veiculo_ocorrencias for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- o motorista (só quem pode dirigir) registra pelo link dele; as fotos já estão na pasta dele no bucket fotos
create or replace function public.registrar_ocorrencia_veiculo(
  p_token        text,
  p_veiculo_id   uuid,
  p_tipo         text,
  p_descricao    text,
  p_pode_dirigir text default 'sim',
  p_km           integer default null,
  p_fotos        text[] default '{}',
  p_lat          double precision default null,
  p_lng          double precision default null,
  p_precisao     double precision default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f      public.funcionarios;
  v_id   uuid;
  v_quando timestamptz;
  x      text;
begin
  f := public._func_por_token(p_token);
  if not public.func_pode_dirigir(f) then
    raise exception 'Você não está autorizado a usar o veículo. Fale com o responsável.';
  end if;
  if p_tipo is null or p_tipo not in ('mecanico', 'batida', 'outro') then raise exception 'Escolha o tipo da ocorrência.'; end if;
  if p_veiculo_id is null or not exists (select 1 from public.veiculos where id = p_veiculo_id and ativo) then raise exception 'Escolha o veículo.'; end if;
  if length(trim(coalesce(p_descricao, ''))) < 5 then raise exception 'Descreva o que aconteceu.'; end if;
  if length(p_descricao) > 2000 then raise exception 'Descrição muito longa.'; end if;
  if p_pode_dirigir is null or p_pode_dirigir not in ('sim', 'cuidado', 'nao') then p_pode_dirigir := 'sim'; end if;
  if p_km is not null and (p_km < 0 or p_km > 9999999) then raise exception 'KM inválido.'; end if;
  p_fotos := coalesce(p_fotos, '{}');
  if cardinality(p_fotos) > 8 then raise exception 'No máximo 8 fotos.'; end if;
  foreach x in array p_fotos loop
    if split_part(x, '/', 1) <> p_token or not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = x) then
      raise exception 'Uma das fotos não chegou ao servidor. Tente de novo.';
    end if;
  end loop;
  if (p_lat is null) <> (p_lng is null) or coalesce(p_lat not between -90 and 90, false) or coalesce(p_lng not between -180 and 180, false) then
    raise exception 'Localização inválida.';
  end if;
  insert into public.veiculo_ocorrencias (veiculo_id, funcionario_id, tipo, descricao, pode_dirigir, km, fotos, lat, lng, precisao)
  values (p_veiculo_id, f.id, p_tipo, trim(p_descricao), p_pode_dirigir, p_km, p_fotos, p_lat, p_lng, p_precisao)
  returning id, criado_em into v_id, v_quando;
  return jsonb_build_object('id', v_id, 'criado_em', v_quando);
end $$;
revoke all on function public.registrar_ocorrencia_veiculo(text, uuid, text, text, text, integer, text[], double precision, double precision, double precision) from public;
grant execute on function public.registrar_ocorrencia_veiculo(text, uuid, text, text, text, integer, text[], double precision, double precision, double precision) to anon, authenticated;
notify pgrst, 'reload schema';
