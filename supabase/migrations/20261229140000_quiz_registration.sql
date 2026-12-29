-- ZEC Inter-Schools Quiz and Skills Challenge: school registration (29 Dec 2026).
-- Heads open a private link printed in their letter, choose a town, register, and print an acceptance letter.
-- Row Level Security is on with NO policies: only the website's server (service role) reaches these tables.
-- Additive only: two new tables, nothing existing is changed. Registration starts CLOSED.

create table if not exists public.quiz_settings (
  id integer primary key default 1 check (id = 1),
  link_token text not null default encode(extensions.gen_random_bytes(9), 'hex'),
  is_open boolean not null default false,
  closes_on date,
  event_when text not null default '' check (char_length(event_when) <= 80),
  venue text not null default '' check (char_length(venue) <= 120),
  towns text[] not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.quiz_settings (id, towns)
values (1, array['Asuofua', 'Adankwame', 'Akrafo-Kokoben', 'Nketia-Kokoben', 'Barekese'])
on conflict (id) do nothing;

create table if not exists public.quiz_schools (
  id uuid primary key default gen_random_uuid(),
  seq integer generated always as identity unique,
  slip_token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  town text not null check (char_length(town) between 1 and 60),
  school_name text not null check (char_length(school_name) between 3 and 120),
  name_key text not null check (char_length(name_key) between 3 and 120),
  landmark text not null default '' check (char_length(landmark) <= 120),
  head_name text not null check (char_length(head_name) between 3 and 100),
  head_phone text not null check (head_phone ~ '^0[0-9]{9}$'),
  teacher_name text not null check (char_length(teacher_name) between 3 and 100),
  teacher_phone text not null check (teacher_phone ~ '^0[0-9]{9}$'),
  learners jsonb not null, -- [{role, name, class_level}]: names and classes only
  letter_received_at timestamptz,
  created_at timestamptz not null default now(),
  unique (town, name_key)
);

alter table public.quiz_settings enable row level security;
alter table public.quiz_schools enable row level security;
revoke all on public.quiz_settings, public.quiz_schools from anon, authenticated;
grant select, insert, update, delete on public.quiz_settings, public.quiz_schools to service_role;
