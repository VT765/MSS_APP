import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// New Supabase projects give a "publishable" key; older ones an "anon" key. Either works.
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

/** False until .env.local has the Supabase project details */
export const isConfigured = Boolean(url && key);

export const supabase = createClient(url ?? "https://not-configured.supabase.co", key ?? "not-configured", {
  auth: { persistSession: true, autoRefreshToken: true },
});

/** Login IDs are stored as <id>@maruti.local (Supabase Auth needs an email shape; nothing is ever emailed) */
export const LOGIN_DOMAIN = "maruti.local";
export const loginEmail = (id: string) => (id.includes("@") ? id.trim() : `${id.trim().toLowerCase()}@${LOGIN_DOMAIN}`);

/** Turn a Supabase / Postgres error into a short message for people */
export function errorText(err: unknown): string {
  if (!err) return "Something went wrong";
  if (typeof err === "string") return err;
  const e = err as { message?: string };
  const m = e.message ?? "";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "No internet connection. Please try again.";
  if (m.includes("Invalid login")) return "Wrong login ID or password.";
  if (m.includes("duplicate key")) return "This already exists.";
  if (m.includes("violates foreign key")) return "This is still used by other records, so it can't be deleted. Mark it inactive instead.";
  if (m.includes("row-level security")) return "You don't have permission to do this.";
  return m || "Something went wrong";
}

/** True when the error is a lost connection (safe to retry later) */
export function isNetworkError(err: unknown): boolean {
  const m = (err as { message?: string })?.message ?? String(err ?? "");
  return /Failed to fetch|NetworkError|Load failed|network|timeout|ECONN|offline/i.test(m) || !navigator.onLine;
}

/** Throw on Supabase error, return data */
export async function must<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

/** Call the admin-users Edge Function */
export async function adminUsers(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("admin-users", { body });
  if (error) {
    // Edge function errors carry the JSON body in error.context
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      const j = await ctx.json().catch(() => null);
      if (j?.error) throw new Error(j.error);
    }
    throw error;
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function signedUrl(bucket: string, path: string, seconds = 3600) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, seconds);
  if (error) throw error;
  return data.signedUrl;
}

export async function downloadBlob(bucket: string, path: string) {
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (error) throw error;
  return data;
}
