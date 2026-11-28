import { isValidElement, useEffect, useMemo, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import type { JobStatus, JobType } from "../lib/types";
import { statusLabel } from "../lib/format";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-dark disabled:bg-brand/50",
  secondary: "border border-brand text-brand bg-white hover:bg-brand-tint disabled:opacity-50",
  ghost: "text-brand hover:bg-brand-tint disabled:opacity-50",
  danger: "border border-red-600 text-red-700 bg-white hover:bg-red-50 disabled:opacity-50",
};

export function Button({
  variant = "primary",
  loading,
  full,
  small,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; full?: boolean; small?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded font-semibold transition-colors ${
        small ? "min-h-[36px] px-3 py-1.5 text-sm" : "min-h-[44px] px-4 py-2.5 text-[15px]"
      } ${variants[variant]} ${full ? "w-full" : ""} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-ink-muted">
      <Loader2 className="h-5 w-5 animate-spin" /> {label}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">{message}</div>
      {onRetry && (
        <button onClick={onRetry} className="font-semibold underline">
          Retry
        </button>
      )}
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return (
    <div
      className={`rounded border p-3 text-sm ${
        tone === "warn" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-brand-tint bg-brand-tint text-brand"
      }`}
    >
      {children}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-slate-300">{icon}</div>}
      <p className="font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 text-sm text-ink-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const statusStyle: Record<JobStatus, string> = {
  new: "border border-ink text-ink bg-white",
  assigned: "bg-brand-tint text-brand border border-brand-tint",
  reached: "border border-brand text-brand bg-white",
  on_hold: "border border-amber-500 text-amber-800 bg-amber-50",
  resolved: "border border-brand text-brand bg-brand-tint",
  completed: "bg-brand text-white border border-brand",
  cancelled: "border border-ink-line text-ink-muted bg-slate-50 line-through",
};

export function StatusBadge({ status, jobType = "complaint", overdue }: { status: JobStatus; jobType?: JobType; overdue?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle[status]}`}>
      {overdue && <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-label="Overdue" />}
      {statusLabel(status, jobType)}
    </span>
  );
}

export function Pill({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "red" | "blue" | "amber" }) {
  const t = {
    plain: "border-ink-line text-ink-muted bg-white",
    red: "border-red-200 text-red-700 bg-red-50",
    blue: "border-brand-tint text-brand bg-brand-tint",
    amber: "border-amber-200 text-amber-800 bg-amber-50",
  }[tone];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${t}`}>{children}</span>;
}

export function StatCard({ label, value, alert, onClick }: { label: string; value: number | string | undefined; alert?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="card relative p-3.5 text-left active:bg-brand-tint">
      {alert && <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-red-600" />}
      <div className="text-2xl font-bold text-ink">{value ?? "–"}</div>
      <div className="mt-0.5 text-xs font-medium text-ink-muted">{label}</div>
    </button>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between first:mt-0">
      <h2 className="text-base font-semibold text-ink">{children}</h2>
      {action}
    </div>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium ${
            value === o.value ? "border-brand bg-brand text-white" : "border-ink-line bg-white text-ink"
          }`}
        >
          {o.label}
          {o.count != null && <span className="ml-1 opacity-70">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Pick several (dropdown-style quick entry for reports) */
export function MultiChips({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm ${
              on ? "border-brand bg-brand text-white" : "border-ink-line bg-white text-ink"
            }`}
          >
            {on && <Check className="h-3.5 w-3.5" />}
            {o}
          </button>
        );
      })}
    </div>
  );
}

export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <span className="shrink-0 text-ink-muted">{label}</span>
      <span className="min-w-0 text-right font-medium text-ink">{children}</span>
    </div>
  );
}

