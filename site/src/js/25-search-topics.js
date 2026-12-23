  // ---------- topics, search and content management ----------
  function visibleThreads() { return state.threads.filter(function (t) { var s = space(t.spaceId); return s && canSee(s) && !threadHidden(t) && blockLevel(t.author) !== "full"; }); }
  function tagChips(t, onPick) {
    return (t.tags || []).map(function (g) {
      return h("button", { class: "tag-btn", type: "button", onclick: function (e) { e.stopPropagation(); onPick ? onPick(g) : openTopic(g); } }, g);
    });
  }
  function openTopic(g) { ui.tag = g; go("__topics"); }
  // a reply the member started in this discussion and did not send (the "@name " a reply puts in by itself does not count)
  function replyDraftOf(t) {
    var d = String((ui.drafts || {})["reply-" + t.id] || "");
    if (!d.trim()) return false;
    state.users.forEach(function (u) { if (u.name) d = d.split("@" + u.name).join(""); });
    return !!d.replace(/<[^>]*>|&nbsp;/g, " ").trim();
  }
  // who took part: the faces of the first few writers, the opener first, overlapping a little; "+N" for the rest
  function threadPeople(t) {
    var ids = [];
    t.posts.forEach(function (p) { if (!p.deleted && !p.pending && ids.indexOf(p.author) === -1 && blockLevel(p.author) !== "full") ids.push(p.author); });
    if (!ids.length) return null;
    // the AI helper has no circle of its own in the row (a member, 27.11 and 16.12.2026): its square mark stood out; its name stays on the pointer
    var faces = ids.filter(function (id) { return id !== AI; });
    return h("span", { class: "tr-people", title: ids.slice(0, 12).map(function (id) { return user(id).name; }).join(", ") + (ids.length > 12 ? " ועוד" : "") },
      faces.slice(0, 4).map(function (id) { return avatar(id, "sm"); }),
      faces.length > 4 ? h("span", { class: "tr-more", text: "+" + (faces.length - 4) }) : null);
  }
  // a discussion of a private forum shows a small quiet lock, "מנוי סגור" (Moshe 16.12.2026); one of an open forum shows nothing at all
  function isPrivForum(s) { return !!s && s.kind === "forum" && !s.public && !s.fixed; }
  function privMark(s) {
    if (!isPrivForum(s)) return null;
    return h("span", { class: "priv-mark", title: "מנוי סגור" }, icon("lock"), h("span", { class: "priv-tx", text: "מנוי סגור" }));
  }
  // the members of a private forum as small circles (photo or letters, as everywhere), the first few and then "+N"; the member's own face last
  function forumFaces(s, max) {
    var ids = (s.members || []).filter(function (m) { return m !== state.me && blockLevel(m) !== "full"; });
    if (s.members && s.members.indexOf(state.me) !== -1) ids.push(state.me);
    if (!ids.length) return null;
    max = max || 5;
    var shown = ids.length > max ? ids.slice(0, max - 1) : ids, rest = ids.length - shown.length;
    return h("span", { class: "tr-people forum-faces", title: ids.slice(0, 12).map(function (id) { return user(id).name; }).join(", ") + (ids.length > 12 ? " ועוד" : "") },
      shown.map(function (id) { return avatar(id, "sm"); }),
      rest > 0 ? h("span", { class: "tr-more", text: "+" + rest }) : null);
  }
  function threadRow(t, q) {
    var s = space(t.spaceId), n = threadNew(t);
    var lastP = t.posts.filter(function (p) { return !p.deleted; }).slice(-1)[0];
    // the same count as the discussion's own head: deleted messages and ones still on their way are not replies
    var replies = t.posts.filter(function (p, i) { return i > 0 && !p.deleted && !p.pending; }).length;
    return h("li", null, h("div", { class: "thread-row" + (n ? " has-new" : ""), "data-t": t.id, role: "button", tabindex: "0",
      onclick: function () { go(s.id, t.id); }, onkeydown: function (e) { if (e.key === "Enter") go(s.id, t.id); } },
      h("span", { class: "t" },
        h("span", { class: "row", style: "gap:8px" },
          h("span", { class: "kind-chip", text: t.kind === "article" ? "מאמר" : t.kind === "inspiration" ? "השראה" : W("דיון", "חידוש") }),
          t.pinned ? h("span", { class: "pin-chip", text: "נעוץ" }) : null,
          h("b", null, hl(t.title, q)),
          oqMark(t),
          n ? h("span", { class: "new-pill", text: n === 1 ? "הודעה חדשה" : n + " הודעות חדשות" }) : null,
          replyDraftOf(t) ? h("span", { class: "draft-chip", title: "התחלת לכתוב כאן תגובה ועוד לא שלחת אותה", text: "טיוטה שלך" }) : null,
          h("span", { class: "spacer" }),
          threadPeople(t),
          h("span", { class: "counts" },
            h("span", { title: "תגובות" }, icon("msgs"), String(replies)))),
        h("span", { class: "where" }, PRIV_LOOK !== 3 ? privMark(s) : null, (s.public ? "" : spaceTitle(s) + " · ") + "נפתח ע\"י " + user(t.author).name + " · " + ago(t.ts), PRIV_LOOK === 3 ? privMark(s) : null),
        lastP && t.posts.length > 1 ? h("span", { class: "last-msg" },
          h("span", { class: "who", text: "הודעה אחרונה: " + user(lastP.author).name + " · " + ago(lastP.ts) }),
          h("span", { class: "txt", text: snippet(lastP.text, 260) })) : null,
        FEATURES.tags && (t.tags || []).length ? h("span", { class: "tagbar", style: "margin-top:4px" }, tagChips(t)) : null)));
  }
  function countView(t) {
    t.viewedBy = t.viewedBy || [];
    if (t.viewedBy.indexOf(state.me) !== -1) return;
    t.viewedBy.push(state.me); t.views = (t.views || 0) + 1;
    if (LIVE) window.LADAAT_DB.threadViewed(t.id); else save();
  }

  // "עדכנו אותי על דיונים בנושא הזה" (Moshe 12.11.2026): every new discussion in the topic reaches the bell, and the mail at once (update-93.sql)
  function tagFollowBtn(g) {
    var pref = prefsOf(state.me), list = pref.tagFollow || [], on = list.indexOf(g) !== -1;
    return h("button", { class: "act follow-btn", type: "button", "aria-pressed": on ? "true" : "false",
      title: on ? "לא להתריע על דיונים חדשים בנושא הזה" : "התראה בפעמון ובמייל על כל דיון חדש בנושא הזה",
      onclick: function () {
        pref.tagFollow = on ? list.filter(function (x) { return x !== g; }) : list.concat([g]);
        if (!pref.tagFollow.length) delete pref.tagFollow;
        save(); renderMain(); toast(on ? "לא נעדכן אותך על דיונים בנושא ״" + g + "״" : "נעדכן אותך על כל דיון חדש בנושא ״" + g + "״");
      } }, icon("bell"), on ? "במעקב אחר הנושא" : "מעקב אחר הנושא");
  }
  // an empty topic page does not end in nothing (the design scan 13.12.2026, item 4; Moshe approved): the three topics with the most
  // discussions the member may see, in the site's quiet tags. "אחרים" and not "קרובים": an empty topic has no discussion to tell what is near it
  function emptyTopicOthers(g) {
    var n = {}; visibleThreads().forEach(function (t) { (t.tags || []).forEach(function (c) { if (c !== g) n[c] = (n[c] || 0) + 1; }); });
    var top = shownTags().filter(function (c) { return n[c]; }).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 3);
    if (!top.length) return null;
    return h("p", { class: "empty-others" }, "בינתיים, דיונים בנושאים אחרים: ", h("span", { class: "tagbar" }, top.map(function (c) { return h("button", { class: "tag-btn", type: "button", onclick: function () { openTopic(c); } }, c); })));
  }
  function renderTopic() {
    var g = ui.tag;
    // "אחרונים" or "הכי מדוברים" (Moshe 15.11.2026, a member's request): the most talked about has the most messages in the last 30 days,
    // then the most messages of all; the choice stays for the visit
    var byTalk = ui.topicSort === "talk", since30 = Date.now() - 30 * 86400000;
    function talk(t) { var n = 0; t.posts.forEach(function (p) { if (!p.deleted && p.ts >= since30) n++; }); return n; }
    function alive(t) { return t.posts.filter(function (p) { return !p.deleted; }).length; }
    var oq = g === OQ_NAME;
    var list = (oq ? openQThreads() : visibleThreads().filter(function (t) { return (t.tags || []).indexOf(g) !== -1; })).sort(function (a, b) {
      return byTalk ? talk(b) - talk(a) || alive(b) - alive(a) || lastTs(b) - lastTs(a) : lastTs(b) - lastTs(a);
    });
    // the sign-in brings only the discussions of the recent days: the topic's older ones are read now, once, and meanwhile a quiet line waits under the list
    var loading = !oq && LIVE && window.LADAAT_DB && window.LADAAT_DB.loadTopicThreads ? window.LADAAT_DB.loadTopicThreads(g) : false;
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
        h("h2", { text: g }), h("span", { class: "chip pub", text: list.length === 1 ? "שרשור אחד" : list.length + " שרשורים" }),
        h("span", { class: "spacer" }),
        list.length > 1 ? h("div", { class: "seg", role: "group", "aria-label": "סדר הדיונים" }, [["recent", "אחרונים"], ["talk", "הכי מדוברים"]].map(function (x) {
          return h("button", { type: "button", "aria-pressed": (byTalk ? "talk" : "recent") === x[0] ? "true" : "false", onclick: function () { ui.topicSort = x[0]; renderMain(); } }, x[1]);
        })) : null,
        oq ? null : tagFollowBtn(g)),
      h("div", { class: "tagbar" }, shownTags().map(function (c) {
        return h("button", { class: "tag-btn", type: "button", "aria-pressed": c === g ? "true" : "false", onclick: function () { openTopic(c); } }, c);
      })),
      h("div", { class: "panel" }, list.length ? h("ul", { class: "threads" }, list.map(function (t) { return threadRow(t); })) : null,
        loading ? skel(list.length ? 2 : 4) : null,
        list.length || loading ? null : oq ? h("div", { class: "empty", text: "כרגע אין שאלה פתוחה. דיון שכמה חברים כותבים בו והשאלה בו עוד לא הוכרעה יופיע כאן." }) : h("div", { class: "empty empty-act" }, h("p", { text: "עוד אין דיונים בנושא הזה. אפשר לפתוח את הראשון." }),
            h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openPublish("general", "thread"); } }, "פתיחת דיון"),
            emptyTopicOthers(g))));
  }

  // Phase 2b, step 4 (config.js serverSearch): the server searches all the history, under the same reading rules, 50 at a time.
  // Its messages join those the page found itself; one the page does not hold opens through its discussion, which is then read.
  function serverHits(q) {
    // without a connection the search is the page's own, over what is kept in this browser; the server's comes back with the network
    if (!LIVE || !window.LADAAT_DB.serverSearch || q.length < 2 || offlineNow()) return null;
    // the server's answer is kept for the same words a few minutes, and asked again sooner when new messages came in since it was asked
    // (a message written after it would not be among its results)
    if (ui.srv && ui.srv.q === q && (ui.srv.busy || (Date.now() - ui.srv.at < 180000 && newestTs() <= ui.srv.newest))) return ui.srv;
    var box = ui.srv = { q: q, items: null, done: false, busy: true, at: Date.now(), newest: newestTs() };
    more(box);
    return box;
  }
  // the newest message the page holds, in a discussion or a chat (the last of each list is enough: they are kept in order)
  function newestTs() {
    var n = 0;
    state.threads.forEach(function (t) { var p = t.posts[t.posts.length - 1]; if (p && p.ts > n) n = p.ts; });
    state.spaces.forEach(function (s) { var m = s.messages && s.messages[s.messages.length - 1]; if (m && m.ts > n) n = m.ts; });
    return n;
  }
  function more(box) {
    box.busy = true;
    var lastTs = box.items && box.items.length ? box.items[box.items.length - 1].post.ts : null;
    window.LADAAT_DB.searchPosts(box.q, lastTs).then(function (got) {
      box.busy = false;
      if (got == null) { box.failed = true; box.done = true; }
      else if (got.blocked) { box.blocked = true; box.done = true; box.items = box.items || []; }
      else {
        box.items = (box.items || []).concat(got); if (got.length < 50) box.done = true;
        // a message found by the words of its attached file shows which file, and the piece around them (38)
        fileSnippets(got, box.q).then(function () { if (ui.srv === box && ui.space === "__search") renderMain(); });
      }
      if (ui.srv === box && ui.space === "__search") renderMain();
    });
  }
  // a hit in a chat, older than the messages the page holds: the chat is read back to it first, then opened on it
  function openHit(x) {
    var held = !x.t && (space(x.s.id).messages || []).some(function (m) { return m.id === x.p.id; });
    if (x.t || held || !LIVE || !window.LADAAT_DB.loadChatUntil) return go(x.s.id, x.t ? x.t.id : null, x.p.id);
    toast("קוראים את הצ'אט עד ההודעה…");
    window.LADAAT_DB.loadChatUntil(x.s.id, x.p.ts).then(function () { setTimeout(function () { go(x.s.id, null, x.p.id); }, 120); });
  }
  // ---------- search: filters and the order of the results (Moshe, 10.11.2026) ----------
  // A result's score, from every signal the page holds; the weights are here, in one place, to be tuned:
  var SEARCH_RANK = {
    title: 40,        // the words are in the discussion's title
    phrase: 25,       // the query as written, all of it, is in the message
    word: 10,         // each query word found as a whole word, also after Hebrew prefixes (ו, ה, ב, ל, מ, ש, כ and their joins: וה, שב, מה...)
    stem: 6,          // a query word found only without its own joining letters ("הברירה" found as "ברירה"); below word, so the word as written comes first
    part: 3,          // each query word found only inside a longer word
    fresh: 20,        // the newest message: this much now, half after freshDays
    freshDays: 30,
    closeness: 0.3,   // times the "for you" closeness to who wrote it (FOR_YOU: favorites, groups, whom the member answers)
    marks: 2,         // each mark the message got
    marksMax: 20,
    replies: 3,       // each reply it got
    repliesMax: 15,
    activity: 0.5,    // each message in its discussion: a lively discussion rises
    activityMax: 15,
    unread: 8,        // the member has not read it yet
    mine: -5,         // the member's own message sinks a little
    place: 0.2        // times its discussion's "for you" score (FOR_YOU: topics, groups, activity, unread)
  };
  // ideas for later: the member's own topics (FOR_YOU.tag) for the result's tags, a source (מקור) that matches, sinking short messages
  var HEB_PRE = /^[והבלמשכ]{1,3}$/;
  function searchWords(q) { return q.toLowerCase().split(/\s+/).filter(function (w) { return w.length >= 2; }); }
  function wordsOf(text) { return String(text).toLowerCase().split(/[^\u05d0-\u05eaa-z0-9]+/).filter(Boolean); }
  // a query word as written, then without one, two or three joining letters at its front (ו ה ב כ ל מ ש), never shorter than three letters,
  // so "הברירה" also finds "ברירה" and "ושבשבת" finds "שבת", but "שבת" never looks for "בת". The server searches the same forms (update-81.sql)
  function wordForms(w) {
    var out = [w];
    for (var k = 1; k <= 3 && w.length - k >= 3; k++) { if (!/^[והבכלמש]+$/.test(w.slice(0, k))) break; out.push(w.slice(k)); }
    return out;
  }
  function formIn(hay, w) { return wordForms(w).some(function (f) { return hay.indexOf(f) !== -1; }); }
  // whole word, as written (or after Hebrew prefixes in the text): 3; whole word only through a shorter form of the query word: 2;
  // inside another word: 1; not at all: 0
  function wordHit(ws, hay, w) {
    function whole(f) { for (var i = 0; i < ws.length; i++) { var x = ws[i]; if (x === f || (x.length > f.length && x.slice(-f.length) === f && HEB_PRE.test(x.slice(0, x.length - f.length)))) return true; } return false; }
    if (whole(w)) return 3;
    if (wordForms(w).slice(1).some(whole)) return 2;
    return formIn(hay, w) ? 1 : 0;
  }
  function searchFilter(x) {
    var f = ui.sf || {}, now = Date.now();
    if (f.who && x.p.author !== f.who) return false;
    if (f.tag && !(x.t && (x.t.tags || []).indexOf(f.tag) !== -1)) return false;
    if (f.when && x.p.ts < now - { week: 7, month: 31, year: 366 }[f.when] * DAY) return false;
    if (f.where === "forum" && !(x.s.public && x.s.kind !== "chat")) return false;
    if (f.where === "private" && x.s.public) return false;
    if (f.where === "chat" && x.s.kind !== "chat") return false;
    // the state of the discussion (Moshe 15.11.2026): answered by someone other than who opened it, not answered yet, or left as "תיקו"
    if (f.state) {
      if (!x.t) return false;
      // an older discussion found by the server is not on the page yet: it is read, and until then it is not counted as either
      if (!thread(x.t.id)) { stateLoad(x.t.id); return false; }
      var st = threadState(x.t); if (st !== f.state) return false;
    }
    return true;
  }
  function searchScore(x, q, ws) {
    var R = SEARCH_RANK, hay = (plain(x.p.text) + " " + (x.p.sources || []).map(function (y) { return y.ref + " " + y.text; }).join(" ")).toLowerCase(), hw = wordsOf(hay), v = 0;
    if (hay.indexOf(q.toLowerCase()) !== -1) v += R.phrase;
    ws.forEach(function (w) { var k = wordHit(hw, hay, w); v += k === 3 ? R.word : k === 2 ? R.stem : k === 1 ? R.part : 0; });
    if (x.t && x.t.title) { var tl = x.t.title.toLowerCase(); if (ws.every(function (w) { return formIn(tl, w); })) v += R.title; }
    v += R.fresh * Math.pow(0.5, Math.max(0, Date.now() - x.p.ts) / DAY / R.freshDays);
    v += R.closeness * personScore(x.p.author);
    if (x.t && x.t.posts && x.t.posts.length) v += R.place * threadScore(x.t);   // the same "for you" score as the discussion lists
    var marks = 0; Object.keys(x.p.reactions || {}).forEach(function (e) { marks += (x.p.reactions[e] || []).length; });
    v += Math.min(R.marksMax, marks * R.marks);
    var replies = (x.list || []).filter(function (y) { return y.replyTo === x.p.id; }).length;
    v += Math.min(R.repliesMax, replies * R.replies);
    if (x.t) v += Math.min(R.activityMax, (x.list || []).length * R.activity);
    if (isNew(x.p, x.key)) v += R.unread;
    if (x.p.author === state.me) v += R.mine;
    return v;
  }
  var STATE_LOAD = {};
  function stateLoad(id) {
    if (STATE_LOAD[id] || !LIVE || !window.LADAAT_DB.loadThread || Object.keys(STATE_LOAD).length >= 60) return;
    STATE_LOAD[id] = 1; window.LADAAT_DB.loadThread(id);
  }
  function stateWaiting() { return Object.keys(STATE_LOAD).filter(function (id) { return !thread(id) && !(window.LADAAT_DB.threadFailed && window.LADAAT_DB.threadFailed(id)); }).length; }
  function threadState(t) {
    return (t.posts || []).some(function (p) { return !p.deleted && p.author !== t.author && p.author !== AI; }) ? "answered" : "unanswered";
  }
  function searchFilters() {
    var f = ui.sf = ui.sf || {};
    function sel(key, label, opts) {
      var e = h("select", { class: f[key] ? "on" : null, "aria-label": label, onchange: function (ev) { f[key] = ev.target.value || null; renderMain(); } },
        [h("option", { value: "" }, label)].concat(opts.map(function (o) { var op = h("option", { value: o[0] }, o[1]); if (f[key] === o[0]) op.selected = true; return op; })));
      return e;
    }
    var people = state.users.filter(function (u) { return u.id !== AI && !u.removed && !hiddenFromMe(u); }).sort(function (a, b) { return a.name.localeCompare(b.name, "he"); });
    return h("div", { class: "search-filters", style: "display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 4px" },
      sel("who", "כל החברים", people.map(function (u) { return [u.id, u.name]; })),
      sel("tag", "כל הנושאים", shownTags().map(function (g) { return [g, g]; })),
      sel("when", "כל הזמנים", [["week", "השבוע"], ["month", "החודש"], ["year", "השנה"]]),
      sel("where", "בכל מקום", [["forum", "בפורומים הפתוחים"], ["private", "בקבוצות ובשיחות הפרטיות"], ["chat", "בצ'אטים"]]),
      sel("state", "כל הדיונים", [["answered", "דיונים שנענו"], ["unanswered", "דיונים שעוד לא נענו"]]),
      Object.keys(f).some(function (k) { return f[k]; }) ? h("button", { class: "act", type: "button", onclick: function () { ui.sf = {}; renderMain(); } }, "ניקוי הסינון") : null);
  }
  // an empty place: one sentence that explains, and one action (Moshe 12.11.2026)
  function emptyAct(text, label, act) {
    return h("div", { class: "panel empty empty-act" }, h("p", { text: text }), label ? h("button", { class: "btn quiet sm", type: "button", onclick: act }, label) : null);
  }
  // ״✦ חיפוש לפי משמעות״ (Yossi Cohen, bceb33d7; Moshe 15.11.2026): the question in plain words goes to the server (functions/related, kind
  // "search"), which finds the discussions closest in meaning among the places open to all, the message in each that fits best, and one short
  // line on why. Nothing private is searched there: private forums, married-only content and chats stay with the plain search on this page.
  // By a click (it costs the member's own share of the free AI), or by itself once when the plain search found nothing for a whole question
  function smartOn() { return LIVE && FEATURES.ai && aiCfg().enabled !== false && aiFeat("search") && !offlineNow(); }
  function smartRun(q) {
    var box = ui.smart = { q: q, busy: true };
    window.LADAAT_DB.client.functions.invoke("related", { body: { kind: "search", q: q, private: true } }).then(function (r) {
      var d = r && r.data;
      box.busy = false;
      if (!d || r.error || d.error) box.err = (d && d.error) || "failed"; else { box.items = d.results || []; box.ai = !!d.ai; box.note = d.note || ""; }
      if (ui.smart === box && ui.space === "__search") renderMain();
    }, function () { box.busy = false; box.err = "failed"; if (ui.smart === box && ui.space === "__search") renderMain(); });
  }
  function smartPanel(q, nothingElse) {
    if (!smartOn() || q.length < 3) return null;
    var box = ui.smart && ui.smart.q === q ? ui.smart : null;
    if (!box && nothingElse && q.split(/\s+/).filter(Boolean).length >= 3) { smartRun(q); box = ui.smart; }
    var head = h("h4", null, "✦ לפי המשמעות");
    if (!box) return h("div", { class: "panel smart-search" }, head,
      h("p", { class: "legend", text: "החיפוש הרגיל מוצא את המילים עצמן. כאן העוזר מחפש דיונים שעונים על השאלה, גם כשנכתבו במילים אחרות." }),
      h("button", { class: "btn ai sm", type: "button", onclick: function () { smartRun(q); renderMain(); } }, "✦ חיפוש לפי משמעות"));
    if (box.busy) return h("div", { class: "panel smart-search" }, head, h("p", { class: "legend", text: "מחפש דיונים שעונים על השאלה…" }));
    if (box.err) return h("div", { class: "panel smart-search" }, head, h("p", { class: "legend",
      text: box.err === "member" ? "הגעת למכסה היומית שלך של העוזר החינמי. החיפוש הרגיל ממשיך כרגיל." : "החיפוש לפי משמעות לא זמין כרגע. החיפוש הרגיל ממשיך כרגיל." }));
    if (!box.items.length) return h("div", { class: "panel smart-search" }, head,
      h("p", { class: "legend", text: "לא מצאתי בפורומים הפתוחים דיון שעונה על זה. אולי זו שאלה ששווה לפתוח עליה דיון." }));
    return h("div", { class: "panel smart-search" }, head,
      h("ul", { class: "feed" }, box.items.filter(function (x) {
        var t = thread(x.thread_id), sp = quoteSpace(x);
        return !t || !sp || searchFilter({ p: { author: t.author, ts: lastTs(t) }, t: t, s: sp });
      }).map(function (x) {
        var sp = quoteSpace(x);
        return h("li", null, h("button", { class: "feed-row", type: "button", disabled: !sp, onclick: function () { if (sp) go(sp.id, x.thread_id, x.post_id || null); } },
          h("span", { class: "t" }, h("b", { text: x.title }),
            h("span", { class: "where", text: sp ? spaceTitle(sp) : (x.space_name || "") }),
            x.why ? h("span", { class: "body smart-why ai-made", text: x.why }) : null,
            x.excerpt ? h("span", { class: "body", style: "-webkit-line-clamp:2", text: x.excerpt }) : null)));
      })),
      box.ai ? h("p", { class: "ai-note", text: "התוכן נוצר על ידי AI" }) : null);
  }
  // ---------- the search finds options too (Moshe 22.11.2026; Yossi: "חיפוש צריך להביא גם אפשרויות, ולא רק לחפש באתר") ----------
  // The parts of the site, its pages and settings, as the guide describes them (guideGroups, 10): every word of the query in the name or the
  // words of one, in any of its forms. At most six, those with a way to open them first; one without opens the guide. No arrows (Moshe)
  function searchOptions(q, ws) {
    if (q.length < 2 || !ws.length) return [];
    var seen = {}, out = [];
    try { guideGroups().forEach(function (g) { (g[1] || []).forEach(function (it) { if (it && it[0] && !seen[it[0]]) { seen[it[0]] = true; out.push(it); } }); }); } catch (e) { return []; }
    var hit = function (t) { t = String(t || "").toLowerCase(); return ws.every(function (w) { return formIn(t, w); }); };
    return out.filter(function (it) { return hit(it[0] + " " + it[2]); })
      .sort(function (a, b) { return (hit(b[0]) ? 2 : 0) + (b[3] ? 1 : 0) - (hit(a[0]) ? 2 : 0) - (a[3] ? 1 : 0); })
      .slice(0, 6);
  }
  function optionsPanel(list) {
    if (!list.length) return null;
    return h("div", { class: "panel search-opts" }, h("h4", null, "אפשרויות (" + list.length + ")"),
      h("ul", { class: "feed" }, list.map(function (it) {
        return h("li", null, h("button", { class: "feed-row", type: "button", onclick: function () { if (typeof it[3] === "function") it[3](); else go("__guide"); } },
          h("span", { class: "t" }, h("b", { text: it[0] }), h("span", { class: "body", style: "-webkit-line-clamp:2", text: String(it[2] || "") }))));
      })));
  }
  function renderSearch() {
    var q = ui.q.trim(), ql = q.toLowerCase(), ws = searchWords(q);
    var threads = [], posts = [], srv = serverHits(q);
    if (q.length >= 2) {
      // a discussion: its title or a tag holds every word of the query
      visibleThreads().forEach(function (t) {
        var hay = (t.title + " " + (t.tags || []).join(" ")).toLowerCase();
        if (ws.every(function (w) { return formIn(hay, w); }) && searchFilter({ p: { author: t.author, ts: lastTs(t) }, t: t, s: space(t.spaceId) })) threads.push(t);
      });
      // a message: every word of the query is in it (in any order), or in its sources
      allItems().forEach(function (x) {
        if (x.p.deleted) return;
        var hay = (plain(x.p.text) + " " + (x.p.sources || []).map(function (y) { return y.ref + " " + y.text; }).join(" ")).toLowerCase();
        if ((hay.indexOf(ql) !== -1 || ws.every(function (w) { return formIn(hay, w); })) && searchFilter(x)) posts.push(x);
      });
      if (srv && srv.items) {
        var have = {}; posts.forEach(function (x) { have[x.p.id] = true; });
        srv.items.forEach(function (it) {
          var sp = space(it.space); if (!sp || have[it.post.id]) return;
          var t = it.thread ? thread(it.thread) || { id: it.thread, title: "דיון", posts: [] } : null;
          var hit = { p: it.post, s: sp, t: t, key: t ? "t:" + t.id : "s:" + sp.id, list: t ? t.posts : sp.messages || [] };
          if (searchFilter(hit)) posts.push(hit);
          have[it.post.id] = true;
        });
      }
      // the best first (SEARCH_RANK), then the newest
      // what holds every word as written comes before what was found only through a shorter form ("בשבת" before "שבת"), and within each, by the score
      function asWritten(hay) { return ws.every(function (w) { return hay.indexOf(w) !== -1; }) ? 1 : 0; }
      var sc = {}, ex = {}; posts.forEach(function (x) {
        sc[x.p.id] = searchScore(x, q, ws);
        ex[x.p.id] = asWritten((plain(x.p.text) + " " + (x.p.sources || []).map(function (y) { return y.ref + " " + y.text; }).join(" ")).toLowerCase());
      });
      posts.sort(function (a, b) { return ex[b.p.id] - ex[a.p.id] || sc[b.p.id] - sc[a.p.id] || b.p.ts - a.p.ts; });
      var tex = {}; threads.forEach(function (t) { tex[t.id] = asWritten((t.title + " " + (t.tags || []).join(" ")).toLowerCase()); });
      threads.sort(function (a, b) { return tex[b.id] - tex[a.id] || threadScore(b) - threadScore(a); });
    }
    function excerpt(x) {
      if (x.p.fileHit) return "בקובץ: " + x.p.fileHit.name + " · " + x.p.fileHit.snippet;
      var src = (x.p.sources || []).find(function (y) { return (y.ref + " " + y.text).toLowerCase().indexOf(ql) !== -1; });
      var ptxt = plain(x.p.text);
      var text = ptxt.toLowerCase().indexOf(ql) !== -1 ? ptxt : src ? "מקור: " + src.ref + " · " + src.text : ptxt;
      var i = text.toLowerCase().indexOf(ql), start = Math.max(0, i - 60);
      return (start ? "…" : "") + text.slice(start, start + 220);
    }
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
        h("h2", { text: "חיפוש" }), q ? h("span", { class: "chip pub", text: "\"" + q + "\"" }) : null),
      h("form", { class: "search-modal", style: "max-width:520px", onsubmit: function (e) { e.preventDefault(); var v = document.getElementById("search-again").value.trim(); ui.q = v; renderMain(); } },
        (function () { var i = h("input", { id: "search-again", type: "search", placeholder: "חיפוש נוסף", "aria-label": "חיפוש" }); i.value = q; return i; })()),
      q.length >= 2 ? searchFilters() : null,
      q.length >= 2 && ui.sf && ui.sf.state && stateWaiting() ? h("p", { class: "legend", text: "בודק את מצב הדיונים הישנים…" }) : null,
      // the member's filter stopped the search through all the history: said plainly, with what the page found by itself
      q.length >= 2 && offlineNow() ? h("p", { class: "legend search-local", text: "אין חיבור: החיפוש עובר על מה שנשמר במחשב הזה." }) : null,
      srv && srv.blocked ? h("p", { class: "legend", text: "המסנן שלך חסם את החיפוש הזה בכל ההיסטוריה. מוצגות רק התוצאות מההודעות שכבר בדפדפן. אפשר לנסות מילה אחרת." }) : null,
      q.length < 2 ? h("p", { class: "legend", text: "כתוב לפחות שתי אותיות. החיפוש עובר על כותרות, הודעות, מקורות ונושאים, רק במרחבים שאתה חבר בהם." }) : [
        optionsPanel(searchOptions(q, ws)),
        smartPanel(q, !threads.length && !posts.length && !(srv && srv.busy)),
        !threads.length && !posts.length && !(srv && srv.busy) ? emptyAct("לא נמצא דבר עם המילים האלה. אולי זו שאלה ששווה לפתוח עליה דיון.", "פתח דיון בשאלה הזאת", function () {
          var gs = space("general"); if (!gs || !canSee(gs)) return;
          if (!ui.drafts["nt-title-" + gs.id]) ui.drafts["nt-title-" + gs.id] = q.slice(0, 120);
          openPublish(gs.id, "thread");
        }) : null,
        threads.length || posts.length || (srv && srv.busy) ? [
        h("div", { class: "panel" }, h("h4", null, "שרשורים (" + threads.length + ")"),
          threads.length ? h("ul", { class: "threads" }, threads.map(function (t) { return threadRow(t, q); })) : h("div", { class: "empty", text: "אין שרשור שכותרתו או נושאו מתאימים." })),
        h("div", { class: "panel" }, h("h4", null, "הודעות (" + posts.length + ")"),
          posts.length ? h("ul", { class: "feed" }, posts.slice(0, srv ? posts.length : 40).map(function (x) {
            return h("li", null, h("button", { class: "feed-row", type: "button", onclick: function () { openHit(x); } },
              avatar(x.p.author),
              h("span", { class: "t" }, h("b", { text: user(x.p.author).name }),
                h("span", { class: "where", text: (x.t ? x.t.title + " · " : "") + spaceTitle(x.s) + " · " + ago(x.p.ts) }),
                h("span", { class: "body", style: "-webkit-line-clamp:3" }, hl(excerpt(x), q)))));
          })) : h("div", { class: "empty", text: srv && srv.busy ? "מחפשים בכל ההיסטוריה…" : "אין הודעה שכל המילים האלה מופיעות בה." }),
          srv && srv.items && posts.length ? h("div", { style: "padding:6px 16px 12px" },
            srv.busy ? h("span", { class: "legend", text: "מחפשים עוד…" })
              : !srv.done ? h("button", { class: "act", type: "button", onclick: function () { more(srv); renderMain(); } }, "הודעות ישנות יותר")
              : null) : null)
        ] : null
      ]);
  }

  // the management's task, by hand or twice a day by itself; only threads in the open spaces are sent
  function suggestTags(quiet) {
    if (ui.tagging || !needSample() || !aiFeat("tags")) return;
    var todo = state.threads.filter(function (t) { return !(t.tags || []).length && !t.tagSuggest && (space(t.spaceId) || {}).public; }).slice(0, 40);
    if (!todo.length) { if (!quiet) toast("לכל השרשורים בפורומים הפתוחים כבר יש תוויות או הצעה ממתינה"); return; }
    if (!charge("tags")) return;
    aiSend(todo.map(function (t) { return space(t.spaceId); }).filter(function (s, i, a) { return a.indexOf(s) === i; }), false);
    var prompt = "אתה עוזר להנהלה של קהילת לימוד תורני לסווג שרשורים לפי נושאים.\n" +
      "הנושאים האפשריים בלבד: " + state.categories.join(" | ") + "\n" +
      "לכל שרשור בחר אחד עד שלושה נושאים מהרשימה (או רשימה ריקה אם אף אחד לא מתאים), ונמק במשפט קצר.\n" +
      "החזר JSON בלבד: {\"items\":[{\"id\":\"...\",\"tags\":[\"...\"],\"reason\":\"...\"}]}\n\n" +
      todo.map(function (t) { return "### id: " + t.id + "\nכותרת: " + t.title + "\n" + snippet(t.posts.map(function (p) { return p.text; }).join(" "), 900); }).join("\n\n");
    ui.tagging = true; renderMain();
    sample.json(prompt, { cache: false, modelTier: "quick" })
      .then(function (res) {
        var n = 0;
        (res && Array.isArray(res.items) ? res.items : []).forEach(function (it) {
          var t = thread(String(it && it.id || "")); if (!t) return;
          var tags = (Array.isArray(it.tags) ? it.tags : []).map(String).filter(function (g) { return state.categories.indexOf(g) !== -1; });
          if (!tags.length) return;
          t.tagSuggest = { tags: tags, by: AI, reason: String(it.reason || "") }; n++;
        });
        save(); if (!quiet || n) toast(n ? "הוצעו תוויות ל-" + n + " שרשורים. הן ממתינות לאישורך." : "לא נמצאו תוויות מתאימות");
      })
      .catch(function (e) { refund("tags"); if (!quiet) toast(aiError(e)); })
      .then(function () { ui.tagging = false; render(); });
  }

  function renderMod() {
    var reported = allItems().filter(function (x) { return !x.p.deleted && x.p.reports && x.p.reports.length; });
    var pending = state.threads.filter(function (t) { return t.tagSuggest; });
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
        h("h2", { text: "ניהול תוכן" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("div", { class: "panel" }, h("h4", null, "תוויות נושא שממתינות לאישור (" + pending.length + ")"),
        h("p", { class: "sub", text: "תוויות שהציעו הכותבים או עוזר AI. הן מופיעות לציבור רק אחרי אישור." }),
        h("div", { style: "padding:0 16px 10px" }, aiUse("tags", null) ? h("button", { class: "btn quiet sm ai-ask", type: "button", disabled: !!ui.tagging, onclick: function () { suggestTags(false); } },
          ui.tagging ? "מסווג…" : "✦ הצעת תוויות לשרשורים בלי נושא" + (freeAI("tags") ? "" : " (כ-" + price("tags") + " קרדיטים)")) : null),
        pending.length ? h("ul", { class: "guides props", style: "padding:0 16px 16px" }, pending.map(function (t) {
          var opts = state.categories.concat(t.tagSuggest.tags.filter(function (g) { return state.categories.indexOf(g) === -1; }));
          var picks = h("div", { class: "tagbar" }, opts.map(function (c) {
            return h("label", { class: "tag-btn", style: "display:inline-flex;gap:4px;align-items:center" },
              h("input", { type: "checkbox", value: c, checked: t.tagSuggest.tags.indexOf(c) !== -1 }), c, state.categories.indexOf(c) === -1 ? h("span", { class: "new-pill", style: "font-size:.66rem;padding:0 6px", text: "תגית חדשה" }) : null);
          }));
          return h("li", null,
            h("span", { class: "scope", text: (t.tagSuggest.by === AI ? "הצעה של עוזר AI" : "הצעת " + user(t.tagSuggest.by).name) + " · " + spaceTitleNeutral(space(t.spaceId)) }),
            h("b", { text: t.title }),
            t.tagSuggest.reason ? h("small", { text: "למה: " + t.tagSuggest.reason }) : null,
            picks,
            h("div", { class: "row end" },
              h("button", { class: "act", type: "button", onclick: function () { delete t.tagSuggest; save(); render(); } }, icon("close"), "דחייה"),
              h("button", { class: "act", type: "button", onclick: function () {
                t.tags = [].slice.call(picks.querySelectorAll("input:checked")).map(function (i) { return i.value; });
                t.tags.forEach(function (g) { if (state.categories.indexOf(g) === -1) state.categories.push(g); });
                adminLog("אישר תגיות לשרשור ״" + t.title + "״: " + t.tags.join(", ")); delete t.tagSuggest; save(); render(); toast("התוויות אושרו ופורסמו");
              } }, icon("tick"), "אישור ופרסום")));
        })) : h("div", { class: "empty", text: "אין תוויות שממתינות לאישור." })),
      h("div", { class: "panel" }, h("h4", null, "הודעות שדווחו (" + reported.length + ")"),
        reported.length ? h("ul", { class: "feed" }, reported.map(function (x) {
          return h("li", { style: "display:flex;align-items:flex-start" },
            h("button", { class: "feed-row", type: "button", onclick: function () { go(x.s.id, x.t ? x.t.id : null, x.p.id); } },
              avatar(x.p.author),
              h("span", { class: "t" }, h("b", { text: user(x.p.author).name }),
                h("span", { class: "where", text: "דיווחו: " + x.p.reports.map(first).join(", ") + " · " + (x.t ? x.t.title + " · " : "") + spaceTitleNeutral(x.s) }),
                bodyEl(snippet(x.p.text, 200)))),
            h("div", { class: "row", style: "padding:12px 16px;flex-wrap:nowrap" },
              h("button", { class: "act", type: "button", onclick: function () { x.p.reports = []; save(); render(); toast("הדיווח נסגר"); } }, icon("tick"), "השארה"),
              h("button", { class: "act danger", type: "button", onclick: function () {
                x.p.deleted = true; x.p.deletedBy = state.me; x.p.text = ""; x.p.sources = []; x.p.reactions = {}; x.p.reports = [];
                adminLog("הסיר הודעה של " + user(x.p.author).name + " שדווחה" + (x.t ? " בדיון ״" + x.t.title + "״" : "")); save(); render(); toast("ההודעה הוסרה");
              } }, icon("trash"), "הסרה")));
        })) : h("div", { class: "empty", text: "אין דיווחים פתוחים." })),
      h("div", { class: "row" }, h("button", { class: "btn quiet sm", type: "button", onclick: function () { go("__tags"); } }, "עריכת רשימת התגיות"))
    );
  }

