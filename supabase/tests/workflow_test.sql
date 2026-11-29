-- =============================================================
-- Backend tests: complaint + PM + report flow and the access rules
-- for every role. Run with scripts/test-db.sh (local Postgres only).
-- =============================================================
\set ON_ERROR_STOP on
set client_min_messages = notice;

\set co       '00000000-0000-4000-8000-000000000001'
\set other_co '00000000-0000-4000-8000-0000000000ff'
\set admin    '10000000-0000-4000-8000-000000000001'
\set office   '10000000-0000-4000-8000-000000000002'
\set tech1    '10000000-0000-4000-8000-000000000003'
\set tech2    '10000000-0000-4000-8000-000000000004'
\set stranger '10000000-0000-4000-8000-000000000005'
\set outsider '10000000-0000-4000-8000-000000000006'

insert into public.companies (id, name) values (:'other_co', 'Another Service Co');

-- ---------- Users, as the admin-users function creates them ----------
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select :'admin'::uuid, 'owner@x.app', jsonb_build_object('role','admin','company_id',:'co','username','owner','full_name','Owner'), null::jsonb
union all select :'office'::uuid, 'desk@x.app', jsonb_build_object('role','office','company_id',:'co','username','desk','full_name','Office Desk'), null
union all select :'tech1'::uuid, 'ramesh@x.app', jsonb_build_object('role','technician','company_id',:'co','username','ramesh','full_name','Ramesh Patel','phone','9800011111'), null
union all select :'tech2'::uuid, 'suresh@x.app', jsonb_build_object('role','technician','company_id',:'co','username','suresh','full_name','Suresh Joshi'), null
union all select :'outsider'::uuid, 'other@x.app', jsonb_build_object('role','admin','company_id',:'other_co','username','otheradmin','full_name','Other Admin'), null
union all select :'stranger'::uuid, 'stranger@x.app', '{}', '{"role":"admin"}';

select t.check((select count(*) from public.profiles) = 5, 'profiles only for server-created users');

-- Supabase admin createUser: inserts the login first, then saves app metadata
\set late '10000000-0000-4000-8000-000000000009'
insert into auth.users (id, email, raw_app_meta_data) values (:'late', 'late@x.app', '{"provider":"email"}');
update auth.users set raw_app_meta_data = raw_app_meta_data || jsonb_build_object('role','technician','company_id',:'co','username','late','full_name','Late Tech')
where id = :'late';
select t.check(exists (select 1 from public.profiles where id = :'late' and role = 'technician'), 'profile created when metadata is saved after the login');
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"office"}' where id = :'late';
select t.check((select role from public.profiles where id = :'late') = 'technician', 'later metadata change does not overwrite the profile');
delete from auth.users where id = :'late';
select t.check(not exists (select 1 from public.profiles where id = :'stranger'), 'self sign-up gets no profile');

-- ---------- Signed out / self sign-up ----------
set role anon;
select t.expect_error('select count(*) from public.jobs', 'signed-out cannot read jobs');
reset role;
set role authenticated;
select t.login(:'stranger');
select t.check((select count(*) from public.banks) = 0, 'self sign-up sees no banks');
select t.expect_error($$insert into public.banks (code, name) values ('HACK','x')$$, 'self sign-up cannot add banks');

-- ---------- Admin sets up master data ----------
select t.login(:'admin');
select t.check((select count(*) from public.banks) = 2, 'admin sees seeded SBI + BOB');
select t.check((select count(*) from public.report_options where category = 'fault') > 10, 'report dropdowns seeded');
insert into public.regional_offices (bank_id, name, city) select id, 'RBO Bhuj', 'Bhuj' from public.banks where code = 'SBI';
insert into public.sites (bank_id, regional_office_id, name, branch_code, area, lat, lng, bm_name, bm_phone)
select b.id, ro.id, 'Bhuj Main', '00123', 'Bhuj', 23.2420, 69.6669, 'R. Patel', '9811111111'
from public.banks b join public.regional_offices ro on ro.bank_id = b.id where b.code = 'SBI';
insert into public.sites (bank_id, name, branch_code, area, site_type)
select id, 'Mundra ATM', 'ATM-55', 'Mundra', 'atm' from public.banks where code = 'BOB';
select id as bhuj from public.sites where branch_code = '00123' \gset
select id as mundra from public.sites where branch_code = 'ATM-55' \gset
select t.check((select company_id from public.sites where id = :'bhuj') = :'co', 'company filled in automatically');

