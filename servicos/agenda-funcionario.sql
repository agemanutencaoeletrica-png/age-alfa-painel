-- 📅 Agenda no app do funcionário: ele vê os compromissos que o dono marcou para ele (próximos 30 dias, ainda não feitos).
-- Rode no Supabase (projeto do painel) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
create or replace function public.func_agenda(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  f public.funcionarios;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  f := public._func_por_token(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', e.id, 'titulo', e.titulo, 'tipo', e.tipo, 'data', e.data,
             'hora_ini', e.hora_ini, 'hora_fim', e.hora_fim, 'onde', e.onde, 'obs', e.obs)
           order by e.data, e.hora_ini nulls first, e.criado_em)
    from public.agenda_eventos e
    where e.funcionario_id = f.id and not e.feito and e.data between v_hoje and v_hoje + 30
  ), '[]'::jsonb);
end $$;
revoke all on function public.func_agenda(text) from public;
grant execute on function public.func_agenda(text) to anon, authenticated;
