-- ZEC plan 1, item 1 (owner, 10 Dec 2026): teacher application with the participation policy.
-- * The applicant reads the policy, ticks to agree and types their full name as a signature.
-- * Qualification, years of experience, classes and preferred role are recorded.
-- * New status "info_requested": the Director asks for more information; the applicant answers.
-- * Every policy acceptance and every email is recorded. Additive only.

alter table public.zec_teachers add column if not exists qualification text not null default '' check (char_length(qualification) <= 200);
alter table public.zec_teachers add column if not exists experience_years smallint check (experience_years between 0 and 60);
alter table public.zec_teachers add column if not exists classes text not null default '' check (char_length(classes) <= 100);
alter table public.zec_teachers add column if not exists preferred_role text not null default 'subject_teacher'
  check (preferred_role in ('subject_teacher', 'subject_reviewer', 'senior_reviewer'));
alter table public.zec_teachers add column if not exists info_request text not null default '' check (char_length(info_request) <= 1000);
alter table public.zec_teachers add column if not exists info_requested_at timestamptz;
alter table public.zec_teachers add column if not exists info_response text not null default '' check (char_length(info_response) <= 2000);
alter table public.zec_teachers add column if not exists info_answered_at timestamptz;

alter table public.zec_teachers drop constraint if exists zec_teachers_status_check;
alter table public.zec_teachers add constraint zec_teachers_status_check
  check (status in ('pending', 'info_requested', 'approved', 'rejected', 'deactivated'));

-- Who accepted which policy, which version, when, and with what typed signature.
create table if not exists public.zec_policy_acceptances (
  id uuid primary key default gen_random_uuid(),
  policy_key text not null check (char_length(policy_key) <= 60),
  policy_version text not null check (char_length(policy_version) <= 30),
  user_kind text not null check (user_kind in ('teacher', 'learner')),
  user_id uuid not null,
  reference text not null default '' check (char_length(reference) <= 40),
  signature text not null default '' check (char_length(signature) <= 100),
  accepted_at timestamptz not null default now()
);
create index if not exists zec_policy_acceptances_user on public.zec_policy_acceptances (user_kind, user_id);
alter table public.zec_policy_acceptances enable row level security;

-- Every email ZEC tries to send, with the result reported by Gmail.
create table if not exists public.zec_email_log (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid references public.zec_teachers (id) on delete set null,
  to_email text not null check (char_length(to_email) <= 120),
  subject text not null check (char_length(subject) <= 200),
  kind text not null default '' check (char_length(kind) <= 40),
  ok boolean not null,
  error text not null default '' check (char_length(error) <= 200),
  sent_at timestamptz not null default now()
);
create index if not exists zec_email_log_sent on public.zec_email_log (sent_at desc);
alter table public.zec_email_log enable row level security;
