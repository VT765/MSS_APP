# Maruti Service – Backend (Supabase)

Lean MVP backend: banks, branches/ATMs, AMC contracts, complaints and PM visits,
with a status timeline, photos, and security rules for the three roles.

## What's here

| File | What it does |
| --- | --- |
| `migrations/20261127000001_tables.sql` | Tables: banks, sites, profiles, amc_contracts, jobs, job_events, job_photos, push_subscriptions |
| `migrations/20261127000002_workflow.sql` | Job numbers, PM visit scheduling, the job workflow functions, dashboard counts, views |
| `migrations/20261127000003_security.sql` | Row Level Security for each role, private `job-photos` storage bucket, realtime |
| `functions/admin-create-user/` | Edge Function: admin creates logins for technicians and bank users |
| `seed.sql` | Sample banks, 5 sample Kutch sites and AMCs (demo only) |
| `tests/` + `../scripts/test-db.sh` | Runs everything on a throwaway local Postgres and checks every role's permissions |

## Data model

```
banks ─┬─ sites (branch / ATM) ─┬─ amc_contracts ──► auto-creates PM visits
       │                        ├─ jobs (complaint | pm_visit) ─┬─ job_events (timeline)
       │                        │                               └─ job_photos (files in Storage)
       │                        └─ profiles (client users belong to one site)
profiles: admin | technician | client
```

Job numbers: complaints `MSS-SBI-26-00001`, PM visits `PM-SBI-26-00001` (per bank, per year).

## Job workflow

Status: `new → assigned → on_the_way → on_site → resolved` (or `cancelled`).
The app changes status **only** through these functions (`supabase.rpc(...)`):

| Function | Who | What |
| --- | --- | --- |
| `raise_complaint(p_equipment, p_problem, p_contact_phone?, p_site_id?)` | client, admin | New complaint. Clients always raise for their own site. |
| `assign_job(p_job_id, p_technician_id)` | admin | Assign or re-assign a technician |
| `start_job(p_job_id)` | assigned technician | "On the way" |
| `check_in(p_job_id, p_lat, p_lng, p_at?)` | assigned technician | GPS check-in; stores distance from the site's saved location |
| `resolve_job(p_job_id, p_remarks?, p_at?)` | technician (after check-in), admin | Close the job |
| `cancel_job(p_job_id, p_reason)` | admin | Cancel (e.g. duplicate) |
| `generate_pm_visits(p_contract_id)` | admin | Schedule PM visits (runs automatically when an AMC is added) |
| `dashboard_counts()` | admin | Numbers for the admin home screen |

`p_at` lets the technician app send the real time of an action that was saved offline.

Read data with normal queries: `job_list` (jobs + site, bank, technician name/phone),
`amc_overview` (days left, PM done/total), `job_events`, `job_photos`.
Photos go to Storage bucket `job-photos` at `<job_id>/<file>.jpg`, then a row in `job_photos`.

## Who can see what (enforced by the database)

| | Admin | Technician | Client (bank user) |
| --- | --- | --- | --- |
| Sites | all | all (for navigation) | own site only |
| Jobs, timeline, photos | all | only jobs assigned to them | only their site's jobs |
| AMC | all | – | own site |
| Technician name/phone | yes | yes | yes |
| Change status | via functions | own jobs, in order | raise complaints only |

A person who signs up on their own gets **no profile and sees nothing**. Only the admin
(through `admin-create-user`) can create working logins.

## Test locally (no Supabase account needed)

```bash
./scripts/test-db.sh
```

Needs PostgreSQL 15+ (`brew install postgresql@16`). Ends with `All backend tests passed.`

## Set up the real Supabase project

1. Create a project at supabase.com. Region: **Mumbai (ap-south-1)**.
2. **Authentication → Sign In / Providers**: keep Email enabled, **turn off "Allow new users to sign up"**.
3. Install the CLI and push the database:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   npx supabase functions deploy admin-create-user
   ```
   (Or paste the three migration files, in order, into the SQL Editor.)
4. Optional demo data: run `seed.sql` in the SQL Editor.

### Create the first admin

1. **Authentication → Users → Add user**: enter the owner's email and a password.
2. In the SQL Editor (replace the email and name):
   ```sql
   insert into public.profiles (id, full_name, email, role)
   select id, 'Owner Name', email, 'admin' from auth.users where email = 'owner@example.com';
   ```

Every other user is then created from the app by the admin, via `admin-create-user`.

## Notes for later migrations

- New functions in `public` are executable by signed-out visitors by default on Supabase:
  add `revoke execute on function ... from public, anon;` for each new one.
- Every new table needs `enable row level security` and its policies.
