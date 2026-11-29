import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { useBanks, useSites } from "../../shared/lib/data";
import { siteTypeLabel } from "../../shared/lib/format";
import type { Site } from "../../shared/lib/types";
import { Button, Notice, SearchSelect, Spinner } from "../../shared/ui/ui";

/** Search and pick a branch / ATM. Shows the chosen one as a card with "Change". */
export function BranchPicker({ value, onChange, locked }: { value: string | null; onChange: (site: Site | null) => void; locked?: boolean }) {
  const me = useMe();
  const navigate = useNavigate();
  const { data: sites, isLoading } = useSites();
  const { data: banks } = useBanks();
  const code = (id: string) => banks?.find((b) => b.id === id)?.code ?? "";
  const active = useMemo(() => (sites ?? []).filter((s) => s.is_active), [sites]);
  const chosen = sites?.find((s) => s.id === value);

  if (chosen)
    return (
      <div className="card flex items-center justify-between p-3">
        <div className="min-w-0">
          <div className="truncate font-semibold">
            {code(chosen.bank_id)} · {chosen.name}
          </div>
          <div className="truncate text-xs text-ink-muted">
            {[siteTypeLabel(chosen.site_type), chosen.branch_code && `Code ${chosen.branch_code}`, chosen.area].filter(Boolean).join(" · ")}
          </div>
        </div>
        {!locked && (
          <Button small variant="ghost" onClick={() => onChange(null)}>
            Change
          </Button>
        )}
      </div>
    );

  if (isLoading) return <Spinner label="Loading branches…" />;

  if (active.length === 0)
    return (
      <div className="space-y-2">
        <Notice tone="warn">No branches added yet. Add the bank's branches and ATMs first, then come back here.</Notice>
        {me.role === "admin" && (
          <Button small variant="secondary" onClick={() => navigate("/o/more/branches/new")}>
            <Plus className="h-4 w-4" /> Add branch
          </Button>
        )}
      </div>
    );

  return (
    <SearchSelect
      items={active}
      value={value}
      onChange={(_, s) => onChange(s)}
      getKey={(s) => s.id}
      getLabel={(s) => `${code(s.bank_id)} · ${s.name}`}
      getSub={(s) => [s.branch_code && `Code ${s.branch_code}`, s.area, s.city].filter(Boolean).join(" · ")}
      placeholder="Type branch name, code or area"
      emptyText="No branch matches. Check the spelling or add it in More → Banks & Branches."
    />
  );
}
