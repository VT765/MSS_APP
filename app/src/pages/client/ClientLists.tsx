import { useState } from "react";
import { CalendarCheck, ClipboardList, FileSignature, Phone } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useLiveRefresh, useQuery } from "../../lib/useQuery";
import type { AmcOverview, Job } from "../../lib/types";
import { fmtDate, isOpen } from "../../lib/format";
import { COMPANY } from "../../lib/config";
import { Page, TopBar } from "../../components/AppShell";
import { Button, Chips, EmptyState, ErrorBox, InfoRow, Spinner } from "../../components/ui";
import { JobCard } from "../../components/JobCard";

function useMyJobs(type: Job["job_type"]) {
  const q = useQuery(
    () =>
      supabase
        .from("job_list")
        .select("*")
        .eq("job_type", type)
        .order(type === "pm_visit" ? "scheduled_date" : "created_at", { ascending: type === "pm_visit" }),
    [type],
  );
  useLiveRefresh(["jobs"], q.refetch);
  return q;
}

export function ClientComplaints() {
  const [filter, setFilter] = useState<"open" | "resolved" | "all">("open");
  const q = useMyJobs("complaint");
  const jobs = ((q.data ?? []) as Job[]).filter((j) => (filter === "all" ? true : filter === "open" ? isOpen(j.status) : !isOpen(j.status)));

  return (
    <>
      <TopBar title="Complaints" />
      <Page>
        <Chips value={filter} onChange={setFilter} options={[{ value: "open", label: "Open" }, { value: "resolved", label: "Closed" }, { value: "all", label: "All" }]} />
        <div className="mt-4 space-y-2">
          {q.loading && <Spinner />}
          {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
          {!q.loading && jobs.length === 0 && <EmptyState icon={<ClipboardList className="h-10 w-10" />} title="Nothing here" />}
          {jobs.map((j) => <JobCard key={j.id} job={j} to={`/c/jobs/${j.id}`} showSite={false} showTech />)}
        </div>
      </Page>
    </>
  );
}

export function ClientPmVisits() {
  const q = useMyJobs("pm_visit");
  const jobs = (q.data ?? []) as Job[];
  const done = jobs.filter((j) => j.status === "resolved").length;

  return (
    <>
      <TopBar title="PM visits" subtitle={jobs.length ? `${done} of ${jobs.length} done` : undefined} />
      <Page>
        {q.loading && <Spinner />}
        {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
        {!q.loading && jobs.length === 0 && <EmptyState icon={<CalendarCheck className="h-10 w-10" />} title="No PM visits scheduled" />}
        <div className="space-y-2">
          {jobs.map((j) => <JobCard key={j.id} job={j} to={`/c/jobs/${j.id}`} showSite={false} showTech />)}
        </div>
      </Page>
    </>
  );
}

export function ClientAmc() {
  const q = useQuery(() => supabase.from("amc_overview").select("*").order("end_date", { ascending: false }), []);
  const list = (q.data ?? []) as AmcOverview[];
  const current = list[0];

  return (
    <>
      <TopBar title="AMC" />
      <Page>
        {q.loading && <Spinner />}
        {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
        {!q.loading && !current && <EmptyState icon={<FileSignature className="h-10 w-10" />} title="No AMC on record" text="Please contact the Maruti Service office." />}
        {current && (
          <>
            <div className={`card p-4 ${current.days_left <= 30 ? "border-brand bg-brand-tint" : ""}`}>
              <p className="text-sm text-ink-muted">Days left</p>
              <p className="text-4xl font-bold">{Math.max(current.days_left, 0)}</p>
              <p className="mt-1 text-sm text-ink-muted">{current.days_left < 0 ? "AMC has expired" : `Valid till ${fmtDate(current.end_date)}`}</p>
            </div>
            <div className="card mt-3 divide-y divide-ink-line px-3.5">
              <InfoRow label="Contract no.">{current.contract_ref ?? "—"}</InfoRow>
              <InfoRow label="Start date">{fmtDate(current.start_date)}</InfoRow>
              <InfoRow label="End date">{fmtDate(current.end_date)}</InfoRow>
              <InfoRow label="PM visits">{current.pm_done} of {current.pm_total} done</InfoRow>
            </div>
            {current.days_left <= 60 && COMPANY.helpline && (
              <a href={`tel:${COMPANY.helpline}`} className="mt-4 block">
                <Button full variant="secondary"><Phone className="h-4 w-4" /> Contact us to renew</Button>
              </a>
            )}
          </>
        )}
      </Page>
    </>
  );
}
