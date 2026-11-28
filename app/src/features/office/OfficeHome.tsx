import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { AlertOctagon, CalendarClock, CalendarDays, CheckCircle2, CircleDot, FileWarning, PauseCircle, Plus } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { useDashboard, useJobs, useTechnicians } from "../../shared/lib/data";
import { fmtDate, todayIST } from "../../shared/lib/format";
import { errorText } from "../../shared/lib/supabase";
import { Fab, Page, TopBar } from "../../shared/ui/AppShell";
import { EmptyState, ErrorBox, SectionTitle, StatCard, StatusBadge } from "../../shared/ui/ui";
import { JobCard } from "../jobs/JobCard";
import { Link } from "react-router-dom";

export default function OfficeHome() {
  const me = useMe();
  const navigate = useNavigate();
  const today = todayIST();
  const { data: c, error } = useDashboard();
  const { data: techs } = useTechnicians();
  const { data: todayJobs } = useJobs({ scope: `office-today-${today}`, scheduledFrom: today, scheduledTo: today, order: "scheduled" });
  const { data: attention } = useJobs({ scope: "office-attention", statuses: ["new", "on_hold"], type: undefined, order: "created", limit: 30 });

  const board = useMemo(() => {
    const by = new Map<string, NonNullable<typeof todayJobs>>();
    for (const j of todayJobs ?? []) {
      if (!j.technician_id || j.status === "cancelled") continue;
      by.set(j.technician_id, [...(by.get(j.technician_id) ?? []), j]);
    }
    return (techs ?? []).map((t) => ({ tech: t, jobs: by.get(t.id) ?? [] }));
  }, [todayJobs, techs]);

  const needs = (attention ?? []).filter((j) => j.job_type === "complaint" || j.status === "on_hold");

  return (
    <>
      <TopBar title="Maruti Sales & Service" subtitle={fmtDate(today)} />
      <Page>
        <div className="mb-4">
          <p className="text-sm text-ink-muted">{greeting()},</p>
          <h2 className="text-xl font-bold text-ink">{me.full_name.split(" ")[0]}</h2>
        </div>
        {error && <ErrorBox message={errorText(error)} />}
        <div className="grid grid-cols-2 gap-2">
          <StatCard label="New complaints" value={c?.new_complaints} alert={!!c?.new_complaints} icon={<CircleDot className="h-5 w-5" />} tone="ink" onClick={() => navigate("/o/jobs?f=new")} />
          <StatCard label="On hold" value={c?.on_hold} alert={!!c?.on_hold} icon={<PauseCircle className="h-5 w-5" />} tone="warn" onClick={() => navigate("/o/jobs?f=on_hold")} />
          <StatCard label="Planned today" value={c?.today_planned} icon={<CalendarDays className="h-5 w-5" />} onClick={() => navigate("/o/jobs?f=today")} />
          <StatCard label="Completed today" value={c?.completed_today} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" onClick={() => navigate("/o/jobs?f=completed")} />
          <StatCard label="PM overdue" value={c?.pm_overdue} alert={!!c?.pm_overdue} icon={<AlertOctagon className="h-5 w-5" />} tone="danger" onClick={() => navigate("/o/pm?w=overdue")} />
          <StatCard label="PM due this month" value={c?.pm_due_month} icon={<CalendarClock className="h-5 w-5" />} onClick={() => navigate("/o/pm?w=month")} />
        </div>
        {!!c?.amc_expiring_30d && (
          <button onClick={() => navigate("/o/amc?f=expiring")} className="press mt-2 flex min-h-[52px] w-full items-center gap-3 rounded-lg border border-warn/30 bg-warn-tint p-3 text-left text-sm text-amber-900">
            <FileWarning className="h-5 w-5 shrink-0 text-warn" aria-hidden />
            <span>
              <b>{c.amc_expiring_30d}</b> AMC contract{c.amc_expiring_30d > 1 ? "s" : ""} end in the next 30 days. Tap to renew.
            </span>
          </button>
        )}

        <SectionTitle>Needs attention</SectionTitle>
        {needs.length === 0 ? (
          <p className="text-sm text-ink-muted">Nothing waiting. New complaints and jobs on hold show here.</p>
        ) : (
          <div className="space-y-2">
            {needs.slice(0, 8).map((j) => (
              <JobCard key={j.id} job={j} to={`/o/jobs/${j.id}`} />
            ))}
          </div>
        )}

        <SectionTitle>Today by technician</SectionTitle>
        {board.length === 0 && <EmptyState title="No technicians yet" text="Add technicians in More → Users." />}
        <div className="space-y-2">
          {board.map(({ tech, jobs }) => (
            <div key={tech.id} className="card p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-tint text-sm font-bold text-brand" aria-hidden>
                    {initials(tech.full_name)}
                  </span>
                  <div className="font-semibold">{tech.full_name}</div>
                </div>
                <div className="num text-xs font-medium text-ink-muted">
                  {jobs.filter((j) => j.status === "completed").length}/{jobs.length} done
                </div>
              </div>
              {jobs.length === 0 ? (
                <p className="mt-1 text-sm text-ink-muted">Nothing planned</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {jobs.map((j) => (
                    <li key={j.id}>
                      <Link to={`/o/jobs/${j.id}`} className="-mx-1.5 flex min-h-[44px] items-center justify-between gap-2 rounded px-1.5 text-sm hover:bg-slate-50 active:bg-brand-tint">
                        <span className="truncate">
                          {j.bank_code} {j.site_name} <span className="text-ink-muted">· {j.job_type === "pm" ? "PM" : "Complaint"}</span>
                        </span>
                        <StatusBadge status={j.status} jobType={j.job_type} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </Page>
      <Fab icon={Plus} label="New complaint" onClick={() => navigate("/o/jobs/new")} />
    </>
  );
}

function greeting() {
  const h = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
