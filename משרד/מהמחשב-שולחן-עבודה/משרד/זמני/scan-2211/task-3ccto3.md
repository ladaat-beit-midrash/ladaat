Below is the diff of the last 7 days for site/src/js/27-saved-print-reading.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/27-saved-print-reading.js b/site/src/js/27-saved-print-reading.js
index b8af755..423a287 100644
--- a/site/src/js/27-saved-print-reading.js
+++ b/site/src/js/27-saved-print-reading.js
@@ -132,15 +132,12 @@
         THREAD_SOURCES ? h("button", { class: "act", type: "button", title: "כל המקורות שהוזכרו בשרשור, וליד כל אחד ההודעות שציטטו אותו",
           onclick: function () { ui.thMore = null; renderMain(); openModal({ kind: "threadSources", t: t.id }); } }, icon("book"), "מקורות הדיון") : null,
         h("button", { class: "act", type: "button", title: "הדפסה או שמירה כ-PDF", onclick: function () { ui.thMore = null; renderMain(); printThread(); } }, icon("print"), "הדפסה / PDF"),
         h("button", { class: "act", type: "button", title: "שמירת השרשור כקובץ HTML (Ctrl+S)", onclick: function () { ui.thMore = null; renderMain(); exportThread(s, t); } }, icon("download"), "ייצוא ל-HTML"),
         (t.author === state.me || isAdmin()) && t.kind !== "inspiration" && t.kind !== "article" ? h("button", { class: "act", type: "button", title: "התשובות יוצגו זו לצד זו, בלי תשובה נבחרת",
           onclick: function () { t.faces = !t.faces; ui.thMore = null; save(); renderMain(); toast(t.faces ? "הדיון מוצג כשבעים פנים" : "הדיון חזר לתצוגה הרגילה"); } }, icon("book"), t.faces ? "ביטול ״שבעים פנים״" : "שבעים פנים") : null,
