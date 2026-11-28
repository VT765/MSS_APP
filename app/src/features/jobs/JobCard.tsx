import { Link } from "react-router-dom";
import { AlertTriangle, CalendarDays, MapPin, User } from "lucide-react";
import type { Job } from "../../shared/lib/types";
import { equipmentLabel, fmtShortDate, isPmOverdue } from "../../shared/lib/format";
import { Pill, StatusBadge } from "../../shared/ui/ui";

export function JobCard({
  job,
  to,
  showTech = true,
  selectable,
  selected,
  onToggle,
  statusOverride,
}: {
  job: Job;
  to: string;
  showTech?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onToggle?: () => void;
  statusOverride?: Job["status"];
}) {
  const overdue = isPmOverdue(job);
  const body = (
    <div className="min-w-0 flex-1">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold text-ink">
            {job.bank_code} · {job.site_name}
          </div>
          <div className="mt-0.5 text-xs text-ink-muted">
            {job.job_number} · {job.job_type === "pm" ? "PM visit" : equipmentLabel(job.equipment_type)}
          </div>
        </div>
        <StatusBadge status={statusOverride ?? job.status} jobType={job.job_type} overdue={overdue} />
      </div>
      {job.job_type === "complaint" && job.problem && <p className="mt-1.5 line-clamp-2 text-sm text-ink">{job.problem}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
        {job.priority === "urgent" && (
          <Pill tone="red">
            <AlertTriangle className="mr-1 h-3 w-3" /> Urgent
          </Pill>
        )}
        {job.status === "on_hold" && job.hold_reason && <Pill tone="amber">{job.hold_reason}</Pill>}
        {job.area && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" /> {job.area}
          </span>
        )}
        {(job.scheduled_date || job.due_date) && (
          <span className={`inline-flex items-center gap-1 ${overdue ? "font-semibold text-red-700" : ""}`}>
            <CalendarDays className="h-3.5 w-3.5" />
            {job.scheduled_date ? `Planned ${fmtShortDate(job.scheduled_date)}` : `Due ${fmtShortDate(job.due_date)}`}
          </span>
        )}
        {showTech && job.technician_name && (
          <span className="inline-flex items-center gap-1">
            <User className="h-3.5 w-3.5" /> {job.technician_name}
          </span>
        )}
      </div>
    </div>
  );

  if (selectable) {
    return (
      <div className={`card flex items-start gap-3 p-3.5 ${selected ? "border-brand bg-brand-tint" : ""}`}>
        <input type="checkbox" className="mt-1 h-5 w-5 accent-brand" checked={selected} onChange={onToggle} aria-label="Select" />
        <Link to={to} className="min-w-0 flex-1">
          {body}
        </Link>
      </div>
    );
  }
  return (
    <Link to={to} className="card block p-3.5 active:bg-brand-tint">
      {body}
    </Link>
  );
}
