# Default report lists. Each entry: (category, equipment or None, [labels]); sort order follows list order.
L = []
def add(cat, eq, labels, start=100, step=10):
    for i, l in enumerate(labels):
        L.append((cat, eq, l, start + i * step))

# ---------- makes ----------
add("make", "ac", ["Voltas", "Daikin", "Blue Star", "LG", "Carrier", "Hitachi", "Samsung", "Lloyd", "Panasonic", "O General", "Godrej",
                   "Whirlpool", "Haier", "Mitsubishi Electric", "Toshiba", "IFB", "Midea", "Cruise", "Sharp"], start=10)
add("make", "ups", ["APC", "Microtek", "Luminous", "Emerson / Vertiv", "Numeric", "Delta", "Eaton", "Su-Kam", "Uniline",
                    "Consul Neowatt", "Hykon", "Fuji Electric", "Socomec", "Riello", "Keor (Legrand)", "V-Guard", "Intex", "iBall"], start=10)
add("make", "inverter", ["Luminous", "Microtek", "Su-Kam", "V-Guard", "Livguard", "Exide", "Okaya", "Genus", "Amaron", "Usha", "Havells"], start=10)
add("make", "battery", ["Exide", "Amaron", "Luminous", "Okaya", "Livguard", "Microtek", "SF Sonic", "Rocket", "Global Yuasa",
                        "Panasonic", "CSB", "HBL", "Base", "Tata Green", "Su-Kam", "Coslight", "Leoch"], start=10)
add("make", "stabilizer", ["V-Guard", "Microtek", "Everest", "Bluebird", "Servokon", "Usha Shriram", "Luminous", "Logicstat", "Monarch",
                           "Aulten", "Livguard", "Purevolt"], start=10)

# ---------- capacity ----------
add("capacity", "ac", ["0.75 Ton", "1 Ton", "1.5 Ton", "2 Ton", "2.5 Ton", "3 Ton", "4 Ton", "5.5 Ton", "8.5 Ton", "11 Ton"], start=10)
add("capacity", "ups", ["600 VA", "1 kVA", "2 kVA", "3 kVA", "5 kVA", "6 kVA", "7.5 kVA", "10 kVA", "15 kVA", "20 kVA", "30 kVA",
                        "40 kVA", "60 kVA", "80 kVA", "100 kVA"], start=10)
add("capacity", "inverter", ["600 VA", "900 VA", "1100 VA", "1500 VA", "2 kVA", "2.5 kVA", "3.5 kVA", "5 kVA", "7.5 kVA", "10 kVA"], start=10)
add("capacity", "battery", ["7 Ah", "12 Ah", "26 Ah", "42 Ah", "65 Ah", "75 Ah", "100 Ah", "120 Ah", "150 Ah", "180 Ah", "200 Ah",
                            "220 Ah", "250 Ah"], start=10)
add("capacity", "stabilizer", ["1 kVA", "2 kVA", "3 kVA", "4 kVA", "5 kVA", "7.5 kVA", "10 kVA", "15 kVA", "20 kVA", "30 kVA",
                               "45 kVA", "60 kVA"], start=10)

# ---------- where the unit is (all equipment) ----------
add("location", None, ["Banking hall", "Branch Manager cabin", "Officer cabin", "Cash cabin", "Strong room", "Locker room", "Server room",
                       "UPS / battery room", "Electrical room", "ATM lobby", "ATM back room", "Record room", "Conference room",
                       "Pantry", "Ground floor", "First floor", "Terrace (outdoor unit)", "Outside wall (outdoor unit)"], start=10)

# ---------- faults ----------
add("fault", "ac", ["Ice on coil / pipes", "Outdoor unit not running", "Compressor not starting", "Indoor fan not working",
                    "Outdoor fan not working", "Error code on display", "Frequent on / off", "Low air flow", "Swing not working",
                    "Bad smell", "Burnt wiring / smell", "Drain pipe blocked", "High current / MCB tripping", "Low voltage cut-off",
                    "Indoor unit dripping", "Sensor / thermostat fault", "Not responding to remote"], start=100)
