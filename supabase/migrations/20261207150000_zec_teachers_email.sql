-- Teachers sign in with their Gmail/email address; no phone number is collected.
alter table public.zec_teachers add column if not exists email text unique check (email ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' and char_length(email) <= 120);
alter table public.zec_teachers alter column phone drop not null;
alter table public.zec_teachers alter column email set not null;