export function Field({ label, hint, children, required }: { label: string; hint?: string; children: ReactNode; required?: boolean }) {
  // Wrap in <label> only around a single text field. Lists of buttons (branch search,
  // chips, role picker) must not sit inside a <label>: on phones a tap there can go
  // to the label's first control instead of the button you touched.
  const single =
    isValidElement(children) &&
    (children.type === Input || children.type === Textarea || children.type === Select || children.type === "input" || children.type === "textarea" || children.type === "select");
  const Wrap = single ? "label" : "div";
  return (
    <Wrap className="block">
      <span className="label">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </Wrap>
  );
}

export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`input ${p.className ?? ""}`} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea rows={3} {...p} className={`input ${p.className ?? ""}`} />
);
export function Select({ children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select {...p} className={`input appearance-none pr-9 ${p.className ?? ""}`}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button onClick={() => onChange(!checked)} className="flex w-full items-center justify-between py-2 text-left text-sm">
      <span className="font-medium text-ink">{label}</span>
      <span className={`relative h-6 w-11 rounded-full transition-colors ${checked ? "bg-brand" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

/** Bottom sheet (phone-style modal) */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="pb-safe flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-xl bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-ink-line px-4 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="-mr-2 rounded p-2 text-ink-muted" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="border-t border-ink-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/** Searchable list for picking a branch, technician etc. */
export function SearchSelect<T>({
  items,
  value,
  onChange,
  getKey,
  getLabel,
  getSub,
  placeholder = "Search…",
  emptyText = "Nothing found",
}: {
  items: T[];
  value: string | null;
  onChange: (key: string, item: T) => void;
  getKey: (t: T) => string;
  getLabel: (t: T) => string;
  getSub?: (t: T) => string;
  placeholder?: string;
  emptyText?: string;
}) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? items.filter((i) => `${getLabel(i)} ${getSub?.(i) ?? ""}`.toLowerCase().includes(s)) : items;
    return list.slice(0, 60);
  }, [q, items, getLabel, getSub]);
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} />
      </div>
      <div className="mt-2 max-h-64 divide-y divide-ink-line overflow-y-auto rounded border border-ink-line">
        {shown.length === 0 && <p className="p-3 text-sm text-ink-muted">{emptyText}</p>}
        {shown.map((i) => {
          const k = getKey(i);
          const on = k === value;
          return (
            <button
              type="button"
              key={k}
              onClick={() => onChange(k, i)}
              className={`flex w-full items-center gap-2 px-3 py-2.5 text-left ${on ? "bg-brand-tint" : "bg-white"}`}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{getLabel(i)}</div>
                {getSub && <div className="truncate text-xs text-ink-muted">{getSub(i)}</div>}
              </div>
              {on && <Check className="h-4 w-4 text-brand" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Confirm with a reason (cancel, reopen …) */
export function ReasonSheet({
  open,
  onClose,
  title,
  reasons,
  confirmLabel,
  danger,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  reasons: string[];
  confirmLabel: string;
  danger?: boolean;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [pick, setPick] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reason = [pick, note.trim()].filter(Boolean).join(" – ");
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <Button
          full
          variant={danger ? "danger" : "primary"}
          loading={busy}
          disabled={!reason}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              await onConfirm(reason);
              setPick("");
              setNote("");
              onClose();
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {confirmLabel}
        </Button>
      }
    >
      {reasons.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {reasons.map((r) => (
            <button
              key={r}
              onClick={() => setPick(pick === r ? "" : r)}
              className={`rounded-full border px-3 py-1.5 text-sm ${pick === r ? "border-brand bg-brand text-white" : "border-ink-line"}`}
            >
              {r}
            </button>
          ))}
        </div>
      )}
      <Field label={reasons.length ? "Note (optional)" : "Reason"}>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {err && <ErrorBox message={err} />}
    </Sheet>
  );
}

export function ListRow({ title, sub, right, onClick, muted }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; muted?: boolean }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 px-4 py-3 text-left active:bg-brand-tint ${muted ? "opacity-60" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium text-ink">{title}</div>
        {sub && <div className="truncate text-xs text-ink-muted">{sub}</div>}
      </div>
      {right}
    </button>
  );
}
