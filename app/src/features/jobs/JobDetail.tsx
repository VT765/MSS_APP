import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Camera, FileText, MapPin, Navigation, Pause, Pencil, Phone, Share2, UserPlus, X } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { useAttachments, useJob, useJobEvents, useJobReports, usePeople, useReportOptions, useTechnicians } from "../../shared/lib/data";
import { EQUIPMENT, SOURCES, equipmentLabel, fmtDate, fmtDateTime, isPmOverdue, mapsLink, resultLabel, sourceLabel, telLink, todayIST } from "../../shared/lib/format";
import { errorText, supabase } from "../../shared/lib/supabase";
import { shareFile } from "../../shared/lib/device";
import { PdfViewer } from "../../shared/ui/PdfViewer";
import type { Job } from "../../shared/lib/types";
import { usePendingFor } from "../../shared/offline/outbox";
import { Page, StickyActions, TopBar } from "../../shared/ui/AppShell";
import { Button, buttonClass, ErrorBox, Field, InfoRow, Input, Notice, Pill, ReasonSheet, SearchSelect, SectionTitle, Select, Sheet, Spinner, StatusBadge, Textarea } from "../../shared/ui/ui";
import { addPhoto, effectiveStatus, markReached, markResolved, putOnHold, useOfficeActions } from "./actions";
import { Timeline } from "./Timeline";
import { getReportPdf, reportFileName } from "../reports/reportFiles";

export default function JobDetail() {
  const { id } = useParams();
  const me = useMe();
  const isTech = me.role === "technician";
  const { data: job, isLoading, error, refetch } = useJob(id);
  const { data: events } = useJobEvents(id);
  const { data: reports } = useJobReports(id);
  const { data: people } = usePeople();
  const pending = usePendingFor(id);

  if (isLoading) return <Spinner />;
  if (error) return <Page><ErrorBox message={errorText(error)} onRetry={refetch} /></Page>;
  if (!job) return <Page><ErrorBox message="Job not found" /></Page>;

  const status = effectiveStatus(job, pending);
  const overdue = isPmOverdue({ ...job, status });

  return (
    <>
      <TopBar back title={job.job_number} subtitle={job.job_type === "pm" ? "PM visit" : `Complaint · ${equipmentLabel(job.equipment_type)}`} />
      <Page className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={status} jobType={job.job_type} overdue={overdue} />
          {job.priority === "urgent" && <Pill tone="red">Urgent</Pill>}
          {pending.length > 0 && <Pill tone="blue">{pending.length} waiting to send</Pill>}
        </div>

        {status === "on_hold" && (job.hold_reason || pending.length > 0) && (
          <Notice tone="warn">
            <b>On hold:</b> {job.hold_reason ?? "saved on phone"}
            {job.hold_note && ` – ${job.hold_note}`}
          </Notice>
        )}
        {status === "cancelled" && job.cancel_reason && <Notice tone="warn"><b>Cancelled:</b> {job.cancel_reason}</Notice>}

        <SiteCard job={job} />

        <div className="card divide-y divide-ink-line px-4">
          {job.job_type === "complaint" ? (
            <>
              <div className="py-3">
                <div className="text-xs text-ink-muted">Problem</div>
                <div className="mt-0.5 text-[15px] text-ink">{job.problem}</div>
              </div>
              <InfoRow label="Equipment">{equipmentLabel(job.equipment_type)}</InfoRow>
              <InfoRow label="Received">{fmtDateTime(job.created_at)} · {sourceLabel(job.source)}</InfoRow>
              {(job.caller_name || job.caller_phone) && (
                <InfoRow label="Reported by">
                  {job.caller_name}
                  {job.caller_phone && (
                    <a className="ml-2 text-accent underline" href={telLink(job.caller_phone)!}>
                      {job.caller_phone}
                    </a>
                  )}
                </InfoRow>
              )}
            </>
          ) : (
            <>
              <InfoRow label="Visit">{job.problem}</InfoRow>
              <InfoRow label="Due by AMC">{fmtDate(job.due_date)}</InfoRow>
            </>
          )}
          <InfoRow label="Technician">{job.technician_name ?? "Not assigned"}</InfoRow>
          <InfoRow label="Planned for">{fmtDate(job.scheduled_date)}</InfoRow>
          {job.reached_at && (
            <InfoRow label="Reached">
              {fmtDateTime(job.reached_at)}
              {job.reached_distance_m != null && <span className="block text-xs text-ink-muted">{job.reached_distance_m} m from branch pin</span>}
            </InfoRow>
          )}
          {job.completed_at && <InfoRow label="Completed">{fmtDateTime(job.completed_at)}</InfoRow>}
        </div>

        {!isTech && <OfficeActions job={job} status={status} />}

        {(reports?.length ?? 0) > 0 && (
          <>
            <SectionTitle>Service report</SectionTitle>
            <div className="space-y-2">
              {reports!.map((r) => (
                <ReportRow key={r.id} job={job} version={r.version} pdfPath={r.pdf_path} label={`${resultLabel(r.result)} · signed by ${r.bm_name}`} sub={fmtDateTime(r.signed_at)} latest={r.version === reports![0].version} />
              ))}
            </div>
          </>
        )}

        <Photos job={job} canAdd={isTech && ["reached", "on_hold", "resolved"].includes(status)} />

        <SectionTitle>History</SectionTitle>
        <Timeline events={events ?? []} people={people} pending={pending} />

        {/* last child, so the technician's next step stays in reach while scrolling */}
        {isTech && <TechActions job={job} status={status} />}
      </Page>
    </>
  );
}

