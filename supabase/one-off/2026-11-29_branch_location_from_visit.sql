-- Run once on the live project: Supabase → SQL Editor → New query → paste all → Run.
-- A branch with no saved location gets it automatically from the technician's
-- GPS the first time they tap "Reached" there.

create or replace function public.mark_reached(p_job_id uuid, p_lat float8 default null, p_lng float8 default null,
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

revoke execute on function public.mark_reached(uuid, float8, float8, timestamptz, uuid) from public, anon;
grant execute on function public.mark_reached(uuid, float8, float8, timestamptz, uuid) to authenticated;
