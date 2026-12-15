Below is the diff of the last 7 days for site/src/js/05-render-top.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/05-render-top.js b/site/src/js/05-render-top.js
index 6ca1772..272bbbb 100644
--- a/site/src/js/05-render-top.js
+++ b/site/src/js/05-render-top.js
@@ -63,12 +63,24 @@
         save();
       }
     }
     // a simcha pops up once on each member's next visit (not on Shabbat and Yom Tov); seen once shown, whatever the member clicks
     // one simcha per visit at most; another waits for the next visit
     if (!ui.modal && ui.tour == null && !nextSimcha.shown && !writing) { var sm = nextSimcha(); if (sm) { nextSimcha.shown = true; state.simchasSeen = state.simchasSeen || {}; (state.simchasSeen[state.me] = state.simchasSeen[state.me] || []).push(sm.id); save(); ui.modal = { kind: "mazal", id: sm.id }; } }
+    // once a month, a quiet question (Moshe 18.11.2026): "איזו הצעת ייעול יש לך לאתר?", after half a minute on the site; never on Shabbat or
+    // Yom Tov, never in a new member's first days, never over writing or another window; once shown, not again that month (prefs.ideaAsk)
+    if (!askIdea.t && askIdeaDue()) askIdea.t = setTimeout(function () {
+      var w2 = document.activeElement && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName);
+      if (ui.modal || ui.tour != null || w2 || document.hidden || !askIdeaDue()) { askIdea.t = 0; return; }
+      prefsOf(state.me).ideaAsk = askIdeaMonth(); save(); openModal({ kind: "askIdea" });
+    }, 30000);
+    // "ברוך הבא" (update-131): the new member sees who welcomed him, once, and again only when more have (prefs.welcomedSeen: how many he saw)
+    if (!ui.modal && ui.tour == null && !writing && !welcomeDue()) {
+      var wm = (state.simchas || []).find(function (x) { return x.kind === "welcome" && x.member === state.me; }), pw = prefsOf(state.me);
+      if (wm && (wm.wishes || []).length > (pw.welcomedSeen || 0)) { pw.welcomedSeen = wm.wishes.length; save(); ui.modal = { kind: "welcomed", id: wm.id }; }
+    }
     // "חדש: מצב אופליין": once per member (prefs.offlineIntro, on the server), marked as it is shown; not on the demo site, not while offline
     if (LIVE && !DEMO_SITE && state.me && !ui.modal && ui.tour == null && !writing && window.LADAAT_DB.offlineCopy && !(window.LADAAT_DB.offline && window.LADAAT_DB.offline())) {
       var pfo = prefsOf(state.me); if (!pfo.offlineIntro) { pfo.offlineIntro = true; save(); ui.modal = { kind: "offlineIntro" }; }
     }
     // a credit gift from the management: one thank-you window per gift, once, marked seen as it is shown (never on Shabbat or Yom Tov)
     if (LIVE && !ui.modal && ui.tour == null && giftQueue.length && !writing && !quietNow()) { var gf = giftQueue.shift(); ui.modal = { kind: "gift", gift: gf }; window.LADAAT_DB.markGiftSeen(gf.id).then(function () {}, function () {}); }
@@ -106,20 +118,22 @@
       h("button", { class: "hist", type: "button", "aria-label": histLabel("חזרה", hist.back), title: histLabel("חזרה", hist.back), disabled: !hist.back.length, onclick: goBack }, icon("next")),
       h("button", { class: "hist", type: "button", "aria-label": histLabel("קדימה", hist.fwd), title: histLabel("קדימה", hist.fwd), disabled: !hist.fwd.length, onclick: goFwd }, icon("prev")));
     histNode().replaceChildren(arrows);
     // what is still unread in each place, in a small gold ring beside its name (the side bar no longer lists these places)
     var gen = space("general");
     // בית המדרש: what is unread everywhere else (groups, private forums, chats); הפורום: the open forum; סיומים: new events
