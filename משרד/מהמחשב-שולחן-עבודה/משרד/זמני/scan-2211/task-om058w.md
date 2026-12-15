Below is the diff of the last 7 days for site/src/js/26b-admin-mail-ledger.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/26b-admin-mail-ledger.js b/site/src/js/26b-admin-mail-ledger.js
index d3312fe..0ef5eda 100644
--- a/site/src/js/26b-admin-mail-ledger.js
+++ b/site/src/js/26b-admin-mail-ledger.js
@@ -48,21 +48,21 @@
         h("div", { class: "panel" }, h("div", { style: "padding:16px;display:flex;flex-direction:column;gap:12px" },
           h("b", { text: "המייל ייצא ל-" + r.count + " נמענים" }),
           chk && chk.error ? h("p", { class: "err", text: chk.error }) : chk ? h("p", { class: "where", text: "אחרי השליחה יישארו להיום " + (chk.remaining - r.count < 0 ? 0 : chk.remaining - r.count) + " מיילים מהמכסה היומית (" + chk.remaining + " פנויים עכשיו)." }) : h("p", { class: "where", text: "בודק את המכסה…" }),
           noticePreview(n.subject.trim(), n.text),
           n.msg ? h("p", { class: "err", text: n.msg }) : null,
           h("div", { class: "row" },
-            h("button", { class: "btn", type: "button", disabled: n.busy || !chk || !!chk.error, onclick: function () {
+            h("button", { class: "btn quiet sm", type: "button", disabled: n.busy || !chk || !!chk.error, onclick: function () {
               n.busy = true; n.msg = ""; renderMain();
               window.LADAAT_DB.sendNotice({ send: true, subject: n.subject.trim(), text: n.text.trim(), members: r.ids, extra: r.free }).then(function (d) {
                 n.busy = false; n.done = d; renderMain();
               }, function (e) { n.busy = false; n.msg = e.message || "השליחה לא הצליחה."; renderMain(); });
             } }, n.busy ? "שולח…" : "אישור ושליחה ל-" + r.count + " נמענים"),
             h("button", { class: "btn quiet", type: "button", disabled: n.busy, onclick: function () { n.step = "edit"; n.msg = ""; renderMain(); } }, "חזרה לעריכה")))));
     }
-    var members = state.users.filter(function (u) { return u.id !== AI && NOTICE_EMAIL.test(String(u.email || "").trim()); }).sort(function (a, b) { return a.name.localeCompare(b.name, "he"); });
+    var members = state.users.filter(function (u) { return u.id !== AI && !u.removed && NOTICE_EMAIL.test(String(u.email || "").trim()); }).sort(function (a, b) { return a.name.localeCompare(b.name, "he"); });
     var counter = h("span", { class: "where", text: "" });
     function recount() { readFields(); var rr = noticeRecipients(n); counter.textContent = rr.count + " נמענים" + (rr.bad.length ? " · כתובת לא תקינה: " + rr.bad.slice(0, 3).join(", ") : ""); }
     var list = h("ul", { class: "inv-list", style: "max-height:280px;overflow:auto" }, members.map(function (u) {
       return h("li", null, h("label", { class: "pref", style: "flex:1" },
         h("input", { type: "checkbox", checked: !!n.sel[u.id], "data-m": u.id, onchange: function (e) { n.sel[u.id] = e.target.checked; recount(); } }),
         h("span", null, u.name, " ", h("small", { dir: "ltr", text: u.email }))));
@@ -81,13 +81,13 @@
         list,
         h("label", { class: "field", for: "nt-extra" }, "כתובות נוספות (לא חובה, מופרדות בפסיק או בשורה חדשה)", ext),
         h("label", { class: "field", for: "nt-subject" }, "נושא", subj),
         h("label", { class: "field", for: "nt-text" }, "תוכן", txt),
         n.msg ? h("p", { class: "err", text: n.msg }) : null,
         h("div", { class: "row" }, counter, h("span", { class: "spacer" }),
-          h("button", { class: "btn", type: "button", onclick: function () {
+          h("button", { class: "btn quiet sm", type: "button", onclick: function () {
             readFields(); var rr = noticeRecipients(n);
             if (rr.bad.length) { n.msg = "כתובת לא תקינה: " + rr.bad.slice(0, 3).join(", "); renderMain(); return; }
             if (!rr.count) { n.msg = "בחר נמענים."; renderMain(); return; }
             if (!n.subject.trim() || !n.text.trim()) { n.msg = "צריך נושא וגם תוכן."; renderMain(); return; }
             n.msg = ""; n.step = "confirm"; n.check = null; renderMain();
             window.LADAAT_DB.sendNotice({ send: false, subject: n.subject.trim(), text: n.text.trim(), members: rr.ids, extra: rr.free }).then(function (d) {
@@ -180,13 +180,13 @@
         })),
         h("form", { class: "row", style: "padding:0 16px 16px", onsubmit: function (e) {
           e.preventDefault(); var v = addIn.value.trim().replace(/^#/, "");
           if (!v) return;
           if (state.categories.indexOf(v) !== -1) { toast("כבר יש תגית בשם הזה"); return; }
           state.categories.push(v); adminLog("הוסיף את התגית ״" + v + "״"); save(); render(); toast("התגית נוספה");
-        } }, addIn, h("button", { class: "btn sm", type: "submit" }, "הוספת תגית"))));
+        } }, addIn, h("button", { class: "btn quiet sm", type: "submit" }, "הוספת תגית"))));
   }
   function nis(v) { return (Math.round(v * 100) / 100).toFixed(2) + " ₪"; }
   function renderLedger() {
     var L = ledger(), b = billing(), r = rate();
     var ratio = L.cost > 0 ? L.collected / L.cost : null;
     var ok = L.surplus >= 0;
@@ -288,29 +288,29 @@
       h("div", { class: "head" },
         h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
         h("h2", { text: "קופת הקרדיטים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
       h("div", { class: "ledger-status " + (ok ? "ok" : "bad") },
         h("b", { text: ok ? "הקופה מאוזנת" : "הקופה בחוסר" }),
         h("span", { text: ratio == null ? "עדיין לא היה שימוש בעוזר." : "על כל שקל שבית המדרש שילם על AI נגבו מהחברים " + ratio.toFixed(2) + " ₪. כל פעולה מחויבת לפחות בעלותה ועוד " + marginPct() + "%, מעוגל כלפי מעלה, כך שהקופה לא יכולה להיכנס להפסד. אם הגבייה מתקרבת לעלות, המרווח עולה מעצמו." })),
-      pricesStale() ? h("p", { class: "credits-need", text: "המחירים לא נבדקו מאז " + dfmt.format(b.checked) + ". בדוק את מחירי אנתרופיק ואת שער הדולר, עדכנו ולחצו ״המחירים נבדקו היום״." }) : null,
+      pricesStale() ? h("p", { class: "credits-need", text: "המחירים לא נבדקו מאז " + dfmt.format(b.checked) + ". בדוק את מחירי אנתרופיק ואת שער הדולר, עדכן ולחץ ״המחירים נבדקו היום״." }) : null,
       h("div", { class: "stats" },
         stat(nis(L.paid), "שילמו החברים על קרדיטים"),
         stat(nis(L.cost), "שילם בית המדרש על AI בפועל"),
         stat(nis(L.surplus), "מרווח הביטחון שנצבר"),
         stat(nis(L.owed), "קרדיטים שנקנו ועוד לא נוצלו"),
         L.debt ? stat(nis(L.debt), "יתרות שליליות, ייגבו ברכישה הבאה") : null),
       h("div", { class: "panel" }, h("h4", null, "מכסת הקרדיטים"),
         h("form", { class: "main", style: "gap:12px;padding:0 16px 16px", onsubmit: addPool },
-          pl && pl.credits <= 0 ? h("p", { class: "credits-need", text: "המכסה אזלה: החברים לא יכולים לקנות קרדיטים עד שתוסיפו." }) :
+          pl && pl.credits <= 0 ? h("p", { class: "credits-need", text: "המכסה אזלה: החברים לא יכולים לקנות קרדיטים עד שתוסיף." }) :
           poolLow(pl) ? h("p", { class: "credits-need", text: "המכסה מתקרבת לסוף." }) : null,
           h("span", { class: "legend", text: pl ? "נשארו למכירה " + pl.credits + " קרדיטים (" + nis(pl.credits * b.agorot / 100) + ")." : "עדיין לא הוגדרה מכסה, ולכן המכירה לא מוגבלת. כדאי להגדיר אותה." }),
           h("div", { class: "row", style: "gap:12px;flex-wrap:wrap;align-items:end" },
             h("label", { class: "field", for: "pool-usd" }, "כמה דולר טענת באנתרופיק", poolUsd),
-            h("button", { class: "btn", type: "submit" }, "הוספה למכסה")),
-          h("span", { class: "legend", text: "כל דולר שנטען מוסיף כ-" + poolCredits(1) + " קרדיטים (לפי שער " + b.fx + " ₪ ומרווח " + marginPct() + "%). כל מכירה, ב-PayPal או ברישום ידני, יורדת מהמכסה, וכשהיא אוזלת החברים רואים ״הקרדיטים אזלו זמנית״ והנהלה מקבלת התראה." }),
-          h("span", { class: "legend", text: "מומלץ: באתר של אנתרופיק (Console › Billing) להפעיל טעינה אוטומטית (Auto reload), כדי שהיתרה שם לא תיגמר באמצע. את זה עושים שם, לא כאן." }))),
+            h("button", { class: "btn quiet sm", type: "submit" }, "הוספה למכסה")),
+          h("span", { class: "legend", text: "כל דולר שנטען מוסיף כ-" + poolCredits(1) + " קרדיטים (לפי שער " + b.fx + " ₪ ומרווח " + marginPct() + "%). כל מכירה, ב-PayPal או ברישום ידני, יורדת מהמכסה, וכשהיא אוזלת החברים רואים ״הקרדיטים אזלו זמנית״ וההנהלה מקבלת התראה." }),
+          h("span", { class: "legend", text: "מומלץ: באתר של אנתרופיק (Console, ואז Billing) להפעיל טעינה אוטומטית (Auto reload), כדי שהיתרה שם לא תיגמר באמצע. את זה עושים שם, לא כאן." }))),
       pp ? h("div", { class: "panel" }, h("h4", null, "החזר המקדמה"),
         h("div", { class: "prepay" + (ppLeft ? "" : " done") },
           h("div", { class: "prepay-nums" },
             h("div", null, h("b", { text: nis(pp.cost_ils) }), h("span", { text: "המקדמה ($" + pp.usd + " כולל מע״מ)" })),
             h("div", null, h("b", { text: nis(Math.min(ppGot, pp.cost_ils)) }), h("span", { text: "הוחזרו" })),
             h("div", null, h("b", { text: nis(ppLeft) }), h("span", { text: "נשארו" }))),
@@ -322,23 +322,23 @@
             h("div", null, h("b", { text: "$" + spent.toFixed(2) }), h("span", { text: "הוצאו החודש באנתרופיק" })),
             h("div", null, h("b", { text: cap ? "$" + cap : "ללא" }), h("span", { text: "התקרה" }))),
           cap ? h("div", { class: "prepay-track" }, h("i", { style: "width:" + Math.min(100, Math.round(spent / cap * 100)) + "%" })) : null,
           capHit ? h("p", { class: "credits-need", text: "התקרה הושגה: המשימות המעמיקות של העוזר נחות עד תחילת החודש הבא. המשימות הקצרות ממשיכות." }) : null,
           h("div", { class: "row", style: "gap:12px;flex-wrap:wrap;align-items:end" },
             h("label", { class: "field", for: "bill-cap" }, "תקרה חודשית בדולרים (0 = ללא תקרה)", capIn),
-            h("button", { class: "btn", type: "submit" }, "שמירת התקרה")),
+            h("button", { class: "btn quiet sm", type: "submit" }, "שמירת התקרה")),
           h("span", { class: "legend", text: "כשההוצאה החודשית באנתרופיק מגיעה לתקרה, המשימות המעמיקות (Claude) נעצרות עד ה-1 בחודש, והמשימות הקצרות (Gemini) ממשיכות כרגיל. כדאי לקבוע את אותה תקרה גם באתר של אנתרופיק, בעמוד Limits." }))),
       h("div", { class: "panel" }, h("h4", null, "רישום תשלום"),
         h("form", { class: "main", style: "gap:12px;padding:0 16px 16px", onsubmit: recordPay },
           h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
             h("label", { class: "field", for: "pay-who" }, "מי שילם", payWho),
             h("label", { class: "field", for: "pay-amt" }, "כמה (₪)", payAmt),
             h("label", { class: "field", for: "pay-how" }, "איך", payHow),
             h("label", { class: "field", for: "pay-note" }, "הערה", payNote)),
           h("span", { class: "legend", text: "כל שקל נותן " + Math.round(100 / b.agorot) + " קרדיטים. הקרדיטים נטענים לחבר מיד, והרישום נשמר ביומן הניהול. לתיקון טעות רושמים סכום שלילי." }),
-          h("div", { class: "row end" }, h("button", { class: "btn", type: "submit" }, "רישום התשלום"))),
+          h("div", { class: "row end" }, h("button", { class: "btn quiet sm", type: "submit" }, "רישום התשלום"))),
         h("div", { class: "main", style: "gap:12px;padding:0 16px 16px" },
           h("label", { class: "field", for: "pay-to" }, "לאן החברים מעבירים את התשלום (מוצג להם בדף הקרדיטים)", payTo),
           h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: savePayTo }, "שמירת פרטי התשלום")))),
       h("div", { class: "panel" }, h("h4", null, "תמחור"),
         h("div", { class: "main", style: "gap:12px;padding:0 16px 16px" },
           h("label", { class: "field", for: "bill-model" }, "המודל שהעוזר משתמש בו", modelSel),
@@ -349,13 +349,13 @@
             h("label", { class: "field", for: "bill-margin" }, "מרווח ביטחון (%, לפחות " + MIN_MARGIN + ")", marginIn),
             h("label", { class: "field", for: "bill-ag" }, "ערך קרדיט (אגורות)", agIn)),
           h("span", { class: "legend", text: "המחירים נבדקו לאחרונה: " + dfmt.format(b.checked) + ". בהמשך השרת יעדכן מעצמו כל יום את מחירי אנתרופיק ואת השער היציג של בנק ישראל, והעלות של כל פעולה תחושב לפי מספר הטוקנים המדויק שאנתרופיק מחזירה." }),
           h("span", { class: "legend", text: "כמה עולה כל פעולה לפי ההגדרות השמורות: " + Object.keys(PRICE_LABEL).map(function (k) { return PRICE_LABEL[k] + (freeAI(k) ? " חינם (Gemini)" : " כ-" + price(k)); }).join(" · ") }),
           h("div", { class: "row end" },
             h("button", { class: "btn quiet", type: "button", onclick: function () { saveRates(false); } }, "שמירה"),
-            h("button", { class: "btn", type: "button", onclick: function () { saveRates(true); } }, "המחירים נבדקו היום")))),
+            h("button", { class: "btn quiet sm", type: "button", onclick: function () { saveRates(true); } }, "המחירים נבדקו היום")))),
       h("div", { class: "panel" }, h("h4", null, "מי מבצע כל משימה"),
         h("div", { class: "main", style: "gap:12px;padding:0 16px 16px" },
           h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
             Object.keys(AI_ROUTES).map(function (k) {
               return h("label", { class: "field", for: "route-" + k }, PRICE_LABEL[k],
                 h("select", { id: "route-" + k }, [["gemini", "Gemini, במכסה החינמית"], ["claude", "Claude, בתשלום מהקרדיטים"]].map(function (o) {
@@ -366,13 +366,13 @@
           h("span", { class: "legend", text: "משימה שמסומנת Gemini לא עולה כלום ולא יורדת מהקרדיטים, אבל יש לה מכסה יומית. משימה שמסומנת Claude משולמת בקרדיטים של מי שביקש אותה. ההמלצה: הדברים הפשוטים ב-Gemini, והעמוקים ב-Claude." }),
           h("span", { class: "legend", text: "במכסה החינמית Google רשאית להשתמש במה שנשלח אליה לשיפור המוצרים שלה. לכן נשלחים רק הפורומים הפתוחים, ושמות החברים מוחלפים בכינויים. פורום או צ'אט פרטי נשלח רק אם החבר אישר זאת באותו רגע. את המכסות קובעים בהגדרות נציג ה-AI." }),
           h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: function () {
             Object.keys(AI_ROUTES).forEach(function (k) { b.routes[k] = document.getElementById("route-" + k).value; });
             var gm = document.getElementById("gemini-model").value.trim();
             if (/^[a-z0-9.\-]+$/.test(gm)) { b.geminiModel = gm; b.geminiPicked = true; }
-            (state.billingLog = state.billingLog || []).push({ ts: Date.now(), text: "ניתוב המשימות: " + Object.keys(AI_ROUTES).map(function (k) { return PRICE_LABEL[k] + " → " + (b.routes[k] === "gemini" ? b.geminiModel + " (חינם)" : "Claude"); }).join(", ") });
+            (state.billingLog = state.billingLog || []).push({ ts: Date.now(), text: "ניתוב המשימות: " + Object.keys(AI_ROUTES).map(function (k) { return PRICE_LABEL[k] + ": " + (b.routes[k] === "gemini" ? b.geminiModel + " (חינם)" : "Claude"); }).join(", ") });
             adminLog("עדכן מי מבצע כל משימה של העוזר"); save(); render(); toast("נשמר");
           } }, "שמירה")))),
       h("div", { class: "panel" }, h("h4", null, "לפי חבר"),
         h("table", { class: "price-table ledger-table" },
           h("thead", null, h("tr", null, ["חבר", "שילם", "קנה", "ניצל", "עלות בפועל", "יתרה"].map(function (x) { return h("th", { text: x }); }))),
           h("tbody", null, ids.map(function (id) {
@@ -469,9 +469,9 @@
     return h("form", { class: "modal search-modal", role: "dialog", "aria-modal": "true", "aria-label": "חיפוש", onsubmit: run },
       h("h3", { text: "חיפוש" }), h("div", { class: "qs-field" }, inp, kbd), list,
       // one quiet line (Moshe 12.11.2026: no clutter); what the full search covers waits in its tooltip
       h("p", { class: "qs-note", title: "חיפוש מלא עובר על כותרות, הודעות, מקורות ונושאים, רק במרחבים שאתה חבר בהם.", text: "חברים, מקומות וכותרות מופיעים תוך כדי הקלדה." }),
       h("div", { class: "row end" },
         h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
-        h("button", { class: "btn", type: "submit" }, "חיפוש")));
+        h("button", { class: "btn quiet sm", type: "submit" }, "חיפוש")));
   }
 
