-- 📅 Meus dias trabalhados: o funcionário vê, no app dele, os dias que trabalhou (só para ACOMPANHAR; sem PDF, planilha ou compartilhar).
-- Rode no Supabase (projeto age-servicos) → SQL Editor → New query → colar → Run. Pode rodar mais de uma vez.
-- Sem este SQL o botão "Meus dias" aparece avisando que ainda não está ligado; o resto do app segue igual.
-- Só LÊ os registros do próprio funcionário (pelo link pessoal/token), dos últimos 93 dias, horário de Brasília. Não altera nada.
create or replace function public.func_meus_dias(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios;
begin
  f := public._func_por_token(p_token);
  return coalesce((
    select jsonb_agg(x order by x->>'dia' desc) from (
      select jsonb_build_object(
        'dia', d.dia,
        'entrada', to_char(min(d.t) filter (where d.tipo = 'chegada') at time zone 'America/Sao_Paulo', 'HH24:MI'),
        'saida', to_char(max(d.t) filter (where d.tipo = 'saida') at time zone 'America/Sao_Paulo', 'HH24:MI'),
        'lojas', (select coalesce(jsonb_agg(distinct o.cliente), '[]'::jsonb)
                    from public.pontos p2 join public.servicos s2 on s2.id = p2.servico_id join public.obras o on o.id = s2.obra_id
                   where p2.funcionario_id = f.id and (p2.criado_em at time zone 'America/Sao_Paulo')::date = d.dia and p2.tipo = 'chegada'),
        'relatorios', (select count(*) from public.relatorios r
                        where r.funcionario_id = f.id and (r.criado_em at time zone 'America/Sao_Paulo')::date = d.dia)
      ) as x
      from (
        select (p.criado_em at time zone 'America/Sao_Paulo')::date as dia, p.criado_em as t, p.tipo
          from public.pontos p
         where p.funcionario_id = f.id and p.criado_em >= now() - interval '93 days'
      ) d
      group by d.dia
    ) z
  ), '[]'::jsonb);
end $$;
revoke all on function public.func_meus_dias(text) from public;
grant execute on function public.func_meus_dias(text) to anon, authenticated;
