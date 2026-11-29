import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Pencil, Plus } from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { qk, useBanks, useRegionalOffices, useSites } from "../../shared/lib/data";
import { errorText, must, supabase } from "../../shared/lib/supabase";
import type { Bank, RegionalOffice } from "../../shared/lib/types";
import { Button, ErrorBox, Field, Input, ListRow, Pill, Select, Sheet, Toggle } from "../../shared/ui/ui";

/**
 * Top of the Banks & Branches screen: pick a bank (filters the branch list below),
 * edit it, and manage its regional offices. Admin edits; office staff view.
 */
export function BanksSection({ selected, onSelect }: { selected: string; onSelect: (bankId: string) => void }) {
  const me = useMe();
  const admin = me.role === "admin";
  const qc = useQueryClient();
  const { data: banks } = useBanks();
  const [showOffices, setShowOffices] = useState(false);
  const { data: ros } = useRegionalOffices();
  const { data: sites } = useSites();
  const [bank, setBank] = useState<Partial<Bank> | null>(null);
  const [ro, setRo] = useState<Partial<RegionalOffice> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const count = (pred: (s: NonNullable<typeof sites>[number]) => boolean) => sites?.filter((s) => s.is_active && pred(s)).length ?? 0;

  async function saveBank() {
    if (!bank?.code || !bank.name) return setErr("Code and name are required.");
    setBusy(true);
    setErr(null);
    try {
      const row = { code: bank.code.toUpperCase().replace(/[^A-Z]/g, ""), name: bank.name.trim(), is_active: bank.is_active ?? true };
      if (bank.id) await must(supabase.from("banks").update(row).eq("id", bank.id));
      else await must(supabase.from("banks").insert(row));
      await qc.invalidateQueries({ queryKey: qk.banks });
      setBank(null);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveRo() {
    if (!ro?.bank_id || !ro.name) return setErr("Bank and name are required.");
    setBusy(true);
    setErr(null);
    try {
      const nz = (s?: string | null) => s?.trim() || null;
      const row = {
        bank_id: ro.bank_id,
        name: ro.name.trim(),
        city: nz(ro.city),
        address: nz(ro.address),
        contact_person: nz(ro.contact_person),
        phone: nz(ro.phone),
        email: nz(ro.email),
        is_active: ro.is_active ?? true,
      };
      if (ro.id) await must(supabase.from("regional_offices").update(row).eq("id", ro.id));
      else await must(supabase.from("regional_offices").insert(row));
      await qc.invalidateQueries({ queryKey: qk.ros });
      setRo(null);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const current = banks?.find((b) => b.id === selected);
  const offices = (ros ?? []).filter((r) => !selected || r.bank_id === selected);
  const total = sites?.filter((s) => s.is_active).length ?? 0;

  return (
    <>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="radiogroup" aria-label="Bank">
        <button type="button" role="radio" aria-checked={!selected} onClick={() => onSelect("")} className={`chip ${!selected ? "chip-on" : "chip-off"}`}>
          All banks <span className="num opacity-70">{total}</span>
        </button>
        {banks?.map((b) => (
          <button
            key={b.id}
            type="button"
            role="radio"
            aria-checked={selected === b.id}
            onClick={() => onSelect(b.id)}
            className={`chip ${selected === b.id ? "chip-on" : "chip-off"} ${b.is_active ? "" : "opacity-60"}`}
          >
            {b.code} <span className="num opacity-70">{count((s) => s.bank_id === b.id)}</span>
          </button>
        ))}
        {admin && (
          <button type="button" onClick={() => { setErr(null); setBank({ is_active: true }); }} className="chip chip-off border-dashed text-accent">
            <Plus className="h-4 w-4" aria-hidden /> Bank
          </button>
        )}
      </div>

      <div className="card mt-3 overflow-hidden">
        {current && (
          <div className="flex items-center justify-between gap-2 border-b border-ink-line px-4 py-3">
            <div className="min-w-0">
              <div className="truncate font-semibold">{current.name}</div>
              <div className="text-xs text-ink-muted">Job numbers use “{current.code}”{current.is_active ? "" : " · inactive"}</div>
            </div>
            {admin && (
              <Button small variant="ghost" onClick={() => { setErr(null); setBank(current); }} aria-label={`Edit ${current.code}`}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowOffices(!showOffices)}
          aria-expanded={showOffices}
          className="flex min-h-[52px] w-full items-center justify-between px-4 text-left text-sm font-semibold hover:bg-muted"
        >
          <span>
            Regional offices <span className="num font-normal text-ink-muted">({offices.length})</span>
          </span>
          {showOffices ? <ChevronUp className="h-4 w-4 text-ink-muted" aria-hidden /> : <ChevronDown className="h-4 w-4 text-ink-muted" aria-hidden />}
        </button>
        {showOffices && (
          <div className="divide-y divide-ink-line border-t border-ink-line">
            <p className="px-4 py-2 text-xs text-ink-muted">Quarterly report packs are made for each regional office.</p>
            {offices.length === 0 && <p className="px-4 py-3 text-sm text-ink-muted">None yet.</p>}
            {offices.map((r) => (
              <ListRow
                key={r.id}
                muted={!r.is_active}
                title={r.name}
                sub={[!selected && banks?.find((b) => b.id === r.bank_id)?.code, r.city, `${count((s) => s.regional_office_id === r.id)} sites`].filter(Boolean).join(" · ")}
                right={!r.email ? <Pill>No email</Pill> : undefined}
                onClick={admin ? () => { setErr(null); setRo(r); } : undefined}
              />
            ))}
            {admin && (
              <button
                type="button"
                onClick={() => { setErr(null); setRo({ bank_id: selected || banks?.[0]?.id, is_active: true }); }}
                className="flex min-h-[52px] w-full items-center gap-2 px-4 text-sm font-semibold text-accent hover:bg-muted"
              >
                <Plus className="h-4 w-4" aria-hidden /> Add regional office
              </button>
            )}
          </div>
        )}
      </div>

      <Sheet open={!!bank} onClose={() => setBank(null)} title={bank?.id ? "Edit bank" : "Add bank"} footer={<Button full loading={busy} onClick={saveBank}>Save</Button>}>
        {bank && (
          <>
            <Field label="Short code" hint="Used in job numbers, e.g. SBI → MSS-SBI-26-00001">
              <Input value={bank.code ?? ""} onChange={(e) => setBank({ ...bank, code: e.target.value.toUpperCase() })} maxLength={8} />
            </Field>
            <Field label="Full name">
              <Input value={bank.name ?? ""} onChange={(e) => setBank({ ...bank, name: e.target.value })} />
            </Field>
            {bank.id && <Toggle checked={bank.is_active ?? true} onChange={(v) => setBank({ ...bank, is_active: v })} label="Active" />}
            {err && <ErrorBox message={err} />}
          </>
        )}
      </Sheet>

      <Sheet open={!!ro} onClose={() => setRo(null)} title={ro?.id ? "Edit regional office" : "Add regional office"} footer={<Button full loading={busy} onClick={saveRo}>Save</Button>}>
        {ro && (
          <>
            <Field label="Bank">
              <Select value={ro.bank_id ?? ""} onChange={(e) => setRo({ ...ro, bank_id: e.target.value })}>
                {banks?.map((b) => (
                  <option key={b.id} value={b.id}>{b.code}</option>
                ))}
              </Select>
            </Field>
            <Field label="Name">
              <Input value={ro.name ?? ""} onChange={(e) => setRo({ ...ro, name: e.target.value })} placeholder="e.g. RBO Bhuj" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="City">
                <Input value={ro.city ?? ""} onChange={(e) => setRo({ ...ro, city: e.target.value })} />
              </Field>
              <Field label="Contact person">
                <Input value={ro.contact_person ?? ""} onChange={(e) => setRo({ ...ro, contact_person: e.target.value })} />
              </Field>
              <Field label="Phone">
                <Input inputMode="tel" value={ro.phone ?? ""} onChange={(e) => setRo({ ...ro, phone: e.target.value })} />
              </Field>
              <Field label="Email">
                <Input type="email" value={ro.email ?? ""} onChange={(e) => setRo({ ...ro, email: e.target.value })} />
              </Field>
            </div>
            <Field label="Address">
              <Input value={ro.address ?? ""} onChange={(e) => setRo({ ...ro, address: e.target.value })} />
            </Field>
            {ro.id && <Toggle checked={ro.is_active ?? true} onChange={(v) => setRo({ ...ro, is_active: v })} label="Active" />}
            {err && <ErrorBox message={err} />}
          </>
        )}
      </Sheet>
    </>
  );
}
