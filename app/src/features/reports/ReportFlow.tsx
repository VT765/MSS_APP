import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, FileText, Plus, Share2, Trash2 } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { useCompany, useEquipment, useJob, useJobReports, useReportOptions } from "../../shared/lib/data";
import { EQUIPMENT, RESULTS, equipmentLabel } from "../../shared/lib/format";
import { downloadBlob, errorText } from "../../shared/lib/supabase";
import { getPosition, newId, openBlob, sha256Hex, shareFile } from "../../shared/lib/device";
import type { EquipmentType, Job, PartUsed, ReportItem, ReportOption, ReportResult } from "../../shared/lib/types";
import { enqueue, saveBlob, usePendingFor } from "../../shared/offline/outbox";
import { buildReportPdf, reportSummary, type ReportPdfInput } from "../../shared/pdf/reportPdf";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { Button, Chips, ErrorBox, Field, Input, MultiChips, Notice, SectionTitle, Select, Spinner, Textarea } from "../../shared/ui/ui";
import { SignaturePad, type SignaturePadHandle } from "./SignaturePad";
import { localPdfKey, reportFileName } from "./reportFiles";
import { effectiveStatus } from "../jobs/actions";

type Step = "form" | "review" | "sign" | "done";
const DESIGNATIONS = ["Branch Manager", "Deputy Branch Manager", "Branch Head", "Officer in charge"];

const optionsFor = (opts: ReportOption[] | undefined, cat: ReportOption["category"], type?: EquipmentType) =>
  (opts ?? []).filter((o) => o.is_active && o.category === cat && (!o.equipment_type || o.equipment_type === type)).map((o) => o.label);

export default function ReportFlow() {
  const { id } = useParams();
  const { data: job, isLoading } = useJob(id);
  if (isLoading) return <Spinner />;
  if (!job) return <Page><ErrorBox message="Job not found" /></Page>;
  return <ReportFlowInner job={job} />;
}

