  // ---------- a line of blessing for a new member, from veteran members (Moshe approved 22.11.2026; update-228) ----------
  // When a new member joins, the database asks three veteran and active members, in the bell: "X הצטרף לבית המדרש. רוצה לכתוב לו שורת
  // ברכה קצרה?". The notice opens a small window with one line. The new member sees the lines in a window of their own, once, at the first
  // visit from the fourth day on, and only if at least one line was written ("ברוך הבא" of update-131 stays as it is).
  // On the demonstration the lines live in state.welcomeLines ({ newcomer, author, text, ts }).
  NOTE_ICON.welcomeline = "people";
  function blessWriteModal(m) {
    var name = user(m.who).name, ta = h("textarea", { id: "bless-text", rows: 2, maxlength: "300", placeholder: "שורה אחת מספיקה" });
    var err = h("div", { class: "err", "aria-live": "polite" });
    ta.value = m.text || ""; ta.oninput = function () { m.text = ta.value; };
    setTimeout(function () { ta.focus(); }, 0);
    function send(e) {
      e.preventDefault();
      var t = cleanPaste(ta.value).replace(/\s+/g, " ").trim();
      if (!t) { err.textContent = "כתוב שורה אחת."; ta.focus(); return; }
      if (m.busy) return;
      var done = function () { closeModal(); toast("הברכה נשלחה. " + first(m.who) + " יראה אותה בימים הקרובים."); };
      if (!LIVE) {
        var list = state.welcomeLines = state.welcomeLines || [];
        var row = list.find(function (x) { return x.newcomer === m.who && x.author === state.me; });
        if (row) { row.text = t; row.ts = Date.now(); } else list.push({ newcomer: m.who, author: state.me, text: t, ts: Date.now() });
        save(); done(); return;
      }
      m.busy = true; err.textContent = "";
      window.LADAAT_DB.client.rpc("welcome_line_write", { p_newcomer: m.who, p_text: t }).then(function (r) {
        m.busy = false;
        if (r && r.error) { err.textContent = calmErr(r.error, "welcome line", "הברכה לא נשמרה. נסה שוב בעוד רגע."); return; }
        done();
      }, function (e2) { m.busy = false; err.textContent = calmErr(e2, "welcome line", "הברכה לא נשמרה. נסה שוב בעוד רגע."); });
    }
    return h("form", { class: "modal bless-modal", role: "dialog", "aria-modal": "true", "aria-label": "שורת ברכה", onsubmit: send },
      h("h3", { text: "שורת ברכה ל" + name }),
      h("p", { class: "bless-hint", text: "הוא הצטרף לבית המדרש בימים האחרונים. בעוד כמה ימים יראה את הברכות שנכתבו לו, עם שמות הכותבים." }),
      h("label", { class: "field", for: "bless-text" }, "הברכה", ta),
      err,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "לא עכשיו"),
        h("button", { class: "btn", type: "submit" }, "שליחת הברכה")));
  }
  function blessShowModal(m) {
    var n = m.lines.length, many = { 1: "אחד מחברי בית המדרש כתב לך:", 2: "שניים מחברי בית המדרש כתבו לך:", 3: "שלושה מחברי בית המדרש כתבו לך:" };
    return h("div", { class: "modal mazal-modal bless-show", role: "dialog", "aria-modal": "true", "aria-label": "ברכות מחברי בית המדרש" },
      h("span", { class: "mazal-rule", "aria-hidden": "true" }),
      h("span", { class: "mazal-kicker", text: "מחברי בית המדרש" }),
      h("h3", { class: "mazal-title", text: "ברוך הבא, " + first(state.me) }),
      h("p", { class: "mazal-line", text: many[n] || n + " מחברי בית המדרש כתבו לך:" }),
      h("ul", { class: "bless-lines" }, m.lines.map(function (x) {
        return h("li", null, h("p", { text: x.text }), h("span", { class: "bless-by", text: user(x.author).name }));
      })),
      h("div", { class: "row end" }, h("button", { class: "btn", type: "button", onclick: closeModal }, "תודה")));
  }
  // the new member's window: from the fourth day (three full days after joining), within the first month, once; asked once a visit
  var BLESS = { asked: false, t: 0 };
  function blessLines() {
    if (!LIVE) return Promise.resolve((state.welcomeLines || []).filter(function (x) { return x.newcomer === state.me && x.text; })
      .sort(function (a, b) { return a.ts - b.ts; }).map(function (x) { return { author: x.author, text: x.text }; }));
    return window.LADAAT_DB.client.rpc("welcome_lines_for_me").then(function (r) {
      return r && !r.error ? (r.data || []).filter(function (x) { return x.text; }) : [];
    });
  }
  function blessTick() {
    if (BLESS.asked) { clearInterval(BLESS.t); return; }
    if (!state || !state.me || DEMO_SITE || !me() || !me().joined) return;
    var age = Date.now() - me().joined;
    if (age < 3 * DAY || age > 30 * DAY || prefsOf(state.me).blessSeen) { BLESS.asked = true; return; }
    if (ui.modal || ui.tour != null || document.hidden || writingNow() || quietNow()) return;
    BLESS.asked = true;
    blessLines().then(function (lines) {
      if (!lines.length || prefsOf(state.me).blessSeen || ui.modal) { if (lines.length) BLESS.asked = false; return; }
      prefsOf(state.me).blessSeen = true; save();
      openModal({ kind: "blessShow", lines: lines });
    }, function () {});
  }
  setTimeout(function () { blessTick(); BLESS.t = setInterval(blessTick, 20000); }, 15000);
