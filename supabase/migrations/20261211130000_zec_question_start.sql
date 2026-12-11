-- Owner, 11 Dec 2026: spare time is NOT carried to the next question. Each question gets exactly its own share,
-- counted from when the learner reached it (exam-clock milliseconds). Null = older attempts (cumulative timing).
alter table public.zec_attempts add column if not exists q_started_ms bigint;
