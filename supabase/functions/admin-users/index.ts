// Maruti Service – user management (admin only).
// Logins are a simple ID + password. Internally each ID is stored as
// "<id>@maruti.local" because Supabase Auth needs an email-shaped value;
// no email is ever sent.
//
// POST body: { action, ... }
//   create          { username, password, full_name, role, phone?, area? }
//   update          { user_id, full_name?, phone?, area?, role? }
//   set_active      { user_id, active }
//   reset_password  { user_id, password }
//   change_login_id { user_id, username }        (also used by an admin for their own login)
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const LOGIN_DOMAIN = "maruti.local";
const ROLES = ["admin", "office", "technician"];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Use POST" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // ---- who is calling? must be an active admin ----
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: caller } = await admin.auth.getUser(token);
  if (!caller?.user) return reply(401, { error: "Please log in again" });
  const { data: me } = await admin.from("profiles").select("id, company_id, role, is_active").eq("id", caller.user.id).maybeSingle();
  if (!me || !me.is_active || me.role !== "admin") return reply(403, { error: "Only admin can manage users" });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Invalid request" });
  }
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string).trim() : "");

  // target user must belong to the caller's company
  async function target() {
    const id = str("user_id");
    const { data } = await admin.from("profiles").select("*").eq("id", id).maybeSingle();
    if (!data || data.company_id !== me!.company_id) throw new Error("User not found");
    return data;
  }

  try {
    switch (body.action) {
      case "create": {
        const username = str("username").toLowerCase();
        const password = typeof body.password === "string" ? body.password : "";
        const full_name = str("full_name");
        const role = str("role");
        if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username))
          return reply(400, { error: "Login ID: 3–30 letters/numbers (a-z, 0-9, . _ -), no spaces" });
        if (password.length < 8) return reply(400, { error: "Password must be at least 8 characters" });
        if (!full_name) return reply(400, { error: "Name is required" });
        if (!ROLES.includes(role)) return reply(400, { error: "Choose a role" });

        const { data: taken } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
        if (taken) return reply(409, { error: "This login ID is already used" });

        const { data, error } = await admin.auth.admin.createUser({
          email: `${username}@${LOGIN_DOMAIN}`,
          password,
          email_confirm: true,
          app_metadata: {
            company_id: me.company_id,
            role,
            username,
            full_name,
            phone: str("phone"),
            area: str("area"),
          },
        });
        if (error) return reply(400, { error: error.message });
        return reply(200, { user_id: data.user?.id });
      }

      case "update": {
        const t = await target();
        const patch: Record<string, unknown> = {};
        if (typeof body.full_name === "string") {
          if (!str("full_name")) return reply(400, { error: "Name is required" });
          patch.full_name = str("full_name");
        }
        if (typeof body.phone === "string") patch.phone = str("phone") || null;
        if (typeof body.area === "string") patch.area = str("area") || null;
        if (typeof body.role === "string") {
          if (!ROLES.includes(str("role"))) return reply(400, { error: "Unknown role" });
          patch.role = str("role");
        }
        const { error } = await admin.from("profiles").update(patch).eq("id", t.id);
        if (error) return reply(400, { error: error.message });
        if (patch.role) await admin.auth.admin.updateUserById(t.id, { app_metadata: { role: patch.role } });
        return reply(200, { ok: true });
      }

      case "change_login_id": {
        const t = await target();
        const username = str("username").toLowerCase();
        if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username))
          return reply(400, { error: "Login ID: 3–30 letters/numbers (a-z, 0-9, . _ -), no spaces" });
        if (username === t.username) return reply(200, { ok: true, username });
        const { data: taken } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
        if (taken) return reply(409, { error: "This login ID is already used" });
        // the login itself (email-shaped, never emailed) …
        const { error: authErr } = await admin.auth.admin.updateUserById(t.id, {
          email: `${username}@${LOGIN_DOMAIN}`,
          email_confirm: true,
          app_metadata: { username },
        });
        if (authErr) return reply(400, { error: authErr.message.includes("already") ? "This login ID is already used" : authErr.message });
        // … and the profile shown in the app
        const { error } = await admin.from("profiles").update({ username }).eq("id", t.id);
        if (error) return reply(400, { error: error.message });
        return reply(200, { ok: true, username });
      }

      case "set_active": {
        const t = await target();
        const active = body.active === true;
        if (!active && t.id === me.id) return reply(400, { error: "You cannot deactivate yourself" });
        const { error } = await admin.from("profiles").update({ is_active: active }).eq("id", t.id);
        if (error) return reply(400, { error: error.message });
        // block / unblock the login itself too, and sign them out everywhere
        await admin.auth.admin.updateUserById(t.id, { ban_duration: active ? "none" : "876000h" });
        return reply(200, { ok: true });
      }

      case "reset_password": {
        const t = await target();
        const password = typeof body.password === "string" ? body.password : "";
        if (password.length < 8) return reply(400, { error: "Password must be at least 8 characters" });
        const { error } = await admin.auth.admin.updateUserById(t.id, { password });
        if (error) return reply(400, { error: error.message });
        return reply(200, { ok: true });
      }

      default:
        return reply(400, { error: "Unknown action" });
    }
  } catch (e) {
    return reply(400, { error: e instanceof Error ? e.message : "Something went wrong" });
  }
});
