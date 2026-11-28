-- Run once on the live project: Supabase → SQL Editor → New query → paste all → Run.
-- The person signing a report is now "contact person" with an OPTIONAL designation.
alter table public.job_reports alter column bm_designation drop not null;
alter table public.job_reports alter column bm_designation drop default;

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


revoke execute on function public.submit_report(uuid, jsonb, text, uuid) from public, anon;
grant execute on function public.submit_report(uuid, jsonb, text, uuid) to authenticated;
