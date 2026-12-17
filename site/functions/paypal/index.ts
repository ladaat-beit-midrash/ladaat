// לדעת · buying credits with PayPal (a Supabase Edge Function).
// The browser asks for an order ("create"), the member pays in PayPal's window, and the browser asks to
// complete it ("capture"). Only after PayPal confirms the money was taken are credits added, by the server.
// The price is computed here, never taken from the browser.
// Secrets (set by the owner in Supabase › Edge Functions › Secrets): PAYPAL_CLIENT_ID, PAYPAL_SECRET,
// PAYPAL_ENV = "sandbox" while testing, "live" for real money.
import { createClient } from "jsr:@supabase/supabase-js@2";

const MIN_ILS = 5, MAX_ILS = 1000;   // the smallest package in the credits window is 5 ₪
// PayPal Israel's fee for a domestic payment (July 2026 schedule, VAT included): 4.01% + 1.42 ₪.
// The buyer pays it on top, so the beit midrash receives the full package price. Same numbers in kikar.html (payTotal).
const FEE_PCT = 0.0401, FEE_FIXED = 1.42;
const withFee = (ils: number) => Math.ceil((ils + FEE_FIXED) / (1 - FEE_PCT) * 100) / 100;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
const paypalBase = () => Deno.env.get("PAYPAL_ENV") === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

async function paypalToken() {
  const id = Deno.env.get("PAYPAL_CLIENT_ID"), secret = Deno.env.get("PAYPAL_SECRET");
  if (!id || !secret) throw new Error("PayPal keys are not set on the server");
  const r = await fetch(paypalBase() + "/v1/oauth2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(id + ":" + secret), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const j = await r.json();
  if (!r.ok) throw new Error("PayPal sign-in failed: " + (j.error_description || r.status));
  return j.access_token as string;
}
async function paypal(path: string, body: unknown) {
  const r = await fetch(paypalBase() + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + await paypalToken(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: r.ok, data: await r.json() };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return reply("ok");
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // who is buying: the signed-in member, from their own session
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
    const { data: u } = await admin.auth.getUser(jwt);
    const me = u?.user?.id;
    if (!me) return reply({ error: "צריך להיות מחובר" }, 401);
    let { data: prof, error: profErr } = await admin.from("profiles").select("id, read_only").eq("id", me).is("removed_at", null).maybeSingle();   // not for a removed member
    if (profErr) ({ data: prof } = await admin.from("profiles").select("id").eq("id", me).is("removed_at", null).maybeSingle());   // a database without update-275
    if (!prof) return reply({ error: "רק חברי בית המדרש יכולים לקנות קרדיטים" }, 403);
    if ((prof as any).read_only) return reply({ error: "החשבון שלך פתוח לצפייה בלבד" }, 403);   // update-275: a purchase is a write

    const body = await req.json();
    if (body.action === "create") {
      const ils = Math.round(Number(body.ils) * 100) / 100;
      if (!(ils >= MIN_ILS && ils <= MAX_ILS)) return reply({ error: "סכום לא תקין" }, 400);
      const { data: s } = await admin.from("settings").select("value").eq("key", "billing").maybeSingle();
      const agorot = Number(s?.value?.agorot) || 1;
      const credits = Math.round(ils * 100 / agorot);
      // the pool: never sell more credits than the beit midrash has prepaid at Anthropic (site/db/update-8.sql)
      const { data: left, error: poolErr } = await admin.rpc("credit_pool_left");
      if (!poolErr && left != null && left < credits) return reply({ error: "הקרדיטים אזלו זמנית, המנהל יחדש בקרוב" }, 409);
      const r = await paypal("/v2/checkout/orders", {
        intent: "CAPTURE",
        purchase_units: [{
          amount: { currency_code: "ILS", value: withFee(ils).toFixed(2) },
          custom_id: me + ":" + credits + ":" + ils,
          description: credits + " קרדיטים (" + ils + " ₪ ועמלת PayPal) · לדעת",
        }],
        application_context: { shipping_preference: "NO_SHIPPING", brand_name: "לדעת" },
      });
      if (!r.ok) return reply({ error: "PayPal לא יצר הזמנה" , detail: r.data }, 502);
      return reply({ id: r.data.id });
    }

    if (body.action === "capture") {
      const id = String(body.orderID || "");
      if (!/^[A-Z0-9]{5,40}$/.test(id)) return reply({ error: "הזמנה לא תקינה" }, 400);
      const r = await paypal("/v2/checkout/orders/" + id + "/capture", {});
      const cap = r.data?.purchase_units?.[0]?.payments?.captures?.[0];
      if (!r.ok || r.data.status !== "COMPLETED" || !cap || cap.status !== "COMPLETED") {
        return reply({ error: "התשלום לא הושלם", detail: r.data }, 402);
      }
      // custom_id can be written by anyone who builds an order in the browser, so only the member and the
      // package price are read from it; the credits are recomputed here, and the money paid must cover the price.
      const [member, , ilsText] = String(cap.custom_id || "").split(":");
      if (member !== me) return reply({ error: "התשלום שייך לחבר אחר" }, 403);
      const ils = Math.round(Number(ilsText) * 100) / 100;
      if (!(ils >= MIN_ILS && ils <= MAX_ILS)) return reply({ error: "סכום לא תקין. פנה להנהלה עם המספר " + cap.id }, 400);
      if (cap.amount?.currency_code !== "ILS" || !(Number(cap.amount.value) >= withFee(ils))) return reply({ error: "סכום לא צפוי. פנה להנהלה עם המספר " + cap.id }, 400);
      const { data: s } = await admin.from("settings").select("value").eq("key", "billing").maybeSingle();
      const credits = Math.round(ils * 100 / (Number(s?.value?.agorot) || 1));
      // the books record the package price; the fee part went to PayPal. Each capture id counts once (unique provider_ref).
      const { data: balance, error } = await admin.rpc("paypal_add_credits", {
        member: me, credits, amount: ils, ref: "paypal-" + cap.id,
      });
      if (error) return reply({ error: "התשלום התקבל אבל הקרדיטים לא נרשמו. פנה להנהלה עם המספר " + cap.id }, 500);
      return reply({ credits, balance, ref: cap.id });
    }
    return reply({ error: "פעולה לא מוכרת" }, 400);
  } catch (e) {
    return reply({ error: String((e as Error).message || e) }, 500);
  }
});
