// לדעת · livewait: "is there anything new for me?", asked as one ordinary HTTPS request that waits (long poll), for members whose filter
// (אתרוג, נטפרי) cuts the live WebSocket (close 1006). Moshe, 15.12.2026: a message should reach them as fast as it reaches everyone else.
// The browser sends the sync point it holds ({ from: ISO time }). About once a second, for up to 25 seconds, this asks the database
// changes_since(from) (update-263) with the MEMBER'S OWN sign-in (Authorization + the public key), so the reading rules (RLS) apply exactly
// as they do when the page reads: a change in a chat or a place the member may not see is not seen here at all. The moment any table
// reports a change, the answer is { changed: true }; after 25 seconds without one, { changed: false }. Nothing else is ever returned:
// no row, no name, no table, no count. The page then runs its own light read, which is the one that carries the content.
// This function holds no key of its own (the secret key never comes here) and reads nothing but that one question.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MAX_S = 25, STEP_MS = 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) return reply({ error: "signin" }, 401);
  let from = "", secs = MAX_S;
  try {
    const b = await req.json();
    from = String(b.from || "");
    if (b.max_seconds != null) secs = Math.min(MAX_S, Math.max(1, Math.floor(+b.max_seconds) || MAX_S));   // a shorter wait only (tests)
  } catch { return reply({ error: "body" }, 400); }
  const t = Date.parse(from);
  if (!from || isNaN(t) || t > Date.now() + 60000) return reply({ error: "from" }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const who = await db.auth.getUser();
  if (!who.data || !who.data.user) return reply({ error: "signin" }, 401);
  const prof = await db.from("profiles").select("id").eq("id", who.data.user.id).maybeSingle();   // a member of the site, as the database sees them
  if (prof.error || !prof.data) return reply({ error: "member" }, 403);
  const until = Date.now() + secs * 1000;
  for (;;) {
    const r = await db.rpc("changes_since", { p_from: from });
    if (r.error) return reply({ error: "check" }, 502);
    const c = r.data && typeof r.data === "object" ? (r.data as Record<string, unknown>) : {};
    if (Object.values(c).some((v) => v === true)) return reply({ changed: true });
    if (Date.now() + STEP_MS >= until || req.signal.aborted) return reply({ changed: false });
    await sleep(STEP_MS);
  }
});
