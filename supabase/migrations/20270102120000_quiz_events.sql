-- Competitions: one registration system for many events (2 Jan 2027).
-- Each event has its own private link, details and list. The schools quiz becomes the first event and keeps its
-- link, so letters and QR codes already made still work. quiz_settings is kept, unused by the new code.

create table if not exists public.quiz_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (char_length(kind) between 2 and 30),
  name text not null check (char_length(name) between 5 and 120),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{1,15}$'),
  link_token text not null unique default encode(extensions.gen_random_bytes(9), 'hex'),
  is_open boolean not null default false,
  closes_on date,
  event_when text not null default '' check (char_length(event_when) <= 80),
  venue text not null default '' check (char_length(venue) <= 120),
  fee text not null default '' check (char_length(fee) <= 80),
  info text not null default '' check (char_length(info) <= 800),
  towns text[] not null default '{}',
  groups text[] not null default '{}',
  team_size integer not null default 3 check (team_size between 1 and 6),
  reserves integer not null default 1 check (reserves between 0 and 2),
  places integer check (places between 1 and 500),
  photo_medal boolean not null default false,
  last_no integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.quiz_events (id, kind, name, code, link_token, is_open, closes_on, event_when, venue, fee, towns, groups, team_size, reserves, places, photo_medal, last_no)
select '00000000-0000-4000-8000-000000000001', 'schools-quiz', 'ZEC Inter-Schools Quiz and Skills Challenge 2027', 'ZEC-2027',
  s.link_token, s.is_open, s.closes_on, s.event_when, s.venue, 'Free', s.towns, array['JHS 1', 'JHS 2', 'JHS 3'], 3, 1, 4, true,
  coalesce((select max(seq) from public.quiz_schools), 0)
from public.quiz_settings s where s.id = 1
on conflict (id) do nothing;

-- The default keeps the earlier website code working until the new code is live.
alter table public.quiz_schools add column if not exists event_id uuid not null default '00000000-0000-4000-8000-000000000001' references public.quiz_events(id);
alter table public.quiz_schools add column if not exists event_no integer;
update public.quiz_schools set event_no = seq where event_no is null;
alter table public.quiz_schools alter column event_no set not null;
alter table public.quiz_schools add constraint quiz_schools_event_no_key unique (event_id, event_no);
-- The same school or church may register for different events, but only once for each.
alter table public.quiz_schools add constraint quiz_schools_event_name_key unique (event_id, town, name_key);
alter table public.quiz_schools drop constraint if exists quiz_schools_town_name_key_key;

-- Numbers run 1, 2, 3… inside each event.
create or replace function public.quiz_set_event_no() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.quiz_events set last_no = last_no + 1 where id = new.event_id returning last_no into new.event_no;
  return new;
end $$;
revoke all on function public.quiz_set_event_no() from public, anon, authenticated;
drop trigger if exists quiz_schools_event_no on public.quiz_schools;
create trigger quiz_schools_event_no before insert on public.quiz_schools for each row execute function public.quiz_set_event_no();

alter table public.quiz_events enable row level security;
revoke all on public.quiz_events from anon, authenticated;
grant select, insert, update, delete on public.quiz_events to service_role;
