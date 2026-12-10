-- Owner's ZEC plan (10 Dec 2026):
-- * Fees start 1 June 2027, GH¢20 per CALENDAR month (1st to last day), no proration.
-- * Five-day grace after a paid month; access stops on the 6th day if unpaid.
-- * Everybody pays, Paradise included. Only the current BECE candidates (B9 learners who joined
--   before fees start) stay free until they finish BECE (end date set by the Director).
-- * Payments can be verified by hand (MoMo) and reversed with a reason; every change is logged.

update public.zec_settings set value = '"2027-06-01T00:00:00Z"', updated_at = now()
  where key = 'fees_start' and value::text like '%2027-05-01%';
insert into public.zec_settings (key, value) values ('fees_start', '"2027-06-01T00:00:00Z"') on conflict (key) do nothing;
insert into public.zec_settings (key, value) values ('bece_free_until', '"2027-08-01T00:00:00Z"') on conflict (key) do nothing;

-- The protected BECE group.
alter table public.zec_learners add column if not exists bece_free boolean not null default false;
update public.zec_learners l set bece_free = true
  from public.zec_classes c
  where c.id = l.class_id and c.code = 'B9' and l.status in ('approved', 'inactive', 'pending');

-- Paradise learners are no longer free automatically (learners the Director marked free stay free).
update public.zec_learners set fee_exempt = false where is_ps and fee_exempt;

-- Payment records: hand-verified payments, reversals and notes.
alter table public.zec_fee_payments drop constraint if exists zec_fee_payments_status_check;
alter table public.zec_fee_payments add constraint zec_fee_payments_status_check check (status in ('pending', 'success', 'failed', 'abandoned', 'reversed'));
alter table public.zec_fee_payments add column if not exists method text not null default 'paystack' check (method in ('paystack', 'manual'));
alter table public.zec_fee_payments add column if not exists momo_ref text not null default '' check (char_length(momo_ref) <= 60);
alter table public.zec_fee_payments add column if not exists note text not null default '' check (char_length(note) <= 300);
alter table public.zec_fee_payments add column if not exists reversed_at timestamptz;
alter table public.zec_fee_payments add column if not exists reversed_reason text not null default '' check (char_length(reversed_reason) <= 300);
alter table public.zec_fee_payments add column if not exists reminded_month text not null default '';
create index if not exists zec_fee_payments_momo on public.zec_fee_payments (momo_ref) where momo_ref <> '';

-- One calendar month per payment: the current month, or the month after the last paid one if paid ahead.
create or replace function public.zec_fee_paid(p_ref text, p_paystack_id bigint, p_channel text, p_fees numeric)
returns void language plpgsql set search_path = '' as $$
declare
  p public.zec_fee_payments;
  paid timestamptz;
  cur timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  base timestamptz;
begin
  select * into p from public.zec_fee_payments where reference = p_ref for update;
  if not found or p.status = 'success' then return; end if;
  select paid_until into paid from public.zec_learners where id = p.learner_id for update;
  base := case when paid is not null and paid > cur then date_trunc('month', paid at time zone 'UTC') at time zone 'UTC' else cur end;
  if base < paid then base := base + interval '1 month'; end if;
  update public.zec_fee_payments
    set status = 'success', paystack_id = p_paystack_id, channel = coalesce(p_channel, ''), fees_ghs = p_fees, paid_at = now(),
        period_start = base, period_end = base + interval '1 month'
    where id = p.id;
  update public.zec_learners set paid_until = base + interval '1 month' where id = p.learner_id;
end $$;
revoke execute on function public.zec_fee_paid(text, bigint, text, numeric) from public, anon, authenticated;
grant execute on function public.zec_fee_paid(text, bigint, text, numeric) to service_role;

-- Reverses one payment and recalculates the learner's paid time from the payments that remain.
create or replace function public.zec_fee_reverse(p_ref text, p_reason text)
returns void language plpgsql set search_path = '' as $$
declare
  p public.zec_fee_payments;
begin
  select * into p from public.zec_fee_payments where reference = p_ref for update;
  if not found or p.status <> 'success' then raise exception 'Only a successful payment can be reversed.'; end if;
  update public.zec_fee_payments set status = 'reversed', reversed_at = now(), reversed_reason = left(coalesce(p_reason, ''), 300) where id = p.id;
  update public.zec_learners set paid_until = (
    select max(period_end) from public.zec_fee_payments where learner_id = p.learner_id and status = 'success'
  ) where id = p.learner_id;
end $$;
revoke execute on function public.zec_fee_reverse(text, text) from public, anon, authenticated;
grant execute on function public.zec_fee_reverse(text, text) to service_role;
