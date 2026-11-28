import { useMemo, useState } from "react";
import { BriefcaseBusiness, History } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { useJobs } from "../../shared/lib/data";
import { addDays, dateIST, fmtDate, todayIST } from "../../shared/lib/format";
import { errorText } from "../../shared/lib/supabase";
import type { Job } from "../../shared/lib/types";
import { useOutbox } from "../../shared/offline/outbox";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { Chips, EmptyState, ErrorBox, SectionTitle, Spinner } from "../../shared/ui/ui";
import { JobCard } from "../jobs/JobCard";
import { effectiveStatus } from "../jobs/actions";

export default function TechToday() {
  const me = useMe();
  const { data, isLoading, error, refetch } = useJobs({
    scope: `tech-open-${me.id}`,
    technicianId: me.id,
    statuses: ["assigned", "reached", "on_hold", "resolved"],
    order: "scheduled",
  });
  const { items: pending } = useOutbox();
  const today = todayIST();
  const { data: doneToday } = useJobs({
    scope: `tech-done-${me.id}-${today}`,
    technicianId: me.id,
    statuses: ["completed"],
    completedFrom: `${today}T00:00:00+05:30`,
    order: "completed",
  });

  const withStatus = useMemo(
    () => (data ?? []).map((j) => ({ job: j, status: effectiveStatus(j, pending.filter((p) => p.jobId === j.id)) })),
    [data, pending],
  );
  const open = withStatus.filter((x) => x.status !== "completed");
  const now = open.filter((x) => !x.job.scheduled_date || x.job.scheduled_date <= today);
  const later = open.filter((x) => x.job.scheduled_date && x.job.scheduled_date > today);
  const doneCount = (doneToday?.length ?? 0) + (withStatus.length - open.length);

  const hour = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <>
      <TopBar title={`${hello}, ${me.full_name.split(" ")[0]}`} subtitle={fmtDate(today)} />
      <Page>
        {isLoading && <Spinner />}
        {error && !data && <ErrorBox message={errorText(error)} onRetry={refetch} />}
        {data && (
          <>
            <div className="mb-2 grid grid-cols-3 gap-2 text-center">
              <Count n={now.length} label="To do today" />
              <Count n={later.length} label="Coming up" />
              <Count n={doneCount} label="Done today" />
            </div>
            <SectionTitle>Today</SectionTitle>
            {now.length === 0 ? (
              <EmptyState icon={<BriefcaseBusiness className="h-10 w-10" />} title="No jobs for today" text="New jobs from the office appear here instantly." />
            ) : (
              <JobList rows={now} />
            )}
            {later.length > 0 && (
              <>
                <SectionTitle>Coming up</SectionTitle>
                <JobList rows={later} />
              </>
            )}
          </>
        )}
      </Page>
    </>
  );
}

function Count({ n, label }: { n: number; label: string }) {
  return (
    <div className="card py-3">
      <div className="text-xl font-bold">{n}</div>
      <div className="text-[11px] text-ink-muted">{label}</div>
    </div>
  );
}

function JobList({ rows }: { rows: { job: Job; status: Job["status"] }[] }) {
  // urgent first, then on-site / on-hold work, then by date
  const order: Record<string, number> = { reached: 0, resolved: 1, on_hold: 2, assigned: 3 };
  const sorted = [...rows].sort(
    (a, b) =>
      Number(b.job.priority === "urgent") - Number(a.job.priority === "urgent") ||
      (order[a.status] ?? 9) - (order[b.status] ?? 9) ||
      (a.job.scheduled_date ?? "").localeCompare(b.job.scheduled_date ?? ""),
  );
  return (
    <div className="space-y-2">
      {sorted.map(({ job, status }) => (
        <JobCard key={job.id} job={job} to={`/t/jobs/${job.id}`} showTech={false} statusOverride={status} />
      ))}
    </div>
  );
}

export function TechHistory() {
  const me = useMe();
  const [range, setRange] = useState<"7" | "30" | "90">("30");
  const from = addDays(dateIST(), -Number(range));
  const { data, isLoading, error, refetch } = useJobs({
    scope: `tech-history-${me.id}-${range}`,
    technicianId: me.id,
    statuses: ["completed"],
    completedFrom: from,
    order: "completed",
  });
  return (
    <>
      <TopBar title="My completed jobs" />
      <Page className="space-y-3">
        <Chips
          options={[
            { value: "7", label: "7 days" },
            { value: "30", label: "30 days" },
            { value: "90", label: "90 days" },
          ]}
          value={range}
          onChange={setRange}
        />
        {isLoading && <Spinner />}
        {error && !data && <ErrorBox message={errorText(error)} onRetry={refetch} />}
        {data?.length === 0 && <EmptyState icon={<History className="h-10 w-10" />} title="Nothing completed in this period" />}
        <div className="space-y-2">
          {data?.map((j) => (
            <JobCard key={j.id} job={j} to={`/t/jobs/${j.id}`} showTech={false} />
          ))}
        </div>
      </Page>
    </>
  );
}
