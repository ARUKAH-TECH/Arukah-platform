-- Owner (7 Dec 2026): every published examination is open to every learner (B7, B8 and B9),
-- not only to the class it was set for. Absences and missed-exam counts still apply only
-- to learners of the examination's own class.
create or replace function public.zec_start_attempt(p_learner uuid, p_exam uuid)
returns uuid language plpgsql set search_path = '' as $$
declare
  l public.zec_learners;
  e public.zec_exams;
  aid uuid;
begin
  select * into l from public.zec_learners where id = p_learner for update;
  if not found or l.status <> 'approved' then raise exception 'Your account cannot start examinations.'; end if;
  select * into e from public.zec_exams where id = p_exam;
  if not found or e.status <> 'published' then raise exception 'This examination is not available to you.'; end if;
  if now() < e.opens_at then raise exception 'This examination has not opened yet.'; end if;
  if now() >= e.closes_at then raise exception 'This examination has closed.'; end if;
  if exists (select 1 from public.zec_attempts where learner_id = p_learner and status = 'in_progress') then
    raise exception 'Finish your other examination first.';
  end if;
  select id into aid from public.zec_attempts where learner_id = p_learner and exam_id = p_exam;
  if aid is not null then raise exception 'You have already written this examination.'; end if;
  insert into public.zec_attempts (exam_id, learner_id, status, started_at, last_beat_at)
    values (p_exam, p_learner, 'in_progress', now(), now()) returning id into aid;
  insert into public.zec_attempt_events (attempt_id, kind) values (aid, 'start');
  if e.class_id = l.class_id then update public.zec_learners set missed_count = 0 where id = p_learner; end if;
  return aid;
end $$;
revoke execute on function public.zec_start_attempt(uuid, uuid) from public, anon, authenticated;
grant execute on function public.zec_start_attempt(uuid, uuid) to service_role;
