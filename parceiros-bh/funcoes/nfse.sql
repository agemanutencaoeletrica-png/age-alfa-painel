-- Fase 2 do app dos parceiros do BH: notas (NFS-e) emitidas pelo app através da Nuvem Fiscal.
-- Rode no SQL Editor do Supabase DO PRESTADOR, depois do supabase.sql (usa a função public.eh_admin()). Pode rodar mais de uma vez.
-- Quem grava aqui é só a Edge Function "nfse-emitir" (chave de serviço). O dono/admin só lê. Nenhuma senha ou certificado fica nesta tabela.

create table if not exists public.nfse_emitidas (
  id                 uuid primary key default gen_random_uuid(),
  referencia         text not null unique check (length(referencia) between 6 and 50),   -- uma referência = uma nota (impede emitir em dobro)
  nf_id              text,                                   -- ID da nota na Nuvem Fiscal
  status             text not null default 'enviando',       -- enviando, falhou, processando, autorizada, negada, cancelada, substituida, erro
  ambiente           text not null check (ambiente in ('homologacao', 'producao')),
  numero             text,
  codigo_verificacao text,
  link_url           text,
  data_emissao       timestamptz,
  tomador_nome       text,
  tomador_doc        text,
  valor              numeric(14,2),
  iss_retido         boolean not null default false,
  competencia        date,
  mensagens          jsonb,                                  -- avisos/erros devolvidos pela prefeitura ou pela Nuvem Fiscal
  cancelamento       jsonb,
  pedido             jsonb,                                  -- o que foi enviado (DPS), para conferência
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);
create index if not exists nfse_emitidas_data_idx on public.nfse_emitidas (criado_em desc);

alter table public.nfse_emitidas enable row level security;
revoke all on public.nfse_emitidas from anon;
revoke insert, update, delete on public.nfse_emitidas from authenticated;
grant select on public.nfse_emitidas to authenticated;
drop policy if exists nfse_emitidas_le on public.nfse_emitidas;
create policy nfse_emitidas_le on public.nfse_emitidas for select to authenticated using (public.eh_admin());
