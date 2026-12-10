-- ZEC plan 2, phase 12: media library. Several pictures per question (and picture answer options),
-- with the source, owner and approval of each picture. Learners only see approved pictures. Additive only;
-- the existing single image (zec_questions.image_path) keeps working, and formal examinations are unchanged.

create table if not exists public.zec_media (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique check (storage_path ~ '^images/[0-9a-z.-]+\.(png|jpg|webp)$'),
  title text not null default '' check (char_length(title) <= 160),
  subject_id uuid references public.zec_subjects (id) on delete set null,
  source text not null default '' check (char_length(source) <= 200),
  owner text not null default '' check (char_length(owner) <= 200),
  permission text not null default '' check (char_length(permission) <= 300),
  ai_generated boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  checked_note text not null default '' check (char_length(checked_note) <= 500),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists zec_media_subject on public.zec_media (subject_id, created_at desc);
alter table public.zec_media enable row level security;

create table if not exists public.zec_question_media (
  question_id uuid not null references public.zec_questions (id) on delete cascade,
  media_id uuid not null references public.zec_media (id) on delete cascade,
  sort smallint not null default 0,
  caption text not null default '' check (char_length(caption) <= 200),
  -- null: a picture for the question; 0, 1, 2…: the picture is answer option A, B, C…
  option_index smallint check (option_index between 0 and 9),
  primary key (question_id, media_id)
);
create index if not exists zec_question_media_media on public.zec_question_media (media_id);
alter table public.zec_question_media enable row level security;
