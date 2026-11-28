import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ClipboardList, Search } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useLiveRefresh, useQuery } from "../../lib/useQuery";
import type { Job, JobStatus } from "../../lib/types";
import { Page, TopBar } from "../../components/AppShell";
import { Chips, EmptyState, ErrorBox, Spinner } from "../../components/ui";
import { JobCard } from "../../components/JobCard";

type Filter = "all" | JobStatus | "in_progress";

export default function AdminComplaints() {
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") as Filter) ?? "all";
  const [bank, setBank] = useState("all");
  const [search, setSearch] = useState("");

  const q = useQuery(
    () =>
      supabase
        .from("job_list")
        .select("*")
        .eq("job_type", "complaint")
        .order("created_at", { ascending: false })
        .limit(300),
    [],
  );
  useLiveRefresh(["jobs"], q.refetch);

  const jobs = useMemo(() => {
    const s = search.trim().toLowerCase();
    return ((q.data ?? []) as Job[]).filter((j) => {
      if (status === "in_progress" && !["on_the_way", "on_site"].includes(j.status)) return false;
      if (status !== "all" && status !== "in_progress" && j.status !== status) return false;
      if (bank !== "all" && j.bank_code !== bank) return false;
      if (s && ![j.job_number, j.site_name, j.site_code, j.area, j.problem, j.technician_name].some((v) => v?.toLowerCase().includes(s))) return false;
      return true;
    });
  }, [q.data, status, bank, search]);

  const banks = Array.from(new Set(((q.data ?? []) as Job[]).map((j) => j.bank_code))).sort();

  return (
    <>
      <TopBar title="Complaints" subtitle={q.data ? `${jobs.length} shown` : undefined} />
      <Page>
        <div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-ink-muted" />
          <input className="input pl-9" placeholder="Search ticket, branch, area, technician" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="mt-3">
          <Chips<Filter>
            value={status}
            onChange={(v) => setParams(v === "all" ? {} : { status: v }, { replace: true })}
            options={[
              { value: "all", label: "All" },
              { value: "new", label: "New" },
              { value: "assigned", label: "Assigned" },
              { value: "in_progress", label: "In progress" },
              { value: "resolved", label: "Resolved" },
              { value: "cancelled", label: "Cancelled" },
            ]}
          />
        </div>
        {banks.length > 1 && (
          <div className="mt-2">
            <Chips value={bank} onChange={setBank} options={[{ value: "all", label: "All banks" }, ...banks.map((b) => ({ value: b, label: b }))]} />
          </div>
        )}
        <div className="mt-4 space-y-2">
          {q.loading && <Spinner />}
          {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
          {!q.loading && jobs.length === 0 && <EmptyState icon={<ClipboardList className="h-10 w-10" />} title="No complaints match" />}
          {jobs.map((j) => <JobCard key={j.id} job={j} to={`/a/jobs/${j.id}`} showTech />)}
        </div>
      </Page>
    </>
  );
}
