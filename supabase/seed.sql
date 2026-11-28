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
