-- ZIVA Special Classes Students Portal (21 Dec 2026).
-- Students sign in with their name + 4 digits, parents with their phone + 4 digits.
-- Codes are stored only as scrypt hashes, session tokens only as SHA-256 hashes.
-- Every sp_ table has Row Level Security on and NO policies: the browser gets nothing.
-- The website's server reaches them with the service role only (see src/server/portal/core.ts).
-- Additive only: new tables, nothing existing is changed.

create table if not exists public.sp_students (
  id uuid primary key default gen_random_uuid(),
  student_no text not null unique,
  full_name text not null check (char_length(full_name) between 2 and 120),
  name_key text not null,
  class_level text not null default '' check (char_length(class_level) <= 40),
  school text not null default '' check (char_length(school) <= 120),
  subjects text[] not null default '{}',
  service text not null default 'home' check (service in ('home', 'online')),
  code_hash text not null,
  status text not null default 'active' check (status in ('active', 'stopped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sp_students_name_key on public.sp_students (name_key);

create table if not exists public.sp_parents (
  id uuid primary key default gen_random_uuid(),
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text not null unique check (phone ~ '^0[0-9]{9}$'),
  code_hash text not null,
  status text not null default 'active' check (status in ('active', 'stopped')),
  created_at timestamptz not null default now()
);

create table if not exists public.sp_parent_students (
  parent_id uuid not null references public.sp_parents(id) on delete cascade,
  student_id uuid not null references public.sp_students(id) on delete cascade,
  relationship text not null default '' check (char_length(relationship) <= 40),
  primary key (parent_id, student_id)
);

create table if not exists public.sp_sessions (
  token_hash text primary key,
  kind text not null check (kind in ('student', 'parent')),
  person_id uuid not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists sp_sessions_person on public.sp_sessions (person_id);

create table if not exists public.sp_login_attempts (
  id bigserial primary key,
  key text not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create index if not exists sp_login_attempts_key_at on public.sp_login_attempts (key, at);

-- Scores the owner enters after marking work in person (class tests, exercises, projects).
create table if not exists public.sp_scores (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.sp_students(id) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 80),
  title text not null default '' check (char_length(title) <= 120),
  score numeric(6,2) not null check (score >= 0),
  out_of numeric(6,2) not null check (out_of > 0),
  taken_on date not null default current_date,
  comment text not null default '' check (char_length(comment) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists sp_scores_student on public.sp_scores (student_id, taken_on desc);

-- Terminal reports (the classic report card). subjects: [{subject, class_score, test_score, remark}]
create table if not exists public.sp_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.sp_students(id) on delete cascade,
  term text not null check (char_length(term) between 1 and 40),
  academic_year text not null check (char_length(academic_year) between 1 and 20),
  subjects jsonb not null default '[]'::jsonb,
  lessons_attended integer,
  lessons_total integer,
  conduct text not null default '' check (char_length(conduct) <= 60),
  attitude text not null default '' check (char_length(attitude) <= 60),
  interest text not null default '' check (char_length(interest) <= 80),
  teacher_remark text not null default '' check (char_length(teacher_remark) <= 600),
  next_term_begins date,
  released boolean not null default false,
  issued_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sp_reports_student on public.sp_reports (student_id, created_at desc);

create table if not exists public.sp_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 2000),
  target text not null default 'all' check (target in ('all', 'class', 'student')),
  class_level text not null default '',
  student_id uuid references public.sp_students(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists sp_notices_created on public.sp_notices (created_at desc);

-- Bills: each learner's own fees, typed by the owner.
create table if not exists public.sp_bills (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.sp_students(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  amount_ghs numeric(10,2) not null check (amount_ghs > 0),
  due_on date,
  status text not null default 'open' check (status in ('open', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists sp_bills_student on public.sp_bills (student_id, created_at desc);

-- Payments: Paystack (reference ZB-...) or recorded by the owner (cash, direct MoMo).
create table if not exists public.sp_payments (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.sp_bills(id) on delete cascade,
  student_id uuid not null references public.sp_students(id) on delete cascade,
  amount_ghs numeric(10,2) not null check (amount_ghs > 0),
  method text not null check (method in ('paystack', 'cash', 'momo', 'other')),
  reference text unique,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'abandoned', 'refunded')),
  fees_ghs numeric(10,2),
  channel text not null default '',
  paystack_id bigint,
  note text not null default '' check (char_length(note) <= 200),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sp_payments_bill on public.sp_payments (bill_id);

-- Online tasks: questions = [{q, kind: 'choice'|'short'|'written', options: [], answer: '', marks}]
create table if not exists public.sp_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  subject text not null default '' check (char_length(subject) <= 80),
  instructions text not null default '' check (char_length(instructions) <= 1000),
  questions jsonb not null default '[]'::jsonb,
  target text not null default 'all' check (target in ('all', 'class', 'student')),
  class_level text not null default '',
  student_id uuid references public.sp_students(id) on delete cascade,
  due_on date,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

-- answers: [{given, correct (null for written), awarded}]
create table if not exists public.sp_task_answers (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.sp_tasks(id) on delete cascade,
  student_id uuid not null references public.sp_students(id) on delete cascade,
  answers jsonb not null default '[]'::jsonb,
  score numeric(6,2) not null default 0,
  out_of numeric(6,2) not null default 0,
  status text not null default 'submitted' check (status in ('submitted', 'marked')),
  teacher_comment text not null default '' check (char_length(teacher_comment) <= 500),
  submitted_at timestamptz not null default now(),
  marked_at timestamptz,
  unique (task_id, student_id)
);

alter table public.sp_students enable row level security;
alter table public.sp_parents enable row level security;
alter table public.sp_parent_students enable row level security;
alter table public.sp_sessions enable row level security;
alter table public.sp_login_attempts enable row level security;
alter table public.sp_scores enable row level security;
alter table public.sp_reports enable row level security;
alter table public.sp_notices enable row level security;
alter table public.sp_bills enable row level security;
alter table public.sp_payments enable row level security;
alter table public.sp_tasks enable row level security;
alter table public.sp_task_answers enable row level security;

revoke all on public.sp_students, public.sp_parents, public.sp_parent_students, public.sp_sessions, public.sp_login_attempts,
  public.sp_scores, public.sp_reports, public.sp_notices, public.sp_bills, public.sp_payments, public.sp_tasks, public.sp_task_answers
  from anon, authenticated;

grant select, insert, update, delete on public.sp_students, public.sp_parents, public.sp_parent_students, public.sp_sessions,
  public.sp_login_attempts, public.sp_scores, public.sp_reports, public.sp_notices, public.sp_bills, public.sp_payments,
  public.sp_tasks, public.sp_task_answers to service_role;
grant usage, select on sequence public.sp_login_attempts_id_seq to service_role;
