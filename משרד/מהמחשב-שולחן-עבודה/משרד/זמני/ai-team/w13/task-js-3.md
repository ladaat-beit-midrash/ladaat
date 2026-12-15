Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/src/js/16-postmodern.js b/site/src/js/16-postmodern.js
index dfe71a7..349b2d9 100644
--- a/site/src/js/16-postmodern.js
+++ b/site/src/js/16-postmodern.js
@@ -2,5 +2,5 @@
   // An article, or a message of 500 letters or more: select a sentence, "הערה בשוליים", and a note of up to 280 letters stands beside it,
   // joined to the sentence by a hairline. Several voices on one page, none of them "winning".
-  var MN_MIN = 120, MN_MAX = 280;   // a margin note on any message of a few lines (Moshe 13.11.2026; was 500)
+  var MN_MIN = 2, MN_MAX = 280;   // a margin note on any message, a short reply too (Moshe 13.12.2026; was 120, and 500 before 13.11)
   function mnOk(t, p) {
     if (!t || !p || p.deleted || p.pending || p.author === AI || ui.editing === p.id) return false;
@@ -17,5 +17,5 @@
     return r;
   }
-  function mnToggle(n, e) {
+  function mnToggleNote(n, e) {
     var cur = (state.margins || []).find(function (x) { return x.id === n.id; }) || n;
     if (cur.by === state.me) return;
@@ -26,5 +26,17 @@
     save(); renderMain();
   }
-  function mnMarks(n) {
+  // a mark on a reply (update-261, Yossi 10.12.2026: "אפשר ללייק רק לפוסט הראשון", "למה אי אפשר לעשות אימוג'י?"): the same as on a note
+  function mnToggleR(n, rid, e) {
+    var cur = mnNow(n), r = (cur.replies || []).find(function (x) { return x.id === rid; });
+    if (!r || r.by === state.me) return;
+    r.reactions = r.reactions || {};
+    var arr = r.reactions[e] = (r.reactions[e] || []).slice(), i = arr.indexOf(state.me);
+    if (i === -1) arr.push(state.me); else arr.splice(i, 1);
+    if (!arr.length) delete r.reactions[e];
+    save(); renderMain();
+  }
+  function mnReplyMarksOn() { return !LIVE || !!state.v261; }
+  function mnMarks(n, toggle) {
+    var mnToggle = toggle || mnToggleNote;
     var r = mnMarksOf(n), own = n.by === state.me;
     var keys = Object.keys(r).sort(function (a, b) { return r[b].length - r[a].length; });
@@ -123,4 +135,21 @@
         h("button", { class: "btn btn-main sm", type: "button", onclick: send }, "שמירה")));
   }
+  // editing one's own reply (update-261): the same box as editing a note, with the reply's length
+  function mnReplyEdit(n, r) {
+    var ta = h("textarea", { class: "mn-ta", rows: 2, maxlength: String(MN_REPLY_MAX), "aria-label": "עריכת התגובה" }); ta.value = r.text;
+    var tags = mentionFor(ta, mentionPlace);
+    function close() { ui.mnEditR = null; renderMain(); }
+    function send() {
+      var v = ta.value.trim(); if (!v) { ta.focus(); return; }
+      var cur = mnNow(n), rr = (cur.replies || []).find(function (x) { return x.id === r.id; });
+      if (rr && v !== rr.text) { rr.text = v.slice(0, MN_REPLY_MAX); rr.edited = Date.now(); save(); }
+      ui.mnEditR = null; renderMain();
+    }
+    mnKeys(ta, send, close);
+    return h("div", { class: "mn-edit" }, h("div", { class: "ta-wrap" }, tags, ta),
+      h("div", { class: "mn-row" }, mnHideBtn(ta), h("span", { class: "spacer" }),
+        h("button", { class: "act", type: "button", onclick: close }, "ביטול"),
+        h("button", { class: "btn btn-main sm", type: "button", onclick: send }, "שמירה")));
+  }
   function mnReplies(n) {
     var rs = n.replies || [], open = ui.mnReply === n.id;
@@ -134,9 +163,18 @@
           var cur = mnNow(n); cur.replies = (cur.replies || []).filter(function (x) { return x.id !== r.id; }); save(); renderMain();
         } }, "מחיקה") : null;
