import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useLiveRefresh, useQuery } from "../../lib/useQuery";
import type { Job } from "../../lib/types";
import { fmtDate, isOpen, isOverdue } from "../../lib/format";
import { Page, TopBar } from "../../components/AppShell";
import { Button, EmptyState, ErrorBox, Spinner, StatusBadge } from "../../components/ui";
import { AssignSheet } from "../../components/AssignSheet";

const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** PM visits for one month, grouped by area, with bulk assign */
export default function AdminPmVisits() {
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState(false);
  const [showOverdue, setShowOverdue] = useState(true);

  const from = ymd(month);
  const to = ymd(new Date(month.getFullYear(), month.getMonth() + 1, 0));

  const q = useQuery(async () => {
    const [inMonth, overdue] = await Promise.all([
      supabase.from("job_list").select("*").eq("job_type", "pm_visit").gte("scheduled_date", from).lte("scheduled_date", to).order("scheduled_date"),
      supabase.from("job_list").select("*").eq("job_type", "pm_visit").lt("scheduled_date", ymd(monthStart(new Date()))).in("status", ["new", "assigned", "on_the_way", "on_site"]).order("scheduled_date"),
    ]);
    const error = inMonth.error ?? overdue.error;
    return error ? { data: null, error } : { data: { inMonth: (inMonth.data ?? []) as Job[], overdue: (overdue.data ?? []) as Job[] }, error: null };
  }, [from, to]);
  useLiveRefresh(["jobs"], q.refetch);

  const groups = useMemo(() => {
    const list = [...(showOverdue ? (q.data?.overdue ?? []) : []), ...(q.data?.inMonth ?? [])];
    const seen = new Set<string>();
    const map = new Map<string, Job[]>();
    for (const j of list) {
      if (seen.has(j.id)) continue;
      seen.add(j.id);
      const key = j.area ?? "Other";
      map.set(key, [...(map.get(key) ?? []), j]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [q.data, showOverdue]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const total = q.data?.inMonth.length ?? 0;
  const done = q.data?.inMonth.filter((j) => j.status === "resolved").length ?? 0;
  const overdueCount = q.data?.overdue.length ?? 0;

  return (
    <>
      <TopBar title="PM visits" subtitle={q.data ? `${done} of ${total} done this month` : undefined} />
      <Page>
        <div className="flex items-center justify-between">
          <button className="rounded p-2" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))} aria-label="Previous month">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <p className="font-semibold">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>
          <button className="rounded p-2" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))} aria-label="Next month">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        {overdueCount > 0 && (
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-brand" checked={showOverdue} onChange={(e) => setShowOverdue(e.target.checked)} />
            Include {overdueCount} overdue visit{overdueCount === 1 ? "" : "s"} from earlier months
          </label>
        )}

        {q.loading && <Spinner />}
        {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
        {!q.loading && groups.length === 0 && <EmptyState icon={<CalendarCheck className="h-10 w-10" />} title="No PM visits this month" />}

        <div className="mt-3 space-y-5 pb-16">
          {groups.map(([area, jobs]) => (
            <section key={area}>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
                {area} · {jobs.length}
              </h2>
              <div className="space-y-2">
                {jobs.map((j) => {
                  const selectable = ["new", "assigned"].includes(j.status);
                  return (
                    <div key={j.id} className={`card flex items-center gap-3 p-3 ${selected.has(j.id) ? "border-brand bg-brand-tint" : ""}`}>
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-brand disabled:opacity-30"
                        disabled={!selectable}
                        checked={selected.has(j.id)}
                        onChange={() => toggle(j.id)}
                        aria-label={`Select ${j.site_name}`}
                      />
                      <Link to={`/a/jobs/${j.id}`} className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{j.bank_code} · {j.site_name}</p>
                        <p className="truncate text-xs text-ink-muted">
                          {fmtDate(j.scheduled_date)} · {j.technician_name ?? "Not assigned"}
                        </p>
                      </Link>
                      <StatusBadge status={j.status} jobType="pm_visit" overdue={isOverdue(j) && isOpen(j.status)} />
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </Page>

      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-[60px] z-20 mx-auto max-w-md px-4 pb-3">
          <Button full className="shadow-lg" onClick={() => setSheet(true)}>Assign selected ({selected.size})</Button>
        </div>
      )}
      {sheet && (
        <AssignSheet
          jobIds={Array.from(selected)}
          summary={`${selected.size} PM visit${selected.size === 1 ? "" : "s"}`}
          onClose={() => setSheet(false)}
          onDone={() => {
            setSheet(false);
            setSelected(new Set());
            q.refetch();
          }}
        />
      )}
    </>
  );
}