add("fault", "ups", ["No backup", "Shuts down on power cut", "Battery fault / low battery alarm", "Stuck on bypass",
                     "Output voltage high / low", "Input MCB tripping", "Over temperature", "Fan not working", "Burning smell",
                     "Not switching on", "Charger fault", "SNMP / monitoring not working", "Restarts frequently"], start=100)
add("fault", "inverter", ["Low backup", "No output", "Not switching on", "Output voltage high / low", "Mains not changing over",
                          "Fan noise", "Display not working", "Short circuit trip", "Overheating", "Battery reverse connection"], start=100)
add("fault", "battery", ["Terminal corrosion", "Dead cell", "Overheating", "Low voltage", "Acid leakage", "Cracked case",
                         "Bulging (SMF)", "Mismatched batteries in bank", "Old / expired"], start=100)
add("fault", "stabilizer", ["No output", "Output voltage high / low", "Not boosting at low voltage", "Relay chattering / noise",
                            "Tripping", "Display not working", "Burnt smell", "Time delay not working", "Servo motor stuck",
                            "Overheating"], start=10)
add("fault", None, ["Power supply issue at site", "Earthing issue at site", "Voltage fluctuation at site", "Rodent damage"], start=920)

# ---------- work done ----------
add("work_done", "ac", ["Indoor coil jet-washed", "Outdoor coil jet-washed", "Gas charged (full)", "Gas topped up", "Leak found and brazed",
                        "Capacitor replaced", "Fan motor replaced", "Compressor replaced", "PCB replaced", "Sensor replaced",
                        "Remote / batteries replaced", "Contactor replaced", "Drain line flushed", "Blower cleaned",
                        "Electrical connections tightened", "Voltage and current checked", "Cooling tested – OK",
                        "Unit re-installed / shifted", "Stand / bracket fixed", "Full PM service done"], start=100)
add("work_done", "ups", ["Dust cleaned (blower)", "Backup test done", "Bypass test done", "Battery voltage checked (each)",
                         "Battery replaced", "Fan replaced", "Fuse replaced", "Capacitor replaced", "Charger checked",
                         "Settings / firmware checked", "Earthing checked", "Connections tightened", "Alarm log checked",
                         "Full PM service done"], start=100)
add("work_done", "inverter", ["Battery voltage checked", "Backup test done", "Terminals cleaned and tightened", "Distilled water topped up",
                              "Fan replaced", "Fuse replaced", "MCB replaced", "Wiring checked", "Changeover tested",
                              "Full PM service done"], start=100)
add("work_done", "battery", ["Petroleum jelly applied", "Load / discharge test done", "Connectors / links replaced", "Rack cleaned",
                             "Each battery voltage recorded", "Water level checked", "Old battery taken back"], start=100)
add("work_done", "stabilizer", ["Input / output voltage checked", "Relay replaced", "Card replaced", "Voltage calibrated",
                                "Connections tightened", "Carbon brush replaced (servo)", "Servo motor replaced", "Cleaning done",
                                "Load tested", "Full PM service done"], start=10)

# ---------- parts ----------
add("part", "ac", ["Run capacitor", "Fan capacitor", "Indoor fan motor", "Outdoor fan motor", "Gas R32 (kg)", "Gas R410A (kg)",
                   "Gas R22 (kg)", "Copper pipe (ft)", "Drain pipe", "Insulation tape", "Contactor", "Room / coil sensor",
                   "Air filter", "Blower wheel", "Swing motor", "Relay", "Stand / bracket"], start=100)
