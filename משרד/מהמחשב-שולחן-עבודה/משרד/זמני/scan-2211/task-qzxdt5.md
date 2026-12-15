Below is the diff of the last 7 days for site/src/js/09-chat-dock.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/09-chat-dock.js b/site/src/js/09-chat-dock.js
index 29f99a5..810947e 100644
--- a/site/src/js/09-chat-dock.js
+++ b/site/src/js/09-chat-dock.js
@@ -17,20 +17,62 @@
       if (!Object.prototype.hasOwnProperty.call(ui.seen, k) || ui.unreadHold === k) return;
       (s.messages || []).forEach(function (m) { if (m.author !== state.me && !m.deleted && m.ts > last) last = m.ts; });
       if (last > readTs(k)) markRead(k);
     });
   }
   window.addEventListener("focus", readOnFocus);
+  // A long talk in the side panel draws its last 60 messages; scrolling up near the top lays the 60 before them above, in place (the message
+  // being read stays where it is), until the whole talk the page holds is drawn, and then "הודעות קודמות" reads older ones from the server.
+  // ui.dockWin: the talk and the first message drawn (from: null = all of it). A new talk, or the panel closed, starts again from the end
+  var DOCK_WIN = 60;
+  function dockStart(s) {
+    var ms = s.messages || [], w = ui.dockWin;
+    if (!w || w.s !== s.id) {
+      w = ui.dockWin = { s: s.id, from: ms.length > DOCK_WIN ? ms[ms.length - DOCK_WIN].id : null };
+    }
+    if (w.from == null) return 0;
+    for (var i = ms.length - 1; i >= 0; i--) if (ms[i].id === w.from) return i;
+    // the first message drawn is gone (deleted): the same number of messages from the end
+    w.from = ms.length > DOCK_WIN ? ms[ms.length - DOCK_WIN].id : null;
+    return w.from == null ? 0 : ms.length - DOCK_WIN;
+  }
+  function dockReveal(toId) {
+    var s = dockSpaceObj(); if (!s || !ui.dockOpen) return false;
+    var at = dockStart(s); if (!at) return false;
+    var to = Math.max(0, at - DOCK_WIN);
+    if (toId) { var k = s.messages.findIndex(function (m) { return m.id === toId; }); if (k === -1 || k >= at) return false; to = Math.max(0, k - 5); }
+    ui.dockWin.from = to ? s.messages[to].id : null;
+    renderDock();
+    return true;
+  }
+  function dockScroll(e) {
+    if (e.target.scrollTop > 240 || dockScroll.busy) return;
+    dockScroll.busy = true;
+    requestAnimationFrame(function () { dockScroll.busy = false; dockReveal(); });
+  }
+  // a quoted message older than the drawn part: it is drawn first, so the jump to it (flash) finds it
+  function dockQuoteJump(e) {
+    if (e.type === "keydown" && e.key !== "Enter") return;
+    var q = e.target.closest && e.target.closest("#bubbles-dock .q.jump"), b = q && q.closest(".bubble"), s = b && dockSpaceObj();
+    if (!s) return;
+    var id = b.getAttribute("data-post"), m = s.messages.find(function (x) { return x.id === id; });
+    if (m && m.replyTo && !document.getElementById("post-" + m.replyTo)) dockReveal(m.replyTo);
+  }
+  document.addEventListener("click", dockQuoteJump, true);
+  document.addEventListener("keydown", dockQuoteJump, true);
   function closeDock() {
     var ds = dockSpaceObj();
+    ui.dockWin = null;
     ui.dockOpen = false; if (ds) delete ui.seen[keyOf(ds)];
     ui.dockSpace = null; renderDock(); renderSide();
   }
   // a double click anywhere outside the open chat panel closes it (a single click still lets the member work beside it)
   document.addEventListener("dblclick", function (e) {
     if (!ui.dockOpen) return;
+    // a double click that chose a word (to copy it from a discussion) is not a request to close the chat
+    var sel = window.getSelection && window.getSelection(); if (sel && String(sel).trim()) return;
     var dock = document.getElementById("dock");
     if (dock && !dock.contains(e.target) && !(e.target.closest && e.target.closest(".modal, .chat-menu"))) closeDock();
   });
   // the side panel's title is a quiet button: it opens a small list that grows from it, to move the panel to another talk:
   // the beit midrash chat, the member's private talks (the latest first, with what is still unread), or a new talk with a member
   function dockSwitchBtn(title) {
@@ -60,13 +102,13 @@
     }
     if (ui.dockSwitch === "new") {
       var q = (ui.dockSwitchQ || "").trim().toLowerCase();
       var people = state.users.filter(function (u) { return u.id !== state.me && u.id !== AI && (!q || u.name.toLowerCase().indexOf(q) !== -1); })
         .sort(function (a, b) { return a.name.localeCompare(b.name, "he"); }).slice(0, 8);
       return h("div", { class: "dock-sw", role: "menu", "aria-label": "שיחה פרטית חדשה", onclick: stop, onkeydown: esc },
-        h("button", { type: "button", class: "dock-sw-back", onclick: function (e) { e.stopPropagation(); ui.dockSwitch = "list"; renderDock(); } }, "‹ חזרה"),
+        h("button", { type: "button", class: "dock-sw-back", onclick: function (e) { e.stopPropagation(); ui.dockSwitch = "list"; renderDock(); } }, "חזרה"),
         h("input", { type: "search", id: "dock-sw-q", placeholder: "חיפוש חבר", "aria-label": "חיפוש חבר", value: ui.dockSwitchQ || "",
           oninput: function (e) { ui.dockSwitchQ = e.target.value; renderDock(); } }),
         people.length ? people.map(function (u) { return row(avatar(u.id, "sm"), u.name, 0, function () { dmWith(u.id, null, true); }); })
           : h("div", { class: "dock-sw-empty", text: "לא נמצא חבר בשם הזה." }));
     }
     function last(c) { return c.messages && c.messages.length ? c.messages[c.messages.length - 1].ts : c.created || 0; }
