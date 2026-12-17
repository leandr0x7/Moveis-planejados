-- =============================================================================
-- Fase 9: notificação das respostas do cliente (aprovou / pediu ajuste).
-- A resposta nasce "não lida"; o sino da tela inicial mostra as não lidas.
-- =============================================================================
alter table proposal_responses add column if not exists read_at timestamptz;

create index if not exists idx_proposal_responses_unread
  on proposal_responses (share_id) where read_at is null;

-- O dono só marca como lida: sem policy de update, ele não consegue mudar o
-- que o cliente escreveu.
create or replace function marcar_respostas_lidas(p_ids uuid[])
returns void
language sql
security definer
set search_path = public
as $$
  update proposal_responses r
     set read_at = now()
    from project_shares s
   where r.share_id = s.id
     and s.user_id = auth.uid()
     and r.id = any (p_ids)
     and r.read_at is null;
$$;

revoke all on function marcar_respostas_lidas(uuid[]) from public;
grant execute on function marcar_respostas_lidas(uuid[]) to authenticated;
