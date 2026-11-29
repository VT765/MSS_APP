-- =============================================================
-- Maruti Service – triggers, PM scheduling, job workflow, views
-- Every status change goes through a function here, so the rules
-- (who may do what, in which order) live in one place.
-- =============================================================

create function public.try_uuid(p text)
returns uuid
language plpgsql immutable set search_path = ''
as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;

-- Can the current user see this job? staff: every job of their company · technician: assigned to them
create function public.can_see_job(p_job_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.jobs j
    where j.id = p_job_id
      and j.company_id = public.my_company_id()
      and (public.is_staff() or j.technician_id = auth.uid())
  )
$$;

create function public.distance_m(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns int
language sql immutable set search_path = ''
as $$
  select case when lat1 is null or lng1 is null or lat2 is null or lng2 is null then null else
    round(6371000 * 2 * asin(sqrt(
      power(sin(radians(lat2 - lat1) / 2), 2) +
      cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
    )))::int end
$$;

create function public.today_ist()
returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- ================= Triggers =================

create function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['companies','profiles','banks','regional_offices','sites','equipment',
                           'amc_contracts','jobs','report_options'] loop
    execute format('create trigger touch_updated_at before update on public.%I
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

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

-- There must always be at least one active admin per company.
create function public.keep_one_admin()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.role = 'admin' and old.is_active
     and (tg_op = 'DELETE' or new.role <> 'admin' or not new.is_active)
     and not exists (select 1 from public.profiles p
                     where p.company_id = old.company_id and p.role = 'admin'
                       and p.is_active and p.id <> old.id) then
    raise exception 'This is the only admin. Make someone else admin first.';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger keep_one_admin
  before update or delete on public.profiles
  for each row execute function public.keep_one_admin();

-- Job number: MSS-<BANK>-<YY>-00001 for complaints, PM-<BANK>-<YY>-00001 for PM visits
create function public.set_job_number()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_bank   text;
  v_yy     int := extract(year from (now() at time zone 'Asia/Kolkata'))::int % 100;
  v_series text := case new.job_type when 'pm' then 'PM' else 'MSS' end;
  v_no     int;
begin
  if new.job_number is not null then
    return new;
  end if;
  select b.code into v_bank
  from public.sites s join public.banks b on b.id = s.bank_id
  where s.id = new.site_id;

  insert into public.job_counters as c (company_id, series, bank_code, yy, last_no)
  values (new.company_id, v_series, v_bank, v_yy, 1)
  on conflict (company_id, series, bank_code, yy) do update set last_no = c.last_no + 1
  returning last_no into v_no;

  new.job_number := format('%s-%s-%s-%s', v_series, v_bank, lpad(v_yy::text, 2, '0'), lpad(v_no::text, 5, '0'));
  return new;
end;
$$;

create trigger set_job_number
  before insert on public.jobs
  for each row execute function public.set_job_number();

create function public.log_job_created()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.job_events (company_id, job_id, event, to_status, note, actor_id)
  values (new.company_id, new.id, 'created', new.status,
          case new.job_type when 'pm' then 'PM visit scheduled from AMC' else 'Complaint registered' end,
          auth.uid());
  return new;
end;
$$;

create trigger log_job_created
  after insert on public.jobs
  for each row execute function public.log_job_created();

-- A signed report can never be changed or deleted. Only the PDF link may be
-- filled in once (it uploads after the signature when the phone is offline).
create function public.lock_report()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Signed reports cannot be deleted';
  end if;
  if old.pdf_path is null
     and (to_jsonb(new) - 'pdf_path' - 'pdf_sha256') = (to_jsonb(old) - 'pdf_path' - 'pdf_sha256') then
    return new;
  end if;
  raise exception 'Signed reports cannot be edited. Reopen the job to create a corrected version.';
end;
$$;

create trigger lock_report
  before update or delete on public.job_reports
  for each row execute function public.lock_report();

-- Activity log for settings and master data
create function public.log_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changes jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, v_new->k) into v_changes
    from jsonb_object_keys(v_new) k
    where k <> 'updated_at' and v_new->k is distinct from v_old->k;
    if v_changes is null then
      return new;
    end if;
  else
    v_changes := v_row;
  end if;
  insert into public.activity_log (company_id, actor_id, entity, entity_id, action, changes)
  values (coalesce(public.try_uuid(v_row->>'company_id'), public.try_uuid(v_row->>'id')),
          auth.uid(), tg_table_name, public.try_uuid(v_row->>'id'), lower(tg_op), v_changes);
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['companies','profiles','banks','regional_offices','sites','equipment',
                           'amc_contracts','report_options'] loop
    execute format('create trigger log_activity after insert or update or delete on public.%I
                    for each row execute function public.log_activity()', t);
  end loop;
end $$;

-- ================= PM scheduling =================

-- Spread p_count visits evenly between p_from and p_to (each at the middle of its slot)
create function public._create_pm_visits(p_contract_id uuid, p_from date, p_to date, p_count int)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  c public.amc_contracts;
  v_days int := p_to - p_from + 1;
  i int;
begin
  if p_count <= 0 or v_days <= 0 then
    return 0;
  end if;
  select * into c from public.amc_contracts where id = p_contract_id;
  for i in 1 .. p_count loop
    insert into public.jobs (company_id, job_type, site_id, amc_contract_id, due_date, problem, created_by)
    values (c.company_id, 'pm', c.site_id, c.id,
            p_from + floor(v_days * (i - 0.5) / p_count)::int,
            format('Preventive maintenance visit %s of %s', i, p_count), auth.uid());
  end loop;
  return p_count;
end;
$$;

create function public.amc_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not new.is_cancelled then
    perform public._create_pm_visits(new.id, new.start_date, new.end_date, new.pm_visits);
  end if;
  return new;
end;
$$;

create trigger amc_after_insert
  after insert on public.amc_contracts
  for each row execute function public.amc_after_insert();

-- After an AMC's dates or visit count change: remove PM visits not yet planned
-- and spread the remaining number over the rest of the contract.
create function public.regenerate_pm_visits(p_contract_id uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  c public.amc_contracts;
  v_kept int;
begin
  if not public.is_admin() then
    raise exception 'Only admin can regenerate PM visits';
  end if;
  select * into c from public.amc_contracts where id = p_contract_id and company_id = public.my_company_id();
  if not found then
    raise exception 'AMC contract not found';
  end if;

  delete from public.jobs
  where amc_contract_id = c.id and job_type = 'pm' and status = 'new' and technician_id is null;

  select count(*) into v_kept from public.jobs
  where amc_contract_id = c.id and job_type = 'pm' and status <> 'cancelled';

  if c.is_cancelled then
    return 0;
  end if;
  return public._create_pm_visits(c.id, greatest(c.start_date, public.today_ist()), c.end_date, c.pm_visits - v_kept);
end;
$$;

create function public.renew_amc(p_contract_id uuid, p_start date, p_end date, p_pm_visits int,
                                 p_contract_ref text default null, p_value numeric default null)
returns public.amc_contracts
language plpgsql security definer set search_path = ''
as $$
declare
  c public.amc_contracts;
  n public.amc_contracts;
begin
  if not public.is_admin() then
    raise exception 'Only admin can renew AMC contracts';
  end if;
  select * into c from public.amc_contracts where id = p_contract_id and company_id = public.my_company_id();
  if not found then
    raise exception 'AMC contract not found';
  end if;
  insert into public.amc_contracts (company_id, site_id, contract_ref, start_date, end_date, pm_visits,
                                    equipment_types, contract_value, renewed_from, notes)
  values (c.company_id, c.site_id, coalesce(p_contract_ref, c.contract_ref), p_start, p_end, p_pm_visits,
          c.equipment_types, coalesce(p_value, c.contract_value), c.id, c.notes)
  returning * into n;
  return n;
end;
$$;

-- ================= Job workflow =================

create function public._job(p_job_id uuid)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare j public.jobs;
begin
  select * into j from public.jobs
  where id = p_job_id and company_id = public.my_company_id()
  for update;
  if not found then
    raise exception 'Job not found';
  end if;
  return j;
end;
$$;

-- Device time from an offline action: never in the future, never older than 30 days
create function public._when(p_at timestamptz)
returns timestamptz
language sql stable set search_path = ''
as $$ select greatest(least(coalesce(p_at, now()), now()), now() - interval '30 days') $$;

create function public._event(j public.jobs, p_event text, p_to public.job_status, p_note text,
                              p_at timestamptz, p_lat float8 default null, p_lng float8 default null,
                              p_client_ref uuid default null)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.job_events (company_id, job_id, event, from_status, to_status, note, lat, lng,
                                 actor_id, happened_at, client_ref)
  values (j.company_id, j.id, p_event, j.status, p_to, p_note, p_lat, p_lng,
          auth.uid(), public._when(p_at), p_client_ref)
$$;

create function public._already_done(p_client_ref uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select p_client_ref is not null and exists (select 1 from public.job_events where client_ref = p_client_ref) $$;

create function public._check_tech(j public.jobs)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (public.is_staff() or j.technician_id = auth.uid()) then
    raise exception 'This job is not assigned to you';
  end if;
end;
$$;

-- Office raises a complaint on behalf of the bank (call / WhatsApp)
create function public.create_complaint(
  p_site_id uuid, p_equipment public.equipment_type, p_problem text,
  p_source public.job_source default 'call', p_caller_name text default null, p_caller_phone text default null,
  p_priority public.job_priority default 'normal',
  p_technician_id uuid default null, p_scheduled_date date default null)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare j public.jobs;
begin
  if not public.is_staff() then
    raise exception 'Only office staff can register complaints';
  end if;
  if not exists (select 1 from public.sites where id = p_site_id and company_id = public.my_company_id() and is_active) then
    raise exception 'Branch not found';
  end if;
  if coalesce(trim(p_problem), '') = '' then
    raise exception 'Please describe the problem';
  end if;
  insert into public.jobs (company_id, job_type, site_id, amc_contract_id, equipment_type, problem, source,
                           caller_name, caller_phone, priority, created_by)
  values (public.my_company_id(), 'complaint', p_site_id,
          (select id from public.amc_contracts a where a.site_id = p_site_id and not a.is_cancelled
             and public.today_ist() between a.start_date and a.end_date order by a.end_date desc limit 1),
          p_equipment, trim(p_problem), p_source, nullif(trim(p_caller_name), ''), nullif(trim(p_caller_phone), ''),
          p_priority, auth.uid())
  returning * into j;

  if p_technician_id is not null then
    j := public.assign_job(j.id, p_technician_id, coalesce(p_scheduled_date, public.today_ist()));
  end if;
  return j;
end;
$$;

create function public.assign_job(p_job_id uuid, p_technician_id uuid, p_scheduled_date date default null)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare j public.jobs;
begin
  if not public.is_staff() then
    raise exception 'Only office staff can assign jobs';
  end if;
  j := public._job(p_job_id);
  if j.status not in ('new', 'assigned', 'on_hold') then
    raise exception 'This job cannot be assigned now (status: %)', j.status;
  end if;
  if not exists (select 1 from public.profiles where id = p_technician_id and company_id = j.company_id
                 and role = 'technician' and is_active) then
    raise exception 'Technician not found or inactive';
  end if;

  perform public._event(j, 'assigned', 'assigned',
    (select 'Assigned to ' || full_name from public.profiles where id = p_technician_id)
      || coalesce(' for ' || to_char(coalesce(p_scheduled_date, j.scheduled_date), 'DD Mon YYYY'), ''),
    now());
  update public.jobs set status = 'assigned', technician_id = p_technician_id, assigned_at = now(),
         scheduled_date = coalesce(p_scheduled_date, scheduled_date, public.today_ist()),
         hold_reason = null, hold_note = null
  where id = j.id returning * into j;
  return j;
end;
$$;

-- PM planner: assign many visits to one technician for one day
create function public.plan_jobs(p_job_ids uuid[], p_technician_id uuid, p_date date)
returns int
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; n int := 0;
begin
  foreach v_id in array p_job_ids loop
    perform public.assign_job(v_id, p_technician_id, p_date);
    n := n + 1;
  end loop;
  return n;
end;
$$;

create function public.mark_reached(p_job_id uuid, p_lat float8 default null, p_lng float8 default null,
                                    p_at timestamptz default null, p_client_ref uuid default null)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare j public.jobs; v_dist int;
begin
  j := public._job(p_job_id);
  if public._already_done(p_client_ref) then return j; end if;
  perform public._check_tech(j);
  if j.status not in ('assigned', 'on_hold') then
    raise exception 'Cannot mark reached now (status: %)', j.status;
  end if;
  select public.distance_m(p_lat, p_lng, s.lat, s.lng) into v_dist from public.sites s where s.id = j.site_id;
  -- branch has no saved location yet: learn it from the technician's first arrival
  if v_dist is null and p_lat is not null and p_lng is not null then
    update public.sites set lat = p_lat, lng = p_lng where id = j.site_id and lat is null;
  end if;
  perform public._event(j, 'reached', 'reached',
    case when v_dist is not null then format('%s m from branch location', v_dist) end,
    p_at, p_lat, p_lng, p_client_ref);
  update public.jobs set status = 'reached', reached_at = coalesce(reached_at, public._when(p_at)),
         reached_lat = coalesce(reached_lat, p_lat), reached_lng = coalesce(reached_lng, p_lng),
         reached_distance_m = coalesce(reached_distance_m, v_dist), hold_reason = null, hold_note = null
  where id = j.id returning * into j;
  return j;
end;
$$;

create function public.put_on_hold(p_job_id uuid, p_reason text, p_note text default null,
                                   p_at timestamptz default null, p_client_ref uuid default null)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare j public.jobs;
begin
  j := public._job(p_job_id);
  if public._already_done(p_client_ref) then return j; end if;
  perform public._check_tech(j);
  if j.status not in ('assigned', 'reached') then
    raise exception 'Cannot put on hold now (status: %)', j.status;
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Please choose a reason';
  end if;
  perform public._event(j, 'on_hold', 'on_hold', trim(p_reason) || coalesce(' – ' || nullif(trim(p_note), ''), ''),
                        p_at, null, null, p_client_ref);
  update public.jobs set status = 'on_hold', hold_reason = trim(p_reason), hold_note = nullif(trim(p_note), '')
  where id = j.id returning * into j;
  return j;
end;
$$;

create function public.mark_resolved(p_job_id uuid, p_note text default null,
                                     p_at timestamptz default null, p_client_ref uuid default null)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare j public.jobs;
begin
  j := public._job(p_job_id);
  if public._already_done(p_client_ref) then return j; end if;
  perform public._check_tech(j);
  if j.status <> 'reached' then
    raise exception 'Mark the job as reached first (status: %)', j.status;
  end if;
  perform public._event(j, 'resolved', 'resolved', nullif(trim(p_note), ''), p_at, null, null, p_client_ref);
  update public.jobs set status = 'resolved', resolved_at = public._when(p_at)
  where id = j.id returning * into j;
  return j;
end;
$$;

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
    raise exception 'Name of the person signing is required';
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
    trim(p_report->>'bm_name'), nullif(trim(p_report->>'bm_designation'), ''),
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
    format('Report signed by %s', r.bm_name) || coalesce(' (' || r.bm_designation || ')', '')
      || case when r.version > 1 then format(' – corrected version %s', r.version) else '' end,
    v_at, v_lat, v_lng);
  update public.jobs set status = 'completed', completed_at = v_at where id = j.id;
  return r;
end;
$$;

-- PDF uploads after the signature (maybe later, when the phone is back online)
create function public.set_report_pdf(p_report_id uuid, p_pdf_path text, p_sha256 text)
returns public.job_reports
language plpgsql security definer set search_path = ''
as $$
declare r public.job_reports;
begin
  select * into r from public.job_reports where id = p_report_id and company_id = public.my_company_id();
  if not found or not public.can_see_job(r.job_id) then
    raise exception 'Report not found';
  end if;
  if r.pdf_path is not null then
    if r.pdf_path = p_pdf_path and r.pdf_sha256 = p_sha256 then return r; end if;
    raise exception 'Report PDF is already saved';
  end if;
  if p_pdf_path not like r.company_id || '/' || r.job_id || '/%' then
    raise exception 'Wrong file location';
  end if;
  update public.job_reports set pdf_path = p_pdf_path, pdf_sha256 = lower(p_sha256)
  where id = r.id returning * into r;
  insert into public.attachments (company_id, job_id, kind, storage_path, taken_at)
  values (r.company_id, r.job_id, 'report_pdf', p_pdf_path, r.signed_at)
  on conflict (storage_path) do nothing;
  return r;
end;
$$;

create function public.add_attachment(p_job_id uuid, p_path text, p_kind public.attachment_kind default 'photo',
                                      p_caption text default null, p_taken_at timestamptz default null,
                                      p_lat float8 default null, p_lng float8 default null)
returns public.attachments
language plpgsql security definer set search_path = ''
as $$
declare a public.attachments; v_company uuid := public.my_company_id();
begin
  if not public.can_see_job(p_job_id) then
    raise exception 'Job not found';
  end if;
  if p_path not like v_company || '/' || p_job_id || '/%' then
    raise exception 'Wrong file location';
  end if;
  insert into public.attachments (company_id, job_id, kind, storage_path, caption, taken_at, lat, lng)
  values (v_company, p_job_id, p_kind, p_path, p_caption, public._when(p_taken_at), p_lat, p_lng)
  on conflict (storage_path) do nothing
  returning * into a;
  if a.id is null then
    select * into a from public.attachments where storage_path = p_path;
  end if;
  return a;
end;
$$;

create function public.cancel_job(p_job_id uuid, p_reason text)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare j public.jobs;
begin
  if not public.is_staff() then
    raise exception 'Only office staff can cancel jobs';
  end if;
  j := public._job(p_job_id);
  if j.status in ('completed', 'cancelled') then
    raise exception 'This job is already %', j.status;
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Please give a reason';
  end if;
  perform public._event(j, 'cancelled', 'cancelled', trim(p_reason), now());
  update public.jobs set status = 'cancelled', cancel_reason = trim(p_reason) where id = j.id returning * into j;
  return j;
end;
$$;

-- Reopen a completed / cancelled job (e.g. fault came back, or the report needs a correction)
create function public.reopen_job(p_job_id uuid, p_reason text)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare j public.jobs; v_to public.job_status;
begin
  if not public.is_staff() then
    raise exception 'Only office staff can reopen jobs';
  end if;
  j := public._job(p_job_id);
  if j.status not in ('completed', 'cancelled', 'resolved') then
    raise exception 'Only finished or cancelled jobs can be reopened';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Please give a reason';
  end if;
  v_to := case when j.technician_id is not null then 'assigned' else 'new' end;
  perform public._event(j, 'reopened', v_to, trim(p_reason), now());
  update public.jobs set status = v_to, cancel_reason = null, resolved_at = null, completed_at = null,
         reached_at = null, reached_lat = null, reached_lng = null, reached_distance_m = null
  where id = j.id returning * into j;
  return j;
end;
$$;

-- Office home screen numbers
create function public.dashboard_counts()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with j as (select * from public.jobs where company_id = public.my_company_id())
  select case when public.is_staff() then jsonb_build_object(
    'new_complaints',  (select count(*) from j where job_type = 'complaint' and status = 'new'),
    'open_jobs',       (select count(*) from j where status in ('new', 'assigned', 'reached', 'on_hold', 'resolved')),
    'on_hold',         (select count(*) from j where status = 'on_hold'),
    'today_planned',   (select count(*) from j where scheduled_date = public.today_ist() and status in ('assigned', 'reached', 'resolved')),
    'completed_today', (select count(*) from j where status = 'completed' and (completed_at at time zone 'Asia/Kolkata')::date = public.today_ist()),
    'pm_overdue',      (select count(*) from j where job_type = 'pm' and status in ('new', 'assigned', 'on_hold') and due_date < public.today_ist()),
    'pm_due_month',    (select count(*) from j where job_type = 'pm' and status in ('new', 'assigned', 'on_hold')
                          and date_trunc('month', due_date) = date_trunc('month', public.today_ist())),
    'amc_expiring_30d', (select count(*) from public.amc_contracts a where a.company_id = public.my_company_id()
                          and not a.is_cancelled and a.end_date between public.today_ist() and public.today_ist() + 30)
  ) end
$$;

-- ================= Views (respect the caller's security rules) =================

create view public.job_list with (security_invoker = true) as
select
  j.*,
  s.name            as site_name,
  s.branch_code,
  s.site_type,
  s.area,
  s.city,
  s.address         as site_address,
  s.lat             as site_lat,
  s.lng             as site_lng,
  s.bm_name,
  s.bm_phone,
  s.contact_phone   as site_phone,
  b.id              as bank_id,
  b.code            as bank_code,
  b.name            as bank_name,
  ro.id             as regional_office_id,
  ro.name           as regional_office_name,
  t.full_name       as technician_name,
  t.phone           as technician_phone,
  r.id              as report_id,
  r.version         as report_version,
  r.pdf_path        as report_pdf_path
from public.jobs j
join public.sites s on s.id = j.site_id
join public.banks b on b.id = s.bank_id
left join public.regional_offices ro on ro.id = s.regional_office_id
left join public.profiles t on t.id = j.technician_id
left join lateral (
  select id, version, pdf_path from public.job_reports x
  where x.job_id = j.id order by x.version desc limit 1
) r on true;

create view public.amc_overview with (security_invoker = true) as
select
  a.*,
  s.name        as site_name,
  s.branch_code,
  s.area,
  b.code        as bank_code,
  (a.end_date - public.today_ist()) as days_left,
  case
    when a.is_cancelled then 'cancelled'
    when public.today_ist() < a.start_date then 'upcoming'
    when public.today_ist() > a.end_date then 'expired'
    when a.end_date - public.today_ist() <= 30 then 'expiring'
    else 'active'
  end as amc_status,
  (select count(*) from public.jobs p where p.amc_contract_id = a.id and p.job_type = 'pm' and p.status <> 'cancelled')::int as pm_total,
  (select count(*) from public.jobs p where p.amc_contract_id = a.id and p.job_type = 'pm' and p.status = 'completed')::int as pm_done,
  exists (select 1 from public.amc_contracts n where n.renewed_from = a.id) as is_renewed
from public.amc_contracts a
join public.sites s on s.id = a.site_id
join public.banks b on b.id = s.bank_id;