@@ -106,43 +148,55 @@
     var head = h("div", { class: "dock-head" },
       h("button", { class: "dock-min", type: "button", "aria-label": "סגירת הצ'אט", title: "סגירה", onclick: closeDock }, icon("close"), h("span", { text: "סגירה" })),
       icon("chat"), dockSwitchBtn(title),
       s.id === "lobby" ? h("span", { class: "where", text: state.users.length + " חברים" })
         : h("button", { class: "dock-min", type: "button", title: "לפתוח את השיחה בחלון הראשי", onclick: function () { go(s.id); } }, "לחלון הראשי"),
       dockSwitchMenu(s));
+    head.__sig = head.outerHTML; head.__s = s; fab.__sig = fab.outerHTML;
     var was = dock.querySelector(".dock-panel:not(.genie-out)");
-    // the same chat still open: the panel itself stays (no new pop-up, no jump), only its contents are renewed, and the scroll place and the cursor are kept
+    // the same chat still open (every drawing of the page passes here): the panel, its list, its place and the writing box stay; only what
+    // changed is put in (dockSync). Before 18.11.2026 the whole panel was built again on every click on the page, about a second on a long talk
     if (ui.dockOpen && was && was.getAttribute("data-s") === s.id) {
-      var ob = was.querySelector(".bubbles"), stick = !ob || ob.scrollHeight - ob.scrollTop - ob.clientHeight < 40, oy = ob ? ob.scrollTop : 0;
       var a = document.activeElement, at = a && was.contains(a) && a.id ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
-      was.setAttribute("aria-label", title);
-      was.replaceChildren(head, renderChat(s, true));
-      var nb = was.querySelector(".bubbles"); if (nb) { nb.scrollTop = stick ? nb.scrollHeight : oy; if (stick) keepAtEnd(nb, nb); }
-      if (at) { var el = document.getElementById(at.id); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(at.s, at.e); } catch (e) {} } }
-      var oldFab = dock.querySelector(".fab"); if (oldFab) oldFab.replaceWith(fab); else dock.appendChild(fab);
+      if (was.getAttribute("aria-label") !== title) was.setAttribute("aria-label", title);
+      dockSync(was, s, head);
+      if (at && !a.isConnected) { var el = document.getElementById(at.id); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(at.s, at.e); } catch (e) {} } }
+      var oldFab = dock.querySelector(".fab");
+      if (!oldFab) dock.appendChild(fab); else if (oldFab.__sig !== fab.__sig) oldFab.replaceWith(fab);
+      applyPops();
       return;
     }
     var panel = ui.dockOpen ? h("section", { class: "dock-panel", "data-s": s.id, "aria-label": title }, head, renderChat(s, true)) : null;
     dock.replaceChildren(panel || document.createTextNode(""), fab);
