-- =============================================================================
-- Sistema de Móveis Planejados — Schema inicial (PostgreSQL / Supabase)
-- =============================================================================
-- Convenções:
--   * Todas as tabelas usam UUID como chave primária (gen_random_uuid()).
--   * Extensão pgcrypto é necessária para gen_random_uuid(); no Supabase ela
--     já vem habilitada por padrão, mas garantimos aqui por segurança.
--   * Todas as colunas monetárias usam NUMERIC(12, 2) para evitar erros de
--     arredondamento de ponto flutuante.
--   * Todas as colunas de medida usam NUMERIC(10, 2) (milímetros com casas
--     decimais, suficiente para qualquer projeto de marcenaria).
--   * CHECK constraints replicam, no banco, as mesmas regras de negócio da
--     camada TypeScript (src/lib/validation.ts), como defesa em profundidade.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. materials — catálogo de chapas (MDF, MDP, MDF ultra/t-mdf etc.)
-- -----------------------------------------------------------------------------
create table if not exists materials (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  thickness_mm     numeric(6, 2) not null check (thickness_mm > 0),
  cost_per_sheet   numeric(12, 2) not null check (cost_per_sheet >= 0),
  sheet_width_mm   numeric(10, 2) not null check (sheet_width_mm > 0),
  sheet_height_mm  numeric(10, 2) not null check (sheet_height_mm > 0),
  type             text not null check (type in ('mdf', 'mdp', 't-mdf')),
  created_at       timestamptz not null default now()
);

comment on table materials is 'Catálogo de chapas disponíveis (MDF, MDP, T-MDF) com custo e dimensões padrão de fábrica.';

-- -----------------------------------------------------------------------------
-- 2. hardware — catálogo de ferragens e acessórios
-- -----------------------------------------------------------------------------
create table if not exists hardware (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  unit_cost   numeric(12, 2) not null check (unit_cost >= 0),
  unit_type   text not null check (unit_type in ('pç', 'par', 'metro')),
  created_at  timestamptz not null default now()
);

comment on table hardware is 'Catálogo de ferragens e acessórios (dobradiças, corrediças, puxadores etc.).';

-- -----------------------------------------------------------------------------
-- 3. projects — projetos de móveis dos usuários
-- -----------------------------------------------------------------------------
create table if not exists projects (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  name              text not null check (char_length(trim(name)) > 0),
  total_cost        numeric(12, 2) not null default 0 check (total_cost >= 0),
  created_at        timestamptz not null default now(),
  -- Tipo de móvel escolhido ao iniciar o projeto; define o template de peças.
  furniture_type    text not null default 'personalizado'
    check (furniture_type in (
      'armario_2_portas', 'estante_aberta', 'balcao_cozinha',
      'modulo_aereo', 'comoda_gavetas', 'personalizado'
    )),
  -- Medidas externas do módulo, que definem os vãos internos de encaixe.
  module_width_mm   numeric(10, 2) not null default 800
    check (module_width_mm > 0 and module_width_mm <= 4000),
  module_height_mm  numeric(10, 2) not null default 2100
    check (module_height_mm > 0 and module_height_mm <= 4000),
  module_depth_mm   numeric(10, 2) not null default 560
    check (module_depth_mm > 0 and module_depth_mm <= 4000)
);

comment on table projects is 'Projetos de móveis planejados criados pelos usuários (marceneiros/projetistas).';

create index if not exists idx_projects_user_id on projects (user_id);

-- -----------------------------------------------------------------------------
-- 4. project_components — peças paramétricas de cada projeto
-- -----------------------------------------------------------------------------
create table if not exists project_components (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects (id) on delete cascade,
  name         text not null check (char_length(trim(name)) > 0),
  width_mm     numeric(10, 2) not null check (width_mm > 0 and width_mm <= 4000),
  height_mm    numeric(10, 2) not null check (height_mm > 0 and height_mm <= 4000),
  depth_mm     numeric(10, 2) not null check (depth_mm > 0 and depth_mm <= 4000),
  material_id  uuid not null references materials (id) on delete restrict,
  quantity     integer not null default 1 check (quantity > 0 and quantity <= 500),
  -- Papel estrutural: define ONDE a peça encaixa no móvel. Consumido pelo
  -- motor de montagem em src/lib/assembly.ts.
  role         text not null default 'outro'
    check (role in (
      'lateral', 'base', 'tampo', 'fundo', 'prateleira',
      'porta', 'divisoria', 'gaveta_frente', 'outro'
    )),
  created_at   timestamptz not null default now()
);