-        TEIKU && (t.author === state.me || isAdmin()) && t.kind !== "inspiration" ? h("button", { class: "act", type: "button", title: "הדיון נחתם כשאלה פתוחה. אפשר עדיין להוסיף בו",
-          onclick: function () { ui.thMore = null; if (t.teiku) { delete t.teiku; save(); renderMain(); toast("התיקו נפתח"); } else { ui.teikuDraft = t.id; renderMain(); var f = document.querySelector(".teiku-form input"); if (f) { f.scrollIntoView({ block: "center" }); f.focus(); } } } },
-          icon("check"), t.teiku ? "פתיחת התיקו" : "חתימה בתיקו") : null,
         canPin ? h("button", { class: "act", type: "button", onclick: function () { t.pinned = !t.pinned; ui.thMore = null; adminLog((t.pinned ? "נעץ את השרשור" : "ביטל נעיצה של השרשור") + " ״" + t.title + "״"); save(); renderMain(); toast(t.pinned ? "השרשור ננעץ בראש בית המדרש" : "הנעיצה בוטלה"); } }, icon("pin"), t.pinned ? "ביטול נעיצה" : "נעיצה בראש בית המדרש") : null,
         del ? h("span", { class: "th-menu-sep", "aria-hidden": "true" }) : null,
         del));
   }
   // refocus: closed from the keyboard, the focus goes back to the ⋯ button (drawn anew)
   function closeThreadMore(refocus) {
@@ -164,33 +161,42 @@
   }
 
   // search inside one thread: every message of it, whether or not it is on screen; a click goes to the message
   function threadSearch(s, t) {
     if (ui.tsOpen !== t.id) return null;
     var out = h("ul", { class: "feed ts-results" }), count = h("p", { class: "legend", "aria-live": "polite" });
-    var input = h("input", { type: "search", id: "ts-q", placeholder: "מילה או ביטוי בכל ההודעות של השרשור", "aria-label": "חיפוש בשרשור", value: ui.tsQ || "" });
+    var input = h("input", { type: "search", id: "ts-q", placeholder: "מילה, ביטוי, שם כותב או מקור בכל ההודעות של השרשור", "aria-label": "חיפוש בשרשור", value: ui.tsQ || "" });
     function run() {
       var q = input.value.trim(); ui.tsQ = q; out.replaceChildren();
       if (!q) { count.textContent = ""; return; }
       var low = q.toLowerCase();
-      var hits = t.posts.filter(function (p) { return !p.deleted && String(p.text || "").toLowerCase().indexOf(low) !== -1; });
+      // the words of the message, and also who wrote it and the sources it brings (Moshe 18.11.2026)
+      var srcText = function (p) { return (p.sources || []).map(function (x) { return x ? (x.ref || "") + " " + (x.text || "") : ""; }).join(" "); };
+      var hits = t.posts.filter(function (p) {
+        if (p.deleted) return false;
+        return String(p.text || "").toLowerCase().indexOf(low) !== -1 || String(user(p.author).name || "").toLowerCase().indexOf(low) !== -1 || srcText(p).toLowerCase().indexOf(low) !== -1;
+      });
       count.textContent = hits.length ? "נמצאו " + hits.length + " הודעות" : "לא נמצא";
       hits.forEach(function (p) {
-        var txt = String(p.text).replace(/\s+/g, " "), at = txt.toLowerCase().indexOf(low), from = Math.max(0, at - 60);
+        // the piece shown: where the words are in the message; found only in a source, the source; found only in the name, the message's opening
+        var txt = String(p.text || "").replace(/\s+/g, " "), at = txt.toLowerCase().indexOf(low);
+        if (at === -1) { var st = srcText(p).replace(/\s+/g, " "), sa = st.toLowerCase().indexOf(low); if (sa !== -1) { txt = "מקור: " + st; at = sa + 6; } else at = 0; }
+        var from = Math.max(0, at - 60);
         var piece = (from > 0 ? "…" : "") + txt.slice(from, at + q.length + 110) + (at + q.length + 110 < txt.length ? "…" : "");
         out.appendChild(h("li", null, h("button", { class: "feed-row", type: "button", onclick: function () {
           var hidden = !document.getElementById("post-" + p.id);
           if (hidden) { ui.collapsed = {}; renderMain(); }
           setTimeout(function () { flash(p.id); }, hidden ? 60 : 0);
         } }, avatar(p.author), h("span", { class: "t" },
-          h("span", { class: "row", style: "gap:6px" }, h("b", { text: user(p.author).name }), h("span", { class: "where", text: ago(p.ts) })),
+          h("span", { class: "row", style: "gap:6px" }, h("b", null, hl(user(p.author).name, q)), h("span", { class: "where", text: ago(p.ts) })),
           h("span", { class: "snip" }, hl(piece, q))))));
       });
     }
     input.addEventListener("input", run);
-    setTimeout(function () { run(); input.focus(); }, 0);
+    // the cursor comes here when the search opens (the ⋯ menu's button puts it there); a later drawing of the page leaves it where the member is
+    setTimeout(run, 0);
     return h("div", { class: "panel ts-box" },
       h("div", { class: "row" }, input, h("button", { class: "act", type: "button", onclick: function () { ui.tsOpen = null; ui.tsQ = ""; renderMain(); } }, "סגירה")),
       count, out);
   }
 
   // "תגובה כנושא": from a reply's menu, a new thread opens that starts from it. The new thread stays in the same space and keeps the
@@ -220,13 +226,13 @@
       h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn", type: "submit" }, "פתיחת הנושא")));
   }
   // the way back printed under a message that started from a reply
   function branchBack(q) {
     var src = q && q.t && thread(q.t), sp = src && space(src.spaceId);
     if (!src || !sp || !canSee(sp) || threadHidden(src)) return null;
-    return h("button", { class: "re branch-back", type: "button", onclick: function () { go(src.spaceId, src.id, q.p); } }, "↩ התגובה המקורית, בדיון ״" + src.title + "״");
+    return h("button", { class: "re branch-back", type: "button", onclick: function () { go(src.spaceId, src.id, q.p); } }, "התגובה המקורית, בדיון ״" + src.title + "״");
   }
 
   // ---------- a personal signature, offered once a member has written 50 messages ----------
   var SIG_MIN = 50;
   function myPostCount() {
     if (state.unread && state.unread.n.me != null) return state.unread.n.me;
@@ -279,46 +285,103 @@
         ["tabindex", "role", "aria-label", "data-note", "data-uid", "data-ref", "style"].forEach(function (a) { n.removeAttribute(a); });
         if (n.tagName === "A" && !/^https?:\/\//i.test(n.getAttribute("href") || "")) n.removeAttribute("href");
       });
       return el.innerHTML;
     }
     var byId = {}; t.posts.forEach(function (p) { byId[p.id] = p; });
