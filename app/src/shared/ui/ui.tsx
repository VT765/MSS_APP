import { isValidElement, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, Check, ChevronDown, ChevronRight, Info, Loader2, Search, TriangleAlert, X } from "lucide-react";
import type { JobStatus, JobType } from "../lib/types";
import { statusLabel } from "../lib/format";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-white shadow-sm hover:bg-brand-600 active:bg-brand-dark disabled:bg-brand/45 disabled:shadow-none",
  secondary: "border border-brand/30 text-accent bg-surface hover:bg-brand-tint active:bg-brand-100 disabled:opacity-50",
  ghost: "text-accent hover:bg-brand-tint active:bg-brand-100 disabled:opacity-50",
  danger: "border border-danger/30 text-danger bg-surface hover:bg-danger-tint active:bg-danger-tint disabled:opacity-50",
};

/** Button look for links (Directions, Call): an <a> must not wrap a <button> */
export const buttonClass = (variant: Variant = "primary", { small, full }: { small?: boolean; full?: boolean } = {}) =>
  `press inline-flex items-center justify-center gap-2 rounded font-semibold ${small ? "min-h-[44px] px-3.5 text-sm" : "min-h-[50px] px-4 text-[15px]"} ${variants[variant]} ${full ? "w-full" : ""}`;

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
      aria-busy={loading || undefined}
      className={`press inline-flex items-center justify-center gap-2 rounded font-semibold disabled:active:scale-100 ${
        small ? "min-h-[44px] px-3.5 text-sm" : "min-h-[50px] px-4 text-[15px]"
      } ${variants[variant]} ${full ? "w-full" : ""} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-ink-muted">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {label}
    </div>
  );
}

/** Grey placeholder shaped like the content that is loading */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded bg-muted-strong ${className}`} aria-hidden>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-surface/60 to-transparent" />
    </div>
  );
}

/** Placeholder list of cards while a list loads (keeps the layout from jumping) */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="card space-y-2.5 p-4">
          <div className="flex justify-between gap-3">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-3 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded border border-danger/20 bg-danger-tint p-3 text-sm text-danger">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="flex-1">{message}</div>
      {onRetry && (
        <button onClick={onRetry} className="-my-2 min-h-[44px] px-2 font-semibold underline">
          Retry
        </button>
      )}
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded border p-3 text-sm ${
        tone === "warn" ? "border-warn/25 bg-warn-tint text-warn" : "border-brand-100 bg-brand-tint text-accent"
      }`}
    >
      {tone === "warn" ? <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
      <div className="flex-1">{children}</div>
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-brand-tint text-accent/70" aria-hidden>{icon}</div>}
      <p className="font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-ink-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// One colour family per status, plus a dot so status never relies on colour alone
const statusStyle: Record<JobStatus, { box: string; dot: string }> = {
  new: { box: "border-ink/20 bg-surface text-ink", dot: "bg-ink" },
  assigned: { box: "border-brand-100 bg-brand-tint text-accent", dot: "bg-brand" },
  reached: { box: "border-brand/30 bg-surface text-accent", dot: "bg-brand animate-pulse" },
  on_hold: { box: "border-warn/30 bg-warn-tint text-warn", dot: "bg-warn" },
  resolved: { box: "border-brand/30 bg-brand-tint text-accent", dot: "bg-brand" },
  completed: { box: "border-success/25 bg-success-tint text-success", dot: "bg-success" },
  cancelled: { box: "border-ink-line bg-muted text-ink-muted line-through", dot: "bg-faint" },
};

/** Status colour for the edge of a job card */
export const statusAccent: Record<JobStatus, string> = {
  new: "before:bg-ink",
  assigned: "before:bg-brand",
  reached: "before:bg-brand",
  on_hold: "before:bg-warn",
  resolved: "before:bg-brand",
  completed: "before:bg-success",
  cancelled: "before:bg-line-strong",
};

export function StatusBadge({ status, jobType = "complaint", overdue }: { status: JobStatus; jobType?: JobType; overdue?: boolean }) {
  const st = overdue ? { box: "border-danger/25 bg-danger-tint text-danger", dot: "bg-danger" } : statusStyle[status];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${st.box}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden />
      {overdue ? "Overdue" : statusLabel(status, jobType)}
    </span>
  );
}

export function Pill({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "red" | "blue" | "amber" | "green" }) {
  const t = {
    plain: "border-ink-line text-ink-muted bg-surface",
    red: "border-danger/25 text-danger bg-danger-tint",
    blue: "border-brand-100 text-accent bg-brand-tint",
    amber: "border-warn/30 text-warn bg-warn-tint",
    green: "border-success/25 text-success bg-success-tint",
  }[tone];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${t}`}>{children}</span>;
}

