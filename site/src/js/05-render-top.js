  // ---------- render ----------
  // the member is in the middle of writing: the cursor is in a writing box, or a box on the screen already holds words
  function writingNow() {
    var a = document.activeElement;
    if (a && (a.tagName === "TEXTAREA" || a.isContentEditable || (a.tagName === "INPUT" && /^(text|search|email|)$/.test(a.type || "")))) return true;
    return [].some.call(document.querySelectorAll("#main textarea, #main .rich-ta, #dock textarea"), function (b) { return String(b.value || "").trim() !== ""; });
  }
  // the quiet entry (Moshe 24.11.2026, "פתוחה, חלקה ונעימה"; משרד\סיכומים\תוכנית-כניסה-שקטה.md): at most one window a visit; the rest wait
  // for the next visits. A visit is the inspirations' count (14: inspMemory, a new tab or a return after half an hour). Always come: the code
  // lock, "ספר לנו מעט על עצמך", "בקשה קטנה", a new member's welcome and tour, and the management's waiting applications. Nothing else in a new
  // member's first three visits (the manager 27.11.2026: also not "חדש: מצב אופליין"), and nothing on Shabbat and Yom Tov. The visit's window is kept in sessionStorage, so a reload does not bring another
  function calmVisit() { var m = typeof inspMemory === "function" ? inspMemory() : null; return (m && m.visit) || 1; }
  function calmTaken() { try { return sessionStorage.getItem("ladaat-calm") === String(calmVisit()); } catch (e) { return !!ui.calmTaken; } }
  // and only on the home page (the site review 24.11.2026, item 1): a window does not come in the middle of writing, the settings or a profile
  function calmSlot() { if (calmTaken() || quietNow() || (ui.space !== "__home" && ui.space !== "general") || ui.thread) return false; return !(newMember() && calmVisit() <= 3); }
  // the shared computer's question: asked once per browser; a way chosen in the settings (or the older switch) counts as an answer
  // the visit's one thing, on the opening pages and never on Shabbat, as calmSlot; but also in a new member's first three visits: it is a
  // quiet line, not a window, and it guards exactly the newcomer's first visits, when the content would otherwise be kept on a shared
  // computer before anyone asked (6.12.2026)
  function sharedSlot() { return !calmTaken() && !quietNow() && (ui.space === "__home" || ui.space === "general") && !ui.thread; }
  function sharedAsked() { try { return !!(localStorage.getItem("ladaat-offline-asked") || localStorage.getItem("ladaat-offline-mode") || localStorage.getItem("ladaat-offline-off")); } catch (e) { return true; } }
  function sharedAsk() {
    var done = function (way, msg) {
      try { localStorage.setItem("ladaat-offline-asked", "1"); } catch (e) {}
      window.LADAAT_DB.offlineMode(way);
      if (state.me) { prefsOf(state.me).offlineIntro = true; save(); }
      line.remove(); if (msg) toast(msg);
    };
    var line = h("div", { id: "shared-ask", class: "shared-ask", role: "region", "aria-label": "מחשב משותף" },
      h("b", { text: "זה מחשב משותף?" }),
      h("span", { text: "אם כן, לא נשמור כאן תוכן לקריאה בלי רשת. אפשר לשנות בכל עת בהגדרות, תחת ״החשבון״." }),
      h("button", { type: "button", class: "btn-thin", onclick: function () { done("off", "לא נשמר כאן דבר. אפשר לשנות בהגדרות, תחת ״החשבון״."); } }, "כן, משותף"),
      h("button", { type: "button", class: "link", onclick: function () { done("light"); } }, "לא, הוא שלי"));
    document.body.appendChild(line);
  }
  function calmTake() { ui.calmTaken = true; try { sessionStorage.setItem("ladaat-calm", String(calmVisit())); } catch (e) {} }
  window.ladaatCalmPopped = function () { try { return calmTaken(); } catch (e) { return false; } };
  function render() {
    var gate = document.getElementById("gate");
    // the demo has no entry page and no choosing who to be: it is always the one sample member
    if (DEMO_SITE) state.me = DEMO_ME;
    if (!state.me || !state.users.some(function (u) { return u.id === state.me; })) {
      state.me = null; document.getElementById("dock").replaceChildren(); renderGate(gate); renderModal(); return;
    }
    gate.hidden = true; gate.replaceChildren();
    roSync();   // "צפייה בלבד" (update-275): a class on the page, so the write buttons stay hidden whatever draws them
    // drafts belong to the person and survive reloads: ui.drafts is their saved draft box
    state.drafts = state.drafts || {};
    ui.drafts = state.drafts[state.me] = state.drafts[state.me] || {};
    applyPersonal();
    renderPersona();
    renderTop();
    renderMain();
    renderSide();
    renderAside();
    rollCounts();
    var app = document.getElementById("app");
    app.classList.toggle("show-main", ui.mobileMain);
    app.classList.toggle("with-ai", ui.aiOpen && !!aiContext());
    // a member named as a recommender is asked about it as soon as they come in
    // whoever answered "not sure yet" is asked again, once, two days before the meeting
    visibleEvents().forEach(function (e) {
      var soon = e.ts - Date.now();
      if (soon > 0 && soon < 2 * DAY && (e.maybe || []).indexOf(state.me) !== -1 && !(e.asked || {})[state.me]) {
        (e.asked = e.asked || {})[state.me] = true;
        notify(state, state.me, "event", S("הסיום ״") + e.title + "״ מתקרב. האם תגיע?", { ev: e.id }); save();
      }
    });
    // "ספר לנו מעט על עצמך" (update-105): asked of the server once a visit; when needed, the window comes before anything else and stays
    profileNeedCheck();
    if (PROFILE_NEED.need && (!ui.modal || ui.modal.kind !== "profileNeeded")) { ui.tour = null; ui.modal = { kind: "profileNeeded" }; }
    // "בקשה קטנה מהנהלת בית המדרש" (Moshe 23.11.2026): every member who came in sees it until he presses "הבנתי"; it is kept in his prefs
    // on the server (prefs.hushOk), so it does not come back on another computer. A visitor who is not in never gets here (the gate above)
    if (!DEMO_SITE && !prefsOf(state.me).hushOk && !ui.modal && ui.tour == null) { calmTake(); ui.modal = { kind: "hush" }; }
    // a member's first visit opens the guided tour, before anything else pops up;
    // a new member's first entry: the welcome comes first (the tour follows when it is closed); shown once, whatever is clicked
    if (welcomeDue() && !ui.modal && ui.tour == null) { prefsOf(state.me).welcomed = true; save(); ui.modal = { kind: "welcome", step: 0, bio: "" }; }
    // on the demo site a small window asks first, once per load, whether the visitor would like the tour
    if (DEMO_SITE) { if (FEATURES.tour && !tourAsked && ui.tour == null && !ui.modal) { tourAsked = true; ui.modal = { kind: "tourAsk" }; } }
    else if (FEATURES.tour && !(state.toured || {})[state.me] && ui.tour == null && !ui.modal) ui.tour = 0;
    // the windows below wait while the member is writing (the cursor in a box, or words already in one); they come at the next redraw after that
    var writing = writingNow();
    // an invitation to a forum or chat pops up on the invitee's next visit (it is his own, so it comes first among the quiet ones)
    if (!ui.modal && ui.tour == null && !DEMO_SITE && !writing && calmSlot()) { var iv = nextInvite(); if (iv) { calmTake(); ui.modal = { kind: "invite", noteId: iv.id }; } }
    if (!ui.modal && ui.tour == null && !DEMO_SITE && !writing && calmSlot()) { var rq = nextRecRequest(); if (rq) { calmTake(); ui.modal = { kind: "recommend", appId: rq.id }; } }
    // the management: applications waiting for a decision pop up once a visit (again only when the waiting set changes)
    if (!ui.modal && ui.tour == null && !DEMO_SITE && isAdmin() && !writing) {
      var waitKey = waitingApps().map(function (a) { return a.id; }).join(",");
      // it always comes, and it takes the visit's one window, so no other window follows it (the quiet entry)
      if (waitKey && ui.appsPopped !== waitKey) { ui.appsPopped = waitKey; calmTake(); ui.modal = { kind: "waitingApps" }; }
    }
    // a member who was invited finished registering: the management is told once per event
    if (!ui.modal && ui.tour == null && !DEMO_SITE && isAdmin() && !writing) {
      var jn = joinedNotes();
      if (jn.length) {
        jn.forEach(function (n) { n.popped = true; });
        calmTake(); ui.modal = { kind: "invJoined", names: jn.map(function (n) { return String(n.text).replace(/\s*הצטרף בהזמנה.*$/, ""); }) };
        save();
      }
    }
    // a simcha pops up once on each member's next visit (not on Shabbat and Yom Tov); seen once shown, whatever the member clicks
    // one simcha per visit at most; another waits for the next visit
    if (!ui.modal && ui.tour == null && !nextSimcha.shown && !writing && calmSlot()) { var sm = nextSimcha(); if (sm) { calmTake(); nextSimcha.shown = true; state.simchasSeen = state.simchasSeen || {}; (state.simchasSeen[state.me] = state.simchasSeen[state.me] || []).push(sm.id); simchaSeenMark(sm.id); save(); ui.modal = { kind: "mazal", id: sm.id }; } }
    // once a month, a quiet question (Moshe 18.11.2026): "איזו הצעת ייעול יש לך לאתר?", after half a minute on the site; never on Shabbat or
    // Yom Tov, never in a new member's first days, never over writing or another window; once shown, not again that month (prefs.ideaAsk)
    if (!askIdea.t && askIdeaDue()) askIdea.t = setTimeout(function () {
      var w2 = document.activeElement && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName);
      if (ui.modal || ui.tour != null || w2 || document.hidden || !askIdeaDue() || !calmSlot()) { askIdea.t = 0; return; }
      calmTake(); prefsOf(state.me).ideaAsk = askIdeaMonth(); save(); openModal({ kind: "askIdea" });
    }, 30000);
    // "ברוך הבא" (update-131): the new member sees who welcomed him, once, and again only when more have (prefs.welcomedSeen: how many he saw)
    if (!ui.modal && ui.tour == null && !writing && !welcomeDue() && calmSlot()) {
      var wm = (state.simchas || []).find(function (x) { return x.kind === "welcome" && x.member === state.me; }), pw = prefsOf(state.me);
      if (wm && (wm.wishes || []).length > (pw.welcomedSeen || 0)) { calmTake(); pw.welcomedSeen = wm.wishes.length; save(); ui.modal = { kind: "welcomed", id: wm.id }; }
    }
    // a credit gift from the management: one thank-you window per gift, once, marked seen as it is shown (never on Shabbat or Yom Tov)
    if (LIVE && !ui.modal && ui.tour == null && giftQueue.length && !writing && calmSlot()) { var gf = giftQueue.shift(); calmTake(); ui.modal = { kind: "gift", gift: gf }; window.LADAAT_DB.markGiftSeen(gf.id).then(function () {}, function () {}); }
    // "זה מחשב משותף?" (Moshe 6.12.2026): once in a new browser, a quiet line at the bottom and not a window, in place of the old window
    // "חדש: מצב אופליין". It is this visit's one thing (calmSlot): when another window came first, it waits for the next visit. Not on the
    // demo site, not while offline, not in a browser where the way was already chosen (by this line or in the settings)
    if (LIVE && !DEMO_SITE && state.me && !ui.modal && ui.tour == null && !writing && window.LADAAT_DB.offlineMode && !(window.LADAAT_DB.offline && window.LADAAT_DB.offline())
      && !sharedAsked() && !document.getElementById("shared-ask") && sharedSlot()) { calmTake(); sharedAsk(); }
    // "בית המדרש בלי אינטרנט" (Moshe 27.12.2026): the news of the offline app, once per member (prefs.offlineFullSeen)
    if (!ui.modal && ui.tour == null && !writing && calmSlot() && offFullDue()) { calmTake(); prefsOf(state.me).offlineFullSeen = Date.now(); save(); ui.modal = { kind: "offlineFull" }; }
    // a member who has written 50 messages is offered a personal signature, once (afterwards it lives in the personal settings)
    if (!ui.modal && ui.tour == null && !DEMO_SITE && !writing && calmSlot()) { var pf = prefsOf(state.me); if (!pf.sigAsked && !pf.sig && myPostCount() >= SIG_MIN) { calmTake(); pf.sigAsked = true; save(); ui.modal = { kind: "sig" }; } }
    // a one-time offer to bring back a mail the member switched off (prefs.mailAsk, see 11-home-glance); the visit's one window, never over writing
    if (!ui.modal && ui.tour == null && !DEMO_SITE && !writing && calmSlot()) { var mk = mailAskNext(); if (mk) { calmTake(); ui.modal = { kind: "mailAsk", key: mk }; } }
    renderTour();
    setTimeout(renderTip, 120);
    // "בקשה קטנה" stays as it is while it is on the screen: the page is drawn again many times at entry (the data comes in parts, live
    // updates), and each time the window was built anew and rose again, so it flickered without end (Moshe, the live site, 24.11.2026)
    var ovNow = document.getElementById("overlay");
    if (!(ui.modal && ui.modal.kind === "hush" && ovNow && ovNow.__m === ui.modal)) renderModal();
  }

  // the row of back and forward buttons; kept by reference, since with HIST_FLOAT it moves into the sidebar, which is redrawn often
  var HIST_NODE = null;
  function histNode() { return HIST_NODE || (HIST_NODE = document.getElementById("histrow")); }
  // the glass tab behind the current place in the top bar: one element kept across redraws, so it slides from the old place to the new one
  var NAV_TAB = null;
  function placeNavTab() {
    var nav = document.getElementById("topnav"), cur = nav && nav.querySelector('button[aria-current="true"]');
    if (!NAV_TAB) return;
    if (!cur) { NAV_TAB.classList.remove("on"); return; }
    if (!cur.offsetWidth) return;
    // measured on the word alone (not its count): the word and the button's own side air
    var w = cur.querySelector(".nav-w") || cur, pad = parseFloat(getComputedStyle(cur).paddingLeft) || 0, fl = 0;
    var x = w === cur ? cur.offsetLeft : cur.offsetLeft + w.offsetLeft - pad, wd = w === cur ? cur.offsetWidth : w.offsetWidth + 2 * pad;
    NAV_TAB.style.left = (x - fl) + "px"; NAV_TAB.style.width = (wd + 2 * fl) + "px";
    if (!NAV_TAB.classList.contains("on")) { NAV_TAB.classList.add("on"); setTimeout(function () { NAV_TAB.classList.add("glide"); }, 60); }
  }
  window.addEventListener("resize", placeNavTab);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeNavTab);
  function renderTop() {
    // the buttons at the top are shown once they hold what they will hold ("כתיבה חדשה", the member's name): until then they keep their place unseen
    document.documentElement.classList.add("top-ready");
    var nav = document.getElementById("topnav");
    // the order, right to left (Moshe 27.11.2026): "בית המדרש" first, "הדף האישי" in the middle, then "סיומים"
    var items = navOn() ? [["general", "בית המדרש"], ["__home", "הדף האישי"], ["__events", S("סיומים")]]
      : [["general", H("פורום", "בית המדרש")], ["__articles", W("מאמרים ודיונים", "מאמרים וחידושים")], ["__events", S("סיומים")]];
    var pubBtn = document.getElementById("pub"); if (pubBtn) { pubBtn.replaceChildren(icon("plus", "glyph-ic"), navOn() ? "כתיבה חדשה" : "מאמר חדש"); var pubSp = pubHere(); pubBtn.title = pubSp && !pubSp.public ? "כתיבה ב״" + spaceTitle(pubSp) + "״" : "כתיבה בבית המדרש"; }
    var arrows = h("span", { class: "hist-btns" },
      h("button", { class: "hist", type: "button", "aria-label": histLabel("חזרה", hist.back), title: histLabel("חזרה", hist.back), disabled: !hist.back.length, onclick: goBack }, icon("next")),
      h("button", { class: "hist", type: "button", "aria-label": histLabel("קדימה", hist.fwd), title: histLabel("קדימה", hist.fwd), disabled: !hist.fwd.length, onclick: goFwd }, icon("prev")));
    histNode().replaceChildren(arrows);
    // what is still unread in each place, in a small gold ring beside its name (the side bar no longer lists these places)
    var gen = space("general");
    // בית המדרש: what is unread everywhere else (groups, private forums, chats); הפורום: the open forum; סיומים: new events
    // the numbers rule (Moshe 22.11.2026, as he set it again): unread messages, the same count as "לא נקראו" in the side bar (unreadAll); "בית המדרש"
    // is no longer the larger of two different counts (it was max(the rest, the tags and replies to the member), which matched nothing)
    // the names (Moshe 27.11.2026): "__home" is "הדף האישי", "general" is "בית המדרש"; and a quiet line on the pointer for each tab
    var NAV_HINT = { __home: "מה שחדש אצלך מכל המקומות", general: "כל הדיונים הפתוחים לכל החברים", __events: "סיומים ושמחות" };
    var genN = gen && canSee(gen) ? spaceNew(gen) : 0;
    var allN = unreadAll();
    var counts = { __home: allN - genN, general: genN, __events: newEventsCount() };
    // on a phone the same tabs are the bar at the bottom, each with its sign, and two more there only: the chat and "עוד" (the side column);
    // the floating chat button and the side column's own page give way to them (Moshe 13.12.2026, the phone plan; nothing changes on a computer)
    var NAV_IC = { general: "msgs", __articles: "msgs", __home: "home", __events: "cal" };
    nav.replaceChildren.apply(nav, [].concat(items.map(function (x) {
      var n = counts[x[0]] || 0;
      return h("button", { type: "button", title: navOn() && NAV_HINT[x[0]] || null, "data-hint": navOn() && NAV_HINT[x[0]] || null, "aria-current": ui.space === x[0] && ui.mobileMain ? "true" : "false", onclick: function () { go(x[0]); } },
        icon(NAV_IC[x[0]] || "msgs", "nav-ic"),
        h("span", { class: "nav-w" }, x[1],
          n ? h("span", { class: "nav-ct", "data-ck": "top:" + x[0], title: n + (x[0] === "__events" ? " חדשים" : " שלא נקראו"), text: n > 99 ? "99+" : String(n) }) : null));
    })).concat([
      h("button", { type: "button", class: "nav-m" + (ui.dockOpen ? " on" : ""), "aria-pressed": ui.dockOpen ? "true" : "false", onclick: function () { if (ui.dockOpen) closeDock(); else { ui.dockSpace = null; ui.dockOpen = true; renderDock(); renderSide(); } renderTop(); } }, icon("chat", "nav-ic"), h("span", { class: "nav-w", text: "צ'אט" })),
      h("button", { type: "button", class: "nav-m", "aria-current": !ui.mobileMain ? "true" : "false", onclick: function () { ui.mobileMain = !ui.mobileMain; render(); } }, icon("more", "nav-ic"), h("span", { class: "nav-w", text: "עוד" })),
      NAV_TAB || (NAV_TAB = h("span", { class: "nav-tab", "aria-hidden": "true" }))]));
    placeNavTab();
    renderBell();
    var slot = document.getElementById("adminslot");
    slot.replaceChildren();
    // the number of things waiting for the management shows only in the side bar, not here
    if (isAdmin() && FEATURES.admin) slot.appendChild(h("button", { class: "admin-btn", type: "button", title: "ניהול", "aria-label": "ניהול", onclick: function () { ui.adminPath = []; go("__admin"); } }, icon("gear")));   // always the admin page itself, not the last part opened (Moshe 20.12: it opened ועדת רוח)
    // a committee member who is not management: the same place opens only the committee, never the admin page (Moshe 20.12)
    else if (GUARD && GUARD.me === true && FEATURES.admin) slot.appendChild(h("button", { class: "admin-btn", type: "button", title: gName("committee"), "aria-label": gName("committee"), onclick: function () { guardOpen("open"); } }, icon("eye")));
    // the name at the top: the kollel, in memory of, and its benefactor (FEATURES.kollelBrand); otherwise "לדעת"
    document.querySelector(".top .brand").textContent = brandName();
    document.querySelector(".top .motto").textContent = FEATURES.kollelBrand ? T("site.memorial") : T("site.motto");
    document.querySelector(".top .motto2").textContent = FEATURES.kollelBrand ? T("site.donor") : "";
    var mb = document.getElementById("mebtn");
    mb.replaceChildren(avatar(state.me), first(state.me));
    mb.setAttribute("aria-label", "החשבון שלי"); mb.title = "החשבון שלי";
  }
  // ---------- the notification bell: tags, likes, replies, invitations and followed threads, each a link ----------
  // Opening the bell no longer marks everything read (Moshe 12.11.2026): each notice is read when it is opened, and "סימון הכול כנקרא" reads all.
  // Everything before notesSeen is read; after it, the notices opened one by one are kept in the member's own prefs (notesRead), pruned to what is still there.
  function notesSeen() { return (state.notesSeen || {})[state.me] || Date.now() - 7 * DAY; }
  function notesRead() { var p = prefsOf(state.me); return p.notesRead = p.notesRead || []; }
  // a notice is also read once the member read its discussion or chat past it (a member, 13.11.2026: the bell kept showing new things on a site
  // already read): the read mark of the place it points to is later than the notice. A meeting has no such mark, and stays until opened
  function noteUnread(n) {
    if (n.ts <= notesSeen() || notesRead().indexOf(n.id) !== -1) return false;
    var tg = n.target || {}, key = tg.t ? "t:" + tg.t : tg.s && !tg.ev ? "s:" + tg.s : null;
    return !(key && readTs(key) >= n.ts);
  }
  function markNotesRead(ids) {
    var r = notesRead(), add = ids.filter(function (id) { return r.indexOf(id) === -1; });
    if (!add.length) return;
    var seen = notesSeen(), here = {}; (state.notes || []).forEach(function (n) { if (n.ts > seen) here[n.id] = 1; });
    prefsOf(state.me).notesRead = r.concat(add).filter(function (id) { return here[id]; });
    save(); renderBell();
  }
  function markAllNotesRead() { (state.notesSeen = state.notesSeen || {})[state.me] = Date.now(); prefsOf(state.me).notesRead = []; save(); renderBell(); }
  // the marks on one message come as one line: "דוד ועוד 3 סימנו את ההודעה שלך"; any other notice is a line of its own
  function noteGroups(list) {
    var out = [], byPost = {};
    list.forEach(function (n) {
      // one notice for each discussion or talk, not one for each reply (Yossi, Moshe approved 14.12.2026): replies, tags and followed
      // discussions in one place join the newest one, and the circle beside it says how many new ones are inside; marks still join by message
      var k = n.kind === "like" && n.target && n.target.p ? n.target.p
        : /^(reply|tag|follow)$/.test(n.kind) && n.target ? (n.target.t ? "t:" + n.target.t : n.target.s && space(n.target.s) && space(n.target.s).kind === "chat" ? "s:" + n.target.s : null) : null;
      if (k && byPost[k]) { byPost[k].all.push(n); return; }
      var g = { n: n, all: [n] }; out.push(g); if (k) byPost[k] = g;
    });
    out.forEach(function (g) {
      g.ids = g.all.map(function (x) { return x.id; }); g.fresh = g.all.filter(noteUnread).length; g.unread = g.fresh > 0;
      // a chat is counted by its messages, not by its notices (Yossi, 15.12.2026): the circle holds all the new messages of that chat
      var ck = g.all[0].target && !g.all[0].target.t && g.all[0].target.s && space(g.all[0].target.s) && space(g.all[0].target.s).kind === "chat" ? g.all[0].target.s : null;
      if (ck && g.unread) {
        var since = Math.max(readTs("s:" + ck), notesSeen()), msgs = (space(ck).messages || []).filter(function (p) { return p.ts > since && p.author !== state.me && !p.deleted && !p.pending && !blockLevel(p.author); }).length;
        if (msgs > g.fresh) g.fresh = msgs;
      } g.text = plainShow(g.n.text);
      if (g.all.length > 1 && g.n.kind === "like") {
        // members, not marks (Yossi 27.11.2026: "משה לודמיר ועוד אחד" when only Moshe was there, with two marks): each member counts once;
        // one member with several marks reads "משה סימן לייק ו💡 על ההודעה שלך"
        var whoOf = function (x) { return x.from ? user(x.from).name : String(x.text).split(" סימן ")[0]; };
        var markOf = function (x) { var t = String(x.text), a = t.indexOf(" סימן "), b = t.indexOf(" על ההודעה שלך"); return a !== -1 && b > a ? t.slice(a + " סימן ".length, b) : ""; };
        var people = [], names = [], marks = [];
        g.all.forEach(function (x) { var p = x.from || whoOf(x), k = markOf(x); if (people.indexOf(p) === -1) { people.push(p); names.push(whoOf(x)); } if (k && marks.indexOf(k) === -1) marks.push(k); });
        var who = whoOf(g.n), at = g.n.text.indexOf(" על ההודעה שלך"), rest = at !== -1 ? g.n.text.slice(at + " על ההודעה שלך".length) : "";
        if (people.length === 1) g.text = who + " סימן " + (marks.length > 1 ? marks.slice(0, -1).join(", ") + " ו" + marks[marks.length - 1] : marks[0] || "את ההודעה שלך") + (marks.length ? " על ההודעה שלך" : "") + rest;
        // who they are, by name, not "ועוד אחד" (a member, 20.12.2026); past three, two names and the number of the others
        else g.text = (names.length === 2 ? names[0] + " ו" + names[1] : names.length === 3 ? names[0] + ", " + names[1] + " ו" + names[2]
          : names[0] + ", " + names[1] + " ועוד " + (names.length - 2)) + " סימנו את ההודעה שלך" + rest;
      }
    });
    return out;
  }
  function bellCount() { return noteGroups(myNotes(notesSeen())).filter(function (g) { return g.unread; }).length; }
  function noteRow(g, after) {
    return h("li", null, h("button", { class: "bell-item" + (g.unread ? " fresh" : ""), type: "button", onclick: function (e) {
      // the notice that was opened fades softly out of the list first, then its place opens
      var li = e.currentTarget.closest("li");
      function open() { if (after) { after(); renderBell(); } markNotesRead(g.ids); openNote(g.n); }
      if (STILL || !li || !after) { open(); return; }
      e.stopPropagation(); li.classList.add("read-out"); setTimeout(open, 180);
    } },
      h("span", { class: "bell-ic" }, icon(NOTE_ICON[g.n.kind] || "msgs")),
      h("span", { class: "bell-t" }, h("span", { text: g.text }), h("small", { text: ago(g.n.ts) })),
      // the circle: how many new ones this place holds (one discussion or talk is one line, 14.12.2026)
      g.unread ? h("span", { class: "bell-n", "aria-label": g.fresh === 1 ? "חדשה אחת" : g.fresh + " חדשות", text: g.fresh > 99 ? "99+" : String(g.fresh) }) : null));
  }
  function renderBell() {
    var slot = document.getElementById("bellslot");
    var n = bellCount();
    var btn = h("button", { class: "icon-btn bell-btn", type: "button", "aria-label": n ? "התראות, " + n + " חדשות" : "התראות", title: "התראות", "aria-expanded": ui.bellOpen ? "true" : "false",
      onclick: function (e) {
        e.stopPropagation();
        ui.bellOpen = !ui.bellOpen; if (ui.bellOpen && ui.meOpen) { ui.meOpen = false; renderMe(); }
        renderBell();
      } }, icon("bell"), n ? h("span", { class: "bell-badge", "data-ck": "bell", text: n > 99 ? "99+" : String(n) }) : null);
    var panel = null;
    if (ui.bellOpen) {
      var groups = noteGroups(myNotes(0)).slice(0, 20);
      var shut = function () { ui.bellOpen = false; renderBell(); };
      panel = h("div", { class: "bell-panel", role: "dialog", "aria-label": "התראות", onclick: function (e) { e.stopPropagation(); } },
        h("div", { class: "bell-head" }, h("b", { text: "התראות" }),
          n ? h("button", { class: "act", type: "button", onclick: markAllNotesRead }, "סימון הכול כנקרא") : null),
        groups.length ? h("ul", { class: "bell-list" }, groups.map(function (g) { return noteRow(g, function () { ui.bellOpen = false; }); }))
          : h("div", { class: "bell-empty" }, h("p", { text: "כשמישהו יגיב לך, יתייג אותך או יזמין אותך, זה יופיע כאן." })),
        h("div", { class: "bell-foot" },
          h("button", { class: "act", type: "button", onclick: function () { shut(); go("__notes"); } }, "כל העדכונים")));
    }
    // the panel grows from the bell when it opens and leaves a little faster; a redraw while it stays open does not move it
    var was = slot.querySelector(".bell-panel");
    slot.replaceChildren(btn, panel || "");
    if (panel && !was) { var br = btn.getBoundingClientRect(); springIn(panel, br.left + br.width / 2, br.bottom); }
    if (!panel && was && !STILL) { slot.appendChild(was); springOut(was); }
    rollCounts(); tabTitle();
  }
  // "כל העדכונים": every notice, the newest first, with a quiet filter by kind
  var NOTE_KIND_NAMES = { tag: "תיוגים", reply: "תגובות", like: "סימונים", follow: "דיונים במעקב", invite: "הזמנות", event: "מפגשים", favorite: "מועדפים", newthread: "דיונים חדשים", admin: "מההנהלה" };
  function renderNotes() {
    var all = myNotes(0), kinds = [];
    all.forEach(function (n) { if (kinds.indexOf(n.kind) === -1) kinds.push(n.kind); });
    var f = ui.notesKind && kinds.indexOf(ui.notesKind) !== -1 ? ui.notesKind : "";
    var groups = noteGroups(f ? all.filter(function (n) { return n.kind === f; }) : all), unread = groups.filter(function (g) { return g.unread; }).length;
    function chip(k, label) { return h("button", { class: "notes-chip", type: "button", "aria-pressed": f === k ? "true" : "false", onclick: function () { ui.notesKind = k; renderMain(); } }, label); }
    return h("div", { class: "main" },
      h("div", { class: "head" }, h("h2", { text: "כל העדכונים" }), unread ? h("span", { class: "chip pub", text: unread + " שלא נקראו" }) : null,
        h("span", { class: "spacer" }),
        unread ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { markAllNotesRead(); renderMain(); } }, "סימון הכול כנקרא") : null),
      kinds.length > 1 ? h("div", { class: "notes-chips", role: "group", "aria-label": "סינון לפי סוג" }, [chip("", "הכול")].concat(kinds.map(function (k) { return chip(k, NOTE_KIND_NAMES[k] || k); }))) : null,
      h("div", { class: "panel" }, groups.length ? h("ul", { class: "bell-list notes-list" }, groups.map(function (g) { return noteRow(g); }))
        : h("div", { class: "empty", text: f ? "אין עדכונים מהסוג הזה." : "אין עדכונים עדיין. כשמישהו יגיב לך, יתייג אותך או יזמין אותך, זה יופיע כאן." })));
  }
  var NOTE_ICON = { tag: "msgs", like: "like", reply: "reply", invite: "people", event: "cal", follow: "bookmark", admin: "gear", newthread: "book", favorite: "star", tagprop: "book" };
  document.addEventListener("click", function () { if (ui.bellOpen) { ui.bellOpen = false; renderBell(); } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && ui.bellOpen && !ui.modal) { ui.bellOpen = false; renderBell(); var b = document.querySelector(".bell-btn"); if (b) b.focus(); } });
  // the account menu on the name (Moshe 12.11.2026): the member's own places in one quiet panel, in the bell's manner;
  // Escape or a click outside closes it, and Escape gives the focus back to the name
  (function () { var b = document.getElementById("mebtn"), w = document.createElement("span"); w.id = "meslot"; b.parentNode.insertBefore(w, b); w.appendChild(b); })();
  document.getElementById("mebtn").addEventListener("click", function (e) { e.stopPropagation(); ui.meOpen = !ui.meOpen; if (ui.meOpen && ui.bellOpen) { ui.bellOpen = false; renderBell(); } renderMe(); });
  function renderMe() {
    var slot = document.getElementById("meslot"), b = document.getElementById("mebtn");
    if (!slot || !state.me) return;
    b.setAttribute("aria-expanded", ui.meOpen ? "true" : "false"); b.setAttribute("aria-haspopup", "menu");
    var was = slot.querySelector(".me-panel");
    if (!ui.meOpen) { if (was) { if (STILL) was.remove(); else springOut(was); } return; }
    if (was) was.remove();
    function close() { ui.meOpen = false; renderMe(); }
    function row(ic, label, act, count) {
      return h("button", { class: "me-item", type: "button", role: "menuitem", onclick: function () { close(); act(); } },
        h("span", { class: "bell-ic", "aria-hidden": "true" }, icon(ic)), h("span", { class: "me-l", text: label }), count ? h("span", { class: "me-ct", text: String(count) }) : null);
    }
    var nd = draftEntries().n;
    var panel = h("div", { class: "bell-panel me-panel", role: "menu", "aria-label": "החשבון שלי", onclick: function (e) { e.stopPropagation(); },
      onkeydown: function (e) {
        var items = [].slice.call(panel.querySelectorAll(".me-item")), i = items.indexOf(document.activeElement);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); var n = items.length; var down = e.key === "ArrowDown"; items[i < 0 ? (down ? 0 : n - 1) : (i + (down ? 1 : n - 1)) % n].focus(); }
      } },
      h("div", { class: "me-head" }, avatar(state.me), h("div", null, h("b", { text: me().name }), me().title ? h("small", { text: me().title }) : null)),
      h("div", { class: "me-list" },
        row("people", "הפרופיל שלי", function () { goProfile(state.me); }),
        row("book", "ציר הלימוד שלי", function () { go("__path"); }),
        row("bookmark", "שמורים", function () { go("__saved"); }),
        row("edit", "טיוטות", function () { go("__drafts"); }, nd),
        row("gear", "הגדרות אישיות", function () { if (PERSONAL_SETTINGS) go("__settings"); else goProfile(state.me); }),
        // ועדת רוח האתר, only for its members (Moshe 15.12.2026: "בחלונית של האיזור האישי למעלה משמאל ולא בהגדרות"), with what waits
        GUARD && GUARD.me === true ? row("eye", gName("committee"), function () { guardOpen("open"); }, GUARD.count) : null,
        // the size of the letters lives only in "הגדרות אישיות", at the head of the page (Moshe 25.11.2026: "שלא יופיע בחלונית בצד")
        h("span", { class: "me-sep", "aria-hidden": "true" }),
        row("lock", "יציאה מהחשבון", signOutNow)));
    slot.appendChild(panel);
    var br = b.getBoundingClientRect(); springIn(panel, br.left + br.width / 2, br.bottom);
    var f = panel.querySelector(".me-item"); if (f) f.focus({ preventScroll: true });
  }
  document.addEventListener("click", function () { if (ui.meOpen) { ui.meOpen = false; renderMe(); } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && ui.meOpen && !ui.modal) { ui.meOpen = false; renderMe(); var b = document.getElementById("mebtn"); if (b) b.focus(); } });
  // the name: home, and everything read again from the server, inside this page (Moshe 12.11.2026). A reload took him out of the installed
  // app's window or out of the site, so a plain click never loads the page: it goes home, reads it all again (refreshLive, the same full read
  // as a return to the page), and the page breathes once while it does. A draft typed a moment ago is kept first. The address stays as the
  // link's target only for opening it elsewhere (a middle click, Ctrl+click)
  (function () {
    var bb = document.querySelector(".brand-box"); if (!bb) return;
    bb.setAttribute("href", location.pathname);
    bb.addEventListener("click", function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
      e.preventDefault();
      try { if (saveT) { clearTimeout(saveT); saveT = null; save(); } else if (LIVE) saveLocal(); else save(); } catch (x) {}   // a save still waiting is sent now, so the reload below does not wipe it
      go("general"); toTop();   // the opening page, "בית המדרש" (Moshe 27.11.2026)
      // the side list scrolls on its own (#side, overflow auto), and toTop() moves only the page: the name takes the list to its top too (Moshe, 065a6b87).
      // Only here: a page opened from the list must not throw the list back up under the member's hand
      var sideEl = document.getElementById("side"); if (sideEl) sideEl.scrollTo({ top: 0, behavior: "instant" });
      var mainEl = document.getElementById("main");
      if (mainEl && mainEl.animate && !STILL) mainEl.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 650, easing: "ease-out" });
      if (LIVE && state.me) refreshLive(true);
    });
  })();
  // a member inside a forum they see (a private forum, a group) writes there, never by mistake in the open forum; anywhere else, the open forum
  function pubHere() { var sp = space(ui.space); return sp && sp.kind === "forum" && canSee(sp) ? sp : space("general"); }
  document.getElementById("pub").addEventListener("click", function () { var sp = pubHere(); openPublish(sp ? sp.id : "general", navOn() ? "thread" : "article"); });

  function renderArticles() {
    var list = visibleThreads().filter(function (t) { return t.kind === "article"; }).sort(function (a, b) { return lastTs(b) - lastTs(a); });
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
        h("h2", { text: W("מאמרים ודיונים", "מאמרים וחידושים") }), h("span", { class: "chip pub", text: list.length + " מאמרים" }),
        h("span", { class: "spacer" }),
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openPublish("general", "article"); } }, "＋ פרסום תוכן חדש")),
      h("p", { class: "legend", text: T("articles.legend") }),
      h("div", { class: "panel" }, list.length ? h("ul", { class: "threads" }, list.map(function (t) { return threadRow(t); }))
        : h("div", { class: "empty", text: "עוד לא פורסמו מאמרים." })));
  }

  // ----- direct links to a message: the artifact link plus #m-<id> -----
  var PAGE_URL = LIVE ? location.origin + location.pathname : "https://claude.ai/artifact/CPu6L9pXtJpLcADD7fjC5J";
  function copyLink(p) {
    var url = PAGE_URL + "#m-" + p.id;
    var ok = function () { toast("הקישור להודעה הועתק"); };
    var fail = function () { openModal({ kind: "link", url: url }); };
    try { navigator.clipboard.writeText(url).then(ok, fail); } catch (e) { fail(); }
  }
  function openFromHash() {
    // the management is hidden from view for now; it still opens from the address: ...#admin
    if (location.hash === "#admin") { if (state.me && isAdmin()) go("__admin"); return; }
    // ״החוברות החודשיות״ from the address (the link in the mail to the members): …#booklets, for members only (39-booklets.js)
    if (location.hash === "#booklets") { if (state.me) go("__booklets"); return; }
    // an invitation from the management: #inv-<invitation id> opens the joining form, without recommenders
    var iv = /^#inv-([A-Za-z0-9._~-]+)$/.exec(location.hash || "");
    if (iv) {
      if (state.me) { toast("קישור ההזמנה מיועד למי שעוד אינו חבר בבית המדרש."); return; }
      if (LIVE) {
        // the server says whether the invitation is still open, and for which address
        // a failed check (a filter on the way, no connection) still opens the short form, with the address left for the invitee to write:
        // the server matches the invitation by that address when the form is sent (on_application)
        var openInvite = function (email) { ui.liveInvite = { id: iv[1], email: email || "" }; ui.gateView = "join"; render(); };
        window.LADAAT_DB.client.rpc("invitation_email", { invitation: iv[1] }).then(function (r) {
          if (r.error) { joinLog("invitation_email · " + (r.error.code || "") + " " + r.error.message); openInvite(""); return; }
          // an invitation already used (often an old link, merged into one that was used): most likely the member already joined, so the
          // sign-in form waits, said kindly, and the link leaves the address so a reload does not ask again (Moshe 12.11.2026)
          if (!r.data) {
            joinLog("invitation link not open");
            try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
            ui.inviteUsed = true; ui.gateView = null; render(); toTop();
            var le = document.getElementById("l-email"); if (le) le.focus();
            return;
          }
          openInvite(r.data);
        }, function (e) { joinLog("invitation_email · " + (e && e.message || e)); openInvite(""); });
        return;
      }
      ui.inviteId = iv[1]; ui.gateView = "join"; render(); return;
    }
    // a recommendation link from the email: #rec-<application id>
    var r = /^#rec-([A-Za-z0-9._~-]+)$/.exec(location.hash || "");
    if (r) {
      if (!state.me) return;
      var app = (state.applications || []).find(function (a) { return a.id === r[1]; });
      if (!app) { toast("בקשת ההמלצה כבר אינה פעילה"); return; }
      var mine = app.recommenders.find(function (x) { return x.id === state.me; });
      if (!mine) { toast("בקשת ההמלצה הזו מיועדת לחבר אחר"); return; }
      if (mine.status !== "pending" || app.status !== "pending") { toast("כבר השבת על בקשת ההמלצה הזו. תודה"); return; }
      openModal({ kind: "recommend", appId: app.id, step: 2 });
      return;
    }
    // a row in an update email: #n-<notification id> opens the thread, post or סיום it is about
    var nt = /^#n-([A-Za-z0-9._~-]+)$/.exec(location.hash || "");
    if (nt) {
      if (!state.me) return;
      var note = (state.notes || []).find(function (n) { return n.id === nt[1] && n.to === state.me; });
      if (!note || !noteVisible(note)) { toast("העדכון בקישור כבר לא זמין לך"); return; }
      openNote(note);
      return;
    }
    // a thread in the weekly summary: #t-<thread id>
    var tt = /^#t-([A-Za-z0-9._~-]+)$/.exec(location.hash || "");
    if (tt) {
      if (!state.me) return;
      var tx = allItems().find(function (y) { return y.t && y.t.id === tt[1]; });
      // recent mode: an older discussion is read first, then the link is tried once more
      if (!tx && LIVE && !openFromHash.retry && window.LADAAT_DB.loadThread && window.LADAAT_DB.loadThread(tt[1])) {
        window.LADAAT_DB.threadLoaded(tt[1]).then(function () { retryHash(function () { return allItems().some(function (y) { return y.t && y.t.id === tt[1]; }); }); });
        return;
      }
      if (!tx) { toast("הדיון בקישור לא זמין לך"); return; }
      go(tx.s.id, tx.t.id);
      return;
    }
    var m = /^#m-([A-Za-z0-9._~-]+)$/.exec(location.hash || "");
    if (!m || !state.me) return;
    var x = allItems().find(function (y) { return y.p.id === m[1]; });
    if (!x && LIVE && !openFromHash.retry && window.LADAAT_DB.loadPost) {
      window.LADAAT_DB.loadPost(m[1]).then(function (ok) {
        if (ok) retryHash(function () { return allItems().some(function (y) { return y.p.id === m[1]; }); });
        else toast("ההודעה בקישור לא זמינה לך");
      }, function () { toast("ההודעה בקישור לא זמינה לך"); });
      return;
    }
    if (!x) { toast("ההודעה בקישור לא זמינה לך"); return; }
    go(x.s.id, x.t ? x.t.id : null, x.p.id);
  }

  // what was read on demand reaches the state on the next drawing; the link is tried again once it is there (or after three seconds)
  function retryHash(ready) {
    var n = 0;
    (function again() {
      if (!ready() && n++ < 15) { setTimeout(again, 200); return; }
      openFromHash.retry = true;
      try { openFromHash(); } finally { openFromHash.retry = false; }
    })();
  }
  function linkModal(m) {
    var inp = h("input", { id: "link-url", type: "text", dir: "ltr", readonly: true, style: "width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:var(--bg)" });
    inp.value = m.url;
    setTimeout(function () { inp.focus(); inp.select(); }, 0);
    return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "קישור להודעה" },
      h("h3", { text: "קישור להודעה" }),
      h("p", { text: "הקישור מסומן ומוכן להעתקה. מי שיפתח אותו יגיע ישר להודעה, אם הוא חבר במרחב שבו היא נכתבה." }),
      inp,
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
  }

  function renderPersona() {
    var sel = document.getElementById("persona");
    sel.replaceChildren.apply(sel, state.users.map(function (u) {
      return h("option", { value: u.id, selected: u.id === state.me, text: u.name + (u.admin ? " (הנהלת בית המדרש)" : "") });
    }));
  }

  // history of views for the back and forward arrows
  var hist = { back: [], fwd: [] };
  // the message at the top of the screen and where it stands: the way back returns to it, also when messages above it changed their height
  // meanwhile (the unread marks leave once read, so a bare number of pixels landed elsewhere, 29.12.2026)
  function snapAt(sc) { if (!sc || sc.scrollTop < 1) return null; var top = sc.getBoundingClientRect().top, a = [].find.call(sc.querySelectorAll("[id^='post-']"), function (p) { return p.getBoundingClientRect().bottom > top + 1; }); return a ? { id: a.id, off: a.getBoundingClientRect().top - top } : null; }
  function snap() { var sc = document.getElementById("scroller"); return { space: ui.space, thread: ui.thread, profile: ui.profile, tag: ui.tag, bei: ui.bei, q: ui.q, pubSpace: ui.pubSpace, newKind: ui.newKind, y: sc ? sc.scrollTop : 0, at: ui.thread ? snapAt(sc) : null }; }
  function sameView(a, b) { return a && b && a.space === b.space && a.thread === b.thread && (a.space !== "__profile" || a.profile === b.profile) && (a.space !== "__topics" || a.tag === b.tag) && (a.space !== "__beirurim" || (a.bei || null) === (b.bei || null)); }
  function restore(v) { ui.profile = v.profile; ui.q = v.q; ui.pubSpace = v.pubSpace; ui.newKind = v.newKind; go.y = v.y; go.back = v.at; if (v.space === "__topics") ui.tag = v.tag; go.bei = v.bei || null; go(v.space, v.thread, null, true); }
  function goBack() { if (!hist.back.length) return; hist.fwd.push(snap()); go.dir = "back"; restore(hist.back.pop()); }
  function goFwd() { if (!hist.fwd.length) return; hist.back.push(snap()); go.dir = "fwd"; restore(hist.fwd.pop()); }
  // the arrows say where they lead (Moshe 12.11.2026): "חזרה ל: הפורום", "קדימה ל: <the discussion>"; a place the member can no longer see is not named
  var HIST_PAGES = { __home: "הדף האישי", __unread: "לא נקראו", __saved: "שמורים", __drafts: "טיוטות", __members: "חברי בית המדרש", __glance: "בית המדרש במבט", __booklets: "החוברות החודשיות",
    __chavruta: "חברותא", __guide: "מדריך לאתר", __forums: "פורומים פרטיים", __chats: "שיחות פרטיות", __notes: "כל העדכונים", __settings: "הגדרות אישיות", __editprofile: "עריכת הפרופיל", __aikey: "מפתח AI אישי", __beirurim: "סיכומי סוגיות",
    __search: "חיפוש", __path: "ציר הלימוד שלי", __publish: "כתיבה חדשה", __credits: "קרדיטים ל-AI", __admin: "ניהול", __ai: "עוזר AI" };
  function histName(v) {
    if (!v) return "";
    var t = v.thread && thread(v.thread), sp = space(v.space);
    if (t && sp && canSee(sp) && !threadHidden(t)) return t.title;
    if (sp && canSee(sp)) return spaceTitle(sp);
    if (v.space === "__profile" && v.profile && state.users.some(function (u) { return u.id === v.profile; })) return v.profile === state.me ? "הפרופיל שלי" : user(v.profile).name;
    if (v.space === "__topics" && v.tag) return v.tag;
    if (v.space === "__events") return S("סיומים");
    if (v.space === "__articles") return W("מאמרים ודיונים", "מאמרים וחידושים");
    return HIST_PAGES[v.space] || "";
  }
  function histLabel(word, list) {
    var name = list.length ? histName(list[list.length - 1]) : "";
    if (name.length > 48) name = name.slice(0, 47) + "…";
    return name ? word + " ל: " + name : word;
  }
  // a discussion or chat is marked read when it opens; what arrived while it stayed open on the screen was seen too, so leaving it
  // moves the read mark forward, and those messages do not come back as "חדשה" in the lists
  function leaveRead() {
    var os = space(ui.space), ot = os && os.kind === "forum" && ui.thread ? thread(ui.thread) : null;
    if (!os || document.hidden || !(os.kind === "chat" || ot)) return;
    var k = keyOf(os, ot); if (!Object.prototype.hasOwnProperty.call(ui.seen, k) || os === ui.dmDraft || ui.unreadHold === k) return;
    var last = 0; (ot ? ot.posts : os.messages || []).forEach(function (p) { if (p.author !== state.me && !p.deleted && p.ts > last) last = p.ts; });
    if (ot) mnFresh(ot.posts, readTs(k)).forEach(function (x) { if (x.r.ts > last) last = x.r.ts; });
    if (last > readTs(k)) markRead(k);
  }
  // a place that is open in front of the member, in a window that has the focus, and read near its end (the chat page, the floating chat,
  // an open discussion): what arrives there is read as it arrives, so its own badge never counts it (Moshe 18.11.2026: "5 הודעות שלא קראתי"
  // in the chat he was reading). The read mark goes to the server too (markRead), so unread_counts agrees. A hidden window, a member scrolled
  // far up, or a place marked "לא נקרא" (unreadHold) still counts
  function readOnScreen() {
    if (!state || !state.me || document.hidden || (document.hasFocus && !document.hasFocus())) return false;
    var did = false;
    function near(el) { return !!el && el.scrollHeight - el.scrollTop - el.clientHeight < 160; }
    function mark(s, t) {
      var k = keyOf(s, t), last = 0; if (ui.unreadHold === k) return;
      (t ? t.posts : s.messages || []).forEach(function (p) { if (p.author !== state.me && !p.deleted && p.ts > last) last = p.ts; });
      if (t) mnFresh(t.posts, readTs(k)).forEach(function (x) { if (x.r.ts > last) last = x.r.ts; });
      if (last > readTs(k)) { markRead(k); did = true; }
    }
    var s = space(ui.space), t = s && s.kind !== "chat" && ui.thread ? thread(ui.thread) : null;
    if (s && canSee(s) && (s.kind === "chat" || t)) {
      var list = s.kind === "chat" && document.getElementById("bubbles"), sc = document.getElementById("scroller");
      if (near(list && list.scrollHeight > list.clientHeight + 4 ? list : sc)) mark(s, t);
    }
    var ds = ui.dockOpen && space(ui.dockSpace || "lobby");
    if (ds && canSee(ds) && near(document.getElementById("bubbles-dock"))) mark(ds, null);
    return did;
  }
  // coming back to the window: what came in while it was away is read now, if it is there in front of the member
  function readOnReturn() { if (readOnScreen()) { renderSide(); renderTop(); } }   // the top bar's counts and the bell follow the read too
  // the place in an open discussion goes to the server when the window goes to the background or closes (stopSave), for the other devices
  function stopToServer() { var s = ui.thread && space(ui.space); if (s && s.kind !== "chat" && !go.drawing) stopSave(ui.thread, true); }
  document.addEventListener("visibilitychange", function () { if (document.hidden) stopToServer(); });
  window.addEventListener("pagehide", stopToServer);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) setTimeout(readOnReturn, 400); });
  window.addEventListener("focus", function () { setTimeout(readOnReturn, 400); });
  function go(sid, tid, pid, fromHist) {
    if (!fromHist) { var cur = snap(); /* goProfile/openTopic set ui.profile/ui.tag before go: the page left keeps its own (go.at) */ if (go.at && go.at.space === cur.space) { cur.profile = go.at.profile; cur.tag = go.at.tag; } var next = { space: sid, thread: tid || null, profile: ui.profile, tag: ui.tag, bei: go.bei || null }; if (!sameView(cur, next)) { hist.back.push(cur); if (hist.back.length > 50) hist.back.shift(); hist.fwd = []; } }
    if (document.body.classList.contains("reading")) applyReading(false);   // at once: the page change has its own transition
    if (flash.stop) flash.stop();   // a page change ends a landing that is still holding its place (going back must not be pulled forward again)
    // a place in the address (#m- a message, #t- a discussion, #n- an update: a mail, a pasted link, נדודים) has done its work once the page
    // moves: it leaves the address quietly (no new history step, no hashchange), so a reload does not bring the old place back
    if (/^#(m|t|n)-/.test(location.hash || "")) { try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {} }
    var leftThread = ui.thread;   // a discussion being left for its list shrinks back into its own row there
    if (leftThread && leftThread !== tid) { clearTimeout(recentY.t); var lsc = document.getElementById("scroller"), ls = space(ui.space); if (lsc && ls && ls.kind !== "chat") { recentY(leftThread, Math.round(lsc.scrollTop)); stopSave(leftThread, true); } }
    foldMem = {};   // the sidebar's groups close again on every page (their open state is never kept)
    leaveRead(); ui.unreadHold = null; if (swAgain) swAgain();
    if ((tid || null) !== ui.thread) { ui.thWin = null; ui.thShow = null; }   // a long discussion opens again at its default window (threadWindow)
    // "ספריית הבירורים": the summary that is open (50-beirurim, beiOpen; snap() above keeps the one being left)
    if (sid === "__beirurim") ui.bei = go.bei || null; go.bei = null;
    ui.space = sid; ui.thread = tid || null; ui.mobileMain = true; ui.picker = null; ui.seen = {}; ui.more = null; ui.resumeAt = null; ui.resumeOff = null; ui.kbPost = null;
    if (sid !== "__topics") ui.tag = null; go.at = { space: sid, profile: ui.profile, tag: ui.tag };
    if (tid) ui.threadMode = (state && state.me && prefsOf(state.me).threadMode === "tree") ? "tree" : "flow";   // every thread opens the way the member last chose (continuous reading by default)
    var mainEl = document.getElementById("main");
    var dir = go.dir || (fromHist ? "back" : "fwd"); go.dir = null;
    // going back or forward returns to the place on the page where the member was (SCROLL_MEMORY); a new page opens at its top
    var backY = fromHist && SCROLL_MEMORY ? go.y : null, backAt = backY ? go.back : null; go.y = null; go.back = null;
    var resumeY = tid ? go.resume : null; go.resume = null;   // "קראתי לאחרונה": back to where the member stopped reading
    if (resumeY) backY = resumeY;
    // a discussion the member never opened (no place where he stopped, not among the last he read) opens at its head, at the opening message,
    // even when a "סימון הכול כנקרא" left only its last replies unread (the site review 24.11.2026, item 3)
    var neverOpened = !!tid && !stopGet(tid) && !recentList().some(function (x) { return x.t === tid; });
    if (tid && space(sid) && space(sid).kind !== "chat") recentTouch(tid, sid);
    function place() { toTop(); if (backY) { var sc = document.getElementById("scroller"); if (sc) sc.scrollTo({ top: backY, behavior: "instant" }); var el = sc && backAt && document.getElementById(backAt.id); if (el) sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - backAt.off, behavior: "instant" }); } }
    // Where the new page lands, decided once, as soon as it is drawn: a link's message, a chat's last message, or in a discussion the
    // message the member stopped at ("המשך מאיפה שעצרת") or the first not read. preLand puts the page there in the same moment it is
    // drawn, inside the animated page change, so the page arrives at its place: it is never seen at its top first and then jumping there
    // (Moshe 22.11.2026, asked again and again: "הדף קופץ כמה פעמים עד שהוא מגיע למקום"). flash then only holds it there
    function landing() {
      if (pid) return { id: pid, link: true };
      var s = space(sid);
      if (s && s.kind === "chat") { var target = document.querySelector(".new-divider") || document.querySelector("#bubbles > :last-child"); return target ? { el: target } : null; }
      // a forum thread opens at the first message the member has not read yet (not when going back, which returns to its place).
      // "המשך מאיפה שעצרת" (Moshe 15.11.2026): a discussion the member left in the middle opens at the message they were reading, with a
      // quiet "כאן עצרת" over it (and over the first unread message when the page lands there). A member who had reached the end goes on as
      // before: to the first message not read yet, if there is one
      var stop = tid && !fromHist && !resumeY && JUMP_UNREAD && myPref("jumpUnread") ? stopGet(tid) : null;
      var lead0 = document.querySelector("#main .article[data-post], #main .posts .post[data-post]");
      // to the very line in it (Moshe 15.12.2026): stop.o, how far into the message the reading line stood (landOff, 17-forum-posts). The
      // opening message too, when the member had read well into it (a long article); at its head it is simply the top of the page, as before
      var deep = stop && stop.o > 200;
      if (stop && !stop.end && !(lead0 && lead0.getAttribute("data-post") === stop.p && !deep) && ((thread(tid) || {}).older || (thread(tid) || { posts: [] }).posts.some(function (p) { return p.id === stop.p && !p.deleted; }))) {
        ui.resumeOff = stop.o ? { p: stop.p, o: stop.o } : null;
        return { id: stop.p, resume: true };
      }
      if (tid && !fromHist && !resumeY && JUMP_UNREAD && myPref("jumpUnread") && !neverOpened) {
        var first = document.querySelector("#main .post.unread, #main .article.unread"), sc = document.getElementById("scroller");
        // nothing new but a reply on a margin note: its message is the place
        var mnr = !first && document.querySelector("#main .mn-reply.fresh"); if (mnr) first = mnr.closest("[id^='post-']");
        if (first && sc && first.getBoundingClientRect().top > sc.getBoundingClientRect().top + sc.clientHeight * .6) return { id: first.id.replace(/^post-/, ""), resume: true };
      }
      return null;
    }
    function preLand() {
      var L = go.landing = landing(); if (!L) return;
      var el = L.el || document.getElementById("post-" + L.id); if (!el) return;   // a message not drawn yet: flash waits for it
      if (L.el) { el.scrollIntoView({ block: "center", behavior: "instant" }); return; }
      var fold = el.querySelector(".body.folded"); if (fold) { (ui.unfold = ui.unfold || {})[L.id] = true; fold.classList.remove("folded"); var fm = el.querySelector(".fold-more"); if (fm) fm.remove(); }
      var sc = scrollerOf(el); if (sc && sc !== document.scrollingElement) sc.scrollTo({ top: sc.scrollTop + landOff(el, sc), behavior: "instant" });
    }
    // no animated transition while the guided tour is open (it measures the new page right away) or when the window is not in focus
    if (FEATURES.luxe && !STILL && document.startViewTransition && mainEl.isConnected && document.visibilityState === "visible" && ui.tour == null && document.hasFocus()) {
      // luxury layer: Mac-style move between pages; a message just clicked grows into the page it opens
      var tap = lxTap && Date.now() - lxTap.t < 800 && lxTap.el.closest ? lxTap.el.closest(".thread-row, .post, .article, .member-card") : null;
      if (tap && (!tid || !mainEl.contains(tap))) tap = null;
      document.documentElement.setAttribute("data-lx-nav", tap ? "zoom" : dir);
      if (tap) { mainEl.style.viewTransitionName = "none"; tap.style.viewTransitionName = "lx-main"; }
      var drawn = false, shrinkRow = null; go.drawing = true;
      var vt = vtTrack(document.startViewTransition(function () {
        drawn = true; go.drawing = false; mainEl.style.viewTransitionName = ""; render(); place(); preLand();
        // back to the list from a discussion: the page closes into the row it was opened from, when that row is on the screen
        if (!tap && leftThread && !tid) {
          var row = mainEl.querySelector('.thread-row[data-t="' + leftThread + '"]'), rr = row && row.getBoundingClientRect();
          if (rr && rr.bottom > 0 && rr.top < window.innerHeight) {
            shrinkRow = row; mainEl.style.viewTransitionName = "none"; row.style.viewTransitionName = "lx-main";
            document.documentElement.setAttribute("data-lx-nav", "zoom");
          }
        }
      }));
      // the page always changes, even if the browser drops the animation (a hidden tab, a busy frame)
      setTimeout(function () { if (!drawn) vt.skipTransition(); }, 300);
      vt.ready.catch(function () {}); vt.updateCallbackDone.catch(function () {});
      vt.finished.catch(function () {}).then(function () {
        document.documentElement.removeAttribute("data-lx-nav"); if (tap) tap.style.viewTransitionName = "";
        if (shrinkRow) { shrinkRow.style.viewTransitionName = ""; mainEl.style.viewTransitionName = ""; }
      });
    } else {
      mainEl.classList.add("enter"); clearTimeout(go.t); go.t = setTimeout(function () { mainEl.classList.remove("enter"); }, 450);
      render(); place(); preLand();
    }
    setTimeout(function () {
      // a link to one message: once the new page is drawn (the animated change draws it a moment later), it lands on the message
      if (pid) {
        var land = function (n) { if (go.drawing && n < 12) { setTimeout(function () { land(n + 1); }, 30); return; } flash(pid, true); };
        var held = allItems().some(function (y) { return y.p.id === pid; });
        if (held || !LIVE || !window.LADAAT_DB.loadPost) { land(0); return; }
        // a message older than what the page holds: it is read (with its whole discussion, or the chat back to it), then the page lands on it
        window.LADAAT_DB.loadPost(pid).then(function (ok) {
          if (!ok) { toast("ההודעה כבר לא זמינה"); return; }
          if (ui.space === sid) setTimeout(function () { land(0); }, 120);
        }, function () { toast("ההודעה לא נטענה. אפשר לנסות שוב"); });
        return;
      }
      // the place decided when the page was drawn (preLand): the chat is there already; a discussion's message is held there by flash.
      // An animated change that has not drawn yet is waited for, as a link's landing does
      (function after(n) {
        if (go.drawing && n < 12) { setTimeout(function () { after(n + 1); }, 30); return; }
        var L = go.landing !== undefined ? go.landing : landing(); go.landing = undefined;
        if (topPill) topPill.hidden = true;
        if (L && L.el) L.el.scrollIntoView({ block: "center", behavior: "instant" });
        else if (L && L.resume) { flash(L.id, true); resumeMark(L.id); showTopPill(); }
      })(0);
    }, 30);
  }

