-- 🏡 Contas comuns: titular (outro nome/CPF/CNPJ) e divisão entre Antônio e Elaine.
-- Rode uma vez no SQL Editor do Supabase do painel AGE (depois do contas-casa.sql). Pode rodar de novo sem problema.
-- As contas comuns usam a mesma tabela contas_casa com pessoa = 'casa'. Padrão da divisão: 50/50 (muda em Contas comuns → Divisão padrão).
alter table public.contas_casa_modelos add column if not exists titular_nome text check (titular_nome is null or length(titular_nome) <= 120);
alter table public.contas_casa_modelos add column if not exists titular_doc  text check (titular_doc  is null or length(titular_doc)  <= 20);
alter table public.contas_casa_modelos add column if not exists pct_eu       numeric(5, 2) check (pct_eu is null or (pct_eu >= 0 and pct_eu <= 100));
alter table public.contas_casa add column if not exists titular_nome text check (titular_nome is null or length(titular_nome) <= 120);
alter table public.contas_casa add column if not exists titular_doc  text check (titular_doc  is null or length(titular_doc)  <= 20);
alter table public.contas_casa add column if not exists pct_eu       numeric(5, 2) check (pct_eu is null or (pct_eu >= 0 and pct_eu <= 100));
-- (nada mais: RLS e índices das tabelas continuam os mesmos)
