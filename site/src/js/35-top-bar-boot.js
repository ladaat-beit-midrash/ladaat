  // ---------- top bar ----------
  document.getElementById("persona").addEventListener("change", function (e) {
    state.me = e.target.value; save();
    ui.reply = {}; ui.picker = null; ui.sum.text = ""; ui.sum.key = ""; ui.seen = {}; ui.netSel = null; ui.modal = null;
    ui.space = "__home"; ui.thread = null;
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
    var SAVE_QUIET = 4000, saveQuietT = null, dropAsked = false;
    function showSaveState(s) {
      paintSendMarks();
      paintOffline(s);
      var old = document.getElementById("save-state");
      clearTimeout(saveQuietT);
      // without a connection the quiet line in the corner already says what waits: no second notice about it
      var off = window.LADAAT_DB.offline && window.LADAAT_DB.offline();
      var refused = s.refused.length, filtered = (s.filtered || []).length, slow = !off && s.waiting && Date.now() - s.since >= SAVE_QUIET;
      if (s.waiting && !slow) saveQuietT = setTimeout(function () { showSaveState(window.LADAAT_DB.saveState()); }, SAVE_QUIET - (Date.now() - s.since) + 50);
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
        add(box, [h("b", { text: "לא נשמר" }), h("span", { text: refused === 1 ? "שינוי אחד לא התקבל בשרת." : refused + " שינויים לא התקבלו בשרת." }),
          h("button", { type: "button", text: "לנסות שוב", onclick: function () { dropAsked = false; window.LADAAT_DB.retrySaves(); } }),
          h("button", { type: "button", text: dropAsked ? "להסיר לצמיתות?" : "להסיר", onclick: function () {
            if (!dropAsked) { dropAsked = true; showSaveState(window.LADAAT_DB.saveState()); return; }
            dropAsked = false; window.LADAAT_DB.dropRefused();
          } }),
          said ? h("span", { class: "said", text: said.text }) : null]);
      } else add(box, [h("b", { text: "לא נשמר עדיין" }), h("span", { text: (s.waiting === 1 ? "שינוי אחד" : s.waiting + " שינויים") + " בדרך. אפשר להמשיך, וזה יישלח לבד כשהחיבור יחזור." }),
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
      window.LADAAT_DB.dropSave(fx.k);
      go(fx.space, fx.thread || null);
      toast("ההודעה חזרה לתיבת הכתיבה. שנה את מה שהמסנן חסם ושלח שוב.");
    }
    // a chat or an open discussion is on the screen: when the live connection is blocked, the page reads every 5 seconds (site/db.js pollBeat)
    window.LADAAT_DB.inFront = function () { var sp = space(ui.space); return !!(state.me && (ui.dockOpen || (sp && sp.kind === "chat") || ui.thread)); };
    window.LADAAT_DB.onSaveState = showSaveState;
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
      saveLocal();
      toast(b.why === "edited" ? "ההודעה נערכה בינתיים במקום אחר, והגרסה החדשה נשארה. הנוסח שלך שמור ב״הטיוטות שלי״."
        : "הדיון או המקום כבר לא פתוחים. מה שכתבת לא אבד: הוא שמור ב״הטיוטות שלי״.");
    };
    window.LADAAT_DB.onError = function (errs) { if (window.console) console.warn(errs); };
    // the entry page first; if this browser is already signed in, the site opens a moment later
    if (window.LADAAT_DB.isRecovery && window.LADAAT_DB.isRecovery()) ui.recovery = true;
    render(); openFromHash();
    // a personal link from one of our mails signs its member in first (site/db.js linkSignIn); then the usual check of the stored sign-in
    Promise.resolve(window.LADAAT_DB.linkSignIn ? window.LADAAT_DB.linkSignIn() : false).catch(function () { return false; })
      .then(function () { return window.LADAAT_DB.session(); })
      .then(function (s) { if (s && !state.me && !ui.recovery) return startSession(s.user.id).then(placeBack); }, function () {});
    // a page left open for days still learns the next Shabbat or Yom Tov
    setInterval(function () { if (state.me) loadQuiet(); }, 3 * 3600000);
  } else {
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
  // Kept for this window alone (sessionStorage); the name "לדעת" stays the way to go home and read everything again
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
    if (!p || p.me !== state.me || location.hash || Date.now() - p.at > 12 * 3600000 || ui.space !== "__home" || ui.thread) return;
    if (p.space && p.space.indexOf("__") !== 0) { var sp = space(p.space); if (!sp || !canSee(sp)) return; if (p.thread && !thread(p.thread)) p.thread = null; }
    if (p.space === "__home" && !p.y) return;
    if (p.profile) ui.profile = p.profile;
    if (p.tag) ui.tag = p.tag;
    if (p.space !== "__home") go(p.space, p.thread || null);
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
})();
  // "סרגל עליון מצטמצם בגלילה" (Moshe 20.11.2026, a member's report: in a low window the bar took a quarter of the screen): with the personal
  // choice on (html.sw-slimtop), the bar becomes one slim line (html.top-slim) once the page is scrolled past 80px, and whole again near the top
  (function () {
    var sc = document.getElementById("scroller"), root = document.documentElement; if (!sc) return;
    sc.addEventListener("scroll", function () {
      if (!root.classList.contains("sw-slimtop")) { if (root.classList.contains("top-slim")) root.classList.remove("top-slim"); return; }
      var y = sc.scrollTop, on = root.classList.contains("top-slim");
      if (!on && y > 80) root.classList.add("top-slim"); else if (on && y < 12) root.classList.remove("top-slim");
    }, { passive: true });
  })();
