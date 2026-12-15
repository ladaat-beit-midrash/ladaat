Below is the diff of the last 7 days for site/src/js/03a-state.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/03a-state.js b/site/src/js/03a-state.js
index 090eeb1..f7324c8 100644
--- a/site/src/js/03a-state.js
+++ b/site/src/js/03a-state.js
@@ -16,13 +16,13 @@
     function take(p, s, t) { if (!p.deleted && !p.pending && p.author && p.author !== AI) out.push({ p: p, s: s, t: t }); }
     state.spaces.forEach(function (s) { if (s.public && !s.fixed && s.kind === "chat") (s.messages || []).forEach(function (p) { take(p, s, null); }); });
     state.threads.forEach(function (t) { var s = space(t.spaceId); if (s && s.public && !s.fixed && !threadHidden(t)) t.posts.forEach(function (p) { take(p, s, t); }); });
     return out;
   }
   // who may appear in a ranking or on the map: a current member who did not ask to stay out ("לא להופיע בדירוגים")
-  function rankable(id) { var u = state.users.find(function (x) { return x.id === id; }); return !!u && !u.noRank; }
+  function rankable(id) { var u = state.users.find(function (x) { return x.id === id; }); return !!u && !u.noRank && id !== TEST_ACCOUNT; }   // Moshe's test account is never ranked
   var state;
   if (LIVE) state = emptyState();
   // the demonstration site opens fresh every time
   else if (DEMO_SITE) state = null;
   else { try { state = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { state = null; } }
   if (!state || !state.users || !state.categories) state = seed();
@@ -69,15 +69,66 @@
   var quotaWarned = false;
   // on the real site only personal conveniences stay in this browser (drafts, the private AI chats);
   // everything else goes to the database, a moment after the change
   function saveLocal() {
     if (!state.me) return;
     try { localStorage.setItem(KEY + ":local:" + state.me, JSON.stringify({ drafts: state.drafts, aiChats: state.aiChats })); } catch (e) {}
+    draftsSyncSoon();
   }
   function loadLocal() {
     try { var l = JSON.parse(localStorage.getItem(KEY + ":local:" + state.me) || "null"); if (l) { state.drafts = l.drafts || {}; state.aiChats = l.aiChats || {}; } } catch (e) {}
+    draftsMerge(0);
+  }
+  // ---------- drafts that move between computers (Moshe 15.11.2026; update-128) ----------
+  // The drafts stay in this browser as before, and each one also goes to the server, private to the member. A shadow, kept here too, is
+  // what this browser knows the server holds ({key: {v, at}}): a save sends only what differs from it (2 s after the last change), and
+  // on entry the server's drafts come in: one newer than the shadow and not changed here meanwhile replaces this browser's; a draft changed
+  // here and not sent yet stays, and goes out. A deleted draft is sent as null, so it is gone on the other computer too.
+  function draftsShadowKey() { return KEY + ":drafts-sync:" + state.me; }
+  function draftsShadow() { try { return JSON.parse(localStorage.getItem(draftsShadowKey()) || "{}") || {}; } catch (e) { return {}; } }
+  function draftsShadowSave(sh) { try { localStorage.setItem(draftsShadowKey(), JSON.stringify(sh)); } catch (e) {} }
+  function draftsSyncSoon() {
+    if (!LIVE || !state.me || !window.LADAAT_DB || !window.LADAAT_DB.draftsPush || !draftsMerge.done) return;
+    clearTimeout(draftsSyncSoon.t);
+    draftsSyncSoon.t = setTimeout(function () {
+      var me = state.me, cur = (state.drafts || {})[me] || {}, sh = draftsShadow(), now = Date.now(), rows = [];
+      Object.keys(cur).forEach(function (k) { if (typeof cur[k] === "string" && (!sh[k] || sh[k].v !== cur[k])) rows.push({ key: k, value: cur[k], at: now }); });
+      Object.keys(sh).forEach(function (k) { if (!(k in cur) && sh[k].v != null) rows.push({ key: k, value: null, at: now }); });
+      if (!rows.length) return;
+      window.LADAAT_DB.draftsPush(rows).then(function (ok) {
+        if (!ok || state.me !== me) return;
+        var s2 = draftsShadow(); rows.forEach(function (x) { s2[x.key] = { v: x.value, at: x.at }; }); draftsShadowSave(s2);
+      }, function () {});
+    }, 2000);
+  }
+  // the server's drafts on entry; tried again a few times while the connection is still being set up
+  function draftsMerge(tries) {
+    if (!LIVE || !state.me || !window.LADAAT_DB || !window.LADAAT_DB.draftsPull) return;
+    var me = state.me;
+    clearTimeout(draftsMerge.t);
+    draftsMerge.t = setTimeout(function () {
+      if (state.me !== me) return;
+      window.LADAAT_DB.draftsPull().then(function (rows) {
+        if (state.me !== me) return;
+        if (!rows) { if (tries < 5) draftsMerge(tries + 1); return; }
+        state.drafts = state.drafts || {};
+        var cur = state.drafts[me] = state.drafts[me] || {}, sh = draftsShadow(), changed = false;
+        rows.forEach(function (r) {
+          var was = sh[r.key];
+          if (was && r.at <= was.at) return;                                   // nothing new on the server for this one
+          var localEdited = was ? cur[r.key] !== (was.v == null ? undefined : was.v) : r.key in cur;
+          if (localEdited && cur[r.key] !== r.value) return;                    // changed here since: this browser's version goes out
+          if (r.value == null) { if (r.key in cur) { delete cur[r.key]; changed = true; } }
+          else if (cur[r.key] !== r.value) { cur[r.key] = r.value; changed = true; }
+          sh[r.key] = { v: r.value, at: r.at };
+        });
+        draftsShadowSave(sh);
+        draftsMerge.done = true;
+        if (changed) { ui.drafts = cur; saveLocal(); if (typeof render === "function") render(); } else draftsSyncSoon();
+      }, function () { if (tries < 5) draftsMerge(tries + 1); });
+    }, tries ? 2000 : 1200);
   }
   function save() {
     if (LIVE) {
       saveLocal();
       clearTimeout(save.t); save.waiting = true; save.count = (save.count || 0) + 1;
       save.t = setTimeout(function () { save.waiting = false; if (state.me) window.LADAAT_DB.sync(state); }, 90);
@@ -130,14 +181,13 @@
     return Date.now() - me().joined >= 7 * DAY || reads >= 25;
   }
   function first(id) { return user(id).name.split(" ")[0]; }
   function space(id) { return state.spaces.find(function (s) { return s.id === id; }) || (typeof ui !== "undefined" && ui && ui.dmDraft && ui.dmDraft.id === id ? ui.dmDraft : undefined); }
   function thread(id) { return state.threads.find(function (t) { return t.id === id; }); }
   function members(s) { return s.public ? state.users.map(function (u) { return u.id; }) : s.members; }
-  var PROPOSALS_FORUM = false;   // "הפורום של הפורום": hidden for now (Moshe, 6.11.2026); true brings it back as it was
-  function canSee(s) { if (s.id === "proposals" && !PROPOSALS_FORUM) return false; return s.public || s.members.indexOf(state.me) !== -1; }
+  function canSee(s) { if (s.id === "proposals") return false; return s.public || s.members.indexOf(state.me) !== -1; }
   function spaceTitle(s) {
     if (s.name) return s.name;
     return s.members.filter(function (m) { return m !== state.me; }).map(first).join(", ") || "צ'אט";
   }
   function spaceTitleNeutral(s) { return s.name || s.members.map(first).join(" ו"); }
   // a closed tag ("תגית סגורה"): only the members the management invited, and the management, see it and the discussions that carry it.
@@ -288,14 +338,14 @@
   }
   // the text without its writing marks (## heading, **bold**, __underline__, *italic*, ||hidden||, [word](link), {{word|note}}, "> " quotes, list dashes),
   // for every place that shows only a preview: the home page, lists, notifications, mail and search
   function plain(t) {
     return String(t == null ? "" : t)
       .replace(/^[ \t]*#{1,6}[ \t]+/gm, "").replace(/^[ \t]*>[ \t]?/gm, "").replace(/^[ \t]*[•-][ \t]+/gm, "")
-      .replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/g, "$1").replace(/\{\{([^|{}\n]+)\|[^{}\n]+\}\}/g, "$1")
-      .replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, "$1").replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/__([^_\n]+)__/g, "$1").replace(/(?<![*\w])\*([^*\n]+)\*(?![*\w])/g, "$1");
+      .replace(/\[([^\]\n]+)\]\([a-z][a-z0-9+.-]*:[^\s)]+\)/gi, "$1").replace(/\{\{([^|{}\n]+)\|[^{}\n]+\}\}/g, "$1")
+      .replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, "$1").replace(/\{-([^{}\n]+)-\}|\{\+([^{}\n]+)\+\}/g, "$1$2").replace(/\*\*(\*[^*\n]+\*|[^*\n]+)\*\*/g, "$1").replace(/__([^_\n]+)__/g, "$1").replace(/(?<![*\w])\*([^*\n]+)\*(?![*\w])/g, "$1");
   }
   function snippet(text, n) { text = godName(plain(text)).replace(/\s+/g, " ").trim(); return text.length > n ? text.slice(0, n) + "…" : text; }
   // "שמירת שם ה׳" (Moshe 15.11.2026, from a member's request): what the site SHOWS of a message or a source writes the Name as people write it
   // on paper that may be thrown away. What is stored does not change (editing shows the words as written, search finds them).
   //   יהוה, with or without vowels and cantillation, and with a prefix letter (ליהוה, ויהוה)        -> ה׳ (ל־ה׳ keeps its prefix: לה׳)
   //   אלהים and its forms (אלוהים, אלהינו, אלהיך, אלהיכם, אלהיו, אלהי, אלוה), with a prefix             -> the ה becomes ק (אלקים)
