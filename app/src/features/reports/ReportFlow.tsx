import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CheckCircle2, ChevronDown, ChevronUp, Copy, FileText, Minus, Plus, Share2, Trash2 } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { useCompany, useEquipment, useJob, useJobReports, useReportOptions } from "../../shared/lib/data";
import { EQUIPMENT, RESULTS, equipmentLabel } from "../../shared/lib/format";
import { downloadBlob, errorText } from "../../shared/lib/supabase";
import { getPosition, newId, sha256Hex, shareFile } from "../../shared/lib/device";
import { PdfViewer } from "../../shared/ui/PdfViewer";
import { haptic, toast } from "../../shared/ui/toast";
import type { EquipmentType, Job, PartUsed, ReportItem, ReportOption, ReportResult } from "../../shared/lib/types";
import { enqueue, saveBlob, usePendingFor } from "../../shared/offline/outbox";
import { buildReportPdf, reportSummary, type ReportPdfInput } from "../../shared/pdf/reportPdf";
import { Page, Steps, StickyActions, TopBar } from "../../shared/ui/AppShell";
import { Button, Chips, ErrorBox, Field, Input, MultiChips, Notice, Pill, SectionTitle, Select, Spinner, Textarea } from "../../shared/ui/ui";
import { ChipPicker, PickField, PickSheet } from "../../shared/ui/pick";
import { EQUIPMENT_SPEC, readingsText } from "../../shared/lib/equipmentSpec";
import { SignaturePad, type SignaturePadHandle } from "./SignaturePad";
import { localPdfKey, reportFileName } from "./reportFiles";
import { clearDraft, loadDraft, saveDraft } from "./reportDraft";
import { effectiveStatus } from "../jobs/actions";

type Step = "form" | "review" | "sign" | "done";
const STEP_LABELS = ["Fill details", "Check", "Sign"];
// used until the admin's Designation list has entries
const DESIGNATIONS = ["Branch Manager", "Deputy Branch Manager", "Branch Head", "Officer", "Cashier"];
const MAX_UNITS = 30;