insert into public.amc_contracts (site_id, contract_ref, start_date, end_date, pm_visits, equipment_types)
values (:'bhuj', 'AMC/SBI/1', date '2026-04-01', date '2027-03-31', 4, '{ac,ups}');
select id as amc from public.amc_contracts where contract_ref = 'AMC/SBI/1' \gset
select t.check((select count(*) from public.jobs where job_type = 'pm') = 4, 'AMC creates 4 PM visits');
select t.check((select min(due_date) from public.jobs where job_type = 'pm') = date '2026-05-16', 'first PM due mid first quarter');
select t.check((select job_number from public.jobs where job_type = 'pm' order by due_date limit 1) ~ '^PM-SBI-\d\d-0000[1-4]$', 'PM number format');
select t.check(exists (select 1 from public.activity_log where entity = 'sites' and action = 'insert' and actor_id = :'admin'), 'activity log records admin changes');

-- ---------- Office ----------
select t.login(:'office');
select t.expect_error($$insert into public.banks (code, name) values ('HDFC','HDFC Bank')$$, 'office cannot add banks');
update public.sites set bm_name = 'x' where id = :'bhuj';
select t.check((select bm_name from public.sites where id = :'bhuj') = 'R. Patel', 'office cannot edit branches');
select t.check((select count(*) from public.activity_log) = 0, 'office cannot read activity log');
select t.expect_error($$select public.regenerate_pm_visits('$$ || :'amc' || $$')$$, 'office cannot regenerate PM');

select id as c1, job_number as c1_no from public.create_complaint(:'bhuj', 'ups', 'UPS beeping, no backup', 'whatsapp', 'R. Patel', '9811111111') \gset
select t.check(:'c1_no' = 'MSS-SBI-' || to_char(now(), 'YY') || '-00001', 'complaint number MSS-SBI-YY-00001');
select t.check((select amc_contract_id from public.jobs where id = :'c1') is null
               or (select amc_contract_id from public.jobs where id = :'c1') = :'amc', 'complaint linked to the running AMC (if in period)');
select t.check((public.dashboard_counts()->>'new_complaints')::int = 1, 'dashboard counts new complaint');
select t.expect_error($$update public.jobs set status = 'completed' where id = '$$ || :'c1' || $$'$$, 'office cannot set status directly');
update public.jobs set problem = 'UPS beeping, no backup since morning' where id = :'c1';
select t.check((select problem from public.jobs where id = :'c1') like '%morning', 'office can edit job details');
select t.expect_error($$select public.assign_job('$$ || :'c1' || $$', '$$ || :'office' || $$')$$, 'cannot assign to a non-technician');
select status from public.assign_job(:'c1', :'tech1', current_date) \gset
select t.check(:'status' = 'assigned', 'office assigns complaint to Ramesh');

-- PM planner: two PM visits to Suresh for tomorrow
select public.plan_jobs(array(select id from public.jobs where job_type = 'pm' order by due_date limit 2), :'tech2', current_date + 1) as planned \gset
select t.check(:planned = 2, 'PM planner assigns 2 visits');

-- ---------- Technicians ----------
select t.login(:'tech2');
select t.check((select count(*) from public.jobs) = 2, 'Suresh sees only his 2 PM visits');
select t.check((select count(*) from public.amc_contracts) = 0, 'technician cannot see AMC contract values');
select t.check((select count(*) from public.profiles) = 1, 'technician sees only own profile');
select t.check(public.dashboard_counts() is null, 'technician gets no office dashboard');
select t.expect_error($$select public.mark_reached('$$ || :'c1' || $$')$$, 'Suresh cannot touch Ramesh''s job');
select t.expect_error($$select public.create_complaint('$$ || :'bhuj' || $$', 'ac', 'x')$$, 'technician cannot register complaints');

