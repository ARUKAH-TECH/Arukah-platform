-- How long after the last submission results may be approved (default 48 hours; 0 = right after the exam is done).
alter table public.zec_exams add column if not exists results_wait_hours int not null default 48 check (results_wait_hours between 0 and 720);
