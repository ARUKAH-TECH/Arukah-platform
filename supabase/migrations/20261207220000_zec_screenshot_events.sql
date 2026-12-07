-- Computer screenshot-key attempts during an examination are recorded as evidence.
alter table public.zec_attempt_events drop constraint zec_attempt_events_kind_check;
alter table public.zec_attempt_events add constraint zec_attempt_events_kind_check check (kind in ('start', 'exit', 'return', 'offline', 'online', 'submit', 'auto_submit', 'screenshot'));
alter table public.zec_attempts add column if not exists screenshots int not null default 0;
