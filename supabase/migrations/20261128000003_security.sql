-- =============================================================
-- Maruti Service – access rules
--   admin       everything in their company (settings, users, master data)
--   office      daily work: complaints, planning, reports (read-only settings)
--   technician  their own assigned jobs only
-- Nobody outside a company sees anything. Status changes only via functions.
-- =============================================================

-- ---------- Table privileges (RLS below narrows them per row) ----------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on all tables in schema public to authenticated;
revoke select on public.job_counters from authenticated;

-- master data + settings: admin edits (checked by RLS)
grant insert, update, delete on public.banks, public.regional_offices, public.sites, public.equipment,
  public.amc_contracts, public.report_options to authenticated;
grant update on public.companies to authenticated;
grant insert, delete on public.quarterly_packs to authenticated;

-- jobs: office may edit details, never status / timestamps (those go through functions)
grant update (equipment_type, problem, source, caller_name, caller_phone, priority, due_date, scheduled_date)
  on public.jobs to authenticated;

-- ---------- Functions ----------
-- Supabase grants every function to signed-in users by default; internal helpers
-- (names starting with _ and trigger functions) must only run inside the workflow.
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

-- ---------- Row Level Security ----------
alter table public.companies        enable row level security;
alter table public.profiles         enable row level security;
alter table public.banks            enable row level security;
alter table public.regional_offices enable row level security;
alter table public.sites            enable row level security;
alter table public.equipment        enable row level security;
alter table public.amc_contracts    enable row level security;
alter table public.jobs             enable row level security;
alter table public.job_events       enable row level security;
alter table public.job_reports      enable row level security;
alter table public.attachments      enable row level security;
alter table public.report_options   enable row level security;
alter table public.quarterly_packs  enable row level security;
alter table public.job_counters     enable row level security;
alter table public.activity_log     enable row level security;

create policy "members read" on public.companies for select to authenticated
  using (id = (select public.my_company_id()));
create policy "admin edits" on public.companies for update to authenticated
  using (id = (select public.my_company_id()) and (select public.is_admin()))
  with check (id = (select public.my_company_id()));

-- profiles: yourself, or everyone in your company if you are office/admin.
-- Changes go through the admin-users Edge Function (service role).
create policy "self or staff read" on public.profiles for select to authenticated
  using (id = (select auth.uid())
         or (company_id = (select public.my_company_id()) and (select public.is_staff())));

-- master data every member reads (technicians need branch + option lists), only admin edits
do $$
declare t text;
begin
  foreach t in array array['banks','regional_offices','sites','equipment','amc_contracts','report_options'] loop
    execute format($f$
      create policy "members read" on public.%1$I for select to authenticated
        using (company_id = (select public.my_company_id()));
      create policy "admin inserts" on public.%1$I for insert to authenticated
        with check (company_id = (select public.my_company_id()) and (select public.is_admin()));
      create policy "admin updates" on public.%1$I for update to authenticated
        using (company_id = (select public.my_company_id()) and (select public.is_admin()))
        with check (company_id = (select public.my_company_id()));
      create policy "admin deletes" on public.%1$I for delete to authenticated
        using (company_id = (select public.my_company_id()) and (select public.is_admin()));
    $f$, t);
  end loop;
end $$;

-- technicians only need AMC info for their own jobs' sites; hide contract values from them
drop policy "members read" on public.amc_contracts;
create policy "staff read" on public.amc_contracts for select to authenticated
  using (company_id = (select public.my_company_id()) and (select public.is_staff()));

create policy "staff or assigned tech read" on public.jobs for select to authenticated
  using (company_id = (select public.my_company_id())
         and ((select public.is_staff()) or technician_id = (select auth.uid())));
create policy "staff edit details" on public.jobs for update to authenticated
  using (company_id = (select public.my_company_id()) and (select public.is_staff()))
  with check (company_id = (select public.my_company_id()));

create policy "who can see the job" on public.job_events for select to authenticated
  using (public.can_see_job(job_id));
create policy "who can see the job" on public.job_reports for select to authenticated
  using (public.can_see_job(job_id));
create policy "who can see the job" on public.attachments for select to authenticated
  using (public.can_see_job(job_id));

create policy "staff" on public.quarterly_packs for select to authenticated
  using (company_id = (select public.my_company_id()) and (select public.is_staff()));
create policy "staff inserts" on public.quarterly_packs for insert to authenticated
  with check (company_id = (select public.my_company_id()) and (select public.is_staff()));
create policy "admin deletes" on public.quarterly_packs for delete to authenticated
  using (company_id = (select public.my_company_id()) and (select public.is_admin()));

create policy "admin reads" on public.activity_log for select to authenticated
  using (company_id = (select public.my_company_id()) and (select public.is_admin()));

-- ---------- Storage ----------
--   job-files/<company_id>/<job_id>/<file>   photos, signatures, report PDFs (never overwritten)
--   company-assets/<company_id>/<file>       logos, quarterly packs
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-files', 'job-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
       ('company-assets', 'company-assets', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "job files read" on storage.objects for select to authenticated
  using (bucket_id = 'job-files'
         and public.try_uuid((storage.foldername(name))[1]) = (select public.my_company_id())
         and public.can_see_job(public.try_uuid((storage.foldername(name))[2])));
create policy "job files upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'job-files'
              and public.try_uuid((storage.foldername(name))[1]) = (select public.my_company_id())
              and public.can_see_job(public.try_uuid((storage.foldername(name))[2])));
create policy "job files admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'job-files'
         and public.try_uuid((storage.foldername(name))[1]) = (select public.my_company_id())
         and (select public.is_admin()));

create policy "company assets read" on storage.objects for select to authenticated
  using (bucket_id = 'company-assets'
         and public.try_uuid((storage.foldername(name))[1]) = (select public.my_company_id())
         -- quarterly packs (every report of a region): office/admin only
         and ((storage.foldername(name))[2] is distinct from 'packs' or (select public.is_staff())));
create policy "company assets staff upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'company-assets'
              and public.try_uuid((storage.foldername(name))[1]) = (select public.my_company_id())
              and (select public.is_staff()));
create policy "company assets admin update" on storage.objects for update to authenticated
  using (bucket_id = 'company-assets'
         and public.try_uuid((storage.foldername(name))[1]) = (select public.my_company_id())
         and (select public.is_admin()));
create policy "company assets admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'company-assets'
         and public.try_uuid((storage.foldername(name))[1]) = (select public.my_company_id())
         and (select public.is_admin()));

-- ---------- Live updates ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'jobs') then
      alter publication supabase_realtime add table public.jobs;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'job_events') then
      alter publication supabase_realtime add table public.job_events;
    end if;
  end if;
end $$;
