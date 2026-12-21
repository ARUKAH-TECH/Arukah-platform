-- Students Portal: subjects/courses the owner registers for each learner (21 Dec 2026).
-- Works for basic school, SHS and online university learners (course code + title, like UCC).
-- Additive only.

alter table public.sp_students
  add column if not exists category text not null default 'basic' check (category in ('basic', 'shs', 'university')),
  add column if not exists programme text not null default '' check (char_length(programme) <= 160),
  add column if not exists major text not null default '' check (char_length(major) <= 160),
  add column if not exists level text not null default '' check (char_length(level) <= 40),
  add column if not exists institution text not null default '' check (char_length(institution) <= 160),
  add column if not exists reg_number text not null default '' check (char_length(reg_number) <= 60);

-- The owner's list of subjects (basic, SHS) and courses (university), chosen from when registering a learner.
create table if not exists public.sp_courses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('basic', 'shs', 'university')),
  code text not null default '' check (char_length(code) <= 20),
  title text not null check (char_length(title) between 1 and 160),
  active boolean not null default true,
  sort integer not null default 100,
  created_at timestamptz not null default now(),
  unique (category, code, title)
);

-- Which subjects/courses a learner is registered for, per academic year.
create table if not exists public.sp_registrations (
  student_id uuid not null references public.sp_students(id) on delete cascade,
  course_id uuid not null references public.sp_courses(id) on delete cascade,
  academic_year text not null check (char_length(academic_year) between 4 and 20),
  created_at timestamptz not null default now(),
  primary key (student_id, course_id, academic_year)
);
create index if not exists sp_registrations_student on public.sp_registrations (student_id, academic_year);

alter table public.sp_courses enable row level security;
alter table public.sp_registrations enable row level security;
revoke all on public.sp_courses, public.sp_registrations from anon, authenticated;
grant select, insert, update, delete on public.sp_courses, public.sp_registrations to service_role;

-- Starting list: the subjects on zivarukah.com/ziva. University courses are added by the owner in Admin.
insert into public.sp_courses (category, title, sort) values
  ('basic', 'Mathematics', 1), ('basic', 'English Language', 2), ('basic', 'Science', 3), ('basic', 'Creative Arts', 4),
  ('basic', 'Career Technology', 5), ('basic', 'Religious and Moral Education (R.M.E)', 6), ('basic', 'Social Studies', 7), ('basic', 'Computing', 8),
  ('shs', 'Core Mathematics', 1), ('shs', 'Elective Mathematics', 2), ('shs', 'Integrated Science', 3), ('shs', 'English Language', 4),
  ('shs', 'Social Studies', 5), ('shs', 'Physics', 6), ('shs', 'Chemistry', 7), ('shs', 'Biology', 8), ('shs', 'Economics', 9),
  ('shs', 'Geography', 10), ('shs', 'Government', 11), ('shs', 'History', 12), ('shs', 'Literature-in-English', 13),
  ('shs', 'Christian Religious Studies', 14), ('shs', 'General Knowledge in Art (GKA)', 15), ('shs', 'Leatherwork (Visual Arts)', 16),
  ('shs', 'Graphic Design (Visual Arts)', 17), ('shs', 'Picture Making (Visual Arts)', 18), ('shs', 'Business Management', 19),
  ('shs', 'Financial Accounting', 20), ('shs', 'ICT', 21)
on conflict do nothing;
