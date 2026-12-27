  // ---------- what's new ----------
  // titled: the discussion's name leads the row in the display face (the home page's recent discussions, Moshe 12.11.2026)
  function feedRow(x, extra, titled) {
    var isNewItem = isNew(x.p, x.key);
    titled = titled && !!x.t;
    return h("li", null, h("button", { class: "feed-row" + (titled ? " titled" : ""), type: "button", onclick: function () { go(x.s.id, x.t ? x.t.id : null, x.p.id); } },
      avatar(x.p.author),
      h("span", { class: "t" },
        titled ? h("span", { class: "fr-title", text: x.t.title }) : null,
        h("span", { class: "row", style: "gap:6px" },
          h("b", { text: user(x.p.author).name }),
          isNewItem ? h("span", { class: "new-chip", text: "חדש" }) : x.t && beforeJoin(x.t) ? h("span", { class: "before-chip" }, h("span", { class: "bj-ring", "aria-hidden": "true" }), "מלפני שבאת") : null,
          extra && awaitingMe(x) ? h("span", { class: "wait-chip", text: "ממתין לתשובה שלך" }) : null),
        h("span", { class: "where" }, x.t && PRIV_LOOK !== 3 ? privMark(x.s) : null, (x.t && !titled ? x.t.title + " · " : "") + spaceTitle(x.s) + " · " + ago(x.p.ts), x.t && PRIV_LOOK === 3 ? privMark(x.s) : null),
        isBlocked(x.p.author) ? h("span", { class: "where", text: "הודעה מחבר שחסמת" }) : bodyEl(snippet(x.p.text, 220)))));
  }

  // ---------- the guided tour: a short walk over the main parts of the site, on the first visit ----------
  // each step points at one thing on the screen; a step with `at` first opens the page it shows
  function tourThread() { var t = visibleThreads().filter(function (x) { return x.spaceId === "general" && x.kind !== "article"; }).sort(function (a, b) { return lastTs(b) - lastTs(a); })[0]; return t; }
  var TOUR = [
    { sel: null, at: "home", title: "ברוך הבא ל״לדעת״", text: function () { return T("home.about") + " נעבור יחד על האתר בכמה צעדים קצרים. בכל רגע אפשר ללחוץ ״דילוג״, ולחזור לסיור דרך ״מדריך לאתר״ בסרגל הימני."; } },
    { sel: "#topnav", title: "שלושת החלקים של האתר", text: function () { return navOn() ? S("״הדף האישי״: מה שחדש אצלך מכל המקומות. ״בית המדרש״: כל הכתיבה במקום אחד, בלשוניות: הכול, דיונים, מאמרים והשראות. ״סיומים״: סיומים בבית המדרש, ואפשר לאשר הגעה.") : S("״פורום״: דיונים פתוחים לכל החברים. ״מאמרים ודיונים״: מאמרים ארוכים שחברי בית המדרש דנים בהם. ״סיומים״: סיומים בבית המדרש, ואפשר לאשר הגעה."); } },
    { sel: ".brand-box .brand", title: "חזרה לדף הבית", text: S("לחיצה על השם ״לדעת״ מחזירה תמיד לדף הבית. שם רואים מה חדש: מי תייג אותך, מי ענה לך ואילו סיומים קרובים.") },
    { sel: ".panel.await", at: "home", when: function () { return !!ui.awaitShown; }, title: "ממתין לתשובתך", text: "בראש דף הבית: מי שתייג אותך או ענה לך, ועוד לא השבת לו. ״השב״ פותח את התגובה ישר בדיון. מעל הרשימה, שורה קצרה על השבוע שלך." },
    { sel: ".side-circles", when: function () { return circlesOn(); }, title: "החבר'ה שלי", text: "קבוצה קבועה משלך, עם פורום וצ'אט שרק חבריה רואים. ״קבוצה חדשה״ בסרגל הצד פותחת אחת, והחברים שבה באים קודם ברשימות." },
    { sel: "#bellslot", title: "התראות", text: "המספר על הפעמון מראה כמה דברים חדשים נוגעים אליך: מישהו תייג אותך, ענה לך, סימן לייק או הזמין אותך. לחיצה על התראה מובילה ישר למקום." },
    { sel: "#searchbtn", title: "חיפוש", text: "לחיצה כאן פותחת חיפוש. אפשר לחפש מילה, שם של ספר או נושא, בכל הדיונים שאתה רשאי לראות." },
    { sel: "#pub", title: "כתיבה חדשה", text: function () { return navOn() ? "הכפתור הזה פותח כתיבה לכל דבר. בוחרים באריח לאן זה הולך: בית המדרש, הצ'אט, פורום פרטי, צ'אט פרטי, השראות (משפט קצר שנגע בך, עם מקורו) או נושא. אחר כך כותבים, ובבית המדרש ובפורום פרטי בוחרים גם אם זה דיון או מאמר." : "לחיצה כאן פותחת עמוד כתיבה. כותבים כותרת ותוכן, בוחרים נושא (למשל הלכה או מחשבה) ומפרסמים."; } },
    { sel: "#side", title: "הסרגל הימני", text: function () { return navOn() ? "כאן החלקים האישיים שלך: החבר׳ה שלי, שיחות ופורומים פרטיים ונושאים, ובשוליים ״בית המדרש במבט״, קרדיטים, מדריך לאתר ופנייה להנהלה." : "כאן נמצאים: נושאים, הפורומים והשיחות הפרטיים שלך, חברותא, רשימת החברים, קרדיטים, מדריך לאתר ופנייה להנהלה."; } },
    { sel: function () { return sideItems(["לא נקראו", "השראות"]); }, when: function () { return INSP_PAGE; }, title: "לא נקראו והשראות", text: "״לא נקראו״ אוסף כל מה שעוד לא קראת, לפי דיון. ״השראות״ הוא מקום למשפטים קצרים ולקריאה איטית, ובראשו משפט שמתחלף בכל ביקור." },
    { sel: "#main .wq-strip", at: "home", when: function () { return weekQuestions().length > 0; }, title: "שאלת השבוע", text: "שאלה פתוחה שחבר בחר להציג השבוע. לחיצה עליה מובילה לדיון, ואפשר להצטרף אליו." },
    { sel: "#main .post .acts", at: "thread", title: "תגובה להודעה", text: "מתחת לכל הודעה: ״השב״ כדי לענות לה, ״ציטוט״ כדי לצטט ממנה, ו״לייק״. עמידה עם העכבר על הלייק פותחת עוד סימונים: יישר כח, חידוש, מסכים, צריך עיון." },
    { sel: "#main .th-more-btn", at: "thread", title: "אפשרויות הדיון", text: "הכפתור ״⋯״ בראש הדיון: חיפוש בשרשור, עץ הדיון או קריאה רציפה, סימון כלא נקרא, ייצוא ל-HTML, הדפסה או PDF, ומחיקה כשמותר. בהודעה עצמה, ״⋯״ מאפשר לערוך או למחוק את שלך, ולסמן כלא נקרא הודעה של אחרים." },
    { sel: "#main .composer .more-toggle", at: "thread", title: "⋯ עוד", text: "האפשרויות הנוספות מחכות כאן, כדי שהכתיבה תישאר פשוטה. בתגובה: ״מחשבה בתהליך״, אם עוד לא גמור אצלך. בכתיבה חדשה: סוג הכתיבה, ״מאחורי החידוש״, ״שבעים פנים״, ״איך זה נוגע בי״ ושיתוף הטיוטה עם חבר." },
    { sel: "#main .thread-title", at: "thread", title: "קריאה", text: "בהודעה ארוכה או במאמר, סימון משפט מציע ״הערה בשוליים״. ״הבאה שלא נקראה״ (או המקש n) קופצת להודעה הבאה שלא קראת. בסוף הדיון מופיעים ״דיונים קרובים״." },
    { sel: "#main .composer .fmt-bar", at: "thread", when: function () { return RICH_EDITOR; }, title: "עיצוב הטקסט", text: "שורת הכלים מדגישה, מטה, מוסיפה כותרת, רשימה, ציטוט וקישור, ו״הערה על מילה״ ו״הסתרה״. הטקסט מוצג כפי שיופיע, וקיצורים כמו Ctrl+B עובדים." },
    { sel: "#main .composer .tools-row", at: "thread", title: "מקור, קובץ, הקלטה וסקר", text: "בתיבת הכתיבה: ״הוספת מקור״ מצרפת מקור עם קישור לפתיחתו. ״צירוף קובץ״ מוסיפה תמונה או PDF. המיקרופון מקליט הודעה קולית עד חמש דקות. ״סקר״ פותח שאלה עם כמה תשובות, והחברים בוחרים." },
    { sel: "#main .ai-toggle", at: "thread", title: "עוזר ה-AI", text: "העוזר עונה על שאלות על הדיון, מסכם דיון ארוך, ויכול גם לכתוב בשרשור לבקשתך. הוא לא מתערב מעצמו, רק כשמבקשים ממנו." },
    { sel: "#side .nav-credits", title: "קרדיטים לעוזר", text: "כל שימוש בעוזר עולה כמה קרדיטים. כאן רואים כמה נשארו לך וקונים עוד. המחיר הוא מחיר העלות בלבד, בלי רווח." },
    { sel: "#dock .fab", title: "צ'אט בית המדרש", text: "שיחה פתוחה לכל החברים, בחלון קטן בפינה. לחיצה פותחת אותו, ולחיצה נוספת על אותו כפתור, או על ״סגירה״, סוגרת אותו. שיחה פרטית אפשר לפתוח באותה חלונית, ב״פתיחה בצד״, ולהמשיך לגלוש. בצ׳אט, עמידה על הודעה של חבר מציגה שורת סימונים מהירים, ובשיחה עם חבר אחד שני סימנים אומרים שההודעה נקראה." },
    { sel: function () { return otherOnline(); }, when: function () { return !!otherOnline(); }, title: "מי באתר עכשיו", text: "נקודה ליד שם של חבר מראה שהוא באתר ברגע זה. עמידה על השם פותחת כרטיס קטן עליו, עם כפתור לשיחה פרטית." },
    // the flag only pointed at: the tour never opens it (Moshe 25.11.2026: "תוסיף הסבר על הדגל")
    { sel: ".bug-flag:not([hidden])", title: "דיווח על תקלה", text: "משהו לא עובד? לוחצים על הדגל הזה, מסמנים על המסך את המקום (בלחיצה) או אזור (בגרירה), וכותבים במשפט מה קרה. הדיווח מגיע ישר להנהלה, עם צילום של מה שסימנת." },
    { sel: "#mebtn", title: "הפרופיל שלך", text: "כאן כותבים כמה מילים על עצמך ומה אתה לומד כעת. ב״הגדרות אישיות״ בוחרים אילו מיילים לקבל ובאיזו תדירות." },
    { sel: function () { return [].slice.call(document.querySelectorAll("#main .prefs-panel .pref")).filter(function (l) { return /תצוגה שקטה/.test(l.textContent); })[0] || null; }, at: "settings", title: "תצוגה שקטה", text: "בהגדרות האישיות אפשר לבחור ״תצוגה שקטה״: בלי תמונות, כמעט בלי זהב, ועם מעט תנועה." },
    { sel: "#desk-panel", at: "settings", when: function () { return LIVE && deskSupported(); }, title: "התראות בדפדפן", text: "מתג אחד כאן מאפשר התראה על המסך כשמגיבים לך, מתייגים אותך או כותבים לך בשיחה פרטית, כשהאתר פתוח בלשונית ברקע. ההרשאה נשאלת רק כאן, ואין התראות בשבת ובחג." },
    { sel: "#pw-panel", at: "settings", when: function () { return LIVE; }, title: "סיסמה ויציאה", text: "כאן בוחרים סיסמה חדשה. מי ששכח סיסמה לוחץ ״שכחתי סיסמה״ בדף הכניסה, ומקבל מייל עם קישור. ״יציאה מהחשבון״ נמצאת בסוף ההגדרות, ורצוי להשתמש בה במחשב משותף." },
    { sel: null, at: "home", title: "זהו, אפשר להתחיל", text: "בפעם הראשונה שתיכנס לכל חלק באתר יקפוץ טיפ קצר שמסביר אותו. כל ההסברים נמצאים גם ב״מדריך לאתר״. לימוד מועיל." }
  ];
  // another member who is on the site now (never the member's own seal in the top bar)
  function otherOnline() {
    return [].slice.call(document.querySelectorAll("[data-pres].on")).filter(function (e) { return e.getAttribute("data-pres") !== String(state.me) && !e.closest("#mebtn, .top"); })[0] || null;
  }
  // the sidebar's own items, found by their names (the sidebar draws them without ids)
  function sideItems(names) {
    return [].slice.call(document.querySelectorAll("#side .navitem")).filter(function (b) { var n = b.querySelector(".nm"); return n && names.indexOf(n.textContent.trim()) !== -1; });
  }
  // what a stop lights: one element, or several (their joint box); none when it is not on the screen now
  function tourTargets(step) {
    var t = typeof step.sel === "function" ? step.sel() : step.sel ? document.querySelector(step.sel) : null;
    var list = (Array.isArray(t) ? t : t ? [t] : []).filter(function (e) { var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; });
    return list;
  }
  function tourBox(list) {
    if (!list.length) return null;
    var l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    list.forEach(function (e) { var x = e.getBoundingClientRect(); l = Math.min(l, x.left); t = Math.min(t, x.top); r = Math.max(r, x.right); b = Math.max(b, x.bottom); });
    return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
  }
  // the steps that fit this member and this site now (a step with `when` shows only while it returns true)
  // decided once, when the tour starts, so the steps do not shift under the member
  function tourSteps() { if (!ui.tourList || ui.tour === 0) ui.tourList = TOUR.filter(function (s) { return !s.when || s.when(); }); return ui.tourList; }
  // open the page a step talks about, without adding the tour's moves to the back arrows
  function tourGo(step) {
    var moved = false;
    if (step.at === "settings" && ui.space !== "__settings") { go("__settings", null, null, true); moved = true; }
    if (step.at === "home" && ui.space !== "__home") { go("__home", null, null, true); moved = true; }
    if (step.at === "thread") { var t = tourThread(); if (t && ui.thread !== t.id) { go(t.spaceId, t.id, null, true); moved = true; } }
    // go() scrolls after drawing, so measure again once the page has settled
    if (moved) setTimeout(renderTour, 80);
    return moved;
  }
  // put an element exactly over a box on the screen, correcting for any zoom or offset of the page
  function placeOver(el, x, y, w, hgt) {
    el.style.left = x + "px"; el.style.top = y + "px"; if (w != null) { el.style.width = w + "px"; el.style.height = hgt + "px"; }
    var b = el.getBoundingClientRect();
    var kx = w != null && b.width ? w / b.width : 1, ky = w != null && b.height ? hgt / b.height : 1;
    if (Math.abs(kx - 1) > .01 || Math.abs(ky - 1) > .01) { el.style.width = w * kx + "px"; el.style.height = hgt * ky + "px"; el.style.left = x * kx + "px"; el.style.top = y * ky + "px"; b = el.getBoundingClientRect(); }
    var dx = x - b.left, dy = y - b.top;
    if (Math.abs(dx) > .5 || Math.abs(dy) > .5) { el.style.left = parseFloat(el.style.left) + dx * kx + "px"; el.style.top = parseFloat(el.style.top) + dy * ky + "px"; }
  }
  // the demo site's small invitation to the guided tour
  function tourAskModal() {
    return h("div", { class: "modal tour-ask" },
      h("h3", { text: "תרצה סיור באתר?" }),
      h("p", { class: "sub", text: "סיור קצר מראה את חלקי האתר העיקריים, צעד אחר צעד." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "לא תודה"),
        h("button", { class: "btn", type: "button", onclick: function () { closeModal(); go("__home"); setTimeout(function () { ui.tour = 0; renderTour(); }, 320); } }, "כן, בבקשה")));
  }
  function endTour() { if (tourFollowOff) tourFollowOff(); ui.tour = null; (state.toured = state.toured || {})[state.me] = true; save(); renderTour(); render(); }
  // the tour layer stays on screen between steps: the light glides from one place to the next,
  // the page scrolls smoothly when it has to, and the card fades its words in place
  var tourSeq = 0, tourOwnScroll = false;
  function tourMap() {
    // how page pixels map to the layer's fixed coordinates (they differ when the page is zoomed)
    var p = h("div", { style: "position:fixed;left:0;top:0;width:100px;height:100px;visibility:hidden;pointer-events:none" });
    document.body.appendChild(p); var b = p.getBoundingClientRect(); p.remove();
    var k = b.width ? 100 / b.width : 1;
    return function (x, y) { return [(x - b.left) * k, (y - b.top) * k, k]; };
  }
  function waitScroll(el, done) {
    // wait until the target has stopped moving (the smooth scroll has come to rest), then go on
    var first = el.getBoundingClientRect().top, last = first, still = 0, moved = false, start = performance.now();
    (function tick() {
      var y = el.getBoundingClientRect().top;
      if (Math.abs(y - first) > 1) moved = true;
      still = Math.abs(y - last) < .5 ? still + 1 : 0; last = y;
      var waited = performance.now() - start;
      if ((moved || waited > 350) && still >= 5 || waited > 1500) done(); else setTimeout(tick, 16);
    })();
  }
  // where the card stands: beside a thing in the sidebar (on the page's side of it), or anything tall; under the top bar; else below it,
  // or above it when there is no room below; and if it would still cover the lit part, beside it on the roomier side
  function tourCardPlace(r, cw, ch, vw, vh, target) {
    // (never at the very left edge, where the flag "דיווח על תקלה" stands above the tour: a press on "הבא" there opened the flag's
    // marking instead, and the tour was stuck behind it; Moshe 25.11.2026)
    var gap = 18, clampX = function (x) { return Math.min(Math.max(44, x), vw - cw - 12); }, clampY = function (y) { return Math.min(Math.max(12, y), vh - ch - 12); };
    var beside = function () {
      var leftRoom = r.left - gap - 12, rightRoom = vw - r.right - gap - 12;
      var x = leftRoom >= cw || leftRoom >= rightRoom ? r.left - gap - cw : r.right + gap;
      return [clampX(x), clampY(r.top + r.height / 2 - ch / 2)];
    };
    if ((target && target.closest("#side")) || r.height > vh * .6) return beside();
    var x = clampX(r.left + r.width / 2 - cw / 2);
    // (a thing beyond the window, above or below it, never takes the card out with it: the card stays inside, with "הבא")
    if (r.bottom + gap + ch <= vh - 12) return [x, clampY(r.bottom + gap)];
    if (r.top - gap - ch >= 12) return [x, clampY(r.top - gap - ch)];
    return beside();
  }
  // while a stop is open, the light and the card follow the page if it scrolls or the window changes size
  var tourFollowOff = null;
  function tourFollow(step, targets, spot, card, pad) {
    if (tourFollowOff) tourFollowOff();
    if (!targets.length) { tourFollowOff = null; return; }
    var queued = false;
    function again() {
      if (queued) return; queued = true;
      requestAnimationFrame(function () {
        queued = false;
        if (!document.body.contains(card) || ui.tour == null) { if (tourFollowOff) tourFollowOff(); return; }
        var r = tourBox(targets.filter(function (e) { return document.body.contains(e); }));
        if (!r || !r.width) return;
        var map = tourMap(), vw = window.innerWidth, vh = window.innerHeight, a = map(r.left - pad, r.top - pad);
        spot.style.left = a[0] + "px"; spot.style.top = a[1] + "px"; spot.style.width = (r.width + pad * 2) * a[2] + "px"; spot.style.height = (r.height + pad * 2) * a[2] + "px";
        var cb = card.getBoundingClientRect(), p = tourCardPlace(r, cb.width, cb.height, vw, vh, targets[0]), c = map(p[0], p[1]);
        card.style.left = c[0] + "px"; card.style.top = c[1] + "px";
      });
    }
    window.addEventListener("scroll", again, true); window.addEventListener("resize", again);
    tourFollowOff = function () { window.removeEventListener("scroll", again, true); window.removeEventListener("resize", again); tourFollowOff = null; };
  }
  function renderTour() {
    var layer = document.getElementById("tour");
    if (ui.tour == null || !state.me) { if (layer) dropOut(layer); return; }
    var i = ui.tour, STEPS = tourSteps(), step = STEPS[i], seq = ++tourSeq;
    if (!layer) {
      layer = h("div", { id: "tour", class: "tour" }, h("div", { class: "tour-spot is-center" }), h("div", { class: "tour-card", role: "dialog", "aria-modal": "true" }));
      document.body.appendChild(layer);
    }
    var spot = layer.querySelector(".tour-spot"), card = layer.querySelector(".tour-card");
    // going on in the tour puts away the flag's marking, if it was opened meanwhile (37-bug-flag.js); a report being written stays
    if (typeof bf !== "undefined" && bf && bf.step === "pick") bfReset();
    card.classList.add("fading");
    if (tourGo(step)) return;   // the page changed; it draws the tour again once it has settled
    var targets = tourTargets(step), target = targets[0] || null;
    // a stop's thing inside a closed section (״מתקדם״ in the personal settings, <details>) has a size but is not drawn, and could not be
    // scrolled to: the card stood off the screen and the tour was stuck (Moshe 25.11.2026, "תצוגה שקטה" in a window 559 px high). The
    // section is opened first, as the member would open it (and stays open, ui.prefsAdv)
    targets.forEach(function (e) {
      for (var d = e.closest("details:not([open])"); d; d = d.parentElement && d.parentElement.closest("details:not([open])")) { d.open = true; if (d.classList.contains("prefs-adv")) ui.prefsAdv = true; }
    });
    // a stop whose thing is not on the screen now (a switch is off, or this member has none of it) is passed over, in the direction of travel
    if (step.sel && !target) {
      var nx = i + (ui.tourBack ? -1 : 1);
      if (nx >= 0 && nx < STEPS.length) { ui.tour = nx; renderTour(); return; }
    }
    var needScroll = false;
    if (target) {
      var tr = tourBox(targets), vh0 = window.innerHeight;
      var fixedPart = target.closest(".top, #dock") || target.id === "side";
      needScroll = !fixedPart && (tr.top < 70 || tr.bottom > vh0 - 20) && tr.height < vh0 * .8;
      if (needScroll) {
        tourOwnScroll = true;
        if (target.closest("#side")) { target.scrollIntoView({ behavior: "auto", block: "nearest" }); needScroll = false; }
        else target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
    (needScroll ? function (f) { waitScroll(target, f); } : function (f) { f(); })(function () {
      tourOwnScroll = false;
      if (seq !== tourSeq || ui.tour !== i) return;
      var map = tourMap(), pad = 6, vw = window.innerWidth, vh = window.innerHeight;
      var r = tourBox(targets);
      if (r && (!r.width || !r.height)) r = null;
      // the light: around the target, or shrunk to a point in the middle for the opening and closing words
      var box = r ? [r.left - pad, r.top - pad, r.width + pad * 2, r.height + pad * 2] : [vw / 2, vh / 2, 0, 0];
      var a = map(box[0], box[1]);
      spot.classList.toggle("is-center", !r);
      spot.style.left = a[0] + "px"; spot.style.top = a[1] + "px"; spot.style.width = box[2] * a[2] + "px"; spot.style.height = box[3] * a[2] + "px";
      // the card's words
      card.setAttribute("aria-label", step.title);
      card.replaceChildren(
        h("span", { class: "tour-step", text: (i + 1) + " מתוך " + STEPS.length }),
        h("h3", { text: step.title }),
        h("p", { text: typeof step.text === "function" ? step.text() : step.text }),
        h("div", { class: "tour-dots", "aria-hidden": "true" }, STEPS.map(function (_, j) { return h("span", { class: j === i ? "on" : "" }); })),
        h("div", { class: "row" },
          i < STEPS.length - 1 ? h("button", { class: "act", type: "button", onclick: endTour }, "דילוג") : null,
          h("span", { class: "spacer" }),
          i > 0 ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.tourBack = true; ui.tour = i - 1; renderTour(); } }, "הקודם") : null,
          h("button", { class: "btn sm", type: "button", onclick: function () { ui.tourBack = false; if (i < STEPS.length - 1) { ui.tour = i + 1; renderTour(); } else endTour(); } }, i < STEPS.length - 1 ? "הבא" : "סיום")));
      // the card sits below the highlighted part, or above it when there is no room, and inside the window
      var cb = card.getBoundingClientRect(), cw = cb.width, ch = cb.height, top, left;
      if (r) {
        var pos = tourCardPlace(r, cw, ch, vw, vh, target);
        top = pos[1]; left = pos[0];
      } else { top = vh / 2 - ch / 2; left = vw / 2 - cw / 2; }
      var c = map(left, top);
      card.style.left = c[0] + "px"; card.style.top = c[1] + "px";
      card.classList.remove("fading");
      tourFollow(step, targets, spot, card, pad);
      var focusBtn = card.querySelector(".btn:last-child"); if (focusBtn) focusBtn.focus({ preventScroll: true });
    });
  }
  // ---------- tips: the first time a member reaches each part of the site, a short note explains it ----------
  var TIPS = [
    { key: "thread", when: function () { return !!ui.thread; }, sel: "#main .th-more-btn", title: "קריאה רציפה או עץ הדיון",
      text: "השרשור נפתח בקריאה רציפה, לפי סדר הזמן. ב״⋯״ שבראש הדיון אפשר לעבור ל״עץ הדיון״, שמראה מי ענה למי, ולחפש בשרשור. ״מעקב״ שולח לך התראה על כל תגובה חדשה." },
    { key: "chat", when: function () { var s = space(ui.space); return !!s && s.kind === "chat"; }, sel: "#main .chat-panel .composer", title: "איך כותבים בצ'אט",
      text: "איך שולחים מהמקלדת כתוב ב״מדריך לאתר״, תחת ״כתיבה ושליחה״. עמידה עם העכבר על הודעה מציגה: השב, ציטוט ולייק. בהודעה שלך יש גם עריכה ומחיקה (בכפתור ⋯)." },
    { key: "events", when: function () { return ui.space === "__events"; }, sel: "#main .head", title: S("סיומים"),
      text: S("כל סיום מופיע עם התאריך העברי, השעה והמקום. לחיצה על ״מגיע״ מאשרת הגעה, וכולם רואים מי מגיע. אפשר גם לפתוח סיום חדש.") },
    { key: "chavruta", when: function () { return ui.space === "__chavruta"; }, sel: "#main .head", title: "לוח החברותא",
      text: "כאן מחפשים חברותא. כותבים מה רוצים ללמוד, מתי ובאיזה סגנון, ומי שמתאים לו פונה אליך בשיחה פרטית." },
    { key: "articles", when: function () { return ui.space === "__articles"; }, sel: "#main .head", title: "מאמרים לדיון",
      text: "מאמר הוא טקסט ארוך שחברי בית המדרש דנים בו מתחתיו. לחיצה על מאמר פותחת אותו עם הדיון שלו." },
    { key: "publish", when: function () { return ui.space === "__publish"; }, sel: "#main .composer", title: "כתיבה ופרסום",
      text: function () { return navOn() ? "קודם בוחרים לאן זה הולך, באחד האריחים למעלה, ואז כותבים. הטיוטה נשמרת לבד, גם אם יוצאים באמצע." : "בוחרים אם זה מאמר או דיון, כותבים כותרת ותוכן, ומסמנים נושא. הטיוטה נשמרת לבד, גם אם יוצאים באמצע."; } },
    { key: "profile", when: function () { return ui.space === "__profile" && (!ui.profile || ui.profile === state.me); }, sel: "#main", title: "הפרופיל שלך",
      text: "כאן מעדכנים את הפרטים שלך ומה אתה לומד כעת. כל כמה זמן לקבל מייל עדכונים בוחרים ב״הגדרות אישיות״: מיד, פעם ביום, פעם בשבוע, או בכלל לא." },
    { key: "ai", when: function () { return ui.aiOpen && !!document.querySelector("#aside:not([hidden])"); }, sel: "#aside", title: "עוזר ה-AI",
      text: "אפשר לשאול כאן שאלה על הדיון או לבקש סיכום. העוזר רואה רק את מה שאתה רשאי לראות. כל שימוש עולה כמה קרדיטים, לפי העלות בפועל." }
  ];
  function seenTips() { state.tips = state.tips || {}; return state.tips[state.me] = state.tips[state.me] || {}; }
  function renderTip() {
    var old = document.getElementById("tip"); if (old) old.remove();
    if (!FEATURES.tour || !state.me || ui.tour != null || ui.modal || (state.noTips || {})[state.me]) return;
    var seen = seenTips();
    var tip = TIPS.find(function (x) { return !seen[x.key] && x.when(); });
    if (!tip) return;
    var target = document.querySelector(tip.sel);
    if (!target) return;
    function done(all) { seen[tip.key] = true; if (all) (state.noTips = state.noTips || {})[state.me] = true; save(); var c = document.getElementById("tip"); if (c) dropOut(c); setTimeout(renderTip, 240); }
    var card = h("div", { id: "tip", class: "tip-card", role: "note" },
      h("span", { class: "tip-kicker", text: "טיפ" }),
      h("b", { text: tip.title }),
      h("p", { text: typeof tip.text === "function" ? tip.text() : tip.text }),
      h("div", { class: "row" },
        h("button", { class: "act", type: "button", onclick: function () { done(true); toast("לא יופיעו עוד טיפים. אפשר תמיד לקרוא ב״מדריך לאתר״."); } }, "בלי טיפים"),
        h("span", { class: "spacer" }),
        h("button", { class: "btn sm", type: "button", onclick: function () { done(false); } }, "הבנתי")));
    document.body.appendChild(card);
    var r = target.getBoundingClientRect(), cb = card.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    var top = Math.min(Math.max(12, r.bottom + 12), vh - cb.height - 12);
    if (r.height > vh * .5) top = Math.max(12, Math.min(r.top + 20, vh - cb.height - 12));
    var left = Math.min(Math.max(12, r.left + r.width / 2 - cb.width / 2), vw - cb.width - 12);
    placeOver(card, left, top);
  }
  window.addEventListener("resize", function () { if (ui.tour != null) renderTour(); });
  // "קראתי לאחרונה": the place in the open discussion is kept a moment after the scroll stops
  document.getElementById("scroller").addEventListener("scroll", function (e) {
    var sc = e.currentTarget; clearTimeout(recentY.t);
    recentY.t = setTimeout(function () { var s = ui.thread && space(ui.space); if (s && s.kind !== "chat" && !go.drawing) { recentY(ui.thread, Math.round(sc.scrollTop)); stopSave(ui.thread); } }, 600);
  }, { passive: true });
  document.getElementById("scroller").addEventListener("scroll", function () { if (ui.tour == null || tourOwnScroll) return; clearTimeout(renderTour.t); renderTour.t = setTimeout(renderTour, 80); }, { passive: true });
  document.addEventListener("keydown", function (e) {
    if (ui.tour == null) return;
    if (e.key === "Escape") endTour();
    if (e.key === "ArrowLeft" && ui.tour < tourSteps().length - 1) { ui.tour++; ui.tourBack = false; renderTour(); }
    if (e.key === "ArrowRight" && ui.tour > 0) { ui.tour--; ui.tourBack = true; renderTour(); }
  });

  // ---------- the guide: every part of the site in a few words, with a way to try it ----------
  // two parts: the site itself, and the AI assistant with its credits. Every fact here follows the code it describes
  function kb(t) { return h("kbd", { dir: "ltr", text: t }); }
  function ltr(t) { return h("span", { dir: "ltr", text: t }); }
  function guideGroups() {
    var forum = H("פורום", "בית המדרש");
    var tags = state.categories || [];
    return [
      ["חדש באתר", [
        ["⋯ עוד", "more", "בתיבת הכתיבה יש פעולה אחת: לכתוב. כל השאר מחכה ב״⋯ עוד״: סוג הכתיבה (הגיג, שיר, שאלה פתוחה, סיפור, גילוי לב, חידוש), ״שבעים פנים״, ״איך זה נוגע בי״ ושיתוף הטיוטה. בתגובה, אותו ״עוד״ מציע ״מחשבה בתהליך״."],
        ["שבעים פנים", "msgs", "פותחים שאלה ומסמנים ״שבעים פנים״ ב״⋯ עוד״. התשובות עומדות זו לצד זו, בלי תשובה נבחרת, וכל אחד מוסיף את שלו ב״＋ פן נוסף״."],
        false && SHARED_DRAFTS ? ["טיוטה משותפת", "people", "רוצה לחשוב עם חבר לפני שאתה מפרסם? ״שיתוף הטיוטה״ ב״⋯ עוד״ שולח אותה לחבר אחד או שניים. הם כותבים עליה הערות, ואתה ממשיך לכתוב ומפרסם. היא נמצאת ב״הטיוטות שלי״.", function () { ui.sdOpen = null; go("__sdrafts"); }, "לטיוטות המשותפות"] : null,
        ["הערה בשוליים", "msgs", "בהודעה ארוכה או במאמר, מסמנים משפט ולוחצים ״הערה בשוליים״. ההערה עומדת ליד המשפט, וכולם רואים אותה."],
        ["קריאה", "book", "״הבאה שלא נקראה״ (או המקש n) קופצת להודעה הבאה שלא קראת. בסוף דיון מופיעים ״דיונים קרובים״, ו״נדודים״ בראש הפורום מוביל לדיון ישן באקראי."],
        INSP_PAGE ? ["השראות", "bulb", "בסרגל הצד: משפטים קצרים וקריאה איטית של החודש. בראש העמוד משפט שמתחלף בכל ביקור, ואפשר להוסיף לו משפט משלך עם המקור.", function () { go("__insp"); }, "להשראות"] : null,
        false && WEEK_QUESTION ? ["שאלת השבוע", "msgs", "כשאתה פותח שאלה, אפשר לסמן ב״⋯ עוד״ שהיא ״שאלת השבוע״. היא תופיע בשקט בראש דף הבית במשך שבוע."] : null,
        ["לא נקראו", "unreadDot", "בסרגל הצד: כל ההודעות שעוד לא קראת, מקובצות לפי דיון, במקום אחד.", function () { go("__unread"); }, "ללא נקראו"],
        ["תצוגה שקטה", "more", "בהגדרות האישיות: בלי תמונות, כמעט בלי זהב וקישוטים, ומעט תנועה.", function () { go("__settings"); }, "להגדרות"],
        ["חזרה לדף הבית", "home", "לחיצה על ״לדעת״ בראש העמוד מחזירה תמיד לדף הבית."]
      ]],
      ["לומדים וכותבים", [
        navOn() ? ["כתיבה חדשה", "edit", "הכפתור בסרגל העליון פותח כתיבה לכל דבר. בוחרים באריח לאן זה הולך: ״בית המדרש״ (דיון או מאמר), ״הצ׳אט״, ״פורום פרטי״ או ״צ׳אט פרטי״ (שלך בלבד), ״השראות״ (משפט קצר שנגע בך, עם מקורו אם רוצים), או ״נושא״ (דיון בנושא שבחרת). הטיוטה נשמרת לבד.", function () { openPublish("general", "thread"); }, "לכתיבה חדשה"] : null,
        ["הדיונים", "msgs", "״" + forum + "״ פתוח לכל חברי בית המדרש. פותחים דיון, משיבים להודעה מסוימת, ומסמנים עליה ״לייק״, ״יישר כח״, ״חידוש״, ״מסכים״ או ״צריך עיון״. דיון נפתח בקריאה רציפה, ואפשר לעבור לעץ הדיון ולראות מי השיב למי.", function () { go("general"); }, "לדיונים"],
        FORUM_RECENT ? ["אחרונות", "msgs", "ליד רשימת הדיונים בפורום, ״אחרונות״ מציג את ההודעות החדשות מכל הדיונים, החדשה ראשונה, עם כמה מילים מכל אחת.", null, ""] : null,
        ["מאמרים", "book", "מאמר הוא טקסט ארוך עם תקציר, וחברי בית המדרש דנים בו מתחתיו. כותבים " + (navOn() ? "בכפתור ״כתיבה חדשה״" : "בכפתור הכתיבה") + " שבסרגל העליון" + (navOn() ? ": בוחרים ״בית המדרש״ או פורום פרטי, ואז ״מאמר״. המאמרים מרוכזים בלשונית ״מאמרים״ של הפורום." : ", ושם בוחרים אם לפרסם מאמר או דיון.") + (READ_TIME ? " בראש כל מאמר כתוב כמה זמן בערך תימשך הקריאה." : ""), function () { go("__articles"); }, "למאמרים"],
        ["מקורות מספריית אוצריא", "bookmark", "בתיבת הכתיבה, ״הוספת מקור״ פותחת את ספריית אוצריא: בבלי, משנה ורמב״ם. בוחרים את המקום, והטקסט עצמו מצטרף להודעה." +
          (SRC_PEEK ? " כשהעכבר עומד על מקור, נפתחת הצצה קטנה לנוסח שלו." : "") + (AUTO_REF ? " ומראה מקום בבבלי שנכתב בהודעה, כמו ״ברכות ח ע״א״, נפתח בלחיצה." : ""), null, ""],
        FLOAT_QUOTE ? ["ציטוט", "msgs", "מסמנים בעכבר קטע מתוך הודעה, ולוחצים על ״ציטוט״ שמופיע לידו. הקטע נכנס לתגובה, וכולם רואים על מה השבת.", null, ""] : null,
        ["קבצים וסקרים", "clip", "״צירוף קובץ״ מוסיף להודעה תמונה או PDF. PDF נפתח בתוך ההודעה, ובכרטיס שלו יש ״הורדה״. ״סקר״ פותח שאלה עם כמה תשובות, והחברים בוחרים. " +
          (!LIVE || state.pollWho ? "אחרי שאתה מצביע, אתה רואה כמה בחרו בכל תשובה, ומי בחר מה." : "התוצאות נחשפות אחרי שמצביעים, וההצבעה אישית."), null, ""],
        ["הקלטה קולית", "clip", "כפתור המיקרופון בתיבת הכתיבה מקליט עד חמש דקות. ההקלטה מצטרפת לתיבה עם משך הזמן שלה, ונשלחת כהודעה לבדה או עם טקסט. אחרי השליחה אפשר להאזין לה בדיון. למאזינים יש גם בחירת מהירות, והצגת הטקסט של ההקלטה. הדפדפן יבקש רשות להשתמש במיקרופון.", null, ""],
        RICH_EDITOR ? ["תיבת הכתיבה", "more", "תיבת הכתיבה בדיון מציגה את הטקסט כפי שיופיע. שורת הכלים מאפשרת הדגשה, נטוי, קו תחתון, כותרת, רשימה, ציטוט וקישור. ״הערה על מילה״ מוסיפה הסבר שנפתח כשעומדים על המילה, ו״הסתרה״ מסתירה טקסט עד שלוחצים עליו.", null, ""] : null,
        FEATURES.tags ? ["נושאים", "bookmark", "לכל דיון מסמנים נושא: " + tags.slice(0, 5).join(", ") + (tags.length > 5 ? " ועוד" : "") + ". בסרגל הצד, תחת ״נושאים״, רואים את כל הדיונים בכל נושא." + (FEATURES.ai && aiCfg().openQuestions === true ? " דיון שנשמעים בו קולות שונים בבירור מקבל מעצמו את הנושא ״שאלות פתוחות״." : ""), null, ""] : null,
        ["טיוטות", "more", "מה שכותבים נשמר לבד, גם אם יוצאים באמצע וחוזרים אחר כך." + (DRAFTS_LIST ? " בדף הכתיבה מופיעות הטיוטות שלך ומונה מילים." : ""), null, ""],
        ["עריכה ומחיקה", "more", "מתחת להודעה שלך יש ״עריכה״ (אחרי כמה דקות ההודעה מסומנת ״נערך״), ובכפתור ״⋯״ יש ״מחיקה״, שמבקשת לחיצה שנייה לאישור. הודעה שעוד אף אחד לא השיב לה נמחקת לגמרי. אחרי שהשיבו לה, היא נשארת במקומה כ״ההודעה נמחקה״, כדי שהדיון לא יתבלבל. פורום פרטי שפתחת אפשר למחוק כל עוד איש מלבדך לא כתב בו.", null, ""],
        ["שמורים", "bookmark", "כפתור השמירה שעל הודעה או על דיון שומר אותם לאחר כך. את כולם מוצאים בעמוד ״שמורים״ בסרגל הצד, ושם גם מסירים. הרשימה פרטית, ורק אתה רואה אותה.", function () { go("__saved"); }, "לשמורים"],
        ["העתקה", "copy", "בכפתור ״⋯״ שעל הודעה בפורום, ״העתקת הודעה״ מעתיקה אותה כטקסט נקי, עם שם הכותב והקישור אליה. ״העתקת הדיון״ שבראש הדיון מעתיקה את כולו.", null, ""],
        ["ייצוא ל-HTML", "print", "בראש כל דיון, ״ייצוא ל-HTML״ (או Ctrl+S) שומר את הדיון כקובץ אחד, כפי שאתה רואה אותו, לקריאה גם בלי האתר.", null, ""]
      ]],
      ["חבורות ושיחות", [
        circlesOn() ? ["החבר'ה שלי", "people", "קבוצה קבועה משלך, עם פורום וצ'אט שרק חבריה רואים: ״קבוצה חדשה״ בסרגל הצד. מי שתצרף יידע שהוא בקבוצה, וההודעות של חברי הקבוצות שלך מופיעות ראשונות ברשימות.", function () { openModal({ kind: "circle" }); }, "קבוצה חדשה"] : null,
        ["פורומים פרטיים", "people", "חבורה ללימוד משותף: ״פורום חדש״ בסרגל הצד, ומזמינים אליו את מי שרוצים. רק המוזמנים רואים אותו, וכל מוזמן מקבל הזמנה עם קישור.", function () { openModal({ kind: "forum" }); }, "פורום חדש"],
        ["שיחות פרטיות", "chat", "שיחה עם חבר אחד או עם כמה חברים, ב״שיחה חדשה״ שבסרגל הצד. רק המשתתפים רואים אותה. בשיחה עם חבר אחד, סימן אחד ליד הודעה שלך אומר שנשלחה, ושני סימנים אומרים שהחבר קרא אותה. כשהצד השני כותב מופיע ״מקליד…״.", function () { openModal({ kind: "chat" }); }, "שיחה חדשה"],
        FEATURES.chat ? ["שיחה בחלונית בצד", "chat", "שיחה פרטית אפשר לפתוח בחלונית בצד, בכפתור ״פתיחה בצד״ שבראש השיחה, ולהמשיך לגלוש ולכתוב בשאר האתר. החלונית נשארת פתוחה עד שסוגרים אותה.", null, ""] : null,
        FEATURES.chat ? ["סימון מהיר בצ'אט", "chat", "כשהעכבר עומד על הודעה של חבר אחר בצ'אט, מופיעה בראשה שורה קטנה של חמישה סימונים. לחיצה אחת מסמנת. אי אפשר לסמן הודעה שלך.", null, ""] : null,
        FEATURES.chat ? ["צ'אט בית המדרש", "chat", "שיחה פתוחה לכולם, בחלון צף בפינת המסך. הכפתור העגול פותח וסוגר אותו.", null, ""] : null,
        [S("סיומים"), "cal", S("הסיומים של בית המדרש, עם תאריך עברי ומקום. עונים בלחיצה אם מגיעים, ומי שעוד לא בטוח מקבל תזכורת יומיים לפני. סיום יכול להיות פתוח לכולם, או לחברים שהוזמנו אליו בלבד."), function () { go("__events"); }, S("לסיומים")],
        ["חברותא", "book", "לוח בקשות ללימוד בחברותא: מה ללמוד, מתי, איך, ובאיזה סגנון (בקיאותי, עיוני, לפי העניין, לפי הספק).", function () { go("__chavruta"); }, "ללוח החברותא"],
        ["חברי בית המדרש", "people", "כל חברי בית המדרש ברשימה אחת. כשהעכבר עומד רגע על שם של חבר, בכל מקום באתר, נפתח כרטיס קטן: מה הוא עושה, מה הוא לומד כעת, כמה מילים עליו, וכפתור לשיחה פרטית. לחיצה על השם פותחת את הכרטיס המלא.", function () { go("__members"); }, "לחברי בית המדרש"],
        MAZAL_TOV ? ["ברוך הבא", "people", "כשחבר חדש מצטרף, בביקור הבא שלך נפתח חלון שקט עם שמו. ״ברוך הבא!״ שולח לו ברכה, והוא רואה מי בירך אותו.", null, ""] : null,
        glanceVisible() ? ["בית המדרש במבט", "eye", "עמוד שמראה מה קורה בדיונים הפתוחים: מי קיבל הכי הרבה סימונים, מי מרבה לכתוב, מי מתמיד, מי הצטרף לאחרונה, ומי משיב למי. מרחבים פרטיים ושיחות פרטיות אינם נספרים בו. מי שלא רוצה להופיע בדירוגים יכול לבקש זאת בהגדרות.", function () { go("__glance"); }, "לבית המדרש במבט"] : null
      ]],
      ["החשבון שלך", [
        ["הפרופיל" + (MEMBER_CARD ? " וכרטיס הביקור" : ""), "people", (MEMBER_CARD ? "לכל חבר יש כרטיס ביקור, שנפתח בלחיצה על שמו ומופיע גם בראש הפרופיל שלו. " : "") + "בפרופיל כותבים כמה מילים על עצמך, ורואים את ההודעות והדיונים שלך.", function () { openProfile(state.me); }, "לפרופיל שלי"],
        PERSONAL_SETTINGS ? ["הגדרות אישיות", "more", "גודל האות בהודעות ובמאמרים, ומתג לכל אחד מעזרי הקריאה והכתיבה: פתיחת דיון בהודעה שעוד לא קראת, הצצה למקורות, כפתור הציטוט, קיצורי המקלדת וההנפשות. הבחירות נשמרות בחשבון ועוברות איתך לכל מחשב.", function () { go("__settings"); }, "להגדרות"] : null,
        ["התראות ומיילים", "bell", "הפעמון שבסרגל העליון מרכז את כל ההתראות: תגובות, תיוגים, סימונים והזמנות. מי שכותב בדיון עוקב אחריו מעצמו, ומפסיקים בלחיצה על ״במעקב״ שבראש הדיון. בהגדרות בוחרים אילו מיילים לקבל: בכל תיוג, סיכום שבועי, ומייל עדכונים מיד, פעם ביום, פעם בשבוע או בכלל לא.", null, ""],
        ["פנייה להנהלה", "msgs", "דיווח על תקלה, בקשה, הצעה או כל דבר אחר. הפנייה מגיעה רק להנהלת בית המדרש.", function () { openModal({ kind: "contact" }); }, "פנייה להנהלה"],
        ["דיווח על תקלה", "msgs", "בקצה המסך יש דגל קטן. לוחצים עליו, לוחצים על המקום שבו משהו לא עובד, וכותבים שורה אחת. הדיווח מגיע להנהלה בלבד, עם הדף, צילום של המסך ופרטי הדפדפן. בצילום מכוסות השיחות הפרטיות, ובשיחה שעליה אתה מדווח נשארות רק ההודעות שלך.", null, ""],
        LIVE ? ["דיווח על הודעה", "msgs", "הודעה של חבר אחר שלא נראית לך מתאימה: ״דיווח להנהלה״ בכפתור ״⋯״ שעליה בפורום, או בלחיצה ימנית עליה בצ'אט. רק ההנהלה רואה את הדיווח.", null, ""] : null,
        LIVE ? ["יציאה מהחשבון", "people", "במחשב משותף כדאי לצאת מהחשבון בסוף הלימוד: ״יציאה מהחשבון״ בפרופיל שלך או בהגדרות האישיות.", function () { go("__settings"); }, "להגדרות"] : null,
        ["חסימת חבר", "people", "בפרופיל של חבר, ״חסימת חבר״ מציעה שלוש רמות: ״בלי התראות״, ״הסתרת הודעות״ (ההודעות מתכווצות, ״הצגה״ פותחת אותן, ואי אפשר לפתוח שיחה פרטית) ו״הסתרה מלאה״ (גם דיונים שהחבר פתח לא מופיעים ברשימות). החבר לא יודע על כך. בהגדרות האישיות רואים את כל החסומים, משנים רמה, ושם ״ביטול חסימה״.", function () { go("__settings"); }, "להגדרות"],
        ["מועדפים", "star", "הכוכב בפרופיל של חבר מוסיף אותו למועדפים: הדיונים וההודעות שלו באים ראשונים ברשימות. בהגדרות האישיות אפשר לבקש התראה כשמועדף פותח דיון חדש או כותב, לכל אחד או לכולם.", function () { go("__settings"); }, "להגדרות"],
        ["השבה מהמייל", "bell", "חבר שההנהלה קבעה לו לקבל את ההודעות במייל מקבל את הדיונים והשיחות שלו בתיבת הדואר, ויכול להשיב להן ישירות מהמייל. התשובה נכנסת לדיון כהודעה רגילה. מי שלא נקבע לו כך ממשיך כרגיל באתר.", null, ""]
      ]],
      ["התמצאות ונוחות", [
        // the writing keys live here only (Moshe 24.11.2026, the site review, item 24): the writing boxes no longer carry a line of them
        ["כתיבה ושליחה", "msgs", ["בצ'אט ", kb("Enter"), " שולח, ו-", kb("Shift+Enter"), " יורד שורה. בתגובה בדיון ", kb("Enter"), " יורד שורה ו-", kb("Ctrl+Enter"), " שולח. בכתיבה חדשה ", kb("Ctrl+Enter"), " מפרסם. ",
          kb("@"), " ושם מתייגים חבר. בכתיבה: ", kb("Ctrl+B"), " מודגש, ", kb("Ctrl+I"), " נטוי, ", kb("Ctrl+U"), " קו תחתון, ", kb("Ctrl+K"), " קישור על המילים שסימנת, גם בצ'אט."], null, ""],
        ["חיפוש" + (KEY_SHORTCUTS ? " וקיצורי מקלדת" : ""), "search", KEY_SHORTCUTS
          ? ["החיפוש שבסרגל העליון מוצא דיונים, הודעות ומאמרים. מהמקלדת: ", kb("Ctrl+K"), " או ", kb("/"), " פותחים את החיפוש, ", kb("Alt+→"), " חוזר אחורה, ו-", kb("Alt+←"), " מתקדם שוב."]
          : "החיפוש שבסרגל העליון מוצא דיונים, הודעות ומאמרים.", function () { openModal({ kind: "search" }); }, "לחיפוש"],
        ["אחורה וקדימה", "more", "החצים שבראש סרגל הצד מחזירים לדף הקודם" + (SCROLL_MEMORY ? ", בדיוק למקום שבו עצרת בו," : "") + " ומתקדמים שוב קדימה, כמו בדפדפן.", null, ""],
        ["הודעות שלא קראת", "eye", "בדף הבית כתוב כמה הודעות עוד לא קראת. לחיצה על המספר מציגה את כולן, מסודרות לפי דיון.", function () { go("__unread"); }, "להודעות שלא קראתי"],
        ["סימון כלא נקרא", "eye", "מתחת להודעה של חבר אחר יש ״סימון כלא נקרא״: ההודעה, וכל מה שאחריה, חוזרות ל״לא נקראו״ שבסרגל הצד. כך אפשר לחזור אליהן בהמשך. אותו כפתור יש גם בראש הדיון, לדיון כולו, ובצ'אט בלחיצה ימנית.", null, ""],
        ["גרסה חדשה", "more", "כשיש גרסה חדשה של האתר, מופיע בצד המסך כפתור שקט ״גרסה חדשה · רענון״. האתר לא נטען מחדש מעצמו מולך: לחיצה טוענת את הגרסה, ומה שכתבת נשמר.", null, ""],
        ["התקנה כאפליקציה", "star", "בדפדפן שתומך בכך, סמל ההתקנה בשורת הכתובת מאפשר להתקין את האתר כאפליקציה. היא נפתחת בחלון משלה, בלי שורת הכתובת.", null, ""],
        ["מצב קריאה", "book", "בכל דיון, ״מצב קריאה״ מגדיל את האות ומסתיר את הסרגלים, כדי ללמוד בשקט." + (LX_PROGRESS ? " קו דק בראש הדף מראה כמה נשאר לקרוא" + (LX_STICKY ? ", וכותרת הדיון נשארת למעלה גם כשגוללים." : ".") : ""), null, ""],
        ["הדפסה ו-PDF", "print", "בראש כל דיון יש ״הדפסה / PDF״: רק הדיון עצמו, מסודר כדף. בחלון ההדפסה בוחרים ״שמירה כ-PDF״.", null, ""],
        ["שבת וחג", "cal", "מהדלקת הנרות ועד צאת השבת או החג, לפי זמני ירושלים, האתר לא שולח מיילים, והעוזר החכם לא עושה דבר מעצמו. מה שהמתין נשלח אחרי ההבדלה.", null, ""],
        LIVE && state.demoLink !== false ? ["אתר ההדגמה", "eye", "אתר לדוגמה, עם דיונים ומשתתפים לדוגמה, שאפשר לנסות בו הכול בלי חשש. הקישור אליו בתחתית סרגל הצד.", function () { window.open("demo.html", "_blank", "noopener"); }, "לאתר ההדגמה"] : null,
        FEATURES.ai ? ["העוזר החכם", "star", "עוזר שעונה על שאלות ומסכם דיונים, רק כשפונים אליו. כל הפרטים, וגם הקרדיטים, בחלק השני של המדריך.", function () { ui.guideTab = "ai"; renderMain(); }, "למדריך העוזר"] : null
      ]]
    ];
  }
  // the spirit of the beit midrash, as Moshe approved it (12.11.2026; משרד/רוח/רוח-האתר.md): shown in the guide and when joining
  var RUACH = {
    open: ["״לדעת״ הוא בית מדרש של תורה ושל לב.", "עוסקים בו בגמרא ובהלכה, במחשבה ובהשקפה, ומביאים אליו גם את מה שעובר עלינו: את השאלות, את הקשיים ואת השמחות. כאן התורה והלב הולכים יחד."],
    parts: [
      ["כך אנחנו נוהגים", ["דנים על סברות, ושומרים על כבודו של כל חבר.", "מקשיבים עד הסוף, ועונים למה שנאמר באמת.", "מפרגנים, מחבקים מרחוק, ונותנים מקום לאהבה שבין החברים.", "כותבים בגובה העיניים: הדדית, חברית, מאדם לאדם.", "שואלים יותר משמסכמים. ״איני יודע״ הוא ערך, וסיפור אישי שווה כאן כמו מאמר."]],
      ["יחס לנושאים רגישים", "שאלות אמונה קשות, נושאים רגישים, וביקורת על דרכים מקובלות. כל אלה מצוינים כאן, בתנאי אחד: שהדיבור יהיה גבוה, טוב ואיכותי. כלומר, שיבוא מאמת ולא מטינה, ייאמר באהבה ויראה ובכבוד, ויבקש להאיר ולא לנגח. הספק כאן חי בתוך הקשר עם ה׳, ולא במקומו."],
      ["מה לא בבית המדרש שלנו", ["פגיעה בחבר: לעג, זלזול או השפלה.", "דיבורים רעים על אנשים, על רבנים ועל מוסדות, ופוליטיקה.", "חתירה במקום לימוד, או ניסיון להזיז את ההלכה ממקומה. אותה מבררים כאן בדרכה של תורה.", "נאומים ומליצות במקום דיבור של אמת."]],
      ["שמירה", "לבית המדרש יש ועדת רוח האתר, בליווי סיוע AI. הערה שמגיעה לחבר, מגיעה אליו בפרטיות ובכבוד."]
    ],
    close: "והאמת והשלום אהבו."
  };
  function ruachBlock() {
    return h("section", { class: "ruach", "aria-label": "רוח בית המדרש" },
      h("h3", { text: "רוח בית המדרש" }),
      h("p", { class: "ru-open" }, h("b", { text: RUACH.open[0] }), " " + RUACH.open[1]),
      h("div", { class: "ru-parts" }, RUACH.parts.map(function (x) {
        return h("div", { class: "ru-part" }, h("h4", { text: x[0] }),
          typeof x[1] === "string" ? h("p", { text: x[1] }) : h("ul", null, x[1].map(function (li) { return h("li", { text: li }); })));
      })),
      h("p", { class: "ru-close", text: RUACH.close }));
  }
  function guideSite() {
    var forum = H("פורום", "בית המדרש"), home = H("בית המדרש", "דף הבית");
    return [
      h("div", { class: "gd-start" },
        h("h3", { text: "מתחילים כאן" }),
        h("ol", null,
          h("li", { text: navOn() ? "בסרגל העליון: ״הדף האישי״ הוא דף הבית, ו״בית המדרש״ הוא המקום של כל הכתיבה, בלשוניות: הכול, דיונים, מאמרים והשראות." : "בסרגל הצד, מימין: ״" + home + "״ הוא דף הבית, ו״" + forum + "״ הוא המקום של הדיונים." }),
          h("li", { text: "נכנסים לדיון שמעניין אותך, קוראים, ומשיבים בתיבה שבתחתיתו." }),
          h("li", { text: navOn() ? "רוצה לכתוב משהו משלך? ״כתיבה חדשה״ בסרגל העליון: בוחרים לאן זה הולך, ואז כותבים." : "רוצה לפתוח נושא משלך? כפתור הכתיבה בסרגל העליון פותח מאמר או דיון." }),
          h("li", { text: "כותבים כמה מילים על עצמך בפרופיל, ובוחרים אילו מיילים לקבל." }),
          FEATURES.tour ? h("li", { text: "הסיור המודרך מראה את האתר צעד אחר צעד, בדקה אחת." }) : null),
        h("div", { class: "row" },
          FEATURES.tour ? h("button", { class: "btn sm", type: "button", onclick: function () { go("__home"); setTimeout(function () { ui.tour = 0; renderTour(); }, 60); } }, "התחלת הסיור") : null,
          h("button", { class: "btn quiet sm", type: "button", onclick: function () { openProfile(state.me); } }, "לפרופיל שלי"))),
      h("div", { class: "about-card" }, h("b", { text: FEATURES.aboutTitle }), h("p", { text: T("home.about") })),
      ruachBlock()
    ].concat(guideGroups().map(function (grp) {
      return h("section", { class: "gd-sec" }, h("h3", { text: grp[0] }),
        h("div", { class: "guide-grid" }, grp[1].filter(Boolean).map(function (g) {
          return h("div", { class: "guide-card" },
            h("div", { class: "row", style: "gap:10px" }, h("span", { class: "bell-ic" }, icon(g[1])), h("b", { text: g[0] })),
            typeof g[2] === "string" ? h("p", { text: g[2] }) : h("p", null, g[2]),
            g[3] ? h("button", { class: "act", type: "button", onclick: g[3] }, g[4]) : null);
        })));
    }));
  }
  // the AI part: every number is read from the same code that charges (billing, aiCfg, CREDIT_PACKS, payTotal)
  function guideAI() {
    var b = billing(), c = aiCfg(), mp = marginPct();
    function nis(v) { return (Math.round(v * 100) / 100).toFixed(2).replace(/\.00$/, "") + " ₪"; }
    function on(kinds, route) { return kinds.filter(function (k) { return aiFeat(k) && b.routes[k] === route; }).map(function (k) { return PRICE_LABEL[k]; }); }
    var mine = ["ask", "summary", "post", "sheet", "digest", "title"], free = on(mine, "gemini"), paid = on(mine, "claude");
    var credit = b.agorot === 1 ? "אגורה אחת" : b.agorot + " אגורות";
    function sec(title, kids) { return h("section", { class: "gd-sec" }, h("h3", { text: title }), h("div", { class: "gd-text" }, kids)); }
    function q(ask, ans) { return h("details", null, h("summary", { text: ask }), h("p", { text: ans })); }
    return [
      h("div", { class: "gd-start" },
        h("h3", { text: "בקצרה" }),
        h("ol", null,
          h("li", { text: "פותחים את העוזר בכפתור ״✦ עוזר AI״ שבראש הפורום או השיחה, ובוחרים ״שאלה״ או ״סיכום״." }),
          free.length ? h("li", { text: "המשימות הקצרות חינמיות, עד " + memberCap() + " פניות ביום לכל חבר. עם מפתח AI אישי, בלי המגבלה הזו." }) : null,
          h("li", { text: "המשימות המעמיקות משולמות בקרדיטים, במחיר עלות. קונים אותם ב״קרדיטים ל-AI״ שבסרגל הצד." }),
          h("li", { text: "תוכן פרטי לא יוצא בלי אישור שלך, חוץ מהדיונים בפורום פרטי לצורך שורת הסיכום. שמות החברים מוחלפים בכינויים." })),
        h("div", { class: "row" },
          h("button", { class: "btn sm", type: "button", onclick: function () { openModal({ kind: "credits" }); } }, "לקרדיטים שלי"),
          h("button", { class: "btn quiet sm", type: "button", onclick: openAiTour }, "הסיור: קרדיטים ו-AI"))),
      sec("מה העוזר יודע לעשות", [
        h("p", { text: "העוזר החכם הוא כלי עזר ללימוד ולדיון. הוא פועל רק כשפונים אליו, ואינו כותב בשום מקום מעצמו." }),
        h("ul", null,
          aiFeat("ask") ? h("li", { text: "עונה על שאלה בדיון, לפי מה שנכתב בו." }) : null,
          aiFeat("summary") ? h("li", { text: "מסכם דיון ארוך, או מכין ״מפת העמדות״: מה העמדות, אילו מקורות הובאו לכל אחת, ומה נשאר פתוח." }) : null,
          aiFeat("post") && c.allowPublic ? h("li", { text: "כותב בדיון עצמו, כשמבקשים ממנו, בכפתור ״✦ בקשה מ" + c.name + "״ שליד ההודעה." }) : null,
          c.answerTag === true && c.allowPublic ? h("li", { text: "עונה כשפונים אליו בהודעה: ״@" + c.name + "״, או שמו בתחילת ההודעה. בדיון בפורום, בצ'אט בית המדרש ובצ'אט קבוצתי, אבל לא בשיחה פרטית בין שניים." }) : null,
          aiFeat("sheet") ? h("li", { text: "מכין דף מקורות לשיעור או לערב עיון, עם שאלות לדיון." }) : null,
          aiFeat("title") ? h("li", { text: "מציע כותרת לדיון חדש." }) : null)
      ]),
      sec("שני מנועים", [
        free.length ? h("p", null, ltr("Gemini"), " של Google עושה את המשימות הקצרות, בחינם: " + free.join(", ") + ".") : null,
        paid.length ? h("p", null, ltr("Claude"), " של Anthropic עושה את המשימות המעמיקות, ומשלמים עליהן בקרדיטים: " + paid.join(", ") + ".") : null,
        h("p", { class: "legend", text: "ההנהלה יכולה להעביר משימה ממנוע למנוע, והרשימה כאן מתעדכנת לפי זה." })
      ]),
      sec("פרטיות", h("ul", null,
        c.maskNames ? h("li", { text: "לפני כל שליחה, שמות החברים מוחלפים בכינויים (״חבר 1״, ״חבר 2״), וחוזרים למקומם רק בתשובה שמגיעה אליך." }) : null,
        h("li", { text: "תוכן מפורום פרטי או משיחה פרטית יוצא רק אחרי שאישרת, ובכל פעם מחדש. חלון האישור אומר לאן הטקסט נשלח." }),
        h("li", { text: "המשימות שרצות מעצמן לא נוגעות בתוכן פרטי לעולם." }),
        h("li", { text: "הצעה להעביר שאלה מצ'אט פרטי לבית המדרש: נבדק נוסח השאלה האחרונה שלך בלבד, אצלך במכשיר, ולפעמים במודל קטן (רק אם כללי הבדיקה לא הכריעו). הנוסח לא נשמר, ושום דבר לא מועבר אלא אם שניכם מסכימים. אפשר לכבות בהגדרות." }),
        h("li", null, "בשירות החינמי של ", ltr("Gemini"), ", Google רשאית להשתמש בטקסט לשיפור המוצרים שלה. ", ltr("Anthropic"), " אינה מאמנת את המודלים שלה על מה שנשלח אליה כך."))),
      sec("מגבלות", h("ul", null,
        h("li", { text: "במשימות החינמיות כל חבר יכול לפנות עד " + memberCap() + " פעמים ביום. המכסה מתחדשת למחרת בבוקר. המספר נקבע לפי מה שהאתר יכול לתת ולפי מספר החברים הפעילים, או בידי ההנהלה. עם מפתח AI אישי, בלי המגבלה הזו." }),
        h("li", { text: "לבית המדרש כולו יש גם מכסה יומית משותפת למשימות החינמיות. אם היא נגמרת, הן חוזרות למחרת." }),
        h("li", { text: "למשימות המעמיקות יש תקרת הוצאה חודשית לכל האתר, שההנהלה קובעת. אם מגיעים אליה, המשימות המעמיקות נחות עד תחילת החודש הבא, הקצרות ממשיכות כרגיל, והיתרה שלך נשמרת." }),
        h("li", { text: "הקרדיטים נמכרים לפי מה שבית המדרש שילם מראש. אם הם אוזלים לרגע, ההנהלה מחדשת אותם בקרוב." }))),
      sec("קניית קרדיטים", [
        h("p", { text: "כל קרדיט שווה " + credit + ". המחיר אחיד לכל גודל חבילה, ואין בו רווח." }),
        h("ol", null,
          h("li", { text: "לוחצים על ״קרדיטים ל-AI״ בסרגל הצד." }),
          h("li", { text: "בוחרים חבילה, או כותבים ב״סכום אחר״ כל סכום בין " + CUSTOM_MIN + " ל-" + CUSTOM_MAX + " ₪." }),
          h("li", { text: "רואים את הסכום המדויק לתשלום, כולל עמלת PayPal, ומשלמים ב-PayPal." }),
          h("li", { text: "הקרדיטים נוספים ליתרה מיד כשהתשלום מאושר." })),
        h("table", { class: "price-table" },
          h("thead", null, h("tr", null, h("th", { text: "חבילה" }), h("th", { text: "קרדיטים" }), h("th", { text: "מחיר" }), h("th", { text: "לתשלום, עם העמלה" }))),
          h("tbody", null, CREDIT_PACKS.map(function (p) {
            var ils = p[0] * b.agorot / 100;
            return h("tr", null, h("td", { text: p[1] }), h("td", { class: "num", text: String(p[0]) }), h("td", { class: "num", text: nis(ils) }), h("td", { class: "num", text: nis(payTotal(ils)) }));
          }))),
        h("p", { text: "עמלת PayPal בנויה מ-1.42 ₪ קבועים לכל תשלום ועוד 4.01% מהסכום. החלק הקבוע מתחלק על פני כל הקנייה, ולכן ככל שהיא גדולה יותר העמלה באחוזים קטנה: ב-5 ₪ כ-" + feePct(5) + "%, ב-25 ₪ כ-" + feePct(25) + "%, וב-100 ₪ כ-" + feePct(100) + "%. מי שמשתמש בעוזר הרבה חוסך כשהוא קונה בפעם אחת." })
      ]),
      sec("איך מחויבים", h("ul", null,
        h("li", { text: "כל תשובה מחויבת לפי מה שעלתה בפועל, לפי אורך השאלה והתשובה, מעוגל כלפי מעלה, ועוד " + mp + "% שמכסים את המע״מ על השירות, את תנודות שער הדולר ואת העיגול." }),
        h("li", { text: "בערך: שאלה עולה כ-" + price("ask") + " קרדיטים, וסיכום של דיון כ-" + price("summary") + ". שאלה קצרה עולה פחות, ודיון ארוך יותר." }),
        h("li", { text: "החיוב נעשה רק אחרי שהתשובה הגיעה. אם משהו נכשל, לא מחויבים." }),
        h("li", { text: "היתרה מופיעה ליד ״קרדיטים ל-AI״ בסרגל הצד ובראש חלונית העוזר. בדף הקרדיטים רואים גם את השימושים האחרונים." }),
        h("li", { text: "אם תשובה ארוכה מהרגיל הורידה את היתרה מתחת לאפס, ההפרש נסגר בקנייה הבאה." }),
        h("li", { text: "הקרדיטים אישיים: רק מי שקנה אותם משתמש בהם." }))),
      h("p", { class: "gd-note", text: "״לדעת״ אינו פועל למטרות רווח: כל חבר משלם רק על השימוש שלו, לפי העלות. מה שנותר מן העיגולים וכיוצא בהם, שייך לבעלי האתר." }),
      sec("שאלות נפוצות", h("div", { class: "gd-faq" },
        q("האם צריך קרדיטים כדי להשתמש באתר?", "לא. כל האתר פתוח בלי תשלום. הקרדיטים נחוצים רק למשימות המעמיקות של העוזר" + (free.length ? ", והמשימות הקצרות חינמיות." : ".")),
        q("מה קורה אם אין לי מספיק קרדיטים?", "הבקשה לא נשלחת, ונפתח דף הקרדיטים עם המחיר המשוער של הפעולה והיתרה שלך. אף פעם לא מחויבים בלי לדעת."),
        q("האם העוזר קורא את הפורומים הפרטיים שלי?", "רק כשאתה מבקש, ורק אחרי שאישרת. האישור תקף לפעם אחת בלבד."),
        q("למה הסכום לתשלום גבוה מעט ממחיר החבילה?", "בגלל עמלת PayPal. הקונה משלם אותה, כדי שמחיר החבילה כולו יכסה את העלות. בקנייה גדולה יותר העמלה באחוזים קטנה."),
        q("ומה אם העוזר טועה?", "העוזר הוא כלי עזר, לא מקור סמכות. כשהוא מביא מקור, כדאי לפתוח אותו ולעיין בעצמך."),
        q("האם העוזר פועל בשבת ובחג?", "בשבת ובחג העוזר לא עושה דבר מעצמו, והאתר לא שולח מיילים."),
        q("למי פונים בשאלה נוספת?", "להנהלת בית המדרש, ב״פנייה להנהלה״ שבתחתית סרגל הצד.")))
    ];
  }
  function renderGuide() {
    var tab = ui.guideTab === "ai" && FEATURES.ai ? "ai" : "site";
    return h("div", { class: "main guide-page" },
      h("div", { class: "head" },
        h("h2", { text: tab === "ai" ? "העוזר החכם והקרדיטים" : "מדריך לאתר" }),
        h("span", { class: "spacer" }),
        tab !== "site" || !FEATURES.tour ? null : h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          if (state.noTips) delete state.noTips[state.me]; if (state.tips) delete state.tips[state.me]; save(); toast("הטיפים יופיעו שוב בכל חלק באתר");
        } }, "הצגת הטיפים מחדש")),
      !FEATURES.ai ? null : h("div", { class: "seg", role: "group", "aria-label": "חלקי המדריך" }, [["site", "מדריך לאתר"], ["ai", "העוזר החכם והקרדיטים"]].map(function (x) {
        return h("button", { type: "button", "aria-pressed": tab === x[0] ? "true" : "false", onclick: function () { ui.guideTab = x[0]; renderMain(); } }, x[1]);
      })),
      tab === "ai" ? guideAI() : guideSite());
  }

