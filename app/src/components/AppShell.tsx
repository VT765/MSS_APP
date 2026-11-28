import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ChevronLeft, type LucideIcon } from "lucide-react";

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
      <div className="flex-1 pb-20">{children}</div>
      <nav className="no-print pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-ink-line bg-white">
        <div className="flex">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 pb-2 pt-2.5 text-[11px] font-medium ${
                  isActive ? "text-brand" : "text-ink-muted"
                }`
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

/** Top app bar with title and optional back button */
export function TopBar({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean; right?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="no-print pt-safe sticky top-0 z-10 border-b border-ink-line bg-white">
      <div className="flex min-h-[56px] items-center gap-2 px-4">
        {back && (
          <button onClick={() => navigate(-1)} className="-ml-2 rounded p-2 text-ink" aria-label="Back">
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

export function Page({ children }: { children: ReactNode }) {
  return <main className="px-4 py-4">{children}</main>;
}
