import { useNavigate } from "react-router-dom";
import { Activity, Building2, ChevronRight, FileStack, Landmark, ListChecks, LogOut, Settings, User, Users, type LucideIcon } from "lucide-react";
import { useAuth, useMe } from "../../shared/lib/auth";
import { roleLabel } from "../../shared/lib/format";
import { Page, TopBar } from "../../shared/ui/AppShell";

export default function MorePage() {
  const me = useMe();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const admin = me.role === "admin";
  const items: { to: string; label: string; sub: string; icon: LucideIcon; adminOnly?: boolean }[] = [
    { to: "/o/more/branches", label: "Branches & ATMs", sub: "Sites, BM details, GPS, equipment", icon: Building2 },
    { to: "/o/more/banks", label: "Banks & regional offices", sub: "SBI, BOB and their regional offices", icon: Landmark },
    { to: "/o/more/quarterly", label: "Quarterly report packs", sub: "All signed reports for a regional office", icon: FileStack },
    { to: "/o/more/users", label: "Users & roles", sub: "Technicians, office staff, passwords", icon: Users, adminOnly: true },
    { to: "/o/more/options", label: "Report dropdowns", sub: "Faults, work done, parts, reasons", icon: ListChecks, adminOnly: true },
    { to: "/o/more/company", label: "Company details", sub: "Logo, address, GSTIN on reports", icon: Settings, adminOnly: true },
    { to: "/o/more/activity", label: "Activity log", sub: "Who changed what", icon: Activity, adminOnly: true },
    { to: "/o/more/profile", label: "My profile", sub: "Light / dark mode, sync status, sign out", icon: User },
  ];
  return (
    <>
      <TopBar title="More" subtitle={`${me.full_name} · ${roleLabel(me.role)}`} />
      <Page>
        <div className="card divide-y divide-ink-line">
          {items
            .filter((i) => admin || !i.adminOnly)
            .map(({ to, label, sub, icon: Icon }) => (
              <button key={to} onClick={() => navigate(to)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-brand-tint">
                <Icon className="h-5 w-5 text-accent" strokeWidth={1.8} />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-medium">{label}</div>
                  <div className="truncate text-xs text-ink-muted">{sub}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-ink-muted" />
              </button>
            ))}
        </div>
        <button onClick={signOut} className="mt-6 flex w-full items-center justify-center gap-2 py-3 text-sm font-semibold text-danger">
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </Page>
    </>
  );
}
