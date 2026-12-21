  // ---------- ועדת רוח האתר and עוזר AI: קוד אתי (update-99; משרד/רוח): the tool's queue, for the management and the committee ----------
  // The tool only proposes; a person decides: a quiet removal, a private note to the writer in the AI's name or the management's, or nothing.
  // Every decision is kept, and the tool learns from it. The queue is read through guard_queue, which the database opens to guards only.
  // Every name members or the management see comes from gName (Moshe chose them 12.11.2026); a new name is one line here.
  function gName(k) {
    return { tool: "עוזר AI: קוד אתי", committee: "ועדת רוח האתר", toCommittee: "לוועדת רוח האתר", quote: "ציטוט נבחר", quoteBtn: "לציטוט נבחר" }[k] || "";
  }
  var GUARD = { me: undefined, list: null, tab: "open", count: 0, committee: null, notes: {}, confirm: null, flag: null, flagText: "" };
  var GUARD_CAT = { A: "פגיעה בחבר", B: "דיבור רע", C: "חתירה", D: "ריכוז", E: "מליצה", F: "לא שייך", G: "מצוקה" };
  function guardRpc(fn, args) { return window.LADAAT_DB.client.rpc(fn, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function isGuard() { return isAdmin() || (!!GUARD && GUARD.me === true); }
  // once a session: is this member on the committee, and how many items wait (asked quietly, from the side bar)
  function guardCheck() {
    if (!GUARD || !LIVE || !state.me || GUARD.me !== undefined || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
    GUARD.me = false;
    // a committee member's side bar is drawn at once: guardCount draws only when the count changes, and with nothing waiting it stays 0 (QA 12.11.2026)
    guardRpc("is_guard").then(function (ok) { GUARD.me = ok === true; if (GUARD.me) { renderSide(); renderTop(); guardCount(); } }, function () {});
  }
  function guardCount() { guardRpc("guard_open_count").then(function (n) { var was = GUARD.count; GUARD.count = n || 0; if (was !== GUARD.count) render(); }, function () {}); }
  function guardLoad() {
    // one request at a time; an answer for a tab no longer shown is dropped
    var my = GUARD.req = (GUARD.req || 0) + 1;
    GUARD.list = null; GUARD.loading = true;
    guardRpc("guard_queue", { p_status: GUARD.tab === "done" ? "done" : "open", p_lim: 150 })
      .then(function (rows) { if (my !== GUARD.req) return; GUARD.loading = false; GUARD.list = rows || []; if (ui.space === "__guard") renderMain(); },
        function (e) { if (my !== GUARD.req) return; GUARD.loading = false; GUARD.list = []; if (ui.space === "__guard") renderMain(); toast(calmErr(e, "guard queue", "לא הצלחנו לקרוא את התור. נסה שוב בעוד רגע.")); });
    if (isAdmin()) guardRpc("guard_committee_list").then(function (rows) { GUARD.committee = rows || []; if (ui.space === "__guard") renderMain(); }, function () { GUARD.committee = []; });
  }
  // open the committee's screen, on a tab ("open" or "committee"), from the admin page, the side bar or a notice
  function guardOpen(tab) { GUARD.list = null; GUARD.tab = tab || "open"; go("__guard"); }
  function guardGo(x) {
    var s = space(x.space_id) || state.spaces.find(function (sp) { return sp.name === x.space_name; });
    if (s) go(s.id, x.thread_id || null, x.post_id || null);
  }
  function guardDecide(x, action) {
    var note = (GUARD.notes[x.id] != null ? GUARD.notes[x.id] : x.note || "").trim();
    if ((action === "note_ai" || action === "note_admin") && note.length < 4) { toast("כתוב קודם את ההערה לכותב."); return; }
    guardRpc("guard_decide", { p_id: x.id, p_action: action, p_note: note || null }).then(function () {
      var said = { delete: "ההודעה הוסתרה", note_ai: "ההערה נשלחה לכותב בשם " + gName("tool"), note_admin: "ההערה נשלחה לכותב בשם ההנהלה", ignore: "הסימון נדחה", seen: "סומן כנקרא",
        approve: "נבחר כ״" + gName("quote") + "״", reject: "לא נבחר" }[action];
      adminLog(gName("committee") + " · " + said + (x.author_name ? " · " + x.author_name : "") + (x.quote ? ": ״" + snippet(x.quote, 60) + "״" : ""));
      toast(said); GUARD.confirm = null; delete GUARD.notes[x.id]; guardCount(); guardLoad();
      QUOTES.at = 0;   // the ranking, the list and ❦ are read again at the next look, not after the half hour they are otherwise kept
    }, function (e) { toast(calmErr(e, "guard decide", "הפעולה לא נשמרה. נסה שוב בעוד רגע.")); });
  }
  // a committee member marks a message in the forum by himself (moreMenu)
  function guardReport(p) {
    var note = (GUARD.flagText || "").trim();
    guardRpc("guard_report", { p_post: p.id, p_note: note }).then(function () { GUARD.flag = null; GUARD.flagText = ""; ui.more = null; renderMain(); guardCount(); toast("ההודעה עברה " + gName("toCommittee") + "."); },
      function (e) { toast(calmErr(e, "guard report", "לא הצלחנו להעביר לוועדה. נסה שוב בעוד רגע.")); });
  }
  function guardItem(x) {
    var open = x.status === "open";
    var tag = x.kind === "gem" ? "הצעה ל" + gName("quote") : x.kind === "self" ? "סומן בידי " + (x.reported_name || "חבר ועדה") : x.kind === "thread" ? "מבט על השרשור כולו"
      : "רמה " + x.level + (x.category ? " · " + (GUARD_CAT[x.category] || x.category) : "");
    var head = h("div", { class: "g-head" },
      h("span", { class: "g-tag" + (x.kind === "gem" ? " gem" : x.level >= 3 ? " urgent" : ""), text: tag }),
      h("span", { class: "where", text: [x.author_name, x.thread_title, x.space_name, ago(new Date(x.created_at).getTime())].filter(Boolean).join(" · ") }));
    var body = [
      x.post_text ? h("blockquote", { class: "g-quote", text: snippet(x.post_text, 600) }) : null,
      x.kind === "thread" && x.quote ? h("p", { class: "g-good", text: "מה טוב בו: " + x.quote }) : null,
      x.why ? h("p", { class: "g-why", text: (x.kind === "gem" ? "למה: " : x.kind === "self" ? "הערת חבר הוועדה: " : "") + x.why }) : null,
      x.hidden ? h("p", { class: "where", text: "ההודעה כבר מוסתרת." }) : null];
    var acts = null;
    if (open && (x.kind === "flag" || x.kind === "self") && x.level >= 2) {
      var ta = h("textarea", { class: "g-note", rows: 2, "aria-label": "ההערה לכותב", placeholder: "ההערה לכותב: קצרה, בלשון של חבר",
        oninput: function (e) { GUARD.notes[x.id] = e.target.value; } });
      ta.value = GUARD.notes[x.id] != null ? GUARD.notes[x.id] : x.note || "";
      acts = [ta, h("div", { class: "row g-acts" },
        h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "note_admin"); } }, icon("chat"), "הערה בשם ההנהלה"),
        h("button", { class: "act ai-ask", type: "button", onclick: function () { guardDecide(x, "note_ai"); } }, "✦ הערה בשם " + gName("tool")),
        x.hidden ? null : GUARD.confirm === x.id
          ? h("button", { class: "act danger", type: "button", onclick: function () { guardDecide(x, "delete"); } }, icon("trash"), "ללחוץ שוב להסתרה")
          : h("button", { class: "act", type: "button", onclick: function () { GUARD.confirm = x.id; renderMain(); } }, icon("trash"), "מחיקה"),
        h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "ignore"); } }, "התעלמות"))];
    } else if (open && x.kind === "gem") {
      acts = h("div", { class: "row g-acts" },
        h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "approve"); } }, icon("star"), gName("quoteBtn")),
        h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "reject"); } }, "לא הפעם"));
    } else if (open) {
      acts = h("div", { class: "row g-acts" },
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { guardDecide(x, "seen"); } }, "ראיתי"),
        x.kind === "flag" ? h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "ignore"); } }, "סימון שגוי") : null);
    } else {
      var done = { deleted: "הוסתרה", noted_ai: "נשלחה הערה בשם " + gName("tool"), noted_admin: "נשלחה הערה בשם ההנהלה", ignored: "נדחה", approved: gName("quote"), rejected: "לא נבחר", seen: "נקרא" }[x.status] || x.status;
      acts = h("p", { class: "where", text: done + (x.decided_name ? " · " + x.decided_name : "") + (x.decided_at ? " · " + ago(new Date(x.decided_at).getTime()) : "") + (x.sent_note ? " · ״" + x.sent_note + "״" : "") });
    }
    return h("li", { class: "g-item" }, head, body, acts,
      x.post_id || x.thread_id ? h("button", { class: "act g-go", type: "button", onclick: function () { guardGo(x); } }, "מעבר להודעה") : null);
  }
  function guardCommittee() {
    var list = GUARD.committee;
    var pick = h("select", { "aria-label": "הוספת חבר לוועדה" }, h("option", { value: "", text: "הוספת חבר לוועדה…" }),
      state.users.filter(function (u) { return u.id !== AI && u.id !== TEST_ACCOUNT && !(list || []).some(function (c) { return c.member_id === u.id; }) && rankable(u.id); })
        .sort(function (a, b) { return a.name.localeCompare(b.name, "he"); }).map(function (u) { return h("option", { value: u.id, text: u.name }); }));
    function set(id, on, name) {
      guardRpc("guard_committee_set", { m: id, on_: on }).then(function () { adminLog((on ? "צירף ל" + gName("committee") + " את " : "הוציא מ" + gName("committee") + " את ") + name); guardLoad(); },
        function (e) { toast(calmErr(e, "guard committee", "השינוי לא נשמר. נסה שוב בעוד רגע.")); });
    }
    return h("div", { class: "panel" },
      h("p", { class: "legend", text: "חברי הוועדה רואים את התור הזה, מחליטים בו כמו ההנהלה, ויכולים להעביר הודעה לוועדה בעצמם מתפריט ״⋯״ שלה בפורום. תוכן ״לנשואים בלבד״ רואה רק חבר ועדה נשוי. המינוי אינו גלוי לחברים." }),
      list === null ? skel(2) : h("ul", { class: "inv-list" }, list.length ? list.map(function (c) {
        return h("li", null, h("b", { style: "flex:1", text: c.name }), h("button", { class: "act", type: "button", onclick: function () { set(c.member_id, false, c.name); } }, "הסרה מהוועדה"));
      }) : h("li", { class: "where", text: "עוד אין חברים בוועדה." })),
      h("div", { class: "row", style: "gap:10px;margin-top:10px" }, pick,
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () { var id = pick.value; if (id) set(id, true, user(id).name); } }, "הוספה")));
  }
  function renderGuard() {
    if (!LIVE) return h("div", { class: "main adm" }, h("div", { class: "panel empty", text: gName("committee") + " פועלת באתר האמיתי." }));
    if (GUARD.tab === "committee" && !isAdmin()) GUARD.tab = "open";
    if (GUARD.tab === "committee" ? GUARD.committee === null : GUARD.list === null && !GUARD.loading) guardLoad();
    var list = GUARD.list || [];
    var main = list.filter(function (x) { return x.status !== "open" || x.level >= 2 || x.kind !== "flag"; });
    var watch = list.filter(function (x) { return x.status === "open" && x.kind === "flag" && x.level < 2; });
    var tabs = [["open", "ממתין להחלטה"], ["done", "מה הוחלט"]].concat(isAdmin() ? [["committee", "חברי הוועדה"]] : []);
    return h("div", { class: "main adm guard-page" },
      h("div", { class: "head" },
        isAdmin() ? h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול") : null,
        h("h2", { text: gName("committee") }), h("span", { class: "chip lock", text: "גלוי רק להנהלה ולוועדה" })),
      h("p", { class: "legend", text: gName("tool") + " קורא בכל יום את מה שנכתב בפורומים, ומציע כאן רק את המעט שאולי אינו ברוח בית המדרש, וגם הודעות שראויות להיות ״" + gName("quote") + "״. הוא מצביע, ואינו מחליט דבר: ההחלטה שלך. כל החלטה נשמרת, והעוזר לומד ממנה." }),
      h("div", { class: "seg", role: "group", "aria-label": "חלקי " + gName("committee") }, tabs.map(function (t) {
        return h("button", { type: "button", "aria-pressed": GUARD.tab === t[0] ? "true" : "false", onclick: function () { GUARD.tab = t[0]; guardLoad(); renderMain(); } }, t[1]);
      })),
      GUARD.tab === "committee" ? guardCommittee()
        : GUARD.list === null ? h("div", { class: "panel" }, skel(3))
        : h("div", null,
          main.length ? h("ul", { class: "g-list" }, main.map(guardItem)) : h("div", { class: "panel empty", text: GUARD.tab === "open" ? "אין כרגע דבר שממתין להחלטה." : "עוד לא הוחלט דבר." }),
          watch.length ? h("details", { class: "g-watch" }, h("summary", { text: "לעיון בלבד (" + watch.length + "): גבולי, בלי צורך בפעולה" }), h("ul", { class: "g-list" }, watch.map(guardItem))) : null));
  }

  // ---------- ״ציטוט נבחר״ after the committee approved it (update-114; Moshe 13.11.2026) ----------
  // Not pushed as an item of its own: a very light ❦ beside the message's time, a moderate lift in "for you" (FOR_YOU.quote) and in the
  // server's summaries, and a list in ״בית המדרש במבט״. The list comes from quote_posts: open forums only, never married-only content.
  // Read once a session, and again after half an hour.
  var QUOTES = { at: 0, busy: false, list: [], posts: {}, threads: {} };
  function quotesEnsure() {
    if (!QUOTES || !LIVE || !state.me || QUOTES.busy || Date.now() - QUOTES.at < 1800000 || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
    QUOTES.busy = true;
    guardRpc("quote_posts").then(function (rows) {
      QUOTES.list = rows || []; QUOTES.posts = {}; QUOTES.threads = {};
      QUOTES.list.forEach(function (x) { QUOTES.posts[x.post_id] = 1; if (x.thread_id) QUOTES.threads[x.thread_id] = 1; });
      forYouMemo = null;   // the order of "for you" takes the lift at once
      if (QUOTES.list.length) render();
    }, function () {}).then(function () { QUOTES.busy = false; QUOTES.at = Date.now(); });
  }
  function quoteThread(id) { if (!QUOTES) return false; quotesEnsure(); return !!QUOTES.threads[id]; }
  // ״ציטוט נבחר״ that rises now and then (Yossi Cohen's request; Moshe 15.11.2026: "make it elegant"): on the home page, after 20 seconds
  // without writing, at most once in 20 hours, one quote the member has not seen yet. Never on Shabbat and holidays, never in quiet display,
  // never the member's own; it stays 10 seconds (held while the pointer rests on it) and goes. "לא להציג" ends it for that member (prefs)
  // the database names a fixed space (the general forum) by its id; the site knows it by a short name, so it is found by name too, as guardGo does
  function quoteSpace(x) { return space(x.space_id) || state.spaces.find(function (sp) { return sp.name === x.space_name; }) || null; }
  var QPOP = window.LADAAT_QPOP = { since: 0, shown: false, why: "" };   // why: the last reason it waited (for a check from the console)
  function quotePopTick() {
    var atHome = ui.space === "__home" || (ui.space === "general" && !ui.thread);   // the opening page is "בית המדרש" (27.11.2026)
    if (QPOP.shown || !LIVE || !state.me || !atHome || document.hidden) { QPOP.why = QPOP.shown ? "shown" : "place:" + ui.space; if (!atHome) QPOP.since = 0; return; }
    var ae = document.activeElement;
    if (!QPOP.since || (ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable))) { QPOP.since = Date.now(); return; }
    QPOP.why = Date.now() - QPOP.since < 20000 ? "wait" : ui.modal ? "modal:" + ui.modal.kind : ui.tour != null ? "tour" : quietNow() ? "quiet" : document.documentElement.classList.contains("sw-quiet") ? "still" : "";
    if (QPOP.why) return;
    var pr = prefsOf(state.me);
    if (pr.quotePopOff || (pr.quotePopAt && Date.now() - pr.quotePopAt < 20 * 3600000)) { QPOP.why = "pref"; return; }
    quotesEnsure();
    var mine = QUOTES.list.filter(function (x) { return x.author !== state.me && x.author !== TEST_ACCOUNT && x.excerpt && x.thread_id && quoteSpace(x) && canSee(quoteSpace(x)); });
    var seen = pr.quotePopSeen || [], pool = mine.filter(function (x) { return seen.indexOf(x.post_id) === -1; });
    if (!pool.length) { if (!mine.length) { QPOP.why = "none:" + QUOTES.list.map(function (x) { return [x.author !== state.me, x.author !== TEST_ACCOUNT, !!x.excerpt, !!x.thread_id, !!quoteSpace(x), !!(quoteSpace(x) && canSee(quoteSpace(x)))].map(Number).join(""); }).join(","); return; } pool = mine; seen = []; }
    pool = pool.slice().sort(function (a, b) { return String(b.decided_at).localeCompare(String(a.decided_at)); }).slice(0, 20);
    var x = pool[Math.floor(Math.random() * pool.length)];
    pr.quotePopAt = Date.now(); pr.quotePopSeen = seen.concat(x.post_id).slice(-80); save();
    QPOP.shown = true; quotePopShow(x);
  }
  function quotePopShow(x) {
    var text = plain(String(x.excerpt || "")).replace(/\s+/g, " ").trim();
    var cut = text.search(/[.?!׃](\s|$)/);
    if (cut > 30) text = text.slice(0, cut + 1);
    if (text.length > 170) text = text.slice(0, 168).replace(/\s+\S*$/, "") + "…";
    var timer = null, card;
    function close() { clearTimeout(timer); card.classList.remove("in"); card.classList.add("out"); setTimeout(function () { card.remove(); }, 450); }
    function wait() { clearTimeout(timer); timer = setTimeout(close, 10000); }
    card = h("aside", { class: "quote-pop", role: "status", "aria-live": "polite", "aria-label": gName("quote"),
        onmouseenter: function () { clearTimeout(timer); }, onmouseleave: wait },
      h("div", { class: "qp-head" },
        h("span", { class: "qp-mark", "aria-hidden": "true", text: "❦" }),
        h("span", { class: "qp-kicker", text: gName("quote") }),
        h("button", { class: "qp-x", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: close }, "✕")),
      h("p", { class: "qp-text", text: "״" + text + "״" }),
      h("div", { class: "qp-foot" },
        h("span", { class: "qp-who", text: x.author_name || "" }),
        quoteLike(x.post_id),   // a like right here (a member, 16.12.2026); the same 👍 as on the message itself
        h("button", { class: "qp-go", type: "button", onclick: function () { close(); guardGo(x); } }, "לדיון")),
      h("button", { class: "qp-off", type: "button", onclick: function () { prefsOf(state.me).quotePopOff = true; save(); close(); } }, "לא להציג"));
    document.body.appendChild(card);
    requestAnimationFrame(function () { requestAnimationFrame(function () { card.classList.add("in"); }); });
    wait();
  }
  setInterval(quotePopTick, 4000);
  function quoteMark(p) {
    if (!QUOTES || !p || !QUOTES.posts[p.id]) { quotesEnsure(); return null; }
    return h("span", { class: "quote-mark", title: gName("quote"), "aria-label": gName("quote"), text: "❦" });
  }
  // ״ציטוטים נבחרים״ in ״בית המדרש במבט״ (Moshe 13.11.2026): the members, by how many of their messages were chosen, most first; a click opens
  // that member's chosen messages in the same window (a short opening and the way to each). Open forums only, never married-only content
  // (quote_posts), and never the test account or a member who asked not to be ranked
  function quotesCardBody() {
    quotesEnsure();
    var by = {};
    QUOTES.list.forEach(function (x) { if (x.author && x.author !== TEST_ACCOUNT && rankable(x.author)) (by[x.author] = by[x.author] || []).push(x); });
    var who = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length || user(a).name.localeCompare(user(b).name, "he"); });
    if (!who.length) return h("p", { class: "gl-empty", text: "עוד לא נבחרו ציטוטים." });
    var open = ui.quotesOf && by[ui.quotesOf] ? ui.quotesOf : null;
    if (open) return h("div", { class: "gl-quotes-of" },
      h("div", { class: "row", style: "gap:10px;align-items:center" },
        h("button", { class: "act", type: "button", onclick: function () { ui.quotesOf = null; renderMain(); } }, "לכל הרשימה"),
        h("b", { text: user(open).name }), h("span", { class: "gl-fig", text: by[open].length === 1 ? "ציטוט נבחר אחד" : by[open].length + " ציטוטים נבחרים" })),
      h("ul", { class: "gl-quotes" }, by[open].map(function (x) {
        var t = String(x.excerpt || "").replace(/\{\{([^|{}\n]+)\|[^{}\n]+\}\}/g, "$1").replace(/\|\||\*\*|__/g, "").replace(/\s+/g, " ").trim();
        if (t.length > 160) t = t.slice(0, 160).replace(/\s\S*$/, "") + "…";
        return h("li", null, h("button", { type: "button", class: "gl-quote", onclick: function () { guardGo(x); } },
          h("span", { class: "gl-quote-t", text: t }), x.title ? h("span", { class: "gl-quote-w", text: x.title }) : null));
      })));
    // the name opens the profile, as everywhere on the site; the number opens the member's chosen messages (Moshe 13.11.2026)
    return h("ol", { class: "gl-list" }, who.slice(0, 10).map(function (id) {
      return h("li", null,
        h("button", { class: "gl-who", type: "button", onclick: function () { openProfile(id); } }, avatar(id, "sm"),
          h("span", { class: "gl-name" }, h("b", { text: user(id).name }))),
        h("button", { class: "gl-fig gl-fig-open", type: "button", title: "הצגה", "aria-label": "הציטוטים הנבחרים של " + user(id).name + ": " + by[id].length,
          onclick: function () { ui.quotesOf = id; renderMain(); } }, String(by[id].length)));
    }));
  }