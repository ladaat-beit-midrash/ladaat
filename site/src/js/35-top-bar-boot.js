  // ---------- top bar ----------
  document.getElementById("persona").addEventListener("change", function (e) {
    state.me = e.target.value; save();
    ui.reply = {}; ui.picker = null; ui.sum.text = ""; ui.sum.key = ""; ui.seen = {}; ui.netSel = null; ui.modal = null;
    ui.space = "general"; ui.thread = null;
    render();
    toast("עכשיו אתה צופה כ" + me().name);
  });
  document.getElementById("searchbtn").appendChild(icon("search"));
  document.getElementById("searchbtn").addEventListener("click", function () { openModal({ kind: "search" }); });
  document.getElementById("logout").addEventListener("click", signOutNow);
  var resetArmed = false, resetBtn = document.getElementById("reset");
  resetBtn.addEventListener("click", function () {
    if (!resetArmed) {
      resetArmed = true; resetBtn.textContent = "ללחוץ שוב לאישור האיפוס";
      setTimeout(function () { resetArmed = false; resetBtn.textContent = "איפוס נתוני הדוגמה"; }, 3500);
      return;
    }
    state = seed(); save(); var open = ui.aiOpen; ui = freshUI(); ui.aiOpen = open;
    resetArmed = false; resetBtn.textContent = "איפוס נתוני הדוגמה";
    render(); toast("נתוני הדוגמה אופסו");
  });

  if (LIVE) {
    document.body.classList.add("live");
    // errors in members' browsers are kept for the smart advisor's weekly review (site/db.js logError, update-18)
    window.addEventListener("error", function (e) {
      // "Script error." with no file comes from an outside script (PayPal, a browser extension): nothing in it to act on
      if (e.message === "Script error." && !e.filename) return;
      if (window.LADAAT_DB.logError) window.LADAAT_DB.logError(e.message, (String(e.filename || "").split("/").pop() || "") + ":" + (e.lineno || "") + " · " + ui.space);
    });
    window.addEventListener("unhandledrejection", function (e) {
      var r = e.reason; if (window.LADAAT_DB.logError) window.LADAAT_DB.logError(r && r.message || String(r), "promise · " + ui.space);
    });
    // what the database has not taken yet stays visible until it has (the queue in db.js). A short wait for the connection is normal and shows nothing;
    // past that the member sees it is still on its way, and something the database refused stays until they retry it or give it up
    var SAVE_QUIET = 10000, saveQuietT = null, dropAsked = false;
    // in a chat, a bubble that did not go out is marked softly, and a click on it sends it again (Moshe 23.11.2026)
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".bubble.unsent");
      if (!b || e.target.closest("button, a")) return;
      e.preventDefault(); window.LADAAT_DB.retrySaves();
    });
    function markUnsent() {
      [].forEach.call(document.querySelectorAll(".bubble.mine[data-post]"), function (b) {
        var off = window.LADAAT_DB.sendState(b.getAttribute("data-post")) === "failed";
        if (b.classList.contains("unsent") !== off) { b.classList.toggle("unsent", off); if (off) b.title = "ההודעה לא נשלחה. לחיצה שולחת שוב"; else b.removeAttribute("title"); }
      });
    }
    function showSaveState(s) {
      paintSendMarks(); if (window.LADAAT_DB.sendState) markUnsent();
      paintOffline(s);
      var old = document.getElementById("save-state");
      clearTimeout(saveQuietT);
      // without a connection the quiet line in the corner already says what waits: no second notice about it
      var off = window.LADAAT_DB.offline && window.LADAAT_DB.offline();
      // only the member's own changes (db.js saveState: waitingMine, sinceMine): a read mark the page sends by itself is never "בדרך" to them
      var mineW = s.waitingMine != null ? s.waitingMine : s.waiting, mineSince = s.waitingMine != null ? s.sinceMine : s.since;
      var refused = s.refused.length, filtered = (s.filtered || []).length, slow = !off && mineW && Date.now() - mineSince >= SAVE_QUIET;
      if (mineW && !slow) saveQuietT = setTimeout(function () { showSaveState(window.LADAAT_DB.saveState()); }, SAVE_QUIET - (Date.now() - mineSince) + 50);
      if (!state.me || (!refused && !slow && !filtered)) { if (old) old.remove(); dropAsked = false; return; }
      var box = h("div", { id: "save-state", class: "save-state", role: "status" });
      if (filtered) {
        // the member's own content filter stopped it because of its words: said plainly, with the message, to edit or to give up
        var fx = s.filtered[0];
        add(box, [h("b", { text: "חסום על ידי המסנן" }),
          h("span", { text: (fx.text ? "המסנן שלך חסם את התוכן של ההודעה הזו, ולכן היא לא נשלחה. אפשר לערוך אותה ולשלוח שוב, או לבטל אותה." : "המסנן שלך חסם את השינוי הזה, ולכן הוא לא נשמר. אפשר לבטל אותו.") + (filtered > 1 ? " (" + filtered + " שינויים נחסמו)" : "") }),
          fx.text && fx.space ? h("button", { type: "button", text: "לערוך", onclick: function () { editFiltered(fx); } }) : null,
          h("button", { type: "button", text: "לבטל", onclick: function () { window.LADAAT_DB.dropSave(fx.k); } }),
          fx.text ? h("span", { class: "said", text: fx.text.slice(0, 80) }) : null]);
      } else if (refused) {
        var said = s.refused.filter(function (x) { return x.text; })[0];
        // a message or a report that did not go out, even after the quiet try more (db.js): said plainly at the top, in Moshe's words, with
        // one blue "לנסות שוב" that sends what is kept (23.11.2026); other changes as before, in the corner
        var msgs = s.refused.some(function (x) { return x.table === "posts" || x.table === "contacts"; });
        if (msgs) box.classList.add("is-unsent");
        add(box, [h("b", { text: msgs ? "ההודעה לא נשלחה." : "לא נשמר" }), h("span", { text: msgs ? "אפשר לנסות שוב, בבקשה." : refused === 1 ? "שינוי אחד לא התקבל בשרת." : refused + " שינויים לא התקבלו בשרת." }),
          h("button", { type: "button", class: msgs ? "again" : null, text: "לנסות שוב", onclick: function () { dropAsked = false; window.LADAAT_DB.retrySaves(); } }),
          h("button", { type: "button", text: dropAsked ? "להסיר לצמיתות?" : "להסיר", onclick: function () {
            if (!dropAsked) { dropAsked = true; showSaveState(window.LADAAT_DB.saveState()); return; }
            dropAsked = false; window.LADAAT_DB.dropRefused();
          } }),
          said ? h("span", { class: "said", text: said.text }) : null]);
      // said by what really holds it (db.js saveState.why): "כשהחיבור יחזור" told a member whose sign-in was being renewed something untrue
      // (Yossi 23.11.2026). The words are the mockup's, approved as a fix (24.11.2026)
      } else add(box, [h("b", { text: "עוד לא נשמר." }), h("span", { text: s.why === "signin"
          ? "הכניסה שלך לאתר מתחדשת, ומיד אחר כך זה יישלח לבד. אם זה לא קורה תוך דקה, כדאי לרענן את הדף."
          : "מה שעשית עכשיו עדיין בדרך לשרת, כי החיבור איטי כרגע. זה יישלח לבד, ואפשר להמשיך." }),
        h("button", { type: "button", text: "לנסות עכשיו", onclick: function () { window.LADAAT_DB.retrySaves(); } }),
        // a change that stays stuck can be given up, after a second click
        h("button", { type: "button", text: dropAsked ? "לבטל את מה שבדרך?" : "לבטל", onclick: function () {
          if (!dropAsked) { dropAsked = true; showSaveState(window.LADAAT_DB.saveState()); return; }
          dropAsked = false; window.LADAAT_DB.dropSave();
        } })]);
      if (old) old.replaceWith(box); else document.body.appendChild(box);
    }
    // a message the filter stopped goes back into the box it was written in, to be changed and sent again; the stopped copy is given up
    function editFiltered(fx) {
      var box = "reply-" + (fx.thread || fx.space);
      state.drafts = state.drafts || {}; var mine = state.drafts[state.me] = state.drafts[state.me] || {};
      mine[box] = fx.text;
      window.LADAAT_DB.dropSave(fx.k, true);   // its discussion stays: the message is written in it again
      go(fx.space, fx.thread || null);
      toast("ההודעה חזרה לתיבת הכתיבה. שנה את מה שהמסנן חסם ושלח שוב.");
    }
    // a chat or an open discussion is on the screen: when the live connection is blocked, the page reads every 5 seconds (site/db.js pollBeat)
    window.LADAAT_DB.inFront = function () { var sp = space(ui.space); return !!(state.me && (ui.dockOpen || (sp && sp.kind === "chat") || ui.thread)); };
    // The waiting request (livewait, site/db.js) is narrower than inFront (Moshe 17.12.2026: "בעיקר לצ'אטים, וגם בתגובות שוליים. בפורום לא צריך";
    // "רק שלא יבזבז קרדיטים"): only a chat on the screen, or a margin note being written, answered or edited; and only while the talk is live:
    // a message there (or a margin note or reply on that discussion) in the last 3 minutes, or, in a private chat, another member of it on the site now.
    window.LADAAT_DB.lwFront = function () {
      if (!state.me) return false;
      var now = Date.now(), LIVE_MS = 3 * 60000, chats = [], sp = space(ui.space), ds = ui.dockOpen ? space(ui.dockSpace || "lobby") : null;
      if (sp && sp.kind === "chat") chats.push(sp);
      if (ds && ds.kind === "chat" && canSee(ds) && chats.indexOf(ds) === -1) chats.push(ds);
      for (var i = 0; i < chats.length; i++) {
        var c = chats[i];
        if ((c.messages || []).some(function (m) { return !m.deleted && m.ts > now - LIVE_MS; })) return true;
        if (!c.public && (c.members || []).some(function (id) { return id !== state.me && isHere(id); })) return true;
      }
      if (ui.thread && (ui.mnDraft || ui.mnReply || ui.mnEdit || ui.mnEditR)) {
        var t = thread(ui.thread), ids = {};
        (t ? t.posts : []).forEach(function (p) { ids[p.id] = true; });
        return (state.margins || []).some(function (n) {
          return ids[n.post] && (n.ts > now - LIVE_MS || (n.replies || []).some(function (r) { return r.ts > now - LIVE_MS; }));
        });
      }
      return false;
    };
    window.LADAAT_DB.onSaveState = showSaveState;
    window.LADAAT_DB.openThread = function () { return state.me ? ui.thread : null; };   // a full read brings it whole (db.js)
    // the forum whose list of discussions is on the screen: a full read keeps its older ones (db.js keepList)
    window.LADAAT_DB.openList = function () { var l = state.me && !ui.thread && document.querySelector("#main [data-forum-list]"); return l ? l.getAttribute("data-forum-list") : null; };
    // ---------- without a connection (13.11.2026, site/db.js "offline copy") ----------
    // a quiet line in the corner while the page shows what was kept in this browser, with what waits to be sent; gone when the network is back
    function paintOffline(s) {
      var old = document.getElementById("offline-note"), off = state.me && window.LADAAT_DB.offline && window.LADAAT_DB.offline();
      if (!off) { if (old) old.remove(); return; }
      s = s || window.LADAAT_DB.saveState();
      var n = s.waiting || 0;
      var box = h("div", { id: "offline-note", class: "offline-note", role: "status" },
        h("b", { text: "אין חיבור" }), h("span", { text: "מוצג מה שנשמר במחשב" }),
        n ? h("span", { class: "wait", text: "· " + (n === 1 ? "שינוי אחד ממתין לשליחה" : n + " שינויים ממתינים לשליחה") }) : null);
      if (old) old.replaceWith(box); else document.body.appendChild(box);
    }
    // Without a connection, whatever needs the network is simply not there (Moshe 13.11.2026): no greyed buttons. The AI and all its
    // parts (FEATURES.ai: the assistant, ✦, credits and the Gemini choice), shared drafts, attachments and recording (attachBtn, voiceBtn),
    // mail and password panels (offlineNow in their own parts). All come back as they were when the network returns.
    var netKept = null;
    window.LADAAT_DB.onOffline = function (on) {
      if (on && !netKept) { netKept = { ai: FEATURES.ai, sd: SHARED_DRAFTS }; FEATURES.ai = false; SHARED_DRAFTS = false; ui.aiOpen = false; }
      else if (!on && netKept) { FEATURES.ai = netKept.ai; SHARED_DRAFTS = netKept.sd; netKept = null; }
      document.documentElement.classList.toggle("is-offline", !!on);
      if (state.me) render();
      paintOffline();
      paintSendMarks();
      if (!on && state.me) toast("החיבור חזר, והאתר עודכן.");
      if (!on && typeof attFlush === "function") attFlush();   // files chosen without a connection go up now (29)
    };
    // the member's words that could not go where they were written (the message was edited meanwhile elsewhere, or the discussion or
    // place is gone): back to the drafts, never lost. A discussion that still exists keeps them in its reply box; otherwise they become
    // a new post's draft in the same place, or in the general forum when the place itself is closed
    window.LADAAT_DB.onReturned = function (b) {
      if (!state.me || !b || !String(b.text || "").trim()) return;
      state.drafts = state.drafts || {}; var mine = state.drafts[state.me] = state.drafts[state.me] || {};
      var t = b.thread && thread(b.thread), sp = b.space && space(b.space), keyName;
      if (t && sp && canSee(sp)) keyName = "reply-" + b.thread;
      else if (sp && canSee(sp)) keyName = sp.kind === "chat" ? "reply-" + sp.id : "nt-body-" + sp.id;
      else keyName = "nt-body-general";
      mine[keyName] = mine[keyName] && String(mine[keyName]).trim() ? mine[keyName] + "\n\n" + b.text : b.text;
      if (ui.drafts !== mine && ui.drafts) ui.drafts[keyName] = mine[keyName];
      draftRestored(keyName);   // the box shows a note, and the first "שליחה" waits until the member has read what joined it (03a)
      saveLocal();
      toast(b.why === "edited" ? "ההודעה נערכה בינתיים במקום אחר, והגרסה החדשה נשארה. הנוסח שלך שמור ב״הטיוטות שלי״."
        : "הדיון או המקום כבר לא פתוחים. מה שכתבת לא אבד: הוא שמור ב״הטיוטות שלי״.");
    };
    window.LADAAT_DB.onError = function (errs) { if (window.console) console.warn(errs); };
    // the entry page first; if this browser is already signed in, the site opens a moment later
    if (window.LADAAT_DB.isRecovery && window.LADAAT_DB.isRecovery()) ui.recovery = true;
    // the code lock for this computer (43-code-lock.js): its screen first, and the site starts only once the code opened what is kept here
    var liveStart = function () {
      // a sign-in kept in this browser: the quiet loading page, until the site is drawn or the sign-in turns out to be gone
      try { ui.booting = !ui.recovery && Object.keys(localStorage).some(function (k) { return /^sb-.+-auth-token$/.test(k); }); } catch (e) {}
      var booted = function () { if (!ui.booting) return; ui.booting = false; if (!state.me) render(); };
      setTimeout(booted, 20000);
      render(); openFromHash();
      // a personal link from one of our mails signs its member in first (site/db.js linkSignIn); then the usual check of the stored sign-in
      Promise.resolve(window.LADAAT_DB.linkSignIn ? window.LADAAT_DB.linkSignIn() : false).catch(function () { return false; })
        .then(function () { return window.LADAAT_DB.session(); })
        .then(function (s) { if (s && !state.me && !ui.recovery) return startSession(s.user.id).then(placeBack); }, function () {})
        .then(booted, booted);
    };
    if (lockShut()) lockScreen(liveStart); else liveStart();
    // a page left open for days still learns the next Shabbat or Yom Tov
    setInterval(function () { if (state.me) loadQuiet(); }, 3 * 3600000);
  } else {
    // the sample bar is hidden until here, so the real site never flashes it while the page loads (07-gate-mail-notices.css)
    document.body.classList.add("proto");
    // the demonstration site: only a quiet notice in the sample bar (its other controls are hidden by sw-demo-site)
    if (DEMO_SITE) {
      document.body.classList.add("sw-demo-site");
      document.querySelector(".demo-note .demo-bar span").textContent = "אתר הדגמה · התוכן לדוגמה בלבד";
    }
    render();
    openFromHash(); placeBack();
  }
  // a reload (F5, Ctrl+R) comes back to the page the member was on and to the same place in it, like any site (Yossi 13.11.2026: "ברענון
  // זה לא חוזר למקום"). Only a reload of this same window: a new window, a link or a mail opens as before (home, or the link's place).
  // Kept for this window alone (sessionStorage); the name "לדעת" opens "בית המדרש" and reads everything again (Moshe 27.11.2026:
  // "רענון רגיל לא, רק רענון בלחיצה על הסמל ׳לדעת׳")
  var HERE_SKIP = { __publish: 1, __search: 1, __issue: 1 };
  window.addEventListener("pagehide", function () {
    try {
      var sc = document.getElementById("scroller");
      if (state.me && !(ui.space in HERE_SKIP)) sessionStorage.setItem("ladaat-here", JSON.stringify({ me: state.me, space: ui.space, thread: ui.thread, profile: ui.profile, tag: ui.tag, y: sc ? Math.round(sc.scrollTop) : 0, at: Date.now() }));
    } catch (e) {}
  });
  function placeBack() {
    var p = null;
    try {
      var nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      if (nav && nav.type === "reload") p = JSON.parse(sessionStorage.getItem("ladaat-here") || "null");
      sessionStorage.removeItem("ladaat-here");
    } catch (e) { p = null; }
    if (!p || p.me !== state.me || location.hash || Date.now() - p.at > 12 * 3600000 || ui.space !== "general" || ui.thread) return;
    // a chat is not brought back (Moshe 28.11.2026: "שרענון יסגור את חלונית הצ'אט אם היא פתוחה"): the reload opens "בית המדרש", like the
    // floating chat, which a reload never reopens
    if (p.space && p.space.indexOf("__") !== 0) { var sp = space(p.space); if (!sp || !canSee(sp) || sp.kind === "chat") return; if (p.thread && !thread(p.thread)) p.thread = null; }
    if (p.space === "general" && !p.thread && !p.y) return;   // the opening page (27.11.2026)
    if (p.profile) ui.profile = p.profile;
    if (p.tag) ui.tag = p.tag;
    if (p.space !== "general" || p.thread) go(p.space, p.thread || null);
    // the page fills in a moment (a discussion is read from the server when it opens): the place is set once it is there, for up to 3 seconds
    var tries = 0;
    (function at() {
      var sc = document.getElementById("scroller"); if (!sc || ui.space !== p.space) return;
      if (sc.scrollHeight - sc.clientHeight >= p.y || ++tries > 30) { sc.scrollTo({ top: p.y, behavior: "instant" }); return; }
      setTimeout(at, 100);
    })();
  }
  window.addEventListener("hashchange", openFromHash);
  // a link opened into the installed app (a link in a mail): the manifest's launch_handler "focus-existing" brings the open window forward
  // without going to the link, and hands the link to launchQueue. Nothing read it, so the app stayed where the member last was (Yossi,
  // 21.11.2026). The launch that opened this window is skipped (the page already read its address); a later one goes to its link: a mail's
  // sign-in link (?li=) by a fresh load, which reads it, and a place in the site (#t-, #m-, #n-) by its hash
  var launchSeen = false;
  if (window.launchQueue && window.launchQueue.setConsumer) window.launchQueue.setConsumer(function (lp) {
    var first = !launchSeen; launchSeen = true;
    if (!lp || !lp.targetURL || (first && performance.now() < 8000)) return;
    try {
      var u = new URL(lp.targetURL);
      if (u.origin !== location.origin) return;
      if (/[?&]li=/.test(u.search) || u.pathname !== location.pathname) { location.href = u.href; return; }
      if (u.hash.length > 1) { if (location.hash === u.hash) openFromHash(); else location.hash = u.hash; }
    } catch (e) {}
  });

  if (LIVE) sample = serverAI();
  else if (window.claude && window.claude.use) {
    window.claude.use("sample").then(function (s) { sample = s ? meter(s) : null; }).catch(function () { sample = null; });
  }
  // "נעץ" (Moshe 23.11.2026: "לבנות למי שפותח במתג את האופציה הזו"): for a member who chose the slimming bar, a small quiet pin among the
  // tools (seen only with sw-slimtop, 02-type-header.css). Pressed, the bar stays whole while scrolling (html.top-pinned); pressed again, it
  // slims as before. The choice is the member's own (prefs.pinTop), kept like the slimming itself, so it follows them to any computer
  // the pin drawn as icon() draws (01-core-switches: the same thin line, 24×24)
  function pinIcon() { var NS = "http://www.w3.org/2000/svg", sv = document.createElementNS(NS, "svg"), pa = document.createElementNS(NS, "path"); sv.setAttribute("viewBox", "0 0 24 24"); sv.setAttribute("class", "ic"); sv.setAttribute("aria-hidden", "true"); pa.setAttribute("d", "M9 3.5h6M10 3.5v5.2L7 11.8v1.7h10v-1.7l-3-3.1V3.5M12 13.5V20.5"); sv.appendChild(pa); return sv; }
  var pinBtn = h("button", { class: "pin-btn", id: "pinbtn", type: "button", "aria-pressed": "false", onclick: function () {
    if (!state || !state.me) return;
    var p = prefsOf(state.me); if (p.pinTop) delete p.pinTop; else p.pinTop = true;
    save(); applyPersonal();
    if (p.pinTop) document.documentElement.classList.remove("top-slim");
  } }, pinIcon());
  function pinPaint() {
    if (!pinBtn) return;   // asked by applyPersonal (03b) before this part ran
    var on = document.documentElement.classList.contains("top-pinned");
    pinBtn.setAttribute("aria-pressed", on ? "true" : "false");
    // the state in plain words on the pointer (Yossi 25.11.2026: "לא רואים אם נעוץ או לא"); the look itself in 12-postmodern-calm.css
    var t = on ? "נעוץ, לחיצה משחררת" : "לנעוץ את הסרגל";
    pinBtn.title = t; pinBtn.setAttribute("aria-label", t);
  }
  (function () { var tools = document.querySelector(".top .top-tools"), bell = document.getElementById("bellslot"); if (tools) tools.insertBefore(pinBtn, bell || tools.firstChild); pinPaint(); })();
})();
  // "סרגל עליון מצטמצם בגלילה" (Moshe 20.11.2026, a member's report: in a low window the bar took a quarter of the screen): with the personal
  // choice on (html.sw-slimtop), the bar becomes one slim line (html.top-slim) once the page is scrolled past 80px, and whole again near the top
  (function () {
    var sc = document.getElementById("scroller"), root = document.documentElement; if (!sc) return;
    // It never swings (Yossi 22.11.2026: "רעידות כל הזמן בשורה", his recording: the bar 72 ↔ 150 px several times a second, untouched). The
    // slim bar gives the page about 80 px more room, and on a page only a little longer than the window that room took the scroll back under
    // the line by itself (the browser keeps it inside the page; a chat follows its end): the bar grew again, the room went, and round again.
    // Now it slims only where the page can still be scrolled clear of the top (past the 12 px that bring it back) with the room it gains
    // (ROOM), and the scrolls the change itself causes, in the moment after it, are not taken as the member's
    var quietUntil = 0, ROOM = 90;
    sc.addEventListener("scroll", function () {
      if (!root.classList.contains("sw-slimtop") || root.classList.contains("top-pinned")) { if (root.classList.contains("top-slim")) root.classList.remove("top-slim"); return; }
      if (Date.now() < quietUntil) return;
      var y = sc.scrollTop, on = root.classList.contains("top-slim");
      if (!on && y > 80 && sc.scrollHeight - sc.clientHeight - ROOM > 24) { root.classList.add("top-slim"); quietUntil = Date.now() + 500; }
      else if (on && y < 12) { root.classList.remove("top-slim"); quietUntil = Date.now() + 500; }
    }, { passive: true });
  })();
  // ----- Hanukkah (Moshe 22.11.2026): a small hanukiyah in gold under "לדעת" in the top bar, and a quiet line on the home page -----
  // All by the Hebrew calendar, in Jerusalem's time: from sunset on the evening of 24 Kislev (the first candle; sunset in Jerusalem, jlmSun)
  // one more candle each evening, and gone after "זאת חנוכה" (the eighth day). The night is the Hebrew date of the evening: after sunset, tomorrow's
  var CHAN_FMT = null, CHAN_ORD = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שביעי", "שמיני"];
  // sunrise and sunset in Jerusalem on a given day, from the sun's course (the usual short formula, within a minute or two; the site keeps no daily
  // sunset of its own, only the Shabbat windows). The day is Jerusalem's civil date; the answer is a moment in time, so no time zone is needed
  function jlmSun(t) {
    var p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(t).split("-");
    var y = +p[0], mo = +p[1], d = +p[2], day0 = Date.UTC(y, mo - 1, d), n = Math.round((day0 - Date.UTC(y, 0, 0)) / 864e5), R = Math.PI / 180;
    var decl = -23.44 * Math.cos(R * 360 / 365 * (n + 10)), B = R * 360 / 365 * (n - 81), eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    var lat = 31.778 * R, H = Math.acos((Math.sin(-0.833 * R) - Math.sin(lat) * Math.sin(decl * R)) / (Math.cos(lat) * Math.cos(decl * R))) / R;
    var noon = 720 - 4 * 35.235 - eot;   // minutes after midnight, UTC
    return { rise: day0 + (noon - 4 * H) * 6e4, set: day0 + (noon + 4 * H) * 6e4 };
  }
  function hanukkahNight(now) {
    try {
      CHAN_FMT = CHAN_FMT || new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "Asia/Jerusalem", month: "long", day: "numeric" });
      var t = now ? new Date(now) : new Date();
      if (+t >= jlmSun(t).set) t = new Date(+t + 864e5);   // after sunset in Jerusalem the evening belongs to the next day
      for (var back = 0; back < 8; back++) {
        var p = CHAN_FMT.formatToParts(new Date(+t - back * 864e5)), mo = "", dy = 0;
        p.forEach(function (x) { if (x.type === "month") mo = x.value; if (x.type === "day") dy = +x.value; });
        if (mo === "Kislev" && dy === 25) return back + 1;
      }
    } catch (e) {}
    return 0;
  }
  function hanukkahText(n) { return "נר " + CHAN_ORD[n - 1] + " של חנוכה"; }
  // the hanukiyah, drawn in code: eight thin candles, tonight's lit from the right with a soft flame, the shamash a little higher
  function hanukiyah(n) {
    var NS = "http://www.w3.org/2000/svg", g = 8.4, svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "-5 -1.2 76 24"); svg.setAttribute("class", "chan-menorah"); svg.setAttribute("aria-hidden", "true");
    function el(tag, a) { var e = document.createElementNS(NS, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); svg.appendChild(e); return e; }
    function flame(x, y) { el("path", { class: "fl", d: "M" + (x + 1) + " " + y + "c1.8 2.4 1.8 4.3 0 6.5c-1.8-2.2-1.8-4.1 0-6.5z" }); }
    for (var i = 0; i < 8; i++) { var x = 8 * g - i * g - 4.8, lit = i < n; el("rect", { class: lit ? "cd on" : "cd", x: x, y: 12, width: 1.9, height: 8.4, rx: .7 }); if (lit) flame(x, 3.8); }
    var sx = 4 * g - 1.1; el("rect", { class: "cd on", x: sx, y: 7.8, width: 1.9, height: 12.6, rx: .7 }); flame(sx, -.4);
    el("rect", { class: "base", x: -3.6, y: 20.4, width: 8 * g + 2.4, height: 1, rx: .5 });
    return svg;
  }
  // the quiet line on the home page, under "שלום" (11-home-glance)
  function hanukkahLine() {
    var n = hanukkahNight(); if (!n) return null;
    chanPaint();   // the top bar too, whenever the home page is drawn
    var d = document.createElement("div"), fl = document.createElement("span"), tx = document.createElement("span");
    d.className = "chan-line"; fl.className = "chan-flame"; fl.setAttribute("aria-hidden", "true"); tx.textContent = hanukkahText(n);
    d.appendChild(fl); d.appendChild(tx); return d;
  }
  // the top bar: put in, changed or taken away by itself, every few minutes (the evening's candle comes without a reload)
  // the evenings of the festival, from sunset until morning (Moshe 22.11.2026, "חנוכה ג׳"): the page's ground a little warmer (html.chan-eve)
  function hanukkahEvening(n) {
    if (!n) return false;
    try { var now = new Date(), sun = jlmSun(now); return +now >= sun.set || +now < sun.rise; } catch (e) { return false; }
  }
  function chanPaint() {
      var n = hanukkahNight();
      document.documentElement.classList.toggle("chan-eve", hanukkahEvening(n));
      var box = document.querySelector("header.top .brand-box"); if (!box) return;
      var cur = box.querySelector(".chan-top");
      if (!n) { if (cur) cur.remove(); return; }
      if (cur && cur.getAttribute("data-n") === String(n)) return;
      var d = document.createElement("div"); d.className = "chan-top"; d.setAttribute("data-n", String(n)); d.title = hanukkahText(n);
      d.setAttribute("role", "img"); d.setAttribute("aria-label", hanukkahText(n)); d.appendChild(hanukiyah(n));
      if (cur) cur.replaceWith(d); else box.appendChild(d);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", chanPaint); else chanPaint();
  setInterval(chanPaint, 5 * 60 * 1000);
