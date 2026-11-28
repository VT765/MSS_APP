-- Run once on the live project: Supabase → SQL Editor → New query → paste all → Run.
-- Storage hardening
-- 1) Upload limits: only images and PDFs, max 10 MB each
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
where id in ('job-files', 'company-assets');

-- 2) Quarterly packs hold every report of a region: office/admin only.
--    Technicians can still read the company logo (needed for report PDFs).
drop policy if exists "company assets read" on storage.objects;
create policy "company assets read" on storage.objects for select to authenticated
  using (bucket_id = 'company-assets'
         and public.try_uuid((storage.foldername(name))[1]) = (select public.my_company_id())
         and ((storage.foldername(name))[2] is distinct from 'packs' or (select public.is_staff())));