function ReportFlowInner({ job }: { job: Job }) {
  const navigate = useNavigate();
  const me = useMe();
  const { data: options } = useReportOptions();
  const { data: company } = useCompany();
  const { data: equipmentData, isError: equipmentFailed } = useEquipment(job.site_id);
  const equipment = equipmentData ?? (equipmentFailed ? [] : undefined);
  const { data: reports } = useJobReports(job.id);
  const pending = usePendingFor(job.id);
  const status = effectiveStatus(job, pending);

  const [step, setStep] = useState<Step>("form");
  const [items, setItems] = useState<ReportItem[]>([]);
  const [parts, setParts] = useState<PartUsed[]>([]);
  const [result, setResult] = useState<ReportResult>("fixed");
  const [remarks, setRemarks] = useState("");
  const [bmName, setBmName] = useState(job.bm_name ?? "");
  const [bmDesignation, setBmDesignation] = useState("Branch Manager");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signed, setSigned] = useState(false);
  const [pdf, setPdf] = useState<Blob | null>(null);
  const sigRef = useRef<SignaturePadHandle>(null);
  const version = (reports?.[0]?.version ?? 0) + 1;

  // Start with the machines we know about: the complaint's equipment, or the site's list for PM visits
  useEffect(() => {
    if (items.length) return;
    if (job.job_type === "complaint" && job.equipment_type) {
      const known = equipment?.find((e) => e.equipment_type === job.equipment_type && e.is_active);
      setItems([{ equipment_type: job.equipment_type, make: known?.make ?? "", model: known?.model ?? "", capacity: known?.capacity ?? "", serial_no: known?.serial_no ?? "", quantity: 1, faults: [], work_done: [] }]);
    } else if (equipment && equipment.length) {
      setItems(
        equipment
          .filter((e) => e.is_active)
          .map((e) => ({ equipment_type: e.equipment_type, make: e.make ?? "", model: e.model ?? "", capacity: e.capacity ?? "", serial_no: e.serial_no ?? "", quantity: e.quantity, faults: [], work_done: [] })),
      );
    } else if (equipment) {
      setItems([{ equipment_type: job.equipment_type ?? "ac", quantity: 1, faults: [], work_done: [] }]);
    }
  }, [equipment, job, items.length]);

  const partOptions = useMemo(() => [...new Set(items.flatMap((it) => optionsFor(options, "part", it.equipment_type)))], [items, options]);

  const pdfInput = (signaturePng: Uint8Array, signedAt: string, pos: { lat: number; lng: number } | null): ReportPdfInput => ({
    company: company ?? { id: job.company_id, name: "Maruti Sales & Service", short_name: null, address: null, phone: null, email: null, gstin: null, logo_path: null, report_footer: null },
    logo: null,
    job,
    version,
    items,
    parts,
    result,
    remarks: remarks.trim(),
    technicianName: job.technician_name ?? me.full_name,
    bmName: bmName.trim(),
    bmDesignation,
    signaturePng,
    signedAt,
    signedLat: pos?.lat ?? null,
    signedLng: pos?.lng ?? null,
    reachedAt: job.reached_at ?? pending.find((p) => p.status === "reached")?.createdAt ?? null,
  });

  const validate = () => {
    if (!items.length) return "Add at least one machine.";
    for (const it of items) if (!it.work_done.length) return `Choose the work done for ${equipmentLabel(it.equipment_type)}.`;
    if (!bmName.trim()) return "Enter the Branch Manager's name.";
    return null;
  };

  async function finish() {
    setBusy(true);
    setErr(null);
    try {
      const sigBlob = await sigRef.current!.toPng();
      const sigBytes = new Uint8Array(await sigBlob.arrayBuffer());
      const signedAt = new Date().toISOString();
      const pos = await getPosition(8000);

      const input = pdfInput(sigBytes, signedAt, pos);
      if (company?.logo_path) {
        try {
          const b = await downloadBlob("company-assets", company.logo_path);
          input.logo = { bytes: new Uint8Array(await b.arrayBuffer()), type: b.type.includes("png") ? "png" : "jpg" };
        } catch {
          /* offline: report without logo */
        }
      }
      const bytes = await buildReportPdf(input);
      const pdfBlob = new Blob([bytes], { type: "application/pdf" });
      const sha = await sha256Hex(bytes);

      const ref = newId();
      const base = `${job.company_id}/${job.id}`;
      const sigPath = `${base}/signature-${ref}.png`;
      const pdfPath = `${base}/report-v${version}-${ref}.pdf`;
      await saveBlob(`${ref}-sig`, sigBlob);
      await saveBlob(`${ref}-pdf`, pdfBlob);
      await saveBlob(localPdfKey(job.id, version), pdfBlob); // kept on the phone for re-sharing

      await enqueue({
        id: ref,
        jobId: job.id,
        label: `Signed report – ${job.job_number}`,
        status: "completed",
        steps: [
          { kind: "upload", bucket: "job-files", path: sigPath, blobKey: `${ref}-sig`, contentType: "image/png" },
          {
            kind: "rpc",
            fn: "submit_report",
            saveAs: "reportId",
            args: {
              p_job_id: job.id,
              p_signature_path: sigPath,
              p_client_ref: ref,
              p_report: {
                // leave out blank fields instead of saving empty text
                items: items.map((it) => Object.fromEntries(Object.entries(it).filter(([, v]) => !(typeof v === "string" && !v.trim())))),
                parts_replaced: parts,
                result,
                remarks: remarks.trim() || null,
                bm_name: bmName.trim(),
                bm_designation: bmDesignation,
                signed_at: signedAt,
                signed_lat: pos?.lat ?? null,
                signed_lng: pos?.lng ?? null,
              },
            },
          },
          { kind: "upload", bucket: "job-files", path: pdfPath, blobKey: `${ref}-pdf`, contentType: "application/pdf" },
          { kind: "rpc", fn: "set_report_pdf", args: { p_report_id: "{{reportId}}", p_pdf_path: pdfPath, p_sha256: sha } },
        ],
      });
      setPdf(pdfBlob);
      setStep("done");
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!["reached", "resolved"].includes(status) && step !== "done") {
    return (
      <>
        <TopBar back title="Service report" subtitle={job.job_number} />
        <Page>
          <Notice tone="warn">Tap “Reached site” on the job first. The report can be made once you are at the branch.</Notice>
        </Page>
      </>
    );
  }

  if (step === "done" && pdf) {
    return (
      <>
        <TopBar title="Report ready" subtitle={job.job_number} />
        <Page className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto mt-6 h-16 w-16 text-brand" />
          <div>
            <h2 className="text-xl font-semibold">Job completed</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Signed by {bmName}. {navigator.onLine ? "Uploading to the office now." : "Saved on the phone – it will upload when signal returns."}
            </p>
          </div>
          <Button full onClick={() => shareFile(pdf, reportFileName(job, version), `Service report ${job.job_number} – ${job.bank_code} ${job.site_name}`)}>
            <Share2 className="h-5 w-5" /> Share PDF on WhatsApp
          </Button>
          <Button full variant="secondary" onClick={() => openBlob(pdf)}>
            <FileText className="h-5 w-5" /> View PDF
          </Button>
          <Button full variant="ghost" onClick={() => navigate(me.role === "technician" ? "/t" : `/o/jobs/${job.id}`, { replace: true })}>
            Next job
          </Button>
        </Page>
      </>
    );
  }

  if (step === "sign") {
    return (
      <>
        <TopBar back title="Branch Manager signature" subtitle={job.job_number} right={<Button small variant="ghost" onClick={() => setStep("review")}>Back</Button>} />
        <Page className="space-y-4">
          <div className="card p-4 text-sm">
            <p className="text-ink-muted">Please hand the phone to the Branch Manager.</p>
            <p className="mt-2 text-ink">
              I confirm that the work described in this report was carried out at <b>{job.bank_code} {job.site_name}</b> to my satisfaction.
            </p>
          </div>
          <SignaturePad ref={sigRef} onChange={(e) => setSigned(!e)} />
          <div className="flex items-center justify-between text-sm">
            <div>
              <div className="font-semibold">{bmName}</div>
              <div className="text-ink-muted">{bmDesignation}</div>
            </div>
            <Button small variant="ghost" onClick={() => sigRef.current?.clear()}>
              Clear
            </Button>
          </div>
          {err && <ErrorBox message={err} />}
          <Button full disabled={!signed} loading={busy} onClick={finish}>
            Sign and complete
          </Button>
          <p className="text-center text-xs text-ink-muted">Time and location of signing are added to the report.</p>
        </Page>
      </>
    );
  }

  if (step === "review") {
    const preview = reportSummary(pdfInput(new Uint8Array(), new Date().toISOString(), null));
    return (
      <>
        <TopBar back title="Check report" subtitle={job.job_number} right={<Button small variant="ghost" onClick={() => setStep("form")}>Edit</Button>} />
        <Page className="space-y-4">
          <div className="card p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-brand">Service summary</div>
            <p className="mt-2 text-[15px] leading-relaxed text-ink">{preview}</p>
            {remarks.trim() && <p className="mt-2 text-sm text-ink-muted">Remarks: {remarks.trim()}</p>}
          </div>
          <div className="card divide-y divide-ink-line">
            {items.map((it, i) => (
              <div key={i} className="p-3 text-sm">
                <div className="font-semibold">
                  {equipmentLabel(it.equipment_type)}
                  {it.quantity && it.quantity > 1 ? ` × ${it.quantity}` : ""} {it.make && `· ${it.make}`}
                </div>
                <div className="text-ink-muted">Work: {it.work_done.join(", ")}</div>
                {it.condition && <div className="text-ink-muted">After service: {it.condition}</div>}
              </div>
            ))}
          </div>
          <Button full onClick={() => setStep("sign")}>
            Ask BM to sign
          </Button>
        </Page>
      </>
    );
  }

  return (
    <>
      <TopBar back title="Service report" subtitle={`${job.job_number} · ${job.bank_code} ${job.site_name}`} />
      <Page className="space-y-2">
        {version > 1 && <Notice>This will be version {version} of the report. The earlier signed version is kept.</Notice>}

        <SectionTitle
          action={
            <Button small variant="ghost" onClick={() => setItems([...items, { equipment_type: items[0]?.equipment_type ?? "ac", quantity: 1, faults: [], work_done: [] }])}>
              <Plus className="h-4 w-4" /> Add machine
            </Button>
          }
        >
          Equipment checked
        </SectionTitle>
        {items.length === 0 && <Spinner label="Loading branch equipment…" />}
        {items.map((it, i) => (
          <ItemEditor
            key={i}
            item={it}
            options={options}
            onChange={(n) => setItems(items.map((x, j) => (j === i ? n : x)))}
            onRemove={items.length > 1 ? () => setItems(items.filter((_, j) => j !== i)) : undefined}
          />
        ))}

        <SectionTitle>Parts replaced</SectionTitle>
        <PartsEditor parts={parts} options={partOptions} onChange={setParts} />

        <SectionTitle>Result</SectionTitle>
        <Chips options={RESULTS.map((r) => ({ value: r.value, label: r.label }))} value={result} onChange={setResult} />
        <Field label="Remarks (optional)">
          <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Anything the bank should know" />
        </Field>

        <SectionTitle>Signing by</SectionTitle>
        <div className="space-y-3">
          <Field label="Branch Manager name" required>
            <Input value={bmName} onChange={(e) => setBmName(e.target.value)} placeholder="Full name" />
          </Field>
          <Field label="Designation">
            <Select value={bmDesignation} onChange={(e) => setBmDesignation(e.target.value)}>
              {DESIGNATIONS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </Select>
          </Field>
        </div>

        {err && <ErrorBox message={err} />}
        <div className="pt-4">
          <Button
            full
            onClick={() => {
              const v = validate();
              setErr(v);
              if (!v) setStep("review");
            }}
          >
            Review report
          </Button>
        </div>
      </Page>
    </>
  );
}

function ItemEditor({ item, options, onChange, onRemove }: { item: ReportItem; options: ReportOption[] | undefined; onChange: (i: ReportItem) => void; onRemove?: () => void }) {
  const t = item.equipment_type;
  const makes = optionsFor(options, "make", t);
  const faults = optionsFor(options, "fault", t);
  const work = optionsFor(options, "work_done", t);
  const conditions = optionsFor(options, "condition", t);
  const [otherFault, setOtherFault] = useState("");
  const [otherWork, setOtherWork] = useState("");
  const set = (p: Partial<ReportItem>) => onChange({ ...item, ...p });

  return (
    <div className="card mb-3 space-y-3 p-3">
      <div className="flex items-center gap-2">
        <Select value={t} onChange={(e) => set({ equipment_type: e.target.value as EquipmentType, faults: [], work_done: [], make: "" })} className="font-semibold">
          {EQUIPMENT.map((e) => (
            <option key={e.value} value={e.value}>{e.label}</option>
          ))}
        </Select>
        <Input type="number" min={1} value={item.quantity ?? 1} onChange={(e) => set({ quantity: Math.max(1, Number(e.target.value) || 1) })} className="w-20" aria-label="Quantity" />
        {onRemove && (
          <button onClick={onRemove} className="rounded p-2 text-ink-muted" aria-label="Remove machine">
            <Trash2 className="h-5 w-5" />
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Input list={`makes-${t}`} value={item.make ?? ""} onChange={(e) => set({ make: e.target.value })} placeholder="Make" />
          <datalist id={`makes-${t}`}>
            {makes.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <Input value={item.model ?? ""} onChange={(e) => set({ model: e.target.value })} placeholder="Model" />
        <Input value={item.capacity ?? ""} onChange={(e) => set({ capacity: e.target.value })} placeholder="Capacity (1.5 Ton, 5 kVA)" />
        <Input value={item.serial_no ?? ""} onChange={(e) => set({ serial_no: e.target.value })} placeholder="Serial no." />
      </div>
      <div>
        <div className="label">Fault found</div>
        <MultiChips options={[...new Set([...faults, ...item.faults])]} value={item.faults} onChange={(v) => set({ faults: v })} />
        <AddOther value={otherFault} setValue={setOtherFault} onAdd={(v) => set({ faults: [...item.faults, v] })} />
      </div>
      <div>
        <div className="label">Work done *</div>
        <MultiChips options={[...new Set([...work, ...item.work_done])]} value={item.work_done} onChange={(v) => set({ work_done: v })} />
        <AddOther value={otherWork} setValue={setOtherWork} onAdd={(v) => set({ work_done: [...item.work_done, v] })} />
      </div>
      <div>
        <div className="label">Condition after service</div>
        <div className="flex flex-wrap gap-2">
          {conditions.map((c) => (
            <button
              key={c}
              onClick={() => set({ condition: item.condition === c ? undefined : c })}
              className={`rounded-full border px-3 py-1.5 text-sm ${item.condition === c ? "border-brand bg-brand text-white" : "border-ink-line"}`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function AddOther({ value, setValue, onAdd }: { value: string; setValue: (v: string) => void; onAdd: (v: string) => void }) {
  return (
    <div className="mt-2 flex gap-2">
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Other (type)" className="py-2" />
      <Button
        small
        variant="secondary"
        disabled={!value.trim()}
        onClick={() => {
          onAdd(value.trim());
          setValue("");
        }}
      >
        Add
      </Button>
    </div>
  );
}

function PartsEditor({ parts, options, onChange }: { parts: PartUsed[]; options: string[]; onChange: (p: PartUsed[]) => void }) {
  const [custom, setCustom] = useState("");
  const has = (n: string) => parts.some((p) => p.name === n);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o}
            onClick={() => onChange(has(o) ? parts.filter((p) => p.name !== o) : [...parts, { name: o, qty: 1 }])}
            className={`rounded-full border px-3 py-1.5 text-sm ${has(o) ? "border-brand bg-brand text-white" : "border-ink-line"}`}
          >
            {o}
          </button>
        ))}
      </div>
      <AddOther value={custom} setValue={setCustom} onAdd={(v) => !has(v) && onChange([...parts, { name: v, qty: 1 }])} />
      {parts.length === 0 && <p className="text-sm text-ink-muted">No parts replaced.</p>}
      {parts.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="flex-1 text-sm font-medium">{p.name}</span>
          <Input type="number" min={1} value={p.qty} onChange={(e) => onChange(parts.map((x) => (x.name === p.name ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)))} className="w-20" aria-label={`${p.name} quantity`} />
          <button onClick={() => onChange(parts.filter((x) => x.name !== p.name))} className="rounded p-2 text-ink-muted" aria-label={`Remove ${p.name}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
