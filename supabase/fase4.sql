-- =============================================================================
-- Fase 4 — preços do próprio usuário, perfil da marcenaria e ambientes 3D
-- =============================================================================
-- Rode DEPOIS de schema.sql, seed.sql e apresentacoes.sql. É idempotente.
--
--   1. materials / hardware ganham `owner_id`: o catálogo base (owner_id nulo)
--      continua igual para todos, e cada usuário cria os SEUS materiais e
--      ferragens com o SEU preço.
--   2. project_components.unit_price: valor de venda da peça, definido pelo
--      usuário (nulo = o sistema calcula).
--   3. projects.quote_extras / show_item_prices: itens extras do orçamento e a
--      opção de mostrar o valor de cada peça ao cliente.
--   4. project_scenes.room: cenário 3D (sala, cozinha…) no lugar da foto.
--   5. profiles: dados da marcenaria que aparecem na proposta.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Catálogo por usuário
-- -----------------------------------------------------------------------------
alter table materials add column if not exists owner_id uuid references auth.users (id) on delete cascade;
alter table hardware  add column if not exists owner_id uuid references auth.users (id) on delete cascade;

create index if not exists idx_materials_owner_id on materials (owner_id);
create index if not exists idx_hardware_owner_id on hardware (owner_id);

drop policy if exists "Catálogo de materiais é público para leitura" on materials;
drop policy if exists "Materiais: base ou próprios" on materials;
create policy "Materiais: base ou próprios"
  on materials for select
  to anon, authenticated
  using (owner_id is null or owner_id = auth.uid());

drop policy if exists "Materiais: dono cria" on materials;
create policy "Materiais: dono cria"
  on materials for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "Materiais: dono atualiza" on materials;
create policy "Materiais: dono atualiza"
  on materials for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "Materiais: dono remove" on materials;
create policy "Materiais: dono remove"
  on materials for delete
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "Catálogo de ferragens é público para leitura" on hardware;
drop policy if exists "Ferragens: base ou próprias" on hardware;
create policy "Ferragens: base ou próprias"
  on hardware for select
  to anon, authenticated
  using (owner_id is null or owner_id = auth.uid());

drop policy if exists "Ferragens: dono cria" on hardware;
create policy "Ferragens: dono cria"
  on hardware for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "Ferragens: dono atualiza" on hardware;
create policy "Ferragens: dono atualiza"
  on hardware for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "Ferragens: dono remove" on hardware;
create policy "Ferragens: dono remove"
  on hardware for delete
  to authenticated
  using (owner_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 2. Valor de venda por peça
-- -----------------------------------------------------------------------------
alter table project_components
  add column if not exists unit_price numeric(12, 2) check (unit_price is null or unit_price >= 0);

comment on column project_components.unit_price is
  'Valor de venda de UMA unidade, definido pelo usuário. Nulo = calculado (custo do material + margem).';

-- -----------------------------------------------------------------------------
-- 3. Extras do orçamento
-- -----------------------------------------------------------------------------
alter table projects
  add column if not exists quote_extras jsonb not null default '[]'::jsonb,
  add column if not exists show_item_prices boolean not null default true,
  add column if not exists proposal_intro text not null default '';

comment on column projects.proposal_intro is
  'Texto de abertura da proposta (gerado por IA ou escrito pelo usuário).';

comment on column projects.quote_extras is
  'Itens extras do orçamento: [{"id": "...", "label": "Montagem", "value": 350}].';

-- -----------------------------------------------------------------------------
-- 4. Ambientes 3D
-- -----------------------------------------------------------------------------
alter table project_scenes add column if not exists room jsonb;

comment on column project_scenes.room is
  'Cenário 3D pré-definido (sala, cozinha…): cômodo, objetos e posição do móvel. Nulo quando o ambiente é uma foto.';

-- -----------------------------------------------------------------------------
-- 5. Perfil da marcenaria
-- -----------------------------------------------------------------------------
create table if not exists profiles (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  business_name  text not null default '',
  phone          text not null default '',
  city           text not null default '',
  updated_at     timestamptz not null default now()
);

comment on table profiles is 'Dados da marcenaria do usuário, exibidos na proposta ao cliente.';

alter table profiles enable row level security;

drop policy if exists "Perfil: dono lê" on profiles;
create policy "Perfil: dono lê"
  on profiles for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Perfil: dono cria" on profiles;
create policy "Perfil: dono cria"
  on profiles for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Perfil: dono atualiza" on profiles;
create policy "Perfil: dono atualiza"
  on profiles for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
