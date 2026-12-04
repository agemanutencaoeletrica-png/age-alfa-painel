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
