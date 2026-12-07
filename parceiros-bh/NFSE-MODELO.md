# Modelo de NFS-e (gabarito para a fase 2)

Fonte: NFS-e nº 161 da AGE para Primax Transportes (DANFSe v2.0, **NFS-e Nacional**, emitida no portal nacional). É o resultado que a emissão automática deve reproduzir.

| Campo da nota | Valor no modelo | De onde vem no app |
|---|---|---|
| Município / ambiente | Belo Horizonte-MG · ambiente 2 (homologação) / tipo 1 | config do prestador |
| Série da DPS / nº da DPS | 70000 / 104 (sequencial) | contador por prestador |
| Competência / emissão | data do serviço / agora | mês do fechamento |
| Prestador | CNPJ, razão social, endereço, telefone, município | Dados da empresa |
| Regime | Simples Nacional, ME/EPP (optante) | config do prestador |
| Tomador | CNPJ 60.603.461/0001-80, razão social, endereço, município/UF, CEP | cadastro do tomador (não é a loja do BH: é a empresa que paga) |
| Serviço | Cód. tributação nacional **31.01.01** / municipal 001 — “Serviços técnicos em edificações e congêneres” | config do prestador |
| Local da prestação | município da loja (ex.: Betim/MG) | loja do chamado |
| Descrição | “PEDIDO DE COMPRAS - 118025 - Serviços de Soldagem - PRIMAX BETIM” (nº do pedido + serviço + loja) | Avisos do BH / chamado |
| ISSQN | Operação tributável, incidência em Belo Horizonte, sem retenção; alíquota/valor no Simples (não destacados) | config |
| Valor | R$ 500,00 (líquido = valor do serviço) | valor do chamado |
| IBS/CBS | zerado (transição 2026) | fixo |

Observações para a emissão:
- O tomador do exemplo é um cliente que paga o serviço, com pedido de compras próprio. Cada prestador pode ter vários tomadores.
- O código de tributação (31.01.01) e o município de incidência precisam ser confirmados com o contador de cada prestador.
- Validar tudo primeiro em homologação (ambiente 2) antes de produção.
