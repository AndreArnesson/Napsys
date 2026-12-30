import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import { exchange, fetchHoldings, open, register, Renew, seal } from "./montrose.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Cache-Control": "no-store",
};
const reply = (data: unknown, status = 200) => Response.json(data, { headers, status });
const after = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();
const connections = () => db.from("montrose_connections");

async function sync(user: string) {
  const lease = crypto.randomUUID();
  const { data } = await connections().update({ lease, lease_until: after(100) })
    .eq("user_id", user).not("credentials", "is", null)
    .or("lease_until.is.null,lease_until.lt." + after(0)).select("credentials").maybeSingle().throwOnError();
  if (!data) return "busy";
  try {
    let credentials = await open(data.credentials, user);
    if (credentials.expires < Date.now() + 60000) {
      credentials = await exchange(credentials, { grant_type: "refresh_token", refresh_token: credentials.refresh_token, scope: "mcp" });
      // Save rotated credentials before the slower holdings request.
      await connections().update({ credentials: await seal(credentials, user) })
        .eq("user_id", user).eq("lease", lease).select("user_id").single().throwOnError();
    }
    const positions = await fetchHoldings(credentials.access_token);
    await db.rpc("save_montrose_snapshot", { p_user: user, p_lease: lease, p_positions: positions }).throwOnError();
    return "active";
  } catch (error) {
    const status = error instanceof Renew ? "renew" : "retry";
    await connections().update({ status, lease: null, lease_until: null })
      .eq("user_id", user).eq("lease", lease).throwOnError();
    return status;
  }
}

async function scheduled(token: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  const { data: valid } = await db.from("montrose_scheduler").select("token_hash").eq("token_hash", hex).maybeSingle().throwOnError();
  if (!valid) return reply({ error: "Unauthorized" }, 401);
  const { data } = await connections().select("user_id").in("status", ["active", "retry"]).throwOnError();
  const results = await Promise.allSettled(data.map(row => sync(row.user_id)));
  const failures = results.filter(r => r.status === "rejected" || r.value !== "active").length;
  return reply({ total: results.length, failures }, failures ? 502 : 200);
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  try {
    const body = await req.json();
    if (body.action === "scheduled") return await scheduled(req.headers.get("x-montrose-schedule") || "");
    const jwt = req.headers.get("Authorization")?.replace(/^Bearer /i, "");
    if (!jwt) return reply({ error: "Unauthorized" }, 401);
    const { data: { user } } = await db.auth.getUser(jwt);
    if (!user) return reply({ error: "Unauthorized" }, 401);
    const id = user.id;
    if (body.action === "disconnect") {
      await connections().delete().eq("user_id", id).throwOnError();
      return reply({ status: "disconnected" });
    }
    if (body.action === "connect") {
      const state = crypto.randomUUID();
      const { url, pending } = await register(req.headers.get("Origin") || "", state);
      await connections().upsert({ user_id: id, state, pending: await seal(pending, id + state),
        expires_at: after(600) }, { onConflict: "user_id" }).throwOnError();
      return reply({ url, state });
    }
    if (body.action === "callback") {
      if (!body.state || !body.code) return reply({ error: "Invalid callback" }, 400);
      const pendingQuery = () => connections().select("pending").eq("user_id", id)
        .eq("state", body.state).gt("expires_at", after(0));
      const { data } = await pendingQuery().single().throwOnError();
      const pending = await open(data.pending, id + body.state);
      if (new URL(pending.redirect).origin !== req.headers.get("Origin")) return reply({ error: "Invalid origin" }, 400);
      const credentials = await exchange(pending, { grant_type: "authorization_code", code: body.code,
        code_verifier: pending.verifier, redirect_uri: pending.redirect });
      await connections().update({ credentials: await seal(credentials, id), status: "retry",
        state: null, pending: null, expires_at: null, lease: null, lease_until: null })
        .eq("user_id", id).eq("state", body.state).select("user_id").single().throwOnError();
    } else if (body.action !== "sync") {
      return reply({ error: "Unknown action" }, 400);
    }
    return reply({ status: await sync(id) });
  } catch {
    // OAuth responses and broker errors can contain private information.
    return reply({ error: "Montrose operation failed" }, 502);
  }
});
