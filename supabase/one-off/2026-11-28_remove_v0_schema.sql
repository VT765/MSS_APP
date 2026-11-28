-- One-off (already applied to the live project on 2026-11-28):
-- removes the first-version schema (bank-user complaint flow) before v1.
-- It held only sample data: no users, no files.
drop trigger if exists on_auth_user_created on auth.users;
drop policy if exists job_photo_files_admin_delete on storage.objects;
drop policy if exists job_photo_files_add on storage.objects;
drop policy if exists job_photo_files_read on storage.objects;

drop view if exists public.technician_directory, public.amc_overview, public.job_list cascade;
drop table if exists public.job_photos, public.push_subscriptions, public.job_events, public.job_counters,
  public.jobs, public.amc_contracts, public.profiles, public.sites, public.banks cascade;

drop function if exists public._generate_pm_visits(uuid), public.amc_after_insert(), public.assign_job(uuid, uuid),
  public.can_see_job(uuid), public.cancel_job(uuid, text), public.check_in(uuid, float8, float8, timestamptz),
  public.dashboard_counts(), public.distance_m(float8, float8, float8, float8), public.generate_pm_visits(uuid),
  public.handle_new_user(), public.is_admin(), public.log_job_created(), public.my_role(), public.my_site_id(),
  public.raise_complaint(public.equipment_type, text, text, uuid), public.resolve_job(uuid, text, timestamptz),
  public.set_job_number(), public.start_job(uuid), public.touch_updated_at(), public.try_uuid(text) cascade;

drop type if exists public.equipment_type, public.job_status, public.job_type, public.photo_kind,
  public.site_type, public.user_role cascade;
-- The empty 'job-photos' bucket is left in place (Supabase blocks deleting it by SQL); delete it in Storage if you like.
