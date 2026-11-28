-- =============================================================
-- Maruti Service – core schema (v1)
-- Multi-company ready: every business table carries company_id,
-- so the same backend can serve more service companies later.
-- Roles: admin (owner, full control) · office (daily work) · technician
-- =============================================================

create extension if not exists pgcrypto;

-- ---------- Types ----------
create type public.user_role       as enum ('admin', 'office', 'technician');
create type public.site_type       as enum ('branch', 'atm', 'branch_atm', 'office', 'other');
create type public.equipment_type  as enum ('ac', 'ups', 'inverter', 'battery', 'stabilizer', 'other');
create type public.job_type        as enum ('complaint', 'pm');
create type public.job_status      as enum ('new', 'assigned', 'reached', 'on_hold', 'resolved', 'completed', 'cancelled');
create type public.job_source      as enum ('call', 'whatsapp', 'email', 'visit', 'other');
create type public.job_priority    as enum ('normal', 'urgent');
create type public.report_result   as enum ('fixed', 'partially_fixed', 'not_fixed', 'needs_part');
create type public.attachment_kind as enum ('photo', 'signature', 'report_pdf', 'other');
create type public.option_category as enum ('make', 'fault', 'work_done', 'part', 'condition', 'hold_reason', 'cancel_reason');

-- ---------- Company (tenant) ----------
create table public.companies (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  short_name    text,
  address       text,
  phone         text,
  email         text,
  gstin         text,
  logo_path     text,                 -- in storage bucket company-assets
  report_footer text,                 -- printed at the bottom of every report
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------- People ----------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  company_id  uuid not null references public.companies (id),
  username    text not null unique check (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  full_name   text not null,
  phone       text,
  role        public.user_role not null,
  area        text,                   -- usual working area (technicians)
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on public.profiles (company_id, role) where is_active;

-- Who is calling? Needed before the other tables (used as column defaults).
create function public.my_company_id()
returns uuid
language sql stable security definer set search_path = ''
as $$ select company_id from public.profiles where id = auth.uid() and is_active $$;

create function public.my_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = auth.uid() and is_active $$;

create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role() = 'admin', false) $$;

-- admin or office
create function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role() in ('admin', 'office'), false) $$;

-- ---------- Banks, regional offices, sites ----------
create table public.banks (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null default public.my_company_id() references public.companies (id),
  code        text not null check (code ~ '^[A-Z]{2,8}$'),   -- SBI, BOB …
  name        text not null,
  logo_path   text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, code)
);

create table public.regional_offices (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null default public.my_company_id() references public.companies (id),
  bank_id         uuid not null references public.banks (id),
  name            text not null,       -- e.g. "RBO Bhuj"
  city            text,
  address         text,
  contact_person  text,
  phone           text,
  email           text,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (bank_id, name)
);

create table public.sites (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null default public.my_company_id() references public.companies (id),
  bank_id             uuid not null references public.banks (id),
  regional_office_id  uuid references public.regional_offices (id),
  site_type           public.site_type not null default 'branch',
  name                text not null,   -- "Bhuj Main Branch"
  branch_code         text,
  area                text,            -- used for route planning
  city                text,
  address             text,
  pincode             text,
  lat                 double precision check (lat between -90 and 90),
  lng                 double precision check (lng between -180 and 180),
  bm_name             text,
  bm_phone            text,
  contact_phone       text,
  email               text,
  notes               text,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (bank_id, branch_code)
);
create index on public.sites (company_id, area);
create index on public.sites (regional_office_id);

