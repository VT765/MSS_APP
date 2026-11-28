# Maruti Service – backend (Supabase)

## What's in here

```
migrations/
  20261128000001_core.sql      tables (multi-company ready), types, indexes
  20261128000002_logic.sql     triggers, PM scheduling, job workflow functions, views
  20261128000003_security.sql  access rules per role, storage buckets, live updates
seed.sql                       the company, SBI + BOB, report dropdown lists
functions/admin-users/         create users, change roles, reset passwords, switch off logins
one-off/                       SQL already run (or to run once) on the live project
tests/                         backend tests (run locally, never on the live project)
```

## Roles

| Role | Can do |
| --- | --- |
| **admin** | Everything: banks, branches, AMC, users and roles, report dropdowns, company details, activity log |
| **office** | Daily work: register complaints, assign / plan jobs, cancel / reopen, reports, quarterly packs. Reads settings. |
| **technician** | Only their assigned jobs: Reached → On hold / Resolved → report + BM signature |

Rules live in the database (row-level security + functions), not just the app.

## Job flow

`new → assigned → reached → (on_hold ⇄ reached) → resolved → completed` (report signed), or `cancelled`.
Completed / cancelled jobs can be reopened by the office; a corrected report becomes version 2 and the
signed original is kept. Signed reports can never be edited or deleted.

Job numbers: complaints `MSS-SBI-26-00001`, PM visits `PM-SBI-26-00001` (per bank, per year).
Adding an AMC contract creates its PM visits automatically, spread evenly over the contract period.

## Live project status (jhrqhyacoyqsbsojizlt)

Done on 2026-11-28: old v0 schema removed, v1 core + logic + security applied, seed loaded.

Still to do (needs you – the Supabase connector's migration and deploy tools are switched off):

1. **SQL Editor → New query →** paste all of `one-off/2026-11-28_RUN_THIS.sql` → **Run**
   (multi-machine reports + locks internal functions).
2. **Deploy the user function** (terminal, in the MARUTI folder):
   ```bash
   npx supabase login
   npx supabase functions deploy admin-users --project-ref jhrqhyacoyqsbsojizlt
   ```
3. **Create the first admin**
   - Authentication → Users → **Add user → Create new user**
     - Email: `<your-login-id>@maruti.local` (e.g. `owner@maruti.local`) – nothing is emailed
     - Your own password, tick **Auto Confirm User**
   - SQL Editor:
     ```sql
     insert into public.profiles (id, company_id, username, full_name, role)
     select id, '00000000-0000-4000-8000-000000000001', 'owner', 'Your Name', 'admin'
     from auth.users where email = 'owner@maruti.local';
     ```
   - Log in to the app with ID `owner`. Add everyone else from **More → Users & roles**.
4. Authentication → Sign In / Providers → turn **off** "Allow new users to sign up".

## Fresh setup (new project)

Run the three migrations in order, then `seed.sql`, deploy the function, then step 3 above.

## Tests

```bash
brew install postgresql@16   # once
bash scripts/test-db.sh      # runs migrations + seed + ~70 checks on a throwaway local database
```