-    if (panel) { var b = panel.querySelector(".bubbles"); if (b) b.scrollTop = b.scrollHeight; }
+    if (panel) { var b = panel.querySelector(".bubbles"); if (b) { b.scrollTop = b.scrollHeight; keepAtEnd(b, b); } }
     // the panel moved to another talk: its contents cross-fade quietly, the panel itself stays still
     if (panel && was && !STILL) panel.classList.add("dock-swap");
     // the genie runs only when the chat actually opens or closes, not when an open chat is redrawn
     if (CHAT_GENIE && !STILL) { if (panel && !was) genie(panel, fab, "in"); else if (!panel && was) { dock.insertBefore(was, fab); genie(was, fab, "out"); } }
     applyPops();   // a mark given in the side panel keeps its motion through the panel's own redraws
   }
   // a message that arrives while the member writes in the side panel or in the main window: only the list of messages in the panel is replaced
+  // the open panel brought up to date in place: the head only when it changed, the list merged (mergeList, 18-chat: only new or changed
+  // bubbles go in, the reader keeps his place), the "מקליד…" line refilled, and the writing bar kept unless what it shows changed (a reply
+  // line, an attachment); a live update (head null) never touches the bar, the member may be typing in it
+  function dockSync(was, s, head) {
+    var fresh = renderChat(s, true), op = was.querySelector(":scope > .chat-panel");
+    if (head) { var oh = was.querySelector(":scope > .dock-head"); if (!oh) was.prepend(head); else if (oh.__sig !== head.__sig || oh.__s !== s) oh.replaceWith(head); }
+    if (!op) { was.appendChild(fresh); return; }
+    var list = op.querySelector(":scope > .bubbles"), nl = fresh.querySelector(":scope > .bubbles");
+    if (list && nl) keepPlace(list, function () { mergeList(list, nl); });
+    var tn = op.querySelector(":scope > .typing-note"); if (tn) typingFill(tn, s);
+    var ob = op.lastElementChild, nb = fresh.lastElementChild;
+    if (head && ob && nb && ob !== list && ob !== tn && ob.__sig !== nb.__sig) ob.replaceWith(nb);
+  }
   function softDock() {
     if (!ui.dockOpen) return false;
-    var s = dockSpaceObj(), list = document.getElementById("bubbles-dock");
-    if (!s || !list) return false;
+    var s = dockSpaceObj(), was = document.querySelector("#dock .dock-panel:not(.genie-out)");
+    if (!s || !was || was.getAttribute("data-s") !== s.id || !document.getElementById("bubbles-dock")) return false;
     try {
-      var stick = list.scrollHeight - list.scrollTop - list.clientHeight < 40, y = list.scrollTop;
-      var fresh = renderChat(s, true).querySelector("#bubbles-dock"); list.replaceWith(fresh);
-      fresh.scrollTop = stick ? fresh.scrollHeight : y; if (stick) keepAtEnd(fresh, fresh);
-      paintTyping(s.id);
+      dockSync(was, s, null);
       // the panel is on the screen, so what arrives in it is read
       var last = 0; s.messages.forEach(function (m) { if (m.author !== state.me && !m.deleted && m.ts > last) last = m.ts; });
       if (!document.hidden && document.hasFocus() && last > readTs(keyOf(s)) && ui.unreadHold !== keyOf(s)) markRead(keyOf(s));
       return true;
     } catch (e) { return false; }
   }
@@ -152,16 +206,20 @@
     // with the navigation trial the articles page is the "מאמרים" tab of the forum
     if (ui.space === "__articles" && navOn()) { ui.forumTab = "articles"; ui.space = "general"; ui.thread = null; }
     if (ui.space === "__network") {
       if (isAdmin()) { main.replaceChildren(renderNetwork()); return; }
       ui.space = "__home";
     }
+    // "סדר היום שלי" (Moshe 15.11.2026): once a visit, for a member who chose it, the quiet opening page comes before the home page
+    if (ui.space === "__home" && !ui.thread && myDayFirst()) ui.space = "__myday";
+    if (ui.space === "__myday") { main.replaceChildren(renderMyDay()); return; }
     if (ui.space === "__home") { main.replaceChildren(renderHome()); return; }
     if (ui.space === "__unread") { main.replaceChildren(renderUnread()); return; }
     if (ui.space === "__notes") { main.replaceChildren(renderNotes()); return; }
