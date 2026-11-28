// Data hooks shared across screens. Results are cached on the phone
// (see app/providers.tsx), so lists still show without signal.
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { must, supabase } from "./supabase";
import type {
  AmcRow,
  Attachment,
  Bank,
  Company,
  DashboardCounts,
  Equipment,
  Job,
  JobEvent,
  JobReport,
  Profile,
  RegionalOffice,
  ReportOption,
  Site,
} from "./types";

export const qk = {
  company: ["company"] as const,
  banks: ["banks"] as const,
  ros: ["regional_offices"] as const,
  sites: ["sites"] as const,
  equipment: (siteId: string) => ["equipment", siteId] as const,
  options: ["report_options"] as const,
  people: ["people"] as const,
  jobs: (scope: string) => ["jobs", scope] as const,
  job: (id: string) => ["job", id] as const,
  events: (id: string) => ["events", id] as const,
  reports: (id: string) => ["reports", id] as const,
  attachments: (id: string) => ["attachments", id] as const,
  amc: ["amc"] as const,
  dashboard: ["dashboard"] as const,
};

export const useCompany = () =>
  useQuery({ queryKey: qk.company, queryFn: () => must(supabase.from("companies").select("*").single()) as Promise<Company> });

export const useBanks = () =>
  useQuery({ queryKey: qk.banks, queryFn: () => must(supabase.from("banks").select("*").order("code")) as Promise<Bank[]> });

export const useRegionalOffices = () =>
  useQuery({
    queryKey: qk.ros,
    queryFn: () => must(supabase.from("regional_offices").select("*").order("name")) as Promise<RegionalOffice[]>,
  });

export const useSites = () =>
  useQuery({
    queryKey: qk.sites,
    queryFn: () => must(supabase.from("sites").select("*").order("name").limit(5000)) as Promise<Site[]>,
  });

export const useEquipment = (siteId: string | undefined) =>
  useQuery({
    queryKey: qk.equipment(siteId ?? ""),
    enabled: !!siteId,
    queryFn: () =>
      must(supabase.from("equipment").select("*").eq("site_id", siteId!).order("equipment_type")) as Promise<Equipment[]>,
  });

export const useReportOptions = () =>
  useQuery({
    queryKey: qk.options,
    staleTime: 30 * 60 * 1000,
    queryFn: () =>
      must(supabase.from("report_options").select("*").order("sort_order").order("label")) as Promise<ReportOption[]>,
  });

/** Everyone in the company (office/admin only; technicians see just themselves) */
export const usePeople = () =>
  useQuery({
    queryKey: qk.people,
    queryFn: () => must(supabase.from("profiles").select("*").order("full_name")) as Promise<Profile[]>,
  });

export const useTechnicians = () => {
  const q = usePeople();
  return { ...q, data: q.data?.filter((p) => p.role === "technician" && p.is_active) };
};

export const useJob = (id: string | undefined) =>
  useQuery({
    queryKey: qk.job(id ?? ""),
    enabled: !!id,
    queryFn: () => must(supabase.from("job_list").select("*").eq("id", id!).maybeSingle()) as Promise<Job | null>,
  });

export const useJobEvents = (id: string | undefined) =>
  useQuery({
    queryKey: qk.events(id ?? ""),
    enabled: !!id,
    queryFn: () =>
      must(supabase.from("job_events").select("*").eq("job_id", id!).order("happened_at")) as Promise<JobEvent[]>,
  });

export const useJobReports = (id: string | undefined) =>
  useQuery({
    queryKey: qk.reports(id ?? ""),
    enabled: !!id,
    queryFn: () =>
      must(supabase.from("job_reports").select("*").eq("job_id", id!).order("version", { ascending: false })) as Promise<
        JobReport[]
      >,
  });

export const useAttachments = (id: string | undefined) =>
  useQuery({
    queryKey: qk.attachments(id ?? ""),
    enabled: !!id,
    queryFn: () =>
      must(supabase.from("attachments").select("*").eq("job_id", id!).order("taken_at")) as Promise<Attachment[]>,
  });

export const useAmc = () =>
  useQuery({
    queryKey: qk.amc,
    queryFn: () => must(supabase.from("amc_overview").select("*").order("end_date")) as Promise<AmcRow[]>,
  });

export const useDashboard = () =>
  useQuery({
    queryKey: qk.dashboard,
    queryFn: () => must(supabase.rpc("dashboard_counts")) as Promise<DashboardCounts>,
  });

/** Job lists. Filters are applied on the server; the view respects each role's access. */
export interface JobFilter {
  scope: string; // cache key
  type?: "complaint" | "pm";
  statuses?: string[];
  technicianId?: string;
  scheduledFrom?: string;
  scheduledTo?: string;
  dueTo?: string;
  completedFrom?: string;
  completedTo?: string;
  siteId?: string;
  limit?: number;
  order?: "created" | "due" | "scheduled" | "completed";
}

export const useJobs = (f: JobFilter) =>
  useQuery({
    queryKey: qk.jobs(f.scope),
    queryFn: () => fetchJobs(f),
  });

export async function fetchJobs(f: Omit<JobFilter, "scope">): Promise<Job[]> {
  let q = supabase.from("job_list").select("*");
  if (f.type) q = q.eq("job_type", f.type);
  if (f.statuses?.length) q = q.in("status", f.statuses);
  if (f.technicianId) q = q.eq("technician_id", f.technicianId);
  if (f.siteId) q = q.eq("site_id", f.siteId);
  if (f.scheduledFrom) q = q.gte("scheduled_date", f.scheduledFrom);
  if (f.scheduledTo) q = q.lte("scheduled_date", f.scheduledTo);
  if (f.dueTo) q = q.lte("due_date", f.dueTo);
  if (f.completedFrom) q = q.gte("completed_at", f.completedFrom);
  if (f.completedTo) q = q.lt("completed_at", f.completedTo);
  const order = f.order ?? "created";
  q =
    order === "due"
      ? q.order("due_date", { ascending: true, nullsFirst: false })
      : order === "scheduled"
        ? q.order("scheduled_date", { ascending: true, nullsFirst: false }).order("priority", { ascending: false })
        : order === "completed"
          ? q.order("completed_at", { ascending: false })
          : q.order("created_at", { ascending: false });
  return (await must(q.limit(f.limit ?? 300))) as Job[];
}

/** Refresh job data when anything changes on the server (Supabase Realtime) */
export function useLiveJobs(enabled = true) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        qc.invalidateQueries({ queryKey: ["jobs"] });
        qc.invalidateQueries({ queryKey: ["job"] });
        qc.invalidateQueries({ queryKey: ["events"] });
        qc.invalidateQueries({ queryKey: qk.dashboard });
      }, 400);
    };
    const channel = supabase
      .channel(`jobs-live-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "jobs" }, refresh)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "job_events" }, refresh)
      .subscribe();
    return () => {
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [qc, enabled]);
}

export function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: readonly (readonly unknown[])[]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: k })));
}

export function invalidateJobData(qc: ReturnType<typeof useQueryClient>) {
  for (const k of [["jobs"], ["job"], ["events"], ["reports"], ["attachments"], qk.dashboard, qk.amc])
    void qc.invalidateQueries({ queryKey: k });
}
