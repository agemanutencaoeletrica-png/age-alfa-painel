-- 📞 Celular do funcionário no topo do app dele (o mesmo cadastrado em Equipe).
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL o app do funcionário continua funcionando, só não mostra o celular.
create or replace function public.func_telefone(p_token text) returns text
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return f.telefone;
end $$;
revoke all on function public.func_telefone(text) from public;
grant execute on function public.func_telefone(text) to anon, authenticated;
