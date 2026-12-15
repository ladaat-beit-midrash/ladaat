Below is the diff of the last 7 days for site/src/js/22-advisor-tracks.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/22-advisor-tracks.js b/site/src/js/22-advisor-tracks.js
index 6bb1395..7d3628c 100644
--- a/site/src/js/22-advisor-tracks.js
+++ b/site/src/js/22-advisor-tracks.js
@@ -17,13 +17,13 @@
     var unanswered = openThreads.filter(function (t) {
       var live = t.posts.filter(function (p) { return !p.deleted; });
       return live.length === 1 && t.ts < now - 2 * DAY && t.ts > now - 60 * DAY;
     }).map(function (t) { return { id: t.id, title: t.title, days: Math.round((now - t.ts) / DAY), tags: t.tags || [] }; });
     var last = {};
     state.spaces.forEach(function (s) { itemsOfSpace(s).forEach(function (p) { last[p.author] = Math.max(last[p.author] || 0, p.ts); }); });
-    var inactive = state.users.filter(function (u) { return (last[u.id] || 0) < now - 21 * DAY; }).map(function (u) { return u.id; });
+    var inactive = state.users.filter(function (u) { return u.id !== AI && u.id !== TEST_ACCOUNT && (last[u.id] || 0) < now - 21 * DAY; }).map(function (u) { return u.id; });
     var popular = openThreads.map(function (t) { return { id: t.id, title: t.title, pinned: !!t.pinned, tags: t.tags || [], n: t.posts.filter(function (p) { return p.ts >= now - 14 * DAY; }).length }; })
       .filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 8);
     var untagged = openThreads.filter(function (t) { return !(t.tags || []).length; }).slice(0, 15).map(function (t) { return { id: t.id, title: t.title }; });
     var errs = {};
     (state.clientErrors || []).filter(function (e) { return e.ts >= week; }).forEach(function (e) { var k = snippet(e.message, 150); errs[k] = (errs[k] || 0) + 1; });
     return { forums: forums, unanswered: unanswered, inactive: inactive, popular: popular, untagged: untagged,
@@ -55,12 +55,14 @@
       "שרשורים בלי תגית: " + (st.untagged.map(function (t) { return "[" + t.id + "] " + t.title; }).join("; ") || "אין") + "\n\n" +
       "חברים שלא כתבו 3 שבועות: " + (inactiveLabels.join(", ") || "אין") + " (מתוך " + state.users.length + " חברים)\n\n" +
       "הגדרות נוכחיות: allowPublic=" + !!aiCfg().allowPublic + ", auto:flag=" + aiAuto("flag") + ", auto:tags=" + aiAuto("tags") + ", auto:chazara=" + aiAuto("chazara") + "\n\n" +
       "שגיאות שהאתר נתקל בהן השבוע אצל חברים: " + (st.errors.map(function (e) { return e.message + " (" + e.n + " פעמים)"; }).join("; ") || "אין");
     var mask = Object.assign({}, aiMask || {}), byLabel = {};
     Object.keys(mask).forEach(function (id) { byLabel[mask[id]] = id; });
+    // names not masked (maskNames off): the model answers with the names themselves
+    if (!aiMask) st.inactive.forEach(function (id) { var n = user(id).name; if (n) byLabel[n] = id; });
     var names = {}; Object.keys(mask).forEach(function (id) { names[mask[id]] = user(id).name; });
     var plain = function (s) { return Object.keys(names).length ? unmaskText(s, names) : String(s || ""); };
     ui.advising = true; if (!quiet) renderMain();
     aiSend(open, false);
     sample.json(prompt, { cache: false })
       .then(function (res) {
@@ -121,20 +123,20 @@
       return h("li", null,
         h("span", { class: "scope", text: ADVICE_KINDS[a.kind] + " · " + dfmt.format(a.ts) + (open ? "" : " · " + STATUS[a.status] + (a.by ? " ע״י " + user(a.by).name : "")) }),
         h("b", { text: a.title }),
         a.why ? h("small", { text: "למה: " + a.why }) : null,
         act ? h("small", { text: "מה ייעשה: " + act }) : fwd && open ? h("small", { text: "מה ייעשה: ההצעה תועבר למנהל, שיעביר אותה למחלקה המתאימה. שום דבר באתר לא משתנה עכשיו." }) : null,
         open ? h("div", { class: "row end" },
-          h("button", { class: "btn quiet sm", type: "button", onclick: function () { a.status = "dismissed"; a.by = state.me; a.decided = Date.now(); adminLog("דחה את הצעת היועץ: " + a.title); save(); render(); } }, "לדחות"),
-          h("button", { class: "btn sm", type: "button", onclick: function () { adviceDo(a); } }, "לבצע")) : null);
+          h("button", { class: "act", type: "button", onclick: function () { a.status = "dismissed"; a.by = state.me; a.decided = Date.now(); adminLog("דחה את הצעת היועץ: " + a.title); save(); render(); } }, icon("close"), "לדחות"),
+          h("button", { class: "act", type: "button", onclick: function () { adviceDo(a); } }, icon("tick"), "לבצע")) : null);
     }
     return h("div", { class: "main" },
       h("div", { class: "head" },
         h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
         h("h2", { text: "יועץ ה-AI" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" }), h("span", { class: "spacer" }),
-        aiUse("advise", null) ? h("button", { class: "btn ai sm", type: "button", disabled: !!ui.advising, onclick: function () { runAdvisor(false); } }, ui.advising ? "סוקר…" : "✦ סקירה עכשיו") : null),
+        aiUse("advise", null) ? h("button", { class: "btn quiet sm ai-ask", type: "button", disabled: !!ui.advising, onclick: function () { runAdvisor(false); } }, ui.advising ? "סוקר…" : "✦ סקירה עכשיו") : null),
       h("h3", { class: "disc-head", text: "היועץ החכם · הצעות לשיפור בית המדרש" }),
       h("p", { class: "legend", text: "פעם בשבוע (לא בשבת ובחג) היועץ סוקר את הפורומים הפתוחים: פעילות, שרשורים שלא נענו, חברים שלא השתתפו לאחרונה, נושאים חמים ושגיאות באתר. השמות נשלחים בכינויים. הצעה פשוטה מתבצעת בלחיצה אחת; הצעה לעיצוב או לקוד נרשמת ומועברת למנהל. היועץ לא משנה דבר באתר בעצמו." }),
       h("div", { class: "panel" }, h("h4", null, "ממתינות להחלטה (" + waiting.length + ")"),
         waiting.length ? h("ul", { class: "guides props", style: "padding:0 16px 16px" }, waiting.map(function (a) { return item(a, true); }))
           : h("div", { class: "empty", text: "אין הצעות ממתינות." })),
       Object.keys(errs).length ? h("div", { class: "panel" }, h("h4", null, "שגיאות באתר בשבוע האחרון"),
@@ -456,13 +458,13 @@
   function aiError(e) {
     return e && e.code === "rate_limited" ? e.message || "העוזר עמוס כרגע. נסה שוב בעוד דקה."
       : e && (e.code === "member_cap" || e.code === "month_cap" || e.code === "needs_consent" || e.code === "off") ? e.message
       : e && e.code === "not_granted" ? "לא ניתנה הרשאה לעוזר ה-AI בדף הזה."
       : e && e.code === "invalid_json" ? "התשובה לא הגיעה בפורמט הנכון. נסה שוב."
       : e && e.code === "no_credits" ? "אין מספיק קרדיטים. אפשר לקנות בדף הקרדיטים."
-      : e && (e.code === "free_quota" || e.code === "not_configured") ? e.message
+      : e && (e.code === "free_quota" || e.code === "not_configured" || e.code === "model_day" || e.code === "too_big" || e.code === "private_chat" || e.code === "voice_empty") ? e.message
       : "לא הצלחתי לענות כרגע. נסה שוב בעוד רגע.";
   }
   function needSample() {
     if (sample) return true;
     toast(DEMO_SITE ? "באתר ההדגמה העוזר לא עונה. באתר עצמו הוא עונה לחברי בית המדרש." : "עוזר ה-AI לא זמין כרגע. נסה שוב בעוד רגע.");
     return false;
