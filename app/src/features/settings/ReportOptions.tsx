import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { qk, useReportOptions } from "../../shared/lib/data";
import { EQUIPMENT, equipmentLabel } from "../../shared/lib/format";
import { errorText, must, supabase } from "../../shared/lib/supabase";
import type { EquipmentType, OptionCategory, ReportOption } from "../../shared/lib/types";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { Button, Chips, ErrorBox, Field, Input, ListRow, Pill, Select, Sheet, Spinner, Toggle } from "../../shared/ui/ui";

const CATS: { value: OptionCategory; label: string; help: string }[] = [
  {
    value: "fault",
    label: "Faults",
    help: "What the technician found wrong. Also quick buttons on New complaint.",
  },
  {
    value: "work_done",
    label: "Work done",
    help: "What was done on each unit. At least one is required in the report.",
  },
  {
    value: "part",
    label: "Parts",
    help: "Parts the technician can mark as replaced.",
  },
  {
    value: "make",
    label: "Makes",
    help: "Brands in the Make list of each unit.",
  },
  {
    value: "capacity",
    label: "Capacity",
    help: "Sizes in the Capacity list (Ton, kVA, Ah) for each kind of equipment.",
  },
  {
    value: "location",
    label: "Locations",
    help: "Where a unit is at the branch: cabin, server room, ATM room…",
  },
  {
    value: "condition",
    label: "Condition",
    help: "Condition of the unit after service.",
  },
  {
    value: "remark",
    label: "Remarks",
    help: "Ready sentences the technician can add to the report's remarks in one tap.",
  },
  {
    value: "designation",
    label: "Designations",
    help: "Designation of the bank person who signs the report.",
  },
  {
    value: "hold_reason",
    label: "Hold reasons",
    help: "Why a job is put on hold.",
  },
  {
    value: "cancel_reason",
    label: "Cancel reasons",
    help: "Why the office cancels a job.",
  },
];

export default function ReportOptionsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useReportOptions();
  const [cat, setCat] = useState<OptionCategory>("fault");
  const [eq, setEq] = useState<EquipmentType | "all">("all");
  const [edit, setEdit] = useState<Partial<ReportOption> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const perEquipment = !["hold_reason", "cancel_reason", "condition", "location", "remark", "designation"].includes(cat);

  const rows = (data ?? [])
    .filter((o) => o.category === cat && (!perEquipment || eq === "all" || o.equipment_type === eq || !o.equipment_type))
    .sort((a, b) => Number(b.is_active) - Number(a.is_active)); // hidden ones last
  const countFor = (c: OptionCategory) => (data ?? []).filter((o) => o.category === c && o.is_active).length;
  const help = CATS.find((c) => c.value === cat)!.help;

  async function save() {
    if (!edit?.label?.trim()) return setErr("Enter the text.");
    setBusy(true);
    setErr(null);
    try {
      const row = {
        category: cat,
        label: edit.label.trim(),
        equipment_type: perEquipment ? (edit.equipment_type ?? null) : null,
        sort_order: edit.sort_order ?? 100,
        is_active: edit.is_active ?? true,
      };
      if (edit.id) await must(supabase.from("report_options").update(row).eq("id", edit.id));
      else await must(supabase.from("report_options").insert(row));
      await qc.invalidateQueries({ queryKey: qk.options });
      setEdit(null);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar
        back="/o/more"
        title="Report dropdowns"
        subtitle="Choices technicians tap in the report"
        right={
          <Button
            small
            variant="ghost"
            onClick={() => {
              setErr(null);
              setEdit({
                equipment_type: eq === "all" ? null : eq,
                is_active: true,
                sort_order: 100,
              });
            }}
          >
            <Plus className="h-4 w-4" /> Add
          </Button>
        }
      />
      <Page className="space-y-3">
        <Chips
          options={CATS.map((c) => ({
            value: c.value,
            label: c.label,
            count: data ? countFor(c.value) : undefined,
          }))}
          value={cat}
          onChange={setCat}
        />
        {perEquipment && (
          <Chips
            options={[{ value: "all" as const, label: "All" }, ...EQUIPMENT.map((e) => ({ value: e.value, label: e.label }))]}
            value={eq}
            onChange={setEq}
          />
        )}
        <p className="px-1 text-xs text-ink-muted">{help}</p>
        {isLoading && <Spinner />}
        <div className="card divide-y divide-ink-line overflow-hidden">
          {data && rows.length === 0 && <p className="px-4 py-4 text-sm text-ink-muted">No choices yet. Tap Add to create the first one.</p>}
          {rows.map((o) => (
            <ListRow
              key={o.id}
              muted={!o.is_active}
              title={o.label}
              right={
                <span className="flex items-center gap-1.5">
                  {!o.is_active && <Pill>Hidden</Pill>}
                  {perEquipment && <Pill tone={o.equipment_type ? "blue" : "plain"}>{o.equipment_type ? equipmentLabel(o.equipment_type) : "Any"}</Pill>}
                </span>
              }
              onClick={() => {
                setErr(null);
                setEdit(o);
              }}
            />
          ))}
        </div>
      </Page>
      <Sheet
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Edit choice" : "Add choice"}
        footer={
          <Button full loading={busy} onClick={save}>
            Save
          </Button>
        }
      >
        {edit && (
          <>
            <Field label="Text">
              <Input value={edit.label ?? ""} onChange={(e) => setEdit({ ...edit, label: e.target.value })} />
            </Field>
            {perEquipment && (
              <Field label="Show for">
                <Select
                  value={edit.equipment_type ?? ""}
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      equipment_type: (e.target.value || null) as EquipmentType | null,
                    })
                  }
                >
                  <option value="">Any equipment</option>
                  {EQUIPMENT.map((x) => (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Order" hint="Smaller numbers show first">
              <Input
                type="number"
                value={edit.sort_order ?? 100}
                onChange={(e) =>
                  setEdit({
                    ...edit,
                    sort_order: Number(e.target.value) || 100,
                  })
                }
              />
            </Field>
            {edit.id && <Toggle checked={edit.is_active ?? true} onChange={(v) => setEdit({ ...edit, is_active: v })} label="Show this choice" />}
            {err && <ErrorBox message={err} />}
          </>
        )}
      </Sheet>
    </>
  );
}
