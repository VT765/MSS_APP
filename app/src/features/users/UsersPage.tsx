import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, UserCog } from "lucide-react";
import { useAuth, useMe } from "../../shared/lib/auth";
import { qk, usePeople } from "../../shared/lib/data";
import { ROLES, roleLabel } from "../../shared/lib/format";
import { adminUsers, errorText } from "../../shared/lib/supabase";
import type { Profile, Role } from "../../shared/lib/types";
import { Fab, Page, TopBar } from "../../shared/ui/AppShell";
import { Button, ErrorBox, Field, Input, ListRow, Notice, Pill, SectionTitle, Sheet, ListSkeleton } from "../../shared/ui/ui";

const genPassword = () => {
  const words = "blue,tiger,river,stone,cloud,mango,rocket,silver,green,lotus,delta,amber".split(",");
  const w = () => words[Math.floor(Math.random() * words.length)];
  return `${w()}-${w()}-${Math.floor(100 + Math.random() * 900)}`;
};

export default function UsersPage() {
  const me = useMe();
  const qc = useQueryClient();
  const { refreshProfile } = useAuth();
  const { data: people, isLoading } = usePeople();
  const [edit, setEdit] = useState<Profile | null>(null);
  const [adding, setAdding] = useState(false);
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: qk.people });
    await refreshProfile();
  };
  const groups: { role: Role; title: string }[] = [
    { role: "technician", title: "Technicians" },
    { role: "office", title: "Office staff" },
    { role: "admin", title: "Admins" },
  ];

  return (
    <>
      <TopBar back="/o/more" title="Users & roles" />
      <Page>
        {isLoading && <ListSkeleton />}
        {groups.map((g) => {
          const list = (people ?? []).filter((p) => p.role === g.role);
          return (
            <div key={g.role}>
              <SectionTitle>
                {g.title} <span className="font-normal text-ink-muted">({list.filter((p) => p.is_active).length})</span>
              </SectionTitle>
              <div className="card divide-y divide-ink-line">
                {list.length === 0 && <p className="p-3 text-sm text-ink-muted">None</p>}
                {list.map((p) => (
                  <ListRow
                    key={p.id}
                    muted={!p.is_active}
                    title={`${p.full_name}${p.id === me.id ? " (you)" : ""}`}
                    sub={[`ID: ${p.username}`, p.phone, p.area].filter(Boolean).join(" · ")}
                    right={!p.is_active ? <Pill>Off</Pill> : undefined}
                    onClick={() => setEdit(p)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </Page>
      <Fab icon={Plus} label="Add user" onClick={() => setAdding(true)} />
      <AddUserSheet open={adding} onClose={() => setAdding(false)} onDone={refresh} />
      {edit && <EditUserSheet user={edit} self={edit.id === me.id} onClose={() => setEdit(null)} onDone={refresh} />}
    </>
  );
}

function RolePicker({ value, onChange }: { value: Role; onChange: (r: Role) => void }) {
  return (
    <div className="space-y-2">
      {ROLES.map((r) => (
        <button
          key={r.value}
          onClick={() => onChange(r.value)}
          className={`flex w-full items-start gap-3 rounded border p-3 text-left ${value === r.value ? "border-brand bg-brand-tint" : "border-ink-line"}`}
        >
          <span className={`mt-1 h-4 w-4 shrink-0 rounded-full border-2 ${value === r.value ? "border-brand bg-brand" : "border-line-strong"}`} />
          <span>
            <span className="block text-sm font-semibold">{r.label}</span>
            <span className="block text-xs text-ink-muted">{r.help}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function AddUserSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const [f, setF] = useState({ full_name: "", username: "", phone: "", area: "", role: "technician" as Role, password: genPassword() });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);

  const close = () => {
    setCreated(null);
    setF({ full_name: "", username: "", phone: "", area: "", role: "technician", password: genPassword() });
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={created ? "User added" : "Add user"}
      footer={
        created ? (
          <Button full onClick={close}>Done</Button>
        ) : (
          <Button
            full
            loading={busy}
            onClick={async () => {
              setBusy(true);
              setErr(null);
              try {
                await adminUsers({ action: "create", ...f, username: f.username.trim().toLowerCase() });
                await onDone();
                setCreated({ username: f.username.trim().toLowerCase(), password: f.password });
              } catch (e) {
                setErr(errorText(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Create login
          </Button>
        )
      }
    >
      {created ? (
        <>
          <Notice>Give these to {f.full_name} in person. They can log in on any phone with the app link.</Notice>
          <div className="card p-4 text-center">
            <div className="text-xs text-ink-muted">Login ID</div>
            <div className="text-xl font-bold">{created.username}</div>
            <div className="mt-3 text-xs text-ink-muted">Password</div>
            <div className="font-mono text-xl font-bold">{created.password}</div>
          </div>
          <p className="text-xs text-ink-muted">The password is not shown again. You can reset it any time.</p>
        </>
      ) : (
        <>
          <Field label="Full name" required>
            <Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value, username: f.username || "" })} />
          </Field>
          <Field label="Login ID" required hint="Small letters/numbers, no spaces – e.g. ramesh or tech01">
            <Input
              autoCapitalize="none"
              value={f.username}
              onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, "") })}
              placeholder={f.full_name.split(" ")[0]?.toLowerCase() || "ramesh"}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone">
              <Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            </Field>
            <Field label="Area">
              <Input value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="e.g. Anjar" />
            </Field>
          </div>
          <Field label="Role">
            <RolePicker value={f.role} onChange={(role) => setF({ ...f, role })} />
          </Field>
          <Field label="Password" hint="At least 8 characters">
            <div className="flex gap-2">
              <Input value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className="font-mono" />
              <Button small variant="secondary" onClick={() => setF({ ...f, password: genPassword() })}>New</Button>
            </div>
          </Field>
          {err && <ErrorBox message={err} />}
        </>
      )}
    </Sheet>
  );
}

function EditUserSheet({ user, self, onClose, onDone }: { user: Profile; self: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const [f, setF] = useState({ full_name: user.full_name, phone: user.phone ?? "", area: user.area ?? "", role: user.role });
  const [pw, setPw] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const run = async (what: string, body: Record<string, unknown>, after?: () => void) => {
    setBusy(what);
    setErr(null);
    setMsg(null);
    try {
      await adminUsers({ user_id: user.id, ...body });
      await onDone();
      after?.();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={user.full_name}
      footer={
        <Button full loading={busy === "save"} onClick={() => run("save", { action: "update", ...f }, () => setMsg("Saved."))}>
          Save changes
        </Button>
      }
    >
      <p className="-mt-1 text-sm text-ink-muted">
        Login ID: <b>{user.username}</b> · {roleLabel(user.role)}
      </p>
      <Field label="Full name">
        <Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Phone">
          <Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Field>
        <Field label="Area">
          <Input value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} />
        </Field>
      </div>
      <Field label="Role">
        <RolePicker value={f.role} onChange={(role) => setF({ ...f, role })} />
      </Field>
      {f.role !== user.role && user.role === "technician" && <Notice tone="warn">Jobs already assigned to {user.full_name} stay with them until you reassign.</Notice>}

      <SectionTitle>
        <span className="inline-flex items-center gap-1.5"><KeyRound className="h-4 w-4" /> Password</span>
      </SectionTitle>
      {pw == null ? (
        <Button small variant="secondary" onClick={() => setPw(genPassword())}>Reset password</Button>
      ) : (
        <div className="flex gap-2">
          <Input value={pw} onChange={(e) => setPw(e.target.value)} className="font-mono" />
          <Button small loading={busy === "pw"} onClick={() => run("pw", { action: "reset_password", password: pw }, () => setMsg(`New password set: ${pw}. Tell ${user.full_name} in person.`))}>
            Set
          </Button>
        </div>
      )}

      <SectionTitle>
        <span className="inline-flex items-center gap-1.5"><UserCog className="h-4 w-4" /> Access</span>
      </SectionTitle>
      {self ? (
        <p className="text-sm text-ink-muted">You can't switch off your own login.</p>
      ) : user.is_active ? (
        <Button small variant="danger" loading={busy === "off"} onClick={() => run("off", { action: "set_active", active: false }, onClose)}>
          Switch off login (left the company)
        </Button>
      ) : (
        <Button small variant="secondary" loading={busy === "on"} onClick={() => run("on", { action: "set_active", active: true }, onClose)}>
          Switch login back on
        </Button>
      )}
      <p className="text-xs text-ink-muted">Their past jobs and reports always stay on record.</p>
      {err && <ErrorBox message={err} />}
      {msg && <Notice>{msg}</Notice>}
    </Sheet>
  );
}
