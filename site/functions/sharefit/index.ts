// לדעת · "sharefit": המודל הקטן של ״להעביר את השאלה לבית המדרש?״ (משה 15.12.2026; בית המדרש יד; update-269).
// נקרא מהדפדפן רק כשהניקוד של הכללים באזור האפור, ורק עם נוסח השאלה של השואל עצמו (לא השיחה, לא הצד השני, לא שם).
// מחזיר fit בין 0 ל-1 וקוד סיבה בלבד. הנוסח לא נשמר ולא נרשם: נשמר רק hash שלו (share_fit_cache), כדי לא לשאול פעמיים.
// מכסה: 5 קריאות ביום לחבר ותקרה יומית כללית (share_fit_use). הספק: Gemini flash-lite (GEMINI_API_KEY, ועוד מפתחות _2.._9), ואם נכשל Groq (GROQ_API_KEY), כמו העוזר. בלי מפתח, או בכל תקלה: fit ריק, ואז לא מציעים.
// נשלח רק מי ש-prefs.noShare לא כבוי (הדפדפן בודק), והסבר בדף הפרטיות (20-ai-privacy.js).
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: CORS });
const GEMINI = "gemini-3.5-flash-lite", GROQ = "openai/gpt-oss-120b", PER_MEMBER = 5, CEILING = 400;   // אותם ספקים ואותם מפתחות כמו העוזר (functions/ai)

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
    const gkeys: string[] = [];
    for (let n = 1; n <= 9; n++) { const v = Deno.env.get(n === 1 ? "GEMINI_API_KEY" : "GEMINI_API_KEY_" + n); if (v && v.trim()) gkeys.push(v.trim()); }
    const groq = (Deno.env.get("GROQ_API_KEY") || "").trim();
    if (!gkeys.length && !groq) return json({ fit: null, reason: "not_configured" });
    await admin.from("share_fit_use").upsert({ member_id: me, day: new Date().toISOString().slice(0, 10), n: (mine?.n || 0) + 1 });
    const system = "אתה בודק קצר בבית מדרש מקוון. מקבל נוסח של שאלה אחת שחבר כתב בשיחה פרטית. החלט אם היא מתאימה לדיון פתוח בבית המדרש: שאלה כללית בלימוד (גמרא, הלכה, מחשבה, פירוש) שיש בה עניין לרבים. " +
      "לא מתאימה: עניין אישי, בריאות, משפחה, כסף, מקרה פרטי להלכה למעשה, אדם מסוים, או שאלה עמומה מדי. בספק: ציון נמוך. ענה JSON בלבד: {\"fit\":מספר בין 0 ל-1,\"reason\":\"general|personal|case|vague\"}";
    let raw = "";
    for (const k of gkeys) {
      try {
        const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + GEMINI + ":generateContent", {
          method: "POST", headers: { "x-goog-api-key": k, "content-type": "application/json" }, signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text }] }],
            generationConfig: { maxOutputTokens: 80, temperature: 0, responseMimeType: "application/json" } }) });
        if (!r.ok) { await r.body?.cancel(); continue; }
        const j = await r.json();
        raw = String(j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "");
        if (raw) break;
      } catch (_e) { /* המפתח הבא */ }
    }
    if (!raw && groq) {
      try {
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST", headers: { Authorization: "Bearer " + groq, "content-type": "application/json" }, signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ model: GROQ, max_tokens: 80, temperature: 0, reasoning_effort: "low", messages: [{ role: "system", content: system }, { role: "user", content: text }] }) });
        if (r.ok) raw = String((await r.json())?.choices?.[0]?.message?.content || "");
        else await r.body?.cancel();
      } catch (_e) { /* בלי תשובה */ }
    }
    if (!raw) return json({ fit: null, reason: "model" });
    const m = /\{[\s\S]*\}/.exec(raw); let o: { fit?: unknown; reason?: unknown } | null = null;
    try { o = m ? JSON.parse(m[0]) : null; } catch (_e) { o = null; }
    const fit = o && typeof o.fit === "number" ? Math.max(0, Math.min(1, o.fit)) : null;
    const reason = ["general", "personal", "case", "vague"].includes(String(o?.reason)) ? String(o?.reason) : "vague";
    if (fit == null) return json({ fit: null, reason: "parse" });
    await admin.from("share_fit_cache").upsert({ h, fit, reason });
    return json({ fit, reason });
  } catch (_e) {
    return json({ fit: null, reason: "error" });
  }
});
