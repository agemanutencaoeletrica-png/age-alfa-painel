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
