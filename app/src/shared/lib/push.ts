// Phone notifications (Web Push). The phone gives us a private push address; we save it
// for the signed-in person (save_push_subscription) and the server sends job alerts to it.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

const KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export type PushState =
  | "unsupported" // this browser can't do notifications
  | "needs-install" // iPhone: only works from the Home Screen app
  | "not-set-up" // app is missing its notification key
  | "blocked" // the person said "Block" earlier (change in phone settings)
  | "off"
  | "on";

const isIos = () =>
  !/android/i.test(navigator.userAgent) &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)); // iPad reports as Mac
const isInstalled = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

function supported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

const toKey = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

const device = () => {
  const ua = navigator.userAgent;
  return /android/i.test(ua) ? "Android" : isIos() ? "iPhone" : /windows/i.test(ua) ? "Windows" : /mac/i.test(ua) ? "Mac" : "Browser";
};

// The app's service worker (not there in local development, so don't wait forever)
async function registration(): Promise<ServiceWorkerRegistration> {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
  if (!reg) throw new Error("The app is still loading. Close and reopen it, then try again.");
  return reg;
}

async function save(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: sub.endpoint,
    p_p256dh: j.keys?.p256dh,
    p_auth: j.keys?.auth,
    p_device: device(),
  });
  if (error) throw error;
}

export async function pushState(): Promise<PushState> {
  if (isIos() && !isInstalled()) return "needs-install";
  if (!supported()) return "unsupported";
  if (!KEY) return "not-set-up";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  const sub = await (await registration()).pushManager.getSubscription();
  return sub ? "on" : "off";
}

/** Ask the phone for permission and register it for this person's alerts */
export async function enablePush() {
  if (!KEY) throw new Error("Notifications are not set up in the app yet.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted")
    throw new Error(perm === "denied" ? "Notifications are blocked. Allow them in the phone's settings for this app." : "Notifications were not allowed.");
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(KEY) }));
  await save(sub);
}

/** Stop alerts on this phone (also used on sign-out, so the next person doesn't get them) */
export async function disablePush() {
  if (!supported()) return;
  const sub = await (await registration()).pushManager.getSubscription();
  if (!sub) return;
  await supabase.rpc("remove_push_subscription", { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}

/** After signing in: if this phone already has alerts on, make sure they go to the person now signed in */
export async function resyncPush() {
  try {
    if (!supported() || !KEY || Notification.permission !== "granted") return;
    const sub = await (await registration()).pushManager.getSubscription();
    if (sub) await save(sub);
  } catch {
    /* offline or not allowed: try again next time */
  }
}

export function usePush() {
  const [state, setState] = useState<PushState | null>(null);
  const refresh = useCallback(() => {
    pushState()
      .then(setState)
      .catch(() => setState("unsupported"));
  }, []);
  useEffect(refresh, [refresh]);
  return { state, refresh };
}
