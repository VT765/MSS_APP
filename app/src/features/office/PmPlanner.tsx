import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarCheck } from "lucide-react";
import { useBanks, useJobs } from "../../shared/lib/data";
import { addDays, fmtShortDate, todayIST } from "../../shared/lib/format";
import { errorText } from "../../shared/lib/supabase";
import type { Job } from "../../shared/lib/types";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { Button, Chips, EmptyState, ErrorBox, Select, ListSkeleton } from "../../shared/ui/ui";
import { JobCard } from "../jobs/JobCard";
import { AssignSheet } from "../jobs/JobDetail";

type W = "overdue" | "month" | "next60" | "all" | "planned";

export default function PmPlanner() {
  const [params, setParams] = useSearchParams();
  const w = (params.get("w") as W) || "next60";
  const [area, setArea] = useState("");
  const [bank, setBank] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [assignOpen, setAssignOpen] = useState(false);
  const today = todayIST();
  const { data: banks } = useBanks();

  const pending = useJobs({ scope: "pm-pending", type: "pm", statuses: ["new", "on_hold"], order: "due", limit: 2000 });
  const planned = useJobs({ scope: "pm-planned", type: "pm", statuses: ["assigned", "reached", "resolved"], order: "scheduled", limit: 1000 });
  const source = w === "planned" ? planned : pending;

  const monthEnd = (() => {
    const [y, m] = today.split("-").map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  })();

  const rows = useMemo(() => {
    let list = source.data ?? [];
    if (w === "overdue") list = list.filter((j) => j.due_date && j.due_date < today);
    if (w === "month") list = list.filter((j) => j.due_date && j.due_date <= monthEnd);
    if (w === "next60") list = list.filter((j) => j.due_date && j.due_date <= addDays(today, 60));
    if (area) list = list.filter((j) => (j.area ?? "") === area);
    if (bank) list = list.filter((j) => j.bank_id === bank);
    return list;
  }, [source.data, w, area, bank, today, monthEnd]);

  const areas = useMemo(() => [...new Set((source.data ?? []).map((j) => j.area ?? "").filter(Boolean))].sort(), [source.data]);

  // group by area so one technician can cover nearby branches in a day
  const groups = useMemo(() => {
    const m = new Map<string, Job[]>();
    for (const j of rows) {
      const k = w === "planned" ? `${fmtShortDate(j.scheduled_date)} · ${j.technician_name ?? "—"}` : j.area || "No area set";
      m.set(k, [...(m.get(k) ?? []), j]);
    }
    return [...m.entries()];
  }, [rows, w]);

  const toggle = (id: string) => {
    const n = new Set(picked);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setPicked(n);
  };
  const pickedJobs = rows.filter((j) => picked.has(j.id));

  return (
    <>
      <TopBar title="PM planner" subtitle="Pick visits, assign a technician and a day" />
      <Page className="space-y-3 pb-28">
        <Chips
          options={[
            { value: "overdue", label: "Overdue" },
            { value: "month", label: "Due this month" },
            { value: "next60", label: "Next 60 days" },
            { value: "all", label: "All pending" },
            { value: "planned", label: "Planned" },
          ]}
          value={w}
          onChange={(v) => {
            setPicked(new Set());
            const p = new URLSearchParams(params);
            p.set("w", v);
            setParams(p, { replace: true });
          }}
        />
        <div className="grid grid-cols-2 gap-2">
          <Select value={area} onChange={(e) => setArea(e.target.value)} aria-label="Area">
            <option value="">All areas</option>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
          <Select value={bank} onChange={(e) => setBank(e.target.value)} aria-label="Bank">
            <option value="">All banks</option>
            {banks?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code}
              </option>
            ))}
          </Select>
        </div>

        {source.isLoading && <ListSkeleton />}
        {source.error && !source.data && <ErrorBox message={errorText(source.error)} onRetry={source.refetch} />}
        {source.data && rows.length === 0 && (
          <EmptyState icon={<CalendarCheck className="h-10 w-10" />} title="No PM visits here" text="PM visits are created automatically when you add an AMC contract." />
        )}

        {groups.map(([name, jobs]) => (
          <div key={name}>
            <div className="mb-1.5 mt-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                {name} <span className="font-normal text-ink-muted">({jobs.length})</span>
              </h3>
              {w !== "planned" && (
                <button
                  className="text-sm font-medium text-accent"
                  onClick={() => {
                    const n = new Set(picked);
                    const all = jobs.every((j) => n.has(j.id));
                    jobs.forEach((j) => (all ? n.delete(j.id) : n.add(j.id)));
                    setPicked(n);
                  }}
                >
                  {jobs.every((j) => picked.has(j.id)) ? "Unselect" : "Select all"}
                </button>
              )}
            </div>
            <div className="space-y-2">
              {jobs.map((j) =>
                w === "planned" ? (
                  <JobCard key={j.id} job={j} to={`/o/jobs/${j.id}`} />
                ) : (
                  <JobCard key={j.id} job={j} to={`/o/jobs/${j.id}`} selectable selected={picked.has(j.id)} onToggle={() => toggle(j.id)} />
                ),
              )}
            </div>
          </div>
        ))}
      </Page>

      {picked.size > 0 && (
        <div className="fixed inset-x-0 bottom-[68px] z-20 mx-auto max-w-md border-t border-ink-line bg-surface px-4 py-3">
          <Button full onClick={() => setAssignOpen(true)}>
            Assign {picked.size} visit{picked.size > 1 ? "s" : ""}
          </Button>
        </div>
      )}
      <AssignSheet open={assignOpen} onClose={() => setAssignOpen(false)} jobs={pickedJobs} onDone={() => setPicked(new Set())} />
    </>
  );
}
