-- =============================================================
-- Backend tests: full complaint flow + security rules for every role.
-- Run with scripts/test-db.sh (needs local Postgres, not Supabase).
-- =============================================================
\set ON_ERROR_STOP on
set client_min_messages = notice;

\set admin    '00000000-0000-0000-0000-000000000001'
\set tech1    '00000000-0000-0000-0000-000000000002'
\set tech2    '00000000-0000-0000-0000-000000000003'
\set anjar    '00000000-0000-0000-0000-000000000004'
\set mundra   '00000000-0000-0000-0000-000000000005'
\set stranger '00000000-0000-0000-0000-000000000006'

-- ---------- Users (as the server would create them) ----------
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select :'admin'::uuid,  'admin@test.local',  '{"role":"admin","full_name":"Office Admin"}'::jsonb, null::jsonb
union all
select :'tech1'::uuid,  'tech1@test.local',  '{"role":"technician","full_name":"Ramesh Patel","phone":"9800011111","area":"Anjar"}', null
union all
select :'tech2'::uuid,  'tech2@test.local',  '{"role":"technician","full_name":"Suresh Joshi","phone":"9800022222","area":"Mundra"}', null
union all
select :'anjar'::uuid,  'anjar@test.local',
       jsonb_build_object('role','client','full_name','SBI Anjar','site_id',(select id from public.sites where code = 'SAMPLE-SBI-002')), null
union all
select :'mundra'::uuid, 'mundra@test.local',
       jsonb_build_object('role','client','full_name','BOB Mundra','site_id',(select id from public.sites where code = 'SAMPLE-BOB-001')), null
union all
-- someone signing up on their own and trying to make themselves admin
select :'stranger'::uuid, 'stranger@test.local', '{}', '{"role":"admin"}';

select t.check((select count(*) from public.profiles) = 5, 'profiles created only for server-created users');
select t.check(not exists (select 1 from public.profiles where id = :'stranger'), 'self sign-up gets no profile (cannot make itself admin)');
select t.check((select count(*) from public.jobs where job_type = 'pm_visit') = 20, '4 PM visits scheduled per sample AMC (5 sites)');
select t.check((select min(scheduled_date) from public.jobs where job_type = 'pm_visit') = date '2026-05-16', 'first PM visit placed mid-way through first quarter');

-- ---------- Signed-out visitor ----------
set role anon;
select t.expect_error('select count(*) from public.jobs', 'signed-out visitor cannot read jobs');
select t.expect_error($$select public.raise_complaint('ups', 'x')$$, 'signed-out visitor cannot raise complaints');
reset role;

-- ---------- Self sign-up (no profile) ----------
set role authenticated;
select t.login(:'stranger');
select t.check((select count(*) from public.jobs) = 0, 'self sign-up user sees no jobs');
select t.check((select count(*) from public.sites) = 0, 'self sign-up user sees no sites');
select t.expect_error($$select public.raise_complaint('ups', 'x')$$, 'self sign-up user cannot raise complaints');

-- ---------- Client (SBI Anjar) raises a complaint ----------
select t.login(:'anjar');
select id as anjar_job, job_number as anjar_no
from public.raise_complaint('ups', 'UPS beeping, no backup', '9800000002') \gset
select t.check(:'anjar_no' = 'MSS-SBI-' || to_char(now(), 'YY') || '-00001', 'job number format MSS-SBI-YY-00001');
select t.check((select count(*) from public.jobs) = 5, 'Anjar client sees own complaint + own 4 PM visits only');
select t.check((select count(*) from public.sites) = 1, 'Anjar client sees only own site');
select t.check((select count(*) from public.amc_overview) = 1, 'Anjar client sees only own AMC');
select t.check((select pm_total from public.amc_overview) = 4, 'AMC overview shows 4 PM visits');
select t.check((select count(*) from public.profiles) = 1, 'client sees only own profile');
select t.expect_error($$select public.dashboard_counts()$$, 'client cannot open admin dashboard');
select t.expect_error(format('select public.assign_job(%L, %L)', :'anjar_job', :'tech1'), 'client cannot assign jobs');
select t.expect_error(format('select public.generate_pm_visits(id) from public.amc_contracts limit 1'), 'client cannot schedule PM visits');
with u as (update public.jobs set status = 'resolved' where id = :'anjar_job' returning 1)
select t.check((select count(*) from u) = 0, 'client cannot change job status directly');
select t.expect_error($$insert into public.sites (bank_id, name) select id, 'Fake' from public.banks limit 1$$, 'client cannot add sites');
insert into public.job_photos (job_id, kind, storage_path) values (:'anjar_job', 'problem', :'anjar_job' || '/problem1.jpg');
select t.check(true, 'client can attach a problem photo to own complaint');
select t.expect_error(format($$insert into public.job_photos (job_id, kind, storage_path) values (%L, 'after', 'x/after.jpg')$$, :'anjar_job'),
                      'client cannot add technician (after) photos');

