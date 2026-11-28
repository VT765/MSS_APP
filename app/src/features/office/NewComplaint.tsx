import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useReportOptions, useTechnicians, invalidateJobData } from "../../shared/lib/data";
import { EQUIPMENT, SOURCES, todayIST } from "../../shared/lib/format";
import { errorText, must, supabase } from "../../shared/lib/supabase";
import type { EquipmentType, Job, JobSource, Site } from "../../shared/lib/types";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { BranchPicker } from "../masters/BranchPicker";
import { toast } from "../../shared/ui/toast";
import { Button, Chips, ErrorBox, Field, Input, Notice, SectionTitle, Textarea, Toggle } from "../../shared/ui/ui";

export default function NewComplaint() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: techs } = useTechnicians();
  const { data: options } = useReportOptions();

  const [site, setSite] = useState<Site | null>(null);
  const [equipment, setEquipment] = useState<EquipmentType>("ac");
  const [problem, setProblem] = useState("");
  const [source, setSource] = useState<JobSource>("call");
  const [callerName, setCallerName] = useState("");
  const [callerPhone, setCallerPhone] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [tech, setTech] = useState<string | null>(null);
  const [date, setDate] = useState(todayIST());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const quick = (options ?? []).filter((o) => o.is_active && o.category === "fault" && o.equipment_type === equipment).map((o) => o.label);

  async function submit() {
    if (!site) return setErr("Tap a branch in the list to select it.");
    if (!problem.trim()) return setErr("Describe the problem.");
    setBusy(true);
    setErr(null);
    try {
      const job = (await must(
        supabase.rpc("create_complaint", {
          p_site_id: site.id,
          p_equipment: equipment,
          p_problem: problem.trim(),
          p_source: source,
          p_caller_name: callerName.trim() || null,
          p_caller_phone: callerPhone.trim() || null,
          p_priority: urgent ? "urgent" : "normal",
          p_technician_id: tech,
          p_scheduled_date: tech ? date : null,
        }),
      )) as Job;
      invalidateJobData(qc);
      toast(`Complaint ${job.job_number} registered${tech ? " and assigned" : ""}`);
      navigate(`/o/jobs/${job.id}`, { replace: true });
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar back title="New complaint" subtitle="Taken on call / WhatsApp" />
      <Page className="space-y-4">
        <Field label="Branch / ATM" required>
          <BranchPicker
            value={site?.id ?? null}
            onChange={(s) => {
              setSite(s);
              if (s && !callerName && s.bm_name) setCallerName(s.bm_name);
              if (s && !callerPhone && s.bm_phone) setCallerPhone(s.bm_phone);
            }}
          />
        </Field>

        <Field label="Equipment" required>
          <Chips options={EQUIPMENT.map((e) => ({ value: e.value, label: e.label }))} value={equipment} onChange={setEquipment} />
        </Field>

        <Field label="Problem" required>
          <Textarea value={problem} onChange={(e) => setProblem(e.target.value)} placeholder="What did the branch say? You can paste the WhatsApp message." />
        </Field>
        {quick.length > 0 && (
          <div className="-mt-2 flex flex-wrap gap-1.5">
            {quick.map((qx) => (
              <button key={qx} onClick={() => setProblem(problem ? `${problem.trim()}, ${qx.toLowerCase()}` : qx)} className="rounded-full border border-ink-line px-2.5 py-1 text-xs">
                + {qx}
              </button>
            ))}
          </div>
        )}

        <Field label="Received by">
          <Chips options={SOURCES.slice(0, 4).map((s) => ({ value: s.value, label: s.label }))} value={source} onChange={setSource} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Caller name">
            <Input value={callerName} onChange={(e) => setCallerName(e.target.value)} />
          </Field>
          <Field label="Caller phone">
            <Input inputMode="tel" value={callerPhone} onChange={(e) => setCallerPhone(e.target.value)} />
          </Field>
        </div>
        <Toggle checked={urgent} onChange={setUrgent} label="Urgent (ATM down, server room AC …)" />

        <SectionTitle>Assign now (optional)</SectionTitle>
        {(techs ?? []).length === 0 ? (
          <Notice>No technicians yet. You can assign later.</Notice>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {techs!.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTech(tech === t.id ? null : t.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${tech === t.id ? "border-brand bg-brand text-white" : "border-ink-line"}`}
                >
                  {t.full_name}
                  {t.area && <span className="opacity-70"> · {t.area}</span>}
                </button>
              ))}
            </div>
            {tech && (
              <Field label="For date">
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
            )}
          </>
        )}

        {err && <ErrorBox message={err} />}
        <Button full loading={busy} onClick={submit}>
          {tech ? "Save and assign" : "Save complaint"}
        </Button>
      </Page>
    </>
  );
}
