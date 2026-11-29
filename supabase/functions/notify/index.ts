// Maruti Service – phone notifications.
// Called by the database (trigger on job_events) with { event_id }. It is deployed
// without a login check because the database calls it, so it trusts nothing in the
// request: it reads the event itself, only handles fresh events, and sends each once.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (e.g. https://your-app.vercel.app)
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const FRESH_MS = 15 * 60 * 1000; // ignore events older than this (no replays)
const PUSH_HOST =
  /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EQUIPMENT: Record<string, string> = { ac: "AC", ups: "UPS", inverter: "Inverter", battery: "Battery", stabilizer: "Stabilizer", other: "Other" };

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, { error: "Use POST" });
  const pub = Deno.env.get("VAPID_PUBLIC_KEY");
  const priv = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT");
  if (!pub || !priv || !subject) return reply(500, { error: "Notification keys are not set" });
  webpush.setVapidDetails(subject, pub, priv);

  let eventId = "";
  try {
    eventId = String((await req.json())?.event_id ?? "");
  } catch {
    /* handled below */
  }
  if (!UUID.test(eventId)) return reply(400, { error: "Invalid request" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: ev } = await db.from("job_events").select("id, company_id, job_id, event, note, actor_id, created_at").eq("id", eventId).maybeSingle();
  if (!ev) return reply(200, { skipped: "no such event" });
  if (Date.now() - Date.parse(ev.created_at) > FRESH_MS) return reply(200, { skipped: "too old" });

  // claim the event: a second call for the same event does nothing
  const { error: claimErr } = await db.from("push_sent").insert({ event_id: ev.id });
  if (claimErr) return reply(200, { skipped: "already sent" });

  const { data: job } = await db
    .from("job_list")
    .select("id, job_number, job_type, technician_id, technician_name, priority, scheduled_date, problem, equipment_type, site_name, bank_code, area")
    .eq("id", ev.job_id)
    .maybeSingle();
  if (!job) return reply(200, { skipped: "no job" });

  const site = `${job.bank_code} · ${job.site_name}`;
  const what = job.job_type === "pm" ? "PM visit" : (EQUIPMENT[job.equipment_type ?? ""] ?? "Complaint");
  const urgent = job.priority === "urgent" ? "URGENT · " : "";
  let toTech = false;
  let title = "";
  let body = "";

  switch (ev.event) {
    case "assigned":
      toTech = true;
      title = `${urgent}New job: ${site}`;
      body = [
        `${job.job_number} · ${what}`,
        job.job_type === "complaint" ? job.problem : null,
        job.scheduled_date ? `Planned ${fmt(job.scheduled_date)}` : null,
      ]
        .filter(Boolean)
        .join("\n");
      break;
    case "cancelled":
      toTech = true;
      title = `Job cancelled: ${site}`;
      body = `${job.job_number}${ev.note ? ` – ${ev.note}` : ""}`;
      break;
    case "on_hold":
      title = `On hold: ${site}`;
      body = `${job.job_number} · ${ev.note ?? "On hold"}${job.technician_name ? ` (${job.technician_name})` : ""}`;
      break;
    case "completed":
      title = `Completed: ${site}`;
      body = `${job.job_number} · ${ev.note ?? "Report signed"}`;
      break;
    default:
      return reply(200, { skipped: "event not notified" });
  }

  // who gets it (never the person who did it)
  let users: string[] = [];
  if (toTech) {
    if (job.technician_id) users = [job.technician_id];
  } else {
    const { data: staff } = await db.from("profiles").select("id").eq("company_id", ev.company_id).in("role", ["admin", "office"]).eq("is_active", true);
    users = (staff ?? []).map((p) => p.id);
  }
  users = users.filter((u) => u !== ev.actor_id);
  if (!users.length) return reply(200, { sent: 0 });

  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("company_id", ev.company_id).in("user_id", users);
  const payload = JSON.stringify({
    title: title.slice(0, 120),
    body: body.slice(0, 300),
    url: toTech ? `/t/jobs/${job.id}` : `/o/jobs/${job.id}`,
    tag: `job-${job.id}`,
  });

  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      if (!PUSH_HOST.test(s.endpoint)) return;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          TTL: 24 * 3600,
          urgency: job.priority === "urgent" ? "high" : "normal",
        });
        sent++;
        await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).eq("id", s.id);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        // the phone turned notifications off or the app was removed
        if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
        else console.error("push failed", code, (e as Error).message);
      }
    }),
  );
  return reply(200, { sent });
});

function fmt(ymd: string) {
  const d = new Date(`${ymd}T00:00:00Z`);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}
