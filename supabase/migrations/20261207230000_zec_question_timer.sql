-- Timer for each question (owner, 7 Dec 2026): every examination is written one
-- question at a time. Section time is shared by marks; spare seconds carry to the
-- next question. q_index = the furthest question the learner moved to with Next.
alter table public.zec_attempts add column if not exists q_index int not null default 0 check (q_index >= 0);
-- [{"name":"A","from":"","minutes":30},{"name":"B","from":"41","minutes":60}]
alter table public.zec_exams add column if not exists sections jsonb not null default '[]';
