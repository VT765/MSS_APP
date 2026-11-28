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
