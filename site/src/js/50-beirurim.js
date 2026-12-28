  // ---------- "סיכומי סוגיות" (first named "ספריית הבירורים") (Moshe 20.12.2026: "כשדיון מגיע למיצוי, העוזר מכין סיכום, והפותח מאשר אותו. הסיכום נכנס למדף לפי תחום";
  // update-289, the function "ai" action beirur) ----------
  // A discussion of the open forum that went quiet for some days gets ONE quiet offer to its opener: "לסכם את הסוגיה?" (the bell, and a
  // note at the top of the discussion for him alone; an opener who is not active is not asked, Moshe's account is). On "כן" עוזר AI writes a DRAFT from
  // what was written in that discussion only: the question, the views, the sources mentioned there, where the discussion reached. No ruling; every claim in the name of who said it (Moshe 23.12.2026, who also renamed it "סיכומי סוגיות").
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
  // the open summary is ui.bei (a step in the back and forward arrows, 05-render-top), set through beiOpen
  var BEI = { rows: null, at: 0, busy: false, off: false, ai: {}, form: {}, editing: {}, more: {}, invited: [], pick: {} };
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
        // the discussions the management invited this member to sum up (update-299); before it is in, the answer is an error and the list is empty
        window.LADAAT_DB.client.rpc("beirur_invited").then(function (x) {
          var was = String(BEI.invited);
          BEI.invited = (x && !x.error && x.data) || [];
          if (then) then();
          else if (had !== JSON.stringify(BEI.rows) || was !== String(BEI.invited)) render();
        }, function () { if (then) then(); });
      }, function () { BEI.busy = false; BEI.off = true; if (!BEI.rows) BEI.rows = []; if (then) then(); });
  }
  function beiAll() { beiLoad(); return BEI.rows || []; }
  function beiApproved() { return beiAll().filter(function (x) { return x.state === "approved" && x.data; }); }
  function beiRowOf(tid) { return beiAll().find(function (x) { return x.thread_id === tid; }) || null; }
  // a discussion of his that waits (an offer or a draft), for the opener; for the management, all of them
  function beiInvited(tid) { return BEI.invited.indexOf(tid) !== -1; }
  function beiPending() { return beiAll().filter(function (x) { return x.state === "offered" || x.state === "draft"; }); }
  function beiWhen(ts) { return ts ? hebFmt({ month: "long", year: "numeric" }).format(new Date(ts).getTime()) : ""; }
  function beiGo(row) {
    var t = thread(row.thread_id);
    go(t ? t.spaceId : (space(row.space_id) ? row.space_id : "__home"), row.thread_id); toTop();
  }
  function beiErr(e) {
    var m = String((e && e.message) || e || "");
    if (/not an open place/.test(m)) return "הדיון כבר לא במקום פתוח, ולכן אי אפשר לפרסם את הסיכום";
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
  function beiOpen(tid) { go.bei = tid || null; go("__beirurim"); toTop(); }
  // what was written in the discussion after its summary was approved: the reason to go back to it
  function beiSince(row) {
    var t = thread(row.thread_id), at = Date.parse(row.approved_at || "");
    if (!t || !at) return 0;
    return t.posts.filter(function (p) { return !p.deleted && p.author !== AI && p.ts > at; }).length;
  }
  function beiSinceText(n) { return n === 1 ? "מאז הסיכום נוספה בדיון הודעה אחת" : "מאז הסיכום נוספו בדיון " + n + " הודעות"; }
  // "להוסיף לדיון": the discussion, with the cursor in its writing box. The box is there a moment after the page is, so it is waited for
  function beiWrite(row) {
    beiGo(row);
    var tries = 0;
    function box() { return ui.thread === row.thread_id ? document.querySelector('#main [id="reply-' + row.thread_id + '"]') : null; }
    (function at() {
      if (!box()) { if (++tries < 40) setTimeout(at, 100); return; }
      setTimeout(function () {
        var el = box(); if (!el) return;
        if (flash.stop) flash.stop();   // the landing on the first unread message lets go
        el.scrollIntoView({ block: "center", behavior: "instant" }); el.focus({ preventScroll: true });
      }, 450);
    })();
  }

  // ---------- the entry in the side bar: only when there is something to show (an approved summary, a waiting offer, or the management) ----------
  function beiShown() { return LIVE && !BEI.off && (beiApproved().length > 0 || beiPending().length > 0 || isAdmin()); }
  function beiSideItem() {
    if (!beiShown()) return null;
    var n = beiApproved().length, w = beiPending().length;
    var own = beiPending().some(function (x) { var t = thread(x.thread_id); return (t && t.author === state.me) || beiInvited(x.thread_id); });
    return h("li", null, h("button", { class: "navitem nav-bei", type: "button", "aria-current": ui.space === "__beirurim" ? "true" : "false",
      title: w ? (own ? "יש סוגיה שמחכה לסיכום שלך" : "יש סוגיות שמחכות לסיכום") : "סוגיות מהדיונים, מסוכמות לפי תחום",
      onclick: function () { beiOpen(null); } },
      icon("shelf"), h("span", { class: "nm", text: "סיכומי סוגיות" }),
      w ? h("span", { class: "ct ct-new", title: w === 1 ? "סוגיה אחת מחכה לסיכום" : w + " סוגיות מחכות לסיכום", text: String(w) })
        : n ? h("span", { class: "ct", title: n === 1 ? "סיכום אחד" : n + " סיכומים", text: String(n) }) : null));
  }

  // ---------- inside the discussion: the offer, the writing of the draft, the draft's editor, and a quiet line where a summary exists ----------
  // atEnd: the offer once more after the last message (Moshe 22.12.2026), for the same readers and in the same words; only the offer stands
  // there. An answer in either place changes the row, so both go
  function beiThreadEl(s, t, atEnd) {
    if (!LIVE || !s || s.kind !== "forum" || (t.kind || "thread") !== "thread" || BEI.off) return null;   // an ordinary discussion has no kind written
    var row = beiRowOf(t.id);
    if (!row) return null;
    var mine = t.author === state.me || isAdmin() || beiInvited(t.id);
    if (atEnd && (row.state !== "offered" || BEI.ai[t.id])) return null;
    if (row.state === "approved") {
      var since = beiSince(row);
      return h("p", { class: "bei-line" }, "הסוגיה הזו סוכמה ב", h("button", { class: "bei-link", type: "button", onclick: function () { beiOpen(t.id); } }, "סיכומי סוגיות"),
        isReadOnly() ? "." : ". אפשר להמשיך לכתוב כאן.",
        mine && !isReadOnly() ? h("span", null, since ? " " + beiSinceText(since) + " · " : " · ", h("button", { class: "bei-link", type: "button", onclick: function () {
          if (!confirm("הסיכום יוסר מ״סיכומי סוגיות״ עד שיאושר שוב. להמשיך?\nכדי לכלול את ההודעות החדשות, לוחצים בעריכה על ״כתיבה מחדש״.")) return;
          beiCall("beirur_withdraw", { p_thread: t.id }, "הסיכום הוסר וחזר לטיוטה").then(function (ok) { if (ok) { BEI.form[t.id] = null; BEI.editing[t.id] = true; beiRefresh(); } });
        } }, "עדכון הסיכום")) : null);
    }
    if (!mine || isReadOnly()) return null;
    var other = t.author !== state.me;   // the management (or Moshe's account) reads another's offer. The words do not say whether the opener was active: the page cannot know it
    if (BEI.ai[t.id] === "work") {
      return h("section", { class: "bei-box", "aria-live": "polite" }, h("span", { class: "bei-kicker", text: "סיכומי סוגיות" }),
        h("p", { class: "bei-q", text: "עוזר AI כותב טיוטה מתוך הדיון…" }), h("p", { class: "bei-note", text: "זה לוקח בדרך כלל עד דקה וחצי. אפשר להמשיך לקרוא." }));
    }
    if (row.state === "offered") {
      return h("section", { class: "bei-box", "aria-label": "סיכומי סוגיות" }, h("span", { class: "bei-kicker", text: "סיכומי סוגיות" }),
        h("p", { class: "bei-q", text: "הדיון שקט כמה ימים, וכתבו בו כמה חברים. לסכם את הסוגיה?" }),
        h("p", { class: "bei-note", text: "עוזר AI יכין טיוטה מתוך מה שנכתב כאן בלבד, בלי פסק, וכל טענה בשם מי שאמר אותה. " + (other ? "את הדיון פתח חבר אחר. אפשר לערוך ולאשר במקומו, ורק אז הסיכום יתפרסם." : "תערוך ותאשר בעצמך, ורק אז הסיכום יתפרסם.") }),
        h("div", { class: "row bei-act" },
          h("button", { class: "btn btn-main sm", type: "button", onclick: function () {
            beiMake(t);
            // pressed at the end of the discussion: the writing is shown at its head, so the page goes there
            var box = atEnd && document.querySelector("#main .bei-box");
            if (box) box.scrollIntoView({ block: "center", behavior: "instant" });
          } }, "כן, להכין טיוטה"),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () {
            beiCall("beirur_decline", { p_thread: t.id }, beiOwn(t) ? "בסדר. לא נציע שוב על הדיון הזה" : "בסדר. ההזמנה הוסרה").then(function (ok) { if (ok) beiRefresh(); });
          } }, "לא לסכם"),
          beiOwn(t) ? [h("span", { class: "spacer" }), beiInviteBtn(t.id)] : null),
        beiOwn(t) ? beiInviteNames(t.id) : null);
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
      else { BEI.editing[t.id] = false; BEI.more[t.id] = false; }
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
    return h("section", { class: "bei-box bei-edit", "aria-label": "עריכת הסיכום" }, h("span", { class: "bei-kicker", text: "סיכומי סוגיות · טיוטה" }),
      h("p", { class: "bei-note", text: "הטיוטה נכתבה בידי עוזר AI מתוך הדיון בלבד. קרא אותה, בדוק שכל טענה רשומה בשם הנכון, תקן מה שצריך, ואשר. בסיכום אין פסק." }),
      field("השאלה", area("question", 2, "השאלה")),
      h("div", { class: "bei-field" }, h("span", { class: "bei-lbl", text: "השיטות שנאמרו" }), methods,
        f.methods.length < 8 ? h("button", { class: "act", type: "button", onclick: function () { f.methods.push({ name: "", text: "" }); renderMain(); } }, "הוספת שיטה") : null),
      field("מקורות שהוזכרו בדיון (שורה לכל מקור)", area("sources", 3, "מקורות")),
      field("לאן הגיע הדיון", area("reached", 4, "לאן הגיע הדיון")),
      h("div", { class: "bei-field" }, h("span", { class: "bei-lbl", text: "התחום" }), beiPick(f.domain, function (id) { f.domain = id; renderMain(); })),
      h("div", { class: "row bei-act" },
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () {
          if (!f.question.trim() || !f.reached.trim()) { toast("חסרות השאלה או לאן הגיע הדיון"); return; }
          beiSave(t, row, f, function () {
            beiCall("beirur_approve", { p_thread: t.id }, "הסיכום פורסם בסיכומי סוגיות").then(function (ok) { if (ok) { BEI.form[t.id] = null; BEI.editing[t.id] = false; beiRefresh(); } });
          });
        } }, "אישור ופרסום"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { beiSave(t, row, f, function () { BEI.form[t.id] = null; BEI.editing[t.id] = false; toast("הטיוטה נשמרה"); beiRefresh(); }); } }, "שמירה וסגירה"),
        h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function () {
          beiSave(t, row, f, function () { BEI.form[t.id] = null; beiMake(t); });
        } }, "כתיבה מחדש"),
        beiOwn(t) ? h("button", { class: "act", type: "button", onclick: function () { beiCancel(t); } }, "ביטול הטיוטה") : null));
  }
  // The draft as it will read on the shelf (level 1): the question, the views, the sources, where it reached. One main action: approve it as it is.
  // "עריכה" opens the fields (level 2); the two rare ones, to write it again or to throw it away, are behind "עוד"
  function beiPreview(t, row) {
    var d = row.data || {}, dom = beiDomain(row.domain);
    return h("section", { class: "bei-box bei-draft", "aria-label": "טיוטת הסיכום" }, h("span", { class: "bei-kicker", text: "סיכומי סוגיות · טיוטה" }),
      h("p", { class: "bei-note", text: "עוזר AI כתב את הטיוטה מתוך הדיון בלבד, בלי פסק. קרא אותה, ובדוק שכל טענה רשומה בשם הנכון. אם היא מדויקת, אשר אותה. אם לא, לחץ ״עריכה״." }),
      h("p", { class: "bei-q bei-pq", text: d.question || "" }),
      h("ol", { class: "bei-meths" }, (d.methods || []).map(function (m) { return h("li", null, h("b", { text: m.name }), h("p", { text: m.text })); })),
      (d.sources || []).length ? h("p", { class: "bei-ps" }, h("span", { class: "bei-h2", text: "מקורות שהוזכרו: " }), (d.sources || []).join(" · ")) : null,
      h("p", { class: "bei-ps" }, h("span", { class: "bei-h2", text: "לאן הגיע הדיון: " }), d.reached || ""),
      h("p", { class: "bei-note", text: "הסיכום יופיע בתחום ״" + dom.name + "״." }),
      h("div", { class: "row bei-act" },
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () {
          beiCall("beirur_approve", { p_thread: t.id }, "הסיכום פורסם בסיכומי סוגיות").then(function (ok) { if (ok) { BEI.form[t.id] = null; BEI.editing[t.id] = false; BEI.more[t.id] = false; beiRefresh(); } });
        } }, "אישור ופרסום"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { BEI.editing[t.id] = true; renderMain(); } }, "עריכה"),
        h("span", { class: "spacer" }),
        BEI.more[t.id] ? [
          h("button", { class: "act", type: "button", onclick: function () { BEI.form[t.id] = null; beiMake(t); } }, "כתיבה מחדש"),
          beiOwn(t) ? h("button", { class: "act", type: "button", onclick: function () { beiCancel(t); } }, "ביטול הטיוטה") : null,
          beiOwn(t) ? beiInviteBtn(t.id) : null]
          : h("button", { class: "act", type: "button", "aria-expanded": "false", onclick: function () { BEI.more[t.id] = true; renderMain(); } }, "עוד")),
      beiOwn(t) && BEI.more[t.id] ? beiInviteNames(t.id) : null);
  }
  // putting an offer down for good is the opener's and the management's; an invited member only takes himself out (update-299)
  function beiOwn(t) { return t.author === state.me || isAdmin(); }
  function beiCancel(t) {
    if (!confirm("לבטל את הטיוטה? לא תוצע שוב על הדיון הזה.")) return;
    beiCall("beirur_decline", { p_thread: t.id }, "הטיוטה בוטלה").then(function (ok) { if (ok) { BEI.form[t.id] = null; BEI.editing[t.id] = false; beiRefresh(); } });
  }
  // the domain, as the site's choices (rule 16א): quiet; the chosen one bold and blue, with a blue line, never filled
  function beiPick(cur, pick) {
    return h("div", { class: "bei-pick", role: "group", "aria-label": "התחום" }, BEI_DOMAINS.map(function (d) {
      return h("button", { type: "button", "aria-pressed": cur === d.id ? "true" : "false", title: d.note, onclick: function () { pick(d.id); } }, d.name);
    }));
  }

  // ---------- the shelf ----------
  // the discussion's title is shown under a question only when it says something else
  function beiSame(d) { var a = String(d.title || "").replace(/[?؟\s]+$/, "").trim(), b = String(d.question || "").replace(/[?؟\s]+$/, "").trim(); return a === b; }
  function beiEntryRow(row) {
    var d = row.data, since = beiSince(row);
    return h("li", null, h("button", { class: "bei-row", type: "button", onclick: function () { beiOpen(row.thread_id); } },
      h("span", { class: "bei-rq", text: d.question }), h("span", { class: "bei-rm", text: [beiSame(d) ? "" : d.title, beiWhen(row.approved_at), since ? (since === 1 ? "הודעה חדשה מאז" : since + " הודעות מאז") : ""].filter(Boolean).join(" · ") })));
  }
  function beiSection(dom, rows) {
    return h("section", { class: "bei-dom" },
      h("h3", { class: "bei-dh", title: dom.note, text: dom.name }),
      rows.length ? h("ul", { class: "bei-list" }, rows.map(beiEntryRow)) : h("p", { class: "bei-empty", text: "עוד אין כאן סיכומים." }));
  }
  // "להזמין לסכם", for the management and the discussion's opener (update-299, 300): a quiet word, and under it the names of those who wrote there
  function beiCanInvite(tid) { var t = thread(tid); return isAdmin() || !!(t && t.author === state.me); }
  function beiInviteBtn(tid) {
    return h("button", { class: "act bei-inv", type: "button", "aria-expanded": BEI.pick[tid] ? "true" : "false", onclick: function () { beiPeople(tid); } }, "להזמין לסכם");
  }
  function beiInviteNames(tid) {
    var names = BEI.pick[tid];
    if (!names) return null;
    if (!names.length) return h("p", { class: "bei-note", text: "אין עוד משתתף שאפשר להזמין." });
    return h("div", { class: "bei-pick", role: "group", "aria-label": "את מי להזמין" }, names.map(function (id) {
      return h("button", { type: "button", onclick: function () {
        beiCall("beirur_invite", { p_thread: tid, p_member: id }, "ההזמנה נשלחה אל " + user(id).name).then(function (ok) { if (ok) { delete BEI.pick[tid]; renderMain(); } });
      } }, user(id).name);
    }));
  }
  // every waiting discussion on its own line, when the member may invite to any of them
  function beiPendList(pend) {
    return h("div", { class: "bei-pend" }, h("p", { text: pend.length === 1 ? "סוגיה אחת מחכה לסיכום:" : pend.length + " סוגיות מחכות לסיכום:" }),
      pend.map(function (x) {
        var t = thread(x.thread_id), may = beiCanInvite(x.thread_id);
        return h("div", { class: "bei-wait" },
          h("button", { class: "bei-link", type: "button", onclick: function () { beiGo(x); } }, (t && t.title) || (x.data && x.data.title) || "הדיון"),
          may ? beiInviteBtn(x.thread_id) : null, may ? beiInviteNames(x.thread_id) : null);
      }));
  }
  function beiPeople(tid) {
    if (BEI.pick[tid]) { delete BEI.pick[tid]; renderMain(); return; }
    window.LADAAT_DB.client.rpc("beirur_candidates", { p_thread: tid }).then(function (r) {
      if (!r || r.error) { toast("לא נטען. נסה שוב בעוד רגע"); return; }
      BEI.pick[tid] = r.data || []; renderMain();
    }, function () { toast("לא נטען. נסה שוב בעוד רגע"); });
  }
  function renderBeirurim() {
    beiLoad();
    var rows = beiApproved(), by = {};
    BEI_DOMAINS.forEach(function (d) { by[d.id] = rows.filter(function (x) { return (x.domain || "machshava") === d.id; }); });
    if (ui.bei) {
      var one = rows.find(function (x) { return x.thread_id === ui.bei; });
      if (one) return renderBeiEntry(one);
      if (BEI.rows) ui.bei = null;
    }
    var pend = beiPending().filter(function (x) { return x.state === "draft" || x.state === "offered"; });
    var body;
    if (!BEI.rows) body = h("p", { class: "legend", text: "טוען…" });
    else if (!rows.length) body = h("div", { class: "bei-none" }, h("p", { text: "עוד אין סיכומים." }),
      h("p", { class: "legend", text: "כשדיון בפורום הפתוח, שכתבו בו כמה חברים, שקט כמה ימים, פותח הדיון מקבל הצעה לסכם אותו. אחרי שהוא מאשר, הסיכום מופיע כאן." }));
    else body = h("div", { class: "bei-shelf" }, BEI_DOMAINS.map(function (d) { return beiSection(d, by[d.id]); }));
    return h("div", { class: "main bei-page" },
      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { go(glanceVisible() ? "__glance" : "__home"); } }, glanceVisible() ? "לבית המדרש במבט" : "לבית המדרש"),
        h("h2", { text: "סיכומי סוגיות" })),
      h("p", { class: "legend bei-intro", text: "סוגיות מהדיונים הפתוחים, אחרי שנרגעו: מה נשאל, מי אמר מה ולאן הגיע הדיון. הסיכום אינו פסק. כל סיכום אושר בידי פותח הדיון, חבר שהוזמן לסכם או הנהלת בית המדרש, והדיון שלו נשאר פתוח לכתיבה." }),
      pend.length ? (pend.some(function (x) { return beiCanInvite(x.thread_id); }) ? beiPendList(pend) : h("p", { class: "bei-pend" }, pend.length === 1 ? "סוגיה אחת מחכה לסיכום: " : pend.length + " סוגיות מחכות לסיכום: ",
        pend.slice(0, 4).map(function (x, i) { var t = thread(x.thread_id); return h("span", null, i ? " · " : "", h("button", { class: "bei-link", type: "button", onclick: function () { beiGo(x); } }, (t && t.title) || (x.data && x.data.title) || "הדיון")); }))) : null,
      body);
  }
  function renderBeiEntry(row) {
    var d = row.data, dom = beiDomain(row.domain), t = thread(row.thread_id), mine = (t && t.author === state.me) || isAdmin() || beiInvited(row.thread_id), since = beiSince(row);
    return h("div", { class: "main bei-page bei-entry" },
      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { beiOpen(null); } }, "לסיכומי הסוגיות")),
      h("span", { class: "bei-kicker", text: dom.name }),
      h("h2", { class: "bei-title", text: d.question }),
      h("p", { class: "bei-from" }, "מתוך הדיון ", h("button", { class: "bei-link", type: "button", onclick: function () { beiGo(row); } }, "״" + d.title + "״"),
        row.approved_at ? " · סוכם ב" + beiWhen(row.approved_at) : ""),
      h("h3", { class: "bei-h", text: "השיטות שנאמרו" }),
      h("ol", { class: "bei-meths" }, (d.methods || []).map(function (m) { return h("li", null, h("b", { text: m.name }), h("p", { text: m.text })); })),
      (d.sources || []).length ? h("div", null, h("h3", { class: "bei-h", text: "מקורות שהוזכרו בדיון" }),
        h("ul", { class: "bei-src" }, d.sources.map(function (x) { return h("li", { text: x }); }))) : null,
      h("h3", { class: "bei-h", text: "לאן הגיע הדיון" }),
      h("p", { class: "bei-reached", text: d.reached }),
      // the summary is not the end of the matter: the way back to writing stands right under "לאן הגיע הדיון"
      isReadOnly() ? null : h("p", { class: "bei-note bei-cont", text: since ? beiSinceText(since) + "." : "הדיון פתוח. יש לך שאלה, קושיה או תשובה? כתוב אותה שם." }),
      h("div", { class: "row bei-foot" },
        isReadOnly() ? null : h("button", { class: "btn btn-main sm", type: "button", onclick: function () { beiWrite(row); } }, "להוסיף לדיון"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { beiGo(row); } }, "לקריאת הדיון"),
        mine ? h("span", { class: "bei-dom-pick" }, h("span", { class: "bei-dn", text: "התחום:" }), beiPick(row.domain || "machshava", function (id) {
          beiCall("beirur_domain", { p_thread: row.thread_id, p_domain: id }, "הסיכום עבר לתחום " + beiDomain(id).name).then(function (ok) { if (ok) beiRefresh(); });
        })) : null),
      h("p", { class: "ai-note bei-ai", text: "טיוטה של עוזר AI מתוך הדיון, ואושרה בידי פותח הדיון, חבר שהוזמן לסכם או הנהלת בית המדרש. זה סיכום של מה שנאמר, לא פסק." }));
  }
  NOTE_ICON.beirur = "shelf";
