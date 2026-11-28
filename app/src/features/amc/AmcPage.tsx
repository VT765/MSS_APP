import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { FileSignature, Plus, Search } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { invalidateJobData, qk, useAmc, useBanks, useSites } from "../../shared/lib/data";
import { EQUIPMENT, addDays, fmtDate } from "../../shared/lib/format";
import { errorText, must, supabase } from "../../shared/lib/supabase";
import type { AmcRow, EquipmentType } from "../../shared/lib/types";
import { Fab, Page, TopBar } from "../../shared/ui/AppShell";
import { Button, Chips, EmptyState, ErrorBox, Field, Input, MultiChips, Notice, Pill, SearchSelect, Sheet, Spinner, Textarea, Toggle } from "../../shared/ui/ui";

type F = "active" | "expiring" | "expired" | "all";

export default function AmcPage() {
  const me = useMe();
  const admin = me.role === "admin";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const f = (params.get("f") as F) || "active";
  const [q, setQ] = useState("");
  const { data, isLoading, error, refetch } = useAmc();

  const rows = useMemo(() => {
    let list = data ?? [];
    if (f === "active") list = list.filter((a) => ["active", "expiring", "upcoming"].includes(a.amc_status));
    if (f === "expiring") list = list.filter((a) => a.amc_status === "expiring" && !a.is_renewed);
    if (f === "expired") list = list.filter((a) => a.amc_status === "expired");
    const s = q.trim().toLowerCase();
    if (s) list = list.filter((a) => `${a.bank_code} ${a.site_name} ${a.branch_code ?? ""} ${a.contract_ref ?? ""} ${a.area ?? ""}`.toLowerCase().includes(s));
    return list;
  }, [data, f, q]);

  return (
    <>
      <TopBar title="AMC contracts" subtitle={data ? `${data.filter((a) => a.amc_status === "active" || a.amc_status === "expiring").length} running` : undefined} />
      <Page className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input className="input pl-9" placeholder="Search branch or contract no." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Chips
          options={[
            { value: "active", label: "Running" },
            { value: "expiring", label: "Ending soon" },
            { value: "expired", label: "Expired" },
            { value: "all", label: "All" },
          ]}
          value={f}
          onChange={(v) => setParams({ f: v }, { replace: true })}
        />
        {isLoading && <Spinner />}
        {error && !data && <ErrorBox message={errorText(error)} onRetry={refetch} />}
        {data && rows.length === 0 && (
          <EmptyState icon={<FileSignature className="h-10 w-10" />} title="No contracts here" text={admin ? "Add an AMC and its PM visits are scheduled automatically." : undefined} />
        )}
        <div className="space-y-2">
          {rows.map((a) => (
            <AmcCard key={a.id} a={a} onClick={admin ? () => navigate(`/o/amc/${a.id}`) : undefined} />
          ))}
        </div>
      </Page>
      {admin && <Fab icon={Plus} label="Add AMC" onClick={() => navigate("/o/amc/new")} />}
    </>
  );
}

function AmcCard({ a, onClick }: { a: AmcRow; onClick?: () => void }) {
  const pct = a.pm_total ? Math.round((a.pm_done / a.pm_total) * 100) : 0;
  const tone = a.amc_status === "expired" ? "red" : a.amc_status === "expiring" ? "amber" : a.amc_status === "upcoming" ? "blue" : "plain";
  return (
    <button onClick={onClick} className="card block w-full p-3.5 text-left active:bg-brand-tint">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold">
            {a.bank_code} · {a.site_name}
          </div>
          <div className="text-xs text-ink-muted">
            {a.contract_ref ?? "No contract no."} · {fmtDate(a.start_date)} – {fmtDate(a.end_date)}
          </div>
        </div>
        <Pill tone={tone}>
          {a.is_renewed
            ? "Renewed"
            : a.amc_status === "expired"
              ? "Expired"
              : a.amc_status === "upcoming"
                ? "Starts later"
                : a.amc_status === "cancelled"
                  ? "Cancelled"
                  : `${a.days_left} days left`}
        </Pill>
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-ink-muted">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-brand" style={{ width: `${pct}%` }} />
        </div>
        PM {a.pm_done}/{a.pm_total}
      </div>
    </button>
  );
}

