-- 🚦 Luzes de alerta do painel do carro (óleo, temperatura, freio, bateria, direção, pneu, injeção, ABS, airbag, outra) + alerta no Telegram.
-- Rodar uma vez: Supabase -> projeto age-servicos -> SQL Editor -> New query -> colar -> Run. Pode rodar de novo.
-- Precisa já ter rodado o abastecimento.sql (e o manutencao-telegram.sql, para o aviso no Telegram).
-- Sem este arquivo: o app do funcionário guarda o KM, mas avisa que as luzes NÃO foram guardadas, e o painel não mostra luzes.
alter table public.km_registros add column if not exists luzes text[];

drop function if exists public.registrar_km(text, uuid, text, integer, text, double precision, double precision, double precision, timestamptz, text, uuid, numeric, numeric);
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
  if p_tipo in ('loja', 'fim') then
    -- o KM nunca pode ser menor que o último KM de hoje (saída ou loja) deste carro
    select max(km) into v_ini from public.km_registros
    where veiculo_id = p_veiculo_id and funcionario_id = f.id and tipo in ('inicio', 'loja') and criado_em >= v_inicio;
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

-- Telegram: troca a função dos avisos (a do manutencao-telegram.sql) por uma que também avisa luzes acesas (1 vez por dia por carro e conjunto de luzes).
create or replace function public.lembretes_manutencao(p_chave text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg public.lembrete_config; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  itens jsonb; env jsonb; r jsonb := '[]'::jsonb; v record; it jsonb; prox numeric; resta numeric; faixa text; k text;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  select valor -> 'itens' into itens from public.app_config where chave = 'manutencao_veiculos';
  select valor into env from public.app_config where chave = 'manutencao_avisados';
  env := coalesce(env, '{}'::jsonb);
  for v in
    select ve.id, ve.placa, ve.modelo, u.km, u.combustivel as comb, u.criado_em as em, u.luzes
      from public.veiculos ve
      join lateral (select km, combustivel, criado_em, luzes from public.km_registros where veiculo_id = ve.id order by criado_em desc limit 1) u on true
     where ve.ativo
  loop
    if itens is not null and jsonb_typeof(itens -> v.id::text) = 'array' then
      for it in select * from jsonb_array_elements(itens -> v.id::text) loop
        if coalesce(it ->> 'prox_km', '') ~ '^[0-9]+(\.[0-9]+)?$' then
          prox := (it ->> 'prox_km')::numeric; resta := prox - v.km;
          faixa := case when resta <= 0 then 'vencida' when resta <= 1000 then 'perto' else null end;
          if faixa is not null then
            k := 'm|' || v.id || '|' || coalesce(it ->> 'id', it ->> 'nome') || '|' || prox || '|' || faixa;
            if not env ? k then
              r := r || jsonb_build_object('chave', k, 'tipo', 'manut', 'placa', v.placa, 'modelo', v.modelo, 'nome', it ->> 'nome', 'km', v.km, 'prox', prox, 'resta', resta, 'faixa', faixa);
            end if;
          end if;
        end if;
      end loop;
    end if;
    if v.comb in ('reserva', '1/4') and v.em >= now() - interval '3 days' then
      k := 'c|' || v.id || '|' || hoje::text;
      if not env ? k then
        r := r || jsonb_build_object('chave', k, 'tipo', 'comb', 'placa', v.placa, 'modelo', v.modelo, 'combustivel', v.comb, 'km', v.km, 'em', v.em);
      end if;
    end if;
    if v.luzes is not null and array_length(v.luzes, 1) > 0 and v.em >= now() - interval '3 days' then
      k := 'l|' || v.id || '|' || hoje::text || '|' || array_to_string(v.luzes, ',');
      if not env ? k then
        r := r || jsonb_build_object('chave', k, 'tipo', 'luz', 'placa', v.placa, 'modelo', v.modelo, 'luzes', to_jsonb(v.luzes), 'km', v.km, 'em', v.em);
      end if;
    end if;
  end loop;
  return r;
end $$;

revoke execute on function public.lembretes_manutencao(text) from public;
grant execute on function public.lembretes_manutencao(text) to anon, authenticated;