select t.login(:'tech1');
select t.check((select count(*) from public.job_list) = 1, 'Ramesh sees only his complaint');
select t.check((select technician_name from public.job_list) = 'Ramesh Patel', 'job list shows technician name');
select t.expect_error($$select public.mark_resolved('$$ || :'c1' || $$')$$, 'cannot resolve before reaching');

\set ref1 '20000000-0000-4000-8000-000000000001'
select status, reached_distance_m from public.mark_reached(:'c1', 23.2425, 69.6670, now() - interval '5 min', :'ref1') \gset
select t.check(:'status' = 'reached' and :reached_distance_m < 100, 'reached with GPS, distance to branch recorded');
select status from public.mark_reached(:'c1', 23.2425, 69.6670, now(), :'ref1') \gset
select t.check((select count(*) from public.job_events where client_ref = :'ref1') = 1, 'offline retry does not duplicate');

select status from public.put_on_hold(:'c1', 'Part not available', 'Battery needed', now(), gen_random_uuid()) \gset
select t.check(:'status' = 'on_hold', 'technician puts job on hold with reason');
select status from public.mark_reached(:'c1', 23.2425, 69.6670, now(), gen_random_uuid()) \gset
select t.check(:'status' = 'reached', 'back at site after part arrives');

select public.add_attachment(:'c1', :'co' || '/' || :'c1' || '/photo1.jpg', 'photo', 'Before', now(), 23.24, 69.66) is not null as ok \gset
select t.check(:'ok', 'photo saved');
select t.expect_error($$select public.add_attachment('$$ || :'c1' || $$', 'elsewhere/photo.jpg')$$, 'photo must be inside the job folder');

\set rep_ref '20000000-0000-4000-8000-000000000002'
select id as rep, version from public.submit_report(:'c1', jsonb_build_object(
  'equipment_type','ups','equipment_make','APC','faults',jsonb_build_array('Low backup'),
  'work_done',jsonb_build_array('Battery bank checked','Load tested'),
  'parts_replaced',jsonb_build_array(jsonb_build_object('name','Battery','qty',2)),
  'condition_after','Working properly','result','fixed','bm_name','R. Patel',
  'signed_at', now(), 'signed_lat', 23.2421, 'signed_lng', 69.6668),
  :'co' || '/' || :'c1' || '/sig.png', :'rep_ref') \gset
select t.check(:version = 1, 'report version 1 created');
select t.check((select status from public.jobs where id = :'c1') = 'completed', 'signed report completes the job');
select t.check((select signed_distance_m from public.job_reports where id = :'rep') < 100, 'signature location recorded');
select id as rep_again from public.submit_report(:'c1', '{}'::jsonb, 'x', :'rep_ref') \gset
select t.check(:'rep_again' = :'rep', 'offline retry of report returns the same report');

select pdf_path from public.set_report_pdf(:'rep', :'co' || '/' || :'c1' || '/report-v1.pdf', repeat('a', 64)) \gset
select t.check(:'pdf_path' like '%report-v1.pdf', 'PDF linked to report');
select t.expect_error($$select public.set_report_pdf('$$ || :'rep' || $$', 'x/y/z.pdf', '$$ || repeat('b', 64) || $$')$$, 'PDF cannot be swapped later');
reset role;
select t.expect_error($$update public.job_reports set bm_name = 'Someone else'$$, 'signed report cannot be edited (even by the database owner)');
select t.expect_error($$delete from public.job_reports$$, 'signed report cannot be deleted');
set role authenticated;

-- ---------- Branch location learned from the first visit ----------
select t.login(:'office');
select id as c2 from public.create_complaint(:'mundra', 'ac', 'AC not cooling', 'call', null, null, 'normal', :'tech1', current_date) \gset
select t.login(:'tech1');
select t.check((select lat from public.sites where id = :'mundra') is null, 'Mundra ATM has no saved location yet');
select status from public.mark_reached(:'c2', 22.8390, 69.7210, now(), gen_random_uuid()) \gset
select t.check((select lat from public.sites where id = :'mundra') = 22.8390, 'first Reached saves the branch location');
select status from public.put_on_hold(:'c2', 'Part not available', null, now(), gen_random_uuid()) \gset
select status from public.mark_reached(:'c2', 22.9000, 69.8000, now(), gen_random_uuid()) \gset
select t.check((select lat from public.sites where id = :'mundra') = 22.8390, 'later visits do not move a saved location');

