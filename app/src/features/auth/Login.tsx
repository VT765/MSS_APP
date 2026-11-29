import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../../shared/lib/auth";
import { errorText, isConfigured } from "../../shared/lib/supabase";
import { Button, ErrorBox } from "../../shared/ui/ui";
import { LogoMark } from "../../shared/ui/LogoMark";

export default function Login() {
  const { signIn } = useAuth();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(loginId, password);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <div className="pt-safe mx-auto flex min-h-[100dvh] max-w-md flex-col px-6">
      <div className="mt-16 flex flex-col items-center text-center">
        <LogoMark className="login-logo h-20 w-auto text-accent" />
        <h1 className="mt-4 text-2xl font-bold">Maruti Sales &amp; Service</h1>
        <p className="mt-1 text-sm text-ink-muted">One login for office, admin and technicians</p>
      </div>

      <form onSubmit={submit} className="mt-10 space-y-4">
        {!isConfigured && (
          <ErrorBox message="App is not connected to the server yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to app/.env.local." />
        )}
        <div>
          <label className="label" htmlFor="loginId">Login ID</label>
          <input
            id="loginId"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            className="input"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            placeholder="Your login ID"
          />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <div className="relative">
            <input
              id="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              className="input pr-11"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-2 text-ink-muted"
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {error && <ErrorBox message={error} />}
        <Button type="submit" full loading={busy} disabled={!isConfigured}>
          Login
        </Button>
        <p className="text-center text-sm text-ink-muted">Forgot password? Ask the office to reset it.</p>
        <p className="text-center text-xs text-ink-muted">
          No cookies or tracking.{" "}
          <a href="/privacy" className="font-semibold text-accent underline">
            Privacy &amp; data
          </a>
        </p>
      </form>
    </div>
  );
}

/** Signed in, but there is no active profile for this login */
export function NoAccess() {
  const { signOut, session } = useAuth();
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-center justify-center px-6 text-center">
      <h1 className="text-xl font-semibold">Account not active</h1>
      <p className="mt-2 text-sm text-ink-muted">
        {session?.user.email?.split("@")[0]} is not set up or has been switched off. Please contact the office.
      </p>
      <Button variant="secondary" className="mt-6" onClick={signOut}>
        Sign out
      </Button>
    </div>
  );
}
