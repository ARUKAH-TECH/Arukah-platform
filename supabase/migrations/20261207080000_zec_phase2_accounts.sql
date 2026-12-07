-- ZIVA EXAMINATION CONSULT (ZEC), phase 2: academic years, classes,
-- invitation codes, learner applications/accounts, ZIVA IDs, sessions.
--
-- Learners do NOT use Supabase Auth: the site's "signed-in" read policies
-- must never apply to them. Every zec_ table is closed to anon and
-- authenticated (RLS on, no policies) and is reached only from the server
-- with the service key, which gets explicit grants here.
-- No learner names are stored: the ZIVA ID is the learner's index.

create table public.zec_academic_years (
  id uuid primary key default gen_random_uuid(),
  label text not null unique check (label ~ '^[0-9]{4}/[0-9]{4}$'),
  is_active boolean not null default false,
  activated_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index zec_one_active_year on public.zec_academic_years (is_active) where is_active;

create table public.zec_classes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{1,8}$'),
  name text not null check (char_length(name) between 1 and 60),
  sort int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.zec_classes (code, name, sort) values
  ('B7', 'JHS 1 (B7)', 7), ('B8', 'JHS 2 (B8)', 8), ('B9', 'JHS 3 (B9)', 9);

create table public.zec_invite_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{6,24}$'),
  kind text not null check (kind in ('general', 'referral')),
  academic_year_id uuid references public.zec_academic_years (id),
  owner_learner_id uuid, -- referral codes: the learner who invites (FK below)
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'general') = (academic_year_id is not null)),
  check ((kind = 'referral') = (owner_learner_id is not null))
);

create table public.zec_learners (
  id uuid primary key default gen_random_uuid(),
  application_no text not null unique check (application_no ~ '^ZEC-[A-Z0-9]{6}$'),
  school text not null check (char_length(school) between 2 and 120),
  class_id uuid not null references public.zec_classes (id),
  academic_year_id uuid not null references public.zec_academic_years (id),
  invite_code_id uuid references public.zec_invite_codes (id) on delete set null,
  inviter_learner_id uuid references public.zec_learners (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended', 'inactive')),
  ziva_id text unique check (ziva_id ~ '^ZIVA/[0-9]{2}/[0-9]{4,}$'),
  password_hash text not null,
  recovery_hash text,
  parent_consent boolean not null check (parent_consent),
  missed_count int not null default 0,
  reject_reason text not null default '' check (char_length(reject_reason) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  last_login_at timestamptz,
  check ((status in ('pending', 'rejected')) or ziva_id is not null)
);
create index zec_learners_status on public.zec_learners (status, created_at desc);
create index zec_learners_class on public.zec_learners (class_id);

alter table public.zec_invite_codes
  add constraint zec_invite_codes_owner_fk foreign key (owner_learner_id) references public.zec_learners (id) on delete cascade;
create unique index zec_one_referral_per_learner on public.zec_invite_codes (owner_learner_id) where kind = 'referral' and revoked_at is null;

-- ZIVA ID numbers per two-digit year. Never decremented, so a number is
-- never reused, even after an account is deleted.
create table public.zec_id_counters (
  yy int primary key check (yy between 0 and 99),
  last_no int not null default 0
);

create table public.zec_sessions (
  token_hash text primary key,
  learner_id uuid not null references public.zec_learners (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index zec_sessions_learner on public.zec_sessions (learner_id);

create table public.zec_login_attempts (
  id bigint generated always as identity primary key,
  key text not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create index zec_login_attempts_key on public.zec_login_attempts (key, at desc);

create table public.zec_activity (
  id bigint generated always as identity primary key,
  learner_id uuid references public.zec_learners (id) on delete cascade,
  actor text not null check (actor in ('admin', 'learner', 'system')),
  action text not null,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index zec_activity_learner on public.zec_activity (learner_id, at desc);

-- Approve one pending application: next ZIVA ID for this year (Ghana time),
-- status approved, and a personal referral code. All or nothing.
create function public.zec_approve(p_learner uuid, p_referral text)
returns text language plpgsql set search_path = '' as $$
declare
  v_yy int := extract(year from (now() at time zone 'Africa/Accra'))::int % 100;
  n int;
  zid text;
begin
  perform 1 from public.zec_learners where id = p_learner and status = 'pending' for update;
  if not found then raise exception 'Only a pending application can be approved.'; end if;
  insert into public.zec_id_counters as c (yy, last_no) values (v_yy, 1)
    on conflict on constraint zec_id_counters_pkey do update set last_no = c.last_no + 1
    returning last_no into n;
  zid := 'ZIVA/' || lpad(v_yy::text, 2, '0') || '/' || lpad(n::text, 4, '0');
  update public.zec_learners set status = 'approved', ziva_id = zid, decided_at = now() where id = p_learner;
  insert into public.zec_invite_codes (code, kind, owner_learner_id) values (p_referral, 'referral', p_learner);
  insert into public.zec_activity (learner_id, actor, action, detail) values (p_learner, 'admin', 'approved', jsonb_build_object('ziva_id', zid));
  return zid;
end $$;

-- Make one academic year active: the old general code stops working and a
-- new one is issued. Earlier years and their records are kept.
create function public.zec_activate_year(p_year uuid, p_code text)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.zec_academic_years where id = p_year;
  if not found then raise exception 'Academic year not found.'; end if;
  update public.zec_academic_years set is_active = false where is_active and id <> p_year;
  update public.zec_academic_years set is_active = true, activated_at = now() where id = p_year;
  update public.zec_invite_codes set revoked_at = now() where kind = 'general' and revoked_at is null;
  insert into public.zec_invite_codes (code, kind, academic_year_id) values (p_code, 'general', p_year);
end $$;

-- Closed to everyone but the server key.
do $$
declare t text;
begin
  foreach t in array array['zec_academic_years', 'zec_classes', 'zec_invite_codes', 'zec_learners', 'zec_id_counters', 'zec_sessions', 'zec_login_attempts', 'zec_activity'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
do $$
begin
  execute format('grant usage on sequence %s to service_role', pg_get_serial_sequence('public.zec_login_attempts', 'id'));
  execute format('grant usage on sequence %s to service_role', pg_get_serial_sequence('public.zec_activity', 'id'));
end $$;
revoke execute on function public.zec_approve(uuid, text) from public, anon, authenticated;
revoke execute on function public.zec_activate_year(uuid, text) from public, anon, authenticated;
grant execute on function public.zec_approve(uuid, text) to service_role;
grant execute on function public.zec_activate_year(uuid, text) to service_role;
