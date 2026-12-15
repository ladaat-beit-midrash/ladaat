Below is the diff of the last 7 days for site/src/js/40-chag-pop.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/40-chag-pop.js b/site/src/js/40-chag-pop.js
new file mode 100644
index 0000000..ad3e86c
--- /dev/null
+++ b/site/src/js/40-chag-pop.js
@@ -0,0 +1,67 @@
+  // ---------- "הלכות חג בחג" (the idea of אליהו כץ; Moshe approved 20.11.2026) ----------
+  // In the three weeks before a holiday a small window floats at the bottom right, once for each member for each holiday:
+  // "״הלכות חג בחג״ · חנוכה בעוד 14 יום. ברצונך לכתוב בנושא?". "לכתוב לחג" opens a new discussion with the holiday's tag; "לא עכשיו" closes.
+  // The date comes from the Hebrew calendar of the browser (Intl, he-u-ca-hebrew), with no outside service. Seen once shown (prefs.chagSeen),
+  // whatever is clicked. Never on Shabbat or Yom Tov (quietNow), never over another window, the tour or writing, never on the demo site.
+  var CHAG_DAYS = 21;
+  var CHAG_LIST = [["Tishri", 1, "ראש השנה"], ["Tishri", 10, "יום הכיפורים"], ["Tishri", 15, "סוכות"], ["Tishri", 22, "שמחת תורה"],
+    ["Kislev", 25, "חנוכה"], ["Shevat", 15, "ט״ו בשבט"], ["Adar", 14, "פורים"], ["Adar II", 14, "פורים"], ["Nisan", 15, "פסח"],
+    ["Iyar", 18, "ל״ג בעומר"], ["Sivan", 6, "שבועות"], ["Av", 9, "תשעה באב"]];
+  var CHAG_FMT = null;
+  // the next holiday within the window, or null. It begins the evening before, so the count is to that evening; on the day itself it is not offered
+  function chagNext(now) {
+    try { CHAG_FMT = CHAG_FMT || new Intl.DateTimeFormat("en-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return null; }
+    var day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
+    for (var i = 1; i <= CHAG_DAYS; i++) {
+      var d = new Date(day.getFullYear(), day.getMonth(), day.getDate() + i);
+      var parts = CHAG_FMT.formatToParts(d), dd = 0, mm = "", yy = "";
+      parts.forEach(function (x) { if (x.type === "day") dd = +x.value; else if (x.type === "month") mm = x.value; else if (x.type === "year") yy = x.value; });
+      for (var k = 0; k < CHAG_LIST.length; k++) if (CHAG_LIST[k][0] === mm && CHAG_LIST[k][1] === dd)
+        return { name: CHAG_LIST[k][2], days: i - 1, key: CHAG_LIST[k][2] + " " + yy };
+    }
+    return null;
+  }
+  function chagWhen(c) { return c.days === 0 ? "הערב" : c.days === 1 ? "מחר" : "בעוד " + c.days + " יום"; }
+  var CHAG_POP = { el: null, t: 0, done: false };
+  function chagDue() {
+    if (CHAG_POP.done || CHAG_POP.el || !state || !state.me || DEMO_SITE || !me() || me().removed) return null;
+    if (ui.modal || ui.tour != null || document.hidden || writingNow() || quietNow()) return null;
+    var c = chagNext(new Date());
+    if (!c) { CHAG_POP.done = true; return null; }
+    if (prefsOf(state.me).chagSeen === c.key) { CHAG_POP.done = true; return null; }
+    return c;
+  }
+  function chagClose() {
+    var el = CHAG_POP.el; CHAG_POP.el = null; CHAG_POP.done = true;
+    if (el) { el.classList.add("out"); setTimeout(function () { el.remove(); }, 220); }
+  }
+  // "לכתוב לחג": the general forum's form, a discussion, with the holiday's tag (or "מועדים" when that tag is not in the list)
+  function chagWrite(c) {
+    var tag = state.categories.indexOf(c.name) !== -1 ? c.name : state.categories.indexOf("מועדים") !== -1 ? "מועדים" : null;
+    var mid = "nt-meta-general", m = {};
+    try { m = JSON.parse(ui.drafts[mid] || "{}") || {}; } catch (e) { m = {}; }
+    m.kind = "thread";
+    if (tag && (m.tags || []).indexOf(tag) === -1) m.tags = (m.tags || []).concat(tag);
+    ui.drafts[mid] = JSON.stringify(m); saveSoon();
+    ui.pubSpace = "general"; ui.newKind = "thread"; ui.pubDest = "open"; ui.pubSub = null;
+    chagClose(); go("__publish"); toTop();
+  }
+  function chagShow(c) {
+    prefsOf(state.me).chagSeen = c.key; save();
+    var el = h("div", { class: "chag-pop", role: "dialog", "aria-label": "הלכות חג בחג" },
+      h("button", { class: "cp-x", type: "button", "aria-label": "סגירה", onclick: chagClose }, icon("close")),
+      h("p", { class: "cp-title" }, "״הלכות חג בחג״", h("span", { class: "cp-orn", "aria-hidden": "true", text: "❦" })),
+      h("p", { class: "cp-text" }, c.name + " ", h("span", { class: "cp-when", text: chagWhen(c) + "." }), " ברצונך לכתוב בנושא?"),
+      h("div", { class: "cp-acts" },
+        h("button", { class: "btn quiet sm", type: "button", onclick: chagClose }, "לא עכשיו"),
+        h("button", { class: "btn btn-main sm", type: "button", onclick: function () { chagWrite(c); } }, "לכתוב לחג")));
+    el.addEventListener("keydown", function (e) { if (e.key === "Escape") chagClose(); });
+    document.body.appendChild(el);
+    CHAG_POP.el = el;
+  }
+  // asked quietly every half minute, from a minute after the page opens, until it was shown or is not due this time
+  function chagTick() {
+    if (CHAG_POP.done) { clearInterval(CHAG_POP.t); return; }
+    try { var c = chagDue(); if (c) chagShow(c); } catch (e) { CHAG_POP.done = true; clearInterval(CHAG_POP.t); }
+  }
+  setTimeout(function () { chagTick(); CHAG_POP.t = setInterval(chagTick, 30000); }, 60000);
