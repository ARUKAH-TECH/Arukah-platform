-- ZEC plan 1, item 2: Subject Reviewers, Senior Subject Reviewers and the ZEC-EQAS 100-mark rubric.
-- * A teacher can hold several roles, only when the Director appoints them.
-- * Reviewers score a submission (9 criteria, 100 marks), record critical defects and recommend.
-- * Senior reviewers send a consolidated recommendation. The Director agrees or disagrees, with reasons.
-- * Similar questions are flagged for a person to decide (never rejected automatically). Additive only.

alter table public.zec_teachers add column if not exists roles text[] not null default '{subject_teacher}';
alter table public.zec_teachers drop constraint if exists zec_teachers_roles_check;
alter table public.zec_teachers add constraint zec_teachers_roles_check
  check (roles <@ array['subject_teacher', 'subject_reviewer', 'senior_reviewer']::text[]);

-- Each send to review is a new round; reviews belong to one round.
alter table public.zec_submissions add column if not exists round smallint not null default 1;
alter table public.zec_submissions add column if not exists director_view text check (director_view in ('agree', 'disagree'));
alter table public.zec_submissions add column if not exists director_reason text not null default '' check (char_length(director_reason) <= 2000);
alter table public.zec_submissions add column if not exists director_view_round smallint;
alter table public.zec_submissions add column if not exists director_view_at timestamptz;

create table if not exists public.zec_reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.zec_submissions (id) on delete cascade,
  round smallint not null default 1,
  reviewer_id uuid references public.zec_teachers (id) on delete set null,
  kind text not null check (kind in ('review', 'senior', 'director')),
  scores jsonb not null default '{}'::jsonb,
  total smallint not null check (total between 0 and 100),
  critical text[] not null default '{}',
  observations text not null default '' check (char_length(observations) <= 4000),
  recommendation text not null check (recommendation in ('approve', 'correct', 'reject')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One review per person per round (updating replaces it).
create unique index if not exists zec_reviews_one on public.zec_reviews (submission_id, round, kind, coalesce(reviewer_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists zec_reviews_sub on public.zec_reviews (submission_id, round);
alter table public.zec_reviews enable row level security;

-- Similar or repeated questions, flagged by the computer and decided by a person.
create extension if not exists pg_trgm with schema extensions;
create index if not exists zec_questions_prompt_trgm on public.zec_questions using gin (lower(prompt) extensions.gin_trgm_ops);

create table if not exists public.zec_question_matches (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.zec_questions (id) on delete cascade,
  match_id uuid not null references public.zec_questions (id) on delete cascade,
  score real not null,
  status text not null default 'open' check (status in ('open', 'exact', 'similar', 'concept', 'not_related')),
  note text not null default '' check (char_length(note) <= 500),
  decided_by text not null default '' check (char_length(decided_by) <= 120),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (question_id, match_id),
  check (question_id <> match_id)
);
create index if not exists zec_question_matches_open on public.zec_question_matches (status) where status = 'open';
alter table public.zec_question_matches enable row level security;

-- Finds questions in the same subject that look like the given questions (trigram similarity on the wording)
-- and records new pairs as "open" for a person to decide. Returns how many new pairs were recorded.
create or replace function public.zec_flag_similar(p_questions uuid[], p_min real default 0.55)
returns integer language plpgsql set search_path = '' as $$
declare
  n integer;
begin
  insert into public.zec_question_matches (question_id, match_id, score)
  select q.id, o.id, extensions.similarity(lower(q.prompt), lower(o.prompt))
  from public.zec_questions q
  join public.zec_questions o
    on o.subject_id = q.subject_id
   and o.id <> q.id
   and not o.is_archived
   and o.qtype <> 'heading'
   and (q.submission_id is null or o.submission_id is distinct from q.submission_id)
   and lower(o.prompt) operator(extensions.%) lower(q.prompt)
  where q.id = any(p_questions)
    and q.qtype <> 'heading'
    and char_length(q.prompt) >= 12
    and extensions.similarity(lower(q.prompt), lower(o.prompt)) >= p_min
  on conflict (question_id, match_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.zec_flag_similar(uuid[], real) from public, anon, authenticated;
grant execute on function public.zec_flag_similar(uuid[], real) to service_role;
