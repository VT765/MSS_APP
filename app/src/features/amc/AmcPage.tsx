import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CalendarRange, FileSignature, IndianRupee, Landmark, Plus, RefreshCw, Search, Wrench, X } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { invalidateJobData, qk, useAmc, useBanks, useSites } from "../../shared/lib/data";
import { EQUIPMENT, addDays, fmtDate, fmtShortDate, todayIST } from "../../shared/lib/format";
import { errorText, must, supabase } from "../../shared/lib/supabase";
import type { AmcRow, EquipmentType } from "../../shared/lib/types";
import { Fab, Page, StickyActions, TopBar } from "../../shared/ui/AppShell";
import { FormSection, scrollToFirstError } from "../../shared/ui/settings";
import { BranchPicker } from "../masters/BranchPicker";
import { toast } from "../../shared/ui/toast";
import {
  Button,
  Chips,
  EmptyState,
  ErrorBox,
  Field,
  Input,
  MultiChips,
  Notice,
  Pill,
  Sheet,
  ListSkeleton,
  Spinner,
  Textarea,
  Toggle,
} from "../../shared/ui/ui";

type F = "active" | "expiring" | "expired" | "all";

const dayCount = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1;

/** PM due dates exactly as the server spreads them (see _create_pm_visits) */
export function pmDueDates(from: string, to: string, count: number): string[] {
  const days = dayCount(from, to);
  if (!from || !to || count <= 0 || days <= 0) return [];
  return Array.from({ length: count }, (_, i) => addDays(from, Math.floor((days * (i + 0.5)) / count)));
}

const lengthText = (from: string, to: string) => {
  const days = dayCount(from, to);
  if (!from || !to || days <= 0) return null;
  const months = Math.round(days / 30.44);
  return months >= 1 ? `${months} month${months === 1 ? "" : "s"}` : `${days} days`;
};

const statusOf = (a: AmcRow): { label: string; tone: "red" | "amber" | "blue" | "green" | "plain"; edge: string } =>
  a.is_renewed
    ? { label: "Renewed", tone: "plain", edge: "before:bg-line-strong" }
    : a.amc_status === "cancelled"
      ? { label: "Cancelled", tone: "plain", edge: "before:bg-line-strong" }
      : a.amc_status === "expired"
        ? { label: "Expired", tone: "red", edge: "before:bg-danger" }
        : a.amc_status === "upcoming"
          ? { label: "Starts later", tone: "blue", edge: "before:bg-accent" }
          : a.amc_status === "expiring"
            ? { label: `${a.days_left} days left`, tone: "amber", edge: "before:bg-warn" }
            : { label: `${a.days_left} days left`, tone: "green", edge: "before:bg-success" };

