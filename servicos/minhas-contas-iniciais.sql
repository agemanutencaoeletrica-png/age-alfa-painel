-- 🏠 Lança em "Minhas" (Antônio) as contas que o dono já mandou em print/PDF. Rode uma vez no SQL Editor do Supabase do painel AGE.
-- Só insere se a conta ainda NÃO existir (mesmo vencimento, mesmo valor e nome parecido): pode rodar de novo sem duplicar.
-- Valores e datas vieram dos arquivos enviados: Internet (Fixo + Banda Larga) R$ 115,57 · Protev R$ 297,00 · TIM R$ 155,34.
insert into public.contas_casa (nome, categoria, pessoa, valor, vencimento, avisar_dias)
select v.nome, v.categoria, 'eu', v.valor, v.venc::date, 3
from (values
  ('Internet (Fixo + Banda Larga)',   'Internet', 115.57, '2026-12-11'),
  ('Proteção veicular (Protev)',      'Carro',    297.00, '2026-12-15'),
  ('Telefone (Tim)',                  'Telefone', 155.34, '2026-12-15')
) as v(nome, categoria, valor, venc)
where not exists (
  select 1 from public.contas_casa c
  where c.vencimento = v.venc::date and abs(c.valor - v.valor) < 0.01
    and (lower(c.nome) like lower(split_part(v.nome, ' ', 1)) || '%' or lower(v.nome) like lower(split_part(c.nome, ' ', 1)) || '%')
);
