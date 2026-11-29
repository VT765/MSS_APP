import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, Download, Plus, Search, X } from "lucide-react";
import { useJobs, type JobFilter } from "../../shared/lib/data";
import { addDays, equipmentLabel, fmtDate, fmtDateTime, statusLabel, todayIST } from "../../shared/lib/format";
import { errorText } from "../../shared/lib/supabase";
import { downloadFile, toCsv } from "../../shared/lib/device";
import { Fab, Page, TopBar } from "../../shared/ui/AppShell";
import { Button, Chips, EmptyState, ErrorBox, ListSkeleton } from "../../shared/ui/ui";
import { JobCard } from "../jobs/JobCard";

type F = "open" | "new" | "on_hold" | "today" | "completed" | "cancelled";
type T = "all" | "complaint" | "pm";

const filters = (f: F, t: T): Omit<JobFilter, "scope"> => {
  const type = t === "all" ? undefined : t;
  const today = todayIST();
  switch (f) {
    case "new":
      return { type, statuses: ["new"], order: "created" };
    case "on_hold":
      return { type, statuses: ["on_hold"], order: "created" };
    case "today":
      return { type, scheduledFrom: today, scheduledTo: today, order: "scheduled" };
    case "completed":
      return { type, statuses: ["completed"], completedFrom: addDays(today, -90), order: "completed" };
    case "cancelled":
      return { type, statuses: ["cancelled"], order: "created" };
    default:
      // open complaints + PM visits already planned (unplanned PMs live in the PM planner)
      return { type, statuses: ["new", "assigned", "reached", "on_hold", "resolved"], order: "created" };
  }
};

export default function JobsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const f = (params.get("f") as F) || "open";
  const t = (params.get("t") as T) || "all";
  // search is kept in the address, so it is still there after opening a job and coming back
  const q = params.get("q") ?? "";
  const setQ = (v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set("q", v);
    else p.delete("q");
    setParams(p, { replace: true });
  };
  const { data, isLoading, error, refetch } = useJobs({ scope: `office-${f}-${t}`, ...filters(f, t), limit: 500 });

  const rows = useMemo(() => {
    let list = data ?? [];
    if (f === "open" && t === "all") list = list.filter((j) => !(j.job_type === "pm" && j.status === "new"));
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((j) =>
      [j.job_number, j.site_name, j.branch_code, j.area, j.problem, j.technician_name, j.caller_name, j.bank_code].filter(Boolean).join(" ").toLowerCase().includes(s),
    );
  }, [data, q, f, t]);

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    p.set(k, v);
    setParams(p, { replace: true });
  };

  const exportCsv = () =>
    downloadFile(
      new Blob(
        [
          toCsv(
            rows.map((j) => ({
              job_number: j.job_number,
              type: j.job_type === "pm" ? "PM visit" : "Complaint",
              bank: j.bank_code,
              branch: j.site_name,
              branch_code: j.branch_code,
              area: j.area,
              equipment: equipmentLabel(j.equipment_type),
              problem: j.problem,
              status: statusLabel(j.status, j.job_type),
              technician: j.technician_name,
              received: fmtDateTime(j.created_at),
              planned: fmtDate(j.scheduled_date),
              completed: fmtDateTime(j.completed_at),
            })),
          ),
        ],
        { type: "text/csv" },
      ),
      `jobs-${f}-${todayIST()}.csv`,
    );

  return (
    <>
      <TopBar title="Jobs" right={rows.length > 0 && <Button small variant="ghost" onClick={exportCsv} aria-label="Export to Excel"><Download className="h-4 w-4" /> Excel</Button>} />
      <Page className="space-y-3 pb-20">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            className="input pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden"
            placeholder="Search job no., branch, problem, technician"
            aria-label="Search jobs"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-ink-muted"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <Chips
          options={[
            { value: "open", label: "Open" },
            { value: "new", label: "New" },
            { value: "on_hold", label: "On hold" },
            { value: "today", label: "Today" },
            { value: "completed", label: "Completed" },
            { value: "cancelled", label: "Cancelled" },
          ]}
          value={f}
          onChange={(v) => set("f", v)}
        />
        <Chips
          options={[
            { value: "all", label: "All types" },
            { value: "complaint", label: "Complaints" },
            { value: "pm", label: "PM visits" },
          ]}
          value={t}
          onChange={(v) => set("t", v)}
        />
        {isLoading && <ListSkeleton />}
        {error && !data && <ErrorBox message={errorText(error)} onRetry={refetch} />}
        {data && rows.length > 0 && (
          <p className="text-xs text-ink-muted" aria-live="polite">
            {rows.length} job{rows.length > 1 ? "s" : ""}
            {q.trim() ? ` matching “${q.trim()}”` : ""}
          </p>
        )}
        {data && rows.length === 0 && (
          <EmptyState
            icon={<ClipboardList className="h-10 w-10" />}
            title={q.trim() ? `Nothing matches “${q.trim()}”` : "No jobs here"}
            text={q.trim() ? "Try the job number, branch code or the area." : undefined}
            action={
              q.trim() ? (
                <Button small variant="secondary" onClick={() => setQ("")}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        )}
        <div className="space-y-2">
          {rows.map((j) => (
            <JobCard key={j.id} job={j} to={`/o/jobs/${j.id}`} />
          ))}
        </div>
      </Page>
      <Fab icon={Plus} label="New complaint" onClick={() => navigate("/o/jobs/new")} />
    </>
  );
}
