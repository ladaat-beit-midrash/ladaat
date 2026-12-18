  // ----- Hebrew calendar dates, e.g. ט״ו בחשוון תשפ״ז -----
  function gem(n) {
    var ones = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"], tens = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"], hund = ["", "ק", "ר", "ש", "ת"];
    var s = "";
    while (n >= 400) { s += "ת"; n -= 400; }
    s += hund[Math.floor(n / 100)]; n %= 100;
    if (n === 15) s += "טו"; else if (n === 16) s += "טז"; else s += tens[Math.floor(n / 10)] + ones[n % 10];
    return s.length > 1 ? s.slice(0, -1) + "״" + s.slice(-1) : s + "׳";
  }
  function heDate(ts) {
    try {
      var parts = new Intl.DateTimeFormat("he-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric" }).formatToParts(new Date(ts));
      var d = 0, m = "", y = 0;
      parts.forEach(function (p) { if (p.type === "day") d = parseInt(p.value, 10); if (p.type === "month") m = p.value; if (p.type === "year") y = parseInt(p.value, 10); });
      if (!d || !y || !m) throw 0;
      var wd = new Intl.DateTimeFormat("he", { weekday: "long" }).format(new Date(ts));
      return wd + ", " + gem(d) + " " + m.replace(/^ב?/, "ב") + " " + gem(y % 1000);
    } catch (e) { return new Intl.DateTimeFormat("he", { weekday: "long", day: "numeric", month: "long" }).format(new Date(ts)); }
  }
  // one formatter for every time on the page: building a new one for each message cost about a third of a long chat's drawing (18.11.2026)
  var HM_FMT = new Intl.DateTimeFormat("he", { hour: "2-digit", minute: "2-digit" });
  function hm(ts) { return HM_FMT.format(new Date(ts)); }

  // ---------- events with RSVP ----------
  // upcoming events the member has not seen yet on the events page; the seen list lives in this browser only
  function seenEvents() { try { return JSON.parse(localStorage.getItem("ladaat.seenEvents." + state.me) || "[]"); } catch (e) { return []; } }
  function newEventsCount() {
    var seen = seenEvents(), now = Date.now() - 3 * 3600000;
    return visibleEvents().filter(function (e) { return e.ts >= now && e.by !== state.me && seen.indexOf(e.id) === -1; }).length;
  }
  function renderEvents() {
    var now = Date.now() - 3 * 3600000;
    try { localStorage.setItem("ladaat.seenEvents." + state.me, JSON.stringify(visibleEvents().filter(function (e) { return e.ts >= now; }).map(function (e) { return e.id; }))); } catch (e) {}
    var list = visibleEvents().sort(function (a, b) { return a.ts - b.ts; });
    var up = list.filter(function (e) { return e.ts >= now; }), past = list.filter(function (e) { return e.ts < now; }).reverse();
    function card(e) {
      var going = e.going || [], mine = going.indexOf(state.me) !== -1, isPast = e.ts < now;
      var notGoing = e.notGoing || [], cant = notGoing.indexOf(state.me) !== -1;
      var maybe = e.maybe || [], unsure = maybe.indexOf(state.me) !== -1;
      // three answers: coming, not sure yet, or sorry, can't; pressing the chosen one again clears it
      function answer(kind) {
        var lists = { going: going, maybe: maybe, notGoing: notGoing };
        var already = lists[kind].indexOf(state.me) !== -1;
        Object.keys(lists).forEach(function (k) { e[k] = lists[k].filter(function (x) { return x !== state.me; }); });
        if (!already) e[kind].push(state.me);
        save(); render();
        toast(already ? "התשובה בוטלה" : kind === "going" ? "אישרת הגעה. נתראה שם." : kind === "maybe" ? S("נשאל אותך שוב כשהסיום יתקרב") : "עדכנת שלא תוכל להגיע. תודה שהודעת");
      }
      return h("div", { class: "event" },
        h("div", { class: "event-date" }, h("b", { text: gemDay(e.ts) }), h("span", { text: heMonth(e.ts) })),
        h("div", { class: "event-body" },
          h("b", { class: "event-title", text: e.title }),
          h("span", { class: "where", text: heDate(e.ts) + " · " + hm(e.ts) + " · " + e.place }),
          e.invited ? h("span", { class: "chip lock", style: "align-self:flex-start", text: "לחברים נבחרים · " + e.invited.length + " מוזמנים" }) : null,
          e.desc ? spoilPlain(h("p"), e.desc) : null,   // "||…||" in the details is a spoiler, as in a message (Moshe 30.11.2026)
          h("div", { class: "row" },
            going.length ? avatars(going) : null,
            h("span", { class: "where", text: (going.length ? (going.length === 1 ? "חבר אחד אישר הגעה" : going.length + " אישרו הגעה") : "עוד אין אישורי הגעה") + (maybe.length ? " · " + (maybe.length === 1 ? "אחד עוד לא יודע" : maybe.length + " עוד לא יודעים") : "") + (notGoing.length ? " · " + (notGoing.length === 1 ? "אחד לא יוכל" : notGoing.length + " לא יוכלו") : "") }),
            h("span", { class: "spacer" }),
            !isPast ? h("div", { class: "rsvp", role: "group", "aria-label": "האם תגיע?" },
              h("button", { class: "rsvp-btn" + (mine ? " on yes" : ""), type: "button", "aria-pressed": mine ? "true" : "false", onclick: function () { answer("going"); } }, mine ? "✓ מגיע" : "מגיע"),
              h("button", { class: "rsvp-btn" + (unsure ? " on maybe" : ""), type: "button", "aria-pressed": unsure ? "true" : "false", title: S("נזכיר לך לענות כשהסיום יתקרב"), onclick: function () { answer("maybe"); } }, "עוד לא יודע"),
              h("button", { class: "rsvp-btn" + (cant ? " on no" : ""), type: "button", "aria-pressed": cant ? "true" : "false", onclick: function () { answer("notGoing"); } }, "לצערי לא אוכל")) : null),
          // the source sheet kept with the meeting (update-69): quiet and folded, for whoever sees the meeting
          e.sheet && e.sheet.text ? h("details", { class: "event-sheet" },
            h("summary", { text: "דף המקורות" + (e.sheet.title ? ": " + e.sheet.title : "") }),
            h("div", { class: "event-sheet-txt", text: e.sheet.text }),
            sourcesEl({ sources: e.sheet.srcs || [] }),
            aiNote(),
            e.by === state.me || isAdmin() ? h("div", { class: "row end" }, armBtn("evsheet-" + e.id, "הסרת הדף", "ללחוץ שוב להסרה", function () {
              eventSheet(e, null).then(function () { toast("הדף הוסר מה" + S("סיום")); }, function () { toast("הדף לא הוסר. נסה שוב."); });
            }, "act")) : null) : null,
          !isPast && aiUse("sheet", null) && (e.by === state.me || isAdmin()) ? h("div", { class: "row" }, h("button", { class: "act ai-ask", type: "button", onclick: function () { openModal({ kind: "sheet", topic: e.title, about: e.desc, invited: e.invited, eventId: e.id }); } }, e.sheet ? "✦ הכנת דף מקורות חדש" : S("✦ הכנת דף מקורות לסיום"))) : null,
          isAdmin() || e.by === state.me ? h("div", { class: "row end" }, armBtn("event-" + e.id, S("מחיקת הסיום"), "ללחוץ שוב למחיקה", function () {
              state.events = state.events.filter(function (x) { return x.id !== e.id; }); save(); render(); toast(S("הסיום נמחק"));
            }, "act event-del")) : null));
    }
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
        h("h2", { text: S("סיומים") }),
        h("span", { class: "spacer" }),
        aiUse("sheet", null) ? h("button", { class: "btn ai sm", type: "button", title: "העוזר מאתר מקורות ומנסח שאלות לדיון, לפי בקשתך", onclick: function () { openModal({ kind: "sheet" }); } }, "✦ הכנת דף מקורות") : null,
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openModal({ kind: "event" }); } }, S("＋ סיום חדש"))),
      up.length ? h("div", { class: "events" }, up.map(card)) : h("div", { class: "panel empty", text: S("אין סיומים קרובים. אפשר לפתוח אחד.") }),
      past.length ? h("h3", { class: "disc-head", text: S("סיומים שעברו") }) : null,
      past.length ? h("div", { class: "events past" }, past.slice(0, 6).map(card)) : null);
  }
  // sets or removes a meeting's source sheet: in the database when there is one (only the opener or the management may), then here
  function eventSheet(ev, sheet) {
    var DB = window.LADAAT_DB;
    var p = LIVE && DB && DB.setEventSheet ?DB.setEventSheet(ev.id, sheet) : Promise.resolve();
    return p.then(function () { if (sheet) ev.sheet = sheet; else delete ev.sheet; save(); render(); });
  }
  function gemDay(ts) {
    try {
      var p = new Intl.DateTimeFormat("he-u-ca-hebrew", { day: "numeric" }).formatToParts(new Date(ts)).find(function (x) { return x.type === "day"; });
      return gem(parseInt(p.value, 10));
    } catch (e) { return String(new Date(ts).getDate()); }
  }
  function heMonth(ts) {
    try {
      var p = new Intl.DateTimeFormat("he-u-ca-hebrew", { month: "long" }).formatToParts(new Date(ts)).find(function (x) { return x.type === "month"; });
      return p.value;
    } catch (e) { return new Intl.DateTimeFormat("he", { month: "long" }).format(new Date(ts)); }
  }
  // ---------- who a meeting or a source sheet is for: all the members, or chosen members only ----------
  // a meeting for chosen members is seen only by them and by whoever opened it; to everyone else it does not exist
  function visibleEvents() {
    return (state.events || []).filter(function (e) { return !e.invited || e.by === state.me || e.invited.indexOf(state.me) !== -1; }).slice();
  }
  function audienceField(m, idp) {
    m.aud = m.aud || (m.invited && m.invited.length ? "some" : "all");
    m.picked = m.picked || (m.invited ? m.invited.slice() : []);
    var others = state.users.filter(function (u) { return u.id !== state.me && !hiddenFromMe(u); });
    return h("div", { class: "field" }, "למי מיועד",
      h("div", { class: "ct-types", role: "radiogroup", "aria-label": "למי מיועד" },
        [["all", "כלל החברים"], ["some", "חברים נבחרים"]].map(function (x) {
          return h("button", { type: "button", role: "radio", "aria-checked": m.aud === x[0] ? "true" : "false", class: "ct-type" + (m.aud === x[0] ? " on" : ""),
            onclick: function () { m.aud = x[0]; renderModal(); } }, x[1]);
        })),
      m.aud === "some" ? [
        h("div", { class: "pick aud-pick" }, others.map(function (u) {
          var on = m.picked.indexOf(u.id) !== -1;
          return h("label", null,
            h("input", { type: "checkbox", id: idp + u.id, checked: on, onchange: function (e) {
              var i = m.picked.indexOf(u.id); if (e.target.checked && i === -1) m.picked.push(u.id); if (!e.target.checked && i !== -1) m.picked.splice(i, 1);
            } }), avatar(u.id, "sm"), h("span", { text: u.name }));
        })),
        h("span", { class: "legend", text: "רק החברים שתבחר יקבלו הזמנה ויראו את זה. לכל השאר זה לא יופיע כלל." })] : null);
  }

  // ---------- the assistant prepares a source sheet for a lesson or an evening of study, only when asked ----------
  function sheetModal(m) {
    var topic = h("input", { id: "sh-topic", type: "text", placeholder: "לדוגמה: הלכות שבת, או: הקדמת מורה נבוכים" });
    var about = h("textarea", { id: "sh-about", rows: 2, placeholder: "על מה רוצים להתמקד, מה כבר ידוע (לא חובה)" });
    // the meeting's title and description fill the fields once, and stay there when the window is drawn again
    if (!m.started) { if (m.topic) topic.value = m.topic; about.value = m.about || ""; m.topicDraft = topic.value; m.aboutDraft = about.value; m.started = true; }
    else { topic.value = m.topicDraft != null ? m.topicDraft : (m.topicV || ""); about.value = m.aboutDraft != null ? m.aboutDraft : (m.aboutV || ""); }   // what was typed last stays
    topic.oninput = function () { m.topicDraft = topic.value; }; about.oninput = function () { m.aboutDraft = about.value; };
    var out = h("div", { id: "sheet-out", class: "sum-out" + (m.text ? (m.ai ? " ai-made" : "") : " idle"), "aria-live": "polite", text: m.text || "דף המקורות יופיע כאן: מקורות לפי הסדר (עם מראה מקום), שורה קצרה על כל מקור, ושאלות לדיון." });
    var err = h("div", { class: "err", "aria-live": "polite" });
    function make(e) {
      e.preventDefault();
      if (!topic.value.trim()) { err.textContent = "כתוב את נושא השיעור."; topic.focus(); return; }
      if (m.busy || !needSample() || !charge("sheet")) return;
      m.topicV = topic.value.trim(); m.aboutV = about.value.trim();
      var prompt = "אתה עוזר ה-AI של בית המדרש ״לדעת״. ביקשו ממך להכין דף מקורות לשיעור או לערב עיון.\n" +
        guideText("all") +
        "הנושא: " + m.topicV + "\n" + (m.aboutV ? "דגשים: " + m.aboutV + "\n" : "") + "\n" +
        "מבנה הדף:\nכותרת\nמקורות: 6 עד 10 מקורות לפי סדר הלימוד. לכל מקור: מראה מקום מדויק בשורה נפרדת, ומתחתיה שורה אחת על מה ללמוד ממנו. אל תצטט את לשון המקור ואל תמציא מקורות; אם אינך בטוח במראה מקום, כתוב ״לבדוק:״ לפניו.\nשאלות לדיון: 4 עד 6 שאלות פתוחות.\n" +
        "כתוב בעברית, כל כותרת בשורה נפרדת ותבליטים שמתחילים ב-•. בלי Markdown.";
      m.busy = true; m.ai = false; m.failed = false; m.text = "מכין את הדף…"; renderModal();
      sample(prompt, { cache: false, onText: function (u) { m.text = u.text; m.ai = true; var el = document.getElementById("sheet-out"); if (el) { el.textContent = u.text; el.className = "sum-out ai-made"; } } })
        .then(function (r) { m.text = r.text; m.ai = true; })
        .catch(function (e2) { refund("sheet"); m.ai = false; m.failed = true; m.text = aiError(e2); })
        .then(function () { m.busy = false; if (ui.modal === m) renderModal(); });
    }
    function toDraft() {
      ui.drafts["nt-title-general"] = "דף מקורות: " + (m.topicV || topic.value.trim());
      ui.drafts["nt-body-general"] = m.text;
      if ((m.srcs || []).length) ui.src["new-general"] = (ui.src["new-general"] || []).concat(m.srcs);
      save(); ui.modal = null; openPublish("general", "article"); toast("הדף הועבר לטיוטת מאמר. אפשר לערוך ולפרסם");
    }
    // opened from a meeting: the sheet stays with that meeting, and its audience is the meeting's
    function toEvent() {
      var ev = (state.events || []).find(function (x) { return x.id === m.eventId; });
      if (!ev) { err.textContent = "ה" + S("סיום") + " כבר לא קיים."; return; }
      var sheet = { title: m.topicV || topic.value.trim(), text: m.text, srcs: (m.srcs || []).slice(), by: state.me, ts: Date.now() };
      m.busy = true; renderModal();
      eventSheet(ev, sheet).then(function () { ui.modal = null; render(); toast("הדף צורף ל" + S("סיום")); },
        function () { m.busy = false; if (ui.modal === m) { renderModal(); var el = document.querySelector(".modal .err"); if (el) el.textContent = "הצירוף לא נשמר. אפשר לנסות שוב."; } });
    }
    // for chosen members: a private chat with them, the sheet as its first message
    function toChosen() {
      if (!m.picked.length) { err.textContent = "בחר לפחות חבר אחד."; return; }
      var ns = { id: uid("c"), kind: "chat", public: false, name: "דף מקורות: " + (m.topicV || topic.value.trim()), owner: state.me, members: [state.me].concat(m.picked), created: Date.now(), messages: [] };
      ns.messages.push({ id: uid("p"), author: state.me, text: m.text, ts: Date.now(), reactions: {}, sources: (m.srcs || []).slice() });
      state.spaces.push(ns); sendInvites(ns, m.picked);
      save(); ui.modal = null; go(ns.id); toast("הדף נשלח ל-" + m.picked.length + " חברים. רק הם רואים אותו");
    }
    return h("form", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "הכנת דף מקורות", onsubmit: make },
      h("h3", { text: "✦ הכנת דף מקורות" }),
      h("p", { text: "העוזר מאתר מקורות לפי סדר לימוד ומנסח שאלות לדיון. כדאי לבדוק כל מראה מקום לפני השיעור. עולה כ-" + price("sheet") + " קרדיטים." }),
      h("label", { class: "field", for: "sh-topic" }, "נושא השיעור", topic),
      m.eventId ? null : audienceField(m, "sh-p-"),
      h("label", { class: "field", for: "sh-about" }, "דגשים", about),
      err, out, aiCopy("sheet-out"),
      // the exact text of a source, from the library, added at the end of the sheet
      m.busy ? null : libPicker(m.lib = m.lib || {}, renderModal, function (src) {
        if (m.failed) { m.text = ""; m.failed = false; }   // a source added after a failed try starts the sheet clean
        m.text = (m.text ? m.text + "\n\n" : "") + src.ref + "\n" + src.text + "\n(" + LIB_CREDIT + ")";
        // the sheet's text carries the passage; the post also gets a link that opens it in full inside the site
        (m.srcs = m.srcs || []).push(Object.assign({}, src, { text: "" }));
        renderModal(); toast("המקור נוסף לדף: " + src.ref);
      }),
      h("div", { class: "row end" },
        m.text && !m.busy ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          try { navigator.clipboard.writeText(m.text).then(function () { toast("הדף הועתק"); }); } catch (e) { toast("לא הצלחתי להעתיק"); }
        } }, "העתקה") : null,
        m.text && !m.failed && !m.busy ? (m.eventId   // an error message is never attached, sent or moved to a draft
          ? h("button", { class: "btn quiet sm", type: "button", onclick: toEvent }, "צירוף ל" + S("סיום"))
          : m.aud === "some"
          ? h("button", { class: "btn btn-main sm", type: "button", onclick: toChosen }, "שליחה לחברים הנבחרים")
          : h("button", { class: "btn quiet sm", type: "button", onclick: toDraft }, "העברה לטיוטת מאמר")) : null,
        h("button", { class: "btn ai", type: "submit", disabled: !!m.busy }, m.busy ? "מכין…" : m.text ? "הכנה מחדש" : "הכנת הדף")));
  }

  function eventModal(m) {
    m = m || ui.modal || {};
    var err = h("div", { class: "err", "aria-live": "polite" });
    var title = h("input", { id: "ev-title", type: "text", placeholder: "לדוגמה: סיום מסכת ברכות" });
    var when = hebPicker({ id: "ev-when", time: true, label: "מתי" });
    var place = h("input", { id: "ev-place", type: "text", placeholder: "לדוגמה: היכל בית המדרש" });
    var desc = h("textarea", { id: "ev-desc", rows: 3, placeholder: "פרטים נוספים (לא חובה)" });
    // what was typed stays when the window redraws (choosing the audience)
    var d = m.draft = m.draft || {};
    title.value = d.title || ""; when.value = d.when || ""; place.value = d.place || ""; desc.value = d.desc || "";
    title.oninput = function () { d.title = title.value; }; when.oninput = function () { d.when = when.value; };
    place.oninput = function () { d.place = place.value; }; desc.oninput = function () { d.desc = desc.value; };
    function submit(e) {
      e.preventDefault();
      var ts = when.value ? new Date(when.value).getTime() : NaN;
      if (!title.value.trim()) { err.textContent = S("תן לסיום שם."); return; }
      if (isNaN(ts)) { err.textContent = "בחר תאריך ושעה."; return; }
      // a date that already passed is not blocked (a siyum may be recorded afterwards), only asked about once (Moshe 18.11.2026)
      if (ts < Date.now() && m.pastOk !== ts) { m.pastOk = ts; err.textContent = "התאריך כבר עבר. לשמור בכל זאת? לחיצה נוספת תשמור."; return; }
      if (!place.value.trim()) { err.textContent = S("כתוב איפה הסיום מתקיים."); return; }
      if (m.aud === "some" && !m.picked.length) { err.textContent = "בחר לפחות חבר אחד להזמנה."; return; }
      var ev = { id: uid("e"), title: title.value.trim(), ts: ts, place: place.value.trim(), desc: desc.value.trim(), by: state.me, going: [state.me] };
      if (m.aud === "some") ev.invited = m.picked.slice();
      (state.events = state.events || []).push(ev);
      var to = ev.invited || state.users.map(function (u) { return u.id; });
      to.forEach(function (id) { if (id !== state.me) notify(state, id, "event", me().name + S(" הזמין אותך לסיום \"") + ev.title + "\"", { ev: ev.id }); });
      save(); ui.modal = null; go("__events"); toast(ev.invited ? S("הסיום נפתח, וההזמנה נשלחה ל-") + ev.invited.length + " חברים" : S("הסיום נפתח"));
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": S("סיום חדש"), onsubmit: submit },
      h("h3", { text: S("סיום חדש") }),
      h("label", { class: "field", for: "ev-title" }, S("שם הסיום"), title),
      h("div", { class: "row", style: "align-items:flex-start" },
        h("label", { class: "field", for: "ev-when", style: "flex:1;min-width:200px" }, "מתי", when),
        h("label", { class: "field", for: "ev-place", style: "flex:1;min-width:200px" }, "איפה", place)),
      h("label", { class: "field", for: "ev-desc" }, "פרטים", desc),
      audienceField(m, "ev-p-"),
      err,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn btn-main", type: "submit" }, S("פתיחת הסיום"))));
  }
