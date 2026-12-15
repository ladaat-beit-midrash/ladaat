Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/src/js/23-ai-aside.js b/site/src/js/23-ai-aside.js
index 8c13650..02e77fa 100644
--- a/site/src/js/23-ai-aside.js
+++ b/site/src/js/23-ai-aside.js
@@ -207,61 +207,70 @@
     return s;
   }
-  // ״מה פספסתי?״ מעצמו (משה 19.11.2026): חבר שחזר אחרי 4 ימים ומעלה, או חבר חדש (עד 10 ימים מההצטרפות) אחרי יום, רואה פתק קטן:
-  // ״היית רחוק כמה ימים. רוצה לשמוע מה פספסת?״. ״כן, ספר לי״ פותח את השיחה הפרטית שלו עם הנציג ושואל שם ״מה פספסתי?״.
-  // רק כשנכתב באמת משהו חדש בדיונים שלו (נבדק כאן, בלי מודל), פעם אחת בכל חזרה, לא בשבת ובחג, ולא כשפתוח חלון אחר
-  var missedFrom = null;
-  function missedTick() {
-    if (!LIVE || !state.me || !FEATURES.ai || !aiCfg().enabled || aiCfg().answerTag !== true || quietNow() || document.hidden) return;
-    if (ui.modal || ui.tour != null || document.querySelector(".quote-pop, .missed-pop") || (window.LADAAT_QPOP || {}).shown) return;
-    // the last visit: the newest read mark from before this visit (the marks of the last ten minutes are this visit's own)
-    if (missedFrom === null) {
-      var now = Date.now(), marks = state.reads[state.me] || {};
-      missedFrom = Object.keys(marks).reduce(function (m, k) { var v = marks[k] || 0; return v < now - 600000 && v > m ? v : m; }, 0);
-    }
-    if (!missedFrom) return;
-    var gap = Date.now() - missedFrom, me = user(state.me), fresh = me && me.joined && Date.now() - me.joined < 10 * DAY;
-    if (gap < (fresh ? DAY : 4 * DAY)) return;
-    var mark = "ladaat-missed|" + state.me, done = "";
-    try { done = localStorage.getItem(mark) || ""; } catch (e) {}
-    if (done === String(missedFrom)) return;
-    // something new by others in his discussions (he wrote in them or follows them), that he can see
-    var fol = (state.follows || {})[state.me] || [];
-    var news = state.threads.some(function (t) {
-      var s = space(t.spaceId); if (!s || !canSee(s)) return false;
-      if (fol.indexOf(t.id) === -1 && !t.posts.some(function (p) { return p.author === state.me; })) return false;
-      var seen = readTs(keyOf(s, t));
-      return t.posts.some(function (p) { return p.author !== state.me && !p.deleted && !p.pending && p.ts > seen; });
+  // "מאז שהיית כאן" (Moshe chose proposal 3, "כמו עמוד שער", 6.12.2026). It takes the place of the popup "היית רחוק כמה ימים. רוצה לשמוע
+  // מה פספסת?" (19.11): one popup less at the entry. A member back after five days or more sees, on the home page under the picture, a
+  // quiet part on the page itself: the heading in the middle under one short gilt rule, and up to three short columns, "ענו לך",
+  // "התפתחו", "חדש אצלך", only those with something in them. Worked out here, with no model and no server, only from what this member
+  // already has (each place through canSee, which is the page's member_sees_space / thread_open_to; a married-only or a closed forum the
+  // member is not in is never loaded, and nothing here says that anything else exists). Once for each return, not on Shabbat and festivals;
+  // "סגירה" closes it for this return. "מה פספסתי?" in the page of עוזר AI stays, for those who want it in words
+  var BACK_DAYS = 5, backSum = null;
+  function backSumData(since) {
+    var fol = (state.follows || {})[state.me] || [], mine = {}, out = { replied: [], grew: [], fresh: [] }, used = {};
+    var others = function (p) { return p.author && p.author !== state.me && p.author !== AI && !p.deleted && !p.pending && p.ts > since && !blockLevel(p.author); };
+    state.threads.forEach(function (t) { t.posts.forEach(function (p) { if (p.author === state.me) mine[p.id] = 1; }); });
+    var seenThreads = state.threads.filter(function (t) { var s = space(t.spaceId); return s && canSee(s) && !threadHidden(t); });
+    // answers to a message of his
+    seenThreads.forEach(function (t) {
+      var ans = t.posts.filter(function (p) { return others(p) && p.replyTo && mine[p.replyTo]; });
+      if (!ans.length) return;
+      var who = []; ans.forEach(function (p) { var n = user(p.author).name; if (n && who.indexOf(n) === -1) who.push(n); });
+      out.replied.push({ t: t, s: t.spaceId, n: ans.length, who: who, at: ans[ans.length - 1].ts }); used[t.id] = 1;
     });
-    if (!news) return;
-    try { localStorage.setItem(mark, String(missedFrom)); } catch (e) {}
-    missedCard();
-  }
-  function missedCard() {
-    var card;
-    function close() { card.classList.remove("in"); card.classList.add("out"); setTimeout(function () { card.remove(); }, 450); }
-    card = h("aside", { class: "quote-pop missed-pop", role: "status", "aria-live": "polite", "aria-label": "מה פספסת" },
-      h("div", { class: "qp-head" },
-        h("span", { class: "qp-mark", "aria-hidden": "true", text: "✦" }),
-        h("span", { class: "qp-kicker", text: aiCfg().name }),
-        h("button", { class: "qp-x", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: close }, "✕")),
-      h("p", { class: "qp-text", text: "היית רחוק כמה ימים. רוצה לשמוע מה פספסת?" }),
-      h("div", { class: "qp-foot" },
-        h("button", { class: "btn quiet sm", type: "button", onclick: function () { close(); missedAsk(); } }, "כן, ספר לי"),
-        h("button", { class: "btn quiet sm", type: "button", onclick: close }, "לא עכשיו")));
-    document.body.appendChild(card);
-    requestAnimationFrame(function () { requestAnimationFrame(function () { card.classList.add("in"); }); });
+    // his discussions (he wrote in them, or follows them) that grew
+    seenThreads.forEach(function (t) {
+      if (used[t.id] || (fol.indexOf(t.id) === -1 && !t.posts.some(function (p) { return p.author === state.me; }))) return;
+      var n = t.posts.filter(others).length;
+      if (n) { out.grew.push({ t: t, s: t.spaceId, n: n }); used[t.id] = 1; }
+    });
+    // new in his own places: a private forum or group (a new discussion), a chat of a group (new messages); not his chat with עוזר AI
+    state.spaces.forEach(function (s) {
+      if (s.public || s.fixed || !canSee(s) || isAiChat(s)) return;
+      if (s.kind === "chat") { var n = (s.messages || []).filter(others).length; if (n) out.fresh.push({ s: s.id, chat: true, n: n, name: spaceTitle(s) }); return; }
+      seenThreads.forEach(function (t) { if (t.spaceId === s.id && !used[t.id] && t.author !== state.me && (t.posts[0] || {}).ts > since) { out.fresh.push({ t: t, s: s.id, name: spaceTitle(s) }); used[t.id] = 1; } });
+    });
+    out.replied.sort(function (a, b) { return b.at - a.at; }); out.grew.sort(function (a, b) { return b.n - a.n; });
+    out.replied = out.replied.slice(0, 2); out.grew = out.grew.slice(0, 2); out.fresh = out.fresh.slice(0, 2);
+    return out.replied.length || out.grew.length || out.fresh.length ? out : null;
   }
-  // the question goes from the member, in his own chat with the representative, as if he wrote it there
-  function missedAsk() {
-    var s = aiChatOpen();
-    var msg = { id: uid("p"), author: state.me, text: "מה פספסתי?", ts: Date.now(), reactions: {} };
-    s.messages.push(msg);
-    saveDirect(function () { return [window.LADAAT_DB.rows.post(msg, s.id, null)]; });
-    render();
-    aiCheckPost(s, null, msg);
+  function backSumEl() {
+    if (!state.me || quietNow()) return null;
+    if (!backSum) {
+      // the last visit: the newest read mark from before this visit (the marks of the last ten minutes are this visit's own)
+      var now = Date.now(), marks = state.reads[state.me] || {};
+      var since = Object.keys(marks).reduce(function (m, k) { var v = marks[k] || 0; return v < now - 600000 && v > m ? v : m; }, 0);
+      // the demonstration, and the privacy test (privacy-leaks.js: a key in this browser only) see it as after six days away
+      var force = !LIVE && window.ladaatBackSumDemo; try { force = force || localStorage.getItem("ladaat-backsum-force") === "1"; } catch (e) {}
+      if (force) since = now - 6 * DAY;
+      var shut = ""; try { shut = localStorage.getItem("ladaat-backsum|" + state.me) || ""; } catch (e) {}
+      backSum = { since: since, data: since && (force || (now - since >= BACK_DAYS * DAY && shut !== String(since))) ? backSumData(since) : null };
+    }
+    var d = backSum.data; if (!d) return null;
+    var days = Math.round((Date.now() - backSum.since) / DAY);
+    var WORDS = ["", "יום אחד", "יומיים", "שלושה ימים", "ארבעה ימים", "חמישה ימים", "שישה ימים", "שבוע"];
+    var link = function (x, text) { return h("button", { class: "bs-link", type: "button", onclick: function () { x.t ? go(x.s, x.t.id) : go(x.s); } }, text); };
+    var many = function (n) { return n === 1 ? "הודעה חדשה" : n + " הודעות חדשות"; };
+    var col = function (k, items, line) { return items.length ? h("div", { class: "bs-col" }, h("div", { class: "bs-k", text: k }), items.map(line)) : null; };
+    return h("section", { class: "back-sum", "aria-label": "מאז שהיית כאן" },
+      h("div", { class: "bs-ttl" }, h("i", { "aria-hidden": "true" }), h("h3", { text: "מאז שהיית כאן" })),
+      h("div", { class: "bs-sub", text: days <= 7 ? WORDS[days] : days + " ימים" }),
+      h("div", { class: "bs-cols" },
+        col("ענו לך", d.replied, function (x) { return h("div", null, link(x, x.t.title), h("span", { class: "bs-n", text: x.who.join(", ") })); }),
+        col("התפתחו", d.grew, function (x) { return h("div", null, link(x, x.t.title), h("span", { class: "bs-n", text: many(x.n) })); }),
+        col("חדש אצלך", d.fresh, function (x) { return h("div", null, link(x, x.chat ? x.name : x.t.title), h("span", { class: "bs-n", text: x.chat ? many(x.n) : "דיון חדש ב" + x.name })); })),
+      h("button", { class: "bs-x", type: "button", onclick: function () {
+        try { localStorage.setItem("ladaat-backsum|" + state.me, String(backSum.since)); } catch (e) {}
+        backSum.data = null; renderMain();
+      } }, "סגירה"));
   }
-  if (LIVE) setInterval(missedTick, 8000);
-  // for a mock-up in the demonstration (kikar.html without login): window.ladaatMissedDemo() shows the note
-  else window.ladaatMissedDemo = missedCard;
   function chatLog(key) {
     var all = state.aiChats[state.me] = state.aiChats[state.me] || {};
diff --git a/site/src/js/25-search-topics.js b/site/src/js/25-search-topics.js
index e2f8a65..c552b79 100644
--- a/site/src/js/25-search-topics.js
+++ b/site/src/js/25-search-topics.js
@@ -66,4 +66,12 @@
       } }, icon("bell"), on ? "במעקב אחר הנושא" : "מעקב אחר הנושא");
   }
+  // an empty topic page does not end in nothing (the design scan 13.12.2026, item 4; Moshe approved): the three topics with the most
+  // discussions the member may see, in the site's quiet tags. "אחרים" and not "קרובים": an empty topic has no discussion to tell what is near it
+  function emptyTopicOthers(g) {
+    var n = {}; visibleThreads().forEach(function (t) { (t.tags || []).forEach(function (c) { if (c !== g) n[c] = (n[c] || 0) + 1; }); });
+    var top = shownTags().filter(function (c) { return n[c]; }).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 3);
+    if (!top.length) return null;
+    return h("p", { class: "empty-others" }, "בינתיים, דיונים בנושאים אחרים: ", h("span", { class: "tagbar" }, top.map(function (c) { return h("button", { class: "tag-btn", type: "button", onclick: function () { openTopic(c); } }, c); })));
+  }
   function renderTopic() {
     var g = ui.tag;
@@ -94,5 +102,6 @@
         loading ? skel(list.length ? 2 : 4) : null,
         list.length || loading ? null : oq ? h("div", { class: "empty", text: "כרגע אין שאלה פתוחה. דיון שכמה חברים כותבים בו והשאלה בו עוד לא הוכרעה יופיע כאן." }) : h("div", { class: "empty empty-act" }, h("p", { text: "עוד אין דיונים בנושא הזה. אפשר לפתוח את הראשון." }),
-            h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openPublish("general", "thread"); } }, "פתיחת דיון"))));
+            h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openPublish("general", "thread"); } }, "פתיחת דיון"),
+            emptyTopicOthers(g))));
   }
 
