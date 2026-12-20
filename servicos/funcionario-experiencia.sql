-- 🧪 Período de experiência do funcionário (ex.: 30 dias), mostrado no painel (aba Equipe) e no app dele.
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL o cadastro continua normal; só não grava nem mostra a experiência.
alter table public.funcionarios add column if not exists teste_dias integer check (teste_dias is null or (teste_dias between 1 and 365));
alter table public.funcionarios add column if not exists teste_inicio date;

-- o app do funcionário lê: quantos dias dura e quando começou.
-- Começo = data digitada pelo dono; se estiver vazia, é o dia da 1ª CHEGADA registrada por ele (horário de Brasília).
create or replace function public.func_teste(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios; ini date;
begin
  f := public._func_por_token(p_token);
  if f.teste_dias is null then return null; end if;
  ini := f.teste_inicio;
  if ini is null then
    select (min(criado_em) at time zone 'America/Sao_Paulo')::date into ini
      from public.pontos where funcionario_id = f.id and tipo = 'chegada';
  end if;
  return json_build_object('dias', f.teste_dias, 'inicio', ini);
end $$;
revoke all on function public.func_teste(text) from public;
grant execute on function public.func_teste(text) to anon, authenticated;