function SiteCard({ job }: { job: Job }) {
  const map = mapsLink(job.site_lat, job.site_lng, [job.site_name, job.site_address, job.city].filter(Boolean).join(", "));
  return (
    <div className="card p-4">
      <div className="text-[15px] font-semibold">
        {job.bank_code} · {job.site_name}
      </div>
      <div className="mt-0.5 text-xs text-ink-muted">
        {[job.branch_code && `Code ${job.branch_code}`, job.area, job.regional_office_name].filter(Boolean).join(" · ")}
      </div>
      {job.site_address && (
        <div className="mt-2 flex gap-1.5 text-sm text-ink">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" /> {job.site_address}
        </div>
      )}
      {job.bm_name && <div className="mt-1 text-sm text-ink-muted">BM: {job.bm_name}</div>}
      <div className="mt-3 flex gap-2">
        {map && (
          <a href={map} target="_blank" rel="noreferrer" className={`${buttonClass("secondary", { small: true })} flex-1`}>
            <Navigation className="h-4 w-4" aria-hidden /> Directions
          </a>
        )}
        {(job.bm_phone || job.site_phone) && (
          <a href={telLink(job.bm_phone ?? job.site_phone)!} className={`${buttonClass("secondary", { small: true })} flex-1`}>
            <Phone className="h-4 w-4" aria-hidden /> Call {job.bm_phone ? "BM" : "branch"}
          </a>
        )}
      </div>
    </div>
  );
}

