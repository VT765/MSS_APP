import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ChevronLeft, CloudOff, RefreshCw, type LucideIcon } from "lucide-react";
import { useOutbox } from "../offline/outbox";
import { useOnline } from "./useOnline";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

/** Phone layout: content + bottom navigation for the signed-in role */
export function AppShell({ nav, children }: { nav: NavItem[]; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col bg-white">
      <SyncBar />
      <div className="flex-1 pb-20">{children}</div>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-ink-line bg-white">
        <div className="flex">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 pb-2 pt-2.5 text-[11px] font-medium ${isActive ? "text-brand" : "text-ink-muted"}`
              }
            >
              <Icon className="h-[22px] w-[22px]" strokeWidth={1.8} />
              {label}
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
        failed ? "bg-red-600 text-white" : online ? "bg-brand text-white" : "bg-ink text-white"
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
    <header className="sticky top-0 z-10 border-b border-ink-line bg-white">
      <div className="flex min-h-[56px] items-center gap-2 px-4">
        {back && (
          <button
            onClick={() => (typeof back === "string" ? navigate(back) : window.history.length > 1 ? navigate(-1) : navigate("/"))}
            className="-ml-2 rounded p-2 text-ink"
            aria-label="Back"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold text-ink">{title}</h1>
          {subtitle && <p className="truncate text-xs text-ink-muted">{subtitle}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <main className={`px-4 py-4 ${className}`}>{children}</main>;
}

/** Floating action button (e.g. New complaint) */
export function Fab({ onClick, icon: Icon, label }: { onClick: () => void; icon: LucideIcon; label: string }) {
  return (
    <button
      onClick={onClick}
      className="fixed bottom-24 right-[max(1rem,calc(50%-14rem+1rem))] z-20 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-3.5 font-semibold text-white shadow-lg active:bg-brand-dark"
    >
      <Icon className="h-5 w-5" /> {label}
    </button>
  );
}
