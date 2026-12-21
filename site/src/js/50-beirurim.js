  // ---------- "ספריית הבירורים" (Moshe 20.12.2026: "כשדיון מגיע למיצוי, העוזר מכין סיכום, והפותח מאשר אותו. הסיכום נכנס למדף לפי תחום";
  // update-289, the function "ai" action beirur) ----------
  // A discussion of the open forum that went quiet for some days gets ONE quiet offer to its opener: "לסכם את הבירור לספרייה?" (the bell, and a
  // note at the top of the discussion for him alone; an opener who is not active is not asked, Moshe's account is). On "כן" עוזר AI writes a DRAFT from
  // what was written in that discussion only: the question, the views, the sources mentioned there, where the discussion reached. No ruling, no names.
  // The opener edits it and approves it; only an APPROVED summary is on the shelf, in one of three domains (the tags choose, and he may change),
  // each with a link to the full discussion. Everything the page knows comes from beirur_library: a member's own view of it gives the approved
  // summaries and, to the opener and the management, the offers and drafts of their own (the reading rule is in the database, not here).
  var BEI_DOMAINS = [
    { id: "halacha", name: "הלכה", note: "מה מותר, חובה או אסור למעשה" },
    { id: "machshava", name: "מחשבה", note: "אמונה, השקפה, פרשנות והבנה" },
    { id: "avoda", name: "עבודת ה׳", note: "תפילה, מידות, יראה ואהבה" }];
  // The shelf is a table of contents (the three domains one under the other), and its entry stands in the side bar among the tools, beside חברותא
  // (Moshe 20.12.2026, from the three looks and the two places the office showed him; the others were taken out).
  // editing[id] false: the draft as it will read in the library (level 1: read it and approve it as it is); true: its fields (level 2: change what is wrong).
  // more[id]: the two rare actions of the draft ("כתיבה מחדש", "ביטול הטיוטה"), kept behind "עוד"
  var BEI = { rows: null, at: 0, busy: false, off: false, ai: {}, form: {}, warn: {}, open: null, editing: {}, more: {} };
  function beiDomain(id) { return BEI_DOMAINS.find(function (d) { return d.id === id; }) || BEI_DOMAINS[1]; }
  function beiLoad(force, then) {
    if (!LIVE || !window.LADAAT_DB || !window.LADAAT_DB.client || BEI.busy) { if (then) then(); return; }
    // once in two minutes at most; where the table is not there yet (the site before update-289) the page is quiet and asks again in ten minutes
    if (!force && BEI.at && Date.now() - BEI.at < (BEI.off ? 600000 : 120000)) { if (then) then(); return; }
    BEI.busy = true; BEI.at = Date.now();
    window.LADAAT_DB.client.from("beirur_library").select("thread_id, space_id, state, domain, data, approved_at")
      .order("approved_at", { ascending: false, nullsFirst: false }).limit(500).then(function (r) {
        BEI.busy = false;
        if (!r || r.error) { BEI.off = true; if (!BEI.rows) BEI.rows = []; if (then) then(); return; }
        BEI.off = false;
        var had = JSON.stringify(BEI.rows || []);
        BEI.rows = r.data || [];
        if (then) then();
        else if (had !== JSON.stringify(BEI.rows)) render();
      }, function () { BEI.busy = false; BEI.off = true; if (!BEI.rows) BEI.rows = []; if (then) then(); });
  }
  function beiAll() { beiLoad(); return BEI.rows || []; }
  function beiApproved() { return beiAll().filter(function (x) { return x.state === "approved" && x.data; }); }
  function beiRowOf(tid) { return beiAll().find(function (x) { return x.thread_id === tid; }) || null; }
  // a discussion of his that waits (an offer or a draft), for the opener; for the management, all of them
  function beiPending() { return beiAll().filter(function (x) { return x.state === "offered" || x.state === "draft"; }); }
  function beiWhen(ts) { return ts ? hebFmt({ month: "long", year: "numeric" }).format(new Date(ts).getTime()) : ""; }
  function beiGo(row) {
    var t = thread(row.thread_id);
    go(t ? t.spaceId : (space(row.space_id) ? row.space_id : "__home"), row.thread_id); toTop();
  }
  function beiErr(e) {
    var m = String((e && e.message) || e || "");
    if (/not an open place/.test(m)) return "הדיון כבר לא במקום פתוח, ולכן אי אפשר להכניס אותו לספרייה";
    if (/needed/.test(m)) return "חסרות השאלה או לאן הגיע הדיון";
    if (/message was removed/.test(m)) return "הודעה בדיון נמחקה או הוסתרה מאז שנכתבה הטיוטה. לחץ ״כתיבה מחדש״";
    if (/does not fit/.test(m)) return "הסיכום ארוך מדי או לא תקין. קצר אותו ונסה שוב";
    if (/read only/.test(m)) return "החשבון שלך פתוח לצפייה בלבד";
    return "לא נשמר. נסה שוב בעוד רגע";
  }
  function beiCall(fn, args, ok) {
    return window.LADAAT_DB.client.rpc(fn, args).then(function (r) {
      if (r && r.error) { toast(beiErr(r.error)); return false; }
      if (ok) toast(ok);
      return true;
    }, function (e) { toast(beiErr(e)); return false; });
  }
  function beiRefresh() { beiLoad(true, function () { render(); }); }

  // ---------- the entry in the side bar: only when there is something to show (an approved summary, a waiting offer, or the management) ----------
  function beiShown() { return LIVE && !BEI.off && (beiApproved().length > 0 || beiPending().length > 0 || isAdmin()); }
  function beiSideItem() {
    if (!beiShown()) return null;
    var n = beiApproved().length, w = beiPending().length;
    return h("li", null, h("button", { class: "navitem nav-bei", type: "button", "aria-current": ui.space === "__beirurim" ? "true" : "false",
      title: w ? "יש בירור שמחכה לסיכום שלך" : "בירורים מסוכמים מהדיונים, לפי תחום",
      onclick: function () { BEI.open = null; go("__beirurim"); toTop(); } },
      icon("shelf"), h("span", { class: "nm", text: "ספריית הבירורים" }),
      w ? h("span", { class: "ct ct-new", title: w === 1 ? "בירור אחד מחכה לסיכום" : w + " בירורים מחכים לסיכום", text: String(w) })
        : n ? h("span", { class: "ct", title: n === 1 ? "סיכום אחד" : n + " סיכומים", text: String(n) }) : null));
  }

  // ---------- inside the discussion: the offer, the writing of the draft, the draft's editor, and a quiet line where a summary exists ----------
  function beiThreadEl(s, t) {
    if (!LIVE || !s || s.kind !== "forum" || (t.kind || "thread") !== "thread" || BEI.off) return null;   // an ordinary discussion has no kind written
    var row = beiRowOf(t.id);
    if (!row) return null;
    var mine = t.author === state.me || isAdmin();
    if (row.state === "approved") {
      return h("p", { class: "bei-line" }, "הבירור הזה סוכם ב", h("button", { class: "bei-link", type: "button", onclick: function () { BEI.open = t.id; go("__beirurim"); toTop(); } }, "ספריית הבירורים"),
        mine ? h("span", null, " · ", h("button", { class: "bei-link", type: "button", onclick: function () {
          beiCall("beirur_withdraw", { p_thread: t.id }, "הסיכום ירד מהמדף וחזר לטיוטה").then(function (ok) { if (ok) { BEI.form[t.id] = null; BEI.editing[t.id] = true; beiRefresh(); } });
        } }, "הורדה מהמדף ועריכה")) : null);
    }
    if (!mine || isReadOnly()) return null;
    var other = t.author !== state.me;   // the words are about "the opener" when it is not he who reads (the table does not tell whether he was active: that is not for members to read)
    if (BEI.ai[t.id] === "work") {
      return h("section", { class: "bei-box", "aria-live": "polite" }, h("span", { class: "bei-kicker", text: "ספריית הבירורים" }),
        h("p", { class: "bei-q", text: "עוזר AI כותב טיוטה מתוך הדיון…" }), h("p", { class: "bei-note", text: "זה לוקח כחצי דקה. אפשר להמשיך לקרוא." }));
    }
    if (row.state === "offered") {
      return h("section", { class: "bei-box", "aria-label": "ספריית הבירורים" }, h("span", { class: "bei-kicker", text: "ספריית הבירורים" }),
        h("p", { class: "bei-q", text: other ? "פותח הדיון לא פעיל כבר זמן. לסכם את הבירור לספרייה?" : "הדיון שקט כמה ימים, וכתבו בו כמה חברים. לסכם את הבירור לספרייה?" }),
        h("p", { class: "bei-note", text: "עוזר AI יכין טיוטה מתוך מה שנכתב כאן בלבד, בלי שמות ובלי פסק. " + (other ? "תערוך ותאשר, ורק אז היא תופיע בספרייה." : "תערוך ותאשר בעצמך, ורק אז היא תופיע בספרייה.") }),
        h("div", { class: "row bei-act" },
          h("button", { class: "btn btn-main sm", type: "button", onclick: function () { beiMake(t); } }, "כן, להכין טיוטה"),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () {
            beiCall("beirur_decline", { p_thread: t.id }, "בסדר. לא נציע שוב על הדיון הזה").then(function (ok) { if (ok) beiRefresh(); });
          } }, "לא עכשיו")));
    }
    if (row.state === "draft") return beiDraftEl(t, row, other);
    return null;
  }
  // "כן": the draft is written on the server (about half a minute); the box says so, and the editor opens when it is there
  function beiMake(t) {
    BEI.ai[t.id] = "work"; BEI.form[t.id] = null; renderMain();
    window.LADAAT_DB.ai({ action: "beirur", thread: t.id }).then(function (x) {
      delete BEI.ai[t.id];
      if (x && x.skip) toast("אין בדיון מספיק חומר לסיכום" + (x.why ? ": " + x.why : ""));
      else { BEI.warn[t.id] = x && x.warn ? x.warn : null; BEI.editing[t.id] = !!(x && x.warn); BEI.more[t.id] = false; }
      beiRefresh();
    }, function (e) { delete BEI.ai[t.id]; toast((e && e.message) || "הטיוטה לא נכתבה. נסה שוב בעוד רגע"); renderMain(); });
  }
  function beiFormOf(t, row) {
    var d = row.data || {};
    return BEI.form[t.id] || (BEI.form[t.id] = {
      question: d.question || "", reached: d.reached || "", sources: (d.sources || []).join("\n"), domain: row.domain || "machshava",
      methods: (d.methods || []).map(function (m) { return { name: m.name || "", text: m.text || "" }; }) });
  }
  function beiData(t, row, f) {
    return { title: (row.data && row.data.title) || t.title, question: f.question.trim(), reached: f.reached.trim(),
      methods: f.methods.map(function (m) { return { name: m.name.trim(), text: m.text.trim() }; }).filter(function (m) { return m.name && m.text; }),
      sources: f.sources.split("\n").map(function (x) { return x.trim(); }).filter(Boolean) };
  }
  function beiSave(t, row, f, done) {
    return beiCall("beirur_edit", { p_thread: t.id, p_data: beiData(t, row, f), p_domain: f.domain }).then(function (ok) { if (ok && done) done(); return ok; });
  }
  function beiDraftEl(t, row, other) {
    var f = beiFormOf(t, row), open = !!BEI.editing[t.id];
    if (!open) return beiPreview(t, row);
    function field(label, el) { return h("label", { class: "bei-field" }, h("span", { class: "bei-lbl", text: label }), el); }
    function area(key, rows, hint) {
      var ta = h("textarea", { class: "bei-in", rows: rows, "aria-label": hint || "" }); ta.value = f[key];
      ta.addEventListener("input", function () { f[key] = ta.value; }); return ta;
    }
    var methods = f.methods.map(function (m, i) {
      var nm = h("input", { class: "bei-in bei-nm", type: "text", maxlength: "120", "aria-label": "שם השיטה" }); nm.value = m.name; nm.addEventListener("input", function () { m.name = nm.value; });
      var tx = h("textarea", { class: "bei-in", rows: 3, "aria-label": "הסבר השיטה" }); tx.value = m.text; tx.addEventListener("input", function () { m.text = tx.value; });
      return h("div", { class: "bei-meth" }, nm, tx,
        h("button", { class: "act", type: "button", title: "הסרת השיטה", onclick: function () { f.methods.splice(i, 1); renderMain(); } }, "הסרה"));
    });
    return h("section", { class: "bei-box bei-edit", "aria-label": "עריכת הסיכום" }, h("span", { class: "bei-kicker", text: "ספריית הבירורים · טיוטה" }),
      h("p", { class: "bei-note", text: "הטיוטה נכתבה בידי עוזר AI מתוך הדיון בלבד. קרא אותה, תקן מה שצריך, ואשר. בסיכום אין שמות, ואין בו פסק." }),
      BEI.warn[t.id] === "names" ? h("p", { class: "bei-warn", text: "נראה שיש בטיוטה שם של חבר. הסר אותו לפני האישור." }) : null,
      field("השאלה", area("question", 2, "השאלה")),
      h("div", { class: "bei-field" }, h("span", { class: "bei-lbl", text: "השיטות שנאמרו" }), methods,
        f.methods.length < 8 ? h("button", { class: "act", type: "button", onclick: function () { f.methods.push({ name: "", text: "" }); renderMain(); } }, "הוספת שיטה") : null),
      field("מקורות שהוזכרו בדיון (שורה לכל מקור)", area("sources", 3, "מקורות")),
      field("לאן הגיע הדיון", area("reached", 4, "לאן הגיע הדיון")),
      h("div", { class: "bei-field" }, h("span", { class: "bei-lbl", text: "התחום במדף" }), beiPick(f.domain, function (id) { f.domain = id; renderMain(); })),
      h("div", { class: "row bei-act" },
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () {
          if (!f.question.trim() || !f.reached.trim()) { toast("חסרות השאלה או לאן הגיע הדיון"); return; }
          beiSave(t, row, f, function () {
            beiCall("beirur_approve", { p_thread: t.id }, "הסיכום נכנס לספריית הבירורים").then(function (ok) { if (ok) { BEI.form[t.id] = null; BEI.editing[t.id] = false; beiRefresh(); } });
          });
        } }, "אישור לספרייה"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { beiSave(t, row, f, function () { BEI.form[t.id] = null; BEI.editing[t.id] = false; toast("הטיוטה נשמרה"); beiRefresh(); }); } }, "שמירה וסגירה"),
        h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function () {
          beiSave(t, row, f, function () { BEI.form[t.id] = null; beiMake(t); });
        } }, "כתיבה מחדש"),
        h("button", { class: "act", type: "button", onclick: function () { beiCancel(t); } }, "ביטול הטיוטה")));
  }
  // The draft as it will read on the shelf (level 1): the question, the views, the sources, where it reached. One main action: approve it as it is.
  // "עריכה" opens the fields (level 2); the two rare ones, to write it again or to throw it away, are behind "עוד"
  function beiPreview(t, row) {
    var d = row.data || {}, dom = beiDomain(row.domain);
    return h("section", { class: "bei-box bei-draft", "aria-label": "טיוטת הסיכום" }, h("span", { class: "bei-kicker", text: "ספריית הבירורים · טיוטה" }),
      h("p", { class: "bei-note", text: "עוזר AI כתב את הטיוטה מתוך הדיון בלבד, בלי שמות ובלי פסק. קרא אותה. אם היא מדויקת, אשר אותה והיא תעלה לספרייה. אם לא, לחץ ״עריכה״." }),
      h("p", { class: "bei-q bei-pq", text: d.question || "" }),
      h("ol", { class: "bei-meths" }, (d.methods || []).map(function (m) { return h("li", null, h("b", { text: m.name }), h("p", { text: m.text })); })),
      (d.sources || []).length ? h("p", { class: "bei-ps" }, h("span", { class: "bei-h2", text: "מקורות שהוזכרו: " }), (d.sources || []).join(" · ")) : null,
      h("p", { class: "bei-ps" }, h("span", { class: "bei-h2", text: "לאן הגיע הדיון: " }), d.reached || ""),
      h("p", { class: "bei-note", text: "היא תופיע בתחום ״" + dom.name + "״." }),
      h("div", { class: "row bei-act" },
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () {
          beiCall("beirur_approve", { p_thread: t.id }, "הסיכום נכנס לספריית הבירורים").then(function (ok) { if (ok) { BEI.form[t.id] = null; BEI.editing[t.id] = false; BEI.more[t.id] = false; beiRefresh(); } });
        } }, "אישור לספרייה"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { BEI.editing[t.id] = true; renderMain(); } }, "עריכה"),
        h("span", { class: "spacer" }),
        BEI.more[t.id] ? [
          h("button", { class: "act", type: "button", onclick: function () { BEI.form[t.id] = null; beiMake(t); } }, "כתיבה מחדש"),
          h("button", { class: "act", type: "button", onclick: function () { beiCancel(t); } }, "ביטול הטיוטה")]
          : h("button", { class: "act", type: "button", "aria-expanded": "false", onclick: function () { BEI.more[t.id] = true; renderMain(); } }, "עוד")));
  }
  function beiCancel(t) {
    beiCall("beirur_decline", { p_thread: t.id }, "הטיוטה בוטלה").then(function (ok) { if (ok) { BEI.form[t.id] = null; BEI.editing[t.id] = false; beiRefresh(); } });
  }
  // the domain, as the site's choices (rule 16א): quiet; the chosen one bold and blue, with a blue line, never filled
  function beiPick(cur, pick) {
    return h("div", { class: "bei-pick", role: "group", "aria-label": "התחום במדף" }, BEI_DOMAINS.map(function (d) {
      return h("button", { type: "button", "aria-pressed": cur === d.id ? "true" : "false", title: d.note, onclick: function () { pick(d.id); } }, d.name);
    }));
  }

  // ---------- the shelf ----------
  // the discussion's title is shown under a question only when it says something else
  function beiSame(d) { var a = String(d.title || "").replace(/[?؟\s]+$/, "").trim(), b = String(d.question || "").replace(/[?؟\s]+$/, "").trim(); return a === b; }
  function beiEntryRow(row) {
    var d = row.data;
    return h("li", null, h("button", { class: "bei-row", type: "button", onclick: function () { BEI.open = row.thread_id; renderMain(); toTop(); } },
      h("span", { class: "bei-rq", text: d.question }), h("span", { class: "bei-rm", text: [beiSame(d) ? "" : d.title, beiWhen(row.approved_at)].filter(Boolean).join(" · ") })));
  }
  function beiSection(dom, rows) {
    return h("section", { class: "bei-dom" },
      h("h3", { class: "bei-dh" }, h("span", { text: dom.name }), h("span", { class: "bei-dc", text: rows.length ? String(rows.length) : "" })),
      h("p", { class: "bei-dn", text: dom.note }),
      rows.length ? h("ul", { class: "bei-list" }, rows.map(beiEntryRow)) : h("p", { class: "bei-empty", text: "עוד אין כאן סיכומים." }));
  }
  function renderBeirurim() {
    beiLoad();
    var rows = beiApproved(), by = {};
    BEI_DOMAINS.forEach(function (d) { by[d.id] = rows.filter(function (x) { return (x.domain || "machshava") === d.id; }); });
    if (BEI.open) {
      var one = rows.find(function (x) { return x.thread_id === BEI.open; });
      if (one) return renderBeiEntry(one);
      if (BEI.rows) BEI.open = null;
    }
    var pend = beiPending().filter(function (x) { return x.state === "draft" || x.state === "offered"; });
    var body;
    if (!BEI.rows) body = h("p", { class: "legend", text: "טוען…" });
    else if (!rows.length) body = h("div", { class: "bei-none" }, h("p", { text: "המדף עוד ריק." }),
      h("p", { class: "legend", text: "כשבירור בדיון נרגע, העוזר מציע לפותח הדיון לסכם אותו. אחרי שהפותח מאשר, הסיכום עולה לכאן." }));
    else body = h("div", { class: "bei-shelf" }, BEI_DOMAINS.map(function (d) { return beiSection(d, by[d.id]); }));
    return h("div", { class: "main bei-page" },
      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { go(glanceVisible() ? "__glance" : "__home"); } }, glanceVisible() ? "לבית המדרש במבט" : "לבית המדרש"),
        h("h2", { text: "ספריית הבירורים" })),
      h("p", { class: "legend bei-intro", text: "בירורים מהדיונים הפתוחים, אחרי שנרגעו: מה נשאל, מה נאמר ולאן הגיע. הסיכום אינו פסק. כל סיכום אושר בידי פותח הדיון, ויש בו קישור אל הדיון המלא." }),
      pend.length ? h("p", { class: "bei-pend" }, pend.length === 1 ? "בירור אחד מחכה לסיכום: " : pend.length + " בירורים מחכים לסיכום: ",
        pend.slice(0, 4).map(function (x, i) { var t = thread(x.thread_id); return h("span", null, i ? " · " : "", h("button", { class: "bei-link", type: "button", onclick: function () { beiGo(x); } }, (t && t.title) || (x.data && x.data.title) || "הדיון")); })) : null,
      body);
  }
  function renderBeiEntry(row) {
    var d = row.data, dom = beiDomain(row.domain), t = thread(row.thread_id), mine = (t && t.author === state.me) || isAdmin();
    return h("div", { class: "main bei-page bei-entry" },
      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { BEI.open = null; renderMain(); toTop(); } }, "לספריית הבירורים")),
      h("span", { class: "bei-kicker", text: dom.name }),
      h("h2", { class: "bei-title", text: d.question }),
      h("p", { class: "bei-from", text: (beiSame(d) ? "" : "מתוך הדיון ״" + d.title + "״ · ") + (row.approved_at ? "סוכם ב" + beiWhen(row.approved_at) : "") }),
      h("h3", { class: "bei-h", text: "השיטות שנאמרו" }),
      h("ol", { class: "bei-meths" }, (d.methods || []).map(function (m) { return h("li", null, h("b", { text: m.name }), h("p", { text: m.text })); })),
      (d.sources || []).length ? h("div", null, h("h3", { class: "bei-h", text: "מקורות שהוזכרו בדיון" }),
        h("ul", { class: "bei-src" }, d.sources.map(function (x) { return h("li", { text: x }); }))) : null,
      h("h3", { class: "bei-h", text: "לאן הגיע הדיון" }),
      h("p", { class: "bei-reached", text: d.reached }),
      h("div", { class: "row bei-foot" },
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { beiGo(row); } }, "לדיון המלא"),
        mine ? h("span", { class: "bei-dom-pick" }, h("span", { class: "bei-dn", text: "התחום:" }), beiPick(row.domain || "machshava", function (id) {
          beiCall("beirur_domain", { p_thread: row.thread_id, p_domain: id }, "הסיכום עבר לתחום " + beiDomain(id).name).then(function (ok) { if (ok) beiRefresh(); });
        })) : null),
      h("p", { class: "ai-note bei-ai", text: "טיוטה של עוזר AI מתוך הדיון, ערוכה ומאושרת בידי פותח הדיון. זה סיכום של מה שנאמר, לא פסק." }));
  }
  NOTE_ICON.beirur = "shelf";
