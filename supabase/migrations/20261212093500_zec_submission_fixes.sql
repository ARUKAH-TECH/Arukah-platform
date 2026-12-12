-- Owner, 12 Dec 2026: a teacher can send missing pictures and missing marking-scheme answers by question number.
-- Each fix is placed on the question with that number (now, or when the paper is imported later).
create table if not exists public.zec_submission_fixes (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.zec_submissions(id) on delete cascade,
  label text not null,
  kind text not null check (kind in ('image', 'scheme')),
  image_path text,
  scheme_text text,
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  question_id uuid references public.zec_questions(id) on delete set null,
  note text not null default ''
);
create index if not exists zec_submission_fixes_sub on public.zec_submission_fixes (submission_id);
alter table public.zec_submission_fixes enable row level security;
