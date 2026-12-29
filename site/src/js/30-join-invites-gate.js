  // ---------- chavruta board ----------
  function renderChavruta() {
    var list = (state.chavruta || []).slice().sort(function (a, b) { return b.ts - a.ts; });
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("h2", { text: "חברותא" }),
        h("span", { class: "chip pub", text: list.length + " בקשות" }),
        h("span", { class: "spacer" }),
        // "מצא לי חברותא" removed from the page head (Moshe 26.11.2026, from the flag: "להסיר"); the finder itself stays in the code
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openModal({ kind: "chavruta" }); } }, "＋ אני מחפש חברותא")),
      h("p", { class: "legend", text: "מחפש שותף ללימוד? פרסם מה תרצה ללמוד ומתי, וחברי בית המדרש יוכלו לפנות אליך בשיחה פרטית." }),
      ui.chFind ? chavrutaFinder() : null,
      list.length ? h("div", { class: "chav-grid" }, list.map(function (c) {
        var mine = c.by === state.me;
        return h("div", { class: "chav" },
          h("div", { class: "row" }, avatar(c.by), h("div", null, nameBtn(c.by), h("div", { class: "where", text: ago(c.ts) }))),
          h("b", { class: "chav-topic", text: c.topic }),
          h("div", { class: "tagbar" }, h("span", { class: "tag", text: c.when }), h("span", { class: "tag", text: c.mode }), c.level ? h("span", { class: "tag", text: c.level }) : null),
          c.note ? h("p", { text: c.note }) : null,
          h("div", { class: "row end" }, mine
            ? h("button", { class: "act", type: "button", onclick: function () { state.chavruta = state.chavruta.filter(function (x) { return x.id !== c.id; }); save(); render(); toast("הבקשה הוסרה"); } }, "הסרת הבקשה")
            : h("button", { class: "btn sm", type: "button", onclick: function () { dmWith(c.by, "שלום, ראיתי את הבקשה לחברותא ב״" + c.topic + "״. אשמח ללמוד יחד."); } }, "פנייה בשיחה פרטית")));
      })) : h("div", { class: "panel empty", text: "עוד אין בקשות. אפשר לפרסם את הראשונה." }));
  }
  // "מצא לי חברותא" (Moshe 15.11.2026): one question, and two or three members who may fit, each with the reason, and a door to write to them.
  // Matched here in the page, for free and with no AI: the words of the answer against what each member wrote they learn now (learningNow),
  // their requests on this board, and the titles of the discussions they wrote in. Only members who may be shown (not test accounts)
  function chWords(s) {
    return String(s || "").replace(/[֑-ׇ"'״׳.,:;!?()\-–]/g, " ").split(/\s+/).map(function (w) {
      return w.length > 3 && /^[ובלמהשכ]/.test(w) ? w.slice(1) : w;   // a prefix letter off: "במסכת" meets "מסכת"
    }).filter(function (w) { return w.length >= 3 && !/^(אני|אתה|הוא|היא|עכשיו|כרגע|נוח|שלי|מתי|עוסק|לומד|לפעמים|אחרי|לפני|בערך)$/.test(w); });
  }
  function chavrutaMatches(q) {
    var mine = {}; chWords(q).forEach(function (w) { mine[w] = 1; });
    function hit(text) { return chWords(text).filter(function (w, i, a) { return mine[w] && a.indexOf(w) === i; }); }
    var wrote = {};
    allItems().forEach(function (x) { if (x.t && x.s.kind === "forum" && x.s.public) (wrote[x.p.author] = wrote[x.p.author] || {})[x.t.title] = 1; });
    return state.users.filter(function (u) { return u.id !== state.me && u.id !== AI && rankable(u.id) && !u.removed; }).map(function (u) {
      var score = 0, why = null, h1;
      if ((h1 = hit(u.learningNow)).length) { score += 3 * h1.length; why = "לומד כעת: " + u.learningNow; }
      (state.chavruta || []).forEach(function (c) {
        if (c.by !== u.id) return;
        var h2 = hit(c.topic), h3 = hit(c.when);
        if (h2.length) { score += 3 * h2.length; why = why || "מחפש חברותא ב" + c.topic + (c.when ? ", " + c.when : ""); }
        if (h3.length) score += h3.length;
      });
      Object.keys(wrote[u.id] || {}).forEach(function (title) {
        var h4 = hit(title); if (h4.length) { score += h4.length; why = why || "כתב בדיון ״" + title + "״"; }
      });
      return { u: u, score: score, why: why, near: personScore(u.id) };
    }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score || b.near - a.near; }).slice(0, 3);
  }
  function chavrutaFinder() {
    var f = ui.chFind, did = "ch-find";
    var ta = draftInput("textarea", did, "למשל: מסכת ברכות בעיון, בערבים אחרי תשע", { rows: 2, maxlength: "300", class: "ch-find-in" });
    function run() { f.q = String(ui.drafts[did] || "").trim(); f.res = f.q.length >= 3 ? chavrutaMatches(f.q) : null; if (f.q.length < 3) toast("כתוב במה אתה עוסק ומתי נוח לך."); renderMain(); }
    return h("section", { class: "panel ch-find" },
      h("label", { class: "field", for: did }, "במה אתה עוסק עכשיו, ומתי נוח לך?", ta),
      h("div", { class: "row" }, h("button", { class: "btn sm", type: "button", onclick: run }, "חיפוש"),
        h("button", { class: "act", type: "button", onclick: function () { ui.chFind = null; renderMain(); } }, "סגירה")),
      f.res ? (f.res.length ? h("ul", { class: "ch-find-list" }, f.res.map(function (x) {
          return h("li", null, avatar(x.u.id), h("div", { class: "ch-find-who" }, nameBtn(x.u.id), h("span", { class: "where", text: x.why })),
            h("button", { class: "btn quiet sm", type: "button", onclick: function () { dmWith(x.u.id, "שלום, אני מחפש חברותא: " + f.q + ". אולי נלמד יחד?"); } }, "פנייה"));
        }))
        : h("p", { class: "legend", text: "לא מצאתי עכשיו מי שעוסק בזה. אפשר לפרסם בקשה בלוח, וכשמישהו יחפש משהו קרוב הוא יראה אותה." },
            " ", h("button", { class: "act", type: "button", onclick: function () { openModal({ kind: "chavruta" }); setTimeout(function () { var t = document.getElementById("ch-topic"); if (t) t.value = f.q; }, 30); } }, "לפרסום בקשה"))) : null);
  }
  function chavrutaModal() {
    var err = h("div", { class: "err", "aria-live": "polite" });
    var topic = h("input", { id: "ch-topic", type: "text", placeholder: "לדוגמה: מסכת ברכות בעיון, מורה נבוכים, כוזרי" });
    var when = h("input", { id: "ch-when", type: "text", placeholder: "לדוגמה: ימי ראשון בערב, חצי שעה לפני שחרית" });
    var mode = h("select", { id: "ch-mode" }, ["פנים אל פנים", "בטלפון", "בשיחת וידאו", "כל אפשרות"].map(function (x) { return h("option", { value: x, text: x }); }));
    var level = h("select", { id: "ch-level" }, ["בקיאותי", "עיוני", "לפי העניין", "לפי הספק"].map(function (x) { return h("option", { value: x, text: x }); }));
    var note = h("textarea", { id: "ch-note", rows: 3, placeholder: "כמה מילים על מה שאתה מחפש (לא חובה)" });
    function submit(e) {
      e.preventDefault();
      if (!topic.value.trim()) { err.textContent = "כתוב מה תרצה ללמוד."; return; }
      if (!when.value.trim()) { err.textContent = "כתוב מתי נוח לך."; return; }
      (state.chavruta = state.chavruta || []).push({ id: uid("ch"), by: state.me, topic: topic.value.trim(), when: when.value.trim(), mode: mode.value, level: level.value, note: note.value.trim(), ts: Date.now() });
      save(); ui.modal = null; go("__chavruta"); toast("הבקשה פורסמה");
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "חיפוש חברותא", onsubmit: submit },
      h("h3", { text: "אני מחפש חברותא" }),
      h("label", { class: "field", for: "ch-topic" }, "מה ללמוד", topic),
      h("label", { class: "field", for: "ch-when" }, "מתי", when),
      h("div", { class: "row", style: "align-items:flex-start" },
        h("label", { class: "field", for: "ch-mode", style: "flex:1;min-width:160px" }, "איך", mode),
        h("label", { class: "field", for: "ch-level", style: "flex:1;min-width:160px" }, "סגנון לימוד", level)),
      h("label", { class: "field", for: "ch-note" }, "הערה", note),
      err,
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn btn-main", type: "submit" }, "פרסום הבקשה")));
  }

  // ---------- joining by recommendation ----------
  // an application waits for its recommenders and for the beit midrash management; only then does a member exist
  var REC_STATUS = { pending: "ממתין לתשובה", yes: "המליץ", no: "לא אישר שהוא ממליץ" };
  function appStatusCard(app) {
    var key = app.status === "approved" ? "app.approved" : app.status === "paused" ? "app.paused" : app.status === "declined" ? "app.declined" : "app.pending";
    var answered = app.recommenders.filter(function (r) { return r.status !== "pending"; }).length;
    return h("div", { class: "gate-card center app-status app-" + app.status },
      h("h2", { text: app.status === "approved" ? "ברוך הבא" : app.status === "pending" ? "הבקשה התקבלה" : "מצב הבקשה" }),
      app.name ? h("p", { class: "app-name", text: app.name }) : null,
      h("p", { class: "app-msg", text: T(key) }),
      app.status === "pending" ? h("div", { class: "app-steps" },
        h("div", { class: "app-step done" }, h("span", { text: "✓" }), "הבקשה נשלחה"),
        app.recommenders.length ? h("div", { class: "app-step" + (answered === app.recommenders.length ? " done" : "") }, h("span", { text: answered === app.recommenders.length ? "✓" : "…" }),
          "תשובות הממליצים (" + answered + " מתוך " + app.recommenders.length + ")") : null,
        h("div", { class: "app-step" }, h("span", { text: "…" }), "החלטת הנהלת בית המדרש")) : null,
      h("div", { class: "row", style: "justify-content:center" },
        app.status === "approved" && app.userId ? h("button", { class: "btn", type: "button", onclick: function () { state.pendingApp = null; save(); enterAs(app.userId); } }, "כניסה לבית המדרש") : null,
        h("button", { class: "btn quiet", type: "button", onclick: function () { state.pendingApp = null; save(); render(); } }, "חזרה לדף הכניסה")));
  }
  function nextRecRequest() {
    return (state.applications || []).find(function (a) {
      return a.status === "pending" && !(ui.recLater || {})[a.id] && a.recommenders.some(function (r) { return r.id === state.me && r.status === "pending"; });
    });
  }
  function recommendModal(m) {
    var app = (state.applications || []).find(function (a) { return a.id === m.appId; });
    if (!app) return h("div", { class: "modal" }, h("p", { text: "הבקשה כבר אינה פעילה." }));
    var rec = (app.recommenders || []).find(function (r) { return r.id === state.me; });
    // opened from a letter in "המיילים שלי" (31) after the answer was given, or by a member who is not asked: no form to send twice, no crash on rec
    if (!rec || rec.status !== "pending" || app.status !== "pending") return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "בקשת המלצה" },
      h("p", { text: !rec ? "בקשת ההמלצה הזו מיועדת לחבר אחר." : app.status !== "pending" ? "הבקשה כבר אינה פעילה." : "כבר השבת על בקשת ההמלצה הזו. תודה." }),
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
    function later() { (ui.recLater = ui.recLater || {})[app.id] = true; closeModal(); }
    if (!m.step) return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "בקשת המלצה" },
      h("h3", { text: "בקשת המלצה" }),
      h("p", { text: "שלום " + first(state.me) + ". ״" + app.name + "״ ביקש להצטרף לבית המדרש, וכתב שאתה ממליץ עליו. האם זה נכון?" }),
      h("div", { class: "app-card" },
        h("b", { text: app.name }),
        app.title ? h("span", { class: "where", text: app.title }) : null,
        app.bio ? h("p", { text: app.bio }) : null,
        app.background ? h("p", null, h("b", { text: "מה עשה בחיים: " }), app.background) : null,
        h("span", { class: "where", text: "הבקשה נשלחה " + ago(app.ts) })),
      h("div", { class: "row end" },
        h("button", { class: "act", type: "button", onclick: later }, "אחר כך"),
        h("button", { class: "btn quiet", type: "button", onclick: function () {
          rec.status = "no"; rec.ts = Date.now(); save(); ui.modal = null; render(); toast("תודה. הנהלת בית המדרש תקבל את תשובתך.");
        } }, "לא, אינני ממליץ"),
        h("button", { class: "btn", type: "button", onclick: function () { m.step = 2; renderModal(); } }, "כן, אני ממליץ")));
    var str = h("textarea", { id: "rec-str", rows: 2, placeholder: "במה הוא חזק? למשל: בקי, שואל שאלות טובות, מחבר בין תחומים" });
    var weak = h("textarea", { id: "rec-weak", rows: 2, placeholder: "על מה כדאי לשים לב? (לא חובה)" });
    var fit = h("select", { id: "rec-fit" }, ["מתאים לבית המדרש", "לא בטוח", "לא מתאים לבית המדרש"].map(function (x) { return h("option", { value: x, text: x }); }));
    var note = h("textarea", { id: "rec-note", rows: 2, placeholder: "מאיפה אתה מכיר אותו, ועוד מה שחשוב שההנהלה תדע (לא חובה)" });
    var err = h("div", { class: "err", "aria-live": "polite" });
    function submit(e) {
      e.preventDefault();
      if (!str.value.trim()) { err.textContent = "כתוב לפחות משהו אחד על החוזקות שלו."; str.focus(); return; }
      rec.status = "yes"; rec.ts = Date.now(); rec.strengths = str.value.trim(); rec.weaknesses = weak.value.trim(); rec.fit = fit.value; rec.note = note.value.trim();
      save(); ui.modal = null; render(); toast("תודה. ההמלצה הועברה להנהלת בית המדרש.");
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "המלצה", onsubmit: submit },
      h("h3", { text: "ההמלצה שלך על " + app.name }),
      h("p", { text: "מה שתכתוב כאן יגיע רק להנהלת בית המדרש." }),
      h("label", { class: "field", for: "rec-str" }, "חוזקות", str),
      h("label", { class: "field", for: "rec-weak" }, "נקודות לתשומת לב", weak),
      h("label", { class: "field", for: "rec-fit" }, "האם הוא מתאים לבית המדרש?", fit),
      h("label", { class: "field", for: "rec-note" }, "הערות", note),
      err,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: function () { m.step = 0; renderModal(); } }, "חזרה"),
        h("button", { class: "btn btn-main", type: "submit" }, "שליחת ההמלצה")));
  }
  // each recommender gets an email with a link straight to the recommendation form
  function recMails(app) {
    app.recommenders.forEach(function (r) {
      state.outbox.push({ id: uid("m"), to: r.id, ts: Date.now(), kind: "recommend", appId: app.id, link: PAGE_URL + "#rec-" + app.id,
        subject: app.name + " ביקש שתמליץ עליו להצטרפות ל״לדעת״",
        body: "שלום " + first(r.id) + ",\n" + app.name + " הגיש בקשה להצטרף לבית המדרש ״לדעת״, וכתב שאתה מכיר אותו וממליץ עליו.\n" +
          (app.title ? "על עצמו כתב: " + app.title + ". " : "") + (app.bio ? snippet(app.bio, 200) : "") + "\n\n" +
          "אם ברצונך להמליץ עליו, אפשר למלא את טופס ההמלצה באתר בקישור שלמטה. אם אינך מכיר אותו, אפשר להשיב שם ״לא״.\n" +
          "מה שתכתוב יגיע רק להנהלת בית המדרש." });
    });
  }
  // join requests waiting for the management (those that came with recommenders; an invited one is approved at once)
  function waitingApps() { return (state.applications || []).filter(function (a) { return a.status === "pending"; }); }
  function waitingAppsModal() {
    var list = waitingApps();
    function decide(app, how) {
      if (how === "yes") { approveApp(app); adminLog("אישר את הצטרפותו של " + app.name); toast(app.name + " צורף לבית המדרש"); }
      else { app.status = "declined"; app.decidedAt = Date.now(); app.decidedBy = state.me; adminLog("דחה את בקשת ההצטרפות של " + app.name); toast("הבקשה נדחתה"); }
      save();
      ui.appsPopped = waitingApps().map(function (a) { return a.id; }).join(",");
      if (waitingApps().length) renderModal(); else closeModal();
    }
    function recsLine(app) {
      var said = (app.recommenders || []).map(function (r) { return user(r.id).name + (r.status === "yes" ? " ממליץ" : r.status === "no" ? " אינו ממליץ" : " טרם השיב"); });
      return said.length ? said.join(" · ") : "";
    }
    return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "בקשות הצטרפות ממתינות" },
      h("h3", { text: list.length === 1 ? "בקשת הצטרפות אחת ממתינה לך" : list.length + " בקשות הצטרפות ממתינות לך" }),
      h("ul", { class: "inv-list" }, list.map(function (app) {
        return h("li", null,
          h("div", { style: "flex:1;min-width:0" }, h("b", { text: app.name }),
            h("div", { class: "where", text: [app.title, app.email, recsLine(app)].filter(Boolean).join(" · ") }),
            app.bio ? h("div", { class: "where", text: snippet(app.bio, 140) }) : null),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () { decide(app, "no"); } }, "דחייה"),
          h("button", { class: "btn btn-main sm", type: "button", onclick: function () { decide(app, "yes"); } }, "אישור"));
      })),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: function () { go("__applications"); closeModal(); } }, "לכל הבקשות"),
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "אחר כך")));
  }
  function approveApp(app) {
    // on the real site the account is created at the first sign-in, with the approved email
    if (LIVE) { app.status = "approved"; app.decidedAt = Date.now(); app.decidedBy = state.me; return; }
    var u = { id: uid("u"), name: app.name, email: app.email, title: app.title, bio: app.bio, background: app.background, joined: Date.now() };
    if (PROFILE_PHOTOS && app.photo) u.photo = app.photo;
    state.users.push(u);
    state.prefs[u.id] = app.prefs || { tagMail: true, weekly: true };
    var r = state.reads[u.id] = {}, since = Date.now() - 3 * DAY;
    state.threads.forEach(function (t) { r["t:" + t.id] = since; });
    state.spaces.forEach(function (s) { if (s.kind === "chat") r["s:" + s.id] = since; });
    app.status = "approved"; app.userId = u.id; app.decidedAt = Date.now(); app.decidedBy = state.me;
  }
  // ---------- invitations: the management invites people by email; they join without recommenders ----------
  function renderInvites() {
    var list = (state.invitations || []).slice().sort(function (a, b) { return b.ts - a.ts; });
    // what is typed here stays while the page is drawn again (the assistant's wording redraws it)
    var mails = h("textarea", { id: "inv-mails", rows: 3, dir: "ltr", placeholder: "name@example.com, another@example.com", oninput: function () { ui.invMails = mails.value; } });
    // the invitation itself: the approved subject and body (טקסטים באתר › invite.*), filled in and fully editable
    if (ui.invSubj == null) ui.invSubj = T("invite.subject");
    if (ui.invBody == null) ui.invBody = T("invite.body");
    var subj = h("input", { id: "inv-subj", type: "text", oninput: function () { ui.invSubj = subj.value; } });
    var note = h("textarea", { id: "inv-note", rows: 18, oninput: function () { ui.invBody = note.value; } });
    var ask = h("input", { id: "inv-ask", type: "text", placeholder: "לדוגמה: קצר יותר, פנייה לרב, להזכיר את החבורה בברכות", style: "flex:1;min-width:220px",
      oninput: function () { ui.invAsk = ask.value; } });
    mails.value = ui.invMails || ""; subj.value = ui.invSubj; note.value = ui.invBody; ask.value = ui.invAsk || "";
    var err = h("div", { class: "err", "aria-live": "polite" });
    var changed = ui.invSubj !== T("invite.subject") || ui.invBody !== T("invite.body");
    // the assistant rewrites the invitation as asked in "מה לשנות?" (Gemini, free). Only the text and the request go out:
    // never the email addresses, and an address or phone number written in them is taken out first
    function clean(s) { return String(s || "").replace(/\S+@\S+\.\S+/g, "").replace(/\+?\d[\d\s-]{7,}\d/g, ""); }
    function wordInvite() {
      var body = note.value.trim(), want = ask.value.trim();
      if (ui.invBusy || !needSample()) return;
      if (!want) { err.textContent = "כתוב בשדה ״מה לשנות?״ מה לבקש מהעוזר, למשל ״קצר יותר״ או ״פנייה לרב״."; ask.focus(); return; }
      if (!charge("invite")) return;
      ui.invBusy = true; err.textContent = ""; renderMain();
      aiSend([], false);
      sample("זה נוסח ההזמנה הנוכחי:\n\n" + clean(body).slice(0, 4000) + "\n\n" +
        "מה לשנות, לפי בקשת המזמין מהנהלת בית המדרש: " + snippet(clean(want), 400) + "\n\n" +
        "כתוב את ההזמנה כולה מחדש לפי הבקשה, ושנה רק מה שהתבקש. השאר את הסימונים " + INVITE_LINK + " ו-" + INVITE_DEMO + " כמות שהם, במקומם. כתוב רק את גוף ההזמנה.", { cache: false })
        .then(function (r) {
          var text = String(r && r.text || "").trim();
          if (!text) return;
          if (text.indexOf(INVITE_LINK) === -1) text += "\n\n" + INVITE_LINK;
          ui.invUndo = body; ui.invBody = text;
        })
        .catch(function (e) { refund("invite"); toast(aiError(e)); })
        .then(function () { ui.invBusy = false; renderMain(); });
    }
    function send(e) {
      e.preventDefault();
      // an address written twice in the list is invited once
      var seen = {};
      var all = mails.value.split(/[\s,;]+/).map(function (x) { return x.trim(); }).filter(function (x) {
        var k = x.toLowerCase(); if (!x || seen[k]) return false; seen[k] = true; return true; });
      var bad = all.filter(function (x) { return !validEmail(x); });
      if (!all.length) { err.textContent = "כתוב לפחות כתובת מייל אחת."; return; }
      if (bad.length) { err.textContent = "כתובות לא תקינות: " + bad.join(", "); return; }
      var taken = all.filter(function (x) { return state.users.some(function (u) { return (u.email || "").toLowerCase() === x.toLowerCase(); }); });
      // an address that already has an invitation waiting for an answer gets it again, with a new link: the old invitations are merged
      // into the new one (merged_into, as in update-27), so every link this person ever got opens the same form
      var waiting = all.filter(function (x) { return taken.indexOf(x) === -1 && (state.invitations || []).some(function (i) {
        return i.status === "sent" && (i.email || "").toLowerCase() === x.toLowerCase(); }); });
      var fresh = all.filter(function (x) { return taken.indexOf(x) === -1; });
      var subject = subj.value.trim() || T("invite.subject"), body = note.value.trim() || T("invite.body");
      fresh.forEach(function (em) {
        var id = uid("i"), link = PAGE_URL + "#inv-" + id;
        // each invitee gets the same words with their own join link in place of [קישור ההצטרפות]
        var text = body.split(INVITE_DEMO_OLD).join(demoUrl()).split(INVITE_DEMO).join(demoUrl());
        text = text.indexOf(INVITE_LINK) !== -1 ? text.split(INVITE_LINK).join(link) : text + "\n\n" + link;
        // on the real site the server emails it from the site's Gmail as soon as it is saved (update-12.sql)
        var inv = { id: id, email: em, ts: Date.now(), by: state.me, status: "sent", subject: subject, note: text };
        // the earlier invitations of this address, open or already merged, now all point straight at the new one (one step, as invitation_target reads)
        var olds = (state.invitations || []).filter(function (i) { return (i.email || "").toLowerCase() === em.toLowerCase() && (i.status === "sent" || i.mergedInto); });
        olds.forEach(function (i) { i.status = "cancelled"; i.mergedInto = id; });
        // first in the list, so the new row is saved before the old ones point at it
        (state.invitations = state.invitations || []).unshift(inv);
        state.outbox.push({ id: "m-" + inv.id, toEmail: em, ts: Date.now(), kind: "invitation", link: link, subject: subject, body: text });
      });
      if (fresh.length) { adminLog("שלח הזמנות להצטרפות אל " + fresh.join(", ")); ui.invMails = ""; ui.invSubj = null; ui.invBody = null; ui.invAsk = ""; ui.invUndo = null; }
      save(); render();
      var skipped = (taken.length ? ". " + taken.length + " כבר חברים" : "") + (waiting.length ? ". " + waiting.length + " מהן שליחה חוזרת: גם הקישורים הקודמים ממשיכים לעבוד" : "");
      toast(fresh.length ? "נשלחו " + fresh.length + " הזמנות" + skipped : "לא נשלחו הזמנות" + skipped);
    }
    var st = { sent: "נשלחה, טרם נענתה", used: "מילא את הטופס", cancelled: "בוטלה" };
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "הזמנות להצטרפות" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "המוזמנים מקבלים מייל עם קישור לטופס ההצטרפות. הם לא צריכים ממליצים: ממלאים את הפרטים, והבקשה מגיעה לבקשות ההצטרפות לאישורך." }),
      h("form", { class: "panel", style: "padding:16px 18px;display:flex;flex-direction:column;gap:12px", onsubmit: send },
        h("label", { class: "field", for: "inv-mails" }, "כתובות מייל (אפשר כמה, מופרדות בפסיק או בשורות)", mails),
        h("label", { class: "field", for: "inv-subj" }, "נושא המייל", subj),
        h("label", { class: "field", for: "inv-note" }, "נוסח ההזמנה", note),
        h("div", { class: "row", style: "gap:10px;flex-wrap:wrap" },
          h("span", { class: "where", text: "״" + INVITE_LINK + "״ מוחלף בקישור האישי של כל מוזמן, ו״" + INVITE_DEMO + "״ בקישור לאתר ההדגמה." }),
          h("span", { class: "spacer" }),
          h("button", { class: "act", type: "button", title: changed ? "מבטל את השינויים בנושא ובנוסח" : "זה הנוסח הקבוע", onclick: function () { ui.invSubj = null; ui.invBody = null; ui.invUndo = null; renderMain(); } }, "חזרה לנוסח הקבוע")),
        aiUse("invite", null) ? h("div", { class: "row", style: "gap:10px;flex-wrap:wrap;align-items:center" },
          h("label", { class: "where", for: "inv-ask" }, "מה לשנות?"), ask,
          h("button", { class: "act ai-ask", type: "button", disabled: !!ui.invBusy, onclick: wordInvite }, ui.invBusy ? "מנסח…" : "✦ ניסוח ההזמנה בעזרת העוזר"),
          ui.invUndo && !ui.invBusy ? h("button", { class: "act", type: "button", onclick: function () { ui.invBody = ui.invUndo; ui.invUndo = null; renderMain(); } }, "ביטול הניסוח") : null) : null,
        aiUse("invite", null) ? h("span", { class: "where", text: ui.invUndo ? "אפשר לערוך את הנוסח לפני השליחה." : "כתובות המייל לא נשלחות לעוזר: רק הנוסח ומה שביקשת לשנות." }) : null,
        err,
        h("div", { class: "row end" }, h("button", { class: "btn btn-main", type: "submit" }, "שליחת ההזמנות"))),
      list.length ? h("div", { class: "panel" }, h("h4", null, "הזמנות שנשלחו"),
        h("ul", { class: "inv-list" }, list.map(function (inv) {
          var app = inv.appId && (state.applications || []).find(function (a) { return a.id === inv.appId; });
          return h("li", null,
            h("div", { style: "flex:1;min-width:0" }, h("b", { dir: "ltr", text: inv.email }),
              h("div", { class: "where", text: "נשלחה " + ago(inv.ts) + " · " + (inv.mergedInto ? "נשלחה שוב; הקישור הזה מוביל להזמנה החדשה" : st[inv.status]) + (app ? " · " + app.name : "") })),
            inv.status === "sent" ? h("button", { class: "act", type: "button", title: "פותח את הטופס כפי שהמוזמן יראה אותו (יציאה מהחשבון)", onclick: function () {
              state.me = null; save(); location.hash = "inv-" + inv.id; ui = freshUI(); ui.inviteId = inv.id; ui.gateView = "join"; render();
            } }, "הצגת הטופס כמוזמן") : null,
            inv.status === "sent" ? h("button", { class: "act", type: "button", onclick: function () { inv.status = "cancelled"; adminLog("ביטל את ההזמנה של " + inv.email); save(); render(); } }, "ביטול") : null,
            app ? h("button", { class: "act", type: "button", onclick: function () { go("__applications"); } }, "לבקשה") : null);
        }))) : null);
  }

  // the management sees the marital status an applicant stated (live: read through a function only the management may call)
  var appMaritalMap = null;
  function appMaritalLine(app) {
    var v = LIVE ? (appMaritalMap && app.id in appMaritalMap ? appMaritalMap[app.id] : undefined) : (app.marital ? app.marital === "married" : undefined);
    return v === undefined ? null : h("p", { class: "app-bio" }, h("b", { text: "מצב משפחתי: " }), v ? "נשוי" : "רווק");
  }
  function renderApplications() {
    if (LIVE && !appMaritalMap && window.LADAAT_DB.applicationMarital) { appMaritalMap = {}; window.LADAAT_DB.applicationMarital().then(function (m) { appMaritalMap = m; if (ui.space === "__applications") renderMain(); }, function () { appMaritalMap = null; }); }
    var order = { pending: 0, paused: 1, declined: 2, approved: 3 };
    var list = (state.applications || []).slice().sort(function (a, b) { return order[a.status] - order[b.status] || b.ts - a.ts; });
    var label = { pending: "ממתינה להחלטה", paused: "מושהית", declined: "נדחתה", approved: "אושרה" };
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "בקשות הצטרפות" })),
      h("p", { class: "legend", text: "כל בקשה מגיעה עם ממליצים מבית המדרש. כל ממליץ מתבקש לאשר שהוא מכיר וממליץ, ולכתוב חוזקות, נקודות לתשומת לב והאם המבקש מתאים." }),
      list.length ? list.map(function (app) {
        return h("div", { class: "panel app-admin" },
          h("div", { class: "row" },
            h("div", { style: "flex:1;min-width:200px" }, h("b", { class: "app-title", text: app.name }), h("div", { class: "where", text: app.email + " · " + ago(app.ts) + (app.title ? " · " + app.title : "") })),
            h("span", { class: "chip " + (app.status === "approved" ? "pub" : "lock"), text: label[app.status] })),
          app.bio ? h("p", { class: "app-bio", text: app.bio }) : null,
          app.background ? h("p", { class: "app-bio" }, h("b", { text: "מה עשה בחיים: " }), app.background) : null,
          appMaritalLine(app),
          app.invitedBy ? h("div", { class: "invited-note" }, h("b", { text: "הוזמן על ידי ההנהלה" }), h("span", { text: user(app.invitedBy).name + " שלח הזמנה, ולכן אין ממליצים." })) : null,
          h("div", { class: "recs-list" }, app.recommenders.map(function (r) {
            return h("div", { class: "rec-row rec-" + r.status },
              h("div", { class: "row" }, avatar(r.id, "sm"), nameBtn(r.id), h("span", { class: "rec-st", text: REC_STATUS[r.status] }), r.fit ? h("span", { class: "tag", text: r.fit }) : null),
              r.strengths ? h("p", null, h("b", { text: "חוזקות: " }), r.strengths) : null,
              r.weaknesses ? h("p", null, h("b", { text: "לתשומת לב: " }), r.weaknesses) : null,
              r.note ? h("p", null, h("b", { text: "הערות: " }), r.note) : null);
          })),
          app.status !== "approved" ? h("div", { class: "row end" },
            app.status !== "declined" ? h("button", { class: "act", type: "button", onclick: function () { app.status = "declined"; app.decidedAt = Date.now(); app.decidedBy = state.me; adminLog("דחה את בקשת ההצטרפות של " + app.name); save(); render(); toast("הבקשה נדחתה"); } }, icon("close"), "דחייה") : null,
            app.status !== "paused" ? h("button", { class: "act", type: "button", onclick: function () { app.status = "paused"; app.decidedAt = Date.now(); app.decidedBy = state.me; adminLog("השהה את בקשת ההצטרפות של " + app.name); save(); render(); toast("הבקשה הושהתה"); } }, icon("cal"), "השהיה") : null,
            h("button", { class: "act", type: "button", onclick: function () { approveApp(app); adminLog("אישר את הצטרפותו של " + app.name); save(); render(); toast(app.name + " צורף לבית המדרש"); } }, icon("tick"), "אישור והצטרפות")) : null);
      }) : h("div", { class: "panel empty", text: "אין בקשות הצטרפות." }));
  }

  // ---------- sign-up gate ----------
  function prefsOf(id) {
    var p = state.prefs[id] = state.prefs[id] || {};
    if (p.tagMail == null) p.tagMail = true;
    if (p.weekly == null) p.weekly = true;
    if (!FREQ[p.freq]) p.freq = "day";
    return p;
  }
  // the password is kept only as a hash, salted with the email (in the real system, by the login service)
  function hashPw(email, pw) {
    var data = new TextEncoder().encode("ladaat|" + email + "|" + pw);
    return crypto.subtle.digest("SHA-256", data).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    });
  }
  function validEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s); }
  // the applications sent from this browser, by address: the id is what the status is asked by (update-84); storage may be off, and then nothing is kept
  function rememberApp(id, email) {
    if (!id || !email) return;
    try { var m = JSON.parse(localStorage.getItem("ladaat-apps") || "{}"); m[String(email).toLowerCase()] = id; localStorage.setItem("ladaat-apps", JSON.stringify(m)); } catch (e) {}
  }
  function rememberedApp(email) {
    try { return JSON.parse(localStorage.getItem("ladaat-apps") || "{}")[String(email).toLowerCase()] || null; } catch (e) { return null; }
  }
  // a square profile photo; in the real site it is uploaded to Storage and done() gets its path, with a preview
  function readPhoto(f, done, fail, forJoin) {
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var img = new Image();
      img.onload = function () {
        var S = 192, c = document.createElement("canvas"); c.width = S; c.height = S;
        var k = Math.max(S / img.width, S / img.height), w = img.width * k, hh = img.height * k;
        c.getContext("2d").drawImage(img, (S - w) / 2, (S - hh) / 2, w, hh);
        var url = c.toDataURL("image/jpeg", .85);
        if (!LIVE) { done(url); return; }
        c.toBlob(function (blob) {
          window.LADAAT_DB.uploadPhoto(blob, !!forJoin).then(function (ref) { done(ref, url); }, fail);
        }, "image/jpeg", .85);
      };
      img.onerror = fail;
      img.src = rd.result;
    };
    rd.onerror = fail;
    rd.readAsDataURL(f);
  }
  function enterAs(id) {
    state.me = id; save();
    var open = ui.aiOpen; ui = freshUI(); ui.aiOpen = open;
    render(); toTop();
    toast("ברוך הבא, " + first(id));
    openFromHash();
  }

  // ---------- the real site: a session with the database ----------
  // after signing in, everything the member may see is read; changes by others arrive live
  function startSession(id, tries) {
    tries = tries || 0;
    var read = false;
    // the Shabbat times first, so the AI's automatic tasks know whether to wait; at most two seconds, because with no network the
    // library holds every request while it tries to renew an expired sign-in, and the site must open from its copy at once (13.11.2026)
    // ביצועים ג (18.12.2026): the Shabbat times and the read of the page go out together (the times used to come first, up to two seconds
    // in front of everything); the page is drawn once both are over, so the AI still knows the times before its first automatic task
    return Promise.all([Promise.race([loadQuiet(), new Promise(function (ok) { setTimeout(ok, 2000); })]), window.LADAAT_DB.load(id)]).then(function (both) { return both[1]; }).then(function (st) {
      read = true;
      if (!st) { window.LADAAT_DB.signOut(); toast("החשבון הזה עוד לא פעיל. פנה להנהלת בית המדרש."); return; }
      state = st; window.LADAAT_DB.remember(state); loadLocal(); enterAs(id);
      // the members this member blocked (private table, update-63.sql); the page is drawn again once they are known
      blocksLive = {}; favsLive = {};
      if (window.LADAAT_DB.loadBlocks) window.LADAAT_DB.loadBlocks().then(function (l) { if (!l || !l.length) return; l.forEach(function (b) { blocksLive[b.id] = b.level; }); render(); }, function () {});
      giftQueue = []; if (window.LADAAT_DB.loadGifts) window.LADAAT_DB.loadGifts().then(function (l) { if (l && l.length) { giftQueue = l; render(); } }, function () {});
      if (window.LADAAT_DB.loadFavs) window.LADAAT_DB.loadFavs().then(function (l) { if (!l || !l.length) return; l.forEach(function (f) { favsLive[f.id] = { notify: f.notify }; }); render(); }, function () {});
      window.LADAAT_DB.onPresence = setPresence;
      window.LADAAT_DB.onTyping = onTyping;
      window.LADAAT_DB.live(refreshLive);
    }).catch(function (e) {
      // a passing failure of the first read (the server took too long, or answered 500): the member IS signed in, and until now
      // stayed on the sign-in page with a toast. Now the read is tried again by itself, three times, at growing pauses (qa-e2e 18.11.2026)
      var m = String((e && (e.code || "") + " " + (e.message || e)) || "");
      if (!read && !state.me && tries < 3 && /57014|timeout|timed out|50[0234]|fetch|network|load failed|not_the_server/i.test(m)) {
        if (!tries) toast("בית המדרש נטען לאט מהרגיל. עוד רגע…");
        return new Promise(function (ok) { setTimeout(ok, 3000 * (tries + 1)); }).then(function () { return state.me ? null : startSession(id, tries + 1); });
      }
      toast(calmErr(e, "load", "לא הצלחנו לטעון את בית המדרש. נסה לרענן את הדף בעוד רגע."));
    });
  }
  // full: read everything again; otherwise the page is rebuilt from the rows that already arrived
  var refreshWaiting = false, refreshFull = false;
  function refreshLive(full) {
    if (full === true) refreshFull = true;
    if (!state.me) return;
    // never redraw under a pressed button: the click that follows would land on a replaced element and do nothing
    if (pointerDown) { clearTimeout(refreshLive.p); refreshLive.p = setTimeout(function () { refreshLive(); }, 120); return; }
    // never redraw under someone's fingers: wait until they leave the text box
    var a = document.activeElement;
    var typing = a && (a.tagName === "TEXTAREA" || a.tagName === "INPUT" || a.rich);
    // someone writing in a chat or a discussion still sees what others write: only the list of messages is replaced, never the box they type in
    var soft = typing && a.id && a.id.indexOf("reply-") === 0;
    if (typing && !soft) { refreshWaiting = true; return; }
    // and never over a change that is still on its way to the database
    if (save.waiting || window.LADAAT_DB.busy()) { clearTimeout(refreshLive.t); refreshLive.t = setTimeout(refreshLive, 150); return; }
    refreshWaiting = false;
    directNet();   // what a direct write left for the comparison goes into the queue before the state is replaced
    var wantFull = refreshFull, saves = save.count;
    refreshFull = false;
    // current(): the same state changed in place where it can be (config liveInPlace), otherwise a whole build as before
    Promise.resolve(wantFull ? window.LADAAT_DB.load(state.me) : window.LADAAT_DB.current ? window.LADAAT_DB.current() : window.LADAAT_DB.build()).then(function (st) {
      if (!st || !state.me) return;
      // the member changed something while everything was being read: read again once it is saved
      if (save.count !== saves) { refreshLive(true); return; }
      // a full read that brought nothing new (after a reconnect, or back from another window) leaves the screen as it is
      if (wantFull && !window.LADAAT_DB.loadChanged()) return;
      if (st !== state) {
        var keep = { drafts: state.drafts, aiChats: state.aiChats };
        state = st; state.drafts = keep.drafts; state.aiChats = keep.aiChats;
        window.LADAAT_DB.remember(state);
      }
      deskNotify(); readOnScreen();   // what arrived in the place the member is reading now is read, before the badges are drawn
      var b = document.activeElement;
      // only marks changed: each message gets its marks anew and nothing is built again (29.12.2026)
      var rx = st === state && !wantFull && window.LADAAT_DB.lastChanges && window.LADAAT_DB.lastChanges();
      if (rx && rx.some(function (c) { return c.rx; }) && rx.every(function (c) { return c.rx || c.note; })) {
        drawTimed("marks", function () {
          if (rx.some(function (c) { return c.note; })) renderBell();
          if (!rx.every(function (c) { return !c.rx || patchMarks(c.id); })) keepReading(document.getElementById("scroller"), render);
          renderSide(); renderTop(); applyPops();
        });
        return;
      }
      // only margin notes changed (in place): the margins alone are drawn, the messages and the box being written in stay (mnSync)
      var ch = st === state && !wantFull && ui.thread && document.querySelector(".main .posts") && window.LADAAT_DB.lastChanges && window.LADAAT_DB.lastChanges();
      if (ch && ch.some(function (c) { return c.margin; }) && !ch.some(function (c) { return c.id; })) { drawTimed("margin", function () { mnSync(); renderSide(); renderTop(); applyPops(); }); }
      else if (soft && b === a && a.isConnected) { if (!softLive()) refreshWaiting = true; }
      // a full read (after a reconnect, or back from another window) is drawn whole: the partial drawing follows lastChanges, which only a
      // live message fills, so a message written while the connection was down stayed off the open discussion (the smoke test, 20.11.2026)
      else { var part = PARTIAL && st === state && !wantFull; drawTimed(part ? "partial" : "full", function () {
        if (part && partialLive()) return;
        // an open discussion drawn whole keeps the message being read where it is (older ones may have come in above it, 29.12.2026)
        if (ui.thread && document.querySelector(".main .posts")) keepReading(document.getElementById("scroller"), render); else render();
      }); }
      // margins that changed together with messages: drawn after them
      if (ch && ch.some(function (c) { return c.margin; }) && ch.some(function (c) { return c.id; })) mnSync();
    }, function () { refreshFull = true; });
  }
  // Phase 2b, step 3 (config.js partialRedraw; off unless set): when a live message or mark changed the state in place (step 2), only
  // what shows messages is drawn again: the open chat or discussion, the side panel's chat, and the side list with its unread counts.
  // Any other screen (the home page, a list, a member's page) is drawn whole, as before. What sits around the open list (the head's
  // "new messages" line) catches up on the next move.
  // Every other screen (the home page, a list of discussions, a member's page) draws its main column and the side list again, and
  // nothing else: not the top bar, not the persona, not the assistant's panel. localStorage "ladaat-draw" = "full" brings back the
  // whole page for a comparison; each live drawing's time is kept in window.LADAAT_DRAW (the last 50) to measure it.
  var PARTIAL = LIVE && !!(window.LADAAT_CONFIG || {}).partialRedraw;
  try { if (localStorage.getItem("ladaat-draw") === "full") PARTIAL = false; } catch (e) {}
  // Inside an open discussion or chat, only the messages that changed (site/db.js lastChanges): a mark or an edit replaces that one
  // message, and a new one at the end is added after the last; anything else (a reply inside the tree, a removal, the opening article)
  // draws the list as before. The side list follows in every case.
  function drawOnly() {
    var all = window.LADAAT_DB.lastChanges && window.LADAAT_DB.lastChanges();
    if (!all) return false;
    var ch = all.filter(function (c) { return c.id; });   // the messages; a notification only touches the bell (partialLive)
    if (!ch.length) return all.length > 0;
    var s = space(ui.space); if (!s) return false;
    if (s.kind === "chat") {
      var box = document.getElementById("bubbles");
      if (!box || ch.some(function (c) { return !c.was || !c.now; })) return false;   // only marks and edits: an arrival changes its neighbours' look
      var fresh = null;
      for (var i = 0; i < ch.length; i++) {
        var old = box.querySelector("#post-" + CSS.escape(ch[i].id));
        if (!old) continue;
        fresh = fresh || renderChat(s).querySelector("#bubbles");
        var nb = fresh.querySelector("#post-" + CSS.escape(ch[i].id));
        if (!nb) return false;
        old.replaceWith(nb);
      }
      return true;
    }
    var t = ui.thread && thread(ui.thread), list = document.querySelector(".main .posts");
    if (!t || !list) return false;
    var article = t.kind === "article", posts = article ? t.posts.slice(1) : t.posts, byId = {};
    posts.forEach(function (p) { byId[p.id] = p; });
    var flow = ui.threadMode === "flow", seen = seenTs(keyOf(s, t)), lastP = posts[posts.length - 1];
    for (var j = 0; j < ch.length; j++) {
      var p = byId[ch[j].id], el = document.getElementById("post-" + ch[j].id);
      if (!p) { if (el) return false; continue; }   // gone from this discussion, or a message elsewhere
      if (article && t.posts[0].id === p.id) return false;
      var depth = 0, q = p;
      while (q.replyTo && byId[q.replyTo] && depth < 9) { depth++; q = byId[q.replyTo]; }
      var opt = flow ? { flat: true, seen: seen, mode: "flow" } : { flat: depth > 3, seen: seen, mode: "tree" };
      if (el) el.replaceWith(postEl(s, t, p, byId, opt));
      else if (p === lastP && (flow || depth === 0)) list.appendChild(postEl(s, t, p, byId, opt));
      else return false;
    }
    return true;
  }
  // drawOnly redraws only the page's own list: the side panel's talk is brought up to date too (softDock), or a message arriving in it
  // stayed unseen while a discussion was open on the page (chat-scan 18.11.2026)
  function partialLive() {
    var s = space(ui.space);
    var ch = window.LADAAT_DB.lastChanges && window.LADAAT_DB.lastChanges();
    if (ch && ch.some(function (c) { return c.note; })) renderBell();   // a notification arrived or went (a mark on the member's message, taken back)
    // the line above a discussion ("טוען את ההודעות הקודמות…" or "לא נטענו. לנסות שוב") lies outside the messages the soft paths redraw:
    // once the read of the older messages ended, well or not, the whole page is drawn, or the line stays "טוען…" for ever (QA 12.11.2026)
    var ol = ui.thread && document.querySelector(".main .older-line"), olStale = false;
    if (ol) {
      var ot = state.threads.find(function (x) { return x.id === ui.thread; });
      var oFailed = !!(ot && window.LADAAT_DB.threadFailed && window.LADAAT_DB.threadFailed(ot.id));
      olStale = !ot || !ot.older || oFailed !== !!ol.querySelector("button");
    }
    if (!olStale && s && (s.kind === "chat" ? document.getElementById("bubbles") : ui.thread && document.querySelector(".main .posts")) && (drawOnly() ? (softDock(), true) : softLive())) { renderSide(); renderTop(); applyPops(); return true; }
    if (!state.me || ui.modal || !document.getElementById("main")) return false;
    // the top bar's counts and the bell too: what was read here (readOnScreen) changes them, and until now they waited for a page change
    // (Yossi b1714918: "המספרים לא זזים"; the numbers rule, Moshe 22.11.2026)
    renderMain(); renderSide(); renderTop(); softDock(); applyPops();
    return true;
  }
  function drawTimed(kind, fn) {
    var t0 = performance.now(); fn();
    var list = window.LADAAT_DRAW = window.LADAAT_DRAW || [];
    list.push({ kind: kind, ms: Math.round((performance.now() - t0) * 10) / 10, screen: ui.space || "" }); if (list.length > 50) list.shift();
  }