+    // the numbers rule (Moshe 22.11.2026, as he set it again): unread messages, the same count as "לא נקראו" in the side bar (unreadAll); "בית המדרש"
+    // is no longer the larger of two different counts (it was max(the rest, the tags and replies to the member), which matched nothing)
     var genN = gen && canSee(gen) ? spaceNew(gen) : 0;
-    var allN = state.spaces.filter(canSee).reduce(function (a, s) { return a + spaceNew(s); }, 0);
-    var counts = { __home: Math.max(allN - genN, homeBadge()), general: genN, __events: newEventsCount() };
+    var allN = unreadAll();
+    var counts = { __home: allN - genN, general: genN, __events: newEventsCount() };
     nav.replaceChildren.apply(nav, [].concat(items.map(function (x) {
       var n = counts[x[0]] || 0;
       return h("button", { type: "button", "aria-current": ui.space === x[0] ? "true" : "false", onclick: function () { go(x[0]); } },
         h("span", { class: "nav-w" }, x[1],
-          n ? h("span", { class: "nav-ct", "data-ck": "top:" + x[0], title: n + (x[0] === "__events" ? " חדשים" : " שלא נקראו"), text: n > 99 ? "99+" : String(n) }) : null));
+          n ? h("span", { class: "nav-ct", "data-ck": "top:" + x[0], title: x[0] === "__events" ? n + " חדשים" : n + " שלא נקראו", text: n > 99 ? "99+" : String(n) }) : null));
     })).concat([NAV_TAB || (NAV_TAB = h("span", { class: "nav-tab", "aria-hidden": "true" }))]));
     placeNavTab();
     renderBell();
     var slot = document.getElementById("adminslot");
     slot.replaceChildren();
     // the number of things waiting for the management shows only in the side bar, not here
@@ -171,13 +185,13 @@
   }
   function bellCount() { return noteGroups(myNotes(notesSeen())).filter(function (g) { return g.unread; }).length; }
   function noteRow(g, after) {
     return h("li", null, h("button", { class: "bell-item" + (g.unread ? " fresh" : ""), type: "button", onclick: function (e) {
       // the notice that was opened fades softly out of the list first, then its place opens
       var li = e.currentTarget.closest("li");
-      function open() { if (after) after(); markNotesRead(g.ids); openNote(g.n); }
+      function open() { if (after) { after(); renderBell(); } markNotesRead(g.ids); openNote(g.n); }
       if (STILL || !li || !after) { open(); return; }
       e.stopPropagation(); li.classList.add("read-out"); setTimeout(open, 180);
     } },
       h("span", { class: "bell-ic" }, icon(NOTE_ICON[g.n.kind] || "msgs")),
       h("span", { class: "bell-t" }, h("span", { text: g.text }), h("small", { text: ago(g.n.ts) })),
       g.unread ? h("span", { class: "bell-dot", "aria-label": "לא נקרא" }) : null));
@@ -251,15 +265,23 @@
         var items = [].slice.call(panel.querySelectorAll(".me-item")), i = items.indexOf(document.activeElement);
         if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); var n = items.length; var down = e.key === "ArrowDown"; items[i < 0 ? (down ? 0 : n - 1) : (i + (down ? 1 : n - 1)) % n].focus(); }
       } },
       h("div", { class: "me-head" }, avatar(state.me), h("div", null, h("b", { text: me().name }), me().title ? h("small", { text: me().title }) : null)),
       h("div", { class: "me-list" },
         row("people", "הפרופיל שלי", function () { goProfile(state.me); }),
+        row("book", "ציר הלימוד שלי", function () { go("__path"); }),
         row("bookmark", "שמורים", function () { go("__saved"); }),
         row("edit", "טיוטות", function () { go("__drafts"); }, nd),
         row("gear", "הגדרות אישיות", function () { if (PERSONAL_SETTINGS) go("__settings"); else goProfile(state.me); }),
+        // the size of the letters, right here (Moshe 18.11.2026): the same four sizes as the settings, kept in the account
+        PERSONAL_SETTINGS ? h("div", { class: "me-fs", role: "group", "aria-label": "גודל האות" }, h("span", { class: "me-l", text: "גודל האות" }),
+          h("span", { class: "me-fs-row" }, [["s", "קטן"], ["m", "רגיל"], ["l", "גדול"], ["xl", "גדול מאוד"]].map(function (x, i) {
+            var cur = prefsOf(state.me).font || "m";
+            return h("button", { type: "button", class: "me-fs-b fs-" + x[0], title: x[1], "aria-label": x[1], "aria-pressed": cur === x[0] ? "true" : "false",
+              onclick: function () { prefsOf(state.me).font = x[0]; save(); applyPersonal(); renderMe(); var b2 = document.querySelector(".me-fs-b.fs-" + x[0]); if (b2) b2.focus(); } }, "א");
+          }))) : null,
         h("span", { class: "me-sep", "aria-hidden": "true" }),
         row("lock", "יציאה מהחשבון", signOutNow)));
     slot.appendChild(panel);
     var br = b.getBoundingClientRect(); springIn(panel, br.left + br.width / 2, br.bottom);
     var f = panel.querySelector(".me-item"); if (f) f.focus({ preventScroll: true });
   }
