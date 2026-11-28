import { useState } from "react";
import { BriefcaseBusiness, History, LogOut } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useLiveRefresh, useQuery } from "../../lib/useQuery";
import type { Job, JobType } from "../../lib/types";
import { OPEN_STATUSES } from "../../lib/format";
import { Page, TopBar } from "../../components/AppShell";
import { Button, Chips, EmptyState, ErrorBox, InfoRow, Spinner } from "../../components/ui";
import { JobCard } from "../../components/JobCard";

/** Open jobs assigned to me: in-progress first, then complaints oldest first / PM by date */
export function TechJobs() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<JobType>("complaint");

  const q = useQuery(
    () => supabase.from("job_list").select("*").eq("technician_id", profile!.id).in("status", OPEN_STATUSES).order("created_at"),
    [],
  );
  useLiveRefresh(["jobs"], q.refetch, `technician_id=eq.${profile!.id}`);

  const all = (q.data ?? []) as Job[];
  const rank = (j: Job) => (j.status === "on_site" ? 0 : j.status === "on_the_way" ? 1 : 2);
  const jobs = all
    .filter((j) => j.job_type === tab)
    .sort((a, b) => rank(a) - rank(b) || (a.scheduled_date ?? a.created_at).localeCompare(b.scheduled_date ?? b.created_at));
  const count = (t: JobType) => all.filter((j) => j.job_type === t).length;

  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

  return (
    <>
      <header className="pt-safe border-b border-ink-line bg-white px-4 pb-4 pt-5">
        <p className="text-xs text-ink-muted">{today}</p>
        <h1 className="text-xl font-semibold">My jobs</h1>
      </header>
      <Page>
        <Chips<JobType>
          value={tab}
          onChange={setTab}
          options={[
            { value: "complaint", label: `Complaints (${count("complaint")})` },
            { value: "pm_visit", label: `PM visits (${count("pm_visit")})` },
          ]}
        />
        <div className="mt-4 space-y-2">
          {q.loading && <Spinner />}
          {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
          {!q.loading && jobs.length === 0 && <EmptyState icon={<BriefcaseBusiness className="h-10 w-10" />} title="No jobs right now" text="New jobs from the office will appear here." />}
          {jobs.map((j) => <JobCard key={j.id} job={j} to={`/t/jobs/${j.id}`} />)}
        </div>
      </Page>
    </>
  );
}

export function TechHistory() {
  const { profile } = useAuth();
  const q = useQuery(
    () => supabase.from("job_list").select("*").eq("technician_id", profile!.id).eq("status", "resolved").order("resolved_at", { ascending: false }).limit(100),
    [],
  );
  const jobs = (q.data ?? []) as Job[];
  return (
    <>
      <TopBar title="History" subtitle="Completed jobs" />
      <Page>
        {q.loading && <Spinner />}
        {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
        {!q.loading && jobs.length === 0 && <EmptyState icon={<History className="h-10 w-10" />} title="No completed jobs yet" />}
        <div className="space-y-2">{jobs.map((j) => <JobCard key={j.id} job={j} to={`/t/jobs/${j.id}`} />)}</div>
      </Page>
    </>
  );
}

export function TechProfile() {
  const { profile, signOut } = useAuth();
  return (
    <>
      <TopBar title="Profile" />
      <Page>
        <div className="flex flex-col items-center py-6">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-2xl font-bold text-white">{profile?.full_name[0]}</div>
          <p className="mt-3 text-lg font-semibold">{profile?.full_name}</p>
          <p className="text-sm text-ink-muted">Technician</p>
        </div>
        <div className="card divide-y divide-ink-line px-3.5">
          <InfoRow label="Mobile">{profile?.phone ?? "—"}</InfoRow>
          <InfoRow label="Email">{profile?.email ?? "—"}</InfoRow>
          <InfoRow label="Area">{profile?.area ?? "—"}</InfoRow>
        </div>
        <Button variant="secondary" full className="mt-6" onClick={signOut}><LogOut className="h-4 w-4" /> Sign out</Button>
      </Page>
    </>
  );
}
