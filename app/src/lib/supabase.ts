import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// New Supabase projects give a "publishable" key; older ones an "anon" key. Either works.
const anonKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

/** False until .env.local has the Supabase project details */
export const isConfigured = Boolean(url && anonKey);

export const supabase = createClient(
  url ?? "https://not-configured.supabase.co",
  anonKey ?? "not-configured",
  { auth: { persistSession: true, autoRefreshToken: true } },
);

/** Turn a Supabase / Postgres error into a short message for the user */
export function errorText(err: unknown): string {
  if (!err) return "Something went wrong";
  if (typeof err === "string") return err;
  const e = err as { message?: string };
  if (e.message?.includes("Failed to fetch")) return "No internet connection. Please try again.";
  return e.message ?? "Something went wrong";
}
