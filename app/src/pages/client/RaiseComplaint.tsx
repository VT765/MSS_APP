import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AirVent, BatteryFull, Camera, CheckCircle2, MoreHorizontal, PlugZap, Zap, type LucideIcon } from "lucide-react";
import { supabase, errorText } from "../../lib/supabase";
import { uploadJobPhoto } from "../../lib/device";
import type { EquipmentType, Job } from "../../lib/types";
import { EQUIPMENT } from "../../lib/format";
import { Page, TopBar } from "../../components/AppShell";
import { Button, ErrorBox } from "../../components/ui";

const ICONS: Record<EquipmentType, LucideIcon> = { ac: AirVent, ups: PlugZap, inverter: Zap, battery: BatteryFull, other: MoreHorizontal };

const QUICK_PROBLEMS: Record<EquipmentType, string[]> = {
  ac: ["Not cooling", "Water leaking", "Not starting", "Making noise"],
  ups: ["No backup", "Beeping / alarm", "Not starting", "Overload"],
  inverter: ["No backup", "Not charging", "Beeping / alarm", "Not starting"],
  battery: ["Low backup", "Swelling / leakage", "Not charging"],
  other: [],
};

export default function RaiseComplaint() {
  const [equipment, setEquipment] = useState<EquipmentType | null>(null);
  const [problem, setProblem] = useState("");
  const [phone, setPhone] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Job | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function submit() {
    if (!equipment || !problem.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { data, error } = await supabase.rpc("raise_complaint", {
        p_equipment: equipment,
        p_problem: problem.trim(),
        p_contact_phone: phone.trim() || null,
      });
      if (error) throw error;
      const job = data as Job;
      if (photo) {
        try {
          await uploadJobPhoto(job.id, "problem", photo);
        } catch {
          /* complaint is saved; photo can be added later from the complaint screen */
        }
      }
      setDone(job);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <>
        <TopBar title="Complaint submitted" />
        <Page>
          <div className="flex flex-col items-center py-10 text-center">
            <CheckCircle2 className="h-16 w-16 text-brand" strokeWidth={1.5} />
            <p className="mt-4 text-sm text-ink-muted">Your complaint number</p>
            <p className="mt-1 text-2xl font-bold">{done.job_number}</p>
            <p className="mt-3 max-w-xs text-sm text-ink-muted">Our office has been notified. You will see updates as a technician is assigned and on the way.</p>
          </div>
          <Link to={`/c/jobs/${done.id}`}><Button full>Track complaint</Button></Link>
          <Link to="/c" className="mt-2 block"><Button full variant="ghost">Back to home</Button></Link>
        </Page>
      </>
    );
  }

  return (
    <>
      <TopBar title="Raise complaint" back />
      <Page>
        <p className="label">1. Which equipment has a problem?</p>
        <div className="grid grid-cols-3 gap-2">
          {EQUIPMENT.map(({ value, label }) => {
            const Icon = ICONS[value];
            const active = equipment === value;
            return (
              <button
                key={value}
                onClick={() => setEquipment(value)}
                className={`flex flex-col items-center gap-1.5 rounded border py-4 text-sm font-semibold ${active ? "border-brand bg-brand text-white" : "border-ink-line bg-white text-ink"}`}
              >
                <Icon className="h-6 w-6" strokeWidth={1.6} />
                {label}
              </button>
            );
          })}
        </div>

        {equipment && (
          <div className="mt-6 space-y-5">
            <div>
              <label className="label" htmlFor="problem">2. What is the problem?</label>
              {QUICK_PROBLEMS[equipment].length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2">
                  {QUICK_PROBLEMS[equipment].map((p) => (
                    <button key={p} onClick={() => setProblem(p)} className={`rounded-full border px-3 py-1 text-sm ${problem === p ? "border-brand bg-brand-tint text-brand" : "border-ink-line"}`}>
                      {p}
                    </button>
                  ))}
                </div>
              )}
              <textarea id="problem" className="input min-h-[90px]" placeholder="Describe the problem in short" value={problem} onChange={(e) => setProblem(e.target.value)} />
            </div>

            <div>
              <p className="label">Photo (optional)</p>
              <button onClick={() => fileInput.current?.click()} className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-brand/50 bg-brand-tint/50 py-4 text-sm font-semibold text-brand">
                <Camera className="h-5 w-5" /> {photo ? `Photo added – ${photo.name.slice(0, 20)}` : "Add photo"}
              </button>
              <input ref={fileInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            </div>

            <div>
              <label className="label" htmlFor="phone">Contact mobile (optional)</label>
              <input id="phone" type="tel" inputMode="tel" className="input" placeholder="98XXX XXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>

            {error && <ErrorBox message={error} />}
            <Button full className="h-12" onClick={submit} loading={busy} disabled={!problem.trim()}>Submit complaint</Button>
          </div>
        )}
      </Page>
    </>
  );
}
