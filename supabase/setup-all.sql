-- Maruti Service: complete database setup (generated from migrations/ + seed.sql).
-- Paste into Supabase → SQL Editor → New query → Run. Run ONCE on an empty project.

-- ===== migrations/20261127000001_tables.sql =====
-- =============================================================
-- Maruti Service – core tables (lean MVP)
-- Banks → Sites (branch / ATM) → AMC contracts
-- Jobs = complaints + PM visits, with a timeline and photos
-- =============================================================

create extension if not exists pgcrypto;

-- ---------- Types ----------
create type public.user_role      as enum ('admin', 'technician', 'client');
create type public.site_type      as enum ('branch', 'atm', 'branch_atm');
create type public.equipment_type as enum ('ac', 'ups', 'inverter', 'battery', 'other');
create type public.job_type       as enum ('complaint', 'pm_visit');
-- new        = complaint raised / PM visit scheduled, nobody assigned yet
-- assigned   = technician assigned
-- on_the_way = technician started travelling
-- on_site    = technician checked in at the site (GPS + time)
-- resolved   = work finished
-- cancelled  = cancelled by admin
create type public.job_status     as enum ('new', 'assigned', 'on_the_way', 'on_site', 'resolved', 'cancelled');
create type public.photo_kind     as enum ('problem', 'before', 'after');

-- ---------- Banks ----------
create table public.banks (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,                 -- State Bank of India
  code        text not null unique                  -- SBI (used in job numbers)
              check (code ~ '^[A-Z]{2,6}$'),
  created_at  timestamptz not null default now()
);

-- ---------- Sites (branches and ATMs) ----------
create table public.sites (
  id             uuid primary key default gen_random_uuid(),
  bank_id        uuid not null references public.banks(id),
  name           text not null,                     -- Anjar Branch
  site_type      public.site_type not null default 'branch',
  code           text,                              -- branch code / ATM ID
  area           text,                              -- Bhuj, Gandhidham, Mundra ...
  address        text,
  pincode        text,
  latitude       double precision check (latitude  between -90  and 90),
  longitude      double precision check (longitude between -180 and 180),
  contact_name   text,
  contact_phone  text,
  contact_email  text,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  unique (bank_id, code)
);
create index sites_bank_idx on public.sites(bank_id);
create index sites_area_idx on public.sites(area);

-- ---------- Profiles (one per login, linked to Supabase Auth) ----------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  phone       text,
  email       text,
  role        public.user_role not null,
  site_id     uuid references public.sites(id),     -- clients only: their branch / ATM
  area        text,                                 -- technicians: area they cover
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint client_needs_site check (role <> 'client' or site_id is not null)
);
create index profiles_role_idx on public.profiles(role);
create index profiles_site_idx on public.profiles(site_id);

-- ---------- AMC contracts (one per site per period) ----------
create table public.amc_contracts (
  id                  uuid primary key default gen_random_uuid(),
  site_id             uuid not null references public.sites(id),
  contract_ref        text,                         -- PO / contract number
  start_date          date not null,
  end_date            date not null,
  pm_visits_per_year  int  not null default 4 check (pm_visits_per_year between 0 and 52),
  notes               text,
  created_at          timestamptz not null default now(),
  check (end_date > start_date)
);
create index amc_site_idx on public.amc_contracts(site_id);
create index amc_end_idx  on public.amc_contracts(end_date);

-- ---------- Jobs (complaints + PM visits) ----------
create table public.jobs (
  id               uuid primary key default gen_random_uuid(),
  job_number       text unique,                     -- MSS-SBI-26-00123 (set by trigger)
  job_type         public.job_type not null,
  site_id          uuid not null references public.sites(id),
  amc_contract_id  uuid references public.amc_contracts(id) on delete set null,
  equipment_type   public.equipment_type,           -- complaints: what is faulty
  problem          text,                            -- complaints: description
  contact_phone    text,                            -- who to call at the site
  scheduled_date   date,                            -- PM visits: planned date
  status           public.job_status not null default 'new',
  technician_id    uuid references public.profiles(id),
  raised_by        uuid references public.profiles(id),
  assigned_at      timestamptz,
  started_at       timestamptz,                     -- on the way
  checked_in_at    timestamptz,
  check_in_lat     double precision,
  check_in_lng     double precision,
  check_in_distance_m int,                          -- distance from the site's saved location
  resolved_at      timestamptz,
  remarks          text,                            -- technician's closing remark
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint complaint_fields check (
    job_type <> 'complaint' or (equipment_type is not null and problem is not null)),
  constraint pm_fields check (
    job_type <> 'pm_visit' or scheduled_date is not null)
);
create index jobs_site_idx       on public.jobs(site_id);
create index jobs_tech_idx       on public.jobs(technician_id, status);
create index jobs_status_idx     on public.jobs(status, job_type);
create index jobs_scheduled_idx  on public.jobs(scheduled_date);

