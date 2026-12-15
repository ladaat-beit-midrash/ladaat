Below is the diff of the last 7 days for site/src/js/39-booklets.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/39-booklets.js b/site/src/js/39-booklets.js
new file mode 100644
index 0000000..d1f9c88
--- /dev/null
+++ b/site/src/js/39-booklets.js
@@ -0,0 +1,51 @@
+  // ---------- ״החוברות החודשיות״ (Moshe 19.11.2026; update-211.sql) ----------
+  // Once a month a small printed booklet: what was said in the open discussions of the Hebrew month that ended (site\tools\booklet).
+  // For members only: the table booklets and the private bucket "booklets" are read by members alone, and a booklet opens through a
+  // signed link that works for an hour (fileUrl), never a public address. A booklet still marked trial says so here and on the
+  // button in ״בית המדרש במבט״ (Moshe: ״מודל ניסיון״). The page opens from the address too: …#booklets (for the mail to the members).
+  var booklets = { rows: null, busy: false, failed: false, at: 0 };
+  function bookletsLoad(force) {
+    // once per ten minutes at most (each drawing of ״במבט״ asks; a failed load is not tried again in a loop)
+    if (!LIVE || booklets.busy || (!force && Date.now() - booklets.at < 600000)) return;
+    booklets.busy = true; booklets.at = Date.now();
+    var done = function () { booklets.busy = false; if (ui.space === "__booklets" || ui.space === "__glance") renderMain(); };
+    window.LADAAT_DB.client.from("booklets").select("id, month_name, line, path, pages, trial, created_at").order("id", { ascending: false })
+      .then(function (r) { if (r.error) booklets.failed = true; else { booklets.rows = r.data || []; booklets.failed = false; } done(); },
+        function () { booklets.failed = true; done(); });
+  }
+  // a booklet still on trial: is the newest one so? (the button in ״במבט״ says it only then)
+  function bookletsTrial() { return !LIVE || !!(booklets.rows && booklets.rows[0] && booklets.rows[0].trial); }
+  function bookletName(b) { return "חוברת חודש " + b.month_name; }
+  function bookletOpen(b, download) {
+    if (!LIVE) { toast("בגרסת ההדגמה אין קובץ. באתר עצמו החוברת נפתחת כאן"); return; }
+    // the tab opens at the click itself (a tab opened later, after the link arrives, is blocked by the browser), then gets the link
+    var w = download ? null : window.open("", "_blank");
+    var ref = "booklets:" + b.path;
+    var p = download ? window.LADAAT_DB.fileDownloadUrl(ref, "לדעת - " + b.month_name.replace(/["״]/g, "") + ".pdf") : window.LADAAT_DB.fileUrl(ref);
+    p.then(function (u) {
+      if (w) { try { w.opener = null; } catch (e) {} w.location.href = u; } else location.href = u;
+    }, function () { if (w) w.close(); toast("החוברת לא נפתחה. נסה שוב בעוד רגע"); });
+  }
+  function renderBooklets() {
+    bookletsLoad();
+    // the demo (no server) shows how the page looks, with one booklet that has no file
+    var rows = LIVE ? booklets.rows : [{ id: "5787-02", month_name: "חשוון תשפ״ז", line: "מאמר החודש ״אותיות שמחפשות מקום״, שבעה דיונים, ההקבלות שביניהם ומראי מקומות", pages: 24, trial: true }];
+    function row(b) {
+      return h("li", null, h("div", { class: "feed-row booklet-row" },
+        h("span", { class: "t" },
+          h("span", { class: "row", style: "gap:6px" }, h("b", { text: bookletName(b) }), b.trial ? h("span", { class: "chip", text: "מודל ניסיון" }) : null),
+          b.line ? h("span", { class: "where", text: b.line }) : null,
+          h("span", { class: "where", text: [b.pages ? b.pages + " עמודים" : "", "A5, להדפסה"].filter(Boolean).join(" · ") })),
+        h("span", { class: "row", style: "gap:6px;flex:none;align-self:center" },
+          h("button", { class: "btn quiet sm", type: "button", onclick: function () { bookletOpen(b, false); } }, "קריאה"),
+          h("button", { class: "btn quiet sm", type: "button", onclick: function () { bookletOpen(b, true); } }, "הורדה"))));
+    }
+    return h("div", { class: "main" },
+      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { go(glanceVisible() ? "__glance" : "__home"); } }, glanceVisible() ? "לבית המדרש במבט" : "לבית המדרש"),
+        h("h2", { text: "החוברות החודשיות" }), bookletsTrial() ? h("span", { class: "chip", text: "מודל ניסיון" }) : null),
+      h("p", { class: "legend", text: "פעם בחודש, חוברת קטנה להדפסה לשולחן שבת: מה נאמר בבית המדרש בחודש שעבר, מן הדיונים הפתוחים בלבד. הדברים מובאים בקיצור, עם ציטוטים קצרים של החברים כלשונם. החוברות לחברים בלבד." }),
+      rows && rows.length ? h("div", { class: "panel" }, h("ul", { class: "feed" }, rows.map(row)))
+        : booklets.failed ? h("p", { class: "legend", text: "הרשימה לא נטענה. נסה שוב בעוד רגע." })
+        : rows ? h("p", { class: "legend", text: "עוד אין כאן חוברות. הראשונה תופיע בסוף החודש." })
+        : h("p", { class: "legend", text: "טוען…" }));
+  }
