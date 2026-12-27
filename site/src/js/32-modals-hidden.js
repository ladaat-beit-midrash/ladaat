  // ---------- modals ----------
  function openModal(m) {
    // the first time a member opens the credits panel, the tour of credits and the AI opens first (once per member), then the panel
    // the credits are a page now: every old way of opening the panel leads there
    if (m && m.kind === "credits") { openCredits(m.need); return; }
    ui.modal = m; renderModal();
  }
  function openAiTour() { openModal({ kind: "aitour" }); }
  function closeModal() {
    if (ui.modal && ui.modal.kind === "profileNeeded") return;   // it closes only by saving (profileNeededModal)
    if (ui.modal && ui.modal.kind === "hush" && !prefsOf(state.me).hushOk) return;   // it closes only with "הבנתי" (hushModal)
    if (ui.modal && ui.modal.kind === "mailAsk" && !ui.modal.done) mailAskLater(prefsOf(state.me));   // the X, Esc or a click outside is "לא כעת"
    // luxury layer: the window fades away instead of vanishing
    var ov = document.getElementById("overlay");
    if (FEATURES.luxe && !STILL && ov) { ov.removeAttribute("id"); ov.classList.add("lx-out"); setTimeout(function () { ov.remove(); }, 300); }
    ui.modal = null; renderModal();
    modalBackTo();
  }
  // a window does not cut the member off (the site review 24.11.2026, item 1): when it closes, he is where he was: the same box with the
  // cursor where it stood, and the page scrolled as it was. Kept when the first window opens, given back when the last one closes; a window
  // that leads to another page (closeModal, then go) lands there, since the page changed after this
  function modalBackKeep() {
    var a = document.activeElement, sc = document.getElementById("scroller");
    ui.modalBack = { el: a && a !== document.body ? a : null, id: a && a.id || null, s: a && typeof a.selectionStart === "number" ? [a.selectionStart, a.selectionEnd] : null,
      y: sc ? sc.scrollTop : 0, x: window.scrollY, page: ui.space + "|" + (ui.thread || "") };
  }
  function modalBackTo() {
    var b = ui.modalBack; ui.modalBack = null;
    if (!b || ui.modal || b.page !== ui.space + "|" + (ui.thread || "")) return;
    var sc = document.getElementById("scroller");
    if (sc && Math.abs(sc.scrollTop - b.y) > 1) sc.scrollTo({ top: b.y, behavior: "instant" });
    if (Math.abs(window.scrollY - b.x) > 1) window.scrollTo({ top: b.x, behavior: "instant" });
    var el = b.el && b.el.isConnected ? b.el : b.id ? document.getElementById(b.id) : null;
    if (!el || !el.focus) return;
    try { el.focus({ preventScroll: true }); if (b.s && typeof el.setSelectionRange === "function") el.setSelectionRange(b.s[0], b.s[1]); } catch (e) {}
  }

  // ---------- "ספר לנו מעט על עצמך" (Moshe 12.11.2026, update-105): a member who came in without "מה עשית בחיים" or "כמה מילים על עצמך"
  // is asked once, in a window that closes only when he saves. The server decides who is asked (my_profile_needed: never the management
  // or Moshe's test account), and a member who has not filled them in cannot write either (a rule in the database), so the console does not skip it
  var PROFILE_NEED = { asked: false, need: false };
  function profileNeedCheck() {
    if (!LIVE || PROFILE_NEED.asked || !state.me) return;
    PROFILE_NEED.asked = true;
    window.LADAAT_DB.client.rpc("my_profile_needed").then(function (r) {
      if (r && !r.error && r.data === true) { PROFILE_NEED.need = true; ui.tour = null; render(); }
    }, function () {});
  }
  function profileNeededModal(m) {
    var u = me(), err = h("div", { class: "err", "aria-live": "polite" });
    var bg = h("textarea", { id: "pn-bg", rows: 3, maxlength: "1500", placeholder: "לדוגמה: למדתי בישיבה ובכולל, כיום מלמד ועוסק בעריכת ספרים" }); bg.value = m.bg != null ? m.bg : u.background || "";
    var bio = h("textarea", { id: "pn-bio", rows: 3, maxlength: "1500", placeholder: "מה אתה לומד, מה מעניין אותך, מה הביא אותך לבית המדרש" }); bio.value = m.bio != null ? m.bio : u.bio || "";
    bg.oninput = function () { m.bg = bg.value; }; bio.oninput = function () { m.bio = bio.value; };
    function submit(e) {
      e.preventDefault();
      var b = bg.value.trim(), a = bio.value.trim();
      if (!b) { err.textContent = "כתוב בקצרה מה עשית בחיים."; bg.focus(); return; }
      if (!a) { err.textContent = "כתוב כמה מילים על עצמך."; bio.focus(); return; }
      err.textContent = "שומר…";
      window.LADAAT_DB.client.from("profiles").update({ background: b.slice(0, 1500), bio: a.slice(0, 1500) }).eq("id", state.me).select("id").then(function (r) {
        if (r.error || !r.data || !r.data.length) throw r.error || new Error("not saved");
        u.background = b.slice(0, 1500); u.bio = a.slice(0, 1500); save();
        return window.LADAAT_DB.client.rpc("my_profile_needed");
      }).then(function (r) {
        if (r && r.data === true) { err.textContent = "משהו לא נשמר. נסה שוב."; return; }
        PROFILE_NEED.need = false; ui.modal = null; renderModal(); render(); toast("תודה! נעים להכיר");
      }).catch(function () { err.textContent = "השמירה לא הצליחה. נסה שוב בעוד רגע."; });
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "ספר לנו מעט על עצמך", onsubmit: submit, onkeydown: function (e) { if (e.key === "Escape") e.stopPropagation(); } },
      h("h3", { text: "כדי להמשיך, ספר לנו מעט על עצמך" }),
      h("p", { class: "legend", text: "שלום " + first(state.me) + ". בבית המדרש כל חבר כותב כמה מילים על עצמו, כדי שהחברים יכירו את מי שהם לומדים איתו. זה לוקח דקה, ואפשר לשנות את זה בכל עת בפרופיל." }),
      h("label", { class: "field", for: "pn-bg" }, h("span", null, "מה עשית בחיים ", h("span", { class: "req", text: "*" })),
        h("span", { class: "recs-hint", text: "לימודים, ישיבות וכוללים, עיסוק, ספרים או מאמרים שכתבת, תחומי עיון." }), bg),
      h("label", { class: "field", for: "pn-bio" }, h("span", null, "כמה מילים על עצמך ", h("span", { class: "req", text: "*" })),
        h("span", { class: "recs-hint", text: "מי אתה, מה מעניין אותך, ומה הביא אותך לבית המדרש." }), bio),
      err,
      h("div", { class: "row end" }, h("button", { class: "btn", type: "submit" }, "שמירה והמשך")));
  }
  // "חדש: מצב אופליין" (Moshe 13.11.2026): once per member, on any computer (prefs.offlineIntro, kept with the profile); the window
  // closes by any of its buttons or the ✕. Offline mode is on for everyone by default (Moshe 13.11.2026): the window says so, with "לכבות"
  // for a shared computer; a member who turned it off in this browser is offered "להפעיל" instead
  function offlineIntroModal() {
    var on = window.LADAAT_DB.offlineCopy ? window.LADAAT_DB.offlineCopy() : false;
    function done() { closeModal(); }
    return h("div", { class: "modal offline-intro", role: "dialog", "aria-modal": "true", "aria-label": "חדש: מצב אופליין" },
      h("h3", { text: "חדש: מצב אופליין" }),
      h("p", { class: "legend", text: (on ? "מצב אופליין כבר פועל אצלך: " : "") + "אפשר לקרוא ולכתוב בפורום גם בלי רשת. התוכן נשמר במחשב הזה, וכשהרשת חוזרת, מה שכתבת נשלח לבד." }),
      h("p", { class: "legend", text: "במחשב משותף כדאי לכבות. אפשר לשנות בכל עת בהגדרות אישיות, בחלק ״החשבון״." }),
      h("div", { class: "row end" },
        h("button", { class: "side-empty-link", type: "button", onclick: function () { closeModal(); go("__settings"); } }, "להגדרות"),
        h("span", { class: "spacer" }),
        on ? h("button", { class: "btn quiet", type: "button", onclick: function () { window.LADAAT_DB.offlineCopy(false); closeModal(); toast("מצב אופליין כבוי במחשב הזה, ומה שנשמר בו נמחק."); } }, "לכבות") : null,
        on ? h("button", { class: "btn", type: "button", onclick: done }, "הבנתי")
          : h("button", { class: "btn", type: "button", onclick: function () { window.LADAAT_DB.offlineCopy(true); closeModal(); toast("מצב אופליין פועל."); } }, "להפעיל")));
  }
  var MSG_FRAME = { mazal: 1, gift: 1, welcomed: 1, blessShow: 1, welcome: 1, offlineIntro: 1, offlineFull: 1, invite: 1, invJoined: 1, profileNeeded: 1 };
  function renderModal() {
    // the same window drawn again (a redraw of the page) comes back as it stands, with no rise and no fade: only a window opened now moves in
    var old = document.getElementById("overlay"), again = !!(old && old.__m && old.__m === ui.modal); if (old) old.remove();
    var m = ui.modal; if (!m) return;
    if (!old) modalBackKeep();   // a window opened now, not one drawn again
    if (m.kind === "train" && !isAdmin()) { ui.modal = null; return; }
    var box = m.kind === "hush" ? hushModal() : m.kind === "delForum" ? delForumModal(m) : m.kind === "profileNeeded" ? profileNeededModal(m) : m.kind === "offlineIntro" ? offlineIntroModal(m) : m.kind === "offlineFull" ? offFullModal() : m.kind === "sdShare" ? sdShareModal(m) : m.kind === "askIdea" ? askIdeaModal(m) : m.kind === "mailAsk" ? mailAskModal(m) : m.kind === "blessWrite" ? blessWriteModal(m) : m.kind === "blessShow" ? blessShowModal(m) : m.kind === "slow" ? slowModal(m) : m.kind === "serialAdd" ? serialAddModal(m) : m.kind === "lineAdd" ? lineAddModal(m) : m.kind === "track" ? trackModal(m) : m.kind === "threadSources" ? threadSourcesModal(m) : m.kind === "welcome" ? welcomeModal(m) : m.kind === "gift" ? giftModal(m) : m.kind === "mazal" ? mazalModal(m) : m.kind === "welcomed" ? welcomedModal(m) : m.kind === "simcha" ? simchaModal() : m.kind === "aiConsent" ? aiConsentModal(m) : m.kind === "daf" ? dafModal(m) : m.kind === "dafim" ? dafimModal(m) : m.kind === "source" ? sourceModal(m) : m.kind === "study" ? studyModal() : m.kind === "train" ? trainModal(m) : m.kind === "profile" ? profileModal() : m.kind === "mail" ? mailModal(m) : m.kind === "credits" ? creditsModal(m) : m.kind === "link" ? linkModal(m) : m.kind === "event" ? eventModal(m) : m.kind === "search" ? searchModal() : m.kind === "keys" ? keysModal() : m.kind === "chavruta" ? chavrutaModal() : m.kind === "recommend" ? recommendModal(m) : m.kind === "invite" && m.noteId ? inviteModal(m) : m.kind === "circleMembers" ? circleMembersModal() : m.kind === "toGroup" ? toGroupModal(m) : m.kind === "contact" ? contactModal(m) : m.kind === "sheet" ? sheetModal(m) : m.kind === "forward" ? forwardModal(m) : m.kind === "file" ? fileModal(m) : m.kind === "tourAsk" ? tourAskModal() : m.kind === "hide" ? hideModal(m) : m.kind === "waitingApps" ? waitingAppsModal() : m.kind === "aitour" ? aiTourModal(m) : m.kind === "invJoined" ? invJoinedModal(m) : m.kind === "branch" ? branchModal(m) : m.kind === "sig" ? sigModal() : peopleModal(m);
    // a window that brings a message (Moshe 24.11.2026, offer ב of the mock-up): the frame of "בקשה קטנה", a fine blue line outside and a
    // gold hairline inside, a short gold line along the top, and ❦ under the title. Only the messages: never the tour, the guide, a form or a
    // delete confirmation
    if (MSG_FRAME[m.kind]) {
      box.classList.add("msg-frame");
      var ttl = box.querySelector("h2, h3");
      if (ttl && !box.querySelector(".hush-orn, .msg-orn")) ttl.after(h("div", { class: "msg-orn", "aria-hidden": "true" }, h("span", { class: "l" }), h("span", { class: "g", text: "❦︎" }), h("span", { class: "l e" })));
    }
    if (m.kind !== "profileNeeded" && m.kind !== "hush") box.insertBefore(h("button", { class: "modal-x", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: closeModal }, icon("close")), box.firstChild);
    var overlay = h("div", { class: "overlay", id: "overlay", onclick: function (e) { if (e.target === overlay && m.kind !== "profileNeeded" && m.kind !== "hush") closeModal(); } }, box);
    overlay.__m = m; if (again) overlay.classList.add("redraw");
    document.body.appendChild(overlay);
    // the window grows from the button that opened it (its spring stays the shared MODAL_RISE one)
    if (!again && !STILL && Date.now() - lastPress.t < 800) setOrigin(box, lastPress.x, lastPress.y);
    // the first box to write in takes the cursor; a window without one gives it to its main button, so Enter confirms it, and the box
    // behind (a chat's, where Enter sends) no longer keeps it (יוסי 2.12.2026: "אנטר לא עובד" in "אישור ושליחה"). Not "ביטול", not a deletion
    if (m.kind !== "train" && m.kind !== "credits" && m.kind !== "aitour") {
      var f = overlay.querySelector("input:not([type=checkbox]):not([type=radio]), textarea");
      if (!f) { var bs = overlay.querySelectorAll(".modal .btn:not(.quiet):not(.danger), .modal .btn-main"); f = bs[bs.length - 1]; if (f && /מחק|מחיק|הסר|ביטול/.test(f.textContent)) f = null; }
      if (f) f.focus({ preventScroll: true });
      else if (document.activeElement && !overlay.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur();
    }
  }

  // "בקשה קטנה מהנהלת בית המדרש" (Moshe 23.11.2026, offer 1 of the mock-up): a double fine frame, blue outside and a gold hairline inside,
  // the title in the display face and the ornament between two gold lines under it; no warning sign. The words are Moshe's, as he wrote them.
  // No X and no closing by a click outside: it goes only with "הבנתי", which is saved in the member's prefs (05-render-top)
  function hushModal() {
    // the page is drawn again, so a new member's welcome (and the tour after it) comes next, as after the welcome's own end()
    function ok() { prefsOf(state.me).hushOk = Date.now(); save(); closeModal(); render(); }
    return h("div", { class: "modal hush-modal", role: "dialog", "aria-modal": "true", "aria-labelledby": "hush-title" },
      h("div", { class: "hush-in" },
        h("h2", { id: "hush-title", text: "בקשה קטנה מהנהלת בית המדרש" }),
        h("div", { class: "hush-orn", "aria-hidden": "true" }, h("span", { class: "hush-line" }), h("span", { class: "hush-glyph", text: "❦\uFE0E" }), h("span", { class: "hush-line end" })),
        h("p", { text: "בית המדרש עדיין מצומצם וקטן, ולכן נבקש ממך לא לספר עליו לאחרים, כדי למנוע אי נעימויות." }),
        h("p", { text: "אם יש חבר שהיית רוצה שיצטרף, המלץ עליו להנהלה, בפנייה להנהלה או בצ'אט הפרטי, וההזמנה תישלח אליו מטעם בית המדרש." }),
        h("p", { class: "hush-sign" }, "בברכה,", h("br"), "הנהלת בית המדרש ״לדעת״"),
        h("button", { class: "btn btn-main", type: "button", onclick: ok }, "הבנתי")));
  }

  // ---------- silent removal by the management (update-24.sql) ----------
  // a removed thread or private space disappears for everyone, with no trace and no notification;
  // it is only marked, and "שרשורים שנמחקו" in the management screen brings it back
  function hideLabel(what, s) { return what === "thread" ? "השרשור" : what === "post" ? "ההודעה" : s && s.kind === "forum" ? "הפורום" : "השיחה"; }
  function hideModal(m) {
    var s = m.what === "space" ? space(m.id) : null, label = hideLabel(m.what, s);
    return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "מחיקת " + label },
      h("h3", { text: "מחיקת " + label }),
      m.fromLead ? h("p", { text: "זו ההודעה הפותחת של השרשור. בלעדיה השרשור יישאר בלי פתיחה, ולכן המחיקה תחול על השרשור כולו." }) : null,
      h("p", { text: label + " ״" + m.title + "״ " + (label === "ההודעה" || label === "השיחה" ? "תיעלם" : "ייעלם") + " מהאתר לכל החברים, בלי הודעה ובלי סימן שהיה כאן משהו." }),
      h("p", { class: "legend", text: "אם תתחרט, אפשר להחזיר " + (label === "ההודעה" || label === "השיחה" ? "אותה" : "אותו") + " מ״שרשורים שנמחקו״ שבניהול." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn", type: "button", onclick: function () { ui.modal = null; renderModal(); setHidden(m.what, m.id, m.title, true); } }, m.fromLead ? "מחיקת השרשור כולו" : "מחיקה")));
  }
  function setHidden(what, id, title, on) {
    var s = what === "space" ? space(id) : null, label = hideLabel(what, s), fem = label === "ההודעה" || label === "השיחה";
    var log = (on ? "מחק את " : "החזיר את ") + label + " ״" + title + "״";
    // leave the removed item before it disappears
    if (on && (what === "thread" ? ui.thread === id || ui.peekThread === id : ui.space === id || ui.peek === id)) {
      // a discussion: back to the forum (or the private-space viewer) it was in; a space: out of it
      if (what === "thread") { if (ui.peekThread === id) ui.peekThread = null; else ui.thread = null; }
      else { ui.thread = null; ui.peekThread = null; ui.peek = null; ui.space = isAdmin() ? "__spaces" : "__home"; }
    }
    if (LIVE) {
      window.LADAAT_DB.hide(what, id, on).then(function () {
        adminLog(log); save(); refreshLive(true);
        toast(label + (on ? (fem ? " נמחקה" : " נמחק") : (fem ? " הוחזרה" : " הוחזר"))); if (ui.space === "__hidden") loadHidden();
      }, function (e) { toast(calmErr(e, "hide", "הפעולה לא הצליחה. נסה שוב בעוד רגע.")); });
      return;
    }
    // the prototype keeps the removed item aside, with the notifications that point to it
    state.hiddenItems = state.hiddenItems || [];
    if (on) {
      var item = { what: what, id: id, title: title, at: Date.now(), by: state.me, threads: [], notes: [] };
      if (what === "post") {
        var at = findPost(id); if (!at) return;
        item.post = at.list.find(function (p) { return p.id === id; }); item.spaceId = at.s.id; item.threadId = at.t ? at.t.id : null;
        item.spaceName = at.t ? at.t.title : spaceTitle(at.s); item.members = [item.post.author];
        at.list.splice(at.list.indexOf(item.post), 1);
        item.notes = (state.notes || []).filter(function (n) { return (n.target || {}).p === id; });
        state.notes = (state.notes || []).filter(function (n) { return item.notes.indexOf(n) === -1; });
        state.hiddenItems.push(item);
        adminLog(log); save(); render(); toast("ההודעה נמחקה"); return;
      }
      if (what === "thread") { item.threads = state.threads.filter(function (t) { return t.id === id; }); item.spaceName = (space((item.threads[0] || {}).spaceId) || {}).name || ""; }
      else { item.space = s; item.spaceKind = s.kind; item.members = s.members.slice(); item.threads = state.threads.filter(function (t) { return t.spaceId === id; }); state.spaces = state.spaces.filter(function (x) { return x.id !== id; }); }
      var gone = item.threads.map(function (t) { return t.id; });
      state.threads = state.threads.filter(function (t) { return gone.indexOf(t.id) === -1; });
      item.notes = (state.notes || []).filter(function (n) { var g = n.target || {}; return gone.indexOf(g.t) !== -1 || (what === "space" && g.s === id); });
      state.notes = (state.notes || []).filter(function (n) { return item.notes.indexOf(n) === -1; });
      state.hiddenItems.push(item);
    } else {
      var back = state.hiddenItems.find(function (x) { return x.what === what && x.id === id; });
      if (back && back.post) {
        var home = back.threadId ? thread(back.threadId) : space(back.spaceId), list = home && (back.threadId ? home.posts : home.messages);
        if (list) { list.push(back.post); list.sort(function (a, b) { return a.ts - b.ts; }); }
        state.notes = (state.notes || []).concat(back.notes); state.hiddenItems = state.hiddenItems.filter(function (x) { return x !== back; });
      } else if (back) {
        if (back.space) state.spaces.push(back.space);
        state.threads = state.threads.concat(back.threads); state.notes = (state.notes || []).concat(back.notes);
        state.hiddenItems = state.hiddenItems.filter(function (x) { return x !== back; });
      }
    }
    adminLog(log); save(); render(); toast(label + (on ? (fem ? " נמחקה" : " נמחק") : (fem ? " הוחזרה" : " הוחזר")));
  }
  var hiddenList = null;
  function loadHidden() {
    if (!LIVE) { hiddenList = (state.hiddenItems || []).slice().reverse(); return; }
    window.LADAAT_DB.hidden().then(function (list) { hiddenList = list; if (ui.space === "__hidden") renderMain(); },
      function (e) { hiddenList = []; toast(calmErr(e, "hidden list", "לא הצלחנו לקרוא את הרשימה. נסה שוב בעוד רגע.")); });
  }
  function renderHidden() {
    if (!LIVE || hiddenList === null) loadHidden();
    var list = hiddenList;
    function where(x) {
      if (x.what === "thread") return "שרשור · " + (x.spaceName || "");
      if (x.what === "post") return "הודעה של " + (x.members && x.members[0] ? user(x.members[0]).name : "חבר") + " · " + (x.spaceName || "");
      var kind = (x.spaceKind || (x.space || {}).kind) === "forum" ? "פורום פרטי" : "צ'אט";
      return kind + (x.members && x.members.length ? " · " + x.members.map(first).join(", ") : "");
    }
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { hiddenList = null; go("__admin"); } }, "לניהול"),
        h("h2", { text: "שרשורים שנמחקו" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "מה שנמחק כאן אינו גלוי לאף חבר, ואין לו זכר באתר. שחזור מחזיר אותו בדיוק כפי שהיה, עם ההודעות שבו." }),
      list === null ? h("div", { class: "panel" }, skel(3)) :
      list.length ? h("div", { class: "panel" }, h("ul", { class: "inv-list" }, list.map(function (x) {
        return h("li", null,
          h("div", { style: "flex:1;min-width:0" },
            h("b", { text: x.title || (x.what === "space" ? "צ'אט פרטי" : "שרשור") }),
            h("div", { class: "where", text: where(x) + " · נמחק " + ago(x.at) + (x.by ? " על ידי " + user(x.by).name : "") })),
          h("button", { class: "act", type: "button", onclick: function () { setHidden(x.what, x.id, x.title || "", false); if (!LIVE) { hiddenList = null; renderMain(); } } }, icon("reply"), "שחזור"));
      }))) : h("div", { class: "panel empty", text: "לא נמחק דבר." }));
  }

  // ---------- the keyboard shortcuts, on the pointer (Moshe 25.11.2026: "כל מקשי הקיצור יופיעו כשעומדים על הכפתור, בחלונית צפה קטנה,
  // עדינה, אלגנטית וברורה") ----------
  // One small floating note for the whole site: half a second over a button that has a key, and it shows the action's name and the key
  // in a small box beside it. No shortcut line stays on the screen (the site review, item 24). The buttons are found by a map of
  // selectors, so the code that draws them is untouched; the same keys as the "?" window (26b: keysModal)
  (function () {
    var KEYS = [
      // the top bar's tabs: a quiet line on what each one holds (Moshe 27.11.2026), no key
      [function (b) { return b.closest("#topnav") && b.getAttribute("data-hint"); }, function (b) { return b.getAttribute("data-hint"); }, ""],
      // the format bar: its buttons already carry their key in the title ("מודגש · Ctrl+B")
      [function (b) { return b.closest(".fmt-bar") && /(Ctrl|Alt)\+\S+/.test(b.getAttribute("title") || ""); }, function (b) { return b.getAttribute("aria-label"); }, function (b) { return (b.getAttribute("title") || "").match(/(Ctrl|Alt)\+\S+/)[0]; }],
      [function (b) { return b.type === "submit" && b.closest(".chat-panel form.composer, .dock-panel form.composer"); }, "שליחה", "Enter"],
      [function (b) { return b.type === "submit" && b.closest("form.composer.panel"); }, "שליחה", "Ctrl+Enter"],
      [function (b) { return b.type === "submit" && b.closest("form.composer") && !b.closest(".new-card"); }, "שליחה", "Enter"],
      [function (b) { return b.type === "submit" && b.closest(".new-card"); }, "פרסום", "Ctrl+Enter"],
      [function (b) { return b.id === "searchbtn"; }, "חיפוש", "Ctrl+K"],
      [function (b) { return b.id === "pub"; }, "כתיבה חדשה", "C"],
      [function (b) { return b.classList.contains("modal-x"); }, "סגירה", "Esc"],
      [function (b) { return b.getAttribute("aria-label") === "השב" || b.textContent.trim() === "השב"; }, "השב", "R"],
      [function (b) { return b.classList.contains("hist") && /^חזרה/.test(b.getAttribute("aria-label") || ""); }, "חזרה", "Alt+→"],
      [function (b) { return b.classList.contains("hist") && /^קדימה/.test(b.getAttribute("aria-label") || ""); }, "קדימה", "Alt+←"],
      [function (b) { return b.classList.contains("lx-next"); }, "ההודעה הבאה שלא קראת", "N"],
      [function (b) { return b.closest("#side") && b.textContent.trim() === "לא נקראו"; }, "לא נקראו", "G U"],
      [function (b) { return b.classList.contains("me-item") && b.textContent.trim() === "שמורים"; }, "שמורים", "G S"]];
    var tip = null, timer = 0, on = null;
    function keyOf(b) {
      for (var i = 0; i < KEYS.length; i++) {
        var k = KEYS[i]; if (!k[0](b)) continue;
        return { label: typeof k[1] === "function" ? k[1](b) : k[1], key: typeof k[2] === "function" ? k[2](b) : k[2] };
      }
      return null;
    }
    function hide() {
      clearTimeout(timer); timer = 0;
      if (on && on.hasAttribute("data-kbd-title")) { on.setAttribute("title", on.getAttribute("data-kbd-title")); on.removeAttribute("data-kbd-title"); }
      on = null; if (tip) tip.hidden = true;
    }
    function show(b, k) {
      if (!b.isConnected) return;
      // the browser's own title would stand beside ours: it waits while ours is shown
      if (b.hasAttribute("title")) { b.setAttribute("data-kbd-title", b.getAttribute("title")); b.removeAttribute("title"); }
      if (!tip) { tip = h("div", { class: "kbd-tip", role: "tooltip", hidden: true }); document.body.appendChild(tip); }
      var lab = h("span", { class: "kbd-l", text: k.label });
      if (k.key) tip.replaceChildren(lab, h("kbd", { dir: "ltr", text: k.key })); else tip.replaceChildren(lab);
      tip.hidden = false;
      var r = b.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      var left = Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)), top = r.bottom + 8;
      if (top + th > innerHeight - 8) top = r.top - th - 8;
      tip.style.left = Math.round(left) + "px"; tip.style.top = Math.round(top) + "px";
    }
    document.addEventListener("mouseover", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (b === on) return;
      hide(); if (!b || b.disabled) return;
      var k = keyOf(b); if (!k || !k.label) return;
      on = b; timer = setTimeout(function () { if (on === b) show(b, k); }, 500);
    });
    document.addEventListener("mouseout", function (e) { if (on && (!e.relatedTarget || !on.contains(e.relatedTarget))) hide(); });
    ["mousedown", "keydown", "wheel"].forEach(function (t) { document.addEventListener(t, hide, true); });
    window.addEventListener("blur", hide);
  })();
