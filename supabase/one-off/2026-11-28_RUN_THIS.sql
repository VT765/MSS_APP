-- ONE file to run on the live project: Supabase → SQL Editor → New query → paste ALL → Run.
-- Safe to run more than once.

-- 1) Reports can hold several machines (PM visits check AC + UPS + batteries in one report)
-- 2) Signed-in users can no longer call internal helper functions directly
-- (Both are already in supabase/migrations for fresh setups.)

alter table public.job_reports add column if not exists items jsonb not null default '[]'::jsonb;
alter table public.job_reports drop constraint if exists job_reports_items_check;
alter table public.job_reports add constraint job_reports_items_check check (jsonb_typeof(items) = 'array');

-- Signed service report → job completed.
-- p_report: {
--   items: [{ equipment_type, make, model, capacity, serial_no, quantity, faults[], work_done[], condition }],
--   parts_replaced: [{ name, qty }], result, remarks,
--   bm_name, bm_designation, signed_at, signed_lat, signed_lng
-- }
-- (Older single-machine form – equipment_type, equipment_make, faults[], work_done[], condition_after
--  at the top level – is still accepted and turned into one item.)
create or replace function public.submit_report(p_job_id uuid, p_report jsonb, p_signature_path text, p_client_ref uuid)
returns public.job_reports
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jobs;
  r public.job_reports;
  v_prev public.job_reports;
  v_at timestamptz := public._when((p_report->>'signed_at')::timestamptz);
  v_lat float8 := (p_report->>'signed_lat')::float8;
  v_lng float8 := (p_report->>'signed_lng')::float8;
  v_items jsonb;
  v_first jsonb;
begin
  select * into r from public.job_reports where client_ref = p_client_ref;
  if found then return r; end if;           -- offline retry

  j := public._job(p_job_id);
  perform public._check_tech(j);
  if j.status not in ('reached', 'resolved') then
    raise exception 'Mark the job as reached before making the report (status: %)', j.status;
  end if;
  if coalesce(trim(p_report->>'bm_name'), '') = '' then
    raise exception 'Branch Manager name is required';
  end if;
  if p_signature_path is null or p_signature_path not like j.company_id || '/' || j.id || '/%' then
    raise exception 'Signature file is missing';
  end if;

  v_items := case when jsonb_typeof(p_report->'items') = 'array' and jsonb_array_length(p_report->'items') > 0
    then p_report->'items'
    else jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'equipment_type', coalesce(nullif(p_report->>'equipment_type', ''), j.equipment_type::text),
      'make', p_report->>'equipment_make', 'model', p_report->>'equipment_model',
      'capacity', p_report->>'equipment_capacity', 'serial_no', p_report->>'serial_no',
      'faults', coalesce(p_report->'faults', '[]'::jsonb), 'work_done', coalesce(p_report->'work_done', '[]'::jsonb),
      'condition', p_report->>'condition_after')))
  end;
  v_first := v_items->0;

  select * into v_prev from public.job_reports where job_id = j.id order by version desc limit 1;

  insert into public.job_reports (
    company_id, job_id, version, supersedes, equipment_type, equipment_make, equipment_model,
    equipment_capacity, serial_no, faults, work_done, items, parts_replaced, condition_after, result, remarks,
    technician_id, bm_name, bm_designation, signature_path, signed_at, signed_lat, signed_lng,
    signed_distance_m, client_ref)
  select j.company_id, j.id, coalesce(v_prev.version, 0) + 1, v_prev.id,
    coalesce(nullif(v_first->>'equipment_type', '')::public.equipment_type, j.equipment_type),
    nullif(trim(v_first->>'make'), ''), nullif(trim(v_first->>'model'), ''),
    nullif(trim(v_first->>'capacity'), ''), nullif(trim(v_first->>'serial_no'), ''),
    coalesce(array(select distinct f from jsonb_array_elements(v_items) i,
                   jsonb_array_elements_text(coalesce(i->'faults', '[]'::jsonb)) f), '{}'),
    coalesce(array(select distinct w from jsonb_array_elements(v_items) i,
                   jsonb_array_elements_text(coalesce(i->'work_done', '[]'::jsonb)) w), '{}'),
    v_items,
    coalesce(p_report->'parts_replaced', '[]'::jsonb),
    nullif(trim(coalesce(p_report->>'condition_after', v_first->>'condition')), ''),
    (p_report->>'result')::public.report_result,
    nullif(trim(p_report->>'remarks'), ''),
    coalesce(j.technician_id, auth.uid()),
    trim(p_report->>'bm_name'), coalesce(nullif(trim(p_report->>'bm_designation'), ''), 'Branch Manager'),
    p_signature_path, v_at, v_lat, v_lng,
    public.distance_m(v_lat, v_lng, s.lat, s.lng), p_client_ref
  from public.sites s where s.id = j.site_id
  returning * into r;

  insert into public.attachments (company_id, job_id, kind, storage_path, taken_at, lat, lng)
  values (j.company_id, j.id, 'signature', p_signature_path, v_at, v_lat, v_lng)
  on conflict (storage_path) do nothing;

  if j.status = 'reached' then
    perform public._event(j, 'resolved', 'resolved', null, v_at);
    update public.jobs set status = 'resolved', resolved_at = v_at where id = j.id returning * into j;
  end if;
  perform public._event(j, 'completed', 'completed',
    format('Report signed by %s (%s)', r.bm_name, r.bm_designation)
      || case when r.version > 1 then format(' – corrected version %s', r.version) else '' end,
    v_at, v_lat, v_lng);
  update public.jobs set status = 'completed', completed_at = v_at where id = j.id;
  return r;