-    if (ui.space === "__saved") { main.replaceChildren(renderSaved()); return; }
+    if (ui.space === "__saved") { main.replaceChildren(renderSaved()); return; }
+    if (ui.space === "__booklets") { main.replaceChildren(renderBooklets()); return; }   // ״החוברות החודשיות״ (39-booklets.js)
     if (ui.space === "__drafts") { main.replaceChildren(renderDrafts()); return; }
     if (ui.space === "__sdrafts") { main.replaceChildren(renderSharedDrafts()); return; }
     if (ui.space === "__insp") { main.replaceChildren(renderInspPage()); return; }
     if (ui.space === "__issue") {
       if (isAdmin()) { main.replaceChildren(renderIssueAdmin()); return; }
       ui.space = "__home"; main.replaceChildren(renderHome()); return;
@@ -170,23 +228,28 @@
       if (!ui.creditsEl || ui.creditsBal !== balance()) { ui.creditsBal = balance(); ui.creditsEl = renderCredits(); }
       if (main.firstChild !== ui.creditsEl || main.childNodes.length !== 1) main.replaceChildren(ui.creditsEl);
       return;
     }
     if (ui.space === "__guide") { main.replaceChildren(renderGuide()); return; }
     if (ui.space === "__settings" && PERSONAL_SETTINGS) { main.replaceChildren(renderSettings()); return; }
+    if (ui.space === "__editprofile" && state.me) { main.replaceChildren(renderEditProfile()); return; }   // עריכת הפרופיל, a page of its own (Moshe 22.11.2026)
+    if (ui.space === "__aikey") { main.replaceChildren(renderAiKey()); return; }   // the member's own Gemini key (14, Moshe 23.11.2026)
     if (ui.space === "__members") { main.replaceChildren(renderMembers()); return; }
     if (ui.space === "__notice") {
       if (isAdmin()) { main.replaceChildren(renderNotice()); return; }
       ui.space = "__home"; main.replaceChildren(renderHome()); return;
     }
     if (ui.space === "__glance" && glanceVisible()) { main.replaceChildren(renderGlance()); return; }
     if (ui.space === "__glance") { ui.space = "__home"; }
     if ((ui.space === "__forums" || ui.space === "__chats") && SIDE_LINKS) { main.replaceChildren(renderSpaceTiles(ui.space === "__forums" ? "forum" : "chat")); return; }
     if (ui.space === "__profile") { main.replaceChildren(renderProfile(ui.profile || state.me)); return; }
     if (ui.space === "__search") { main.replaceChildren(renderSearch()); return; }
+    if (ui.space === "__path") { main.replaceChildren(renderPath()); return; }
     if (ui.space === "__inactive" && isAdmin()) { main.replaceChildren(renderInactive()); return; }
+    if (ui.space === "__aikeys" && isAdmin()) { main.replaceChildren(renderAiKeys()); return; }   // the members' own Gemini keys (26a, update-224)
+    if (ui.space === "__week" && isAdmin()) { main.replaceChildren(renderWeek()); return; }
     if (ui.space === "__guard") { if (isGuard()) { main.replaceChildren(renderGuard()); return; } ui.space = "__home"; main.replaceChildren(renderHome()); return; }
     if (ui.space === "__articles") { main.replaceChildren(renderArticles()); return; }
     if (ui.space === "__publish") { main.replaceChildren(renderPublish()); return; }
     if (ui.space === "__admin" || ui.space === "__texts" || ui.space === "__applications" || ui.space === "__ledger" || ui.space === "__tags" || ui.space === "__inner" || ui.space === "__marital" || ui.space === "__log" || ui.space === "__inbox" || ui.space === "__invites" || ui.space === "__spaces" || ui.space === "__peek" || ui.space === "__advice" || ui.space === "__hidden" || ui.space === "__bridge" || ui.space === "__bugs" || ui.space === "__lines") {
       if (isAdmin()) { main.replaceChildren(ui.space === "__admin" ? renderAdmin() : ui.space === "__advice" ? renderAdvice() : ui.space === "__hidden" ? renderHidden() : ui.space === "__bridge" ? renderBridge() : ui.space === "__bugs" ? renderBugs() : ui.space === "__lines" ? renderLinesAdmin() : ui.space === "__texts" ? renderTexts() : ui.space === "__ledger" ? renderLedger() : ui.space === "__tags" ? renderTagAdmin() : ui.space === "__inner" ? renderInnerAdmin() : ui.space === "__marital" ? renderMaritalAdmin() : ui.space === "__log" ? renderAdminLog() : ui.space === "__inbox" ? renderInbox() : ui.space === "__invites" ? renderInvites() : ui.space === "__spaces" ? renderSpacesAdmin() : ui.space === "__peek" ? renderPeek() : renderApplications()); return; }
       ui.space = "__home"; main.replaceChildren(renderHome()); return;
