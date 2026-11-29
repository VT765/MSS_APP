-- =============================================================
-- More report lists the admin can edit: capacity, unit location,
-- ready-made remarks and the signer's designation.
-- (The default entries themselves are in seed.sql / one-off/2026-11-29_report_defaults.sql)
-- =============================================================
alter type public.option_category add value if not exists 'capacity';
alter type public.option_category add value if not exists 'location';
alter type public.option_category add value if not exists 'remark';
alter type public.option_category add value if not exists 'designation';
