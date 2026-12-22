-- Unified Supabase schema for HUE-SIGMA OS.
-- Domain contracts are adapted from the Saudi Agri-Swarm, MIRO ERP, and
-- HUE SIGMA Digital Media repositories. No sample records or credentials ship.

create extension if not exists pgcrypto;

-- Atomic access control and billing.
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

create index if not exists atomic_user_roles_user_id_idx on public.atomic_user_roles (user_id);
create index if not exists subscriptions_user_id_idx on public.subscriptions (user_id);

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
  on public.atomic_permissions for select to authenticated using (true);
create policy "Users can read their assigned roles"
  on public.atomic_user_roles for select to authenticated using (user_id = (select auth.uid()));
create policy "Authorized users can read role definitions"
  on public.atomic_roles for select to authenticated using (public.has_atomic_permission('access.roles.read'));
create policy "Authorized users can read role permission assignments"
  on public.atomic_role_permissions for select to authenticated using (public.has_atomic_permission('access.roles.read'));
create policy "Authorized users can read packages"
  on public.packages for select to authenticated
  using (
    public.has_atomic_permission('billing.packages.read')
    or (active and public.has_atomic_permission('billing.subscriptions.read'))
  );
create policy "Authorized users can manage packages"
  on public.packages for all to authenticated
  using (public.has_atomic_permission('billing.packages.manage'))
  with check (public.has_atomic_permission('billing.packages.manage'));
create policy "Users can read their own subscriptions"
  on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or public.has_atomic_permission('billing.subscriptions.read_all'));
create policy "Authorized users can manage subscriptions"
  on public.subscriptions for all to authenticated
  using (public.has_atomic_permission('billing.subscriptions.manage'))
  with check (public.has_atomic_permission('billing.subscriptions.manage'));

-- Agriculture telemetry and fleet records from saudi-agri-swarm-cockpit.
create table if not exists public.robots (
  id text primary key,
  code text not null unique,
  role text not null check (role in ('scout', 'worker', 'mule', 'shepherd')),
  name_en text not null,
  name_ar text,
  zone_id text not null,
  pos_x numeric(7, 2),
  pos_y numeric(7, 2),
  battery_pct integer check (battery_pct between 0 and 100),
  tank_pct integer check (tank_pct between 0 and 100),
  speed_mps numeric(6, 2),
  status text not null check (status in ('active', 'charging', 'shelter', 'idle')),
  current_task text,
  updated_at timestamptz not null default now()
);

create table if not exists public.field_telemetry (
  id uuid primary key default gen_random_uuid(),
  recorded_at timestamptz not null default now(),
  zone_id text not null,
  soil_moisture_pct numeric(5, 2),
  soil_salinity_ec numeric(6, 3),
  soil_ph numeric(4, 2),
  nitrate_ppm numeric(8, 2),
  subsurface_flow_lpm numeric(9, 2),
  ambient_temp_c numeric(5, 2),
  wind_speed_kmh numeric(5, 2),
  solar_output_kw numeric(9, 2),
  water_recovery_pct numeric(5, 2),
  carbon_captured_tons numeric(12, 2)
);

create index if not exists field_telemetry_recorded_at_idx
  on public.field_telemetry (recorded_at desc);

create table if not exists public.mission_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  unit_code text not null,
  zone_id text not null,
  severity text not null check (severity in ('nominal', 'warning', 'emergency')),
  message_en text not null,
  message_ar text
);

create table if not exists public.accounting_ledger (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null default current_date,
  reference_code text not null unique,
  title_en text not null,
  title_ar text,
  tx_type text not null check (tx_type in ('revenue', 'expense')),
  category text not null,
  zone_id text,
  amount_sar numeric(14, 2) not null check (amount_sar >= 0),
  created_at timestamptz not null default now()
);

create index if not exists accounting_ledger_entry_date_idx
  on public.accounting_ledger (entry_date desc);