-- ---------- Office: reopen → corrected version ----------
select t.login(:'office');
select status from public.reopen_job(:'c1', 'BM asked to correct the part quantity') \gset
select t.check(:'status' = 'assigned', 'office reopens job back to technician');
select t.login(:'tech1');
select status from public.mark_reached(:'c1', 23.2425, 69.6670, now(), gen_random_uuid()) \gset
select version, supersedes from public.submit_report(:'c1', jsonb_build_object('result','fixed','bm_name','R. Patel',
  'parts_replaced', jsonb_build_array(jsonb_build_object('name','Battery','qty',1))),
  :'co' || '/' || :'c1' || '/sig2.png', gen_random_uuid()) \gset
select t.check(:version = 2 and :'supersedes' = :'rep', 'corrected report is version 2, original kept');
select t.check((select report_version from public.job_list where id = :'c1') = 2, 'job list shows latest version');

-- PM visit report covering several machines
select t.login(:'tech2');
select id as pm1 from public.jobs where technician_id = :'tech2' order by due_date limit 1 \gset
select status from public.mark_reached(:'pm1', null, null, now(), gen_random_uuid()) \gset
select items, faults, work_done, equipment_type from public.submit_report(:'pm1', jsonb_build_object(
  'items', jsonb_build_array(
    jsonb_build_object('equipment_type','ac','make','Voltas','capacity','1.5 Ton','quantity',2,
                       'faults',jsonb_build_array('Routine check (no fault)'),'work_done',jsonb_build_array('Filter cleaned'),'condition','Working properly'),
    jsonb_build_object('equipment_type','ups','make','APC','capacity','5 kVA',
                       'faults',jsonb_build_array('Routine check (no fault)'),'work_done',jsonb_build_array('Load tested'),'condition','Working properly')),
  'result','fixed','bm_name','R. Patel'), :'co' || '/' || :'pm1' || '/sig.png', gen_random_uuid()) \gset
select t.check(jsonb_array_length(:'items'::jsonb) = 2, 'PM report holds 2 machines');
select t.check(:'equipment_type' = 'ac' and :'work_done'::text[] @> array['Filter cleaned','Load tested'], 'summary columns filled from all machines');
select t.check(array_length(:'faults'::text[], 1) = 1, 'repeated faults listed once');
select t.check((select bm_designation from public.job_reports where job_id = :'pm1') is null, 'designation is optional');
select t.check((select note from public.job_events where job_id = :'pm1' and event = 'completed') = 'Report signed by R. Patel', 'history reads well without a designation');

-- ---------- Admin ----------
select t.login(:'admin');
select t.check((select count(*) from public.job_list) = 6, 'admin sees all jobs');
select t.check((select pm_done from public.amc_overview where id = :'amc') = 1, 'AMC overview counts completed PM');
select t.check((select pm_total from public.amc_overview where id = :'amc') = 4, 'AMC overview counts PM visits');
update public.amc_contracts set pm_visits = 6 where id = :'amc';
select public.regenerate_pm_visits(:'amc') \gset
select t.check((select count(*) from public.jobs where amc_contract_id = :'amc' and job_type = 'pm') = 6, 'AMC change regenerates PM visits (planned ones kept)');
select t.check((select count(*) from public.jobs where amc_contract_id = :'amc' and technician_id = :'tech2') = 2, 'planned PM visits untouched');
select id as amc2 from public.renew_amc(:'amc', date '2027-04-01', date '2028-03-31', 4) \gset
select t.check((select count(*) from public.jobs where amc_contract_id = :'amc2') = 4, 'renewal creates next year PM visits');
select t.check((select is_renewed from public.amc_overview where id = :'amc'), 'old AMC shows renewed');
select status from public.cancel_job((select id from public.jobs where amc_contract_id = :'amc2' order by due_date limit 1), 'Branch closed') \gset
select t.check(:'status' = 'cancelled', 'admin cancels a job with reason');
reset role;
select t.expect_error($$update public.profiles set role = 'office' where id = '$$ || :'admin' || $$'$$, 'cannot demote the only admin');
update public.profiles set role = 'admin' where id = :'office';
update public.profiles set role = 'office' where id = :'admin';
select t.check(true, 'role change works once another admin exists');
update public.profiles set role = 'admin' where id = :'admin';
update public.profiles set role = 'office' where id = :'office';
set role authenticated;

