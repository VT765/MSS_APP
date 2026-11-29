import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Battery,
  BatteryCharging,
  Building2,
  CheckCircle2,
  Contact,
  ExternalLink,
  Gauge,
  MapPin,
  Plus,
  Search,
  Snowflake,
  StickyNote,
  Upload,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useMe } from "../../shared/lib/auth";
import { qk, useBanks, useEquipment, useRegionalOffices, useSites } from "../../shared/lib/data";
import { EQUIPMENT, SITE_TYPES, equipmentLabel, mapsLink, siteTypeLabel } from "../../shared/lib/format";
import { errorText, must, supabase } from "../../shared/lib/supabase";
import { parseCsv } from "../../shared/lib/device";
import type { Equipment, EquipmentType, Site, SiteType } from "../../shared/lib/types";
import { Fab, Page, StickyActions, TopBar } from "../../shared/ui/AppShell";
import { FormSection, Group, MenuRow, scrollToFirstError } from "../../shared/ui/settings";
import { BanksSection } from "./Banks";
import { GooglePlaceSearch } from "./GooglePlaceSearch";
import { toast } from "../../shared/ui/toast";
import { Button, EmptyState, ErrorBox, Field, Input, ListRow, Notice, Pill, Select, Sheet, ListSkeleton, Spinner, Textarea, Toggle } from "../../shared/ui/ui";

export function BranchesPage() {
  const me = useMe();
  const admin = me.role === "admin";
  const navigate = useNavigate();
  const { data: sites, isLoading, error, refetch } = useSites();
  const { data: banks } = useBanks();
  const [q, setQ] = useState("");
  const [bank, setBank] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const code = (id: string) => banks?.find((b) => b.id === id)?.code ?? "";

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (sites ?? []).filter(
      (x) =>
        (showInactive || x.is_active) &&
        (!bank || x.bank_id === bank) &&
        (!s || `${x.name} ${x.branch_code ?? ""} ${x.area ?? ""} ${x.city ?? ""}`.toLowerCase().includes(s)),
    );
  }, [sites, q, bank, showInactive]);

  return (
    <>
      <TopBar
        back="/o/more"
        title="Banks & Branches"
        subtitle={sites ? `${sites.filter((s) => s.is_active).length} active branches & ATMs` : undefined}
        right={
          admin && (
            <Button small variant="ghost" onClick={() => navigate("/o/more/branches/import")}>
              <Upload className="h-4 w-4" /> Import
            </Button>
          )
        }
      />
      <Page className="space-y-3">
        <BanksSection selected={bank} onSelect={setBank} />
        <h2 className="pt-2 text-[13px] font-semibold uppercase tracking-wide text-ink-muted">
          Branches &amp; ATMs{bank ? ` · ${code(bank)}` : ""} <span className="num font-normal">({rows.length})</span>
        </h2>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input className="input pl-9" placeholder="Search name, code, area" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="card px-4">
          <Toggle checked={showInactive} onChange={setShowInactive} label="Show closed / inactive branches" />
        </div>
        {isLoading && <ListSkeleton />}
        {error && !sites && <ErrorBox message={errorText(error)} onRetry={refetch} />}
        {sites && rows.length === 0 && (
          <EmptyState
            icon={<Building2 className="h-10 w-10" />}
            title="No branches"
            text={admin ? "Add them one by one, or import an Excel/CSV list." : undefined}
          />
        )}
        <div className="card divide-y divide-ink-line">
          {rows.map((s) => (
            <ListRow
              key={s.id}
              muted={!s.is_active}
              title={`${code(s.bank_id)} · ${s.name}`}
              sub={[siteTypeLabel(s.site_type), s.branch_code && `Code ${s.branch_code}`, s.area].filter(Boolean).join(" · ")}
              right={s.is_active && s.lat == null ? <Pill tone="amber">No pin</Pill> : undefined}
              onClick={() => navigate(`/o/more/branches/${s.id}`)}
            />
          ))}
        </div>
      </Page>
      {admin && <Fab icon={Plus} label="Add branch" onClick={() => navigate("/o/more/branches/new")} />}
    </>
  );
}

const emptySite = {
  bank_id: "",
  regional_office_id: "",
  site_type: "branch" as SiteType,
  name: "",
  branch_code: "",
  area: "",
  city: "",
  address: "",
  pincode: "",
  lat: "",
  lng: "",
  bm_name: "",
  bm_phone: "",
  contact_phone: "",
  email: "",
  notes: "",
  is_active: true,
};

