// לדעת · the AI assistant on the real site (a Supabase Edge Function).
// The browser sends the task (its kind and the prompt); this function picks the provider for that kind,
// calls it with the key kept here, and charges the member's credits by the tokens the provider reports.
// Members' tasks always go to Anthropic and are paid with credits. Management tasks (tags, learning the forums)
// can be routed by the management (settings › billing.routes) to Gemini's free tier, which charges nobody.
// Another provider is added by writing one more entry in PROVIDERS.
// Secrets (set by the owner in Supabase › Edge Functions › Secrets): ANTHROPIC_API_KEY, GEMINI_API_KEY.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
class AIError extends Error { constructor(public code: string, message: string) { super(message); } }

type Turn = { role: "user" | "assistant"; content: string };
type Answer = { text: string; tin: number; tout: number };

// the tasks the site knows; only these two are the management's, and only they may leave Anthropic
const KINDS = ["ask", "post", "summary", "digest", "learn", "tags", "sheet"];
const ADMIN_KINDS = ["learn", "tags"];
// Anthropic list prices in $ per million tokens; the management's own numbers (billing.rates) win. Same table in kikar.html (MODELS)
const CLAUDE: Record<string, { id: string; in: number; out: number }> = {
  haiku: { id: "claude-haiku-5-5", in: 0.10, out: 0.50 },
  sonnet: { id: "claude-sonnet-5-5", in: 2, out: 10 },
  opus: { id: "claude-opus-5-5", in: 4, out: 20 },
};

const PROVIDERS: Record<string, (turns: Turn[], json: boolean, b: any) => Promise<Answer>> = {
  async claude(turns, json, b) {
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) throw new AIError("not_configured", "מפתח אנתרופיק לא הוגדר בשרת");
    const m = CLAUDE[b.model] || CLAUDE.sonnet;
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: m.id, max_tokens: 4000, messages: turns,
        ...(json ? { system: "Return only valid JSON, with no other text before or after it." } : {}),
      }),
    });
    const j = await r.json();
    if (r.status === 429 || r.status === 529) throw new AIError("rate_limited", "busy");
    if (!r.ok) throw new AIError("provider", "Anthropic: " + (j?.error?.message || r.status));
    const text = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
    return { text, tin: j.usage?.input_tokens || 0, tout: j.usage?.output_tokens || 0 };
  },

  // the free tier: no payment, a daily cap, and Google may use what is sent to improve its models.
  // So the site sends it only management tasks, and only the open spaces (kikar.html, freeAI)
  async gemini(turns, json, b) {
    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) throw new AIError("not_configured", "מפתח Gemini לא הוגדר בשרת");
    const model = /^[a-z0-9.\-]+$/.test(b.geminiModel || "") ? b.geminiModel : "gemini-3.6-flash";
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        contents: turns.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.content }] })),
        generationConfig: { maxOutputTokens: 4000, ...(json ? { responseMimeType: "application/json" } : {}) },
      }),
    });
    const j = await r.json();
    if (r.status === 429) throw new AIError("free_quota", "המכסה החינמית של Gemini להיום נגמרה. נסו שוב מחר.");
    if (!r.ok) throw new AIError("provider", "Gemini: " + (j?.error?.message || r.status));
    const text = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
    return { text, tin: j.usageMetadata?.promptTokenCount || 0, tout: j.usageMetadata?.candidatesTokenCount || 0 };
  },
};

// a JSON answer sometimes comes wrapped in ``` fences
function parseJSON(text: string) {
  const s = text.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  try { return JSON.parse(s); } catch { throw new AIError("invalid_json", "bad json"); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return reply("ok");
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
    const { data: u } = await admin.auth.getUser(jwt);
    const me = u?.user?.id;
    if (!me) return reply({ error: "צריך להיות מחובר" }, 401);
    const { data: prof } = await admin.from("profiles").select("id, is_admin").eq("id", me).maybeSingle();
    if (!prof) return reply({ error: "רק חברי בית המדרש יכולים להשתמש בעוזר" }, 403);

    const body = await req.json();
    const kind = String(body.kind || "ask");
    if (!KINDS.includes(kind)) return reply({ error: "פעולה לא מוכרת" }, 400);
    if (ADMIN_KINDS.includes(kind) && !prof.is_admin) return reply({ error: "הנהלת בית המדרש בלבד" }, 403);
    const turns: Turn[] = typeof body.input === "string" ? [{ role: "user", content: body.input }]
      : Array.isArray(body.input) ? body.input.map((t: any) => ({ role: t.role === "assistant" ? "assistant" : "user", content: String(t.content || "") })) : [];
    if (!turns.length || JSON.stringify(turns).length > 400000) return reply({ error: "בקשה לא תקינה" }, 400);
    const json = !!body.json;

    const { data: s } = await admin.from("settings").select("value").eq("key", "billing").maybeSingle();
    const b = s?.value || {};
    const route = ADMIN_KINDS.includes(kind) && PROVIDERS[b.routes?.[kind]] ? b.routes[kind] : "claude";
    const paid = route === "claude";

    if (paid) {
      const { data: bal } = await admin.from("credit_balances").select("balance").eq("member_id", me).maybeSingle();
      if ((bal?.balance || 0) <= 0) return reply({ error: "אין מספיק קרדיטים", code: "no_credits" }, 402);
    }

    const a = await PROVIDERS[route](turns, json, b);
    const data = json ? parseJSON(a.text) : undefined;

    // the price: the real tokens at the management's rates, in shekels with the margin, rounded up to whole credits
    let credits = 0, usd = 0;
    if (paid) {
      const m = CLAUDE[b.model] || CLAUDE.sonnet, rt = b.rates?.[b.model] || m;
      usd = a.tin * Number(rt.in) / 1e6 + a.tout * Number(rt.out) / 1e6;
      const ils = usd * (Number(b.fx) || 3.7) * (1 + Math.max(5, Number(b.margin) || 10) / 100);
      credits = Math.max(1, Math.ceil(ils * 100 / (Number(b.agorot) || 1)));
    }
    const { data: balance, error } = await admin.rpc("ai_charge", {
      member: me, kind, credits, usd, tin: a.tin, tout: a.tout, provider: route,
    });
    if (error) return reply({ error: "התשובה התקבלה אבל החיוב לא נרשם: " + error.message }, 500);
    return reply({ text: a.text, data, provider: route, credits, usd, balance });
  } catch (e) {
    if (e instanceof AIError) return reply({ error: e.message, code: e.code }, e.code === "rate_limited" || e.code === "free_quota" ? 429 : e.code === "not_configured" ? 503 : 502);
    return reply({ error: String((e as Error).message || e) }, 500);
  }
});
