// Admin-only: create a login for a technician, bank user or another admin.
// The app calls this with the signed-in admin's token:
//   supabase.functions.invoke('admin-create-user', { body: {...} })
//
// Body: { email, password, full_name, phone?, role, site_id?, area? }
//   role    = 'admin' | 'technician' | 'client'
//   site_id = required for 'client' (the branch / ATM they belong to)

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const ROLES = ["admin", "technician", "client"] as const;
type Role = (typeof ROLES)[number];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Use POST" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // 1. Is the caller a signed-in, active admin?
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json(401, { error: "Not signed in" });

  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: isAdmin, error: adminErr } = await asCaller.rpc("is_admin");
  if (adminErr || isAdmin !== true) return json(403, { error: "Only admin can create users" });

  // 2. Validate input
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Invalid JSON" });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const full_name = String(body.full_name ?? "").trim();
  const phone = body.phone ? String(body.phone).trim() : null;
  const role = String(body.role ?? "") as Role;
  const site_id = body.site_id ? String(body.site_id) : null;
  const area = body.area ? String(body.area).trim() : null;

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(400, { error: "Valid email required" });
  if (password.length < 8) return json(400, { error: "Password must be at least 8 characters" });
  if (!full_name) return json(400, { error: "Full name required" });
  if (!ROLES.includes(role)) return json(400, { error: "Role must be admin, technician or client" });
  if (role === "client" && !site_id) return json(400, { error: "Bank users need a branch / ATM (site_id)" });

  // 3. Create the login. Role etc. go in app_metadata, which users cannot change;
  //    a database trigger turns it into the profile row.
  const asService = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data, error } = await asService.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role, full_name, phone, site_id, area },
  });
  if (error) return json(400, { error: error.message });

  return json(201, { id: data.user.id, email, role });
});
