-- "Where did you hear about ZEC?" on learner registration and teacher application (not personal data).
alter table public.zec_learners add column if not exists heard_from text not null default '' check (heard_from in ('', 'whatsapp', 'website', 'tiktok', 'facebook', 'youtube', 'friend', 'teacher', 'school', 'other'));
alter table public.zec_teachers add column if not exists heard_from text not null default '' check (heard_from in ('', 'whatsapp', 'website', 'tiktok', 'facebook', 'youtube', 'friend', 'teacher', 'school', 'other'));
