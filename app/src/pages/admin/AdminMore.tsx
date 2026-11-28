import { useState, type FormEvent } from "react";
import { LogOut, Phone, UserPlus } from "lucide-react";
import { supabase, errorText } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useQuery } from "../../lib/useQuery";
import type { Profile, Role, Site } from "../../lib/types";
import { Page, TopBar } from "../../components/AppShell";
import { Button, Chips, ErrorBox, SectionTitle, Spinner } from "../../components/ui";

const ROLE_LABEL: Record<Role, string> = { admin: "Admin", technician: "Technician", client: "Bank user" };

/** Users list, add user, sign out */
export default function AdminMore() {
  const { signOut } = useAuth();
  const [tab, setTab] = useState<Role>("technician");
  const [adding, setAdding] = useState(false);

  const q = useQuery(async () => {
    const [users, sites] = await Promise.all([
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("sites").select("*, banks(code, name)").eq("is_active", true).order("name"),
    ]);
    const error = users.error ?? sites.error;
    return error ? { data: null, error } : { data: { users: (users.data ?? []) as Profile[], sites: (sites.data ?? []) as Site[] }, error: null };
  }, []);

  const users = (q.data?.users ?? []).filter((u) => u.role === tab);
  const siteName = (id: string | null) => {
    const s = q.data?.sites.find((x) => x.id === id);
    return s ? `${s.banks?.code ?? ""} · ${s.name}` : "";
  };

  return (
    <>
      <TopBar title="More" right={<Button variant="ghost" onClick={signOut}><LogOut className="h-4 w-4" /> Sign out</Button>} />
      <Page>
        {adding && q.data ? (
          <AddUserForm sites={q.data.sites} defaultRole={tab} onCancel={() => setAdding(false)} onDone={() => { setAdding(false); q.refetch(); }} />
        ) : (
          <Button full onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" /> Add user</Button>
        )}

        <SectionTitle>Users</SectionTitle>
        <Chips<Role> value={tab} onChange={setTab} options={[{ value: "technician", label: "Technicians" }, { value: "client", label: "Bank users" }, { value: "admin", label: "Admins" }]} />
        <div className="mt-3 space-y-2">
          {q.loading && <Spinner />}
          {q.error && <ErrorBox message={q.error} onRetry={q.refetch} />}
          {!q.loading && users.length === 0 && <p className="py-6 text-center text-sm text-ink-muted">No {ROLE_LABEL[tab].toLowerCase()}s yet.</p>}
          {users.map((u) => (
            <div key={u.id} className="card flex items-center gap-3 p-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-tint font-bold text-brand">{u.full_name[0]}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{u.full_name}{!u.is_active && <span className="ml-1 text-xs text-ink-muted">(inactive)</span>}</p>
                <p className="truncate text-xs text-ink-muted">{u.role === "client" ? siteName(u.site_id) : (u.area ?? u.email)}</p>
              </div>
              {u.phone && (
                <a href={`tel:${u.phone}`} className="rounded-full bg-brand-tint p-2 text-brand" aria-label={`Call ${u.full_name}`}>
                  <Phone className="h-4 w-4" />
                </a>
              )}
            </div>
          ))}
        </div>
        <p className="mt-8 text-center text-xs text-ink-muted">Branches, ATMs and AMC contracts are added from the Supabase dashboard for now.</p>
      </Page>
    </>
  );
}

function AddUserForm({ sites, defaultRole, onCancel, onDone }: { sites: Site[]; defaultRole: Role; onCancel: () => void; onDone: () => void }) {
  const [role, setRole] = useState<Role>(defaultRole);
  const [form, setForm] = useState({ full_name: "", email: "", phone: "", password: "", area: "", site_id: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.functions.invoke("admin-create-user", {
      body: { ...form, role, site_id: role === "client" ? form.site_id : null, area: role === "technician" ? form.area : null },
    });
    setBusy(false);
    if (error) {
      // the function returns { error } with a 4xx status
      let msg = errorText(error);
      try {
        const body = await (error as { context?: Response }).context?.json();
        if (body?.error) msg = body.error;
      } catch {
        /* keep generic message */
      }
      setError(msg);
    } else if (data) {
      onDone();
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <p className="font-semibold">New user</p>
      <Chips<Role> value={role} onChange={setRole} options={[{ value: "technician", label: "Technician" }, { value: "client", label: "Bank user" }, { value: "admin", label: "Admin" }]} />
      <div>
        <label className="label" htmlFor="nu-name">{role === "client" ? "Name (e.g. SBI Anjar Branch)" : "Full name"}</label>
        <input id="nu-name" required className="input" value={form.full_name} onChange={set("full_name")} />
      </div>
      {role === "client" && (
        <div>
          <label className="label" htmlFor="nu-site">Branch / ATM</label>
          <select id="nu-site" required className="input" value={form.site_id} onChange={set("site_id")}>
            <option value="">Select…</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.banks?.code} · {s.name}{s.code ? ` (${s.code})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {role === "technician" && (
        <div>
          <label className="label" htmlFor="nu-area">Area covered</label>
          <input id="nu-area" className="input" placeholder="e.g. Bhuj, Mandvi" value={form.area} onChange={set("area")} />
        </div>
      )}
      <div>
        <label className="label" htmlFor="nu-email">Email (used to log in)</label>
        <input id="nu-email" type="email" required className="input" value={form.email} onChange={set("email")} />
      </div>
      <div>
        <label className="label" htmlFor="nu-phone">Mobile</label>
        <input id="nu-phone" type="tel" className="input" value={form.phone} onChange={set("phone")} />
      </div>
      <div>
        <label className="label" htmlFor="nu-pass">Password (min 8 characters)</label>
        <input id="nu-pass" type="text" required minLength={8} className="input" value={form.password} onChange={set("password")} autoComplete="new-password" />
        <p className="mt-1 text-xs text-ink-muted">Share this with the user. They can log in on any phone.</p>
      </div>
      {error && <ErrorBox message={error} />}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={busy}>Create</Button>
      </div>
    </form>
  );
}
