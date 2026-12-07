-- ZEC Version 2: teacher contributors, teacher examination submissions,
-- timetable/duration settings. Additive only: no existing table loses data.
-- Every new table is closed to the browser (RLS on, no policies, grants only
-- to service_role) and is reached only through server code.

-- Mathematics and Science interchangeable permission.
alter table public.zec_subjects add column if not exists maths_science boolean not null default false;

-- Simple key/value settings (minutes per mark, late-start allowance).
create table public.zec_settings (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.zec_settings (key, value) values
  ('minutes_per_mark', '{"mcq": 1, "tf": 0.5, "gap": 1, "short": 1.5, "essay": 2, "practical": 2}'),
  ('start_window_min', '30');

create table public.zec_teachers (
  id uuid primary key default gen_random_uuid(),
  application_no text not null unique check (application_no ~ '^ZT-[A-Z0-9]{6}$'),
  full_name text not null check (char_length(full_name) between 3 and 100),
  school text not null check (char_length(school) between 3 and 120),
  phone text not null unique check (phone ~ '^0[0-9]{9}$'),
  password_hash text not null,
  wanted_subjects text not null default '' check (char_length(wanted_subjects) <= 300),
  consent boolean not null check (consent),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'deactivated')),
  admin_note text not null default '' check (char_length(admin_note) <= 500),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.zec_teacher_subjects (
  teacher_id uuid not null references public.zec_teachers (id) on delete cascade,
  subject_id uuid not null references public.zec_subjects (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (teacher_id, subject_id)
);

create table public.zec_teacher_sessions (
  token_hash text primary key,
  teacher_id uuid not null references public.zec_teachers (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on public.zec_teacher_sessions (teacher_id);

create table public.zec_teacher_notifications (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.zec_teachers (id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 800),
  link text not null default '',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.zec_teacher_notifications (teacher_id, created_at desc);

-- A teacher's examination submission. Shared bank questions never depend on
-- the teacher account: teacher_id is cleared, not cascaded, if one is removed.
create table public.zec_submissions (
  id uuid primary key default gen_random_uuid(),
  ref_no text not null unique check (ref_no ~ '^SUB-[A-Z0-9]{6}$'),
  teacher_id uuid references public.zec_teachers (id) on delete set null,
  subject_id uuid not null references public.zec_subjects (id),
  class_id uuid not null references public.zec_classes (id),
  title text not null check (char_length(title) between 2 and 160),
  instructions text not null default '' check (char_length(instructions) <= 4000),
  preferred_start timestamptz,
  preferred_duration int check (preferred_duration between 5 and 600),
  question_paper_id uuid references public.zec_papers (id) on delete set null,
  scheme_paper_id uuid references public.zec_papers (id) on delete set null,
  rights_confirmed boolean not null default false,
  status text not null default 'draft' check (status in (
    'draft', 'pending_review', 'rejected_no_scheme', 'returned', 'resubmitted', 'approved', 'rejected', 'scheduled')),
  admin_comment text not null default '' check (char_length(admin_comment) <= 2000),
  -- timetable checker
  proposed_start timestamptz,
  proposed_reason text not null default '',
  teacher_response text check (teacher_response in ('accepted', 'rejected')),
  teacher_response_at timestamptz,
  -- duration checker (set on approval, from the extracted questions)
  official_duration int,
  duration_note text not null default '',
  exam_id uuid references public.zec_exams (id) on delete set null,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.zec_submissions (teacher_id, created_at desc);
create index on public.zec_submissions (status);

-- Full history: every save, upload, decision and comment, with the paper ids at that time.
create table public.zec_submission_events (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.zec_submissions (id) on delete cascade,
  actor text not null check (actor in ('teacher', 'admin', 'system')),
  action text not null check (char_length(action) <= 80),
  comment text not null default '' check (char_length(comment) <= 2000),
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index on public.zec_submission_events (submission_id, at);

alter table public.zec_questions add column if not exists submission_id uuid references public.zec_submissions (id) on delete set null;
alter table public.zec_questions add column if not exists exam_year int check (exam_year between 2000 and 2100);
alter table public.zec_exams add column if not exists submission_id uuid references public.zec_submissions (id) on delete set null;

do $$
declare t text;
begin
  foreach t in array array['zec_settings', 'zec_teachers', 'zec_teacher_subjects', 'zec_teacher_sessions', 'zec_teacher_notifications', 'zec_submissions', 'zec_submission_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