@@ -321,25 +371,29 @@
   function markRead(key) { var at = Date.now(); (state.reads[state.me] = state.reads[state.me] || {})[key] = at; saveDirect(function () { return [window.LADAAT_DB.rows.read(key, at)]; }); }
   // "סימון כלא נקרא": the read mark goes back to just before the message (ts), and leaving the page must not mark it read again (leaveRead)
   function markUnread(key, ts) {
     (state.reads[state.me] = state.reads[state.me] || {})[key] = ts; ui.unreadHold = key;
     saveDirect(function () { return [window.LADAAT_DB.rows.read(key, ts)]; });
   }
-  function isNew(p, key, ts) { return p.author !== state.me && p.ts > (ts == null ? readTs(key) : ts); }
+  function isNew(p, key, ts) { return p.author !== state.me && !p.deleted && p.ts > (ts == null ? readTs(key) : ts); }   // a deleted message (its empty place) is never new
   // With the small sign-in (config smallSignIn) the page holds only the last days, so the server counts what is unread (state.unread,
   // update-62.sql), as it was at the sign-in; what arrived since is added here, and a read mark made since makes the page's own count the answer
   function countNew(items, key) {
     var ts = readTs(key), local = items.filter(function (p) { return isNew(p, key, ts); }).length, u = state.unread;
     if (!u || !Object.prototype.hasOwnProperty.call(u.n, key) || ts > u.at) return local;
     return Math.max(local, u.n[key] + items.filter(function (p) { return p.ts > u.at && isNew(p, key, ts); }).length);
   }
   function threadNew(t) { return countNew(t.posts, "t:" + t.id); }