export default function AmcPage() {
  const me = useMe();
  const admin = me.role === "admin";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const f = (params.get("f") as F) || "active";
  const q = params.get("q") ?? "";
  const { data, isLoading, error, refetch } = useAmc();
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  const inF = (a: AmcRow, ff: F) =>
    ff === "active"
      ? ["active", "expiring", "upcoming"].includes(a.amc_status)
      : ff === "expiring"
        ? a.amc_status === "expiring" && !a.is_renewed
        : ff === "expired"
          ? a.amc_status === "expired"
          : true;
  const count = (ff: F) => (data ? data.filter((a) => inF(a, ff)).length : undefined);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? [])
      .filter((a) => inF(a, f))
      .filter((a) => !s || `${a.bank_code} ${a.site_name} ${a.branch_code ?? ""} ${a.contract_ref ?? ""} ${a.area ?? ""}`.toLowerCase().includes(s))
      .sort((a, b) => a.end_date.localeCompare(b.end_date)); // soonest ending first
  }, [data, f, q]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <TopBar title="AMC contracts" subtitle={data ? `${count("active")} running · ${count("expiring")} ending soon` : undefined} />
      <Page className="space-y-3 pb-20">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input
            type="search"
            className="input pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden"
            placeholder="Search branch, area or contract no."
            aria-label="Search contracts"
            value={q}
            onChange={(e) => set("q", e.target.value)}
          />
          {q && (
            <button
              type="button"
              onClick={() => set("q", "")}
              className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-ink-muted"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <Chips
          options={[
            { value: "active" as F, label: "Running", count: count("active") },
            { value: "expiring" as F, label: "Ending soon", count: count("expiring") },
            { value: "expired" as F, label: "Expired", count: count("expired") },
            { value: "all" as F, label: "All", count: count("all") },
          ]}
          value={f}
          onChange={(v) => set("f", v === "active" ? "" : v)}
        />
        {isLoading && <ListSkeleton />}
        {error && !data && <ErrorBox message={errorText(error)} onRetry={refetch} />}
        {data && rows.length === 0 && (
          <EmptyState
            icon={<FileSignature className="h-8 w-8" />}
            title={q.trim() ? `Nothing matches “${q.trim()}”` : f === "expiring" ? "Nothing ending soon" : "No contracts here"}
            text={!q.trim() && admin && f !== "expiring" ? "Add an AMC and its PM visits are scheduled automatically." : undefined}
          />
        )}
        <div className="space-y-2.5">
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
  const st = statusOf(a);
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={`card relative block w-full overflow-hidden py-3.5 pl-4 pr-3.5 text-left before:absolute before:inset-y-0 before:left-0 before:w-1 ${st.edge} ${onClick ? "press hover:shadow-raised" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold text-ink">
            {a.bank_code} · {a.site_name}
          </div>
          <div className="mt-0.5 truncate text-xs text-ink-muted">{[a.contract_ref ?? "No contract no.", a.area].filter(Boolean).join(" · ")}</div>
        </div>
        <Pill tone={st.tone}>{st.label}</Pill>
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-xs text-ink-muted">
        <CalendarRange className="h-3.5 w-3.5" aria-hidden /> {fmtDate(a.start_date)} – {fmtDate(a.end_date)}
        {a.contract_value != null && <span className="ml-auto font-medium text-ink">₹{a.contract_value.toLocaleString("en-IN")}</span>}
      </div>
      <div className="mt-3">
        <div className="mb-1 flex justify-between text-[11px] font-medium text-ink-muted">
          <span>PM visits done</span>
          <span className="num">
            {a.pm_done} of {a.pm_total}
          </span>
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted-strong"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="PM visits done"
        >
          <div className={`h-full rounded-full ${pct === 100 ? "bg-success" : "bg-accent"}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    </Tag>
  );
}

/** Fresh form per contract: going from a contract to "Add AMC" must not keep its values */
export function AmcForm() {
  const { id } = useParams();
  return <AmcFormInner key={id ?? "new"} />;
}

function AmcFormInner() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: list } = useAmc();
  const { data: sites } = useSites();
  const { data: banks } = useBanks();
  const existing = list?.find((a) => a.id === id);

  const blank = {
    site_id: "",
    contract_ref: "",
    start_date: "",
    end_date: "",
    pm_visits: 4,
    equipment_types: [] as EquipmentType[],
    contract_value: "",
    notes: "",
    is_cancelled: false,
  };
  const [f, setF] = useState(blank);
  const [base, setBase] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [renew, setRenew] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!existing) return;
    const v = {
      site_id: existing.site_id,
      contract_ref: existing.contract_ref ?? "",
      start_date: existing.start_date,
      end_date: existing.end_date,
      pm_visits: existing.pm_visits,
      equipment_types: existing.equipment_types,
      contract_value: existing.contract_value?.toString() ?? "",
      notes: existing.notes ?? "",
      is_cancelled: existing.is_cancelled,
    };
    setF(v);
    setBase(v);
  }, [existing]);

  const bankCode = (bid: string) => banks?.find((b) => b.id === bid)?.code ?? "";
  const site = sites?.find((s) => s.id === f.site_id);
  const dirty = JSON.stringify(f) !== JSON.stringify(base);
  const scheduleChanged =
    !!existing &&
    (existing.start_date !== f.start_date ||
      existing.end_date !== f.end_date ||
      existing.pm_visits !== f.pm_visits ||
      existing.is_cancelled !== f.is_cancelled);
  const dates = useMemo(() => pmDueDates(f.start_date, f.end_date, f.pm_visits), [f.start_date, f.end_date, f.pm_visits]);
  const problems = {
    site: !f.site_id ? "Choose the branch or ATM." : null,
    dates: !f.start_date || !f.end_date ? "Enter the start and end dates." : f.end_date < f.start_date ? "The end date must be after the start date." : null,
  };
  const setLength = (years: number) => {
    const start = f.start_date || todayIST();
    setF({ ...f, start_date: start, end_date: addDays(addDays(start, Math.round(365.25 * years)), -1) });
  };

  async function save() {
    setTried(true);
    if (problems.site || problems.dates) return scrollToFirstError();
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
        toast(`AMC saved – ${f.pm_visits} PM visits scheduled`);
        navigate("/o/amc", { replace: true });
        return;
      }
      await must(supabase.from("amc_contracts").update(row).eq("id", id!));
      if (scheduleChanged) {
        const n = await must(supabase.rpc("regenerate_pm_visits", { p_contract_id: id }));
        toast(`Saved. PM schedule updated (${n} new visit${n === 1 ? "" : "s"})`);
      } else toast("Saved");
      setBase(f);
      setTried(false);
      invalidateJobData(qc);
      void qc.invalidateQueries({ queryKey: qk.amc });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!isNew && !existing)
    return list ? (
      <Page>
        <ErrorBox message="Contract not found" />
      </Page>
    ) : (
      <Spinner />
    );
  const st = existing ? statusOf(existing) : null;
  const len = lengthText(f.start_date, f.end_date);

  return (
    <>
      <TopBar back="/o/amc" title={isNew ? "Add AMC contract" : "AMC contract"} subtitle={site ? `${bankCode(site.bank_id)} · ${site.name}` : undefined} />
      <Page className="space-y-4">
        {existing && st && (
          <section className="card p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs text-ink-muted">{existing.contract_ref ?? "No contract no."}</div>
                <div className="text-[15px] font-semibold text-ink">
                  {fmtDate(existing.start_date)} – {fmtDate(existing.end_date)}
                </div>
              </div>
              <Pill tone={st.tone}>{st.label}</Pill>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <Stat n={existing.pm_done} label="PM done" />
              <Stat n={Math.max(existing.pm_total - existing.pm_done, 0)} label="PM left" />
              <Stat n={existing.contract_value != null ? `₹${existing.contract_value.toLocaleString("en-IN")}` : "—"} label="Value" />
            </div>
            {existing.renewed_from && <p className="mt-3 text-xs text-ink-muted">This contract is a renewal of an earlier one.</p>}
            {!existing.is_renewed && !existing.is_cancelled && (
              <Button full small variant="secondary" className="mt-3" onClick={() => setRenew(true)}>
                <RefreshCw className="h-4 w-4" aria-hidden /> Renew for next period
              </Button>
            )}
          </section>
        )}

        <FormSection icon={Landmark} title="Branch / ATM" desc={isNew ? "Which site this contract covers" : "A contract stays with its branch"}>
          <Field label="Branch / ATM" required error={tried && problems.site}>
            <BranchPicker value={f.site_id || null} locked={!isNew} onChange={(s) => setF({ ...f, site_id: s?.id ?? "" })} />
          </Field>
          <Field label="Contract / PO number">
            <Input value={f.contract_ref} onChange={(e) => setF({ ...f, contract_ref: e.target.value })} placeholder="e.g. SBI/RBO-BHJ/2026/14" />
          </Field>
        </FormSection>

        <FormSection
          icon={CalendarRange}
          title="Contract period"
          desc={len ? `${len} · ${fmtDate(f.start_date)} to ${fmtDate(f.end_date)}` : "Start and end of the AMC"}
        >
          <div className="flex gap-2">
            {[1, 2, 3].map((y) => (
              <button key={y} type="button" onClick={() => setLength(y)} className="chip chip-off flex-1 justify-center">
                {y} year{y > 1 ? "s" : ""}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" required>
              <Input
                type="date"
                value={f.start_date}
                onChange={(e) =>
                  setF({ ...f, start_date: e.target.value, end_date: f.end_date || (e.target.value ? addDays(addDays(e.target.value, 365), -1) : "") })
                }
              />
            </Field>
            <Field label="End date" required>
              <Input type="date" value={f.end_date} min={f.start_date || undefined} onChange={(e) => setF({ ...f, end_date: e.target.value })} />
            </Field>
          </div>
          {tried && problems.dates && (
            <p role="alert" className="-mt-2 text-xs font-medium text-danger">
              {problems.dates}
            </p>
          )}
        </FormSection>

        <FormSection icon={CalendarDays} title="PM visits" desc="Spread evenly over the contract period">
          <Chips
            options={[2, 3, 4, 6, 12].map((n) => ({ value: String(n), label: `${n} visits` }))}
            value={String(f.pm_visits)}
            onChange={(v) => setF({ ...f, pm_visits: Number(v) })}
          />
          {dates.length > 0 && (isNew || scheduleChanged) && (
            <div>
              <div className="label">{isNew ? "Visits will be due on" : "Planned spread (visits already planned or done are kept)"}</div>
              <div className="flex flex-wrap gap-1.5">
                {dates.map((d, i) => (
                  <span
                    key={d + i}
                    className="inline-flex items-center gap-1 rounded-full border border-ink-line bg-muted px-2.5 py-1 text-xs font-medium text-ink"
                  >
                    <span className="text-ink-muted">{i + 1}.</span> {fmtShortDate(d)}
                  </span>
                ))}
              </div>
            </div>
          )}
          {scheduleChanged && (
            <Notice tone="warn">Dates or visit count changed. On save, PM visits not yet planned are re-spread over the rest of the contract.</Notice>
          )}
        </FormSection>

        <FormSection icon={Wrench} title="Equipment covered" desc="Shown to technicians on PM visits">
          <MultiChips
            options={EQUIPMENT.map((e) => e.label)}
            value={f.equipment_types.map((t) => EQUIPMENT.find((e) => e.value === t)!.label)}
            onChange={(v) => setF({ ...f, equipment_types: EQUIPMENT.filter((e) => v.includes(e.label)).map((e) => e.value) })}
          />
        </FormSection>

        <FormSection icon={IndianRupee} title="Value & notes">
          <Field label="Contract value (₹)">
            <Input
              inputMode="decimal"
              value={f.contract_value}
              onChange={(e) => setF({ ...f, contract_value: e.target.value.replace(/[^\d.]/g, "") })}
              placeholder="e.g. 48000"
            />
          </Field>
          <Field label="Notes">
            <Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Payment terms, contact at the regional office…" />
          </Field>
          {!isNew && <Toggle checked={f.is_cancelled} onChange={(v) => setF({ ...f, is_cancelled: v })} label="Contract cancelled" />}
        </FormSection>

        <StickyActions>
          {err && <ErrorBox message={err} />}
          <Button full loading={busy} disabled={!isNew && !dirty} onClick={save}>
            {isNew ? `Save and schedule ${f.pm_visits} PM visits` : dirty ? "Save changes" : "All changes saved"}
          </Button>
        </StickyActions>
      </Page>
      {existing && <RenewSheet open={renew} onClose={() => setRenew(false)} amc={existing} />}
    </>
  );
}

function Stat({ n, label }: { n: number | string; label: string }) {
  return (
    <div className="rounded-lg bg-muted px-2 py-2">
      <div className="num truncate text-base font-bold text-ink">{n}</div>
      <div className="text-[11px] font-medium text-ink-muted">{label}</div>
    </div>
  );
}

function RenewSheet({ open, onClose, amc }: { open: boolean; onClose: () => void; amc: AmcRow }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const start = addDays(amc.end_date, 1);
  const [f, setF] = useState({
    start,
    end: addDays(addDays(start, 365), -1),
    visits: amc.pm_visits,
    ref: amc.contract_ref ?? "",
    value: amc.contract_value?.toString() ?? "",
  });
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
