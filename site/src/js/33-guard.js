  // ---------- ועדת הפיקוח (update-99; משרד/רוח): the watcher's queue, for the management and the committee ----------
  // The watcher only proposes; a person decides: a quiet removal, a private note to the writer in the AI's name or the management's, or nothing.
  // Every decision is kept, and the watcher learns from it. The queue is read through guard_queue, which the database opens to guards only.
  var GUARD = { me: undefined, list: null, tab: "open", count: 0, committee: null, notes: {}, confirm: null, flag: null, flagText: "" };
  var GUARD_CAT = { A: "פגיעה בחבר", B: "דיבור רע", C: "חתירה", D: "ריכוז", E: "מליצה", F: "לא שייך", G: "מצוקה" };
  function guardRpc(fn, args) { return window.LADAAT_DB.client.rpc(fn, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function isGuard() { return isAdmin() || (!!GUARD && GUARD.me === true); }
  // once a session: is this member on the committee, and how many items wait (asked quietly, from the side bar)
  function guardCheck() {
    if (!GUARD || !LIVE || !state.me || GUARD.me !== undefined || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
    GUARD.me = false;
    guardRpc("is_guard").then(function (ok) { GUARD.me = ok === true; if (GUARD.me) guardCount(); }, function () {});
  }
  function guardCount() { guardRpc("guard_open_count").then(function (n) { var was = GUARD.count; GUARD.count = n || 0; if (was !== GUARD.count) render(); }, function () {}); }
  function guardLoad() {
    GUARD.list = null;
    guardRpc("guard_queue", { p_status: GUARD.tab === "done" ? "done" : "open", p_lim: 150 })
      .then(function (rows) { GUARD.list = rows || []; if (ui.space === "__guard") renderMain(); },
        function (e) { GUARD.list = []; if (ui.space === "__guard") renderMain(); toast(calmErr(e, "guard queue", "לא הצלחנו לקרוא את התור. נסו שוב בעוד רגע.")); });
    if (isAdmin()) guardRpc("guard_committee_list").then(function (rows) { GUARD.committee = rows || []; if (ui.space === "__guard") renderMain(); }, function () { GUARD.committee = []; });
  }
  function guardGo(x) {
    var s = space(x.space_id) || state.spaces.find(function (sp) { return sp.name === x.space_name; });
    if (s) go(s.id, x.thread_id || null, x.post_id || null);
  }
  function guardDecide(x, action) {
    var note = (GUARD.notes[x.id] != null ? GUARD.notes[x.id] : x.note || "").trim();
    if ((action === "note_ai" || action === "note_admin") && note.length < 4) { toast("כתבו קודם את ההערה לכותב."); return; }
    guardRpc("guard_decide", { p_id: x.id, p_action: action, p_note: note || null }).then(function () {
      var said = { delete: "ההודעה הוסתרה", note_ai: "ההערה נשלחה לכותב בשם נציג ה-AI", note_admin: "ההערה נשלחה לכותב בשם ההנהלה", ignore: "הסימון נדחה", seen: "סומן כנקרא", approve: "הפנינה אושרה", reject: "לא פנינה" }[action];
      adminLog("ועדת הפיקוח · " + said + (x.author_name ? " · " + x.author_name : "") + (x.quote ? ": ״" + snippet(x.quote, 60) + "״" : ""));
      toast(said); GUARD.confirm = null; delete GUARD.notes[x.id]; guardCount(); guardLoad();
    }, function (e) { toast(calmErr(e, "guard decide", "הפעולה לא נשמרה. נסו שוב בעוד רגע.")); });
  }
  // a committee member marks a message in the forum by himself (moreMenu)
  function guardReport(p) {
    var note = (GUARD.flagText || "").trim();
    guardRpc("guard_report", { p_post: p.id, p_note: note }).then(function () { GUARD.flag = null; GUARD.flagText = ""; ui.more = null; renderMain(); guardCount(); toast("ההודעה עברה לוועדת הפיקוח."); },
      function (e) { toast(calmErr(e, "guard report", "לא הצלחנו להעביר לוועדה. נסו שוב בעוד רגע.")); });
  }
  function guardItem(x) {
    var open = x.status === "open";
    var tag = x.kind === "gem" ? "פנינה" : x.kind === "self" ? "סומן בידי " + (x.reported_name || "חבר ועדה") : x.kind === "thread" ? "מבט על השרשור כולו"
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
        h("button", { class: "btn sm", type: "button", onclick: function () { guardDecide(x, "note_admin"); } }, "הערה בשם ההנהלה"),
        h("button", { class: "btn quiet sm ai-ask", type: "button", onclick: function () { guardDecide(x, "note_ai"); } }, "✦ הערה בשם נציג ה-AI"),
        x.hidden ? null : GUARD.confirm === x.id
          ? h("button", { class: "btn quiet sm danger", type: "button", onclick: function () { guardDecide(x, "delete"); } }, "ללחוץ שוב להסתרה")
          : h("button", { class: "btn quiet sm", type: "button", onclick: function () { GUARD.confirm = x.id; renderMain(); } }, "מחיקה"),
        h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "ignore"); } }, "התעלמות"))];
    } else if (open && x.kind === "gem") {
      acts = h("div", { class: "row g-acts" },
        h("button", { class: "btn sm", type: "button", onclick: function () { guardDecide(x, "approve"); } }, "אישור הפנינה"),
        h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "reject"); } }, "לא פנינה"));
    } else if (open) {
      acts = h("div", { class: "row g-acts" },
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { guardDecide(x, "seen"); } }, "ראיתי"),
        x.kind === "flag" ? h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "ignore"); } }, "סימון שגוי") : null);
    } else {
      var done = { deleted: "הוסתרה", noted_ai: "נשלחה הערה בשם נציג ה-AI", noted_admin: "נשלחה הערה בשם ההנהלה", ignored: "נדחה", approved: "פנינה מאושרת", rejected: "לא פנינה", seen: "נקרא" }[x.status] || x.status;
      acts = h("p", { class: "where", text: done + (x.decided_name ? " · " + x.decided_name : "") + (x.decided_at ? " · " + ago(new Date(x.decided_at).getTime()) : "") + (x.sent_note ? " · ״" + x.sent_note + "״" : "") });
    }
    return h("li", { class: "g-item" }, head, body, acts,
      x.post_id || x.thread_id ? h("button", { class: "act g-go", type: "button", onclick: function () { guardGo(x); } }, "מעבר להודעה") : null);
  }
  function guardCommittee() {
    var list = GUARD.committee;
    var pick = h("select", { "aria-label": "הוספת חבר לוועדה" }, h("option", { value: "", text: "הוספת חבר לוועדה…" }),
      state.users.filter(function (u) { return u.id !== AI && !(list || []).some(function (c) { return c.member_id === u.id; }) && rankable(u.id); })
        .sort(function (a, b) { return a.name.localeCompare(b.name, "he"); }).map(function (u) { return h("option", { value: u.id, text: u.name }); }));
    function set(id, on, name) {
      guardRpc("guard_committee_set", { m: id, on_: on }).then(function () { adminLog((on ? "צירף לוועדת הפיקוח את " : "הוציא מוועדת הפיקוח את ") + name); guardLoad(); },
        function (e) { toast(calmErr(e, "guard committee", "השינוי לא נשמר. נסו שוב בעוד רגע.")); });
    }
    return h("div", { class: "panel" },
      h("p", { class: "legend", text: "חברי הוועדה רואים את התור הזה, מחליטים בו כמו ההנהלה, ויכולים לסמן הודעה בעצמם מתפריט ״⋯״ שלה בפורום. המינוי אינו גלוי לחברים." }),
      list === null ? skel(2) : h("ul", { class: "inv-list" }, list.length ? list.map(function (c) {
        return h("li", null, h("b", { style: "flex:1", text: c.name }), h("button", { class: "act", type: "button", onclick: function () { set(c.member_id, false, c.name); } }, "הסרה מהוועדה"));
      }) : h("li", { class: "where", text: "עוד אין חברים בוועדה." })),
      h("div", { class: "row", style: "gap:10px;margin-top:10px" }, pick,
        h("button", { class: "btn sm", type: "button", onclick: function () { var id = pick.value; if (id) set(id, true, user(id).name); } }, "הוספה")));
  }
  function renderGuard() {
    if (!LIVE) return h("div", { class: "main" }, h("div", { class: "panel empty", text: "ועדת הפיקוח פועלת באתר האמיתי." }));
    if (GUARD.list === null && GUARD.tab !== "committee") guardLoad();
    var list = GUARD.list || [];
    var main = list.filter(function (x) { return x.status !== "open" || x.level >= 2 || x.kind !== "flag"; });
    var watch = list.filter(function (x) { return x.status === "open" && x.kind === "flag" && x.level < 2; });
    var tabs = [["open", "ממתין להחלטה"], ["done", "מה הוחלט"]].concat(isAdmin() ? [["committee", "חברי הוועדה"]] : []);
    return h("div", { class: "main guard-page" },
      h("div", { class: "head" },
        isAdmin() ? h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול") : null,
        h("h2", { text: "ועדת הפיקוח" }), h("span", { class: "chip lock", text: "גלוי רק להנהלה ולוועדה" })),
      h("p", { class: "legend", text: "המשגיח קורא בכל לילה את מה שנכתב בפורומים, ומציע כאן רק את המעט שאולי אינו ברוח בית המדרש. הוא אינו מחליט דבר: אתם מחליטים. כל החלטה נשמרת, והמשגיח לומד ממנה." }),
      h("div", { class: "seg", role: "group", "aria-label": "חלקי ועדת הפיקוח" }, tabs.map(function (t) {
        return h("button", { type: "button", "aria-pressed": GUARD.tab === t[0] ? "true" : "false", onclick: function () { GUARD.tab = t[0]; if (t[0] !== "committee") guardLoad(); else if (GUARD.committee === null) guardLoad(); renderMain(); } }, t[1]);
      })),
      GUARD.tab === "committee" ? guardCommittee()
        : GUARD.list === null ? h("div", { class: "panel" }, skel(3))
        : h("div", null,
          main.length ? h("ul", { class: "g-list" }, main.map(guardItem)) : h("div", { class: "panel empty", text: GUARD.tab === "open" ? "אין כרגע דבר שממתין להחלטה." : "עוד לא הוחלט דבר." }),
          watch.length ? h("details", { class: "g-watch" }, h("summary", { text: "לעיון בלבד (" + watch.length + "): גבולי, בלי צורך בפעולה" }), h("ul", { class: "g-list" }, watch.map(guardItem))) : null));
  }

