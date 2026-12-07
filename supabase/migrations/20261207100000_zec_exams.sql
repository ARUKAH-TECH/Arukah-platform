-- ZEC phases 3-7: subjects, categories, account requests, notifications,
-- question bank, examinations (frozen question copies), attempts with a
-- server-kept timer, answers, marking, grades, results, audit and backups.
-- Same rule as phase 2: every zec_ table is closed to the browser and used
-- only by the server key.

create table public.zec_subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{2,10}$'),
  name text not null unique check (char_length(name) between 2 and 80),
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default now()
);
insert into public.zec_subjects (code, name) values ('CAD', 'Creative Arts and Design'), ('CT', 'Career Technology');

create table public.zec_class_subjects (
  class_id uuid not null references public.zec_classes (id) on delete cascade,
  subject_id uuid not null references public.zec_subjects (id) on delete cascade,
  primary key (class_id, subject_id)
);
insert into public.zec_class_subjects (class_id, subject_id) select c.id, s.id from public.zec_classes c cross join public.zec_subjects s;

create table public.zec_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 60),
  sort int not null default 0,
  is_active boolean not null default true
);
insert into public.zec_categories (name, sort) values
  ('Class Tests', 1), ('Weekly Assessments', 2), ('Monthly Examinations', 3), ('Mock Examinations', 4), ('BECE Practice Examinations', 5);