+    // "איך זה נוגע בי" and the margin notes go into the file too (Moshe 18.11.2026): the personal line under its message, and each margin
+    // note under the message it stands beside, after the sentence it is about, with who wrote it (the same notes the member sees on the page)
+    var notesOf = {};
+    (state.margins || []).forEach(function (n) { if (n && byId[n.post] && n.text) (notesOf[n.post] = notesOf[n.post] || []).push(n); });
+    function margins(p) {
+      var ns = (notesOf[p.id] || []).slice().sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
+      if (!ns.length) return "";
+      return "<aside class=\"mn\"><b>הערות בשוליים</b>" + ns.map(function (n) {
+        return "<p>" + (n.quote ? "<q>" + E(snippet(n.quote, 200)) + "</q> " : "") + E(n.text) + " <span>· " + E(user(n.by).name) + "</span></p>";
+      }).join("") + "</aside>";
+    }
     var posts = t.posts.slice().sort(function (a, b) { return a.ts - b.ts; }).map(function (p) {
       if (p.deleted) return "<article class=\"gone\"><p>ההודעה נמחקה.</p></article>";
       var tgt = p.replyTo && byId[p.replyTo];
       var qs = p.quote ? [p.quote].concat(Array.isArray(p.quote.more) ? p.quote.more.slice(0, 6) : []) : [];
       return "<article><header><b>" + E(user(p.author).name) + "</b><time>" + E(when.format(p.ts)) + "</time>" +
         (tgt ? "<span>בתגובה ל" + E(user(tgt.author).name) + "</span>" : "") + (p.edited && p.edited - p.ts > EDIT_GRACE ? "<span>נערך</span>" : "") + "</header>" +
-        qs.filter(function (q) { return q && typeof q.text === "string"; }).map(function (q) { return "<blockquote><b>" + E(user(q.author).name) + " כתב:</b> " + E(plain(q.text)) + "</blockquote>"; }).join("") +
+        qs.filter(function (q) { return q && typeof q.text === "string"; }).map(function (q) { return "<blockquote><b>" + E(user(q.author).name) + " " + quoteSaid(q) + "</b> " + E(plain(q.text)) + "</blockquote>"; }).join("") +
         "<div class=\"body\">" + body(p.text || "") + "</div>" +
+        (p.heart && !p.pending ? "<p class=\"heart\"><b>איך זה נוגע בי:</b> " + E(p.heart) + "</p>" : "") +
         (p.sources || []).map(function (x) { return "<p class=\"src\">מקור: " + E(x.ref) + (x.text ? " · " + E(snippet(x.text, 400)) : "") + "</p>"; }).join("") +
         (p.poll ? "<p class=\"src\">סקר: " + E(p.poll.q) + " (" + p.poll.opts.map(function (o) { return E(o.t); }).join(" / ") + ")</p>" : "") +
-        (p.files || []).map(function (f) { return "<p class=\"src\">קובץ מצורף: " + E(f.name) + "</p>"; }).join("") + "</article>";
+        (p.files || []).map(function (f) { return "<p class=\"src\">קובץ מצורף: " + E(f.name) + "</p>"; }).join("") + margins(p) + "</article>";
     }).join("\n");
     var meta = [s.public ? "בית המדרש" : spaceTitle(s)].concat(flavorsOf(t).map(function (k) { return FLAVORS[k]; }), (t.tags || []).filter(function (g) { return !tagClosedFor(g); })).filter(Boolean).map(E).join(" · ");
     var css = "body{margin:0;background:#f3f6f5;color:#1d2f43;font:18px/1.75 'Frank Ruhl Libre','David',Georgia,serif}main{max-width:44rem;margin:0 auto;padding:3rem 1.5rem 4rem}" +
       "h1{font-size:2rem;line-height:1.3;margin:0 0 .4rem;color:#23405e}.meta{color:#5a6b7d;font:14px/1.5 'Segoe UI',Arial,sans-serif;margin:0 0 2.2rem;padding-bottom:1.2rem;border-bottom:1px solid #c9d4de}" +
       "article{padding:1.2rem 0;border-bottom:1px solid #dde4ea}header{display:flex;flex-wrap:wrap;gap:.2rem .9rem;align-items:baseline;font:14px/1.5 'Segoe UI',Arial,sans-serif;color:#5a6b7d}header b{color:#23405e;font-size:15px}" +
       ".body{margin-top:.5rem;white-space:pre-wrap;overflow-wrap:anywhere}.md-h{display:block;font-weight:700;font-size:1.15em;color:#23405e}.md-q{display:block;border-inline-start:3px solid #9db3c8;padding-inline-start:.8rem;color:#46586b}.md-list{margin:.3rem 0;padding-inline-start:1.4rem;white-space:normal}" +
       "blockquote{margin:.6rem 0 0;padding:.4rem .9rem;border-inline-start:3px solid #9db3c8;background:#e8eef4;font-size:.92em;color:#35485c}a{color:#23405e}.mention{font-weight:700;color:#23405e}.note{border-bottom:1px dotted #23405e}" +
       ".spoiler{background:#1d2f43;color:transparent;border-radius:3px}.spoiler:hover{background:#dde7f0;color:inherit}.src{margin:.4rem 0 0;font:14px/1.5 'Segoe UI',Arial,sans-serif;color:#46586b}.gone{color:#7a8794;font-style:italic}" +
