import { useMemo, useState } from "react";
import { PushPrompt } from "../../shared/ui/PushSettings";
import { Link } from "react-router-dom";
import { AlertTriangle, BriefcaseBusiness, ChevronRight, History, MapPin, Navigation, Phone } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { useJobs } from "../../shared/lib/data";
import { addDays, dateIST, equipmentLabel, mapsLink, telLink, todayIST } from "../../shared/lib/format";
import { errorText } from "../../shared/lib/supabase";
import type { Job } from "../../shared/lib/types";
import { useOutbox } from "../../shared/offline/outbox";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { HomeHeader } from "../../shared/ui/HomeHeader";
import { Chips, EmptyState, ErrorBox, SectionTitle, ListSkeleton, StatusBadge } from "../../shared/ui/ui";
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

  return (
    <>
      <HomeHeader name={me.full_name} profilePath="/t/profile">
        {data
          ? now.length
            ? `${now.length} job${now.length > 1 ? "s" : ""} to do today${doneCount ? ` · ${doneCount} done` : ""}`
            : doneCount
              ? `All done for today · ${doneCount} completed`
              : "No jobs yet today"
          : "Loading your jobs…"}
      </HomeHeader>
      <Page className="-mt-9 pt-0">
        {isLoading && <ListSkeleton />}
        {error && !data && <ErrorBox message={errorText(error)} onRetry={refetch} />}
        {data && (
          <>
            <div className="mb-2 grid grid-cols-3 gap-2 text-center">
              <Count n={now.length} label="To do today" />
              <Count n={later.length} label="Coming up" />
              <Count n={doneCount} label="Done today" />
            </div>
            <PushPrompt />
            {now.length === 0 ? (
              <EmptyState icon={<BriefcaseBusiness className="h-8 w-8" />} title="No jobs for today" text="New jobs from the office appear here instantly." />
            ) : (
              <>
                <SectionTitle>Up next</SectionTitle>
                <UpNext job={sortJobs(now)[0].job} status={sortJobs(now)[0].status} />
                {now.length > 1 && (
                  <>
                    <SectionTitle>Then today</SectionTitle>
                    <JobList rows={sortJobs(now).slice(1)} />
                  </>
                )}
              </>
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
      <div className="num text-xl font-bold">{n}</div>
      <div className="text-[11px] font-medium text-ink-muted">{label}</div>
    </div>
  );
}

// urgent first, then work already started (at site, report pending, on hold), then by planned date
const ORDER: Record<string, number> = { reached: 0, resolved: 1, on_hold: 2, assigned: 3 };
function sortJobs(rows: { job: Job; status: Job["status"] }[]) {
  return [...rows].sort(
    (a, b) =>
      Number(b.job.priority === "urgent") - Number(a.job.priority === "urgent") ||
      (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) ||
      (a.job.scheduled_date ?? "").localeCompare(b.job.scheduled_date ?? ""),
  );
}

function JobList({ rows }: { rows: { job: Job; status: Job["status"] }[] }) {
  return (
    <div className="space-y-2.5">
      {sortJobs(rows).map(({ job, status }) => (
        <JobCard key={job.id} job={job} to={`/t/jobs/${job.id}`} showTech={false} statusOverride={status} />
      ))}
    </div>
  );
}

/** The job to do next, with the actions a technician needs on the road */
export function UpNext({ job, status }: { job: Job; status: Job["status"] }) {
  const map = mapsLink(job.site_lat, job.site_lng, [job.site_name, job.site_address, job.city].filter(Boolean).join(", "));
  const phone = telLink(job.bm_phone ?? job.site_phone);
  return (
    <div className="overflow-hidden rounded-xl bg-brand text-white shadow-raised">
      <Link to={`/t/jobs/${job.id}`} className="block p-4 active:bg-brand-dark">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-white/70">
              {job.job_number} · {job.job_type === "pm" ? "PM visit" : equipmentLabel(job.equipment_type)}
            </div>
            <div className="mt-0.5 text-lg font-bold leading-snug">
              {job.bank_code} · {job.site_name}
            </div>
          </div>
          <span className="shrink-0">
            <StatusBadge status={status} jobType={job.job_type} />
          </span>
        </div>
        {job.site_address && (
          <div className="mt-2 flex gap-1.5 text-sm text-white/85">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {job.site_address}
          </div>
        )}
        {job.priority === "urgent" && (
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-red-700">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Urgent
          </span>
        )}
        {job.job_type === "complaint" && job.problem && <p className="mt-2 line-clamp-2 text-sm text-white">{job.problem}</p>}
        <div className="mt-3 flex items-center gap-1 text-sm font-semibold">
          Open job <ChevronRight className="h-4 w-4" aria-hidden />
        </div>
      </Link>
      <div className="grid grid-cols-2 border-t border-white/15">
        {map ? (
          <a href={map} target="_blank" rel="noreferrer" className="flex min-h-[52px] items-center justify-center gap-2 text-sm font-semibold hover:bg-surface/10 active:bg-surface/20">
            <Navigation className="h-4 w-4" aria-hidden /> Directions
          </a>
        ) : (
          <span />
        )}
        {phone ? (
          <a href={phone} className="flex min-h-[52px] items-center justify-center gap-2 border-l border-white/15 text-sm font-semibold hover:bg-surface/10 active:bg-surface/20">
            <Phone className="h-4 w-4" aria-hidden /> Call {job.bm_phone ? "BM" : "branch"}
          </a>
        ) : (
          <span className="border-l border-white/15" />
        )}
      </div>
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
        {isLoading && <ListSkeleton />}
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
