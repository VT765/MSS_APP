// Actions on a job. Technician actions go through the offline outbox;
// office actions need signal (they happen at the desk).
import { useQueryClient } from "@tanstack/react-query";
import { compressImage, getPosition, newId } from "../../shared/lib/device";
import { must, supabase } from "../../shared/lib/supabase";
import { invalidateJobData } from "../../shared/lib/data";
import { enqueue, saveBlob } from "../../shared/offline/outbox";
import type { Job, JobStatus } from "../../shared/lib/types";
import { savedToast, toast } from "../../shared/ui/toast";

export async function markReached(job: Job) {
  const id = newId();
  const pos = await getPosition(10000);
  await enqueue({
    id,
    jobId: job.id,
    label: `Reached – ${job.job_number}`,
    status: "reached",
    steps: [
      {
        kind: "rpc",
        fn: "mark_reached",
        args: { p_job_id: job.id, p_lat: pos?.lat ?? null, p_lng: pos?.lng ?? null, p_at: new Date().toISOString(), p_client_ref: id },
      },
    ],
  });
  savedToast("Marked as reached");
}

export async function putOnHold(job: Job, reason: string, note: string) {
  const id = newId();
  await enqueue({
    id,
    jobId: job.id,
    label: `On hold – ${job.job_number}`,
    status: "on_hold",
    steps: [
      {
        kind: "rpc",
        fn: "put_on_hold",
        args: { p_job_id: job.id, p_reason: reason, p_note: note || null, p_at: new Date().toISOString(), p_client_ref: id },
      },
    ],
  });
  savedToast("Job put on hold");
}

export async function markResolved(job: Job, note: string) {
  const id = newId();
  await enqueue({
    id,
    jobId: job.id,
    label: `Resolved – ${job.job_number}`,
    status: "resolved",
    steps: [
      { kind: "rpc", fn: "mark_resolved", args: { p_job_id: job.id, p_note: note || null, p_at: new Date().toISOString(), p_client_ref: id } },
    ],
  });
  savedToast("Marked as resolved");
}

export async function addPhoto(job: Job, file: File, caption?: string) {
  const id = newId();
  const blob = await compressImage(file);
  const pos = await getPosition(5000);
  const path = `${job.company_id}/${job.id}/photo-${id}.jpg`;
  await saveBlob(id, blob);
  await enqueue({
    id,
    jobId: job.id,
    label: `Photo – ${job.job_number}`,
    steps: [
      { kind: "upload", bucket: "job-files", path, blobKey: id, contentType: "image/jpeg" },
      {
        kind: "rpc",
        fn: "add_attachment",
        args: {
          p_job_id: job.id,
          p_path: path,
          p_kind: "photo",
          p_caption: caption ?? null,
          p_taken_at: new Date().toISOString(),
          p_lat: pos?.lat ?? null,
          p_lng: pos?.lng ?? null,
        },
      },
    ],
  });
  savedToast("Photo added");
}

/** Office actions (online) */
export function useOfficeActions() {
  const qc = useQueryClient();
  const done = () => invalidateJobData(qc);
  return {
    assign: async (jobId: string, technicianId: string, date: string) => {
      await must(supabase.rpc("assign_job", { p_job_id: jobId, p_technician_id: technicianId, p_scheduled_date: date }));
      done();
      toast("Technician assigned");
    },
    plan: async (jobIds: string[], technicianId: string, date: string) => {
      await must(supabase.rpc("plan_jobs", { p_job_ids: jobIds, p_technician_id: technicianId, p_date: date }));
      done();
      toast(`${jobIds.length} visit${jobIds.length > 1 ? "s" : ""} assigned`);
    },
    cancel: async (jobId: string, reason: string) => {
      await must(supabase.rpc("cancel_job", { p_job_id: jobId, p_reason: reason }));
      done();
      toast("Job cancelled", "info");
    },
    reopen: async (jobId: string, reason: string) => {
      await must(supabase.rpc("reopen_job", { p_job_id: jobId, p_reason: reason }));
      done();
      toast("Job reopened");
    },
    update: async (jobId: string, patch: Partial<Job>) => {
      await must(supabase.from("jobs").update(patch).eq("id", jobId));
      done();
      toast("Changes saved");
    },
  };
}

/** Latest status, counting actions still waiting on the phone */
export function effectiveStatus(job: Job, pending: { status?: string }[]): JobStatus {
  const last = [...pending].reverse().find((p) => p.status);
  return (last?.status as JobStatus | undefined) ?? job.status;
}