+      ".heart{margin:.7rem 0 0;padding-top:.5rem;border-top:1px solid #e4d6b4;font-style:italic;color:#46586b}.heart b{font:600 13px/1.5 'Segoe UI',Arial,sans-serif;color:#8a6a2c}" +
+      ".mn{margin:.7rem 0 0;padding:.4rem .9rem;border-inline-start:2px solid #c9b27a;font-size:.88em;color:#35485c}.mn b{display:block;font:600 13px/1.5 'Segoe UI',Arial,sans-serif;color:#8a6a2c}.mn p{margin:.25rem 0}.mn q{color:#5a6b7d}.mn span{color:#7a8794;font-size:.9em}" +
       "footer{margin-top:2rem;color:#7a8794;font:13px/1.5 'Segoe UI',Arial,sans-serif}@media print{body{background:#fff}.spoiler{background:none;color:inherit}}";
     var html = "<!doctype html>\n<html lang=\"he\" dir=\"rtl\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>" + E(t.title) + " · לדעת</title><style>" + css + "</style><" + "/head><" + "body><main>" +
       "<h1>" + E(t.title) + "</h1><p class=\"meta\">" + meta + "</p>" + posts + "<footer>נשמר מ״לדעת״ ב-" + E(when.format(Date.now())) + ". הקובץ כולל את מה שהיה גלוי לחבר שייצא אותו.</footer></main><" + "/body><" + "/html>";   // split: the NetFree filter injects its script before the first such text in the page, even inside a string
     var name = String(t.title).replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "שרשור";
     var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" })); a.download = name + ".html";
     document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
     toast("השרשור נשמר כקובץ HTML");
   }
