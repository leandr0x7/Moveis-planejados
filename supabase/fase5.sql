-- =============================================================================
-- Fase 5 — acabamento do móvel, novos modelos e imagens realistas por IA
-- =============================================================================
-- Rode DEPOIS de fase4.sql. É idempotente.
--
--   1. projects.style: acabamento, puxador, base e detalhes do móvel (só visual).
--   2. projects.furniture_type deixa de ser uma lista fechada: os modelos novos
--      (guarda-roupa de correr, rack, criado-mudo…) não cabiam no CHECK antigo.
--   3. project_scenes: imagem realista gerada por IA para o ambiente.
--   4. ai_usage: cota diária de imagens por usuário. Cada geração custa dinheiro
--      da chave de API, e o cadastro é aberto — sem cota, qualquer conta nova
--      poderia gastar o crédito. As funções de cota só rodam pela Edge Function
--      (service_role); o usuário não consegue chamá-las nem zerar o contador.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Estilo do móvel
-- -----------------------------------------------------------------------------
alter table projects add column if not exists style jsonb not null default '{}'::jsonb;

comment on column projects.style is
  'Aparência do móvel: {"structureFinish","frontFinish","handle","handleColor","plinth","led","decor"}. Não altera peças nem custo.';

-- -----------------------------------------------------------------------------
-- 2. Tipos de móvel
-- -----------------------------------------------------------------------------
alter table projects drop constraint if exists projects_furniture_type_check;
alter table projects
  add constraint projects_furniture_type_check
  check (furniture_type ~ '^[a-z0-9_]{1,60}$');

-- -----------------------------------------------------------------------------
-- 3. Imagem de IA por ambiente
-- -----------------------------------------------------------------------------
alter table project_scenes add column if not exists ai_image_path text;
alter table project_scenes add column if not exists ai_image_use boolean not null default true;
alter table project_scenes add column if not exists ai_image_style text;

comment on column project_scenes.ai_image_path is
  'Caminho da imagem realista (IA) no bucket privado `ambientes`. Quando ai_image_use é true, ela vale no slide, no PDF e no link.';

-- -----------------------------------------------------------------------------
-- 4. Cota diária de imagens de IA
-- -----------------------------------------------------------------------------
create table if not exists ai_usage (
  user_id  uuid    not null references auth.users (id) on delete cascade,
  day      date    not null default ((now() at time zone 'utc')::date),
  renders  integer not null default 0 check (renders >= 0),
  primary key (user_id, day)
);

comment on table ai_usage is 'Imagens de IA geradas por usuário por dia (UTC). Só a Edge Function escreve.';

-- RLS ligado e SEM policies: nenhum papel de usuário lê nem escreve direto.
alter table ai_usage enable row level security;

-- Reserva uma geração. Devolve quantas ainda restam hoje; levanta erro se a
-- cota acabou. O `where` do upsert é o que impede passar do limite mesmo com
-- várias requisições ao mesmo tempo.
create or replace function consume_ai_render(p_user uuid, p_daily_limit integer default 20)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
begin
  insert into ai_usage as u (user_id, day, renders)
  values (p_user, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day)
  do update set renders = u.renders + 1
    where u.renders < p_daily_limit
  returning u.renders into used;

  if used is null then
    raise exception 'ai_quota_exceeded' using errcode = 'P0001';
  end if;

  return p_daily_limit - used;
end;
$$;

-- Devolve uma geração que falhou (a IA não respondeu), para não cobrar cota à toa.
create or replace function refund_ai_render(p_user uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update ai_usage
     set renders = greatest(renders - 1, 0)
   where user_id = p_user
     and day = (now() at time zone 'utc')::date;
$$;

revoke all on function consume_ai_render(uuid, integer) from public, anon, authenticated;
revoke all on function refund_ai_render(uuid) from public, anon, authenticated;
grant execute on function consume_ai_render(uuid, integer) to service_role;
grant execute on function refund_ai_render(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- 5. Cota diária do texto da proposta (IA de texto)
-- -----------------------------------------------------------------------------
-- O texto custa bem menos que a imagem, mas sem limite qualquer conta poderia
-- ficar chamando a função em laço. Fica no mesmo registro diário do usuário.
alter table ai_usage add column if not exists texts integer not null default 0 check (texts >= 0);

create or replace function consume_ai_text(p_user uuid, p_daily_limit integer default 60)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
begin
  insert into ai_usage as u (user_id, day, renders, texts)
  values (p_user, (now() at time zone 'utc')::date, 0, 1)
  on conflict (user_id, day)
  do update set texts = u.texts + 1
    where u.texts < p_daily_limit
  returning u.texts into used;

  if used is null then
    raise exception 'ai_quota_exceeded' using errcode = 'P0001';
  end if;

  return p_daily_limit - used;
end;
$$;

revoke all on function consume_ai_text(uuid, integer) from public, anon, authenticated;
grant execute on function consume_ai_text(uuid, integer) to service_role;
