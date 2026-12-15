// לדעת · imgtext: a member's picture as text (JSON), for the member whose picture files arrive white, grey or not at all (a filter, אתרוג;
// Moshe 15.12.2026, 4fec3e14 and 6fc971c7). The browser asks only after the ordinary load failed or came back blank.
// Who may see the file is decided by the database, as for the ordinary link: the read goes through the member's own sign-in, so the
// storage rule (can_read_file) applies exactly as it does for a signed link. This function holds no key of its own and reads nothing else.
// Answer: { mime, b64 }. Up to 2 MB, pictures only.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MAX = 2 * 1024 * 1024;
const SHOWN = /^image\/(jpeg|png|gif|webp|avif|bmp)$/i;

function b64(bytes: Uint8Array): string {
  let s = ""; const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(s);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) return reply({ error: "signin" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const who = await db.auth.getUser();
  if (!who.data || !who.data.user) return reply({ error: "signin" }, 401);
  const prof = await db.from("profiles").select("id").eq("id", who.data.user.id).maybeSingle();   // a member of the site, as the database sees them
  if (prof.error || !prof.data) return reply({ error: "member" }, 403);
  let path = "";
  try { path = String((await req.json()).path || ""); } catch { return reply({ error: "body" }, 400); }
  if (!/^spaces\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(path)) return reply({ error: "path" }, 400);
  const ok = await db.rpc("can_read_file", { bucket: "files", path });
  if (ok.error || ok.data !== true) return reply({ error: "no access" }, 403);
  const r = await db.storage.from("files").download(path);
  if (r.error || !r.data) return reply({ error: "not found" }, 404);
  const mime = String(r.data.type || "");
  if (!SHOWN.test(mime)) return reply({ error: "type" }, 415);
  if (r.data.size > MAX) return reply({ error: "size" }, 413);
  return reply({ mime, b64: b64(new Uint8Array(await r.data.arrayBuffer())) });
});