+  // The numbers rule (Moshe 22.11.2026, Yossi b1714918), as Moshe corrected it: one way of counting everywhere, UNREAD MESSAGES ("בספירה
+  // הכללית כן יחשבו לפי הודעות, ולא תהיה שיטת ספירה כפולה"). Every count comes from here: a place is the sum of its discussions' unread
+  // messages, or a chat's own; and the sums add up: "הפורום" + "בית המדרש" in the top bar = "לא נקראו" in the side bar (unreadAll)
   function spaceNew(s) {
     if (s.kind === "chat") return countNew(s.messages, "s:" + s.id);
     return threadsOf(s.id).reduce(function (a, t) { return a + threadNew(t); }, 0);
   }
+  function unreadAll() { return state.spaces.filter(canSee).reduce(function (a, s) { return a + spaceNew(s); }, 0); }
   function allItems() {
     var out = [];
     state.spaces.filter(canSee).forEach(function (s) {
       if (s.kind === "chat") s.messages.forEach(function (p) { out.push({ p: p, s: s, t: null, key: "s:" + s.id, list: s.messages }); });
       else threadsOf(s.id).forEach(function (t) { t.posts.forEach(function (p) { out.push({ p: p, s: s, t: t, key: "t:" + t.id, list: t.posts }); }); });
     });
@@ -350,12 +404,15 @@
   function repliesToMe(x) {
     if (x.p.author === state.me) return false;
     var par = parentOf(x);
     return (par && par.author === state.me) || (x.p.quote && x.p.quote.author === state.me);
   }
   function awaitingMe(x) {
+    // the AI representative never waits for an answer, and nothing in the member's own private AI chat does (Moshe 18.11.2026): every list
+    // built on this (ממתין לתשובתך, its count, the chip, the weekly summary, my day) leaves them out
+    if (x.p.author === AI || (typeof isAiChat === "function" && isAiChat(x.s))) return false;
     return !x.list.some(function (q) { return q.author === state.me && q.ts > x.p.ts; });
   }
   function homeBadge() {
     return allItems().filter(function (x) { return (mentionsMe(x.p) || repliesToMe(x)) && isNew(x.p, x.key); }).length;
   }
 
@@ -427,16 +484,21 @@
       out.push({ block: true, text: inner });
       i = end + 1;
     }
     keep();
     return out;
   }
+  // a message with the marks that the reading face (Heebo) does not have, the cantillation and the meteg (text pasted from a source),
+  // is set whole in Noto Sans Hebrew, which has every Hebrew mark: otherwise those letters alone fell to another face and their marks
+  // stood apart (a member's report, 18.11.2026). Text without them, vowelled or not, looks as before
+  var NQ_RE = /[֑-ֽ֯ׄ-׆]/;
   function bodyEl(text, cls) {
+    cls = (cls || "body") + (NQ_RE.test(String(text)) ? " nq" : "");
     var parts = spoilParts(text);
     if (parts.some(function (x) { return x.block; })) {
-      var box = h("div", { class: cls || "body" });
+      var box = h("div", { class: cls });
       parts.forEach(function (x, i) {
         if (x.block) { box.appendChild(spoilerEl(bodyEl(x.text, "spoil-txt spoil-blk-txt"), true)); return; }
         var b = bodyEl(x.text, "spoil-run"); while (b.firstChild) box.appendChild(b.firstChild);
         if (i < parts.length - 1) box.appendChild(document.createTextNode("\n"));
       });
       return box;
