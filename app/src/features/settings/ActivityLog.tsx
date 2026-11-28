import { useQuery } from "@tanstack/react-query";
import { usePeople } from "../../shared/lib/data";
import { fmtDateTime } from "../../shared/lib/format";
import { errorText, must, supabase } from "../../shared/lib/supabase";
import type { ActivityRow } from "../../shared/lib/types";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { ErrorBox, Spinner } from "../../shared/ui/ui";

const ENTITY: Record<string, string> = {
  companies: "Company details",
  profiles: "User",
  banks: "Bank",
  regional_offices: "Regional office",
  sites: "Branch",
  equipment: "Equipment",
  amc_contracts: "AMC contract",
  report_options: "Report choice",
};
const ACTION: Record<string, string> = { insert: "added", update: "changed", delete: "deleted" };

const describe = (r: ActivityRow) => {
  const c = r.changes ?? {};
  const name = (c.full_name ?? c.name ?? c.label ?? c.contract_ref ?? c.code) as string | undefined;
  if (r.action !== "update") return name ? `"${name}"` : "";
  const keys = Object.keys(c).filter((k) => !["id", "company_id", "created_at"].includes(k));
  return keys
    .slice(0, 4)
    .map((k) => `${k.replace(/_/g, " ")} → ${c[k] === null ? "empty" : Array.isArray(c[k]) ? (c[k] as unknown[]).join(", ") : String(c[k])}`)
    .join(" · ");
};

export default function ActivityLog() {
  const { data: people } = usePeople();
  const { data, isLoading, error } = useQuery({
    queryKey: ["activity"],
    queryFn: () => must(supabase.from("activity_log").select("*").order("created_at", { ascending: false }).limit(200)) as Promise<ActivityRow[]>,
  });
  const who = (id: string | null) => people?.find((p) => p.id === id)?.full_name ?? (id ? "Someone" : "System");

  return (
    <>
      <TopBar back="/o/more" title="Activity log" subtitle="Changes to settings, users and master data" />
      <Page>
        {isLoading && <Spinner />}
        {error && <ErrorBox message={errorText(error)} />}
        <ol className="space-y-3">
          {data?.map((r) => (
            <li key={r.id} className="border-b border-ink-line pb-3">
              <div className="text-sm">
                <b>{who(r.actor_id)}</b> {ACTION[r.action] ?? r.action} {ENTITY[r.entity] ?? r.entity}
              </div>
              {describe(r) && <div className="mt-0.5 break-words text-xs text-ink-muted">{describe(r)}</div>}
              <div className="mt-0.5 text-[11px] text-ink-muted">{fmtDateTime(r.created_at)}</div>
            </li>
          ))}
        </ol>
      </Page>
    </>
  );
}
