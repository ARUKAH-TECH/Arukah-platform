-- ZEC plan 1, item 3: monthly finance and the teacher appreciation programme.
-- Nothing here promises a payment: amounts are proposed and approved by the Director, and marked paid only
-- after the Director confirms the payment. Every change is written to zec_finance_audit. Additive only.

create table if not exists public.zec_finance_months (
  month text primary key check (month ~ '^\d{4}-\d{2}$'),
  allocation_ghs numeric(12, 2) check (allocation_ghs >= 0),
  notes text not null default '' check (char_length(notes) <= 1000),
  updated_at timestamptz not null default now()
);
alter table public.zec_finance_months enable row level security;

create table if not exists public.zec_expenses (
  id uuid primary key default gen_random_uuid(),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  category text not null check (category in ('hosting', 'payment_processing', 'administration', 'savings', 'learner_support', 'other')),
  amount_ghs numeric(12, 2) not null check (amount_ghs > 0),
  note text not null default '' check (char_length(note) <= 300),
  status text not null default 'active' check (status in ('active', 'void')),
  void_reason text not null default '' check (char_length(void_reason) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists zec_expenses_month on public.zec_expenses (month);
alter table public.zec_expenses enable row level security;

create table if not exists public.zec_appreciation (
  id uuid primary key default gen_random_uuid(),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  teacher_id uuid not null references public.zec_teachers (id) on delete cascade,
  proposed_ghs numeric(12, 2) not null default 0 check (proposed_ghs >= 0),
  approved_ghs numeric(12, 2) check (approved_ghs >= 0),
  status text not null default 'proposed' check (status in ('proposed', 'approved', 'paid', 'cancelled')),
  payment_ref text not null default '' check (char_length(payment_ref) <= 80),
  note text not null default '' check (char_length(note) <= 500),
  approved_at timestamptz,
  paid_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (month, teacher_id)
);
alter table public.zec_appreciation enable row level security;

create table if not exists public.zec_finance_audit (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  actor text not null default '' check (char_length(actor) <= 120),
  action text not null check (char_length(action) <= 120),
  detail jsonb not null default '{}'::jsonb
);
create index if not exists zec_finance_audit_at on public.zec_finance_audit (at desc);
alter table public.zec_finance_audit enable row level security;
