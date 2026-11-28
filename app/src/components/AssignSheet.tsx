import { useState } from "react";
import { X } from "lucide-react";
import { supabase, errorText } from "../lib/supabase";
import { useQuery } from "../lib/useQuery";
import type { Technician } from "../lib/types";
import { OPEN_STATUSES } from "../lib/format";
import { Button, ErrorBox, Spinner } from "./ui";

/** Bottom sheet for the admin to pick a technician for one or more jobs */
export function AssignSheet({
  jobIds,
  summary,
  currentTechId,
  onClose,
  onDone,
}: {
  jobIds: string[];
  summary: string;
  currentTechId?: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(currentTechId ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const techs = useQuery(async () => {
    const [t, open] = await Promise.all([
      supabase.from("technician_directory").select("*").order("full_name"),
      supabase.from("jobs").select("technician_id").in("status", OPEN_STATUSES).not("technician_id", "is", null),
    ]);
    if (t.error) return { data: null, error: t.error };
    const load = new Map<string, number>();
    for (const r of open.data ?? []) load.set(r.technician_id as string, (load.get(r.technician_id as string) ?? 0) + 1);
    return { data: (t.data as Technician[]).map((x) => ({ ...x, openJobs: load.get(x.id) ?? 0 })), error: null };
  }, []);

  async function assign() {
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      for (const id of jobIds) {
        const { error } = await supabase.rpc("assign_job", { p_job_id: id, p_technician_id: selected });
        if (error) throw error;
      }
      onDone();
    } catch (e) {
      setError(errorText(e));
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={onClose}>
      <div className="pb-safe mx-auto w-full max-w-md rounded-t-2xl bg-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-ink-line px-4 py-3">
          <div>
            <p className="font-semibold">Assign technician</p>
            <p className="text-xs text-ink-muted">{summary}</p>
          </div>
          <button onClick={onClose} className="rounded p-2" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[50vh] overflow-y-auto px-4 py-2">
          {techs.loading && <Spinner />}
          {techs.error && <ErrorBox message={techs.error} onRetry={techs.refetch} />}
          {techs.data?.length === 0 && <p className="py-6 text-center text-sm text-ink-muted">No technicians yet. Add them from More → Users.</p>}
          {techs.data?.map((t) => (
            <label key={t.id} className={`my-1.5 flex cursor-pointer items-center gap-3 rounded border p-3 ${selected === t.id ? "border-brand bg-brand-tint" : "border-ink-line"}`}>
              <input type="radio" name="tech" className="h-4 w-4 accent-brand" checked={selected === t.id} onChange={() => setSelected(t.id)} />
              <div className="flex-1">
                <p className="font-semibold">{t.full_name}</p>
                <p className="text-xs text-ink-muted">
                  {t.area ?? "Any area"} · {t.openJobs} open job{t.openJobs === 1 ? "" : "s"}
                </p>
              </div>
            </label>
          ))}
        </div>

        <div className="space-y-2 border-t border-ink-line p-4">
          {error && <ErrorBox message={error} />}
          <Button full onClick={assign} loading={saving} disabled={!selected}>
            Assign{jobIds.length > 1 ? ` ${jobIds.length} jobs` : ""}
          </Button>
        </div>
      </div>
    </div>
  );
}