-- MIRO ERP persistence contract: no default tenant, plan, or business records.
create table if not exists public.miro_erp_snapshots (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.tenant_entitlements (
  tenant_id text primary key,
  plan_tier text not null,
  sub_generators text[] not null default array[]::text[],
  sectors text[] not null default array[]::text[],
  parametric_studio_360 boolean not null default false,
  reverse_engineering_ai boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Digital media network: owned profiles, publishing, messaging, live rooms,
-- and media metadata adapted from the HUE SIGMA Digital Media repository.
create table if not exists public.huesigma_media_users (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  display_title text,
  profile_details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.huesigma_pages (
  id uuid primary key default gen_random_uuid(),
  owner_auth_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique,
  title text not null,
  category text not null,
  description text,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.huesigma_page_posts (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.huesigma_pages(id) on delete cascade,
  author_auth_id uuid not null references auth.users(id) on delete cascade,
  title text,
  content text not null,
  media_type text not null default 'text' check (media_type in ('text', 'image', 'video_reel')),
  media_storage_path text,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now()
);

create table if not exists public.huesigma_groups (
  id uuid primary key default gen_random_uuid(),
  creator_auth_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  specialty text not null,
  visibility text not null default 'invite_only' check (visibility in ('public', 'invite_only')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.huesigma_group_members (
  group_id uuid not null references public.huesigma_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'moderator')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.huesigma_group_posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.huesigma_groups(id) on delete cascade,
  author_auth_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content text not null,
  attachment_storage_path text,
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'approved', 'flagged', 'quarantined')),
  created_at timestamptz not null default now()
);

create table if not exists public.huesigma_messenger_chats (
  id uuid primary key default gen_random_uuid(),
  chat_type text not null check (chat_type in ('direct', 'group')),
  title text not null,
  created_by_auth_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.huesigma_messenger_members (
  chat_id uuid not null references public.huesigma_messenger_chats(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);

create table if not exists public.huesigma_messenger_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.huesigma_messenger_chats(id) on delete cascade,
  sender_auth_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  message_type text not null default 'text' check (message_type in ('text', 'voice_note', 'media')),
  media_storage_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.huesigma_live_rooms (
  id uuid primary key default gen_random_uuid(),
  host_auth_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  topic text,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  room_mode text not null default 'video' check (room_mode in ('audio', 'video')),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

create table if not exists public.huesigma_live_room_participants (
  room_id uuid not null references public.huesigma_live_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.huesigma_vod_items (
  id uuid primary key default gen_random_uuid(),
  creator_auth_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null,
  description text not null,
  poster_storage_path text,
  video_storage_path text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.huesigma_media_folders (
  id uuid primary key default gen_random_uuid(),
  owner_auth_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  parent_id uuid references public.huesigma_media_folders(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.huesigma_media_items (
  id uuid primary key default gen_random_uuid(),
  owner_auth_id uuid not null references auth.users(id) on delete cascade,
  folder_id uuid references public.huesigma_media_folders(id) on delete set null,
  file_name text not null,
  file_size bigint not null check (file_size >= 0),
  media_type text not null check (media_type in ('image', 'video', 'audio', 'document')),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

-- User-entered landed-cost calculations; no tariffs or market data are seeded.
create table if not exists public.trade_cost_calculations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  currency_code text not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  goods numeric(14, 2) not null check (goods >= 0),
  freight numeric(14, 2) not null check (freight >= 0),
  insurance numeric(14, 2) not null check (insurance >= 0),
  duty_percent numeric(6, 3) not null check (duty_percent between 0 and 100),
  fees numeric(14, 2) not null check (fees >= 0),
  quantity numeric(14, 3) not null check (quantity > 0),
  created_at timestamptz not null default now()
);

-- Data access is fail-closed and controlled by atomic permissions or ownership.
alter table public.robots enable row level security;
alter table public.field_telemetry enable row level security;
alter table public.mission_logs enable row level security;
alter table public.accounting_ledger enable row level security;
alter table public.miro_erp_snapshots enable row level security;
alter table public.tenant_entitlements enable row level security;
alter table public.huesigma_media_users enable row level security;
alter table public.huesigma_pages enable row level security;
alter table public.huesigma_page_posts enable row level security;
alter table public.huesigma_groups enable row level security;
alter table public.huesigma_group_members enable row level security;
alter table public.huesigma_group_posts enable row level security;
alter table public.huesigma_messenger_chats enable row level security;
alter table public.huesigma_messenger_members enable row level security;
alter table public.huesigma_messenger_messages enable row level security;
alter table public.huesigma_live_rooms enable row level security;
alter table public.huesigma_live_room_participants enable row level security;
alter table public.huesigma_vod_items enable row level security;
alter table public.huesigma_media_folders enable row level security;
alter table public.huesigma_media_items enable row level security;
alter table public.trade_cost_calculations enable row level security;

create policy "Authorized users can read robots"
  on public.robots for select to authenticated using (public.has_atomic_permission('agriculture.fleet.read'));
create policy "Authorized users can manage robots"
  on public.robots for all to authenticated using (public.has_atomic_permission('agriculture.fleet.manage'))
  with check (public.has_atomic_permission('agriculture.fleet.manage'));
create policy "Authorized users can read field telemetry"
  on public.field_telemetry for select to authenticated using (public.has_atomic_permission('agriculture.telemetry.read'));
create policy "Authorized users can insert field telemetry"
  on public.field_telemetry for insert to authenticated with check (public.has_atomic_permission('agriculture.telemetry.write'));
create policy "Authorized users can read mission logs"
  on public.mission_logs for select to authenticated using (public.has_atomic_permission('agriculture.missions.read'));
create policy "Authorized users can insert mission logs"
  on public.mission_logs for insert to authenticated with check (public.has_atomic_permission('agriculture.missions.write'));
create policy "Authorized users can read accounting ledger"
  on public.accounting_ledger for select to authenticated using (public.has_atomic_permission('accounting.ledger.read'));
create policy "Authorized users can manage accounting ledger"
  on public.accounting_ledger for all to authenticated using (public.has_atomic_permission('accounting.ledger.manage'))
  with check (public.has_atomic_permission('accounting.ledger.manage'));
create policy "Authorized users can manage ERP snapshots"
  on public.miro_erp_snapshots for all to authenticated using (public.has_atomic_permission('accounting.erp.sync'))
  with check (public.has_atomic_permission('accounting.erp.sync'));
create policy "Authorized users can manage tenant entitlements"
  on public.tenant_entitlements for all to authenticated using (public.has_atomic_permission('billing.entitlements.manage'))
  with check (public.has_atomic_permission('billing.entitlements.manage'));

create policy "Users can read their media profile"
  on public.huesigma_media_users for select to authenticated using (auth_user_id = (select auth.uid()));
create policy "Users can create their media profile"
  on public.huesigma_media_users for insert to authenticated with check (auth_user_id = (select auth.uid()));
create policy "Users can update their media profile"
  on public.huesigma_media_users for update to authenticated using (auth_user_id = (select auth.uid()))
  with check (auth_user_id = (select auth.uid()));

create policy "Users can read public or owned pages"
  on public.huesigma_pages for select to authenticated
  using (visibility = 'public' or owner_auth_id = (select auth.uid())
    or public.has_atomic_permission('media.pages.read_all'));
create policy "Users can create pages"
  on public.huesigma_pages for insert to authenticated
  with check (
    owner_auth_id = (select auth.uid())
    and (visibility = 'private' or public.has_atomic_permission('media.pages.publish'))
  );
create policy "Users can manage their pages"
  on public.huesigma_pages for update to authenticated using (owner_auth_id = (select auth.uid()))
  with check (
    owner_auth_id = (select auth.uid())
    and (visibility = 'private' or public.has_atomic_permission('media.pages.publish'))
  );
create policy "Users can delete their pages"
  on public.huesigma_pages for delete to authenticated using (owner_auth_id = (select auth.uid()));

create policy "Users can read visible page posts"
  on public.huesigma_page_posts for select to authenticated
  using (
    author_auth_id = (select auth.uid())
    or public.has_atomic_permission('media.pages.read_all')
    or exists (
      select 1 from public.huesigma_pages page
      where page.id = public.huesigma_page_posts.page_id
        and (page.owner_auth_id = (select auth.uid())
          or (page.visibility = 'public'
            and public.huesigma_page_posts.visibility = 'public'
            and public.has_atomic_permission('media.network.read')))
    )
  );
create policy "Users can publish page posts they own"
  on public.huesigma_page_posts for insert to authenticated
  with check (
    author_auth_id = (select auth.uid())
    and (visibility = 'private' or public.has_atomic_permission('media.network.publish'))
    and exists (
      select 1 from public.huesigma_pages page
      where page.id = public.huesigma_page_posts.page_id and page.owner_auth_id = (select auth.uid())
    )
  );

create policy "Users can read public or joined groups"
  on public.huesigma_groups for select to authenticated
  using (
    visibility = 'public'
    or creator_auth_id = (select auth.uid())
    or exists (
      select 1 from public.huesigma_group_members member
      where member.group_id = public.huesigma_groups.id and member.user_id = (select auth.uid())
    )
  );
create policy "Users can create groups"
  on public.huesigma_groups for insert to authenticated with check (creator_auth_id = (select auth.uid()));
create policy "Creators can update their groups"
  on public.huesigma_groups for update to authenticated using (creator_auth_id = (select auth.uid()))
  with check (creator_auth_id = (select auth.uid()));
create policy "Group members can read membership"
  on public.huesigma_group_members for select to authenticated using (user_id = (select auth.uid()));
create policy "Users can join public groups"
  on public.huesigma_group_members for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.huesigma_groups group_record
    where group_record.id = public.huesigma_group_members.group_id and group_record.visibility = 'public'
  ));
create policy "Group members can read approved posts"
  on public.huesigma_group_posts for select to authenticated using (
    moderation_status = 'approved'
    and exists (
      select 1 from public.huesigma_group_members member
      where member.group_id = public.huesigma_group_posts.group_id and member.user_id = (select auth.uid())
    )
  );
create policy "Group members can submit posts"
  on public.huesigma_group_posts for insert to authenticated with check (
    author_auth_id = (select auth.uid())
    and moderation_status = 'pending'
    and exists (
      select 1 from public.huesigma_group_members member
      where member.group_id = public.huesigma_group_posts.group_id and member.user_id = (select auth.uid())
    )
  );

create policy "Chat members can read chats"
  on public.huesigma_messenger_chats for select to authenticated
  using (exists (
    select 1 from public.huesigma_messenger_members member
    where member.chat_id = public.huesigma_messenger_chats.id and member.user_id = (select auth.uid())
  ));
create policy "Users can create chats"
  on public.huesigma_messenger_chats for insert to authenticated with check (created_by_auth_id = (select auth.uid()));
create policy "Chat members can read membership"
  on public.huesigma_messenger_members for select to authenticated using (user_id = (select auth.uid()));
create policy "Chat creators can add members"
  on public.huesigma_messenger_members for insert to authenticated with check (
    exists (
      select 1 from public.huesigma_messenger_chats chat
      where chat.id = public.huesigma_messenger_members.chat_id and chat.created_by_auth_id = (select auth.uid())
    )
  );
create policy "Chat members can read messages"
  on public.huesigma_messenger_messages for select to authenticated using (
    exists (
      select 1 from public.huesigma_messenger_members member
      where member.chat_id = public.huesigma_messenger_messages.chat_id and member.user_id = (select auth.uid())
    )
  );
create policy "Chat members can send messages"
  on public.huesigma_messenger_messages for insert to authenticated with check (
    sender_auth_id = (select auth.uid())
    and exists (
      select 1 from public.huesigma_messenger_members member
      where member.chat_id = public.huesigma_messenger_messages.chat_id and member.user_id = (select auth.uid())
    )
  );

create policy "Users can read public or owned live rooms"
  on public.huesigma_live_rooms for select to authenticated
  using (visibility = 'public' or host_auth_id = (select auth.uid()));
create policy "Users can create live rooms"
  on public.huesigma_live_rooms for insert to authenticated with check (host_auth_id = (select auth.uid()));
create policy "Hosts can update their live rooms"
  on public.huesigma_live_rooms for update to authenticated using (host_auth_id = (select auth.uid()))
  with check (host_auth_id = (select auth.uid()));
create policy "Participants can read their room memberships"
  on public.huesigma_live_room_participants for select to authenticated using (user_id = (select auth.uid()));
create policy "Users can join public live rooms"
  on public.huesigma_live_room_participants for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.huesigma_live_rooms room
      where room.id = public.huesigma_live_room_participants.room_id and room.visibility = 'public'
    )
  );
create policy "Room hosts can manage participants"
  on public.huesigma_live_room_participants for all to authenticated
  using (exists (
    select 1 from public.huesigma_live_rooms room
    where room.id = public.huesigma_live_room_participants.room_id and room.host_auth_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.huesigma_live_rooms room
    where room.id = public.huesigma_live_room_participants.room_id and room.host_auth_id = (select auth.uid())
  ));

create policy "Users can read published VOD and their drafts"
  on public.huesigma_vod_items for select to authenticated
  using (status = 'published' or creator_auth_id = (select auth.uid()));
create policy "Creators can create VOD drafts"
  on public.huesigma_vod_items for insert to authenticated
  with check (creator_auth_id = (select auth.uid()) and status = 'draft');
create policy "Creators can update VOD"
  on public.huesigma_vod_items for update to authenticated
  using (creator_auth_id = (select auth.uid()))
  with check (
    creator_auth_id = (select auth.uid())
    and (status != 'published' or public.has_atomic_permission('media.vod.publish'))
  );
create policy "Creators can delete VOD"
  on public.huesigma_vod_items for delete to authenticated
  using (creator_auth_id = (select auth.uid()));
create policy "Authorized users can publish VOD"
  on public.huesigma_vod_items for update to authenticated
  using (public.has_atomic_permission('media.vod.publish'))
  with check (public.has_atomic_permission('media.vod.publish'));
create policy "Users can manage their media folders"
  on public.huesigma_media_folders for all to authenticated
  using (owner_auth_id = (select auth.uid())) with check (owner_auth_id = (select auth.uid()));
create policy "Users can manage their media items"
  on public.huesigma_media_items for all to authenticated
  using (owner_auth_id = (select auth.uid())) with check (owner_auth_id = (select auth.uid()));
create policy "Users can manage their trade calculations"
  on public.trade_cost_calculations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

insert into public.atomic_permissions (permission_key, module_key, description)
values
  ('workspace.overview.read', 'workspace', 'Open the workspace overview'),
  ('workspace.catalog.read', 'workspace', 'Browse the module catalog'),
  ('billing.packages.read', 'billing', 'Read packages'),
  ('billing.packages.manage', 'billing', 'Create and update packages'),
  ('billing.subscriptions.read', 'billing', 'Read the current user subscriptions'),
  ('billing.subscriptions.read_all', 'billing', 'Read all subscriptions'),
  ('billing.subscriptions.manage', 'billing', 'Create and update subscriptions'),
  ('billing.entitlements.manage', 'billing', 'Manage tenant entitlements'),
  ('access.roles.read', 'access', 'Read role assignments and permission definitions'),
  ('ai.routing.use', 'ai-routing', 'Use the server-side multi-provider AI router'),
  ('accounting.costing.calculate', 'accounting-erp', 'Use the unit costing calculator'),
  ('accounting.ledger.read', 'accounting-erp', 'Read accounting ledger entries'),
  ('accounting.ledger.manage', 'accounting-erp', 'Manage accounting ledger entries'),
  ('accounting.erp.sync', 'accounting-erp', 'Synchronize MIRO ERP snapshots'),
  ('agriculture.fleet.read', 'agriculture', 'Read agricultural robot fleet records'),
  ('agriculture.fleet.manage', 'agriculture', 'Manage agricultural robot fleet records'),
  ('agriculture.telemetry.read', 'agriculture', 'Read field telemetry'),
  ('agriculture.telemetry.write', 'agriculture', 'Write field telemetry'),
  ('agriculture.missions.read', 'agriculture', 'Read robot mission logs'),
  ('agriculture.missions.write', 'agriculture', 'Write robot mission logs'),
  ('simulation.compounds.read', 'simulation-3d', 'Read live PubChem molecular structures'),
  ('design.assets.inspect', 'design-reverse-engineering', 'Inspect user-supplied SVG design files'),
  ('media.network.read', 'digital-media', 'Read published media network content'),
  ('media.network.publish', 'digital-media', 'Publish media network content'),
  ('media.pages.read_all', 'digital-media', 'Read all media network pages'),
  ('media.pages.publish', 'digital-media', 'Publish media network pages'),
  ('media.vod.publish', 'digital-media', 'Publish VOD items'),
  ('preferences.customize', 'themes-i18n', 'Change workspace theme and language direction'),
  ('media.local.process', 'digital-media', 'Process local media and subtitle files in the browser'),
  ('media.storage.manage', 'digital-media', 'Manage uploaded media assets'),
  ('trade.costing.calculate', 'global-trade', 'Calculate user-input shipment landed costs')
on conflict (permission_key) do update
set module_key = excluded.module_key,
    description = excluded.description;

grant select on public.atomic_permissions, public.atomic_user_roles to authenticated;
grant select on public.atomic_roles, public.atomic_role_permissions to authenticated;
grant select, insert, update, delete on public.packages, public.subscriptions to authenticated;
grant select, insert, update, delete on public.robots, public.field_telemetry, public.mission_logs,
  public.accounting_ledger, public.miro_erp_snapshots, public.tenant_entitlements to authenticated;
grant select, insert, update, delete on public.huesigma_media_users, public.huesigma_pages,
  public.huesigma_page_posts, public.huesigma_groups, public.huesigma_group_members,
  public.huesigma_group_posts, public.huesigma_messenger_chats, public.huesigma_messenger_members,
  public.huesigma_messenger_messages, public.huesigma_live_rooms,
  public.huesigma_live_room_participants, public.huesigma_vod_items,
  public.huesigma_media_folders, public.huesigma_media_items to authenticated;
grant select, insert, update, delete on public.trade_cost_calculations to authenticated;
