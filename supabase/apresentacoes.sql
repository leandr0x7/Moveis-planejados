-- =============================================================================
-- Fase 3 — Ambientes, apresentações e link público
-- =============================================================================
-- Rode este arquivo INTEIRO no SQL Editor do Supabase, depois de schema.sql.
-- É idempotente: pode rodar de novo sem duplicar nada (as policies são
-- recriadas com drop/create, já que o Postgres não tem "create policy if not
-- exists").
--
-- O que entra aqui:
--   1. Colunas novas em `projects` e `project_components` para reabrir o
--      projeto exatamente como foi salvo.
--   2. `project_scenes` — os ambientes (foto + calibração + posição do móvel).
--   3. `project_shares` — o snapshot imutável que o cliente vê pelo link.
--   4. `get_apresentacao(token)` — o ÚNICO caminho de leitura pública.
--   5. Buckets de Storage: `ambientes` (privado) e `apresentacoes` (público).
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Campos que faltavam para reabrir um projeto fielmente
-- -----------------------------------------------------------------------------

alter table projects add column if not exists client_name text;
alter table projects add column if not exists profit_margin_percent numeric(6, 2) not null default 30
  check (profit_margin_percent >= 0 and profit_margin_percent <= 500);
alter table projects add column if not exists structural_material_id uuid references materials (id);
alter table projects add column if not exists updated_at timestamptz not null default now();

-- Posições manuais das peças (Fase 2), no formato `{"<component_id>#<unidade>":
-- {"x_mm": 0, "y_mm": 0}}`.
--
-- Fica em jsonb no projeto, e não em duas colunas na peça, porque a chave
-- precisa do índice da UNIDADE: uma peça "Porta" com quantidade 2 gera duas
-- unidades independentes, cada uma arrastável para um lugar diferente. Duas
-- colunas na peça só conseguiriam guardar a primeira.
alter table projects add column if not exists manual_positions jsonb not null default '{}'::jsonb;

comment on column projects.manual_positions is
  'Posições manuais por unidade de peça: {"<component_id>#<unit_index>": {"x_mm": n, "y_mm": n}}.';

-- -----------------------------------------------------------------------------
-- 2. project_scenes — um ambiente (slide) por linha
-- -----------------------------------------------------------------------------

create table if not exists project_scenes (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references projects (id) on delete cascade,
  position         integer not null default 0 check (position >= 0),
  title            text not null default 'Ambiente',
  note             text not null default '',
  -- Caminho da foto ORIGINAL no bucket privado `ambientes`, para reeditar
  -- depois. A imagem composta que o cliente vê fica no snapshot.
  photo_path       text,
  photo_width_px   integer check (photo_width_px is null or photo_width_px > 0),
  photo_height_px  integer check (photo_height_px is null or photo_height_px > 0),
  -- Calibração da câmera: {"fovDeg": n, "heightMm": n, "horizonFraction": n}
  camera           jsonb not null default '{}'::jsonb,
  -- Posição no piso: {"offsetXMm": n, "distanceMm": n, "rotationYDeg": n}
  placement        jsonb not null default '{}'::jsonb,
  -- Luz do slide: {"keyIntensity": n, "ambientIntensity": n, ...}
  lighting         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);

comment on table project_scenes is
  'Ambientes de um projeto: foto real do cliente, calibração de perspectiva e posição do móvel no piso.';

create index if not exists idx_project_scenes_project_id on project_scenes (project_id, position);

-- -----------------------------------------------------------------------------
-- 3. project_shares — o link do cliente
-- -----------------------------------------------------------------------------

create table if not exists project_shares (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  token        text not null unique check (char_length(token) between 16 and 64),
  client_name  text,
  -- Snapshot IMUTÁVEL: slides já compostos e relatório na versão do cliente.
  -- O projeto pode mudar depois; o que o cliente aprovou não muda.
  snapshot     jsonb not null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz,
  revoked      boolean not null default false
);

comment on table project_shares is
  'Apresentações publicadas. Leitura pública SÓ via get_apresentacao(token) — esta tabela não tem policy de select para anon.';

create index if not exists idx_project_shares_project_id on project_shares (project_id);
create index if not exists idx_project_shares_user_id on project_shares (user_id);

-- -----------------------------------------------------------------------------
-- 4. RLS
-- -----------------------------------------------------------------------------

alter table project_scenes enable row level security;
alter table project_shares enable row level security;

drop policy if exists "Ambientes: dono lê" on project_scenes;
create policy "Ambientes: dono lê"
  on project_scenes for select
  to authenticated
  using (
    exists (
      select 1 from projects
      where projects.id = project_scenes.project_id
        and projects.user_id = auth.uid()
    )
  );

drop policy if exists "Ambientes: dono insere" on project_scenes;
create policy "Ambientes: dono insere"
  on project_scenes for insert
  to authenticated
  with check (
    exists (
      select 1 from projects
      where projects.id = project_scenes.project_id
        and projects.user_id = auth.uid()
    )
  );

drop policy if exists "Ambientes: dono atualiza" on project_scenes;
create policy "Ambientes: dono atualiza"
  on project_scenes for update
  to authenticated
  using (
    exists (
      select 1 from projects
      where projects.id = project_scenes.project_id
        and projects.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from projects
      where projects.id = project_scenes.project_id
        and projects.user_id = auth.uid()
    )
  );

drop policy if exists "Ambientes: dono remove" on project_scenes;
create policy "Ambientes: dono remove"
  on project_scenes for delete
  to authenticated
  using (
    exists (
      select 1 from projects
      where projects.id = project_scenes.project_id
        and projects.user_id = auth.uid()
    )
  );

-- Em project_shares, o dono gerencia as próprias publicações. Note que NÃO
-- existe policy para `anon`: sem isso, um `select * from project_shares` com a
-- chave anônima listaria os tokens de todos os clientes de todos os usuários.
drop policy if exists "Apresentações: dono lê" on project_shares;
create policy "Apresentações: dono lê"
  on project_shares for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Apresentações: dono publica" on project_shares;
create policy "Apresentações: dono publica"
  on project_shares for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from projects
      where projects.id = project_shares.project_id
        and projects.user_id = auth.uid()
    )
  );

