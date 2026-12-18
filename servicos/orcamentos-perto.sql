-- 📐 Orçamentos por perto (app do funcionário): ao sair de uma loja ou do carro, o app sugere, pelo GPS, orçamentos de chamados
-- ainda SEM funcionário que estejam perto, para ele escolher fazer ou não. Serviço de execução só vai para quem o dono direcionar.
-- Rodar no projeto age-servicos. Sem este SQL o app segue como antes (só some a lista de orçamentos por perto).

-- 1) lista: os serviços abertos do próprio funcionário + orçamentos sem funcionário, com a posição da loja (só leitura)
create or replace function public.func_orcamentos_perto(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', s.id, 'meu', (s.funcionario_id = f.id), 'categoria', s.categoria,
             'etapa', coalesce(s.etapa, case when s.descricao ~* '(fazer\s+or[cç]amento|\mor[cç]ar\M|levantamento)' then 'orcamento' else 'servico' end),
             'cliente', o.cliente, 'endereco', o.endereco, 'loja_id', o.loja_id, 'lat', l.lat, 'lng', l.lng,
             'descricao', left(coalesce(s.descricao, ''), 300))
           order by s.criado_em)
    from public.servicos s
    join public.obras o on o.id = s.obra_id
    join public.lojas l on l.id = o.loja_id and l.lat is not null and l.lng is not null
    where s.status in ('aberto', 'em_andamento') and o.prefeitura_id is null
      and (s.funcionario_id = f.id
           or (s.funcionario_id is null
               and (f.area = 'ambos' or s.categoria = f.area)
               and (s.etapa = 'orcamento' or (s.etapa is null and s.descricao ~* '(fazer\s+or[cç]amento|\mor[cç]ar\M|levantamento)'))))
  ), '[]'::jsonb);
end $$;
revoke all on function public.func_orcamentos_perto(text) from public;
grant execute on function public.func_orcamentos_perto(text) to anon, authenticated;

-- 2) o funcionário escolhe fazer: o orçamento passa a ser dele (só orçamento sem dono; fica anotado na descrição)
create or replace function public.func_assumir_orcamento(p_token text, p_servico_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f public.funcionarios; s public.servicos; v_pref uuid;
begin
  f := public._func_por_token(p_token);
  select * into s from public.servicos where id = p_servico_id for update;
  if not found then raise exception 'Serviço não encontrado.'; end if;
  if s.status not in ('aberto', 'em_andamento') then raise exception 'Este serviço não está mais aberto.'; end if;
  if s.funcionario_id = f.id then return jsonb_build_object('ok', true, 'ja_era_meu', true); end if;
  if s.funcionario_id is not null then raise exception 'Este serviço já foi passado para outro funcionário.'; end if;
  select o.prefeitura_id into v_pref from public.obras o where o.id = s.obra_id;
  if v_pref is not null then raise exception 'Serviço de prefeitura é direcionado pelo responsável.'; end if;
  if not (s.etapa = 'orcamento' or (s.etapa is null and coalesce(s.descricao, '') ~* '(fazer\s+or[cç]amento|\mor[cç]ar\M|levantamento)')) then
    raise exception 'Só é possível assumir orçamento. Serviço de execução é direcionado pelo responsável.';
  end if;
  if not (f.area = 'ambos' or s.categoria = f.area) then raise exception 'Este serviço é de outra área.'; end if;
  update public.servicos
     set funcionario_id = f.id,
         data_prevista = coalesce(data_prevista, (now() at time zone 'America/Sao_Paulo')::date),
         descricao = coalesce(descricao, '') || E'\n👷 ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')
                     || ': ' || f.nome || ' escolheu fazer este orçamento (sugestão por proximidade no app).'
   where id = s.id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.func_assumir_orcamento(text, uuid) from public;
grant execute on function public.func_assumir_orcamento(text, uuid) to anon, authenticated;
