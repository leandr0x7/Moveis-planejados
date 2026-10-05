-- =============================================================================
-- Fase 7: condições comerciais da proposta (prazo, pagamento, validade, aceite).
-- =============================================================================
alter table projects add column if not exists terms jsonb;

comment on column projects.terms is
  'Condições comerciais da proposta (prazo, entrada/parcelas, validade, incluso/não incluso, aceite). Nulo = padrão.';

-- Projeto com vários módulos: os módulos além do ativo (peças incluídas) ficam neste jsonb.
alter table projects add column if not exists extra_modules jsonb;

comment on column projects.extra_modules is
  'Módulos do projeto além do ativo: { activeId, activeName, activeSlot, others: [{ id, name, furnitureType, module, structuralMaterialId, manualPositions, style, pieces }] }.';

-- =============================================================================
-- Aprovação online: o cliente aprova ou pede ajuste pelo link da proposta.
-- =============================================================================
create table if not exists proposal_responses (
  id          uuid primary key default gen_random_uuid(),
  share_id    uuid not null references project_shares (id) on delete cascade,
  status      text not null check (status in ('aprovado', 'ajuste')),
  client_name text not null check (char_length(trim(client_name)) between 1 and 120),
  message     text check (message is null or char_length(message) <= 1000),
  created_at  timestamptz not null default now()
);

comment on table proposal_responses is
  'Respostas do cliente à proposta publicada. Quem grava é a função responder_apresentacao (anon); só o dono do projeto lê.';

create index if not exists idx_proposal_responses_share on proposal_responses (share_id);

alter table proposal_responses enable row level security;

drop policy if exists "Respostas: dono lê" on proposal_responses;
create policy "Respostas: dono lê"
  on proposal_responses for select
  to authenticated
  using (exists (select 1 from project_shares s where s.id = share_id and s.user_id = auth.uid()));

-- Único caminho de escrita do cliente (sem login): confere o token, limita o
-- tamanho do texto e a quantidade de respostas por link, para a página pública
-- não virar um lugar de lixo ilimitado.
create or replace function responder_apresentacao(
  share_token text,
  p_status text,
  p_name text,
  p_message text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  share_row project_shares%rowtype;
begin
  if p_status not in ('aprovado', 'ajuste') then
    raise exception 'status_invalido' using errcode = 'P0001';
  end if;
  if p_name is null or char_length(trim(p_name)) = 0 then
    raise exception 'nome_obrigatorio' using errcode = 'P0001';
  end if;

  select * into share_row
    from project_shares
   where token = share_token
     and revoked = false
     and (expires_at is null or expires_at > now());
  if not found then
    raise exception 'link_indisponivel' using errcode = 'P0001';
  end if;

  if (select count(*) from proposal_responses where share_id = share_row.id) >= 20 then
    raise exception 'limite_de_respostas' using errcode = 'P0001';
  end if;

  insert into proposal_responses (share_id, status, client_name, message)
  values (
    share_row.id,
    p_status,
    left(trim(p_name), 120),
    nullif(left(trim(coalesce(p_message, '')), 1000), '')
  );
  -- O funil acompanha a resposta do cliente: aprovou = fechado; pediu ajuste = negociando.
  update projects
     set stage = case when p_status = 'aprovado' then 'fechado' else 'negociando' end
   where id = share_row.project_id
     and stage <> 'fechado';

  return true;
end;
$$;

revoke all on function responder_apresentacao(text, text, text, text) from public;
grant execute on function responder_apresentacao(text, text, text, text) to anon, authenticated;

-- =============================================================================
-- Clientes e funil de vendas.
-- =============================================================================
create table if not exists clients (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null check (char_length(trim(name)) between 1 and 120),
  phone      text not null default '' check (char_length(phone) <= 40),
  email      text not null default '' check (char_length(email) <= 120),
  notes      text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists idx_clients_user on clients (user_id);

alter table clients enable row level security;

drop policy if exists "Clientes: dono lê" on clients;
create policy "Clientes: dono lê" on clients for select to authenticated using (user_id = effective_owner(auth.uid()));
drop policy if exists "Clientes: dono cria" on clients;
create policy "Clientes: dono cria" on clients for insert to authenticated with check (user_id = effective_owner(auth.uid()));
drop policy if exists "Clientes: dono atualiza" on clients;
create policy "Clientes: dono atualiza" on clients for update to authenticated
  using (user_id = effective_owner(auth.uid())) with check (user_id = effective_owner(auth.uid()));
drop policy if exists "Clientes: dono remove" on clients;
create policy "Clientes: dono remove" on clients for delete to authenticated using (user_id = effective_owner(auth.uid()));

alter table projects add column if not exists client_id uuid references clients (id) on delete set null;
alter table projects add column if not exists stage text not null default 'rascunho'
  check (stage in ('rascunho', 'enviado', 'negociando', 'fechado', 'perdido'));

create index if not exists idx_projects_client_id on projects (client_id);

-- =============================================================================
-- Agenda da obra e financeiro por projeto.
-- =============================================================================
create table if not exists project_events (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('visita', 'medicao', 'corte', 'montagem', 'entrega', 'outro')),
  title      text not null default '' check (char_length(title) <= 120),
  event_date date not null,
  notes      text not null default '' check (char_length(notes) <= 500),
  done       boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_project_events_user_date on project_events (user_id, event_date);
create index if not exists idx_project_events_project on project_events (project_id);

alter table project_events enable row level security;

drop policy if exists "Agenda: dono lê" on project_events;
create policy "Agenda: dono lê" on project_events for select to authenticated using (user_id = auth.uid());
drop policy if exists "Agenda: dono cria" on project_events;
create policy "Agenda: dono cria" on project_events for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from projects p where p.id = project_id and p.user_id = auth.uid()));
drop policy if exists "Agenda: dono atualiza" on project_events;
create policy "Agenda: dono atualiza" on project_events for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Agenda: dono remove" on project_events;
create policy "Agenda: dono remove" on project_events for delete to authenticated using (user_id = auth.uid());

