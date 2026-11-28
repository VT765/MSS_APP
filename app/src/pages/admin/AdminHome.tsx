import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Inbox } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useLiveRefresh, useQuery } from "../../lib/useQuery";
import type { DashboardCounts, Job, Technician } from "../../lib/types";
import { OPEN_STATUSES, statusLabel } from "../../lib/format";
import { Page } from "../../components/AppShell";
import { Button, EmptyState, ErrorBox, SectionTitle, Spinner, StatCard } from "../../components/ui";
import { JobCard } from "../../components/JobCard";
import { AssignSheet } from "../../components/AssignSheet";

export default function AdminHome() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [assign, setAssign] = useState<Job | null>(null);

  const q = useQuery(async () => {
    const [counts, fresh, techs, active] = await Promise.all([
      supabase.rpc("dashboard_counts"),
      supabase.from("job_list").select("*").eq("job_type", "complaint").eq("status", "new").order("created_at", { ascending: false }).limit(10),
      supabase.from("technician_directory").select("*").order("full_name"),
      supabase.from("job_list").select("*").in("status", OPEN_STATUSES).not("technician_id", "is", null),
    ]);
    const error = counts.error ?? fresh.error ?? techs.error ?? active.error;
    if (error) return { data: null, error };
    return {
      data: {
        counts: counts.data as DashboardCounts,
        fresh: (fresh.data ?? []) as Job[],
        techs: (techs.data ?? []) as Technician[],
        active: (active.data ?? []) as Job[],
      },
      error: null,
    };
  }, []);
  useLiveRefresh(["jobs"], q.refetch);

  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
  const c = q.data?.counts;

  return (
    <>
      <header className="pt-safe border-b border-ink-line bg-white px-4 pb-4 pt-5">
        <p className="text-xs text-ink-muted">{today}</p>
        <h1 className="text-xl font-semibold">Hello, {profile?.full_name.split(" ")[0]}</h1>
      </header>
      <Page>
        {q.loading && <Spinner />}
        {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
        {c && q.data && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <StatCard label="New complaints" value={c.new_complaints} alert={c.new_complaints > 0} onClick={() => navigate("/a/complaints?status=new")} />
              <StatCard label="Open complaints" value={c.open_complaints} onClick={() => navigate("/a/complaints")} />
              <StatCard label={`PM due this month${c.pm_overdue ? ` · ${c.pm_overdue} overdue` : ""}`} value={c.pm_due_this_month} alert={c.pm_overdue > 0} onClick={() => navigate("/a/pm")} />
              <StatCard label="AMC ending in 30 days" value={c.amc_expiring_30d} alert={c.amc_expiring_30d > 0} onClick={() => navigate("/a/amc")} />
            </div>

            <SectionTitle>Technicians today</SectionTitle>
            {q.data.techs.length === 0 ? (
              <p className="text-sm text-ink-muted">No technicians yet. <Link to="/a/more" className="text-brand">Add one</Link>.</p>
            ) : (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
                {q.data.techs.map((t) => {
                  const current = q.data!.active.find((j) => j.technician_id === t.id && (j.status === "on_site" || j.status === "on_the_way"))
                    ?? q.data!.active.find((j) => j.technician_id === t.id);
                  const count = q.data!.active.filter((j) => j.technician_id === t.id).length;
                  return (
                    <div key={t.id} className="card w-40 shrink-0 p-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-tint text-sm font-bold text-brand">{t.full_name[0]}</div>
                      <p className="mt-2 truncate text-sm font-semibold">{t.full_name}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {current ? `${statusLabel(current.status, current.job_type)} · ${current.site_name}` : "Free"}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">{count} open job{count === 1 ? "" : "s"}</p>
                    </div>
                  );
                })}
              </div>
            )}

            <SectionTitle action={<Link to="/a/complaints" className="text-sm font-medium text-brand">See all</Link>}>New complaints</SectionTitle>
            {q.data.fresh.length === 0 ? (
              <EmptyState icon={<Inbox className="h-10 w-10" />} title="No new complaints" text="All complaints are assigned." />
            ) : (
              <div className="space-y-2">
                {q.data.fresh.map((j) => (
                  <div key={j.id}>
                    <JobCard job={j} to={`/a/jobs/${j.id}`} />
                    <Button full variant="secondary" className="mt-1 min-h-[38px] py-1.5 text-sm" onClick={() => setAssign(j)}>Assign</Button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Page>
      {assign && (
        <AssignSheet
          jobIds={[assign.id]}
          summary={`${assign.job_number} · ${assign.site_name}`}
          onClose={() => setAssign(null)}
          onDone={() => {
            setAssign(null);
            q.refetch();
          }}
        />
      )}
    </>
  );
}
