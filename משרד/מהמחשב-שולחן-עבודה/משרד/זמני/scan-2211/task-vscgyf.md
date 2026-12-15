Below is the diff of the last 7 days for site/src/js/18-chat.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/18-chat.js b/site/src/js/18-chat.js
index 1bd98e8..dd10600 100644
--- a/site/src/js/18-chat.js
+++ b/site/src/js/18-chat.js
@@ -6,13 +6,13 @@
     var keys = Object.keys(r).filter(function (e) { return r[e] && r[e].length; }).sort(function (a, b) { return r[b].length - r[a].length; });
     if (m.deleted) return null;
     setTimeout(function () { RX_SEEN[m.id] = 1; }, 0);
     if (!keys.length) return null;
     return h("div", { class: "react-pills" }, keys.map(function (e) {
       var info = reactInfo(e), mine = r[e].indexOf(state.me) !== -1;
-      var who = info.label + ": " + r[e].map(function (id) { return first(id); }).join(", ");
+      var who = info.label + ": " + r[e].map(function (id) { return user(id).name; }).join(", ");   // the full name: two members may share a first name
       return h("button", { class: "react-pill" + (mine ? " mine" : "") + rxTick(m, e, r[e].length, mine), type: "button", title: who, "aria-label": who, "aria-pressed": mine ? "true" : "false", "data-rx": e,
         onclick: function (ev) { ev.stopPropagation(); toggleReact(m, e); } },
         icon(info.icon), r[e].length > 1 ? h("span", { class: "rx-n", text: String(r[e].length) }) : null);
     }));
   }
   // one bubble's pills, put anew in place (after its words, before the quick marks), without drawing the talk again
@@ -22,38 +22,80 @@
     if (old && fresh) old.replaceWith(fresh); else if (old) old.remove();
     else if (fresh) { var bx = col.querySelector(":scope > .bx"); if (bx && bx.nextSibling) col.insertBefore(fresh, bx.nextSibling); else col.appendChild(fresh); }
   }
   // the list of a talk drawn anew alone (a message just sent): the writing box, the head and the page stay; the place in the talk is kept,
   // and only a member who was already at its end glides to the new end. Pictures that load after it keep an end-held list at its end
   var toEndAt = {};   // when the list last glided to its end: a second message sent mid-glide still follows it
