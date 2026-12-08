alter table public.zec_learners add column if not exists school_location text not null default '' check (char_length(school_location) <= 120);
