  // ---------- floating chat of the beit midrash ----------
  // The chat at the side of the page: the beit midrash chat, or any private chat the member sends there ("פתיחה בצד"). It stays open while the member
  // moves through the site and writes in the main window; only the X (or the round button) closes it. A chat that is open in the main window
  // is never also at the side (the two boxes would share one draft).
  function dockSpaceObj() {
    var s = space(ui.dockSpace || "lobby");
    return s && s.kind === "chat" && canSee(s) ? s : null;
  }
  // the window comes back to the front: what arrived meanwhile in the chat open on the screen (the page or the panel at the side) is read now,
  // and only now (while the window was behind another one, its arrivals stayed unread, so the other member did not see "נקראה")
  function readOnFocus() {
    if (!state.me || document.hidden) return;
    var main = space(ui.space), list = [main && main.kind === "chat" ? main : null, ui.dockOpen ? dockSpaceObj() : null];
    list.forEach(function (s) {
      if (!s || s === ui.dmDraft) return;
      var k = keyOf(s), last = 0;
      if (!Object.prototype.hasOwnProperty.call(ui.seen, k) || ui.unreadHold === k) return;
      (s.messages || []).forEach(function (m) { if (m.author !== state.me && !m.deleted && m.ts > last) last = m.ts; });
      if (last > readTs(k)) markRead(k);
    });
  }
  window.addEventListener("focus", readOnFocus);
  // A long talk in the side panel draws its last 60 messages; scrolling up near the top lays the 60 before them above, in place (the message
  // being read stays where it is), until the whole talk the page holds is drawn, and then "הודעות קודמות" reads older ones from the server.
  // ui.dockWin: the talk and the first message drawn (from: null = all of it). A new talk, or the panel closed, starts again from the end
  var DOCK_WIN = 60;
  function dockStart(s) {
    var ms = s.messages || [], w = ui.dockWin;
    if (!w || w.s !== s.id) {
      w = ui.dockWin = { s: s.id, from: ms.length > DOCK_WIN ? ms[ms.length - DOCK_WIN].id : null };
    }
    if (w.from == null) return 0;
    for (var i = ms.length - 1; i >= 0; i--) if (ms[i].id === w.from) return i;
    // the first message drawn is gone (deleted): the same number of messages from the end
    w.from = ms.length > DOCK_WIN ? ms[ms.length - DOCK_WIN].id : null;
    return w.from == null ? 0 : ms.length - DOCK_WIN;
  }
  function dockReveal(toId) {
    var s = dockSpaceObj(); if (!s || !ui.dockOpen) return false;
    var at = dockStart(s); if (!at) return false;
    var to = Math.max(0, at - DOCK_WIN);
    if (toId) { var k = s.messages.findIndex(function (m) { return m.id === toId; }); if (k === -1 || k >= at) return false; to = Math.max(0, k - 5); }
    ui.dockWin.from = to ? s.messages[to].id : null;
    renderDock();
    return true;
  }
  function dockScroll(e) {
    if (e.target.scrollTop > 240 || dockScroll.busy) return;
    dockScroll.busy = true;
    requestAnimationFrame(function () { dockScroll.busy = false; dockReveal(); });
  }
  // a quoted message older than the drawn part: it is drawn first, so the jump to it (flash) finds it
  function dockQuoteJump(e) {
    if (e.type === "keydown" && e.key !== "Enter") return;
    var q = e.target.closest && e.target.closest("#bubbles-dock .q.jump"), b = q && q.closest(".bubble"), s = b && dockSpaceObj();
    if (!s) return;
    var id = b.getAttribute("data-post"), m = s.messages.find(function (x) { return x.id === id; });
    if (m && m.replyTo && !document.getElementById("post-" + m.replyTo)) dockReveal(m.replyTo);
  }
  document.addEventListener("click", dockQuoteJump, true);
  document.addEventListener("keydown", dockQuoteJump, true);
  function closeDock() {
    var ds = dockSpaceObj();
    ui.dockWin = null;
    ui.dockOpen = false; if (ds) delete ui.seen[keyOf(ds)];
    ui.dockSpace = null; renderDock(); renderSide();
  }
  // a double click anywhere outside the open chat panel closes it (a single click still lets the member work beside it)
  document.addEventListener("dblclick", function (e) {
    if (!ui.dockOpen) return;
    // a double click that chose a word (to copy it from a discussion) is not a request to close the chat
    var sel = window.getSelection && window.getSelection(); if (sel && String(sel).trim()) return;
    var dock = document.getElementById("dock");
    if (dock && !dock.contains(e.target) && !(e.target.closest && e.target.closest(".modal, .chat-menu"))) closeDock();
  });
  // the side panel's title is a quiet button: it opens a small list that grows from it, to move the panel to another talk:
  // the beit midrash chat, the member's private talks (the latest first, with what is still unread), or a new talk with a member
  function dockSwitchBtn(title) {
    return h("button", { class: "dock-title dock-sw-btn", type: "button", "aria-haspopup": "menu", "aria-expanded": ui.dockSwitch ? "true" : "false", title: "מעבר לשיחה אחרת",
      onclick: function (e) {
        e.stopPropagation();
        if (ui.dockSwitch) { closeDockSwitch(); return; }
        ui.dockSwitch = "list"; ui.dockSwitchQ = ""; renderDock();
        var m = document.querySelector(".dock-sw"), b = document.querySelector(".dock-sw-btn");
        if (m && b) { var r = b.getBoundingClientRect(); springIn(m, r.left + r.width / 2, r.bottom); }
      } }, h("b", { text: title }), h("span", { class: "dock-sw-chev", "aria-hidden": "true" }));
  }
  function closeDockSwitch() {
    if (!ui.dockSwitch) return;
    var m = document.querySelector(".dock-sw"); ui.dockSwitch = null;
    if (!m || STILL) { renderDock(); return; }
    m.classList.add("sf-out"); setTimeout(renderDock, 150);
  }
  document.addEventListener("click", function (e) { if (ui && ui.dockSwitch && !(e.target.closest && e.target.closest(".dock-sw, .dock-sw-btn"))) closeDockSwitch(); });
  function dockSwitchMenu(s) {
    if (!ui.dockSwitch) return null;
    function stop(e) { e.stopPropagation(); }
    function esc(e) { if (e.key === "Escape") { closeDockSwitch(); var b = document.querySelector(".dock-sw-btn"); if (b) b.focus(); } }
    function row(lead, label, n, onpick, cur) {
      return h("button", { type: "button", role: "menuitem", class: "dock-sw-row" + (cur ? " cur" : ""), onclick: function (e) { e.stopPropagation(); ui.dockSwitch = null; onpick(); } },
        lead, h("span", { class: "nm", text: label }), n ? h("span", { class: "unread-b", text: String(n) }) : null);
    }
    if (ui.dockSwitch === "new") {
      var q = (ui.dockSwitchQ || "").trim().toLowerCase();
      var people = state.users.filter(function (u) { return u.id !== state.me && u.id !== AI && !hiddenFromMe(u) && (!q || u.name.toLowerCase().indexOf(q) !== -1); })
        .sort(function (a, b) { return a.name.localeCompare(b.name, "he"); }).slice(0, 8);
      return h("div", { class: "dock-sw", role: "menu", "aria-label": "שיחה פרטית חדשה", onclick: stop, onkeydown: esc },
        h("button", { type: "button", class: "dock-sw-back", onclick: function (e) { e.stopPropagation(); ui.dockSwitch = "list"; renderDock(); } }, "חזרה"),
        h("input", { type: "search", id: "dock-sw-q", placeholder: "חיפוש חבר", "aria-label": "חיפוש חבר", value: ui.dockSwitchQ || "",
          oninput: function (e) { ui.dockSwitchQ = e.target.value; renderDock(); } }),
        people.length ? people.map(function (u) { return row(avatar(u.id, "sm"), u.name, 0, function () { dmWith(u.id, null, true); }); })
          : h("div", { class: "dock-sw-empty", text: "לא נמצא חבר בשם הזה." }));
    }
    function last(c) { return c.messages && c.messages.length ? c.messages[c.messages.length - 1].ts : c.created || 0; }
    var lobby = space("lobby"), chats = myChatsList(true).slice().sort(function (a, b) { return last(b) - last(a); }).slice(0, 12);
    return h("div", { class: "dock-sw", role: "menu", "aria-label": "מעבר לשיחה", onclick: stop, onkeydown: esc },
      lobby ? row(h("span", { class: "dock-sw-ic" }, icon("chat")), "צ'אט בית המדרש", spaceNew(lobby), function () { dockChat(lobby); }, s.id === "lobby") : null,
      chats.length ? h("div", { class: "dock-sw-sep" }) : null,
      chats.map(function (c) {
        var others = c.members.filter(function (m) { return m !== state.me; });
        return row(others.length === 1 && !c.name ? avatar(others[0], "sm") : h("span", { class: "dock-sw-ic" }, icon("people")), spaceTitle(c), spaceNew(c), function () { dockChat(c); }, c.id === s.id);
      }),
      h("div", { class: "dock-sw-sep" }),
      h("button", { type: "button", role: "menuitem", class: "dock-sw-row dock-sw-new", onclick: function (e) {
        e.stopPropagation(); ui.dockSwitch = "new"; ui.dockSwitchQ = ""; renderDock(); var i = document.getElementById("dock-sw-q"); if (i) i.focus();
      } }, h("span", { class: "dock-sw-ic" }, icon("plus")), h("span", { class: "nm", text: "שיחה פרטית חדשה…" })));
  }
  function dockChat(s) {
    ui.dockSpace = s.id === "lobby" ? null : s.id; ui.dockOpen = true;
    delete ui.seen[keyOf(s)];
    if (ui.space === s.id) go("__home"); else { renderDock(); renderSide(); }
  }
  function renderDock() {
    var dock = document.getElementById("dock");
    var lobby = space("lobby");
    if (!state.me || !lobby || !FEATURES.chat) { dock.replaceChildren(); return; }
    var s = dockSpaceObj();
    if (!s) { ui.dockSpace = null; s = lobby; }
    if (ui.dockOpen && s.id !== "lobby" && s.id === ui.space) { ui.dockOpen = false; ui.dockSpace = null; s = lobby; }
    var key = keyOf(s), n = ui.dockOpen && s.id === "lobby" ? 0 : spaceNew(lobby);
    if (ui.dockOpen && !Object.prototype.hasOwnProperty.call(ui.seen, key)) { ui.seen[key] = readTs(key); markRead(key); }
    var title = s.id === "lobby" ? "צ'אט בית המדרש" : spaceTitle(s);
    // the number of new messages on the button: the open chat and the private ones together (Moshe 28.12.2026, a number and not a dot;
    // instead of the dot of 12.11)
    var own = ui.dockOpen ? 0 : myChatsList(true).reduce(function (a, c) { return a + spaceNew(c); }, 0), all = n + own;
    var fab = h("button", { class: "fab", type: "button", "aria-expanded": ui.dockOpen ? "true" : "false", "aria-label": ui.dockOpen ? "סגירת הצ'אט" : "צ'אט בית המדרש" + (all ? ", " + all + " חדשות" : ""),
      onclick: function () { if (ui.dockOpen) closeDock(); else { ui.dockSpace = null; ui.dockOpen = true; renderDock(); renderSide(); } } },
      icon(ui.dockOpen ? "down" : "chat"), all ? h("span", { class: "fab-badge", text: all > 99 ? "99+" : String(all) }) : null);
    var head = h("div", { class: "dock-head" },
      h("button", { class: "dock-min", type: "button", "aria-label": "סגירת הצ'אט", title: "סגירה", onclick: closeDock }, icon("close"), h("span", { text: "סגירה" })),
      icon("chat"), dockSwitchBtn(title),
      s.id === "lobby" ? h("span", { class: "where", text: houseCount() + " חברים" })
        : h("button", { class: "dock-min", type: "button", title: "לפתוח את השיחה בחלון הראשי", onclick: function () { go(s.id); } }, "לחלון הראשי"),
      dockSwitchMenu(s));
    head.__sig = head.outerHTML; head.__s = s; fab.__sig = fab.outerHTML;
    var was = dock.querySelector(".dock-panel:not(.genie-out)");
    // the same chat still open (every drawing of the page passes here): the panel, its list, its place and the writing box stay; only what
    // changed is put in (dockSync). Before 18.11.2026 the whole panel was built again on every click on the page, about a second on a long talk
    if (ui.dockOpen && was && was.getAttribute("data-s") === s.id) {
      var a = document.activeElement, at = a && was.contains(a) && a.id ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
      if (was.getAttribute("aria-label") !== title) was.setAttribute("aria-label", title);
      dockSync(was, s, head);
      if (at && !a.isConnected) { var el = document.getElementById(at.id); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(at.s, at.e); } catch (e) {} } }
      var oldFab = dock.querySelector(".fab");
      if (!oldFab) dock.appendChild(fab); else if (oldFab.__sig !== fab.__sig) oldFab.replaceWith(fab);
      applyPops();
      return;
    }
    var panel = ui.dockOpen ? h("section", { class: "dock-panel", "data-s": s.id, "aria-label": title }, head, renderChat(s, true)) : null;
    dock.replaceChildren(panel || document.createTextNode(""), fab);
    if (panel) { var b = panel.querySelector(".bubbles"); if (b) { b.scrollTop = b.scrollHeight; keepAtEnd(b, b); } }
    // the panel moved to another talk: its contents cross-fade quietly, the panel itself stays still
    if (panel && was && !STILL) panel.classList.add("dock-swap");
    // the genie runs only when the chat actually opens or closes, not when an open chat is redrawn
    if (CHAT_GENIE && !STILL) { if (panel && !was) genie(panel, fab, "in"); else if (!panel && was) { dock.insertBefore(was, fab); genie(was, fab, "out"); } }
    applyPops();   // a mark given in the side panel keeps its motion through the panel's own redraws
  }
  // a message that arrives while the member writes in the side panel or in the main window: only the list of messages in the panel is replaced
  // the open panel brought up to date in place: the head only when it changed, the list merged (mergeList, 18-chat: only new or changed
  // bubbles go in, the reader keeps his place), the "מקליד…" line refilled, and the writing bar kept unless what it shows changed (a reply
  // line, an attachment); a live update (head null) never touches the bar, the member may be typing in it
  function dockSync(was, s, head) {
    var fresh = renderChat(s, true), op = was.querySelector(":scope > .chat-panel");
    if (head) { var oh = was.querySelector(":scope > .dock-head"); if (!oh) was.prepend(head); else if (oh.__sig !== head.__sig || oh.__s !== s) oh.replaceWith(head); }
    if (!op) { was.appendChild(fresh); return; }
    var list = op.querySelector(":scope > .bubbles"), nl = fresh.querySelector(":scope > .bubbles");
    if (list && nl) keepPlace(list, function () { mergeList(list, nl); });
    var tn = op.querySelector(":scope > .typing-note"); if (tn) typingFill(tn, s);
    var ob = op.lastElementChild, nb = fresh.lastElementChild;
    if (head && ob && nb && ob !== list && ob !== tn && ob.__sig !== nb.__sig) ob.replaceWith(nb);
  }
  function softDock() {
    if (!ui.dockOpen) return false;
    var s = dockSpaceObj(), was = document.querySelector("#dock .dock-panel:not(.genie-out)");
    if (!s || !was || was.getAttribute("data-s") !== s.id || !document.getElementById("bubbles-dock")) return false;
    try {
      dockSync(was, s, null);
      // the panel is on the screen, so what arrives in it is read
      var last = 0; s.messages.forEach(function (m) { if (m.author !== state.me && !m.deleted && m.ts > last) last = m.ts; });
      if (!document.hidden && document.hasFocus() && last > readTs(keyOf(s)) && ui.unreadHold !== keyOf(s)) markRead(keyOf(s));
      return true;
    } catch (e) { return false; }
  }

  function renderMainCore() {
    var main = document.getElementById("main");
    // with the navigation trial the articles page is the "מאמרים" tab of the forum
    if (ui.space === "__articles" && navOn()) { ui.forumTab = "articles"; ui.space = "general"; ui.thread = null; }
    if (ui.space === "__network" || ui.space === "__presence") {
      if (isAdmin()) { main.replaceChildren(ui.space === "__presence" ? renderPresence() : renderNetwork()); return; }
      ui.space = "__home";
    }
    // "סדר היום שלי" (Moshe 15.11.2026): once a visit, for a member who chose it, the quiet opening page comes before the home page
    if ((ui.space === "__home" || ui.space === "general") && !ui.thread && myDayFirst()) ui.space = "__myday";   // also before the opening page, "בית המדרש" (27.11.2026)
    if (ui.space === "__myday") { main.replaceChildren(renderMyDay()); return; }
    if (ui.space === "__home") { main.replaceChildren(renderHome()); return; }
    if (ui.space === "__unread") { main.replaceChildren(renderUnread()); return; }
    if (ui.space === "__notes") { main.replaceChildren(renderNotes()); return; }
    if (ui.space === "__saved") { main.replaceChildren(renderSaved()); return; }
    if (ui.space === "__booklets") { main.replaceChildren(renderBooklets()); return; }   // ״החוברות החודשיות״ (39-booklets.js)
    if (ui.space === "__drafts") { main.replaceChildren(renderDrafts()); return; }
    if (ui.space === "__sdrafts") { main.replaceChildren(renderSharedDrafts()); return; }
    if (ui.space === "__insp") { main.replaceChildren(renderInspPage()); return; }
    if (ui.space === "__issue") {
      if (isAdmin()) { main.replaceChildren(renderIssueAdmin()); return; }
      ui.space = "__home"; main.replaceChildren(renderHome()); return;
    }
    if (ui.space === "__credits" && FEATURES.ai) {
      if (!ui.creditsEl || ui.creditsBal !== balance()) { ui.creditsBal = balance(); ui.creditsEl = renderCredits(); }
      if (main.firstChild !== ui.creditsEl || main.childNodes.length !== 1) main.replaceChildren(ui.creditsEl);
      return;
    }
    if (ui.space === "__guide") { main.replaceChildren(renderGuide()); return; }
    if (ui.space === "__settings" && PERSONAL_SETTINGS) { main.replaceChildren(renderSettings()); return; }
    if (ui.space === "__editprofile" && state.me) { main.replaceChildren(renderEditProfile()); return; }   // עריכת הפרופיל, a page of its own (Moshe 22.11.2026)
    if (ui.space === "__aikey") { main.replaceChildren(renderAiKey()); return; }
    if (ui.space === "__ai" && FEATURES.ai) { main.replaceChildren(renderAiHub()); return; }   // עמוד עוזר AI (23, Moshe 24.11.2026)   // the member's own Gemini key (14, Moshe 23.11.2026)
    if (ui.space === "__aiguide" && FEATURES.ai) { main.replaceChildren(renderAiGuide()); return; }   // ״איך עובדים עם עוזר AI״ (23, Moshe 29.11.2026)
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
    if (ui.space === "__path") { main.replaceChildren(renderPath()); return; }
    if (ui.space === "__inactive" && isAdmin()) { main.replaceChildren(renderInactive()); return; }
    if (ui.space === "__share" && isAdmin()) { main.replaceChildren(renderShareAdmin()); return; }   // ״להעביר לבית המדרש״: שיעורים, סף, הקפאה (46, update-269)
    if (ui.space === "__aikeys" && isAdmin()) { main.replaceChildren(renderAiKeys()); return; }   // the members' own Gemini keys (26a, update-224)
    if (ui.space === "__week" && isAdmin()) { main.replaceChildren(renderWeek()); return; }
    if (ui.space === "__office" && isAdmin()) { main.replaceChildren(renderOffice()); return; }   // "המשרד" (45, update-252)
    if (ui.space === "__guard") { if (isGuard()) { main.replaceChildren(renderGuard()); return; } ui.space = "__home"; main.replaceChildren(renderHome()); return; }
    if (ui.space === "__articles") { main.replaceChildren(renderArticles()); return; }
    if (ui.space === "__publish") { main.replaceChildren(renderPublish()); return; }
    if (ui.space === "__admin" || ui.space === "__texts" || ui.space === "__applications" || ui.space === "__ledger" || ui.space === "__tags" || ui.space === "__inner" || ui.space === "__marital" || ui.space === "__readonly" || ui.space === "__hiddenm" || ui.space === "__loginmail" || ui.space === "__log" || ui.space === "__inbox" || ui.space === "__invites" || ui.space === "__spaces" || ui.space === "__peek" || ui.space === "__advice" || ui.space === "__hidden" || ui.space === "__bridge" || ui.space === "__bugs" || ui.space === "__lines") {
      if (isAdmin()) { main.replaceChildren(ui.space === "__admin" ? renderAdmin() : ui.space === "__advice" ? renderAdvice() : ui.space === "__hidden" ? renderHidden() : ui.space === "__bridge" ? renderBridge() : ui.space === "__bugs" ? renderBugs() : ui.space === "__lines" ? renderLinesAdmin() : ui.space === "__texts" ? renderTexts() : ui.space === "__ledger" ? renderLedger() : ui.space === "__tags" ? renderTagAdmin() : ui.space === "__inner" ? renderInnerAdmin() : ui.space === "__marital" ? renderMaritalAdmin() : ui.space === "__readonly" ? renderReadOnlyAdmin() : ui.space === "__hiddenm" ? renderHiddenMembersAdmin() : ui.space === "__loginmail" ? renderLoginEmailsAdmin() : ui.space === "__log" ? renderAdminLog() : ui.space === "__inbox" ? renderInbox() : ui.space === "__invites" ? renderInvites() : ui.space === "__spaces" ? renderSpacesAdmin() : ui.space === "__peek" ? renderPeek() : renderApplications()); return; }
      ui.space = "__home"; main.replaceChildren(renderHome()); return;
    }
    if (ui.space === "__events") { main.replaceChildren(renderEvents()); return; }
    if (ui.space === "__chavruta") { main.replaceChildren(renderChavruta()); return; }
    if (ui.space === "lobby") { ui.space = "__home"; ui.dockOpen = true; main.replaceChildren(renderHome()); return; }
    if (ui.space === "__topics") { main.replaceChildren(renderTopic()); return; }
    if (ui.space === "__beirurim") { main.replaceChildren(renderBeirurim()); return; }   // "ספריית הבירורים" (50, update-289)
    if (ui.space === "__mod") {
      if (isAdmin()) { main.replaceChildren(renderMod()); return; }
      ui.space = "__home"; main.replaceChildren(renderHome()); return;
    }
    var s = space(ui.space);
    if (!s || !canSee(s)) { ui.space = "__home"; ui.thread = null; main.replaceChildren(renderHome()); return; }
    var t = s.kind === "forum" && ui.thread && state.threads.find(function (x) { return x.id === ui.thread && x.spaceId === s.id; });
    // a discussion not here yet (older than the recent days, opened from a link, a notice or a bookmark) is read, and meanwhile a quiet line says so
    if (!t && ui.thread && s.kind === "forum" && LIVE && window.LADAAT_DB.loadThread && window.LADAAT_DB.loadThread(ui.thread)) { main.replaceChildren(headFor(s), h("div", { class: "panel" }, skel(5))); return; }
    if (!t) ui.thread = null;
    if (s.kind === "chat" || t) {
      var key = keyOf(s, t);
      // a talk not saved yet (dmWith) has nothing to mark as read, and its read mark must not reach the database before the talk itself
      if (!Object.prototype.hasOwnProperty.call(ui.seen, key)) { ui.seen[key] = readTs(key); if (s !== ui.dmDraft) markRead(key); if (t) countView(t); }
    }
    if (s.kind === "chat") { main.replaceChildren(headFor(s), renderChat(s)); return; }
    if (t && t.older && LIVE) window.LADAAT_DB.loadThread(t.id);
    // the older messages failed or took too long: a quiet line with a way to try again, instead of "טוען…" for ever
    var olderFailed = t && t.older && LIVE && window.LADAAT_DB.threadFailed && window.LADAAT_DB.threadFailed(t.id);
    var olderLine = olderFailed ? h("p", { class: "older-line" }, "ההודעות הקודמות בדיון לא נטענו. ",
        h("button", { class: "act", type: "button", onclick: function () { window.LADAAT_DB.loadThread(t.id, true); renderMain(); } }, "לנסות שוב"))
      : t && t.older && LIVE ? h("p", { class: "older-line", text: "טוען את ההודעות הקודמות בדיון…" }) : null;
    // a forum opened while the page holds only the last days of it (smallSignIn: 3 days at sign-in) has its discussions read at once, the
    // same read as "דיונים ישנים יותר", and not only on that press: with 3 days the list stood almost empty ("מידי לא רואים את הדיונים
    // מופיעים", Moshe 27.11.2026, report 718d0603, once the tab "בית המדרש" opened the forum itself). Once a visit for each forum; the
    // press goes on to the next pages. Quietly (the manager, 27.11.2026): it starts only once the list is on the screen, and when it comes
    // only the list is drawn again, once (forumListCame), not the whole page; it drew the page 8 to 10 times, and a member who had already
    // gone on to a discussion had it drawn again under the mouse. Meanwhile the page shows what it already has
    if (!t && s.kind !== "chat" && s.olderThreads && LIVE && window.LADAAT_DB.loadOlderThreads) {
      ui.listRead = ui.listRead || {};
      // read once for each load of the data: a full read (sign-in, back after an hour, a reconnect) starts the history anew in db.js
      // (loadGen), and what this read brought is gone again, so it is read again (on a slow network at sign-in it was lost that way)
      var gen = window.LADAAT_DB.loadGen ? window.LADAAT_DB.loadGen() : 0;
      if (ui.listRead[s.id] !== "reading" && ui.listRead[s.id] !== gen) {
        ui.listRead[s.id] = "reading";
        var sid = s.id;
        // nothing started: the page drew before its data came (the sign-in's first drawing, from the copy kept in the browser), and the
        // forum is not drawn again when the data comes. So it tries again every half second while the member is still on this list
        // (up to a minute); when they leave, the next visit starts it anew
        var start = function (tries) {
          if (ui.space !== sid || ui.thread) { delete ui.listRead[sid]; return; }
          var at = window.LADAAT_DB.loadGen ? window.LADAAT_DB.loadGen() : 0, p = window.LADAAT_DB.loadOlderThreads(sid, true);
          var done = function () { ui.listRead[sid] = at; forumListCame(sid, 0); };
          if (p && p.then) p.then(done, done);
          else if (tries < 120) setTimeout(function () { start(tries + 1); }, 500);
          else ui.listRead[sid] = at;
        };
        setTimeout(function () { start(0); }, 0);
      }
    }
    var body = t ? renderThread(s, t) : renderThreadList(s);
    if (!t) body.setAttribute("data-forum-list", s.id);
    // the line sits right above the messages, under the discussion's title: above the whole page it pushed the title and its ⋯ down,
    // and when the messages came they all jumped up under the pointer, so a press on ⋯ landed on nothing (Moshe 13.11.2026)
    var postsEl = olderLine && body.querySelector && body.querySelector(".posts");
    if (postsEl) { postsEl.parentNode.insertBefore(olderLine, postsEl); olderLine = null; }
    // while the quiet read is on its way, no "דיונים ישנים יותר" line: seen on the screen it presses itself (olderSeen), and that read
    // drew the whole page again when it came. A read that failed brings the line back (forumListCame), so the press can try again
    var reading = ui.listRead && ui.listRead[s.id] === "reading";
    // "מאז שהיית כאן" (23: backSumEl; Moshe chose proposal 3, 6.12.2026): on the beit midrash, under the picture and above its head
    main.replaceChildren.apply(main, [!t && s.id === "general" ? homeHero() : null, !t && s.id === "general" && typeof backSumEl === "function" ? backSumEl() : null, headFor(s), olderLine, !t ? trackPanel(s) : null, body, !t && s.olderThreads && LIVE && !reading ? olderThreadsLine(s) : null].filter(Boolean));
    // "נדודים" and "✦ עוזר AI" stand on the row of "כתיבה חדשה", and the empty head line under the picture is gone (Moshe 15.12.2026, 001c4472: proposal ג)
    if (!t && s.id === "general") { var hd = main.querySelector(":scope > .head"), tl = hd && hd.querySelector(".tools"), rw = main.querySelector(":scope > .main > .row"); if (tl && rw) { var sp = rw.querySelector(".spacer"); rw.insertBefore(tl, sp ? sp.nextSibling : rw.firstChild); if (!hd.querySelector("h2, .back:not(.mobile-back), .chip")) hd.style.display = "none"; } }
  }
  // a forum's quiet read came (above): the state takes what came, and if the member is still on that forum's list, only the list and the
  // "דיונים ישנים יותר" line under it are drawn again. Not under a pressed button, a text box being written in, or a save on its way: a
  // moment later. A member who went elsewhere sees nothing change; what came is in the state for the next drawing
  function forumListCame(sid, tries) {
    var a = document.activeElement, typing = a && (a.tagName === "TEXTAREA" || a.tagName === "INPUT" || a.rich);
    if ((pointerDown || typing || save.waiting || window.LADAAT_DB.busy()) && tries < 40) { setTimeout(function () { forumListCame(sid, tries + 1); }, 150); return; }
    var st = window.LADAAT_DB.current ? window.LADAAT_DB.current() : window.LADAAT_DB.build();
    if (!st || !state.me) return;
    if (st !== state) { var keep = { drafts: state.drafts, aiChats: state.aiChats }; state = st; state.drafts = keep.drafts; state.aiChats = keep.aiChats; window.LADAAT_DB.remember(state); }
    var old = document.querySelector('#main [data-forum-list="' + sid + '"]'), s = space(sid);
    if (!old || !s || ui.thread || ui.space !== sid) return;
    var list = renderThreadList(s); list.setAttribute("data-forum-list", sid);
    var line = old.nextElementSibling && old.nextElementSibling.classList.contains("older-line") ? old.nextElementSibling : null;
    // "בית המדרש": the head's buttons stand on the list's own row (renderMainCore); they move to the new one
    var kept = old.querySelector(":scope > .row > .tools"), rw = list.querySelector(":scope > .row");
    if (kept && rw) { var sp = rw.querySelector(".spacer"); rw.insertBefore(kept, sp ? sp.nextSibling : rw.firstChild); }
    old.replaceWith(list);
    if (line) line.remove();
    if (s.olderThreads && LIVE) list.after(olderThreadsLine(s));
  }

