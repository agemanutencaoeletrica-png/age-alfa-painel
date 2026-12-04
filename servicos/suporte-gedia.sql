
-- =====================================================================
-- 🛟 Suporte GEDia (página suporte.html): clientes, cobranças e chamados. Só administrador lê e grava.
-- =====================================================================
create table if not exists public.gedia_clientes (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null check (length(trim(nome)) between 1 and 160),
  responsavel    text check (responsavel is null or length(responsavel) <= 160),
  whatsapp       text check (whatsapp is null or length(whatsapp) <= 40),
  email          text check (email is null or length(email) <= 200),
  slug           text check (slug is null or length(slug) <= 60),
  url_app        text check (url_app is null or length(url_app) <= 400),
  plano          text check (plano is null or length(plano) <= 60),
  mensalidade    numeric(12,2) not null default 0 check (mensalidade >= 0),
  taxa_setup     numeric(12,2) not null default 0 check (taxa_setup >= 0),
  entrada        date,
  vencimento_dia integer check (vencimento_dia is null or vencimento_dia between 1 and 31),
  status         text not null default 'implantacao' check (status in ('implantacao','ativo','pausado','cancelado')),
  modulos        text check (modulos is null or length(modulos) <= 600),
  checklist      jsonb not null default '{}'::jsonb,
  obs            text check (obs is null or length(obs) <= 3000),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);
create table if not exists public.gedia_cobrancas (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.gedia_clientes(id) on delete cascade,
  referencia  text not null check (length(trim(referencia)) between 1 and 60),
  valor       numeric(12,2) not null check (valor >= 0),
  vencimento  date not null,
  pago_em     date,
  obs         text check (obs is null or length(obs) <= 500),
  criado_em   timestamptz not null default now()
);
create index if not exists gedia_cobrancas_cli_idx on public.gedia_cobrancas (cliente_id, vencimento desc);
create table if not exists public.gedia_chamados (
  id           uuid primary key default gen_random_uuid(),
  cliente_id   uuid not null references public.gedia_clientes(id) on delete cascade,
  titulo       text not null check (length(trim(titulo)) between 1 and 200),
  descricao    text check (descricao is null or length(descricao) <= 4000),
  resposta     text check (resposta is null or length(resposta) <= 4000),
  prioridade   text not null default 'normal' check (prioridade in ('baixa','normal','alta')),
  status       text not null default 'aberto' check (status in ('aberto','andamento','resolvido')),
  aberto_em    timestamptz not null default now(),
  resolvido_em timestamptz
);
create index if not exists gedia_chamados_cli_idx on public.gedia_chamados (cliente_id, aberto_em desc);
drop trigger if exists gedia_clientes_atualizado_em on public.gedia_clientes;
create trigger gedia_clientes_atualizado_em before update on public.gedia_clientes
  for each row execute function public._tocar_atualizado_em();
alter table public.gedia_clientes enable row level security;
alter table public.gedia_cobrancas enable row level security;
alter table public.gedia_chamados enable row level security;
drop policy if exists admin_tudo on public.gedia_clientes;
create policy admin_tudo on public.gedia_clientes for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
drop policy if exists admin_tudo on public.gedia_cobrancas;
create policy admin_tudo on public.gedia_cobrancas for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
drop policy if exists admin_tudo on public.gedia_chamados;
create policy admin_tudo on public.gedia_chamados for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.gedia_clientes, public.gedia_cobrancas, public.gedia_chamados to authenticated;
notify pgrst, 'reload schema';

-- 🛟 Suporte GEDia: mais dados do cliente (rode uma vez; pode repetir)
alter table public.gedia_clientes add column if not exists documento     text check (documento is null or length(documento) <= 20);
alter table public.gedia_clientes add column if not exists ramo          text check (ramo is null or length(ramo) <= 120);
alter table public.gedia_clientes add column if not exists telefone      text check (telefone is null or length(telefone) <= 40);
alter table public.gedia_clientes add column if not exists contato2_nome text check (contato2_nome is null or length(contato2_nome) <= 160);
alter table public.gedia_clientes add column if not exists contato2_tel  text check (contato2_tel is null or length(contato2_tel) <= 40);
alter table public.gedia_clientes add column if not exists site          text check (site is null or length(site) <= 200);
alter table public.gedia_clientes add column if not exists origem        text check (origem is null or length(origem) <= 120);
alter table public.gedia_clientes add column if not exists endereco      text check (endereco is null or length(endereco) <= 300);
alter table public.gedia_clientes add column if not exists cidade        text check (cidade is null or length(cidade) <= 100);
alter table public.gedia_clientes add column if not exists cep           text check (cep is null or length(cep) <= 12);
alter table public.gedia_clientes add column if not exists email_login   text check (email_login is null or length(email_login) <= 200);
alter table public.gedia_clientes add column if not exists supabase_url  text check (supabase_url is null or length(supabase_url) <= 200);
alter table public.gedia_clientes add column if not exists forma_pgto    text check (forma_pgto is null or length(forma_pgto) <= 40);
notify pgrst, 'reload schema';
