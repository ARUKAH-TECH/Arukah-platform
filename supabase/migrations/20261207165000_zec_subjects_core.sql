-- The 8 GES/NaCCA JHS subjects are built in and cannot be deleted.
-- Subjects the administrator adds can be deleted while unused.
alter table public.zec_subjects add column if not exists is_core boolean not null default false;
update public.zec_subjects set is_core = true where code in ('ENG','MATH','SCI','SOC','RME','COMP','CT','CAD');
-- (On the live database PHE, Ghanaian Language, French and Arabic were added first, then archived at the owner's request.)
update public.zec_subjects set status = 'archived', is_core = false where code in ('PHE','GHL','FRE','ARA');
