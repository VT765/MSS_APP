// Offline outbox: every technician action is saved on the phone first and sent
// to the server when there is signal. Each action carries its own ID, so
// sending it twice never creates duplicates (the server ignores repeats).
import { useSyncExternalStore } from "react";
import { createStore, del, get, set } from "idb-keyval";
import { errorText, isNetworkError, supabase } from "../lib/supabase";

const store = createStore("maruti-outbox", "items");
const LIST_KEY = "list";

export type OutboxStep =
  | { kind: "rpc"; fn: string; args: Record<string, unknown>; saveAs?: string }
  | { kind: "upload"; bucket: string; path: string; blobKey: string; contentType: string };

export interface OutboxItem {
  id: string;
  jobId: string;
  label: string; // shown to the technician, e.g. "Reached – MSS-SBI-26-00012"
  status?: string; // job status this action leads to (shown while offline)
  createdAt: string;
  steps: OutboxStep[];
  step: number; // next step to run
  ctx: Record<string, unknown>; // results of earlier steps, used as {{name}} in later args
  tries: number;
  error?: string;
  failed?: boolean; // the server refused it (not a network problem)
}

let items: OutboxItem[] = [];
let loaded = false;
let running = false;
let syncing = false;
const listeners = new Set<() => void>();
const syncedListeners = new Set<(item: OutboxItem) => void>();

function emit() {
  snapshot = { items, syncing };
  listeners.forEach((l) => l());
}
let snapshot = { items, syncing };

async function load() {
  if (loaded) return;
  items = (await get<OutboxItem[]>(LIST_KEY, store).catch(() => undefined)) ?? [];
  loaded = true;
  emit();
}

async function save() {
  await set(LIST_KEY, items, store);
  emit();
}

export async function saveBlob(key: string, blob: Blob) {
  await set(`blob:${key}`, blob, store);
}
export async function getBlob(key: string) {
  return get<Blob>(`blob:${key}`, store);
}
export async function deleteBlob(key: string) {
  await del(`blob:${key}`, store);
}

/** Queue an action and try to send it right away */
export async function enqueue(item: Omit<OutboxItem, "createdAt" | "step" | "ctx" | "tries">) {
  await load();
  items = [...items, { ...item, createdAt: new Date().toISOString(), step: 0, ctx: {}, tries: 0 }];
  await save();
  void flush();
}

export async function discard(id: string) {
  await load();
  const it = items.find((i) => i.id === id);
  if (it) for (const s of it.steps) if (s.kind === "upload") await deleteBlob(s.blobKey).catch(() => {});
  items = items.filter((i) => i.id !== id);
  await save();
}

export async function retry(id: string) {
  items = items.map((i) => (i.id === id ? { ...i, failed: false, error: undefined } : i));
  await save();
  void flush();
}

export function onSynced(fn: (item: OutboxItem) => void) {
  syncedListeners.add(fn);
  return () => syncedListeners.delete(fn);
}

const fill = (args: Record<string, unknown>, ctx: Record<string, unknown>) =>
  JSON.parse(JSON.stringify(args), (_k, v) =>
    typeof v === "string" && /^\{\{\w+\}\}$/.test(v) ? ctx[v.slice(2, -2)] : v,
  ) as Record<string, unknown>;

async function runStep(step: OutboxStep, ctx: Record<string, unknown>) {
  if (step.kind === "upload") {
    const blob = await getBlob(step.blobKey);
    if (!blob) return; // already uploaded and cleaned up earlier
    const { error } = await supabase.storage.from(step.bucket).upload(step.path, blob, { contentType: step.contentType, upsert: false });
    // "already exists" means an earlier try got through
    if (error && !/exists|duplicate|409/i.test(`${error.message} ${(error as { statusCode?: string }).statusCode ?? ""}`)) throw error;
    return;
  }
  const { data, error } = await supabase.rpc(step.fn, fill(step.args, ctx));
  if (error) throw error;
  if (step.saveAs) ctx[step.saveAs] = (data as { id?: string })?.id ?? data;
}

/** Send everything waiting, in order. Stops on lost connection; skips items the server refused. */
export async function flush() {
  await load();
  if (running || !navigator.onLine) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  running = true;
  syncing = true;
  emit();
  try {
    const blockedJobs = new Set<string>();
    for (const item of [...items]) {
      if (item.failed) {
        blockedJobs.add(item.jobId); // keep later actions of the same job in order
        continue;
      }
      if (blockedJobs.has(item.jobId)) continue;
      const ctx = { ...item.ctx };
      let step = item.step;
      try {
        while (step < item.steps.length) {
          await runStep(item.steps[step], ctx);
          step++;
          items = items.map((i) => (i.id === item.id ? { ...i, step, ctx: { ...ctx } } : i));
          await save();
        }
        for (const s of item.steps) if (s.kind === "upload") await deleteBlob(s.blobKey).catch(() => {});
        items = items.filter((i) => i.id !== item.id);
        await save();
        syncedListeners.forEach((l) => l(item));
      } catch (err) {
        const network = isNetworkError(err);
        items = items.map((i) =>
          i.id === item.id ? { ...i, tries: i.tries + 1, error: errorText(err), failed: !network } : i,
        );
        await save();
        if (network) break;
        blockedJobs.add(item.jobId);
      }
    }
  } finally {
    running = false;
    syncing = false;
    emit();
  }
}

let started = false;
/** Start background sending: on app open, when signal returns, and every 30 s */
export function startOutbox() {
  if (started) return;
  started = true;
  void load().then(flush);
  window.addEventListener("online", () => void flush());
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void flush());
  setInterval(() => void flush(), 30000);
}

function subscribe(l: () => void) {
  listeners.add(l);
  void load();
  return () => listeners.delete(l);
}

export function useOutbox() {
  return useSyncExternalStore(subscribe, () => snapshot);
}

/** Pending actions for one job (to show "waiting to sync" and the right status offline) */
export function usePendingFor(jobId: string | undefined) {
  const { items } = useOutbox();
  return jobId ? items.filter((i) => i.jobId === jobId) : [];
}
