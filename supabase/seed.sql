-- =============================================================
-- Starting data: the company, its banks and the report dropdown lists.
-- Safe to run more than once. Branches, AMCs and users are added in the app.
-- =============================================================

insert into public.companies (id, name, short_name, address, phone, report_footer)
values ('00000000-0000-4000-8000-000000000001', 'Maruti Sales & Service', 'Maruti', 'Bhuj, Kutch, Gujarat', null,
        'This report was signed digitally by the Branch Manager at the branch. Time and location are recorded by the Maruti Service app.')
on conflict (id) do nothing;

insert into public.banks (company_id, code, name)
values ('00000000-0000-4000-8000-000000000001', 'SBI', 'State Bank of India'),
       ('00000000-0000-4000-8000-000000000001', 'BOB', 'Bank of Baroda')
on conflict (company_id, code) do nothing;

insert into public.report_options (company_id, category, equipment_type, label, sort_order)
select '00000000-0000-4000-8000-000000000001', o.category::public.option_category,
       nullif(o.eq, '')::public.equipment_type, o.label, o.sort
from (values
  -- makes
  ('make','ac','Voltas',10),('make','ac','Daikin',20),('make','ac','Blue Star',30),('make','ac','LG',40),
  ('make','ac','Carrier',50),('make','ac','Hitachi',60),('make','ac','Samsung',70),
  ('make','ups','APC',10),('make','ups','Microtek',20),('make','ups','Luminous',30),('make','ups','Emerson / Vertiv',40),
  ('make','ups','Numeric',50),('make','inverter','Luminous',10),('make','inverter','Microtek',20),('make','inverter','Su-Kam',30),
  ('make','battery','Exide',10),('make','battery','Amaron',20),('make','battery','Luminous',30),('make','battery','Okaya',40),
  -- faults
  ('fault','ac','Not cooling',10),('fault','ac','Low cooling',20),('fault','ac','Water leakage',30),('fault','ac','Noise / vibration',40),
  ('fault','ac','Not starting',50),('fault','ac','Gas leakage',60),('fault','ac','Remote not working',70),('fault','ac','Tripping',80),
  ('fault','ups','No output',10),('fault','ups','Low backup',20),('fault','ups','Beeping / alarm',30),('fault','ups','Overload',40),
  ('fault','ups','Not charging',50),('fault','ups','Display not working',60),
  ('fault','inverter','No backup',10),('fault','inverter','Not charging',20),('fault','inverter','Overload',30),('fault','inverter','Beeping',40),
  ('fault','battery','Low backup',10),('fault','battery','Swollen / leaking',20),('fault','battery','Not holding charge',30),('fault','battery','Low water level',40),
  ('fault',null,'Physical damage',900),('fault',null,'Routine check (no fault)',910),
  -- work done
  ('work_done','ac','Filter cleaned',10),('work_done','ac','Indoor unit serviced',20),('work_done','ac','Outdoor unit serviced',30),
  ('work_done','ac','Gas pressure checked',40),('work_done','ac','Gas refilled',50),('work_done','ac','Drain pipe cleared',60),
  ('work_done','ac','Wiring checked',70),('work_done','ac','PCB repaired',80),
  ('work_done','ups','Input / output voltage checked',10),('work_done','ups','Battery bank checked',20),('work_done','ups','Load tested',30),
  ('work_done','ups','Fan cleaned',40),('work_done','ups','Card repaired',50),('work_done','ups','Terminals tightened',60),
  ('work_done','inverter','Output checked',10),('work_done','inverter','Charging checked',20),('work_done','inverter','Card repaired',30),
  ('work_done','battery','Voltage checked',10),('work_done','battery','Terminals cleaned',20),('work_done','battery','Distilled water topped up',30),
  ('work_done','battery','Specific gravity checked',40),('work_done','battery','Battery replaced',50),
  ('work_done',null,'General cleaning',900),('work_done',null,'Earthing checked',910),
  -- parts
  ('part','ac','Capacitor',10),('part','ac','Compressor',20),('part','ac','Fan motor',30),('part','ac','PCB',40),('part','ac','Refrigerant gas',50),
  ('part','ac','Remote',60),('part','ups','Battery',10),('part','ups','Fan',20),('part','ups','Fuse',30),('part','ups','Card / PCB',40),
  ('part','ups','MCB',50),('part','inverter','Card / PCB',10),('part','inverter','Fuse',20),('part','battery','Battery',10),
  ('part','battery','Terminal / connector',20),('part',null,'Wire / cable',900),
  -- condition after service
  ('condition',null,'Working properly',10),('condition',null,'Working – needs monitoring',20),
  ('condition',null,'Not working – part required',30),('condition',null,'Not working – replacement advised',40),
  -- hold reasons
  ('hold_reason',null,'Part not available',10),('hold_reason',null,'Needs senior technician',20),
  ('hold_reason',null,'Branch closed / no access',30),('hold_reason',null,'Waiting for bank approval',40),
  ('hold_reason',null,'Power not available',50),('hold_reason',null,'Other',90),
  -- cancel reasons
  ('cancel_reason',null,'Duplicate complaint',10),('cancel_reason',null,'Fixed by bank / not required',20),
  ('cancel_reason',null,'Not under our AMC',30),('cancel_reason',null,'Entered by mistake',40)
) as o(category, eq, label, sort)
on conflict do nothing;
