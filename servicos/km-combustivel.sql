-- ⛽ KM + nível de combustível na saída do veículo e na saída de cada loja (vai para a aba Veículos do painel).
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL o app do funcionário avisa que o combustível não foi guardado (o KM continua sendo registrado)
-- e a "Saída da loja" com KM não funciona (o tipo novo "loja" só existe depois de rodar).
alter table public.km_registros add column if not exists combustivel text;
alter table public.km_registros drop constraint if exists km_registros_combustivel_check;
alter table public.km_registros add constraint km_registros_combustivel_check check (combustivel is null or combustivel in ('reserva', '1/4', '1/2', '3/4', 'cheio'));
alter table public.km_registros add column if not exists servico_id uuid references public.servicos (id) on delete set null;
-- tipos: inicio = saída com o carro; loja = saída de uma loja/serviço; fim = devolveu o carro
alter table public.km_registros drop constraint if exists km_registros_tipo_check;
alter table public.km_registros add constraint km_registros_tipo_check check (tipo in ('inicio', 'loja', 'fim'));

drop function if exists public.registrar_km(text, uuid, text, integer, text, double precision, double precision, double precision, timestamptz);
create or replace function public.registrar_km(
  p_token        text,
  p_veiculo_id   uuid,
  p_tipo         text,
  p_km           integer,
  p_foto         text,
  p_lat          double precision default null,
  p_lng          double precision default null,
  p_precisao     double precision default null,
  p_capturado_em timestamptz      default null,
  p_combustivel  text             default null,
  p_servico_id   uuid             default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f        public.funcionarios;
  v_id     uuid;
  v_quando timestamptz;
  v_ini    integer;
  v_inicio timestamptz := ((now() at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo';
begin
  f := public._func_por_token(p_token);
  if not public.func_pode_dirigir(f) then
    raise exception 'Você não está autorizado a usar o veículo (motorista com CNH válida). Fale com o responsável.';
  end if;
  if p_tipo is null or p_tipo not in ('inicio', 'loja', 'fim') then
    raise exception 'Escolha saída, saída da loja ou fim do uso.';
  end if;
  if p_combustivel is not null and p_combustivel not in ('reserva', '1/4', '1/2', '3/4', 'cheio') then
    raise exception 'Nível de combustível inválido.';
  end if;
  if p_veiculo_id is null or not exists (select 1 from public.veiculos where id = p_veiculo_id and ativo) then
    raise exception 'Escolha o veículo.';
  end if;
  if p_km is null or p_km < 0 or p_km > 9999999 then
    raise exception 'KM inválido.';
  end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> p_token
     or not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = p_foto) then
    raise exception 'A foto do painel não chegou ao servidor. Tente de novo.';
  end if;
  if exists (select 1 from public.km_registros where foto = p_foto) then
    raise exception 'Este registro já foi enviado.';
  end if;
  if (p_lat is null) <> (p_lng is null)
     or coalesce(p_lat not between -90 and 90, false)
     or coalesce(p_lng not between -180 and 180, false) then
    raise exception 'Localização inválida.';
  end if;
  if p_servico_id is not null and not exists (select 1 from public.servicos where id = p_servico_id and funcionario_id = f.id) then
    p_servico_id := null;   -- só guarda a loja/serviço se for dele
  end if;
  if p_tipo in ('loja', 'fim') then
    -- o KM nunca pode ser menor que o último KM de hoje (saída ou loja) deste carro
    select max(km) into v_ini from public.km_registros
    where veiculo_id = p_veiculo_id and funcionario_id = f.id and tipo in ('inicio', 'loja') and criado_em >= v_inicio;
    if v_ini is not null and p_km < v_ini then
      raise exception 'O KM (%) é menor que o último KM de hoje (%). Confira o painel.', p_km, v_ini;
    end if;
  end if;

  insert into public.km_registros (veiculo_id, funcionario_id, tipo, km, foto, lat, lng, precisao, capturado_em, combustivel, servico_id)
  values (p_veiculo_id, f.id, p_tipo, p_km, p_foto, p_lat, p_lng, p_precisao, p_capturado_em, p_combustivel, p_servico_id)
  returning id, criado_em into v_id, v_quando;
  return jsonb_build_object('id', v_id, 'criado_em', v_quando);
end $$;
grant execute on function public.registrar_km(text, uuid, text, integer, text, double precision, double precision,
                                             double precision, timestamptz, text, uuid) to anon, authenticated;
