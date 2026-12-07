-- Owner (7 Dec 2026): no monthly fee until 1 May 2027. From then every learner pays,
-- except Paradise Hope learners who joined before 1 May 2027 (they stay free).
-- Paradise learners who join from 1 May pay but keep the PS number series.
insert into public.zec_settings (key, value) values ('fees_start', '"2027-05-01T00:00:00Z"') on conflict (key) do nothing;

alter table public.zec_learners add column if not exists is_ps boolean not null default false;
update public.zec_learners set is_ps = true where fee_exempt and invite_code_id in (select id from public.zec_invite_codes where kind = 'free');

create or replace function public.zec_approve(p_learner uuid, p_referral text default null)
returns text language plpgsql set search_path = '' as $$
declare
  v_yy int;
  v_series text;
  n int;
  zid text;
  ref text;
begin
  select extract(year from (created_at at time zone 'Africa/Accra'))::int % 100, case when is_ps then 'PS' else '' end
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
