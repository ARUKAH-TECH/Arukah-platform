-- ChatGPT check of teacher papers (done by the owner in his own free ChatGPT, feedback pasted back).
alter table public.zec_submissions add column if not exists ai_feedback text not null default '' check (char_length(ai_feedback) <= 12000);
alter table public.zec_submissions add column if not exists ai_checked_at timestamptz;