create table public.zec_requests (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.zec_learners (id) on delete cascade,
  kind text not null check (kind in ('correction', 'deletion', 'password_reset')),
  detail text not null default '' check (char_length(detail) <= 600),
  new_school text check (char_length(new_school) between 2 and 120),
  new_class_id uuid references public.zec_classes (id),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text not null default '' check (char_length(admin_note) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index zec_requests_status on public.zec_requests (status, created_at desc);

create table public.zec_notifications (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.zec_learners (id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 600),
  link text not null default '',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index zec_notifications_learner on public.zec_notifications (learner_id, created_at desc);

create table public.zec_admin_alerts (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

-- Deleted accounts: only the internal id and the date, never personal details,
-- so a deletion can be re-applied if a backup is ever restored.
create table public.zec_deletions (
  learner_id uuid primary key,
  deleted_at timestamptz not null default now()
);

create table public.zec_papers (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('questions', 'scheme')),
  title text not null check (char_length(title) between 2 and 160),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

-- Question bank. Sub-parts point at their parent; marks live on the parts that are answered.
create table public.zec_questions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.zec_classes (id),
  subject_id uuid not null references public.zec_subjects (id),
  strand text not null default '',
  sub_strand text not null default '',
  topic text not null default '',
  qtype text not null check (qtype in ('mcq', 'tf', 'gap', 'short', 'essay', 'practical', 'heading')),
  parent_id uuid references public.zec_questions (id) on delete cascade,
  label text not null default '' check (char_length(label) <= 20),
  sort int not null default 0,
  prompt text not null check (char_length(prompt) between 1 and 6000),
  options jsonb not null default '[]',
  answer jsonb not null default 'null',
  marks numeric(5, 1) not null default 0 check (marks >= 0 and marks <= 100),
  is_drawing boolean not null default false,
  image_path text,
  marking_points text not null default '',
  model_answer text not null default '',
  explanation text not null default '',
  paper_id uuid references public.zec_papers (id) on delete set null,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index zec_questions_lookup on public.zec_questions (class_id, subject_id, sort);

create table public.zec_grades (
  id uuid primary key default gen_random_uuid(),
  grade text not null unique check (char_length(grade) between 1 and 10),
  min_pct numeric(5, 2) not null check (min_pct between 0 and 100),
  remark text not null default '' check (char_length(remark) <= 60),
  sort int not null default 0
);

create table public.zec_exams (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 160),
  class_id uuid not null references public.zec_classes (id),
  subject_id uuid not null references public.zec_subjects (id),
  category_id uuid not null references public.zec_categories (id),
  academic_year_id uuid not null references public.zec_academic_years (id),
  instructions text not null default '' check (char_length(instructions) <= 4000),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  duration_min int not null check (duration_min between 5 and 600),
  status text not null default 'draft' check (status in ('draft', 'published', 'closed', 'cancelled')),
  cancel_reason text not null default '',
  cancelled_at timestamptz,
  postponed_count int not null default 0,
  question_paper_id uuid references public.zec_papers (id) on delete set null,
  scheme_paper_id uuid references public.zec_papers (id) on delete set null,
  published_at timestamptz,
  absences_done boolean not null default false,
  results_status text not null default 'hidden' check (results_status in ('hidden', 'approved', 'released')),
  results_approved_at timestamptz,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  check (closes_at > opens_at)
);
create index zec_exams_class on public.zec_exams (class_id, status, opens_at);

-- Frozen copy of each question as published: later bank edits never change it.
create table public.zec_exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.zec_exams (id) on delete cascade,
  source_question_id uuid references public.zec_questions (id) on delete set null,
  parent_eq_id uuid references public.zec_exam_questions (id) on delete cascade,
  sort int not null,
  label text not null default '',
  qtype text not null,
  prompt text not null,
  options jsonb not null default '[]',
  answer jsonb not null default 'null',
  marks numeric(5, 1) not null default 0,
  is_drawing boolean not null default false,
  image_path text,
  marking_points text not null default '',
  model_answer text not null default '',
  explanation text not null default ''
);
create index zec_exam_questions_exam on public.zec_exam_questions (exam_id, sort);

create function public.zec_freeze_questions() returns trigger language plpgsql set search_path = '' as $$
declare st text;
begin
  select status into st from public.zec_exams where id = coalesce(new.exam_id, old.exam_id);
  if st is not null and st <> 'draft' then
    raise exception 'Questions of a published examination cannot be changed.';
  end if;
  return coalesce(new, old);
end $$;
create trigger zec_exam_questions_frozen before insert or update or delete on public.zec_exam_questions
  for each row execute function public.zec_freeze_questions();

create table public.zec_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.zec_exams (id) on delete cascade,
  learner_id uuid not null references public.zec_learners (id) on delete cascade,
  status text not null check (status in ('in_progress', 'submitted', 'absent')),
  started_at timestamptz,
  last_beat_at timestamptz,
  used_ms bigint not null default 0,
  paused_ms bigint not null default 0,
  offline boolean not null default false,
  submitted_at timestamptz,
  submit_kind text check (submit_kind in ('manual', 'auto')),
  exits int not null default 0,
  returns int not null default 0,
  disconnects int not null default 0,
  created_at timestamptz not null default now(),
  unique (exam_id, learner_id)
);
create unique index zec_one_running_attempt on public.zec_attempts (learner_id) where status = 'in_progress';

create table public.zec_attempt_events (
  id bigint generated always as identity primary key,
  attempt_id uuid not null references public.zec_attempts (id) on delete cascade,
  kind text not null check (kind in ('start', 'exit', 'return', 'offline', 'online', 'submit', 'auto_submit')),
  at timestamptz not null default now()
);
create index zec_attempt_events_attempt on public.zec_attempt_events (attempt_id, at);

create table public.zec_answers (
  attempt_id uuid not null references public.zec_attempts (id) on delete cascade,
  question_id uuid not null references public.zec_exam_questions (id) on delete cascade,
  answer_text text not null default '' check (char_length(answer_text) <= 20000),
  choice text,
  flagged boolean not null default false,
  auto_mark numeric(5, 1),
  admin_mark numeric(5, 1),
  needs_review boolean not null default false,
  feedback text not null default '',
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table public.zec_results (
  attempt_id uuid primary key references public.zec_attempts (id) on delete cascade,
  exam_id uuid not null references public.zec_exams (id) on delete cascade,
  total numeric(6, 1) not null,
  max_total numeric(6, 1) not null,
  pct numeric(5, 2) not null,
  grade text not null default '',
  position int not null,
  computed_at timestamptz not null default now()
);
create index zec_results_exam on public.zec_results (exam_id, position);

create table public.zec_mark_audit (
  id bigint generated always as identity primary key,
  attempt_id uuid references public.zec_attempts (id) on delete cascade,
  question_id uuid references public.zec_exam_questions (id) on delete cascade,
  old_mark numeric(5, 1),
  new_mark numeric(5, 1),
  reason text not null default '',
  after_release boolean not null default false,
  at timestamptz not null default now()
);

create table public.zec_backups (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid references public.zec_exams (id) on delete set null,
  status text not null check (status in ('ok', 'failed')),
  detail text not null default '',
  storage_path text,
  at timestamptz not null default now()
);

-- ---------- the examination clock (all times from the server)
-- Signals arrive every 15 s. A gap of up to 30 s counts as working time.
-- A longer gap is a disconnection: up to 10 minutes per attempt is paused;
-- any more counts as working time.
create function public.zec_advance(p_attempt uuid, p_now timestamptz, p_signal boolean)
returns table (remaining_ms bigint, status text)
language plpgsql set search_path = '' as $$
declare
  a public.zec_attempts;
  dur bigint;
  gap bigint;
  pause_left bigint;
  pause_add bigint;
  cap constant bigint := 600000;
begin
  select * into a from public.zec_attempts where id = p_attempt for update;
  if not found then return; end if;
  select duration_min::bigint * 60000 into dur from public.zec_exams where id = a.exam_id;
  if a.status <> 'in_progress' then
    return query select greatest(dur - a.used_ms, 0), a.status; return;
  end if;
  gap := greatest((extract(epoch from (p_now - a.last_beat_at)) * 1000)::bigint, 0);
  if gap <= 30000 then
    if p_signal then
      a.used_ms := a.used_ms + gap;
      a.last_beat_at := p_now;
    end if;
  else
    pause_left := greatest(cap - a.paused_ms, 0);
    if p_signal then
      -- back online after a gap
      pause_add := least(gap, pause_left);
      a.paused_ms := a.paused_ms + pause_add;
      a.used_ms := a.used_ms + (gap - pause_add);
      a.last_beat_at := p_now;
      if a.offline then
        a.offline := false;
        insert into public.zec_attempt_events (attempt_id, kind, at) values (a.id, 'online', p_now);
      end if;
    else
      -- the job sees no signal: offline so far
      if not a.offline then
        a.offline := true;
        a.disconnects := a.disconnects + 1;
        insert into public.zec_attempt_events (attempt_id, kind, at) values (a.id, 'offline', a.last_beat_at);
      end if;
      if a.used_ms + greatest(gap - pause_left, 0) >= dur then
        a.used_ms := dur;
        a.paused_ms := a.paused_ms + least(gap, pause_left);
      end if;
    end if;
  end if;
  if a.used_ms >= dur then
    a.used_ms := dur;
    a.status := 'submitted';
    a.submitted_at := p_now;
    a.submit_kind := 'auto';
    insert into public.zec_attempt_events (attempt_id, kind, at) values (a.id, 'auto_submit', p_now);
  end if;
  update public.zec_attempts set used_ms = a.used_ms, paused_ms = a.paused_ms, last_beat_at = a.last_beat_at, offline = a.offline,
    disconnects = a.disconnects, status = a.status, submitted_at = a.submitted_at, submit_kind = a.submit_kind where id = a.id;
  return query select greatest(dur - a.used_ms, 0), a.status;
end $$;

create function public.zec_start_attempt(p_learner uuid, p_exam uuid)
returns uuid language plpgsql set search_path = '' as $$
declare
  l public.zec_learners;
  e public.zec_exams;
  aid uuid;
begin
  select * into l from public.zec_learners where id = p_learner for update;
  if not found or l.status <> 'approved' then raise exception 'Your account cannot start examinations.'; end if;
  select * into e from public.zec_exams where id = p_exam;
  if not found or e.status <> 'published' or e.class_id <> l.class_id then raise exception 'This examination is not available to you.'; end if;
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
  update public.zec_learners set missed_count = 0 where id = p_learner;
  return aid;
end $$;

-- Runs every minute: expires attempts whose time is up while offline,
-- marks Absent after closing time, counts missed examinations, closes exams.
create function public.zec_tick() returns void language plpgsql set search_path = '' as $$
declare
  r record;
  e record;
begin
  for r in select id from public.zec_attempts where status = 'in_progress' loop
    perform public.zec_advance(r.id, now(), false);
  end loop;

  for e in select id, class_id, title from public.zec_exams where status = 'published' and closes_at <= now() and not absences_done loop
    insert into public.zec_attempts (exam_id, learner_id, status)
      select e.id, l.id, 'absent' from public.zec_learners l
      where l.class_id = e.class_id and l.status = 'approved'
        and not exists (select 1 from public.zec_attempts a where a.exam_id = e.id and a.learner_id = l.id);
    update public.zec_learners l set missed_count = missed_count + 1
      where exists (select 1 from public.zec_attempts a where a.exam_id = e.id and a.learner_id = l.id and a.status = 'absent');
    for r in update public.zec_learners set status = 'inactive'
      where status = 'approved' and missed_count >= 3 returning id, ziva_id loop
      insert into public.zec_admin_alerts (message) values (r.ziva_id || ' became inactive after missing 3 examinations in a row.');
      insert into public.zec_notifications (learner_id, title, body) values (r.id, 'Your account is inactive',
        'You missed 3 examinations in a row. Ask ZIVA to reactivate your account so you can write examinations again.');
      insert into public.zec_activity (learner_id, actor, action) values (r.id, 'system', 'status: inactive (missed 3)');
    end loop;
    update public.zec_exams set absences_done = true where id = e.id;
  end loop;

  update public.zec_exams x set status = 'closed'
    where x.status = 'published' and x.absences_done
      and not exists (select 1 from public.zec_attempts a where a.exam_id = x.id and a.status = 'in_progress');
end $$;

select cron.schedule('zec-tick', '* * * * *', $$select public.zec_tick()$$);

-- Private storage for question papers, marking schemes and question pictures.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('zec-files', 'zec-files', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/json'])
on conflict (id) do nothing;

do $$
declare t text;
begin
  foreach t in array array['zec_subjects', 'zec_class_subjects', 'zec_categories', 'zec_requests', 'zec_notifications', 'zec_admin_alerts', 'zec_deletions',
    'zec_papers', 'zec_questions', 'zec_grades', 'zec_exams', 'zec_exam_questions', 'zec_attempts', 'zec_attempt_events', 'zec_answers', 'zec_results',
    'zec_mark_audit', 'zec_backups'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
  execute format('grant usage on sequence %s to service_role', pg_get_serial_sequence('public.zec_attempt_events', 'id'));
  execute format('grant usage on sequence %s to service_role', pg_get_serial_sequence('public.zec_mark_audit', 'id'));
end $$;

revoke execute on function public.zec_advance(uuid, timestamptz, boolean) from public, anon, authenticated;
revoke execute on function public.zec_start_attempt(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.zec_tick() from public, anon, authenticated;
revoke execute on function public.zec_freeze_questions() from public, anon, authenticated;
grant execute on function public.zec_advance(uuid, timestamptz, boolean) to service_role;
grant execute on function public.zec_start_attempt(uuid, uuid) to service_role;
