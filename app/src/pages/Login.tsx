import { useState, type FormEvent } from "react";
import { useAuth } from "../lib/auth";
import { errorText, isConfigured } from "../lib/supabase";
import { Button, ErrorBox } from "../components/ui";

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      const msg = errorText(err);
      setError(msg.includes("Invalid login") ? "Wrong email or password." : msg);
      setBusy(false);
    }
  }

  return (
    <div className="pt-safe mx-auto flex min-h-[100dvh] max-w-md flex-col px-6">
      <div className="mt-16 flex flex-col items-center text-center">
        <img src="/icons/icon.svg" alt="" className="h-16 w-16" />
        <h1 className="mt-4 text-2xl font-bold">Maruti Service</h1>
        <p className="mt-1 text-sm text-ink-muted">Complaints, PM visits and AMC for bank branches and ATMs</p>
      </div>

      <form onSubmit={submit} className="mt-10 space-y-4">
        {!isConfigured && (
          <ErrorBox message="App is not connected to the server yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to app/.env.local." />
        )}
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <ErrorBox message={error} />}
        <Button type="submit" full loading={busy} disabled={!isConfigured}>Login</Button>
        <p className="text-center text-sm text-ink-muted">Forgot password? Please contact the Maruti Service office.</p>
      </form>
    </div>
  );
}

/** Signed in, but the admin has not set up this account (no profile) */
export function NoAccess() {
  const { signOut, session } = useAuth();
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-center justify-center px-6 text-center">
      <h1 className="text-xl font-semibold">Account not set up</h1>
      <p className="mt-2 text-sm text-ink-muted">
        {session?.user.email} is not linked to a branch or role yet. Please contact the Maruti Service office.
      </p>
      <Button variant="secondary" className="mt-6" onClick={signOut}>Sign out</Button>
    </div>
  );
}
