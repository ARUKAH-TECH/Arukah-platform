-- Students Portal: materials each learner needs (books, exercise books, calculator…), 21 Dec 2026.
-- Shown in the portal and printed on the terminal report for parents who don't use the portal.
create table if not exists public.sp_materials (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.sp_students(id) on delete cascade,
  item text not null check (char_length(item) between 1 and 160),
  quantity text not null default '' check (char_length(quantity) <= 40),
  note text not null default '' check (char_length(note) <= 160),
  status text not null default 'needed' check (status in ('needed', 'provided')),
  created_at timestamptz not null default now()
);
create index if not exists sp_materials_student on public.sp_materials (student_id, created_at);
alter table public.sp_materials enable row level security;
revoke all on public.sp_materials from anon, authenticated;
grant select, insert, update, delete on public.sp_materials to service_role;
