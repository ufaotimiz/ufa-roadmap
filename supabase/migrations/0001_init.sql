-- =============================================================================
-- Roadmap — Migration 0001: Foundation
-- profiles, workspaces, workspace_members + RLS + auth.users trigger
-- =============================================================================

-- Extensions
create extension if not exists "pgcrypto";
create extension if not exists "moddatetime";

-- -----------------------------------------------------------------------------
-- profiles (espelho de auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text unique not null,
  display_name  text,
  avatar_url    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure moddatetime(updated_at);

-- -----------------------------------------------------------------------------
-- workspaces
-- -----------------------------------------------------------------------------
create table if not exists public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text unique not null,
  owner_id    uuid not null references public.profiles(id) on delete restrict,
  icon        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists workspaces_owner_idx on public.workspaces(owner_id);

create trigger workspaces_set_updated_at
  before update on public.workspaces
  for each row execute procedure moddatetime(updated_at);

-- -----------------------------------------------------------------------------
-- workspace_members
-- -----------------------------------------------------------------------------
do $$ begin
  if not exists (select 1 from pg_type where typname = 'workspace_role') then
    create type public.workspace_role as enum ('owner','admin','editor','viewer');
  end if;
end $$;

create table if not exists public.workspace_members (
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  role          public.workspace_role not null default 'editor',
  invited_by    uuid references public.profiles(id) on delete set null,
  joined_at     timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index if not exists workspace_members_user_idx
  on public.workspace_members(user_id);

-- -----------------------------------------------------------------------------
-- Helper: is_member(workspace, min_role)
-- -----------------------------------------------------------------------------
create or replace function public.is_member(
  ws_id     uuid,
  min_role  public.workspace_role default 'viewer'
)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists(
    select 1 from public.workspace_members m
    where m.workspace_id = ws_id
      and m.user_id      = auth.uid()
      and case min_role
        when 'viewer' then true
        when 'editor' then m.role in ('owner','admin','editor')
        when 'admin'  then m.role in ('owner','admin')
        when 'owner'  then m.role = 'owner'
      end
  );
$$;

grant execute on function public.is_member(uuid, public.workspace_role) to authenticated;

-- -----------------------------------------------------------------------------
-- Trigger: cria profile quando user se cadastra (auth.users → profiles)
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- =============================================================================
-- RLS
-- =============================================================================
alter table public.profiles          enable row level security;
alter table public.workspaces        enable row level security;
alter table public.workspace_members enable row level security;

-- -----------------------------------------------------------------------------
-- profiles policies
-- -----------------------------------------------------------------------------
drop policy if exists "profiles_select_self_or_co_member" on public.profiles;
create policy "profiles_select_self_or_co_member"
  on public.profiles for select
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.workspace_members me
      join public.workspace_members other on other.workspace_id = me.workspace_id
      where me.user_id = auth.uid() and other.user_id = profiles.id
    )
  );

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- -----------------------------------------------------------------------------
-- workspaces policies
-- -----------------------------------------------------------------------------
drop policy if exists "workspaces_select_member" on public.workspaces;
create policy "workspaces_select_member"
  on public.workspaces for select
  using (public.is_member(id, 'viewer'));

drop policy if exists "workspaces_insert_self_owner" on public.workspaces;
create policy "workspaces_insert_self_owner"
  on public.workspaces for insert
  with check (owner_id = auth.uid());

drop policy if exists "workspaces_update_admin" on public.workspaces;
create policy "workspaces_update_admin"
  on public.workspaces for update
  using (public.is_member(id, 'admin'))
  with check (public.is_member(id, 'admin'));

drop policy if exists "workspaces_delete_owner" on public.workspaces;
create policy "workspaces_delete_owner"
  on public.workspaces for delete
  using (public.is_member(id, 'owner'));

-- -----------------------------------------------------------------------------
-- workspace_members policies
-- -----------------------------------------------------------------------------
drop policy if exists "members_select_co_member" on public.workspace_members;
create policy "members_select_co_member"
  on public.workspace_members for select
  using (public.is_member(workspace_id, 'viewer'));

-- Owner inicial: insert quando user_id = auth.uid() E (a) ainda não existe nenhum
-- membro no workspace (bootstrap) OU (b) o caller é admin+.
drop policy if exists "members_insert_self_bootstrap_or_admin" on public.workspace_members;
create policy "members_insert_self_bootstrap_or_admin"
  on public.workspace_members for insert
  with check (
    (
      user_id = auth.uid()
      and not exists (
        select 1 from public.workspace_members m
        where m.workspace_id = workspace_members.workspace_id
      )
    )
    or public.is_member(workspace_id, 'admin')
  );

drop policy if exists "members_update_admin" on public.workspace_members;
create policy "members_update_admin"
  on public.workspace_members for update
  using (public.is_member(workspace_id, 'admin'))
  with check (public.is_member(workspace_id, 'admin'));

drop policy if exists "members_delete_admin_or_self" on public.workspace_members;
create policy "members_delete_admin_or_self"
  on public.workspace_members for delete
  using (
    public.is_member(workspace_id, 'admin')
    or user_id = auth.uid()
  );
