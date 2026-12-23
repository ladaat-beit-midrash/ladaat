  // ----- thread as a reply tree -----
  // "המשך עיון" (Moshe 23.11.2026, update-229): a discussion with at least four messages and none for a week gets two open questions at its
  // end, in quiet writing. Written once on the free Gemini and kept (thread_iyun); read only by those who see the discussion. Closed by
  // "הסתרה" for this discussion (prefs.iyunHide), or everywhere by its switch in the personal settings (prefs.off.iyun)
  var iyunData = {};
  function iyunEl(s, t) {
    // only in a discussion of Torah: not in "הפורום של הפורום", where the site itself is discussed (Moshe 29.11.2026: ״בשיח טכני לא אמור
    // להיות המשך עיון״)
    if (!LIVE || !FEATURES.ai || !aiCfg().enabled || !s || s.kind !== "forum" || s.id === "proposals") return null;
    var pref = prefsOf(state.me);
    if ((pref.off || {}).iyun || (pref.iyunHide || {})[t.id]) return null;
    var live = t.posts.filter(function (p) { return !p.deleted && !p.pending && p.author !== AI; });
    if (live.length < 4 || Date.now() - Math.max.apply(null, live.map(function (p) { return p.ts || 0; })) < 7 * DAY) return null;
    var d = iyunData[t.id];
    if (!d) {
      d = iyunData[t.id] = { loading: true };
      window.LADAAT_DB.client.from("thread_iyun").select("questions, n_posts").eq("thread_id", t.id).maybeSingle().then(function (r) {
        var row = r && r.data;
        if (row && row.n_posts === live.length && (row.questions || []).length) { iyunData[t.id] = { qs: row.questions }; if (ui.thread === t.id) renderMain(); return; }
        return window.LADAAT_DB.ai({ action: "iyun", thread: t.id }).then(function (x) { iyunData[t.id] = { qs: (x && x.questions) || [] }; if (ui.thread === t.id) renderMain(); });
      }).catch(function () { iyunData[t.id] = { qs: [] }; });
      return null;
    }
    if (!d.qs || !d.qs.length) return null;
    return h("div", { class: "iyun" },
      h("div", { class: "iy-head" }, h("span", { text: "המשך עיון" }), h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function () {
          (pref.iyunHide = pref.iyunHide || {})[t.id] = 1; save(); renderMain();
          toast("״המשך עיון״ לא יוצג בדיון הזה. אפשר לכבות אותו בכל הדיונים בהגדרות האישיות");
        } }, "הסתרה")),
      d.qs.map(function (q) { return h("p", { text: q }); }));
  }
  function renderThread(s, t) { return quietFirst("t:" + t.id, function () { var was = mentionPlace; mentionPlace = s; try { return renderThreadBody(s, t); } finally { mentionPlace = was; } }); }
  // ״שבעים פנים״ offered by itself (Moshe 15.11.2026): in an open discussion where several members wrote, the light model is asked once whether it
