-- ZEC plan 2: curriculum topics, question-bank metadata, learner practice, history and saved questions.
-- Practice is kept completely separate from formal examinations: it never touches zec_attempts/zec_answers/zec_results.
-- Additive only.

-- Strand → sub-strand → topic, per subject (questions keep their text fields; this list guides them).
create table if not exists public.zec_curriculum (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.zec_subjects (id) on delete cascade,
  strand text not null check (char_length(strand) between 1 and 200),
  sub_strand text not null default '' check (char_length(sub_strand) <= 200),
  topic text not null default '' check (char_length(topic) <= 200),
  sort integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (subject_id, strand, sub_strand, topic)
);
alter table public.zec_curriculum enable row level security;

-- Question metadata.
alter table public.zec_questions add column if not exists collection text not null default 'official' check (collection in ('past', 'official', 'ai'));
alter table public.zec_questions add column if not exists difficulty text check (difficulty in ('easy', 'intermediate', 'difficult'));
alter table public.zec_questions add column if not exists source text not null default '' check (char_length(source) <= 80);
alter table public.zec_questions add column if not exists paper_section text not null default '' check (char_length(paper_section) <= 60);
alter table public.zec_questions add column if not exists year_verified boolean not null default false;
alter table public.zec_questions add column if not exists review_status text not null default 'approved' check (review_status in ('draft', 'approved', 'withdrawn'));

-- Existing questions: the ones with an examination year are past questions (year not yet verified);
-- questions from teacher papers that are not yet approved stay out of learner practice.
update public.zec_questions set collection = 'past' where exam_year is not null and collection = 'official';
update public.zec_questions q set review_status = 'draft'
  from public.zec_submissions s
  where s.id = q.submission_id and s.status not in ('approved', 'scheduled') and q.review_status = 'approved';

create index if not exists zec_questions_practice on public.zec_questions (subject_id, class_id) where review_status = 'approved' and not is_archived;

-- Practice sets (each has its own reference number) and the learner's answers.
create table if not exists public.zec_practice_sets (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique check (ref ~ '^PR-[A-Z0-9]{8}$'),
  learner_id uuid not null references public.zec_learners (id) on delete cascade,
  mode text not null check (mode in ('instant', 'assessment')),
  source text not null check (source in ('search', 'random', 'topic', 'revision', 'quiz', 'timed', 'saved', 'retry')),
  title text not null default '' check (char_length(title) <= 200),
  subject_id uuid references public.zec_subjects (id) on delete set null,
  filters jsonb not null default '{}'::jsonb,
  question_ids uuid[] not null,
  time_limit_min smallint check (time_limit_min between 1 and 300),
  status text not null default 'open' check (status in ('open', 'submitted')),
  score numeric(8, 2),
  max_score numeric(8, 2),
  created_at timestamptz not null default now(),
  submitted_at timestamptz
);
create index if not exists zec_practice_sets_learner on public.zec_practice_sets (learner_id, created_at desc);
alter table public.zec_practice_sets enable row level security;

create table if not exists public.zec_practice_answers (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.zec_practice_sets (id) on delete cascade,
  learner_id uuid not null references public.zec_learners (id) on delete cascade,
  question_id uuid not null references public.zec_questions (id) on delete cascade,
  choice text,
  answer_text text not null default '' check (char_length(answer_text) <= 4000),
  -- null = cannot be marked automatically (theory, drawing): the learner checks it against the marking scheme.
  is_correct boolean,
  marks_awarded numeric(6, 2),
  seconds integer check (seconds >= 0),
  answered_at timestamptz not null default now(),
  unique (set_id, question_id)
);
create index if not exists zec_practice_answers_learner on public.zec_practice_answers (learner_id, answered_at desc);
alter table public.zec_practice_answers enable row level security;

create table if not exists public.zec_saved_questions (
  learner_id uuid not null references public.zec_learners (id) on delete cascade,
  question_id uuid not null references public.zec_questions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (learner_id, question_id)
);
alter table public.zec_saved_questions enable row level security;

-- Questions learners may practise: approved, not archived, not drawing-only parents, and never a question that is in
-- an examination whose results are not yet released (so practice cannot leak an upcoming or running paper).
create or replace view public.zec_practice_questions with (security_invoker = true) as
select q.*
from public.zec_questions q
where q.review_status = 'approved'
  and not q.is_archived
  and q.qtype <> 'heading'
  and not exists (
    select 1 from public.zec_exam_questions eq
    join public.zec_exams e on e.id = eq.exam_id
    where eq.source_question_id = q.id
      and not (e.status = 'closed' and e.results_status = 'released')
      and e.status <> 'cancelled'
  );
revoke all on public.zec_practice_questions from public, anon, authenticated;
grant select on public.zec_practice_questions to service_role;

-- Repeat checking across the whole bank (admin "scan" button).
create or replace function public.zec_flag_all_similar(p_min real default 0.55)
returns integer language sql set search_path = '' as $$
  select public.zec_flag_similar(array(select id from public.zec_questions where not is_archived and qtype <> 'heading'), p_min);
$$;
revoke execute on function public.zec_flag_all_similar(real) from public, anon, authenticated;
grant execute on function public.zec_flag_all_similar(real) to service_role;
