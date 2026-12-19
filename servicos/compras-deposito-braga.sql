-- Lança 3 pedidos do Depósito do Braga (firma) como compras A PAGAR, vencendo em 05/01/2027.
-- Não duplica: só insere se ainda não houver o mesmo fornecedor + data + valor. Pode rodar mais de uma vez.
insert into public.compras (comprado_em, valor, fornecedor, area, tipo, itens, descricao, forma_pagamento, pago, vencimento)
select v.comprado_em, v.valor, 'Depósito do Braga', 'geral', 'material', '[]'::jsonb, v.descricao, 'fiado', false, date '2027-01-05'
from (values
  (date '2026-11-11', 707.50::numeric, 'Pedido manuscrito (data lida 11/11/26: conferir). Massa, tinta, trincha, cabo, painel LCD, cadeado etc.'),
  (date '2026-11-28', 163.20::numeric, 'Pedido manuscrito 28/11/26. Tomada, fio, plugues, silicone etc.'),
  (date '2026-12-12', 863.90::numeric, 'Pedido manuscrito 12/12/26. Gesso, lixa, cimento, tinta Coral 16 L, lâmpadas etc.')
) as v(comprado_em, valor, descricao)
where not exists (
  select 1 from public.compras c
  where c.fornecedor = 'Depósito do Braga' and c.comprado_em = v.comprado_em and c.valor = v.valor
);
