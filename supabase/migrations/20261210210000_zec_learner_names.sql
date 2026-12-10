-- Owner, 10 Dec 2026: learners give their full name. It is seen only by the learner and the Director;
-- results, rankings and teachers' views show ZEC IDs only. Existing learners add it on their dashboard.
alter table public.zec_learners add column if not exists full_name text not null default '' check (char_length(full_name) <= 100);
