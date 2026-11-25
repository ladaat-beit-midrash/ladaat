  // ---------- the smart advisor ("יועץ חכם"): once a week it reviews the open spaces and suggests to the management ----------
  // Simple suggestions (a tag, pinning a thread, a reminder, an AI setting) are carried out in one click after approval.
  // Design and code suggestions are only recorded; an approved one waits for the manager (update-18.sql). It never changes the site itself.
  var ADVICE_KINDS = { tag: "תגית", pin: "נעיצה", remind: "תזכורת", setting: "הגדרה", design: "עיצוב", code: "קוד", note: "הערה" };
  // the only settings the advisor may propose to change; privacy settings are never among them
  var ADVICE_SETTINGS = { allowPublic: "מותר לבקש מעוזר AI לכתוב בשרשור", "auto:flag": "בדיקת הודעות חדשות מעצמה", "auto:tags": "הצעת תגיות מעצמה",
    "auto:chazara": "שאלות חזרה מעצמן" };
  function adviceNew() { return (state.advice || []).filter(function (a) { return a.status === "new"; }); }
  function adviceStats() {
    var now = Date.now(), week = now - 7 * DAY, open = state.spaces.filter(function (s) { return s.public; });
    var forums = open.map(function (s) {
      var items = itemsOfSpace(s);
      return { name: spaceTitleNeutral(s), week: items.filter(function (p) { return p.ts >= week; }).length,
        threads: s.kind === "chat" ? 0 : threadsOf(s.id).filter(function (t) { return t.ts >= week; }).length };
    });
    var openThreads = state.threads.filter(function (t) { return (space(t.spaceId) || {}).public; });
    var unanswered = openThreads.filter(function (t) {
      var live = t.posts.filter(function (p) { return !p.deleted; });
      return live.length === 1 && t.ts < now - 2 * DAY && t.ts > now - 60 * DAY;
    }).map(function (t) { return { id: t.id, title: t.title, days: Math.round((now - t.ts) / DAY), tags: t.tags || [] }; });
    var last = {};
    state.spaces.forEach(function (s) { itemsOfSpace(s).forEach(function (p) { last[p.author] = Math.max(last[p.author] || 0, p.ts); }); });
    var inactive = state.users.filter(function (u) { return u.id !== AI && u.id !== TEST_ACCOUNT && (last[u.id] || 0) < now - 21 * DAY; }).map(function (u) { return u.id; });
    var popular = openThreads.map(function (t) { return { id: t.id, title: t.title, pinned: !!t.pinned, tags: t.tags || [], n: t.posts.filter(function (p) { return p.ts >= now - 14 * DAY; }).length }; })
      .filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 8);
    var untagged = openThreads.filter(function (t) { return !(t.tags || []).length; }).slice(0, 15).map(function (t) { return { id: t.id, title: t.title }; });
    var errs = {};
    (state.clientErrors || []).filter(function (e) { return e.ts >= week; }).forEach(function (e) { var k = snippet(e.message, 150); errs[k] = (errs[k] || 0) + 1; });
    return { forums: forums, unanswered: unanswered, inactive: inactive, popular: popular, untagged: untagged,
      errors: Object.keys(errs).map(function (k) { return { message: k, n: errs[k] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 10) };
  }
  function runAdvisor(quiet) {
    if (ui.advising || !needSample() || !aiFeat("advise") || !isAdmin()) return;
    if (quiet ? !freeAI("advise") && balance() < price("advise") : !charge("advise")) return;
    meterKind = "advise";
    var st = adviceStats(), open = state.spaces.filter(function (s) { return s.public; });
    aiBegin();
    var inactiveLabels = st.inactive.map(aiName);
    var prompt = "אתה ״היועץ החכם״ של הנהלת בית המדרש ״לדעת״. פעם בשבוע אתה סוקר את הפעילות ומציע להנהלה הצעות מעשיות וקצרות.\n" +
      "המטרה היא עומק ואמת, לא כמות: אל תציע להגדיל פעילות בכוח (תזכורות רבות, תחרות, דירוגים, התראות). הצעה אחת קטנה ומדויקת עדיפה על רשימה.\n" +
      "הנתונים כוללים רק את הפורומים הפתוחים, ושמות החברים מוחלפים בכינויים.\n\n" +
      "הצע עד 5 הצעות, החשובות ביותר בלבד. סוגי ההצעות האפשריים:\n" +
      "• tag: להוסיף לשרשור תגית מהרשימה בלבד. שדות: thread (המזהה), tag.\n" +
      "• pin: לנעוץ שרשור חשוב שלא קיבל מספיק תשומת לב. שדה: thread.\n" +
      "• remind: הודעה קצרה וחמה לחברים שלא השתתפו לאחרונה, בלי נזיפה. שדות: members (הכינויים), message (עד 300 תווים, בלי שמות).\n" +
      "• setting: לשנות אחת מההגדרות האלה בלבד: " + Object.keys(ADVICE_SETTINGS).map(function (k) { return k + " (" + ADVICE_SETTINGS[k] + ")"; }).join(", ") + ". שדות: setting, value (true או false).\n" +
      "• design / code: רעיון לשיפור העיצוב או האתר עצמו, כולל שגיאות שחוזרות. ההנהלה תעביר אותו הלאה; אתה לא משנה דבר בעצמך.\n" +
      "• note: תובנה כללית להנהלה.\n" +
      "לכל הצעה: title (משפט קצר מה לעשות), why (נימוק קצר מתוך הנתונים). כתוב בעברית טבעית ומכובדת.\n" +
      "החזר JSON בלבד: {\"suggestions\":[{\"kind\":\"...\",\"title\":\"...\",\"why\":\"...\"}]}\n\n" +
      "התגיות הקיימות: " + state.categories.join(" | ") + "\n\n" +
      "פעילות השבוע בכל מרחב פתוח: " + st.forums.map(function (f) { return f.name + ": " + f.week + " הודעות, " + f.threads + " שרשורים חדשים"; }).join("; ") + "\n\n" +
      "שרשורים בלי תגובה (יותר מיומיים): " + (st.unanswered.map(function (t) { return "[" + t.id + "] " + t.title + " (" + t.days + " ימים)"; }).join("; ") || "אין") + "\n\n" +
      "השרשורים הפעילים בשבועיים האחרונים: " + (st.popular.map(function (t) { return "[" + t.id + "] " + t.title + " (" + t.n + " הודעות" + (t.pinned ? ", נעוץ" : "") + (t.tags.length ? ", תגיות: " + t.tags.join("/") : "") + ")"; }).join("; ") || "אין") + "\n\n" +
      "שרשורים בלי תגית: " + (st.untagged.map(function (t) { return "[" + t.id + "] " + t.title; }).join("; ") || "אין") + "\n\n" +
      "חברים שלא כתבו 3 שבועות: " + (inactiveLabels.join(", ") || "אין") + " (מתוך " + state.users.length + " חברים)\n\n" +
      "הגדרות נוכחיות: allowPublic=" + !!aiCfg().allowPublic + ", auto:flag=" + aiAuto("flag") + ", auto:tags=" + aiAuto("tags") + ", auto:chazara=" + aiAuto("chazara") + "\n\n" +
      "שגיאות שהאתר נתקל בהן השבוע אצל חברים: " + (st.errors.map(function (e) { return e.message + " (" + e.n + " פעמים)"; }).join("; ") || "אין");
    var mask = Object.assign({}, aiMask || {}), byLabel = {};
    Object.keys(mask).forEach(function (id) { byLabel[mask[id]] = id; });
    // names not masked (maskNames off): the model answers with the names themselves
    if (!aiMask) st.inactive.forEach(function (id) { var n = user(id).name; if (n) byLabel[n] = id; });
    var names = {}; Object.keys(mask).forEach(function (id) { names[mask[id]] = user(id).name; });
    var plain = function (s) { return Object.keys(names).length ? unmaskText(s, names) : String(s || ""); };
    ui.advising = true; if (!quiet) renderMain();
    aiSend(open, false);
    sample.json(prompt, { cache: false })
      .then(function (res) {
        var added = 0, ts = Date.now();
        (res && Array.isArray(res.suggestions) ? res.suggestions : []).slice(0, 8).forEach(function (x) {
          var kind = String(x && x.kind || ""), title = plain(String(x && x.title || "").trim()).slice(0, 200), why = plain(String(x && x.why || "").trim()).slice(0, 400), action = null;
          if (!ADVICE_KINDS[kind] || !title) return;
          var t = x.thread ? thread(String(x.thread)) : null, okT = t && (space(t.spaceId) || {}).public;
          if (kind === "tag") { if (!okT || state.categories.indexOf(String(x.tag)) === -1 || (t.tags || []).indexOf(String(x.tag)) !== -1) return; action = { thread: t.id, tag: String(x.tag) }; }
          if (kind === "pin") { if (!okT || t.pinned) return; action = { thread: t.id }; }
          if (kind === "remind") {
            var ids = (Array.isArray(x.members) ? x.members : []).map(function (l) { return byLabel[String(l)]; }).filter(function (id) { return id && st.inactive.indexOf(id) !== -1; });
            var msg = plain(String(x.message || "").trim()).slice(0, 300);
            if (!ids.length || !msg) return; action = { members: ids, message: msg };
          }
          if (kind === "setting") { if (!ADVICE_SETTINGS[x.setting] || typeof x.value !== "boolean") return; action = { setting: x.setting, value: x.value }; }
          (state.advice = state.advice || []).push({ id: uid("ad"), kind: kind, title: title, why: why, action: action, status: "new", ts: ts });
          added++;
        });
        save();
        if (!quiet || added) toast(added ? "היועץ החכם הגיש " + added + " הצעות לאישורך" : "היועץ לא מצא הצעות חדשות השבוע");
      })
      .catch(function (e) { refund("advise"); if (!quiet) toast(aiError(e)); })
      .then(function () { ui.advising = false; render(); });
  }
  function adviceAction(a) {
    var x = a.action || {}, t = x.thread ? thread(x.thread) : null;
    if (a.kind === "tag") return "תגית ״" + x.tag + "״ לשרשור ״" + (t ? t.title : "שנמחק") + "״";
    if (a.kind === "pin") return "נעיצת השרשור ״" + (t ? t.title : "שנמחק") + "״";
    if (a.kind === "remind") return "הודעה ל" + x.members.map(first).join(", ") + ": ״" + x.message + "״";
    if (a.kind === "setting") return ADVICE_SETTINGS[x.setting] + ": " + (x.value ? "להפעיל" : "לכבות");
    return null;
  }
  function adviceDo(a) {
    var x = a.action || {}, t = x.thread ? thread(x.thread) : null;
    if ((a.kind === "tag" || a.kind === "pin") && !t) { toast("השרשור כבר לא קיים"); return; }
    if (a.kind === "tag" && (t.tags || []).indexOf(x.tag) === -1) t.tags = (t.tags || []).concat(x.tag);
    if (a.kind === "pin") t.pinned = true;
    if (a.kind === "remind") x.members.forEach(function (id) { notify(state, id, "admin", x.message, { s: "general" }); });
    if (a.kind === "setting") {
      var c = aiCfg();
      if (x.setting === "allowPublic") c.allowPublic = x.value;
      else { var k = x.setting.split(":")[1], f = c.features[k] = c.features[k] || {}; f.auto = x.value; }
    }
    a.status = a.kind === "design" || a.kind === "code" ? "approved" : "done"; a.by = state.me; a.decided = Date.now();
    adminLog((a.status === "approved" ? "אישר להעביר למנהל את הצעת היועץ: " : "ביצע את הצעת היועץ: ") + a.title);
    save(); render();
    toast(a.status === "approved" ? "נרשם. המנהל יקבל את ההצעה ויעביר למחלקה המתאימה" : a.kind === "note" ? "סומן כטופל" : "בוצע");
  }
  function renderAdvice() {
    var list = (state.advice || []).slice().sort(function (a, b) { return b.ts - a.ts; });
    var waiting = list.filter(function (a) { return a.status === "new"; }), decided = list.filter(function (a) { return a.status !== "new"; }).slice(0, 30);
    var errs = {}, week = Date.now() - 7 * DAY;
    (state.clientErrors || []).filter(function (e) { return e.ts >= week; }).forEach(function (e) { var k = snippet(e.message, 140); errs[k] = (errs[k] || 0) + 1; });
    var STATUS = { done: "בוצע", dismissed: "נדחה", approved: "הועבר למנהל" };
    function item(a, open) {
      var act = adviceAction(a), fwd = a.kind === "design" || a.kind === "code";
      return h("li", null,
        h("span", { class: "scope", text: ADVICE_KINDS[a.kind] + " · " + dfmt.format(a.ts) + (open ? "" : " · " + STATUS[a.status] + (a.by ? " ע״י " + user(a.by).name : "")) }),
        h("b", { text: a.title }),
        a.why ? h("small", { text: "למה: " + a.why }) : null,
        act ? h("small", { text: "מה ייעשה: " + act }) : fwd && open ? h("small", { text: "מה ייעשה: ההצעה תועבר למנהל, שיעביר אותה למחלקה המתאימה. שום דבר באתר לא משתנה עכשיו." }) : null,
        open ? h("div", { class: "row end" },
          h("button", { class: "act", type: "button", onclick: function () { a.status = "dismissed"; a.by = state.me; a.decided = Date.now(); adminLog("דחה את הצעת היועץ: " + a.title); save(); render(); } }, icon("close"), "לדחות"),
          h("button", { class: "act", type: "button", onclick: function () { adviceDo(a); } }, icon("tick"), "לבצע")) : null);
    }
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "יועץ ה-AI" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" }), h("span", { class: "spacer" }),
        aiUse("advise", null) ? h("button", { class: "btn quiet sm ai-ask", type: "button", disabled: !!ui.advising, onclick: function () { runAdvisor(false); } }, ui.advising ? "סוקר…" : "✦ סקירה עכשיו") : null),
      h("h3", { class: "disc-head", text: "היועץ החכם · הצעות לשיפור בית המדרש" }),
      h("p", { class: "legend", text: "פעם בשבוע (לא בשבת ובחג) היועץ סוקר את הפורומים הפתוחים: פעילות, שרשורים שלא נענו, חברים שלא השתתפו לאחרונה, נושאים חמים ושגיאות באתר. השמות נשלחים בכינויים. הצעה פשוטה מתבצעת בלחיצה אחת; הצעה לעיצוב או לקוד נרשמת ומועברת למנהל. היועץ לא משנה דבר באתר בעצמו." }),
      h("div", { class: "panel" }, h("h4", null, "ממתינות להחלטה (" + waiting.length + ")"),
        waiting.length ? h("ul", { class: "guides props", style: "padding:0 16px 16px" }, waiting.map(function (a) { return item(a, true); }))
          : h("div", { class: "empty", text: "אין הצעות ממתינות." })),
      Object.keys(errs).length ? h("div", { class: "panel" }, h("h4", null, "שגיאות באתר בשבוע האחרון"),
        h("div", { class: "tablewrap" }, h("table", null, h("tbody", null, Object.keys(errs).map(function (k) {
          return h("tr", null, h("td", { dir: "ltr", text: k }), h("td", { class: "num", text: errs[k] + " פעמים" }));
        }))))) : null,
      decided.length ? h("div", { class: "panel" }, h("h4", null, "הוחלט"),
        h("ul", { class: "guides props", style: "padding:0 16px 16px" }, decided.map(function (a) { return item(a, false); }))) : null,
      // the representative's own suggestions (guidelines and ideas) wait here too, so every AI suggestion is decided in one page
      h("h3", { class: "disc-head", text: "עוזר AI · הנחיות ורעיונות שהציע" }),
      h("p", { class: "legend", text: "עוזר AI לומד את השפה והסגנון של בית המדרש ומציע לעצמו הנחיות ורעיונות. שום דבר לא נכנס לתוקף בלי אישור שלך." }),
      h("div", { class: "panel" }, h("h4", null, "ממתינות לאישור (" + (state.proposals || []).length + ")"), h("div", { style: "padding:0 16px 14px" }, aiPropList()),
        h("div", { class: "row", style: "padding:0 16px 14px" },
          h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "train", tab: "learn" }); } }, "הנחיות פעילות, רעיונות שאושרו ולמידה מהפורומים"))));
  }
  // ---------- TRACKS: group study tracks (update-91.sql; the switch is off). A circle or a private forum picks a masechet or a sefer and a pace.
  // One shared bar shows where the group stands (done_unit), with a fine gold mark where the pace would have it, and a turn order says who gives
  // the next shiur. Live: the table study_tracks, which only members who see the place can read or change; the demonstration keeps them in state.studyTracks
  var BAVLI_END = { "ברכות": 64, "שבת": 157, "עירובין": 105, "פסחים": 121, "שקלים": 22, "יומא": 88, "סוכה": 56, "ביצה": 40, "ראש השנה": 35, "תענית": 31, "מגילה": 32,
    "מועד קטן": 29, "חגיגה": 27, "יבמות": 122, "כתובות": 112, "נדרים": 91, "נזיר": 66, "סוטה": 49, "גיטין": 90, "קידושין": 82, "בבא קמא": 119, "בבא מציעא": 119,
    "בבא בתרא": 176, "סנהדרין": 113, "מכות": 24, "שבועות": 49, "עבודה זרה": 76, "הוריות": 14, "זבחים": 120, "מנחות": 110, "חולין": 142, "בכורות": 61, "ערכין": 34,
    "תמורה": 34, "כריתות": 28, "מעילה": 22, "תמיד": 33, "נדה": 73 };
  var TRK_UNITS = { "דף": "דפים", "פרק": "פרקים", "סימן": "סימנים", "עמוד": "עמודים" };
  var TRK = { list: null, busy: false };
  function trkAll() {
    if (!tracksOn()) return [];
    if (!LIVE) return state.studyTracks || (state.studyTracks = []);
    if (!TRK.list && !TRK.busy) {
      TRK.busy = true;
      window.LADAAT_DB.client.from("study_tracks").select("*").order("created_at").then(function (r) {
        TRK.busy = false; TRK.list = (r && !r.error && r.data) || []; render();
      }, function () { TRK.busy = false; TRK.list = []; });
    }
    return TRK.list || [];
  }
  function trkU(tr) { return tr.kind === "bavli" ? "דף" : tr.unit_word || "פרק"; }
  function trkUnit(tr, n) { return trkU(tr) + " " + hebNum(n); }
  function trkName(tr) { return (tr.kind === "bavli" ? "מסכת " : "") + tr.book; }
  function trkPaceWord(v, u) {
    var pl = TRK_UNITS[u] || u; v = Number(v);
    if (v === 3) return "שלושה " + pl + " ביום";
    if (v === 2) return "שני " + pl + " ביום";
    if (v === 1) return u + " ביום";
    if (v === 0.5) return "עמוד ביום";
    if (Math.abs(v - 2 / 7) < 1e-6) return "שני " + pl + " בשבוע";
    if (Math.abs(v - 1 / 7) < 1e-6) return u + " בשבוע";
    return v + " " + pl + " ביום";
  }
  function trkPaces(kind) { return (kind === "bavli" ? [3, 2, 1, 0.5, 2 / 7, 1 / 7] : [3, 2, 1, 2 / 7, 1 / 7]); }
  // where the pace would have the group by today: the units of every full day since the start, and today's
  function trkDue(tr) {
    var d = Math.round((new Date(new Date().toLocaleDateString("en-CA") + "T12:00:00") - new Date(tr.started_on + "T12:00:00")) / DAY);
    if (!(d >= 0)) return tr.first_unit - 1;
    return Math.min(tr.last_unit, tr.first_unit - 1 + Math.floor((d + 1) * Number(tr.pace) + 1e-9));
  }
  // a change is shown at once; on the live site it is undone, with a word, when the database refuses it
  function trkWrite(tr, fields, done) {
    var old = {}; Object.keys(fields).forEach(function (k) { old[k] = tr[k]; tr[k] = fields[k]; });
    render();
    if (!LIVE) { save(); if (done) done(); return; }
    window.LADAAT_DB.client.from("study_tracks").update(fields).eq("id", tr.id).select().single().then(function (r) {
      if (r.error || !r.data) throw r.error || new Error("no row");
      Object.keys(r.data).forEach(function (k) { tr[k] = r.data[k]; }); render(); if (done) done();
    }).catch(function () { Object.keys(old).forEach(function (k) { tr[k] = old[k]; }); render(); toast("השינוי לא נשמר. נסה שוב."); });
  }
  function trackCard(tr, s, compact) {
    var total = tr.last_unit - tr.first_unit + 1, done = tr.done_unit == null ? tr.first_unit - 1 : tr.done_unit, due = trkDue(tr);
    var count = Math.max(0, done - tr.first_unit + 1), pct = Math.min(1, count / total), duePct = Math.max(0, Math.min(1, (due - tr.first_unit + 1) / total));
    var finished = done >= tr.last_unit, next = Math.max(done + 1, tr.first_unit), left = tr.last_unit - Math.max(done, tr.first_unit - 1);
    var u = trkU(tr), pl = TRK_UNITS[u] || u, turns = tr.turns || [], at = (tr.turn_at || 0) % Math.max(turns.length, 1), who = turns.length ? turns[at] : null;
    var lag = due - done;
    return h("div", { class: "trk" },
      h("div", { class: "trk-top" },
        h("span", { class: "trk-kicker", text: compact ? spaceTitle(s) : "מסלול הלימוד של החבורה" }),
        h("span", { class: "spacer" }),
        h("span", { class: "trk-meta", text: trkPaceWord(tr.pace, u) + " · מ" + trkUnit(tr, tr.first_unit) + " עד " + trkUnit(tr, tr.last_unit) }),
        !compact ? h("button", { class: "act", type: "button", onclick: function () { openModal({ kind: "track", s: s.id, id: tr.id }); } }, "עריכה") : null),
      h("h3", { class: "trk-title", text: trkName(tr) }),
      h("div", { class: "trk-bar", role: "progressbar", "aria-label": "ההתקדמות של החבורה", "aria-valuemin": "0", "aria-valuemax": String(total), "aria-valuenow": String(count) },
        h("span", { class: "trk-fill", style: "width:" + (pct * 100).toFixed(2) + "%" }),
        !finished && duePct > 0 ? h("span", { class: "trk-pace", title: "לפי הקצב: " + trkUnit(tr, due), style: "inset-inline-start:" + (duePct * 100).toFixed(2) + "%" }) : null),
      h("div", { class: "trk-line" },
        finished ? h("span", { class: "trk-done", text: "החבורה סיימה את " + trkName(tr) + ". הדרן עלך!" })
          : h("span", null,
              done < tr.first_unit ? "עוד לא התחלנו" : h("span", null, "הגענו עד ", h("b", { text: trkUnit(tr, done) })),
              " · " + (lag > 0 ? "לפי הקצב: " + trkUnit(tr, due) : lag < 0 ? "מקדימים את הקצב" : "בדיוק לפי הקצב") +
              " · " + (left === 1 ? "נשאר " + u + " אחד" : "נשארו " + left + " " + pl)),
        h("span", { class: "spacer" }),
        !finished && !compact ? h("button", { class: "btn sm", type: "button", onclick: function () {
          trkWrite(tr, { done_unit: Math.min(tr.last_unit, next) }, function () { toast(next >= tr.last_unit ? "סיום! הדרן עלך " + trkName(tr) : "נרשם: החבורה סיימה את " + trkUnit(tr, next)); });
        } }, "סיימנו את " + trkUnit(tr, next)) : null),
      who && !finished ? h("div", { class: "trk-line" },
        h("span", { class: "trk-turn" }, h("span", { text: "את השיעור הבא מוסר" }), avatar(who, "sm"), h("b", { text: user(who).name })),
        tr.last_by ? h("span", { class: "trk-meta", text: "· הקודם: " + user(tr.last_by).name + (tr.last_at ? ", " + ago(new Date(tr.last_at).getTime()) : "") }) : null,
        h("span", { class: "spacer" }),
        !compact ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          var nx = turns[(at + 1) % turns.length];
          trkWrite(tr, { last_by: who, last_at: new Date().toISOString(), turn_at: (at + 1) % turns.length }, function () { toast("יישר כח! הבא בתור: " + user(nx).name); });
        } }, "השיעור נמסר") : null,
        !compact && turns.length > 1 ? h("button", { class: "act", type: "button", title: "מעבר לבא בתור, בלי לרשום שיעור", onclick: function () { trkWrite(tr, { turn_at: (at + 1) % turns.length }); } }, "דילוג") : null) : null);
  }
  // at the top of a circle or a private forum
  function trackPanel(s) {
    if (!tracksOn() || !s || s.kind !== "forum" || s.public || s.fixed) return null;
    var list = trkAll().filter(function (tr) { return tr.space_id === s.id; });
    return h("div", { class: "trk-wrap" },
      list.map(function (tr) { return trackCard(tr, s, false); }),
      h("div", { class: "trk-empty" },
        list.length ? null : h("span", { text: "מסלול לימוד משותף: בוחרים מסכת או ספר וקצב, ורואים יחד כמה נלמד ומי מוסר את השיעור הבא." }),
        h("span", { class: "spacer" }),
        list.length < 10 ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "track", s: s.id }); } }, "＋ מסלול לימוד") : null));
  }
  // in the right sidebar, for every member while the switch is on: each track of the member's groups as one quiet row,
  // its name, how far the group came, a thin bar and who gives the next shiur; a click opens the group's forum, where the track is kept
  function trackSide() {
    if (!tracksOn()) return null;
    var list = trkAll().filter(function (tr) { var s = space(tr.space_id); return s && canSee(s); });
    var circ = myCircles();
    return h("div", { class: "side-cat cat-tracks" }, h("section", null, h("h3", null, "מסלולי לימוד"),
      list.length ? h("ul", { class: "navlist trk-side-list" }, list.map(function (tr) {
        var s = space(tr.space_id), total = tr.last_unit - tr.first_unit + 1, done = tr.done_unit == null ? tr.first_unit - 1 : tr.done_unit;
        var count = Math.max(0, done - tr.first_unit + 1), turns = tr.turns || [], who = turns.length ? turns[(tr.turn_at || 0) % turns.length] : null;
        var finished = done >= tr.last_unit;
        return h("li", null, h("button", { class: "trk-side", type: "button", "aria-current": ui.space === s.id ? "true" : "false", title: spaceTitle(s), onclick: function () { go(s.id); } },
          h("span", { class: "trk-side-top" }, h("span", { class: "trk-side-nm", text: trkName(tr) }), h("span", { class: "trk-side-ct", text: count + "/" + total })),
          h("span", { class: "trk-side-bar", "aria-hidden": "true" }, h("span", { style: "width:" + (Math.min(1, count / total) * 100).toFixed(1) + "%" })),
          h("span", { class: "trk-side-sub", text: finished ? "סיימו. הדרן עלך" : spaceTitle(s) + (who ? " · השיעור הבא: " + first(who) : "") })));
      })) : sideLine("בוחרים מסכת או ספר וקצב בתוך קבוצה, ולומדים יחד.", circ.length ? "לקבוצה שלי" : "קבוצה חדשה",
        function () { if (circ.length) go(circ[0].id); else openModal({ kind: "circle" }); })));
  }
  function trackModal(m) {
    var s = space(m.s), tr = m.id ? trkAll().find(function (x) { return x.id === m.id; }) : null;
    if (!s || (m.id && !tr)) return h("div", { class: "modal" }, h("p", { text: "המסלול לא נמצא." }), h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
    var f = m.f || (m.f = tr ? { kind: tr.kind, book: tr.book, first: tr.first_unit, last: tr.last_unit, unit: tr.unit_word, pace: Number(tr.pace), from: tr.started_on, turns: (tr.turns || []).slice() }
      : { kind: "bavli", book: "ברכות", first: 2, last: BAVLI_END["ברכות"], unit: "דף", pace: 1, from: new Date().toLocaleDateString("en-CA"), turns: s.members.slice() });
    var err = h("div", { class: "err", "aria-live": "polite" });
    function num(id, v, min) { var i = h("input", { id: id, type: "number", min: String(min), max: "5000", step: "1", style: "width:100%" }); i.value = String(v); return i; }
    var kindSeg = h("div", { class: "seg", role: "group", "aria-label": "מה לומדים" }, [["bavli", "מסכת בבלי"], ["book", "ספר אחר"]].map(function (x) {
      return h("button", { type: "button", "aria-pressed": f.kind === x[0] ? "true" : "false", onclick: function () {
        if (f.kind === x[0]) return;
        f.kind = x[0];
        if (x[0] === "bavli") { f.book = BAVLI_END[f.book] ? f.book : "ברכות"; f.first = 2; f.last = BAVLI_END[f.book]; f.unit = "דף"; }
        else { f.book = ""; f.first = 1; f.last = 10; f.unit = "פרק"; if (f.pace === 0.5) f.pace = 1; }
        renderModal();
      } }, x[1]);
    }));
    var book = f.kind === "bavli"
      ? h("select", { id: "trk-book", onchange: function () { f.book = this.value; f.first = f.book === "תמיד" ? 25 : 2; f.last = BAVLI_END[f.book]; renderModal(); } },
          BAVLI.map(function (b) { return h("option", { value: b, selected: b === f.book }, b); }))
      : h("input", { id: "trk-book", type: "text", maxlength: "80", placeholder: "למשל: מסילת ישרים", oninput: function () { f.book = this.value; } });
    if (f.kind !== "bavli") book.value = f.book;
    var unit = f.kind === "bavli" ? null : h("select", { id: "trk-unit", onchange: function () { f.unit = this.value; renderModal(); } },
      Object.keys(TRK_UNITS).map(function (k) { return h("option", { value: k, selected: k === f.unit }, k); }));
    var firstIn = num("trk-first", f.first, 0), lastIn = num("trk-last", f.last, 1);
    firstIn.oninput = function () { f.first = Number(this.value); }; lastIn.oninput = function () { f.last = Number(this.value); };
    var u = f.kind === "bavli" ? "דף" : f.unit;
    var pace = h("select", { id: "trk-pace", onchange: function () { f.pace = Number(this.value); } }, trkPaces(f.kind).map(function (v) {
      return h("option", { value: String(v), selected: Math.abs(v - f.pace) < 1e-6 }, trkPaceWord(v, u));
    }));
    var from = h("input", { id: "trk-from", type: "date", oninput: function () { f.from = this.value; } }); from.value = f.from;
    var people = s.members.filter(function (id) { return state.users.some(function (x) { return x.id === id; }); });
    var rot = h("ul", { class: "trk-rot" }, people.map(function (id) {
      var c = h("input", { type: "checkbox", checked: f.turns.indexOf(id) !== -1, onchange: function () {
        if (this.checked) { if (f.turns.indexOf(id) === -1) f.turns.push(id); } else f.turns = f.turns.filter(function (x) { return x !== id; });
      } });
      return h("li", null, h("label", null, c, avatar(id, "sm"), h("span", { text: user(id).name })));
    }));
    function submit(e) {
      e.preventDefault();
      var b = String(f.kind === "bavli" ? f.book : book.value).trim(), a = Math.round(Number(f.first)), z = Math.round(Number(f.last));
      if (!b) { err.textContent = "חסר שם הספר."; return; }
      if (!(a >= 0 && z >= a && z <= 5000)) { err.textContent = "הטווח לא תקין: ה" + u + " האחרון צריך לבוא אחרי הראשון."; return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.from || "")) { err.textContent = "חסר תאריך ההתחלה."; return; }
      // the order of the turns is the order of the place's members
      var turns = people.filter(function (id) { return f.turns.indexOf(id) !== -1; });
      var row = { book: b.slice(0, 80), kind: f.kind, first_unit: a, last_unit: z, unit_word: u, pace: f.pace, started_on: f.from, turns: turns };
      if (tr) {
        if (tr.done_unit != null && tr.done_unit > z) row.done_unit = z;
        if (JSON.stringify(turns) !== JSON.stringify(tr.turns || [])) row.turn_at = 0;
        closeModal(); trkWrite(tr, row, function () { toast("המסלול עודכן"); });
        return;
      }
      row.space_id = s.id; row.created_by = state.me;
      if (!LIVE) { row.id = "trk" + Date.now(); row.done_unit = null; row.turn_at = 0; row.created_at = new Date().toISOString(); trkAll().push(row); save(); closeModal(); render(); toast("המסלול נפתח. בהצלחה!"); return; }
      err.textContent = "שומר…";
      window.LADAAT_DB.client.from("study_tracks").insert(row).select().single().then(function (r) {
        if (r.error || !r.data) throw r.error || new Error("no row");
        (TRK.list = TRK.list || []).push(r.data); closeModal(); render(); toast("המסלול נפתח. בהצלחה!");
      }).catch(function () { err.textContent = "המסלול לא נשמר. נסה שוב."; });
    }
    function remove() {
      if (!m.armed) { m.armed = true; renderModal(); return; }
      function local() { if (LIVE) TRK.list = (TRK.list || []).filter(function (x) { return x !== tr; }); else state.studyTracks = trkAll().filter(function (x) { return x !== tr; }); save(); closeModal(); render(); toast("המסלול נמחק"); }
      if (!LIVE) { local(); return; }
      window.LADAAT_DB.client.from("study_tracks").delete().eq("id", tr.id).select().then(function (r) {
        if (r.error || !r.data || !r.data.length) throw r.error || new Error("not removed");
        local();
      }).catch(function () { err.textContent = "המחיקה לא הצליחה. רק מי שפתח את המסלול, או ההנהלה, יכולים למחוק אותו."; });
    }
    var canDel = tr && (tr.created_by === state.me || isAdmin());
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": tr ? "עריכת מסלול הלימוד" : "מסלול לימוד חדש", onsubmit: submit },
      h("h3", { text: tr ? "עריכת מסלול הלימוד" : "מסלול לימוד ל" + spaceTitle(s) }),
      h("p", { class: "legend", text: "החבורה לומדת יחד: פס אחד מראה עד היכן הגיעה, וקו זהב דק מראה היכן הייתה לפי הקצב. כל חבר בקבוצה יכול לרשום התקדמות ושיעור שנמסר." }),
      kindSeg,
      h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
        h("label", { class: "field", for: "trk-book", style: "flex:2;min-width:200px" }, f.kind === "bavli" ? "המסכת" : "הספר", book),
        unit ? h("label", { class: "field", for: "trk-unit", style: "flex:1;min-width:110px" }, "לומדים לפי", unit) : null),
      h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
        h("label", { class: "field", for: "trk-first", style: "flex:1;min-width:110px" }, "מ" + u, firstIn),
        h("label", { class: "field", for: "trk-last", style: "flex:1;min-width:110px" }, "עד " + u, lastIn),
        h("label", { class: "field", for: "trk-pace", style: "flex:2;min-width:180px" }, "הקצב", pace),
        h("label", { class: "field", for: "trk-from", style: "flex:1;min-width:150px" }, "מתחילים ב", from)),
      h("div", { class: "field" }, h("span", { text: "תור מוסרי השיעור, לפי הסדר" }), rot),
      err,
      h("div", { class: "row end" },
        canDel ? h("button", { class: "btn quiet danger" + (m.armed ? " armed" : ""), type: "button", style: "margin-inline-end:auto", onclick: remove }, m.armed ? "ללחוץ שוב למחיקה" : "מחיקת המסלול") : null,
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn btn-main", type: "submit" }, tr ? "שמירה" : "פתיחת המסלול")));
  }
  function learnPanel() {
    if (isAdmin()) setTimeout(aiAutoAdmin, 1500);
    var learn = todayDafim();
    if (!learn) return null;
    var ai = aiOn(null);
    var ch = ai && ui.chazara && ui.chazara.key === learn.key ? ui.chazara : null;
    if (ai && !ch && aiAuto("chazara")) setTimeout(function () { loadChazara(learn, true); }, 0);
    var closed = dafCloseOn() && prefsOf(state.me).dafDone === learn.key;
    function closeDaf(e) {
      var card = e.currentTarget.closest(".daf-card");
      prefsOf(state.me).dafDone = learn.key; save();
      if (!card) { renderMain(); return; }
      card.classList.remove("turning"); void card.offsetWidth; card.classList.add("turning");
      // the page is drawn anew under the blue sheet, at its fullest, so the card comes back already closed
      setTimeout(function () { var c = document.querySelector(".daf-card"); if (c) { var line = c.querySelector(".daf-close-row"); if (line) line.replaceChildren(h("span", { class: "daf-done", text: "סגרת את הדף של היום. יישר כח!" })); } }, STILL ? 300 : 520);
      setTimeout(function () { card.classList.remove("turning"); }, STILL ? 700 : 1200);
    }
    return h("div", { class: "panel daf-card" }, h("h4", null, "הלימוד היום"),
      h("div", { class: "main", style: "gap:10px;padding:0 16px 16px" },
        h("b", { text: learn.label }),
        dafCloseOn() ? h("div", { class: "row daf-close-row", style: "gap:8px" }, closed ? h("span", { class: "daf-done", text: "סגרת את הדף של היום. יישר כח!" })
          : h("button", { class: "btn quiet sm", type: "button", onclick: closeDaf }, "סיימתי את הלימוד היום")) : null,
        ch && ch.text ? h("div", { class: "sum-out ai-made", text: ch.text }) : null,
        h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" },
          h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openModal({ kind: "dafim", learn: learn }); } }, "פתיחת הדפים"),
          ai && aiFeat("chazara") && !(ch && ch.text && !ch.failed) ? h("button", { class: "btn ai sm", type: "button", disabled: !!(ch && ch.busy), onclick: function () { ui.chazara = null; loadChazara(learn, false); } },
            ch && ch.busy ? "מכין שאלות…" : "✦ שאלות חזרה") : null,
          ai && (aiFeat("daf") || aiFeat("dafdeep")) ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "daf", learn: learn }); } }, "✦ ביאור קטע מהדף") : null)));
  }
  function dafModal(m) {
    var learn = m.learn || todayDafim();
    var ta = h("textarea", { id: "daf-text", rows: 5, placeholder: "הדבק כאן את הקטע מהגמרא, או את המילים שקשה להבין" }); ta.value = m.text || "";
    var q = h("input", { id: "daf-q", type: "text", placeholder: "מה לא ברור? (לא חובה)" }); q.value = m.q || "";
    var out = h("div", { class: "sum-out" + (m.out ? (m.outAi ? " ai-made" : "") : " idle"), id: "daf-out", "aria-live": "polite", text: m.out || "הביאור יופיע כאן." });
    function run(kind) {
      m.text = ta.value.trim(); m.q = q.value.trim();
      if (!m.text) { ta.focus(); return; }
      if (m.busy || !needSample() || !charge(kind)) return;
      m.busy = kind; m.outAi = false; m.out = kind === "dafdeep" ? "מעיין…" : "מבאר…"; renderModal();
      var ask = kind === "dafdeep"
        ? "עיין בקטע הבא מהגמרא: הסבר את פשט הסוגיא שלב אחר שלב, את שיטת רש״י, ואת עיקר דברי התוספות והראשונים כשהם ידועים לך בוודאות. עד 400 מילים."
        : "באר בקצרה ובפשטות את הקטע הבא מהגמרא: תרגום המילים הארמיות הקשות, ופשט הדברים בשניים או שלושה משפטים. עד 120 מילים.";
      // the side of the daf that holds the passage, with its Rashi, from the library: the AI reads the real text
      var want = libPlain(m.text).slice(0, 40);
      (learn ? libDafim(learn) : Promise.resolve([])).then(function (d) {
        var hit = null;
        d.forEach(function (x, i) { ["a", "b"].forEach(function (s) { if (!hit && want.length > 8 && libPlain(x[s].gemara).indexOf(want) !== -1) hit = { n: learn.from + i, s: s, page: x[s] }; }); });
        return hit;
      }, function () { return null; }).then(function (hit) {
        meterKind = kind;
        aiSend([], false);
        return sample(ask + " ציין מקור רק כשאתה בטוח בו, ואמור במפורש כשאינך בטוח. בלי Markdown.\n" +
          (learn ? "הלימוד היום: " + learn.label + ".\n" : "") + (m.q ? "השאלה: " + m.q + "\n" : "") + "\nהקטע:\n" + String(m.text).slice(0, 30000) +
          (hit ? "\n\nהעמוד שבו נמצא הקטע, דף " + hebNum(hit.n) + (hit.s === "a" ? " ע״א" : " ע״ב") + " (" + LIB_CREDIT + "). השתמש בו כדי להבין את ההקשר:\nגמרא:\n" +
            hit.page.gemara.slice(0, 9000) + (hit.page.rashi ? "\n\nרש״י:\n" + hit.page.rashi.slice(0, 9000) : "") : ""), { cache: false });
      })
        .then(function (r) { m.out = r.text; m.outAi = true; })
        .catch(function (e) { refund(kind); m.out = aiError(e); })
        .then(function () { m.busy = false; if (ui.modal === m) renderModal(); });
    }
    return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "ביאור קטע מהדף" },
      h("h3", { text: "ביאור קטע מהדף" }),
      learn ? h("p", { class: "legend", text: "הלימוד היום: " + learn.label }) : null,
      h("label", { class: "field", for: "daf-text" }, "הקטע", ta),
      h("label", { class: "field", for: "daf-q" }, "השאלה", q),
      out, aiCopy("daf-out"),
      h("span", { class: "legend", text: "ביאור קצר: " + aiCostWord("daf") + ". עיון מעמיק: " + aiCostWord("dafdeep") + ". הביאור הוא עזר ללימוד, ואינו בא במקום עיון בדברי רבותינו." }),
      h("div", { class: "row end" },
        aiFeat("daf") ? h("button", { class: "btn quiet", type: "button", disabled: !!m.busy, onclick: function () { run("daf"); } }, m.busy === "daf" ? "מבאר…" : "ביאור קצר") : null,
        aiFeat("dafdeep") ? h("button", { class: "btn", type: "button", disabled: !!m.busy, onclick: function () { run("dafdeep"); } }, m.busy === "dafdeep" ? "מעיין…" : "עיון מעמיק") : null));
  }
  function guideText(sid) {
    var c = aiCfg(), gs = guidesFor(sid);
    var head = "השם שלך בקהילה: " + c.name + ".\nהפרופיל שלך: " + c.profile + "\n" + (c.style ? "הסגנון שלך: " + c.style + "\n" : "") + "\n";
    if (!gs.length) return head;
    return head + "הנחיות שאושרו על ידי הנהלת בית המדרש (פעל לפיהן; כשיש סתירה, ההנחיה המאוחרת גוברת):\n" +
      gs.map(function (g) { return "• " + g.text; }).join("\n") + "\n\n";
  }
  // maxChars: how much text at most (50000 by default); a chat sends less (askPublic), so the history never swells the member's price.
  // A voice message goes in by the text kept for its recording (voiceSaved, 29-attachments-polls-voice.js), or as a recording not yet written out
  function voiceLine(p) {
    var f = (p.files || []).find(function (x) { return x && x.voice && /^audio\//.test(x.type || "") && x.path; });
    if (!f) return null;
    var said = typeof voiceSaved !== "undefined" && voiceSaved[f.path];
    var typed = String(p.text || "").replace(/^\s*הקלטה קולית\s*\(\d+:\d\d\)\s*/, "").trim();
    return (typed ? typed + " " : "") + (said ? "[בהקלטה קולית: " + String(said).slice(0, 1500) + "]" : "[הקלטה קולית שעוד לא תומללה]");
  }
  function transcript(items, max, maxChars) {
    var idx = {}; items.forEach(function (p, i) { idx[p.id] = i + 1; });
    // every message goes whole. Only a very long discussion loses its oldest messages, whole ones, and the assistant is told so
    var shown = items.slice(-max), lines = [], used = 0;
    for (var i = shown.length - 1; i >= 0; i--) {
      var p = shown[i], line = "#" + idx[p.id] + " " + aiName(p.author);
      if (p.replyTo && idx[p.replyTo]) line += " (בתגובה ל-#" + idx[p.replyTo] + ")";
      line += ": ";
      if (p.quote) line += "[מצטט את " + aiName(p.quote.author) + ": \"" + aiText(p.quote.text) + "\"] ";
      var vl = voiceLine(p);
      line += aiText(vl != null ? vl : p.text);
      if (lines.length && used + line.length > (maxChars || 50000)) break;
      lines.unshift(line); used += line.length + 1;
    }
    if (lines.length < items.length) lines.unshift("[" + (items.length - lines.length) + " הודעות מוקדמות יותר לא נכללו כאן, כי השיחה ארוכה מאוד. אם השאלה נוגעת אליהן, אמור זאת.]");
    return lines.join("\n");
  }
  function whereText(s) {
    return s.public ? (s.kind === "chat" ? "צ'אט בית המדרש (פתוח לכל החברים)" : "בית המדרש (פתוח לכל החברים)")
      : s.kind === "forum" ? "פורום פרטי בשם \"" + s.name + "\""
      : "צ'אט פרטי בין " + s.members.map(aiName).join(", ");
  }
  function aiError(e) {
    return e && e.code === "rate_limited" ? e.message || "העוזר עמוס כרגע. נסה שוב בעוד דקה."
      : e && (e.code === "member_cap" || e.code === "month_cap" || e.code === "needs_consent" || e.code === "off") ? e.message
      : e && e.code === "not_granted" ? "לא ניתנה הרשאה לעוזר ה-AI בדף הזה."
      : e && e.code === "invalid_json" ? "התשובה לא הגיעה בפורמט הנכון. נסה שוב."
      : e && e.code === "no_credits" ? "אין מספיק קרדיטים. אפשר לקנות בדף הקרדיטים."
      : e && (e.code === "free_quota" || e.code === "not_configured" || e.code === "model_day" || e.code === "too_big" || e.code === "private_chat" || e.code === "voice_empty") ? e.message
      : "לא הצלחתי לענות כרגע. נסה שוב בעוד רגע.";
  }
  function needSample() {
    if (sample) return true;
    toast(DEMO_SITE ? "באתר ההדגמה העוזר לא עונה. באתר עצמו הוא עונה לחברי בית המדרש." : "עוזר ה-AI לא זמין כרגע. נסה שוב בעוד רגע.");
    return false;
  }

