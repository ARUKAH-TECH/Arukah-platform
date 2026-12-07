-- ZEC monthly fee (owner, 7 Dec 2026): 20 cedis per month through Paystack,
-- paid after approval and before the first examination. Learners who join
-- with a "free" invitation code (e.g. Paradise Hope School) never pay.
-- A month is counted only after Paystack itself confirms the payment.

alter table public.zec_invite_codes drop constraint zec_invite_codes_kind_check;
alter table public.zec_invite_codes add constraint zec_invite_codes_kind_check check (kind in ('general', 'referral', 'free'));
alter table public.zec_invite_codes add column if not exists label text not null default '' check (char_length(label) <= 80);

alter table public.zec_learners add column if not exists fee_exempt boolean not null default false;
alter table public.zec_learners add column if not exists paid_until timestamptz;

insert into public.zec_settings (key, value) values ('monthly_fee_ghs', '20') on conflict (key) do nothing;

create table public.zec_fee_payments (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique check (reference ~ '^ZF-[A-Z0-9]{10}$'),
  learner_id uuid references public.zec_learners (id) on delete set null,
  ziva_id text not null default '',
  amount_ghs numeric(10, 2) not null check (amount_ghs > 0),
  status text not null default 'pending' check (status in ('pending', 'success', 'failed', 'abandoned')),
  paystack_id bigint,
  channel text not null default '',
  fees_ghs numeric(10, 2),
  paid_at timestamptz,
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz not null default now()
);
create index on public.zec_fee_payments (learner_id, created_at desc);
create index on public.zec_fee_payments (status, paid_at);

alter table public.zec_fee_payments enable row level security;
revoke all on public.zec_fee_payments from public, anon, authenticated;
grant select, insert, update, delete on public.zec_fee_payments to service_role;

-- Marks a payment as paid once and adds one month to the learner's paid time.
create function public.zec_fee_paid(p_ref text, p_paystack_id bigint, p_channel text, p_fees numeric)
returns void language plpgsql set search_path = '' as $$
declare
  p public.zec_fee_payments;
  base timestamptz;
begin
  select * into p from public.zec_fee_payments where reference = p_ref for update;
  if not found or p.status = 'success' then return; end if;
  select greatest(now(), coalesce(paid_until, now())) into base from public.zec_learners where id = p.learner_id for update;
  base := coalesce(base, now());
  update public.zec_fee_payments
    set status = 'success', paystack_id = p_paystack_id, channel = coalesce(p_channel, ''), fees_ghs = p_fees, paid_at = now(),
        period_start = base, period_end = base + interval '1 month'
    where id = p.id;
  update public.zec_learners set paid_until = base + interval '1 month' where id = p.learner_id;
end $$;
revoke execute on function public.zec_fee_paid(text, bigint, text, numeric) from public, anon, authenticated;
grant execute on function public.zec_fee_paid(text, bigint, text, numeric) to service_role;
