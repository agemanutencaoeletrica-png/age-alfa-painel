-- 👷 Telegram (08:00 e 14:00): lista os chamados do BH abertos que estão SEM funcionário.
-- Rodar uma vez no projeto age-servicos: Supabase -> SQL Editor -> New query -> colar -> Run.
-- Precisa já existir: supabase.sql (tabela lembrete_config, a mesma chave dos outros avisos do Telegram).
-- Sem este arquivo o Telegram continua mandando só o lembrete de atualizar os chamados (sem a lista); o painel não muda.
-- Só leitura: não grava nada.

create or replace function public.lembrete_sem_funcionario(p_chave text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cfg public.lembrete_config;
begin
  select * into cfg from public.lembrete_config where id;
  if cfg.chave is null or p_chave is distinct from cfg.chave then raise exception 'Chave invalida.'; end if;
  return coalesce((
    select jsonb_agg(x order by x.aprovado desc, x.aberto_em nulls last) from (
      select distinct on (o.chamado)
             o.chamado as chamado, o.cliente as cliente, s.categoria as categoria,
             coalesce(s.etapa, 'servico') as etapa,
             coalesce(nullif(o.portal ->> 'valor', '')::numeric, 0) as valor,
             coalesce(o.portal ->> 'osSit', '') as os_sit,
             (coalesce(o.portal ->> 'osSit', '') ~* 'aprov' and coalesce(o.portal -> 'reprovado', 'null'::jsonb) = 'null'::jsonb) as aprovado,
             o.chamado_aberto as aberto_em
        from public.servicos s join public.obras o on o.id = s.obra_id
       where s.funcionario_id is null and s.status in ('aberto', 'em_andamento')
         and o.prefeitura_id is null and coalesce(o.chamado, '') <> ''
       order by o.chamado, s.criado_em
    ) x
  ), '[]'::jsonb);
end $$;
revoke execute on function public.lembrete_sem_funcionario(text) from public;
grant execute on function public.lembrete_sem_funcionario(text) to anon, authenticated;
