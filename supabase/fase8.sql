-- =============================================================================
-- Fase 8: teste grátis — quem se cadastra ganha 3 projetos com todas as
-- funcionalidades (IA no nível do Pro). Depois disso, só assinando um plano.
-- =============================================================================
-- O contador é "projetos já criados no teste", não "projetos salvos agora":
-- apagar um projeto não devolve o teste, senão o grátis vira ilimitado.
-- Só o trigger (security definer) escreve em trial_usage; o usuário só lê.
-- =============================================================================

create table if not exists trial_usage (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  projects_created integer not null default 0
);

alter table trial_usage enable row level security;

drop policy if exists "Teste: dono lê" on trial_usage;
create policy "Teste: dono lê"
  on trial_usage for select
  to authenticated
  using (user_id = auth.uid());

-- Quem já tinha projetos antes do teste existir: conta o que já fez.
insert into trial_usage (user_id, projects_created)
select user_id, count(*) from projects group by user_id
on conflict (user_id) do nothing;

create or replace function plan_trial_projects()
returns integer
language sql
immutable
as $$ select 3 $$;

-- Teste grátis = todas as funcionalidades, com a cota de IA do Pro.
create or replace function plan_ai_render_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'empresarial' then 30
    else 8
  end;
$$;

create or replace function plan_ai_text_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'empresarial' then 80
    else 20
  end;
$$;

create or replace function plan_max_projects(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'empresarial' then null
    when 'pro' then 10
    else 3
  end;
$$;

create or replace function enforce_project_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  billed_to uuid := effective_owner(new.user_id);
  plan text := user_plan(billed_to);
  max_projects integer := plan_max_projects(plan);
  current_count integer;
  used integer;
begin
  if plan = 'gratis' then
    insert into trial_usage as t (user_id, projects_created)
    values (new.user_id, 1)
    on conflict (user_id)
    do update set projects_created = t.projects_created + 1
      where t.projects_created < plan_trial_projects()
    returning t.projects_created into used;

    if used is null then
      raise exception 'trial_limit_reached' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if max_projects is null then
    return new;
  end if;

  select count(*) into current_count from projects where user_id = new.user_id;
  if current_count >= max_projects then
    raise exception 'project_limit_reached' using errcode = 'P0001';
  end if;

  return new;
end;
$$;
