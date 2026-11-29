import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, FileStack, Landmark, ListChecks, LogOut, ShieldCheck, Users } from "lucide-react";
import { useAuth, useMe } from "../../shared/lib/auth";
import { roleLabel } from "../../shared/lib/format";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { Avatar, Group, MenuRow } from "../../shared/ui/settings";
import { Button, Pill, Sheet } from "../../shared/ui/ui";

export default function MorePage() {
  const me = useMe();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const admin = me.role === "admin";
  const [confirmOut, setConfirmOut] = useState(false);

  return (
    <>
      <TopBar title="More" />
      <Page>
        {/* who is signed in → profile */}
        <Group>
          <MenuRow
            lead={<Avatar name={me.full_name} />}
            title={me.full_name}
            sub="Profile, appearance, sync"
            right={<Pill tone="blue">{roleLabel(me.role)}</Pill>}
            onClick={() => navigate("/o/more/profile")}
          />
        </Group>

        <Group title="Bank work">
          <MenuRow icon={Landmark} title="Banks & Branches" sub="Banks, regional offices, branches, ATMs" onClick={() => navigate("/o/more/branches")} />
          <MenuRow
            icon={FileStack}
            tone="green"
            title="Quarterly report packs"
            sub="Signed reports for a regional office"
            onClick={() => navigate("/o/more/quarterly")}
          />
        </Group>

        {admin && (
          <Group title="Admin" note="Only admins see these.">
            <MenuRow icon={Users} tone="amber" title="Users & roles" sub="Technicians, office staff, passwords" onClick={() => navigate("/o/more/users")} />
            <MenuRow icon={ListChecks} title="Report dropdowns" sub="Faults, work done, parts, reasons" onClick={() => navigate("/o/more/options")} />
            <MenuRow icon={Building2} tone="slate" title="Company details" sub="Logo, address, GSTIN on reports" onClick={() => navigate("/o/more/company")} />
          </Group>
        )}

        <Group>
          <MenuRow icon={ShieldCheck} tone="slate" title="Privacy & data" sub="What the app keeps and who sees it" onClick={() => navigate("/o/more/privacy")} />
          <MenuRow icon={LogOut} danger title="Sign out" onClick={() => setConfirmOut(true)} chevron={false} />
        </Group>
        <p className="mt-4 text-center text-xs text-ink-muted">Maruti Sales &amp; Service · App version 1.0</p>
      </Page>
      <Sheet
        open={confirmOut}
        onClose={() => setConfirmOut(false)}
        title="Sign out?"
        footer={
          <Button full variant="danger" onClick={signOut}>
            Sign out
          </Button>
        }
      >
        <p className="text-sm text-ink-muted">You'll need your login ID and password to come back.</p>
      </Sheet>
    </>
  );
}