/** Fresh form per branch, so values never carry over from the last branch opened */
export function BranchForm() {
  const { id } = useParams();
  return <BranchFormInner key={id ?? "new"} />;
}

function BranchFormInner() {
  const { id } = useParams();
  const isNew = id === "new";
  const me = useMe();
  const admin = me.role === "admin";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: sites } = useSites();
  const { data: banks } = useBanks();
  const { data: ros } = useRegionalOffices();
  const site = sites?.find((s) => s.id === id);
  const [f, setF] = useState(emptySite);
  const [base, setBase] = useState(emptySite);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (site) {
      const v = {
        ...emptySite,
        ...Object.fromEntries(Object.entries(site).map(([k, v]) => [k, v == null ? "" : typeof v === "number" ? String(v) : v])),
        is_active: site.is_active,
      } as typeof emptySite;
      setF(v);
      setBase(v);
    } else if (isNew && banks?.length && !f.bank_id) setF((x) => ({ ...x, bank_id: banks[0].id }));
  }, [site, isNew, banks]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isNew && !site)
    return sites ? (
      <Page>
        <ErrorBox message="Branch not found" />
      </Page>
    ) : (
      <Spinner />
    );
  const ro = (ros ?? []).filter((r) => r.bank_id === f.bank_id && r.is_active);
  const bankName = banks?.find((b) => b.id === f.bank_id)?.name ?? "";
  const mapsUrl = mapsLink(
    f.lat ? Number(f.lat) : null,
    f.lng ? Number(f.lng) : null,
    [bankName, f.name, f.address, f.city, f.pincode].filter((x) => x && String(x).trim()).join(", ") || null,
  );
  const set = (k: keyof typeof emptySite, v: string | boolean) => {
    setErr(null);
    setF({ ...f, [k]: v });
  };
  const dirty = (Object.keys(emptySite) as (keyof typeof emptySite)[]).some((k) => String(f[k]).trim() !== String(base[k]).trim());
  const digits = (x: string) => x.replace(/\D/g, "");
  const badPhone = (x: string) => x.trim() !== "" && (digits(x).length < 10 || digits(x).length > 12);
  // checked here for quick feedback; the database keeps its own rules
  const problems = {
    name: !f.name.trim() ? "Enter the branch or ATM name." : null,
    pincode: f.pincode.trim() && !/^\d{6}$/.test(f.pincode.trim()) ? "Pincode has 6 digits." : null,
    bm_phone: badPhone(f.bm_phone) ? "Enter a 10-digit mobile number." : null,
    contact_phone: badPhone(f.contact_phone) ? "Enter a 10–12 digit phone number." : null,
    email: f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) ? "This doesn't look like an email address." : null,
  };
  const show = (k: keyof typeof problems) => tried && problems[k];

  async function save() {
    setTried(true);
    if (!f.bank_id) return setErr("Choose the bank.");
    if (Object.values(problems).some(Boolean)) {
      setErr("Please fix the fields marked in red.");
      return scrollToFirstError();
    }
    setBusy(true);
    setErr(null);
    const nz = (s: string) => s.trim() || null;
    const row = {
      bank_id: f.bank_id,
      regional_office_id: f.regional_office_id || null,
      site_type: f.site_type,
      name: f.name.trim(),
      branch_code: nz(f.branch_code),
      area: nz(f.area),
      city: nz(f.city),
      address: nz(f.address),
      pincode: nz(f.pincode),
      lat: f.lat ? Number(f.lat) : null,
      lng: f.lng ? Number(f.lng) : null,
      bm_name: nz(f.bm_name),
      bm_phone: nz(f.bm_phone),
      contact_phone: nz(f.contact_phone),
      email: nz(f.email),
      notes: nz(f.notes),
      is_active: f.is_active,
    };
    try {
      if (isNew) {
        const created = (await must(supabase.from("sites").insert(row).select().single())) as Site;
        await qc.invalidateQueries({ queryKey: qk.sites });
        toast("Branch added");
        navigate(`/o/more/branches/${created.id}`, { replace: true });
      } else {
        await must(supabase.from("sites").update(row).eq("id", id!));
        await qc.invalidateQueries({ queryKey: qk.sites });
        setBase(f);
        setTried(false);
        toast("Branch saved");
      }
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const pinned = !!(f.lat && f.lng);
  const bankCode = banks?.find((b) => b.id === f.bank_id)?.code ?? "";

  return (
    <>
      <TopBar
        back="/o/more/branches"
        title={isNew ? "Add branch / ATM" : f.name || "Branch"}
        subtitle={isNew ? undefined : [bankCode, siteTypeLabel(f.site_type), f.branch_code && `Code ${f.branch_code}`].filter(Boolean).join(" · ")}
      />
      <Page className="space-y-4">
        {!admin && <Notice>Only admin can change branch details.</Notice>}

        {admin && (
          <section className="card overflow-hidden">
            <div className="bg-gradient-to-br from-brand-tint to-surface p-4">
              <div className="mb-1 flex items-center gap-2 text-[15px] font-semibold text-ink">
                <Search className="h-4 w-4 text-accent" aria-hidden /> {pinned ? "Change the Google Maps location" : "Find this branch on Google Maps"}
              </div>
              <p className="mb-3 text-xs text-ink-muted">
                Pick the right result: its exact pin, address, city and pincode are filled in for technicians' directions.
              </p>
              <GooglePlaceSearch
                initial=""
                onPick={(d) =>
                  setF((x) => ({
                    ...x,
                    name: x.name.trim() ? x.name : d.name,
                    address: d.address || x.address,
                    city: d.city ?? x.city,
                    pincode: d.pincode ?? x.pincode,
                    area: x.area.trim() ? x.area : (d.area ?? x.area),
                    lat: d.lat.toFixed(6),
                    lng: d.lng.toFixed(6),
                  }))
                }
              />
            </div>
          </section>
        )}

        <fieldset disabled={!admin} className="space-y-4">
          <FormSection icon={Building2} title="Branch" desc="How it appears in job lists and reports">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bank" required>
                <Select value={f.bank_id} onChange={(e) => setF({ ...f, bank_id: e.target.value, regional_office_id: "" })}>
                  {banks?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Type">
                <Select value={f.site_type} onChange={(e) => set("site_type", e.target.value)}>
                  {SITE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Branch / ATM name" required error={show("name")}>
              <Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Bhuj Main Branch" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Branch code">
                <Input value={f.branch_code} onChange={(e) => set("branch_code", e.target.value)} />
              </Field>
              <Field label="Area" hint="For planning routes">
                <Input value={f.area} onChange={(e) => set("area", e.target.value)} placeholder="e.g. Anjar" />
              </Field>
            </div>
            <Field label="Regional office" hint={ro.length === 0 ? "No regional offices for this bank yet. Add them on the Banks & Branches page." : undefined}>
              <Select value={f.regional_office_id} onChange={(e) => set("regional_office_id", e.target.value)}>
                <option value="">— Not set —</option>
                {ro.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </Field>
          </FormSection>

          <FormSection icon={MapPin} title="Address & location" desc="Where technicians go">
            <div
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm ${pinned ? "border-success/25 bg-success-tint" : "border-warn/30 bg-warn-tint"}`}
            >
              {pinned ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
              ) : (
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <div className="font-medium text-ink">{pinned ? "Location pinned" : "Location not pinned yet"}</div>
                <p className="text-xs text-ink-muted">
                  {pinned
                    ? "Directions open Google Maps straight to this pin."
                    : "Search the branch on Google Maps above. Until then, Directions search by name and address."}
                </p>
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="-mb-2 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden /> Check on Google Maps
                  </a>
                )}
              </div>
            </div>
            <Field label="Address">
              <Textarea rows={2} value={f.address} onChange={(e) => set("address", e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="City">
                <Input value={f.city} onChange={(e) => set("city", e.target.value)} />
              </Field>
              <Field label="Pincode" error={show("pincode")}>
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  value={f.pincode}
                  onChange={(e) => set("pincode", e.target.value.replace(/\D/g, ""))}
                  placeholder="370001"
                />
              </Field>
            </div>
          </FormSection>

          <FormSection icon={Contact} title="Contacts" desc="Who to call about a job">
            <Field label="Branch Manager">
              <Input value={f.bm_name} onChange={(e) => set("bm_name", e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="BM mobile" error={show("bm_phone")}>
                <Input type="tel" inputMode="tel" value={f.bm_phone} onChange={(e) => set("bm_phone", e.target.value)} />
              </Field>
              <Field label="Branch phone" error={show("contact_phone")}>
                <Input type="tel" inputMode="tel" value={f.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} />
              </Field>
            </div>
            <Field label="Email" error={show("email")}>
              <Input type="email" inputMode="email" autoCapitalize="none" value={f.email} onChange={(e) => set("email", e.target.value)} />
            </Field>
          </FormSection>

          <FormSection icon={StickyNote} title="Notes">
            <Textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Timings, access, key holder…" aria-label="Notes" />
            {!isNew && <Toggle checked={f.is_active} onChange={(v) => set("is_active", v)} label="Active (switch off if closed)" />}
          </FormSection>
        </fieldset>

        {!isNew && <EquipmentList siteId={id!} admin={admin} />}

        {admin && (
          <StickyActions>
            {err && <ErrorBox message={err} />}
            <Button full loading={busy} disabled={!isNew && !dirty} onClick={save}>
              {isNew ? "Add branch" : dirty ? "Save changes" : "All changes saved"}
            </Button>
          </StickyActions>
        )}
      </Page>
    </>
  );
}

const EQUIPMENT_ICON: Record<EquipmentType, LucideIcon> = {
  ac: Snowflake,
  ups: BatteryCharging,
  inverter: Zap,
  battery: Battery,
  stabilizer: Gauge,
  other: Wrench,
};

function EquipmentList({ siteId, admin }: { siteId: string; admin: boolean }) {
  const { data, refetch } = useEquipment(siteId);
  const [edit, setEdit] = useState<Partial<Equipment> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (!edit) return;
    setBusy(true);
    setErr(null);
    const row = {
      site_id: siteId,
      equipment_type: edit.equipment_type ?? "ac",
      make: edit.make?.trim() || null,
      model: edit.model?.trim() || null,
      capacity: edit.capacity?.trim() || null,
      serial_no: edit.serial_no?.trim() || null,
      quantity: edit.quantity ?? 1,
      is_active: edit.is_active ?? true,
    };
    try {
      if (edit.id) await must(supabase.from("equipment").update(row).eq("id", edit.id));
      else await must(supabase.from("equipment").insert(row));
      await refetch();
      setEdit(null);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Group
        title="Equipment at this site"
        note="Filled into the technician's report automatically."
        action={
          admin && (
            <Button small variant="ghost" onClick={() => setEdit({ equipment_type: "ac", quantity: 1, is_active: true })}>
              <Plus className="h-4 w-4" aria-hidden /> Add
            </Button>
          )
        }
      >
        {(data ?? []).length === 0 && (
          <p className="px-4 py-4 text-sm text-ink-muted">No equipment listed yet.{admin ? " Tap Add to list the ACs, UPS and batteries here." : ""}</p>
        )}
        {data?.map((e) => (
          <MenuRow
            key={e.id}
            icon={EQUIPMENT_ICON[e.equipment_type]}
            tone={e.is_active ? "brand" : "slate"}
            muted={!e.is_active}
            right={!e.is_active ? <Pill>Not in use</Pill> : undefined}
            title={`${equipmentLabel(e.equipment_type)}${e.quantity > 1 ? ` × ${e.quantity}` : ""}${e.make ? ` · ${e.make}` : ""}`}
            sub={[e.model, e.capacity, e.serial_no && `S/N ${e.serial_no}`].filter(Boolean).join(" · ") || undefined}
            onClick={admin ? () => setEdit(e) : undefined}
          />
        ))}
      </Group>
      <Sheet
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Edit equipment" : "Add equipment"}
        footer={
          <Button full loading={busy} onClick={save}>
            Save
          </Button>
        }
      >
        {edit && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <Select value={edit.equipment_type} onChange={(e) => setEdit({ ...edit, equipment_type: e.target.value as EquipmentType })}>
                  {EQUIPMENT.map((x) => (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Quantity">
                <Input
                  type="number"
                  min={1}
                  value={edit.quantity ?? 1}
                  onChange={(e) => setEdit({ ...edit, quantity: Math.max(1, Number(e.target.value) || 1) })}
                />
              </Field>
              <Field label="Make">
                <Input value={edit.make ?? ""} onChange={(e) => setEdit({ ...edit, make: e.target.value })} />
              </Field>
              <Field label="Model">
                <Input value={edit.model ?? ""} onChange={(e) => setEdit({ ...edit, model: e.target.value })} />
              </Field>
              <Field label="Capacity">
                <Input value={edit.capacity ?? ""} onChange={(e) => setEdit({ ...edit, capacity: e.target.value })} placeholder="1.5 Ton / 5 kVA" />
              </Field>
              <Field label="Serial no.">
                <Input value={edit.serial_no ?? ""} onChange={(e) => setEdit({ ...edit, serial_no: e.target.value })} />
              </Field>
            </div>
            {edit.id && <Toggle checked={edit.is_active ?? true} onChange={(v) => setEdit({ ...edit, is_active: v })} label="In use" />}
            {err && <ErrorBox message={err} />}
          </>
        )}
      </Sheet>
    </>
  );
}

const CSV_HELP =
  "bank,branch_code,name,type,area,city,address,pincode,regional_office,bm_name,bm_phone,phone\nSBI,00123,Bhuj Main Branch,branch,Bhuj,Bhuj,Station Road,370001,RBO Bhuj,R. Patel,9800000000,";

export function BranchImport() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: banks } = useBanks();
  const { data: ros, refetch: refetchRos } = useRegionalOffices();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const rows = useMemo(() => parseCsv(text), [text]);
  const problems = useMemo(() => {
    const p: string[] = [];
    rows.forEach((r, i) => {
      if (!r.name) p.push(`Row ${i + 2}: name is missing`);
      if (!banks?.some((b) => b.code === (r.bank ?? "").toUpperCase())) p.push(`Row ${i + 2}: unknown bank "${r.bank ?? ""}" (add it in Banks first)`);
      if (r.type && !SITE_TYPES.some((t) => t.value === r.type.toLowerCase())) p.push(`Row ${i + 2}: type must be branch, atm, branch_atm, office or other`);
    });
    return p;
  }, [rows, banks]);

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      // create missing regional offices first
      const roKey = (bankId: string, name: string) => `${bankId}|${name.toLowerCase()}`;
      const known = new Map((ros ?? []).map((r) => [roKey(r.bank_id, r.name), r.id]));
      const bankOf = (code: string) => banks!.find((b) => b.code === code.toUpperCase())!.id;
      const missing = new Map<string, { bank_id: string; name: string }>();
      for (const r of rows)
        if (r.regional_office && !known.has(roKey(bankOf(r.bank), r.regional_office)))
          missing.set(roKey(bankOf(r.bank), r.regional_office), { bank_id: bankOf(r.bank), name: r.regional_office });
      if (missing.size) {
        const created = (await must(
          supabase
            .from("regional_offices")
            .insert([...missing.values()])
            .select(),
        )) as { id: string; bank_id: string; name: string }[];
        created.forEach((c) => known.set(roKey(c.bank_id, c.name), c.id));
        void refetchRos();
      }
      const num = (s?: string) => (s && !Number.isNaN(Number(s)) ? Number(s) : null);
      const payload = rows.map((r) => {
        const bank_id = bankOf(r.bank);
        return {
          bank_id,
          branch_code: r.branch_code || null,
          name: r.name,
          site_type: (r.type?.toLowerCase() || "branch") as SiteType,
          area: r.area || null,
          city: r.city || null,
          address: r.address || null,
          pincode: r.pincode || null,
          regional_office_id: r.regional_office ? (known.get(roKey(bank_id, r.regional_office)) ?? null) : null,
          bm_name: r.bm_name || null,
          bm_phone: r.bm_phone || null,
          contact_phone: r.phone || null,
          lat: num(r.lat),
          lng: num(r.lng),
        };
      });
      const withCode = payload.filter((p) => p.branch_code);
      const noCode = payload.filter((p) => !p.branch_code);
      for (let i = 0; i < withCode.length; i += 200)
        await must(supabase.from("sites").upsert(withCode.slice(i, i + 200), { onConflict: "bank_id,branch_code" }));
      for (let i = 0; i < noCode.length; i += 200) await must(supabase.from("sites").insert(noCode.slice(i, i + 200)));
      await qc.invalidateQueries({ queryKey: qk.sites });
      setDone(`${payload.length} branches imported (existing branch codes were updated).`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar back="/o/more/branches" title="Import branches" subtitle="From Excel (save as CSV)" />
      <Page className="space-y-4">
        <Notice>
          In Excel, keep these column headings in the first row, then <b>File → Save As → CSV</b>. Only <b>bank</b> and <b>name</b> are required.
        </Notice>
        <pre className="overflow-x-auto rounded bg-muted p-3 text-[11px] leading-relaxed">{CSV_HELP}</pre>
        <Field label="Choose CSV file">
          <input
            type="file"
            accept=".csv,text/csv"
            className="block w-full text-sm"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) setText(await file.text());
            }}
          />
        </Field>
        <Field label="…or paste here">
          <Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        {rows.length > 0 && <p className="text-sm">{rows.length} rows found.</p>}
        {problems.length > 0 && <ErrorBox message={problems.slice(0, 8).join(" · ") + (problems.length > 8 ? ` · and ${problems.length - 8} more` : "")} />}
        {err && <ErrorBox message={err} />}
        {done ? (
          <>
            <Notice>{done}</Notice>
            <Button full onClick={() => navigate("/o/more/branches")}>
              Done
            </Button>
          </>
        ) : (
          <Button full loading={busy} disabled={!rows.length || problems.length > 0} onClick={run}>
            Import {rows.length || ""} branches
          </Button>
        )}
      </Page>
    </>
  );
}
