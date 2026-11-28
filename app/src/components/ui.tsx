import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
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
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; full?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded px-4 py-2.5 text-[15px] font-semibold transition-colors ${variants[variant]} ${full ? "w-full" : ""} ${className}`}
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

export function EmptyState({ icon, title, text }: { icon?: ReactNode; title: string; text?: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-slate-300">{icon}</div>}
      <p className="font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 text-sm text-ink-muted">{text}</p>}
    </div>
  );
}

/** Status badge in the blue / black family; red dot only for overdue */
export function StatusBadge({
  status,
  jobType = "complaint",
  overdue,
}: {
  status: JobStatus;
  jobType?: JobType;
  overdue?: boolean;
}) {
  const style: Record<JobStatus, string> = {
    new: "border border-ink text-ink bg-white",
    assigned: "bg-brand-tint text-brand border border-brand-tint",
    on_the_way: "border border-brand text-brand bg-white",
    on_site: "border border-brand text-brand bg-white",
    resolved: "bg-brand text-white border border-brand",
    cancelled: "border border-ink-line text-ink-muted bg-slate-50 line-through",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${style[status]}`}>
      {overdue && <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-label="Overdue" />}
      {overdue ? "Overdue" : statusLabel(status, jobType)}
    </span>
  );
}

export function StatCard({
  label,
  value,
  alert,
  onClick,
}: {
  label: string;
  value: number | string;
  alert?: boolean;
  onClick?: () => void;
}) {
  return (
    <button onClick={onClick} className="card relative p-3.5 text-left active:bg-brand-tint">
      {alert && <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-red-600" />}
      <div className="text-2xl font-bold text-ink">{value}</div>
      <div className="mt-0.5 text-xs font-medium text-ink-muted">{label}</div>
    </button>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between">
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
  options: { value: T; label: string }[];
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
        </button>
      ))}
    </div>
  );
}

export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className="text-right font-medium text-ink">{children}</span>
    </div>
  );
}
