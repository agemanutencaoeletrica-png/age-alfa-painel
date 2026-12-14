-- Avisos dos lembretes com o app FECHADO (Web Push). Rodar no projeto Supabase onde está o app (age-servicos ou o da família).
-- Cria a tabela dos aparelhos que aceitaram receber aviso. Só o admin (dono/família) lê e grava.
create table if not exists public.push_inscricoes (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  aparelho text,
  criado_em timestamptz not null default now()
);
alter table public.push_inscricoes enable row level security;
drop policy if exists admin_tudo on public.push_inscricoes;
create policy admin_tudo on public.push_inscricoes for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