create table if not exists project_payments (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('receita', 'custo')),
  description text not null default '' check (char_length(description) <= 120),
  amount      numeric(12, 2) not null check (amount >= 0),
  due_date    date,
  paid        boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists idx_project_payments_project on project_payments (project_id);
create index if not exists idx_project_payments_user on project_payments (user_id);

alter table project_payments enable row level security;

drop policy if exists "Financeiro: dono lê" on project_payments;
create policy "Financeiro: dono lê" on project_payments for select to authenticated using (user_id = auth.uid());
drop policy if exists "Financeiro: dono cria" on project_payments;
create policy "Financeiro: dono cria" on project_payments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from projects p where p.id = project_id and p.user_id = auth.uid()));
drop policy if exists "Financeiro: dono atualiza" on project_payments;
create policy "Financeiro: dono atualiza" on project_payments for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Financeiro: dono remove" on project_payments;
create policy "Financeiro: dono remove" on project_payments for delete to authenticated using (user_id = auth.uid());

-- =============================================================================
-- Portfólio público: página /portfolio/:slug com os trabalhos que o marceneiro
-- escolheu mostrar (sem preços, sem dados do cliente).
-- =============================================================================
alter table profiles add column if not exists slug text unique
  check (slug is null or slug ~ '^[a-z0-9-]{3,40}$');
alter table project_shares add column if not exists in_portfolio boolean not null default false;

create or replace function get_portfolio(p_slug text)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select jsonb_build_object(
    'business', jsonb_build_object('name', p.business_name, 'phone', p.phone, 'city', p.city),
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'title', s.snapshot ->> 'projectName',
            'furniture', s.snapshot ->> 'furnitureTypeName',
            'image', s.snapshot -> 'slides' -> 0 ->> 'imageUrl'
          )
          order by s.created_at desc
        )
        from (
          select * from project_shares
           where user_id = p.user_id
             and in_portfolio
             and revoked = false
             and (expires_at is null or expires_at > now())
           order by created_at desc
           limit 24
        ) s
      ),
      '[]'::jsonb
    )
  )
  from profiles p
  where p.slug = p_slug;
$$;

revoke all on function get_portfolio(text) from public;
grant execute on function get_portfolio(text) to anon, authenticated;

-- Móvel em grade (closet de parede a parede): a descrição das colunas e células do módulo ativo.
alter table projects add column if not exists grid jsonb;

comment on column projects.grid is
  'Grade do módulo ativo (colunas e células). As peças continuam em project_components; a grade permite editar a estrutura depois.';
