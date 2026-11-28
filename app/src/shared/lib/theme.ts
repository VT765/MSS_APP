// Light / dark / match-phone appearance. Saved on this phone only (each person
// picks what suits their eyes); applied before the app draws to avoid a flash.
import { useSyncExternalStore } from "react";

export type ThemePref = "light" | "dark" | "system";
const KEY = "maruti:theme";
const listeners = new Set<() => void>();
const media = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

const resolve = (p: ThemePref) => (p === "system" ? (media?.matches ? "dark" : "light") : p);

export function applyTheme() {
  const dark = resolve(getThemePref()) === "dark";
  document.documentElement.classList.toggle("dark", dark);
  // colour of the phone's status bar / browser bar
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0B1220" : "#1E3A8A");
  listeners.forEach((l) => l());
}

export function setThemePref(p: ThemePref) {
  try {
    if (p === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, p);
  } catch {
    /* private mode: still applies for this session */
  }
  applyTheme();
}

let started = false;
/** Apply now and follow the phone's setting when "Match phone" is chosen */
export function startTheme() {
  if (started) return;
  started = true;
  applyTheme();
  media?.addEventListener("change", () => getThemePref() === "system" && applyTheme());
}

export function useThemePref() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getThemePref,
  );
}
