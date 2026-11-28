import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FileText, MapPin, Navigation, Phone } from "lucide-react";
import { supabase, errorText } from "../lib/supabase";
import { useQuery, useLiveRefresh } from "../lib/useQuery";
import { useAuth } from "../lib/auth";
import { getPosition } from "../lib/device";
import type { Job, JobEvent, JobPhoto } from "../lib/types";
import { equipmentLabel, fmtDate, fmtDateTime, isOpen, isOverdue, mapsLink } from "../lib/format";
import { Page, TopBar } from "../components/AppShell";
import { Button, ErrorBox, InfoRow, SectionTitle, Spinner, StatusBadge } from "../components/ui";
import { Timeline } from "../components/Timeline";
import { AddPhotoButton, PhotoGrid } from "../components/Photos";
import { AssignSheet } from "../components/AssignSheet";

/** One job (complaint or PM visit). Same screen for all roles, with role-specific actions. */
export default function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const role = profile!.role;

  const q = useQuery(async () => {
    const [job, events, photos] = await Promise.all([
      supabase.from("job_list").select("*").eq("id", id!).maybeSingle(),
      supabase.from("job_events").select("*").eq("job_id", id!).order("created_at").order("id"),
      supabase.from("job_photos").select("*").eq("job_id", id!).order("created_at"),
    ]);
    const error = job.error ?? events.error ?? photos.error;
    if (error) return { data: null, error };
    return {
      data: { job: job.data as Job | null, events: (events.data ?? []) as JobEvent[], photos: (photos.data ?? []) as JobPhoto[] },
      error: null,
    };
  }, [id]);
  useLiveRefresh(["jobs", "job_events"], q.refetch, `id=eq.${id}`);

  if (q.loading) return <><TopBar title="Job" back /><Spinner /></>;
  if (q.error) return <><TopBar title="Job" back /><Page><ErrorBox message={q.error} onRetry={q.refetch} /></Page></>;
  if (!q.data?.job) return <><TopBar title="Job" back /><Page><p className="text-ink-muted">Job not found.</p></Page></>;

  const { job, events, photos } = q.data;
  const pm = job.job_type === "pm_visit";
  const prefix = role === "admin" ? "/a" : role === "technician" ? "/t" : "/c";

  return (
    <>
      <TopBar title={job.job_number} subtitle={pm ? "PM Visit" : "Complaint"} back />
      <Page>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold leading-snug">{pm ? "Preventive maintenance visit" : `${equipmentLabel(job.equipment_type)} – ${job.problem}`}</p>
            <p className="mt-1 text-sm text-ink-muted">
              {job.bank_code} · {job.site_name}
              {job.site_code ? ` (${job.site_code})` : ""}
            </p>
          </div>
          <StatusBadge status={job.status} jobType={job.job_type} overdue={isOverdue(job)} />
        </div>

        <div className="card mt-4 divide-y divide-ink-line px-3.5">
          {pm ? <InfoRow label="Scheduled">{fmtDate(job.scheduled_date)}</InfoRow> : <InfoRow label="Raised">{fmtDateTime(job.created_at)}</InfoRow>}
          {job.site_address && <InfoRow label="Address">{job.site_address}</InfoRow>}
          {job.contact_phone && (
            <InfoRow label="Site contact">
              <a href={`tel:${job.contact_phone}`} className="text-brand">{job.contact_phone}</a>
            </InfoRow>
          )}
          <InfoRow label="Technician">
            {job.technician_name ? (
              <span className="inline-flex items-center gap-2">
                {job.technician_name}
                {job.technician_phone && role !== "technician" && (
                  <a href={`tel:${job.technician_phone}`} className="rounded-full bg-brand-tint p-1.5 text-brand" aria-label="Call technician">
                    <Phone className="h-3.5 w-3.5" />
                  </a>
                )}
              </span>
            ) : (
              "Not assigned yet"
            )}
          </InfoRow>
          {job.remarks && <InfoRow label="Remarks">{job.remarks}</InfoRow>}
        </div>

        {role === "technician" && <TechnicianActions job={job} photos={photos} onChange={q.refetch} />}
        {role === "admin" && <AdminActions job={job} onChange={q.refetch} />}

        <SectionTitle>Progress</SectionTitle>
        <div className="card p-4">
          <Timeline events={events} status={job.status} jobType={job.job_type} />
        </div>

        <SectionTitle>Photos</SectionTitle>
        <PhotoGrid photos={photos} />
        {role === "client" && isOpen(job.status) && !pm && (
          <div className="mt-3">
            <AddPhotoButton jobId={job.id} kind="problem" onAdded={q.refetch} />
          </div>
        )}

        {job.status === "resolved" && (
          <Link to={`${prefix}/jobs/${job.id}/report`} className="mt-6 block">
            <Button variant="secondary" full>
              <FileText className="h-4 w-4" /> View service report
            </Button>
          </Link>
        )}
      </Page>
    </>
  );
}