+        // a reply is edited by its writer, and marked by the others, as a note is (update-261, Yossi 10.12.2026)
+        var editingR = ui.mnEditR === r.id, on261 = mnReplyMarksOn();
+        var rmarks = on261 ? mnMarks(r, function (x, e) { mnToggleR(n, r.id, e); }) : null;
+        // "השב" at the end of the reply, a small sign and a quiet word, in the row of "עריכה" and the marks (Yossi 10.12.2026, "למה זה פה ולא
+        // למטה?"; Moshe chose it 13.12). On one's own reply too (Yossi 10.12: "אין אפשרות להשיב על משהו שאני כתבתי"); mnReplyTo tags nobody of oneself
+        var rrep = h("button", { type: "button", class: "mn-rreply", title: r.by === state.me ? "השב" : "השב ל" + user(r.by).name, onclick: function (e) { e.stopPropagation(); mnReplyTo(n, r.by); } }, replyDownIc(), "השב");
+        var racts = editingR ? null : h("div", { class: "mn-acts mn-racts" }, rrep,
+          on261 && r.by === state.me ? h("button", { type: "button", onclick: function (e) { e.stopPropagation(); ui.mnEditR = r.id; ui.mnReply = null; ui.mnEdit = null; renderMain(); } }, "עריכה") : null,
+          rmarks);
         return h("div", { class: "mn-reply" },
           h("div", { class: "mn-rwho" }, avatar(r.by), nameBtn(r.by), h("time", { text: "· " + ago(r.ts), title: fullWhen(r.ts) }),
-            r.by !== state.me ? h("button", { type: "button", class: "mn-reply-ic mn-rreply", title: "השב", "aria-label": "השב ל" + user(r.by).name, onclick: function (e) { e.stopPropagation(); mnReplyTo(n, r.by); } }, replyDownIc()) : null,
+            r.edited ? h("span", { class: "mn-edited", title: "נערך " + fullWhen(r.edited), text: "· נערך" }) : null,
             del),
-          mnText(r.text));
+          editingR ? mnReplyEdit(n, r) : mnText(r.text), racts);
       }),
       more > 0 ? h("button", { class: "mn-more", type: "button", onclick: function (e) { e.stopPropagation(); (ui.mnAll = ui.mnAll || {})[n.id] = true; renderMain(); } },
diff --git a/site/src/js/17-forum-posts.js b/site/src/js/17-forum-posts.js
index 5402c79..6018548 100644
--- a/site/src/js/17-forum-posts.js
+++ b/site/src/js/17-forum-posts.js
@@ -392,4 +392,7 @@
         onmousedown: function () { captureSel(p.id); },
         onclick: function () { startReply(key, p, true); } }, icon("quote"), "ציטוט"),
+      // one's own message: "עריכה" in the row itself, beside "השב" and "ציטוט" (Israel 1.12.2026; Moshe approved, 6.12): there is no like
+      // on one's own message, so the row is no longer. Editing another's message (the management) stays in ⋯
+      p.author === state.me && !p.pending ? h("button", { class: "act", type: "button", onclick: function () { ui.editing = p.id; ui.more = null; renderMain(); } }, icon("edit"), "עריכה") : null,
       // the simplification scan (12.11.2026): on hover only "השב", the like and the quote; link, saving, unread and editing wait in ⋯
       moreMenu(p, [
@@ -404,5 +407,5 @@
       } }, icon("unread"), "סימון כלא נקרא") : null,
       // one's own message, or any message for the management: editing leaves a quiet "נערך" mark
-      (p.author === state.me || isAdmin()) && !p.pending && p.author !== AI ? h("button", { class: "act", type: "button", onclick: function () { ui.editing = p.id; ui.more = null; renderMain(); } }, icon("edit"), "עריכה") : null]))
+      isAdmin() && p.author !== state.me && !p.pending && p.author !== AI ? h("button", { class: "act", type: "button", onclick: function () { ui.editing = p.id; ui.more = null; renderMain(); } }, icon("edit"), "עריכה") : null]))
     );
   }
diff --git a/site/src/js/18-chat.js b/site/src/js/18-chat.js
index ba47c4f..5bf2aea 100644
--- a/site/src/js/18-chat.js
+++ b/site/src/js/18-chat.js
@@ -355,4 +355,37 @@
     return atEnd;
   }
