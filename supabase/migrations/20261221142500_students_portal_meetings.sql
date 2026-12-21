-- Students Portal: days and times the teacher meets each learner (21 Dec 2026). day: 1 = Monday … 7 = Sunday.
create table if not exists public.sp_meetings (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.sp_students(id) on delete cascade,
  day smallint not null check (day between 1 and 7),
  starts time not null,
  ends time,
  subject text not null default '' check (char_length(subject) <= 160),
  note text not null default '' check (char_length(note) <= 160),
  created_at timestamptz not null default now()
);
create index if not exists sp_meetings_student on public.sp_meetings (student_id, day, starts);
alter table public.sp_meetings enable row level security;
revoke all on public.sp_meetings from anon, authenticated;
grant select, insert, update, delete on public.sp_meetings to service_role;