-- Machines at a site (optional, pre-fills the report)
create table public.equipment (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null default public.my_company_id() references public.companies (id),
  site_id         uuid not null references public.sites (id) on delete cascade,
  equipment_type  public.equipment_type not null,
  make            text,
  model           text,
  capacity        text,                -- "1.5 Ton", "5 kVA", "150 Ah"
  serial_no       text,
  quantity        int not null default 1 check (quantity > 0),
  installed_on    date,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on public.equipment (site_id);

-- ---------- AMC contracts ----------
create table public.amc_contracts (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null default public.my_company_id() references public.companies (id),
  site_id          uuid not null references public.sites (id),
  contract_ref     text,
  start_date       date not null,
  end_date         date not null,
  pm_visits        int not null default 4 check (pm_visits between 0 and 52),  -- in this contract period
  equipment_types  public.equipment_type[] not null default '{}',
  contract_value   numeric(12, 2),
  renewed_from     uuid references public.amc_contracts (id),
  is_cancelled     boolean not null default false,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (end_date >= start_date)
);
create index on public.amc_contracts (site_id);
create index on public.amc_contracts (company_id, end_date) where not is_cancelled;

-- ---------- Jobs (complaints + PM visits) ----------
create table public.jobs (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid not null references public.companies (id),
  job_number           text unique,     -- MSS-SBI-26-00001 / PM-SBI-26-00001
  job_type             public.job_type not null,
  site_id              uuid not null references public.sites (id),
  amc_contract_id      uuid references public.amc_contracts (id) on delete set null,
  equipment_type       public.equipment_type,          -- null on PM = all covered equipment
  problem              text,
  source               public.job_source,
  caller_name          text,
  caller_phone         text,
  priority             public.job_priority not null default 'normal',
  due_date             date,            -- PM: target date from the AMC schedule
  scheduled_date       date,            -- day the office planned it for
  status               public.job_status not null default 'new',
  technician_id        uuid references public.profiles (id),
  hold_reason          text,
  hold_note            text,
  cancel_reason        text,
  created_by           uuid references public.profiles (id) default auth.uid(),
  assigned_at          timestamptz,
  reached_at           timestamptz,
  reached_lat          double precision,
  reached_lng          double precision,
  reached_distance_m   int,
  resolved_at          timestamptz,
  completed_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index on public.jobs (company_id, status);
create index on public.jobs (technician_id, status);
create index on public.jobs (site_id, created_at desc);
create index on public.jobs (company_id, job_type, due_date) where status in ('new', 'assigned', 'on_hold');
create index on public.jobs (company_id, scheduled_date);
create index on public.jobs (company_id, completed_at);
create index on public.jobs (amc_contract_id);

-- Every status change, with who / when / where. Never edited.
create table public.job_events (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id),
  job_id       uuid not null references public.jobs (id) on delete cascade,
  event        text not null,           -- created, assigned, reached, on_hold, resolved, completed, cancelled, reopened
  from_status  public.job_status,
  to_status    public.job_status,
  note         text,
  lat          double precision,
  lng          double precision,
  actor_id     uuid references public.profiles (id) default auth.uid(),
  happened_at  timestamptz not null default now(),   -- device time (offline actions)
  client_ref   uuid unique,              -- makes offline retries safe
  created_at   timestamptz not null default now()
);
create index on public.job_events (job_id, happened_at);

-- Service report. Locked once signed; a correction is a new version.
create table public.job_reports (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies (id),
  job_id             uuid not null references public.jobs (id),
  version            int not null default 1,
  supersedes         uuid references public.job_reports (id),
  equipment_type     public.equipment_type,
  equipment_make     text,
  equipment_model    text,
  equipment_capacity text,
  serial_no          text,
  faults             text[] not null default '{}',
  work_done          text[] not null default '{}',
  items              jsonb not null default '[]'::jsonb,   -- one entry per machine checked (see submit_report)
  parts_replaced     jsonb not null default '[]'::jsonb,   -- [{ "name": "...", "qty": 1 }]
  condition_after    text,
  result             public.report_result not null,
  remarks            text,
  technician_id      uuid not null references public.profiles (id),
  bm_name            text not null,
  bm_designation     text,                 -- optional: Branch Manager, Deputy Branch Manager …
  signature_path     text not null,
  signed_at          timestamptz not null,
  signed_lat         double precision,
  signed_lng         double precision,
  signed_distance_m  int,
  pdf_path           text,
  pdf_sha256         text check (pdf_sha256 ~ '^[0-9a-f]{64}$'),
  client_ref         uuid unique,
  created_at         timestamptz not null default now(),
  unique (job_id, version),
  check (jsonb_typeof(parts_replaced) = 'array'),
  check (jsonb_typeof(items) = 'array')
);

create table public.attachments (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies (id),
  job_id        uuid not null references public.jobs (id) on delete cascade,
  kind          public.attachment_kind not null default 'photo',
  storage_path  text not null unique,   -- job-files/<company>/<job>/<file>
  caption       text,
  taken_at      timestamptz not null default now(),
  lat           double precision,
  lng           double precision,
  uploaded_by   uuid references public.profiles (id) default auth.uid(),
  created_at    timestamptz not null default now()
);
create index on public.attachments (job_id);

-- ---------- Settings: dropdown lists for the report ----------
create table public.report_options (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null default public.my_company_id() references public.companies (id),
  category        public.option_category not null,
  equipment_type  public.equipment_type,   -- null = shown for every equipment
  label           text not null,
  sort_order      int not null default 100,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index report_options_unique
  on public.report_options (company_id, category, equipment_type, label) nulls not distinct;

-- ---------- Quarterly packs for bank regional offices ----------
create table public.quarterly_packs (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null default public.my_company_id() references public.companies (id),
  regional_office_id  uuid not null references public.regional_offices (id),
  year                int not null check (year between 2020 and 2100),
  quarter             int not null check (quarter between 1 and 4),
  pdf_path            text not null,
  job_count           int not null default 0,
  generated_by        uuid references public.profiles (id) default auth.uid(),
  generated_at        timestamptz not null default now()
);
create index on public.quarterly_packs (regional_office_id, year, quarter);

-- ---------- Internal ----------
create table public.job_counters (
  company_id  uuid not null references public.companies (id),
  series      text not null,     -- MSS (complaints) / PM
  bank_code   text not null,
  yy          int not null,
  last_no     int not null default 0,
  primary key (company_id, series, bank_code, yy)
);

create table public.activity_log (
  id          bigint generated always as identity primary key,
  company_id  uuid,
  actor_id    uuid,
  entity      text not null,
  entity_id   uuid,
  action      text not null,     -- insert / update / delete
  changes     jsonb,
  created_at  timestamptz not null default now()
);
create index on public.activity_log (company_id, created_at desc);
