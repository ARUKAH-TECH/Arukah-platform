-- Owner, 12 Dec 2026: catch-up days (0-7) after an examination's start window, for learners who missed it.
-- Applied via MCP as zec_catchup_days: columns zec_exams.catchup_days and zec_submissions.catchup_days,
-- and zec_start_attempt / zec_tick now use closes_at + catchup_days as the real end.
alter table public.zec_exams add column if not exists catchup_days smallint not null default 0 check (catchup_days between 0 and 7);
alter table public.zec_submissions add column if not exists catchup_days smallint not null default 0 check (catchup_days between 0 and 7);