+  // "העתקת הדיון" (Moshe 18.11.2026): a quiet button on the discussion that copies all of it as clean text: the title, then each message with
+  // its writer and time, its words without the writing marks, its sources, its poll, "איך זה נוגע בי" and the margin notes beside it, and at
+  // the end the link to the discussion. Only what the member sees on the page (the same as the HTML export)
+  function copyThread(s, t) {
+    t = thread(t.id) || t;   // the discussion as it is now
+    var when = hebFmt({ day: "numeric", month: "long", year: "numeric" });
+    var byId = {}; t.posts.forEach(function (p) { byId[p.id] = p; });
+    var notesOf = {};
+    (state.margins || []).forEach(function (n) { if (n && byId[n.post] && n.text) (notesOf[n.post] = notesOf[n.post] || []).push(n); });
+    var clean = function (x) { return godName(plain(String(x || ""))).replace(/\n{3,}/g, "\n\n").trim(); };
+    var parts = [t.title];
+    var meta = [s.public ? "בית המדרש" : spaceTitle(s)].concat((t.tags || []).filter(function (g) { return !tagClosedFor(g); })).filter(Boolean).join(" · ");
+    if (meta) parts.push(meta);
+    t.posts.slice().sort(function (a, b) { return a.ts - b.ts; }).forEach(function (p) {
+      if (p.pending) return;
+      if (p.deleted) { parts.push("— ההודעה נמחקה."); return; }
+      var tgt = p.replyTo && byId[p.replyTo], lines = [];
+      var hour = new Date(p.ts).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });   // the Hebrew date leaves the hour out
+      lines.push("— " + user(p.author).name + " · " + when.format(p.ts) + " · " + hour + (tgt ? " · בתגובה ל" + user(tgt.author).name : ""));
+      var qs = p.quote ? [p.quote].concat(Array.isArray(p.quote.more) ? p.quote.more.slice(0, 6) : []) : [];
+      qs.forEach(function (q) { if (q && typeof q.text === "string") lines.push("> " + user(q.author).name + " " + quoteSaid(q) + " " + clean(q.text).replace(/\n/g, " ")); });
+      var body = clean(p.text); if (body) lines.push(body);
+      (p.sources || []).forEach(function (x) { if (x && x.ref) lines.push("מקור: " + x.ref + (x.text ? " · " + snippet(x.text, 400) : "")); });
+      if (p.poll) lines.push("סקר: " + p.poll.q + " (" + p.poll.opts.map(function (o) { return o.t; }).join(" / ") + ")");
+      (p.files || []).forEach(function (f) { lines.push("קובץ מצורף: " + f.name); });
+      if (p.heart) lines.push("איך זה נוגע בי: " + p.heart);
+      (notesOf[p.id] || []).slice().sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); }).forEach(function (n) {
+        lines.push("הערה בשוליים" + (n.quote ? " על ״" + snippet(n.quote, 120) + "״" : "") + ": " + n.text + " (" + user(n.by).name + ")");
+      });
+      parts.push(lines.join("\n"));
+    });
+    parts.push(PAGE_URL + "#t-" + t.id);
+    var all = parts.join("\n\n");
+    var fail = function () { toast("לא הצלחתי להעתיק"); };
+    try { navigator.clipboard.writeText(all).then(function () { toast("הדיון הועתק"); }, fail); } catch (e) { fail(); }
+  }
+  function copyThreadBtn(s, t) {
+    return h("button", { class: "act copy-thread", type: "button", title: "העתקת כל הדיון כטקסט נקי, עם הכותבים, ״איך זה נוגע בי״, ההערות בשוליים והקישור",
+      onclick: function () { copyThread(s, t); } }, icon("copy"), "העתקת הדיון");
+  }
   document.addEventListener("keydown", function (e) {
     if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.code !== "KeyS" || !state || !state.me || !ui.thread || ui.modal) return;
     var t = state.threads.find(function (x) { return x.id === ui.thread; }), s = t && space(t.spaceId);
     if (!t || !s || !canSee(s) || threadHidden(t)) return;
     e.preventDefault(); exportThread(s, t);
   });
   function printThread() {
+    // a long discussion is drawn in windows (threadWindow): the whole of it is drawn for the paper, and the window comes back after
+    var tw = ui.thread, keep = tw && ui.thWin ? ui.thWin[tw] : undefined;
+    if (tw) { ui.thWin = ui.thWin || {}; ui.thWin[tw] = 1e9; renderMain(); window.addEventListener("afterprint", function back() { window.removeEventListener("afterprint", back); if (keep === undefined) delete ui.thWin[tw]; else ui.thWin[tw] = keep; renderMain(); }); }
     document.body.classList.add("printing");
     var stamp = document.getElementById("print-stamp");
     if (!stamp) { stamp = h("div", { id: "print-stamp" }); document.getElementById("main").prepend(stamp); }
     stamp.textContent = "לדעת · בית המדרש · " + hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(Date.now());
     var done = function () { document.body.classList.remove("printing"); var st = document.getElementById("print-stamp"); if (st) st.remove(); window.removeEventListener("afterprint", done); };
     window.addEventListener("afterprint", done);
@@ -358,6 +421,107 @@
     var exit = document.getElementById("reading-exit");
     if (on && !exit) document.body.appendChild(h("button", { id: "reading-exit", type: "button", onclick: function () { setReading(false); } }, icon("close"), "יציאה ממצב קריאה"));
     if (!on && exit) exit.remove();
     toTop();
   }
 
