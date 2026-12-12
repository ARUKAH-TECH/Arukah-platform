-- Owner, 12 Dec 2026: teachers may post single questions straight to the bank. They wait as drafts
-- (hidden from learners) until ZIVA approves them or puts them in an examination.
alter table public.zec_questions add column if not exists posted_by uuid references public.zec_teachers(id) on delete set null;
create index if not exists zec_questions_posted_by on public.zec_questions (posted_by) where posted_by is not null;
