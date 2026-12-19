-- Lança em 📐 Orçamentos dos clientes os 2 orçamentos já emitidos para a DEVA VEÍCULOS LTDA. – BETIM
-- (PDFs de 13/10/2026 e 15/10/2026). Só mão de obra; materiais por conta do cliente. Não duplica: pode rodar mais de uma vez.
-- Status 'aprovado' porque as notas 163 (R$ 4.700,00) e 164 (R$ 900,00) já foram emitidas; mude no app se preferir.
insert into public.orcamentos (cliente, documento, telefone, endereco, categoria, itens, desconto, total, pagamento, prazo, validade_dias, observacoes, status, valores_cliente, materiais_cliente, tipo, criado_em)
select * from (values
  ('DEVA VEÍCULOS LTDA. – BETIM', '23.762.552/0003-02', '(31) 3303-7163', 'Rua Teonílio Niquini, 32 – Dist. Ind. Jardim Piemonte – Betim/MG – CEP 32.699-700', 'pintura',
   '[{"tipo":"servico","descricao":"Pintura de faixas amarelas de demarcação, com aplicação de 2 demãos de tinta (128 metros)","qtd":1,"un":"serv","valor":3500},
     {"tipo":"servico","descricao":"Demarcações de sinalização de combate a incêndio, com aplicação de 2 demãos de tinta (13 demarcações)","qtd":1,"un":"serv","valor":1200},
     {"tipo":"material","descricao":"Fitas crepe largas","qtd":6,"un":"un","valor":0},
     {"tipo":"material","descricao":"Tinta amarela para demarcação (galão 3,6 L)","qtd":2,"un":"un","valor":0},
     {"tipo":"material","descricao":"Tinta vermelha para demarcação (galão 3,6 L)","qtd":2,"un":"un","valor":0}]'::jsonb,
   0::numeric, 4700.00::numeric, null::text, null::text, 15,
   'Importado do PDF de 13/10/2026. Faixas amarelas: R$ 3.500,00 (128 m). Demarcações de combate a incêndio: R$ 1.200,00 (13). Somente mão de obra; materiais por conta do cliente.',
   'aprovado', 'itens', false, 'servico', timestamptz '2026-10-13 12:00:00-03'),
  ('DEVA VEÍCULOS LTDA. – BETIM', '23.762.552/0003-02', '(31) 3303-7163', 'Rua Teonílio Niquini, 32 – Dist. Ind. Jardim Piemonte – Betim/MG – CEP 32.699-700', 'pintura',
   '[{"tipo":"servico","descricao":"Execução dos serviços de pintura — somente mão de obra","qtd":1,"un":"serv","valor":900},
     {"tipo":"material","descricao":"Tinta acrílica cinza grafite — nova cor do forro/piso (galão 3,6 L)","qtd":2,"un":"un","valor":0},
     {"tipo":"material","descricao":"Tinta acrílica branca, à base de água — nova cor do forro/piso (galão 3,6 L)","qtd":2,"un":"un","valor":0},
     {"tipo":"material","descricao":"Lona para proteção","qtd":10,"un":"m","valor":0},
     {"tipo":"material","descricao":"Fita crepe larga","qtd":1,"un":"un","valor":0},
     {"tipo":"material","descricao":"Trinchas de 5 cm","qtd":2,"un":"un","valor":0}]'::jsonb,
   0::numeric, 900.00::numeric, null::text, null::text, 15,
   'Importado do PDF de 15/10/2026 (pintura, depósito de peças). Somente mão de obra; materiais por conta do cliente.',
   'aprovado', 'itens', false, 'servico', timestamptz '2026-10-15 12:00:00-03')
) as v(cliente, documento, telefone, endereco, categoria, itens, desconto, total, pagamento, prazo, validade_dias, observacoes, status, valores_cliente, materiais_cliente, tipo, criado_em)
where not exists (
  select 1 from public.orcamentos o where o.cliente = v.cliente and o.total = v.total and o.criado_em::date = v.criado_em::date
);
