Below is the diff of the last 7 days for site/src/js/41-open-questions.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/41-open-questions.js b/site/src/js/41-open-questions.js
new file mode 100644
index 0000000..4e9ecc1
--- /dev/null
+++ b/site/src/js/41-open-questions.js
@@ -0,0 +1,48 @@
+  // ---------- "שאלות פתוחות" (an idea of עוזר AI, 18.11; Moshe approved with the AI, 22.11.2026; update-218) ----------
+  // A discussion of the open forum that 5 different members wrote in, 2 of them in the last week, is read once a day by the free Gemini
+  // (on the server): is the question still open, or was a decision reached? Where it is open, the list shows a quiet "שאלה פתוחה" after the
+  // title, and the side bar's topics begin with "שאלות פתוחות", which gathers them. The mark leaves by itself after a quiet week.
+  // On the demonstration the rule alone decides (there is no server to ask).
+  var OQ_NAME = "שאלות פתוחות", OQ_WRITERS = 5, OQ_RECENT = 2, OQ_DAYS = 7;
+  var OQ = { map: null, at: 0, busy: false };
+  function oqLoad() {
+    if (!LIVE || OQ.busy || (OQ.at && Date.now() - OQ.at < 10 * 60000) || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
+    OQ.busy = true;
+    window.LADAAT_DB.client.from("open_questions").select("thread_id, is_open").eq("is_open", true).then(function (r) {
+      OQ.busy = false; OQ.at = Date.now();
+      if (!r || r.error) return;
+      var m = {}; (r.data || []).forEach(function (x) { m[x.thread_id] = true; });
+      var had = JSON.stringify(OQ.map || {}); OQ.map = m;
+      if (had !== JSON.stringify(m)) render();
+    }, function () { OQ.busy = false; OQ.at = Date.now(); });
+  }
+  // the place: a discussion of the open forum, not pinned, not an article; never a married-only or closed place
+  function oqPlace(t) {
+    var s = space(t.spaceId);
+    if (!(s && s.public && s.kind === "forum" && s.id !== "proposals" && !s.married && !s.circle && !t.pinned && (t.kind || "thread") === "thread" && !t.deleted)) return false;
+    return !(t.tags || []).some(function (g) { return (state.tagMarried || {})[g] || (state.tagRestricted || {})[g]; });
+  }
+  function oqRule(t) {
+    var since = Date.now() - OQ_DAYS * DAY, all = {}, recent = {};
+    t.posts.forEach(function (p) { if (p.deleted || p.author === AI || !p.author) return; all[p.author] = 1; if (p.ts >= since) recent[p.author] = 1; });
+    return Object.keys(all).length >= OQ_WRITERS && Object.keys(recent).length >= OQ_RECENT;
+  }
+  function isOpenQ(t) {
+    if (!t || !oqPlace(t)) return false;
+    if (!LIVE) return oqRule(t);
+    oqLoad();
+    // the server's verdict, while the discussion is still alive (a quiet week takes the mark off)
+    return !!(OQ.map && OQ.map[t.id]) && lastTs(t) >= Date.now() - OQ_DAYS * DAY;
+  }
+  function openQThreads() { return visibleThreads().filter(isOpenQ); }
+  function oqMark(t) {
+    return isOpenQ(t) ? h("span", { class: "oq-mark", title: "כמה חברים כותבים כאן, והשאלה עוד לא הוכרעה", text: "שאלה פתוחה" }) : null;
+  }
+  // the first line of the side bar's topics, only while there is an open question
+  function oqSideItem() {
+    var n = openQThreads().length;
+    if (!n) return null;
+    return h("li", null, h("button", { class: "navitem", type: "button", title: "דיונים שכמה חברים כותבים בהם, והשאלה בהם עוד לא הוכרעה", "aria-current": ui.space === "__topics" && ui.tag === OQ_NAME ? "true" : "false",
+      onclick: function () { openTopic(OQ_NAME); } }, h("span", { class: "glyph mk-oq", "aria-hidden": "true", text: "?" }), h("span", { class: "nm", text: OQ_NAME }),
+      h("span", { class: "ct", title: n === 1 ? "דיון אחד" : n + " דיונים", text: String(n) })));
+  }