-- ---------- Another client (BOB Mundra) ----------
select t.login(:'mundra');
select t.check((select count(*) from public.jobs where id = :'anjar_job') = 0, 'Mundra client cannot see Anjar complaint');
select t.check((select count(*) from public.job_list where id = :'anjar_job') = 0, 'Mundra client cannot see Anjar complaint in job list');
select t.check((select count(*) from public.job_events where job_id = :'anjar_job') = 0, 'Mundra client cannot see Anjar timeline');
select id as mundra_job, job_number as mundra_no, site_id as mundra_site
from public.raise_complaint('ac', 'AC not cooling', null, (select id from public.sites where code = 'SAMPLE-SBI-002')) \gset
select t.check(:'mundra_site'::uuid = (select id from public.sites where code = 'SAMPLE-BOB-001'), 'client cannot raise complaint for another branch (forced to own site)');
select t.check(:'mundra_no' = 'MSS-BOB-' || to_char(now(), 'YY') || '-00001', 'separate numbering per bank');
select t.expect_error(format($$insert into public.job_photos (job_id, kind, storage_path) values (%L, 'problem', 'y/p.jpg')$$, :'anjar_job'),
                      'Mundra client cannot attach photos to Anjar job');

-- ---------- Technician before assignment ----------
select t.login(:'tech1');
select t.check((select count(*) from public.jobs) = 0, 'technician sees no jobs before assignment');
select t.check((select count(*) from public.sites) = 5, 'technician can see all sites (for navigation)');
select t.expect_error(format('select public.start_job(%L)', :'anjar_job'), 'technician cannot start unassigned job');

-- ---------- Admin ----------
select t.login(:'admin');
select t.check((public.dashboard_counts()->>'new_complaints')::int = 2, 'dashboard: 2 new complaints');
select t.check((select count(*) from public.jobs) = 22, 'admin sees all jobs');
select t.expect_error(format('select public.assign_job(%L, %L)', :'anjar_job', :'anjar'), 'cannot assign job to a non-technician');
select from public.assign_job(:'anjar_job', :'tech1');
select t.check((select status from public.jobs where id = :'anjar_job') = 'assigned', 'admin assigned Anjar job to Ramesh');
select t.check(public.generate_pm_visits((select id from public.amc_contracts limit 1)) = 0, 'PM visits are not duplicated');

-- ---------- Wrong technician ----------
select t.login(:'tech2');
select t.check((select count(*) from public.jobs where id = :'anjar_job') = 0, 'other technician cannot see the job');
select t.expect_error(format('select public.start_job(%L)', :'anjar_job'), 'other technician cannot start the job');

-- ---------- Assigned technician does the job ----------
select t.login(:'tech1');
select t.check((select count(*) from public.jobs) = 1, 'technician sees only assigned job');
select t.expect_error(format('select public.resolve_job(%L, %L)', :'anjar_job', 'done'), 'cannot close job before check-in');
select from public.start_job(:'anjar_job');
select from public.check_in(:'anjar_job', 23.1140, 70.0285);
select t.check((select check_in_distance_m between 30 and 100 from public.jobs where id = :'anjar_job'), 'check-in distance from site recorded (~60 m)');
select t.expect_error(format('select public.check_in(%L, 23.1, 70.0)', :'anjar_job'), 'cannot check in twice');
insert into public.job_photos (job_id, kind, storage_path) values (:'anjar_job', 'before', :'anjar_job' || '/before1.jpg');
insert into public.job_photos (job_id, kind, storage_path) values (:'anjar_job', 'after',  :'anjar_job' || '/after1.jpg');
insert into storage.objects (bucket_id, name) values ('job-photos', :'anjar_job' || '/after1.jpg');
select t.check(true, 'technician can upload before/after photos for own job');
select t.expect_error(format($$insert into storage.objects (bucket_id, name) values ('job-photos', %L)$$, :'mundra_job' || '/x.jpg'),
                      'technician cannot upload files to a job not assigned to them');
select from public.resolve_job(:'anjar_job', 'Replaced 2 batteries, backup OK');
select t.check((select status from public.jobs where id = :'anjar_job') = 'resolved', 'technician resolved the job');

-- ---------- Client sees the result ----------
select t.login(:'anjar');
select t.check((select string_agg(status::text, ' > ' order by created_at, id) from public.job_events where job_id = :'anjar_job')
               = 'new > assigned > on_the_way > on_site > resolved', 'client sees full timeline');
select t.check((select technician_name from public.job_list where id = :'anjar_job') = 'Ramesh Patel', 'client sees technician name');
select t.check((select technician_phone from public.job_list where id = :'anjar_job') = '9800011111', 'client sees technician phone');
select t.check((select count(*) from public.job_photos where job_id = :'anjar_job') = 3, 'client sees all photos of own job');
select t.check((select count(*) from storage.objects) = 1, 'client can open photo files of own job');

select t.login(:'mundra');
select t.check((select count(*) from storage.objects) = 0, 'other client cannot open those photo files');

-- ---------- Admin cancels ----------
select t.login(:'admin');
select t.expect_error(format('select public.cancel_job(%L, %L)', :'mundra_job', ''), 'cancel needs a reason');
select from public.cancel_job(:'mundra_job', 'Duplicate complaint');
select t.expect_error(format('select public.cancel_job(%L, %L)', :'anjar_job', 'x'), 'cannot cancel a resolved job');
select t.check((public.dashboard_counts()->>'open_complaints')::int = 0, 'dashboard: no open complaints left');

reset role;
\echo ''
\echo 'All backend tests passed.'