end;
$$;


revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant execute on function
  public.my_company_id(), public.my_role(), public.is_admin(), public.is_staff(),
  public.can_see_job(uuid), public.try_uuid(text), public.distance_m(float8, float8, float8, float8),
  public.today_ist(),
  public.create_complaint(uuid, public.equipment_type, text, public.job_source, text, text, public.job_priority, uuid, date),
  public.assign_job(uuid, uuid, date),
  public.plan_jobs(uuid[], uuid, date),
  public.mark_reached(uuid, float8, float8, timestamptz, uuid),
  public.put_on_hold(uuid, text, text, timestamptz, uuid),
  public.mark_resolved(uuid, text, timestamptz, uuid),
  public.submit_report(uuid, jsonb, text, uuid),
  public.set_report_pdf(uuid, text, text),
  public.add_attachment(uuid, text, public.attachment_kind, text, timestamptz, float8, float8),
  public.cancel_job(uuid, text),
  public.reopen_job(uuid, text),
  public.regenerate_pm_visits(uuid),
  public.renew_amc(uuid, date, date, int, text, numeric),
  public.dashboard_counts()
to authenticated;


drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

-- New login in Supabase Auth → profile. Company, role and username come ONLY
-- from app metadata, which only the server (service role) can set. Someone who
-- signs up on their own gets no profile and sees nothing.
-- Supabase's admin "create user" saves app metadata in a second step (an UPDATE
-- right after the INSERT), so this runs on both and creates the profile once.
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  a jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
begin
  if a->>'role' is null or a->>'company_id' is null then
    return new;
  end if;
  insert into public.profiles (id, company_id, username, full_name, phone, role, area)
  values (
    new.id,
    (a->>'company_id')::uuid,
    lower(coalesce(nullif(a->>'username', ''), split_part(new.email, '@', 1))),
    coalesce(nullif(a->>'full_name', ''), split_part(new.email, '@', 1)),
    nullif(a->>'phone', ''),
    (a->>'role')::public.user_role,
    nullif(a->>'area', '')
  )
  on conflict (id) do nothing;   -- later metadata changes (e.g. role) are made on the profile directly
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert or update of raw_app_meta_data on auth.users
  for each row execute function public.handle_new_user();

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Repair logins already created without a profile
insert into public.profiles (id, company_id, username, full_name, phone, role, area)
select u.id,
       (u.raw_app_meta_data->>'company_id')::uuid,
       lower(coalesce(nullif(u.raw_app_meta_data->>'username', ''), split_part(u.email, '@', 1))),
       coalesce(nullif(u.raw_app_meta_data->>'full_name', ''), split_part(u.email, '@', 1)),
       nullif(u.raw_app_meta_data->>'phone', ''),
       (u.raw_app_meta_data->>'role')::public.user_role,
       nullif(u.raw_app_meta_data->>'area', '')
from auth.users u
where u.raw_app_meta_data ? 'role' and u.raw_app_meta_data ? 'company_id'
  and not exists (select 1 from public.profiles p where p.id = u.id);

-- Check: every login with its role
select p.username as login_id, p.full_name, p.role from public.profiles p order by p.role, p.username;