comment on table project_components is 'Peças individuais (laterais, prateleiras, portas etc.) que compõem um projeto.';

create index if not exists idx_project_components_project_id on project_components (project_id);
create index if not exists idx_project_components_material_id on project_components (material_id);

-- -----------------------------------------------------------------------------
-- 4b. project_hardware — ferragens selecionadas por projeto (tabela de apoio,
-- necessária para o orçamento consolidado de ferragens, mencionada no
-- requisito B.2 do motor de cálculo).
-- -----------------------------------------------------------------------------
create table if not exists project_hardware (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects (id) on delete cascade,
  hardware_id  uuid not null references hardware (id) on delete restrict,
  quantity     numeric(10, 2) not null check (quantity > 0),
  created_at   timestamptz not null default now()
);

comment on table project_hardware is 'Ferragens selecionadas para um projeto, com a quantidade necessária.';

create index if not exists idx_project_hardware_project_id on project_hardware (project_id);

-- =============================================================================
-- Row Level Security — cada usuário só acessa seus próprios projetos.
-- Materiais e ferragens são catálogos globais (somente leitura para usuários
-- autenticados; escrita restrita ao service_role / painel administrativo).
-- =============================================================================

alter table materials enable row level security;
alter table hardware enable row level security;
alter table projects enable row level security;
alter table project_components enable row level security;
alter table project_hardware enable row level security;

create policy "Catálogo de materiais é público para leitura"
  on materials for select
  to anon, authenticated
  using (true);

create policy "Catálogo de ferragens é público para leitura"
  on hardware for select
  to anon, authenticated
  using (true);

create policy "Usuários veem apenas seus próprios projetos"
  on projects for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Usuários criam projetos para si mesmos"
  on projects for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Usuários atualizam apenas seus próprios projetos"
  on projects for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Usuários removem apenas seus próprios projetos"
  on projects for delete
  to authenticated
  using (auth.uid() = user_id);

create policy "Usuários gerenciam peças dos próprios projetos (select)"
  on project_components for select
  to authenticated
  using (
    exists (
      select 1 from projects
      where projects.id = project_components.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Usuários gerenciam peças dos próprios projetos (insert)"
  on project_components for insert
  to authenticated
  with check (
    exists (
      select 1 from projects
      where projects.id = project_components.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Usuários gerenciam peças dos próprios projetos (update)"
  on project_components for update
  to authenticated
  using (
    exists (
      select 1 from projects
      where projects.id = project_components.project_id
        and projects.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from projects
      where projects.id = project_components.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Usuários gerenciam peças dos próprios projetos (delete)"
  on project_components for delete
  to authenticated
  using (
    exists (
      select 1 from projects
      where projects.id = project_components.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Usuários gerenciam ferragens dos próprios projetos (select)"
  on project_hardware for select
  to authenticated
  using (
    exists (
      select 1 from projects
      where projects.id = project_hardware.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Usuários gerenciam ferragens dos próprios projetos (insert)"
  on project_hardware for insert
  to authenticated
  with check (
    exists (
      select 1 from projects
      where projects.id = project_hardware.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Usuários gerenciam ferragens dos próprios projetos (update)"
  on project_hardware for update
  to authenticated
  using (
    exists (
      select 1 from projects
      where projects.id = project_hardware.project_id
        and projects.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from projects
      where projects.id = project_hardware.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Usuários gerenciam ferragens dos próprios projetos (delete)"
  on project_hardware for delete
  to authenticated
  using (
    exists (
      select 1 from projects
      where projects.id = project_hardware.project_id
        and projects.user_id = auth.uid()
    )
  );

-- =============================================================================
-- Observação sobre total_cost:
-- O valor definitivo de `projects.total_cost` é sempre calculado pela engine
-- determinística em TypeScript (src/lib/calculator.ts), que considera
-- aproveitamento de chapa, kerf de serra e margem de lucro configurável.
-- A aplicação grava esse valor via UPDATE explícito após cada recálculo de
-- orçamento — o banco não tenta recalcular esse número de forma implícita,
-- para que a lógica de negócio permaneça em um único lugar (evitando dois
-- "motores de cálculo" divergentes).
-- =============================================================================
