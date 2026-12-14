-- =====================================================================
-- AGE Elétrica e Pintura — banco de dados do app de serviços (Supabase)
--
-- Como usar: no Supabase abra "SQL Editor" > "New query", cole este
-- arquivo inteiro e clique em "Run". Pode rodar de novo quando o app
-- for atualizado: nada é apagado.
--
-- Segurança:
--   * Só os e-mails da tabela "admins" (você) leem e alteram os dados,
--     incluindo ORÇAMENTOS e valores.
--   * O funcionário NÃO tem login nem acesso às tabelas. Ele só usa o
--     link pessoal (token) e as funções func_dados, registrar_ponto e
--     enviar_relatorio, que nunca devolvem preços nem dados dos outros.
--   * A hora de cada registro de ponto é a do servidor (o celular não
--     consegue adiantar ou atrasar o ponto).
-- =====================================================================

-- ---------- Tabelas ----------

create table if not exists public.admins (
  email text primary key
);

create table if not exists public.funcionarios (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  telefone   text,
  area       text not null default 'ambos' check (area in ('eletrica', 'pintura', 'ambos')),
  token      text not null unique default replace(gen_random_uuid()::text, '-', ''),
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

create table if not exists public.obras (
  id          uuid primary key default gen_random_uuid(),
  cliente     text not null,
  telefone    text,
  email       text,
  endereco    text,
  observacoes text,
  criado_em   timestamptz not null default now()
);

create table if not exists public.lojas (
  id           uuid primary key default gen_random_uuid(),
  codigo       text,
  tipo         text not null default 'loja' check (tipo in ('loja', 'cd', 'posto', 'outro')),
  nome         text not null,
  empresa      text,
  endereco     text,
  numero       text,
  complemento  text,
  bairro       text,
  cidade       text,
  uf           text default 'MG',
  cep          text,
  cnpj         text,
  regiao       text,
  telefone     text,
  lat          double precision,
  lng          double precision,
  geo_precisao text check (geo_precisao in ('endereco', 'cep', 'bairro', 'cidade', 'gps', 'manual')),
  ativo        boolean not null default true,
  criado_em    timestamptz not null default now()
);

create table if not exists public.servicos (
  id             uuid primary key default gen_random_uuid(),
  obra_id        uuid not null references public.obras (id) on delete cascade,
  categoria      text not null check (categoria in ('eletrica', 'pintura')),
  funcionario_id uuid references public.funcionarios (id) on delete set null,
  descricao      text,
  data_prevista  date,
  status         text not null default 'aberto' check (status in ('aberto', 'em_andamento', 'aguardando', 'concluido', 'cancelado')),
  criado_em      timestamptz not null default now(),
  concluido_em   timestamptz
);

create table if not exists public.pontos (
  id             uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.funcionarios (id) on delete restrict,
  servico_id     uuid references public.servicos (id) on delete set null,
  tipo           text not null check (tipo in ('chegada', 'servico', 'saida')),
  foto           text not null unique,
  lat            double precision,
  lng            double precision,
  precisao       double precision,
  capturado_em   timestamptz,
  observacao     text,
  criado_em      timestamptz not null default now()
);

create table if not exists public.relatorios (
  id             uuid primary key default gen_random_uuid(),
  servico_id     uuid references public.servicos (id) on delete set null,
  funcionario_id uuid not null references public.funcionarios (id) on delete restrict,
  tipo_servico   text,
  descricao      text,
  materiais      jsonb not null default '[]'::jsonb,
  fotos          text[] not null default '{}',
  concluido      boolean not null default false,
  lido           boolean not null default false,
  criado_em      timestamptz not null default now()
);

create table if not exists public.orcamentos (
  id            uuid primary key default gen_random_uuid(),
  numero        bigint generated always as identity unique,
  obra_id       uuid references public.obras (id) on delete set null,
  relatorio_id  uuid references public.relatorios (id) on delete set null,
  cliente       text not null,
  telefone      text,
  email         text,
  endereco      text,
  categoria     text,
  itens         jsonb not null default '[]'::jsonb,
  desconto      numeric(12, 2) not null default 0,
  total         numeric(12, 2) not null default 0,
  pagamento     text,
  prazo         text,
  validade_dias integer not null default 15,
  observacoes   text,
  status        text not null default 'rascunho' check (status in ('rascunho', 'enviado', 'aprovado', 'recusado')),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- colunas novas (para quem já tinha rodado uma versão anterior deste arquivo)
alter table public.obras      add column if not exists email text;
alter table public.orcamentos add column if not exists email text;
-- o que vai para o cliente: valor de cada serviço ('itens') ou só o total ('total'); valor dos materiais (os antigos continuam com valor)
alter table public.orcamentos add column if not exists valores_cliente text not null default 'itens';
alter table public.orcamentos add column if not exists materiais_cliente boolean not null default true;
alter table public.orcamentos alter column materiais_cliente set default false;
alter table public.orcamentos add column if not exists documento text;          -- CPF ou CNPJ do cliente
alter table public.orcamentos add column if not exists tipo text not null default 'servico';  -- 'servico' ou 'materiais' (orçamento só de materiais)
alter table public.orcamentos add column if not exists laudo jsonb;          -- laudo técnico {vistoria, solucao}
alter table public.orcamentos add column if not exists impostos jsonb;      -- impostos embutidos (só o dono vê): {modo: sem|com, municipio, iss, outros}
-- modelos de laudo técnico (vistoria e solução) para usar e editar nos orçamentos
create table if not exists public.modelos_laudo (
  id        uuid primary key default gen_random_uuid(),
  titulo    text not null,
  vistoria  text,
  solucao   text,
  criado_em timestamptz not null default now()
);
alter table public.obras      add column if not exists loja_id uuid references public.lojas (id) on delete set null;
alter table public.servicos   add column if not exists criado_pelo_funcionario boolean not null default false;
-- assinatura do responsável no local (gerente da loja / cliente) ao concluir
alter table public.relatorios add column if not exists assinatura   text;
alter table public.relatorios add column if not exists assinado_por text;
alter table public.relatorios add column if not exists assinado_em  timestamptz;
-- o dono liga por serviço quando precisa da assinatura do responsável
alter table public.servicos   add column if not exists pede_assinatura boolean not null default false;
-- o cliente autorizou divulgar as fotos do serviço nas redes sociais (botão 📣 Divulgar)
alter table public.obras      add column if not exists autoriza_divulgar boolean not null default false;
-- nº do chamado do cliente (ex.: app de chamados do Supermercados BH)
alter table public.obras      add column if not exists chamado text;
alter table public.obras      add column if not exists chamado_aberto date;  -- data de abertura do chamado no portal do cliente
alter table public.obras      add column if not exists portal jsonb;         -- situação no portal (OS da AGE, valor, requisições, reprovação), lida da tela Detalhes
create index if not exists obras_chamado_idx on public.obras (chamado);

-- ---------- Serviços para prefeituras (órgãos públicos) ----------
-- Várias prefeituras; cada uma com seus contratos (planilha de preços) e as
-- ordens de serviço (OS) com nº de protocolo, fotos antes/depois, assinatura
-- do fiscal e a planilha de medição.
create table if not exists public.prefeituras (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  cnpj       text,
  cidade     text,
  uf         text default 'MG',
  contato    text,
  telefone   text,
  email      text,
  endereco   text,
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

create table if not exists public.contratos (
  id            uuid primary key default gen_random_uuid(),
  prefeitura_id uuid not null references public.prefeituras (id) on delete cascade,
  numero        text not null,
  processo      text,
  objeto        text,
  secretaria    text,
  inicio        date,
  fim           date,
  valor_total   numeric(14, 2),
  bdi           numeric(6, 2) not null default 0,
  itens         jsonb not null default '[]'::jsonb,   -- [{codigo, descricao, un, qtd, valor}]
  ativo         boolean not null default true,
  observacoes   text,
  criado_em     timestamptz not null default now()
);

create table if not exists public.medicoes (
  id             uuid primary key default gen_random_uuid(),
  numero         bigint generated always as identity unique,
  contrato_id    uuid not null references public.contratos (id) on delete cascade,
  periodo_inicio date,
  periodo_fim    date,
  obras          uuid[] not null default '{}',
  itens          jsonb not null default '[]'::jsonb,  -- [{codigo, descricao, un, qtd, valor}]
  bdi            numeric(6, 2) not null default 0,
  total          numeric(14, 2) not null default 0,
  status         text not null default 'rascunho' check (status in ('rascunho', 'enviada', 'aprovada', 'paga')),
  observacoes    text,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);

alter table public.obras add column if not exists prefeitura_id uuid references public.prefeituras (id) on delete set null;
alter table public.obras add column if not exists contrato_id   uuid references public.contratos (id) on delete set null;
alter table public.obras add column if not exists protocolo     text;   -- nº da OS / protocolo da prefeitura
alter table public.obras add column if not exists secretaria    text;
alter table public.obras add column if not exists tipo_publico  text check (tipo_publico in ('predio', 'iluminacao', 'obra'));
alter table public.obras add column if not exists referencia    text;   -- nº do poste, sala, bloco...
alter table public.obras add column if not exists fiscal        text;   -- nome do fiscal da prefeitura
alter table public.relatorios add column if not exists fotos_antes text[] not null default '{}';
-- visita só de orçamento: o serviço fica "aguardando aprovação" (não vai para Executados)
alter table public.relatorios add column if not exists orcamento boolean not null default false;
alter table public.servicos drop constraint if exists servicos_status_check;
alter table public.servicos add constraint servicos_status_check check (status in ('aberto', 'em_andamento', 'aguardando', 'concluido', 'cancelado'));
-- etapa: 'orcamento' (visita para orçar: fotos do local) ou 'servico' (executar: fecha só com foto do serviço feito)
alter table public.servicos add column if not exists etapa text;
alter table public.servicos drop constraint if exists servicos_etapa_check;
alter table public.servicos add constraint servicos_etapa_check check (etapa is null or etapa in ('orcamento', 'servico'));

-- Licitações de que a AGE participa (só o dono vê) e documentos de habilitação
create table if not exists public.licitacoes (
  id             uuid primary key default gen_random_uuid(),
  prefeitura_id  uuid references public.prefeituras (id) on delete set null,
  orgao          text not null,
  modalidade     text,
  numero         text,
  objeto         text,
  link           text,
  abertura       timestamptz,
  visita         timestamptz,
  prazo_duvidas  timestamptz,
  valor_estimado numeric(14, 2),
  bdi            numeric(6, 2) not null default 0,
  itens          jsonb not null default '[]'::jsonb,   -- planilha da proposta [{codigo, descricao, un, qtd, valor}]
  proposta       numeric(14, 2),
  validade_dias  integer not null default 60,
  prazo_execucao text,
  documentos     jsonb not null default '[]'::jsonb,   -- checklist [{nome, ok}]
  status         text not null default 'analise'
                 check (status in ('analise', 'participar', 'enviada', 'ganhou', 'perdeu', 'desistiu', 'cancelada')),
  resultado      text,
  contrato_id    uuid references public.contratos (id) on delete set null,
  observacoes    text,
  criado_em      timestamptz not null default now()
);

create table if not exists public.documentos (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  validade   date,
  link       text,
  observacao text,
  criado_em  timestamptz not null default now()
);

create index if not exists licitacoes_abertura_idx on public.licitacoes (abertura);
create index if not exists obras_pref_idx      on public.obras (prefeitura_id);
create index if not exists contratos_pref_idx  on public.contratos (prefeitura_id);
create index if not exists medicoes_contr_idx  on public.medicoes (contrato_id);

-- ---------- Veículos: placa e KM (início e fim do uso, com foto do painel e GPS) ----------
create table if not exists public.veiculos (
  id        uuid primary key default gen_random_uuid(),
  placa     text not null unique,
  modelo    text,
  ativo     boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists public.km_registros (
  id             uuid primary key default gen_random_uuid(),
  veiculo_id     uuid not null references public.veiculos (id) on delete restrict,
  funcionario_id uuid not null references public.funcionarios (id) on delete restrict,
  tipo           text not null check (tipo in ('inicio', 'fim')),
  km             integer not null check (km between 0 and 9999999),
  foto           text not null unique,
  lat            double precision,
  lng            double precision,
  precisao       double precision,
  capturado_em   timestamptz,
  criado_em      timestamptz not null default now()
);
create index if not exists km_veic_idx on public.km_registros (veiculo_id, criado_em);
create index if not exists km_func_idx on public.km_registros (funcionario_id, criado_em);

-- Pagamentos da equipe (Pix): lidos do comprovante do banco, com a imagem guardada nas fotos (pasta admin/)
create table if not exists public.pagamentos (
  id             uuid primary key default gen_random_uuid(),
  funcionario_id uuid references public.funcionarios (id) on delete set null,
  valor          numeric(12,2) not null check (valor > 0),
  pago_em        timestamptz not null,
  tipo           text not null default 'diaria',
  favorecido     text,             -- nome que aparece no comprovante
  id_transacao   text,             -- evita registrar o mesmo Pix duas vezes
  descricao      text,
  comprovante    text,             -- caminho da imagem do comprovante
  forma          text not null default 'pix',   -- pix ou especie (dinheiro)
  criado_em      timestamptz not null default now()
);
alter table public.pagamentos add column if not exists forma text not null default 'pix';
alter table public.funcionarios add column if not exists pix text;   -- chave Pix: o app reconhece os comprovantes
alter table public.funcionarios add column if not exists diaria numeric(10,2);   -- valor combinado da diária
alter table public.funcionarios add column if not exists email text;   -- e-mail do funcionário
alter table public.funcionarios add column if not exists conta_desde date;   -- o que veio antes desta data ja foi acertado: a conta de quanto falta pagar comeca nela
create unique index if not exists pagamentos_trans_idx on public.pagamentos (id_transacao) where id_transacao is not null;
create index if not exists pagamentos_func_idx on public.pagamentos (funcionario_id, pago_em);

-- Compras de material (notas e cupons): área elétrica, pintura ou dividida entre as duas (pelos itens)
create table if not exists public.compras (
  id            uuid primary key default gen_random_uuid(),
  comprado_em   date not null,
  valor         numeric(12,2) not null check (valor > 0),
  fornecedor    text,                         -- onde comprou
  area          text not null default 'eletrica' check (area in ('eletrica', 'pintura', 'dividir', 'geral')),
  obra_id       uuid references public.obras (id) on delete set null,   -- para onde foi o material
  destino       text,                         -- destino escrito (quando não é uma obra do app)
  tipo_servico  text,
  itens         jsonb not null default '[]'::jsonb,   -- [{item, qtd, un, valor, area}]
  descricao     text,
  nota          text,                         -- foto da nota (pasta admin/ das fotos)
  criado_em     timestamptz not null default now()
);
create index if not exists compras_data_idx on public.compras (comprado_em);
alter table public.compras add column if not exists cnpj text;   -- CNPJ da loja na nota: o app lembra o nome da loja
-- despesas avulsas (combustível, oficina, lanche...) e contas a pagar
alter table public.compras add column if not exists tipo text not null default 'material';   -- material ou despesa
alter table public.compras add column if not exists categoria text;                           -- combustivel, veiculo, alimentacao...
alter table public.compras add column if not exists veiculo_id uuid references public.veiculos (id) on delete set null;
alter table public.compras add column if not exists forma_pagamento text;
alter table public.compras add column if not exists pago boolean not null default true;
alter table public.compras add column if not exists arquivo_hash text;   -- SHA-256 da foto/arquivo da nota: a mesma foto não é lançada duas vezes
create index if not exists compras_hash_idx on public.compras (arquivo_hash) where arquivo_hash is not null;
alter table public.compras add column if not exists vencimento date;
alter table public.compras add column if not exists pago_em timestamptz;   -- quando a nota foi quitada
alter table public.compras drop constraint if exists compras_area_check;
alter table public.compras add constraint compras_area_check check (area in ('eletrica', 'pintura', 'dividir', 'geral'));
-- não lançar a mesma nota duas vezes: chave de acesso (NF-e/NFC-e) e número da nota
alter table public.compras add column if not exists chave text;
alter table public.compras add column if not exists numero_nota text;
create unique index if not exists compras_chave_idx on public.compras (chave) where chave is not null;

-- Fornecedores (lojas onde compra): dados da loja guardados pelo CNPJ da nota (endereço, telefone, WhatsApp, e-mail)
create table if not exists public.fornecedores (
  id            uuid primary key default gen_random_uuid(),
  cnpj          text,                         -- só os números
  nome          text not null,                -- nome usado no app (fantasia ou razão social)
  razao_social  text,
  endereco      text,
  bairro        text,
  cidade        text,
  uf            text,
  cep           text,
  telefone      text,
  whatsapp      text,
  email         text,
  obs           text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index if not exists fornecedores_cnpj_idx on public.fornecedores (cnpj) where cnpj is not null;

-- Notas de serviço: notas fiscais emitidas aos clientes (o que entra), por obra/cliente; e a obra de cada pagamento da equipe
-- (Resultado por obra = notas − materiais − mão de obra − despesas avulsas)
create table if not exists public.receitas (
  id            uuid primary key default gen_random_uuid(),
  emitida_em    date not null,
  valor         numeric(12,2) not null check (valor > 0),
  cliente       text,                         -- tomador da nota
  obra_id       uuid references public.obras (id) on delete set null,
  destino       text,                         -- obra/cliente escrito (ex.: DEVA), quando não é uma obra do app
  numero_nota   text,
  descricao     text,
  recebido      boolean not null default false,
  recebido_em   date,
  arquivo       text,                         -- foto/PDF/XML da nota (pasta admin/ das fotos)
  criado_em     timestamptz not null default now()
);
create index if not exists receitas_data_idx on public.receitas (emitida_em);
-- valor bruto, impostos retidos na nota (ISS, INSS, IR, PIS, COFINS, CSLL), imposto da empresa (DAS/Simples) e CNPJ do tomador.
-- valor = líquido recebido (bruto − retenções); ficou para a empresa = líquido − imposto da empresa
alter table public.receitas add column if not exists valor_bruto     numeric(12,2);
alter table public.receitas add column if not exists retencoes       jsonb not null default '{}'::jsonb;
alter table public.receitas add column if not exists imposto_empresa numeric(12,2);
alter table public.receitas add column if not exists tomador_cnpj    text;
-- recebimento: comprovante do depósito, valor que caiu, chave da NFS-e e recebimento avulso (serviço sem nota)
alter table public.receitas add column if not exists comprovante_receb text;
alter table public.receitas add column if not exists valor_recebido    numeric(12,2);
alter table public.receitas add column if not exists chave_nfse        text;
alter table public.receitas add column if not exists avulso            boolean not null default false;
-- a mesma NFS-e não entra duas vezes (o app também bloqueia pelo número da nota)
create unique index if not exists receitas_chave_idx on public.receitas (chave_nfse) where chave_nfse is not null;
-- o mesmo comprovante de depósito não dá baixa duas vezes: ID do Pix e "impressão digital" do arquivo
alter table public.receitas add column if not exists deposito_id   text;
alter table public.receitas add column if not exists deposito_hash text;
create index if not exists receitas_deposito_idx on public.receitas (deposito_id) where deposito_id is not null;
alter table public.pagamentos add column if not exists obra_id uuid references public.obras (id) on delete set null;
alter table public.pagamentos add column if not exists destino text;

-- Prospecção: empresas que podem virar clientes (Google Maps, lista de CNPJ, indicação), com a situação, o retorno e o histórico dos contatos
create table if not exists public.prospects (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null,
  tipo          text,                         -- galpao, industria, transportadora, supermercado, condominio, comercio, escola, outro
  origem        text,                         -- maps, cnpj, indicacao, visita, site, outro
  contato       text,                         -- pessoa
  telefone      text,
  whatsapp      text,
  email         text,
  bairro        text,
  cidade        text,
  endereco      text,
  obs           text,
  situacao      text not null default 'a_contatar' check (situacao in ('a_contatar', 'contatado', 'orcamento', 'fechou', 'nao_quer')),
  retorno_em    date,                         -- quando falar de novo
  contatado_em  timestamptz,
  historico     jsonb not null default '[]'::jsonb,   -- [{em, txt}]
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists prospects_retorno_idx on public.prospects (retorno_em);

-- 💲 Tabela de preços dos serviços (elétrica e pintura): o dono acrescenta e edita; aparece como sugestão nos orçamentos
create table if not exists public.precos (
  id            uuid primary key default gen_random_uuid(),
  categoria     text not null check (categoria in ('eletrica', 'pintura')),
  grupo         text,                         -- ex.: Tomadas e interruptores, Alvenarias e paredes
  descricao     text not null,
  un            text not null default 'un',
  valor         numeric(12, 2),               -- preço usado no orçamento (vazio = a definir)
  valor_min     numeric(12, 2),               -- faixa de referência (ex.: tabela ABRAPP)
  valor_max     numeric(12, 2),
  obs           text,
  fonte         text,                         -- AGE, ABRAPP 2026...
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists precos_cat_idx on public.precos (categoria, grupo);

-- 📈 Histórico de preços dos materiais: cada preço de loja lido (orçamento da loja ou nota) fica guardado com a loja e a data,
-- para comparar e saber quanto custou da última vez. Lançar o mesmo orçamento de novo não repete (índice único).
create table if not exists public.precos_historico (
  id         uuid primary key default gen_random_uuid(),
  categoria  text not null default 'eletrica',
  descricao  text not null,
  chave      text not null,                    -- nome sem acento/maiúsculas (para achar o mesmo material)
  un         text,
  valor      numeric(12, 2) not null check (valor > 0),   -- preço unitário da loja
  loja       text not null default '',
  cnpj       text,
  data       date not null default current_date,
  origem     text not null default 'orcamento_loja',     -- orcamento_loja, nota
  documento  text,                             -- nº do orçamento da loja
  criado_em  timestamptz not null default now()
);
create unique index if not exists precos_hist_unico on public.precos_historico (chave, loja, data, valor);
create index if not exists precos_hist_chave_idx on public.precos_historico (chave, data desc);

-- 🏪 Orçamentos das lojas: cada orçamento lançado fica separado (loja, nº, data, validade, itens e o arquivo) para conferir os preços
create table if not exists public.orcamentos_loja (
  id         uuid primary key default gen_random_uuid(),
  loja       text not null default '',
  cnpj       text,
  numero     text,
  data       date not null default current_date,
  validade   date,
  area       text,
  total      numeric(12, 2),
  itens      jsonb not null default '[]'::jsonb,   -- [{descricao, qtd, un, unit, valor, novo}] (novo = não tinha no acervo)
  arquivo    text,                                 -- PDF ou foto no Storage (bucket fotos)
  obs        text,
  criado_em  timestamptz not null default now()
);
create index if not exists orcamentos_loja_data_idx on public.orcamentos_loja (data desc);
-- não aceita o mesmo orçamento duas vezes: mesmo arquivo (impressão digital), mesma chave da NF-e ou mesma loja + nº
alter table public.orcamentos_loja add column if not exists arquivo_hash text;   -- SHA-256 do arquivo
alter table public.orcamentos_loja add column if not exists chave text;          -- chave de 44 dígitos (XML da nota)
create unique index if not exists orcamentos_loja_hash_idx on public.orcamentos_loja (arquivo_hash) where arquivo_hash is not null;
create unique index if not exists orcamentos_loja_chave_idx on public.orcamentos_loja (chave) where chave is not null;
create unique index if not exists orcamentos_loja_num_idx on public.orcamentos_loja
  ((coalesce(nullif(regexp_replace(coalesce(cnpj, ''), '\D', '', 'g'), ''), lower(trim(loja)))), numero) where numero is not null;

-- 👷 Candidatos a vaga (formulário "Trabalhe com a gente" do site): o site só envia pela função enviar_candidatura; só você lê
create table if not exists public.candidatos (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,
  whatsapp        text not null,
  cidade          text,
  funcoes         text[] not null default '{}',   -- pintor, ajudante_pintura, eletricista, ajudante_eletrica, cordeiro, limpeza_vidros
  experiencia     text,
  nrs             text[] not null default '{}',   -- nr35, nr10, nr18
  disponibilidade text,
  obs             text,
  situacao        text not null default 'novo' check (situacao in ('novo', 'contato', 'entrevista', 'contratado', 'descartado')),
  notas           text,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);
create index if not exists candidatos_data_idx on public.candidatos (criado_em desc);

-- rotas montadas no painel (paradas em ordem, com nome/endereço/coordenadas copiados da loja)
create table if not exists public.rotas (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null,
  data           date,
  funcionario_id uuid references public.funcionarios (id) on delete set null,
  partida        jsonb,
  paradas        jsonb not null default '[]'::jsonb,
  km             numeric(10, 1),
  criado_em      timestamptz not null default now()
);

create index if not exists lojas_cidade_idx  on public.lojas (cidade);
create index if not exists obras_loja_idx    on public.obras (loja_id);
create index if not exists rotas_func_idx    on public.rotas (funcionario_id, data);

create index if not exists pontos_func_data_idx on public.pontos (funcionario_id, criado_em);
create index if not exists pontos_data_idx      on public.pontos (criado_em);
create index if not exists pontos_servico_idx   on public.pontos (servico_id);
create index if not exists servicos_func_idx    on public.servicos (funcionario_id);
create index if not exists servicos_obra_idx    on public.servicos (obra_id);
create index if not exists relatorios_serv_idx  on public.relatorios (servico_id);

create or replace function public._tocar_atualizado_em() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists orcamentos_atualizado_em on public.orcamentos;
create trigger orcamentos_atualizado_em before update on public.orcamentos
  for each row execute function public._tocar_atualizado_em();

drop trigger if exists medicoes_atualizado_em on public.medicoes;
create trigger medicoes_atualizado_em before update on public.medicoes
  for each row execute function public._tocar_atualizado_em();

-- ---------- Quem é administrador ----------

-- Admin = o USUÁRIO logado (auth.uid()) cujo e-mail, confirmado, está em public.admins.
-- Antes valia só o e-mail do login: um login apagado (ou outra conta com o mesmo e-mail) continuava admin.
-- Antes de rodar, confira que o seu login aparece com e-mail confirmado (senão o painel fecha para você):
--   select a.email, u.id, u.email_confirmed_at from public.admins a left join auth.users u on lower(u.email) = lower(a.email);
create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins a join auth.users u on lower(u.email) = lower(a.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;

create or replace function public.token_valido(p_token text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.funcionarios where token = p_token and ativo);
$$;

-- áreas de serviço do orçamento (além de Elétrica, Pintura e Elétrica e pintura, que são fixas): o dono acrescenta, renomeia e tira
create table if not exists public.areas_orcamento (
  id        uuid primary key default gen_random_uuid(),
  chave     text not null unique check (chave ~ '^[a-z0-9_]{1,40}$'),
  nome      text not null check (length(trim(nome)) between 1 and 60),
  ordem     integer not null default 100,
  criado_em timestamptz not null default now()
);
-- só na primeira vez (tabela vazia): Manutenção, TI, Câmeras e Interfones
insert into public.areas_orcamento (chave, nome, ordem)
select v.chave, v.nome, v.ordem from (values ('manutencao', 'Manutenção', 10), ('ti', 'TI', 20), ('cameras', 'Câmeras', 30), ('interfones', 'Interfones', 40)) as v(chave, nome, ordem)
where not exists (select 1 from public.areas_orcamento);

-- 🤝 parceiros: contatos e informações de quem trabalha com a AGE (eletricista, pintor, engenheiro, TI, fornecedor...) para mandar documentos e projetos
create table if not exists public.parceiros (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(trim(nome)) between 1 and 160),
  empresa       text check (empresa is null or length(empresa) <= 160),
  tipo          text check (tipo is null or length(tipo) <= 60),
  whatsapp      text check (whatsapp is null or length(whatsapp) <= 40),
  telefone      text check (telefone is null or length(telefone) <= 40),
  email         text check (email is null or length(email) <= 200),
  cidade        text check (cidade is null or length(cidade) <= 100),
  endereco      text check (endereco is null or length(endereco) <= 300),
  obs           text check (obs is null or length(obs) <= 3000),
  ativo         boolean not null default true,
  ultimo_envio  timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.parceiros add column if not exists cnpj text check (cnpj is null or length(cnpj) <= 20);
create index if not exists parceiros_nome_idx on public.parceiros (lower(nome));
drop trigger if exists parceiros_atualizado_em on public.parceiros;
create trigger parceiros_atualizado_em before update on public.parceiros
  for each row execute function public._tocar_atualizado_em();

-- 🤝 funções dos parceiros (Eletricista, Pintor...): lista que você acrescenta, renomeia e tira no painel
create table if not exists public.parceiros_tipos (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null check (length(trim(nome)) between 1 and 60),
  ordem     integer not null default 100,
  criado_em timestamptz not null default now()
);
create unique index if not exists parceiros_tipos_nome_idx on public.parceiros_tipos (lower(trim(nome)));
-- só na primeira vez (tabela vazia): funções iniciais
insert into public.parceiros_tipos (nome, ordem)
select v.nome, v.ordem from (values ('Eletricista', 1), ('Pintor', 2), ('Engenheiro / Arquiteto', 3), ('TI e câmeras', 4),
                                    ('Fornecedor', 5), ('Cliente parceiro', 6), ('Outro', 7)) as v(nome, ordem)
where not exists (select 1 from public.parceiros_tipos);

-- 🗑 lixeira: cópia do que você apaga (orçamentos, parceiros, prospecção, fornecedores, pagamentos, compras, notas e modelos de laudo), por 30 dias
create table if not exists public.lixeira (
  id          uuid primary key default gen_random_uuid(),
  tabela      text not null check (length(tabela) between 1 and 60),
  registro_id text not null,
  titulo      text,
  dados       jsonb not null,
  apagado_em  timestamptz not null default now()
);
create index if not exists lixeira_apagado_idx on public.lixeira (apagado_em desc);
-- devolve o item da lixeira ao lugar de origem (inclusive o número do orçamento, que o app não consegue gravar sozinho)
create or replace function public.lixeira_restaurar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.lixeira;
begin
  if not public.eh_admin() then raise exception 'sem permissão'; end if;
  select * into r from public.lixeira where id = p_id;
  if not found then raise exception 'item não está na lixeira'; end if;
  if r.tabela not in ('orcamentos', 'parceiros', 'prospects', 'fornecedores', 'pagamentos', 'compras', 'receitas', 'modelos_laudo') then
    raise exception 'tabela não permitida';
  end if;
  execute format('insert into public.%I overriding system value select * from jsonb_populate_record(null::public.%I, $1)', r.tabela, r.tabela) using r.dados;
  delete from public.lixeira where id = p_id;
end;
$$;
revoke execute on function public.lixeira_restaurar(uuid) from public, anon;
grant execute on function public.lixeira_restaurar(uuid) to authenticated;

-- 👔 sócios: serviços fechados por cada sócio, o que ele tem a receber e os repasses (Pix/extrato) já feitos a ele ou a contas ligadas (ex.: esposa)
create table if not exists public.socios (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null check (length(trim(nome)) between 1 and 160),
  doc          text check (doc is null or length(doc) <= 30),             -- CPF
  percentual   numeric(5,2) not null default 0 check (percentual between 0 and 100),   -- parte do sócio nos serviços fechados
  relacionados jsonb not null default '[]'::jsonb,                          -- outras contas que contam para ele: [{nome, doc}]
  obs          text check (obs is null or length(obs) <= 2000),
  ativo        boolean not null default true,
  criado_em    timestamptz not null default now()
);
create table if not exists public.socio_servicos (
  id          uuid primary key default gen_random_uuid(),
  socio_id    uuid not null references public.socios (id) on delete cascade,
  data        date not null,
  cliente     text check (cliente is null or length(cliente) <= 200),
  descricao   text check (descricao is null or length(descricao) <= 1000),
  valor       numeric(12,2) not null check (valor > 0),
  percentual  numeric(5,2) check (percentual is null or percentual between 0 and 100),   -- vazio = o do sócio
  receita_id  uuid references public.receitas (id) on delete set null,                   -- nota de serviço ligada (opcional)
  criado_em   timestamptz not null default now()
);
create table if not exists public.socio_repasses (
  id            uuid primary key default gen_random_uuid(),
  socio_id      uuid not null references public.socios (id) on delete cascade,
  pago_em       timestamptz not null,
  valor         numeric(12,2) not null check (valor > 0),
  tipo          text not null default 'repasse' check (tipo in ('repasse', 'aporte')),   -- repasse: a empresa pagou ao sócio; aporte: o sócio pagou algo da empresa com o dinheiro dele
  favorecido    text check (favorecido is null or length(favorecido) <= 200),
  descricao     text check (descricao is null or length(descricao) <= 1000),
  id_transacao  text,
  comprovante   text,
  criado_em     timestamptz not null default now()
);
create unique index if not exists socio_repasses_trans_idx on public.socio_repasses (id_transacao) where id_transacao is not null;
create index if not exists socio_servicos_socio_idx on public.socio_servicos (socio_id, data);
create index if not exists socio_repasses_socio_idx on public.socio_repasses (socio_id, pago_em);

-- 📑 propostas prontas: orçamentos técnicos já escritos (cliente, texto do serviço, itens e valores) para guardar, editar e carregar no orçamento do app
create table if not exists public.propostas (
  id            uuid primary key default gen_random_uuid(),
  titulo        text not null default '' check (length(titulo) <= 300),   -- "SERVIÇO: ..." da proposta
  cliente       text,
  documento     text,                                -- CNPJ ou CPF do cliente
  telefone      text,
  email         text,
  endereco      text,
  categoria     text,                                -- eletrica | pintura
  data          date not null default current_date,  -- data da proposta
  introducao    text,                                -- objetivo e apresentação (vai no laudo, "vistoria")
  escopo        text,                                -- procedimento técnico (vai no laudo, "solução")
  itens         jsonb not null default '[]'::jsonb,  -- [{descricao, qtd, un, valor}]
  total         numeric(12, 2),
  condicoes     text,                                -- condição / observação (vai nas observações do orçamento)
  arquivo       text,                                -- PDF original no Storage (bucket fotos)
  arquivo_hash  text,                                -- SHA-256 do PDF: o mesmo arquivo não entra duas vezes
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint propostas_itens check (jsonb_typeof(itens) = 'array' and jsonb_array_length(itens) <= 200)
);
create index if not exists propostas_data_idx on public.propostas (data desc);
create unique index if not exists propostas_hash_idx on public.propostas (arquivo_hash) where arquivo_hash is not null;
drop trigger if exists propostas_atualizado_em on public.propostas;
create trigger propostas_atualizado_em before update on public.propostas
  for each row execute function public._tocar_atualizado_em();

-- Fluxo de caixa projetado: saldo do banco e entradas/saídas previstas que você lança (contas fixas, parcelamento, combinados)
create table if not exists public.fluxo_previsto (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null check (tipo in ('entrada', 'saida', 'saldo')),
  data        date not null,
  valor       numeric(12,2) not null check (tipo = 'saldo' or valor > 0),   -- o saldo do banco pode ser negativo
  descricao   text,
  recorrencia text check (recorrencia in ('semanal', 'quinzenal', 'mensal')),   -- vazio = acontece uma vez
  ate         date,                      -- até quando repete (opcional)
  baixado     boolean not null default false,   -- já foi feito (some da projeção)
  criado_em   timestamptz not null default now()
);
create index if not exists fluxo_previsto_data_idx on public.fluxo_previsto (data);

-- Propostas de projeto (SPDA, aterramento, unifilar): cada proposta salva com todos os campos da tela, para abrir, editar ou usar como modelo
create table if not exists public.propostas_projeto (
  id            uuid primary key default gen_random_uuid(),
  cliente       text not null,
  valor         numeric(12,2),
  campos        jsonb not null default '{}'::jsonb,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists propostas_projeto_data_idx on public.propostas_projeto (atualizado_em desc);

-- Dados da empresa (CNPJ, inscricoes, endereco, banco, contador...): um lugar so para consultar e copiar. Nao guardar senhas.
create table if not exists public.empresa_dados (
  id            uuid primary key default gen_random_uuid(),
  grupo         text not null default 'Outros',
  rotulo        text not null,
  valor         text,
  ordem         integer not null default 100,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index if not exists empresa_dados_uniq on public.empresa_dados (grupo, rotulo);

-- Juntar dois cadastros do mesmo funcionario: passa ponto, relatorios, pagamentos, rotas, servicos e km para o que fica e apaga o repetido (so o dono).
create or replace function public.juntar_funcionarios(p_de uuid, p_para uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_p int; n_r int; n_k int; n_g int; n_t int; n_s int;
begin
  if not public.eh_admin() then raise exception 'Sem permissao.'; end if;
  if p_de is null or p_para is null or p_de = p_para then raise exception 'Escolha dois cadastros diferentes.'; end if;
  if not exists (select 1 from public.funcionarios where id = p_de) or not exists (select 1 from public.funcionarios where id = p_para) then raise exception 'Funcionario nao encontrado.'; end if;
  update public.pontos set funcionario_id = p_para where funcionario_id = p_de;       get diagnostics n_p = row_count;
  update public.relatorios set funcionario_id = p_para where funcionario_id = p_de;   get diagnostics n_r = row_count;
  update public.km_registros set funcionario_id = p_para where funcionario_id = p_de; get diagnostics n_k = row_count;
  update public.pagamentos set funcionario_id = p_para where funcionario_id = p_de;   get diagnostics n_g = row_count;
  update public.rotas set funcionario_id = p_para where funcionario_id = p_de;        get diagnostics n_t = row_count;
  update public.servicos set funcionario_id = p_para where funcionario_id = p_de;     get diagnostics n_s = row_count;
  -- o que estiver vazio no cadastro que fica e existir no repetido, preenche
  update public.funcionarios f set
    telefone = coalesce(f.telefone, d.telefone), pix = coalesce(f.pix, d.pix), email = coalesce(f.email, d.email), diaria = coalesce(f.diaria, d.diaria)
  from public.funcionarios d where f.id = p_para and d.id = p_de;
  delete from public.funcionarios where id = p_de;
  return jsonb_build_object('pontos', n_p, 'relatorios', n_r, 'km', n_k, 'pagamentos', n_g, 'rotas', n_t, 'servicos', n_s);
end $$;
revoke execute on function public.juntar_funcionarios(uuid, uuid) from public, anon;
grant execute on function public.juntar_funcionarios(uuid, uuid) to authenticated;

-- ---------- Regras de acesso (RLS) ----------

alter table public.admins enable row level security;
drop policy if exists admin_le on public.admins;
create policy admin_le on public.admins for select to authenticated using (public.eh_admin());

-- 👥 clientes: ficha de cada cliente (data em que passou a ser cliente e tipos de serviço, que você edita na aba Clientes)
create table if not exists public.clientes_ficha (
  chave         text primary key check (length(chave) between 1 and 200),
  nome          text not null check (length(trim(nome)) between 1 and 200),
  telefone      text check (telefone is null or length(telefone) <= 40),
  cadastrado_em date,
  tipos         jsonb,
  obs           text check (obs is null or length(obs) <= 3000),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.clientes_ficha add column if not exists endereco text check (endereco is null or length(endereco) <= 300);   -- endereço do cliente (mapa do Google)
alter table public.clientes_ficha add column if not exists oculto boolean not null default false;   -- true = apagado da lista de Clientes (os serviços e orçamentos continuam)
alter table public.clientes_ficha add column if not exists email text check (email is null or length(email) <= 200);   -- e-mail do cliente (vem dos orçamentos)
alter table public.clientes_ficha add column if not exists documento text check (documento is null or length(documento) <= 20);   -- CPF/CNPJ do cliente (só números)
alter table public.clientes_ficha add column if not exists nota_fiscal jsonb;   -- dados para nota fiscal (razão social, CEP, logradouro, número, complemento, bairro, cidade, e-mail, fone)

-- 🧾 impostos e dívidas da firma: cada parcelamento (ou dívida avulsa) com as suas parcelas, o que já foi pago e o que falta
create table if not exists public.impostos_parcelamentos (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(trim(nome)) between 1 and 200),
  orgao         text check (orgao is null or length(orgao) <= 120),
  numero        text check (numero is null or length(numero) <= 80),
  tipo          text not null default 'parcelamento' check (tipo in ('parcelamento', 'avulsa')),
  valor_total   numeric(12, 2) not null default 0 check (valor_total >= 0),
  principal     numeric(12, 2),
  multa         numeric(12, 2),
  juros         numeric(12, 2),
  n_parcelas    integer check (n_parcelas is null or n_parcelas between 1 and 200),   -- total contratado (pode ser maior que as parcelas já cadastradas)
  detalhes      jsonb,                                                                 -- composição da dívida (períodos, tributos...)
  obs           text check (obs is null or length(obs) <= 3000),
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create table if not exists public.impostos_parcelas (
  id               uuid primary key default gen_random_uuid(),
  parcelamento_id  uuid not null references public.impostos_parcelamentos (id) on delete cascade,
  numero           integer not null check (numero >= 1),
  vencimento       date not null,
  valor            numeric(12, 2) not null check (valor >= 0),
  pago_em          date,
  valor_pago       numeric(12, 2),
  lembrete_enviado date,            -- dia em que o aviso foi mandado no Telegram
  obs              text check (obs is null or length(obs) <= 500),
  unique (parcelamento_id, numero)
);
alter table public.impostos_parcelas add column if not exists forma text check (forma is null or length(forma) <= 40);   -- como foi paga: Pix, boleto, débito automático...
alter table public.impostos_parcelas add column if not exists documento text check (documento is null or length(documento) <= 60);   -- nº da guia (DAS) para casar com o comprovante
-- comprovantes de pagamento já lidos: o mesmo arquivo, a mesma autenticação ou o mesmo documento nunca valem duas vezes
create table if not exists public.impostos_comprovantes (
  id            uuid primary key default gen_random_uuid(),
  parcela_id    uuid references public.impostos_parcelas (id) on delete set null,
  arquivo_hash  text,        -- impressão digital (SHA-256) do arquivo
  identificador text,        -- nº do documento pago, como vem no comprovante
  autenticacao  text,
  valor         numeric(12, 2),
  pago_em       date,
  hora          text,
  lido_em       timestamptz not null default now()
);
create unique index if not exists impostos_comprov_hash_idx on public.impostos_comprovantes (arquivo_hash) where arquivo_hash is not null;
create unique index if not exists impostos_comprov_aut_idx on public.impostos_comprovantes (autenticacao) where autenticacao is not null;
create unique index if not exists impostos_comprov_ident_idx on public.impostos_comprovantes (identificador) where identificador is not null;
create index if not exists impostos_parcelas_venc_idx on public.impostos_parcelas (vencimento) where pago_em is null;

-- 💼 serviços fechados com cada parceiro: o que foi combinado, o valor e os pagamentos (entrada, adiantamento, restante) com data e horário
create table if not exists public.parceiro_servicos (
  id            uuid primary key default gen_random_uuid(),
  parceiro_id   uuid not null references public.parceiros (id) on delete cascade,
  descricao     text not null check (length(trim(descricao)) between 1 and 300),
  valor_total   numeric(12, 2) not null default 0 check (valor_total >= 0),
  fechado_em    date,
  status        text not null default 'aberto' check (status in ('aberto', 'concluido', 'cancelado')),
  obs           text check (obs is null or length(obs) <= 3000),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create table if not exists public.parceiro_pagamentos (
  id         uuid primary key default gen_random_uuid(),
  servico_id uuid not null references public.parceiro_servicos (id) on delete cascade,
  tipo       text not null default 'parcela' check (tipo in ('entrada', 'adiantamento', 'restante', 'parcela')),
  valor      numeric(12, 2) not null check (valor >= 0),
  data       date,
  hora       time,
  pago_em    date,
  obs        text check (obs is null or length(obs) <= 500),
  criado_em  timestamptz not null default now()
);
create index if not exists parceiro_servicos_parc_idx on public.parceiro_servicos (parceiro_id);
create index if not exists parceiro_pagamentos_serv_idx on public.parceiro_pagamentos (servico_id);

alter table public.parceiro_servicos add column if not exists itens jsonb not null default '[]'::jsonb;   -- linhas do serviço/mão de obra do parceiro: [{descricao, valor}]
alter table public.parceiro_servicos add column if not exists orcamento_id uuid references public.orcamentos (id) on delete set null;   -- orçamento de onde veio
create unique index if not exists parceiro_servicos_orc_idx on public.parceiro_servicos (orcamento_id, parceiro_id) where orcamento_id is not null;

-- 🚗 impostos dos veículos (IPVA, licenciamento, seguro obrigatório, multas) usam as mesmas tabelas, ligados ao veículo
alter table public.impostos_parcelamentos add column if not exists veiculo_id uuid references public.veiculos (id) on delete set null;
alter table public.impostos_parcelamentos add column if not exists categoria text check (categoria is null or length(categoria) <= 60);
alter table public.impostos_parcelamentos drop constraint if exists impostos_parcelamentos_tipo_check;
alter table public.impostos_parcelamentos add constraint impostos_parcelamentos_tipo_check check (tipo in ('parcelamento', 'avulsa', 'veiculo'));

-- 🔔 lembrete no Telegram: uma rotina diária (GitHub Actions) pergunta ao banco o que vence em poucos dias.
-- Ela se identifica com uma chave sua (tabela abaixo, que só você lê); sem a chave o banco não responde.
create table if not exists public.lembrete_config (
  id         boolean primary key default true check (id),
  chave      text not null check (length(chave) >= 32),
  dias_antes integer not null default 2 check (dias_antes between 0 and 30)
);
create or replace function public.lembretes_impostos(p_chave text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date; cfg public.lembrete_config; r jsonb;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', d.nome, 'orgao', d.orgao, 'numero', p.numero, 'total', d.n_parcelas,
           'vencimento', p.vencimento, 'valor', p.valor, 'dias', p.vencimento - hoje) order by p.vencimento, d.nome), '[]'::jsonb) into r
    from public.impostos_parcelas p join public.impostos_parcelamentos d on d.id = p.parcelamento_id
   where d.ativo and p.pago_em is null and p.lembrete_enviado is null and p.vencimento <= hoje + cfg.dias_antes;
  return r;
end $$;
create or replace function public.lembrete_marcar(p_chave text, p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare cfg public.lembrete_config; n integer;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  update public.impostos_parcelas set lembrete_enviado = (now() at time zone 'America/Sao_Paulo')::date where id = any (p_ids) and pago_em is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.lembretes_impostos(text) from public;
revoke execute on function public.lembrete_marcar(text, uuid[]) from public;
grant execute on function public.lembretes_impostos(text) to anon, authenticated;
grant execute on function public.lembrete_marcar(text, uuid[]) to anon, authenticated;

-- 🧰 ferramentas: lista geral (catálogo) e o que foi entregue a cada funcionário (com termo para imprimir e assinar)
create table if not exists public.ferramentas_catalogo (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null check (length(trim(nome)) between 1 and 160),
  categoria text check (categoria is null or length(categoria) <= 60),
  criado_em timestamptz not null default now()
);
create table if not exists public.ferramentas_entregas (
  id             uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.funcionarios (id) on delete cascade,
  nome           text not null default '' check (length(nome) <= 160),
  qtd            integer not null default 1 check (qtd between 0 and 9999),
  serie          text check (serie is null or length(serie) <= 60),
  estado         text check (estado is null or length(estado) <= 30),
  entregue_em    date,
  devolvido_em   date,
  obs            text check (obs is null or length(obs) <= 500),
  criado_em      timestamptz not null default now()
);
create index if not exists ferramentas_entregas_func_idx on public.ferramentas_entregas (funcionario_id);

-- 📅 agenda: compromissos (visitas, reuniões, prazos...) do calendário do painel
create table if not exists public.agenda_eventos (
  id             uuid primary key default gen_random_uuid(),
  titulo         text not null check (length(trim(titulo)) between 1 and 200),
  tipo           text not null default 'outro' check (tipo in ('visita', 'reuniao', 'servico', 'prazo', 'lembrete', 'outro')),
  data           date not null,
  hora_ini       time,
  hora_fim       time,
  onde           text check (onde is null or length(onde) <= 200),
  funcionario_id uuid references public.funcionarios (id) on delete set null,
  obs            text check (obs is null or length(obs) <= 2000),
  feito          boolean not null default false,
  criado_em      timestamptz not null default now()
);
create index if not exists agenda_eventos_data_idx on public.agenda_eventos (data);

-- 🔔 aviso dos compromissos no Telegram (mesma chave do lembrete de impostos; rotina do GitHub a cada 30 minutos)
alter table public.agenda_eventos add column if not exists avisar_min integer check (avisar_min is null or avisar_min between 0 and 10080);   -- minutos antes do horário; vazio = não avisar
alter table public.agenda_eventos add column if not exists lembrete_enviado timestamptz;
create or replace function public.lembretes_agenda(p_chave text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare agora timestamp := (now() at time zone 'America/Sao_Paulo'); cfg public.lembrete_config; r jsonb;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'titulo', e.titulo, 'tipo', e.tipo, 'data', e.data, 'hora', to_char(e.hora_ini, 'HH24:MI'),
           'onde', e.onde, 'obs', e.obs, 'minutos', round(extract(epoch from ((e.data + coalesce(e.hora_ini, time '08:00')) - agora)) / 60)) order by e.data, e.hora_ini), '[]'::jsonb) into r
    from public.agenda_eventos e
   where not e.feito and e.avisar_min is not null and e.lembrete_enviado is null
     and agora >= (e.data + coalesce(e.hora_ini, time '08:00')) - make_interval(mins => e.avisar_min)
     and agora <= (e.data + coalesce(e.hora_ini, time '08:00')) + interval '3 hours';
  return r;
end $$;
create or replace function public.lembrete_agenda_marcar(p_chave text, p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare cfg public.lembrete_config; n integer;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  update public.agenda_eventos set lembrete_enviado = now() where id = any (p_ids);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.lembretes_agenda(text) from public;
revoke execute on function public.lembrete_agenda_marcar(text, uuid[]) from public;
grant execute on function public.lembretes_agenda(text) to anon, authenticated;
grant execute on function public.lembrete_agenda_marcar(text, uuid[]) to anon, authenticated;

-- 🧮 calculadora de mão de obra: cotações salvas sozinhas (valores para referência)
create table if not exists public.calc_cotacoes (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null default '' check (length(nome) <= 200),
  categoria     text check (categoria is null or length(categoria) <= 20),
  linhas        jsonb not null default '[]'::jsonb,
  orc           jsonb,
  total         numeric(12, 2) not null default 0,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- 📜 contratos de serviço: modelos preenchidos com os dados do cliente/orçamento, texto editável e situação
create table if not exists public.contratos_servico (
  id            uuid primary key default gen_random_uuid(),
  modelo        text not null check (length(modelo) <= 40),
  titulo        text not null default '' check (length(titulo) <= 300),
  cliente       text check (cliente is null or length(cliente) <= 200),
  valor         numeric(12, 2),
  status        text not null default 'rascunho' check (status in ('rascunho', 'pre_aprovado', 'enviado', 'assinado', 'encerrado')),
  dados         jsonb not null default '{}'::jsonb,
  texto         text not null default '',
  orcamento_id  uuid references public.orcamentos (id) on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.contratos_servico drop constraint if exists contratos_servico_status_check;   -- inclui a situação "pré-aprovado" em tabelas já criadas
alter table public.contratos_servico add constraint contratos_servico_status_check check (status in ('rascunho', 'pre_aprovado', 'enviado', 'assinado', 'encerrado'));

-- 🔔 avisos dos serviços no Telegram: resumo do dia (7h) e aviso na véspera (18h) dos serviços com data prevista.
-- Usam a mesma chave do lembrete de impostos (tabela lembrete_config). "aviso_data" guarda a data prevista que já foi avisada:
-- se você mudar a data do serviço, ele é avisado de novo.
alter table public.servicos add column if not exists aviso_data date;

create or replace function public.resumo_diario(p_chave text, p_agora timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare hoje date := (p_agora at time zone 'America/Sao_Paulo')::date; cfg public.lembrete_config; r jsonb;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  select jsonb_build_object(
    'hoje', hoje,
    'servicos', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'cliente', o.cliente, 'endereco', o.endereco, 'descricao', s.descricao, 'categoria', s.categoria,
                'status', s.status, 'funcionario', f.nome, 'data', s.data_prevista) order by f.nome nulls last, o.cliente)
              from public.servicos s join public.obras o on o.id = s.obra_id left join public.funcionarios f on f.id = s.funcionario_id
             where s.data_prevista = hoje and s.status in ('aberto', 'em_andamento', 'aguardando')), '[]'::jsonb),
    'atrasados', coalesce((select jsonb_agg(jsonb_build_object('cliente', o.cliente, 'descricao', s.descricao, 'funcionario', f.nome, 'data', s.data_prevista) order by s.data_prevista, o.cliente)
              from public.servicos s join public.obras o on o.id = s.obra_id left join public.funcionarios f on f.id = s.funcionario_id
             where s.data_prevista < hoje and s.data_prevista >= hoje - 30 and s.status in ('aberto', 'em_andamento', 'aguardando')), '[]'::jsonb),
    'compromissos', coalesce((select jsonb_agg(jsonb_build_object('titulo', e.titulo, 'tipo', e.tipo, 'hora', to_char(e.hora_ini, 'HH24:MI'), 'onde', e.onde, 'responsavel', f2.nome) order by e.hora_ini nulls first, e.titulo)
              from public.agenda_eventos e left join public.funcionarios f2 on f2.id = e.funcionario_id
             where e.data = hoje and not e.feito), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- serviços para avisar: os de amanhã a partir das 18h e os de hoje a partir das 8h que ainda não foram avisados (ex.: marcados depois do resumo)
create or replace function public.lembretes_servicos(p_chave text, p_agora timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare hoje date := (p_agora at time zone 'America/Sao_Paulo')::date; hora integer := extract(hour from (p_agora at time zone 'America/Sao_Paulo'))::integer; cfg public.lembrete_config; r jsonb;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'cliente', o.cliente, 'endereco', o.endereco, 'descricao', s.descricao, 'categoria', s.categoria, 'status', s.status,
           'funcionario', f.nome, 'data', s.data_prevista, 'dia', case when s.data_prevista = hoje then 'hoje' else 'amanha' end) order by s.data_prevista, f.nome nulls last, o.cliente), '[]'::jsonb) into r
    from public.servicos s join public.obras o on o.id = s.obra_id left join public.funcionarios f on f.id = s.funcionario_id
   where s.status in ('aberto', 'em_andamento', 'aguardando') and s.aviso_data is distinct from s.data_prevista
     and ((s.data_prevista = hoje + 1 and hora >= 18) or (s.data_prevista = hoje and hora >= 8));
  return r;
end $$;

create or replace function public.servicos_avisados(p_chave text, p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare cfg public.lembrete_config; n integer;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  update public.servicos set aviso_data = data_prevista where id = any (p_ids);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.resumo_diario(text, timestamptz) from public;
revoke execute on function public.lembretes_servicos(text, timestamptz) from public;
revoke execute on function public.servicos_avisados(text, uuid[]) from public;
grant execute on function public.resumo_diario(text, timestamptz) to anon, authenticated;
grant execute on function public.lembretes_servicos(text, timestamptz) to anon, authenticated;
grant execute on function public.servicos_avisados(text, uuid[]) to anon, authenticated;

-- 📈 custo de obras: custo real de cada obra (equipe, etapas e dias, outros custos) para tirar médias e orçar as próximas
create table if not exists public.obras_custos (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null default '' check (length(nome) <= 200),
  status        text not null default 'andamento' check (status in ('andamento', 'concluida')),
  dados         jsonb not null default '{}'::jsonb,
  total         numeric(14, 2) not null default 0,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- 🏠 contas de casa: contas fixas (modelos) e os lançamentos de cada mês, com vencimento, pagamento e aviso no Telegram
create table if not exists public.contas_casa_modelos (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null check (length(trim(nome)) between 1 and 120),
  categoria   text check (categoria is null or length(categoria) <= 60),
  pessoa      text not null default 'eu' check (pessoa in ('eu', 'elaine', 'casa')),   -- de quem é a conta
  valor       numeric(12, 2) not null default 0 check (valor >= 0),
  dia         integer not null check (dia between 1 and 31),
  mes         integer check (mes is null or mes between 1 and 12),
  recorrencia text not null default 'mensal' check (recorrencia in ('mensal', 'anual')),
  avisar_dias integer not null default 3 check (avisar_dias between 0 and 30),
  ativo       boolean not null default true,
  obs         text check (obs is null or length(obs) <= 1000),
  criado_em   timestamptz not null default now()
);
create table if not exists public.contas_casa (
  id            uuid primary key default gen_random_uuid(),
  modelo_id     uuid references public.contas_casa_modelos (id) on delete set null,
  nome          text not null check (length(trim(nome)) between 1 and 120),
  categoria     text check (categoria is null or length(categoria) <= 60),
  pessoa        text not null default 'eu' check (pessoa in ('eu', 'elaine', 'casa')),   -- de quem é a conta
  valor         numeric(12, 2) not null default 0 check (valor >= 0),
  vencimento    date not null,
  pago_em       date,
  valor_pago    numeric(12, 2) check (valor_pago is null or valor_pago >= 0),
  avisar_dias   integer not null default 3 check (avisar_dias between 0 and 30),
  aviso_antes   date,          -- dia em que o aviso "vence em breve" foi mandado
  aviso_hoje    date,          -- dia em que o aviso "vence hoje" foi mandado
  aviso_atraso  date,          -- último dia em que o aviso de atraso foi mandado
  parcela_n     integer,
  parcela_total integer,
  obs           text check (obs is null or length(obs) <= 1000),
  criado_em     timestamptz not null default now()
);
create index if not exists contas_casa_venc_idx on public.contas_casa (vencimento);
create unique index if not exists contas_casa_modelo_venc_idx on public.contas_casa (modelo_id, vencimento) where modelo_id is not null;

-- 🔔 avisos no Telegram (a rotina diária do GitHub Actions usa a mesma chave dos outros avisos)
create or replace function public.lembretes_contas(p_chave text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date; cfg public.lembrete_config; r jsonb;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  select coalesce(jsonb_agg(x order by (x->>'vencimento'), (x->>'nome')), '[]'::jsonb) into r from (
    select jsonb_build_object('id', c.id, 'nome', c.nome, 'categoria', c.categoria, 'pessoa', c.pessoa, 'valor', c.valor, 'vencimento', c.vencimento, 'dias', c.vencimento - hoje,
             'tipo', case when c.vencimento < hoje then 'atraso' when c.vencimento = hoje then 'hoje' else 'antes' end,
             'parcela_n', c.parcela_n, 'parcela_total', c.parcela_total) as x
      from public.contas_casa c
     where c.pago_em is null and (
           (c.vencimento > hoje and c.vencimento - hoje <= c.avisar_dias and c.aviso_antes is null)
        or (c.vencimento = hoje and c.aviso_hoje is null)
        or (c.vencimento < hoje and c.vencimento >= hoje - 60 and (c.aviso_atraso is null or c.aviso_atraso <= hoje - 3)))
  ) t;
  return r;
end $$;
create or replace function public.contas_avisadas(p_chave text, p_antes uuid[], p_hoje uuid[], p_atraso uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date; cfg public.lembrete_config; n integer := 0; k integer;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  update public.contas_casa set aviso_antes = hoje where id = any (coalesce(p_antes, '{}')) and pago_em is null; get diagnostics k = row_count; n := n + k;
  update public.contas_casa set aviso_hoje = hoje where id = any (coalesce(p_hoje, '{}')) and pago_em is null; get diagnostics k = row_count; n := n + k;
  update public.contas_casa set aviso_atraso = hoje where id = any (coalesce(p_atraso, '{}')) and pago_em is null; get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke execute on function public.lembretes_contas(text) from public;
revoke execute on function public.contas_avisadas(text, uuid[], uuid[], uuid[]) from public;
grant execute on function public.lembretes_contas(text) to anon, authenticated;
grant execute on function public.contas_avisadas(text, uuid[], uuid[], uuid[]) to anon, authenticated;

alter table public.contas_casa_modelos enable row level security;
drop policy if exists admin_tudo on public.contas_casa_modelos;
create policy admin_tudo on public.contas_casa_modelos for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
alter table public.contas_casa enable row level security;
drop policy if exists admin_tudo on public.contas_casa;
create policy admin_tudo on public.contas_casa for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- 🏠 contas de casa: regras de quem é de quem (palavras que aparecem nas contas de cada pessoa)
create table if not exists public.contas_casa_regras (
  id        uuid primary key default gen_random_uuid(),
  palavra   text not null check (length(trim(palavra)) between 2 and 80),
  pessoa    text not null check (pessoa in ('eu', 'elaine', 'casa')),
  criado_em timestamptz not null default now()
);
alter table public.contas_casa_regras enable row level security;
drop policy if exists admin_tudo on public.contas_casa_regras;
create policy admin_tudo on public.contas_casa_regras for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- 📁 documentos da firma (cartão CNPJ, certidões, alvará, NR-10...): lista; o arquivo fica no Storage (bucket fotos, pasta admin/documentos-firma/)
create table if not exists public.documentos_firma (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null check (length(trim(nome)) between 1 and 150),
  categoria text,
  arquivo   text not null,
  tipo      text,
  tamanho   integer,
  validade  date,
  obs       text,
  criado_em timestamptz not null default now()
);
alter table public.documentos_firma enable row level security;
drop policy if exists admin_tudo on public.documentos_firma;
create policy admin_tudo on public.documentos_firma for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- ⚙ configurações do app: abas escondidas e abas personalizadas (criadas pelo próprio usuário, sem programar)
create table if not exists public.app_config (
  chave         text primary key,
  valor         jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
create table if not exists public.abas_custom (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null check (length(trim(nome)) between 1 and 40),
  icone     text,
  campos    jsonb not null default '[]'::jsonb,
  ordem     integer not null default 0,
  criado_em timestamptz not null default now()
);
create table if not exists public.abas_custom_registros (
  id            uuid primary key default gen_random_uuid(),
  aba_id        uuid not null references public.abas_custom(id) on delete cascade,
  dados         jsonb not null default '{}'::jsonb,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists abas_custom_registros_aba on public.abas_custom_registros (aba_id, criado_em desc);
alter table public.app_config enable row level security;
alter table public.abas_custom enable row level security;
alter table public.abas_custom_registros enable row level security;
drop policy if exists admin_tudo on public.app_config;
create policy admin_tudo on public.app_config for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
drop policy if exists admin_tudo on public.abas_custom;
create policy admin_tudo on public.abas_custom for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
drop policy if exists admin_tudo on public.abas_custom_registros;
create policy admin_tudo on public.abas_custom_registros for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- 🚛 lava-jato de caminhões: empresas, caminhões, lavadores, serviços, lavagens, despesas e dados do sócio (uma tabela, separada por "tipo")
create table if not exists public.lavajato (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null check (tipo in ('empresa', 'veiculo', 'lavador', 'servico', 'config', 'lancamento', 'despesa')),
  data          date,
  dados         jsonb not null default '{}'::jsonb,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists lavajato_tipo_data_idx on public.lavajato (tipo, data);

do $$
declare t text;
begin
  foreach t in array array['funcionarios', 'obras', 'servicos', 'pontos', 'relatorios', 'orcamentos', 'lojas', 'rotas',
                             'prefeituras', 'contratos', 'medicoes', 'licitacoes', 'documentos',
                             'veiculos', 'km_registros', 'pagamentos', 'compras', 'fornecedores', 'receitas', 'prospects', 'precos', 'precos_historico', 'orcamentos_loja', 'candidatos', 'modelos_laudo', 'propostas', 'areas_orcamento', 'parceiros', 'parceiros_tipos', 'lixeira', 'socios', 'socio_servicos', 'socio_repasses', 'fluxo_previsto', 'propostas_projeto', 'empresa_dados', 'clientes_ficha', 'impostos_parcelamentos', 'impostos_parcelas', 'lembrete_config', 'parceiro_servicos', 'parceiro_pagamentos', 'impostos_comprovantes', 'ferramentas_catalogo', 'ferramentas_entregas', 'agenda_eventos', 'calc_cotacoes', 'contratos_servico', 'obras_custos', 'lavajato'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists admin_tudo on public.%I', t);
    execute format('create policy admin_tudo on public.%I for all to authenticated '
                   'using (public.eh_admin()) with check (public.eh_admin())', t);
  end loop;
end $$;

-- ---------- Motorista autorizado + CNH válida ----------
-- Só quem foi marcado como motorista, com CNH dentro da validade, vê e usa o veículo da empresa.
alter table public.funcionarios add column if not exists motorista boolean not null default false;
alter table public.funcionarios add column if not exists cnh_numero text;
alter table public.funcionarios add column if not exists cnh_categoria text;
alter table public.funcionarios add column if not exists cnh_obs text;
alter table public.funcionarios add column if not exists cnh_validade date;

create or replace function public.func_pode_dirigir(f public.funcionarios) returns boolean
language sql stable as $$
  select coalesce(f.ativo and f.motorista and f.cnh_validade is not null
         and f.cnh_validade >= (now() at time zone 'America/Sao_Paulo')::date, false)
$$;

create or replace function public._valida_motorista() returns trigger
language plpgsql as $$
begin
  if new.motorista and (tg_op = 'INSERT'
     or old.motorista is distinct from new.motorista
     or old.cnh_numero is distinct from new.cnh_numero
     or old.cnh_validade is distinct from new.cnh_validade) then
    if coalesce(trim(new.cnh_numero), '') = '' then
      raise exception 'Informe o número da CNH para liberar o veículo.';
    end if;
    if new.cnh_validade is null then
      raise exception 'Informe a validade da CNH.';
    end if;
    if new.cnh_validade < (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'CNH vencida: não pode ser cadastrada como motorista.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists funcionarios_valida_motorista on public.funcionarios;
create trigger funcionarios_valida_motorista before insert or update on public.funcionarios
  for each row execute function public._valida_motorista();

-- ---------- Funções do funcionário (acesso só pelo link) ----------

create or replace function public._func_por_token(p_token text) returns public.funcionarios
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  select * into f from public.funcionarios where token = p_token and ativo;
  if not found then
    raise exception 'Link inválido ou desativado. Peça um novo link ao responsável.';
  end if;
  return f;
end $$;

create or replace function public.func_dados(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  f        public.funcionarios;
  v_inicio timestamptz := ((now() at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo';
begin
  f := public._func_por_token(p_token);
  return jsonb_build_object(
    'funcionario', jsonb_build_object('nome', f.nome, 'area', f.area),
    'servicos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'categoria', s.categoria, 'descricao', s.descricao,
               'data_prevista', s.data_prevista, 'status', s.status, 'pede_assinatura', s.pede_assinatura, 'etapa', s.etapa,
               'cliente', o.cliente, 'telefone', o.telefone, 'endereco', o.endereco,
               'observacoes', o.observacoes,
               'prefeitura', pf.nome, 'protocolo', o.protocolo, 'secretaria', o.secretaria,
               'tipo_publico', o.tipo_publico, 'referencia', o.referencia, 'fiscal', o.fiscal,
               'contrato_id', o.contrato_id, 'loja_id', o.loja_id,
               'tem_fotos_antes', exists (select 1 from public.relatorios r
                                          where r.servico_id = s.id and cardinality(r.fotos_antes) > 0))
             order by s.data_prevista nulls last, s.criado_em)
      from public.servicos s join public.obras o on o.id = s.obra_id
      left join public.prefeituras pf on pf.id = o.prefeitura_id
      where s.funcionario_id = f.id and s.status in ('aberto', 'em_andamento')
    ), '[]'::jsonb),
    -- itens do contrato da prefeitura (sem preços) para o funcionário lançar as quantidades
    'itens_contrato', coalesce((
      select jsonb_object_agg(c.id, coalesce((
               select jsonb_agg(jsonb_build_object('codigo', e ->> 'codigo', 'descricao', e ->> 'descricao', 'un', e ->> 'un'))
               from jsonb_array_elements(c.itens) e), '[]'::jsonb))
      from public.contratos c
      where c.id in (select o.contrato_id from public.servicos s join public.obras o on o.id = s.obra_id
                     where s.funcionario_id = f.id and s.status in ('aberto', 'em_andamento'))
    ), '{}'::jsonb),
    'pontos_hoje', coalesce((
      select jsonb_agg(jsonb_build_object(
               'tipo', p.tipo, 'servico_id', p.servico_id, 'criado_em', p.criado_em,
               'tem_gps', p.lat is not null,
               'loja_id', (select o.loja_id from public.servicos s join public.obras o on o.id = s.obra_id where s.id = p.servico_id))
             order by p.criado_em)
      from public.pontos p
      where p.funcionario_id = f.id and p.criado_em >= v_inicio
    ), '[]'::jsonb),
    'rotas', coalesce((
      -- paradas já atendidas (serviço da loja concluído depois da rota e nada mais aberto nela) saem da rota
      select jsonb_agg(jsonb_build_object('id', r.id, 'nome', r.nome, 'data', r.data, 'km', r.km, 'paradas', coalesce((
               select jsonb_agg(e.x order by e.ord)
               from jsonb_array_elements(r.paradas) with ordinality e(x, ord)
               where not (
                 exists (select 1 from public.servicos s2 join public.obras o2 on o2.id = s2.obra_id
                         where o2.loja_id::text = e.x->>'loja_id' and s2.status in ('concluido', 'aguardando') and s2.concluido_em >= r.criado_em)
                 and not exists (select 1 from public.servicos s3 join public.obras o3 on o3.id = s3.obra_id
                         where o3.loja_id::text = e.x->>'loja_id' and s3.status in ('aberto', 'em_andamento'))
               )), '[]'::jsonb))
             order by r.data nulls last, r.criado_em)
      from public.rotas r
      where r.funcionario_id = f.id
        and (r.data is null or r.data >= (now() at time zone 'America/Sao_Paulo')::date)
    ), '[]'::jsonb),
    'veiculos', coalesce((
      select jsonb_agg(jsonb_build_object('id', v.id, 'placa', v.placa, 'modelo', v.modelo,
               'ultimo_km', (select k.km from public.km_registros k where k.veiculo_id = v.id order by k.criado_em desc limit 1))
             order by v.placa)
      from public.veiculos v where v.ativo and public.func_pode_dirigir(f)
    ), '[]'::jsonb),
    'km_hoje', coalesce((
      select jsonb_agg(jsonb_build_object('veiculo_id', k.veiculo_id, 'tipo', k.tipo, 'km', k.km, 'criado_em', k.criado_em)
             order by k.criado_em)
      from public.km_registros k
      where k.funcionario_id = f.id and k.criado_em >= v_inicio and public.func_pode_dirigir(f)
    ), '[]'::jsonb),
    'motorista', coalesce(f.motorista, false),
    'cnh_vencida', coalesce(f.motorista and f.cnh_validade is not null
                   and f.cnh_validade < (now() at time zone 'America/Sao_Paulo')::date, false),
    -- materiais já digitados pela equipe (último ano, fora prefeitura): viram sugestão na lista
    'materiais_usados', coalesce((
      select jsonb_agg(jsonb_build_object('categoria', x.categoria, 'item', x.item, 'un', x.un) order by x.n desc)
      from (
        select s.categoria, min(trim(e ->> 'item')) as item,
               mode() within group (order by e ->> 'un') as un, count(*) as n
        from public.relatorios r
        join public.servicos s on s.id = r.servico_id
        join public.obras o on o.id = s.obra_id
        cross join lateral jsonb_array_elements(case when jsonb_typeof(r.materiais) = 'array' then r.materiais else '[]'::jsonb end) e
        where r.criado_em >= now() - interval '1 year' and o.prefeitura_id is null
          and jsonb_typeof(e) = 'object' and length(trim(coalesce(e ->> 'item', ''))) between 2 and 120
        group by s.categoria, lower(trim(e ->> 'item'))
        order by count(*) desc
        limit 400
      ) x
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.registrar_ponto(
  p_token        text,
  p_tipo         text,
  p_foto         text,
  p_servico_id   uuid             default null,
  p_lat          double precision default null,
  p_lng          double precision default null,
  p_precisao     double precision default null,
  p_capturado_em timestamptz      default null,
  p_observacao   text             default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f        public.funcionarios;
  v_id     uuid;
  v_quando timestamptz;
begin
  f := public._func_por_token(p_token);
  if p_tipo is null or p_tipo not in ('chegada', 'servico', 'saida') then
    raise exception 'Tipo de registro inválido.';
  end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> p_token then
    raise exception 'A foto é obrigatória.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = p_foto) then
    raise exception 'A foto não chegou ao servidor. Tente de novo.';
  end if;
  if exists (select 1 from public.pontos where foto = p_foto) then
    raise exception 'Este registro já foi enviado.';
  end if;
  if p_servico_id is not null
     and not exists (select 1 from public.servicos where id = p_servico_id and funcionario_id = f.id) then
    raise exception 'Este serviço não está com você.';
  end if;
  if (p_lat is null) <> (p_lng is null)
     or coalesce(p_lat not between -90 and 90, false)
     or coalesce(p_lng not between -180 and 180, false) then
    raise exception 'Localização inválida.';
  end if;

  insert into public.pontos (funcionario_id, servico_id, tipo, foto, lat, lng, precisao, capturado_em, observacao)
  values (f.id, p_servico_id, p_tipo, p_foto, p_lat, p_lng, p_precisao, p_capturado_em, left(nullif(trim(p_observacao), ''), 1000))
  returning id, criado_em into v_id, v_quando;

  if p_servico_id is not null and p_tipo in ('chegada', 'servico') then
    update public.servicos set status = 'em_andamento' where id = p_servico_id and status = 'aberto';
  end if;
  -- uma chegada vale para todos os chamados dele na mesma loja (não precisa de uma foto por chamado)
  if p_servico_id is not null and p_tipo = 'chegada' then
    update public.servicos s2 set status = 'em_andamento'
    from public.servicos s join public.obras o on o.id = s.obra_id, public.obras o2
    where s.id = p_servico_id and o.loja_id is not null and o2.id = s2.obra_id and o2.loja_id = o.loja_id
      and s2.funcionario_id = f.id and s2.status = 'aberto';
  end if;

  -- Chegada com GPS bom numa loja: melhora a localização da loja (para as rotas).
  -- Só troca se a loja não tem local, ou se o novo ponto está a menos de 3 km
  -- do atual (evita estragar com um serviço escolhido errado).
  if p_tipo = 'chegada' and p_servico_id is not null and p_lat is not null and coalesce(p_precisao, 999) <= 60 then
    update public.lojas l set lat = p_lat, lng = p_lng, geo_precisao = 'gps'
    from public.servicos s join public.obras o on o.id = s.obra_id
    where s.id = p_servico_id and l.id = o.loja_id
      and coalesce(l.geo_precisao, '') not in ('gps', 'manual')
      and (l.lat is null
           or 6371 * 2 * asin(sqrt(power(sin(radians(p_lat - l.lat) / 2), 2)
              + cos(radians(l.lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - l.lng) / 2), 2))) < 3);
  end if;

  return jsonb_build_object('id', v_id, 'criado_em', v_quando);
end $$;

-- versões antigas: removidas para não ficar duas funções com o mesmo nome
drop function if exists public.enviar_relatorio(text, uuid, text, text, jsonb, text[], boolean);
drop function if exists public.enviar_relatorio(text, uuid, text, text, jsonb, text[], boolean, text, text);
drop function if exists public.enviar_relatorio(text, uuid, text, text, jsonb, text[], boolean, text, text, text[]);

create or replace function public.enviar_relatorio(
  p_token        text,
  p_servico_id   uuid,
  p_tipo_servico text,
  p_descricao    text,
  p_materiais    jsonb   default '[]'::jsonb,
  p_fotos        text[]  default '{}',
  p_concluido    boolean default false,
  p_assinatura   text    default null,
  p_assinado_por text    default null,
  p_fotos_antes  text[]  default '{}',
  p_orcamento    boolean default false
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f      public.funcionarios;
  v_id   uuid;
  v_pref boolean;
begin
  f := public._func_por_token(p_token);
  p_materiais := coalesce(p_materiais, '[]'::jsonb);
  p_fotos := coalesce(p_fotos, '{}');
  p_fotos_antes := coalesce(p_fotos_antes, '{}');
  if p_servico_id is null
     or not exists (select 1 from public.servicos where id = p_servico_id and funcionario_id = f.id) then
    raise exception 'Escolha um dos seus serviços.';
  end if;
  if coalesce(trim(p_tipo_servico), '') = '' and coalesce(trim(p_descricao), '') = '' then
    raise exception 'Descreva o serviço.';
  end if;
  if jsonb_typeof(p_materiais) <> 'array' or jsonb_array_length(p_materiais) > 200 or pg_column_size(p_materiais) > 65536 then
    raise exception 'Lista de materiais inválida.';
  end if;
  if coalesce(array_length(p_fotos, 1), 0) > 10
     or exists (select 1 from unnest(p_fotos) x where split_part(x, '/', 1) <> p_token) then
    raise exception 'Fotos inválidas.';
  end if;
  if coalesce(array_length(p_fotos_antes, 1), 0) > 10
     or exists (select 1 from unnest(p_fotos_antes) x where split_part(x, '/', 1) <> p_token) then
    raise exception 'Fotos inválidas.';
  end if;
  -- OS de prefeitura: para concluir precisa das fotos de ANTES e de DEPOIS
  select o.prefeitura_id is not null into v_pref
  from public.servicos s join public.obras o on o.id = s.obra_id where s.id = p_servico_id;
  if coalesce(p_concluido, false) and v_pref then
    if cardinality(p_fotos_antes) = 0
       and not exists (select 1 from public.relatorios r where r.servico_id = p_servico_id and cardinality(r.fotos_antes) > 0) then
      raise exception 'OS da prefeitura: falta a foto de ANTES do serviço.';
    end if;
    if cardinality(p_fotos) = 0 then
      raise exception 'OS da prefeitura: falta a foto de DEPOIS (serviço pronto).';
    end if;
  end if;
  -- fechamento só com prova: para concluir precisa da foto do serviço realizado
  if coalesce(p_concluido, false) and not coalesce(v_pref, false) and cardinality(p_fotos) = 0 then
    raise exception 'Para concluir, tire as fotos do serviço realizado.';
  end if;
  p_assinatura := nullif(trim(coalesce(p_assinatura, '')), '');
  if p_assinatura is not null then
    if split_part(p_assinatura, '/', 1) <> p_token
       or not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = p_assinatura) then
      raise exception 'A assinatura não chegou ao servidor. Tente de novo.';
    end if;
    if coalesce(trim(p_assinado_por), '') = '' then
      raise exception 'Escreva o nome de quem assinou.';
    end if;
  end if;

  insert into public.relatorios (servico_id, funcionario_id, tipo_servico, descricao, materiais, fotos, fotos_antes, concluido, orcamento,
                                 assinatura, assinado_por, assinado_em)
  values (p_servico_id, f.id, left(trim(p_tipo_servico), 200), left(trim(p_descricao), 5000),
          p_materiais, p_fotos, p_fotos_antes, coalesce(p_concluido, false), coalesce(p_orcamento, false) and not coalesce(p_concluido, false),
          p_assinatura, case when p_assinatura is not null then left(trim(p_assinado_por), 120) end,
          case when p_assinatura is not null then now() end)
  returning id into v_id;

  if coalesce(p_concluido, false) then
    update public.servicos set status = 'concluido', concluido_em = now()
    where id = p_servico_id and status <> 'cancelado';
  elsif coalesce(p_orcamento, false) then
    -- só a visita de orçamento: o serviço ainda não foi feito (sai da lista do funcionário e não conta como executado)
    update public.servicos set status = 'aguardando', concluido_em = now()
    where id = p_servico_id and status in ('aberto', 'em_andamento');
  else
    update public.servicos set status = 'em_andamento' where id = p_servico_id and status = 'aberto';
  end if;

  return jsonb_build_object('id', v_id);
end $$;

-- Serviço que não estava cadastrado: o funcionário cria pelo app (fica marcado
-- "criado pela equipe" no painel). Se ele informar o nº de uma loja da rede, o
-- serviço já fica ligado à loja, com o endereço dela.
create or replace function public.criar_servico_func(
  p_token       text,
  p_categoria   text,
  p_descricao   text,
  p_cliente     text default null,
  p_endereco    text default null,
  p_loja_codigo text default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f       public.funcionarios;
  l       public.lojas;
  v_cod   text := nullif(ltrim(trim(coalesce(p_loja_codigo, '')), '0'), '');
  v_cli   text;
  v_end   text;
  v_obra  uuid;
  v_serv  uuid;
begin
  f := public._func_por_token(p_token);
  if p_categoria is null or p_categoria not in ('eletrica', 'pintura') then
    raise exception 'Escolha elétrica ou pintura.';
  end if;
  if coalesce(trim(p_descricao), '') = '' then
    raise exception 'Escreva o que vai ser feito.';
  end if;
  if v_cod is not null then
    select * into l from public.lojas where codigo = v_cod and ativo order by (tipo = 'loja') desc limit 1;
    if not found then
      raise exception 'Loja % não encontrada. Confira o número ou escreva o nome do cliente.', v_cod;
    end if;
  end if;
  v_cli := coalesce(nullif(trim(p_cliente), ''),
                    case when l.id is not null then
                      case when l.tipo = 'loja' then 'Loja ' || l.codigo || ' – ' || l.nome else l.codigo || ' – ' || l.nome end
                    end);
  if v_cli is null then
    raise exception 'Informe o cliente ou o número da loja.';
  end if;
  v_end := coalesce(nullif(trim(p_endereco), ''),
                    case when l.id is not null then
                      concat_ws(' - ', nullif(concat_ws(', ', l.endereco, l.numero), ''), l.bairro, l.cidade || coalesce('/' || l.uf, ''))
                    end);

  insert into public.obras (cliente, endereco, observacoes, loja_id)
  values (left(v_cli, 200), left(v_end, 300), 'Criado por ' || f.nome || ' pelo app', l.id)
  returning id into v_obra;

  insert into public.servicos (obra_id, categoria, funcionario_id, descricao, data_prevista, status, criado_pelo_funcionario)
  values (v_obra, p_categoria, f.id, left(trim(p_descricao), 2000),
          (now() at time zone 'America/Sao_Paulo')::date, 'em_andamento', true)
  returning id into v_serv;

  return jsonb_build_object('id', v_serv);
end $$;

-- KM do veículo (início ou fim do uso), com foto do painel
create or replace function public.registrar_km(
  p_token        text,
  p_veiculo_id   uuid,
  p_tipo         text,
  p_km           integer,
  p_foto         text,
  p_lat          double precision default null,
  p_lng          double precision default null,
  p_precisao     double precision default null,
  p_capturado_em timestamptz      default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f        public.funcionarios;
  v_id     uuid;
  v_quando timestamptz;
  v_ini    integer;
  v_inicio timestamptz := ((now() at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo';
begin
  f := public._func_por_token(p_token);
  if not public.func_pode_dirigir(f) then
    raise exception 'Você não está autorizado a usar o veículo (motorista com CNH válida). Fale com o responsável.';
  end if;
  if p_tipo is null or p_tipo not in ('inicio', 'fim') then
    raise exception 'Escolha início ou fim do uso.';
  end if;
  if p_veiculo_id is null or not exists (select 1 from public.veiculos where id = p_veiculo_id and ativo) then
    raise exception 'Escolha o veículo.';
  end if;
  if p_km is null or p_km < 0 or p_km > 9999999 then
    raise exception 'KM inválido.';
  end if;
  if p_foto is null or split_part(p_foto, '/', 1) <> p_token
     or not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = p_foto) then
    raise exception 'A foto do painel não chegou ao servidor. Tente de novo.';
  end if;
  if exists (select 1 from public.km_registros where foto = p_foto) then
    raise exception 'Este registro já foi enviado.';
  end if;
  if (p_lat is null) <> (p_lng is null)
     or coalesce(p_lat not between -90 and 90, false)
     or coalesce(p_lng not between -180 and 180, false) then
    raise exception 'Localização inválida.';
  end if;
  if p_tipo = 'fim' then
    select km into v_ini from public.km_registros
    where veiculo_id = p_veiculo_id and funcionario_id = f.id and tipo = 'inicio' and criado_em >= v_inicio
    order by criado_em desc limit 1;
    if v_ini is not null and p_km < v_ini then
      raise exception 'O KM final (%) é menor que o KM do início (%). Confira o painel.', p_km, v_ini;
    end if;
  end if;

  insert into public.km_registros (veiculo_id, funcionario_id, tipo, km, foto, lat, lng, precisao, capturado_em)
  values (p_veiculo_id, f.id, p_tipo, p_km, p_foto, p_lat, p_lng, p_precisao, p_capturado_em)
  returning id, criado_em into v_id, v_quando;
  return jsonb_build_object('id', v_id, 'criado_em', v_quando);
end $$;

-- formulário do site: valida, limita (no máximo 60 envios por dia) e grava SEMPRE um envio novo.
-- Quem não fez login não pode alterar um cadastro que já existe (bastava saber o WhatsApp de alguém);
-- a resposta é sempre 'ok', para não revelar se o número já se candidatou. O painel junta os envios do mesmo número.
create or replace function public.enviar_candidatura(
  p_nome text, p_whatsapp text, p_cidade text, p_funcoes text[], p_experiencia text, p_nrs text[], p_disponibilidade text, p_obs text, p_aceite boolean
) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_zap text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_fun text[] := array(select x from unnest(coalesce(p_funcoes, '{}')) x where x in ('pintor', 'ajudante_pintura', 'eletricista', 'ajudante_eletrica', 'cordeiro', 'limpeza_vidros'));
  v_nrs text[] := array(select x from unnest(coalesce(p_nrs, '{}')) x where x in ('nr35', 'nr10', 'nr18'));
begin
  if not coalesce(p_aceite, false) then raise exception 'Marque que autoriza o uso dos seus dados para a vaga.'; end if;
  if length(trim(coalesce(p_nome, ''))) < 3 then raise exception 'Escreva seu nome.'; end if;
  if v_zap ~ '^55\d{10,11}$' then v_zap := substr(v_zap, 3); end if;
  if v_zap !~ '^\d{10,11}$' then raise exception 'WhatsApp inválido: coloque o DDD e o número.'; end if;
  if cardinality(v_fun) = 0 then raise exception 'Escolha pelo menos uma função.'; end if;
  if (select count(*) from public.candidatos where criado_em > now() - interval '1 day') >= 60 then
    raise exception 'Recebemos muitos cadastros hoje. Tente amanhã ou chame no WhatsApp.';
  end if;
  insert into public.candidatos (nome, whatsapp, cidade, funcoes, experiencia, nrs, disponibilidade, obs)
  values (left(trim(p_nome), 120), v_zap, left(nullif(trim(p_cidade), ''), 120), v_fun, left(nullif(trim(p_experiencia), ''), 60), v_nrs,
          left(nullif(trim(p_disponibilidade), ''), 60), left(nullif(trim(p_obs), ''), 1000));
  return 'ok';
end $$;
grant execute on function public.enviar_candidatura(text, text, text, text[], text, text[], text, text, boolean) to anon, authenticated;

-- Pagamentos do próprio funcionário (link pessoal …/meus-pagamentos.html#t=TOKEN): só devolve o que é dele
create or replace function public.func_pagamentos(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return jsonb_build_object('nome', f.nome, 'diaria', f.diaria,
    'pagamentos', coalesce((select jsonb_agg(jsonb_build_object('pago_em', x.pago_em, 'valor', x.valor, 'tipo', x.tipo, 'forma', x.forma, 'descricao', x.descricao) order by x.pago_em desc)
                            from (select * from public.pagamentos where funcionario_id = f.id order by pago_em desc limit 500) x), '[]'::jsonb));
end $$;

revoke execute on function public._func_por_token(text) from public, anon, authenticated;
revoke execute on function public._tocar_atualizado_em() from public, anon, authenticated;
grant execute on function public.eh_admin() to anon, authenticated;
grant execute on function public.token_valido(text) to anon, authenticated;
grant execute on function public.func_dados(text) to anon, authenticated;
grant execute on function public.func_pagamentos(text) to anon, authenticated;
grant execute on function public.registrar_ponto(text, text, text, uuid, double precision, double precision,
                                                double precision, timestamptz, text) to anon, authenticated;
grant execute on function public.enviar_relatorio(text, uuid, text, text, jsonb, text[], boolean, text, text, text[], boolean) to anon, authenticated;
grant execute on function public.criar_servico_func(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.registrar_km(text, uuid, text, integer, text, double precision, double precision,
                                             double precision, timestamptz) to anon, authenticated;

-- ---------- Fotos (Storage) ----------
-- Pasta privada "fotos". O funcionário só consegue ENVIAR fotos para a
-- pasta do próprio link; não consegue ver, trocar nem apagar nenhuma.
-- Só você (admin) vê as fotos.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'application/pdf', 'text/xml', 'application/xml'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'application/pdf', 'text/xml', 'application/xml'];

drop policy if exists age_fotos_func_envia on storage.objects;
create policy age_fotos_func_envia on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'fotos' and public.token_valido((storage.foldername(name))[1]) and name ~* '\.jpe?g$');

drop policy if exists age_fotos_admin_le on storage.objects;
create policy age_fotos_admin_le on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.eh_admin());

-- você (admin) guarda os comprovantes de pagamento na pasta admin/
drop policy if exists age_fotos_admin_envia on storage.objects;
create policy age_fotos_admin_envia on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.eh_admin() and (storage.foldername(name))[1] = 'admin');

drop policy if exists age_fotos_admin_apaga on storage.objects;
create policy age_fotos_admin_apaga on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.eh_admin());

-- ---------- Seu acesso de administrador ----------
-- Troque o e-mail abaixo pelo e-mail do usuário que você criou em
-- Authentication > Users, tire os dois traços do começo e rode só esta linha:
--
-- insert into public.admins (email) values ('seu-email@exemplo.com') on conflict do nothing;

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

-- 👕 Equipe: números do uniforme (rode uma vez; pode repetir)
alter table public.funcionarios add column if not exists tam_camisa  text check (tam_camisa  is null or length(tam_camisa)  <= 20);
alter table public.funcionarios add column if not exists tam_calca   text check (tam_calca   is null or length(tam_calca)   <= 20);
alter table public.funcionarios add column if not exists tam_calcado text check (tam_calcado is null or length(tam_calcado) <= 20);
alter table public.funcionarios add column if not exists tam_obs     text check (tam_obs     is null or length(tam_obs)     <= 200);
notify pgrst, 'reload schema';
-- GEDia · CONTROLE DE ACESSO (teste de 10 dias + trava por atraso de 5 dias) — banco da AGE
-- Rode no Supabase da AGE, depois do suporte-gedia.sql. Pode rodar de novo sem perder nada.

alter table public.gedia_clientes add column if not exists teste_ate    date;   -- fim do teste grátis (padrão: entrada + 10 dias)
alter table public.gedia_clientes add column if not exists liberado_ate date;   -- cortesia: libera o app até esta data, mesmo com atraso
alter table public.gedia_cobrancas add column if not exists link_pgto   text check (link_pgto is null or length(link_pgto) <= 500);
alter table public.gedia_cobrancas add column if not exists gateway_id  text check (gateway_id is null or length(gateway_id) <= 120);

create or replace function public._gedia_teste_padrao() returns trigger language plpgsql as $$
begin
  if new.teste_ate is null then new.teste_ate := coalesce(new.entrada, (now() at time zone 'America/Sao_Paulo')::date) + 10; end if;
  return new;
end $$;
drop trigger if exists gedia_clientes_teste on public.gedia_clientes;
create trigger gedia_clientes_teste before insert on public.gedia_clientes for each row execute function public._gedia_teste_padrao();
update public.gedia_clientes set teste_ate = coalesce(entrada, criado_em::date) + 10 where teste_ate is null;

-- O app de cada cliente pergunta aqui se pode abrir. Devolve só o necessário (sem valores nem dados de outros clientes).
-- acesso: ok | teste | aviso | bloqueado | desconhecido
create or replace function public.gedia_status(p_slug text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c public.gedia_clientes%rowtype;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_venc date; v_link text; pagante boolean; tem_aberta boolean;
begin
  select * into c from public.gedia_clientes where lower(slug) = lower(coalesce(p_slug, '')) limit 1;
  if not found then return jsonb_build_object('acesso', 'desconhecido'); end if;
  if c.status in ('cancelado', 'pausado') then
    return jsonb_build_object('acesso', 'bloqueado', 'nome', c.nome, 'msg', 'Acesso suspenso. Fale com a AGE para reativar.');
  end if;
  if c.liberado_ate is not null and c.liberado_ate >= hoje then
    return jsonb_build_object('acesso', 'ok', 'nome', c.nome);
  end if;
  select vencimento, link_pgto into v_venc, v_link from public.gedia_cobrancas
    where cliente_id = c.id and pago_em is null order by vencimento limit 1;
  tem_aberta := found;
  select exists (select 1 from public.gedia_cobrancas where cliente_id = c.id and pago_em is not null and valor > 0 and referencia not ilike '%implanta%') into pagante;

  if tem_aberta and hoje > v_venc + 5 then
    return jsonb_build_object('acesso', 'bloqueado', 'nome', c.nome, 'link', v_link,
      'msg', 'Mensalidade em atraso desde ' || to_char(v_venc, 'DD/MM/YYYY') || '. Pague para liberar o acesso.');
  end if;
  if tem_aberta and hoje > v_venc then
    return jsonb_build_object('acesso', 'aviso', 'nome', c.nome, 'link', v_link, 'dias', (v_venc + 5 - hoje),
      'msg', 'Mensalidade vencida em ' || to_char(v_venc, 'DD/MM/YYYY') || '. O acesso será bloqueado em ' || (v_venc + 5 - hoje) || ' dia(s).');
  end if;
  if not pagante and not tem_aberta then
    if hoje <= c.teste_ate then
      return jsonb_build_object('acesso', 'teste', 'nome', c.nome, 'dias', (c.teste_ate - hoje),
        'msg', case when c.teste_ate = hoje then 'Último dia do seu teste grátis.' else 'Faltam ' || (c.teste_ate - hoje) || ' dia(s) do seu teste grátis.' end);
    elsif hoje <= c.teste_ate + 5 then
      return jsonb_build_object('acesso', 'aviso', 'nome', c.nome, 'dias', (c.teste_ate + 5 - hoje),
        'msg', 'Seu teste grátis terminou. Pague a primeira mensalidade em até ' || (c.teste_ate + 5 - hoje) || ' dia(s) para continuar.');
    else
      return jsonb_build_object('acesso', 'bloqueado', 'nome', c.nome,
        'msg', 'Seu teste grátis terminou. Pague a primeira mensalidade para liberar o acesso.');
    end if;
  end if;
  return jsonb_build_object('acesso', 'ok', 'nome', c.nome, 'link', v_link);
end $$;
revoke all on function public.gedia_status(text) from public;
grant execute on function public.gedia_status(text) to anon, authenticated;
-- GEDia · COBRANÇA AUTOMÁTICA (Asaas) — banco da AGE. Rode depois do suporte-gedia-controle.sql. Pode rodar de novo.
alter table public.gedia_clientes add column if not exists asaas_customer_id     text check (asaas_customer_id is null or length(asaas_customer_id) <= 60);
alter table public.gedia_clientes add column if not exists asaas_subscription_id text check (asaas_subscription_id is null or length(asaas_subscription_id) <= 60);
create unique index if not exists gedia_cobrancas_gateway_idx on public.gedia_cobrancas (gateway_id);
create index if not exists gedia_clientes_asaas_sub_idx on public.gedia_clientes (asaas_subscription_id);

-- Regra revisada: o teste de 10 dias vale mesmo que a 1ª cobrança (vence no fim do teste) já exista.
create or replace function public.gedia_status(p_slug text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c public.gedia_clientes%rowtype;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_venc date; v_link text; pagante boolean; tem_aberta boolean;
begin
  select * into c from public.gedia_clientes where lower(slug) = lower(coalesce(p_slug, '')) limit 1;
  if not found then return jsonb_build_object('acesso', 'desconhecido'); end if;
  if c.status in ('cancelado', 'pausado') then
    return jsonb_build_object('acesso', 'bloqueado', 'nome', c.nome, 'msg', 'Acesso suspenso. Fale com a AGE para reativar.');
  end if;
  if c.liberado_ate is not null and c.liberado_ate >= hoje then
    return jsonb_build_object('acesso', 'ok', 'nome', c.nome);
  end if;
  select vencimento, link_pgto into v_venc, v_link from public.gedia_cobrancas
    where cliente_id = c.id and pago_em is null order by vencimento limit 1;
  tem_aberta := found;
  select exists (select 1 from public.gedia_cobrancas where cliente_id = c.id and pago_em is not null and valor > 0 and referencia not ilike '%implanta%') into pagante;

  if tem_aberta and hoje > v_venc + 5 then
    return jsonb_build_object('acesso', 'bloqueado', 'nome', c.nome, 'link', v_link,
      'msg', 'Mensalidade em atraso desde ' || to_char(v_venc, 'DD/MM/YYYY') || '. Pague para liberar o acesso.');
  end if;
  if tem_aberta and hoje > v_venc then
    return jsonb_build_object('acesso', 'aviso', 'nome', c.nome, 'link', v_link, 'dias', (v_venc + 5 - hoje),
      'msg', 'Mensalidade vencida em ' || to_char(v_venc, 'DD/MM/YYYY') || '. O acesso será bloqueado em ' || (v_venc + 5 - hoje) || ' dia(s).');
  end if;
  if not pagante then
    if hoje <= c.teste_ate then
      return jsonb_build_object('acesso', 'teste', 'nome', c.nome, 'link', v_link, 'dias', (c.teste_ate - hoje),
        'msg', case when c.teste_ate = hoje then 'Último dia do seu teste grátis.' else 'Faltam ' || (c.teste_ate - hoje) || ' dia(s) do seu teste grátis.' end);
    elsif not tem_aberta then
      if hoje <= c.teste_ate + 5 then
        return jsonb_build_object('acesso', 'aviso', 'nome', c.nome, 'dias', (c.teste_ate + 5 - hoje),
          'msg', 'Seu teste grátis terminou. Pague a primeira mensalidade em até ' || (c.teste_ate + 5 - hoje) || ' dia(s) para continuar.');
      end if;
      return jsonb_build_object('acesso', 'bloqueado', 'nome', c.nome,
        'msg', 'Seu teste grátis terminou. Pague a primeira mensalidade para liberar o acesso.');
    end if;
  end if;
  return jsonb_build_object('acesso', 'ok', 'nome', c.nome, 'link', v_link);
end $$;
revoke all on function public.gedia_status(text) from public;
grant execute on function public.gedia_status(text) to anon, authenticated;

-- 🏦 Reserva de fim de ano: depósitos que o dono guardou no banco (o app calcula quanto deveria guardar a partir das notas e recebimentos).
create table if not exists public.reserva_depositos (
  id        uuid primary key default gen_random_uuid(),
  data      date not null,
  valor     numeric(12,2) not null check (valor > 0),
  obs       text,
  criado_em timestamptz not null default now()
);
create index if not exists reserva_depositos_data_idx on public.reserva_depositos (data);
alter table public.reserva_depositos enable row level security;
drop policy if exists admin_tudo on public.reserva_depositos;
create policy admin_tudo on public.reserva_depositos for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.reserva_depositos to authenticated;


-- 📅 Feriados e horários das lojas (planilha que o cliente manda): uma linha por loja e por feriado.
create table if not exists public.feriados_horarios (
  id        uuid primary key default gen_random_uuid(),
  data      date not null,
  feriado   text,
  codigo    integer,                 -- nº da loja na planilha (vazio para CD, escritório...)
  local     text,
  cidade    text,
  fecha     time,                    -- horário de fechamento (vazio quando a loja fica fechada)
  fechada   boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists feriados_horarios_data_idx on public.feriados_horarios (data, codigo);
alter table public.feriados_horarios enable row level security;
drop policy if exists admin_tudo on public.feriados_horarios;
create policy admin_tudo on public.feriados_horarios for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.feriados_horarios to authenticated;

-- a equipe (link pessoal, sem login) recebe os feriados dos próximos 30 dias, já ligados à loja cadastrada
create or replace function public.func_feriados(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  f public.funcionarios;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  f := public._func_por_token(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'data', h.data, 'feriado', h.feriado, 'codigo', h.codigo, 'local', h.local, 'cidade', h.cidade,
             'fecha', h.fecha, 'fechada', h.fechada,
             'loja_id', (select l.id from public.lojas l
                         where l.tipo = 'loja' and l.ativo and h.codigo is not null
                           and length(regexp_replace(coalesce(l.codigo, ''), '\D', '', 'g')) between 1 and 6
                           and regexp_replace(l.codigo, '\D', '', 'g')::int = h.codigo
                         order by l.criado_em limit 1))
           order by h.data, h.codigo)
    from public.feriados_horarios h
    where h.data between v_hoje and v_hoje + 30
  ), '[]'::jsonb);
end $$;
revoke all on function public.func_feriados(text) from public;
grant execute on function public.func_feriados(text) to anon, authenticated;

-- 📅 agenda no app do funcionário (mesmo conteúdo de agenda-funcionario.sql)
create or replace function public.func_agenda(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  f public.funcionarios;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  f := public._func_por_token(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', e.id, 'titulo', e.titulo, 'tipo', e.tipo, 'data', e.data,
             'hora_ini', e.hora_ini, 'hora_fim', e.hora_fim, 'onde', e.onde, 'obs', e.obs)
           order by e.data, e.hora_ini nulls first, e.criado_em)
    from public.agenda_eventos e
    where e.funcionario_id = f.id and not e.feito and e.data between v_hoje and v_hoje + 30
  ), '[]'::jsonb);
end $$;
revoke all on function public.func_agenda(text) from public;
grant execute on function public.func_agenda(text) to anon, authenticated;
