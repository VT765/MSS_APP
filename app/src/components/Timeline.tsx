import { Check } from "lucide-react";
import type { JobEvent, JobStatus, JobType } from "../lib/types";
import { fmtDateTime, statusLabel } from "../lib/format";

const STEPS: JobStatus[] = ["new", "assigned", "on_the_way", "on_site", "resolved"];

/** Vertical progress: Raised → Assigned → On the way → At site → Resolved */
export function Timeline({ events, status, jobType }: { events: JobEvent[]; status: JobStatus; jobType: JobType }) {
  // latest event per status
  const byStatus = new Map<JobStatus, JobEvent>();
  for (const e of events) byStatus.set(e.status, e);

  if (status === "cancelled") {
    const c = byStatus.get("cancelled");
    return (
      <div className="rounded border border-ink-line bg-slate-50 p-3 text-sm">
        <p className="font-semibold">Cancelled</p>
        <p className="text-ink-muted">
          {c?.note} · {fmtDateTime(c?.created_at ?? null)}
        </p>
      </div>
    );
  }

  const currentIdx = STEPS.indexOf(status);
  return (
    <ol className="relative">
      {STEPS.map((step, i) => {
        const done = i <= currentIdx;
        const ev = byStatus.get(step);
        const last = i === STEPS.length - 1;
        return (
          <li key={step} className="relative flex gap-3 pb-5 last:pb-0">
            {!last && (
              <span className={`absolute left-[11px] top-6 h-[calc(100%-18px)] w-0.5 ${i < currentIdx ? "bg-brand" : "bg-ink-line"}`} />
            )}
            <span
              className={`relative z-[1] mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                done ? "border-brand bg-brand text-white" : "border-ink-line bg-white"
              }`}
            >
              {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </span>
            <div className="min-w-0">
              <p className={`text-sm font-semibold ${done ? "text-ink" : "text-slate-400"}`}>{statusLabel(step, jobType)}</p>
              {ev && (
                <p className="text-xs text-ink-muted">
                  {fmtDateTime(ev.created_at)}
                  {ev.note && step !== "new" ? ` · ${ev.note}` : ""}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
