-- 📅 Compromisso da agenda iniciado pelo funcionário no app (vira serviço com chegada, fotos, relatório e saída).
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL o atendimento funciona do mesmo jeito; só o compromisso não é marcado como "feito" na Agenda do painel
-- (no app do funcionário ele some do mesmo jeito, mas só naquele aparelho).
create or replace function public.func_agenda_feito(p_token text, p_evento uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  update public.agenda_eventos set feito = true where id = p_evento and funcionario_id = f.id;
  return found;
end $$;
revoke all on function public.func_agenda_feito(text, uuid) from public;
grant execute on function public.func_agenda_feito(text, uuid) to anon, authenticated;
