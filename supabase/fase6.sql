-- =============================================================================
-- Fase 6: planos pagos (Pro / Empresarial), assinatura via Mercado Pago,
-- limites por plano e contas de equipe (Empresarial).
-- =============================================================================
-- O QUE MUDA:
--   1. subscriptions: um registro por usuário com o plano ativo. Sem registro
--      (ou vencido) = plano "gratis". Só a Edge Function do webhook do Mercado
--      Pago escreve aqui — o usuário nunca escolhe o próprio plano direto no
--      banco, senão qualquer um vira "empresarial" de graça editando a chamada.
--   2. workspace_members: convite de equipe do plano Empresarial. Quem é
--      convidado usa a cota de IA e o catálogo de materiais/ferragens do dono,
--      mas cada um continua com o próprio login e os próprios projetos.
--   3. Os limites (projetos, IA por dia, marca d'água) saem do plano de cada
--      usuário, calculados aqui no banco — o mesmo número que aparece em
--      `src/lib/plans.ts`, para a tela e o servidor nunca discordarem.
--   4. consume_ai_render / consume_ai_text deixam de receber o limite por
--      parâmetro (a Edge Function podia mandar qualquer número): agora o
--      limite vem do plano de quem está chamando.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. subscriptions — plano ativo de cada usuário
-- -----------------------------------------------------------------------------
create table if not exists subscriptions (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  plan                text not null check (plan in ('pro', 'empresarial')),
  period_months       integer not null check (period_months in (1, 3, 6, 12, 24)),
  status              text not null default 'pending'
    check (status in ('active', 'pending', 'paused', 'canceled')),
  mp_preapproval_id   text unique,
  current_period_end  timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on table subscriptions is
  'Assinatura Mercado Pago de cada usuário. Sem registro (ou status não "active") = plano grátis. Só o webhook (service_role) escreve.';

alter table subscriptions enable row level security;

drop policy if exists "Assinatura: dono lê" on subscriptions;
create policy "Assinatura: dono lê"
  on subscriptions for select
  to authenticated
  using (user_id = auth.uid());

-- Sem policy de insert/update/delete para authenticated: só service_role
-- (RLS não se aplica a ele) grava, a partir do webhook do Mercado Pago.

-- -----------------------------------------------------------------------------
-- 2. workspace_members — equipe do plano Empresarial
-- -----------------------------------------------------------------------------
-- O convite é por e-mail: o dono digita o e-mail de quem vai entrar, e quando
-- essa pessoa loga (com esse mesmo e-mail) o convite vira "active" sozinho —
-- sem precisar de link de convite nem de enviar e-mail pelo sistema.
create table if not exists workspace_members (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users (id) on delete cascade,
  member_user_id uuid references auth.users (id) on delete cascade,
  invited_email  text not null check (invited_email = lower(invited_email)),
  status         text not null default 'pending' check (status in ('pending', 'active')),
  created_at     timestamptz not null default now(),
  unique (owner_id, invited_email)
);

comment on table workspace_members is
  'Convites de equipe do plano Empresarial: quem loga com invited_email passa a usar o catálogo e a cota de IA do dono.';

create index if not exists idx_workspace_members_email on workspace_members (invited_email);
create index if not exists idx_workspace_members_member on workspace_members (member_user_id);

alter table workspace_members enable row level security;

drop policy if exists "Equipe: dono gerencia (select)" on workspace_members;
create policy "Equipe: dono gerencia (select)"
  on workspace_members for select
  to authenticated
  using (owner_id = auth.uid() or member_user_id = auth.uid());

drop policy if exists "Equipe: dono convida" on workspace_members;
create policy "Equipe: dono convida"
  on workspace_members for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "Equipe: dono remove" on workspace_members;
create policy "Equipe: dono remove"
  on workspace_members for delete
  to authenticated
  using (owner_id = auth.uid());

-- Liga o convite pendente ao usuário logado, quando o e-mail bate. Roda com os
-- privilégios de quem chama (não security definer): só enxerga e só marca como
-- "active" a própria linha, porque o e-mail vem de auth.jwt(), não de um
-- parâmetro que o cliente poderia forjar.
create or replace function accept_pending_workspace_invites()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  updated integer;
begin
  update workspace_members
     set member_user_id = auth.uid(), status = 'active'
   where invited_email = lower(coalesce(auth.jwt() ->> 'email', ''))
     and status = 'pending';
  get diagnostics updated = row_count;
  return updated;
end;
$$;

revoke all on function accept_pending_workspace_invites() from public, anon;
grant execute on function accept_pending_workspace_invites() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Plano e limites — uma verdade só, usada pelas funções abaixo
-- -----------------------------------------------------------------------------
-- Plano de fato de um usuário: o dele, se tiver assinatura ativa em dia; senão
-- "gratis". security definer porque authenticated não pode ler a linha de
-- outra pessoa (RLS de subscriptions), mas aqui só devolvemos o nome do plano.
create or replace function user_plan(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select plan from subscriptions
       where user_id = p_user
         and status = 'active'
         and (current_period_end is null or current_period_end > now())
    ),
    'gratis'
  );
$$;

revoke all on function user_plan(uuid) from public, anon;
grant execute on function user_plan(uuid) to authenticated, service_role;

-- Dono "efetivo" de um usuário: ele mesmo, ou o dono da equipe Empresarial da
-- qual ele faz parte. Cota de IA e catálogo de materiais/ferragens seguem o
-- dono, para convidar gente não multiplicar cota de graça.
create or replace function effective_owner(p_user uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select owner_id from workspace_members where member_user_id = p_user and status = 'active' limit 1),
    p_user
  );
