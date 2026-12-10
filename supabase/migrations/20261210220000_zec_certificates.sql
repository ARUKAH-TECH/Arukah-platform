-- Quarterly certificates of consistency (owner, 10 Dec 2026). Calendar quarters; Gold/Silver/Bronze;
-- the Director approves before issue; anyone can verify a certificate number. Additive only.
create table if not exists public.zec_certificates (
  id uuid primary key default gen_random_uuid(),
  cert_no text not null unique check (cert_no ~ '^ZEC-C-[0-9]{2}Q[1-4]-[A-Z0-9]{6}$'),
  learner_id uuid not null references public.zec_learners (id) on delete cascade,
  period text not null check (period ~ '^[0-9]{4}-Q[1-4]$'),
  level text not null check (level in ('gold', 'silver', 'bronze')),
  name_on_cert text not null check (char_length(name_on_cert) between 3 and 100),
  ziva_id text not null,
  school text not null default '',
  class_name text not null default '',
  stats jsonb not null default '{}'::jsonb,
  status text not null default 'issued' check (status in ('issued', 'revoked')),
  revoked_reason text not null default '' check (char_length(revoked_reason) <= 300),
  issued_at timestamptz not null default now(),
  unique (learner_id, period)
);
create index if not exists zec_certificates_period on public.zec_certificates (period);
alter table public.zec_certificates enable row level security;
