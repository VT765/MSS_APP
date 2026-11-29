// Keeps a half-filled service report on the phone, so it survives the app being
// closed, a call coming in, or switching to WhatsApp/camera. Cleared after signing
// and when the user signs out. Holds only what the technician typed (no signature).
import type { PartUsed, ReportItem, ReportResult } from "../../shared/lib/types";

export interface ReportDraft {
  groups: { type: ReportItem["equipment_type"]; units: ReportItem[] }[];
  parts: PartUsed[];
  result: ReportResult;
  remarks: string;
  contactName: string;
  designation: string | null;
  savedAt: number;
}

const PREFIX = "maruti:report-draft:";
const MAX_AGE = 14 * 24 * 3600 * 1000; // older drafts are dropped
const key = (userId: string, jobId: string) => `${PREFIX}${userId}:${jobId}`;

export function loadDraft(userId: string, jobId: string): ReportDraft | null {
  try {
    const raw = localStorage.getItem(key(userId, jobId));
    if (!raw) return null;
    const d = JSON.parse(raw) as ReportDraft;
    if (!Array.isArray(d.groups) || Date.now() - d.savedAt > MAX_AGE) {
      localStorage.removeItem(key(userId, jobId));
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

export function saveDraft(userId: string, jobId: string, d: Omit<ReportDraft, "savedAt">) {
  try {
    localStorage.setItem(key(userId, jobId), JSON.stringify({ ...d, savedAt: Date.now() }));
  } catch {
    /* storage full or blocked: the form still works, just without a draft */
  }
}

export function clearDraft(userId: string, jobId: string) {
  try {
    localStorage.removeItem(key(userId, jobId));
  } catch {
    /* ignore */
  }
}

/** Remove every saved draft (on sign-out, so the next person on this phone can't see them) */
export function clearAllDrafts() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
