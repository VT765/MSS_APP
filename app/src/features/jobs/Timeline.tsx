import type { JobEvent, Profile } from "../../shared/lib/types";
import { fmtDateTime } from "../../shared/lib/format";

const TITLES: Record<string, string> = {
  created: "Created",
  assigned: "Assigned",
  reached: "Technician reached",
  on_hold: "On hold",
  resolved: "Work done",
  completed: "Report signed – completed",
  cancelled: "Cancelled",
  reopened: "Reopened",
};

export function Timeline({ events, people, pending = [] }: { events: JobEvent[]; people?: Profile[]; pending?: { label: string; createdAt: string }[] }) {
  const name = (id: string | null) => people?.find((p) => p.id === id)?.full_name;
  return (
    <ol className="relative ml-2 border-l border-ink-line">
      {events.map((e) => (
        <li key={e.id} className="mb-4 ml-4">
          <span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ${e.event === "completed" ? "bg-brand" : "bg-ink"}`} />
          <div className="text-sm font-semibold text-ink">{TITLES[e.event] ?? e.event}</div>
          <div className="text-xs text-ink-muted">
            {fmtDateTime(e.happened_at)}
            {name(e.actor_id) && ` · ${name(e.actor_id)}`}
          </div>
          {e.note && <div className="mt-0.5 text-sm text-ink">{e.note}</div>}
        </li>
      ))}
      {pending.map((p, i) => (
        <li key={i} className="mb-4 ml-4">
          <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-brand bg-surface" />
          <div className="text-sm font-semibold text-accent">{p.label.split(" – ")[0]}</div>
          <div className="text-xs text-ink-muted">{fmtDateTime(p.createdAt)} · saved on phone, waiting to send</div>
        </li>
      ))}
    </ol>
  );
}
