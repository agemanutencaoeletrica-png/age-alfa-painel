-- 🏡 Boleto Protev (proteção veicular, mensalidade 11/2026, R$ 297,00, vence 15/12/2026) em Contas comuns.
-- Se a conta já estiver em "Minhas" (minhas-contas-iniciais.sql), passa para comum; se não existir, cria como comum. Pode rodar de novo sem duplicar.
-- Rodar: Supabase -> projeto age-servicos -> SQL Editor -> New query -> colar -> Run.
update public.contas_casa
   set pessoa = 'casa',
       obs = 'Protev · Mensalidade 11/2026 · placa TCC9J69 · boleto nº 1740409 · linha: 23792.94305 96328.000144 89000.003403 8 16610000029700'
 where pessoa = 'eu' and pago_em is null and vencimento = date '2026-12-15' and abs(valor - 297.00) < 0.01 and lower(nome) like '%protev%';

insert into public.contas_casa (nome, categoria, pessoa, valor, vencimento, avisar_dias, obs)
select 'Proteção veicular (Protev)', 'Carro', 'casa', 297.00, date '2026-12-15', 3,
       'Protev · Mensalidade 11/2026 · placa TCC9J69 · boleto nº 1740409 · linha: 23792.94305 96328.000144 89000.003403 8 16610000029700'
where not exists (
  select 1 from public.contas_casa c
  where c.vencimento = date '2026-12-15' and abs(c.valor - 297.00) < 0.01 and lower(c.nome) like '%protev%'
);