@@ -272,13 +294,13 @@
   (function () {
     var bb = document.querySelector(".brand-box"); if (!bb) return;
     bb.setAttribute("href", location.pathname);
     bb.addEventListener("click", function (e) {
       if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
       e.preventDefault();
-      clearTimeout(saveT); try { if (LIVE) saveLocal(); else save(); } catch (x) {}
+      try { if (saveT) { clearTimeout(saveT); saveT = null; save(); } else if (LIVE) saveLocal(); else save(); } catch (x) {}   // a save still waiting is sent now, so the reload below does not wipe it
       go("__home"); toTop();
       var mainEl = document.getElementById("main");
       if (mainEl && mainEl.animate && !STILL) mainEl.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 650, easing: "ease-out" });
       if (LIVE && state.me) refreshLive(true);
     });
   })();
@@ -290,13 +312,13 @@
     var list = visibleThreads().filter(function (t) { return t.kind === "article"; }).sort(function (a, b) { return lastTs(b) - lastTs(a); });
     return h("div", { class: "main" },
       h("div", { class: "head" },
         h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
         h("h2", { text: W("מאמרים ודיונים", "מאמרים וחידושים") }), h("span", { class: "chip pub", text: list.length + " מאמרים" }),
         h("span", { class: "spacer" }),
-        h("button", { class: "btn sm", type: "button", onclick: function () { openPublish("general", "article"); } }, "＋ פרסום תוכן חדש")),
+        h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openPublish("general", "article"); } }, "＋ פרסום תוכן חדש")),
       h("p", { class: "legend", text: T("articles.legend") }),
       h("div", { class: "panel" }, list.length ? h("ul", { class: "threads" }, list.map(function (t) { return threadRow(t); }))
         : h("div", { class: "empty", text: "עוד לא פורסמו מאמרים." })));
   }
 
   // ----- direct links to a message: the artifact link plus #m-<id> -----
