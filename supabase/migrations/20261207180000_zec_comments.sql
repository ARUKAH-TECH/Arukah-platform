-- Comments that learners and teachers send to the administrator, with replies.
create table public.zec_comments (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid references public.zec_learners (id) on delete cascade,
  teacher_id uuid references public.zec_teachers (id) on delete cascade,
  body text not null check (char_length(body) between 2 and 1500),
  reply text not null default '' check (char_length(reply) <= 1500),
  replied_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check ((learner_id is null) <> (teacher_id is null))
);
create index on public.zec_comments (created_at desc);
create index on public.zec_comments (learner_id);
create index on public.zec_comments (teacher_id);
alter table public.zec_comments enable row level security;
revoke all on public.zec_comments from public, anon, authenticated;
grant select, insert, update, delete on public.zec_comments to service_role;
