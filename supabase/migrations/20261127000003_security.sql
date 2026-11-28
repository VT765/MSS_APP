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
