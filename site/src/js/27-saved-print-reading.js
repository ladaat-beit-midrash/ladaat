  // ---------- follow and bookmarks ----------
  function follows() { state.follows = state.follows || {}; return state.follows[state.me] = state.follows[state.me] || []; }
  function isFollowing(t) { return follows().indexOf(t.id) !== -1; }
  // whoever opens a thread or writes in it follows it from then on (they can stop from the thread's ״מעקב״ button);
  // ui.unfollowed remembers a thread the person chose to stop following, so writing again does not force it back
  function autoFollow(t) {
    var f = follows();
    var off = (state.unfollowed = state.unfollowed || {})[state.me] || [];
    if (f.indexOf(t.id) === -1 && off.indexOf(t.id) === -1) f.push(t.id);
  }
  // followers hear about each new message in the thread, unless it already reached them as a tag or a reply
  function followNotes(t, p) {
    var s = space(t.spaceId), parent = p.replyTo && t.posts.find(function (q) { return q.id === p.replyTo; });
    // a member who chose "לעקוב אחרי כל הדיונים" (settings, pref.followAll) hears about every discussion they can see, except one they muted
    var heard = Object.keys(state.follows || {});
    state.users.forEach(function (u) { if (heard.indexOf(u.id) === -1 && (prefsOf(u.id) || {}).followAll) heard.push(u.id); });
    heard.forEach(function (uid) {
      var mine = ((state.follows || {})[uid] || []).indexOf(t.id) !== -1, all = !!(prefsOf(uid) || {}).followAll && ((state.unfollowed || {})[uid] || []).indexOf(t.id) === -1;
      if (uid === p.author || !(mine || all)) return;
      if (!s.public && s.members.indexOf(uid) === -1) return;
      if (parent && parent.author === uid) return;
      var u = user(uid); if (String(p.text).indexOf("@" + u.name) !== -1) return;
      // the one who opened it reads "שלך" (Yossi 13.11.2026; on the real site update-118.sql writes the same)
      notify(state, uid, "follow", me().name + " כתב " + W("בדיון", "בחידוש") + (uid === t.author ? " שלך: \"" : " שאתה עוקב אחריו: \"") + t.title + "\"", { s: s.id, t: t.id, p: p.id });
    });
  }
  // "עדכנו אותי" / "אל תעדכנו אותי": following a thread is the follows list; stopping adds it to the muted list (state.unfollowed),
  // which keeps its bell notices and its emails away (myNotes here; mail_claim in update-42.sql) and keeps writing in it from following again
  function followBtn(t) {
    var on = isFollowing(t);
    return h("button", { class: "act follow-btn", type: "button", "aria-pressed": on ? "true" : "false",
      title: on ? "לא להתריע על הודעות חדשות בדיון הזה, בפעמון ובמייל" : "להתריע על כל הודעה חדשה בדיון הזה",
      onclick: function () {
        var list = follows(), i = list.indexOf(t.id);
        var off = (state.unfollowed = state.unfollowed || {})[state.me] = state.unfollowed[state.me] || [];
        if (i === -1) { list.push(t.id); var j = off.indexOf(t.id); if (j !== -1) off.splice(j, 1); }
        else { list.splice(i, 1); if (off.indexOf(t.id) === -1) off.push(t.id); }
        save(); render(); renderBell(); toast(i === -1 ? "נעדכן אותך על הודעות חדשות בדיון" : "לא נעדכן אותך על הדיון הזה");
      } }, icon("bell"), on ? "במעקב" : "מעקב");
  }

  // ---------- שמורים: a message or a whole thread a member keeps for later (kept in the member's own prefs) ----------
  // after update-44.sql the list is the member's own private table (state.saved); before it, and in the demo, it stays in prefs
  function savedList() { if (state.v44) return state.saved = state.saved || []; var p = prefsOf(state.me); return p.saved = p.saved || []; }
  function savedIdx(tid, pid) { return savedList().findIndex(function (x) { return x.t === tid && (x.p || null) === (pid || null); }); }
  function saveBtn(t, p) {
    var on = savedIdx(t.id, p ? p.id : null) !== -1;
    return h("button", { class: "act save-btn", type: "button", "aria-pressed": on ? "true" : "false", title: on ? "להסיר מהשמורים" : "לשמור, לחזור אליו מעמוד ״שמורים״",
      onclick: function () {
        var l = savedList(), i = savedIdx(t.id, p ? p.id : null);
        if (i === -1) l.push({ t: t.id, p: p ? p.id : null, ts: Date.now() }); else { l.splice(i, 1); laterMark(t.id, p ? p.id : null, false); }
        save(); render(); toast(i === -1 ? "נשמר ב״שמורים״" : "הוסר מהשמורים");
        // a small confirming pop on the button that was just saved
        if (i === -1) popOn(p ? "#post-" + p.id + " .save-btn" : "#main .save-btn[aria-pressed=\"true\"]");
      } }, icon("bookmark"), on ? "שמור" : "שמירה");
  }
  var savedShown = {};
  // something saved in a discussion older than what the page holds (Moshe 12.11.2026, found by the QA worker): it is read on demand, once,
  // and shown meanwhile as a quiet "loading" row; only what turns out to be gone, or closed to the member, leaves the list
  var savedLoad = {};
  function savedFetch(x) {
    var k = x.t + "/" + (x.p || "");
    if (savedLoad[k] || !LIVE) return savedLoad[k] || "done";
    savedLoad[k] = "loading";
    var db = window.LADAAT_DB, job = x.p && db.loadPost ? db.loadPost(x.p) : db.loadThread && db.loadThread(x.t) ? db.threadLoaded(x.t) : null;
    Promise.resolve(job).then(function () {}, function () {}).then(function () { savedLoad[k] = "done"; setTimeout(function () { if (ui.space === "__saved") renderMain(); }, 150); });
    return "loading";
  }
  function renderSaved() {
    var waiting = 0;
    var rows = savedList().map(function (x) {
      var t = thread(x.t), s = t && space(t.spaceId);
      var p = t && x.p ? t.posts.find(function (q) { return q.id === x.p; }) : null;
      if (!t || (x.p && !p && t.older)) { if (savedFetch(x) === "loading") waiting++; return null; }
      if (!s || !canSee(s) || threadHidden(t)) return null;
      if (x.p && (!p || p.deleted)) return null;
      return { x: x, t: t, s: s, p: p };
    }).filter(Boolean).sort(function (a, b) { return b.x.ts - a.x.ts; });
    // "לעיון בהמשך" (update-238): the marked ones, under a filter of their own; the filter shows only while something is marked
    rows.forEach(function (r) { r.later = isLater(r.t.id, r.p ? r.p.id : null); });
    var nLater = rows.filter(function (r) { return r.later; }).length, nAll = rows.length;
    if (!nLater) ui.savedLater = false;
    if (ui.savedLater) rows = rows.filter(function (r) { return r.later; });
    function row(r) {
      var lead = r.p || r.t.posts.find(function (q) { return !q.deleted; });
      // something saved in the last minute settles in at the top, once
      var sk = r.t.id + "/" + (r.p ? r.p.id : ""), nw = !STILL && Date.now() - r.x.ts < 60000 && !savedShown[sk]; savedShown[sk] = 1;
      return h("li", { class: nw ? "saved-in" : null }, h("div", { class: "feed-row saved-row" },
        h("button", { class: "saved-open", type: "button", onclick: function () { go(r.s.id, r.t.id, r.p ? r.p.id : null); } },
          h("span", { class: "t" },
            h("span", { class: "row", style: "gap:6px" }, h("b", { text: r.t.title }), h("span", { class: "chip", text: r.p ? "הודעה" : "שרשור" }),
              r.later ? h("span", { class: "later-mark" }, icon("later"), "לעיון בהמשך") : null),
            h("span", { class: "where", text: (lead ? user(lead.author).name + " · " : "") + spaceTitle(r.s) + " · נשמר " + ago(r.x.ts) }),
            lead ? bodyEl(snippet(lead.text, 200)) : null)),
        r.later ? h("button", { class: "act", type: "button", title: "להוריד מ״לעיון בהמשך״. ההודעה נשארת בשמורים", onclick: function () {
          laterMark(r.t.id, r.p ? r.p.id : null, false); renderMain(); toast("סומן שסיימת. ההודעה נשארת בשמורים");
        } }, icon("tick"), "סיימתי") : null,
        h("button", { class: "act", type: "button", onclick: function () {
          var l = savedList(), i = savedIdx(r.t.id, r.p ? r.p.id : null); if (i !== -1) l.splice(i, 1); laterMark(r.t.id, r.p ? r.p.id : null, false); save(); renderMain(); toast("הוסר מהשמורים");
        } }, "הסרה")));
    }
    return h("div", { class: "main" },
      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { go("__home"); } }, "לדף האישי"), h("h2", { text: "שמורים" }), h("span", { class: "chip pub", text: String(nAll) }),
        nLater ? h("span", { class: "spacer" }) : null,
        nLater ? h("div", { class: "seg", role: "group", "aria-label": "מה להציג" }, [[false, "הכול · " + nAll], [true, "לעיון בהמשך · " + nLater]].map(function (x) {
          return h("button", { type: "button", "aria-pressed": !!ui.savedLater === x[0] ? "true" : "false", onclick: function () { ui.savedLater = x[0]; renderMain(); } }, x[1]);
        })) : null),
      h("p", { class: "legend", text: "הודעות ושרשורים ששמרת. הרשימה אישית, ואף חבר אחר לא רואה אותה." }),
      waiting ? h("p", { class: "legend", text: waiting === 1 ? "טוען פריט שמור אחד מדיון ישן…" : "טוען " + waiting + " פריטים שמורים מדיונים ישנים…" }) : null,
      rows.length ? h("div", { class: "panel" }, h("ul", { class: "feed" }, rows.map(row)))
        : waiting ? null : emptyAct("עוד לא שמרת כלום. בכל הודעה ובכל שרשור יש כפתור ״שמירה״, והוא שומר אותם כאן.", "לדיונים בפורום", function () { go("general"); }));
  }

  // "סימון כלא נקרא": the thread comes back as unread, from the last message somebody else wrote in it
  // the thread's "⋯ אפשרויות": a small menu that grows from its button and closes faster, on a click outside or Escape;
  // deleting comes last, in calm red, after a hairline
  // pins a discussion at the head of "בית המדרש", or lets it go: from the discussion's ⋯ and from the ⋯ of any message in it (the management)
  function pinToggle(t) {
    t.pinned = !t.pinned; adminLog((t.pinned ? "נעץ את השרשור" : "ביטל נעיצה של השרשור") + " ״" + t.title + "״"); save(); renderMain();
    toast(t.pinned ? "הדיון ננעץ בראש בית המדרש" : "הנעיצה בוטלה");
  }
  function threadMore(s, t, canPin, facesOn) {
    var open = ui.thMore === t.id;
    var btn = h("button", { class: "act th-more-btn", type: "button", "aria-haspopup": "menu", "aria-expanded": open ? "true" : "false", title: "אפשרויות", "aria-label": "אפשרויות",
      onclick: function (e) {
        e.stopPropagation();
        if (open) { closeThreadMore(); return; }
        ui.thMore = t.id; renderMain();
        var m = document.querySelector(".th-menu"), b = document.querySelector(".th-more-btn");
        if (m && b) { var r = b.getBoundingClientRect(); springIn(m, r.left + r.width / 2, r.bottom); var f = m.querySelector("button"); if (f) f.focus({ preventScroll: true }); }
      } }, icon("more"));
    if (!open) return h("span", { class: "th-more" }, btn);
    var del = isAdmin() ? h("button", { class: "act danger", type: "button", onclick: function () { ui.thMore = null; openModal({ kind: "hide", what: "thread", id: t.id, title: t.title }); } }, icon("trash"), "מחיקת השרשור")
      : ownThreadDeletable(t) ? h("button", { class: "act danger" + (ui.confirmDelThread === t.id ? " armed" : ""), type: "button", title: "אפשר למחוק את השרשור רק כל עוד אף אחד אחר לא כתב בו",
          onclick: function () { if (ui.confirmDelThread === t.id) { ui.thMore = null; deleteOwnThread(s, t); } else { ui.confirmDelThread = t.id; renderMain(); } } },
          icon("trash"), ui.confirmDelThread === t.id ? "ללחוץ שוב למחיקת השרשור" : "מחיקת השרשור") : null;
    return h("span", { class: "th-more" }, btn,
      h("div", { class: "th-menu", role: "menu", "aria-label": "אפשרויות", onclick: function (e) { e.stopPropagation(); },
        onkeydown: function (e) { if (e.key === "Escape") closeThreadMore(true); } },
        // pinning first, for the management (a member asked "איך עושים נעיצה?", 28.11.2026: it was eighth of ten)
        canPin ? h("button", { class: "act", type: "button", onclick: function () { ui.thMore = null; pinToggle(t); } }, icon("pin"), t.pinned ? "ביטול הנעיצה" : "נעיצה בראש בית המדרש") : null,
        // moved here from the head of the discussion (the simplification scan, 12.11.2026): search, the way of reading, and "סימון כלא נקרא"
        h("button", { class: "act", type: "button", title: "חיפוש בכל ההודעות של השרשור", onclick: function () { ui.thMore = null; ui.tsOpen = ui.tsOpen === t.id ? null : t.id; ui.tsQ = ""; renderMain(); var q = document.getElementById("ts-q"); if (q) q.focus(); } }, icon("search"), "חיפוש בשרשור"),
        facesOn ? null : (function (to) {
          // the member's choice is kept with their settings (Moshe 12.11.2026), and every discussion opens the way they last read
          return h("button", { class: "act", type: "button", title: to === "flow" ? "כל ההודעות לפי סדר הכתיבה" : "כל תגובה מתחת להודעה שהיא עונה לה",
            onclick: function () { ui.thMore = null; ui.threadMode = to; if (state.me) { prefsOf(state.me).threadMode = to; save(); } renderMain(); } },
            icon(to === "flow" ? "textlines" : "msgs"), to === "flow" ? "קריאה רציפה" : "עץ הדיון");
        })(ui.threadMode === "flow" ? "tree" : "flow"),
        unreadBtn(s, t),
        readBtn(),
        THREAD_SOURCES ? h("button", { class: "act", type: "button", title: "כל המקורות שהוזכרו בשרשור, וליד כל אחד ההודעות שציטטו אותו",
          onclick: function () { ui.thMore = null; renderMain(); openModal({ kind: "threadSources", t: t.id }); } }, icon("book"), "מקורות הדיון") : null,
        h("button", { class: "act", type: "button", title: "הדפסה או שמירה כ-PDF", onclick: function () { ui.thMore = null; renderMain(); printThread(); } }, icon("print"), "הדפסה / PDF"),
        h("button", { class: "act", type: "button", title: "שמירת השרשור כקובץ HTML (Ctrl+S)", onclick: function () { ui.thMore = null; renderMain(); exportThread(s, t); } }, icon("download"), "ייצוא ל-HTML"),
        (t.author === state.me || isAdmin()) && t.kind !== "inspiration" && t.kind !== "article" ? h("button", { class: "act", type: "button", title: "התשובות יוצגו זו לצד זו, בלי תשובה נבחרת",
          onclick: function () { t.faces = !t.faces; ui.thMore = null; save(); renderMain(); toast(t.faces ? "הדיון מוצג כשבעים פנים" : "הדיון חזר לתצוגה הרגילה"); } }, icon("book"), t.faces ? "ביטול ״שבעים פנים״" : "שבעים פנים") : null,
        del ? h("span", { class: "th-menu-sep", "aria-hidden": "true" }) : null,
        del));
  }
  // refocus: closed from the keyboard, the focus goes back to the ⋯ button (drawn anew)
  function closeThreadMore(refocus) {
    if (!ui.thMore) return;
    var m = document.querySelector(".th-menu"); ui.thMore = null; ui.confirmDelThread = null;
    function done() { renderMain(); if (refocus) { var b = document.querySelector(".th-more-btn"); if (b) b.focus({ preventScroll: true }); } }
    if (!m || STILL) { done(); return; }
    m.classList.add("sf-out"); setTimeout(done, 150);
  }
  document.addEventListener("click", function () { if (ui.thMore) closeThreadMore(); });
  // iconOnly: the small envelope with a dot in the thread's header; the full wording stays in its tooltip and in the "⋯" menu
  function unreadBtn(s, t, iconOnly) {
    return h("button", { class: "act" + (iconOnly ? " ic-only" : ""), type: "button", title: iconOnly ? "סימון כלא נקרא: השרשור יחזור ל״לא נקראו״" : "השרשור יחזור ל״לא נקראו״",
      "aria-label": iconOnly ? "סימון כלא נקרא" : null, onclick: function () {
      ui.thMore = null;
      var others = t.posts.filter(function (p) { return p.author !== state.me && !p.deleted; });
      if (!others.length) { toast("אין בשרשור הודעות של אחרים לסמן"); return; }
      markUnread("t:" + t.id, others[others.length - 1].ts - 1);
      go(s.id); toast("השרשור סומן כלא נקרא. הוא מחכה לך ב״לא נקראו״ שבסרגל הצד");
    } }, icon(iconOnly ? "unreadDot" : "unread"), iconOnly ? null : "סימון כלא נקרא");
  }

  // search inside one thread: every message of it, whether or not it is on screen; a click goes to the message
  function threadSearch(s, t) {
    if (ui.tsOpen !== t.id) return null;
    var out = h("ul", { class: "feed ts-results" }), count = h("p", { class: "legend", "aria-live": "polite" });
    var input = h("input", { type: "search", id: "ts-q", placeholder: "מילה, ביטוי, שם כותב או מקור בכל ההודעות של השרשור", "aria-label": "חיפוש בשרשור", value: ui.tsQ || "" });
    function run() {
      var q = input.value.trim(); ui.tsQ = q; out.replaceChildren();
      if (!q) { count.textContent = ""; return; }
      var low = q.toLowerCase();
      // the words of the message, and also who wrote it and the sources it brings (Moshe 18.11.2026)
      var srcText = function (p) { return (p.sources || []).map(function (x) { return x ? (x.ref || "") + " " + (x.text || "") : ""; }).join(" "); };
      var hits = t.posts.filter(function (p) {
        if (p.deleted) return false;
        return String(p.text || "").toLowerCase().indexOf(low) !== -1 || String(user(p.author).name || "").toLowerCase().indexOf(low) !== -1 || srcText(p).toLowerCase().indexOf(low) !== -1;
      });
      count.textContent = hits.length ? "נמצאו " + hits.length + " הודעות" : "לא נמצא";
      hits.forEach(function (p) {
        // the piece shown: where the words are in the message; found only in a source, the source; found only in the name, the message's opening
        var txt = String(p.text || "").replace(/\s+/g, " "), at = txt.toLowerCase().indexOf(low);
        if (at === -1) { var st = srcText(p).replace(/\s+/g, " "), sa = st.toLowerCase().indexOf(low); if (sa !== -1) { txt = "מקור: " + st; at = sa + 6; } else at = 0; }
        var from = Math.max(0, at - 60);
        var piece = (from > 0 ? "…" : "") + txt.slice(from, at + q.length + 110) + (at + q.length + 110 < txt.length ? "…" : "");
        out.appendChild(h("li", null, h("button", { class: "feed-row", type: "button", onclick: function () {
          var hidden = !document.getElementById("post-" + p.id);
          if (hidden) { ui.collapsed = {}; renderMain(); }
          setTimeout(function () { flash(p.id); }, hidden ? 60 : 0);
        } }, avatar(p.author), h("span", { class: "t" },
          h("span", { class: "row", style: "gap:6px" }, h("b", null, hl(user(p.author).name, q)), h("span", { class: "where", text: ago(p.ts) })),
          h("span", { class: "snip" }, hl(piece, q))))));
      });
    }
    input.addEventListener("input", run);
    // the cursor comes here when the search opens (the ⋯ menu's button puts it there); a later drawing of the page leaves it where the member is
    setTimeout(run, 0);
    return h("div", { class: "panel ts-box" },
      h("div", { class: "row" }, input, h("button", { class: "act", type: "button", onclick: function () { ui.tsOpen = null; ui.tsQ = ""; renderMain(); } }, "סגירה")),
      count, out);
  }

  // "תגובה כנושא": from a reply's menu, a new thread opens that starts from it. The new thread stays in the same space and keeps the
  // same tags, so a closed tag or a private forum never lets the quoted words reach anyone who could not read the reply. The first
  // message quotes the reply (the quote carries the way back); the author of the reply, and the management, may do it.
  function branchModal(m) {
    var at = findPost(m.pid), p = at && at.list.find(function (q) { return q.id === m.pid; });
    if (!at || !at.t || !p) return h("div", { class: "modal" }, h("p", { text: "ההודעה לא נמצאה." }));
    var t = at.t, s = at.s, err = h("div", { class: "err", "aria-live": "polite" });
    var title = h("input", { type: "text", id: "br-title", maxlength: "120", placeholder: "כותרת לנושא החדש" }); title.value = snippet(p.text, 60).replace(/…$/, "");
    var body = h("textarea", { id: "br-body", rows: 4, placeholder: "מה תרצה להוסיף לפני הציטוט (לא חובה)" });
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "תגובה כנושא", onsubmit: function (e) {
      e.preventDefault();
      if (!title.value.trim()) { err.textContent = "תן לנושא כותרת."; return; }
      var np = { id: uid("p"), author: state.me, text: body.value.trim(), ts: Date.now(), reactions: {}, quote: { author: p.author, text: snippet(p.text, 600), t: t.id, p: p.id } };
      var nt = { id: uid("t"), spaceId: s.id, title: title.value.trim(), author: state.me, ts: Date.now(), posts: [np], tags: (t.tags || []).slice() };
      state.threads.push(nt); autoFollow(nt); newThreadNotes(state, s, nt, np);
      if (p.author !== state.me) notify(state, p.author, "reply", me().name + " פתח את תגובתך כנושא חדש: \"" + nt.title + "\"", { s: s.id, t: nt.id, p: np.id });
      save(); ui.modal = null; renderModal(); go(s.id, nt.id); toast("נפתח נושא חדש מהתגובה");
    } },
      h("h3", { text: "תגובה כנושא" }),
      h("p", { text: "ייפתח נושא חדש באותו מקום, ובראשו התגובה הזאת בציטוט, עם קישור חזרה אל הדיון שבו נכתבה." }),
      quoteBlock({ author: p.author, text: snippet(p.text, 300) }, null, ""),
      h("label", { class: "field", for: "br-title" }, "כותרת", title),
      h("label", { class: "field", for: "br-body" }, "הערה משלך", body),
      err,
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn btn-main", type: "submit" }, "פתיחת הנושא")));
  }
  // the way back printed under a message that started from a reply
  function branchBack(q) {
    var src = q && q.t && thread(q.t), sp = src && space(src.spaceId);
    if (!src || !sp || !canSee(sp) || threadHidden(src)) return null;
    return h("button", { class: "re branch-back", type: "button", onclick: function () { go(src.spaceId, src.id, q.p); } }, "התגובה המקורית, בדיון ״" + src.title + "״");
  }

  // ---------- a personal signature, offered once a member has written 50 messages ----------
  var SIG_MIN = 50;
  function myPostCount() {
    if (state.unread && state.unread.n.me != null) return state.unread.n.me;
    var n = 0, mine = function (p) { if (p.author === state.me && !p.deleted) n++; };
    state.threads.forEach(function (t) { t.posts.forEach(mine); });
    state.spaces.forEach(function (s) { (s.messages || []).forEach(mine); });
    return n;
  }
  function sigAllowed() { return !!prefsOf(state.me).sig || myPostCount() >= SIG_MIN; }
  function sigModal() {
    var pref = prefsOf(state.me), box = h("textarea", { id: "sig-text", rows: 2, maxlength: "140", placeholder: "למשל: ״ולא הבישן למד״" });
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "חתימה אישית", onsubmit: function (e) {
      e.preventDefault(); var v = box.value.trim().slice(0, 140);
      if (v) pref.sig = v; save(); ui.modal = null; renderModal(); render(); if (v) toast("החתימה נשמרה");
    } },
      h("h3", { text: "חתימה אישית" }),
      h("p", { text: "כתבת כבר " + SIG_MIN + " הודעות. אפשר להוסיף חתימה קצרה, והיא תופיע בשקט מתחת להודעות שלך. אפשר לשנות אותה או להסיר אותה בכל עת, בהגדרות האישיות." }),
      h("label", { class: "field", for: "sig-text" }, "החתימה (עד 140 תווים)", box),
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "לא עכשיו"), h("button", { class: "btn btn-main", type: "submit" }, "שמירה")));
  }
  // in the personal settings, only for a member who has reached 50 messages (or already has a signature)
  function sigPanel() {
    var pref = prefsOf(state.me), box = h("textarea", { id: "sig-edit", rows: 2, maxlength: "140", placeholder: "אין חתימה" }); box.value = pref.sig || "";
    return h("div", { class: "panel prefs-panel" }, h("h4", null, "חתימה אישית"),
      h("p", { class: "sub", text: "מופיעה בשקט מתחת להודעות שלך. עד 140 תווים." }),
      h("label", { class: "field", for: "sig-edit", style: "padding:0 16px 8px" }, "החתימה", box),
      h("div", { class: "row", style: "padding:0 16px 14px" },
        h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          var v = box.value.trim().slice(0, 140); if (v) pref.sig = v; else delete pref.sig; pref.sigAsked = true; save(); toast(v ? "החתימה נשמרה" : "החתימה הוסרה");
        } }, "שמירה")));
  }
  function sigLine(id) {
    var sg = id !== AI && (state.prefs[id] || {}).sig;
    return sg ? h("div", { class: "post-sig", text: sg }) : null;
  }

  // ---------- print / save as PDF: only the thread, laid out like a page ----------
  // "ייצוא ל-HTML" (and Ctrl+S on a thread page): the thread saved as one clean, self-contained file with no scripts and nothing loaded from outside.
  // It holds only what this member sees on the page (their own view of the thread); every piece of text is escaped, and the writing marks are drawn
  // by the same code as on the page (bodyEl, which builds DOM nodes and never takes member text as HTML).
  function exportThread(s, t) {
    var E = function (x) { return String(x == null ? "" : x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); };
    var when = hebFmt({ day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
    function body(text) {
      var el = bodyEl(text);
      // a hidden passage keeps only its words (the page's own style darkens them until the mouse rests on them)
      el.querySelectorAll(".spoil-btn").forEach(function (b) { b.remove(); });
      el.querySelectorAll("button").forEach(function (b) { var sp = document.createElement("span"); sp.className = "ref"; sp.textContent = b.textContent; b.replaceWith(sp); });
      el.querySelectorAll("*").forEach(function (n) {
        ["tabindex", "role", "aria-label", "data-note", "data-uid", "data-ref", "style"].forEach(function (a) { n.removeAttribute(a); });
        if (n.tagName === "A" && !/^https?:\/\//i.test(n.getAttribute("href") || "")) n.removeAttribute("href");
      });
      return el.innerHTML;
    }
    var byId = {}; t.posts.forEach(function (p) { byId[p.id] = p; });
    // "איך זה נוגע בי" and the margin notes go into the file too (Moshe 18.11.2026): the personal line under its message, and each margin
    // note under the message it stands beside, after the sentence it is about, with who wrote it (the same notes the member sees on the page)
    var notesOf = {};
    (state.margins || []).forEach(function (n) { if (n && byId[n.post] && n.text) (notesOf[n.post] = notesOf[n.post] || []).push(n); });
    function margins(p) {
      var ns = (notesOf[p.id] || []).slice().sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
      if (!ns.length) return "";
      return "<aside class=\"mn\"><b>הערות בשוליים</b>" + ns.map(function (n) {
        return "<p>" + (n.quote ? "<q>" + E(snippet(n.quote, 200)) + "</q> " : "") + E(n.text) + " <span>· " + E(user(n.by).name) + "</span></p>";
      }).join("") + "</aside>";
    }
    var posts = t.posts.slice().sort(function (a, b) { return a.ts - b.ts; }).map(function (p) {
      if (p.deleted) return "<article class=\"gone\"><p>ההודעה נמחקה.</p></article>";
      var tgt = p.replyTo && byId[p.replyTo];
      var qs = p.quote ? [p.quote].concat(Array.isArray(p.quote.more) ? p.quote.more.slice(0, 6) : []) : [];
      return "<article><header><b>" + E(user(p.author).name) + "</b><time>" + E(when.format(p.ts)) + "</time>" +
        (tgt ? "<span>בתגובה ל" + E(user(tgt.author).name) + "</span>" : "") + (p.edited && p.edited - p.ts > EDIT_GRACE ? "<span>נערך</span>" : "") + "</header>" +
        qs.filter(function (q) { return q && typeof q.text === "string"; }).map(function (q) { return "<blockquote><b>" + E(user(q.author).name) + " " + quoteSaid(q) + "</b> " + E(plain(q.text)) + "</blockquote>"; }).join("") +
        "<div class=\"body\">" + body(p.text || "") + "</div>" +
        (p.heart && !p.pending ? "<p class=\"heart\"><b>איך זה נוגע בי:</b> " + E(p.heart) + "</p>" : "") +
        (p.sources || []).map(function (x) { return "<p class=\"src\">מקור: " + E(x.ref) + (x.text ? " · " + E(snippet(x.text, 400)) : "") + "</p>"; }).join("") +
        (p.poll ? "<p class=\"src\">סקר: " + E(p.poll.q) + " (" + p.poll.opts.map(function (o) { return E(o.t); }).join(" / ") + ")</p>" : "") +
        (p.files || []).map(function (f) { return "<p class=\"src\">קובץ מצורף: " + E(f.name) + "</p>"; }).join("") + margins(p) + "</article>";
    }).join("\n");
    var meta = [s.public ? "בית המדרש" : spaceTitle(s)].concat(flavorsOf(t).map(function (k) { return FLAVORS[k]; }), (t.tags || []).filter(function (g) { return !tagClosedFor(g); })).filter(Boolean).map(E).join(" · ");
    var css = "body{margin:0;background:#f3f6f5;color:#1d2f43;font:18px/1.75 'Frank Ruhl Libre','David',Georgia,serif}main{max-width:44rem;margin:0 auto;padding:3rem 1.5rem 4rem}" +
      "h1{font-size:2rem;line-height:1.3;margin:0 0 .4rem;color:#23405e}.meta{color:#5a6b7d;font:14px/1.5 'Segoe UI',Arial,sans-serif;margin:0 0 2.2rem;padding-bottom:1.2rem;border-bottom:1px solid #c9d4de}" +
      "article{padding:1.2rem 0;border-bottom:1px solid #dde4ea}header{display:flex;flex-wrap:wrap;gap:.2rem .9rem;align-items:baseline;font:14px/1.5 'Segoe UI',Arial,sans-serif;color:#5a6b7d}header b{color:#23405e;font-size:15px}" +
      ".body{margin-top:.5rem;white-space:pre-wrap;overflow-wrap:anywhere}.md-h{display:block;font-weight:700;font-size:1.15em;color:#23405e}.md-q{display:block;border-inline-start:3px solid #9db3c8;padding-inline-start:.8rem;color:#46586b}.md-list{margin:.3rem 0;padding-inline-start:1.4rem;white-space:normal}" +
      "blockquote{margin:.6rem 0 0;padding:.4rem .9rem;border-inline-start:3px solid #9db3c8;background:#e8eef4;font-size:.92em;color:#35485c}a{color:#23405e}.mention{font-weight:700;color:#23405e}.note{border-bottom:1px dotted #23405e}" +
      ".spoiler{background:#1d2f43;color:transparent;border-radius:3px}.spoiler:hover{background:#dde7f0;color:inherit}.src{margin:.4rem 0 0;font:14px/1.5 'Segoe UI',Arial,sans-serif;color:#46586b}.gone{color:#7a8794;font-style:italic}" +
      ".heart{margin:.7rem 0 0;padding-top:.5rem;border-top:1px solid #e4d6b4;font-style:italic;color:#46586b}.heart b{font:600 13px/1.5 'Segoe UI',Arial,sans-serif;color:#8a6a2c}" +
      ".mn{margin:.7rem 0 0;padding:.4rem .9rem;border-inline-start:2px solid #c9b27a;font-size:.88em;color:#35485c}.mn b{display:block;font:600 13px/1.5 'Segoe UI',Arial,sans-serif;color:#8a6a2c}.mn p{margin:.25rem 0}.mn q{color:#5a6b7d}.mn span{color:#7a8794;font-size:.9em}" +
      "footer{margin-top:2rem;color:#7a8794;font:13px/1.5 'Segoe UI',Arial,sans-serif}@media print{body{background:#fff}.spoiler{background:none;color:inherit}}";
    var html = "<!doctype html>\n<html lang=\"he\" dir=\"rtl\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>" + E(t.title) + " · לדעת</title><style>" + css + "</style><" + "/head><" + "body><main>" +
      "<h1>" + E(t.title) + "</h1><p class=\"meta\">" + meta + "</p>" + posts + "<footer>נשמר מ״לדעת״ ב-" + E(when.format(Date.now())) + ". הקובץ כולל את מה שהיה גלוי לחבר שייצא אותו.</footer></main><" + "/body><" + "/html>";   // split: the NetFree filter injects its script before the first such text in the page, even inside a string
    var name = String(t.title).replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "שרשור";
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" })); a.download = name + ".html";
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast("השרשור נשמר כקובץ HTML");
  }
  // "העתקת הדיון" (Moshe 18.11.2026): a quiet button on the discussion that copies all of it as clean text: the title, then each message with
  // its writer and time, its words without the writing marks, its sources, its poll, "איך זה נוגע בי" and the margin notes beside it, and at
  // the end the link to the discussion. Only what the member sees on the page (the same as the HTML export)
  function copyThread(s, t) {
    t = thread(t.id) || t;   // the discussion as it is now
    var when = hebFmt({ day: "numeric", month: "long", year: "numeric" });
    var byId = {}; t.posts.forEach(function (p) { byId[p.id] = p; });
    var notesOf = {};
    (state.margins || []).forEach(function (n) { if (n && byId[n.post] && n.text) (notesOf[n.post] = notesOf[n.post] || []).push(n); });
    var clean = function (x) { return godName(plain(String(x || ""))).replace(/\n{3,}/g, "\n\n").trim(); };
    var parts = [t.title];
    var meta = [s.public ? "בית המדרש" : spaceTitle(s)].concat((t.tags || []).filter(function (g) { return !tagClosedFor(g); })).filter(Boolean).join(" · ");
    if (meta) parts.push(meta);
    t.posts.slice().sort(function (a, b) { return a.ts - b.ts; }).forEach(function (p) {
      if (p.pending) return;
      if (p.deleted) { parts.push("— ההודעה נמחקה."); return; }
      var tgt = p.replyTo && byId[p.replyTo], lines = [];
      var hour = new Date(p.ts).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });   // the Hebrew date leaves the hour out
      lines.push("— " + user(p.author).name + " · " + when.format(p.ts) + " · " + hour + (tgt ? " · בתגובה ל" + user(tgt.author).name : ""));
      var qs = p.quote ? [p.quote].concat(Array.isArray(p.quote.more) ? p.quote.more.slice(0, 6) : []) : [];
      qs.forEach(function (q) { if (q && typeof q.text === "string") lines.push("> " + user(q.author).name + " " + quoteSaid(q) + " " + clean(q.text).replace(/\n/g, " ")); });
      var body = clean(p.text); if (body) lines.push(body);
      (p.sources || []).forEach(function (x) { if (x && x.ref) lines.push("מקור: " + x.ref + (x.text ? " · " + snippet(x.text, 400) : "")); });
      if (p.poll) lines.push("סקר: " + p.poll.q + " (" + p.poll.opts.map(function (o) { return o.t; }).join(" / ") + ")");
      (p.files || []).forEach(function (f) { lines.push("קובץ מצורף: " + f.name); });
      if (p.heart) lines.push("איך זה נוגע בי: " + p.heart);
      (notesOf[p.id] || []).slice().sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); }).forEach(function (n) {
        lines.push("הערה בשוליים" + (n.quote ? " על ״" + snippet(n.quote, 120) + "״" : "") + ": " + n.text + " (" + user(n.by).name + ")");
      });
      parts.push(lines.join("\n"));
    });
    parts.push(PAGE_URL + "#t-" + t.id);
    var all = parts.join("\n\n");
    var fail = function () { toast("לא הצלחתי להעתיק"); };
    try { navigator.clipboard.writeText(all).then(function () { toast("הדיון הועתק"); }, fail); } catch (e) { fail(); }
  }
  function copyThreadBtn(s, t) {
    return h("button", { class: "act copy-thread", type: "button", title: "העתקת כל הדיון כטקסט נקי, עם הכותבים, ״איך זה נוגע בי״, ההערות בשוליים והקישור",
      onclick: function () { copyThread(s, t); } }, icon("copy"), "העתקת הדיון");
  }
  document.addEventListener("keydown", function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.code !== "KeyS" || !state || !state.me || !ui.thread || ui.modal) return;
    var t = state.threads.find(function (x) { return x.id === ui.thread; }), s = t && space(t.spaceId);
    if (!t || !s || !canSee(s) || threadHidden(t)) return;
    e.preventDefault(); exportThread(s, t);
  });
  function printThread() {
    // a long discussion is drawn in windows (threadWindow): the whole of it is drawn for the paper, and the window comes back after
    var tw = ui.thread, keep = tw && ui.thWin ? ui.thWin[tw] : undefined;
    if (tw) { ui.thWin = ui.thWin || {}; ui.thWin[tw] = 1e9; renderMain(); window.addEventListener("afterprint", function back() { window.removeEventListener("afterprint", back); if (keep === undefined) delete ui.thWin[tw]; else ui.thWin[tw] = keep; renderMain(); }); }
    document.body.classList.add("printing");
    var stamp = document.getElementById("print-stamp");
    if (!stamp) { stamp = h("div", { id: "print-stamp" }); document.getElementById("main").prepend(stamp); }
    stamp.textContent = "לדעת · בית המדרש · " + hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(Date.now());
    var done = function () { document.body.classList.remove("printing"); var st = document.getElementById("print-stamp"); if (st) st.remove(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    try { window.print(); } catch (e) { done(); toast("הדפדפן לא אפשר להדפיס מכאן. אפשר להדפיס מהתפריט של הדפדפן."); return; }
    setTimeout(done, 1500);
  }

  // ---------- reading mode: bigger type, no side panels ----------
  function readBtn() {
    var on = document.body.classList.contains("reading");
    return h("button", { class: "act read-btn", type: "button", "aria-pressed": on ? "true" : "false", title: on ? "יציאה ממצב קריאה" : "קריאה בגופן גדול, בלי סרגלים",
      onclick: function () { setReading(!document.body.classList.contains("reading")); } }, icon("book"), h("span", { text: on ? "יציאה ממצב קריאה" : "מצב קריאה" }));
  }
  // reading mode opens like a book: the bars fade away and the text grows into the wider page together, and closes the same way back
  function setReading(on) {
    var root = document.documentElement;
    if (!STILL && document.startViewTransition && document.visibilityState === "visible" && !setReading.busy) {
      setReading.busy = true; root.setAttribute("data-lx-nav", "read");
      var done = function () { root.removeAttribute("data-lx-nav"); setReading.busy = false; };
      var vt = vtTrack(document.startViewTransition(function () { applyReading(on); }));
      vt.ready.catch(function () {}); vt.updateCallbackDone.catch(function () {});
      vt.finished.catch(function () {}).then(done);
      // never stuck, even if the browser holds or drops the transition: the state is put right and the flag released
      setTimeout(function () { if (document.body.classList.contains("reading") !== !!on) applyReading(on); done(); }, 1200);
      return;
    }
    applyReading(on);
  }
  function applyReading(on) {
    document.body.classList.toggle("reading", !!on);
    // the same button switches reading mode on and off, so its label follows the state
    [].forEach.call(document.querySelectorAll(".read-btn"), function (b) {
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.title = on ? "יציאה ממצב קריאה" : "קריאה בגופן גדול, בלי סרגלים";
      var s = b.querySelector("span"); if (s) s.textContent = on ? "יציאה ממצב קריאה" : "מצב קריאה";
    });
    var exit = document.getElementById("reading-exit");
    if (on && !exit) document.body.appendChild(h("button", { id: "reading-exit", type: "button", onclick: function () { setReading(false); } }, icon("close"), "יציאה ממצב קריאה"));
    if (!on && exit) exit.remove();
    toTop();
  }


  // ---------- "ציר הלימוד שלי" (Moshe 15.11.2026): a quiet personal timeline of what the member wrote, opened, read and asked ----------
  // Only the member's own: their messages, the discussions they opened, their read marks and their questions to the assistant (only the
  // count of them, never the question). Read once a visit from the server (the sign-in brings only the recent days), newest first,
  // grouped by Hebrew month, three months at a time. The page is the member's alone; nothing is shown to anyone else.
  // The first draft came from the models' team (cerebras:qwen) and was reviewed and corrected.
  var pathCache = null, pathLoading = false;
  // a space as the page knows it: the fixed ones by their name (general, lobby), the rest by their id
  function pathSpaceKey(r) { return (r.spaces && r.spaces.slug) || r.space_id; }
  function pathData(done) {
    if (pathCache) { done(pathCache); return; }
    if (pathLoading) return;
    pathLoading = true;
    var list = [];
    function finish() { list.sort(function (a, b) { return b.ts - a.ts; }); pathCache = list; pathLoading = false; done(list); }
    if (!LIVE) {
      // the demo: from what the page already holds
      allItems().forEach(function (x) {
        if (x.p.deleted || x.p.author !== state.me || !x.t || x.s.kind === "chat") return;
        list.push({ kind: x.t.posts[0] === x.p ? "opened" : "wrote", ts: x.p.ts, title: x.t.title, text: x.t.posts[0] === x.p ? "" : snippet(x.p.text, 140), sid: x.t.spaceId, tid: x.t.id, pid: x.p.id });
      });
      var rd = state.reads[state.me] || {};
      Object.keys(rd).forEach(function (k) {
        var t = k.indexOf("t:") === 0 && thread(k.slice(2));
        if (t && t.author !== state.me) list.push({ kind: "read", ts: rd[k], title: t.title, text: "", sid: t.spaceId, tid: t.id, pid: null });
      });
      setTimeout(finish, 0);
      return;
    }
    var client = window.LADAAT_DB.client;
    function safe(q) { return q.then(function (r) { return r && !r.error ? r.data || [] : []; }, function () { return []; }); }
    Promise.all([
      safe(client.from("posts").select("id,thread_id,space_id,text,created_at,deleted,spaces(slug,kind)").eq("author", state.me).not("thread_id", "is", null).order("created_at", { ascending: false }).limit(300)),
      safe(client.from("threads").select("id,title,space_id,created_at,spaces(slug)").eq("author", state.me).is("deleted_at", null).order("created_at", { ascending: false }).limit(200)),
      safe(client.from("reads").select("key,read_at").eq("member_id", state.me).like("key", "t:%").order("read_at", { ascending: false }).limit(200)),
      safe(client.from("ai_usage").select("kind,created_at").eq("member_id", state.me).in("kind", ["ask", "summary", "sheet", "dafdeep", "digest"]).order("created_at", { ascending: false }).limit(200))
    ]).then(function (res) {
      var posts = res[0], opened = res[1], reads = res[2], ai = res[3], openedIds = {};
      opened.forEach(function (r) { openedIds[r.id] = true; });
      // the titles of the discussions written in or read: one more read, of only those the member may see (a discussion closed to them stays out)
      var need = [];
      posts.forEach(function (r) { need.push(r.thread_id); });
      reads.forEach(function (r) { need.push(r.key.slice(2)); });
      need = need.filter(function (v, i, a) { return v && a.indexOf(v) === i; }).slice(0, 200);
      return (need.length ? safe(client.from("threads").select("id,title,author,space_id,spaces(slug)").in("id", need).is("deleted_at", null)) : Promise.resolve([])).then(function (ths) {
        var byId = {};
        ths.forEach(function (t) { byId[t.id] = t; });
        posts.forEach(function (r) {
          var t = byId[r.thread_id];
          if (r.deleted || !t || (r.spaces && r.spaces.kind === "chat")) return;
          // the opening message of a discussion the member opened is the "opened" row itself
          if (openedIds[r.thread_id] && Math.abs(new Date(r.created_at) - new Date((opened.find(function (o) { return o.id === r.thread_id; }) || {}).created_at)) < 120000) return;
          list.push({ kind: "wrote", ts: new Date(r.created_at).getTime(), title: t.title, text: snippet(r.text, 140), sid: pathSpaceKey(r), tid: r.thread_id, pid: r.id });
        });
        opened.forEach(function (r) { list.push({ kind: "opened", ts: new Date(r.created_at).getTime(), title: r.title, text: "", sid: pathSpaceKey(r), tid: r.id, pid: null }); });
        reads.forEach(function (r) {
          var t = byId[r.key.slice(2)];
          if (t && t.author !== state.me) list.push({ kind: "read", ts: new Date(r.read_at).getTime(), title: t.title, text: "", sid: pathSpaceKey(t), tid: t.id, pid: null });
        });
        // the questions to the assistant: one row a day, with how many there were (what was asked is never kept)
        var byDay = {};
        ai.forEach(function (r) {
          var d = new Date(r.created_at), k = d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
          (byDay[k] = byDay[k] || { ts: d.getTime(), n: 0 }).n++;
        });
        Object.keys(byDay).forEach(function (k) { var e = byDay[k]; list.push({ kind: "asked", ts: e.ts, title: "שאלת את העוזר ✦", text: e.n === 1 ? "שאלה אחת" : e.n + " שאלות", sid: null, tid: null, pid: null }); });
      });
    }).then(finish, finish);
  }
  var PATH_VERB = { wrote: "כתבת בדיון", opened: "פתחת דיון:", read: "קראת:" };
  function renderPath() {
    if (!pathCache) pathData(function () { if (ui.space === "__path") renderMain(); });
    var list = pathCache || [], monthFmt = hebFmt({ month: "long", year: "numeric" }), dayFmt = hebFmt({ day: "numeric", month: "long" });
    var groups = {}, order = [];
    list.forEach(function (ev) {
      var name = monthFmt.format(new Date(ev.ts));
      if (!groups[name]) { groups[name] = []; order.push(name); }
      groups[name].push(ev);
    });
    var shown = ui.pathMonths || 3;
    return h("div", { class: "main path-page" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { goProfile(state.me); } }, "לפרופיל"),
        h("h2", { text: "ציר הלימוד שלי" })),
      h("p", { class: "legend path-legend", text: "מה שכתבת, פתחת וקראת, ומה ששאלת את העוזר. רק אתה רואה את הדף הזה." }),
      !pathCache ? skel(5)
        : !list.length ? h("p", { class: "empty", text: "הציר עוד ריק. כל מה שתכתוב ותקרא יופיע כאן." })
        : [order.slice(0, shown).map(function (name) {
            return h("section", { class: "path-month" }, h("h3", { text: name }),
              h("ol", { class: "path-list" }, groups[name].map(function (ev) {
                return h("li", { class: "path-item path-" + ev.kind },
                  h("span", { class: "path-dot", "aria-hidden": "true" }),
                  h("div", { class: "path-body" },
                    h("div", { class: "path-line" }, ev.kind === "asked" ? ev.title
                      : [PATH_VERB[ev.kind], " ", h("button", { class: "path-link", type: "button", onclick: function () { go(ev.sid, ev.tid, ev.pid); } }, ev.title)]),
                    ev.text ? h("p", { class: "path-text", text: ev.text }) : null),
                  h("time", { text: dayFmt.format(new Date(ev.ts)) }));
              })));
          }),
          order.length > shown ? h("button", { class: "btn quiet sm path-more", type: "button", onclick: function () { ui.pathMonths = shown + 3; renderMain(); } }, "עוד חודשים") : null]);
  }
