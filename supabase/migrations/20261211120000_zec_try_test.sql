-- Try Test (owner, 11 Dec 2026): a short practice paper in the real examination room so learners learn how ZEC exams work.
-- Trial examinations give instant results, are never ranked, and do not count towards certificates.
alter table public.zec_exams add column if not exists is_trial boolean not null default false;