function TechActions({ job, status }: { job: Job; status: Job["status"] }) {
  const navigate = useNavigate();
  const { data: options } = useReportOptions();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hold, setHold] = useState(false);
  const [resolve, setResolve] = useState(false);
  const [note, setNote] = useState("");
  const holdReasons = options?.filter((o) => o.category === "hold_reason" && o.is_active).map((o) => o.label) ?? [];

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const canHold = status === "assigned" || status === "reached";
  const canResolve = status === "reached";
  if (!["assigned", "on_hold", "reached", "resolved"].includes(status)) return null;

  return (
    <>
      <StickyActions>
        {err && <ErrorBox message={err} />}
        {(status === "assigned" || status === "on_hold") && (
          <Button full loading={busy} onClick={() => run(() => markReached(job))}>
            <MapPin className="h-5 w-5" aria-hidden /> {status === "on_hold" ? "Back at site – Reached" : "Reached site"}
          </Button>
        )}
        {(status === "reached" || status === "resolved") && (
          <Button full onClick={() => navigate(`report`)}>
            <FileText className="h-5 w-5" aria-hidden /> Work done – Make report
          </Button>
        )}
        {(canHold || canResolve) && (
          <div className="flex gap-2">
            {canResolve && (
              <Button small variant="secondary" className="flex-1" onClick={() => setResolve(true)}>
                Resolved, sign later
              </Button>
            )}
            {canHold && (
              <Button small variant="ghost" className="flex-1" onClick={() => setHold(true)}>
                <Pause className="h-4 w-4" aria-hidden /> Put on hold
              </Button>
            )}
          </div>
        )}
      </StickyActions>
      <ReasonSheet
        open={hold}
        onClose={() => setHold(false)}
        title="Put job on hold (part / help needed)"
        reasons={holdReasons}
        confirmLabel="Put on hold"
        onConfirm={async (reason) => {
          const [r, ...rest] = reason.split(" – ");
          await putOnHold(job, r, rest.join(" – "));
        }}
      />
      <Sheet
        open={resolve}
        onClose={() => setResolve(false)}
        title="Mark resolved"
        footer={
          <Button full loading={busy} onClick={() => run(async () => { await markResolved(job, note); setResolve(false); })}>
            Mark resolved
          </Button>
        }
      >
        <p className="text-sm text-ink-muted">Use this if the BM is not available to sign now. The job stays open until the report is signed.</p>
        <Field label="Note (optional)">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Sheet>
    </>
  );
}

function OfficeActions({ job, status }: { job: Job; status: Job["status"] }) {
  const actions = useOfficeActions();
  const { data: options } = useReportOptions();
  const [sheet, setSheet] = useState<"assign" | "edit" | "cancel" | "reopen" | null>(null);
  const cancelReasons = options?.filter((o) => o.category === "cancel_reason" && o.is_active).map((o) => o.label) ?? [];
  const canAssign = ["new", "assigned", "on_hold"].includes(status);

  return (
    <div className="space-y-2">
      {canAssign && (
        <Button full onClick={() => setSheet("assign")}>
          <UserPlus className="h-5 w-5" /> {job.technician_id ? "Reassign / change date" : "Assign technician"}
        </Button>
      )}
      <div className="flex gap-2">
        {!["completed", "cancelled"].includes(status) && (
          <Button variant="secondary" small className="flex-1" onClick={() => setSheet("edit")}>
            <Pencil className="h-4 w-4" /> Edit
          </Button>
        )}
        {!["completed", "cancelled"].includes(status) && (
          <Button variant="danger" small className="flex-1" onClick={() => setSheet("cancel")}>
            Cancel job
          </Button>
        )}
        {["completed", "cancelled", "resolved"].includes(status) && (
          <Button variant="secondary" small className="flex-1" onClick={() => setSheet("reopen")}>
            Reopen{status === "completed" ? " (correct report)" : ""}
          </Button>
        )}
      </div>
      <AssignSheet open={sheet === "assign"} onClose={() => setSheet(null)} jobs={[job]} />
      <EditJobSheet open={sheet === "edit"} onClose={() => setSheet(null)} job={job} />
      <ReasonSheet
        open={sheet === "cancel"}
        onClose={() => setSheet(null)}
        title="Cancel job"
        reasons={cancelReasons}
        confirmLabel="Cancel job"
        danger
        onConfirm={(r) => actions.cancel(job.id, r)}
      />
      <ReasonSheet
        open={sheet === "reopen"}
        onClose={() => setSheet(null)}
        title="Reopen job"
        reasons={status === "completed" ? ["Fault came back", "Report needs correction"] : []}
        confirmLabel="Reopen"
        onConfirm={(r) => actions.reopen(job.id, r)}
      />
    </div>
  );
}