-- ---------- Job timeline (every status change, for tracking + audit) ----------
create table public.job_events (
  id          bigint generated always as identity primary key,
  job_id      uuid not null references public.jobs(id) on delete cascade,
  status      public.job_status not null,
  actor_id    uuid references public.profiles(id),
  note        text,
  latitude    double precision,
  longitude   double precision,
  created_at  timestamptz not null default now()
);
create index job_events_job_idx on public.job_events(job_id, created_at);

-- ---------- Job photos (files live in Storage bucket "job-photos") ----------
create table public.job_photos (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null references public.jobs(id) on delete cascade,
  kind          public.photo_kind not null,
  storage_path  text not null unique,               -- <job_id>/<file name>
  taken_at      timestamptz,                        -- time on the phone when taken (offline safe)
  uploaded_by   uuid not null references public.profiles(id) default auth.uid(),
  created_at    timestamptz not null default now()
);
create index job_photos_job_idx on public.job_photos(job_id);

-- ---------- Push notification subscriptions ----------
create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  endpoint    text not null unique,                 -- web push endpoint / FCM token
  keys        jsonb,                                -- web push p256dh + auth keys
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index push_user_idx on public.push_subscriptions(user_id);

-- ---------- Job number counters (per series per bank per year, race-safe) ----------
-- series: 'MSS' = complaints, 'PM' = PM visits
create table public.job_counters (
  series     text not null,
  bank_code  text not null,
  yy         int  not null,
  last_no    int  not null default 0,
  primary key (series, bank_code, yy)
);

-- ===== migrations/20261127000002_workflow.sql =====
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

-- ===== migrations/20261127000003_security.sql =====
-- =============================================================
-- Maruti Service – security rules (Row Level Security)
--   admin       : sees and manages everything
--   client      : sees only their own branch / ATM, its jobs and AMC
--   technician  : sees all sites (for navigation) and only jobs assigned to them
-- Status changes are NOT done by direct updates; they go through the
-- workflow functions (raise_complaint, assign_job, start_job, check_in,
-- resolve_job, cancel_job), which check the rules.
-- =============================================================

-- Safe text → uuid (returns null instead of an error)
create or replace function public.try_uuid(p text)
returns uuid
language plpgsql immutable set search_path = ''
as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;

alter table public.banks              enable row level security;
alter table public.sites              enable row level security;
alter table public.profiles           enable row level security;
alter table public.amc_contracts      enable row level security;
alter table public.jobs               enable row level security;
alter table public.job_events         enable row level security;
alter table public.job_photos         enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.job_counters       enable row level security;   -- no policies: functions only

-- ---------- Banks ----------
create policy banks_read  on public.banks for select to authenticated using (true);
create policy banks_admin on public.banks for all    to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- Sites ----------
create policy sites_read on public.sites for select to authenticated
  using (
    public.is_admin()
    or public.my_role() = 'technician'
    or id = public.my_site_id()
  );
create policy sites_admin on public.sites for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- Profiles ----------
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_admin on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- AMC contracts ----------
create policy amc_read on public.amc_contracts for select to authenticated
  using (public.is_admin() or site_id = public.my_site_id());
create policy amc_admin on public.amc_contracts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- Jobs ----------
create policy jobs_read on public.jobs for select to authenticated
  using (
    public.is_admin()
    or (public.my_role() = 'client' and site_id = public.my_site_id())
    or technician_id = auth.uid()
  );
-- Admin may edit details directly (e.g. move a PM visit date)
create policy jobs_admin on public.jobs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- Job timeline ----------
create policy job_events_read on public.job_events for select to authenticated
  using (public.can_see_job(job_id));

-- ---------- Job photos ----------
create policy job_photos_read on public.job_photos for select to authenticated
  using (public.can_see_job(job_id));
create policy job_photos_add on public.job_photos for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and public.can_see_job(job_id)
    and (
      public.is_admin()
      or (public.my_role() = 'client'     and kind = 'problem')
      or (public.my_role() = 'technician' and kind in ('before', 'after'))
    )
  );
create policy job_photos_admin_delete on public.job_photos for delete to authenticated
  using (public.is_admin());

