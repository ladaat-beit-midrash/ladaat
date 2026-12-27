(function () {
  "use strict";
  // dialogs, toasts and the chat live outside the page wrapper, so the whole document reads right to left
  document.documentElement.setAttribute("dir", "rtl"); document.documentElement.setAttribute("lang", "he");
  // the demonstration site (demo.html, made by build.ps1): the sample content only, no database, its own storage
  var DEMO_SITE = !!window.LADAAT_DEMO;
  // the demo's one visitor: an ordinary sample member, never the management
  var DEMO_ME = "u6";
  var KEY = DEMO_SITE ? "ladaat-demo-v1" : "ladaat-proto-v8";
  var tourAsked = false;   // the demo's "would you like a tour?" window is shown once per load
  // the design version: "חזור לגרסה X" changes only this number. Each design adds to the one before it;
  // the system parts (files, payments, permissions, the NetFree entry) do not depend on it
  var DESIGN = 1;
  // the luxury layer (soft cards, smooth windows, gold hover, header ornament, reveal on scroll) on top of whichever design is shown; false removes it
  var LUXE = true;
  // the macOS layer (glass, hairlines, Finder-like sidebar, spring windows, thin scroll bars, system type); false removes it
  var MACOS = true;
  // the right sidebar's colours: "a" light blue-tinted glass (Moshe's choice), "" the plain sidebar
  var SIDE_STYLE = "a";
  // windows rise from below and slide back down; the general chat grows out of its button and is swallowed back in. false removes each
  var MODAL_RISE = true;
  var CHAT_GENIE = true;
  // one blue palette: leftover gold, beige and purple accents become the site's blue, and card top-stripes go; false brings them back
  var BLUE_ONLY = true;
  // the right sidebar: quiet small group headings with more space between the groups; and the topics folded away until their heading is clicked
  var SIDE_GROUPS = true;
  var SIDE_COLLAPSE = true;
  // the sidebar's group headings read as buttons, and "פורומים פרטיים" / "שיחות פרטיות" open a page of all of them as tiles
  var SIDE_LINKS = true;
  // the "צפייה באתר ההדגמה" link as a soft blue pill with an eye, breathing gently so it is noticed
  var DEMO_PILL = true;
  // "בית המדרש במבט": a page of public activity (rankings, the network map); "לומד כעת" on cards and lists;
  // "השבוע בבית המדרש" at the top of that page; mazal tov: a simcha announced, and a popup on each member's next visit
  var GLANCE = true;
  var LEARNING_STATUS = true;   // shown only on the profile and on the member's card (Moshe, 6.11.2026)
  var WEEK_CARD = true;
  var MAZAL_TOV = true;
  // reading and responding: a thin progress line in a thread, its title floating at the top once scrolled past,
  // a small pop when marking a message, and a new message of one's own easing into place with a soft blue glow. false removes each
  var LX_PROGRESS = true;
  var LX_STICKY = true;
  var LX_REACT = true;
  var LX_NEWPOST = true;
  // each member's business card (in a window from their name or picture, and at the top of their profile), and embossed round pictures
  var MEMBER_CARD = true;
  // the profile page below the card, finished like a fine settings page: tidy figures, switches, quiet headings and buttons
  var PROFILE_POLISH = true;
  // small, smooth Mac-like motion across the whole site: every control eases between states, presses give, menus and fields respond softly
  var MAC_MOTION = true;
  // Moshe 11.11.2026, a proposal waiting for his approval: the floating chat as frosted glass over the month's picture (--theme-img). false = as before
  var GLASS = false;
  // Moshe 11.11.2026 chose two places for glass: the entry page as frosted glass over the landscape, and the members' cards over a library
  var GLASS_GATE = true, GLASS_MEMBERS = true;
  // the back and forward buttons as a small glass capsule that stays at the top while scrolling
  var HIST_FLOAT = true;
  // easier use, the Mac way: back returns to the same place on the page; the browser tab names the page; keyboard shortcuts
  // (Ctrl+K or / for search, Alt+arrows for back and forward); writing boxes grow with the text; a quiet note confirms an action
  var SCROLL_MEMORY = true;
  var TAB_TITLE = true;
  var KEY_SHORTCUTS = true;
  var AUTO_GROW = true;
  // RICH_EDITOR: the forum's writing boxes (new discussion, reply, edit) are a Word-like box with no visible marks; the stored text is still the same light markup.
  // false brings back the plain textareas (with the toolbar and the preview button) everywhere
  // what a message shows when its asker asked not to be named (Moshe 16.12.2026): "member" = the line ״לבקשת חבר״, "none" = no line
  var ASKED_HIDDEN_LINE = "member";
  var RICH_EDITOR = true;
  var QUIET_CONFIRM = true;
  // a trial, off until Moshe approves: one place for navigation (the right sidebar), the top bar keeps only the name and the actions
  var ONE_NAV = false;
  // FORUM_RECENT (a member's request, 18.11.2026): a quiet "אחרונות" beside the forum's list, the newest messages of all its discussions,
  // newest first (14-members-profile-publish: recentPosts). Off on the live site again (Moshe 18.11.2026: the segmented control was not
  // right); on only where config.js says forumRecent: true (the staging site), until Moshe picks one of the button options (RECENT_LOOK)
  // Moshe chose option 2 (18.11.2026): on for everyone
  var FORUM_RECENT = true;
  // the button that leads to "אחרונות", three looks for Moshe to choose from (config.js recentLook: 1, 2 or 3; 14-members-profile-publish: recentBtn)
  // a private forum's quiet sign and faces (Moshe 16.12.2026): 1 = a lock alone, 2 = a lock with "מנוי סגור" in the top line, 3 = a head line (faces, then the words)
  var PRIV_LOOK = (window.LADAAT_CONFIG && +window.LADAAT_CONFIG.privLook) || 1;
  document.documentElement.classList.add("priv-look-" + PRIV_LOOK);
  var RECENT_LOOK = (window.LADAAT_CONFIG && +window.LADAAT_CONFIG.recentLook) || 2;   // Moshe chose 2: the small outlined "ההודעות האחרונות" beside "כתיבה חדשה"
  // TRACKS: group study tracks (update-91.sql). A circle or a private forum picks a masechet or a sefer and a pace; one shared progress bar
  // and the order of who gives the next shiur. Moshe 12.11.2026: a switch in ניהול, "מסלולי לימוד קבוצתיים" (state.tracksOn, the setting
  // "study_tracks"), off until he opens it. On: the tracks show at the top of every circle and private forum, and as a quiet section in the right
  // sidebar for every member. Off: nothing of them shows. The demonstration also opens it with ?tracks=1 in the address, for a look
  function tracksOn() { return !!state && state.tracksOn === true || (DEMO_SITE && /[?&]tracks=1(&|$)/.test(location.search)); }
  // CHIDDUSH_WEEK: "חידוש השבוע" on "בית המדרש במבט" and in the weekly summary: the message with the most "חידוש" marks this week, counted, no AI
  var CHIDDUSH_WEEK = true;
  // THREAD_SOURCES: "מקורות הדיון" in a thread's ⋯ menu: every source the discussion mentioned, each with the messages that cited it
  var THREAD_SOURCES = true;
  // CHIDDUSH_SEAL (Moshe 12.11.2026): a message or an article with three "חידוש" marks or more carries a fine gold line at its side and a small "חידוש" at its head
  var CHIDDUSH_SEAL = true, CHIDDUSH_SEAL_MIN = 3;
  // Moshe's content ideas (12.11.2026), update-97.sql: writing types and opening questions in the writing box, "מאחורי החידוש", "שאלת השבוע",
  // "השראות" as a page of its own with "קריאה איטית", "קולות החודש" in the monthly card, and a draft shared with one or two members.
  // "ספר בהמשכים" waits behind a switch in ניהול (state.serialOn, the setting "serial_book"), off
  // BEHIND_LINE: "מאחורי החידוש" is off at Moshe's word (24.11.2026): not shown and not offered; what was written stays in the database
  var OPENING_PROMPTS = true, BEHIND_LINE = false, WEEK_QUESTION = true, INSP_PAGE = true, SLOW_READING = true, MONTH_VOICES = true, SHARED_DRAFTS = true;
  function serialOn() { return !!state && state.serialOn === true; }
  // "סגירת דף" (Moshe 12.11.2026): "סיימתי את הלימוד היום" on the daily learning card covers it for a moment in deep blue, like a page turned, and it comes back.
  // A switch in ניהול › האתר עצמו (state.dafCloseOn, the setting "daf_close"), off until Moshe opens it. The card itself shows only while the daily learning is on (STUDY_ON)
  function dafCloseOn() { return !!state && state.dafCloseOn === true; }
  // reading and writing aids; each member can turn any of them off in "הגדרות אישיות" (prefs.off), on top of these site switches
  var FLOAT_QUOTE = true;    // a small "ציטוט" pill over text one selects in a message
  var JUMP_UNREAD = true;    // a thread opens at its first unread message
  var SRC_PEEK = true;       // resting on a source shows its text in a small card
  var READ_TIME = true;      // an estimated reading time on articles
  var AUTO_REF = true;       // a Bavli reference typed in a message ("ברכות ח ע״א") opens the source
  var GOD_NAME = true;       // the Name is shown as ה׳ (and אלהים as אלקים) in messages, previews and sources: the display only (godName)
  var DRAFTS_LIST = true;    // the publish page lists unfinished drafts and counts words
  var PERSONAL_SETTINGS = true; // each member's "הגדרות אישיות" page
  var DESIGNS = {
    1: { ai: true, chat: true, tour: true, classic: false, tags: true, guide: true, admin: true, colophon: true, kollelBrand: false, aboutTitle: "מה זה ״לדעת״",
      tagList: ["מקרא", "סוגיות", "הלכה", "מחשבה", "מועדים", "אקטואליה", "שירה וסיפור", "כללי"] },
    2: { ai: false, chat: false, tour: false },
    3: { classic: true },
    4: { tags: false, guide: false, siyumim: true },
    5: { admin: false, haredi: true },
    6: { colophon: false, kollelBrand: true },
    7: { aboutTitle: "אודות בית המדרש" },
    8: { tags: true, tagList: ["מקרא", "סוגיות", "הלכה", "מחשבה", "מועדים", "אקטואליה", "שירה וסיפור", "כללי", "מבחנים", "מלגות"] },
    9: { tagList: ["זרעים", "מועד", "נשים", "נזיקין", "קדשים", "טהרות", "מבחנים", "מלגות"] },
    10: { chiddush: true },
    11: { phoneNotice: true }
  };
  // a word the design names: the older word, or "חידוש" from design 10 on
  function W(old, chiddush) { return FEATURES.chiddush ? chiddush : old; }
  // the classic-haredi wording from design 5 on ("בית המדרש" for the forum, "דף הבית" for home)
  function H(old, haredi) { return FEATURES.haredi ? haredi : old; }
  // "סיומים" from design 4 on; before that the same texts speak of "מפגשים"
  function S(text) { return FEATURES.siyumim ? text : text.replace(/סיומים/g, "מפגשים").replace(/סיום/g, "מפגש"); }
  // the prominent notice that the site works alongside the phone line (entry page and home page)
  function phoneNotice() {
    if (!FEATURES.phoneNotice) return null;
    return h("div", { class: "notice-card", role: "note" }, h("b", { text: "הבהרה" }), h("p", { text: T("site.phoneNotice") }));
  }
  // what is shown for now; turning one back to true brings that part back, nothing was removed from the code
  // netfreeDemo: the "כניסה לבדיקה, ללא סיסמה" button on the real entry page; it signs in to the NetFree reviewers' member account (real site, no sample content)
  var FEATURES = { netfreeDemo: false };
  for (var dv = 1; dv <= DESIGN; dv++) Object.keys(DESIGNS[dv] || {}).forEach(function (k) { FEATURES[k] = DESIGNS[dv][k]; });
  document.documentElement.classList.toggle("classic", FEATURES.classic);
  document.documentElement.classList.toggle("kollel", FEATURES.kollelBrand);
  document.documentElement.classList.toggle("photos", !!FEATURES.photos);
  FEATURES.luxe = LUXE;
  document.documentElement.classList.toggle("luxe", LUXE);
  // a pointer pressed right now: the live redraws wait for it (refreshLive), so the button under it is not replaced between the press and the click.
  // It is let go a moment after the release, once the click itself has run
  var pointerDown = false;
  document.addEventListener("pointerdown", function () { pointerDown = true; }, true);
  ["pointerup", "pointercancel"].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(function () { pointerDown = false; }, 0); }, true); });
  // the first click after a page change was lost (Moshe 13.11.2026, measured in a real browser): while a View Transition runs (about 0.6 s),
  // Chrome sends every press and click to <html>, the moving picture, even with pointer-events: none on ::view-transition.
  // So a press during the animation ends it at once, and the click is passed on to the real button under the pointer
  var vtNow = null, vtPress = false;
  function vtTrack(vt) { vtNow = vt; vt.finished.catch(function () {}).then(function () { if (vtNow === vt) vtNow = null; }); return vt; }
  window.addEventListener("pointerdown", function () { vtPress = !!vtNow; if (vtNow) try { vtNow.skipTransition(); } catch (e) {} }, true);
  window.addEventListener("click", function (e) {
    if (!vtPress || e.target !== document.documentElement || !e.isTrusted) return;
    vtPress = false; e.stopImmediatePropagation(); e.preventDefault();
    var pass = function () {
      var el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el || el === document.documentElement) return;
      // the press never reached the page, so a writing box under it is focused here, as the press would have done
      var f = el.closest && el.closest("input, textarea, select, [contenteditable=true], [contenteditable=''], .rich-ta");
      if (f && f !== document.activeElement && f.focus) f.focus({ preventScroll: true });
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, view: window, detail: 1, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey }));
    };
    if (vtNow) vtNow.finished.catch(function () {}).then(pass); else pass();
  }, true);
  var STILL = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var STILL_MQ = STILL;   // the computer's own "reduce motion"; a member may also turn motion off in their settings (applyPersonal)
  document.documentElement.classList.toggle("macos", MACOS);
  if (SIDE_STYLE) document.documentElement.setAttribute("data-side", SIDE_STYLE);
  document.documentElement.classList.toggle("lx-rise", MODAL_RISE);
  document.documentElement.classList.toggle("lx-genie", CHAT_GENIE);
  document.documentElement.classList.toggle("blue-only", BLUE_ONLY);
  document.documentElement.classList.toggle("side-groups", SIDE_GROUPS);
  // switch classes on <html> carry an sw- prefix when their name could match a component's class
  document.documentElement.classList.toggle("sw-member-card", MEMBER_CARD);
  document.documentElement.classList.toggle("profile-polish", PROFILE_POLISH);
  document.documentElement.classList.toggle("sw-mac-motion", MAC_MOTION);
  document.documentElement.classList.toggle("sw-glass", GLASS || /[?&]glass=1(&|$)/.test(location.search));
  document.documentElement.classList.toggle("sw-glass-gate", GLASS_GATE);
  document.documentElement.classList.toggle("sw-glass-members", GLASS_MEMBERS);
  document.documentElement.classList.toggle("sw-hist-float", HIST_FLOAT);
  document.documentElement.classList.toggle("sw-side-links", SIDE_LINKS);
  document.documentElement.classList.toggle("sw-demo-pill", DEMO_PILL);
  document.documentElement.classList.toggle("sw-glance", GLANCE);
  document.documentElement.classList.toggle("sw-learning", LEARNING_STATUS);
  document.documentElement.classList.toggle("sw-week-card", WEEK_CARD);
  document.documentElement.classList.toggle("sw-mazal", MAZAL_TOV);
  document.documentElement.classList.toggle("sw-one-nav", ONE_NAV);
  // audit 10.11.2026: the short moment after the member pressed a switch, so only that switch and what it changed settle in (see sw-moment in the styles)
  (function () {
    var t = 0, root = document.documentElement;
    document.addEventListener("click", function (e) {
      if (STILL || !e.target.closest || !e.target.closest(".forum-tabs button, .seg button, .tag-btn, .mo-more")) return;
      root.classList.add("sw-moment"); clearTimeout(t); t = setTimeout(function () { root.classList.remove("sw-moment"); }, 420);
    }, true);
  })();
  // the chat panel scales between its full size and the round button's size, anchored on the button
  function genie(p, fab, dir) {
    // measured with no animation on it, so a window caught mid-opening still shrinks from its full size
    p.classList.remove("genie-in", "genie-out");
    var pr = p.getBoundingClientRect(), fr = fab.getBoundingClientRect();
    if (!pr.width) { if (dir === "out") p.remove(); return; }
    p.style.transformOrigin = (fr.left + fr.width / 2 - pr.left) + "px " + (fr.top + fr.height / 2 - pr.top) + "px";
    p.style.setProperty("--g-s", (fr.width / pr.width).toFixed(3));
    p.classList.add(dir === "in" ? "genie-in" : "genie-out");
    if (dir === "out") {
      var gone = function () { p.remove(); }; p.addEventListener("animationend", gone); setTimeout(gone, 600);
      fab.classList.add("gulp");
    }
  }
  // the last thing clicked, so a page opened from a message can grow out of that message (see go)
  var lxTap = null;
  if (LUXE) document.addEventListener("click", function (e) { lxTap = { el: e.target, t: Date.now() }; }, true);
  // the browser tab carries the page's name, like a Mac window title (TAB_TITLE), and before it what waits for the member alone (Moshe 12.11.2026):
  // the bell's new notices and the mentions and replies to them, "(3) לדעת"; the installed app shows the same number on its icon
  // the installed app's icon (Moshe 12.11.2026): a number when something waits, and nothing at all otherwise; setAppBadge with no number
  // draws an empty dot on Windows, so it is never called that way. Cleared on every load (a badge left from an older version) and on sign-out
  function appBadge(n) {
    try {
      if (n > 0 && navigator.setAppBadge) navigator.setAppBadge(Math.min(n, 99)).catch(function () {});
      else if (navigator.clearAppBadge) navigator.clearAppBadge().catch(function () {});
    } catch (e) {}
  }
  appBadge(0);
  function tabTitle() {
    // only what is new and not yet read: the bell already carries every mention and reply as a notice until it is read. The messages that
    // still wait for an answer (awaitingList) stayed in the count after reading, so the number looked stuck on the taskbar (Yossi 13.11.2026)
    var n = 0; try { n = state && state.me ? bellCount() : 0; } catch (e) {}
    var t = (n ? "(" + (n > 99 ? "99+" : n) + ") " : "") + (tabTitle.base || document.title.replace(/^\(\d+\+?\) /, ""));
    if (document.title !== t) document.title = t;
    if (n !== tabTitle.n) { tabTitle.n = n; appBadge(n); }
  }
  // back to the window (or the installed app): count again and set the icon again, even when the number did not change,
  // as the system may have kept an older number while the window slept
  function tabTitleAgain() { if (document.visibilityState === "hidden") return; tabTitle.n = -1; tabTitle(); }
  window.addEventListener("focus", tabTitleAgain);
  document.addEventListener("visibilitychange", tabTitleAgain);
  if (TAB_TITLE) (function () {
    var mainEl = document.getElementById("main"); if (!mainEl) return;
    new MutationObserver(function () {
      // a member's card names the profile page; on "חברי בית המדרש" every member is such a card, so there the page's own heading counts (QA 12.11.2026)
      var hd = null; (mainEl.querySelector(".members-cards") ? [".thread-title h2", ".head h2", "h2"] : [".thread-title h2", ".mcard-name", ".head h2", ".home-hero h2", "h2"]).some(function (s) { return (hd = mainEl.querySelector(s)); });
      var name = hd ? hd.textContent.trim() : "";
      tabTitle.base = name && name !== "לדעת" ? name + " · לדעת" : "לדעת"; tabTitle();
    }).observe(mainEl, { childList: true });
  })();
  // keyboard shortcuts: Ctrl+K (or / when not typing) opens search; Alt+→ goes back and Alt+← forward, as the page reads right to left.
  // One key for every main action (Moshe 15.11.2026): j and k the next and the previous message, r a reply, c a new discussion, g and then
  // h, u or s the home page, the unread and the saved; n (below) the next unread. The keys are read by their place on the keyboard (e.code),
  // so they work the same with the Hebrew layout on; never while typing in a field, and never with Ctrl, Alt or the Mac key
  var gAt = 0;
  function kbList() { return [].slice.call(document.querySelectorAll("#main .article[data-post], #main .posts .post[data-post], #main #bubbles .bubble[data-post]")); }
  function kbStep(dir) {
    var list = kbList(), sc = document.getElementById("scroller"); if (!list.length || !sc) return false;
    var cur = ui.kbPost && document.getElementById("post-" + ui.kbPost), i = list.indexOf(cur);
    if (i === -1) {
      // nothing held yet: from the message at the reading line (a third of the way down), or, in a chat, the last one on the screen
      var box = document.getElementById("bubbles"), lineEl = box && list[0].classList.contains("bubble") ? box : sc;
      var r = lineEl.getBoundingClientRect(), line = r.top + (lineEl === sc ? sc.clientHeight * .3 : lineEl.clientHeight * .7);
      list.forEach(function (el, k) { if (el.getBoundingClientRect().top <= line) i = k; });
      if (i === -1) i = dir > 0 ? -1 : 0; else if (dir < 0) i++;
    }
    var el = list[Math.max(0, Math.min(list.length - 1, i + dir))];
    list.forEach(function (x) { x.classList.remove("kb-on"); });
    el.classList.add("kb-on"); ui.kbPost = el.getAttribute("data-post");
    el.scrollIntoView({ block: "center", behavior: STILL ? "instant" : "smooth" });
    return true;
  }
  function kbReply() {
    var el = ui.kbPost && document.getElementById("post-" + ui.kbPost), id = el && el.getAttribute("data-post"), x = id && findPost(id);
    var p = x && x.list.find(function (q) { return q.id === id; });
    if (p && !p.deleted) { startReply(x.t ? x.t.id : x.s.id, p); return true; }
    var ta = document.querySelector("#main .composer textarea, #main .composer [contenteditable='true']");
    if (!ta) return false;
    ta.focus({ preventScroll: true }); ta.scrollIntoView({ block: "center", behavior: STILL ? "auto" : "smooth" });
    return true;
  }
  // a writer whose box lost the focus in the middle goes on typing: the next "ב" (KeyC) opened a new discussion, "ר" a reply, "." the search
  // (a member, 10.12.2026). For a few seconds after writing, and while keys keep coming, the one-key shortcuts stay silent
  var typedAt = 0, TYPED_QUIET = 5000;
  if (KEY_SHORTCUTS) document.addEventListener("input", function (e) { var t = e.target; if (t && (/^(INPUT|TEXTAREA)$/.test(t.tagName || "") || t.isContentEditable)) typedAt = Date.now(); }, true);
  if (KEY_SHORTCUTS) document.addEventListener("keydown", function (e) {
    if (!state || !state.me || !myPref("keys")) return;
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || "")) || e.target.isContentEditable, mods = e.ctrlKey || e.metaKey || e.altKey;
    if (!typing && !mods && e.key && e.key.length === 1 && Date.now() - typedAt < TYPED_QUIET) { typedAt = Date.now(); return; }
    if (((e.ctrlKey || e.metaKey) && (e.code === "KeyK" || e.key === "k" || e.key === "K" || e.key === "ל")) || ((e.key === "/" || e.code === "Slash") && !e.shiftKey && !typing && !mods)) {
      if (ui.modal) return; e.preventDefault(); openModal({ kind: "search" }); return;
    }
    if ((e.key === "?" || (e.code === "Slash" && e.shiftKey)) && !typing && !mods) { if (ui.modal) return; e.preventDefault(); openModal({ kind: "keys" }); return; }
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "ArrowRight" || e.key === "ArrowLeft") && !typing) {
      e.preventDefault(); if (e.key === "ArrowRight") goBack(); else goFwd();
      return;
    }
    if (typing || mods || ui.modal || ui.tour != null) return;
    var c = e.code;
    if (gAt && Date.now() - gAt < 1500) {
      gAt = 0;
      var to = { KeyH: "__home", KeyU: "__unread", KeyS: "__saved" }[c];
      if (to && !e.shiftKey) { e.preventDefault(); go(to); }
      return;
    }
    if (e.shiftKey) return;
    if (c === "KeyG") { gAt = Date.now(); e.preventDefault(); return; }
    if (c === "KeyJ" || c === "KeyK") { if (kbStep(c === "KeyJ" ? 1 : -1)) e.preventDefault(); return; }
    if (c === "KeyR" && !e.repeat) { if (kbReply()) e.preventDefault(); return; }
    if (c === "KeyC" && !e.repeat) { var sp = space(ui.space); e.preventDefault(); openPublish(sp && sp.kind === "forum" && canSee(sp) ? sp.id : "general", "thread"); }
  });
  // FLOAT_QUOTE: selecting a few words in a message brings up a small "ציטוט" pill right above them; it opens a reply quoting them
  if (FLOAT_QUOTE) (function () {
    var pill = document.createElement("button"); pill.type = "button"; pill.className = "lx-quote"; pill.textContent = "ציטוט"; pill.hidden = true;
    document.body.appendChild(pill);
    var picked = null;
    function hide() { pill.hidden = true; picked = null; }
    document.addEventListener("mouseup", function (e) {
      if (e.target === pill) return;
      setTimeout(function () {
        if (!state || !state.me || !myPref("floatQuote")) return hide();
        var sel = window.getSelection(), text = sel ? sel.toString().trim() : "";
        if (!text || !sel.rangeCount) return hide();
        var box = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
        var body = box && box.closest("#main .body, .bubble .body"), post = body && body.closest("[data-post]");
        // in a discussion, and in a chat bubble too, the side chat as well (a member, 16.12.2026)
        if (!post || (!ui.thread && !body.closest(".bubble"))) return hide();
        if (typeof mnTarget === "function" && mnTarget(sel)) return hide();   // the margin-note bubble (16-postmodern) carries "ציטוט" itself
        var r = sel.getRangeAt(0).getBoundingClientRect();
        picked = { id: post.getAttribute("data-post"), text: text.slice(0, 6000) };
        pill.style.top = Math.max(8, r.top - 38) + "px"; pill.style.left = (r.left + r.width / 2) + "px"; pill.hidden = false;
      }, 0);
    });
    pill.addEventListener("mousedown", function (e) { e.preventDefault(); });
    pill.addEventListener("click", function () {
      if (!picked) return;
      var x = allItems().find(function (y) { return y.p.id === picked.id; });
      var text = picked.text; hide();
      if (!x) return;
      lastSel = text; startReply(x.t ? x.t.id : x.s.id, x.p, true);
    });
    // a scroll moves the pill with the words, and hides it only once they left the scrolled box: a chat's list settles by a few pixels right
    // after a selection, and the pill vanished as it appeared (contact 765586a6, 27.12.2026)
    document.addEventListener("scroll", function (e) {
      if (pill.hidden) return;
      var sel = window.getSelection();
      if (!sel.rangeCount || sel.isCollapsed) return hide();
      var r = sel.getRangeAt(0).getBoundingClientRect(), el = e.target && e.target.getBoundingClientRect ? e.target.getBoundingClientRect() : null;
      if (r.bottom < Math.max(0, el ? el.top : 0) || r.top > Math.min(window.innerHeight, el ? el.bottom : window.innerHeight)) return hide();
      pill.style.top = Math.max(8, r.top - 38) + "px"; pill.style.left = (r.left + r.width / 2) + "px";
    }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
  })();
  // SRC_PEEK: resting the mouse on a source that shows no text of its own brings up a small card with the opening of its text, from the library
  if (SRC_PEEK) (function () {
    var card = document.createElement("div"); card.className = "lx-peek"; card.hidden = true; card.setAttribute("role", "tooltip");
    document.body.appendChild(card);
    var showT = 0, hideT = 0, cur = null, peekMem = {};
    // above the source, the card sits right on it by its own height (Yossi 13.12.2026: "אי אפשר לעבור בריחוף מזה לחלונית שצפה"): it was put
    // 198 px up whatever its height, and a short card left a gap the pointer could not cross before it closed. Placed again when its text comes
    function place(el) {
      var r = el.getBoundingClientRect(), top = r.bottom + 8, ch = card.offsetHeight || 190;
      if (top + ch > window.innerHeight) top = Math.max(8, r.top - ch - 8);
      card.style.top = top + "px"; card.style.left = Math.max(12, Math.min(window.innerWidth - 372, r.left + r.width / 2 - 180)) + "px";
    }
    // the mock-up Moshe saw (20.11.2026): the place, a quiet line when it was found from the discussion, the text, and ״פתיחה באוצריא״
    function fill(ref, text, err) {
      var ctx = cur && cur.getAttribute("data-ctx");
      card.replaceChildren.apply(card, [h("b", { text: ref }), ctx ? h("span", { class: "peek-credit", text: "זוהה מההקשר של הדיון" }) : null,
        h("p", { class: err ? "peek-err" : null, text: text })].concat(err ? [] : [h("span", { class: "peek-credit", text: LIB_CREDIT })])
        .concat(cur && cur.classList.contains("auto-ref") && typeof otzButton === "function" ? [h("div", { class: "row end" }, otzButton(ref, null, function () { return card; }))] : []).filter(Boolean));
      if (cur && !card.hidden) place(cur);
    }
    // the card stays while the pointer is on it, so its button can be pressed
    card.addEventListener("mouseenter", function () { clearTimeout(hideT); });
    card.addEventListener("mouseleave", function () { hide(); });
    function show(el) {
      var ref = el.getAttribute("data-ref") || el.textContent.trim(); cur = el;
      place(el); card.hidden = false;
      if (peekMem[ref]) { fill(ref, peekMem[ref]); return; }
      fill(ref, "מביא את המקור…", true);
      libResolve({ ref: ref }).then(function (loc) {
        if (!loc) throw { none: true };
        return lib({ action: "piece", path: loc.path, ref: loc.at });
      }).then(function (r) {
        var t = godName(String(r && r.text || "")).replace(/\s+/g, " ").trim(); t = t.length > 280 ? t.slice(0, 280) + "…" : t;
        peekMem[ref] = t || "המקור ריק."; if (cur === el) fill(ref, peekMem[ref]);
      }).catch(function (e) { if (cur === el) fill(ref, e && e.none ? "המקור הזה לא נמצא בספרייה." : "הספרייה לא זמינה כרגע.", true); });
    }
    function hide() { clearTimeout(showT); hideT = setTimeout(function () { card.hidden = true; cur = null; }, 300); }   // time to reach the card
    document.addEventListener("mouseover", function (e) {
      var el = e.target.closest && e.target.closest(".auto-ref, .src .ref-link");
      if (!el || !myPref("srcPeek")) return;
      if (el.classList.contains("ref-link") && el.parentElement.querySelector(".txt")) return;   // its text is already shown
      clearTimeout(hideT); clearTimeout(showT); showT = setTimeout(function () { show(el); }, 380);
    });
    document.addEventListener("mouseout", function (e) { var el = e.target.closest && e.target.closest(".auto-ref, .src .ref-link"); if (el) hide(); });
    document.addEventListener("scroll", function () { card.hidden = true; cur = null; }, true);
  })();
  // JUMP_UNREAD: a quiet pill to return to the top of a thread after it opened at the first unread message, or where the member stopped.
  // Two quiet words in it since 15.12.2026 (Moshe): "לתחילת הדיון · לסוף הדיון". It leaves when the page reaches either end
  var topPill = null;
  function showTopPill() {
    var sc = document.getElementById("scroller");
    if (!topPill) {
      var word = function (text, to) {
        var b = document.createElement("button"); b.type = "button"; b.className = "lx-pill-w"; b.textContent = text;
        b.addEventListener("click", function () { if (flash.stop) flash.stop(); sc.scrollTo({ top: to() }); topPill.hidden = true; });
        return b;
      };
      var dot = document.createElement("span"); dot.className = "lx-pill-dot"; dot.setAttribute("aria-hidden", "true"); dot.textContent = "·";
      topPill = document.createElement("div"); topPill.className = "lx-top-pill"; topPill.hidden = true; topPill.setAttribute("role", "group"); topPill.setAttribute("aria-label", "מעבר בתוך הדיון");
      topPill.appendChild(word("לתחילת הדיון", function () { return 0; })); topPill.appendChild(dot);
      topPill.appendChild(word("לסוף הדיון", function () { return sc.scrollHeight; }));
      document.body.appendChild(topPill);
      sc.addEventListener("scroll", function () { if (sc.scrollTop < 120 || sc.scrollHeight - sc.scrollTop - sc.clientHeight < 120) topPill.hidden = true; }, { passive: true });
    }
    topPill.hidden = false;
  }
  // writing boxes grow gently with the text, up to most of the screen (AUTO_GROW)
  // the publish form's quiet word count follows the writing (DRAFTS_LIST)
  if (DRAFTS_LIST) document.addEventListener("input", function (e) {
    var ta = e.target; if (!ta || !(ta.tagName === "TEXTAREA" || ta.rich) || !/^nt-body-/.test(ta.id || "")) return;
    var wc = document.getElementById("wc-" + ta.id); if (wc) wc.textContent = wordCount(ta.value);
  });
  if (AUTO_GROW) document.addEventListener("input", function (e) {
    var ta = e.target;
    if (!ta || ta.tagName !== "TEXTAREA" || !ta.closest || !ta.closest(".composer, .new-card") || ta.closest(".dock-panel")) return;
    ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight + 2, Math.round(window.innerHeight * .6)) + "px";
  });
  // inside a thread: a thin line at the top of the page that fills as one reads (LX_PROGRESS), and the thread's title
  // in a quiet glass strip once its heading has scrolled out of view (LX_STICKY)
  if (LX_PROGRESS || LX_STICKY) (function () {
    var sc = document.getElementById("scroller"), mainEl = document.getElementById("main");
    if (!sc || !mainEl) return;
    var bar = document.createElement("div"), prog = document.createElement("div"), ttl = document.createElement("div"), unr = document.createElement("div");
    bar.id = "lx-bar"; prog.className = "lx-prog"; ttl.className = "lx-ttl"; prog.setAttribute("aria-hidden", "true"); ttl.setAttribute("aria-hidden", "true");
    if (LX_STICKY) bar.appendChild(ttl);
    // the unread part (Moshe 18.11.2026): from where the first message not read yet stands, the line takes another colour, and the pointer
    // on that stretch says so. No mark of its own beside the messages
    unr.className = "lx-unr"; unr.hidden = true; unr.appendChild(document.createElement("span"));
    if (LX_PROGRESS) { bar.appendChild(prog); bar.appendChild(unr); }
    // "הבאה שלא נקראה" (Moshe 12.11.2026): a small pill at the strip's far end, "3 שלא נקראו · הבאה ↓", and the key n. It only moves the reader
    // down to the next unread message; the messages keep their order, by the time they were written
    var nx = document.createElement("button"); nx.type = "button"; nx.className = "lx-next"; nx.hidden = true; bar.appendChild(nx);
    var passed = {}, passedIn = null, ahead = [];
    function unreadAhead() {
      if (passedIn !== ui.thread) { passed = {}; passedIn = ui.thread; }
      var mid = sc.getBoundingClientRect().top + sc.clientHeight * .45;
      return [].slice.call(mainEl.querySelectorAll(".posts .post.unread, .article.unread")).filter(function (el) { return !passed[el.id] && el.getBoundingClientRect().top > mid; });
    }
    function nextUnread() {
      var el = ahead[0]; if (!el) return;
      passed[el.id] = true;
      var fold = el.querySelector(".body.folded"), pid = el.getAttribute("data-post");
      if (fold) { (ui.unfold = ui.unfold || {})[pid] = true; fold.classList.remove("folded"); var fm = el.querySelector(".fold-more"); if (fm) fm.remove(); }
      sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 58, behavior: STILL ? "auto" : "smooth" });
      el.classList.add("flash"); setTimeout(function () { el.classList.remove("flash"); }, 1400);
      update();
    }
    nx.addEventListener("click", nextUnread);
    document.addEventListener("keydown", function (e) {
      if (e.code !== "KeyN" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || nx.hidden || ui.modal) return;
      var tg = e.target || {}; if (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || "") || tg.isContentEditable) return;
      if (state && state.me && !myPref("keys")) return;
      e.preventDefault(); nextUnread();
    });
    sc.insertBefore(bar, sc.firstChild);
    function update() {
      var h2 = mainEl.querySelector(".thread-title h2");
      bar.classList.toggle("on", !!h2);
      ahead = h2 ? unreadAhead() : [];
      nx.hidden = !ahead.length; bar.classList.toggle("has-next", !!ahead.length);
      if (ahead.length) {
        var lbl = ahead.length === 1 ? "הודעה אחת שלא נקראה" : ahead.length + " הודעות שלא נקראו";
        if (nx.textContent !== lbl) { nx.textContent = lbl; nx.title = "מעבר להודעה הבאה שלא קראת (מקש n)"; }
        nx.style.left = (mainEl.getBoundingClientRect().left - bar.getBoundingClientRect().left + 10) + "px";
      }
      if (!h2) { bar.classList.remove("stuck"); unr.hidden = true; return; }
      var max = sc.scrollHeight - sc.clientHeight;
      var sr = sc.getBoundingClientRect(), hr = h2.getBoundingClientRect(), mr = mainEl.getBoundingClientRect(), br = bar.getBoundingClientRect();
      // the reading line stands upright at the outer (left) edge of the thread column and fills from the top down
      prog.style.setProperty("--p", (max > 0 ? Math.min(1, sc.scrollTop / max) : 0).toFixed(4));
      var pTop = sr.top + 18, pH = Math.max(80, sc.clientHeight - 36), pLeft = Math.max(6, mr.left - 16);
      prog.style.top = pTop + "px"; prog.style.height = pH + "px"; prog.style.left = pLeft + "px";
      // where the unread part starts on the line: the place in the scroll at which its first message reaches the reading line
      var un = [].slice.call(mainEl.querySelectorAll(".posts .post.unread, .article.unread")), u = 1;
      if (un.length && max > 0) u = Math.max(0, Math.min(1, (un[0].getBoundingClientRect().top - sr.top + sc.scrollTop - sc.clientHeight * .45) / max));
      prog.style.setProperty("--u", u.toFixed(4));
      unr.hidden = !(un.length && u < 1);
      if (!unr.hidden) {
        unr.style.top = (pTop + u * pH) + "px"; unr.style.height = Math.max(14, (1 - u) * pH) + "px"; unr.style.left = (pLeft - 5) + "px";
        var ul = un.length === 1 ? "מכאן הודעה שלא נקראה" : "מכאן הודעות שלא נקראו";   // no number: the pill above counts what is still ahead
        if (unr.firstChild.textContent !== ul) unr.firstChild.textContent = ul;
      }
      var stuck = hr.bottom < sr.top + 4;
      if (stuck) { ttl.textContent = h2.textContent; ttl.style.left = (mr.left - br.left) + "px"; ttl.style.width = mr.width + "px"; }
      bar.classList.toggle("stuck", stuck);
    }
    // scroll events already come once per frame, so the bar is updated right in them
    sc.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    new MutationObserver(update).observe(mainEl, { childList: true });
    // a message opened or closed in the tree, or one arriving live, changes what is ahead
    new MutationObserver(function () { if (ui.thread) update(); }).observe(mainEl, { childList: true, subtree: true });
  })();
  function brandName() { return FEATURES.kollelBrand ? T("site.brand") : "לדעת"; }
  // the site can be installed as an app (manifest.webmanifest); sw.js keeps the app's shell for use without a connection.
  // A new version (every upload) is looked for when the page comes back to the front and every half hour; once it took over, a page in
  // front offers a quiet "רענון" button (swOffer), and a page in the background reloads alone. Drafts are kept as they are typed (13.11.2026)
  // installing the site as an app on the computer (15.11.2026): the browser says when it can (beforeinstallprompt), and the button
  // in הגדרות אישיות › החשבון uses that moment (installApp). Inside the installed app, or where the browser cannot, there is no button
  var INSTALL_EVT = null;
  function appInstalled() { try { return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches; } catch (e) { return false; } }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); INSTALL_EVT = e; if (typeof ui !== "undefined" && ui && ui.space === "__settings") try { renderMain(); } catch (x) {} });
  window.addEventListener("appinstalled", function () { INSTALL_EVT = null; try { toast(phoneNow() ? "לדעת נוסף למסך הבית. אפשר לפתוח אותו מהסמל שלו." : "לדעת הותקן כאפליקציה. אפשר לפתוח אותו מסמל בשולחן העבודה או מתפריט ההתחלה."); if (ui && ui.space === "__settings") renderMain(); } catch (x) {} });
  // a phone (Moshe 14.12.2026, "הוספה למסך הבית"): Android offers it as on a computer; an iPhone never does, and is shown how, in Safari
  function phoneNow() { try { return matchMedia("(max-width: 760px)").matches || matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } }
  function iPhoneNow() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
  function installApp() { var e = INSTALL_EVT; if (!e) return; INSTALL_EVT = null; e.prompt(); e.userChoice.then(function () { try { renderMain(); } catch (x) {} }, function () {}); }
  var swAgain = null;   // set once the new-version card is shown: go() calls it, so a card put away with "אחר כך" returns on the next page
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    // Moshe 18.11.2026 (a member: the reload felt like signing in again): a page in front of the member never reloads by itself. A small
    // quiet slip of paper at the bottom right, "נוסף משהו חדש באתר" with "לרענן", waits for the member's click, like a gentle F5. A page in the background (hidden)
    // still loads the new version alone, when nothing is on its way to the database; one that goes to the background later does the same
    var swHad = !!navigator.serviceWorker.controller, swReload = false, swBtn = null;
    var swHidden = function () {
      if (!document.hidden) { swOffer(); return; }
      var busy = window.LADAAT_DB && window.LADAAT_DB.busy && window.LADAAT_DB.busy();
      if (!busy && !save.waiting) { location.reload(); return; }
      setTimeout(swHidden, 3000);
    };
    var swOffer = function () {
      if (swBtn || !document.body) return;
      // the quiet entry (Moshe 24.11.2026): the slip waits for a minute on the site, and stays away in a visit that already had a window
      // (05-render-top: ladaatCalmPopped); a newer version is simply loaded on the next visit
      var up = (window.performance && performance.now) ? performance.now() : 60000;
      if (up < 60000) { setTimeout(swOffer, 60000 - up + 200); return; }
      if (window.ladaatCalmPopped && window.ladaatCalmPopped()) return;
      // Moshe 18.11.2026: a small slip of paper at the bottom right, in the site's own language (a gold hairline, ❦, the display font), not a
      // widget: one quiet rise as it comes, nothing more. "אחר כך" puts it away until the next page change
      var rule = document.createElement("span"); rule.className = "vn-rule"; rule.setAttribute("aria-hidden", "true");
      var line = document.createElement("p"); line.className = "vn-line";
      var orn = document.createElement("span"); orn.className = "vn-orn"; orn.setAttribute("aria-hidden", "true"); orn.textContent = "❦\uFE0E";
      line.append(orn, "נוסף משהו חדש באתר");
      var sub = document.createElement("small"); sub.className = "vn-sub"; sub.textContent = "מה שכתבת נשמר.";
      var go1 = document.createElement("button"); go1.type = "button"; go1.className = "btn btn-main sm vn-go"; go1.textContent = "לרענן"; go1.title = "טעינת האתר מחדש, עם מה שנוסף";
      var later = document.createElement("button"); later.type = "button"; later.className = "vn-later"; later.textContent = "אחר כך";
      go1.addEventListener("click", function () { go1.disabled = true; location.reload(); });
      later.addEventListener("click", function () { swBtn.classList.add("away"); setTimeout(function () { if (swBtn.classList.contains("away")) swBtn.hidden = true; }, 260); });
      var acts = document.createElement("span"); acts.className = "vn-acts"; acts.append(go1, later);
      swBtn = document.createElement("div");
      swBtn.className = "ver-new"; swBtn.setAttribute("role", "status"); swBtn.setAttribute("aria-live", "polite");
      swBtn.append(rule, line, sub, acts);
      document.body.appendChild(swBtn);
      // the next page change brings it back, with its entrance once more
      swAgain = function () { if (!swBtn.hidden) return; swBtn.classList.remove("away"); swBtn.hidden = false; swBtn.style.animation = "none"; void swBtn.offsetWidth; swBtn.style.animation = ""; };
    };
    var swNew = function () {
      if (swReload || !swHad) return; swReload = true;
      document.addEventListener("visibilitychange", function () { if (document.hidden) setTimeout(swHidden, 1500); });
      if (document.hidden) setTimeout(swHidden, 1500); else swOffer();
    };
    navigator.serviceWorker.addEventListener("controllerchange", function () { if (swHad) swNew(); swHad = true; });
    window.addEventListener("load", function () {
      try {
        navigator.serviceWorker.register("sw.js").then(function (reg) {
          var look = function () { reg.update().catch(function () {}); };
          document.addEventListener("visibilitychange", function () { if (!document.hidden) look(); });
          setInterval(look, 30 * 60000);
        }).catch(function () {});
        // ביצועים (20.12.2026): the service worker keeps the fonts, the PDF viewer and the big icon for use without a network only after the member is in
        // and the page's own downloads have been quiet for 4 seconds (at the latest 3 minutes after the page opened), so they never share a slow line with the
        // first sign-in and the first read (sw.js keepMore)
        navigator.serviceWorker.ready.then(function (r) {
          var done = false, t = null, po = null, wait = null;
          var go = function () { if (done) return; done = true; clearTimeout(t); clearInterval(wait); try { if (po) po.disconnect(); } catch (x) {} try { if (r.active) r.active.postMessage({ type: "ladaat-keep-more" }); } catch (x) {} };
          var bump = function () { clearTimeout(t); t = setTimeout(go, 4000); };
          wait = setInterval(function () {
            if (!(state && state.me)) return;
            clearInterval(wait); wait = null;
            try { po = new PerformanceObserver(bump); po.observe({ type: "resource" }); } catch (x) {}
            bump();
          }, 500);
          setTimeout(go, 180000);
        }).catch(function () {});
      } catch (e) {}
    });
  }

  var AI = "ai";
  // reaction keys stay as stored; each is drawn as a quiet outline icon with a name
  var EMOJI = ["👍", "🙏", "💡", "❤️", "😮", "💪"];
  var REACT = {
    "👍": { icon: "like", label: "לייק" },
    "💪": { icon: "strength", label: "בריונות" },
    "🙏": { icon: "star", label: "יישר כח" },
    "💡": { icon: "bulb", label: "חידוש" },
    "❤️": { icon: "check", label: "מסכים" },
    "😮": { icon: "search", label: "צריך עיון" }
  };
  // the chat has its own, everyday set of reactions
  var CHAT_EMOJI = ["👍", "😊", "😮", "😢", "🤝", "💪"];
  var CHAT_REACT = {
    "👍": { icon: "like", label: "לייק" },
    "💪": { icon: "strength", label: "בריונות" },
    "😊": { icon: "smile", label: "חיוך" },
    "😮": { icon: "wow", label: "וואו" },
    "😢": { icon: "sad", label: "עצוב" },
    "🤝": { icon: "shake", label: "ישר-כוח" }
  };
  function reactInfo(e) { return CHAT_REACT[e] || REACT[e] || { icon: "like", label: "סימון" }; }
  function reactName(e) { return REACT[e] ? "״" + REACT[e].label + "״" : CHAT_REACT[e] ? "״" + CHAT_REACT[e].label + "״" : "לייק"; }
  var ICONS = {
    // עוזר AI in the side bar (Moshe 24.11.2026, the site review, item 7: "ניצוץ"): four rays, and a small spark beside them
    // ספריית הבירורים (Moshe 20.12.2026): three books on a shelf, the last one leaning, one thin line
    shelf: "M3.5 20.5h17M3.8 20.5v-11h3.1v11M8.2 20.5v-15h3.1v15M14.2 20.3l3-.8-2.6-9.6-3 .8z",
    spark: "M12 4c.7 4.4 2.6 6.3 7 7-4.4.7-6.3 2.6-7 7-.7-4.4-2.6-6.3-7-7 4.4-.7 6.3-2.6 7-7zM19 3v3.4M17.3 4.7h3.4",
    wander: "M5 19c2-1 3-3 4-5s3-3 5-3 4-2 5-5M4.2 19a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0M18.2 6a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0",
    mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6",
    textlines: "M5 7h14M5 12h14M5 17h9",
    like: "M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3zm0 0l3.6-6.4A1.6 1.6 0 0 1 13.5 4.6L12.8 9H18a2 2 0 0 1 2 2.3l-1.2 6.9A2 2 0 0 1 16.8 20H7",
    // flexed biceps, from lucide (ISC license), the three strokes joined into one path
    strength: "M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1M15 14a5 5 0 0 0-7.584 2M9.964 6.825C8.019 7.977 9.5 13 8 15",
    star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
    bulb: "M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z",
    check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l2.7 2.7L16.2 9.6",
    search: "M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20.5 20.5l-5-5",
    reply: "M9.5 14.5L4.5 9.5l5-5M4.5 9.5H14a6 6 0 0 1 6 6v4",
    quote: "M5 17c2.5-1 3.5-3 3.5-6V7H4.5v4.5H8M14 17c2.5-1 3.5-3 3.5-6V7h-4v4.5H17",
    link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
    // chat reactions, drawn as outline faces
    smile: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9.8v.4M15 9.8v.4M8.2 14c1 1.5 2.3 2.2 3.8 2.2s2.8-.7 3.8-2.2",
    wow: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9.6v.6M15 9.6v.6M12 13.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z",
    sad: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9.8v.4M15 9.8v.4M8.4 16.4c1-1.3 2.2-1.9 3.6-1.9s2.6.6 3.6 1.9",
    shake: "M11 17l2 2a1 1 0 1 0 3-3M14 14l2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4M21 3l1 11h-2M3 3L2 14l6.5 6.5a1 1 0 1 0 3-3M3 4h8",
    copy: "M9 9h10v11H9zM5 15V4h10",
    totop: "M6 4h12M12 20V8M7 13l5-5 5 5",
    tobottom: "M6 20h12M12 4v12M7 11l5 5 5-5",
    tick: "M5 12.5l4.5 4.5L19 7.5",
    // the chat's send key (Moshe chose it, 13.11.2026): the paper plane of lucide ("send", ISC license), mirrored so it flies left, the way a message goes in Hebrew
    send: "M9.46 21.69a.5.5 0 0 1-.94-.03l-6.5-19a.5.5 0 0 1 .64-.63l19 6.5a.5.5 0 0 1 .02.93l-7.93 3.18a2 2 0 0 0-1.11 1.11zM2.15 2.15l10.94 10.94",
    tick2: "M1.5 12.5l4.5 4.5L15.5 7.5M9.5 14.5l2.5 2.5L22 7.5",
    download: "M12 4v11M7 11l5 5 5-5M5 20h14",
    forward: "M14.5 4.5l5 5-5 5M19.5 9.5H10a6 6 0 0 0-6 6v4",
    unread: "M4 6h16v12H4zM4 7l8 6 8-6",
    // the same envelope with its corner left open for a small ring: "not read yet"
    unreadDot: "M15 6H4v12h16v-7M4 7l8 6 4.2-3.1M19.5 3.2a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8z",
    pin: "M9 4h6l-1 5 3 3H7l3-3zM12 12v8",
    edit: "M15 4.5l4.5 4.5L9 19.5H4.5V15z",
    trash: "M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13",
    plus: "M12 5v14M5 12h14",
    more: "M6 12h.01M12 12h.01M18 12h.01",
    chat: "M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z",
    cal: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 3.5v4M16 3.5v4",
    eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    // the format toolbar: a heading (a tall stroke over a shorter line), a list (three lines with their points), a note on a word (a word with a small speech mark above)
    fmtHeading: "M5 6h14M12 6v12M8.5 18h7",
    fmtList: "M4.5 7h10M4.5 12h10M4.5 17h10M19 7h.01M19 12h.01M19 17h.01",
    fmtNote: "M4 19h10M4 15h7M13.5 4.5h6.5v6h-3.2L14.5 13v-2.5h-1z",
    eyeOff: "M4 4l16 16M10.2 5.7A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a15.6 15.6 0 0 1-2.9 3.6M6.7 7.3C4 9 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.3-.5 4.6-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2",
    msgs: "M4 5h16v11H9l-5 4z",
    close: "M6 6l12 12M18 6L6 18",
    down: "M6 9.5l6 6 6-6",
    next: "M9 6l6 6-6 6",
    bookmark: "M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z",
    later: "M7 3.5h10M7 20.5h10M8 3.5c0 4.5 4 5.5 4 8.5s-4 4-4 8.5M16 3.5c0 4.5-4 5.5-4 8.5s4 4 4 8.5",
    book: "M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5zM12 6v13.5",
    clip: "M15.5 7.5l-6.4 6.4a2 2 0 0 0 2.8 2.8l6.7-6.7a4 4 0 0 0-5.7-5.7L6.2 11a6 6 0 0 0 8.5 8.5l5-5",
    chart: "M5 20V11M12 20V5M19 20v-7M3.5 20h17",
    prev: "M15 6l-6 6 6 6",
    bell: "M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14zM10 21a2.2 2.2 0 0 0 4 0",
    expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
    shrink: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
    print: "M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z",
    // the management (Moshe 12.11.2026): three fine sliders with their knobs, in place of the gear
    gear: "M4 8h10M18 8h2M16 6.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2zM4 16h2M10 16h10M8 14.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z",
    // the guide: a question mark in a ring, so it is not the book of "חברותא"
    guide: "M12 22V2.5M12 4.5h6.5L21 7.5l-2.5 3H12M12 12.5H5.5L3 15.5l2.5 3H12",   // a signpost, "showing the way" (Moshe chose it, 19.11.2026)
    // the sidebar's places (Moshe 12.11.2026, one family of thin line icons in place of the mixed signs)
    home: "M4 11l8-6 8 6v8.5H4zM10 19.5V14h4v5.5",
    lock: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3",
    ring: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    // "השראות" (Moshe chose it 16.11.2026, from the AI-team icon contest, Gemini Flash): a sprout rising from a line of writing
    feather: "M4 19.5h16M12 19.5V11M12 11c0-3.5 2.5-6.5 6-6.5 0 3.5-3 6.5-6 6.5zM12 14c0-2.5-2-4.5-4.5-4.5 0 2.5 2 4.5 4.5 4.5z",
    people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-3.5 3.2-5.5 6.5-5.5s6 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c2 .7 3.3 2.5 3.6 5.2",
    // "דיווח על תקלה" (Moshe approved the mockup, 18.11.2026): a small flag on its pole
    flag: "M6.5 21V3.5M6.5 5c2-1.2 4-1.2 6 0s4 1.2 5.5 0v7c-1.5 1.2-3.5 1.2-5.5 0s-4-1.2-6 0"
  };
  function icon(name, cls) {
    var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ic" + (cls ? " " + cls : "")); s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS(NS, "path"); p.setAttribute("d", ICONS[name] || ""); s.appendChild(p);
    return s;
  }
  var DAY = 86400000;

