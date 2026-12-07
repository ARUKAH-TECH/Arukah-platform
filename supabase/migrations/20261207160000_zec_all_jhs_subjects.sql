-- All JHS (B7–B9) Common Core Programme subjects, active, taken by every class.
-- Mathematics and Integrated Science are marked interchangeable for teachers.
insert into public.zec_subjects (code, name, status, maths_science) values
  ('ENG', 'English Language', 'active', false),
  ('MATH', 'Mathematics', 'active', true),
  ('SCI', 'Integrated Science', 'active', true),
  ('SOC', 'Social Studies', 'active', false),
  ('RME', 'Religious and Moral Education', 'active', false),
  ('COMP', 'Computing', 'active', false),
  ('PHE', 'Physical and Health Education', 'active', false),
  ('GHL', 'Ghanaian Language', 'active', false),
  ('FRE', 'French', 'active', false),
  ('ARA', 'Arabic', 'active', false)
on conflict (code) do nothing;
insert into public.zec_class_subjects (class_id, subject_id)
select c.id, s.id from public.zec_classes c cross join public.zec_subjects s
where s.code in ('ENG','MATH','SCI','SOC','RME','COMP','PHE','GHL','FRE','ARA')
on conflict do nothing;
