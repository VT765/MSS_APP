// Short confirmations ("Assigned to Ramesh") that disappear on their own.
import { useSyncExternalStore } from "react";
import { CheckCircle2, CloudOff, Info, XCircle } from "lucide-react";

type Tone = "success" | "info" | "error" | "offline";
interface Toast {
  id: number;
  text: string;
  tone: Tone;
}

let toasts: Toast[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(text: string, tone: Tone = "success") {
  const id = ++seq;
  toasts = [...toasts.slice(-2), { id, text, tone }];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, tone === "error" ? 5000 : 3200);
}

/** Small vibration for important confirmations (Android; ignored elsewhere) */
export function haptic(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}

/** Confirmation for an action the technician just did: says if it is saved on the phone */
export function savedToast(what: string) {
  haptic();
  if (navigator.onLine) toast(what, "success");
  else toast(`${what} – saved on phone, will send when signal returns`, "offline");
}

const icons = {
  success: <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden />,
  info: <Info className="h-5 w-5 shrink-0 text-sky-300" aria-hidden />,
  error: <XCircle className="h-5 w-5 shrink-0 text-red-300" aria-hidden />,
  offline: <CloudOff className="h-5 w-5 shrink-0 text-amber-300" aria-hidden />,
};

export function Toaster() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
  return (
    <div className="pt-safe pointer-events-none fixed inset-x-0 top-2 z-[60] mx-auto flex max-w-md flex-col items-center gap-2 px-4" aria-live="polite" role="status">
      {list.map((t) => (
        <div key={t.id} className="flex w-full animate-toast-in items-start gap-2.5 rounded-lg bg-chrome px-4 py-3 text-sm font-medium text-white shadow-raised">
          {icons[t.tone]}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
