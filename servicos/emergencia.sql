-- 🆘 Botão de ajuda no app do motorista: contatos para quem liga/avisa quando o carro der problema.
-- Rodar uma vez: Supabase -> projeto age-servicos -> SQL Editor -> New query -> colar -> Run. Pode rodar de novo.
-- Sem este arquivo: o botão 🆘 do motorista só mostra os números de emergência (190/192/193) e o telefone da empresa (config.js).
create table if not exists public.emergencia_contatos (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null,
  telefone  text not null,
  ordem     integer not null default 0,
  criado_em timestamptz not null default now()
);
alter table public.emergencia_contatos enable row level security;
drop policy if exists admin_tudo on public.emergencia_contatos;
create policy admin_tudo on public.emergencia_contatos for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- o app do motorista (link pessoal, sem login) lê só nome e telefone, com o token dele
create or replace function public.func_emergencia(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return coalesce((select jsonb_agg(jsonb_build_object('nome', c.nome, 'telefone', c.telefone) order by c.ordem, c.criado_em)
                     from public.emergencia_contatos c), '[]'::jsonb);
end $$;
revoke all on function public.func_emergencia(text) from public;
grant execute on function public.func_emergencia(text) to anon, authenticated;