/** Assign one or many jobs to a technician for a date (also used by the PM planner) */
export function AssignSheet({ open, onClose, jobs, onDone }: { open: boolean; onClose: () => void; jobs: Job[]; onDone?: () => void }) {
  const { data: techs } = useTechnicians();
  const actions = useOfficeActions();
  const [tech, setTech] = useState<string | null>(jobs.length === 1 ? jobs[0].technician_id : null);
  const [date, setDate] = useState(jobs.length === 1 && jobs[0].scheduled_date ? jobs[0].scheduled_date : todayIST());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open && jobs.length === 1) {
      setTech(jobs[0].technician_id);
      setDate(jobs[0].scheduled_date ?? todayIST());
    }
  }, [open, jobs]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={jobs.length > 1 ? `Assign ${jobs.length} visits` : "Assign technician"}
      footer={
        <Button
          full
          loading={busy}
          disabled={!tech || !date}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              if (jobs.length === 1) await actions.assign(jobs[0].id, tech!, date);
              else await actions.plan(jobs.map((j) => j.id), tech!, date);
              onDone?.();
              onClose();
            } catch (e) {
              setErr(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Assign
        </Button>
      }
    >
      <Field label="Date">
        <div className="flex gap-2">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </Field>
      <Field label="Technician">
        <SearchSelect
          items={techs ?? []}
          value={tech}
          onChange={(k) => setTech(k)}
          getKey={(t) => t.id}
          getLabel={(t) => t.full_name}
          getSub={(t) => [t.area, t.phone].filter(Boolean).join(" · ")}
          placeholder="Search technician"
          emptyText="No active technicians. Add one in More → Users."
        />
      </Field>
      {err && <ErrorBox message={err} />}
    </Sheet>
  );
}

function EditJobSheet({ open, onClose, job }: { open: boolean; onClose: () => void; job: Job }) {
  const actions = useOfficeActions();
  const [f, setF] = useState({
    problem: job.problem ?? "",
    equipment_type: job.equipment_type ?? "",
    caller_name: job.caller_name ?? "",
    caller_phone: job.caller_phone ?? "",
    source: job.source ?? "call",
    priority: job.priority,
    due_date: job.due_date ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Edit job details"
      footer={
        <Button
          full
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              await actions.update(job.id, {
                problem: f.problem.trim() || null,
                equipment_type: (f.equipment_type || null) as Job["equipment_type"],
                caller_name: f.caller_name.trim() || null,
                caller_phone: f.caller_phone.trim() || null,
                source: f.source as Job["source"],
                priority: f.priority,
                ...(job.job_type === "pm" ? { due_date: f.due_date || null } : {}),
              });
              onClose();
            } catch (e) {
              setErr(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </Button>
      }
    >
      <Field label={job.job_type === "pm" ? "Visit note" : "Problem"}>
        <Textarea value={f.problem} onChange={(e) => setF({ ...f, problem: e.target.value })} />
      </Field>
      {job.job_type === "complaint" ? (
        <>
          <Field label="Equipment">
            <Select value={f.equipment_type} onChange={(e) => setF({ ...f, equipment_type: e.target.value })}>
              {EQUIPMENT.map((e) => (
                <option key={e.value} value={e.value}>{e.label}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Caller name">
              <Input value={f.caller_name} onChange={(e) => setF({ ...f, caller_name: e.target.value })} />
            </Field>
            <Field label="Caller phone">
              <Input inputMode="tel" value={f.caller_phone} onChange={(e) => setF({ ...f, caller_phone: e.target.value })} />
            </Field>
          </div>
          <Field label="Received by">
            <Select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value as Job["source"] & string })}>
              {SOURCES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </Select>
          </Field>
        </>
      ) : (
        <Field label="Due date">
          <Input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
        </Field>
      )}
      <Field label="Priority">
        <Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Job["priority"] })}>
          <option value="normal">Normal</option>
          <option value="urgent">Urgent</option>
        </Select>
      </Field>
      {err && <ErrorBox message={err} />}
    </Sheet>
  );
}