$$;

revoke all on function effective_owner(uuid) from public, anon;
grant execute on function effective_owner(uuid) to authenticated, service_role;

create or replace function plan_ai_render_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'empresarial' then 30
    when 'pro' then 8
    else 2
  end;
$$;

create or replace function plan_ai_text_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'empresarial' then 80
    when 'pro' then 20
    else 5
  end;
$$;

-- null = sem limite (Empresarial).
create or replace function plan_max_projects(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'empresarial' then null
    when 'pro' then 10
    else 2
  end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Cota de IA por plano (troca a versão de fase5.sql: limite não vem mais
--    por parâmetro, e sim do plano de quem chama — ou do dono da equipe dele).
-- -----------------------------------------------------------------------------
drop function if exists consume_ai_render(uuid, integer);

create or replace function consume_ai_render(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  billed_to uuid := effective_owner(p_user);
  daily_limit integer := plan_ai_render_limit(user_plan(billed_to));
  used integer;
begin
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

create or replace function refund_ai_render(p_user uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update ai_usage
     set renders = greatest(renders - 1, 0)
   where user_id = effective_owner(p_user)
     and day = (now() at time zone 'utc')::date;
$$;

drop function if exists consume_ai_text(uuid, integer);

create or replace function consume_ai_text(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  billed_to uuid := effective_owner(p_user);
  daily_limit integer := plan_ai_text_limit(user_plan(billed_to));
  used integer;
begin
  insert into ai_usage as u (user_id, day, renders, texts)
  values (billed_to, (now() at time zone 'utc')::date, 0, 1)
  on conflict (user_id, day)
  do update set texts = u.texts + 1
    where u.texts < daily_limit
  returning u.texts into used;

  if used is null then
    raise exception 'ai_quota_exceeded' using errcode = 'P0001';
  end if;

  return daily_limit - used;
end;
$$;

revoke all on function consume_ai_render(uuid) from public, anon, authenticated;
revoke all on function refund_ai_render(uuid) from public, anon, authenticated;
revoke all on function consume_ai_text(uuid) from public, anon, authenticated;
grant execute on function consume_ai_render(uuid) to service_role;
grant execute on function refund_ai_render(uuid) to service_role;
grant execute on function consume_ai_text(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- 5. Limite de projetos por plano — trigger no insert (defesa em profundidade,
--    igual às outras regras de negócio que já ficam repetidas no banco).
-- -----------------------------------------------------------------------------
create or replace function enforce_project_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  billed_to uuid := effective_owner(new.user_id);
  max_projects integer := plan_max_projects(user_plan(billed_to));
  current_count integer;
begin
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

drop trigger if exists trg_enforce_project_limit on projects;
create trigger trg_enforce_project_limit
  before insert on projects
  for each row execute function enforce_project_limit();

-- -----------------------------------------------------------------------------
-- 6. Catálogo compartilhado com a equipe: materiais e ferragens do dono também
--    aparecem (e são editáveis) para quem foi convidado.
-- -----------------------------------------------------------------------------
drop policy if exists "Materiais: base ou próprios" on materials;
create policy "Materiais: base ou próprios"
  on materials for select
  to authenticated
  using (owner_id is null or owner_id = effective_owner(auth.uid()));

drop policy if exists "Materiais: dono cria" on materials;
create policy "Materiais: dono cria"
  on materials for insert
  to authenticated
  with check (owner_id = effective_owner(auth.uid()));

drop policy if exists "Materiais: dono atualiza" on materials;
create policy "Materiais: dono atualiza"
  on materials for update
  to authenticated
  using (owner_id = effective_owner(auth.uid()))
  with check (owner_id = effective_owner(auth.uid()));

drop policy if exists "Materiais: dono remove" on materials;
create policy "Materiais: dono remove"
  on materials for delete
  to authenticated
  using (owner_id = effective_owner(auth.uid()));

drop policy if exists "Ferragens: base ou próprias" on hardware;
create policy "Ferragens: base ou próprias"
  on hardware for select
  to authenticated
  using (owner_id is null or owner_id = effective_owner(auth.uid()));

drop policy if exists "Ferragens: dono cria" on hardware;
create policy "Ferragens: dono cria"
  on hardware for insert
  to authenticated
  with check (owner_id = effective_owner(auth.uid()));

drop policy if exists "Ferragens: dono atualiza" on hardware;
create policy "Ferragens: dono atualiza"
  on hardware for update
  to authenticated
  using (owner_id = effective_owner(auth.uid()))
  with check (owner_id = effective_owner(auth.uid()));

drop policy if exists "Ferragens: dono remove" on hardware;
create policy "Ferragens: dono remove"
  on hardware for delete
  to authenticated
  using (owner_id = effective_owner(auth.uid()));
