import { useState } from "react";
import { Eye, EyeOff, KeyRound, LogOut, Moon, RefreshCw, Smartphone, Sun, Trash2, UserRound } from "lucide-react";
import { setThemePref, useThemePref, type ThemePref } from "../../shared/lib/theme";
import { useAuth, useMe } from "../../shared/lib/auth";
import { fmtDateTime, roleLabel } from "../../shared/lib/format";
import { discard, flush, retry, useOutbox } from "../../shared/offline/outbox";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { useOnline } from "../../shared/ui/useOnline";
import { Button, ErrorBox, Field, InfoRow, Input, ListRow, Notice, SectionTitle, Sheet } from "../../shared/ui/ui";
import { adminUsers, errorText, loginEmail, supabase } from "../../shared/lib/supabase";
import { toast } from "../../shared/ui/toast";

export default function ProfilePage() {
  const me = useMe();
  const { signOut } = useAuth();
  const online = useOnline();
  const { items, syncing } = useOutbox();
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState<string | null>(null);
  const [security, setSecurity] = useState<"id" | "password" | null>(null);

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

        {me.role === "admin" && (
          <>
            <SectionTitle>Login &amp; security</SectionTitle>
            <div className="card divide-y divide-ink-line">
              <ListRow
                title={
                  <span className="inline-flex items-center gap-2">
                    <UserRound className="h-4 w-4 text-accent" aria-hidden /> Change login ID
                  </span>
                }
                sub={`Now: ${me.username}`}
                onClick={() => setSecurity("id")}
              />
              <ListRow
                title={
                  <span className="inline-flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-accent" aria-hidden /> Change password
                  </span>
                }
                sub="Use at least 8 characters"
                onClick={() => setSecurity("password")}
              />
            </div>
            <ChangeLoginIdSheet open={security === "id"} onClose={() => setSecurity(null)} />
            <ChangePasswordSheet open={security === "password"} onClose={() => setSecurity(null)} />
          </>
        )}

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

/** Check the current password before any change to the login itself */
async function confirmCurrentPassword(username: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(username), password });
  if (error) throw new Error(error.message.includes("Invalid login") ? "Current password is wrong." : errorText(error));
}

function PasswordInput({ value, onChange, autoComplete, placeholder }: { value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input type={show ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pr-12" />
      <button
        type="button"
        onClick={() => setShow(!show)}
        className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-ink-muted"
        aria-label={show ? "Hide password" : "Show password"}
      >
        {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
      </button>
    </div>
  );
}

function ChangeLoginIdSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe();
  const { refreshProfile } = useAuth();
  const [id, setId] = useState("");
  const [current, setCurrent] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const valid = /^[a-z0-9][a-z0-9._-]{2,29}$/.test(id);
  const close = () => {
    setId("");
    setCurrent("");
    setErr(null);
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title="Change login ID"
      footer={
        <Button
          full
          loading={busy}
          disabled={!valid || !current || id === me.username}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              await confirmCurrentPassword(me.username, current);
              await adminUsers({ action: "change_login_id", user_id: me.id, username: id });
              await supabase.auth.refreshSession();
              await refreshProfile();
              toast(`Login ID changed. Next time, log in with “${id}”.`);
              close();
            } catch (e) {
              setErr(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Change login ID
        </Button>
      }
    >
      <p className="text-sm text-ink-muted">
        Current login ID: <b className="text-ink">{me.username}</b>. Your password stays the same.
      </p>
      <Field label="New login ID" required hint="3–30 small letters or numbers (a-z, 0-9, . _ -), no spaces">
        <Input autoCapitalize="none" autoCorrect="off" spellCheck={false} value={id} onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""))} placeholder="e.g. owner" />
      </Field>
      <Field label="Current password" required hint="To confirm it's you">
        <PasswordInput value={current} onChange={setCurrent} autoComplete="current-password" />
      </Field>
      {err && <ErrorBox message={err} />}
    </Sheet>
  );
}

function ChangePasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tooShort = next.length > 0 && next.length < 8;
  const mismatch = again.length > 0 && again !== next;
  const close = () => {
    setCurrent("");
    setNext("");
    setAgain("");
    setErr(null);
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title="Change password"
      footer={
        <Button
          full
          loading={busy}
          disabled={!current || next.length < 8 || next !== again}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              if (next === current) throw new Error("The new password must be different from the current one.");
              await confirmCurrentPassword(me.username, current);
              const { error } = await supabase.auth.updateUser({ password: next });
              if (error) throw error;
              toast("Password changed");
              close();
            } catch (e) {
              setErr(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Change password
        </Button>
      }
    >
      <Field label="Current password" required>
        <PasswordInput value={current} onChange={setCurrent} autoComplete="current-password" />
      </Field>
      <Field label="New password" required hint={tooShort ? undefined : "At least 8 characters"}>
        <PasswordInput value={next} onChange={setNext} autoComplete="new-password" />
      </Field>
      {tooShort && <p className="-mt-2 text-xs font-medium text-danger">Use at least 8 characters.</p>}
      <Field label="New password again" required>
        <PasswordInput value={again} onChange={setAgain} autoComplete="new-password" />
      </Field>
      {mismatch && <p className="-mt-2 text-xs font-medium text-danger">The two new passwords don't match.</p>}
      {err && <ErrorBox message={err} />}
    </Sheet>
  );
}
