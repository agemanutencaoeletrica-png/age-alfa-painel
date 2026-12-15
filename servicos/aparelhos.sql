-- 📱 Aparelhos + pessoas com acesso ao painel do dono (rodar uma vez no projeto age-servicos).
-- Supabase -> projeto age-servicos -> SQL Editor -> New query -> colar -> Run.
-- Sem este arquivo o painel funciona como sempre; só a aba "📱 Aparelhos" avisa para rodar o arquivo.
--
-- O que faz:
--  * cada celular/computador que entra no painel recebe um código e aparece em "📱 Aparelhos";
--  * "Bloquear" corta na hora o acesso aos dados daquele aparelho (o servidor passa a recusar);
--  * "Pessoas com acesso": adiciona/tira e-mails da tabela admins (tirar corta TODOS os aparelhos da pessoa).
-- Limite: o aparelho bloqueado continua com o app instalado e o que já estava guardado nele; só perde o acesso aos dados.

create table if not exists public.aparelhos_admin (
  id            uuid primary key,
  user_id       uuid not null,
  email         text,
  nome          text,
  agente        text,
  criado_em     timestamptz not null default now(),
  ultimo_acesso timestamptz not null default now(),
  bloqueado     boolean not null default false,
  bloqueado_em  timestamptz
);
alter table public.aparelhos_admin enable row level security;
drop policy if exists admin_tudo on public.aparelhos_admin;
create policy admin_tudo on public.aparelhos_admin for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- eh_admin passa a recusar aparelho bloqueado (o app manda o código no cabeçalho x-aparelho; sem cabeçalho vale como antes)
create or replace function public.eh_admin() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare ok boolean; h text;
begin
  select exists (
    select 1 from public.admins a join auth.users u on lower(u.email) = lower(a.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  ) into ok;
  if not ok then return false; end if;
  begin h := nullif(current_setting('request.headers', true)::json ->> 'x-aparelho', ''); exception when others then h := null; end;
  if h is not null and exists (select 1 from public.aparelhos_admin where id::text = h and bloqueado) then return false; end if;
  return true;
end $$;

-- registra/atualiza o aparelho; devolve 'ok', 'bloqueado' ou 'negado' (não é administrador)
create or replace function public.registrar_aparelho(p_id uuid, p_nome text, p_agente text) returns text
language plpgsql security definer set search_path = public as $$
declare mail text; blq boolean;
begin
  select u.email into mail from auth.users u join public.admins a on lower(a.email) = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null;
  if mail is null then return 'negado'; end if;
  insert into public.aparelhos_admin (id, user_id, email, nome, agente) values (p_id, auth.uid(), mail, left(coalesce(p_nome, 'Aparelho'), 80), left(p_agente, 300))
    on conflict (id) do update set ultimo_acesso = now(), agente = left(excluded.agente, 300)
    where public.aparelhos_admin.user_id = auth.uid() and public.aparelhos_admin.ultimo_acesso < now() - interval '2 minutes';
  select bloqueado into blq from public.aparelhos_admin where id = p_id;
  return case when coalesce(blq, false) then 'bloqueado' else 'ok' end;
end $$;

create or replace function public.aparelho_bloquear(p_id uuid, p_bloquear boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'sem permissão'; end if;
  update public.aparelhos_admin set bloqueado = p_bloquear, bloqueado_em = case when p_bloquear then now() else null end where id = p_id;
end $$;

create or replace function public.aparelho_renomear(p_id uuid, p_nome text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'sem permissão'; end if;
  update public.aparelhos_admin set nome = left(trim(p_nome), 80) where id = p_id;
end $$;

create or replace function public.aparelho_apagar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'sem permissão'; end if;
  delete from public.aparelhos_admin where id = p_id and not bloqueado;
end $$;

-- pessoas com acesso (tabela admins). A pessoa precisa ter login criado em Authentication -> Users (e-mail confirmado).
create or replace function public.admin_adicionar(p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'sem permissão'; end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'e-mail inválido'; end if;
  insert into public.admins (email) values (lower(trim(p_email))) on conflict do nothing;
end $$;

create or replace function public.admin_remover(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare meu text;
begin
  if not public.eh_admin() then raise exception 'sem permissão'; end if;
  select lower(email) into meu from auth.users where id = auth.uid();
  if lower(trim(p_email)) = meu then raise exception 'não dá para tirar o seu próprio acesso por aqui'; end if;
  delete from public.admins where lower(email) = lower(trim(p_email));
  delete from public.aparelhos_admin where lower(email) = lower(trim(p_email)) and not bloqueado;
end $$;

grant execute on function public.registrar_aparelho(uuid, text, text), public.aparelho_bloquear(uuid, boolean), public.aparelho_renomear(uuid, text),
  public.aparelho_apagar(uuid), public.admin_adicionar(text), public.admin_remover(text) to authenticated;
