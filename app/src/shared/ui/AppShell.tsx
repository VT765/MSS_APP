import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ChevronLeft, CloudOff, RefreshCw, type LucideIcon } from "lucide-react";
import { useOutbox } from "../offline/outbox";
import { useOnline } from "./useOnline";
import { Toaster } from "./toast";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

/** Phone layout: content + bottom navigation for the signed-in role */
export function AppShell({ nav, children }: { nav: NavItem[]; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col bg-canvas">
      <SyncBar />
      <Toaster />
      <div className="flex-1 pb-[calc(84px+env(safe-area-inset-bottom))]">{children}</div>
      <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md bg-surface/95 shadow-nav backdrop-blur">
        <div className="flex px-1">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `group flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors duration-fast ${
                  isActive ? "text-accent" : "text-ink-muted hover:text-ink"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-base ${
                      isActive ? "bg-brand-tint" : "group-active:bg-muted"
                    }`}
                  >
                    <Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.2 : 1.8} aria-hidden />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

/** Thin bar when offline or when actions are waiting to upload */
function SyncBar() {
  const online = useOnline();
  const { items, syncing } = useOutbox();
  const failed = items.filter((i) => i.failed).length;
  if (online && items.length === 0) return null;
  return (
    <div
      className={`pt-safe sticky top-0 z-30 flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-medium ${
        failed ? "bg-red-700 text-white" : online ? "bg-brand text-white" : "bg-chrome text-white"
      }`}
    >
      {!online ? <CloudOff className="h-3.5 w-3.5" /> : <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />}
      {!online
        ? `Offline${items.length ? ` – ${items.length} saved on phone, will send when signal returns` : " – showing saved data"}`
        : failed
          ? `${failed} action${failed > 1 ? "s" : ""} could not be sent – open Profile → Waiting to sync`
          : `Sending ${items.length} saved action${items.length > 1 ? "s" : ""}…`}
    </div>
  );
}

/** Top app bar with title and optional back button */
export function TopBar({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean | string; right?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="pt-safe sticky top-0 z-10 border-b border-ink-line/70 bg-surface/90 backdrop-blur">
      <div className="flex min-h-[60px] items-center gap-1 px-4">
        {back && (
          <button
            onClick={() => (typeof back === "string" ? navigate(back) : window.history.length > 1 ? navigate(-1) : navigate("/"))}
            className="-ml-3 flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-muted active:bg-muted-strong"
            aria-label="Back"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[17px] font-semibold leading-tight text-ink">{title}</h1>
          {subtitle && <p className="truncate text-xs text-ink-muted">{subtitle}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <main className={`animate-page-in px-4 py-4 ${className}`}>{children}</main>;
}

/** Floating action button (e.g. New complaint) */
export function Fab({ onClick, icon: Icon, label }: { onClick: () => void; icon: LucideIcon; label: string }) {
  return (
    <button
      onClick={onClick}
      className="press fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-[max(1rem,calc(50%-14rem+1rem))] z-20 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-brand px-5 font-semibold text-white shadow-raised hover:bg-brand-600 active:bg-brand-dark"
    >
      <Icon className="h-5 w-5" aria-hidden /> {label}
    </button>
  );
}

/** Main action pinned just above the bottom navigation while the page scrolls.
 *  Place it as the last child of <Page> so it can stick for the whole page. */
export function StickyActions({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-[calc(60px+env(safe-area-inset-bottom))] z-10 -mx-4 !mt-4 space-y-2 border-t border-ink-line/70 bg-canvas/95 px-4 pb-3 pt-3 backdrop-blur">
      {children}
    </div>
  );
}

/** "1 Fill · 2 Check · 3 Sign" progress for multi-step forms */
export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex items-center gap-2 px-4 pb-1 pt-3" aria-label={`Step ${current + 1} of ${steps.length}: ${steps[current]}`}>
      {steps.map((label, i) => (
        <li key={label} className="flex flex-1 flex-col gap-1.5" aria-current={i === current ? "step" : undefined}>
          <span className={`h-1.5 rounded-full transition-colors duration-base ${i <= current ? "bg-accent" : "bg-muted-strong"}`} aria-hidden />
          <span className={`text-[11px] font-semibold ${i === current ? "text-ink" : "text-ink-muted"}`}>
            {i + 1}. {label}
          </span>
        </li>
      ))}
    </ol>
  );
}
