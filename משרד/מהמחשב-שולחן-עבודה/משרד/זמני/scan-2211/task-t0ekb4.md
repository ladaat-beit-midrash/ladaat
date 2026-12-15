Below is the diff of the last 7 days for site/functions/paypal/index.ts (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/functions/paypal/index.ts b/site/functions/paypal/index.ts
index 8df7f69..42c2263 100644
--- a/site/functions/paypal/index.ts
+++ b/site/functions/paypal/index.ts
@@ -87,21 +87,21 @@ Deno.serve(async (req) => {
       }
       // custom_id can be written by anyone who builds an order in the browser, so only the member and the
       // package price are read from it; the credits are recomputed here, and the money paid must cover the price.
       const [member, , ilsText] = String(cap.custom_id || "").split(":");
       if (member !== me) return reply({ error: "התשלום שייך לחבר אחר" }, 403);
       const ils = Math.round(Number(ilsText) * 100) / 100;
-      if (!(ils >= MIN_ILS && ils <= MAX_ILS)) return reply({ error: "סכום לא תקין. פנו להנהלה עם המספר " + cap.id }, 400);
-      if (cap.amount?.currency_code !== "ILS" || !(Number(cap.amount.value) >= withFee(ils))) return reply({ error: "סכום לא צפוי. פנו להנהלה עם המספר " + cap.id }, 400);
+      if (!(ils >= MIN_ILS && ils <= MAX_ILS)) return reply({ error: "סכום לא תקין. פנה להנהלה עם המספר " + cap.id }, 400);
+      if (cap.amount?.currency_code !== "ILS" || !(Number(cap.amount.value) >= withFee(ils))) return reply({ error: "סכום לא צפוי. פנה להנהלה עם המספר " + cap.id }, 400);
       const { data: s } = await admin.from("settings").select("value").eq("key", "billing").maybeSingle();
       const credits = Math.round(ils * 100 / (Number(s?.value?.agorot) || 1));
       // the books record the package price; the fee part went to PayPal. Each capture id counts once (unique provider_ref).
       const { data: balance, error } = await admin.rpc("paypal_add_credits", {
         member: me, credits, amount: ils, ref: "paypal-" + cap.id,
       });
-      if (error) return reply({ error: "התשלום התקבל אבל הקרדיטים לא נרשמו. פנו להנהלה עם המספר " + cap.id }, 500);
+      if (error) return reply({ error: "התשלום התקבל אבל הקרדיטים לא נרשמו. פנה להנהלה עם המספר " + cap.id }, 500);
       return reply({ credits, balance, ref: cap.id });
     }
     return reply({ error: "פעולה לא מוכרת" }, 400);
   } catch (e) {
     return reply({ error: String((e as Error).message || e) }, 500);
   }
