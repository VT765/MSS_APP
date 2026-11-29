// Building blocks for the inner pages (More, Profile, Company details, Users …).
// One look everywhere: grouped cards, rows with a tinted icon tile, initials avatars,
// and form sections with a small header. Colours come from the theme tokens only.
import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";

export type Tone = "brand" | "green" | "amber" | "red" | "slate";
const tile: Record<Tone, string> = {
  brand: "bg-brand-tint text-accent",
  green: "bg-success-tint text-success",
  amber: "bg-warn-tint text-warn",
  red: "bg-danger-tint text-danger",
  slate: "bg-muted text-ink-muted",
};

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

/** Round initials badge for a person */
export function Avatar({
  name,
  size = "md",
  tone = "brand",
  muted,
  solid,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  tone?: Tone;
  muted?: boolean;
  solid?: boolean;
}) {
  const s = size === "lg" ? "h-16 w-16 text-xl" : size === "sm" ? "h-9 w-9 text-xs" : "h-11 w-11 text-sm";
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-bold ${s} ${solid ? "bg-brand text-white shadow-raised ring-4 ring-surface" : muted ? tile.slate : tile[tone]}`}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

/** Small rounded square holding an icon, tinted by meaning */
export function IconTile({ icon: Icon, tone = "brand" }: { icon: LucideIcon; tone?: Tone }) {
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${tile[tone]}`} aria-hidden>
      <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
    </span>
  );
}

/** A titled group of rows inside one card */
export function Group({ title, note, action, children }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      {(title || action) && (
        <div className="mb-2 flex min-h-[28px] items-end justify-between gap-2 px-1">
          {title && <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-muted">{title}</h2>}
          {action}
        </div>
      )}
      <div className="card divide-y divide-ink-line overflow-hidden">{children}</div>
      {note && <p className="mt-2 px-1 text-xs text-ink-muted">{note}</p>}
    </section>
  );
}

/** Tappable row: icon tile (or avatar) · title + sub · right side · chevron */
export function MenuRow({
  icon,
  tone,
  lead,
  title,
  sub,
  right,
  onClick,
  danger,
  muted,
  chevron = true,
  wrap,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  muted?: boolean;
  chevron?: boolean;
  wrap?: boolean; // let a long subtitle use several lines
}) {
  const body = (
    <>
      {lead ?? (icon && <IconTile icon={icon} tone={danger ? "red" : tone} />)}
      <span className={`min-w-0 flex-1 ${muted ? "opacity-60" : ""}`}>
        <span className={`block truncate text-[15px] font-medium ${danger ? "text-danger" : "text-ink"}`}>{title}</span>
        {sub && <span className={`block text-xs text-ink-muted ${wrap ? "mt-0.5 leading-snug" : "truncate"}`}>{sub}</span>}
      </span>
      {right}
      {onClick && chevron && <ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden />}
    </>
  );
  const cls = "flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left";
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} transition-colors duration-fast hover:bg-muted active:bg-brand-tint`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Label + value row for read-only details */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-2.5 text-sm">
      <span className="shrink-0 text-ink-muted">{label}</span>
      <span className="min-w-0 truncate text-right font-medium text-ink">{children}</span>
    </div>
  );
}

/** A card that groups related form fields under a small header */
export function FormSection({ icon, title, desc, children }: { icon?: LucideIcon; title: string; desc?: string; children: ReactNode }) {
  return (
    <section className="card p-4">
      <div className="mb-4 flex items-start gap-3">
        {icon && <IconTile icon={icon} />}
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          {desc && <p className="text-xs text-ink-muted">{desc}</p>}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

/** After a failed Save: bring the first field message into view */
export function scrollToFirstError() {
  requestAnimationFrame(() => document.querySelector("main [role=alert]")?.scrollIntoView({ behavior: "smooth", block: "center" }));
}
