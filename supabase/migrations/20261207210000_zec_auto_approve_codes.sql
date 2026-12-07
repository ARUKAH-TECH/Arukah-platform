-- Owner (7 Dec 2026):
--  * The system approves every learner automatically; teachers are approved by the owner.
--  * Paradise Hope learners register with the free code "PS".
--  * Each person's invitation code comes from their number:
--      Paradise learner ZEC/26/PS/0001 -> ZEC-A1
--      other learner    ZEC/26/0001    -> ZEC-B1
--      teacher          ZEC/TEE/0001   -> ZEC-T1
--    (Learners who register in a later year get the year in the code, e.g. ZEC-B27-1,
--     so codes never clash with this year's.)
--  * Learners invited by a teacher pay the monthly fee like other learners.

alter table public.zec_invite_codes drop constraint zec_invite_codes_code_check;
alter table public.zec_invite_codes add constraint zec_invite_codes_code_check check (code ~ '^[A-Z0-9-]{2,24}$');
alter table public.zec_invite_codes drop constraint zec_invite_codes_kind_check;
alter table public.zec_invite_codes add constraint zec_invite_codes_kind_check check (kind in ('general', 'referral', 'free', 'teacher'));
alter table public.zec_invite_codes add column if not exists owner_teacher_id uuid references public.zec_teachers (id) on delete cascade;
alter table public.zec_invite_codes add constraint zec_invite_codes_teacher_check check ((kind = 'teacher') = (owner_teacher_id is not null));

alter table public.zec_learners add column if not exists inviter_teacher_id uuid references public.zec_teachers (id) on delete set null;

insert into public.zec_invite_codes (code, kind, label) values ('PS', 'free', 'Paradise Hope School') on conflict (code) do nothing;

-- Learner approval: number + referral code. p_referral is ignored (kept so old callers still work).
create or replace function public.zec_approve(p_learner uuid, p_referral text default null)
returns text language plpgsql set search_path = '' as $$
declare
  v_yy int;
  v_series text;
  n int;
  zid text;
  ref text;
begin
  select extract(year from (created_at at time zone 'Africa/Accra'))::int % 100, case when fee_exempt then 'PS' else '' end
    into v_yy, v_series
    from public.zec_learners where id = p_learner and status = 'pending' for update;
  if not found then raise exception 'Only a pending application can be approved.'; end if;
  insert into public.zec_id_counters as c (yy, series, last_no) values (v_yy, v_series, 1)
    on conflict on constraint zec_id_counters_pkey do update set last_no = c.last_no + 1
    returning last_no into n;
  zid := 'ZEC/' || lpad(v_yy::text, 2, '0') || '/' || case when v_series = 'PS' then 'PS/' else '' end || lpad(n::text, 4, '0');
  ref := 'ZEC-' || case when v_series = 'PS' then 'A' else 'B' end || case when v_yy = 26 then '' else v_yy::text || '-' end || n::text;
  update public.zec_learners set status = 'approved', ziva_id = zid, decided_at = now() where id = p_learner;
  insert into public.zec_invite_codes (code, kind, owner_learner_id) values (ref, 'referral', p_learner);
  insert into public.zec_activity (learner_id, actor, action, detail) values (p_learner, 'system', 'approved automatically', jsonb_build_object('ziva_id', zid));
  return zid;
end $$;
revoke execute on function public.zec_approve(uuid, text) from public, anon, authenticated;
grant execute on function public.zec_approve(uuid, text) to service_role;

-- Teacher number + invitation code ZEC-T<n>, once.
create or replace function public.zec_teacher_number(p_teacher uuid)
returns text language plpgsql set search_path = '' as $$
declare
  cur text;
  n int;
begin
  select teacher_no into cur from public.zec_teachers where id = p_teacher for update;
  if not found then raise exception 'Teacher not found.'; end if;
  if cur is null then
    insert into public.zec_id_counters as c (yy, series, last_no) values (0, 'TEE', 1)
      on conflict on constraint zec_id_counters_pkey do update set last_no = c.last_no + 1
      returning last_no into n;
    cur := 'ZEC/TEE/' || lpad(n::text, 4, '0');
    update public.zec_teachers set teacher_no = cur where id = p_teacher;
  end if;
  insert into public.zec_invite_codes (code, kind, owner_teacher_id)
    values ('ZEC-T' || ltrim(split_part(cur, '/', 3), '0'), 'teacher', p_teacher)
    on conflict (code) do nothing;
  return cur;
end $$;
revoke execute on function public.zec_teacher_number(uuid) from public, anon, authenticated;
grant execute on function public.zec_teacher_number(uuid) to service_role;

select public.zec_teacher_number(id) from public.zec_teachers where status in ('approved', 'deactivated');
