-- Owner's ID format (7 Dec 2026):
--   learners with a free code (Paradise Hope):  ZEC/26/PS/0001
--   all other learners:                         ZEC/26/0001
--   teachers:                                   ZEC/TEE/0001
-- The year is the year the learner registered. Each series counts separately.
alter table public.zec_id_counters add column if not exists series text not null default '' check (series in ('', 'PS', 'TEE'));
alter table public.zec_id_counters drop constraint zec_id_counters_pkey;
alter table public.zec_id_counters add constraint zec_id_counters_pkey primary key (yy, series);
alter table public.zec_learners drop constraint zec_learners_ziva_id_check;
alter table public.zec_learners add constraint zec_learners_ziva_id_check check (ziva_id ~ '^ZEC/[0-9]{2}/(PS/)?[0-9]{4,}$');

create or replace function public.zec_approve(p_learner uuid, p_referral text)
returns text language plpgsql set search_path = '' as $$
declare
  v_yy int;
  v_series text;
  n int;
  zid text;
begin
  select extract(year from (created_at at time zone 'Africa/Accra'))::int % 100, case when fee_exempt then 'PS' else '' end
    into v_yy, v_series
    from public.zec_learners where id = p_learner and status = 'pending' for update;
  if not found then raise exception 'Only a pending application can be approved.'; end if;
  insert into public.zec_id_counters as c (yy, series, last_no) values (v_yy, v_series, 1)
    on conflict on constraint zec_id_counters_pkey do update set last_no = c.last_no + 1
    returning last_no into n;
  zid := 'ZEC/' || lpad(v_yy::text, 2, '0') || '/' || case when v_series = 'PS' then 'PS/' else '' end || lpad(n::text, 4, '0');
  update public.zec_learners set status = 'approved', ziva_id = zid, decided_at = now() where id = p_learner;
  insert into public.zec_invite_codes (code, kind, owner_learner_id) values (p_referral, 'referral', p_learner);
  insert into public.zec_activity (learner_id, actor, action, detail) values (p_learner, 'admin', 'approved', jsonb_build_object('ziva_id', zid));
  return zid;
end $$;

alter table public.zec_teachers add column if not exists teacher_no text unique check (teacher_no ~ '^ZEC/TEE/[0-9]{4,}$');

create or replace function public.zec_teacher_number(p_teacher uuid)
returns text language plpgsql set search_path = '' as $$
declare
  cur text;
  n int;
begin
  select teacher_no into cur from public.zec_teachers where id = p_teacher for update;
  if not found then raise exception 'Teacher not found.'; end if;
  if cur is not null then return cur; end if;
  insert into public.zec_id_counters as c (yy, series, last_no) values (0, 'TEE', 1)
    on conflict on constraint zec_id_counters_pkey do update set last_no = c.last_no + 1
    returning last_no into n;
  cur := 'ZEC/TEE/' || lpad(n::text, 4, '0');
  update public.zec_teachers set teacher_no = cur where id = p_teacher;
  return cur;
end $$;
revoke execute on function public.zec_teacher_number(uuid) from public, anon, authenticated;
grant execute on function public.zec_teacher_number(uuid) to service_role;
revoke execute on function public.zec_approve(uuid, text) from public, anon, authenticated;
grant execute on function public.zec_approve(uuid, text) to service_role;
select public.zec_teacher_number(id) from public.zec_teachers where status in ('approved', 'deactivated') and teacher_no is null;
