import { useParams } from "react-router-dom";
import { Printer } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useQuery } from "../lib/useQuery";
import type { Job, JobPhoto } from "../lib/types";
import { equipmentLabel, fmtDate, fmtDateTime } from "../lib/format";
import { TopBar } from "../components/AppShell";
import { Button, ErrorBox, Spinner } from "../components/ui";
import { PhotoGrid } from "../components/Photos";

/** Printable service report for a resolved job (Share → Print → Save as PDF on phones) */
export default function ServiceReport() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery(async () => {
    const [job, photos] = await Promise.all([
      supabase.from("job_list").select("*").eq("id", id!).maybeSingle(),
      supabase.from("job_photos").select("*").eq("job_id", id!).order("created_at"),
    ]);
    const error = job.error ?? photos.error;
    return error ? { data: null, error } : { data: { job: job.data as Job, photos: (photos.data ?? []) as JobPhoto[] }, error: null };
  }, [id]);

  if (q.loading) return <Spinner />;
  if (q.error || !q.data?.job) return <div className="p-4"><ErrorBox message={q.error ?? "Report not found"} /></div>;
  const { job, photos } = q.data;
  const pm = job.job_type === "pm_visit";

  const rows: [string, string][] = [
    ["Report for", pm ? "Preventive maintenance visit" : "Complaint"],
    ["Job number", job.job_number],
    ["Bank", job.bank_code],
    ["Branch / ATM", `${job.site_name}${job.site_code ? ` (${job.site_code})` : ""}`],
    ["Address", job.site_address ?? "—"],
    ...(pm
      ? ([["Scheduled date", fmtDate(job.scheduled_date)]] as [string, string][])
      : ([
          ["Equipment", equipmentLabel(job.equipment_type)],
          ["Problem reported", job.problem ?? "—"],
          ["Raised on", fmtDateTime(job.created_at)],
        ] as [string, string][])),
    ["Technician", job.technician_name ?? "—"],
    ["Check-in", fmtDateTime(job.checked_in_at)],
    ["Completed", fmtDateTime(job.resolved_at)],
    [
      "Check-in location",
      job.check_in_lat != null ? `${job.check_in_lat.toFixed(5)}, ${job.check_in_lng!.toFixed(5)}${job.check_in_distance_m != null ? ` (${job.check_in_distance_m} m from site)` : ""}` : "—",
    ],
    ["Work done", job.remarks ?? "—"],
  ];

  return (
    <>
      <TopBar title="Service report" back right={<Button variant="ghost" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>} />
      <main className="px-4 py-5">
        <div className="mb-4 flex items-center justify-between border-b-2 border-brand pb-3">
          <div>
            <p className="text-lg font-bold text-brand">Maruti Service</p>
            <p className="text-xs text-ink-muted">AC · UPS · Inverter · Battery – Sales & Service, Kutch</p>
          </div>
          <p className="text-right text-xs font-semibold">{job.job_number}</p>
        </div>
        <table className="w-full text-sm">
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k} className="border-b border-ink-line align-top">
                <td className="w-2/5 py-2 pr-3 text-ink-muted">{k}</td>
                <td className="py-2 font-medium">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mb-2 mt-5 font-semibold">Photos</p>
        <PhotoGrid photos={photos} />
        <p className="mt-6 text-xs text-ink-muted">Generated from Maruti Service app on {fmtDateTime(new Date().toISOString())}.</p>
      </main>
    </>
  );
}
