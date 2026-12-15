-- 📋 Relatórios do dia no servidor: as "Pendências para fechar" e o "Passo a passo" do app do funcionário
-- passam a valer em qualquer celular (hoje o controle fica só no aparelho onde o relatório foi enviado).
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL tudo continua funcionando, só que o controle dos relatórios fica no celular de cada funcionário.
-- Só LÊ os relatórios que o próprio funcionário enviou hoje (horário de Brasília); não altera nada.
create or replace function public.func_relatorios_hoje(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'servico_id', r.servico_id,
      'concluido', r.concluido,
      'orcamento', coalesce(r.orcamento, false),
      'volta', coalesce(r.descricao, '') like '↩️ NÃO TERMINEI%',
      'criado_em', r.criado_em))
    from public.relatorios r
    where r.funcionario_id = f.id
      and r.servico_id is not null
      and (r.criado_em at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date
  ), '[]'::jsonb);
end $$;
revoke all on function public.func_relatorios_hoje(text) from public;
grant execute on function public.func_relatorios_hoje(text) to anon, authenticated;