function ReportRow({ job, version, pdfPath, label, sub, latest }: { job: Job; version: number; pdfPath: string | null; label: string; sub: string; latest: boolean }) {
  const [busy, setBusy] = useState<"open" | "share" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Blob | null>(null);
  const go = async (mode: "open" | "share") => {
    setBusy(mode);
    setErr(null);
    try {
      const blob = await getReportPdf(job.id, version, pdfPath);
      if (!blob) throw new Error("The PDF is still on the technician's phone and will appear when it syncs.");
      if (mode === "open") setViewing(blob);
      else await shareFile(blob, reportFileName(job, version), `Service report ${job.job_number} – ${job.bank_code} ${job.site_name}`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className={`card p-3 ${latest ? "" : "opacity-70"}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">
            Version {version}
            {!latest && " (replaced)"} · {label}
          </div>
          <div className="text-xs text-ink-muted">{sub}</div>
        </div>
      </div>
      <div className="mt-2 flex gap-2">
        <Button small variant="secondary" className="flex-1" loading={busy === "open"} onClick={() => go("open")}>
          <FileText className="h-4 w-4" /> View PDF
        </Button>
        <Button small className="flex-1" loading={busy === "share"} onClick={() => go("share")}>
          <Share2 className="h-4 w-4" /> Share
        </Button>
      </div>
      {err && <div className="mt-2"><ErrorBox message={err} /></div>}
      {viewing && (
        <PdfViewer
          blob={viewing}
          filename={reportFileName(job, version)}
          shareText={`Service report ${job.job_number} – ${job.bank_code} ${job.site_name}`}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}

function Photos({ job, canAdd }: { job: Job; canAdd: boolean }) {
  const { data: atts, refetch } = useAttachments(job.id);
  const photos = atts?.filter((a) => a.kind === "photo") ?? [];
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const pending = usePendingFor(job.id).filter((p) => p.label.startsWith("Photo"));
  const [viewing, setViewing] = useState<{ url: string; alt: string } | null>(null);

  useEffect(() => {
    const paths = photos.map((p) => p.storage_path).filter((p) => !urls[p]);
    if (!paths.length) return;
    supabase.storage
      .from("job-files")
      .createSignedUrls(paths, 3600)
      .then(({ data }) => {
        const next: Record<string, string> = {};
        for (const d of data ?? []) if (d.path && d.signedUrl) next[d.path] = d.signedUrl;
        setUrls((u) => ({ ...u, ...next }));
      });
  }, [photos, urls]);

  if (!canAdd && photos.length === 0) return null;
  return (
    <>
      <SectionTitle
        action={
          canAdd && (
            <Button small variant="ghost" loading={busy} onClick={() => input.current?.click()}>
              <Camera className="h-4 w-4" /> Add photo
            </Button>
          )
        }
      >
        Photos
      </SectionTitle>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          setErr(null);
          try {
            await addPhoto(job, file);
            setTimeout(() => refetch(), 3000);
          } catch (er) {
            setErr(errorText(er));
          } finally {
            setBusy(false);
          }
        }}
      />
      {err && <ErrorBox message={err} />}
      <div className="grid grid-cols-3 gap-2">
        {photos.map((p) =>
          urls[p.storage_path] ? (
            <button
              type="button"
              key={p.id}
              onClick={() => setViewing({ url: urls[p.storage_path], alt: p.caption ?? "Job photo" })}
              className="press overflow-hidden rounded"
              aria-label={`Open ${p.caption ?? "photo"}`}
            >
              <img src={urls[p.storage_path]} alt={p.caption ?? "Job photo"} loading="lazy" className="aspect-square w-full object-cover" />
            </button>
          ) : (
            <div key={p.id} className="aspect-square rounded bg-muted" />
          ),
        )}
        {pending.map((p) => (
          <div key={p.id} className="flex aspect-square items-center justify-center rounded border border-dashed border-brand text-center text-[11px] text-accent">
            Saved on phone
          </div>
        ))}
      </div>
      {canAdd && photos.length === 0 && pending.length === 0 && <p className="text-sm text-ink-muted">Optional: before / after photos of the work.</p>}
      {viewing && <PhotoViewer {...viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

/** Full-screen photo inside the app (a new tab leaves the installed app on iPhone) */
function PhotoViewer({ url, alt, onClose }: { url: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", key);
    };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/95" onClick={onClose}>
      <img src={url} alt={alt} className="max-h-full max-w-full object-contain" />
      <button
        type="button"
        autoFocus
        onClick={onClose}
        className="pt-safe absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
        aria-label="Close photo"
      >
        <X className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}