export function AmcForm() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: list } = useAmc();
  const { data: sites } = useSites();
  const { data: banks } = useBanks();
  const existing = list?.find((a) => a.id === id);

  const [f, setF] = useState({
    site_id: "",
    contract_ref: "",
    start_date: "",
    end_date: "",
    pm_visits: 4,
    equipment_types: [] as EquipmentType[],
    contract_value: "",
    notes: "",
    is_cancelled: false,
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [renew, setRenew] = useState(false);

  useEffect(() => {
    if (existing)
      setF({
        site_id: existing.site_id,
        contract_ref: existing.contract_ref ?? "",
        start_date: existing.start_date,
        end_date: existing.end_date,
        pm_visits: existing.pm_visits,
        equipment_types: existing.equipment_types,
        contract_value: existing.contract_value?.toString() ?? "",
        notes: existing.notes ?? "",
        is_cancelled: existing.is_cancelled,
      });
  }, [existing]);

  const bankCode = (bid: string) => banks?.find((b) => b.id === bid)?.code ?? "";
  const site = sites?.find((s) => s.id === f.site_id);
  const scheduleChanged =
    !!existing && (existing.start_date !== f.start_date || existing.end_date !== f.end_date || existing.pm_visits !== f.pm_visits || existing.is_cancelled !== f.is_cancelled);

  async function save() {
    if (!f.site_id) return setErr("Choose the branch.");
    if (!f.start_date || !f.end_date) return setErr("Enter start and end dates.");
    if (f.end_date < f.start_date) return setErr("End date must be after the start date.");
    setBusy(true);
    setErr(null);
    try {
      const row = {
        site_id: f.site_id,
        contract_ref: f.contract_ref.trim() || null,
        start_date: f.start_date,
        end_date: f.end_date,
        pm_visits: f.pm_visits,
        equipment_types: f.equipment_types,
        contract_value: f.contract_value ? Number(f.contract_value) : null,
        notes: f.notes.trim() || null,
        is_cancelled: f.is_cancelled,
      };
      if (isNew) {
        await must(supabase.from("amc_contracts").insert(row));
        invalidateJobData(qc);
        navigate("/o/amc", { replace: true });
        return;
      }
      await must(supabase.from("amc_contracts").update(row).eq("id", id!));
      if (scheduleChanged) {
        const n = await must(supabase.rpc("regenerate_pm_visits", { p_contract_id: id }));
        setSaved(`Saved. PM schedule updated (${n} new visit${n === 1 ? "" : "s"} added; visits already planned or done were kept).`);
      } else setSaved("Saved.");
      invalidateJobData(qc);
      void qc.invalidateQueries({ queryKey: qk.amc });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!isNew && !existing) return list ? <Page><ErrorBox message="Contract not found" /></Page> : <Spinner />;

  return (
    <>
      <TopBar back="/o/amc" title={isNew ? "Add AMC contract" : "AMC contract"} subtitle={site ? `${bankCode(site.bank_id)} · ${site.name}` : undefined} />
      <Page className="space-y-4">
        {existing?.renewed_from && <Notice>This contract is a renewal.</Notice>}
        <Field label="Branch / ATM" required>
          {site && !isNew ? (
            <div className="card p-3 font-semibold">
              {bankCode(site.bank_id)} · {site.name}
            </div>
          ) : (
            <SearchSelect
              items={(sites ?? []).filter((s) => s.is_active)}
              value={f.site_id || null}
              onChange={(k) => setF({ ...f, site_id: k })}
              getKey={(s) => s.id}
              getLabel={(s) => `${bankCode(s.bank_id)} · ${s.name}`}
              getSub={(s) => [s.branch_code, s.area].filter(Boolean).join(" · ")}
              placeholder="Search branch"
            />
          )}
        </Field>
        <Field label="Contract / PO number">
          <Input value={f.contract_ref} onChange={(e) => setF({ ...f, contract_ref: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date" required>
            <Input
              type="date"
              value={f.start_date}
              onChange={(e) => setF({ ...f, start_date: e.target.value, end_date: f.end_date || (e.target.value ? addDays(addDays(e.target.value, 365), -1) : "") })}
            />
          </Field>
          <Field label="End date" required>
            <Input type="date" value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} />
          </Field>
        </div>
        <Field label="PM visits in this period" hint="Spread evenly between start and end dates">
          <Chips
            options={[2, 3, 4, 6, 12].map((n) => ({ value: String(n), label: String(n) }))}
            value={String(f.pm_visits)}
            onChange={(v) => setF({ ...f, pm_visits: Number(v) })}
          />
        </Field>
        <Field label="Equipment covered">
          <MultiChips
            options={EQUIPMENT.map((e) => e.label)}
            value={f.equipment_types.map((t) => EQUIPMENT.find((e) => e.value === t)!.label)}
            onChange={(v) => setF({ ...f, equipment_types: EQUIPMENT.filter((e) => v.includes(e.label)).map((e) => e.value) })}
          />
        </Field>
        <Field label="Contract value (₹)">
          <Input inputMode="decimal" value={f.contract_value} onChange={(e) => setF({ ...f, contract_value: e.target.value.replace(/[^\d.]/g, "") })} />
        </Field>
        <Field label="Notes">
          <Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </Field>
        {!isNew && <Toggle checked={f.is_cancelled} onChange={(v) => setF({ ...f, is_cancelled: v })} label="Contract cancelled" />}
        {scheduleChanged && <Notice tone="warn">Dates or visit count changed. On save, PM visits not yet planned are re-spread over the rest of the contract.</Notice>}
        {err && <ErrorBox message={err} />}
        {saved && <Notice>{saved}</Notice>}
        <Button full loading={busy} onClick={save}>
          {isNew ? "Save and schedule PM visits" : "Save changes"}
        </Button>
        {existing && !existing.is_renewed && !existing.is_cancelled && (
          <Button full variant="secondary" onClick={() => setRenew(true)}>
            Renew for next period
          </Button>
        )}
      </Page>
      {existing && <RenewSheet open={renew} onClose={() => setRenew(false)} amc={existing} />}
    </>
  );
}

function RenewSheet({ open, onClose, amc }: { open: boolean; onClose: () => void; amc: AmcRow }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const start = addDays(amc.end_date, 1);
  const [f, setF] = useState({ start, end: addDays(addDays(start, 365), -1), visits: amc.pm_visits, ref: amc.contract_ref ?? "", value: amc.contract_value?.toString() ?? "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Renew AMC"
      footer={
        <Button
          full
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              const n = (await must(
                supabase.rpc("renew_amc", {
                  p_contract_id: amc.id,
                  p_start: f.start,
                  p_end: f.end,
                  p_pm_visits: f.visits,
                  p_contract_ref: f.ref.trim() || null,
                  p_value: f.value ? Number(f.value) : null,
                }),
              )) as { id: string };
              invalidateJobData(qc);
              onClose();
              navigate(`/o/amc/${n.id}`, { replace: true });
            } catch (e) {
              setErr(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Renew and schedule PM visits
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="New start">
          <Input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
        </Field>
        <Field label="New end">
          <Input type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
        </Field>
      </div>
      <Field label="PM visits">
        <Input type="number" min={0} max={52} value={f.visits} onChange={(e) => setF({ ...f, visits: Number(e.target.value) || 0 })} />
      </Field>
      <Field label="New contract / PO number">
        <Input value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} />
      </Field>
      <Field label="Contract value (₹)">
        <Input inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value.replace(/[^\d.]/g, "") })} />
      </Field>
      {err && <ErrorBox message={err} />}
    </Sheet>
  );
}