@@ -306,13 +328,15 @@
     var ok = function () { toast("הקישור להודעה הועתק"); };
     var fail = function () { openModal({ kind: "link", url: url }); };
     try { navigator.clipboard.writeText(url).then(ok, fail); } catch (e) { fail(); }
   }
   function openFromHash() {
     // the management is hidden from view for now; it still opens from the address: ...#admin
-    if (location.hash === "#admin") { if (state.me && isAdmin()) go("__admin"); return; }
+    if (location.hash === "#admin") { if (state.me && isAdmin()) go("__admin"); return; }
+    // ״החוברות החודשיות״ from the address (the link in the mail to the members): …#booklets, for members only (39-booklets.js)
+    if (location.hash === "#booklets") { if (state.me) go("__booklets"); return; }
     // an invitation from the management: #inv-<invitation id> opens the joining form, without recommenders
     var iv = /^#inv-([A-Za-z0-9._~-]+)$/.exec(location.hash || "");
     if (iv) {
       if (state.me) { toast("קישור ההזמנה מיועד למי שעוד אינו חבר בבית המדרש."); return; }
       if (LIVE) {
         // the server says whether the invitation is still open, and for which address
@@ -413,19 +437,19 @@
   }
 
   // history of views for the back and forward arrows
   var hist = { back: [], fwd: [] };
   function snap() { var sc = document.getElementById("scroller"); return { space: ui.space, thread: ui.thread, profile: ui.profile, tag: ui.tag, q: ui.q, pubSpace: ui.pubSpace, newKind: ui.newKind, y: sc ? sc.scrollTop : 0 }; }
   function sameView(a, b) { return a && b && a.space === b.space && a.thread === b.thread && (a.space !== "__profile" || a.profile === b.profile) && (a.space !== "__topics" || a.tag === b.tag); }
-  function restore(v) { ui.profile = v.profile; ui.q = v.q; ui.pubSpace = v.pubSpace; ui.newKind = v.newKind; go.y = v.y; go(v.space, v.thread, null, true); if (v.space === "__topics") { ui.tag = v.tag; render(); } }
+  function restore(v) { ui.profile = v.profile; ui.q = v.q; ui.pubSpace = v.pubSpace; ui.newKind = v.newKind; go.y = v.y; if (v.space === "__topics") ui.tag = v.tag; go(v.space, v.thread, null, true); }
   function goBack() { if (!hist.back.length) return; hist.fwd.push(snap()); go.dir = "back"; restore(hist.back.pop()); }
   function goFwd() { if (!hist.fwd.length) return; hist.back.push(snap()); go.dir = "fwd"; restore(hist.fwd.pop()); }
   // the arrows say where they lead (Moshe 12.11.2026): "חזרה ל: הפורום", "קדימה ל: <the discussion>"; a place the member can no longer see is not named
-  var HIST_PAGES = { __home: "בית המדרש", __unread: "לא נקראו", __saved: "שמורים", __drafts: "טיוטות", __members: "חברי בית המדרש", __glance: "בית המדרש במבט",
-    __chavruta: "חברותא", __guide: "מדריך לאתר", __forums: "פורומים פרטיים", __chats: "שיחות פרטיות", __notes: "כל העדכונים", __settings: "הגדרות אישיות",
-    __search: "חיפוש", __publish: "כתיבה חדשה", __credits: "קרדיטים ל-AI", __admin: "ניהול" };
+  var HIST_PAGES = { __home: "בית המדרש", __unread: "לא נקראו", __saved: "שמורים", __drafts: "טיוטות", __members: "חברי בית המדרש", __glance: "בית המדרש במבט", __booklets: "החוברות החודשיות",
+    __chavruta: "חברותא", __guide: "מדריך לאתר", __forums: "פורומים פרטיים", __chats: "שיחות פרטיות", __notes: "כל העדכונים", __settings: "הגדרות אישיות", __editprofile: "עריכת הפרופיל", __aikey: "מפתח AI אישי",
+    __search: "חיפוש", __path: "ציר הלימוד שלי", __publish: "כתיבה חדשה", __credits: "קרדיטים ל-AI", __admin: "ניהול" };
   function histName(v) {
     if (!v) return "";
     var t = v.thread && thread(v.thread), sp = space(v.space);
     if (t && sp && canSee(sp) && !threadHidden(t)) return t.title;
     if (sp && canSee(sp)) return spaceTitle(sp);
     if (v.space === "__profile" && v.profile && state.users.some(function (u) { return u.id === v.profile; })) return v.profile === state.me ? "הפרופיל שלי" : user(v.profile).name;
@@ -445,44 +469,103 @@
     var os = space(ui.space), ot = os && os.kind === "forum" && ui.thread ? thread(ui.thread) : null;
     if (!os || document.hidden || !(os.kind === "chat" || ot)) return;
     var k = keyOf(os, ot); if (!Object.prototype.hasOwnProperty.call(ui.seen, k) || os === ui.dmDraft || ui.unreadHold === k) return;
     var last = 0; (ot ? ot.posts : os.messages || []).forEach(function (p) { if (p.author !== state.me && !p.deleted && p.ts > last) last = p.ts; });
     if (last > readTs(k)) markRead(k);
   }
+  // a place that is open in front of the member, in a window that has the focus, and read near its end (the chat page, the floating chat,
+  // an open discussion): what arrives there is read as it arrives, so its own badge never counts it (Moshe 18.11.2026: "5 הודעות שלא קראתי"
+  // in the chat he was reading). The read mark goes to the server too (markRead), so unread_counts agrees. A hidden window, a member scrolled
+  // far up, or a place marked "לא נקרא" (unreadHold) still counts
+  function readOnScreen() {
+    if (!state || !state.me || document.hidden || (document.hasFocus && !document.hasFocus())) return false;
+    var did = false;
+    function near(el) { return !!el && el.scrollHeight - el.scrollTop - el.clientHeight < 160; }
+    function mark(s, t) {
+      var k = keyOf(s, t), last = 0; if (ui.unreadHold === k) return;
+      (t ? t.posts : s.messages || []).forEach(function (p) { if (p.author !== state.me && !p.deleted && p.ts > last) last = p.ts; });
+      if (last > readTs(k)) { markRead(k); did = true; }
+    }
+    var s = space(ui.space), t = s && s.kind !== "chat" && ui.thread ? thread(ui.thread) : null;
+    if (s && canSee(s) && (s.kind === "chat" || t)) {
+      var list = s.kind === "chat" && document.getElementById("bubbles"), sc = document.getElementById("scroller");
+      if (near(list && list.scrollHeight > list.clientHeight + 4 ? list : sc)) mark(s, t);
+    }
+    var ds = ui.dockOpen && space(ui.dockSpace || "lobby");
+    if (ds && canSee(ds) && near(document.getElementById("bubbles-dock"))) mark(ds, null);
+    return did;
+  }
+  // coming back to the window: what came in while it was away is read now, if it is there in front of the member
+  function readOnReturn() { if (readOnScreen()) { renderSide(); renderTop(); } }   // the top bar's counts and the bell follow the read too
+  // the place in an open discussion goes to the server when the window goes to the background or closes (stopSave), for the other devices
+  function stopToServer() { var s = ui.thread && space(ui.space); if (s && s.kind !== "chat" && !go.drawing) stopSave(ui.thread, true); }
+  document.addEventListener("visibilitychange", function () { if (document.hidden) stopToServer(); });
+  window.addEventListener("pagehide", stopToServer);
+  document.addEventListener("visibilitychange", function () { if (!document.hidden) setTimeout(readOnReturn, 400); });
+  window.addEventListener("focus", function () { setTimeout(readOnReturn, 400); });
   function go(sid, tid, pid, fromHist) {
-    if (!fromHist) { var cur = snap(); var next = { space: sid, thread: tid || null, profile: ui.profile, tag: ui.tag }; if (!sameView(cur, next)) { hist.back.push(cur); if (hist.back.length > 50) hist.back.shift(); hist.fwd = []; } }
+    if (!fromHist) { var cur = snap(); /* goProfile/openTopic set ui.profile/ui.tag before go: the page left keeps its own (go.at) */ if (go.at && go.at.space === cur.space) { cur.profile = go.at.profile; cur.tag = go.at.tag; } var next = { space: sid, thread: tid || null, profile: ui.profile, tag: ui.tag }; if (!sameView(cur, next)) { hist.back.push(cur); if (hist.back.length > 50) hist.back.shift(); hist.fwd = []; } }
     if (document.body.classList.contains("reading")) applyReading(false);   // at once: the page change has its own transition
     if (flash.stop) flash.stop();   // a page change ends a landing that is still holding its place (going back must not be pulled forward again)
     // a place in the address (#m- a message, #t- a discussion, #n- an update: a mail, a pasted link, נדודים) has done its work once the page
     // moves: it leaves the address quietly (no new history step, no hashchange), so a reload does not bring the old place back
     if (/^#(m|t|n)-/.test(location.hash || "")) { try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {} }
     var leftThread = ui.thread;   // a discussion being left for its list shrinks back into its own row there
-    if (leftThread && leftThread !== tid) { clearTimeout(recentY.t); var lsc = document.getElementById("scroller"), ls = space(ui.space); if (lsc && ls && ls.kind !== "chat") { recentY(leftThread, Math.round(lsc.scrollTop)); stopSave(leftThread); } }
+    if (leftThread && leftThread !== tid) { clearTimeout(recentY.t); var lsc = document.getElementById("scroller"), ls = space(ui.space); if (lsc && ls && ls.kind !== "chat") { recentY(leftThread, Math.round(lsc.scrollTop)); stopSave(leftThread, true); } }
     foldMem = {};   // the sidebar's groups close again on every page (their open state is never kept)
-    leaveRead(); ui.unreadHold = null;
+    leaveRead(); ui.unreadHold = null; if (swAgain) swAgain();
+    if ((tid || null) !== ui.thread) { ui.thWin = null; ui.thShow = null; }   // a long discussion opens again at its default window (threadWindow)
     ui.space = sid; ui.thread = tid || null; ui.mobileMain = true; ui.picker = null; ui.seen = {}; ui.more = null; ui.resumeAt = null; ui.kbPost = null;
-    if (sid !== "__topics") ui.tag = null;
+    if (sid !== "__topics") ui.tag = null; go.at = { space: sid, profile: ui.profile, tag: ui.tag };
     if (tid) ui.threadMode = (state && state.me && prefsOf(state.me).threadMode === "tree") ? "tree" : "flow";   // every thread opens the way the member last chose (continuous reading by default)
     var mainEl = document.getElementById("main");
     var dir = go.dir || (fromHist ? "back" : "fwd"); go.dir = null;
     // going back or forward returns to the place on the page where the member was (SCROLL_MEMORY); a new page opens at its top
     var backY = fromHist && SCROLL_MEMORY ? go.y : null; go.y = null;
     var resumeY = tid ? go.resume : null; go.resume = null;   // "קראתי לאחרונה": back to where the member stopped reading
     if (resumeY) backY = resumeY;
-    if (tid && space(sid) && space(sid).kind !== "chat") recentTouch(tid);
+    if (tid && space(sid) && space(sid).kind !== "chat") recentTouch(tid, sid);
     function place() { toTop(); if (backY) { var sc = document.getElementById("scroller"); if (sc) sc.scrollTo({ top: backY, behavior: "instant" }); } }
+    // Where the new page lands, decided once, as soon as it is drawn: a link's message, a chat's last message, or in a discussion the
+    // message the member stopped at ("המשך מאיפה שעצרת") or the first not read. preLand puts the page there in the same moment it is
+    // drawn, inside the animated page change, so the page arrives at its place: it is never seen at its top first and then jumping there
+    // (Moshe 22.11.2026, asked again and again: "הדף קופץ כמה פעמים עד שהוא מגיע למקום"). flash then only holds it there
+    function landing() {
+      if (pid) return { id: pid, link: true };
+      var s = space(sid);
+      if (s && s.kind === "chat") { var target = document.querySelector(".new-divider") || document.querySelector("#bubbles > :last-child"); return target ? { el: target } : null; }
+      // a forum thread opens at the first message the member has not read yet (not when going back, which returns to its place).
+      // "המשך מאיפה שעצרת" (Moshe 15.11.2026): a discussion the member left in the middle opens at the message they were reading, with a
+      // quiet "כאן עצרת" over it (and over the first unread message when the page lands there). A member who had reached the end goes on as
+      // before: to the first message not read yet, if there is one
+      var stop = tid && !fromHist && !resumeY && JUMP_UNREAD && myPref("jumpUnread") ? stopGet(tid) : null;
+      var lead0 = document.querySelector("#main .article[data-post], #main .posts .post[data-post]");
+      if (stop && !stop.end && !(lead0 && lead0.getAttribute("data-post") === stop.p) && ((thread(tid) || {}).older || (thread(tid) || { posts: [] }).posts.some(function (p) { return p.id === stop.p && !p.deleted; }))) return { id: stop.p, resume: true };
+      if (tid && !fromHist && !resumeY && JUMP_UNREAD && myPref("jumpUnread")) {
+        var first = document.querySelector("#main .post.unread, #main .article.unread"), sc = document.getElementById("scroller");
+        if (first && sc && first.getBoundingClientRect().top > sc.getBoundingClientRect().top + sc.clientHeight * .6) return { id: first.id.replace(/^post-/, ""), resume: true };
+      }
+      return null;
+    }
+    function preLand() {
+      var L = go.landing = landing(); if (!L) return;
+      var el = L.el || document.getElementById("post-" + L.id); if (!el) return;   // a message not drawn yet: flash waits for it
+      if (L.el) { el.scrollIntoView({ block: "center", behavior: "instant" }); return; }
+      var fold = el.querySelector(".body.folded"); if (fold) { (ui.unfold = ui.unfold || {})[L.id] = true; fold.classList.remove("folded"); var fm = el.querySelector(".fold-more"); if (fm) fm.remove(); }
+      var sc = scrollerOf(el); if (sc && sc !== document.scrollingElement) sc.scrollTo({ top: sc.scrollTop + landOff(el, sc), behavior: "instant" });
+    }
     // no animated transition while the guided tour is open (it measures the new page right away) or when the window is not in focus
     if (FEATURES.luxe && !STILL && document.startViewTransition && mainEl.isConnected && document.visibilityState === "visible" && ui.tour == null && document.hasFocus()) {
       // luxury layer: Mac-style move between pages; a message just clicked grows into the page it opens
       var tap = lxTap && Date.now() - lxTap.t < 800 && lxTap.el.closest ? lxTap.el.closest(".thread-row, .post, .article, .member-card") : null;
       if (tap && (!tid || !mainEl.contains(tap))) tap = null;
       document.documentElement.setAttribute("data-lx-nav", tap ? "zoom" : dir);
       if (tap) { mainEl.style.viewTransitionName = "none"; tap.style.viewTransitionName = "lx-main"; }
       var drawn = false, shrinkRow = null; go.drawing = true;
       var vt = vtTrack(document.startViewTransition(function () {
-        drawn = true; go.drawing = false; mainEl.style.viewTransitionName = ""; render(); place();
+        drawn = true; go.drawing = false; mainEl.style.viewTransitionName = ""; render(); place(); preLand();
         // back to the list from a discussion: the page closes into the row it was opened from, when that row is on the screen
         if (!tap && leftThread && !tid) {
           var row = mainEl.querySelector('.thread-row[data-t="' + leftThread + '"]'), rr = row && row.getBoundingClientRect();
           if (rr && rr.bottom > 0 && rr.top < window.innerHeight) {
             shrinkRow = row; mainEl.style.viewTransitionName = "none"; row.style.viewTransitionName = "lx-main";
             document.documentElement.setAttribute("data-lx-nav", "zoom");
@@ -495,13 +578,13 @@
       vt.finished.catch(function () {}).then(function () {
         document.documentElement.removeAttribute("data-lx-nav"); if (tap) tap.style.viewTransitionName = "";
         if (shrinkRow) { shrinkRow.style.viewTransitionName = ""; mainEl.style.viewTransitionName = ""; }
       });
     } else {
       mainEl.classList.add("enter"); clearTimeout(go.t); go.t = setTimeout(function () { mainEl.classList.remove("enter"); }, 450);
-      render(); place();
+      render(); place(); preLand();
     }
     setTimeout(function () {
       // a link to one message: once the new page is drawn (the animated change draws it a moment later), it lands on the message
       if (pid) {
         var land = function (n) { if (go.drawing && n < 12) { setTimeout(function () { land(n + 1); }, 30); return; } flash(pid, true); };
         var held = allItems().some(function (y) { return y.p.id === pid; });
@@ -510,32 +593,18 @@
         window.LADAAT_DB.loadPost(pid).then(function (ok) {
           if (!ok) { toast("ההודעה כבר לא זמינה"); return; }
           if (ui.space === sid) setTimeout(function () { land(0); }, 120);
         }, function () { toast("ההודעה לא נטענה. אפשר לנסות שוב"); });
         return;
       }
-      var s = space(sid);
-      if (s && s.kind === "chat") {
-        var target = document.querySelector(".new-divider") || document.querySelector("#bubbles > :last-child");
-        // the chat page lands on its last message at once: a smooth scroll here moved the messages for almost a second, and a ⋯ being pressed slid out from under the pointer (Moshe 13.11.2026)
-        if (target) target.scrollIntoView({ block: "center", behavior: "instant" });
-      }
-      // a forum thread opens at the first message the member has not read yet (not when going back, which returns to its place)
-      if (topPill) topPill.hidden = true;
-      // "המשך מאיפה שעצרת" (Moshe 15.11.2026): a discussion the member left in the middle opens at the message they were reading, with a
-      // quiet "המשכת מכאן" over it. Opening a discussion marks it read, so without this a long one left halfway opened again at its top.
-      // A member who had reached the end goes on as before: to the first message not read yet, if there is one
-      var stop = tid && !fromHist && !resumeY && JUMP_UNREAD && myPref("jumpUnread") && !(s && s.kind === "chat") ? stopGet(tid) : null;
-      var lead0 = document.querySelector("#main .article[data-post], #main .posts .post[data-post]");
-      if (stop && !stop.end && !(lead0 && lead0.getAttribute("data-post") === stop.p) && ((thread(tid) || {}).older || (thread(tid) || { posts: [] }).posts.some(function (p) { return p.id === stop.p && !p.deleted; }))) {
-        flash(stop.p, true); resumeMark(stop.p); showTopPill();
-      } else if (tid && !fromHist && !resumeY && JUMP_UNREAD && myPref("jumpUnread") && !(s && s.kind === "chat")) {
-        var first = document.querySelector("#main .post.unread, #main .article.unread"), sc = document.getElementById("scroller");
-        if (first && sc && first.getBoundingClientRect().top > sc.getBoundingClientRect().top + sc.clientHeight * .6) {
-          // the same steady landing as a link: held in place while pictures and older messages above it still load
-          flash(first.id.replace(/^post-/, ""), true);
-          showTopPill();
-        }
-      }
+      // the place decided when the page was drawn (preLand): the chat is there already; a discussion's message is held there by flash.
+      // An animated change that has not drawn yet is waited for, as a link's landing does
+      (function after(n) {
+        if (go.drawing && n < 12) { setTimeout(function () { after(n + 1); }, 30); return; }
+        var L = go.landing !== undefined ? go.landing : landing(); go.landing = undefined;
+        if (topPill) topPill.hidden = true;
+        if (L && L.el) L.el.scrollIntoView({ block: "center", behavior: "instant" });
+        else if (L && L.resume) { flash(L.id, true); resumeMark(L.id); showTopPill(); }
+      })(0);
     }, 30);
   }
 
