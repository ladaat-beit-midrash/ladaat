Below is the diff of the last 7 days for site/src/js/17-forum-posts.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/17-forum-posts.js b/site/src/js/17-forum-posts.js
index b8a6df7..98774d5 100644
--- a/site/src/js/17-forum-posts.js
+++ b/site/src/js/17-forum-posts.js
@@ -83,32 +83,32 @@
     var more = Array.isArray(q.more) ? q.more.slice(0, 6).filter(function (x) { return x && typeof x.text === "string"; }) : [];
     var one = function (x, jump) {
       var attrs = { class: "q" + (jump ? " jump" : "") };
       if (jump) { attrs.tabindex = "0"; attrs.role = "button"; attrs.title = "מעבר להודעה המקורית";
         attrs.onclick = function () { flash(jump); };
         attrs.onkeydown = function (e) { if (e.key === "Enter") flash(jump); }; }
-      return h("blockquote", attrs, h("b", { text: (label || "") + user(x.author).name + " כתב:" }), "\"" + plain(x.text) + "\"");
+      return h("blockquote", attrs, h("b", { text: (label || "") + user(x.author).name + " " + quoteSaid(x) }), "\"" + plain(x.text) + "\"");
     };
     if (!more.length) return one(q, jumpId);
     return h("div", { class: "qs" }, one(q, jumpId), more.map(function (x) { return one(x, null); }));
   }
 
   function postEl(s, t, p, byId, opt) {
     var target = p.replyTo && byId[p.replyTo];
     var unread = isNew(p, keyOf(s, t), opt.seen);
-    var quote = p.quote ? quoteBlock(p.quote, target ? target.id : null, "↩ ")
-      : opt.mode === "flow" && target ? quoteBlock({ author: target.author, text: snippet(target.text, 160) }, target.id, "↩ בתגובה ל") : null;
+    var quote = p.quote ? quoteBlock(p.quote, target ? target.id : null, "")
+      : opt.mode === "flow" && target ? quoteBlock({ author: target.author, text: snippet(target.text, 160) }, target.id, "בתגובה ל") : null;
     var seal = chiddushSeal(p);
-    return h("article", { class: "post " + (target ? "reply" : "root") + (unread ? " unread" : "") + (p.author === AI ? " ai" : "") + (p.pending ? " pending" : "") + (seal ? " ch-seal" : "") + (p.mood && !p.deleted ? " mood-on" : "") + freshPost(p.id), "data-post": p.id, id: "post-" + p.id },
+    return h("article", { class: "post " + (target ? "reply" : "root") + (unread ? " unread" : "") + (p.author === AI ? " ai" : "") + (p.pending ? " pending" : "") + (seal ? " ch-seal" : "") + (p.mood && !p.deleted ? " mood-on" : "") + freshPost(p.id, p.ts), "data-post": p.id, id: "post-" + p.id },
       h("button", { class: "av-btn", type: "button", "aria-label": "הפרופיל של " + user(p.author).name, onclick: function () { openProfile(p.author); } }, avatar(p.author)),
       h("div", { class: "b" },
         h("div", { class: "meta" },
           seal ? sealTag(p) : null,
           nameBtn(p.author),
-          ui.resumeAt === p.id ? h("span", { class: "resume-mark", text: "המשכת מכאן" }) : null,
-          target && (opt.flat || opt.mode === "tree") ? h("button", { class: "re", type: "button", onclick: function () { flash(target.id); } }, "↩ בתגובה ל" + first(target.author)) : null,
+          ui.resumeAt === p.id ? h("span", { class: "resume-mark", text: "כאן עצרת" }) : null,
+          target && (opt.flat || opt.mode === "tree") ? h("button", { class: "re", type: "button", onclick: function () { flash(target.id); } }, "בתגובה ל" + first(target.author)) : null,
           h("time", { text: ago(p.ts), title: fullWhen(p.ts), datetime: new Date(p.ts).toISOString() }),
           // ״ציטוט נבחר״ (33-guard.js): a tiny ❦ beside the time, nothing more
           quoteMark(p),
           sendMark(p),
           moodMark(p),
           // no "חדש" label: the message is already marked as unread (the simplification scan, 12.11.2026)
@@ -177,20 +177,102 @@
       sc.addEventListener("scroll", upd, { passive: true });
       threadNav.off = function () { sc.removeEventListener("scroll", upd); threadNav.off = null; };
     }
     return bar;
   }
 
+  // ---------- a long discussion is drawn in windows (Moshe 15.11.2026, from the AI team scan) ----------
+  // Measured on staging: a discussion of 400 messages took 0.7 s to draw, with ~13,700 elements, and every scroll and key was slow.
+  // Now only its newest messages are drawn (THREAD_WIN); above them one quiet line opens the earlier ones, by itself when it comes into
+  // view, keeping the place on the screen. The window always reaches down to what must be seen: the first message the member has not
+  // read (when not too far back) and a message a link or a search leads to (threadReveal, from flash). Printing opens it all first.
+  // items: the discussion's top-level pieces in their order (messages in continuous reading, roots in the tree); size(i): how many
+  // messages piece i draws; must: the index of the piece with the first unread message, or -1; holds(item, pid): does the piece hold that message
+  var THREAD_WIN = 80, THREAD_STEP = 120, THREAD_UNREAD_REACH = 250;
+  function threadWindow(t, items, size, must, holds) {
+    ui.thWin = ui.thWin || {};
+    var want = ui.thWin[t.id] || THREAD_WIN, n = items.length, start = n, drawn = 0;
+    while (start > 0 && drawn < want) { start--; drawn += size(start); }
+    var pid = ui.thShow && ui.thShow[t.id], reveal = pid ? threadIndexOf(items, holds, pid) : -1;
+    if (reveal >= 0 && reveal < start) start = reveal;
+    else if (must >= 0 && must < start) {
+      var far = 0; for (var i = must; i < start; i++) far += size(i);
+      if (far + drawn <= THREAD_UNREAD_REACH) start = must;
+    }
+    if (start > 0 && (start === reveal || start === must)) start--;   // one piece of context above it
+    // the window never loses its top while the discussion is open: counted from the end, every reply that arrived took one message off
+    // its top, and a member reading the earlier messages saw them taken from above (the place held, the screen landed on the window's
+    // first line; Moshe 22.11.2026: jumps while scrolling). It is kept from the message it began with; a new opening starts it again (05)
+    var fromId = ui.thWin["from:" + t.id], fi = fromId ? threadIndexOf(items, holds, fromId) : -1;
+    if (fi >= 0 && fi < start) start = fi;
+    if (start < n && items[start] && items[start].id) ui.thWin["from:" + t.id] = items[start].id;
+    var earlier = 0; for (var j = 0; j < start; j++) earlier += size(j);
+    return { start: start, earlier: earlier };
+  }
+  // the line above the window: "הודעות קודמות", opening THREAD_STEP more, by a click or by itself as it comes into view
+  function threadEarlier(t, w) {
+    if (!w.start) return null;
+    var btn = h("button", { class: "btn quiet thread-earlier", type: "button", title: "להציג את ההודעות שלפני אלה", style: "display:block;margin:4px auto 16px",
+      onclick: function () { open(); } }, "הודעות קודמות (" + w.earlier + ")");
+    var done = false;
+    function open() {
+      if (done) return; done = true;
+      // the first message under the line stays where it is on the screen
+      var anchor = null;
+      for (var n = btn.nextElementSibling; n && !anchor; n = n.nextElementSibling) anchor = n.matches && n.matches("[data-post]") ? n : n.querySelector && n.querySelector("[data-post]");
+      var aid = anchor && anchor.id, top0 = anchor ? anchor.getBoundingClientRect().top : 0;
+      ui.thWin = ui.thWin || {}; ui.thWin[t.id] = (ui.thWin[t.id] || THREAD_WIN) + THREAD_STEP;
+      renderMain();
+      if (!aid) return;
+      // held there while the new messages settle above it, for two seconds, and never against the member's own scrolling: it went on
+      // with the wheel, and the hold let go at the first notch, so a shift that came a moment later was left (keepAnchor, 08)
+      keepAnchor({ id: aid, top: top0 }, 2000);
+    }
+    // by itself only when the member scrolls up towards it (a wheel up, ↑, PageUp, Home): never just because the discussion landed by it
+    function up(e) {
+      if (!btn.isConnected || done) { window.removeEventListener("wheel", up, true); window.removeEventListener("keydown", up, true); return; }
+      if (e.type === "wheel" ? e.deltaY >= 0 : !/^(ArrowUp|PageUp|Home)$/.test(e.key)) return;
+      // looked at once the scroll itself has happened (Home jumps all the way up in one key)
+      clearTimeout(up.t);
+      up.t = setTimeout(function () {
+        if (!btn.isConnected || done || btn.getBoundingClientRect().bottom <= -400) return;
+        window.removeEventListener("wheel", up, true); window.removeEventListener("keydown", up, true); open();
+      }, 250);
+    }
+    window.addEventListener("wheel", up, true); window.addEventListener("keydown", up, true);
+    return btn;
+  }
+  // a message of the discussion on the screen that is outside its window: remembered, and the window reaches down to it on the next drawing
+  function threadReveal(pid) {
+    var t = ui.thread && thread(ui.thread);
+    if (!t || !t.posts.some(function (p) { return p.id === pid; })) return false;
+    ui.thShow = ui.thShow || {};
+    if (ui.thShow[t.id] === pid) return false;
+    ui.thShow[t.id] = pid;
+    return true;
+  }
+  // the index, among items, of the piece that holds message pid (a message, or a root whose subtree has it)
+  function threadIndexOf(items, holds, pid) { for (var i = 0; i < items.length; i++) if (holds(items[i], pid)) return i; return -1; }
+
   // A link to one message lands on it exactly (Moshe 12.11.2026): it waits for the message to be drawn (a discussion still being read, a page
   // change still running), puts its top just under the discussion's sticky bar, and keeps it there for a few seconds while pictures and
   // older messages above it load and push it down; a wheel, a key or a click of the member's own ends the holding at once.
   // instant: on arrival from another page (go); a jump inside the same page glides there first.
+  // where a landed message stands: a chat bubble in the middle of its talk, a message just under the discussion's sticky bar
+  function landOff(el, sc) {
+    var sr = sc.getBoundingClientRect(), er = el.getBoundingClientRect();
+    if (el.classList.contains("bubble")) return er.top + er.height / 2 - (sr.top + sc.clientHeight / 2);
+    var nav = sc.querySelector(".thread-nav"), top = sr.top + (nav && nav.offsetParent ? nav.offsetHeight : 0) + 12;
+    return er.top - top;
+  }
   function flash(id, instant, tries) {
     var el = document.getElementById("post-" + id);
     if (!el) {
       tries = tries || 0;
+      // a message of this discussion outside the window drawn now: the window opens down to it (threadWindow)
+      if (tries === 1 && threadReveal(id)) renderMain();
       if (tries === 1 && ui.collapsed && Object.keys(ui.collapsed).length) { ui.collapsed = {}; renderMain(); }
       if (tries < 80) setTimeout(function () { flash(id, instant, tries + 1); }, 75);
       return;
     }
     var fold = el.querySelector(".body.folded");
     if (fold) { (ui.unfold = ui.unfold || {})[id] = true; fold.classList.remove("folded"); var fm = el.querySelector(".fold-more"); if (fm) fm.remove(); }
@@ -198,38 +280,50 @@
     var sc = scrollerOf(el);
     if (!sc || sc === document.scrollingElement) { el.scrollIntoView({ block: "center", behavior: instant ? "instant" : "smooth" }); return; }
     if (flash.stop) flash.stop();   // one hold at a time: a newer jump replaces an older one
     var bubble = el.classList.contains("bubble");
     function off() {
       var cur = document.getElementById("post-" + id); if (cur && cur !== el) el = cur;
-      var sr = sc.getBoundingClientRect(), er = el.getBoundingClientRect();
-      // a chat bubble sits in the middle of its talk; a message stands just under the discussion's sticky bar
-      if (bubble) return er.top + er.height / 2 - (sr.top + sc.clientHeight / 2);
-      var nav = sc.querySelector(".thread-nav"), top = sr.top + (nav && nav.offsetParent ? nav.offsetHeight : 0) + 12;
-      return er.top - top;
+      // a chat bubble lands in the middle of its talk, and once the landing has settled it stays where it is on the screen: the list's own
+      // height may change under it (the writing bar, the "כותב…" line), and holding it at the middle moved it by that much (measured: 168 px)
+      if (lockTop != null && el.classList.contains("bubble")) return el.getBoundingClientRect().top - sc.getBoundingClientRect().top - lockTop;
+      return landOff(el, sc);
     }
     // still arriving above the message: older messages of the discussion, or pictures not loaded yet
     function settling() {
       var t = space(ui.space) && ui.thread ? thread(ui.thread) : null;
       if (t && t.older && LIVE) return true;
       var top = el.getBoundingClientRect().top;
       return [].some.call(sc.querySelectorAll("img"), function (im) { return !im.complete && im.getBoundingClientRect().top < top; });
     }
     var stop = false, start = Date.now(), quiet = Date.now(), EVS = ["wheel", "keydown", "mousedown", "touchstart"];
     function quit() { stop = true; }
-    function done() { EVS.forEach(function (ev) { window.removeEventListener(ev, quit, true); }); if (flash.stop === quit) flash.stop = null; }
+    var watch = [], glideTill = 0;
+    // the move that keeps the message in place, within what the scroller can do: a message near the end of a talk cannot come to its middle,
+    // and is then simply left where it is (not asked to move again and again)
+    var lockTop = null;
+    function keep(min) { var d = off(), to = Math.max(0, Math.min(sc.scrollHeight - sc.clientHeight, sc.scrollTop + d)); if (Math.abs(to - sc.scrollTop) > min) { sc.scrollTo({ top: to, behavior: "instant" }); quiet = Date.now(); } }
+    function fix() { if (stop || Date.now() < glideTill || (!el.isConnected && !document.getElementById("post-" + id))) return; keep(1); }
+    function done() { watch.forEach(function (w) { try { w.disconnect(); } catch (e) {} }); watch = []; EVS.forEach(function (ev) { window.removeEventListener(ev, quit, true); }); if (flash.stop === quit) flash.stop = null; }
     flash.stop = quit;
     EVS.forEach(function (ev) { window.addEventListener(ev, quit, { passive: true, capture: true }); });
     var glide = !instant && !STILL;
+    glideTill = glide ? Date.now() + 650 : 0;
+    // every child of the scroller is watched for its size, also one drawn again later (a bubble merged in anew: its picture loads after)
+    var ro = window.ResizeObserver ? new ResizeObserver(fix) : null, seeAll = function () { if (ro) [].forEach.call(sc.children, function (c) { ro.observe(c); }); };
+    if (ro) { seeAll(); watch.push(ro); }
+    if (window.MutationObserver) { var mo = new MutationObserver(function () { seeAll(); fix(); }); mo.observe(sc, { childList: true, subtree: true }); watch.push(mo); }
     // the scroller glides by its own CSS (scroll-behavior: smooth), so the holding moves are said to be instant
     sc.scrollTo({ top: sc.scrollTop + off(), behavior: glide ? "smooth" : "instant" });
+    // the place a bubble is held at: taken when the landing (and the panel's own opening) is over, after one last move to the middle
+    if (el.classList.contains("bubble")) setTimeout(function () { if (stop) return; keep(1); lockTop = el.getBoundingClientRect().top - sc.getBoundingClientRect().top; }, glide ? 1300 : 700);
     // after the glide (if any), the place is held for at least 3 seconds, and on while anything above it still loads (12 at most):
     // whatever grows above the message, it stays where it landed
     setTimeout(function hold() {
       if (stop || (!el.isConnected && !document.getElementById("post-" + id))) { done(); return; }
-      var d = off(); if (Math.abs(d) > 2) { sc.scrollTo({ top: sc.scrollTop + d, behavior: "instant" }); quiet = Date.now(); }
+      keep(2);
       var now = Date.now();
       if (now - start < 12000 && (now - start < 3000 || settling() || now - quiet < 1500)) setTimeout(hold, 50); else done();
     }, glide ? 650 : 50);
   }
 
   // audit 10.11.2026: a mark someone else just added (it came live) ticks once on its count; one's own marks have their own motion
@@ -253,45 +347,65 @@
     RX_SEEN[p.id] = 1;
     var key = t ? t.id : s.id;
     var likedMe = (r["👍"] || []).indexOf(state.me) !== -1;
     // Moshe 12.11.2026: "השב" and the like stand at rest; quoting and keeping (.sec) come up with the message under the pointer or in focus
     return h("div", { class: "acts" },
       chips,
-      h("button", { class: "act act-reply", type: "button", onclick: function () { startReply(key, p, false); } }, icon("reply"), "השב"),
+      // the like first, at the right, and "השב" after it (Moshe 22.11.2026)
       p.author === state.me ? null : likeButton(p, likedMe),
+      h("button", { class: "act act-reply", type: "button", onclick: function () { startReply(key, p, false); } }, icon("reply"), "השב"),
       h("span", { class: "sec" },
       h("button", { class: "act", type: "button",
         onmousedown: function () { captureSel(p.id); },
         onclick: function () { startReply(key, p, true); } }, icon("quote"), "ציטוט"),
       // the simplification scan (12.11.2026): on hover only "השב", the like and the quote; link, saving, unread and editing wait in ⋯
       moreMenu(p, [
       h("button", { class: "act", type: "button", title: "העתקת קישור ישיר להודעה", onclick: function () { copyLink(p); renderMain(); } }, icon("link"), "קישור"),
+      p.pending ? null : h("button", { class: "act", type: "button", title: "העתקת ההודעה כטקסט נקי, עם שם הכותב והקישור אליה", onclick: function () { copyMessage(p); renderMain(); } }, icon("copy"), "העתקת הודעה"),
       t && !p.pending && p.author !== AI ? saveBtn(t, p) : null,
       // "סימון כלא נקרא" on a message: it and what comes after it are unread again, and the discussion waits in "לא נקראו"
       t && !p.pending && p.author !== state.me ? h("button", { class: "act", type: "button", title: "ההודעה, וכל מה שאחריה, יחזרו ל״לא נקראו״ שבסרגל הצד", onclick: function () {
         markUnread("t:" + t.id, p.ts - 1);
         go(s.id); toast("ההודעה סומנה כלא נקראה. היא מחכה לך ב״לא נקראו״ שבסרגל הצד");
       } }, icon("unread"), "סימון כלא נקרא") : null,
       // one's own message, or any message for the management: editing leaves a quiet "נערך" mark
       (p.author === state.me || isAdmin()) && !p.pending && p.author !== AI ? h("button", { class: "act", type: "button", onclick: function () { ui.editing = p.id; ui.more = null; renderMain(); } }, icon("edit"), "עריכה") : null]))
     );
   }
 
-  // a click likes; resting on the button (or a long press) opens the other reactions
+  // "העתקת הודעה" (a member's request, 18.11.2026): the words as clean text, without the writing marks (plain), the Name as the site shows it,
+  // and under them a line with the writer's name and the link to the message (as copyLink builds it)
+  function copyMessage(p) {
+    var text = godName(plain(p.text)).replace(/\n{3,}/g, "\n\n").trim();
+    var all = (text ? text + "\n\n" : "") + user(p.author).name + " · " + PAGE_URL + "#m-" + p.id;
+    var fail = function () { toast("לא הצלחתי להעתיק"); };
+    try { navigator.clipboard.writeText(all).then(function () { toast("ההודעה הועתקה"); }, fail); } catch (e) { fail(); }
+  }
+
+  // a click likes; resting on the button (or a long press) opens the other reactions.
+  // Moshe 22.11.2026: a member may give several different marks to one message, as in the margin notes; each mark is given or taken back
+  // by itself (a click on a mark already given takes back only that one). The like is no longer swapped for a mark picked right after it
   function likeButton(p, likedMe) {
     var pop = h("span", { class: "react-pop", role: "menu", hidden: true }, EMOJI.map(function (e) {
       var on = ((p.reactions || {})[e] || []).indexOf(state.me) !== -1;
-      return h("button", { type: "button", role: "menuitem", class: on ? "on" : null, title: REACT[e].label,
-        onclick: function (ev) { ev.stopPropagation(); toggleReact(p, e); } }, icon(REACT[e].icon), h("span", { text: REACT[e].label }));
+      return h("button", { type: "button", role: "menuitem", class: on ? "on" : null, title: REACT[e].label, "data-rx": e,
+        onclick: function (ev) {
+          ev.stopPropagation();
+          toggleReact(p, e);   // the mark as it is now (postNow inside): given if not, taken back if it is, the others untouched
+        } }, icon(REACT[e].icon), h("span", { text: REACT[e].label }));
     }));
     var showT, hideT, pressT, longPressed = false;
-    function show() { clearTimeout(hideT); pop.hidden = false; }
+    // the list shows the marks as they are now, each time it opens
+    function show() { clearTimeout(hideT); var r = postNow(p).reactions || {}; pop.querySelectorAll("button[data-rx]").forEach(function (b) { b.classList.toggle("on", (r[b.getAttribute("data-rx")] || []).indexOf(state.me) !== -1); }); pop.hidden = false; }
     function hide() { clearTimeout(showT); hideT = setTimeout(function () { pop.hidden = true; }, 220); }
     var btn = h("button", { class: "act like-btn", type: "button", "aria-pressed": likedMe ? "true" : "false", "aria-haspopup": "menu", "data-rx": "👍",
       title: "לייק. השהה את העכבר לסימונים נוספים",
-      onclick: function () { if (longPressed) { longPressed = false; return; } toggleReact(p, "👍"); },
+      onclick: function () {
+        if (longPressed) { longPressed = false; return; }
+        toggleReact(p, "👍");
+      },
       onkeydown: function (e) { if (e.key === "ArrowUp") { e.preventDefault(); show(); var f = pop.querySelector("button"); if (f) f.focus(); } },
       onpointerdown: function (e) { if (e.pointerType === "touch") pressT = setTimeout(function () { longPressed = true; show(); }, 450); },
       onpointerup: function () { clearTimeout(pressT); } },
       icon("like"), "לייק");
     return h("span", { class: "like-wrap",
       onmouseenter: function () { clearTimeout(hideT); showT = setTimeout(show, 380); },
@@ -332,13 +446,17 @@
       ta.focus({ preventScroll: true }); ta.scrollIntoView({ block: "center", behavior: STILL ? "auto" : "smooth" });
       var box = ta.closest(".composer"), rp = box && box.querySelector(".replying");
       if (rp && !STILL) { rp.classList.remove("rp-in"); void rp.offsetWidth; rp.classList.add("rp-in"); }
     }
   }
 
+  // the message as it is now, by its id: a live redraw may have replaced the state since the button was drawn, and a mark made on the old
+  // copy was decided by the old marks and kept on a copy no one sees ("הלייק לא נכתב, ו׳מסכים׳ עולה ונעלם", a member's report, 18.11.2026)
+  function postNow(p) { var c = p && findPost(p.id), q = c && c.list.find(function (x) { return x.id === p.id; }); return q || p; }
   function toggleReact(p, e) {
+    p = postNow(p);
     p.reactions = p.reactions || {};
     var arr = p.reactions[e] = p.reactions[e] || [];
     var i = arr.indexOf(state.me);
     // no marking one's own message (the database holds the same rule, update-48.sql); taking back an old mark is still allowed
     if (i === -1 && p.author === state.me) { if (!arr.length) delete p.reactions[e]; toast("אי אפשר לסמן את ההודעה של עצמך."); return; }
     if (i === -1) arr.push(state.me); else arr.splice(i, 1);
