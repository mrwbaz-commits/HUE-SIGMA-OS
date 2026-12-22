create table if not exists public.atomic_permissions (
  permission_key text primary key,
  module_key text not null,
  description text not null
);

create table if not exists public.atomic_roles (
  role_key text primary key,
  description text not null
);

create table if not exists public.atomic_user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_key text not null references public.atomic_roles(role_key) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, role_key)
);

create table if not exists public.atomic_role_permissions (
  role_key text not null references public.atomic_roles(role_key) on delete cascade,
  permission_key text not null references public.atomic_permissions(permission_key) on delete cascade,
  primary key (role_key, permission_key)
);

create table if not exists public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  package_id uuid not null references public.packages(id) on delete restrict,
  status text not null check (status in ('trialing', 'active', 'past_due', 'canceled', 'incomplete')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists atomic_user_roles_user_id_idx
  on public.atomic_user_roles (user_id);
create index if not exists subscriptions_user_id_idx
  on public.subscriptions (user_id);

create or replace function public.has_atomic_permission(requested_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.atomic_user_roles user_role
    join public.atomic_role_permissions role_permission
      on role_permission.role_key = user_role.role_key
    where user_role.user_id = (select auth.uid())
      and role_permission.permission_key = requested_permission
  );
$$;

create or replace function public.my_atomic_permissions()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select role_permission.permission_key
  from public.atomic_user_roles user_role
  join public.atomic_role_permissions role_permission
    on role_permission.role_key = user_role.role_key
  where user_role.user_id = (select auth.uid())
  order by role_permission.permission_key;
$$;

revoke all on function public.has_atomic_permission(text) from public;
revoke all on function public.my_atomic_permissions() from public;
grant execute on function public.has_atomic_permission(text) to authenticated;
grant execute on function public.my_atomic_permissions() to authenticated;

alter table public.atomic_permissions enable row level security;
alter table public.atomic_roles enable row level security;
alter table public.atomic_user_roles enable row level security;
alter table public.atomic_role_permissions enable row level security;
alter table public.packages enable row level security;
alter table public.subscriptions enable row level security;

create policy "Users can read atomic permission definitions"
  on public.atomic_permissions for select to authenticated
  using (true);

create policy "Users can read their assigned roles"
  on public.atomic_user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Authorized users can read role definitions"
  on public.atomic_roles for select to authenticated
  using (public.has_atomic_permission('access.roles.read'));

create policy "Authorized users can read role permission assignments"
  on public.atomic_role_permissions for select to authenticated
  using (public.has_atomic_permission('access.roles.read'));

create policy "Authorized users can read packages"
  on public.packages for select to authenticated
  using (
    public.has_atomic_permission('billing.packages.read')
    or (
      active
      and public.has_atomic_permission('billing.subscriptions.read')
    )
  );

create policy "Authorized users can manage packages"
  on public.packages for all to authenticated
  using (public.has_atomic_permission('billing.packages.manage'))
  with check (public.has_atomic_permission('billing.packages.manage'));

create policy "Users can read their own subscriptions"
  on public.subscriptions for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_atomic_permission('billing.subscriptions.read_all')
  );

create policy "Authorized users can manage subscriptions"
  on public.subscriptions for all to authenticated
  using (public.has_atomic_permission('billing.subscriptions.manage'))
  with check (public.has_atomic_permission('billing.subscriptions.manage'));

insert into public.atomic_permissions (permission_key, module_key, description)
values
  ('workspace.overview.read', 'workspace', 'Open the workspace overview'),
  ('workspace.catalog.read', 'workspace', 'Browse the module catalog'),
  ('billing.packages.read', 'billing', 'Read packages'),
  ('billing.packages.manage', 'billing', 'Create and update packages'),
  ('billing.subscriptions.read', 'billing', 'Read the current user subscriptions'),
  ('billing.subscriptions.read_all', 'billing', 'Read all subscriptions'),
  ('billing.subscriptions.manage', 'billing', 'Create and update subscriptions'),
  ('access.roles.read', 'access', 'Read role assignments and permission definitions'),
  ('ai.routing.use', 'ai-routing', 'Use the server-side multi-provider AI router'),
  ('accounting.costing.calculate', 'accounting-erp', 'Use the unit costing calculator'),
  ('simulation.compounds.read', 'simulation-3d', 'Read live PubChem molecular structures'),
  ('design.assets.inspect', 'design-reverse-engineering', 'Inspect user-supplied SVG design files'),
  ('preferences.customize', 'themes-i18n', 'Change workspace theme and language direction'),
  ('media.local.process', 'digital-media', 'Process local media and subtitle files in the browser'),
  ('trade.costing.calculate', 'global-trade', 'Calculate user-input shipment landed costs')
on conflict (permission_key) do update
set module_key = excluded.module_key,
    description = excluded.description;
