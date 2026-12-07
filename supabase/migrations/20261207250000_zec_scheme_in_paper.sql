-- A teacher may say the marking scheme is inside the question paper (answers after the
-- questions or under each question). Then no separate scheme file is needed: the
-- importer separates the answers from the questions.
alter table public.zec_submissions add column if not exists scheme_in_paper boolean not null default false;