function TechnicianActions({ job, photos, onChange }: { job: Job; photos: JobPhoto[]; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const nav = mapsLink(job.site_lat, job.site_lng, job.site_address ?? `${job.site_name} ${job.area ?? ""}`);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(async () => {
      const { error } = await supabase.rpc("start_job", { p_job_id: job.id });
      if (error) throw error;
    });

  const checkIn = () =>
    run(async () => {
      const pos = await getPosition();
      const { error } = await supabase.rpc("check_in", { p_job_id: job.id, p_lat: pos.lat, p_lng: pos.lng });
      if (error) throw error;
    });

  const hasAfter = photos.some((p) => p.kind === "after");
  const close = () =>
    run(async () => {
      if (!hasAfter) throw new Error("Please add at least one 'after' photo before closing the job.");
      const { error } = await supabase.rpc("resolve_job", { p_job_id: job.id, p_remarks: remarks });
      if (error) throw error;
    });

  if (!isOpen(job.status)) return null;

  return (
    <div className="mt-4 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {nav && (
          <a href={nav} target="_blank" rel="noreferrer">
            <Button variant="secondary" full><Navigation className="h-4 w-4" /> Navigate</Button>
          </a>
        )}
        {job.contact_phone && (
          <a href={`tel:${job.contact_phone}`}>
            <Button variant="secondary" full><Phone className="h-4 w-4" /> Call site</Button>
          </a>
        )}
      </div>

      {error && <ErrorBox message={error} />}

      {job.status === "assigned" && (
        <>
          <Button full onClick={start} loading={busy}>Start – On the way</Button>
          <Button full variant="ghost" onClick={checkIn} disabled={busy}>Already at site? Check in</Button>
        </>
      )}

      {job.status === "on_the_way" && (
        <Button full onClick={checkIn} loading={busy}>
          <MapPin className="h-4 w-4" /> Check in at site
        </Button>
      )}

      {job.status === "on_site" && (
        <div className="card space-y-3 p-4">
          <p className="text-sm text-ink-muted">
            Checked in {fmtDateTime(job.checked_in_at)}
            {job.check_in_distance_m != null && ` · ${job.check_in_distance_m} m from site`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <AddPhotoButton jobId={job.id} kind="before" onAdded={onChange} label="Before photo" />
            <AddPhotoButton jobId={job.id} kind="after" onAdded={onChange} label="After photo" />
          </div>
          <div>
            <label className="label" htmlFor="remarks">Work done / remarks</label>
            <textarea id="remarks" className="input min-h-[90px]" placeholder="e.g. Replaced 2 batteries, backup tested OK" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>
          <Button full onClick={close} loading={busy}>Complete job</Button>
        </div>
      )}
    </div>
  );
}

function AdminActions({ job, onChange }: { job: Job; onChange: () => void }) {
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen(job.status)) return null;
  const canAssign = ["new", "assigned", "on_the_way"].includes(job.status);

  async function cancel() {
    const reason = window.prompt("Reason for cancelling this job?");
    if (!reason?.trim()) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc("cancel_job", { p_job_id: job.id, p_reason: reason });
    setBusy(false);
    if (error) setError(errorText(error));
    else onChange();
  }

  return (
    <div className="mt-4 space-y-2">
      {error && <ErrorBox message={error} />}
      {canAssign && (
        <Button full onClick={() => setSheet(true)}>
          {job.technician_id ? "Change technician" : "Assign technician"}
        </Button>
      )}
      <Button full variant="danger" onClick={cancel} loading={busy}>Cancel job</Button>
      {sheet && (
        <AssignSheet
          jobIds={[job.id]}
          summary={`${job.job_number} · ${job.site_name}`}
          currentTechId={job.technician_id}
          onClose={() => setSheet(false)}
          onDone={() => {
            setSheet(false);
            onChange();
          }}
        />
      )}
    </div>
  );
}