diff --git a/site/src/js/28-editor.js b/site/src/js/28-editor.js
index de4652c..91a074f 100644
--- a/site/src/js/28-editor.js
+++ b/site/src/js/28-editor.js
@@ -67,4 +67,13 @@
       if (tg === "EM" || tg === "I") return mk("*", "*", k);
       if (tg === "U") return mk("__", "__", k);
+      // bold, italic and underline written as a style (Firefox's editing, and text pasted from a site or from Word): until now they were lost on
+      // saving, and the message came out plain (Yossi 9.12.2026, in Firefox: "מדגישים ויורדים שורה ומפרסמים… הכל נהיה טקסט חלק")
+      if ((tg === "SPAN" || tg === "FONT") && n.style) {
+        var fw = n.style.fontWeight, td = n.style.textDecorationLine || n.style.textDecoration || "";
+        var inB = n.parentElement && n.parentElement.closest && n.parentElement.closest("b, strong");
+        if ((fw === "bold" || fw === "bolder" || +fw >= 600) && !inB) k = mk("**", "**", k);
+        if (n.style.fontStyle === "italic") k = mk("*", "*", k);
+        if (/underline/.test(td)) k = mk("__", "__", k);
+      }
       if (tg === "SPAN" && n.classList.contains("sz-s")) return mk("{-", "-}", k);
       if (tg === "SPAN" && n.classList.contains("sz-l")) return mk("{+", "+}", k);
