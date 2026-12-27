  // ----- chat: reactions under a message, and the menu of options -----
  // small pills on the corner of the message, one for each kind of reaction, with how many chose it;
  // a click on a pill adds or removes your own reaction of that kind
  function chatReactions(s, m) {
    var r = m.reactions || {};
    var keys = Object.keys(r).filter(function (e) { return r[e] && r[e].length; }).sort(function (a, b) { return r[b].length - r[a].length; });
    if (m.deleted) return null;
    setTimeout(function () { RX_SEEN[m.id] = 1; }, 0);
    if (!keys.length) return null;
    return h("div", { class: "react-pills" }, keys.map(function (e) {
      var info = reactInfo(e), mine = r[e].indexOf(state.me) !== -1;
      var who = info.label + ": " + r[e].map(function (id) { return user(id).name; }).join(", ");   // the full name: two members may share a first name
      return h("button", { class: "react-pill" + (mine ? " mine" : "") + rxTick(m, e, r[e].length, mine), type: "button", title: who, "aria-label": who, "aria-pressed": mine ? "true" : "false", "data-rx": e,
        onclick: function (ev) { ev.stopPropagation(); toggleReact(m, e); } },
        icon(info.icon), r[e].length > 1 ? h("span", { class: "rx-n", text: String(r[e].length) }) : null);
    }));
  }
  // one bubble's pills, put anew in place (after its words, before the quick marks), without drawing the talk again
  function patchChatPills(s, m, bub) {
    var col = bub.querySelector(":scope > .col"); if (!col) return;
    var old = col.querySelector(":scope > .react-pills"), fresh = chatReactions(s, m);
    if (old && fresh) old.replaceWith(fresh); else if (old) old.remove();
    else if (fresh) { var bx = col.querySelector(":scope > .bx"); if (bx && bx.nextSibling) col.insertBefore(fresh, bx.nextSibling); else col.appendChild(fresh); }
  }
  // the list of a talk drawn anew alone (a message just sent): the writing box, the head and the page stay; the place in the talk is kept,
  // and only a member who was already at its end glides to the new end. Pictures that load after it keep an end-held list at its end
  var toEndAt = {};   // when the list last glided to its end: a second message sent mid-glide still follows it
  // ---------- the reader's place (Moshe 22.11.2026) ----------
  // A message that arrives never moves the reader. The talk follows to its end only for one who is right at its end (2 px) and has not
  // touched the scrolling in the last seconds; when in doubt, it stays. Instead a quiet "הודעה חדשה" / "N הודעות חדשות" waits at the
  // bottom (no arrow), and a click on it glides to the end. A message the member sends always goes to the end (swapBubbles).
  // Writing in the box is not scrolling; a wheel, a touch, a scrolling key or a press on the scroll bar is
  var userScrollAt = 0;
  ["wheel", "touchmove", "keydown", "mousedown"].forEach(function (ev) {
    window.addEventListener(ev, function (e) {
      var t = e.target;
      if (ev === "keydown" && (!/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key) || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ""))))) return;
      if (ev === "mousedown" && !(t && (t.id === "scroller" || (t.classList && t.classList.contains("bubbles"))))) return;
      userScrollAt = Date.now();
    }, { passive: true, capture: true });
  });
  function atVeryEnd(sc) { return sc.scrollHeight - sc.scrollTop - sc.clientHeight <= 2 && Date.now() - userScrollAt > 2500; }
  function othersIn(list) { return list ? list.querySelectorAll(":scope > .bubble.theirs").length : 0; }
  // the label at the bottom of the list: it rides at the bottom of what is seen (sticky) and takes no room; gone at the end
  function newLabel(list, sc, n) {
    var lab = list.querySelector(":scope > .chat-new");
    list.__newN = n;
    if (!n) { if (lab) lab.remove(); return; }
    if (!lab) {
      lab = h("div", { class: "chat-new" }, h("button", { type: "button", onclick: function () { newLabel(list, sc, 0); sc.scrollTo({ top: sc.scrollHeight, behavior: STILL ? "instant" : "smooth" }); } }));
      list.appendChild(lab);
    }
    lab.firstChild.textContent = n === 1 ? "הודעה חדשה" : n + " הודעות חדשות";
    if (!sc.__newWatch) { sc.__newWatch = true; sc.addEventListener("scroll", function () { var l = sc.__newList; if (l && l.__newN && sc.scrollHeight - sc.scrollTop - sc.clientHeight <= 2) newLabel(l, sc, 0); }, { passive: true }); }
    sc.__newList = list;
  }
  // after new bubbles came into a list the reader did not follow: the label counts the others' messages that came
  function newCame(list, sc, before) { var d = othersIn(list) - before; if (d > 0) newLabel(list, sc, (list.__newN || 0) + d); }
  function swapBubbles(s, inDock) {
    var list = document.getElementById(inDock ? "bubbles-dock" : "bubbles"); if (!list) return false;
    var sc = inDock ? list : scrollerOf(list);
    var atEnd = true, y = sc.scrollTop;
    // already at the end (or nearly): the screen goes to the new bubble at once. A glide there first showed the bubble pushing the
    // writing bar down by its own height and then sliding it back up, with every message sent (Yossi 22.11.2026: "רעידות כל הזמן בשורת
    // הצ'אט"; measured: 108 px down and back in 0.2 s). A member who scrolled up still glides down to it
    var wasAtEnd = sc.scrollHeight - sc.scrollTop - sc.clientHeight <= 40;   // a message the member sends always takes them to the end (Moshe 22.11.2026)
    var freshPanel = renderChat(s, inDock), nl = freshPanel.querySelector("#" + list.id); if (!nl) return false;
    var oldPanel = list.closest(".chat-panel");
    // the list on the screen stays: only the new bubble (and any that changed) goes into it (mergeList)
    mergeList(list, nl); var fresh = list;
    // the writing box is drawn anew too, empty (the draft was let go when the message went out): without it the sent words, the reply line
    // and the attachments stayed in the box (Moshe and members, 13.11.2026); the cursor goes back into it.
    // At once the box is only emptied, and the new bubble and the glide to it are drawn first: the new bar, the cursor in it, the "new
    // messages" label and the watching come right after the screen shows the bubble (afterPaint). Done before it, each of them made the
    // browser lay out the whole page again, and the bubble came half a second after Enter (Moshe 23.11.2026: "צריך שזה יישלח ישר")
    var oldBar = oldPanel && oldPanel.lastElementChild, newBar = freshPanel.lastElementChild;
    var oldBox = oldBar && oldBar !== fresh ? oldBar.querySelector("textarea, [contenteditable]") : null;
    if (oldBox) { if ("value" in oldBox && oldBox.tagName === "TEXTAREA") oldBox.value = ""; else oldBox.textContent = ""; }
    if (!inDock && Math.abs(sc.scrollTop - y) >= 1) sc.scrollTo({ top: y, behavior: "instant" });
    if (atEnd) { toEndAt[list.id] = { t: Date.now(), from: sc.scrollTop }; sc.scrollTo({ top: sc.scrollHeight, behavior: wasAtEnd || STILL || document.hidden ? "instant" : "smooth" }); }
    afterPaint(function () {
      if (oldBox && newBar && oldBar.isConnected) {
        // what the member began to type in the meantime goes on in the new box
        var typed = oldBox.tagName === "TEXTAREA" ? oldBox.value : oldBox.textContent, hadFocus = document.activeElement === oldBox;
        oldBar.replaceWith(newBar);
        var nb = newBar.querySelector("textarea, [contenteditable]");
        if (nb) { if (typed) { if (nb.tagName === "TEXTAREA") nb.value = typed; else nb.textContent = typed; } if (hadFocus || !document.activeElement || document.activeElement === document.body) nb.focus({ preventScroll: true }); }
      }
      if (!atEnd || !list.isConnected) return;
      newLabel(list, sc, 0);
      // and it stays at the end while the message settles (its "נשלחה" mark, a picture, the writing bar that grows back): for 3 s, after the glide, unless the member scrolls
      var sentAt = Date.now(), settle = window.ResizeObserver ? new ResizeObserver(function () {
        if (Date.now() - sentAt > 3000 || userScrollAt > sentAt) { settle.disconnect(); return; }
        if (Date.now() - sentAt > 600 && sc.scrollHeight - sc.scrollTop - sc.clientHeight > 1) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" });
      }) : null;
      if (settle) { settle.observe(sc); if (sc !== list) settle.observe(list); [].forEach.call(list.children, function (c) { settle.observe(c); }); setTimeout(function () { settle.disconnect(); }, 3100); }
      // the smooth glide may stop a few pixels short of the end (measured: 4 px); once it is done, the rest is made at once
      setTimeout(function () { if (userScrollAt <= sentAt && sc.scrollHeight - sc.scrollTop - sc.clientHeight > 1) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" }); }, 700);
      keepAtEnd(fresh, sc);
    });
    return true;
  }
  // fn right after the browser has drawn the frame now being prepared (the next frame's start, then a fresh task)
  function afterPaint(fn) { requestAnimationFrame(function () { setTimeout(fn, 0); }); }
  function keepAtEnd(list, sc) {
    [].forEach.call(list.querySelectorAll("img"), function (im) {
      if (im.complete) return;
      // only a reader still at the end (what the picture added aside): one who scrolled up meanwhile is not pulled down
      im.addEventListener("load", function () { if (sc.scrollHeight - sc.scrollTop - sc.clientHeight - im.getBoundingClientRect().height <= 2 && Date.now() - userScrollAt > 2500) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" }); }, { once: true });
    });
  }
  function closeChatMenu() { if (!ui.chatMenu) return; ui.chatMenu = null; var el = document.getElementById("chat-menu"); if (el) dropOut(el); document.querySelectorAll(".bubble.menu-on").forEach(function (b) { b.classList.remove("menu-on"); }); }
  // MOTION 2: where the last press was (a window or menu grows from that point), springing a surface in and out,
  // counts that roll up to their new value, and posts that glide into place after the member removes one.
  // All of it is transform and opacity only, none of it runs for a live update's redraw, and STILL turns it all off
  var lastPress = { x: 0, y: 0, t: 0 };
  document.addEventListener("pointerdown", function (e) { lastPress = { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
  function springIn(el, x, y) {
    if (STILL || !el) return;
    if (x == null && Date.now() - lastPress.t < 800) { x = lastPress.x; y = lastPress.y; }
    if (x != null) setOrigin(el, x, y);
    el.classList.remove("sf-in"); void el.offsetWidth; el.classList.add("sf-in");
  }
  // the point it grows from, kept on the surface's own edge so a far-away press never swings it in from off the screen
  function setOrigin(el, x, y) {
    var r = el.getBoundingClientRect();
    el.style.transformOrigin = Math.round(Math.max(0, Math.min(r.width, x - r.left))) + "px " + Math.round(Math.max(0, Math.min(r.height, y - r.top))) + "px";
  }
  function springOut(el) {
    if (!el) return;
    if (STILL || !el.isConnected) { el.remove(); return; }
    el.removeAttribute("id"); el.classList.add("sf-out"); setTimeout(function () { el.remove(); }, 160);
  }
  function popOn(sel) {
    if (STILL) return;
    document.querySelectorAll(sel).forEach(function (b) { b.classList.remove("lx-pop"); void b.offsetWidth; b.classList.add("lx-pop"); setTimeout(function () { b.classList.remove("lx-pop"); }, 650); });
  }
  var COUNTS = {};
  // the count circles while the page is still arriving (Moshe 14.12.2026: "קופצים בטעינה, בערך 10 פעמים ברצף, והמספר משתנה"). The messages
  // come in stages (the kept copy, the network, the older history, the reads), and every stage drew the counts again, each time with its
  // swell and its roll. Now, until the counts have stood still for a moment (COUNT_CALM, at most COUNT_WAIT from the start), the circles keep
  // their place but are not shown (html.ck-wait), and they come once, with their final number; only a change after that rolls
  var COUNT_CALM = 1500, COUNT_WAIT = 8000, countsSettled = false, countCalmT = null;
  // still reading from the server (a slow first visit: a stage may take longer than COUNT_CALM): wait for it, up to COUNT_WAIT (14.12.2026,
  // the deploy check: the circles came after the first stage, and the next one changed them)
  function countsSettle() {
    if (performance.now() < COUNT_WAIT && LIVE && window.LADAAT_DB && window.LADAAT_DB.busy && window.LADAAT_DB.busy()) { clearTimeout(countCalmT); countCalmT = setTimeout(countsSettle, 300); return; }
    countsSettled = true; clearTimeout(countCalmT); document.documentElement.classList.remove("ck-wait"); }
  function rollCounts() {
    var boot = !countsSettled, moved = false;
    if (boot && performance.now() > COUNT_WAIT) { countsSettle(); boot = false; }
    document.querySelectorAll("[data-ck]").forEach(function (el) {
      var k = el.getAttribute("data-ck"), n = parseInt(el.textContent, 10), was = COUNTS[k];
      COUNTS[k] = n;
      if (boot) { if (n !== was) moved = true; return; }
      if (STILL || was == null || n === was || isNaN(n) || el.textContent.indexOf("+") !== -1) return;
      // going up it swells once; going down (after reading) it only rolls quietly to the smaller number
      if (n > was) { el.classList.remove("ck-bump"); void el.offsetWidth; el.classList.add("ck-bump"); }
      var t0 = performance.now();
      (function step(now) {
        if (!el.isConnected) return;
        var f = Math.min(1, (now - t0) / 420), e2 = 1 - Math.pow(1 - f, 3);
        el.textContent = String(Math.round(was + (n - was) * e2));
        if (f < 1) requestAnimationFrame(step);
      })(t0);
    });
    // a count that went away is forgotten, so it does not roll when it comes back
    Object.keys(COUNTS).forEach(function (k) { if (!document.querySelector('[data-ck="' + k + '"]')) { delete COUNTS[k]; if (boot) moved = true; } });
    if (boot && (moved || !countCalmT) && Object.keys(COUNTS).length) {
      document.documentElement.classList.add("ck-wait");
      clearTimeout(countCalmT); countCalmT = setTimeout(countsSettle, Math.max(0, Math.min(COUNT_CALM, COUNT_WAIT - performance.now())));
    }
  }
  var glideNext = null;
  function glideSoon() {
    if (STILL) return;
    var m = {}; document.querySelectorAll("#main [id^='post-']").forEach(function (e) { m[e.id] = e.getBoundingClientRect().top; });
    glideNext = { m: m, t: Date.now() };
  }
  function glideNow() {
    var g = glideNext; glideNext = null;
    if (!g || STILL || Date.now() - g.t > 4000) return;
    var moved = {};
    document.querySelectorAll("#main [id^='post-']").forEach(function (e) {
      var old = g.m[e.id]; if (old == null) return;
      var dy = Math.round(old - e.getBoundingClientRect().top); moved[e.id] = dy;
      var up = e.parentElement && e.parentElement.closest("[id^='post-']");
      if (up && moved[up.id] === dy) return;   // it already moves with the post around it
      if (Math.abs(dy) > 1 && Math.abs(dy) < 1500) e.animate([{ transform: "translateY(" + dy + "px)" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.22, 1, .36, 1)" });
    });
  }
  // a quiet placeholder while something is read: a few soft bars with a slow light passing over them
  function skel(n) {
    var w = h("div", { class: "skel", role: "status", "aria-label": "טוען…" });
    for (var i = 0; i < n; i++) w.appendChild(h("i", null));
    return w;
  }
  // MODAL_RISE: a small window or card on its way out drops down and fades, instead of vanishing
  // a quiet delete in two clicks, the same as under a forum message: the first arms it (red ground, "ללחוץ שוב…"), the second does it;
  // left alone it disarms after a few seconds. Never the browser's own grey confirm window
  function armBtn(key, label, armedLabel, onDo, cls) {
    var on = ui.armed === key;
    return h("button", { class: (cls || "act") + " danger" + (on ? " armed" : ""), type: "button", onclick: function (e) {
      e.stopPropagation();
      if (!on) {
        ui.armed = key; renderMain(); clearTimeout(armBtn.t);
        armBtn.t = setTimeout(function () { if (ui.armed === key) { ui.armed = null; renderMain(); } }, 4000);
        return;
      }
      ui.armed = null; clearTimeout(armBtn.t); onDo();
    } }, on ? armedLabel : label);
  }
  function dropOut(el) {
    if (!MODAL_RISE || STILL) { el.remove(); return; }
    el.removeAttribute("id"); el.classList.add("lx-drop-out"); el.style.pointerEvents = "none";
    setTimeout(function () { el.remove(); }, 220);
  }
  function openChatMenu(s, m, x, y) {
    closeChatMenu();
    ui.chatMenu = { id: m.id, at: Date.now() };
    var key = s.id, mine = m.author === state.me;
    var bubble = document.getElementById("post-" + m.id); if (bubble) bubble.classList.add("menu-on");
    function item(ic, label, fn, cls) {
      return h("button", { type: "button", role: "menuitem", class: cls || null, onclick: function (e) { e.stopPropagation(); closeChatMenu(); fn(); } }, icon(ic), h("span", { text: label }));
    }
    var dateIn = hebPicker({ label: "מעבר לתאריך", onchange: function (v) {
      var d = v ? new Date(v + "T00:00").getTime() : NaN; if (isNaN(d)) return;
      var hit = s.messages.find(function (x) { return x.ts >= d; }); closeChatMenu();
      if (hit) flash(hit.id); else toast("אין הודעות מהתאריך הזה והלאה");
    } });
    dateIn.classList.add("menu-date"); dateIn.addEventListener("click", function (e) { e.stopPropagation(); });
    var menu = h("div", { id: "chat-menu", class: "chat-menu", role: "menu", onclick: function (e) { e.stopPropagation(); }, oncontextmenu: function (e) { e.preventDefault(); } },
      mine ? null : h("div", { class: "chat-menu-reacts" }, CHAT_EMOJI.map(function (e) {
        var on = ((m.reactions || {})[e] || []).indexOf(state.me) !== -1;
        return h("button", { type: "button", class: on ? "on" : null, title: CHAT_REACT[e].label, "aria-label": CHAT_REACT[e].label,
          onclick: function (ev) { ev.stopPropagation(); closeChatMenu(); toggleReact(m, e); } }, icon(CHAT_REACT[e].icon));
      })),
      h("div", { class: "chat-menu-list" },
        item("reply", "תגובה", function () { startReply(key, m, false); }),
        item("quote", "ציטוט", function () { captureSel(m.id); startReply(key, m, true); }),
        item("copy", "העתקה", function () { try { navigator.clipboard.writeText(m.text).then(function () { toast("ההודעה הועתקה"); }); } catch (e) { toast("לא הצלחתי להעתיק"); } }),
        item("link", "קישור להודעה זו", function () { copyLink(m); }),
        item("totop", "לתחילת השיחה", function () { var f = s.messages[0]; if (f) flash(f.id); }),
        // a private talk open across the page can move to the small panel at the side
        !s.public && FEATURES.chat && ui.space === s.id ? item("chat", "פתיחה בחלונית בצד", function () { dockChat(s); }) : null,
        // the day, month and year boxes open beside the menu, only after a click here
        h("div", { class: "menu-date-row", role: "menuitem", tabindex: "0", onclick: function (e) {
          e.stopPropagation(); dateIn.classList.toggle("open"); dateIn.classList.remove("flip");
          if (dateIn.classList.contains("open") && dateIn.getBoundingClientRect().left < 8) dateIn.classList.add("flip");
        } }, icon("cal"), h("span", { text: "מעבר לתאריך…" }), dateIn),
        // only words are forwarded: a recording, a file or a poll stays in its own talk (its file is open only to that talk's members), so it has no "העברה"
        // a recording, a file or a poll goes on as a link to it: the file stays open only to this talk's members, so whoever is not in it cannot open it
        (m.files && m.files.length) || m.poll ? item("forward", "העברת קישור להודעה", function () { openModal({ kind: "forward", spaceId: s.id, msgId: m.id }); })
          : item("forward", "העברה", function () { openModal({ kind: "forward", spaceId: s.id, msgId: m.id }); }),
        item("unread", "סימון כלא-נקרא מכאן", function () {
          markUnread("s:" + s.id, m.ts - 1); ui.seen["s:" + s.id] = m.ts - 1; render(); toast("ההודעות מכאן והלאה סומנו כלא נקראו");
        }),
        mine || isAdmin() ? item("edit", "עריכה", function () { ui.editing = m.id; renderMain(); }) : null,
        // deleting asks once more inside the menu itself (the quiet two-click delete of the forum), never in the browser's grey window
        mine || isAdmin() || aiMine(m) ? h("button", { type: "button", role: "menuitem", class: "danger", title: "במקום ההודעה יופיע ״ההודעה נמחקה״", onclick: function (e) {
          e.stopPropagation();
          var b = e.currentTarget;
          if (!b.classList.contains("armed")) { b.classList.add("armed"); b.lastChild.textContent = "ללחוץ שוב למחיקה"; return; }
          closeChatMenu();
          // an answer of עוזר AI that this member asked for (update-236): through the server, which checks it again
          if (m.author === AI && !m.pending && (aiMine(m) || isAdmin())) { deleteAiReply(m); return; }
          if (m.author !== state.me) adminLog("מחק הודעה של " + user(m.author).name + ": ״" + snippet(m.text, 60) + "״");
          m.deleted = true; m.deletedBy = state.me; m.text = ""; m.sources = []; m.reactions = {}; m.reports = []; delete m.files; delete m.poll; delete m.edited;
          save(); render(); toast("ההודעה נמחקה");
        } }, icon("trash"), h("span", { text: "מחיקה" })) : null,
        // another member's message may be reported to the management, as in the forum (on the real site, where the management reads the reports)
        !mine && LIVE && !m.deleted && m.author !== AI ? ((m.reports || []).indexOf(state.me) !== -1
          ? h("button", { type: "button", role: "menuitem", disabled: true, style: "opacity:.6;cursor:default" }, icon("msgs"), h("span", { text: "דווח להנהלה" }))
          : item("msgs", "דיווח להנהלה", function () { (m.reports = m.reports || []).push(state.me); save(); render(); toast("ההודעה דווחה להנהלה. תודה."); })) : null,
        isAdmin() ? item("trash", "מחיקה שקטה", function () { askHidePost(m); }, "danger") : null));
    document.body.appendChild(menu);
    // inside the window, next to where the click was
    var b = menu.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    var left = Math.min(Math.max(8, x - b.width / 2), vw - b.width - 8), top = Math.min(Math.max(8, y + 6), vh - b.height - 8);
    placeOver(menu, left, top);
    springIn(menu, x, y);
    var firstBtn = menu.querySelector(".chat-menu-list button"); if (firstBtn) firstBtn.focus({ preventScroll: true });
  }
  document.addEventListener("click", closeChatMenu);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeChatMenu(); });
  window.addEventListener("resize", closeChatMenu);
  document.addEventListener("scroll", function () { if (ui.chatMenu && Date.now() - ui.chatMenu.at > 300) closeChatMenu(); }, true);
  // long press on a phone opens the same menu
  (function () {
    var t, sx, sy;
    document.addEventListener("touchstart", function (e) {
      var b = e.target.closest && e.target.closest(".chat-panel .bubble"); if (!b) return;
      var tch = e.touches[0]; sx = tch.clientX; sy = tch.clientY;
      t = setTimeout(function () { b.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: sx, clientY: sy })); }, 500);
    }, { passive: true });
    ["touchend", "touchmove", "touchcancel"].forEach(function (k) { document.addEventListener(k, function () { clearTimeout(t); }, { passive: true }); });
  })();
  // forwarding a chat message to another chat the member is in
  function forwardModal(m) {
    var src = space(m.spaceId), msg = src && (src.messages || []).find(function (x) { return x.id === m.msgId; });
    if (!msg) return h("div", { class: "modal" }, h("p", { text: "ההודעה כבר אינה זמינה." }));
    // a message from a married place goes only to another married place (the database refuses the rest, update-57.sql)
    var targets = state.spaces.filter(function (s) { return s.kind === "chat" && canSee(s) && s.id !== src.id && (!src.married || s.married); });
    var asLink = !!((msg.files && msg.files.length) || msg.poll);
    var fl = msg.files || [], kindOf = msg.poll ? 0 : fl.some(function (f) { return f.voice; }) ? 1 : fl.length && fl.every(function (f) { return /^image\//.test(f.type || ""); }) ? 2 : 3;
    var what = ["סקר", "הקלטה קולית", "תמונה", "קובץ"][kindOf], whatThe = ["הסקר", "ההקלטה", "התמונה", "הקובץ"][kindOf];
    var fwdText = asLink ? what + " מאת " + user(msg.author).name + ": " + PAGE_URL + "#m-" + msg.id : msg.text;
    return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "העברת הודעה" },
      h("h3", { text: asLink ? "העברת קישור להודעה" : "העברת הודעה" }),
      asLink ? h("p", { class: "legend", text: "נשלח קישור בלבד. רק מי שנמצא בשיחה המקורית יוכל לפתוח את " + whatThe + "." }) : null,
      h("blockquote", { class: "q" }, h("b", { text: user(msg.author).name + ":" }), " " + (asLink ? what : snippet(msg.text, 200))),
      h("p", { text: "לאן להעביר?" }),
      targets.length ? h("ul", { class: "inv-list" }, targets.map(function (s) {
        return h("li", null, h("b", { style: "flex:1", text: s.public ? "צ'אט בית המדרש" : spaceTitle(s) }), s.public ? null : avatars(s.members),
          h("button", { class: "btn sm", type: "button", onclick: function () {
            s.messages.push({ id: uid("p"), author: state.me, text: fwdText, ts: Date.now(), reactions: {}, fwd: { from: msg.author, space: src.id } });
            save(); ui.modal = null; go(s.id); toast("ההודעה הועברה");
          } }, "העברה"));
      })) : h("div", { class: "empty", text: "אין שיחות אחרות להעביר אליהן." }),
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול")));
  }

  // ----- chat -----
  // quick reactions on hover: a small row on the edge of another member's message (never on one's own: the database holds the same rule).
  // The right-click menu keeps its own, longer row.
  var HOVER_EMOJI = ["👍", "💪", "🤝", "😊", "😮", "😢"];
  function hoverReacts(m) {
    if (m.author === state.me || m.deleted || m.pending || ui.editing === m.id) return null;
    return h("div", { class: "hov-reacts", role: "group", "aria-label": "סימון מהיר" }, HOVER_EMOJI.map(function (e) {
      var on = ((m.reactions || {})[e] || []).indexOf(state.me) !== -1, info = CHAT_REACT[e];
      return h("button", { type: "button", class: on ? "on" : null, title: info.label, "aria-label": info.label, "aria-pressed": on ? "true" : "false", "data-rx": e,
        onclick: function (ev) { ev.stopPropagation(); toggleReact(m, e); } }, icon(info.icon));
    }));
  }
  function renderChat(s, inDock) { return quietFirst((inDock ? "d:" : "m:") + s.id, function () { var was = mentionPlace; mentionPlace = s; try { return renderChatList(s, inDock); } finally { mentionPlace = was; } }); }
  // ----- a talk drawn anew is laid over the list on the screen, not instead of it (18.11.2026, Moshe: the floating chat jumped and stuck) -----
  // Each bubble keeps, from when it was drawn, the message and talk it shows and its whole markup (__sig). A bubble drawn anew that is the
  // same message, the same talk and the same markup is the one already on the screen: it stays as it is, with its loaded pictures, and only
  // what really changed goes in. The list element (in the side panel, the scroller itself) stays, so the place in it is never lost.
  // Measured on a talk of 300 messages: a live message froze the page for about a second, and every click on the page redrew the panel whole.
  function bubbleSig(el, m, s) { el.__m = m; el.__s = s; el.__sig = el.outerHTML.replace(/ fresh"/, '"'); return el; }
  function mergeList(list, fresh) {
    var byId = {}, byHtml = {};
    [].forEach.call(list.children, function (c) {
      if (c.__sig != null) byId[c.id] = c;
      else { var k = c.outerHTML; (byHtml[k] = byHtml[k] || []).push(c); }
    });
    var kids = [].map.call(fresh.children, function (c) {
      if (c.__sig != null) { var o = byId[c.id]; return o && o.__sig === c.__sig && o.__m === c.__m && o.__s === c.__s ? o : c; }
      var same = byHtml[c.outerHTML]; return same && same.length ? same.shift() : c;   // a day line, the "new messages" line, "older messages"
    });
    var cur = list.firstChild;
    kids.forEach(function (k) { if (cur === k) { cur = cur.nextSibling; return; } list.insertBefore(k, cur); });
    while (cur) { var nx = cur.nextSibling; if (!(cur.classList && cur.classList.contains("chat-new"))) list.removeChild(cur); cur = nx; }
  }
  // a list that is its own scroller (the side panel) keeps its place through fn: a reader at its end stays at the end (and pictures that load
  // later keep it there); anyone else stays on the same message, at the same height
  function keepPlace(sc, fn) {
    var atEnd = atVeryEnd(sc), top = sc.getBoundingClientRect().top, a = null, off = 0, before = othersIn(sc);
    // still gliding to the end after the member's own message (swapBubbles): it counts as at the end, or a live update stopped it midway
    var g = toEndAt[sc.id]; if (g && Date.now() - g.t < 900) atEnd = true;
    if (!atEnd) { a = [].find.call(sc.children, function (c) { return c.id && c.getBoundingClientRect().bottom > top + 1; }); if (a) off = a.getBoundingClientRect().bottom - top; }
    fn();
    if (atEnd) { if (sc.scrollHeight - sc.scrollTop - sc.clientHeight > 1) sc.scrollTop = sc.scrollHeight; keepAtEnd(sc, sc); }
    else if (a) {
      var b = a.isConnected ? a : sc.querySelector('[id="' + a.id + '"]');
      // by its bottom edge: older messages coming above can change the first one at its top (it joins the sender's run before it and
      // loses its top space, 22 px), and holding its top moved everything under it while the member scrolled (Moshe 22.11.2026)
      if (b) { var d = b.getBoundingClientRect().bottom - top - off; if (Math.abs(d) >= 1) sc.scrollTop += d; }
    }
    if (!atEnd) newCame(sc, sc, before);
    return atEnd;
  }
  // a bubble pulled sideways starts a reply with its quote (Moshe 4.12.2026, "כמו בוואטסאפ"; with the quote, on touch too: approved 14.12).
  // A finger may pull from anywhere on the bubble, its words too (touch-action: pan-y keeps the up-and-down scroll to the page); the mouse
  // only from the bubble's margins, never from its words, pictures or buttons, so selecting text to copy works as before. Up to 70px, the
  // "השב" sign beside it growing clear (and a short tap of the phone, where it can, once it is far enough); let go past 50px and the reply
  // opens with the message quoted (or the words selected in it), short of it the bubble just returns
  var DRAG_AT = 50, DRAG_MAX = 70;
  function bubbleDrag(e, s, m) {
    var touch = e.pointerType === "touch" || e.pointerType === "pen";
    if ((!touch && e.button !== 0) || m.deleted || m.pending || ui.editing === m.id) return;
    if (e.target.closest(touch ? "button, a, input, textarea, video, audio, iframe, .reacts, .chat-reacts, .hov-reacts"
      : ".body, .who, .quote, .fwd-note, button, a, input, textarea, img, video, audio, iframe, .tm, .reacts, .chat-reacts, .hov-reacts")) return;
    var bub = e.currentTarget, id = e.pointerId, x0 = e.clientX, y0 = e.clientY, dx = 0, on = false, sign = null, buzzed = false;
    function move(ev) {
      if (ev.pointerId !== id) return;
      dx = ev.clientX - x0;
      if (!on) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(ev.clientY - y0)) return;
        on = true; bub.style.position = "relative"; bub.style.transition = "none";
        sign = h("span", { class: "drag-reply", "aria-hidden": "true", style: "position:absolute;top:50%;width:28px;height:28px;margin-top:-14px;border-radius:50%;display:grid;place-items:center;" +
          "background:color-mix(in srgb, var(--accent) 10%, transparent);color:var(--accent);opacity:0;pointer-events:none" }, replyDownIc());
        bub.appendChild(sign);
      }
      if (ev.cancelable) ev.preventDefault();
      var d = Math.max(-DRAG_MAX, Math.min(DRAG_MAX, dx));
      bub.style.transform = "translateX(" + d + "px)";
      sign.style.left = d < 0 ? "calc(100% + 8px)" : ""; sign.style.right = d < 0 ? "" : "calc(100% + 8px)";
      sign.style.opacity = String(Math.min(1, Math.abs(d) / DRAG_AT));
      if (!buzzed && Math.abs(dx) >= DRAG_AT) { buzzed = true; try { if (navigator.vibrate) navigator.vibrate(10); } catch (e2) { } }
    }
    function up(ev) {
      if (ev.pointerId !== id) return;
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
      if (!on) return;
      bub.style.transition = STILL ? "none" : "transform .18s ease"; bub.style.transform = "";
      if (sign) sign.remove();
      setTimeout(function () { bub.style.transition = ""; bub.style.position = ""; }, 200);
      if (ev.type === "pointerup" && Math.abs(dx) >= DRAG_AT) {
        // the words selected inside this message, if any, are the quote; otherwise the whole message (startReply reads lastSel)
        var sel = window.getSelection ? String(window.getSelection()) .trim() : "";
        if (sel && bub.contains(window.getSelection().anchorNode)) lastSel = sel;
        startReply(s.id, m, true);
      }
    }
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  }
  function renderChatList(s, inDock) {
    var byId = {}; s.messages.forEach(function (m) { byId[m.id] = m; });
    // the side panel draws the last messages of a long talk only (dockStart, 09-chat-dock), more as the member scrolls up
    var start = inDock ? dockStart(s) : 0, shown = start ? s.messages.slice(start) : s.messages;
    var key = keyOf(s, null), seen = seenTs(key);
    // the "הודעות חדשות" line stays by the message it was first drawn above, as long as the talk is read from the same point: drawn
    // before the first new message among those shown, it moved up when earlier new ones came above (the side panel laying them, older
    // ones read from the server), and the messages under it rose by its height while the member scrolled (Moshe 22.11.2026: jumps in
    // the general chat in the side panel)
    var nl = (ui.newLine = ui.newLine || {})[key], newAt = -1;
    if (nl && nl.seen === seen) newAt = s.messages.findIndex(function (m) { return m.id === nl.id; });
    if (newAt < start) { newAt = -1; for (var ni = start; ni < s.messages.length && newAt < 0; ni++) if (isNew(s.messages[ni], key, seen)) newAt = ni; }
    if (newAt >= 0) ui.newLine[key] = { id: s.messages[newAt].id, seen: seen }; else delete ui.newLine[key];
    // read marks: in a private talk between two, a message of mine gets a check once the other member has read it. Built on the members' "reads" rows,
    // which arrive on the live connection (update-48.sql lets a chat partner see them): nothing is polled. While this chat is open, the member's own
    // read time moves forward when a new message from the other arrives, so the other side sees the check.
    var partner = !s.public && s.members.length === 2 ? s.members.find(function (m) { return m !== state.me; }) : null;
    var partnerRead = partner ? ((state.reads[partner] || {})[key] || 0) : 0;
    // "הגיעה": the other member came to the site after the message (his newest read anywhere, from the same "reads" rows), or is here now.
    // In the talk with the AI helper the message is "נקראה" once the helper answered after it (Moshe 22.11.2026)
    var partnerSeen = partner ? Object.keys(state.reads[partner] || {}).reduce(function (mx, k) { return Math.max(mx, +state.reads[partner][k] || 0); }, 0) : 0;
    // a message of mine the partner has not read yet: the light read asks for his read time too (db.js, flag f6fa1055)
    if (partner && s.messages.some(function (m) { return m.author === state.me && !m.pending && m.ts > partnerRead; })) window.LX_WANT_READS = Date.now();
    var aiAnswered = typeof isAiChat === "function" && isAiChat(s) ? (s.messages || []).reduce(function (mx, x) { return x.author === AI ? Math.max(mx, x.ts || 0) : mx; }, 0) : 0;
    // checks only in a talk between two (or with the AI helper); a chat of more than two shows the read circles only (Moshe 29.11.2026),
    // and a message on its way there keeps only the words of the queue ("שולח…", "לא נשלחה"), not its check (.no-ticks in 12)
    var ticks = !!partner || (typeof isAiChat === "function" && isAiChat(s));
    // only while the window is in front of the member: a window left visible behind another one is not reading (a member saw "נקראה"
    // on a message the other could not have seen, 13.11.2026); when it comes back to the front, readOnFocus marks it
    // "עד איפה כל אחד קרא" in a chat of more than two (Moshe 27.11.2026, instead of the checks there): a tiny light circle with each member's
    // letter on the edge of the last message he read; it moves on as he reads. The same "reads" rows as the checks (update-48: only the
    // members of this chat see them). Not mine, and not on a message he wrote himself
    var group = !s.public && s.members.length > 2, readAt = {};
    if (group) s.members.forEach(function (id) {
      var t = id === state.me ? 0 : (state.reads[id] || {})[key] || 0, last = null;
      // writing is reading too: his own newest message counts as read up to there
      if (id !== state.me) s.messages.forEach(function (x) { if (x.author === id && !x.deleted && x.ts > t) t = x.ts; });
      if (t) s.messages.forEach(function (x) { if (!x.deleted && !x.pending && x.ts <= t) last = x; });
      if (last && last.author !== id) (readAt[last.id] = readAt[last.id] || []).push(id);
    });
    if (!document.hidden && document.hasFocus() && (partner || group)) {
      var lastIn = 0; s.messages.forEach(function (m) { if (m.author !== state.me && !m.deleted && m.ts > lastIn) lastIn = m.ts; });
      if (lastIn > readTs(key) && ui.unreadHold !== key) markRead(key);   // not right after the member marked it unread
    }
    var replyCount = {}; s.messages.forEach(function (m) { if (m.replyTo) replyCount[m.replyTo] = (replyCount[m.replyTo] || 0) + 1; });
    // whatsapp-like: consecutive messages from the same person within a few minutes are grouped,
    // with the name and picture shown once, and a day line between days
    var dayFmt = hebFmt({ weekday: "long", day: "numeric", month: "long" });
    // the day line as in a messaging app (Moshe 12.11.2026): "היום", "אתמול", or the day and date
    function dayName(ts) { var d = new Date(ts).toDateString(), now = new Date(); if (d === now.toDateString()) return "היום"; now.setDate(now.getDate() - 1); return d === now.toDateString() ? "אתמול" : dayFmt.format(ts); }
    return h("div", { class: "panel chat-panel" },
      h("div", { class: "bubbles" + (ticks ? "" : " no-ticks"), id: inDock ? "bubbles-dock" : "bubbles", onscroll: inDock ? dockScroll : null }, start ? null : olderChatLine(s), shown.length ? shown.map(function (m, j) {
        var i = j + start, mine = m.author === state.me;
        var prev = s.messages[i - 1];
        var newDay = !prev || new Date(prev.ts).toDateString() !== new Date(m.ts).toDateString();
        var cont = !newDay && prev && prev.author === m.author && m.ts - prev.ts < 5 * 60000;
        var target = m.replyTo && byId[m.replyTo];
        var q = m.quote || (target ? { author: target.author, text: snippet(target.text, 120) } : null);
        var divider = null;
        if (i === newAt) { divider = h("div", { class: "new-divider", text: "הודעות חדשות" }); }
        return [newDay ? h("div", { class: "day-line" }, h("span", { text: dayName(m.ts) })) : null,
          // the options open with a right click (or a long press on a phone), not on hover
          divider, bubbleSig(h("div", { class: "bubble " + (mine ? "mine" : "theirs") + (cont ? " cont" : "") + (mine && LIVE && window.LADAAT_DB.sendState && window.LADAAT_DB.sendState(m.id) === "failed" ? " unsent" : "") + (ui.chatMenu && ui.chatMenu.id === m.id ? " menu-on" : "") + freshPost(m.id, m.ts), "data-post": m.id, id: "post-" + m.id,
            oncontextmenu: function (e) { if (m.deleted || ui.editing === m.id) return; e.preventDefault(); openChatMenu(s, m, e.clientX, e.clientY); },
            onpointerdown: function (e) { bubbleDrag(e, s, m); } },
          mine ? null : cont ? h("span", { class: "av-space" }) : h("button", { class: "av-btn", type: "button", "aria-label": "הפרופיל של " + user(m.author).name, onclick: function () { openProfile(m.author); } }, avatar(m.author, "sm")),
          h("div", { class: "col" },
            h("div", { class: "bx" },
              readAt[m.id] ? readDots(readAt[m.id]) : null,
              mine || cont ? null : h("div", { class: "who" }, nameBtn(m.author)),
              m.fwd ? h("div", { class: "fwd-note" }, icon("forward"), "הועברה" + (m.fwd.from ? " · מאת " + user(m.fwd.from).name : "")) : null,
              q ? quoteBlock(q, target ? target.id : null, "") : null,
              contentEl(s, null, m),
              writtenLine(m),
              h("div", { class: "tm" },
                h("time", { title: ago(m.ts), text: hm(m.ts) + (replyCount[m.id] ? " · " + replyCount[m.id] + " תגובות" : "") }),
                // one grey check: sent; two grey: arrived (the other came to the site since); two in blue: read (Moshe 22.11.2026, as in WhatsApp)
                mine && !m.deleted && !m.pending ? ((partner && m.ts <= partnerRead) || (aiAnswered && m.ts <= aiAnswered) ? h("span", { class: "seen-mark read", title: "נקראה", "aria-label": "נקראה" }, icon("tick2"))
                  // on its way: already the one check, as the moment it is sent (Moshe 23.11.2026); it is the queue's own mark (send-mark, 31),
                  // so if it does not get through, it turns to "ממתין לשליחה" or "לא נשלחה · לנסות שוב" in place
                  : LIVE && window.LADAAT_DB.sendState && window.LADAAT_DB.sendState(m.id) === "sending" && !(window.LADAAT_DB.offline && window.LADAAT_DB.offline())
                    ? h("span", { class: "send-mark", "data-pid": m.id, "data-st": "sending" }, h("span", { class: "seen-mark", title: "נשלחה", "aria-label": "נשלחה" }, icon("tick")))
                  : LIVE && window.LADAAT_DB.sendState && window.LADAAT_DB.sendState(m.id) && window.LADAAT_DB.sendState(m.id) !== "sent" ? sendMark(m, true)
                  : partner && (m.ts <= partnerSeen || isHere(partner)) ? h("span", { class: "seen-mark arrived", title: "הגיעה", "aria-label": "הגיעה" }, icon("tick2"))
                  : ticks ? h("span", { class: "seen-mark", title: "נשלחה", "aria-label": "נשלחה" }, icon("tick")) : null) : null,
                // "השב" and "ציטוט" beside the three dots (Moshe 24.11.2026, from Yossi): quiet thin-line signs, no frame, the word on the pointer.
                // "השב" is the short curved arrow coming down and turning left (option 4, turned over; Moshe allowed this arrow against 17א),
                // "ציטוט" the quotation marks. Seen with the dots when the pointer is on the bubble; they start a reply or a quote, as the menu does
                m.deleted || m.pending || ui.editing === m.id ? null : h("button", { class: "bub-reply bub-ic", type: "button", title: "השב", "aria-label": "השב",
                  onclick: function (e) { e.stopPropagation(); startReply(s.id, m, false); } }, replyDownIc()),
                m.deleted || m.pending || ui.editing === m.id ? null : h("button", { class: "bub-quote bub-ic", type: "button", title: "ציטוט", "aria-label": "ציטוט",
                  onmousedown: function () { captureSel(m.id); }, onclick: function (e) { e.stopPropagation(); captureSel(m.id); startReply(s.id, m, true); } }, icon("quote")),
                // the same options as the right click, in plain sight when the pointer is on the bubble: reply, forward, edit, delete…
                m.deleted || ui.editing === m.id ? null : h("button", { class: "bub-more", type: "button", "aria-label": "אפשרויות להודעה", title: "אפשרויות: תגובה, העברה, עריכה, מחיקה", onclick: function (e) {
                  e.stopPropagation(); var r = e.currentTarget.getBoundingClientRect(); openChatMenu(s, m, r.left, r.bottom + 4);
                } }, "⋯"))
            ),
            chatReactions(s, m),
            hoverReacts(m)
          )), m, s)];
      }) : h("div", { class: "empty", text: "עוד אין הודעות. כתוב משהו כדי להתחיל." })),
      typeof shareSlot === "function" ? shareSlot(s) : null,
      typingFill(h("div", { class: "typing-note", "data-space": s.id, "aria-live": "polite" }), s),
      barSig(h("div", { style: "border-top:1px solid var(--line)" }, composer(s, null, inDock)))
    );
  }
  // the circles of who read up to here: up to four, then a small "+N"; the name on the pointer
  function readDots(ids) {
    var show = ids.slice(0, 4), rest = ids.slice(4), name = function (id) { return user(id).name; };
    return h("span", { class: "rd-dots", role: "img", "aria-label": "קראו עד כאן: " + ids.map(name).join(", ") },
      // the member's own profile circle (Moshe 27.11.2026: "עיגולים קטנטנים של הפרופילים של החברים"), tiny and a little lighter
      show.map(function (id) { return h("span", { class: "rd-dot", title: name(id) }, avatar(id, "sm")); }),
      rest.length ? h("span", { class: "rd-more", title: rest.map(name).join(", "), text: "+" + rest.length }) : null);
  }
  // the writing bar's markup as drawn (the words in the box are its value, not its markup): a redraw that shows the same bar keeps the one
  // on the screen, with the cursor, the selection and the half-typed word in it
  function barSig(el) { el.__sig = el.outerHTML; return el;
  }

  function draftInput(tag, id, placeholder, extra) {
    var attrs = { id: id, placeholder: placeholder, "aria-label": placeholder, oninput: function (e) {
      if (e.target.value) ui.drafts[id] = e.target.value; else delete ui.drafts[id];
      saveSoon();
      var note = document.getElementById("draft-note-" + id); if (note) note.textContent = e.target.value ? "הטיוטה נשמרה" : "";
    } };
    var rich = !!(extra && extra.rich) && RICH_EDITOR;
    if (extra) for (var k in extra) if (k !== "rich") attrs[k] = extra[k];
    var el = rich ? richBox(attrs) : h(tag, attrs);
    el.value = ui.drafts[id] || "";
    return el;
  }

  function composer(s, t, inDock) {
    if (isReadOnly()) return roNote();   // "צפייה בלבד" (update-275): one quiet line where the box would be
    var key = t ? t.id : s.id;
    var id = "reply-" + key;
    var rep = ui.reply[key];
    // the same talk can have a box twice on the screen (the side panel, and the page: the talk itself, or "כתיבה חדשה" › הצ'אט), both with this id;
    // this composer reads and refocuses only the box in its own place, never the first one the page happens to hold
    function ownBox() {
      var place = document.getElementById(inDock ? "dock" : "main");
      return (place && place.querySelector('[id="' + id + '"]')) || document.getElementById(id);
    }
    function send(e) {
      if (e) e.preventDefault();
      // a live update replaces the state but keeps this composer on screen: write into the current copy, or the message is lost
      s = space(s.id) || s; if (t) t = thread(t.id) || t;
      if (!t) keepDm(s.id);
      var box0 = ownBox(), text = box0 ? box0.value.trim() : "";
      // a draft that came back into the box by itself (03a draftRestored) is read before it goes: the first "שליחה" only points at the note
      var rsNote = ui.restored && ui.restored[id] && box0 && box0.closest("form") ? box0.closest("form").querySelector(".draft-restored") : null;
      if (rsNote && text) {
        delete ui.restored[id];
        rsNote.classList.remove("flash"); void rsNote.offsetWidth; rsNote.classList.add("flash"); rsNote.scrollIntoView({ block: "nearest" });
        toast("בתיבה יש טיוטה שחזרה מקודם. קרא אותה, ואז לחץ שליחה שוב.");
        return;
      }
      var srcs = ui.src[key] || [];
      if (!text && !srcs.length && !(ui.att[key] || []).length && !ui.poll[key]) return;
      if (attBusy(key)) return;
      // a message that is only a recording still has a text, for the mail, the search and the bridge
      if (!text) { var vo = (ui.att[key] || []).find(function (a) { return a.voice; }); if (vo) text = "הקלטה קולית (" + fmtDur(vo.dur) + ")"; }
      var msg = { id: uid("p"), author: state.me, text: text, ts: Date.now(), reactions: {} };
      if (rep) { msg.replyTo = rep.to; if (rep.quote) msg.quote = rep.more && rep.more.length ? Object.assign({}, rep.quote, { more: rep.more }) : rep.quote; }
      if (srcs.length) msg.sources = srcs;
      delete ui.src[key]; delete ui.srcOpen[key];
      if ((ui.att[key] || []).length) { msg.files = ui.att[key]; delete ui.att[key]; }
      attachPoll(msg, key);
      if (t && ui.mood && ui.mood[key]) { msg.mood = ui.mood[key]; delete ui.mood[key]; }
      // "איך זה נוגע בי" on a reply too (a member's request, 13.11.2026: the writer may add it everywhere he writes)
      var hv = t && ui.heartDraft ? String(ui.heartDraft[key] || "").trim() : "";
      if (hv) msg.heart = hv.slice(0, 240);
      if (t && ui.heartDraft) delete ui.heartDraft[key]; if (t && ui.heartOpen) delete ui.heartOpen[key];
      var tagged = mentionedIds(text, s);
      if (tagged.length) msg.mentions = tagged;
      (t ? t.posts : s.messages).push(msg);
      if (t) ui.heartInvite = msg.id;   // under the reply just sent, a gentle "＋ איך זה נוגע בי" that brightens for a moment (16-postmodern, heartEl)
      tagMails(state, msg, s, t);
      replyNote(state, msg, t ? t.posts : s.messages, s, t);
      if (t) { followNotes(t, msg); autoFollow(t); }
      delete ui.drafts[id]; delete ui.reply[key]; if (ui.restored) delete ui.restored[id];
      // a message written in the side panel redraws only the panel: the page the member is reading stays where it is
      var mine = function () { return [window.LADAAT_DB.rows.post(msg, t ? t.spaceId : s.id, t ? t.id : null)]; };
      var fromBox = ownBox(), fromTop = fromBox ? fromBox.getBoundingClientRect().top : null;
      // in a chat only the list is drawn anew, and the place in it is kept (a full redraw made the talk jump); a discussion draws as before
      // In a chat the bubble is drawn and goes on its way (saveDirect) at once; the side list and the AI check follow right after the
      // screen shows it (afterPaint): done before, they held the bubble back (Moshe 23.11.2026: "וצריך שמיד תקפוץ ההודעה ׳נשלח׳")
      var swapped = !t && swapBubbles(s, inDock);
      saveDirect(mine);
      if (swapped) afterPaint(function () { aiCheckPost(s, t, msg); renderSide(); });
      else { if (inDock) { renderDock(); renderSide(); } else render(); aiCheckPost(s, t, msg); }
      var b = document.getElementById("post-" + msg.id); if (b && t) b.scrollIntoView({ block: "nearest" });
      // one's own new message is laid in its place: it travels from the writing box into the discussion and glows softly for a moment,
      // so it is clear it went out (LX_NEWPOST); when the box is far away it simply eases in where it is
      if (b && LX_NEWPOST && !STILL) {
        var dy = fromTop == null ? 0 : Math.round(fromTop - b.getBoundingClientRect().top);
        if (dy && Math.abs(dy) < 700 && b.animate) {
          b.animate([{ transform: "translateY(" + dy + "px) scale(.985)", opacity: .35 }, { transform: "none", opacity: 1 }], { duration: 460, easing: "cubic-bezier(.22, 1, .36, 1)" });
          b.classList.add("lx-glow");
        } else b.classList.add("lx-new");
        var ta3 = swapped ? null : ownBox(); if (ta3) { ta3.classList.remove("sent-clear"); void ta3.offsetWidth; ta3.classList.add("sent-clear"); }
      }
      // (in a chat the new box takes the cursor itself, after the bubble is shown: swapBubbles)
      var ta2 = swapped ? null : ownBox(); if (ta2) ta2.focus();
      if (tagged.length) toast("תייגת את " + tagged.map(first).join(", ") + (tagged.length === 1 ? ". הוא יקבל התראה בפעמון." : ". הם יקבלו התראה בפעמון."));
    }

    // @-mention picker
    var pop = h("div", { class: "mention-pop", role: "listbox", hidden: true });
    var popItems = [], popAt = 0, popActive = 0, popQ = "";
    function hidePop() { pop.hidden = true; popItems = []; }
    function paintPop() {
      pop.replaceChildren.apply(pop, popItems.map(function (u, i) {
        return h("button", { type: "button", role: "option", "aria-selected": i === popActive ? "true" : "false",
          onmousedown: function (ev) { ev.preventDefault(); }, onclick: function () { pick(u); } }, avatar(u.id), u.name);
      }));
    }
    function updatePop() {
      var pos = ta.rich ? 0 : ta.selectionStart, before = ta.rich ? ta.caretText() : ta.value.slice(0, pos);
      // "@" right after a Hebrew letter counts too ("ל@אליהו", a member 13.11.2026); after a Latin letter or a digit it does not, so an email address opens nothing
      var m = before.match(AT_RE);
      if (!m) { hidePop(); return; }
      var q = m[2]; popQ = q;
      // oneself too, last (Yossi 10.12.2026; Moshe 13.12), as in mentionFor (28); the notice never goes to oneself (mentionedIds)
      popItems = favFirst(members(s), function (x) { return x; }).map(user).filter(function (u) {
        return !q || u.name.split(" ").some(function (w) { return w.indexOf(q) === 0; });
      }).sort(function (a, b) { return (a.id === state.me) - (b.id === state.me); }).slice(0, 6);
      if (!popItems.length) { hidePop(); return; }
      popAt = pos - q.length - 1; popActive = 0; pop.hidden = false; paintPop(); placePop(pop, ta);
    }
    function pick(u) {
      if (ta.rich) { ta.replaceBefore(popQ.length + 1, "@" + u.name + " "); ui.drafts[id] = ta.value; hidePop(); return; }
      var end = ta.selectionStart;
      ta.value = ta.value.slice(0, popAt) + "@" + u.name + " " + ta.value.slice(end);
      var caret = popAt + u.name.length + 2;
      ta.setSelectionRange(caret, caret); ta.focus();
      ui.drafts[id] = ta.value; hidePop();
    }
    var ta = draftInput("textarea", id, t ? "כתוב תגובה… (@ כדי לתייג)" : "כתוב הודעה… (@ כדי לתייג)", {
      rows: t ? 3 : 2, rich: !!t, "data-fk": key, "data-ctrl-send": t ? "1" : null,
      onkeydown: function (e) {
        if (!pop.hidden && popItems.length) {
          if (e.key === "ArrowDown") { e.preventDefault(); popActive = (popActive + 1) % popItems.length; paintPop(); return; }
          if (e.key === "ArrowUp") { e.preventDefault(); popActive = (popActive + popItems.length - 1) % popItems.length; paintPop(); return; }
          if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(popItems[popActive]); return; }
          if (e.key === "Escape") { e.stopPropagation(); hidePop(); return; }
        }
        // in a discussion's reply Enter is a new line and Ctrl+Enter sends (Moshe 14.12.2026, replacing 25.11 and 74cceda); only a chat
        // sends on Enter. The rich box gets Shift+Enter, so the editor's own new line (with its hidden passages) makes it. A key held down sends once
        if (t && e.key === "Enter" && !e.isComposing && !e.altKey) {
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); if (!e.repeat) send(); return; }
          if (!e.shiftKey && ta.rich) { e.preventDefault(); ta.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", shiftKey: true, bubbles: true, cancelable: true })); }
          return;
        }
        // in a chat Ctrl+Enter is a new line and only Enter sends (Moshe 27.11.2026: "תגדיר שאנטר ישלח את ההודעה, וקונטרול אנטר יוריד שורה",
        // a standing line for every chat). The chat's box is a plain textarea, so the new line is put in here
        if (e.key === "Enter" && !e.isComposing && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
          e.preventDefault(); ta.setRangeText("\n", ta.selectionStart, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input", { bubbles: true })); return;
        }
        if (e.key === "Enter" && !e.isComposing && !e.shiftKey && !e.altKey) { e.preventDefault(); if (!e.repeat) send(); }
      }
    });
    ta.addEventListener("input", updatePop);
    // the note over a restored draft: the member sees it, and may keep it or throw it away; writing in the box counts as having read it
    var reDraw = function () { if (inDock) renderDock(); else renderMain(); };
    if (ui.restored && ui.restored[id] && !String(ui.drafts[id] || "").trim()) delete ui.restored[id];
    var restoredNote = ui.restored && ui.restored[id] ? h("div", { class: "draft-restored", role: "status" },
      h("span", { text: "טיוטה שנשמרה קודם חזרה לתיבה. קרא אותה לפני השליחה." }),
      h("button", { class: "act", type: "button", onclick: function () { delete ui.restored[id]; reDraw(); } }, "זו הטיוטה שלי"),
      h("button", { class: "act", type: "button", onclick: function () { delete ui.drafts[id]; delete ui.restored[id]; saveSoon(); reDraw(); } }, "מחיקת הטיוטה")) : null;
    ta.addEventListener("input", function () { if (ui.restored && ui.restored[id]) { delete ui.restored[id]; if (restoredNote) restoredNote.remove(); } });
    // a chat box grows with what is written in it, up to about six lines, and then scrolls (a long paste is seen before it is sent)
    // a forum reply past about 6,000 letters reads like an article: a quiet line under the box offers to carry it, with its sources, to a new article
    var artHint = t ? h("div", { class: "art-hint", hidden: true }, h("span", { text: "זה נראה כמו מאמר. לפרסם כמאמר?" }),
      h("button", { class: "act", type: "button", onclick: function () {
        var bid = "nt-body-" + s.id, have = (ui.drafts[bid] || "").trim();
        ui.drafts[bid] = (have ? have + "\n\n" : "") + ta.value;
        if ((ui.src[key] || []).length) ui.src["new-" + s.id] = (ui.src["new-" + s.id] || []).concat(ui.src[key]);
        delete ui.drafts[id]; delete ui.src[key]; delete ui.reply[key];
        save(); openPublish(s.id, "article"); toast("הטקסט עבר לטיוטת מאמר. מוסיפים כותרת ומפרסמים");
      } }, "מעבר לטיוטת מאמר")) : null;
    if (artHint) { var artCheck = function () { artHint.hidden = String(ta.value || "").length < FOLD_FORUM; }; ta.addEventListener("input", artCheck); setTimeout(artCheck, 0); }
    if (!t && !ta.rich) { var grow = function () {
      // the box growing (or drawn and grown a moment later) shortens the side panel's list: a reader at its end stays at the end
      var bl = inDock ? document.getElementById("bubbles-dock") : null, end = bl && bl.scrollHeight - bl.scrollTop - bl.clientHeight < 40;
      ta.style.height = ""; if (ta.scrollHeight > ta.clientHeight + 2) ta.style.height = Math.min(ta.scrollHeight + 2, 168) + "px";
      if (end && bl.scrollHeight - bl.scrollTop - bl.clientHeight > 1) bl.scrollTop = bl.scrollHeight;
    }; ta.addEventListener("input", grow); setTimeout(grow, 0); }
    // "מקליד…" for the other side of a chat: one small broadcast, at most once every 3 seconds (4 in the beit midrash chat, where many are listening),
    // nothing stored. A redrawn box keeps the time of the last one, so a redraw does not send a second note at once.
    if (!t && LIVE && s.kind === "chat") {
      var gap = s.public ? 4000 : 3000;
      ta.addEventListener("input", function () {
        var now = Date.now();
        if (!ta.value.trim() || now - (composer.lastTyping[s.id] || 0) < gap) return;
        composer.lastTyping[s.id] = now;
        window.LADAAT_DB.sendTyping(s.id);
      });
    }
    ta.addEventListener("blur", function () { setTimeout(hidePop, 150); });
    var pv = t && !ta.rich ? previewBox(ta, function () { return (ui.src[key] || []).length ? sourcesEl({ sources: ui.src[key] }) : null; }) : null;
    // a talk not saved yet is saved as soon as the member writes in it or starts attaching something (a file needs its talk in the database)
    return h("form", { class: (t ? "panel " : "") + "composer", onsubmit: send,
      oninput: t ? null : function () { keepDm(s.id); }, onpointerdown: t ? null : function (e) { if (e.target.closest && e.target.closest("button") ) keepDm(s.id); } },
      rep ? h("div", { class: "replying" },
        h("span", { text: (rep.quote ? "מצטטים את " : "מגיבים ל") + user(rep.author).name + ": \"" + (rep.quote ? snippet(rep.quote.text, 200) : rep.preview) + "\"" }),
        (rep.more || []).map(function (x, i) {
          return h("span", { class: "more-q" }, "וגם את " + user(x.author).name + ": \"" + snippet(x.text, 120) + "\" ",
            h("button", { type: "button", "aria-label": "הסרת הציטוט", onclick: function () { rep.more.splice(i, 1); renderMain(); } }, "✕"));
        }),
        h("button", { type: "button", "aria-label": "ביטול התגובה", onclick: function () { delete ui.reply[key]; renderMain(); } }, "✕")) : null,
      (ui.src[key] || []).length ? h("div", { class: "src-chips" }, ui.src[key].map(function (x, i) {
        return h("span", { class: "src-chip" }, "מקור: " + x.ref,
          h("button", { type: "button", "aria-label": "הסרת המקור", onclick: function () { ui.src[key].splice(i, 1); renderMain(); } }, "✕"));
      })) : null,
      t && ui.srcOpen[key] ? srcForm(key) : null,
      attChips(key), t ? pollChip(key) : null,
      t && ui.pollOpen[key] ? pollForm(key) : null,
      t && (ui.aiReq || {})[key] && aiOn(s) ? aiReqForm(s, t, key) : null,
      restoredNote,
      t ? fmtBar(id) : null,
      h("div", { class: "ta-wrap" }, pop, ta),
      pv ? pv.box : null,
      t ? extrasMenu("r-" + key, [heartField(key), moodPick(key)], [ui.mood && ui.mood[key] ? MOODS[ui.mood[key]] : null, ui.heartDraft && String(ui.heartDraft[key] || "").trim() ? "איך זה נוגע בי" : null].filter(Boolean).join(" · ") || null) : null,
      h("div", { class: "row" },
        // no "סרטון" button (Moshe 24.11.2026: "שלא יראו את הסמל של הווידאו"): a video comes only pasted (Ctrl+V) or dragged into the box,
        // in the member's own chat with עוזר AI (29: addFile → videoPick)
        t ? composerExtras(key, true) : [voiceBtn(key)],
        pv ? pv.btn : null,
        t && aiUse("post", s) && aiCfg().allowPublic ? aiAskBtn(key) : null,
        // the keys are explained in "מדריך לאתר" ("כתיבה ושליחה"), not under every box (the site review 24.11.2026, item 24); the space
        // they took stays, so the send button keeps its place at the row's end
        // only in a discussion: in a chat the row is display: contents (13-chat-bubbles.css), so a spacer there took half of the writing box's line
        // (Moshe, the live site, 25.11.2026: "למה חלונית הכתיבה צרה בחצי?")
        t ? h("span", { class: "spacer" }) : null,
        // in a chat, a round send key with a paper plane (the word in its tooltip); a discussion keeps the word
        t ? h("button", { class: "btn btn-main", type: "submit" }, "שליחה") : h("button", { class: "btn send-round", type: "submit", title: "שליחה", "aria-label": "שליחה" }, icon("send"))
      ),
      artHint,
      !t ? chatConsentLine(s, "post") : null
    );
  }

  composer.lastTyping = {};
  document.addEventListener("load", function (e) {
    var t = e.target; if (!t || t.tagName !== "IMG" || !t.closest) return;
    var b = t.closest(".bubbles"); if (!b) return;
    if (b.scrollHeight - b.scrollTop - b.clientHeight - t.getBoundingClientRect().height <= 2 && Date.now() - userScrollAt > 2500) b.scrollTop = b.scrollHeight;
  }, true);

  function srcForm(key) {
    var ref = h("input", { id: "src-ref-" + key, type: "text", placeholder: "המקום, למשל: ברכות ב ע\"א" });
    var txt = h("textarea", { id: "src-txt-" + key, rows: 2, placeholder: "לשון המקור (לא חובה)" });
    function addSrc() {
      var r = ref.value.trim(); if (!r) { ref.focus(); return; }
      (ui.src[key] = ui.src[key] || []).push({ ref: r, text: txt.value.trim() });
      ui.srcOpen[key] = false; renderMain();
      var ta = document.getElementById("reply-" + key); if (ta) ta.focus();
    }
    ref.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addSrc(); } });
    ui.libPick = ui.libPick || {};
    // or the exact text from the library: it is attached at once, with the library's credit under it
    var pick = libPicker(ui.libPick[key] = ui.libPick[key] || {}, renderMain, function (src) {
      (ui.src[key] = ui.src[key] || []).push(src);
      ui.srcOpen[key] = false; renderMain(); toast("המקור צורף: " + src.ref);
    });
    // the library first; a place written by hand below it (its link also opens from the library when the library has it)
    return h("div", { class: "src-form" }, pick,
      h("span", { class: "lib-col-h", text: "או מראה מקום אחר" }), ref, txt, h("button", { class: "btn sm", type: "button", onclick: addSrc }, "צירוף"));
  }

