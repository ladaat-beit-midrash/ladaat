Below is the diff of the last 7 days for site/src/js/06-side.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/06-side.js b/site/src/js/06-side.js
index fa1c980..6942521 100644
--- a/site/src/js/06-side.js
+++ b/site/src/js/06-side.js
@@ -65,50 +65,71 @@
   function foldSave(key, open) { foldMem[key] = open; if (open) delete foldShut[key]; else foldShut[key] = true; }
   // "קראתי לאחרונה" (Moshe 12.11.2026): the last five discussions or articles the member opened, newest first, with the place on the page;
   // kept in this browser only (no server traffic for a scroll)
   function recentKey() { return "lx-recent:" + (state && state.me || ""); }
   function recentList() { try { var a = JSON.parse(localStorage.getItem(recentKey()) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
   function recentSave(a) { try { localStorage.setItem(recentKey(), JSON.stringify(a.slice(0, 8))); } catch (e) {} }
-  function recentTouch(tid) {
+  function recentTouch(tid, sid) {
     var a = recentList(), old = a.find(function (x) { return x.t === tid; });
-    recentSave([{ t: tid, y: old ? old.y : 0 }].concat(a.filter(function (x) { return x.t !== tid; })));
+    // the place and the title are kept too: the page holds only the last days (smallSignIn), so an older article read through a link is not
+    // held after the next sign-in; it stays in the list and opens again by itself (the page reads it when it opens), Moshe's report 18.11.2026
+    var t = thread(tid), e = { t: tid, y: old ? old.y : 0, s: t ? t.spaceId : sid || old && old.s, n: t ? t.title : old && old.n };
+    recentSave([e].concat(a.filter(function (x) { return x.t !== tid; })));
   }
   // "המשך מאיפה שעצרת" (Moshe 15.11.2026): per discussion, the message the member was reading when they stopped (a message, not a pixel:
   // the page above it can grow), and whether they had reached its end. In this browser only, the last 200 discussions
   function stopKey() { return "lx-stop:" + (state && state.me || ""); }
   function stopAll() { try { var o = JSON.parse(localStorage.getItem(stopKey()) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
-  function stopGet(tid) { var r = stopAll()[tid]; return r && r.p ? r : null; }
-  function stopSave(tid) {
+  // across devices (Moshe 18.11.2026): the stop is also kept in the member's prefs on the server (prefs.stops, the last 60), written when the
+  // discussion is left or the window goes to the background; the newer of the two wins, so the computer, another browser and the installed
+  // app open at the same place. The read marks it leans on are on the server already
+  function stopGet(tid) {
+    var r = stopAll()[tid], sv = state && state.me ? (prefsOf(state.me).stops || {})[tid] : null;
+    if (sv && sv.p && (!r || !r.p || (sv.ts || 0) > (r.ts || 0))) r = sv;
+    return r && r.p ? r : null;
+  }
+  function stopSave(tid, server) {
     var sc = document.getElementById("scroller"), posts = [].slice.call(document.querySelectorAll("#main .article[data-post], #main .posts .post[data-post]"));
     if (!tid || !sc || !posts.length) return;
     // the message that stands at the reading line (a third of the way down the screen)
     var line = sc.getBoundingClientRect().top + sc.clientHeight * .3, at = posts[0];
     posts.forEach(function (el) { if (el.getBoundingClientRect().top <= line) at = el; });
     var end = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 80 || at === posts[posts.length - 1];
     var o = stopAll(); o[tid] = { p: at.getAttribute("data-post"), end: end, ts: Date.now() };
     var ks = Object.keys(o);
     if (ks.length > 200) ks.sort(function (a, b) { return (o[a].ts || 0) - (o[b].ts || 0); }).slice(0, ks.length - 200).forEach(function (k) { delete o[k]; });
     try { localStorage.setItem(stopKey(), JSON.stringify(o)); } catch (e) {}
+    if (server && state && state.me) {
+      var pr = prefsOf(state.me), sv = pr.stops = pr.stops || {}, was = sv[tid];
+      if (was && was.p === o[tid].p && was.end === o[tid].end) return;   // nothing new to send
+      sv[tid] = o[tid];
+      var sk = Object.keys(sv); if (sk.length > 60) sk.sort(function (a, b) { return (sv[a].ts || 0) - (sv[b].ts || 0); }).slice(0, sk.length - 60).forEach(function (k) { delete sv[k]; });
+      saveSoon();
+    }
   }
   // the quiet word over the message the page came back to: kept in ui.resumeAt, so every drawing of the discussion keeps it (17-forum-posts),
   // until the member moves to another page; put into the page already drawn at once
   function resumeMark(pid, tries) {
     ui.resumeAt = pid;
     var el = document.getElementById("post-" + pid), meta = el && el.querySelector(":scope > .b > .meta"), who = meta && meta.querySelector(":scope > .name-link, :scope > b");
     if (!meta) { if ((tries || 0) < 80 && ui.resumeAt === pid) setTimeout(function () { resumeMark(pid, (tries || 0) + 1); }, 75); return; }
-    if (!meta.querySelector(":scope > .resume-mark")) meta.insertBefore(h("span", { class: "resume-mark", text: "המשכת מכאן" }), who ? who.nextSibling : null);
+    if (!meta.querySelector(":scope > .resume-mark")) meta.insertBefore(h("span", { class: "resume-mark", text: "כאן עצרת" }), who ? who.nextSibling : null);
   }
   function recentY(tid, y) { var a = recentList(), x = a.find(function (r) { return r.t === tid; }); if (x && x.y !== y) { x.y = y; recentSave(a); } }
   function recentSection() {
-    var cur = ui.thread, rows = recentList().map(function (r) {
-      var t = thread(r.t); if (!t || t.id === cur || visibleThreads().indexOf(t) === -1) return null;
-      var s = space(t.spaceId); if (!s || s.kind === "chat") return null;
-      return h("li", null, h("button", { class: "navitem recent-item", type: "button", title: t.title + " · " + user(t.author).name,
-        onclick: function () { go.resume = r.y || 0; go(t.spaceId, t.id); } },
-        h("span", { class: "nm", text: t.title })));   // the writer only in the hover title (the simplification scan, 12.11.2026)
+    var cur = ui.thread, list = recentList(), fix = false, rows = list.map(function (r) {
+      if (r.t === cur) return null;
+      var t = thread(r.t), sid = t ? t.spaceId : r.s, title = t ? t.title : r.n;
+      if (t && (r.s !== t.spaceId || r.n !== t.title)) { r.s = t.spaceId; r.n = t.title; fix = true; }   // what it is called, once it is held
+      if (t ? visibleThreads().indexOf(t) === -1 : !(sid && title)) return null;   // one not held now: by what was kept when it was read
+      var s = space(sid); if (!s || s.kind === "chat" || !canSee(s)) return null;
+      return h("li", null, h("button", { class: "navitem recent-item", type: "button", title: title + (t ? " · " + user(t.author).name : ""),
+        onclick: function () { go.resume = r.y || 0; go(sid, r.t); } },
+        h("span", { class: "nm", text: title })));   // the writer only in the hover title (the simplification scan, 12.11.2026)
     }).filter(Boolean).slice(0, 5);
+    if (fix) recentSave(list);
     return rows.length ? foldSection("recent", "קראתי לאחרונה", h("ul", { class: "navlist recent-list" }, rows)) : null;
   }
   function foldSection(key, title, body, forced, extra) {
     var unread = 0;
     if (body && body.querySelectorAll) body.querySelectorAll(".unread-b").forEach(function (b) { unread += parseInt(b.textContent, 10) || 0; });
     var open = forced || foldOpen(key) || (unread > 0 && !foldShut[key]), id = "fold-" + key;
@@ -172,27 +193,41 @@
       list.length ? h("div", { class: "sp-grid" }, list.map(tile)) :
         h("div", { class: "sp-empty" },
           h("p", { text: forum ? "עוד אין לך פורום פרטי. פורום פרטי הוא מקום לחבורת לימוד: פותחים אותו ומזמינים אליו את מי שרוצים." : "עוד אין לך שיחות פרטיות. אפשר לפתוח שיחה עם חבר אחד או עם כמה חברים יחד." }),
           h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: kind }); } }, icon("plus"), forum ? "פתיחת פורום ראשון" : "פתיחת שיחה ראשונה")));
   }
   // a group heading: with SIDE_LINKS it opens the page of the whole group
-  function sideHead(title, page) {
-    if (!SIDE_LINKS) return title;
-    return h("button", { class: "side-link", type: "button", "aria-current": ui.space === page ? "true" : "false", title: "כל ה" + title, onclick: function () { go(page); } },
-      title, h("span", { class: "go", "aria-hidden": "true" }));
-  }
   // an empty private place in the sidebar: a quiet invitation (an icon, one line, and the action in the site's blue) that is itself the way in
   // an empty private forum or chat list: one quiet line of text with the action as an inline link (Moshe 10-11.11.2026)
   function sideLine(text, cta, onpick) {
     return h("p", { class: "side-empty-line" }, text + " ", h("button", { class: "side-empty-link", type: "button", onclick: onpick }, cta));
   }
   function sideEmpty(ic, text, cta, onpick) {
     return h("button", { class: "side-empty", type: "button", onclick: onpick },
       h("span", { class: "side-empty-ic", "aria-hidden": "true" }, icon(ic)),
       h("span", { class: "side-empty-t" }, h("span", { text: text }), h("b", { text: cta })));
   }
+  // The sign-in reads only the recent days (config recentDays), so a topic whose discussions are all older showed no number, as if it were
+  // empty, until it was opened (Yossi 21.11.2026). Its count comes from a light list of every tagged discussion (id, tags, author), read
+  // once and again after 10 minutes. The database's rules already left out what this member may not see (places, married-only, closed
+  // topics); the member's own filters are applied here, as in visibleThreads (a hidden topic, a fully blocked writer)
+  var tagLight = null, tagLightAt = 0, tagLightBusy = false;
+  function tagLightList() {
+    var db = window.LADAAT_DB;
+    if (!LIVE || !db || !db.client || !db.recentDays) return null;
+    if (!tagLightBusy && Date.now() - tagLightAt > 10 * 60000 && !offlineNow()) {
+      tagLightBusy = true; tagLightAt = Date.now();
+      db.client.from("threads").select("id, tags, author").is("deleted_at", null).neq("tags", "{}").order("created_at", { ascending: false }).limit(5000).then(function (r) {
+        tagLightBusy = false;
+        if (r.error || !Array.isArray(r.data)) return;
+        tagLight = r.data.filter(function (t) { return !threadHidden(t) && blockLevel(t.author) !== "full"; });
+        renderSide();
+      }, function () { tagLightBusy = false; });
+    }
+    return tagLight;
+  }
   function renderSide() {
     var side = document.getElementById("side");
     var myForums = myForumsList(), myChats = myChatsList();
 
     function item(id, glyph, label, unread, onclick) {
       return h("li", null, h("button", {
@@ -219,25 +254,32 @@
     side.replaceChildren();
     side.classList.add("side-cats");
     var mainList = h("ul", { class: "navlist" },
       navOn() ? null : item("__home", icon("home"), H("בית המדרש", "דף הבית"), hb),
       navOn() ? null : item("general", icon("msgs"), H("פורום", "בית המדרש"), spaceNew(space("general"))),
       // every message not read yet, by discussion: the place "סימון כלא נקרא" sends to, always in view (Moshe 12.11.2026)
-      item("__unread", icon("unreadDot"), "לא נקראו", state.spaces.filter(canSee).reduce(function (a, s) { return a + spaceNew(s); }, 0)),
+      item("__unread", icon("unreadDot"), "לא נקראו", unreadAll()),   // unread messages, = "הפורום" + "בית המדרש" in the top bar (the numbers rule)
       INSP_PAGE ? item("__insp", icon("feather"), "השראות") : null,
-      space("proposals") && canSee(space("proposals")) ? item("proposals", icon("bulb"), "הפורום של הפורום", spaceNew(space("proposals"))) : null,
       glanceVisible() ? item("__glance", icon("eye"), "בית המדרש במבט") : null,
       isAdmin() && FEATURES.admin ? item("__admin", icon("gear"), "ניהול", adminPending(), function () { ui.adminPath = []; go("__admin"); }) : null,
       // ועדת רוח האתר (update-99): its members, who are not the management, reach the queue from here
       (guardCheck(), !!GUARD && GUARD.me === true && !isAdmin()) ? item("__guard", icon("eye"), gName("committee"), GUARD.count || null, function () { guardOpen("open"); }) : null,
       // ONE_NAV (a trial): the top bar's places live here instead, so the site has one place for navigation
       [item("__articles", icon("textlines"), W("מאמרים ודיונים", "מאמרים וחידושים")), item("__events", icon("cal"), S("סיומים"))].map(function (li) { li.classList.add("one-nav-only"); return li; }));
-    var tagList = h("ul", { class: "navlist" }, topicsForYou().map(function (c) {
-      var n = visibleThreads().filter(function (t) { return (t.tags || []).indexOf(c) !== -1 && threadNew(t) > 0; }).length;
+    var light = tagLightList();
+    var tagList = h("ul", { class: "navlist" }, oqSideItem(), topicsForYou().filter(function (c) { return c !== OQ_NAME; }).map(function (c) {
+      // how many discussions the topic holds, always (Moshe 19.11.2026); the ones with new messages make it blue, and the title says how many.
+      // The count takes in the topic's older discussions too, which the sign-in does not read (tagLightList)
+      var mine = visibleThreads().filter(function (t) { return (t.tags || []).indexOf(c) !== -1; }), n = mine.filter(function (t) { return threadNew(t) > 0; }).length;
+      var ids = {}; mine.forEach(function (t) { ids[t.id] = true; });
+      (light || []).forEach(function (t) { if ((t.tags || []).indexOf(c) !== -1) ids[t.id] = true; });
+      var all = Object.keys(ids);
       return h("li", null, h("button", { class: "navitem", type: "button", "aria-current": ui.space === "__topics" && ui.tag === c ? "true" : "false",
-        onclick: function () { openTopic(c); } }, mark("·"), h("span", { class: "nm", text: c }), n ? h("span", { class: "ct ct-new", title: n === 1 ? "דיון אחד עם הודעות חדשות" : n + " דיונים עם הודעות חדשות", text: String(n) }) : null));
+        // resting on the topic starts reading its older discussions, so the page is ready, or nearly, by the click
+        onmouseenter: function () { if (LIVE && window.LADAAT_DB && window.LADAAT_DB.loadTopicThreads) window.LADAAT_DB.loadTopicThreads(c); },
+        onclick: function () { openTopic(c); } }, mark("·"), h("span", { class: "nm", text: c }), all.length ? h("span", { class: "ct" + (n ? " ct-new" : ""), title: (all.length === 1 ? "דיון אחד" : all.length + " דיונים") + (n ? (n === 1 ? ", באחד מהם הודעות חדשות" : ", ב-" + n + " מהם הודעות חדשות") : ""), text: String(all.length) }) : null));
     }));
     // with HIST_FLOAT the back and forward capsule sits at the top of this panel and stays there while the list scrolls
     var histEl = histNode();
     if (HIST_FLOAT && histEl) histEl.classList.add("side-cat", "cat-top");
     // the panel is one column of closed categories, each with its own colour: the arrows, the spaces, the topics, the private places, the tools
     add(side, [
@@ -263,13 +305,16 @@
         h("button", { class: "side-add", type: "button", title: "פתיחת פורום פרטי חדש", onclick: function () { openModal({ kind: "forum" }); } }, icon("plus"), "פורום חדש")),
       foldSection("priv-chats", "שיחות פרטיות",
         h("div", null,
           myChats.length
             ? h("ul", { class: "navlist" }, byActivity(myChats).map(function (s) {
                 var others = s.members.filter(function (m) { return m !== state.me; });
-                return item(s.id, others.length === 1 && !s.name ? avatar(others[0], "sm") : mark(String(s.members.length)), spaceTitle(s), spaceNew(s));
+                // the talk with the AI helper shows the helper's own sign, as beside its messages (Moshe 20.11.2026; it has no other member, so it was "1")
+                var sign = isAiChat(s) ? avatar(AI) : others.length === 1 && !s.name ? avatar(others[0], "sm") : mark(String(s.members.length));
+                if (isAiChat(s)) sign.classList.add("sm");
+                return item(s.id, sign, spaceTitle(s), spaceNew(s));
               }))
             : sideLine("עוד אין שיחות פרטיות.", "שיחה חדשה", function () { openModal({ kind: "chat" }); }),
           SIDE_LINKS && myChats.length ? h("button", { class: "fold-all", type: "button", onclick: function () { go("__chats"); } }, "כל השיחות הפרטיות") : null),
         ui.space === "__chats" || myChats.some(function (s) { return s.id === ui.space; }),
         h("button", { class: "side-add", type: "button", title: "פתיחת שיחה פרטית חדשה", onclick: function () { openModal({ kind: "chat" }); } }, icon("plus"), "שיחה חדשה")),
       // the topics are the last section of the same category as the private places: only the plain hairline between sections
@@ -339,12 +384,13 @@
       chip,
       s.married ? h("span", { class: "chip lock", text: "לנשואים" }) : null,
       !s.public ? avatars(s.members) : null,
       h("span", { class: "spacer" }),
       h("div", { class: "tools" },
         s.kind === "forum" ? wanderBtn() : null,
+        chorusStartBtn(s),
         // the group's members, adding members and the side panel wait in one ⋯ (the simplification scan, 12.11.2026)
         spaceMore(s),
         // the one who opened a private forum may delete it while nobody else has written in it (delete_own_space, update-47.sql)
         ownSpaceDeletable(s) ? h("button", { class: "btn quiet sm danger" + (ui.confirmDelSpace === s.id ? " armed" : ""), type: "button", title: "אפשר למחוק את הפורום רק כל עוד אף אחד אחר לא כתב בו",
           onclick: function () { if (ui.confirmDelSpace === s.id) deleteOwnSpace(s); else { ui.confirmDelSpace = s.id; renderMain(); } } },
           ui.confirmDelSpace === s.id ? "ללחוץ שוב למחיקת הפורום" : "מחיקת הפורום") : null,
@@ -391,13 +437,13 @@
     growth: { name: "צמיחה", months: [6, 7, 9], re: /אביב|פריח|צמיח|התחדש|גאולה|שורש|פרי|עץ|זית|תשובה|קמ[יח]/g, hero: "meadow-tree", veil: ["22 38 54", "20 44 56"], gold: [.26, .14],
       slots: { thread: "lib-shelves", __articles: "lib-old", proposals: "olive-sun", chat: "nat-brook", __events: "olive-grove", __home: "nat-hills", __guide: "meadow-tree", __saved: "olive-tree", __unread: "paint-lake", __glance: "light-forest2", __chavruta: "paint-stream", forum: "nat-lake-calm" } },
     dusk: { name: "דמדומים", months: [11, 12, 13], re: /תהילים|תפילה|געגוע|ציפור|שקיעה|צדיק ורע|ייסורים|ניסיון|דמעה|צער|אבל|כאב|נחמה|שקט|התבודדות|בכי/g, hero: "sky-sun", veil: ["24 30 54", "28 32 58"], gold: [.3, .18],
       slots: { thread: "lib-dark", __articles: "lib-old", proposals: "cont-birds-sea", chat: "lake-mist", __events: "desert-dusk", __home: "paint-sunset", __guide: "cont-birds-sun", __saved: "sky-sun", __unread: "cont-birds-mtn", __glance: "nat-sea", __chavruta: "sky-pink", forum: "lake-dusk" } },
     stone: { name: "אבן וירושלים", months: [12, 1], re: /ארץ ישראל|הארץ|ירושלים|כותל|אבני|מקדש|חומה|עיר|אורות הארץ/g, hero: "olive-grove", veil: ["30 36 52", "34 40 56"], gold: [.32, .2],
       slots: { thread: "lib-vault", __articles: "book-old", proposals: "desert-dusk", chat: "nat-stream", __events: "city-wall", __home: "paint-sunset", __guide: "olive-tree", __saved: "olive-grove", __unread: "cont-birds-sun", __glance: "paint-lake", __chavruta: "paint-lake2", forum: "nat-peaks" } },
-    // the themes below wait for Moshe's approval (hold: true): they are left out of the monthly choice until the flag is removed (THEME_FORCE still shows them)
+    // the themes below take part in the monthly choice like the rest (Moshe 18.11.2026: all 13 stay); a theme given hold: true would be left out of it (THEME_FORCE still shows it)
     blossom: { name: "פריחה ואביב", months: [7, 8], re: /פריח|אביב|שקד|ניצן|פרח|ורד|נטיעה|התעוררות|פסח/g, hero: "orchard-bloom", veil: ["26 42 66", "28 48 70"], gold: [.26, .14],
       slots: { thread: "lib-large", __articles: "lib-spiral", proposals: "bl-almond", chat: "nat-brook", __events: "orchard-bloom", __home: "bl-white", __guide: "bl-pink", __saved: "garden-tree", __unread: "nat-blossom", __glance: "orchard-white", __chavruta: "nat-flowers", forum: "meadow-tree" } },
     forest: { name: "יער וצל ירוק", months: [5, 9], re: /יער|צל|עצים|אילן|ענפ|שורשי|ירוק|סוכה|סוכות|סבך|חורש/g, hero: "forest-path", veil: ["16 38 54", "18 44 56"], gold: [.24, .12],
       slots: { thread: "lib-dark", __articles: "lib-old", proposals: "forest-path", chat: "forest-stream", __events: "light-forest", __home: "light-mist", __guide: "light-forest2", __saved: "nat-brook", __unread: "olive-grove", __glance: "orchard-path", __chavruta: "paint-stream", forum: "nat-hills" } },
     field: { name: "שדות וקציר", months: [9, 10], re: /קציר|שדה|שדות|חיטה|שעור|לחם|עומר|תבואה|זרע|גורן|שבועות/g, hero: "wheat-sunset", veil: ["24 40 58", "26 44 62"], gold: [.3, .18],
       slots: { thread: "lib-shelves", __articles: "book-old", proposals: "wheat-sunset", chat: "nat-stream", __events: "hay-field", __home: "wheat-soft", __guide: "wheat-hills", __saved: "paint-stream", __unread: "vine-hills", __glance: "meadow-tree", __chavruta: "paint-sunset", forum: "nat-hills" } },
