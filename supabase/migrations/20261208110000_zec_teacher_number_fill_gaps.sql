-- Teacher IDs: the next approved teacher takes the lowest free number (e.g. 0001 after a test account was removed); existing IDs never change.
create or replace function public.zec_teacher_number(p_teacher uuid)
returns text
language plpgsql
set search_path to ''
as $function$
declare
  cur text;
  n int;
begin
  select teacher_no into cur from public.zec_teachers where id = p_teacher for update;
  if not found then raise exception 'Teacher not found.'; end if;
  if cur is null then
    perform pg_advisory_xact_lock(hashtext('zec_teacher_number'));
    select min(g) into n
      from generate_series(1, 9999) g
      where not exists (select 1 from public.zec_teachers t where t.teacher_no = 'ZEC/TEE/' || lpad(g::text, 4, '0'));
    cur := 'ZEC/TEE/' || lpad(n::text, 4, '0');
    update public.zec_teachers set teacher_no = cur where id = p_teacher;
    insert into public.zec_id_counters as c (yy, series, last_no) values (0, 'TEE', n)
      on conflict on constraint zec_id_counters_pkey do update set last_no = greatest(c.last_no, excluded.last_no);
  end if;
  insert into public.zec_invite_codes (code, kind, owner_teacher_id)
    values ('ZEC-T' || ltrim(split_part(cur, '/', 3), '0'), 'teacher', p_teacher)
    on conflict (code) do nothing;
  return cur;
end $function$;
revoke all on function public.zec_teacher_number(uuid) from public, anon, authenticated;
grant execute on function public.zec_teacher_number(uuid) to service_role;