+  // ---------- the reader's place (Moshe 22.11.2026) ----------
+  // A message that arrives never moves the reader. The talk follows to its end only for one who is right at its end (2 px) and has not
+  // touched the scrolling in the last seconds; when in doubt, it stays. Instead a quiet "הודעה חדשה" / "N הודעות חדשות" waits at the
+  // bottom (no arrow), and a click on it glides to the end. A message the member sends always goes to the end (swapBubbles).
+  // Writing in the box is not scrolling; a wheel, a touch, a scrolling key or a press on the scroll bar is
+  var userScrollAt = 0;
+  ["wheel", "touchmove", "keydown", "mousedown"].forEach(function (ev) {
+    window.addEventListener(ev, function (e) {
+      var t = e.target;
+      if (ev === "keydown" && (!/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key) || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ""))))) return;
+      if (ev === "mousedown" && !(t && (t.id === "scroller" || (t.classList && t.classList.contains("bubbles"))))) return;
+      userScrollAt = Date.now();
+    }, { passive: true, capture: true });
+  });
+  function atVeryEnd(sc) { return sc.scrollHeight - sc.scrollTop - sc.clientHeight <= 2 && Date.now() - userScrollAt > 2500; }
+  function othersIn(list) { return list ? list.querySelectorAll(":scope > .bubble.theirs").length : 0; }
+  // the label at the bottom of the list: it rides at the bottom of what is seen (sticky) and takes no room; gone at the end
+  function newLabel(list, sc, n) {
+    var lab = list.querySelector(":scope > .chat-new");
+    list.__newN = n;
+    if (!n) { if (lab) lab.remove(); return; }
+    if (!lab) {
+      lab = h("div", { class: "chat-new" }, h("button", { type: "button", onclick: function () { newLabel(list, sc, 0); sc.scrollTo({ top: sc.scrollHeight, behavior: STILL ? "instant" : "smooth" }); } }));
+      list.appendChild(lab);
+    }
+    lab.firstChild.textContent = n === 1 ? "הודעה חדשה" : n + " הודעות חדשות";
+    if (!sc.__newWatch) { sc.__newWatch = true; sc.addEventListener("scroll", function () { var l = sc.__newList; if (l && l.__newN && sc.scrollHeight - sc.scrollTop - sc.clientHeight <= 2) newLabel(l, sc, 0); }, { passive: true }); }
+    sc.__newList = list;
+  }
+  // after new bubbles came into a list the reader did not follow: the label counts the others' messages that came
+  function newCame(list, sc, before) { var d = othersIn(list) - before; if (d > 0) newLabel(list, sc, (list.__newN || 0) + d); }
   function swapBubbles(s, inDock) {
     var list = document.getElementById(inDock ? "bubbles-dock" : "bubbles"); if (!list) return false;
     var sc = inDock ? list : scrollerOf(list);
-    var g = toEndAt[list.id], atEnd = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 60 || (g && Date.now() - g.t < 900 && sc.scrollTop >= g.from - 2), y = sc.scrollTop;
-    var freshPanel = renderChat(s, inDock), fresh = freshPanel.querySelector("#" + list.id); if (!fresh) return false;
+    var atEnd = true, y = sc.scrollTop;   // a message the member sends always takes them to the end (Moshe 22.11.2026)
+    var freshPanel = renderChat(s, inDock), nl = freshPanel.querySelector("#" + list.id); if (!nl) return false;
     var oldPanel = list.closest(".chat-panel");
-    list.replaceWith(fresh);
+    // the list on the screen stays: only the new bubble (and any that changed) goes into it (mergeList)
+    mergeList(list, nl); var fresh = list;
     // the writing box is drawn anew too, empty (the draft was let go when the message went out): without it the sent words, the reply line
     // and the attachments stayed in the box (Moshe and members, 13.11.2026); the cursor goes back into it
     var oldBar = oldPanel && oldPanel.lastElementChild, newBar = freshPanel.lastElementChild;
     if (oldBar && newBar && oldBar !== fresh && oldBar.querySelector("textarea, [contenteditable]")) {
       oldBar.replaceWith(newBar);
       var nb = newBar.querySelector("textarea, [contenteditable]"); if (nb) nb.focus({ preventScroll: true });
     }
-    if (inDock) { sc = fresh; fresh.scrollTop = y; } else sc.scrollTo({ top: y, behavior: "instant" });   // in the side panel the list is its own scroller: the new one
+    if (!inDock && Math.abs(sc.scrollTop - y) >= 1) sc.scrollTo({ top: y, behavior: "instant" });
     if (atEnd) {
+      newLabel(list, sc, 0);
+      // and it stays at the end while the message settles (its "נשלחה" mark, a picture, the writing bar that grows back): for 3 s, after the glide, unless the member scrolls
+      var sentAt = Date.now(), settle = window.ResizeObserver ? new ResizeObserver(function () {
+        if (Date.now() - sentAt > 3000 || userScrollAt > sentAt) { settle.disconnect(); return; }
+        if (Date.now() - sentAt > 600 && sc.scrollHeight - sc.scrollTop - sc.clientHeight > 1) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" });
+      }) : null;
+      if (settle) { settle.observe(sc); if (sc !== list) settle.observe(list); [].forEach.call(list.children, function (c) { settle.observe(c); }); setTimeout(function () { settle.disconnect(); }, 3100); }
+      // the smooth glide may stop a few pixels short of the end (measured: 4 px); once it is done, the rest is made at once
+      setTimeout(function () { if (userScrollAt <= sentAt && sc.scrollHeight - sc.scrollTop - sc.clientHeight > 1) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" }); }, 700);
       toEndAt[list.id] = { t: Date.now(), from: sc.scrollTop };
       sc.scrollTo({ top: sc.scrollHeight, behavior: STILL || document.hidden ? "instant" : "smooth" });
       keepAtEnd(fresh, sc);
     }
     return true;
   }
   function keepAtEnd(list, sc) {
     [].forEach.call(list.querySelectorAll("img"), function (im) {
       if (im.complete) return;
-      im.addEventListener("load", function () { if (sc.scrollHeight - sc.scrollTop - sc.clientHeight < 400) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" }); }, { once: true });
+      // only a reader still at the end (what the picture added aside): one who scrolled up meanwhile is not pulled down
+      im.addEventListener("load", function () { if (sc.scrollHeight - sc.scrollTop - sc.clientHeight - im.getBoundingClientRect().height <= 2 && Date.now() - userScrollAt > 2500) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" }); }, { once: true });
     });
   }
   function closeChatMenu() { if (!ui.chatMenu) return; ui.chatMenu = null; var el = document.getElementById("chat-menu"); if (el) dropOut(el); document.querySelectorAll(".bubble.menu-on").forEach(function (b) { b.classList.remove("menu-on"); }); }
   // MOTION 2: where the last press was (a window or menu grows from that point), springing a surface in and out,
   // counts that roll up to their new value, and posts that glide into place after the member removes one.
   // All of it is transform and opacity only, none of it runs for a live update's redraw, and STILL turns it all off
@@ -255,20 +297,72 @@
       var on = ((m.reactions || {})[e] || []).indexOf(state.me) !== -1, info = CHAT_REACT[e];
       return h("button", { type: "button", class: on ? "on" : null, title: info.label, "aria-label": info.label, "aria-pressed": on ? "true" : "false", "data-rx": e,
         onclick: function (ev) { ev.stopPropagation(); toggleReact(m, e); } }, icon(info.icon));
     }));
   }
   function renderChat(s, inDock) { return quietFirst((inDock ? "d:" : "m:") + s.id, function () { var was = mentionPlace; mentionPlace = s; try { return renderChatList(s, inDock); } finally { mentionPlace = was; } }); }
+  // ----- a talk drawn anew is laid over the list on the screen, not instead of it (18.11.2026, Moshe: the floating chat jumped and stuck) -----
+  // Each bubble keeps, from when it was drawn, the message and talk it shows and its whole markup (__sig). A bubble drawn anew that is the
+  // same message, the same talk and the same markup is the one already on the screen: it stays as it is, with its loaded pictures, and only
+  // what really changed goes in. The list element (in the side panel, the scroller itself) stays, so the place in it is never lost.
+  // Measured on a talk of 300 messages: a live message froze the page for about a second, and every click on the page redrew the panel whole.
+  function bubbleSig(el, m, s) { el.__m = m; el.__s = s; el.__sig = el.outerHTML.replace(/ fresh"/, '"'); return el; }
+  function mergeList(list, fresh) {
+    var byId = {}, byHtml = {};
+    [].forEach.call(list.children, function (c) {
+      if (c.__sig != null) byId[c.id] = c;
+      else { var k = c.outerHTML; (byHtml[k] = byHtml[k] || []).push(c); }
+    });
+    var kids = [].map.call(fresh.children, function (c) {
+      if (c.__sig != null) { var o = byId[c.id]; return o && o.__sig === c.__sig && o.__m === c.__m && o.__s === c.__s ? o : c; }
+      var same = byHtml[c.outerHTML]; return same && same.length ? same.shift() : c;   // a day line, the "new messages" line, "older messages"
+    });
+    var cur = list.firstChild;
+    kids.forEach(function (k) { if (cur === k) { cur = cur.nextSibling; return; } list.insertBefore(k, cur); });
+    while (cur) { var nx = cur.nextSibling; if (!(cur.classList && cur.classList.contains("chat-new"))) list.removeChild(cur); cur = nx; }
+  }
+  // a list that is its own scroller (the side panel) keeps its place through fn: a reader at its end stays at the end (and pictures that load
+  // later keep it there); anyone else stays on the same message, at the same height
+  function keepPlace(sc, fn) {
+    var atEnd = atVeryEnd(sc), top = sc.getBoundingClientRect().top, a = null, off = 0, before = othersIn(sc);
+    // still gliding to the end after the member's own message (swapBubbles): it counts as at the end, or a live update stopped it midway
+    var g = toEndAt[sc.id]; if (g && Date.now() - g.t < 900) atEnd = true;
+    if (!atEnd) { a = [].find.call(sc.children, function (c) { return c.id && c.getBoundingClientRect().bottom > top + 1; }); if (a) off = a.getBoundingClientRect().bottom - top; }
+    fn();
+    if (atEnd) { if (sc.scrollHeight - sc.scrollTop - sc.clientHeight > 1) sc.scrollTop = sc.scrollHeight; keepAtEnd(sc, sc); }
+    else if (a) {
+      var b = a.isConnected ? a : sc.querySelector('[id="' + a.id + '"]');
+      // by its bottom edge: older messages coming above can change the first one at its top (it joins the sender's run before it and
+      // loses its top space, 22 px), and holding its top moved everything under it while the member scrolled (Moshe 22.11.2026)
+      if (b) { var d = b.getBoundingClientRect().bottom - top - off; if (Math.abs(d) >= 1) sc.scrollTop += d; }
+    }
+    if (!atEnd) newCame(sc, sc, before);
+    return atEnd;
+  }
   function renderChatList(s, inDock) {
     var byId = {}; s.messages.forEach(function (m) { byId[m.id] = m; });
-    var key = keyOf(s, null), seen = seenTs(key), divided = false;
+    // the side panel draws the last messages of a long talk only (dockStart, 09-chat-dock), more as the member scrolls up
+    var start = inDock ? dockStart(s) : 0, shown = start ? s.messages.slice(start) : s.messages;
+    var key = keyOf(s, null), seen = seenTs(key);
+    // the "הודעות חדשות" line stays by the message it was first drawn above, as long as the talk is read from the same point: drawn
+    // before the first new message among those shown, it moved up when earlier new ones came above (the side panel laying them, older
+    // ones read from the server), and the messages under it rose by its height while the member scrolled (Moshe 22.11.2026: jumps in
+    // the general chat in the side panel)
+    var nl = (ui.newLine = ui.newLine || {})[key], newAt = -1;
+    if (nl && nl.seen === seen) newAt = s.messages.findIndex(function (m) { return m.id === nl.id; });
+    if (newAt < start) { newAt = -1; for (var ni = start; ni < s.messages.length && newAt < 0; ni++) if (isNew(s.messages[ni], key, seen)) newAt = ni; }
+    if (newAt >= 0) ui.newLine[key] = { id: s.messages[newAt].id, seen: seen }; else delete ui.newLine[key];
     // read marks: in a private talk between two, a message of mine gets a check once the other member has read it. Built on the members' "reads" rows,
     // which arrive on the live connection (update-48.sql lets a chat partner see them): nothing is polled. While this chat is open, the member's own
     // read time moves forward when a new message from the other arrives, so the other side sees the check.
     var partner = !s.public && s.members.length === 2 ? s.members.find(function (m) { return m !== state.me; }) : null;
     var partnerRead = partner ? ((state.reads[partner] || {})[key] || 0) : 0;
+    // "הגיעה": the other member came to the site after the message (his newest read anywhere, from the same "reads" rows), or is here now.
+    // In the talk with the AI helper the message is "נקראה" once the helper answered after it (Moshe 22.11.2026)
+    var partnerSeen = partner ? Object.keys(state.reads[partner] || {}).reduce(function (mx, k) { return Math.max(mx, +state.reads[partner][k] || 0); }, 0) : 0;
+    var aiAnswered = typeof isAiChat === "function" && isAiChat(s) ? (s.messages || []).reduce(function (mx, x) { return x.author === AI ? Math.max(mx, x.ts || 0) : mx; }, 0) : 0;
     // only while the window is in front of the member: a window left visible behind another one is not reading (a member saw "נקראה"
     // on a message the other could not have seen, 13.11.2026); when it comes back to the front, readOnFocus marks it
     if (!document.hidden && document.hasFocus() && partner) {
       var lastIn = 0; s.messages.forEach(function (m) { if (m.author !== state.me && !m.deleted && m.ts > lastIn) lastIn = m.ts; });
       if (lastIn > readTs(key) && ui.unreadHold !== key) markRead(key);   // not right after the member marked it unread
     }
@@ -276,50 +370,56 @@
     // whatsapp-like: consecutive messages from the same person within a few minutes are grouped,
     // with the name and picture shown once, and a day line between days
     var dayFmt = hebFmt({ weekday: "long", day: "numeric", month: "long" });
     // the day line as in a messaging app (Moshe 12.11.2026): "היום", "אתמול", or the day and date
     function dayName(ts) { var d = new Date(ts).toDateString(), now = new Date(); if (d === now.toDateString()) return "היום"; now.setDate(now.getDate() - 1); return d === now.toDateString() ? "אתמול" : dayFmt.format(ts); }
     return h("div", { class: "panel chat-panel" },
-      h("div", { class: "bubbles", id: inDock ? "bubbles-dock" : "bubbles" }, olderChatLine(s), s.messages.length ? s.messages.map(function (m, i) {
-        var mine = m.author === state.me;
+      h("div", { class: "bubbles", id: inDock ? "bubbles-dock" : "bubbles", onscroll: inDock ? dockScroll : null }, start ? null : olderChatLine(s), shown.length ? shown.map(function (m, j) {
+        var i = j + start, mine = m.author === state.me;
         var prev = s.messages[i - 1];
         var newDay = !prev || new Date(prev.ts).toDateString() !== new Date(m.ts).toDateString();
         var cont = !newDay && prev && prev.author === m.author && m.ts - prev.ts < 5 * 60000;
         var target = m.replyTo && byId[m.replyTo];
         var q = m.quote || (target ? { author: target.author, text: snippet(target.text, 120) } : null);
         var divider = null;
-        if (!divided && isNew(m, key, seen)) { divided = true; divider = h("div", { class: "new-divider", text: "הודעות חדשות" }); }
+        if (i === newAt) { divider = h("div", { class: "new-divider", text: "הודעות חדשות" }); }
         return [newDay ? h("div", { class: "day-line" }, h("span", { text: dayName(m.ts) })) : null,
           // the options open with a right click (or a long press on a phone), not on hover
-          divider, h("div", { class: "bubble " + (mine ? "mine" : "theirs") + (cont ? " cont" : "") + (ui.chatMenu && ui.chatMenu.id === m.id ? " menu-on" : "") + freshPost(m.id), "data-post": m.id, id: "post-" + m.id,
+          divider, bubbleSig(h("div", { class: "bubble " + (mine ? "mine" : "theirs") + (cont ? " cont" : "") + (ui.chatMenu && ui.chatMenu.id === m.id ? " menu-on" : "") + freshPost(m.id, m.ts), "data-post": m.id, id: "post-" + m.id,
             oncontextmenu: function (e) { if (m.deleted || ui.editing === m.id) return; e.preventDefault(); openChatMenu(s, m, e.clientX, e.clientY); } },
           mine ? null : cont ? h("span", { class: "av-space" }) : h("button", { class: "av-btn", type: "button", "aria-label": "הפרופיל של " + user(m.author).name, onclick: function () { openProfile(m.author); } }, avatar(m.author, "sm")),
           h("div", { class: "col" },
             h("div", { class: "bx" },
               mine || cont ? null : h("div", { class: "who" }, nameBtn(m.author)),
               m.fwd ? h("div", { class: "fwd-note" }, icon("forward"), "הועברה" + (m.fwd.from ? " · מאת " + user(m.fwd.from).name : "")) : null,
-              q ? quoteBlock(q, target ? target.id : null, "↩ ") : null,
+              q ? quoteBlock(q, target ? target.id : null, "") : null,
               contentEl(s, null, m),
               h("div", { class: "tm" },
                 h("time", { title: ago(m.ts), text: hm(m.ts) + (replyCount[m.id] ? " · " + replyCount[m.id] + " תגובות" : "") }),
-                // one check when sent, two when the other member has read it
-                mine && !m.deleted && !m.pending ? (partner && m.ts <= partnerRead ? h("span", { class: "seen-mark read", title: "נקראה", "aria-label": "נקראה" }, icon("tick2"))
-                  : LIVE ? sendMark(m, true) : h("span", { class: "seen-mark", title: "נשלחה", "aria-label": "נשלחה" }, icon("tick"))) : null,
+                // one grey check: sent; two grey: arrived (the other came to the site since); two in blue: read (Moshe 22.11.2026, as in WhatsApp)
+                mine && !m.deleted && !m.pending ? ((partner && m.ts <= partnerRead) || (aiAnswered && m.ts <= aiAnswered) ? h("span", { class: "seen-mark read", title: "נקראה", "aria-label": "נקראה" }, icon("tick2"))
+                  : LIVE && window.LADAAT_DB.sendState && window.LADAAT_DB.sendState(m.id) && window.LADAAT_DB.sendState(m.id) !== "sent" ? sendMark(m, true)
+                  : partner && (m.ts <= partnerSeen || isHere(partner)) ? h("span", { class: "seen-mark arrived", title: "הגיעה", "aria-label": "הגיעה" }, icon("tick2"))
+                  : h("span", { class: "seen-mark", title: "נשלחה", "aria-label": "נשלחה" }, icon("tick"))) : null,
                 // the same options as the right click, in plain sight when the pointer is on the bubble: reply, forward, edit, delete…
                 m.deleted || ui.editing === m.id ? null : h("button", { class: "bub-more", type: "button", "aria-label": "אפשרויות להודעה", title: "אפשרויות: תגובה, העברה, עריכה, מחיקה", onclick: function (e) {
                   e.stopPropagation(); var r = e.currentTarget.getBoundingClientRect(); openChatMenu(s, m, r.left, r.bottom + 4);
                 } }, "⋯"))
             ),
             chatReactions(s, m),
             hoverReacts(m)
-          ))];
+          )), m, s)];
       }) : h("div", { class: "empty", text: "עוד אין הודעות. כתוב משהו כדי להתחיל." })),
       typingFill(h("div", { class: "typing-note", "data-space": s.id, "aria-live": "polite" }), s),
-      h("div", { style: "border-top:1px solid var(--line)" }, composer(s, null, inDock))
+      barSig(h("div", { style: "border-top:1px solid var(--line)" }, composer(s, null, inDock)))
     );
   }
+  // the writing bar's markup as drawn (the words in the box are its value, not its markup): a redraw that shows the same bar keeps the one
+  // on the screen, with the cursor, the selection and the half-typed word in it
+  function barSig(el) { el.__sig = el.outerHTML; return el;
+  }
 
   function draftInput(tag, id, placeholder, extra) {
     var attrs = { id: id, placeholder: placeholder, "aria-label": placeholder, oninput: function (e) {
       if (e.target.value) ui.drafts[id] = e.target.value; else delete ui.drafts[id];
       saveSoon();
       var note = document.getElementById("draft-note-" + id); if (note) note.textContent = e.target.value ? "הטיוטה נשמרה" : "";
@@ -363,12 +463,13 @@
       var hv = t && ui.heartDraft ? String(ui.heartDraft[key] || "").trim() : "";
       if (hv) msg.heart = hv.slice(0, 240);
       if (t && ui.heartDraft) delete ui.heartDraft[key]; if (t && ui.heartOpen) delete ui.heartOpen[key];
       var tagged = mentionedIds(text, s);
       if (tagged.length) msg.mentions = tagged;
       (t ? t.posts : s.messages).push(msg);
+      if (t) ui.heartInvite = msg.id;   // under the reply just sent, a gentle "＋ איך זה נוגע בי" that brightens for a moment (16-postmodern, heartEl)
       tagMails(state, msg, s, t);
       replyNote(state, msg, t ? t.posts : s.messages, s, t);
       if (t) { followNotes(t, msg); autoFollow(t); }
       delete ui.drafts[id]; delete ui.reply[key];
       // a message written in the side panel redraws only the panel: the page the member is reading stays where it is
       var mine = function () { return [window.LADAAT_DB.rows.post(msg, t ? t.spaceId : s.id, t ? t.id : null)]; };
@@ -444,13 +545,18 @@
         ui.drafts[bid] = (have ? have + "\n\n" : "") + ta.value;
         if ((ui.src[key] || []).length) ui.src["new-" + s.id] = (ui.src["new-" + s.id] || []).concat(ui.src[key]);
         delete ui.drafts[id]; delete ui.src[key]; delete ui.reply[key];
         save(); openPublish(s.id, "article"); toast("הטקסט עבר לטיוטת מאמר. מוסיפים כותרת ומפרסמים");
       } }, "מעבר לטיוטת מאמר")) : null;
     if (artHint) { var artCheck = function () { artHint.hidden = String(ta.value || "").length < FOLD_FORUM; }; ta.addEventListener("input", artCheck); setTimeout(artCheck, 0); }
-    if (!t && !ta.rich) { var grow = function () { ta.style.height = ""; if (ta.scrollHeight > ta.clientHeight + 2) ta.style.height = Math.min(ta.scrollHeight + 2, 168) + "px"; }; ta.addEventListener("input", grow); setTimeout(grow, 0); }
+    if (!t && !ta.rich) { var grow = function () {
+      // the box growing (or drawn and grown a moment later) shortens the side panel's list: a reader at its end stays at the end
+      var bl = inDock ? document.getElementById("bubbles-dock") : null, end = bl && bl.scrollHeight - bl.scrollTop - bl.clientHeight < 40;
+      ta.style.height = ""; if (ta.scrollHeight > ta.clientHeight + 2) ta.style.height = Math.min(ta.scrollHeight + 2, 168) + "px";
+      if (end && bl.scrollHeight - bl.scrollTop - bl.clientHeight > 1) bl.scrollTop = bl.scrollHeight;
+    }; ta.addEventListener("input", grow); setTimeout(grow, 0); }
     // "מקליד…" for the other side of a chat: one small broadcast, at most once every 3 seconds (4 in the beit midrash chat, where many are listening),
     // nothing stored. A redrawn box keeps the time of the last one, so a redraw does not send a second note at once.
     if (!t && LIVE && s.kind === "chat") {
       var gap = s.public ? 4000 : 3000;
       ta.addEventListener("input", function () {
         var now = Date.now();
@@ -486,23 +592,23 @@
       h("div", { class: "row" },
         t ? composerExtras(key, true) : voiceBtn(key),
         pv ? pv.btn : null,
         t && aiUse("post", s) && aiCfg().allowPublic ? aiAskBtn(key) : null,
         h("span", { class: "hint", text: t ? "Ctrl+Enter שולח · Enter לשורה חדשה · @ לתיוג" : "Enter שולח, Shift+Enter יורד שורה" }),
         // in a chat, a round send key with a paper plane (the word in its tooltip); a discussion keeps the word
-        t ? h("button", { class: "btn", type: "submit" }, "שליחה") : h("button", { class: "btn send-round", type: "submit", title: "שליחה", "aria-label": "שליחה" }, icon("send"))
+        t ? h("button", { class: "btn btn-main", type: "submit" }, "שליחה") : h("button", { class: "btn send-round", type: "submit", title: "שליחה", "aria-label": "שליחה" }, icon("send"))
       ),
       artHint
     );
   }
 
   composer.lastTyping = {};
   document.addEventListener("load", function (e) {
     var t = e.target; if (!t || t.tagName !== "IMG" || !t.closest) return;
     var b = t.closest(".bubbles"); if (!b) return;
-    if (b.scrollHeight - b.scrollTop - b.clientHeight - t.getBoundingClientRect().height < 60) b.scrollTop = b.scrollHeight;
+    if (b.scrollHeight - b.scrollTop - b.clientHeight - t.getBoundingClientRect().height <= 2 && Date.now() - userScrollAt > 2500) b.scrollTop = b.scrollHeight;
   }, true);
 
   function srcForm(key) {
     var ref = h("input", { id: "src-ref-" + key, type: "text", placeholder: "המקום, למשל: ברכות ב ע\"א" });
     var txt = h("textarea", { id: "src-txt-" + key, rows: 2, placeholder: "לשון המקור (לא חובה)" });
     function addSrc() {
