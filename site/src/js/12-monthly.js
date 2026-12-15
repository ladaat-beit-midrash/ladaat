  // ---------- "מה למדנו החודש": the monthly summary of the public forums (site/db/update-65.sql, the AI function's "monthly" task) ----------
  // The server writes it once a month for everyone, from the public forums only; the first visit of the month asks for it, quietly.
  // MONTHLY = { list: [{ period, data, hidden }], open, arch, edit } ; members get only rows that are not hidden, the management all.
  var MONTHLY = { list: null, asked: false, open: false, arch: null, edit: false, forums: null, fasked: false };
  function monthlyLoad() {
    if (!LIVE) { MONTHLY.list = window.LADAAT_MONTHLY_DEMO || null; return; }   // the demo site shows a sample when one is given
    if (MONTHLY.list) return;
    MONTHLY.list = [];
    var db = window.LADAAT_DB.client;
    var read = function () {
      return db.from("monthly_digests").select("period, data, hidden").order("period", { ascending: false }).limit(24).then(function (r) {
        MONTHLY.list = (r && r.data) || []; renderMain();
      }, function () { if (MONTHLY.list && !MONTHLY.list.length) MONTHLY.list = null; });   // a failed first read is tried again on the next drawing
    };
    // after the first read, the server is asked once per visit: it keeps Hebrew months ("5787-02") and returns the stored summary cheaply when it exists
    read().then(function () {
      if (MONTHLY.asked) return;
      MONTHLY.asked = true;
      window.LADAAT_DB.ai({ kind: "monthly" }).then(function (r) { if (r && r.data) read(); }, function () {});
    });
    // the member's closed forums (update-82): the database gives only the forums this member may see; the server writes what is due, two at a visit
    var readForums = function () {
      return db.from("forum_digests").select("space_id, period, data").order("period", { ascending: false }).limit(60).then(function (r) {
        MONTHLY.forums = (r && r.data) || []; renderMain();
      }, function () {});
    };
    readForums().then(function () {
      if (MONTHLY.fasked) return;
      MONTHLY.fasked = true;
      window.LADAAT_DB.ai({ kind: "forums" }).then(function (r) { if (r && r.made) readForums(); }, function () {});
    });
  }
  // "הפורומים שלך": a short summary of each closed forum of the member for the month shown, under the general part
  function monthlyForums(period) {
    var rows = (MONTHLY.forums || []).filter(function (x) { var sp = space(x.space_id); return x.period === period && x.data && sp && canSee(sp); });
    if (!rows.length) return null;
    return h("div", { class: "mo-forums" },
      h("span", { class: "mo-sub", text: "הפורומים שלך" }),
      rows.map(function (x) {
        var sp = space(x.space_id), d = x.data;
        return h("div", { class: "mo-forum" },
          h("button", { class: "mo-fname", type: "button", title: "לפורום", onclick: function () { go(sp.id); } }, spaceTitleNeutral(sp) || d.forum),
          d.summary ? h("p", { class: "mo-sum", text: MONTHLY.open ? d.summary : snippet(d.summary, 170) }) : null,
          MONTHLY.open && d.topics && d.topics.length ? h("ul", { class: "mo-ftopics" }, d.topics.map(function (t) {
            return h("li", null, h("span", { class: "mo-ft", text: t.title }), " · ", t.summary);
          })) : null);
      }), aiNote());
  }
  // the Hebrew months a Gregorian month spans, e.g. "תשרי–חשון תשפ״ז"
  // the month's name as the server stored it with the summary (Hebrew months, update of the monthly summary); older Gregorian keys fall back to monthlyName
  function monthlyLabel(x) { return (x.data && x.data.name) || monthlyName(x.period); }
  function monthlyName(period) {
    var a = new Date(period + "-01T12:00:00Z").getTime(), b = new Date(new Date(a).setUTCMonth(new Date(a).getUTCMonth() + 1)).getTime() - DAY;
    var m = hebFmt({ month: "long" }), y = hebFmt({ year: "numeric" });
    var ma = m.format(a), mb = m.format(b);
    return (ma === mb ? ma : ma + "–" + mb) + " " + y.format(b);
  }
  function monthlyThreads(ids) {
    return (ids || []).map(thread).filter(function (t) { return t && canSee(space(t.spaceId)) && !threadHidden(t); });
  }
  function monthlyTopics(list, cls) {
    return h("ol", { class: "mo-topics" + (cls ? " " + cls : "") }, (list || []).map(function (x, i) {
      var ts = monthlyThreads(x.threads);
      return h("li", null,
        h("span", { class: "mo-num", "aria-hidden": "true", text: String(i + 1) }),   // Moshe 11.11.2026 (later the same day): back to digits 1 2 3, in the gold display numerals
        h("div", { class: "mo-body" },
          // ״שזה יהיה קישורים״ (משה 15.12.2026, פנייה 5219dec5): the topic is a link: to its discussion, and if it has none, it opens the summary
          h("h5", { class: "mo-title" }, (ts.length || !MONTHLY.open) ? h("button", { class: "mo-title-link", type: "button", title: ts.length ? "לדיון: " + ts[0].title : "לסיכום המלא",
            onclick: function () { if (ts.length) go(ts[0].spaceId, ts[0].id); else { MONTHLY.open = true; MONTHLY.edit = false; renderMain(); } } }, x.title) : x.title),
          MONTHLY.open ? h("p", { class: "mo-sum", text: x.summary }) : null,
          // a summary saved before "people" existed, or edited by hand, may lack it: nothing is shown rather than the card breaking
          MONTHLY.open && ((x.people || []).length || ts.length) ? h("div", { class: "mo-meta" },
            (x.people || []).length ? h("span", { class: "mo-people", text: x.people.join(" · ") }) : null,
            ts.map(function (t) { return h("button", { class: "mo-thread", type: "button", title: t.title, onclick: function () { go(t.spaceId, t.id); } }, ts.length > 1 ? snippet(t.title, 34) : "לדיון"); })) : null));
    }));
  }
  // a card the member closes leaves gently: it fades and rises a little while its height eases to nothing (about 0.28s),
  // and only then is it really removed (done: save the choice and redraw). No motion: at once
  function dismissCard(card, done) {
    if (!card || STILL) { done(); return; }
    card.style.height = card.offsetHeight + "px"; card.style.overflow = "hidden";
    void card.offsetHeight;
    card.classList.add("card-out");
    var fin = false, end = function () { if (fin) return; fin = true; done(); };
    card.addEventListener("transitionend", function (ev) { if (ev.target === card && ev.propertyName === "height") end(); });
    setTimeout(end, 380);
  }
  // "הפורומים שלך" in the monthly card: hidden at Moshe's word (12.11.2026). The summaries are still written and kept (forum_digests); true shows them again
  var MONTH_FORUMS = false;
  // ״עיון ולב״ (Moshe 13.11.2026, update-119): in the month's summary, pairs of a learning message beside a message from the heart, with
  // one sentence that ties them. Written once with the summary, from the public forums only, and checked on the server (every link a real
  // message, every quote written in it). Each quote opens its message; the closed card shows the first pair, the open one all of them
  function mindHeartEl(row) {
    var pairs = row && row.data && Array.isArray(row.data.pairs) ? row.data.pairs : [];
    if (!pairs.length) return null;
    var show = MONTHLY.open ? pairs : pairs.slice(0, 1);
    function side(lbl, x) {
      return h("div", { class: "mh-side" }, h("span", { class: "mh-lbl", text: lbl }),
        h("a", { class: "mh-quote", href: "#m-" + x.id, title: "למעבר להודעה" + (x.title ? " · " + x.title : "") }, "״" + x.quote + "״"),
        h("span", { class: "mh-who", text: x.author }));
    }
    return h("div", { class: "mh-pairs" },
      h("span", { class: "mo-sub", text: "עיון ולב" }),
      show.map(function (p) { return h("div", { class: "mh-pair" }, side("בעיון", p.mind), side("בלב", p.heart), h("p", { class: "mh-bridge", text: p.bridge })); }));
  }
  function monthlyCard() {
    monthlyLoad();
    var list = (MONTHLY.list || []).filter(function (x) { return x.data && (!x.hidden || isAdmin()); });
    if (!list.length) return null;
    var row = MONTHLY.arch ? list.find(function (x) { return x.period === MONTHLY.arch; }) || list[0] : list[0], d = row.data;
    // closing is kept in the member's prefs, which the database keeps (state.monthSeen alone was lost on every load, and the card came back); until the next summary
    var seenP = prefsOf(state.me).monthSeen || (state.monthSeen || {})[state.me];
    if (!MONTHLY.arch && seenP === list[0].period) return null;
    var older = list.filter(function (x) { return x.period !== row.period; });
    var close = function (e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      var card = e && e.currentTarget && e.currentTarget.closest(".mo-card");
      prefsOf(state.me).monthSeen = list[0].period; (state.monthSeen = state.monthSeen || {})[state.me] = list[0].period; MONTHLY.arch = null; MONTHLY.open = false;
      save();
      dismissCard(card, function () { renderMain(); });
    };
    var edit = MONTHLY.edit && isAdmin(), fields = {};
    var field = function (key, val, rows) { var t = h("textarea", { class: "mo-edit", rows: rows || 3, "aria-label": "עריכת הסיכום" }); t.value = val || ""; fields[key] = t; return t; };
    return h("section", { class: "mo-card" + (MONTHLY.open ? " open" : ""), "aria-label": "מה למדנו החודש" },
      // in Hebrew the close mark belongs at the top right: the start of the row, before the kicker
      h("div", { class: "row mo-head" },
        h("button", { class: "mo-x", type: "button", title: "סגירה עד הסיכום הבא", "aria-label": "סגירה עד הסיכום הבא", onclick: close }, icon("close")),
        h("span", { class: "issue-kicker", text: "מה למדנו החודש" }),
        row.hidden ? h("span", { class: "chip", text: "מוסתר מהחברים" }) : null),
      h("h3", { class: "issue-title", text: monthlyLabel(row) }),
      edit ? field("intro", d.intro, 2) : d.intro ? h("p", { class: "issue-note", text: d.intro }) : null,
      monthlyTopics(d.topics),
      monthVoices(row),
      mindHeartEl(row),
      MONTHLY.open && (d.links || edit) ? h("div", { class: "mo-links" },
        h("span", { class: "mo-sub", text: "הקווים המחברים" }),
        edit ? field("links", d.links, 4) : h("p", { text: d.links })) : null,
      // "גשר בין החודשים" (Moshe 15.11.2026): a line that ties this month to a discussion of last month, with the way to both
      MONTHLY.open && d.bridge && d.bridge.text && !edit ? h("div", { class: "mo-links mo-bridge" },
        h("span", { class: "mo-sub", text: "גשר בין החודשים" + (d.bridge.prevName ? " · מ" + d.bridge.prevName : "") }),
        h("p", { text: d.bridge.text }),
        h("div", { class: "row", style: "gap:10px;flex-wrap:wrap" }, (d.bridge.past || []).concat(d.bridge.now || []).filter(function (id, i, a) { return a.indexOf(id) === i; }).map(function (id) {
          var th = thread(id); return th ? h("button", { class: "act", type: "button", onclick: function () { go(th.spaceId, th.id); } }, th.title) : null;
        }))) : null,
      MONTHLY.open && d.faith && d.faith.length ? h("div", { class: "mo-faith" },
        h("span", { class: "mo-sub", text: "בסוגיות האמונה, מן הפורום הכללי" }),
        monthlyTopics(d.faith, "mo-small")) : null,
      MONTH_FORUMS ? monthlyForums(row.period) : null,
      h("div", { class: "row mo-foot" },
        // a quiet outlined button with a small chevron (it turns when the summary is open), the count beside it in small muted type
        h("button", { class: "mo-more", type: "button", "aria-expanded": MONTHLY.open ? "true" : "false",
          onclick: function () { MONTHLY.open = !MONTHLY.open; MONTHLY.edit = false; renderMain(); } }, MONTHLY.open ? "לצמצום" : "לסיכום המלא", h("span", { class: "mo-chev", "aria-hidden": "true" })),
        d.threads && d.posts ? h("span", { class: "mo-count", text: "מתוך " + d.threads + " דיונים ו-" + d.posts + " הודעות בפורומים הפתוחים" }) : null,
        h("span", { class: "spacer" }),
        older.length ? h("select", { class: "mo-arch", "aria-label": "סיכומים קודמים", onchange: function (e) { MONTHLY.arch = e.target.value || null; MONTHLY.open = true; renderMain(); } },
          h("option", { value: "" }, "סיכומים קודמים"),
          list.map(function (x) { var o = h("option", { value: x.period }, monthlyLabel(x)); if (MONTHLY.arch === x.period) o.selected = true; return o; })) : null,
        isAdmin() && MONTHLY.open ? h("span", { class: "mo-admin" },
          edit ? h("button", { class: "act", type: "button", onclick: function () {
            var nd = Object.assign({}, d, { intro: fields.intro.value.trim(), links: fields.links ? fields.links.value.trim() : d.links });
            window.LADAAT_DB.client.rpc("digest_admin_set", { p_period: row.period, p_data: nd, p_hidden: null }).then(function (r) {
              if (r.error) { toast("לא נשמר: " + r.error.message); return; }
              row.data = nd; MONTHLY.edit = false; renderMain(); toast("הסיכום עודכן");
            });
          } }, "שמירה") : h("button", { class: "act", type: "button", onclick: function () { MONTHLY.edit = true; renderMain(); } }, "עריכה"),
          h("button", { class: "act", type: "button", onclick: function () {
            window.LADAAT_DB.client.rpc("digest_admin_set", { p_period: row.period, p_data: null, p_hidden: !row.hidden }).then(function (r) {
              if (r.error) { toast("לא נשמר: " + r.error.message); return; }
              row.hidden = !row.hidden; renderMain(); toast(row.hidden ? "הסיכום מוסתר מהחברים" : "הסיכום גלוי לכולם");
            });
          } }, row.hidden ? "הצגה לחברים" : "הסתרה"),
          h("button", { class: "act", type: "button", onclick: function () {
            if (!confirm("לכתוב את סיכום " + monthlyLabel(row) + " מחדש? הנוסח הנוכחי יימחק.")) return;
            var db = window.LADAAT_DB.client;
            db.rpc("digest_admin_redo", { p_period: row.period }).then(function (r) {
              if (r.error) { toast("לא בוצע: " + r.error.message); return; }
              toast("כותבים את הסיכום מחדש…"); MONTHLY.list = null; MONTHLY.asked = false; renderMain();
            });
          } }, "כתיבה מחדש")) : null),
      aiNote(),
      ornRule("mo-end"));
  }
  function aiNote() { return h("p", { class: "ai-note", text: "התוכן נוצר על ידי AI" }); }
  // the site's signature divider (Moshe 11.11.2026): the ornament under "לדעת" on the entry page, two fine lines that fade out
  // and a small ❦ between them, in a soft blue. Used sparingly, only where a section truly ends.
  function ornRule(cls) { return h("div", { class: "orn-rule" + (cls ? " " + cls : ""), "aria-hidden": "true" }, h("span", { text: "❦" })); }

  // ---------- "הסוגיה שעל הפרק": an option the management turns on (off unless switched on; while it is off nothing of it shows) ----------
  // state.issue = { on, cur: { t (thread id, optional), title, note, since }, past: [ the earlier ones, with until ] }, kept in the settings table ("issue")
  function issueOn() { return !!(state.issue && state.issue.on && state.issue.cur); }
  function issueThread(i) { var t = i && i.t && thread(i.t), sp = t && space(t.spaceId); return t && sp && canSee(sp) && !threadHidden(t) ? t : null; }
  function issueCard() {
    if (!issueOn()) return null;
    var is = state.issue, cur = is.cur, t = issueThread(cur), past = (is.past || []).slice().reverse();
    var lead = t && t.posts.find(function (p) { return !p.deleted; });
    return h("section", { class: "issue-card", "aria-label": "הסוגיה שעל הפרק" },
      h("span", { class: "issue-kicker", text: "הסוגיה שעל הפרק" }),
      h("h3", { class: "issue-title", text: cur.title || (t ? t.title : "") }),
      cur.note ? h("p", { class: "issue-note", text: cur.note }) : lead ? h("p", { class: "issue-note", text: snippet(lead.text, 240) }) : null,
      h("div", { class: "row" },
        t ? h("button", { class: "btn sm", type: "button", onclick: function () { go(t.spaceId, t.id); } }, "לדיון בסוגיה") : null,
        h("span", { class: "spacer" }),
        past.length ? h("button", { class: "act", type: "button", "aria-expanded": ui.issueArch ? "true" : "false", onclick: function () { ui.issueArch = !ui.issueArch; renderMain(); } }, "סוגיות קודמות") : null),
      ui.issueArch && past.length ? h("ul", { class: "issue-past" }, past.map(function (x) {
        var pt = issueThread(x);
        return h("li", null, pt ? h("button", { class: "unread-place", type: "button", onclick: function () { go(pt.spaceId, pt.id); } }, x.title) : h("span", { text: x.title }),
          h("span", { class: "where", text: hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(x.since) }));
      })) : null);
  }
  function renderIssueAdmin() {
    state.issue = state.issue || { on: false, cur: null, past: [] };
    var is = state.issue; is.past = is.past || [];
    // only discussions that every member can read may be chosen: a public forum, no closed tag
    var pick = state.threads.filter(function (t) {
      var sp = space(t.spaceId); return sp && sp.public && !sp.fixed && !sp.married && sp.kind === "forum" && !marriedThread(t) && !(t.tags || []).some(function (g) { return (state.tagRestricted || {})[g]; });
    }).sort(function (a, b) { return lastTs(b) - lastTs(a); });
    var sel = h("select", { id: "is-thread", "aria-label": "דיון" }, h("option", { value: "" }, "בלי דיון, כותרת בלבד"), pick.map(function (t) { return h("option", { value: t.id }, t.title); }));
    var ttl = h("input", { id: "is-title", type: "text", maxlength: "120", placeholder: "כותרת הסוגיה" });
    var note = h("textarea", { id: "is-note", rows: 3, maxlength: "400", placeholder: "כמה מילים על הסוגיה (לא חובה; בלי זה יופיע קטע מההודעה הראשונה בדיון)" });
    sel.onchange = function () { var t = thread(sel.value); if (t && !ttl.value.trim()) ttl.value = t.title; };
    var err = h("div", { class: "err", "aria-live": "polite" });
    return h("div", { class: "main" },
      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"), h("h2", { text: "הסוגיה שעל הפרק" })),
      h("p", { class: "legend", text: "אפשרות לבחירת ההנהלה. כשהיא כבויה אין לה זכר באתר. כשהיא פועלת, הסוגיה מופיעה כרטיס בראש דף הבית, וסוגיות שהוחלפו נשמרות תחת ״סוגיות קודמות״." }),
      h("div", { class: "panel prefs-panel" },
        h("label", { class: "pref" },
          h("input", { type: "checkbox", checked: !!is.on, onchange: function (e) {
            if (e.target.checked && !is.cur) { e.target.checked = false; err.textContent = "בחר קודם סוגיה, ואז אפשר להפעיל."; return; }
            is.on = e.target.checked; adminLog(is.on ? "הפעיל את ״הסוגיה שעל הפרק״" : "כיבה את ״הסוגיה שעל הפרק״"); save(); toast(is.on ? "הסוגיה מופיעה בדף הבית" : "הסוגיה הוסתרה");
          } }),
          h("span", null, "להציג את הסוגיה בדף הבית", h("small", { text: is.on ? "פועלת עכשיו" : "כבויה. ברירת המחדל" })))),
      h("div", { class: "panel prefs-panel" }, h("h4", null, is.cur ? "החלפת הסוגיה" : "בחירת סוגיה"),
        is.cur ? h("p", { class: "sub", text: "עכשיו: " + is.cur.title }) : null,
        h("label", { class: "field", for: "is-thread", style: "padding:0 16px 8px" }, "דיון מהפורום הפתוח", sel),
        h("label", { class: "field", for: "is-title", style: "padding:0 16px 8px" }, "כותרת", ttl),
        h("label", { class: "field", for: "is-note", style: "padding:0 16px 8px" }, "תיאור קצר", note),
        h("div", { class: "row", style: "padding:0 16px 14px" }, err, h("span", { class: "spacer" }),
          h("button", { class: "btn sm", type: "button", onclick: function () {
            var title = ttl.value.trim(); if (!title) { err.textContent = "כתוב כותרת לסוגיה."; return; }
            if (is.cur) is.past.push(Object.assign({}, is.cur, { until: Date.now() }));
            is.cur = { t: sel.value || null, title: title, note: note.value.trim(), since: Date.now() };
            adminLog("קבע את ״הסוגיה שעל הפרק״: " + title); save(); renderMain(); toast(is.on ? "הסוגיה הוחלפה" : "הסוגיה נשמרה, והיא עוד לא מוצגת. להפעלה סמן את האפשרות למעלה");
          } }, "קביעת הסוגיה"))),
      is.past.length ? h("div", { class: "panel" }, h("h4", null, "סוגיות קודמות"),
        h("ul", { class: "act-list" }, is.past.slice().reverse().map(function (x) {
          return h("li", null, h("span", { class: "nm", text: x.title }), h("span", { class: "where", text: hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(x.since) }));
        }))) : null);
  }