-- ---------- Push subscriptions (each user manages their own) ----------
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Privileges ----------
-- Nothing is open to signed-out visitors.
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from public, anon;

-- Read-only views for signed-in users (rules of the underlying tables still apply)
grant select on public.amc_overview, public.job_list to authenticated;

-- Internal functions: never callable from the app
revoke execute on function public._generate_pm_visits(uuid) from authenticated;
revoke execute on function public.handle_new_user()         from authenticated;
revoke execute on function public.set_job_number()          from authenticated;
revoke execute on function public.log_job_created()         from authenticated;
revoke execute on function public.amc_after_insert()        from authenticated;
revoke execute on function public.touch_updated_at()        from authenticated;

-- App-callable functions
grant execute on function
  public.my_role(), public.my_site_id(), public.is_admin(), public.can_see_job(uuid),
  public.try_uuid(text), public.distance_m(float8, float8, float8, float8),
  public.raise_complaint(public.equipment_type, text, text, uuid),
  public.assign_job(uuid, uuid),
  public.start_job(uuid),
  public.check_in(uuid, float8, float8, timestamptz),
  public.resolve_job(uuid, text, timestamptz),
  public.cancel_job(uuid, text),
  public.generate_pm_visits(uuid),
  public.dashboard_counts()
to authenticated;

-- ---------- Photo storage (private bucket, files at <job_id>/<file>) ----------
insert into storage.buckets (id, name, public)
values ('job-photos', 'job-photos', false)
on conflict (id) do nothing;

create policy job_photo_files_read on storage.objects for select to authenticated
  using (
    bucket_id = 'job-photos'
    and public.can_see_job(public.try_uuid((storage.foldername(name))[1]))
  );
create policy job_photo_files_add on storage.objects for insert to authenticated
  with check (
    bucket_id = 'job-photos'
    and public.can_see_job(public.try_uuid((storage.foldername(name))[1]))
  );
create policy job_photo_files_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'job-photos' and public.is_admin());

-- ---------- Live updates (status changes appear instantly in the app) ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.jobs, public.job_events;
  end if;
end;
$$;

-- ===== seed.sql (sample data; delete this section for a clean start) =====
-- =============================================================
-- Sample data for development / demo only.
-- Replace with the real branch list from the client requirements form.
-- Users are NOT created here – see README ("Create the first admin").
-- =============================================================

insert into public.banks (name, code) values
  ('State Bank of India', 'SBI'),
  ('Bank of Baroda',      'BOB')
on conflict (code) do nothing;

insert into public.sites (bank_id, name, site_type, code, area, address, pincode, latitude, longitude, contact_name, contact_phone)
select b.id, v.name, v.site_type::public.site_type, v.code, v.area, v.address, v.pincode, v.lat, v.lng, v.contact_name, v.contact_phone
from (values
  ('SBI', 'Bhuj Main Branch',       'branch',     'SAMPLE-SBI-001', 'Bhuj',       'Station Road, Bhuj',      '370001', 23.2420, 69.6669, 'Branch Manager', '9800000001'),
  ('SBI', 'Anjar Branch',           'branch_atm', 'SAMPLE-SBI-002', 'Anjar',      'Main Bazar, Anjar',       '370110', 23.1137, 70.0280, 'Branch Manager', '9800000002'),
  ('SBI', 'Gandhidham ATM',         'atm',        'SAMPLE-SBI-003', 'Gandhidham', 'Sector 8, Gandhidham',    '370201', 23.0753, 70.1337, null,             null),
  ('BOB', 'Mundra Branch',          'branch',     'SAMPLE-BOB-001', 'Mundra',     'Port Road, Mundra',       '370421', 22.8390, 69.7210, 'Branch Manager', '9800000004'),
  ('BOB', 'Mandvi Branch',          'branch_atm', 'SAMPLE-BOB-002', 'Mandvi',     'Beach Road, Mandvi',      '370465', 22.8330, 69.3550, 'Branch Manager', '9800000005')
) as v(bank, name, site_type, code, area, address, pincode, lat, lng, contact_name, contact_phone)
join public.banks b on b.code = v.bank
on conflict (bank_id, code) do nothing;

-- One-year AMC for every sample site; 4 PM visits each are scheduled automatically
insert into public.amc_contracts (site_id, contract_ref, start_date, end_date, pm_visits_per_year)
select s.id, 'SAMPLE-AMC-' || s.code, date '2026-04-01', date '2027-03-31', 4
from public.sites s
where s.code like 'SAMPLE-%'
  and not exists (select 1 from public.amc_contracts c where c.site_id = s.id);
