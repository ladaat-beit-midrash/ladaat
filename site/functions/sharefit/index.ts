// לדעת · "sharefit": המודל הקטן של ״להעביר את השאלה לבית המדרש?״ (משה 15.12.2026; בית המדרש יד; update-268).
// נקרא מהדפדפן רק כשהניקוד של הכללים באזור האפור, ורק עם נוסח השאלה של השואל עצמו (לא השיחה, לא הצד השני, לא שם).
// מחזיר fit בין 0 ל-1 וקוד סיבה בלבד. הנוסח לא נשמר ולא נרשם: נשמר רק hash שלו (share_fit_cache), כדי לא לשאול פעמיים.
// מכסה: 5 קריאות ביום לחבר ותקרה יומית כללית (share_fit_use). בלי מפתח, או בכל תקלה: fit ריק, ואז לא מציעים.
// נשלח רק מי ש-prefs.noShare לא כבוי (הדפדפן בודק), והסבר בדף הפרטיות (20-ai-privacy.js).
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: CORS });
const MODEL = "claude-haiku-5-5", PER_MEMBER = 5, CEILING = 400;

async function sha(text: string): Promise<string> {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text.trim().replace(/\s+/g, " "))));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = Deno.env.get("SUPABASE_URL")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") || "";
    const asMe = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await asMe.auth.getUser();
    const me = u?.user?.id; if (!me) return json({ fit: null, reason: "auth" }, 401);
    const body = await req.json().catch(() => ({}));
    const text = String(body?.text || "").slice(0, 1200).trim();
    if (text.split(/\s+/).length < 8) return json({ fit: null, reason: "short" });
    const admin = createClient(url, svc);
    const { data: prof } = await admin.from("profiles").select("id").eq("id", me).maybeSingle();
    if (!prof) return json({ fit: null, reason: "member" });
    const h = await sha(text);
    const { data: hit } = await admin.from("share_fit_cache").select("fit, reason").eq("h", h).maybeSingle();
    if (hit) return json({ fit: Number(hit.fit), reason: hit.reason, cached: true });
    // המכסה: לפני הקריאה למודל
    const { data: mine } = await admin.from("share_fit_use").select("n").eq("member_id", me).eq("day", new Date().toISOString().slice(0, 10)).maybeSingle();
    if ((mine?.n || 0) >= PER_MEMBER) return json({ fit: null, reason: "quota" });
    const { data: all } = await admin.from("share_fit_use").select("n").eq("day", new Date().toISOString().slice(0, 10));
    if ((all || []).reduce((s: number, r: { n: number }) => s + r.n, 0) >= CEILING) return json({ fit: null, reason: "ceiling" });
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ fit: null, reason: "not_configured" });
    await admin.from("share_fit_use").upsert({ member_id: me, day: new Date().toISOString().slice(0, 10), n: (mine?.n || 0) + 1 });
    const system = "אתה בודק קצר בבית מדרש מקוון. מקבל נוסח של שאלה אחת שחבר כתב בשיחה פרטית. החלט אם היא מתאימה לדיון פתוח בבית המדרש: שאלה כללית בלימוד (הבנה, פירוש, עיון, מחשבה) שיועילו בה חברים רבים. " +
      "לא מתאימה: עניין אישי, בריאות, משפחה, כסף, מקרה פרטי להלכה למעשה, אדם מסוים, או שאלה עמומה מדי. בספק: ציון נמוך. ענה JSON בלבד: {\"fit\":מספר בין 0 ל-1,\"reason\":\"general|personal|case|vague\"}.";
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: 60, system, messages: [{ role: "user", content: text }] }),
    });
    if (!r.ok) return json({ fit: null, reason: "model" });
    const j = await r.json();
    const raw = String(j?.content?.[0]?.text || "");
    const m = /\{[\s\S]*\}/.exec(raw); const o = m ? JSON.parse(m[0]) : null;
    const fit = o && typeof o.fit === "number" ? Math.max(0, Math.min(1, o.fit)) : null;
    const reason = ["general", "personal", "case", "vague"].includes(o?.reason) ? o.reason : "vague";
    if (fit == null) return json({ fit: null, reason: "parse" });
    await admin.from("share_fit_cache").upsert({ h, fit, reason });
    return json({ fit, reason });
  } catch (_e) {
    return json({ fit: null, reason: "error" });
  }
});
