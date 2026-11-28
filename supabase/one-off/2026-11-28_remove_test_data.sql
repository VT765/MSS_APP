-- Removes ONLY the test data made while testing on 2026-11-28:
--   branch "TEST…" with code TEST001, its AMC, PM visits, complaints, reports,
--   and the login "testtech".
-- Your admin login, banks, report dropdowns and company details are not touched.
-- Run once: Supabase → SQL Editor → New query → paste all → Run.
begin;

create temporary table _test_sites on commit drop as
  select id from public.sites where branch_code = 'TEST001' and name like 'TEST%';
create temporary table _test_jobs on commit drop as
  select id from public.jobs where site_id in (select id from _test_sites);

-- Signed reports are normally locked; unlock just for this cleanup
alter table public.job_reports disable trigger lock_report;
delete from public.job_reports where job_id in (select id from _test_jobs);
alter table public.job_reports enable trigger lock_report;

delete from public.attachments where job_id in (select id from _test_jobs);
delete from public.job_events  where job_id in (select id from _test_jobs);
delete from public.jobs        where id     in (select id from _test_jobs);
delete from public.amc_contracts where site_id in (select id from _test_sites) and renewed_from is not null;
delete from public.amc_contracts where site_id in (select id from _test_sites);
delete from public.sites where id in (select id from _test_sites);   -- its equipment goes with it

-- Restart job numbers at 00001 when no real job uses that series yet
delete from public.job_counters c
where not exists (
  select 1 from public.jobs j
  where j.company_id = c.company_id
    and j.job_number like c.series || '-' || c.bank_code || '-' || lpad(c.yy::text, 2, '0') || '-%');

-- The test technician login (and its profile)
delete from auth.users where email = 'testtech@maruti.local';

commit;

-- Check: should all be 0
select
  (select count(*) from public.sites where branch_code = 'TEST001') as test_branches,
  (select count(*) from public.jobs j join public.sites s on s.id = j.site_id where s.name like 'TEST%') as test_jobs,
  (select count(*) from public.profiles where username = 'testtech') as test_logins;