drop policy if exists "Apresentações: dono revoga" on project_shares;
create policy "Apresentações: dono revoga"
  on project_shares for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Apresentações: dono apaga" on project_shares;
create policy "Apresentações: dono apaga"
  on project_shares for delete
  to authenticated
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 5. get_apresentacao — leitura pública de UMA apresentação, pelo token
-- -----------------------------------------------------------------------------
-- `security definer` roda com os privilégios do dono da função, contornando o
-- RLS de propósito e de forma controlada: a função recebe o token, devolve
-- apenas aquele snapshot e não expõe nenhuma outra coluna (nem o project_id,
-- nem o user_id). Não há como listar apresentações por este caminho.
--
-- `set search_path = public` é obrigatório em security definer: sem isso, um
-- search_path manipulado pelo chamador poderia apontar as tabelas para outro
-- schema.
create or replace function get_apresentacao(share_token text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select s.snapshot
  from project_shares s
  where s.token = share_token
    and s.revoked = false
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

comment on function get_apresentacao(text) is
  'Único caminho de leitura pública das apresentações: recebe o token e devolve apenas aquele snapshot.';

revoke all on function get_apresentacao(text) from public;
grant execute on function get_apresentacao(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6. Buckets de Storage
-- -----------------------------------------------------------------------------
-- `ambientes`: fotos originais, PRIVADAS. Servem para reabrir e reajustar o
--              ambiente depois; ninguém além do dono precisa vê-las.
-- `apresentacoes`: slides já compostos, PÚBLICOS. É o que o cliente abre no
--              celular, sem login e sem WebGL.

insert into storage.buckets (id, name, public)
values ('ambientes', 'ambientes', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('apresentacoes', 'apresentacoes', true)
on conflict (id) do nothing;

-- Cada usuário só mexe na própria pasta: o primeiro nível do caminho é o uid.
drop policy if exists "Fotos de ambiente: dono gerencia" on storage.objects;
create policy "Fotos de ambiente: dono gerencia"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'ambientes'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'ambientes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Slides publicados: leitura pública" on storage.objects;
create policy "Slides publicados: leitura pública"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'apresentacoes');

drop policy if exists "Slides publicados: dono envia" on storage.objects;
create policy "Slides publicados: dono envia"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'apresentacoes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Slides publicados: dono atualiza" on storage.objects;
create policy "Slides publicados: dono atualiza"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'apresentacoes'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'apresentacoes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Slides publicados: dono remove" on storage.objects;
create policy "Slides publicados: dono remove"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'apresentacoes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- =============================================================================
-- Conferência rápida depois de rodar:
--   select count(*) from project_scenes;                  -- 0, tabela criada
--   select get_apresentacao('token-que-nao-existe');      -- null, sem erro
--   select id, public from storage.buckets
--    where id in ('ambientes', 'apresentacoes');          -- false / true
-- =============================================================================
