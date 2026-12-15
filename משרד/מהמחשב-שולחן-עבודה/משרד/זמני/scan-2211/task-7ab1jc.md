Below is the diff of the last 7 days for site/src/js/24-credits.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/24-credits.js b/site/src/js/24-credits.js
index d28a91a..1812de4 100644
--- a/site/src/js/24-credits.js
+++ b/site/src/js/24-credits.js
@@ -1,11 +1,11 @@
   // ---------- credits: each person pays for their own AI use ----------
-  var PRICE_LABEL = { ask: "שאלה לעוזר", post: "בקשה מהנציג לכתוב בשרשור", summary: "סיכום", digest: "פסקה אישית במייל השבועי", learn: "לימוד הפורומים והצעות", tags: "הצעת תוויות לשרשורים", sheet: "הכנת דף מקורות לשיעור",
+  var PRICE_LABEL = { tsrc: "מקורות שכדאי להכיר", faces: "הצעת ״שבעים פנים״ בדיון", ask: "שאלה לעוזר", post: "בקשה מהנציג לכתוב בשרשור", summary: "סיכום", digest: "פסקה אישית במייל השבועי", learn: "לימוד הפורומים והצעות", tags: "הצעת תוויות לשרשורים", sheet: "הכנת דף מקורות לשיעור",
     daf: "ביאור קצר לקטע מהדף", dafdeep: "עיון מעמיק בקטע מהדף", chazara: "שאלות חזרה על דפי היום", title: "הצעת כותרת לשרשור", flag: "בדיקת הודעות בבית המדרש", advise: "היועץ החכם: סקירה שבועית", invite: "ניסוח הזמנה להצטרפות", monthly: "סיכום חודשי: מה למדנו החודש" };
   // simple tasks go to Gemini's free tier, deep ones to Claude with credits; the management may move any of them (same table in site/functions/ai)
-  var AI_ROUTES = { tags: "gemini", learn: "gemini", title: "gemini", flag: "gemini", chazara: "gemini", daf: "gemini", advise: "gemini", invite: "gemini", monthly: "gemini",
+  var AI_ROUTES = { tags: "gemini", learn: "gemini", title: "gemini", flag: "gemini", chazara: "gemini", daf: "gemini", advise: "gemini", invite: "gemini", monthly: "gemini", views: "gemini", chorus: "gemini", faces: "gemini", tsrc: "gemini", srcfind: "gemini",
     ask: "claude", post: "claude", summary: "claude", sheet: "claude", digest: "claude", dafdeep: "claude" };
   // the tasks that can also run by themselves; they never take private content
   var AI_AUTO = ["flag", "tags", "learn", "chazara", "advise", "monthly"];
   var GEMINI_DEFAULT = "gemini-3.5-flash-lite";
   function balance(id) { return (state.credits || {})[id || state.me] || 0; }
   // ---- credits at cost: every AI call is charged by what it actually costs, rounded up, plus a small margin ----
@@ -29,13 +29,16 @@
     b.routes = Object.assign({}, AI_ROUTES, b.routes || {});
     // gemini-3.6-flash allows only about 20 free calls a day; Flash-Lite about 500
     if (!b.geminiModel || (b.geminiModel === "gemini-3.6-flash" && !b.geminiPicked)) b.geminiModel = GEMINI_DEFAULT;
     return b;
   }
   // free = no credits are taken (Gemini's free tier, within its daily quota)
-  function freeAI(kind) { return billing().routes[kind] === "gemini" || engineGemini(kind); }
+  function freeAI(kind) { return billing().routes[kind] === "gemini" || engineGemini(kind) || triageOn(kind); }
+  // the representative's message (Moshe 18.11.2026): Gemini decides per request, and the strong (paid) model only after the member's "כן"
+  // (site/functions/ai, settings.ai.triage); the site decides which model, not the member
+  function triageOn(kind) { return kind === "post" && aiCfg().triage !== false && billing().routes.post === "claude"; }
   // a member may send any question to Gemini instead of Claude: no credits, but Gemini's daily limits. The choice is the member's own
   // (prefs.aiEngine, kept with the profile) and the server honors it only downward, to Gemini, within the free quota (site/functions/ai, body.engine)
   var DEEP_KINDS = ["ask", "post", "summary", "sheet", "digest", "dafdeep"];
   function myEngine() { var p = state.prefs && state.prefs[state.me]; return p && p.aiEngine === "gemini" ? "gemini" : "claude"; }
   function engineGemini(kind) { var b = billing(); return DEEP_KINDS.indexOf(kind) !== -1 && b.routes[kind] === "claude" && b.memberGemini !== false && myEngine() === "gemini"; }
   function setEngine(v, after) {
@@ -153,13 +156,18 @@
   function refreshPool(force) {
     if (!LIVE || (!force && ui.poolAt && Date.now() - ui.poolAt < 30000)) return;
     ui.poolAt = Date.now();
     var c = window.LADAAT_DB.client;
     (isAdmin() ? c.from("credit_pool").select("*").maybeSingle().then(function (r) { return r.data ? { credits: r.data.credits, last: r.data.last_topup } : null; })
       : c.rpc("credit_pool_left").then(function (r) { return r.data == null ? null : { credits: r.data, last: 0 }; }))
-      .then(function (p) { ui.pool = p; render(); });
+      .then(function (p) {
+        // the credits page is built once per visit (renderMain keeps it): when the answer turns "sold out" on or off, it is built again
+        var out = function (x) { return !!x && x.credits < CREDIT_PACKS[0][0]; };
+        if (out(p) !== out(ui.pool)) ui.creditsEl = null;
+        ui.pool = p; render();
+      }, function () {});
   }
   function poolLow(p) { return p && p.last > 0 && p.credits < p.last * 0.2; }
   function paypalId() { return (window.LADAAT_CONFIG || {}).paypalClientId || ""; }
   // the buyer pays PayPal's fee on top (4.01% + 1.42 ₪, VAT included), so the full package price reaches the beit midrash.
   // The server charges by the same formula (withFee in site/functions/paypal); change both together
   function payTotal(ils) { return Math.ceil((ils + 1.42) / (1 - 0.0401) * 100) / 100; }
@@ -186,25 +194,26 @@
       window.paypal.Buttons({
         style: { label: "pay", height: 40 },
         createOrder: function () { return payServer({ action: "create", ils: chosen()[1] }).then(function (d) { return d.id; }); },
         onApprove: function (data) {
           return payServer({ action: "capture", orderID: data.orderID }).then(function (d) {
             state.credits[state.me] = d.balance;
-            (state.purchases = state.purchases || []).push({ user: state.me, amount: d.credits, nis: chosen()[1], ts: Date.now() });
+            // the sum the server charged for, not the package on screen now (the member may have picked another while PayPal's window was open)
+            (state.purchases = state.purchases || []).push({ user: state.me, amount: d.credits, nis: Math.round(d.credits * billing().agorot) / 100, ts: Date.now() });
             render(); toast("תודה, נוספו " + d.credits + " קרדיטים");
           });
         },
         onCancel: function () { toast("התשלום בוטל, לא חויבת"); },
         onError: function (e) { toast(calmErr(e, "paypal", "התשלום לא הצליח. נסה שוב בעוד רגע; אם ירד כסף מהחשבון, כתוב להנהלה.")); }
       }).render(box);
     }).catch(function () { box.textContent = "לא הצלחנו לטעון את PayPal. ייתכן שהסינון חוסם אותו; נסה שוב מאוחר יותר."; });
   }
 
   // ---------- "סיור": credits and the AI, step by step; opens by itself the first time a member opens the credits panel, and from its link ----------
   function aiTourModal(m) {
-    var b = billing(), c = aiCfg(), per = (c.limits && c.limits.perMember) || 15, credit = b.agorot === 1 ? "אגורה אחת" : b.agorot + " אגורות";
+    var b = billing(), c = aiCfg(), per = memberCap() || 15, credit = b.agorot === 1 ? "אגורה אחת" : b.agorot + " אגורות";
     var step = m.step || 0;
     var routeFree = function (k) { return b.routes[k] === "gemini"; };
     var uses = [
       ["ask", "שאלה", "שואלים בחלונית העוזר על הדיון או השיחה הפתוחים: הבהרה, מקורות, עמדות הצדדים."],
       ["summary", "סיכום", "מסכם דיון ארוך, או מכין את מפת העמדות שלו: מה העמדות, מה המקורות, ומה נשאר פתוח."],
       ["post", "כתיבה בשרשור", "מבקשים מהנציג לכתוב הודעה בדיון עצמו, בשמו, כשרוצים שכולם יראו את התשובה."],
@@ -307,13 +316,13 @@
         h("button", { class: "back", type: "button", onclick: function () { go("__home"); } }, "לבית המדרש"),
         h("h2", { text: "קרדיטים" })),
       h("div", { class: "credits-sheet" },
       h("div", { class: "credits-head" },
         h("div", null,
           h("h3", { text: "קרדיטים לעוזר ה-AI" }),
-          h("p", { text: "קרדיט שווה " + b.agorot + " אגורות. כל פעולה מחויבת לפי מה שעלתה בפועל, בלי רווח, ועוד " + marginPct() + "% שמכסים מע״מ, שער דולר ועיגול. הקרדיטים אישיים." }),
+          h("p", { text: "קרדיט שווה " + (b.agorot === 1 ? "אגורה אחת" : b.agorot + " אגורות") + ". כל פעולה מחויבת לפי מה שעלתה בפועל, בלי רווח, ועוד " + marginPct() + "% שמכסים מע״מ, שער דולר ועיגול. הקרדיטים אישיים." }),
           h("button", { class: "act credits-guide", type: "button", onclick: function () { closeModal(); openAiTour(); } }, "סיור: מה חינם, מה בקרדיטים, ולמה כל אפשרות")),
         h("div", { class: "credits-balance" }, h("span", { text: "היתרה שלך" }), h("b", { text: String(balance()) }), h("small", { text: "קרדיטים" }))),
       m.need ? h("p", { class: "credits-need", text: "אין לך מספיק קרדיטים ל" + PRICE_LABEL[m.need] + ". פעולה כזו עולה בדרך כלל כ-" + price(m.need) + " קרדיטים, ויש לך " + balance() + "." }) : null,
       h("h4", { text: "רכישת קרדיטים" }),
       soldOut ? h("p", { class: "credits-need", text: "הקרדיטים אזלו זמנית, המנהל יחדש בקרוב." }) : null,
       soldOut ? null : h("div", { class: "packs" }, packs.map(function (p, i) {