+  // a bubble pulled sideways with the mouse starts a reply with its quote, as "השב" does (Moshe 4.12.2026, "כמו בוואטסאפ"; approved 6.12).
+  // Only from the bubble's margins, never from its words, its pictures or its buttons, so selecting text to copy works as before. Up to
+  // 70px, the "השב" sign beside it growing clear; let go past 50px and the reply opens, short of it the bubble just returns
+  var DRAG_AT = 50, DRAG_MAX = 70;
+  function bubbleDrag(e, s, m) {
+    if (e.button !== 0 || m.deleted || m.pending || ui.editing === m.id) return;
+    if (e.target.closest(".body, .who, .quote, .fwd-note, button, a, input, textarea, img, video, audio, iframe, .tm, .reacts, .chat-reacts, .hov-reacts")) return;
+    var bub = e.currentTarget, x0 = e.clientX, y0 = e.clientY, dx = 0, on = false, sign = null;
+    function move(ev) {
+      dx = ev.clientX - x0;
+      if (!on) {
+        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(ev.clientY - y0)) return;
+        on = true; bub.style.position = "relative"; bub.style.transition = "none";
+        sign = h("span", { class: "drag-reply", "aria-hidden": "true", style: "position:absolute;top:50%;width:28px;height:28px;margin-top:-14px;border-radius:50%;display:grid;place-items:center;" +
+          "background:color-mix(in srgb, var(--accent) 10%, transparent);color:var(--accent);opacity:0;pointer-events:none" }, replyDownIc());
+        bub.appendChild(sign);
+      }
+      ev.preventDefault();
+      var d = Math.max(-DRAG_MAX, Math.min(DRAG_MAX, dx));
+      bub.style.transform = "translateX(" + d + "px)";
+      sign.style.left = d < 0 ? "calc(100% + 8px)" : ""; sign.style.right = d < 0 ? "" : "calc(100% + 8px)";
+      sign.style.opacity = String(Math.min(1, Math.abs(d) / DRAG_AT));
+    }
+    function up() {
+      document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up);
+      if (!on) return;
+      bub.style.transition = STILL ? "none" : "transform .18s ease"; bub.style.transform = "";
+      if (sign) sign.remove();
+      setTimeout(function () { bub.style.transition = ""; bub.style.position = ""; }, 200);
+      if (Math.abs(dx) >= DRAG_AT) startReply(s.id, m, false);
+    }
+    document.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
+  }
   function renderChatList(s, inDock) {
     var byId = {}; s.messages.forEach(function (m) { byId[m.id] = m; });
@@ -416,5 +449,6 @@
           // the options open with a right click (or a long press on a phone), not on hover
           divider, bubbleSig(h("div", { class: "bubble " + (mine ? "mine" : "theirs") + (cont ? " cont" : "") + (mine && LIVE && window.LADAAT_DB.sendState && window.LADAAT_DB.sendState(m.id) === "failed" ? " unsent" : "") + (ui.chatMenu && ui.chatMenu.id === m.id ? " menu-on" : "") + freshPost(m.id, m.ts), "data-post": m.id, id: "post-" + m.id,
-            oncontextmenu: function (e) { if (m.deleted || ui.editing === m.id) return; e.preventDefault(); openChatMenu(s, m, e.clientX, e.clientY); } },
+            oncontextmenu: function (e) { if (m.deleted || ui.editing === m.id) return; e.preventDefault(); openChatMenu(s, m, e.clientX, e.clientY); },
+            onmousedown: function (e) { bubbleDrag(e, s, m); } },
           mine ? null : cont ? h("span", { class: "av-space" }) : h("button", { class: "av-btn", type: "button", "aria-label": "הפרופיל של " + user(m.author).name, onclick: function () { openProfile(m.author); } }, avatar(m.author, "sm")),
           h("div", { class: "col" },
@@ -564,7 +598,8 @@
       if (!m) { hidePop(); return; }
       var q = m[2]; popQ = q;
-      popItems = favFirst(members(s).filter(function (uid2) { return uid2 !== state.me; }), function (x) { return x; }).map(user).filter(function (u) {
+      // oneself too, last (Yossi 10.12.2026; Moshe 13.12), as in mentionFor (28); the notice never goes to oneself (mentionedIds)
+      popItems = favFirst(members(s), function (x) { return x; }).map(user).filter(function (u) {
         return !q || u.name.split(" ").some(function (w) { return w.indexOf(q) === 0; });
-      }).slice(0, 6);
+      }).sort(function (a, b) { return (a.id === state.me) - (b.id === state.me); }).slice(0, 6);
       if (!popItems.length) { hidePop(); return; }
       popAt = pos - q.length - 1; popActive = 0; pop.hidden = false; paintPop();

```
