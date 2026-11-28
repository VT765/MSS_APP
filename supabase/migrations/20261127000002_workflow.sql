-- =============================================================
-- Maruti Service – helper functions, triggers and job workflow
-- All status changes go through these functions so the rules
-- (who can do what, in which order) live in one place.
-- =============================================================

-- ---------- Who is calling? (used by security rules too) ----------
create or replace function public.my_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.my_site_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select site_id from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

-- Can the current user see this job?
--   admin: every job · client: jobs at their site · technician: jobs assigned to them
create or replace function public.can_see_job(p_job_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.jobs j
    where j.id = p_job_id
      and case public.my_role()
            when 'admin'      then true
            when 'client'     then j.site_id = public.my_site_id()
            when 'technician' then j.technician_id = auth.uid()
            else false
          end
  )
$$;

-- Distance in metres between two GPS points
create or replace function public.distance_m(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns int
language sql immutable set search_path = ''
as $$
  select round(6371000 * 2 * asin(sqrt(
           power(sin(radians(lat2 - lat1) / 2), 2) +
           cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
         )))::int
$$;

-- ---------- Triggers ----------

-- New login in Supabase Auth → profile row.
-- Role, site and area are read ONLY from app metadata, which only the server
-- (service role, i.e. the admin-create-user function) can set. A user who signs
-- up on their own gets no profile and therefore sees nothing.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  a jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
begin
  if a->>'role' is null then
    return new;
  end if;

  insert into public.profiles (id, full_name, phone, email, role, site_id, area)
  values (
    new.id,
    coalesce(nullif(a->>'full_name', ''), split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(a->>'phone', new.phone),
    new.email,
    (a->>'role')::public.user_role,
    nullif(a->>'site_id', '')::uuid,
    a->>'area'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Job number, counted per bank per year:
--   complaints  MSS-<BANK>-<YY>-<00001>
--   PM visits   PM-<BANK>-<YY>-<00001>
create or replace function public.set_job_number()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_series text := case new.job_type when 'complaint' then 'MSS' else 'PM' end;
  v_code   text;
  v_yy     int := extract(year from now())::int % 100;
  v_no     int;
begin
  if new.job_number is not null then
    return new;
  end if;

  select b.code into v_code
  from public.sites s join public.banks b on b.id = s.bank_id
  where s.id = new.site_id;

  insert into public.job_counters (series, bank_code, yy, last_no)
  values (v_series, v_code, v_yy, 1)
  on conflict (series, bank_code, yy) do update set last_no = public.job_counters.last_no + 1
  returning last_no into v_no;

  new.job_number := format('%s-%s-%s-%s', v_series, v_code, lpad(v_yy::text, 2, '0'), lpad(v_no::text, 5, '0'));
  return new;
end;
$$;

create trigger jobs_set_number
  before insert on public.jobs
  for each row execute function public.set_job_number();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger jobs_touch
  before update on public.jobs
  for each row execute function public.touch_updated_at();

-- First timeline entry when a job is created
create or replace function public.log_job_created()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.job_events (job_id, status, actor_id, note)
  values (new.id, new.status, new.raised_by,
          case new.job_type when 'complaint' then 'Complaint raised' else 'PM visit scheduled' end);
  return new;
end;
$$;

create trigger jobs_log_created
  after insert on public.jobs
  for each row execute function public.log_job_created();

-- ---------- PM visit scheduling ----------

-- Spread N visits per year evenly across the contract period (midpoint of each slot).
-- Skips contracts that already have visits. Returns how many visits were created.
create or replace function public._generate_pm_visits(p_contract_id uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  c        public.amc_contracts;
  v_days   int;
  v_total  int;
  i        int;
begin
  select * into c from public.amc_contracts where id = p_contract_id;
  if not found then
    raise exception 'AMC contract not found';
  end if;

  if exists (select 1 from public.jobs where amc_contract_id = c.id and job_type = 'pm_visit') then
    return 0;
  end if;

  v_days  := c.end_date - c.start_date;
  v_total := greatest(round(c.pm_visits_per_year * v_days / 365.0)::int, 0);

  for i in 1..v_total loop
    insert into public.jobs (job_type, site_id, amc_contract_id, scheduled_date)
    values ('pm_visit', c.site_id, c.id,
            c.start_date + (v_days * (2 * i - 1) / (2 * v_total)));
  end loop;

  return v_total;
end;
$$;

create or replace function public.generate_pm_visits(p_contract_id uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admin can schedule PM visits' using errcode = '42501';
  end if;
  return public._generate_pm_visits(p_contract_id);
end;
$$;

create or replace function public.amc_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public._generate_pm_visits(new.id);
  return new;
end;
$$;

create trigger amc_generate_visits
  after insert on public.amc_contracts
  for each row execute function public.amc_after_insert();

-- ---------- Job workflow (called from the app) ----------

-- Client (or admin on their behalf) raises a complaint
create or replace function public.raise_complaint(
  p_equipment     public.equipment_type,
  p_problem       text,
  p_contact_phone text default null,
  p_site_id       uuid default null       -- admin only; clients always use their own site
)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare
  v_role public.user_role := public.my_role();
  v_site uuid;
  v_job  public.jobs;
begin
  if v_role = 'client' then
    v_site := public.my_site_id();
  elsif v_role = 'admin' then
    v_site := p_site_id;
  else
    raise exception 'Only bank users or admin can raise a complaint' using errcode = '42501';
  end if;

  if v_site is null or not exists (select 1 from public.sites where id = v_site and is_active) then
    raise exception 'Site not found or inactive';
  end if;
  if coalesce(trim(p_problem), '') = '' then
    raise exception 'Please describe the problem';
  end if;

  insert into public.jobs (job_type, site_id, amc_contract_id, equipment_type, problem, contact_phone, raised_by)
  values ('complaint', v_site,
          (select id from public.amc_contracts
            where site_id = v_site and current_date between start_date and end_date
            order by end_date desc limit 1),
          p_equipment, trim(p_problem), p_contact_phone, auth.uid())
  returning * into v_job;

  return v_job;
end;
$$;

-- Admin assigns (or re-assigns) a technician
create or replace function public.assign_job(p_job_id uuid, p_technician_id uuid)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare
  v_job  public.jobs;
  v_name text;
begin
  if not public.is_admin() then
    raise exception 'Only admin can assign jobs' using errcode = '42501';
  end if;

  select full_name into v_name from public.profiles
  where id = p_technician_id and role = 'technician' and is_active;
  if v_name is null then
    raise exception 'Technician not found or inactive';
  end if;

  update public.jobs
     set technician_id = p_technician_id,
         status        = 'assigned',
         assigned_at   = now(),
         started_at    = null
   where id = p_job_id
     and status in ('new', 'assigned', 'on_the_way')
  returning * into v_job;
  if not found then
    raise exception 'Job not found, or it can no longer be assigned';
  end if;

  insert into public.job_events (job_id, status, actor_id, note)
  values (p_job_id, 'assigned', auth.uid(), 'Assigned to ' || v_name);
  return v_job;
end;
$$;

-- Technician: on the way
create or replace function public.start_job(p_job_id uuid)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
begin
  update public.jobs
     set status = 'on_the_way', started_at = now()
   where id = p_job_id
     and technician_id = auth.uid()
     and status = 'assigned'
  returning * into v_job;
  if not found then
    raise exception 'Job not found, not yours, or not in Assigned state';
  end if;

  insert into public.job_events (job_id, status, actor_id, note)
  values (p_job_id, 'on_the_way', auth.uid(), 'Technician on the way');
  return v_job;
end;
$$;

-- Technician: check in at the site with GPS.
-- p_at lets the phone send the real time when it was offline (must not be in the future).
create or replace function public.check_in(
  p_job_id uuid, p_lat float8, p_lng float8, p_at timestamptz default null)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare
  v_job  public.jobs;
  v_site public.sites;
  v_at   timestamptz := least(coalesce(p_at, now()), now());
  v_dist int;
begin
  if p_lat is null or p_lng is null then
    raise exception 'Location is required to check in';
  end if;

  select s.* into v_site
  from public.jobs j join public.sites s on s.id = j.site_id
  where j.id = p_job_id;

  if v_site.latitude is not null and v_site.longitude is not null then
    v_dist := public.distance_m(p_lat, p_lng, v_site.latitude, v_site.longitude);
  end if;

  update public.jobs
     set status = 'on_site',
         started_at = coalesce(started_at, v_at),
         checked_in_at = v_at,
         check_in_lat = p_lat,
         check_in_lng = p_lng,
         check_in_distance_m = v_dist
   where id = p_job_id
     and technician_id = auth.uid()
     and status in ('assigned', 'on_the_way')
  returning * into v_job;
  if not found then
    raise exception 'Job not found, not yours, or already checked in';
  end if;

  insert into public.job_events (job_id, status, actor_id, note, latitude, longitude, created_at)
  values (p_job_id, 'on_site', auth.uid(),
          case when v_dist is null then 'Checked in at site'
               else format('Checked in at site (%s m from saved location)', v_dist) end,
          p_lat, p_lng, v_at);
  return v_job;
end;
$$;

-- Technician (after check-in) or admin closes the job
create or replace function public.resolve_job(
  p_job_id uuid, p_remarks text default null, p_at timestamptz default null)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare
  v_job   public.jobs;
  v_admin boolean := public.is_admin();
  v_at    timestamptz := least(coalesce(p_at, now()), now());
begin
  update public.jobs
     set status = 'resolved', resolved_at = v_at, remarks = nullif(trim(p_remarks), '')
   where id = p_job_id
     and (
       (technician_id = auth.uid() and status = 'on_site')
       or (v_admin and status in ('new', 'assigned', 'on_the_way', 'on_site'))
     )
  returning * into v_job;
  if not found then
    raise exception 'Job not found, not yours, or not checked in yet';
  end if;

  insert into public.job_events (job_id, status, actor_id, note, created_at)
  values (p_job_id, 'resolved', auth.uid(),
          coalesce(nullif(trim(p_remarks), ''), 'Job completed'), v_at);
  return v_job;
end;
$$;

-- Admin cancels a job (e.g. duplicate complaint)
create or replace function public.cancel_job(p_job_id uuid, p_reason text)
returns public.jobs
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
begin
  if not public.is_admin() then
    raise exception 'Only admin can cancel jobs' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Please give a reason';
  end if;

  update public.jobs set status = 'cancelled'
   where id = p_job_id and status not in ('resolved', 'cancelled')
  returning * into v_job;
  if not found then
    raise exception 'Job not found or already closed';
  end if;

  insert into public.job_events (job_id, status, actor_id, note)
  values (p_job_id, 'cancelled', auth.uid(), trim(p_reason));
  return v_job;
end;
$$;

-- ---------- Admin dashboard numbers ----------
create or replace function public.dashboard_counts()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admin' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'new_complaints',   (select count(*) from public.jobs where job_type = 'complaint' and status = 'new'),
    'open_complaints',  (select count(*) from public.jobs where job_type = 'complaint'
                                                           and status in ('new', 'assigned', 'on_the_way', 'on_site')),
    'pm_due_this_month',(select count(*) from public.jobs where job_type = 'pm_visit'
                                                           and status not in ('resolved', 'cancelled')
                                                           and date_trunc('month', scheduled_date) = date_trunc('month', current_date)),
    'pm_overdue',       (select count(*) from public.jobs where job_type = 'pm_visit'
                                                           and status not in ('resolved', 'cancelled')
                                                           and scheduled_date < current_date),
    'amc_expiring_30d', (select count(*) from public.amc_contracts
                          where end_date between current_date and current_date + 30)
  );
end;
$$;

-- ---------- Views (respect each user's security rules) ----------

-- AMC list with days left and PM progress
create view public.amc_overview with (security_invoker = true) as
select c.id,
       c.site_id,
       s.name        as site_name,
       s.code        as site_code,
       s.area,
       b.code        as bank_code,
       c.contract_ref,
       c.start_date,
       c.end_date,
       c.end_date - current_date as days_left,
       c.pm_visits_per_year,
       count(j.id) filter (where j.job_type = 'pm_visit')                         as pm_total,
       count(j.id) filter (where j.job_type = 'pm_visit' and j.status = 'resolved') as pm_done
from public.amc_contracts c
join public.sites s on s.id = c.site_id
join public.banks b on b.id = s.bank_id
left join public.jobs j on j.amc_contract_id = c.id
group by c.id, s.id, b.id;

-- Technician names and phone numbers only (so bank users can see who is coming).
-- Runs with the owner's rights on purpose; exposes no other profile fields.
create view public.technician_directory as
select id, full_name, phone, area
from public.profiles
where role = 'technician' and is_active;

revoke all on public.technician_directory from anon;
grant select on public.technician_directory to authenticated;

-- Jobs with site, bank and technician names, for lists and detail screens
create view public.job_list with (security_invoker = true) as
select j.*,
       s.name           as site_name,
       s.code           as site_code,
       s.area,
       s.address        as site_address,
       s.latitude       as site_lat,
       s.longitude      as site_lng,
       b.code           as bank_code,
       t.full_name      as technician_name,
       t.phone          as technician_phone
from public.jobs j
join public.sites s on s.id = j.site_id
join public.banks b on b.id = s.bank_id
left join public.technician_directory t on t.id = j.technician_id;
