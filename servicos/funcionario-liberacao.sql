-- ✅ Liberar o funcionário para trabalhar (depois de conferidos exames, cursos e certificados em Equipe → 📂 Documentos).
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Quem já está cadastrado continua LIBERADO. Funcionário NOVO nasce NÃO liberado: o dono libera pelo app.
-- Não liberado: o app dele mostra o aviso e não deixa registrar chegada, foto, saída nem KM (bloqueio no app; o servidor continua aceitando).
-- Sem este SQL tudo segue como antes (todos liberados) e o botão de liberar avisa para rodar o arquivo.
alter table public.funcionarios add column if not exists liberado boolean not null default true;
alter table public.funcionarios add column if not exists liberado_em timestamptz;
alter table public.funcionarios alter column liberado set default false;

create or replace function public.func_liberado(p_token text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return f.liberado;
end $$;
revoke all on function public.func_liberado(text) from public;
grant execute on function public.func_liberado(text) to anon, authenticated;
