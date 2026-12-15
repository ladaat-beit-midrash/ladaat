Below is the diff of the last 7 days for site/src/js/12-monthly.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/12-monthly.js b/site/src/js/12-monthly.js
index da90f2d..c97eece 100644
--- a/site/src/js/12-monthly.js
+++ b/site/src/js/12-monthly.js
@@ -7,13 +7,13 @@
     if (MONTHLY.list) return;
     MONTHLY.list = [];
     var db = window.LADAAT_DB.client;
     var read = function () {
       return db.from("monthly_digests").select("period, data, hidden").order("period", { ascending: false }).limit(24).then(function (r) {
         MONTHLY.list = (r && r.data) || []; renderMain();
-      }, function () {});
+      }, function () { if (MONTHLY.list && !MONTHLY.list.length) MONTHLY.list = null; });   // a failed first read is tried again on the next drawing
     };
     // after the first read, the server is asked once per visit: it keeps Hebrew months ("5787-02") and returns the stored summary cheaply when it exists
     read().then(function () {
       if (MONTHLY.asked) return;
       MONTHLY.asked = true;
       window.LADAAT_DB.ai({ kind: "monthly" }).then(function (r) { if (r && r.data) read(); }, function () {});
@@ -130,12 +130,19 @@
       monthlyTopics(d.topics),
       monthVoices(row),
       mindHeartEl(row),
       MONTHLY.open && (d.links || edit) ? h("div", { class: "mo-links" },
         h("span", { class: "mo-sub", text: "הקווים המחברים" }),
         edit ? field("links", d.links, 4) : h("p", { text: d.links })) : null,
+      // "גשר בין החודשים" (Moshe 15.11.2026): a line that ties this month to a discussion of last month, with the way to both
+      MONTHLY.open && d.bridge && d.bridge.text && !edit ? h("div", { class: "mo-links mo-bridge" },
+        h("span", { class: "mo-sub", text: "גשר בין החודשים" + (d.bridge.prevName ? " · מ" + d.bridge.prevName : "") }),
+        h("p", { text: d.bridge.text }),
+        h("div", { class: "row", style: "gap:10px;flex-wrap:wrap" }, (d.bridge.past || []).concat(d.bridge.now || []).filter(function (id, i, a) { return a.indexOf(id) === i; }).map(function (id) {
+          var th = thread(id); return th ? h("button", { class: "act", type: "button", onclick: function () { go(th.spaceId, th.id); } }, th.title) : null;
+        }))) : null,
       MONTHLY.open && d.faith && d.faith.length ? h("div", { class: "mo-faith" },
         h("span", { class: "mo-sub", text: "בסוגיות האמונה, מן הפורום הכללי" }),
         monthlyTopics(d.faith, "mo-small")) : null,
       MONTH_FORUMS ? monthlyForums(row.period) : null,
       h("div", { class: "row mo-foot" },
         // a quiet outlined button with a small chevron (it turns when the summary is open), the count beside it in small muted type
