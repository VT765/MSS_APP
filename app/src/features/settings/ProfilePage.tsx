import { useState } from "react";
import { LogOut, Moon, RefreshCw, Smartphone, Sun, Trash2 } from "lucide-react";
import { setThemePref, useThemePref, type ThemePref } from "../../shared/lib/theme";
import { useAuth, useMe } from "../../shared/lib/auth";
import { fmtDateTime, roleLabel } from "../../shared/lib/format";
import { discard, flush, retry, useOutbox } from "../../shared/offline/outbox";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { useOnline } from "../../shared/ui/useOnline";
import { Button, InfoRow, Notice, SectionTitle, Sheet } from "../../shared/ui/ui";

export default function ProfilePage() {
  const me = useMe();
  const { signOut } = useAuth();
  const online = useOnline();
  const { items, syncing } = useOutbox();
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState<string | null>(null);

  return (
    <>
      <TopBar back={me.role !== "technician" ? "/o/more" : undefined} title="My profile" />
      <Page>
        <div className="card divide-y divide-ink-line px-4">
          <InfoRow label="Name">{me.full_name}</InfoRow>
          <InfoRow label="Login ID">{me.username}</InfoRow>
          <InfoRow label="Role">{roleLabel(me.role)}</InfoRow>
          {me.phone && <InfoRow label="Phone">{me.phone}</InfoRow>}
          {me.area && <InfoRow label="Area">{me.area}</InfoRow>}
        </div>

        <SectionTitle>Appearance</SectionTitle>
        <ThemePicker />

        <SectionTitle
          action={
            items.length > 0 && (
              <Button small variant="ghost" loading={syncing} disabled={!online} onClick={() => flush()}>
                <RefreshCw className="h-4 w-4" /> Send now
              </Button>
            )
          }
        >
          Waiting to sync
        </SectionTitle>
        {items.length === 0 ? (
          <p className="text-sm text-ink-muted">Everything is sent to the office. {online ? "" : "(You are offline.)"}</p>
        ) : (
          <div className="card divide-y divide-ink-line">
            {items.map((i) => (
              <div key={i.id} className="p-3">
                <div className="text-sm font-medium">{i.label}</div>
                <div className="text-xs text-ink-muted">Saved {fmtDateTime(i.createdAt)}</div>
                {i.error && <div className={`mt-1 text-xs ${i.failed ? "text-danger" : "text-ink-muted"}`}>{i.failed ? `Refused by server: ${i.error}` : `Last try: ${i.error}`}</div>}
                {i.failed && (
                  <div className="mt-2 flex gap-2">
                    <Button small variant="secondary" onClick={() => retry(i.id)}>
                      Try again
                    </Button>
                    <Button small variant="danger" onClick={() => setConfirmDiscard(i.id)}>
                      <Trash2 className="h-4 w-4" /> Discard
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <Button full variant="danger" className="mt-8" onClick={() => setConfirmOut(true)}>
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
        <p className="mt-2 text-center text-xs text-ink-muted">App version 1.0</p>
      </Page>

      <Sheet open={confirmOut} onClose={() => setConfirmOut(false)} title="Sign out?" footer={<Button full variant="danger" onClick={signOut}>Sign out</Button>}>
        {items.length > 0 ? (
          <Notice tone="warn">
            {items.length} action{items.length > 1 ? "s are" : " is"} still waiting to send. They stay on this phone and send after you log in again on it.
          </Notice>
        ) : (
          <p className="text-sm text-ink-muted">You'll need your login ID and password to come back.</p>
        )}
      </Sheet>
      <Sheet
        open={!!confirmDiscard}
        onClose={() => setConfirmDiscard(null)}
        title="Discard this action?"
        footer={
          <Button full variant="danger" onClick={async () => { await discard(confirmDiscard!); setConfirmDiscard(null); }}>
            Discard permanently
          </Button>
        }
      >
        <p className="text-sm text-ink-muted">It will be deleted from this phone and never reach the office. Ask the office first if unsure.</p>
      </Sheet>
    </>
  );
}

function ThemePicker() {
  const pref = useThemePref();
  const options: { value: ThemePref; label: string; icon: typeof Sun }[] = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "Match phone", icon: Smartphone },
  ];
  return (
    <div className="card grid grid-cols-3 gap-1 p-1" role="radiogroup" aria-label="Appearance">
      {options.map(({ value, label, icon: Icon }) => {
        const on = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setThemePref(value)}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-md text-xs font-semibold transition-colors duration-fast ${
              on ? "bg-brand text-white" : "text-ink-muted hover:bg-muted active:bg-muted-strong"
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden />
            {label}
          </button>
        );
      })}
    </div>
  );
}