add("part", "ups", ["SMF battery 12V 7Ah", "SMF battery 12V 26Ah", "SMF battery 12V 42Ah", "SMF battery 12V 65Ah", "SMF battery 12V 100Ah",
                    "Cooling fan", "Capacitor", "Relay", "IGBT / MOSFET", "Display / LCD", "SNMP card", "Battery cable / link"], start=100)
add("part", "inverter", ["Tubular battery 150Ah", "Tubular battery 200Ah", "Cooling fan", "MCB", "Relay", "MOSFET", "Transformer",
                         "Battery cable"], start=100)
add("part", "battery", ["SMF battery 12V 26Ah", "SMF battery 12V 42Ah", "SMF battery 12V 65Ah", "SMF battery 12V 100Ah",
                        "Tubular battery 150Ah", "Tubular battery 200Ah", "Battery link", "Distilled water (L)", "Battery rack"], start=100)
add("part", "stabilizer", ["Relay", "Control card", "Carbon brush", "Servo motor", "Display / meter", "MCB", "Fuse"], start=10)
add("part", None, ["MCB", "Fuse", "Lugs / thimbles", "Cable ties", "Screws / fasteners"], start=910)

# ---------- condition ----------
add("condition", None, ["Working – temporary repair done", "Not working – beyond economical repair", "Switched off on bank's request"], start=50)

# ---------- ready-made remarks ----------
add("remark", None, ["Work done in presence of branch staff.", "Area cleaned after work.",
                     "Advised to keep the AC filter clean every month.", "Advised to switch off AC when the branch closes.",
                     "Battery bank is old; replacement advised.", "Voltage fluctuation at site; stabilizer advised.",
                     "Earthing at site is not proper; please get it checked by the bank's electrician.",
                     "Part required; quotation will be sent.", "Part ordered; job will be completed on delivery.",
                     "Equipment is old; replacement recommended.", "Next PM visit as per AMC schedule.",
                     "Branch informed about the condition of the equipment.", "Load on UPS is high; please reduce the load.",
                     "Please do not run the AC on full load 24 hours."], start=10)

# ---------- who signs ----------
add("designation", None, ["Branch Manager", "Deputy Branch Manager", "Chief Manager", "Branch Head", "Assistant Manager",
                          "Branch Operations Manager", "Officer", "Cashier", "Associate / Clerk", "ATM Custodian"], start=10)

# ---------- hold / cancel reasons ----------
add("hold_reason", None, ["Part ordered – waiting for delivery", "Key holder not available", "Gas cylinder required",
                          "Ladder / scaffolding needed", "Quotation sent – waiting for bank", "Bank holiday / branch closed early",
                          "Outdoor unit not reachable"], start=51, step=5)  # before the existing "Other" (90)
add("cancel_reason", None, ["Withdrawn by branch", "Wrong branch selected", "Equipment replaced by bank", "Under other vendor's warranty"], start=50)

def q(s): return "'" + s.replace("'", "''") + "'"
rows = ",\n  ".join(f"({q(c)},{q(e) if e else 'null'},{q(l)},{n})" for c, e, l, n in L)
sql = f"""insert into public.report_options (company_id, category, equipment_type, label, sort_order)
select c.id, o.category::public.option_category, o.eq::public.equipment_type, o.label, o.sort
from public.companies c
cross join (values
  {rows}
) as o(category, eq, label, sort)
where c.id = '00000000-0000-4000-8000-000000000001'
-- skip anything the company already has (also when only the capital letters differ)
and not exists (
  select 1 from public.report_options x
  where x.company_id = c.id and x.category = o.category::public.option_category
    and x.equipment_type is not distinct from o.eq::public.equipment_type and lower(x.label) = lower(o.label)
)
on conflict do nothing;
"""
import sys, collections
open(sys.argv[1], "w").write(sql)
cnt = collections.Counter(c for c, *_ in L)
print(len(L), dict(cnt))
dups = [k for k, v in collections.Counter((c, e, l.lower()) for c, e, l, _ in L).items() if v > 1]
print("duplicates:", dups)
