-- 📍 KM e foto do painel na CHEGADA à loja (novo tipo 'chegada' em km_registros).
-- Rodar uma vez: Supabase -> projeto age-servicos -> SQL Editor -> New query -> colar -> Run. Pode rodar de novo.
-- Precisa já ter rodado o luzes-painel.sql (e antes dele abastecimento.sql e km-combustivel.sql).
-- Sem este arquivo: o app do funcionário registra a chegada normalmente, mas o KM da chegada dá erro avisando que falta rodar este SQL.
alter table public.km_registros drop constraint if exists km_registros_tipo_check;
alter table public.km_registros add constraint km_registros_tipo_check check (tipo in ('inicio', 'chegada', 'loja', 'fim'));

drop function if exists public.registrar_km(text, uuid, text, integer, text, double precision, double precision, double precision, timestamptz, text, uuid, numeric, numeric, text[]);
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
  p_servico_id   uuid             default null,
  p_abast_litros       numeric    default null,
  p_abast_preco_litro  numeric    default null,
  p_luzes        text[]           default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f        public.funcionarios;
  v_id     uuid;
  v_quando timestamptz;
  v_ini    integer;
  v_total  numeric(10, 2);
  v_inicio timestamptz := ((now() at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo';
begin
  f := public._func_por_token(p_token);
  if not public.func_pode_dirigir(f) then
    raise exception 'Você não está autorizado a usar o veículo (motorista com CNH válida). Fale com o responsável.';
  end if;
  if p_tipo is null or p_tipo not in ('inicio', 'chegada', 'loja', 'fim') then
    raise exception 'Escolha saída, chegada na loja, saída da loja ou fim do uso.';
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
  if (p_abast_litros is null) <> (p_abast_preco_litro is null) then
    raise exception 'Abastecimento: informe o valor por litro e os litros.';
  end if;
  if p_abast_litros is not null then
    if p_abast_litros not between 0.5 and 300 or p_abast_preco_litro not between 0.5 and 30 then
      raise exception 'Abastecimento: confira os litros (até 300) e o valor por litro (R$ 0,50 a R$ 30,00).';
    end if;
    v_total := round(p_abast_litros * p_abast_preco_litro, 2);
  end if;
  if p_luzes is not null and exists (select 1 from unnest(p_luzes) x where x not in ('oleo','temperatura','freio','bateria','direcao','pneu','motor','abs','airbag','outra')) then
    raise exception 'Luz de alerta inválida.';
  end if;
  if p_servico_id is not null and not exists (select 1 from public.servicos where id = p_servico_id and funcionario_id = f.id) then
    p_servico_id := null;   -- só guarda a loja/serviço se for dele
  end if;
  if p_tipo in ('chegada', 'loja', 'fim') then
    -- o KM nunca pode ser menor que o último KM de hoje (saída, chegada ou loja) deste carro
    select max(km) into v_ini from public.km_registros
    where veiculo_id = p_veiculo_id and funcionario_id = f.id and tipo in ('inicio', 'chegada', 'loja') and criado_em >= v_inicio;
    if v_ini is not null and p_km < v_ini then
      raise exception 'O KM (%) é menor que o último KM de hoje (%). Confira o painel.', p_km, v_ini;
    end if;
  end if;

  insert into public.km_registros (veiculo_id, funcionario_id, tipo, km, foto, lat, lng, precisao, capturado_em, combustivel, servico_id,
                                   abast_litros, abast_preco_litro, abast_total, luzes)
  values (p_veiculo_id, f.id, p_tipo, p_km, p_foto, p_lat, p_lng, p_precisao, p_capturado_em, p_combustivel, p_servico_id,
          p_abast_litros, p_abast_preco_litro, v_total, p_luzes)
  returning id, criado_em into v_id, v_quando;
  return jsonb_build_object('id', v_id, 'criado_em', v_quando);
end $$;
grant execute on function public.registrar_km(text, uuid, text, integer, text, double precision, double precision,
  double precision, timestamptz, text, uuid, numeric, numeric, text[]) to anon, authenticated;

