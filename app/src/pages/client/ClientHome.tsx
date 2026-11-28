import { Link, useNavigate } from "react-router-dom";
import { ClipboardList, Plus } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useLiveRefresh, useQuery } from "../../lib/useQuery";
import type { AmcOverview, Job, Site } from "../../lib/types";
import { fmtDate, isOpen } from "../../lib/format";
import { Page } from "../../components/AppShell";
import { Button, EmptyState, ErrorBox, SectionTitle, Spinner, StatCard } from "../../components/ui";
import { JobCard } from "../../components/JobCard";

export default function ClientHome() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const q = useQuery(async () => {
    const [site, jobs, amc] = await Promise.all([
      supabase.from("sites").select("*, banks(code, name)").eq("id", profile!.site_id!).maybeSingle(),
      supabase.from("job_list").select("*").order("created_at", { ascending: false }),
      supabase.from("amc_overview").select("*").order("end_date", { ascending: false }).limit(1),
    ]);
    const error = site.error ?? jobs.error ?? amc.error;
    if (error) return { data: null, error };
    return {
      data: { site: site.data as Site | null, jobs: (jobs.data ?? []) as Job[], amc: ((amc.data ?? [])[0] ?? null) as AmcOverview | null },
      error: null,
    };
  }, []);
  useLiveRefresh(["jobs"], q.refetch);

  const complaints = q.data?.jobs.filter((j) => j.job_type === "complaint") ?? [];
  const openCount = complaints.filter((j) => isOpen(j.status)).length;
  const amc = q.data?.amc;

  return (
    <>
      <header className="pt-safe bg-brand text-white">
        <div className="px-4 pb-5 pt-5">
          <p className="text-xs uppercase tracking-wide text-white/70">{q.data?.site?.banks?.name ?? "Bank branch"}</p>
          <h1 className="mt-0.5 text-xl font-semibold">{q.data?.site?.name ?? profile?.full_name}</h1>
          {q.data?.site?.code && <p className="text-sm text-white/80">Code {q.data.site.code}</p>}
        </div>
      </header>
      <Page>
        <Link to="/c/raise">
          <Button full className="h-14 text-base">
            <Plus className="h-5 w-5" /> Raise Complaint
          </Button>
        </Link>

        {q.loading && <Spinner />}
        {q.error && <div className="mt-4"><ErrorBox message={q.error} onRetry={q.refetch} /></div>}

        {q.data && (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <StatCard label="Open complaints" value={openCount} onClick={() => navigate("/c/complaints")} />
              <StatCard label="PM visits done" value={amc ? `${amc.pm_done}/${amc.pm_total}` : "—"} onClick={() => navigate("/c/pm")} />
              <StatCard label="AMC days left" value={amc ? Math.max(amc.days_left, 0) : "—"} alert={!!amc && amc.days_left <= 30} onClick={() => navigate("/c/amc")} />
            </div>
            {amc && <p className="mt-2 text-xs text-ink-muted">AMC valid till {fmtDate(amc.end_date)}</p>}

            <SectionTitle action={<Link to="/c/complaints" className="text-sm font-medium text-brand">See all</Link>}>Recent complaints</SectionTitle>
            {complaints.length === 0 ? (
              <EmptyState icon={<ClipboardList className="h-10 w-10" />} title="No complaints yet" text="Tap Raise Complaint if any AC, UPS, inverter or battery has a problem." />
            ) : (
              <div className="space-y-2">
                {complaints.slice(0, 3).map((j) => <JobCard key={j.id} job={j} to={`/c/jobs/${j.id}`} showSite={false} showTech />)}
              </div>
            )}
          </>
        )}
      </Page>
    </>
  );
}
