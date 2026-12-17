-- Telegram: inclui nos avisos das 08:00 e 14:00 as OCORRENCIAS do veiculo (problema mecanico / batida) ainda em aberto.
-- Rodar no projeto age-servicos (depois do luzes-painel.sql). Substitui a funcao lembretes_manutencao; cada ocorrencia e avisada uma vez.

create or replace function public.lembretes_manutencao(p_chave text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg public.lembrete_config; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  itens jsonb; env jsonb; r jsonb := '[]'::jsonb; v record; o record; it jsonb; prox numeric; resta numeric; faixa text; k text;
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
  -- ocorrencias (problema mecanico / batida) ainda em aberto, registradas nos ultimos 7 dias: 1 aviso por ocorrencia
  for o in
    select oc.id, oc.tipo, oc.descricao, oc.pode_dirigir, oc.km, oc.criado_em, ve.placa, ve.modelo, fu.nome as func
      from public.veiculo_ocorrencias oc
      join public.veiculos ve on ve.id = oc.veiculo_id
      left join public.funcionarios fu on fu.id = oc.funcionario_id
     where not oc.resolvido and oc.criado_em >= now() - interval '7 days'
     order by oc.criado_em
  loop
    k := 'o|' || o.id;
    if not env ? k then
      r := r || jsonb_build_object('chave', k, 'tipo', 'ocorrencia', 'placa', o.placa, 'modelo', o.modelo, 'ocorrencia', o.tipo,
                                   'descricao', left(o.descricao, 300), 'pode_dirigir', o.pode_dirigir, 'km', o.km, 'em', o.criado_em, 'func', o.func);
    end if;
  end loop;
  return r;
end $$;

revoke execute on function public.lembretes_manutencao(text) from public;
grant execute on function public.lembretes_manutencao(text) to anon, authenticated;
