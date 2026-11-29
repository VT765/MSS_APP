import { useState } from "react";
import { Bell, BellOff, BellRing, Smartphone, X } from "lucide-react";
import { useMe } from "../lib/auth";
import { disablePush, enablePush, usePush, type PushState } from "../lib/push";
import { Group, IconTile, MenuRow } from "./settings";
import { toast } from "./toast";
import { Button, ErrorBox, Toggle } from "./ui";

const whatYouGet = (role: string) =>
  role === "technician" ? "New jobs assigned to you, and jobs that are cancelled." : "Jobs put on hold by a technician, and reports signed by the bank.";

const blockedHelp: Partial<Record<PushState, string>> = {
  "needs-install": "On iPhone, alerts work only in the Home Screen app. In Safari tap Share → Add to Home Screen, then open Maruti from the Home Screen.",
  unsupported: "This browser can't show notifications. Use Chrome on Android or the Home Screen app on iPhone.",
  "not-set-up": "Notifications aren't set up for this app yet. Ask the admin.",
  blocked: "Notifications are blocked on this phone. Allow them for this app in the phone's Settings, then come back.",
};

/** "Notifications" group on My profile */
export function PushSettings() {
  const me = useMe();
  const { state, refresh } = usePush();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggle = async (on: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      if (on) {
        await enablePush();
        toast("Job alerts are on");
      } else {
        await disablePush();
        toast("Job alerts are off on this phone");
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const sample = async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification("Sample: New job – SBI · Bhuj Main Branch", {
        body: "This is how job alerts look on this phone.",
        icon: "/icons/icon-192.png",
        tag: "sample",
      });
    } catch {
      setErr("Couldn't show a sample on this phone.");
    }
  };

  if (!state) return null;
  const help = blockedHelp[state];

  return (
    <Group title="Notifications" note={whatYouGet(me.role)}>
      {help ? (
        <MenuRow icon={state === "needs-install" ? Smartphone : BellOff} tone="amber" title="Job alerts unavailable" sub={help} chevron={false} wrap />
      ) : (
        <div className="flex items-center gap-3 px-4">
          <IconTile icon={state === "on" ? BellRing : Bell} tone={state === "on" ? "green" : "brand"} />
          <div className="flex-1">
            <Toggle checked={state === "on"} onChange={(v) => !busy && void toggle(v)} label={busy ? "Please wait…" : "Job alerts on this phone"} />
          </div>
        </div>
      )}
      {state === "on" && (
        <MenuRow icon={BellRing} tone="slate" title="Show a sample alert" sub="Check that alerts appear on this phone" onClick={sample} chevron={false} />
      )}
      {err && (
        <div className="p-3">
          <ErrorBox message={err} />
        </div>
      )}
    </Group>
  );
}

const DISMISS = "maruti:push-prompt-dismissed";

/** One-time card on the home screen asking to turn alerts on */
export function PushPrompt() {
  const me = useMe();
  const { state, refresh } = usePush();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(DISMISS) === me.id;
    } catch {
      return false;
    }
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (hidden || (state !== "off" && state !== "needs-install")) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS, me.id);
    } catch {
      /* fine: shows again next time */
    }
    setHidden(true);
  };

  return (
    <div className="card relative mb-3 flex gap-3 p-3.5 pr-11">
      <IconTile icon={BellRing} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-ink">
          {me.role === "technician" ? "Get an alert for every new job" : "Get alerts for holds and signed reports"}
        </div>
        <p className="mt-0.5 text-xs text-ink-muted">{state === "needs-install" ? blockedHelp["needs-install"] : whatYouGet(me.role)}</p>
        {state === "off" && (
          <Button
            small
            className="mt-2"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              setErr(null);
              try {
                await enablePush();
                toast("Job alerts are on");
              } catch (e) {
                setErr((e as Error).message);
              } finally {
                setBusy(false);
                refresh();
              }
            }}
          >
            <Bell className="h-4 w-4" aria-hidden /> Turn on alerts
          </Button>
        )}
        {err && <p className="mt-2 text-xs font-medium text-danger">{err}</p>}
      </div>
      <button
        type="button"
        onClick={dismiss}
        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-muted"
        aria-label="Not now"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
