Below is the diff of the last 7 days for site/src/js/07-inspirations.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/07-inspirations.js b/site/src/js/07-inspirations.js
index f5ec2b8..7e88907 100644
--- a/site/src/js/07-inspirations.js
+++ b/site/src/js/07-inspirations.js
@@ -164,13 +164,73 @@
   // Several in one week: the latest first, and a quiet "שאלה נוספת" goes through the others
   function weekQuestions() {
     if (!WEEK_QUESTION) return [];
     var since = Date.now() - 7 * DAY;
     return visibleThreads().filter(function (t) { var sp = space(t.spaceId); return t.weekq && t.weekq >= since && sp && sp.public && !t.kind; }).sort(function (a, b) { return b.weekq - a.weekq; });
   }
+  // ---------- "שאלת החודש" (Moshe 15.11.2026): one question to the whole beit midrash; everyone answers in its discussion, and once there
+  // are three answers "✦ פריסת הדעות" lays out the spread of views (the AI's task "views", on the free model; the same answers asked
+  // twice cost one call, the server keeps the answer). The question is a discussion in the open forum that the management opened with a title
+  // beginning "שאלת החודש:", in the last 40 days; the management sets it here, from the home page, when there is none
+  var MQ_RE = /^שאלת החודש\s*[:：]\s*/;
+  function monthQuestionThread() {
+    var since = Date.now() - 40 * DAY;
+    return visibleThreads().filter(function (t) { return t.spaceId === "general" && !t.kind && MQ_RE.test(t.title || "") && t.ts >= since && user(t.author).admin; })
+      .sort(function (a, b) { return b.ts - a.ts; })[0] || null;
+  }
+  function monthAnswers(t) {
+    return t.posts.slice(1).filter(function (p) { return !p.deleted && p.author !== AI && String(p.text || "").trim(); });
+  }
+  // off until Moshe approves it (15.11.2026): nothing of it shows on the home page; the code stays
+  var MONTH_Q = false;
+  function monthQuestion() {
+    if (!MONTH_Q) return null;
+    var t = monthQuestionThread();
+    if (!t) {
+      if (!isAdmin()) return null;
+      // the management: a quiet line to set the month's question
+      var inp = h("input", { type: "text", maxlength: "200", placeholder: "השאלה לכל בית המדרש החודש", "aria-label": "שאלת החודש" });
+      return h("section", { class: "wq-strip mq-strip mq-set", "aria-label": "שאלת החודש" },
+        h("span", { class: "wq-kicker", text: "שאלת החודש" }), inp,
+        h("button", { class: "btn quiet sm", type: "button", onclick: function () {
+          var q = inp.value.trim(); if (q.length < 8) { inp.focus(); toast("כתוב את השאלה."); return; }
+          var p = { id: uid("p"), author: state.me, text: q, ts: Date.now(), reactions: {} };
+          var nt = { id: uid("t"), spaceId: "general", title: "שאלת החודש: " + q, author: state.me, ts: Date.now(), posts: [p], tags: [] };
+          state.threads.push(nt); adminLog("קבע את שאלת החודש: " + q);
+          save(); renderMain(); toast("שאלת החודש פורסמה בבית המדרש");
+        } }, "פרסום"));
+    }
+    var answers = monthAnswers(t), who = {}, mine = false;
+    answers.forEach(function (p) { who[p.author] = 1; if (p.author === state.me) mine = true; });
+    var n = Object.keys(who).length, v = (ui.mqViews || {})[t.id];
+    return h("section", { class: "wq-strip mq-strip", "aria-label": "שאלת החודש" },
+      h("span", { class: "wq-kicker", text: "שאלת החודש" }),
+      h("button", { class: "wq-q", type: "button", onclick: function () { go(t.spaceId, t.id); } }, t.title.replace(MQ_RE, "")),
+      h("span", { class: "wq-by", text: n === 0 ? "עוד לא ענו" : n === 1 ? "ענה חבר אחד" : "ענו " + n + " חברים" }),
+      n >= 3 && FEATURES.ai ? h("button", { class: "act ai-act", type: "button", disabled: !!(v && v.busy), onclick: function () { monthViews(t); } }, v && v.busy ? "פורס את הדעות…" : "✦ פריסת הדעות") : null,
+      h("button", { class: "btn quiet sm", type: "button", onclick: function () { go(t.spaceId, t.id); } }, mine ? "לתשובות" : "לענות"),
+      v && v.text ? h("div", { class: "mq-views" + (v.failed ? " failed" : "") }, bodyEl(v.text, "mq-views-t"), v.failed ? null : h("p", { class: "ai-note", text: "התוכן נוצר על ידי AI" })) : null);
+  }
+  // the spread of views: the question and every answer (names as "חבר N" when the management chose so), from the open forum only
+  function monthViews(t) {
+    if (!sample || !charge("views")) return;
+    var answers = monthAnswers(t);
+    (ui.mqViews = ui.mqViews || {})[t.id] = { busy: true }; renderMain();
+    aiBegin();
+    var text = "השאלה: " + t.title.replace(MQ_RE, "") + "\n\nהתשובות:\n" + answers.map(function (p) { return "— " + aiName(p.author) + ": " + aiText(plain(p.text)).slice(0, 1500); }).join("\n");
+    aiSend([space("general")], false);
+    sample(text.slice(0, 58000), { cache: false })
+      .then(function (r) { ui.mqViews[t.id] = { text: r.text }; })
+      .catch(function (e) { refund("views"); ui.mqViews[t.id] = { text: aiError(e), failed: true }; })
+      .then(function () { renderMain(); });
+  }
   function weekQuestion() {
+    var mq = monthQuestion(), wq = weekQuestionStrip();
+    return mq && wq ? [mq, wq] : mq || wq;
+  }
+  function weekQuestionStrip() {
     var list = weekQuestions();
     if (!list.length) return null;
     var i = (ui.wqIx || 0) % list.length, t = list[i];
     return h("section", { class: "wq-strip", "aria-label": "שאלת השבוע" },
       h("span", { class: "wq-kicker", text: "שאלת השבוע" }),
       h("button", { class: "wq-q", type: "button", onclick: function () { go(t.spaceId, t.id); } }, t.title),
@@ -187,13 +247,13 @@
     var lead = (t.posts || []).filter(function (p) { return !p.deleted; })[0], notes = Math.max(0, (t.posts || []).filter(function (p) { return !p.deleted; }).length - 1);
     return h("section", { class: "slow-card", "aria-label": "קריאה איטית" },
       h("span", { class: "slow-kicker", text: "קריאה איטית · החודש" }),
       h("p", { class: "slow-text", text: lead ? lead.text : t.title }),
       t.abstract ? h("span", { class: "slow-src", text: t.abstract }) : null,
       h("div", { class: "row", style: "gap:10px" },
-        h("span", { class: "where", text: notes ? notes + " הערות של חברים" : "עוד לא נכתבו הערות. אפשר להיות הראשון." }),
+        h("span", { class: "where", text: notes ? (notes === 1 ? "הערה אחת של חבר" : notes + " הערות של חברים") : "עוד לא נכתבו הערות. אפשר להיות הראשון." }),
         h("span", { class: "spacer" }),
         h("button", { class: "btn quiet sm", type: "button", onclick: function () { go(t.spaceId, t.id); } }, "לקריאה ולהערות")));
   }
   function serialChapters() { return visibleThreads().filter(function (t) { return t.serial && t.serial.book; }); }
   function serialSection() {
     if (!serialOn()) return null;
@@ -250,13 +310,13 @@
       h("label", { class: "field", for: "slow-text" }, "הקטע", text),
       h("label", { class: "field", for: "slow-src" }, "המקור", src),
       err,
       h("div", { class: "row end" },
         state.slowRead && state.slowRead.t ? h("button", { class: "btn quiet", type: "button", style: "margin-inline-end:auto", onclick: function () { state.slowRead = { t: null }; save(); closeModal(); renderMain(); toast("הקריאה האיטית הוסרה מהעמוד"); } }, "הסרת הקטע הנוכחי") : null,
         h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
-        h("button", { class: "btn", type: "submit" }, "פרסום")));
+        h("button", { class: "btn btn-main", type: "submit" }, "פרסום")));
   }
   function serialAddModal(m) {
     var err = h("div", { class: "err", "aria-live": "polite" });
     var books = []; serialChapters().forEach(function (t) { if (books.indexOf(t.serial.book) === -1) books.push(t.serial.book); });
     var book = h("input", { id: "ser-book", type: "text", maxlength: "80", list: "ser-books", placeholder: "שם הספר" }); book.value = books[0] || "";
     var title = h("input", { id: "ser-title", type: "text", maxlength: "120", placeholder: "שם הפרק" });
@@ -274,13 +334,13 @@
       h("h3", { text: "ספר בהמשכים · פרק חדש" }),
       h("datalist", { id: "ser-books" }, books.map(function (b) { return h("option", { value: b }); })),
       h("label", { class: "field", for: "ser-book" }, "הספר", book),
       h("label", { class: "field", for: "ser-title" }, "שם הפרק", title),
       h("label", { class: "field", for: "ser-text" }, "הפרק", text),
       err,
-      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn", type: "submit" }, "פרסום")));
+      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn btn-main", type: "submit" }, "פרסום")));
   }
   // ---------- "קולות החודש" (Moshe: very important): several voices of the month side by side, instead of one conclusion. No AI:
   // the database picks one message of each of several members, those that got the most marks (month_voices, update-97); the demonstration counts the same here
   var VOICES = {};
   function monthVoices(row) {
     if (!MONTH_VOICES || !row || !row.data || !row.data.from || !row.data.to) return null;