/** One equipment type at the site, with one entry per unit (AC 1, AC 2 …) */
interface Group {
  type: EquipmentType;
  units: ReportItem[];
}
const blankUnit = (type: EquipmentType, from?: Partial<ReportItem>): ReportItem => ({
  equipment_type: type,
  make: from?.make ?? "",
  model: from?.model ?? "",
  capacity: from?.capacity ?? "",
  serial_no: "",
  quantity: 1,
  faults: [],
  work_done: [],
  readings: {},
});
const unitName = (type: EquipmentType, i: number, total: number) => `${equipmentLabel(type)}${total > 1 ? ` ${i + 1}` : ""}`;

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

  // The step lives in the address, so the phone's Back button goes one step back
  // (Sign → Check → Form) instead of throwing the whole report away.
  const [params, setParams] = useSearchParams();
  const urlStep = (params.get("step") as Step | null) ?? "form";
  const goTo = (s: Step, replace = false) => {
    setParams(s === "form" ? {} : { step: s }, { replace });
    window.scrollTo(0, 0);
  };

  // A half-filled report saved on this phone (app closed, call came in …)
  const [draft] = useState(() => loadDraft(me.id, job.id));
  const [restored, setRestored] = useState(!!draft);
  const [groups, setGroups] = useState<Group[] | null>(draft?.groups ?? null);
  const [parts, setParts] = useState<PartUsed[]>(draft?.parts ?? []);
  const [result, setResult] = useState<ReportResult>(draft?.result ?? "fixed");
  const [remarks, setRemarks] = useState(draft?.remarks ?? "");
  const [contactName, setContactName] = useState(draft?.contactName ?? job.bm_name ?? "");
  const [designation, setDesignation] = useState<string | null>(draft ? draft.designation : job.bm_name ? "Branch Manager" : null);
  const [focusUnit, setFocusUnit] = useState<{ type: EquipmentType; index: number; n: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signed, setSigned] = useState(false);
  const [pdf, setPdf] = useState<Blob | null>(null);
  const [viewing, setViewing] = useState(false);
  const sigRef = useRef<SignaturePadHandle>(null);
  const version = (reports?.[0]?.version ?? 0) + 1;
  // can't be on Check/Sign without a filled form (e.g. opened from an old link)
  const step: Step = urlStep === "done" ? (pdf ? "done" : "form") : urlStep !== "form" && !groups?.length ? "form" : urlStep;

  // Save the draft as the technician works (not after signing)
  useEffect(() => {
    if (!groups || pdf) return;
    // only keep a draft once something was actually filled in
    const filled =
      parts.length > 0 ||
      remarks.trim() !== "" ||
      groups.some((g) => g.units.some((u) => u.work_done.length || u.faults.length || u.condition || Object.values(u.readings ?? {}).some(Boolean)));
    const t = setTimeout(
      () => (filled ? saveDraft(me.id, job.id, { groups, parts, result, remarks, contactName, designation }) : clearDraft(me.id, job.id)),
      400,
    );
    return () => clearTimeout(t);
  }, [groups, parts, result, remarks, contactName, designation, pdf, me.id, job.id]);

  const startOver = () => {
    if (!confirm("Clear everything filled in this report and start again?")) return;
    clearDraft(me.id, job.id);
    setGroups(null);
    setParts([]);
    setResult("fixed");
    setRemarks("");
    setContactName(job.bm_name ?? "");
    setDesignation(job.bm_name ? "Branch Manager" : null);
    setRestored(false);
    toast("Report cleared");
  };

  // Start with what we know: the complaint's equipment, or the site's equipment list for PM visits
  useEffect(() => {
    if (groups || !equipment) return;
    const known = equipment.filter((e) => e.is_active);
    const unitsFor = (type: EquipmentType) => {
      const rows = known.filter((e) => e.equipment_type === type);
      const units = rows.flatMap((e) =>
        Array.from({ length: Math.min(e.quantity, MAX_UNITS) }, () => ({
          ...blankUnit(type, { make: e.make ?? "", model: e.model ?? "", capacity: e.capacity ?? "" }),
          serial_no: e.quantity === 1 ? e.serial_no ?? "" : "",
        })),
      );
      return units.length ? units.slice(0, MAX_UNITS) : [blankUnit(type)];
    };
    const types: EquipmentType[] =
      job.job_type === "complaint" && job.equipment_type ? [job.equipment_type] : [...new Set(known.map((e) => e.equipment_type))];
    setGroups(types.map((type) => ({ type, units: unitsFor(type) })));
  }, [equipment, job, groups]);

  // Flat list for the server and the PDF: one entry per unit
  const items: ReportItem[] = useMemo(
    () =>
      (groups ?? []).flatMap((g) =>
        g.units.map((u, i) => ({ ...u, equipment_type: g.type, quantity: 1, unit_no: g.units.length > 1 ? i + 1 : undefined })),
      ),
    [groups],
  );

  const toggleType = (type: EquipmentType) => {
    const gs = groups ?? [];
    setGroups(gs.some((g) => g.type === type) ? gs.filter((g) => g.type !== type) : [...gs, { type, units: [blankUnit(type)] }]);
  };
  const setGroup = (type: EquipmentType, units: ReportItem[]) => {
    setErr(null); // the message was about this form; hide it once they act on it
    setGroups((groups ?? []).map((g) => (g.type === type ? { ...g, units } : g)));
  };

  const remarkOptions = optionsFor(options, "remark");
  const designationOptions = (() => {
    const list = optionsFor(options, "designation");
    const base = list.length ? list : DESIGNATIONS;
    return designation && !base.includes(designation) ? [...base, designation] : base;
  })();
  const [remarkPicker, setRemarkPicker] = useState(false);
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
    bmName: contactName.trim(),
    bmDesignation: designation,
    signaturePng,
    signedAt,
    signedLat: pos?.lat ?? null,
    signedLng: pos?.lng ?? null,
    reachedAt: job.reached_at ?? pending.find((p) => p.status === "reached")?.createdAt ?? null,
  });

  const validate = (): string | null => {
    if (!groups?.length) return "Choose the equipment you worked on.";
    for (const g of groups) {
      const i = g.units.findIndex((u) => !u.work_done.length);
      if (i >= 0) {
        // open that unit and bring it into view
        setFocusUnit({ type: g.type, index: i, n: Date.now() });
        return `Choose the work done for ${unitName(g.type, i, g.units.length)}.`;
      }
    }
    if (!contactName.trim()) {
      document.getElementById("contact-name")?.focus();
      return "Enter the name of the bank's contact person who will sign.";
    }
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
                bm_name: contactName.trim(),
                bm_designation: designation,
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
      clearDraft(me.id, job.id);
      setPdf(pdfBlob);
      goTo("done", true);
      haptic(25);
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
          {status === "completed" ? (
            <Notice>This job is already completed and its report is signed. Open the job to view or share the PDF.</Notice>
          ) : (
            <Notice tone="warn">Tap “Reached site” on the job first. The report can be made once you are at the branch.</Notice>
          )}
        </Page>
      </>
    );
  }

  if (step === "done" && pdf) {
    return (
      <>
        <TopBar title="Report ready" subtitle={job.job_number} />
        <Page className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto mt-6 h-16 w-16 text-accent" />
          <div>
            <h2 className="text-xl font-semibold">Job completed</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Signed by {contactName}. {navigator.onLine ? "Uploading to the office now." : "Saved on the phone – it will upload when signal returns."}
            </p>
          </div>
          <Button full onClick={() => shareFile(pdf, reportFileName(job, version), `Service report ${job.job_number} – ${job.bank_code} ${job.site_name}`)}>
            <Share2 className="h-5 w-5" /> Share PDF on WhatsApp
          </Button>
          <Button full variant="secondary" onClick={() => setViewing(true)}>
            <FileText className="h-5 w-5" /> View PDF
          </Button>
          <Button full variant="ghost" onClick={() => navigate(me.role === "technician" ? "/t" : `/o/jobs/${job.id}`, { replace: true })}>
            Next job
          </Button>
        </Page>
        {viewing && (
          <PdfViewer
            blob={pdf}
            filename={reportFileName(job, version)}
            shareText={`Service report ${job.job_number} – ${job.bank_code} ${job.site_name}`}
            onClose={() => setViewing(false)}
          />
        )}
      </>
    );
  }

  if (step === "sign") {
    return (
      <>
        <TopBar back title="Signature" subtitle={job.job_number} />
        <Steps steps={STEP_LABELS} current={2} />
        <Page className="space-y-4">
          <div className="card p-4 text-sm">
            <p className="text-ink-muted">Please hand the phone to {contactName.trim()}{designation ? ` (${designation})` : ""}.</p>
            <p className="mt-2 text-ink">
              I confirm that the work described in this report was carried out at <b>{job.bank_code} {job.site_name}</b> to my satisfaction.
            </p>
          </div>
          <SignaturePad ref={sigRef} onChange={(e) => setSigned(!e)} />
          <div className="flex items-center justify-between text-sm">
            <div>
              <div className="font-semibold">{contactName}</div>
              {designation && <div className="text-ink-muted">{designation}</div>}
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
        <TopBar back title="Check report" subtitle={job.job_number} right={<Button small variant="ghost" onClick={() => navigate(-1)}>Edit</Button>} />
        <Steps steps={STEP_LABELS} current={1} />
        <Page className="space-y-4">
          <div className="card p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-accent">Service summary</div>
            <p className="mt-2 text-[15px] leading-relaxed text-ink">{preview}</p>
            {remarks.trim() && <p className="mt-2 text-sm text-ink-muted">Remarks: {remarks.trim()}</p>}
          </div>
          <div className="card divide-y divide-ink-line">
            {items.map((it, i) => (
              <div key={i} className="p-3 text-sm">
                <div className="font-semibold">
                  {equipmentLabel(it.equipment_type)}
                  {it.unit_no ? ` ${it.unit_no}` : ""} {[it.make, it.capacity].filter(Boolean).length > 0 && `· ${[it.make, it.capacity].filter(Boolean).join(" ")}`}
                </div>
                {readingsText(it.equipment_type, it.readings) && <div className="text-ink-muted">{readingsText(it.equipment_type, it.readings)}</div>}
                <div className="text-ink-muted">Work: {it.work_done.join(", ")}</div>
                {it.condition && <div className="text-ink-muted">After service: {it.condition}</div>}
              </div>
            ))}
          </div>
          <StickyActions>
            <Button full onClick={() => goTo("sign")}>
              Ask contact person to sign
            </Button>
          </StickyActions>
        </Page>
      </>
    );
  }

  return (
    <>
      <TopBar back title="Service report" subtitle={`${job.job_number} · ${job.bank_code} ${job.site_name}`} />
      <Steps steps={STEP_LABELS} current={0} />
      <Page className="space-y-2">
        {version > 1 && <Notice>This will be version {version} of the report. The earlier signed version is kept.</Notice>}
        {restored && groups && (
          <div className="flex items-center justify-between gap-2 rounded border border-ink-line bg-surface px-3 py-1.5 text-sm">
            <span className="text-ink-muted">Your unfinished report was restored.</span>
            <Button small variant="ghost" className="shrink-0 whitespace-nowrap" onClick={startOver}>
              Start over
            </Button>
          </div>
        )}

        <SectionTitle>Which equipment did you work on?</SectionTitle>
        {!groups ? (
          <Spinner label="Loading branch equipment…" />
        ) : (
          <MultiChips
            options={EQUIPMENT.map((e) => e.label)}
            value={groups.map((g) => equipmentLabel(g.type))}
            onChange={(labels) => {
              const changed = EQUIPMENT.find((e) => labels.includes(e.label) !== groups.some((g) => g.type === e.value));
              if (changed) toggleType(changed.value);
            }}
          />
        )}
        {groups?.length === 0 && <p className="text-sm text-ink-muted">Tap the equipment above to start.</p>}
        {groups?.map((g) => (
          <EquipmentSection
            key={g.type}
            group={g}
            options={options}
            onChange={(units) => setGroup(g.type, units)}
            focus={focusUnit?.type === g.type ? focusUnit : null}
          />
        ))}

        <SectionTitle>Parts replaced</SectionTitle>
        <PartsEditor parts={parts} options={partOptions} onChange={setParts} />

        <SectionTitle>Result</SectionTitle>
        <Chips options={RESULTS.map((r) => ({ value: r.value, label: r.label }))} value={result} onChange={setResult} />
        <Field label="Remarks (optional)">
          <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Anything the bank should know" />
        </Field>
        {remarkOptions.length > 0 && (
          <Button small variant="secondary" onClick={() => setRemarkPicker(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Add a ready remark
          </Button>
        )}
        {remarkPicker && (
          <PickSheet
            title="Add a ready remark"
            options={remarkOptions.filter((r) => !remarks.includes(r))}
            allowCustom={false}
            clearable={false}
            onClose={() => setRemarkPicker(false)}
            onPick={(r) => {
              setRemarks((x) => (x.trim() ? `${x.trim()} ${r}` : r));
              setRemarkPicker(false);
            }}
          />
        )}

        <SectionTitle>Signing by</SectionTitle>
        <div className="space-y-3">
          <Field label="Contact person name" required>
            <Input id="contact-name" autoComplete="off" value={contactName} onChange={(e) => { setContactName(e.target.value); setErr(null); }} placeholder="Name of the person who will sign" />
          </Field>
          <div>
            <div className="label">
              Designation <span className="font-normal text-ink-muted">(optional)</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {designationOptions.map((d) => (
                <button
                  type="button"
                  key={d}
                  aria-pressed={designation === d}
                  onClick={() => setDesignation(designation === d ? null : d)}
                  className={`chip ${designation === d ? "chip-on" : "chip-off"}`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        <StickyActions>
          {err && <ErrorBox message={err} />}
          <Button
            full
            onClick={() => {
              const v = validate();
              setErr(v);
              if (v) haptic(15);
              else goTo("review");
            }}
          >
            Check report
          </Button>
        </StickyActions>
      </Page>
    </>
  );
}

function EquipmentSection({
  group,
  options,
  onChange,
  focus,
}: {
  group: Group;
  options: ReportOption[] | undefined;
  onChange: (units: ReportItem[]) => void;
  focus: { index: number; n: number } | null;
}) {
  const { type, units } = group;
  const [open, setOpen] = useState<number>(0);
  const [missing, setMissing] = useState<number | null>(null);
  // "Check report" found this unit unfinished: open it and scroll to it
  useEffect(() => {
    if (!focus) return;
    setOpen(focus.index);
    setMissing(focus.index);
    requestAnimationFrame(() =>
      document.getElementById(`unit-${type}-${focus.index}`)?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }, [focus, type]);
  const label = equipmentLabel(type);
  const setUnit = (i: number, u: ReportItem) => onChange(units.map((x, j) => (j === i ? u : x)));
  const add = () => {
    if (units.length >= MAX_UNITS) return;
    const last = units[units.length - 1];
    onChange([...units, blankUnit(type, last)]);
    setOpen(units.length);
  };
  const remove = () => units.length > 1 && onChange(units.slice(0, -1));
  // Copy unit 1's service details to every unit (each keeps its own serial no. and location)
  const copyToAll = () => {
    const src = units[0];
    onChange(
      units.map((u, i) =>
        i === 0
          ? u
          : {
              ...u,
              make: src.make,
              model: src.model,
              capacity: src.capacity,
              faults: [...src.faults],
              work_done: [...src.work_done],
              condition: src.condition,
              readings: { ...src.readings, location: u.readings?.location ?? "" },
            },
      ),
    );
  };

  return (
    <div className="card mb-3 overflow-hidden">
      <div className="flex items-center justify-between bg-brand-tint px-3 py-2.5">
        <div className="font-semibold text-accent">{label}</div>
        <div className="flex items-center gap-1">
          <span className="mr-1 text-xs text-ink-muted">How many</span>
          <button type="button" onClick={remove} disabled={units.length <= 1} className="flex h-11 w-11 items-center justify-center rounded border border-ink-line bg-surface active:bg-muted disabled:opacity-40" aria-label={`One less ${label}`}>
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-8 text-center font-semibold" aria-live="polite">
            {units.length}
          </span>
          <button type="button" onClick={add} disabled={units.length >= MAX_UNITS} className="flex h-11 w-11 items-center justify-center rounded border border-ink-line bg-surface active:bg-muted disabled:opacity-40" aria-label={`One more ${label}`}>
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="divide-y divide-ink-line">
        {units.map((u, i) => (
          <UnitCard
            key={i}
            id={`unit-${type}-${i}`}
            missing={missing === i && !u.work_done.length}
            type={type}
            unit={u}
            name={unitName(type, i, units.length)}
            open={open === i || units.length === 1}
            onToggle={() => setOpen(open === i ? -1 : i)}
            onChange={(n) => setUnit(i, n)}
            onCopyToAll={i === 0 && units.length > 1 ? copyToAll : undefined}
            options={options}
          />
        ))}
      </div>
    </div>
  );
}

function UnitCard({
  id,
  missing,
  type,
  unit,
  name,
  open,
  onToggle,
  onChange,
  onCopyToAll,
  options,
}: {
  id: string;
  missing: boolean;
  type: EquipmentType;
  unit: ReportItem;
  name: string;
  open: boolean;
  onToggle: () => void;
  onChange: (u: ReportItem) => void;
  onCopyToAll?: () => void;
  options: ReportOption[] | undefined;
}) {
  const spec = EQUIPMENT_SPEC[type];
  const makes = optionsFor(options, "make", type);
  const faults = optionsFor(options, "fault", type);
  const work = optionsFor(options, "work_done", type);
  const conditions = optionsFor(options, "condition", type);
  const capacityList = optionsFor(options, "capacity", type);
  const capacities = capacityList.length ? capacityList : spec.capacityOptions;
  const locations = optionsFor(options, "location", type);
  const [otherFault, setOtherFault] = useState("");
  const [otherWork, setOtherWork] = useState("");
  const set = (p: Partial<ReportItem>) => onChange({ ...unit, ...p });
  const setReading = (k: string, v: string) => set({ readings: { ...unit.readings, [k]: v } });
  const done = unit.work_done.length > 0;

  return (
    <div id={id} className={`scroll-mt-20 p-3 ${missing ? "bg-danger-tint/60" : ""}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-[44px] w-full items-center justify-between text-left">
        <span className="font-semibold">
          {name}
          {unit.readings?.location ? <span className="font-normal text-ink-muted"> · {unit.readings.location}</span> : null}
        </span>
        <span className="flex items-center gap-2">
          {done ? <Pill tone="green">Done</Pill> : <Pill tone={missing ? "red" : "plain"}>To fill</Pill>}
          {open ? <ChevronUp className="h-4 w-4 text-ink-muted" /> : <ChevronDown className="h-4 w-4 text-ink-muted" />}
        </span>
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          {onCopyToAll && (
            <Button small variant="secondary" full onClick={onCopyToAll}>
              <Copy className="h-4 w-4" /> Same work on all {equipmentLabel(type)}s – copy {name} to all
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <PickField value={unit.make ?? ""} onChange={(v) => set({ make: v })} options={makes} placeholder="Make" title={`${equipmentLabel(type)} make`} />
            {capacities.length > 0 ? (
              <PickField value={unit.capacity ?? ""} onChange={(v) => set({ capacity: v })} options={capacities} placeholder="Capacity" title={`${equipmentLabel(type)} capacity`} />
            ) : (
              <Input value={unit.capacity ?? ""} onChange={(e) => set({ capacity: e.target.value })} placeholder="Capacity" aria-label="Capacity" />
            )}
            <Input value={unit.model ?? ""} onChange={(e) => set({ model: e.target.value })} placeholder="Model" aria-label="Model" />
            <Input value={unit.serial_no ?? ""} onChange={(e) => set({ serial_no: e.target.value })} placeholder="Serial no." aria-label="Serial number" />
          </div>

          {spec.fields.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {spec.fields.map((f) =>
                f.kind === "pick" ? (
                  <div key={f.key} className="col-span-2 text-xs text-ink-muted">
                    {f.label}
                    <div className="mt-1">
                      <PickField
                        value={unit.readings?.[f.key] ?? ""}
                        onChange={(v) => setReading(f.key, v)}
                        options={f.list === "location" ? locations : []}
                        placeholder="Choose"
                        title={f.label}
                      />
                    </div>
                  </div>
                ) : f.kind === "select" ? (
                  <label key={f.key} className="block text-xs text-ink-muted">
                    {f.label}
                    <Select value={unit.readings?.[f.key] ?? ""} onChange={(e) => setReading(f.key, e.target.value)} className="mt-1 py-2">
                      <option value="">—</option>
                      {f.options!.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </Select>
                  </label>
                ) : (
                  <label key={f.key} className={`block text-xs text-ink-muted ${f.kind === "text" ? "col-span-2" : ""}`}>
                    {f.label}
                    {f.unit ? ` (${f.unit})` : ""}
                    <Input
                      className="mt-1 py-2"
                      inputMode={f.kind === "number" ? "decimal" : undefined}
                      value={unit.readings?.[f.key] ?? ""}
                      onChange={(e) => setReading(f.key, f.kind === "number" ? e.target.value.replace(/[^\d.]/g, "") : e.target.value)}
                    />
                  </label>
                ),
              )}
            </div>
          )}

          <div>
            <div className="label">Fault found</div>
            <ChipPicker options={[...new Set([...faults, ...unit.faults])]} value={unit.faults} onChange={(v) => set({ faults: v })} />
            <AddOther value={otherFault} setValue={setOtherFault} onAdd={(v) => set({ faults: [...unit.faults, v] })} />
          </div>
          <div>
            <div className={`label ${missing ? "text-danger" : ""}`}>
              Work done <span className="text-danger">*</span>
              {missing && <span className="ml-1 font-normal">– choose at least one</span>}
            </div>
            <ChipPicker options={[...new Set([...work, ...unit.work_done])]} value={unit.work_done} onChange={(v) => set({ work_done: v })} />
            <AddOther value={otherWork} setValue={setOtherWork} onAdd={(v) => set({ work_done: [...unit.work_done, v] })} />
          </div>
          <div>
            <div className="label">Condition after service</div>
            <div className="flex flex-wrap gap-2">
              {conditions.map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-pressed={unit.condition === c}
                  onClick={() => set({ condition: unit.condition === c ? undefined : c })}
                  className={`chip ${unit.condition === c ? "chip-on" : "chip-off"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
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
      <ChipPicker
        options={[...new Set([...options, ...parts.map((p) => p.name)])]}
        value={parts.map((p) => p.name)}
        onChange={(names) => onChange(names.map((n) => parts.find((p) => p.name === n) ?? { name: n, qty: 1 }))}
      />
      <AddOther value={custom} setValue={setCustom} onAdd={(v) => !has(v) && onChange([...parts, { name: v, qty: 1 }])} />
      {parts.length === 0 && <p className="text-sm text-ink-muted">No parts replaced.</p>}
      {parts.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="flex-1 text-sm font-medium">{p.name}</span>
          <button type="button" onClick={() => onChange(parts.map((x) => (x.name === p.name ? { ...x, qty: Math.max(1, x.qty - 1) } : x)))} className="flex h-11 w-11 items-center justify-center rounded border border-ink-line active:bg-muted" aria-label={`One less ${p.name}`}>
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-8 text-center font-semibold">{p.qty}</span>
          <button type="button" onClick={() => onChange(parts.map((x) => (x.name === p.name ? { ...x, qty: x.qty + 1 } : x)))} className="flex h-11 w-11 items-center justify-center rounded border border-ink-line active:bg-muted" aria-label={`One more ${p.name}`}>
            <Plus className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => onChange(parts.filter((x) => x.name !== p.name))} className="flex h-11 w-11 items-center justify-center rounded text-ink-muted active:bg-muted" aria-label={`Remove ${p.name}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
