-- The website's server (service_role) must be able to read and write ZEC tables. New tables in this project no longer
-- get these rights automatically, so the ZEC tables created since 10 Dec 2026 were refusing the website (403).
-- Only service_role is granted (RLS stays on; learners and the public get nothing new).
grant select, insert, update, delete on
  public.zec_appreciation, public.zec_certificates, public.zec_curriculum, public.zec_email_log, public.zec_expenses,
  public.zec_finance_audit, public.zec_finance_months, public.zec_media, public.zec_policy_acceptances,
  public.zec_practice_answers, public.zec_practice_sets, public.zec_question_matches, public.zec_question_media,
  public.zec_reviews, public.zec_saved_questions, public.zec_submission_fixes
to service_role;
-- Future tables made by migrations get the same rights for the website's server.
alter default privileges for role postgres in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public grant usage, select on sequences to service_role;
