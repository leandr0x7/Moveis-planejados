-- =============================================================================
-- Fase 10: teste grátis gera no máximo 3 imagens de IA NO TOTAL (não por dia).
-- =============================================================================
-- Planos pagos continuam com a cota diária de `plan_ai_render_limit`.
-- Publique antes a função `renderizar-ambiente`, que conhece o erro novo
-- `ai_trial_exceeded`.
-- =============================================================================

create or replace function plan_trial_ai_renders()
returns integer
language sql
immutable
set search_path = public
as $$ select 3 $$;

create or replace function consume_ai_render(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  billed_to uuid := effective_owner(p_user);
  plan text := user_plan(billed_to);
  daily_limit integer := plan_ai_render_limit(plan);
  used integer;
begin
  if plan = 'gratis' then
    -- Um pedido por vez por conta: dois cliques juntos não passam do limite.
    perform pg_advisory_xact_lock(hashtextextended('ai_render:' || billed_to::text, 0));

    select coalesce(sum(renders), 0) into used from ai_usage where user_id = billed_to;
    if used >= plan_trial_ai_renders() then
      raise exception 'ai_trial_exceeded' using errcode = 'P0001';
    end if;

    insert into ai_usage as u (user_id, day, renders)
    values (billed_to, (now() at time zone 'utc')::date, 1)
    on conflict (user_id, day) do update set renders = u.renders + 1;

    return plan_trial_ai_renders() - used - 1;
  end if;

  insert into ai_usage as u (user_id, day, renders)
  values (billed_to, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day)
  do update set renders = u.renders + 1
    where u.renders < daily_limit
  returning u.renders into used;

  if used is null then
    raise exception 'ai_quota_exceeded' using errcode = 'P0001';
  end if;

  return daily_limit - used;
end;
$$;

revoke all on function consume_ai_render(uuid) from public, anon, authenticated;
grant execute on function consume_ai_render(uuid) to service_role;
