import { useMemo, useState } from "react";
import { FileSignature, Phone } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useQuery } from "../../lib/useQuery";
import type { AmcOverview, Site } from "../../lib/types";
import { fmtDate } from "../../lib/format";
import { Page, TopBar } from "../../components/AppShell";
import { Chips, EmptyState, ErrorBox, Spinner } from "../../components/ui";

type Filter = "expiring" | "active" | "expired" | "all";

export default function AdminAmc() {
  const [filter, setFilter] = useState<Filter>("expiring");

  const q = useQuery(async () => {
    const [amc, sites] = await Promise.all([
      supabase.from("amc_overview").select("*").order("end_date"),
      supabase.from("sites").select("id, contact_phone"),
    ]);
    const error = amc.error ?? sites.error;
    if (error) return { data: null, error };
    const phones = new Map((sites.data as Pick<Site, "id" | "contact_phone">[]).map((s) => [s.id, s.contact_phone]));
    // latest contract per site only
    const latest = new Map<string, AmcOverview>();
    for (const c of (amc.data ?? []) as AmcOverview[]) {
      const prev = latest.get(c.site_id);
      if (!prev || c.end_date > prev.end_date) latest.set(c.site_id, c);
    }
    return { data: Array.from(latest.values()).map((c) => ({ ...c, phone: phones.get(c.site_id) ?? null })), error: null };
  }, []);

  const list = useMemo(
    () =>
      (q.data ?? [])
        .filter((c) =>
          filter === "expiring" ? c.days_left >= 0 && c.days_left <= 60 : filter === "active" ? c.days_left > 60 : filter === "expired" ? c.days_left < 0 : true,
        )
        .sort((a, b) => a.days_left - b.days_left),
    [q.data, filter],
  );

  return (
    <>
      <TopBar title="AMC" subtitle={q.data ? `${q.data.length} sites` : undefined} />
      <Page>
        <Chips<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: "expiring", label: "Ending in 60 days" },
            { value: "expired", label: "Expired" },
            { value: "active", label: "Active" },
            { value: "all", label: "All" },
          ]}
        />
        <div className="mt-4 space-y-2">
          {q.loading && <Spinner />}
          {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
          {!q.loading && list.length === 0 && <EmptyState icon={<FileSignature className="h-10 w-10" />} title="Nothing here" />}
          {list.map((c) => {
            const soon = c.days_left >= 0 && c.days_left <= 30;
            return (
              <div key={c.id} className={`card p-3.5 ${soon ? "border-brand bg-brand-tint" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.bank_code} · {c.site_name}</p>
                    <p className="text-xs text-ink-muted">
                      {c.area ?? ""} · Ends {fmtDate(c.end_date)} · PM {c.pm_done}/{c.pm_total}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`text-xl font-bold ${c.days_left < 0 ? "text-red-700" : ""}`}>{c.days_left < 0 ? "Expired" : c.days_left}</p>
                    {c.days_left >= 0 && <p className="text-[11px] text-ink-muted">days left</p>}
                  </div>
                </div>
                {(soon || c.days_left < 0) && c.phone && (
                  <a href={`tel:${c.phone}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
                    <Phone className="h-4 w-4" /> Follow up
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </Page>
    </>
  );
}