@@ -605,7 +614,9 @@
       if (!m) { hide(); return; }
       var q = m[2]; qLen = q.length;
-      items = (s ? members(s) : state.users.map(function (u) { return u.id; })).filter(function (id) { return id !== state.me && mentionable(id, s); }).map(user).filter(function (u) {
+      // the member may tag himself too, and a name already tagged may be tagged again (Yossi 10.12.2026; Moshe 13.12): he comes last, so he never
+      // pushes another out of the six; the notice still goes once to each, and never to himself (mentionedIds)
+      items = (s ? members(s) : state.users.map(function (u) { return u.id; })).filter(function (id) { return mentionable(id, s); }).map(user).filter(function (u) {
         return !q || u.name.split(" ").some(function (w) { return w.indexOf(q) === 0; });
-      }).slice(0, 6);
+      }).sort(function (a, b) { return (a.id === state.me) - (b.id === state.me); }).slice(0, 6);
       if (!items.length) { hide(); return; }
       at = pos - q.length - 1; act = 0; pop.hidden = false; paint();
diff --git a/site/src/js/29-attachments-polls-voice.js b/site/src/js/29-attachments-polls-voice.js
index 7933b9b..f13c56f 100644
--- a/site/src/js/29-attachments-polls-voice.js
+++ b/site/src/js/29-attachments-polls-voice.js
@@ -5,4 +5,5 @@
   function attSpace(key) {
     if (key.indexOf("new-") === 0) return key.slice(4);
+    if (key.indexOf("edit-") === 0) { var at = findPost(key.slice(5)); return at && at.s ? at.s.id : key; }   // a file added while a message is edited
     var t = state.threads.find(function (x) { return x.id === key; });
     return t ? t.spaceId : key;
@@ -78,5 +79,5 @@
     if (now) el[attr] = now;
     else window.LADAAT_DB.fileUrl(ref).then(function (u) { el[attr] = u; }, function () {
-      if (el.parentNode) el.replaceWith(attr === "href" ? "" : h("span", { class: "where", text: "הקובץ לא זמין" }));
+      if (el.parentNode) el.replaceWith(attr === "href" ? "" : h("span", { class: "where", text: fileGone(true) }));
     });
     return el;
@@ -256,5 +257,5 @@
       btn.disabled = true;
       window.LADAAT_DB.fileDownloadUrl("files:" + a.path, a.name).then(function (u) { btn.disabled = false; var x = h("a", { href: u, download: a.name, rel: "noopener" }); document.body.appendChild(x); x.click(); x.remove(); },
-        function () { btn.disabled = false; toast("הקובץ לא זמין כרגע."); });
+        function () { btn.disabled = false; toast(fileGone()); });
     } }, icon("download"), "הורדה");
     return h("div", { class: "att-doc" },
@@ -322,4 +323,11 @@
   // The frame is kept between redraws, so it does not reload or jump back to the first page.
   var pdfLib = null, pdfFrames = {};
+  // a file that could not be had: with no network and a computer not in "מלא", say why (files are kept only there) and where to change it
+  // (Yossi 9.12.2026: a PDF offline said only "הקובץ לא זמין")
+  function fileGone(short) {
+    var DB = window.LADAAT_DB, off = (DB && DB.offline && DB.offline()) || (typeof navigator !== "undefined" && navigator.onLine === false);
+    if (off && DB && DB.offlineMode && DB.offlineMode() !== "full") return "בלי רשת, קבצים נפתחים רק במצב ״מלא״ (הגדרות אישיות, ״החשבון״).";
+    return short ? "הקובץ לא זמין" : "הקובץ לא זמין כרגע.";
+  }
   function loadPdfJs() {
     if (!pdfLib) pdfLib = new Promise(function (ok, no) {
@@ -365,5 +373,5 @@
         }
       });
-    }, function () { box.style.height = "auto"; box.replaceChildren(h("span", { class: "where", text: "הקובץ לא זמין" })); delete pdfFrames[key]; });
+    }, function () { box.style.height = "auto"; box.replaceChildren(h("span", { class: "where", text: fileGone(true) })); delete pdfFrames[key]; });
     return box;
   }

```