// holds clearly different ways to understand it (the task "faces"; the server keeps the answer, so a discussion is checked once for all). If so, one
// small line offers to lay them side by side (the task "views"), each with its writer. Offered once in a discussion to each member (prefs.facesOffered)
function facesOffer(s, t, posts) {
  if (!LIVE || !FEATURES.ai || !s || !s.public || !aiOn(s) || !aiFeat("faces") || !aiFeat("views") || t.kind === "inspiration" || !sample) return null;
  var V = ui.facesV = ui.facesV || {}, fv = V[t.id];
  if (fv && (fv.text || fv.busy)) return h("div", { class: "faces-auto" }, h("h4", null, "✦ שבעים פנים"),
    fv.busy ? h("p", { class: "legend", text: "מניח את הדרכים זו לצד זו…" }) : bodyEl(fv.text, "mq-views-t"),
    fv.text && !fv.failed ? h("p", { class: "ai-note", text: "התוכן נוצר על ידי AI" }) : null);
  var live = posts.filter(function (p) { return !p.deleted && p.author !== AI; }), who = {};
  live.forEach(function (p) { who[p.author] = 1; });
  if (live.length < 5 || Object.keys(who).length < 3) return null;
  var pr = prefsOf(state.me), seenList = pr.facesOffered || [];
  function material(head) { aiBegin(); return head + t.title + "\n\n" + live.slice(0, 40).map(function (p) { return "— " + aiName(p.author) + ": " + aiText(plain(p.text)).slice(0, 1200); }).join("\n"); }
  function mark() { pr.facesOffered = seenList.concat(t.id).slice(-300); save(); }
  if (!fv) {
    if (seenList.indexOf(t.id) !== -1 || !charge("faces")) return null;
    V[t.id] = { checking: true };
    // the thread goes with it, so the server can mark a discussion of clearly different voices ״שאלות פתוחות״ (settings.ai.openQuestions)
    aiSend([s], false, { post: { thread: t.id } });
    sample.json(material("הדיון: "), { cache: false })
      .then(function (r) { V[t.id] = r && r.distinct === true ? { offer: true } : { no: true }; if (!(r && r.distinct === true)) mark(); },
        function () { refund("faces"); V[t.id] = { no: true }; })
      .then(function () { if (ui.thread === t.id) renderMain(); });
    return null;
  }
  if (!fv.offer) return null;
  return h("div", { class: "faces-offer" },
    h("span", { text: "✦ יש כאן כמה דרכים להבין את זה. להציג אותן זו לצד זו?" }),
    h("button", { class: "act ai-act", type: "button", onclick: function () {
      if (!charge("views")) return;
      mark(); V[t.id] = { busy: true }; renderMain();
      aiSend([s], false);
      sample(material("השאלה: ").slice(0, 58000), { cache: false })
        .then(function (r) { V[t.id] = { text: r.text }; }, function (e) { refund("views"); V[t.id] = { text: aiError(e), failed: true }; })
        .then(function () { renderMain(); });
    } }, "להציג"),
    h("button", { class: "act", type: "button", onclick: function () { mark(); V[t.id] = { no: true }; renderMain(); } }, "לא עכשיו"));
}
function renderThreadBody(s, t) {
    var byId = {}, kids = {}, roots = [];
    var isArticle = t.kind === "article", lead = isArticle ? t.posts[0] : null;
    var posts = isArticle ? t.posts.slice(1) : t.posts;
    posts.forEach(function (p) { byId[p.id] = p; });
    posts.forEach(function (p) {
      if (p.replyTo && byId[p.replyTo]) (kids[p.replyTo] = kids[p.replyTo] || []).push(p);
      else roots.push(p);
    });
    function descendants(id) { return (kids[id] || []).reduce(function (a, c) { return a + 1 + descendants(c.id); }, 0); }
    var key = keyOf(s, t), seen = seenTs(key);
    var newOnes = t.posts.filter(function (p) { return isNew(p, key, seen); });
    function node(p, depth) {
      var el = postEl(s, t, p, byId, { flat: depth > 3, seen: seen, mode: "tree" });
      var ch = kids[p.id];
      if (!ch) return el;
      var n = descendants(p.id), closed = !!ui.collapsed[p.id];
      var toggle = h("button", { class: "subtoggle", type: "button", "aria-expanded": closed ? "false" : "true",
        onclick: function () { ui.collapsed[p.id] = !closed; renderMain(); } },
        (closed ? "▸ " : "▾ ") + (n === 1 ? "תגובה אחת" : n + " תגובות"));
      toggle.title = (closed ? "הצגת התגובות להודעה של " : "קיפול התגובות להודעה של ") + first(p.author);
      if (closed) return [el, toggle];
      if (depth >= 3) return [el].concat(ch.map(function (c) { return node(c, depth + 1); }));
      return [el, toggle, h("div", { class: "kids" }, ch.map(function (c) { return node(c, depth + 1); }))];
    }
    var flow = ui.threadMode === "flow", facesOn = !!t.faces && !isArticle && t.kind !== "inspiration";
    // a long discussion is drawn in windows (threadWindow, in the posts part): its newest pieces, and "הודעות קודמות" above them
    var firstNew = newOnes.slice().sort(function (a, b) { return a.ts - b.ts; })[0];
    var list;
    if (flow) {
      var ord = posts.slice().sort(function (a, b) { return a.ts - b.ts; });
      var wf = threadWindow(t, ord, function () { return 1; }, firstNew ? ord.indexOf(firstNew) : -1, function (p, pid) { return p.id === pid; });
      list = [threadEarlier(t, wf)].concat(ord.slice(wf.start).map(function (p) { return postEl(s, t, p, byId, { flat: true, seen: seen, mode: "flow" }); }));
    } else {
      // the tree: whole branches, by their roots; a message is "held" by the root it hangs from
      var rootOf = {};
      roots.forEach(function (r) { (function mark(p) { rootOf[p.id] = r.id; (kids[p.id] || []).forEach(mark); })(r); });
      var wt = threadWindow(t, roots, function (i) { return 1 + descendants(roots[i].id); },
        firstNew && rootOf[firstNew.id] ? threadIndexOf(roots, function (r, pid) { return rootOf[pid] === r.id; }, firstNew.id) : -1,
        function (r, pid) { return rootOf[pid] === r.id; });
      list = [threadEarlier(t, wt)].concat(roots.slice(wt.start).map(function (p) { return node(p, 0); }));
    }
    // a discussion that began before the member joined: a thin line where "since you joined" starts (update-245, Moshe 26.11.2026)
    var jts = newMember() ? joinedTs() : 0;
    if (jts && t.ts < jts && !t.imported) {
      var cut = list.findIndex(function (el) { var a = el && el.nodeType === 1 ? (/^post-/.test(el.id || "") ? el : el.querySelector && el.querySelector("article[id^=post-]")) : null, q = a && byId[a.id.slice(5)]; return q && q.ts > jts; });
      if (cut > 0) list.splice(cut, 0, h("div", { class: "since-join", role: "separator", text: "מאז שהצטרפת" }));
    }
    var canPin = isAdmin();
    var mineT = t.author === state.me;
    // an inspiration is read under "השראות": its head is the page's own picture with the changing line, and "חזרה" goes back to where the member came from (the page before; the inspirations page when there is none)
    // (Moshe 15.12.2026, ef2ac7a0: "למה נעלם סבב הציטוטים", bb35b382: "שיפתח בעמוד האמיתי של השראות")
    var inspPage = INSP_PAGE && t.kind === "inspiration" && typeof inspHero === "function";
    return h("div", { class: "main" },
      inspPage ? inspHero() : null,
      h("button", { class: "back", type: "button", onclick: function () { if (inspPage && hist.back.length) { goBack(); return; } go.dir = "back"; go(inspPage ? "__insp" : s.id); } , title: inspPage ? "חזרה למקום שממנו הגעת" : "לכל השרשורים ב" + s.name }, "חזרה"),
      // Moshe 12.11.2026: the discussion's name comes first; under it one quiet line, who opened it, when and how many answered,
      // with the thread's tools at its far (left) end
      wanderBar(s, t),
      h("div", { class: "thread-title" },
        h("h2", { text: t.title }),
        behindEl(t),
        t.imported ? h("p", { class: "imp-note", text: t.imported }) : null,
        h("div", { class: "row th-meta" },
          t.pinned ? h("span", { class: "pin-chip", text: "נעוץ" }) : null,
          isArticle ? h("span", { class: "lbl", style: "color:var(--gilt)", text: "מאמר לדיון" }) : null,
          flavorsOf(t).map(function (k) { return h("span", { class: "chip flavor-chip", text: FLAVORS[k] }); }),
          t.faces && !isArticle ? h("span", { class: "chip flavor-chip", text: "שבעים פנים" }) : null,
          h("span", { class: "th-sub" }, isArticle ? null : h("span", { text: "נפתח בידי " + user(t.author).name }),
            h("time", { text: hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(t.ts), title: fullWhen(t.ts) }),
            // the replies: every live message but the opening one (a deleted opening message is not taken off a second time)
            h("span", { text: (function (n) { return n === 0 ? "עוד אין תגובות" : n === 1 ? "תגובה אחת" : n + " תגובות"; })(posts.filter(function (p) { return p !== t.posts[0] && !p.deleted && !p.pending; }).length) })),
          h("span", { class: "spacer" }),
          // light and airy (Moshe): following and saving stay in view; search, "סימון כלא נקרא" and tree or continuous reading
          // wait in "אפשרויות" under ⋯ (the simplification scan, 12.11.2026), deleting last and in calm red
          // ״העתקת הדיון״ and ״מקורות הדיון״ wait under ⋯ too (Moshe 15.12.2026: ״להוריד מהשורה הגלויה״); ״מקורות הדיון״ was there twice
          followBtn(t), typeof wpButton === "function" ? wpButton(t) : null, saveBtn(t, null),
          threadMore(s, t, canPin, facesOn)),
        threadSearch(s, t),
        FEATURES.tags ? tagEditor(t, mineT || isAdmin()) : null,
        chorusPanel(s, t),   // "קול משותף" in a group (below, at the end of this part)
        t.tagSuggest && isAdmin() ? h("p", { class: "legend", text: "הצעה של עוזר AI לתגיות, ממתינה לאישורך בניהול תוכן: " + t.tagSuggest.tags.join(", ") }) : null),
      beiThreadEl(s, t),   // "ספריית הבירורים": the offer to its opener, the draft, or the line where a summary stands (50, update-289)
      lead ? h("article", { class: "article" + (lead.mood ? " mood-on" : "") + (isNew(lead, key, seen) ? " unread" : "") + (chiddushSeal(lead) ? " ch-seal" : ""), id: "post-" + lead.id, "data-post": lead.id },
        h("div", { class: "byline" }, h("button", { class: "av-btn", type: "button", onclick: function () { openProfile(lead.author); } }, avatar(lead.author)),
          h("div", null, nameBtn(lead.author), h("div", { class: "where", text: (user(lead.author).title || "") + " · " + hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(lead.ts)
            + (READ_TIME && isArticle && myPref("readTime") ? " · " + readTime(lead.text) : "") })), chiddushSeal(lead) ? sealTag(lead) : null, moodMark(lead)),
        t.abstract ? h("p", { class: "abstract", text: t.abstract }) : null,
        contentEl(s, t, lead),
        moodFoot(t, lead),
        heartEl(t, lead),
        lead.author === AI ? aiNote() : null,
        actions(s, t, lead), marginEl(t, lead)) : null,
      lead ? ornRule("art-end") : null,   // the article ends as in a sefer, and the discussion begins
      lead ? h("h3", { class: "disc-head", text: "הדיון במאמר" }) : null,
      // the bar of tree or continuous reading and "N הודעות חדשות" is gone: the choice is in ⋯, and the discussion already opens at the first unread message
      threadNav(t),
      facesOn ? facesEl(s, t, posts, byId, seen) : h("div", { class: "posts" }, list),
      facesOn ? null : facesOffer(s, t, posts),
      beiThreadEl(s, t, true),   // the offer to the opener, again after the last message
      iyunEl(s, t),
      relatedEl(s, t),
      composer(s, t)
    );
  }


  // ---------- "קול משותף" (Moshe 15.11.2026): in a member's own group, each one adds one sentence, and one shared answer is woven ----------
  // A discussion in the group's forum whose title begins "קול משותף:" is a round; its first message is the question. The weaving is the AI's
  // task "chorus" (free), with no names; the server writes the answer into the discussion in the AI's name. A private group: only with consent (aiGate).
  // The first draft came from the models' team (cerebras:qwen) and was reviewed.
  var CHORUS_RE = /^קול משותף\s*[:：]\s*/;
  function chorusPanel(s, t) {
    if (!s || s.circle !== s.id || !CHORUS_RE.test(t.title || "")) return null;
    var m = s.members.length;
    // one sentence per member: the first non-deleted, non-AI post after the question
    var seen = {}, sentences = [];
    t.posts.slice(1).forEach(function (p) {
      if (p.deleted || p.author === AI || seen[p.author]) return;
      seen[p.author] = true; sentences.push(p);
    });
    var n = sentences.length;
    var kids = [
      h("p", { class: "chorus-head", text: "קול משותף: כל אחד מהקבוצה מוסיף משפט אחד, ומהמשפטים נארגת תשובה אחת." }),
      h("p", { class: "legend", text: "כתבו " + n + " מתוך " + m + " חברי הקבוצה" })
    ];
    // the member's own sentence: a form to add it, or a note that it is already here
    if (!seen[state.me]) {
      // a draft like every writing box: the page is drawn again while the member writes (a live update), and the words stay
      var did = "chorus-" + t.id, ta = draftInput("textarea", did, "המשפט שלך…", { class: "chorus-in", rows: 2, maxlength: "240" });
      kids.push(h("div", { class: "field", style: "gap:8px" }, ta,
        h("button", { class: "btn sm", type: "button", onclick: function () {
          var text = String(ui.drafts[did] || "").trim();
          if (text.length < 3) { toast("כתוב משפט אחד."); var el = document.getElementById(did); if (el) el.focus(); return; }
          delete ui.drafts[did];
          // the discussion as it is now: the page may have been drawn again from new data since this panel was
          (thread(t.id) || t).posts.push({ id: uid("p"), author: state.me, text: text.slice(0, 240), ts: Date.now(), reactions: {} });
          save(); renderMain(); toast("המשפט שלך נוסף");
        } }, "הוספת המשפט שלי")));
    } else {
      kids.push(h("p", { class: "legend", text: "המשפט שלך כבר כאן. אפשר לערוך אותו כמו כל הודעה." }));
    }
    // the woven answer: the AI's latest non-pending message in this discussion
    var woven = null;
    t.posts.forEach(function (p) { if (p.author === AI && !p.pending) woven = p; });
    // the weave button: at least two sentences, and either no answer yet or a sentence newer than it
    var fresh = woven ? sentences.some(function (p) { return p.ts > woven.ts; }) : true;
    if (FEATURES.ai && n >= 2 && (!woven || fresh)) {
      kids.push(
        h("button", { class: "btn ai sm", type: "button", onclick: function () { chorusWeave(s, t); } },
          woven ? "✦ לארוג מחדש עם המשפטים החדשים" : "✦ לארוג תשובה משותפת"),
        h("p", { class: "legend", text: "המשפטים יישלחו לעוזר החינמי, בלי שמות, והוא יכתוב מהם תשובה אחת בדיון." }));
    }
    return h("section", { class: "chorus" }, kids);
  }
  function chorusWeave(s, t, ok) {
    t = thread(t.id) || t;   // the discussion as it is now
    if (!needSample()) return;
    if (!ok) return aiGate("chorus", [s], function (cs) { chorusWeave(s, t, { consent: cs }); });
    if (!charge("chorus")) return;
    aiBegin();
    // the question plus the members' sentences, no names at all
    var sentences = [];
    var seen = {};
    t.posts.slice(1).forEach(function (p) {
      if (p.deleted || p.author === AI || seen[p.author]) return;
      seen[p.author] = true; sentences.push(p);
    });
    var prompt = "השאלה: " + aiText(plain(t.posts[0].text)) + "\n\nהמשפטים של חברי הקבוצה:\n" +
      sentences.map(function (p) { return "— " + aiText(plain(p.text)); }).join("\n") +
      "\n\nכתוב רק את התשובה המשותפת.";
    var post = { id: uid("p"), author: AI, text: "אורג…", ts: Date.now(), reactions: {}, pending: true, askedBy: state.me };
    aiSend([s], ok.consent, { post: { id: post.id, space: s.id, thread: t.id, replyTo: null } });
    t.posts.push(post);
    render();
    sample(prompt, { cache: false })
      .then(function (res) { post.text = res.text; post.pending = false; save(); render(); toast("התשובה המשותפת נכתבה בדיון"); })
      .catch(function (e) { t.posts = t.posts.filter(function (x) { return x.id !== post.id; }); refund("chorus"); save(); render(); toast(aiError(e)); });
  }
  // a new round from the group's forum: the usual page for a new discussion, its title already begun
  function chorusStartBtn(s) {
    if (!s || s.circle !== s.id || s.kind !== "forum") return null;
    return h("button", { class: "btn quiet sm", type: "button", title: "שאלה אחת, כל חבר מוסיף משפט, ומהמשפטים נארגת תשובה משותפת", onclick: function () {
      ui.drafts["nt-title-" + s.id] = "קול משותף: "; openPublish(s.id, "thread"); toast("כתוב את השאלה. כל חבר בקבוצה יוסיף משפט אחד.");
    } }, "קול משותף חדש");
  }
