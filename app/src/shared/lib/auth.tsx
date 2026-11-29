import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { disablePush } from "./push";
import type { Session } from "@supabase/supabase-js";
import { get, set, del } from "idb-keyval";
import { loginEmail, supabase } from "./supabase";
import type { Profile } from "./types";

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (loginId: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);
const PROFILE_CACHE = "auth:profile";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      await del(PROFILE_CACHE).catch(() => {});
      return;
    }
    const { data, error } = await supabase.from("profiles").select("*").eq("id", s.user.id).maybeSingle();
    if (error) {
      // Offline: keep using the last known profile so technicians can still work
      const cached = (await get<Profile>(PROFILE_CACHE).catch(() => undefined)) ?? null;
      setProfile(cached && cached.id === s.user.id ? cached : null);
      return;
    }
    setProfile((data as Profile | null) ?? null);
    if (data) await set(PROFILE_CACHE, data).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session);
      if (active) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        // outside the auth callback, to avoid blocking Supabase's internal lock
        setTimeout(() => loadProfile(s), 0);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(
    async (loginId: string, password: string) => {
      const { data, error } = await supabase.auth.signInWithPassword({ email: loginEmail(loginId), password });
      if (error) throw error;
      await loadProfile(data.session);
    },
    [loadProfile],
  );

  const signOut = useCallback(async () => {
    // this person's job alerts stop on this phone once they sign out
    await Promise.race([disablePush().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(() => loadProfile(session), [loadProfile, session]);

  return (
    <AuthContext.Provider value={{ session, profile, loading, signIn, signOut, refreshProfile }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

/** The signed-in profile (only use under the signed-in part of the app) */
export function useMe(): Profile {
  const { profile } = useAuth();
  if (!profile) throw new Error("Not signed in");
  return profile;
}