-- ---------- Other company ----------
select t.login(:'outsider');
select t.check((select count(*) from public.jobs) = 0, 'other company sees none of our jobs');
select t.check((select count(*) from public.sites) = 0, 'other company sees none of our branches');
select t.expect_error($$select public.cancel_job('$$ || :'c1' || $$', 'x')$$, 'other company cannot act on our jobs');

-- ---------- Internal helpers are not callable ----------
select t.login(:'tech1');
select t.expect_error($$select public._create_pm_visits('$$ || :'amc' || $$', current_date, current_date, 1)$$, 'internal PM helper not callable');
select t.expect_error($$select public._job('$$ || :'c1' || $$')$$, 'internal job helper not callable');

-- ---------- Storage ----------
select t.login(:'tech2');
select t.expect_error($$insert into storage.objects (bucket_id, name) values ('job-files', '$$ || :'co' || '/' || :'c1' || $$/x.jpg')$$, 'technician cannot upload to another''s job');
select t.login(:'tech1');
insert into storage.objects (bucket_id, name) values ('job-files', :'co' || '/' || :'c1' || '/photo2.jpg');
select t.check(true, 'technician uploads to own job folder');
delete from storage.objects where name like '%photo2.jpg';
reset role;
select t.check(exists (select 1 from storage.objects where name like '%photo2.jpg'), 'technician cannot delete files');

insert into storage.objects (bucket_id, name) values ('company-assets', :'co' || '/packs/ro/2026-Q3.pdf'), ('company-assets', :'co' || '/logo.png');
set role authenticated;
select t.login(:'tech1');
select t.check((select count(*) from storage.objects where bucket_id = 'company-assets') = 1, 'technician sees the logo but not quarterly packs');
select t.login(:'office');
select t.check((select count(*) from storage.objects where bucket_id = 'company-assets') = 2, 'office sees quarterly packs');
reset role;
select t.check((select file_size_limit from storage.buckets where id = 'job-files') = 10485760, 'uploads limited to 10 MB');

-- ---------- Phone notifications ----------
\set fcm 'https://fcm.googleapis.com/fcm/send/abc123'
\set keyp 'BKxV2mI6aGq8B9pYp3m3V8bQm1yJ0x9Wq2n7c5f1k8r4t6u0w3z2y1x0v9u8t7s6r5q4p3o2n1m0l9k8j7i6h5g4'
set role authenticated;
select t.login(:'tech1');
select public.save_push_subscription(:'fcm', :'keyp', 'authsecret123456', 'Android');
select t.expect_error($$select public.save_push_subscription('https://evil.example/hook', 'BKxV2mI6aGq8B9pYp3m3V8bQm1yJ0x9Wq2n7c5f1k8r4t6u0w3z2y1x0v9u8t', 'authsecret123456')$$, 'only real push services accepted');
select t.expect_error('select count(*) from public.push_subscriptions', 'phones list not readable by users');
select t.login(:'office');
select public.save_push_subscription(:'fcm', :'keyp', 'authsecret123456', 'Android');
select public.remove_push_subscription('https://fcm.googleapis.com/fcm/send/other');
reset role;
select t.check((select user_id from public.push_subscriptions where endpoint = :'fcm') = :'office'::uuid, 'a phone belongs to whoever signed in on it last');
select t.check((select count(*) from public.push_subscriptions) = 1, 'one row per phone');
set role authenticated;
select t.login(:'tech1');
select public.remove_push_subscription(:'fcm');
reset role;
select t.check((select count(*) from public.push_subscriptions) = 1, 'cannot remove someone else''s phone');
set role authenticated;
select t.login(:'office');
select public.remove_push_subscription(:'fcm');
reset role;
select t.check((select count(*) from public.push_subscriptions) = 0, 'owner removes own phone');
set role authenticated;
select t.login(:'tech1');
select t.expect_error('select public._job_event_push()', 'notification trigger not callable');
reset role;

select 'All backend tests passed.';