export function StatCard({
  label,
  value,
  alert,
  onClick,
  icon,
  tone = "brand",
  compact,
}: {
  compact?: boolean; // smaller tile for a 3-across grid
  label: string;
  value: number | string | undefined;
  alert?: boolean;
  onClick?: () => void;
  icon?: ReactNode;
  tone?: "brand" | "warn" | "danger" | "success" | "ink";
}) {
  const iconTone = {
    brand: "bg-brand-tint text-accent",
    warn: "bg-warn-tint text-warn",
    danger: "bg-danger-tint text-danger",
    success: "bg-success-tint text-success",
    ink: "bg-muted text-ink",
  }[tone];
  if (compact)
    return (
      <button onClick={onClick} className="card press relative flex min-h-[84px] flex-col justify-between p-2.5 text-left hover:shadow-raised">
        <div className="flex items-center justify-between">
          {icon && <span className={`flex h-7 w-7 items-center justify-center rounded-md ${iconTone}`} aria-hidden>{icon}</span>}
          {alert && <span className="h-2 w-2 rounded-full bg-danger ring-[3px] ring-danger-tint" aria-label="Needs attention" />}
        </div>
        <div>
          <div className="num text-xl font-bold leading-tight text-ink">{value ?? <Skeleton className="h-6 w-6" />}</div>
          <div className="text-[11px] font-medium leading-tight text-ink-muted">{label}</div>
        </div>
      </button>
    );
  return (
    <button onClick={onClick} className="card press relative flex min-h-[92px] flex-col justify-between p-3.5 text-left hover:shadow-raised">
      <div className="flex items-start justify-between">
        {icon && <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${iconTone}`} aria-hidden>{icon}</span>}
        {alert && <span className="h-2.5 w-2.5 rounded-full bg-danger ring-4 ring-danger-tint" aria-label="Needs attention" />}
      </div>
      <div>
        <div className="num text-2xl font-bold leading-tight text-ink">{value ?? <Skeleton className="h-7 w-8" />}</div>
        <div className="text-xs font-medium text-ink-muted">{label}</div>
      </div>
    </button>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between first:mt-0">
      <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-muted">{children}</h2>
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
  // keep the selected chip in view (e.g. "Completed" is off-screen on a phone)
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    const box = row.current;
    if (!on || !box) return;
    if (on.offsetLeft < box.scrollLeft || on.offsetLeft + on.offsetWidth > box.scrollLeft + box.clientWidth)
      box.scrollTo({ left: on.offsetLeft - 16, behavior: "smooth" });
  }, [value]);
  return (
    <div ref={row} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="radiogroup">
      {options.map((o) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === o.value}
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`chip ${value === o.value ? "chip-on" : "chip-off"}`}
        >
          {o.label}
          {o.count != null && <span className="num opacity-70">{o.count}</span>}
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
            type="button"
            aria-pressed={on}
            key={o}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={`chip ${on ? "chip-on" : "chip-off"}`}
          >
            {on && <Check className="h-4 w-4" aria-hidden />}
            {o}
          </button>
        );
      })}
    </div>
  );
}

export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 text-sm">
      <span className="shrink-0 text-ink-muted">{label}</span>
      <span className="min-w-0 text-right font-medium text-ink">{children}</span>
    </div>
  );
}

export function Field({ label, hint, error, children, required }: { label: string; hint?: string; error?: string | null | false; children: ReactNode; required?: boolean }) {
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
        {required && <span className="text-danger"> *</span>}
      </span>
      {children}
      {error ? (
        <span role="alert" className="mt-1 block text-xs font-medium text-danger">
          {error}
        </span>
      ) : (
        hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>
      )}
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
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-[48px] w-full items-center justify-between gap-3 text-left text-sm"
    >
      <span className="font-medium text-ink">{label}</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-base ${checked ? "bg-brand" : "bg-line-strong"}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform duration-base ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </span>
    </button>
  );
}

/** Bottom sheet (phone-style modal): slides up, closes on backdrop tap or Escape, focuses its first field */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    const opener = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    const t = setTimeout(() => {
      const first = panel.current?.querySelector<HTMLElement>("input, textarea, select");
      (first ?? panel.current)?.focus({ preventScroll: true });
    }, 60);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      opener?.focus?.({ preventScroll: true }); // return focus to the button that opened it
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex animate-fade-in items-end justify-center bg-black/60" onClick={onClose}>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="pb-safe flex max-h-[90dvh] w-full max-w-md animate-sheet-in flex-col rounded-t-xl bg-surface shadow-raised outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-line-strong" aria-hidden />
        <div className="flex items-center justify-between px-4 pb-2 pt-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-muted" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4 pt-1">{children}</div>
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
        <input type="search" aria-label={placeholder} className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} />
      </div>
      <div className="mt-2 max-h-72 divide-y divide-ink-line overflow-y-auto rounded border border-ink-line bg-surface" role="listbox">
        {shown.length === 0 && <p className="p-3 text-sm text-ink-muted">{emptyText}</p>}
        {shown.map((i) => {
          const k = getKey(i);
          const on = k === value;
          return (
            <button
              type="button"
              key={k}
              onClick={() => onChange(k, i)}
              role="option"
              aria-selected={on}
              className={`flex min-h-[56px] w-full items-center gap-2 px-3 py-2 text-left transition-colors duration-fast active:bg-brand-100 ${on ? "bg-brand-tint" : "bg-surface hover:bg-muted"}`}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{getLabel(i)}</div>
                {getSub && <div className="truncate text-xs text-ink-muted">{getSub(i)}</div>}
              </div>
              {on && <Check className="h-5 w-5 text-accent" aria-hidden />}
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
              type="button"
              aria-pressed={pick === r}
              className={`chip ${pick === r ? "chip-on" : "chip-off"}`}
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
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-fast enabled:hover:bg-muted enabled:active:bg-brand-tint disabled:cursor-default ${muted ? "opacity-60" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium text-ink">{title}</div>
        {sub && <div className="truncate text-xs text-ink-muted">{sub}</div>}
      </div>
      {right}
      {onClick && <ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden />}
    </button>
  );
}
