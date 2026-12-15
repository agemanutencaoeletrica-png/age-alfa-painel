-- 🔧 Alerta no Telegram: troca de óleo/filtros do carro chegando (≤ 1.000 km) ou vencida, e combustível na reserva / 1/4.
-- Rodar uma vez no projeto age-servicos: Supabase -> SQL Editor -> New query -> colar -> Run.
-- Precisa já existir: supabase.sql (tabela lembrete_config, a mesma chave dos avisos de impostos) e km-combustivel.sql (coluna combustivel).
-- Sem este arquivo, o alerta continua só no painel (tela Hoje e aba Veículos); o Telegram não avisa.
-- Cada aviso sai UMA vez (item+KM da troca+faixa; combustível 1 vez por dia). Estado em app_config "manutencao_avisados".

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
    select ve.id, ve.placa, ve.modelo, u.km, u.combustivel as comb, u.criado_em as em
      from public.veiculos ve
      join lateral (select km, combustivel, criado_em from public.km_registros where veiculo_id = ve.id order by criado_em desc limit 1) u on true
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
  end loop;
  return r;
end $$;

create or replace function public.lembrete_manutencao_marcar(p_chave text, p_chaves text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare cfg public.lembrete_config; hoje date := (now() at time zone 'America/Sao_Paulo')::date; env jsonb; k text;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  select valor into env from public.app_config where chave = 'manutencao_avisados';
  env := coalesce(env, '{}'::jsonb);
  -- esquece avisos com mais de 120 dias
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into env from jsonb_each(env) where (value #>> '{}')::date >= hoje - 120;
  foreach k in array coalesce(p_chaves, '{}') loop env := env || jsonb_build_object(k, hoje::text); end loop;
  insert into public.app_config (chave, valor, atualizado_em) values ('manutencao_avisados', env, now())
    on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();
  return coalesce(array_length(p_chaves, 1), 0);
end $$;

revoke execute on function public.lembretes_manutencao(text) from public;
revoke execute on function public.lembrete_manutencao_marcar(text, text[]) from public;
grant execute on function public.lembretes_manutencao(text) to anon, authenticated;
grant execute on function public.lembrete_manutencao_marcar(text, text[]) to anon, authenticated;
