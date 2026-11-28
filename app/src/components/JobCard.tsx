import { Link } from "react-router-dom";
import { CalendarDays, Clock, MapPin, User, Wrench } from "lucide-react";
import type { Job } from "../lib/types";
import { equipmentLabel, fmtDate, fmtDateTime, isOverdue } from "../lib/format";
import { StatusBadge } from "./ui";

/** Card used in every job list (client, admin, technician) */
export function JobCard({ job, to, showSite = true, showTech = false }: { job: Job; to: string; showSite?: boolean; showTech?: boolean }) {
  const pm = job.job_type === "pm_visit";
  return (
    <Link to={to} className="card block p-3.5 active:bg-brand-tint">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-muted">{job.job_number}</p>
          <p className="mt-0.5 truncate font-semibold text-ink">
            {pm ? "PM Visit" : `${equipmentLabel(job.equipment_type)} – ${job.problem}`}
          </p>
        </div>
        <StatusBadge status={job.status} jobType={job.job_type} overdue={isOverdue(job)} />
      </div>

      <div className="mt-2.5 space-y-1 text-[13px] text-ink-muted">
        {showSite && (
          <p className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {job.bank_code} · {job.site_name}
              {job.area ? `, ${job.area}` : ""}
            </span>
          </p>
        )}
        <p className="flex items-center gap-1.5">
          {pm ? <CalendarDays className="h-3.5 w-3.5 shrink-0" /> : <Clock className="h-3.5 w-3.5 shrink-0" />}
          {pm ? `Scheduled ${fmtDate(job.scheduled_date)}` : `Raised ${fmtDateTime(job.created_at)}`}
        </p>
        {showTech && (
          <p className="flex items-center gap-1.5">
            {job.technician_name ? <User className="h-3.5 w-3.5 shrink-0" /> : <Wrench className="h-3.5 w-3.5 shrink-0" />}
            {job.technician_name ?? "Not assigned"}
          </p>
        )}
      </div>
    </Link>
  );
}