+
+  // ---------- "ציר הלימוד שלי" (Moshe 15.11.2026): a quiet personal timeline of what the member wrote, opened, read and asked ----------
+  // Only the member's own: their messages, the discussions they opened, their read marks and their questions to the assistant (only the
+  // count of them, never the question). Read once a visit from the server (the sign-in brings only the recent days), newest first,
+  // grouped by Hebrew month, three months at a time. The page is the member's alone; nothing is shown to anyone else.
+  // The first draft came from the models' team (cerebras:qwen) and was reviewed and corrected.
+  var pathCache = null, pathLoading = false;
+  // a space as the page knows it: the fixed ones by their name (general, lobby), the rest by their id
+  function pathSpaceKey(r) { return (r.spaces && r.spaces.slug) || r.space_id; }
+  function pathData(done) {
+    if (pathCache) { done(pathCache); return; }
+    if (pathLoading) return;
+    pathLoading = true;
+    var list = [];
+    function finish() { list.sort(function (a, b) { return b.ts - a.ts; }); pathCache = list; pathLoading = false; done(list); }
+    if (!LIVE) {
+      // the demo: from what the page already holds
+      allItems().forEach(function (x) {
+        if (x.p.deleted || x.p.author !== state.me || !x.t || x.s.kind === "chat") return;
+        list.push({ kind: x.t.posts[0] === x.p ? "opened" : "wrote", ts: x.p.ts, title: x.t.title, text: x.t.posts[0] === x.p ? "" : snippet(x.p.text, 140), sid: x.t.spaceId, tid: x.t.id, pid: x.p.id });
+      });
+      var rd = state.reads[state.me] || {};
+      Object.keys(rd).forEach(function (k) {
+        var t = k.indexOf("t:") === 0 && thread(k.slice(2));
+        if (t && t.author !== state.me) list.push({ kind: "read", ts: rd[k], title: t.title, text: "", sid: t.spaceId, tid: t.id, pid: null });
+      });
+      setTimeout(finish, 0);
+      return;
+    }
+    var client = window.LADAAT_DB.client;
+    function safe(q) { return q.then(function (r) { return r && !r.error ? r.data || [] : []; }, function () { return []; }); }
+    Promise.all([
+      safe(client.from("posts").select("id,thread_id,space_id,text,created_at,deleted,spaces(slug,kind)").eq("author", state.me).not("thread_id", "is", null).order("created_at", { ascending: false }).limit(300)),
+      safe(client.from("threads").select("id,title,space_id,created_at,spaces(slug)").eq("author", state.me).is("deleted_at", null).order("created_at", { ascending: false }).limit(200)),
+      safe(client.from("reads").select("key,read_at").eq("member_id", state.me).like("key", "t:%").order("read_at", { ascending: false }).limit(200)),
+      safe(client.from("ai_usage").select("kind,created_at").eq("member_id", state.me).in("kind", ["ask", "summary", "sheet", "dafdeep", "digest"]).order("created_at", { ascending: false }).limit(200))
+    ]).then(function (res) {
+      var posts = res[0], opened = res[1], reads = res[2], ai = res[3], openedIds = {};
+      opened.forEach(function (r) { openedIds[r.id] = true; });
+      // the titles of the discussions written in or read: one more read, of only those the member may see (a discussion closed to them stays out)
+      var need = [];
+      posts.forEach(function (r) { need.push(r.thread_id); });
+      reads.forEach(function (r) { need.push(r.key.slice(2)); });
+      need = need.filter(function (v, i, a) { return v && a.indexOf(v) === i; }).slice(0, 200);
+      return (need.length ? safe(client.from("threads").select("id,title,author,space_id,spaces(slug)").in("id", need).is("deleted_at", null)) : Promise.resolve([])).then(function (ths) {
+        var byId = {};
+        ths.forEach(function (t) { byId[t.id] = t; });
+        posts.forEach(function (r) {
+          var t = byId[r.thread_id];
+          if (r.deleted || !t || (r.spaces && r.spaces.kind === "chat")) return;
+          // the opening message of a discussion the member opened is the "opened" row itself
+          if (openedIds[r.thread_id] && Math.abs(new Date(r.created_at) - new Date((opened.find(function (o) { return o.id === r.thread_id; }) || {}).created_at)) < 120000) return;
+          list.push({ kind: "wrote", ts: new Date(r.created_at).getTime(), title: t.title, text: snippet(r.text, 140), sid: pathSpaceKey(r), tid: r.thread_id, pid: r.id });
+        });
+        opened.forEach(function (r) { list.push({ kind: "opened", ts: new Date(r.created_at).getTime(), title: r.title, text: "", sid: pathSpaceKey(r), tid: r.id, pid: null }); });
+        reads.forEach(function (r) {
+          var t = byId[r.key.slice(2)];
+          if (t && t.author !== state.me) list.push({ kind: "read", ts: new Date(r.read_at).getTime(), title: t.title, text: "", sid: pathSpaceKey(t), tid: t.id, pid: null });
+        });
+        // the questions to the assistant: one row a day, with how many there were (what was asked is never kept)
+        var byDay = {};
+        ai.forEach(function (r) {
+          var d = new Date(r.created_at), k = d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
+          (byDay[k] = byDay[k] || { ts: d.getTime(), n: 0 }).n++;
+        });
+        Object.keys(byDay).forEach(function (k) { var e = byDay[k]; list.push({ kind: "asked", ts: e.ts, title: "שאלת את העוזר ✦", text: e.n === 1 ? "שאלה אחת" : e.n + " שאלות", sid: null, tid: null, pid: null }); });
+      });
+    }).then(finish, finish);
+  }
+  var PATH_VERB = { wrote: "כתבת בדיון", opened: "פתחת דיון:", read: "קראת:" };
+  function renderPath() {
+    if (!pathCache) pathData(function () { if (ui.space === "__path") renderMain(); });
+    var list = pathCache || [], monthFmt = hebFmt({ month: "long", year: "numeric" }), dayFmt = hebFmt({ day: "numeric", month: "long" });
+    var groups = {}, order = [];
+    list.forEach(function (ev) {
+      var name = monthFmt.format(new Date(ev.ts));
+      if (!groups[name]) { groups[name] = []; order.push(name); }
+      groups[name].push(ev);
+    });
+    var shown = ui.pathMonths || 3;
+    return h("div", { class: "main path-page" },
+      h("div", { class: "head" },
+        h("button", { class: "back", type: "button", onclick: function () { goProfile(state.me); } }, "לפרופיל"),
+        h("h2", { text: "ציר הלימוד שלי" })),
+      h("p", { class: "legend path-legend", text: "מה שכתבת, פתחת וקראת, ומה ששאלת את העוזר. רק אתה רואה את הדף הזה." }),
+      !pathCache ? skel(5)
+        : !list.length ? h("p", { class: "empty", text: "הציר עוד ריק. כל מה שתכתוב ותקרא יופיע כאן." })
+        : [order.slice(0, shown).map(function (name) {
+            return h("section", { class: "path-month" }, h("h3", { text: name }),
+              h("ol", { class: "path-list" }, groups[name].map(function (ev) {
+                return h("li", { class: "path-item path-" + ev.kind },
+                  h("span", { class: "path-dot", "aria-hidden": "true" }),
+                  h("div", { class: "path-body" },
+                    h("div", { class: "path-line" }, ev.kind === "asked" ? ev.title
+                      : [PATH_VERB[ev.kind], " ", h("button", { class: "path-link", type: "button", onclick: function () { go(ev.sid, ev.tid, ev.pid); } }, ev.title)]),
+                    ev.text ? h("p", { class: "path-text", text: ev.text }) : null),
+                  h("time", { text: dayFmt.format(new Date(ev.ts)) }));
+              })));
+          }),
+          order.length > shown ? h("button", { class: "btn quiet sm path-more", type: "button", onclick: function () { ui.pathMonths = shown + 3; renderMain(); } }, "עוד חודשים") : null]);
+  }
