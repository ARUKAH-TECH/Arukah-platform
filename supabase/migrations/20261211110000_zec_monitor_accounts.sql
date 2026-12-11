-- The Director's own monitoring accounts (owner, 11 Dec 2026): one learner ("Justice") and one teacher ("Zivarukah").
-- They are kept out of learner/teacher lists, counts, rankings, class statistics, certificates and appreciation.
alter table public.zec_learners add column if not exists is_monitor boolean not null default false;
alter table public.zec_teachers add column if not exists is_monitor boolean not null default false;
alter table public.zec_results add column if not exists excluded boolean not null default false;
