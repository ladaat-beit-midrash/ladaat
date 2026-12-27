  // ---------- the inner circle: a small, fixed group the management picks ----------
  // its members are never marked anywhere; they simply have one more chat, always in their sidebar,
  // and nobody else knows it exists. Only the management sees who is in it.
  function innerSpace() {
    var s = space("inner");
    if (!s) { s = { id: "inner", kind: "chat", public: false, fixed: true, name: "", owner: "", members: [], created: Date.now(), messages: [] }; state.spaces.push(s); }
    s.name = state.innerName || "החברים";
    s.members = state.users.filter(function (u) { return u.inner; }).map(function (u) { return u.id; });
    return s;
  }
  // married members (update-57.sql): the management marks them quietly. The mark is kept where no member can read it, not even their own;
  // whoever is not marked married sees nothing married: not the tag, not the places, not their content, counts or notifications
  var maritalMap = null;
  function renderMaritalAdmin() {
    var head = h("div", { class: "head" },
      h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
      h("h2", { text: "נשואים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" }));
    var legend = h("p", { class: "legend", text: "תוכן שמסומן ״לנשואים״ (תגית, פורום, צ'אט או קבוצה) מגיע רק למי שמסומן כאן כנשוי. מי שלא סומן נחשב לא נשוי, ולא יודע שהאפשרות קיימת. ההנהלה רואה הכול." });
    if (!maritalMap) {
      window.LADAAT_DB.maritalList().then(function (m) { maritalMap = m; if (ui.space === "__marital") renderMain(); }, function () { toast("הרשימה לא נטענה"); });
      return h("div", { class: "main" }, head, legend, h("div", { class: "panel" }, skel(3)));
    }
    function setTo(u, v) {
      var before = u.id in maritalMap ? maritalMap[u.id] : null;
      if (v === null) delete maritalMap[u.id]; else maritalMap[u.id] = v;
      renderMain();
      window.LADAAT_DB.maritalSet(u.id, v).then(function () { toast("נשמר"); }, function () {
        if (before === null) delete maritalMap[u.id]; else maritalMap[u.id] = before; renderMain(); toast("לא נשמר. נסה שוב.");
      });
    }
    return h("div", { class: "main" }, head, legend,
      h("div", { class: "panel" }, h("ul", { class: "inner-admin" }, state.users.filter(function (u) { return !u.admin; }).map(function (u) {
        var cur = u.id in maritalMap ? (maritalMap[u.id] ? "yes" : "no") : "";
        var sel = h("select", { "aria-label": "מצב משפחתי: " + u.name, onchange: function (e) { setTo(u, e.target.value === "yes" ? true : e.target.value === "no" ? false : null); } },
          h("option", { value: "", selected: cur === "" }, "לא סומן"), h("option", { value: "yes", selected: cur === "yes" }, "נשוי"), h("option", { value: "no", selected: cur === "no" }, "לא נשוי"));
        return h("li", null, avatar(u.id, "sm"), h("b", { text: u.name }), u.title ? h("span", { class: "where", text: u.title }) : null, h("span", { class: "spacer" }), sel);
      }))));
  }
  function renderInnerAdmin() {
    var nameIn = h("input", { id: "inner-name", type: "text", value: innerSpace().name, maxlength: "40" });
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "החבורה הפנימית" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "חברים שמסומנים בכוכב מקבלים צ'אט קבוע משותף, שמופיע אצלם בסרגל כמו כל שיחה אחרת, בראש השיחות הפרטיות. הסימון לא מופיע בשום מקום: לא אצל אחרים ולא אצלם. אחרים גם לא יודעים שהצ'אט קיים." }),
      h("div", { class: "panel" },
        h("form", { class: "row", style: "padding:14px 16px", onsubmit: function (e) {
          e.preventDefault(); var v = nameIn.value.trim(); state.innerName = v || null; adminLog("שינה את שם הצ'אט הפנימי ל״" + (v || "החברים") + "״"); save(); render(); toast("השם נשמר");
        } }, h("label", { class: "field", for: "inner-name", style: "flex:1" }, "שם החבורה, כפי שיופיע לחברים בסרגל", nameIn), h("button", { class: "btn btn-main sm", type: "submit" }, "שמירה")),
        h("ul", { class: "inner-admin" }, state.users.map(function (u) {
          return h("li", null,
            h("button", { class: "star-btn" + (u.inner ? " on" : ""), type: "button", "aria-pressed": u.inner ? "true" : "false", "aria-label": (u.inner ? "הוצאה מהחבורה: " : "צירוף לחבורה: ") + u.name,
              onclick: function () { u.inner = !u.inner; innerSpace(); adminLog((u.inner ? "צירף את " : "הוציא את ") + u.name + (u.inner ? " לחבורה הפנימית" : " מהחבורה הפנימית")); save(); render(); toast(u.inner ? u.name + " צורף לחבורה" : u.name + " הוצא מהחבורה"); } }, u.inner ? "★" : "☆"),
            avatar(u.id, "sm"), h("b", { text: u.name }), u.title ? h("span", { class: "where", text: u.title }) : null);
        }))));
  }

  // a sidebar group that folds away under its heading (SIDE_COLLAPSE), so the sidebar stays short (Moshe, 10.11.2026). Every group starts
  // closed and opens from its heading; the open state lives only in memory and is cleared on every move to another page (go), so the
  // groups are closed again on the next page and on the next visit. Never stored. The group holding the page that is open now is open.
  // A closed group shows the total of what is unread inside it beside its heading, so nothing is missed.
  // A group with something unread inside opens by itself, unless the member closed it with their own hand (foldShut, kept for the visit) (Moshe 12.11.2026).
  var foldMem = {}, foldShut = {};
  function foldOpen(key) { return !!foldMem[key]; }
  function foldSave(key, open) { foldMem[key] = open; if (open) delete foldShut[key]; else foldShut[key] = true; }
  // "קראתי לאחרונה" (Moshe 12.11.2026): the last five discussions or articles the member opened, newest first, with the place on the page;
  // kept in this browser only (no server traffic for a scroll)
  function recentKey() { return "lx-recent:" + (state && state.me || ""); }
  function recentList() { try { var a = JSON.parse(localStorage.getItem(recentKey()) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function recentSave(a) { try { localStorage.setItem(recentKey(), JSON.stringify(a.slice(0, 8))); } catch (e) {} }
  function recentTouch(tid, sid) {
    var a = recentList(), old = a.find(function (x) { return x.t === tid; });
    // the place and the title are kept too: the page holds only the last days (smallSignIn), so an older article read through a link is not
    // held after the next sign-in; it stays in the list and opens again by itself (the page reads it when it opens), Moshe's report 18.11.2026
    var t = thread(tid), e = { t: tid, y: old ? old.y : 0, s: t ? t.spaceId : sid || old && old.s, n: t ? t.title : old && old.n };
    recentSave([e].concat(a.filter(function (x) { return x.t !== tid; })));
  }
  // "המשך מאיפה שעצרת" (Moshe 15.11.2026): per discussion, the message the member was reading when they stopped (a message, not a pixel:
  // the page above it can grow), and whether they had reached its end. In this browser only, the last 200 discussions
  function stopKey() { return "lx-stop:" + (state && state.me || ""); }
  function stopAll() { try { var o = JSON.parse(localStorage.getItem(stopKey()) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  // across devices (Moshe 18.11.2026): the stop is also kept in the member's prefs on the server (prefs.stops, the last 60), written when the
  // discussion is left or the window goes to the background; the newer of the two wins, so the computer, another browser and the installed
  // app open at the same place. The read marks it leans on are on the server already
  function stopGet(tid) {
    var r = stopAll()[tid], sv = state && state.me ? (prefsOf(state.me).stops || {})[tid] : null;
    if (sv && sv.p && (!r || !r.p || (sv.ts || 0) > (r.ts || 0))) r = sv;
    return r && r.p ? r : null;
  }
  function stopSave(tid, server) {
    var sc = document.getElementById("scroller"), posts = [].slice.call(document.querySelectorAll("#main .article[data-post], #main .posts .post[data-post]"));
    if (!tid || !sc || !posts.length) return;
    // the message that stands at the reading line (a third of the way down the screen)
    var line = sc.getBoundingClientRect().top + sc.clientHeight * .3, at = posts[0];
    posts.forEach(function (el) { if (el.getBoundingClientRect().top <= line) at = el; });
    var end = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 80 || at === posts[posts.length - 1];
    // and how far into that message the reading line stood (Moshe 15.12.2026: "באותו מקום בגלילה"), so a long message is returned to
    // at the very line, not at its head. Pixels of the message itself: what grows above it does not move them
    var into = Math.max(0, Math.round(line - at.getBoundingClientRect().top));
    var o = stopAll(); o[tid] = { p: at.getAttribute("data-post"), end: end, ts: Date.now() };
    if (into > 0) o[tid].o = into;
    var ks = Object.keys(o);
    if (ks.length > 200) ks.sort(function (a, b) { return (o[a].ts || 0) - (o[b].ts || 0); }).slice(0, ks.length - 200).forEach(function (k) { delete o[k]; });
    try { localStorage.setItem(stopKey(), JSON.stringify(o)); } catch (e) {}
    if (server && state && state.me) {
      var pr = prefsOf(state.me), sv = pr.stops = pr.stops || {}, was = sv[tid];
      if (was && was.p === o[tid].p && was.end === o[tid].end && Math.abs((was.o || 0) - (o[tid].o || 0)) < 40) return;   // nothing new to send
      sv[tid] = o[tid];
      var sk = Object.keys(sv); if (sk.length > 60) sk.sort(function (a, b) { return (sv[a].ts || 0) - (sv[b].ts || 0); }).slice(0, sk.length - 60).forEach(function (k) { delete sv[k]; });
      saveSoon();
    }
  }
  // the quiet word over the message the page came back to: kept in ui.resumeAt, so every drawing of the discussion keeps it (17-forum-posts),
  // until the member moves to another page; put into the page already drawn at once. Since 15.12.2026 (Moshe) a thin gold line across the
  // head of the message, "כאן עצרת" at its start, instead of a pill on the name line. It stands in the message's own top space
  // (position: absolute), so putting it in moves nothing on the page
  function resumeLine() { return h("span", { class: "resume-line", "aria-label": "כאן עצרת" }, h("span", { text: "כאן עצרת" })); }
  function resumeMark(pid, tries) {
    ui.resumeAt = pid;
    var el = document.getElementById("post-" + pid);
    if (el && el.classList.contains("article")) return;   // the opening message: it is the top of the page, under its own title
    if (!el) { if ((tries || 0) < 80 && ui.resumeAt === pid) setTimeout(function () { resumeMark(pid, (tries || 0) + 1); }, 75); return; }
    if (!el.querySelector(":scope > .resume-line")) el.insertBefore(resumeLine(), el.firstChild);
  }
  function recentY(tid, y) { var a = recentList(), x = a.find(function (r) { return r.t === tid; }); if (x && x.y !== y) { x.y = y; recentSave(a); } }
  function recentSection() {
    var cur = ui.thread, list = recentList(), fix = false, rows = list.map(function (r) {
      if (r.t === cur) return null;
      var t = thread(r.t), sid = t ? t.spaceId : r.s, title = t ? t.title : r.n;
      if (t && (r.s !== t.spaceId || r.n !== t.title)) { r.s = t.spaceId; r.n = t.title; fix = true; }   // what it is called, once it is held
      if (t ? visibleThreads().indexOf(t) === -1 : !(sid && title)) return null;   // one not held now: by what was kept when it was read
      var s = space(sid); if (!s || s.kind === "chat" || !canSee(s)) return null;
      return h("li", null, h("button", { class: "navitem recent-item", type: "button", title: title + (t ? " · " + user(t.author).name : ""),
        onclick: function () { go.resume = r.y || 0; go(sid, r.t); } },
        h("span", { class: "nm", text: title })));   // the writer only in the hover title (the simplification scan, 12.11.2026)
    }).filter(Boolean).slice(0, 5);
    if (fix) recentSave(list);
    return rows.length ? foldSection("recent", "קראתי לאחרונה", h("ul", { class: "navlist recent-list" }, rows)) : null;
  }
  function foldSection(key, title, body, forced, extra) {
    var unread = 0;
    if (body && body.querySelectorAll) body.querySelectorAll(".unread-b").forEach(function (b) { unread += parseInt(b.textContent, 10) || 0; });
    var open = forced || foldOpen(key) || (unread > 0 && !foldShut[key]), id = "fold-" + key;
    var sec = h("section", { class: "fold" + (open ? " open" : "") },
      h("h3", null, h("button", { class: "fold-btn", type: "button", "aria-expanded": open ? "true" : "false", "aria-controls": id, onclick: function (e) {
        var now = !sec.classList.contains("open");
        sec.classList.toggle("open", now); e.currentTarget.setAttribute("aria-expanded", now ? "true" : "false"); foldSave(key, now);
      } }, h("span", { class: "chev", "aria-hidden": "true" }), title,
        unread ? h("span", { class: "unread-b fold-unread", title: unread + " הודעות שלא נקראו", text: String(unread) }) : null), extra || null),
      h("div", { class: "fold-body", id: id }, body));
    return sec;
  }
  // the member's groups, the one with the newest message first (in a circle, its forum and its chat together)
  function spaceLastTs(sp) {
    var m = sp.created || 0, c = sp.circle ? circlePartner(sp) : null;
    [sp, c].concat(sp.circle && sp.circle === sp.id ? circleSubs(sp) : []).forEach(function (x) {
      if (!x) return;
      if (x.kind === "chat") (x.messages || []).forEach(function (p) { if (p.ts > m) m = p.ts; });
      else threadsOf(x.id).forEach(function (th) { m = Math.max(m, lastTs(th)); });
    });
    return m;
  }
  function byActivity(list) { return list.map(function (sp) { return [sp, placeScore(sp), spaceLastTs(sp)]; }).sort(function (a, b) { return b[1] - a[1] || b[2] - a[2]; }).map(function (x) { return x[0]; }); }
  function myForumsList() { return state.spaces.filter(function (s) { return s.kind === "forum" && !s.public && !s.circle && canSee(s); }); }
  // the inner circle's chat sits first among the chats, looking like any other (a circle's chat lives under "החבר'ה שלי")
  // the chat with עוזר AI is not one of them (Moshe 24.11.2026): it has its own row and page ("__ai"). withAi: the small chat panel, which lists it too
  function myChatsList(withAi) {
    var inner = innerSpace();
    return (canSee(inner) ? [inner] : []).concat(state.spaces.filter(function (s) { return s.kind === "chat" && !s.public && !s.fixed && !s.circle && canSee(s) && (withAi || !isAiChat(s)); }));
  }
  // all the member's private forums, or all the private chats, as tiles: newest activity first (SIDE_LINKS)
  // the circle of a private talk (Moshe 23.11.2026, from Yossi: "מדוע חלק מהחברים מסומנים בעיגול של השם וחלק לא?"): every talk has one.
  // A talk with one member: that member's own circle, with both letters. A group: a circle in the same language, two rings and a very light
  // paper of its own, the first letters of its name (or of its first two members), and a small sign of two people always at the same place on
  // its rim. The talk with the AI helper: the helper's own sign. "side" is the size in the side bar, "tile" in the list of talks
  function chatSign(s, where) {
    var others = s.members.filter(function (m) { return m !== state.me; });
    if (isAiChat(s) || !others.length) { var ai = avatar(AI); ai.classList.add("chat-sign", "cs-" + where); return ai; }
    if (others.length === 1 && !s.name) { var one = avatar(others[0]); one.classList.add("chat-sign", "cs-" + where); return one; }
    var name = s.name || others.slice(0, 2).map(function (id) { return first(id); }).join(" ");
    var hu = avHue(s.id), g = h("span", { class: "av seal hued chat-sign grp cs-" + where, style: "--av:" + hu + ";--avp:" + (AV_PAPERS[AV_HUES.indexOf(hu)] || "#fbf9f3"),
      "aria-hidden": "true", title: spaceTitle(s) }, h("span", { class: "grp-letters", text: initials(name) }), h("span", { class: "grp-badge" }, icon("people")));
    return g;
  }
  function renderSpaceTiles(kind) {
    var forum = kind === "forum";
    function lastOf(s) {
      if (!forum) return s.messages.length ? s.messages[s.messages.length - 1].ts : s.created || 0;
      return threadsOf(s.id).reduce(function (m, t) { return Math.max(m, lastTs(t)); }, s.created || 0);
    }
    // the chats with unread messages first, then all the rest by their last message (Moshe 24.11.2026)
    // Moshe 18.12.2026 (flag 3632c133): the page shows the groups' forums too (the group itself and the forums opened in it), not only the sidebar
    var mine = forum ? myForumsList().concat(state.spaces.filter(function (s) { return s.kind === "forum" && s.circle && canSee(s); })) : myChatsList();
    var list = mine.slice().sort(function (a, b) { return (forum ? 0 : (spaceNew(b) ? 1 : 0) - (spaceNew(a) ? 1 : 0)) || lastOf(b) - lastOf(a); });
    var add = h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openModal({ kind: kind }); } }, icon("plus"), forum ? "פורום חדש" : "שיחה חדשה");
    function tile(s, inGroup) {
      var n = spaceNew(s), when = lastOf(s), others = s.members.filter(function (m) { return m !== state.me; }), snip, meta;
      if (forum) {
        var ts = threadsOf(s.id), latest = ts.slice().sort(function (a, b) { return lastTs(b) - lastTs(a); })[0];
        snip = latest ? "הדיון האחרון: " + latest.title : "עוד לא נפתח כאן דיון.";
        meta = [s.circle && !inGroup ? (s.circle === s.id ? "קבוצה" : "בקבוצה ״" + ((circleOf(s) || {}).name || "") + "״") : null, s.members.length + " חברים", ts.length + (ts.length === 1 ? " דיון" : " דיונים"), when ? "פעילות אחרונה " + ago(when) : null];
      } else {
        var m = s.messages[s.messages.length - 1];
        snip = !m ? "אין הודעות עדיין." : (m.author === state.me ? "אני" : m.author === AI ? aiCfg().name : first(m.author)) + ": " + (m.deleted ? "ההודעה נמחקה" : isBlocked(m.author) ? "הודעה מחבר שחסמת" : snippet(m.text || "", 90));
        meta = [others.length > 1 ? s.members.length + " משתתפים" : null, m ? ago(m.ts) : null];
      }
      var tileEl = h("button", { class: "sp-tile" + (forum ? " forum-tile" : ""), type: "button", onclick: function () { go(s.id); } },
        // a private forum's preview opens with its members, and its quiet lock (Moshe 16.12.2026)
        forum ? h("span", { class: "sp-faceline" }, forumFaces(s, 6), h("span", { class: "spacer" }), privMark(s)) : null,
        h("span", { class: "sp-top" },
          forum ? h("span", { class: "bell-ic" }, icon("people")) : chatSign(s, "tile"),
          h("span", { class: "sp-name", text: spaceTitle(s) }),
          n ? h("span", { class: "unread-b", title: n + " הודעות שלא נקראו", text: String(n) }) : null),
        h("p", { class: "sp-snip", text: snip }),
        h("span", { class: "sp-meta" }, meta.filter(Boolean).map(function (x) { return h("span", { text: x }); })));
      return h("div", { class: "sp-row" }, tileEl, forum && !(s.circle && s.circle === s.id) ? forumRowMore(s) : null);
    }
    // Moshe 19.12.2026 (flag 7ab545b1, "זה לא מסודר למשבצות לפי קבוצות"): the private forums first, then a block for each group, its name
    // at the head and its own forums and chats under it (the group's forum first). Inside a block the tile does not say "בקבוצה" again
    function forumBlocks(all) {
      var loose = all.filter(function (s) { return !s.circle; }), groups = {}, order = [];
      all.forEach(function (s) { if (!s.circle) return; if (!groups[s.circle]) { groups[s.circle] = []; order.push(s.circle); } groups[s.circle].push(s); });
      return h("div", { class: "sp-blocks" },
        loose.length ? h("div", { class: "sp-grid sp-rows" }, loose.map(tile)) : null,
        order.map(function (c) {
          var xs = groups[c].sort(function (a, b) { return (b.id === c ? 1 : 0) - (a.id === c ? 1 : 0) || lastOf(b) - lastOf(a); }), g = space(c) || xs[0];
          return h("section", { class: "sp-group", "aria-label": "הקבוצה " + (g.name || "") },
            h("div", { class: "sp-group-head" }, h("span", { class: "bell-ic" }, icon("people")), h("h3", { text: g.name || "קבוצה" }),
              h("span", { class: "sp-group-n", text: (g.members || []).length + " חברים" })),
            h("div", { class: "sp-grid sp-rows" }, xs.map(function (x) { return tile(x, true); })));
        }));
    }
    return h("div", { class: "main" },
      h("div", { class: "head" }, h("h2", { text: forum ? "פורומים פרטיים" : "שיחות פרטיות" }), h("span", { class: "spacer" }), add),
      list.length ? h("p", { class: "legend", text: forum ? "כל הפורומים הפרטיים שאתה חבר בהם. רק המוזמנים רואים כל פורום." : "כל השיחות הפרטיות שלך. רק המשתתפים רואים כל שיחה." }) : null,
      list.length ? (forum ? forumBlocks(list) : h("div", { class: "sp-grid sp-rows" }, list.map(tile))) :
        h("div", { class: "sp-empty" },
          h("p", { text: forum ? "עוד אין לך פורום פרטי. פורום פרטי הוא מקום לחבורת לימוד: פותחים אותו ומזמינים אליו את מי שרוצים." : "עוד אין לך שיחות פרטיות. אפשר לפתוח שיחה עם חבר אחד או עם כמה חברים יחד." }),
          h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openModal({ kind: kind }); } }, icon("plus"), forum ? "פתיחת פורום ראשון" : "פתיחת שיחה ראשונה")));
  }
  // a private forum's three dots on the page of all of them (Moshe 24.11.2026): deleting it, for the one who opened it while nobody else has
  // written in it (delete_own_space, update-47), or for the management (the quiet removal, which "שרשורים שנמחקו" can bring back); a window
  // asks first. With nothing to offer, there are no dots
  function forumRowMore(s) {
    var mine = ownSpaceDeletable(s), admin = isAdmin() && !s.fixed;
    if (!mine && !admin) return null;
    var open = ui.spRowMenu === s.id;
    return h("span", { class: "sp-more-wrap" },
      h("button", { class: "sp-more", type: "button", title: "אפשרויות", "aria-label": "אפשרויות לפורום " + s.name, "aria-expanded": open ? "true" : "false",
        onclick: function (e) { e.stopPropagation(); ui.spRowMenu = open ? null : s.id; renderMain(); } }, "⋯"),
      open ? h("div", { class: "sp-menu", role: "menu", onclick: function (e) { e.stopPropagation(); } },
        h("button", { type: "button", role: "menuitem", onclick: function () { ui.spRowMenu = null; go(s.id); } }, "פתיחת הפורום"),
        h("button", { type: "button", role: "menuitem", onclick: function () { ui.spRowMenu = null;
          if (mine) openModal({ kind: "delForum", id: s.id }); else openModal({ kind: "hide", what: "space", id: s.id, title: s.name }); } }, "מחיקת הפורום…")) : null);
  }
  document.addEventListener("click", function () { if (ui && ui.spRowMenu) { ui.spRowMenu = null; renderMain(); } });
  function delForumModal(m) {
    var s = space(m.id);
    if (!s) return h("div", { class: "modal", role: "dialog", "aria-modal": "true" }, h("p", { text: "הפורום כבר לא קיים." }));
    return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "מחיקת הפורום" },
      h("h3", { text: "למחוק את הפורום ״" + s.name + "״?" }),
      h("p", { text: "הפורום וכל מה שנכתב בו יימחקו לכל החברים שבו. אי אפשר להחזיר אותו אחר כך." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn", type: "button", onclick: function () { ui.modal = null; renderModal(); deleteOwnSpace(s); } }, "מחיקת הפורום")));
  }
  // a group heading: with SIDE_LINKS it opens the page of the whole group
  // an empty private place in the sidebar: a quiet invitation (an icon, one line, and the action in the site's blue) that is itself the way in
  // an empty private forum or chat list: one quiet line of text with the action as an inline link (Moshe 10-11.11.2026)
  function sideLine(text, cta, onpick) {
    return h("p", { class: "side-empty-line" }, text + " ", h("button", { class: "side-empty-link", type: "button", onclick: onpick }, cta));
  }
  function sideEmpty(ic, text, cta, onpick) {
    return h("button", { class: "side-empty", type: "button", onclick: onpick },
      h("span", { class: "side-empty-ic", "aria-hidden": "true" }, icon(ic)),
      h("span", { class: "side-empty-t" }, h("span", { text: text }), h("b", { text: cta })));
  }
  // The sign-in reads only the recent days (config recentDays), so a topic whose discussions are all older showed no number, as if it were
  // empty, until it was opened (Yossi 21.11.2026). Its count comes from a light list of every tagged discussion (id, tags, author), read
  // once and again after 10 minutes. The database's rules already left out what this member may not see (places, married-only, closed
  // topics); the member's own filters are applied here, as in visibleThreads (a hidden topic, a fully blocked writer)
  var tagLight = null, tagLightAt = 0, tagLightBusy = false;
  function tagLightList() {
    var db = window.LADAAT_DB;
    if (!LIVE || !db || !db.client || !db.recentDays) return null;
    if (!tagLightBusy && Date.now() - tagLightAt > 10 * 60000 && !offlineNow()) {
      tagLightBusy = true; tagLightAt = Date.now();
      db.client.from("threads").select("id, tags, author").is("deleted_at", null).neq("tags", "{}").order("created_at", { ascending: false }).limit(5000).then(function (r) {
        tagLightBusy = false;
        if (r.error || !Array.isArray(r.data)) return;
        tagLight = r.data.filter(function (t) { return !threadHidden(t) && blockLevel(t.author) !== "full"; });
        renderSide();
      }, function () { tagLightBusy = false; });
    }
    return tagLight;
  }
  function renderSide() {
    var side = document.getElementById("side");
    var myForums = myForumsList(), myChats = myChatsList();

    function item(id, glyph, label, unread, onclick) {
      return h("li", null, h("button", {
        class: "navitem" + (unread ? " has-new" : ""), type: "button", "aria-current": ui.space === id || (id === "__insp" && ui.thread && (thread(ui.thread) || {}).kind === "inspiration") ? "true" : "false",
        onclick: onclick || function () { go(id); }
      }, glyph, h("span", { class: "nm", text: label }), unread ? h("span", { class: "unread-b", "data-ck": "nav:" + id, title: unread + " הודעות שלא נקראו", text: String(unread) }) : null));
    }
    function mark(t) { return h("span", { class: "glyph", "aria-hidden": "true", text: t }); }
    // Moshe 13.11.2026: a group of "החבר'ה שלי" is one row; its name opens the forum (with the forum's own count), and a small quiet
    // speech bubble at the row's end opens the group's chat at once, with the chat's count beside it
    function circleRow(s) {
      var c = circleChat(s), li = item(s.id, icon("people"), s.name, spaceNew(s));
      if (!c || !canSee(c)) return li;
      var n = spaceNew(c);
      li.classList.add("circle-li");
      li.appendChild(h("button", { class: "circle-chat" + (n ? " has-new" : ""), type: "button", "aria-current": ui.space === c.id ? "true" : "false",
        title: "הצ'אט של " + s.name + (n ? " · " + n + " הודעות שלא נקראו" : ""), "aria-label": "הצ'אט של " + s.name, onclick: function () { go(c.id); } },
        icon("chat"), n ? h("span", { class: "cc-n", "data-ck": "nav:" + c.id, text: String(n) }) : null));
      return li;
    }
    // a group with places inside it (update-277, Moshe 17.12.2026): one row that opens; inside it the group's own forum and chat, then the
    // forums and chats opened in it, which this member is in (circleSubs). Closed, the row carries what is unread in all of them. The owner has
    // two small buttons at the end of the list, "פורום חדש" and "צ'אט חדש", which open a place inside this group
    function groupBlock(g) {
      var c = circleChat(g), key = "grp-" + g.id, subs = circleSubs(g);
      // the forums first (the group's own, then the ones opened in it), then the chats
      var places = [g].concat(subs.filter(function (x) { return x.kind === "forum"; }), c && canSee(c) ? [c] : [], subs.filter(function (x) { return x.kind === "chat"; }));
      var here = places.some(function (p) { return p.id === ui.space; }), open = !foldShut[key] && (here || foldOpen(key));
      var total = places.reduce(function (a, p) { return a + (spaceNew(p) || 0); }, 0);
      function toggle() { foldSave(key, !open); renderSide(); }
      return h("li", { class: "grp" + (open ? " open" : "") },
        h("div", { class: "grp-head" },
          h("button", { class: "navitem grp-name" + (total && !open ? " has-new" : ""), type: "button", "aria-current": here && ui.space === g.id ? "true" : "false",
            title: "פתיחת הקבוצה ״" + g.name + "״", onclick: function () { foldSave(key, true); go(g.id); } },
            icon("people"), h("span", { class: "nm", text: g.name }), !open && total ? h("span", { class: "unread-b", title: total + " הודעות שלא נקראו", text: String(total) }) : null),
          h("button", { class: "grp-chev", type: "button", "aria-expanded": open ? "true" : "false", title: open ? "סגירת הקבוצה" : "הצגת הפורומים והצ'אטים של הקבוצה",
            "aria-label": open ? "סגירת הקבוצה ״" + g.name + "״" : "הצגת הפורומים והצ'אטים של ״" + g.name + "״", onclick: toggle }, h("span", { class: "chev", "aria-hidden": "true" }))),
        open ? h("ul", { class: "navlist grp-list" },
          places.map(function (p) { return item(p.id, icon(p.kind === "chat" ? "chat" : "msgs"), p === g ? "הפורום" : p === c ? "הצ'אט" : p.name, spaceNew(p)); }),
          g.owner === state.me ? h("li", { class: "grp-add" },
            h("button", { class: "side-add", type: "button", title: "פתיחת פורום פרטי חדש בתוך הקבוצה", onclick: function () { openModal({ kind: "forum", group: g.id }); } }, icon("plus"), "פורום חדש"),
            h("button", { class: "side-add", type: "button", title: "פתיחת צ'אט פרטי חדש בתוך הקבוצה", onclick: function () { openModal({ kind: "chat", group: g.id }); } }, icon("plus"), "צ'אט חדש")) : null) : null);
    }
    var hb = homeBadge();

    var upcoming = visibleEvents().filter(function (e) { return e.ts >= Date.now() - 3 * 3600000; }).length;
    side.replaceChildren();
    side.classList.add("side-cats");
    // "נושאים": one line, and under it three small quiet words (Moshe 21.12.2026, contact 9da06f40, option ב): the latest messages, all the
    // discussions, and the list of topics (tags) in this same side bar
    function topicsRow() {
      function word(t, title, fn) { return h("button", { class: "topics-word", type: "button", title: title, onclick: fn }, t); }
      return h("li", { class: "topics-row" },
        h("button", { class: "navitem", type: "button", "aria-current": ui.space === "__articles" ? "true" : "false", onclick: function () { go("__articles"); } },
          icon("textlines"), h("span", { class: "nm", text: "נושאים" })),
        h("div", { class: "topics-words" },
          FORUM_RECENT && space("general") ? word("אחרונים", "ההודעות האחרונות מכל הדיונים, החדשה ראשונה", function () { ui.forumRecent = "general"; go("general"); }) : null,
          word("הכול", "כל המאמרים והדיונים", function () { go("__articles"); }),
          FEATURES.tags ? word("לפי תגית", "רשימת הנושאים, בהמשך הסרגל", function () { foldSave("tags", true); renderSide(); var f = document.getElementById("fold-tags"); if (f && f.scrollIntoView) f.scrollIntoView({ block: "center" }); }) : null));
    }
    var mainList = h("ul", { class: "navlist" },
      navOn() ? null : item("__home", icon("home"), H("בית המדרש", "דף הבית"), hb),
      navOn() ? null : item("general", icon("msgs"), H("פורום", "בית המדרש"), spaceNew(space("general"))),
      // every message not read yet, by discussion: the place "סימון כלא נקרא" sends to, always in view (Moshe 12.11.2026)
      item("__unread", icon("unreadDot"), "לא נקראו", unreadAll()),   // unread messages, = "הפורום" + "בית המדרש" in the top bar (the numbers rule)
      topicsRow(),
      INSP_PAGE ? item("__insp", icon("feather"), "השראות") : null,
      glanceVisible() ? item("__glance", icon("eye"), "בית המדרש במבט") : null,
      isAdmin() && FEATURES.admin ? officeChiefRow(item("__admin", icon("gear"), "ניהול", adminPending(), function () { ui.adminPath = []; go("__admin"); })) : null,
      // ועדת רוח האתר (update-99) is not in the side bar (Moshe 15.12.2026, contacts 95f5610a, 841b71e0): its members reach it from the
      // account panel (05, renderMe), the management also from the admin page (26a). guardCheck still runs here, once, to learn who is a member
      (guardCheck(), null),
      // ONE_NAV (a trial): the top bar's places live here instead, so the site has one place for navigation
      [item("__articles", icon("textlines"), W("מאמרים ודיונים", "מאמרים וחידושים")), item("__events", icon("cal"), S("סיומים"))].map(function (li) { li.classList.add("one-nav-only"); return li; }));
    var light = tagLightList();
    var tagList = h("ul", { class: "navlist" }, oqSideItem(), topicsForYou().filter(function (c) { return c !== OQ_NAME; }).map(function (c) {
      // how many discussions the topic holds, always (Moshe 19.11.2026); the ones with new messages make it blue, and the title says how many.
      // The count takes in the topic's older discussions too, which the sign-in does not read (tagLightList)
      var mine = visibleThreads().filter(function (t) { return (t.tags || []).indexOf(c) !== -1; }), n = mine.filter(function (t) { return threadNew(t) > 0; }).length;
      var ids = {}; mine.forEach(function (t) { ids[t.id] = true; });
      (light || []).forEach(function (t) { if ((t.tags || []).indexOf(c) !== -1) ids[t.id] = true; });
      var all = Object.keys(ids);
      return h("li", null, h("button", { class: "navitem", type: "button", "aria-current": ui.space === "__topics" && ui.tag === c ? "true" : "false",
        // resting on the topic starts reading its older discussions, so the page is ready, or nearly, by the click
        onmouseenter: function () { if (LIVE && window.LADAAT_DB && window.LADAAT_DB.loadTopicThreads) window.LADAAT_DB.loadTopicThreads(c); },
        onclick: function () { openTopic(c); } }, mark("·"), h("span", { class: "nm", text: c }), all.length ? h("span", { class: "ct" + (n ? " ct-new" : ""), title: (all.length === 1 ? "דיון אחד" : all.length + " דיונים") + (n ? (n === 1 ? ", באחד מהם הודעות חדשות" : ", ב-" + n + " מהם הודעות חדשות") : ""), text: String(all.length) }) : null));
    }));
    // with HIST_FLOAT the back and forward capsule sits at the top of this panel and stays there while the list scrolls
    var histEl = histNode();
    if (HIST_FLOAT && histEl) histEl.classList.add("side-cat", "cat-top");
    // the panel is one column of closed categories, each with its own colour: the arrows, the spaces, the topics, the private places, the tools
    add(side, [
      HIST_FLOAT && histEl ? histEl : null,
      // the heading only over a list that shows something (with the top bar's places, a member may have nothing here)
      ONE_NAV || mainList.querySelector("li:not(.one-nav-only)") ? h("div", { class: "side-cat cat-spaces" }, h("section", null, h("h3", null, "מרחבים"), mainList), recentSection()) : null,
      h("div", { class: "side-cat cat-private" },
      // "החבר'ה שלי": the member's own permanent groups, each with a forum and a chat; the count joins both
      // "החבר'ה שלי" has no heading of its own any more (Moshe 24.11.2026): each group is one row in the private forums' list below
      // private forums and private chats fold under their headings (closed on every page, see foldSection); "+" stays on the heading,
      // and the page of all of them is the last line inside
      // Moshe 24.11.2026: the words of the heading open the page of all the private forums (a fine line under them on the pointer);
      // the arrow beside them still folds the list open and shut
      // the words are a plain span inside the fold button, not a second control inside it (the cross-model review, 27.11.2026, Moshe: keep
      // the behaviour): a click on them opens the page, anywhere else on the button folds; the keyboard folds, and the page is the last line inside
      foldSection("priv-forums", h("span", { class: "fold-title fold-link", title: "כל הפורומים הפרטיים",
          onclick: function (e) { e.stopPropagation(); go("__forums"); } }, "פורומים פרטיים"),
        h("div", null,
          // the member's groups ("החבר'ה שלי") stand first in the list, one row each, and a click opens the group's chat at once, with its
          // unread count (Moshe 24.11.2026); then the private forums. "קבוצה חדשה" is the quiet last line
          myForums.length || (circlesOn() && myCircles().length)
            ? h("ul", { class: "navlist" },
                circlesOn() ? byActivity(myCircles()).map(groupBlock) : null,
                byActivity(myForums).map(function (s) { return item(s.id, icon("lock"), s.name, spaceNew(s)); }))
            : sideLine("פורום ללימוד משותף, רק עם מי שתזמין.", "פורום חדש", function () { openModal({ kind: "forum" }); }),
          circlesOn() ? h("button", { class: "fold-all", type: "button", title: "קבוצה קבועה משלך, עם פורום וצ'אט", onclick: function () { openModal({ kind: "circle" }); } }, "קבוצה חדשה") : null,
          SIDE_LINKS && myForums.length ? h("button", { class: "fold-all", type: "button", onclick: function () { go("__forums"); } }, "כל הפורומים הפרטיים") : null),
        ui.space === "__forums" || myForums.some(function (s) { return s.id === ui.space; }) || (circlesOn() && myCircles().some(function (s) { var c = circleChat(s); return s.id === ui.space || (c && c.id === ui.space) || circleSubs(s).some(function (x) { return x.id === ui.space; }); })),
        h("button", { class: "side-add", type: "button", title: "פתיחת פורום פרטי חדש", onclick: function () { openModal({ kind: "forum" }); } }, icon("plus"), "פורום חדש")),
      // the private chats are one line here, with how many messages wait unread in all of them (Moshe 24.11.2026: the list grew too long
      // for the side bar); it opens the page of all the chats, where the ones with unread messages stand first. "שיחה חדשה" stays beside it
      (function () {
        var unread = myChats.reduce(function (a, s) { return a + (spaceNew(s) || 0); }, 0), here = ui.space === "__chats" || myChats.some(function (s) { return s.id === ui.space; });
        return h("section", { class: "fold chats-line" + (here ? " here" : "") },
          h("h3", null, h("button", { class: "fold-btn chats-link", type: "button", title: "כל השיחות הפרטיות", "aria-current": here ? "true" : "false", onclick: function () { go("__chats"); } },
              h("span", { class: "fold-title" }, "שיחות פרטיות"),
              unread ? h("span", { class: "unread-b fold-unread", title: unread + " הודעות שלא נקראו", text: String(unread) }) : null),
            h("button", { class: "side-add", type: "button", title: "פתיחת שיחה פרטית חדשה", onclick: function () { openModal({ kind: "chat" }); } }, icon("plus"), "שיחה חדשה")));
      })(),
      // the topics are the last section of the same category as the private places: only the plain hairline between sections
      !FEATURES.tags ? null : SIDE_COLLAPSE ? foldSection("tags", "נושאים", tagList, ui.space === "__topics") : h("section", null, h("h3", null, "נושאים"), tagList)),
      trackSide(),
      h("div", { class: "side-cat cat-tools" },
      h("section", { class: "side-foot" },
        h("ul", { class: "navlist" },
          // עוזר AI (Moshe 24.11.2026): its own page, everything it does, above חברותא; the number is its unread answers in the member's chat with it
          FEATURES.ai ? (function () {
            // its sign here is a thin line, like its neighbours (Moshe 24.11.2026, item 7: "ניצוץ"); everywhere else עוזר AI keeps its own sign
            var room = state.spaces.find(isAiChat), n = room ? spaceNew(room) || 0 : 0, sign = icon("spark");
            return h("li", null, h("button", { class: "navitem nav-ai", type: "button", "aria-current": ui.space === "__ai" || (room && ui.space === room.id) ? "true" : "false", onclick: function () { go("__ai"); } },
              sign, h("span", { class: "nm", text: "עוזר AI" }), n ? h("span", { class: "ct", title: n + " תשובות שלא נקראו", text: String(n) }) : null));
          })() : null,
          beiSideItem(),   // "ספריית הבירורים" (50, update-289): only when there is something on the shelf, or for the management
          h("li", null, h("button", { class: "navitem", type: "button", "aria-current": ui.space === "__chavruta" ? "true" : "false", onclick: function () { go("__chavruta"); } },
            icon("book"), h("span", { class: "nm", text: "חברותא" }), (state.chavruta || []).length ? h("span", { class: "ct", text: String(state.chavruta.length) }) : null)),
          h("li", null, h("button", { class: "navitem", type: "button", "aria-current": ui.space === "__members" ? "true" : "false", onclick: function () { go("__members"); } },
            icon("people"), h("span", { class: "nm", text: "חברי בית המדרש" }), onlineEl(), (function () {
              var n = state.users.filter(function (u) { return u.id !== AI && !u.removed && u.joined && Date.now() - u.joined < 7 * DAY; }).length;
              return n ? h("span", { class: "ct ct-new", title: "הצטרפו בשבוע האחרון", text: n + (n === 1 ? " חדש" : " חדשים") }) : null;
            })())),
          FEATURES.ai ? h("li", null, h("button", { class: "navitem nav-credits", type: "button", "aria-current": ui.space === "__credits" ? "true" : "false", onclick: function () { openCredits(); } },
            icon("star"), h("span", { class: "nm", text: "קרדיטים ל-AI" }), h("span", { class: "ct", text: String(balance()) }))) : null,
          !FEATURES.guide ? null : h("li", null, h("button", { class: "navitem", type: "button", "aria-current": ui.space === "__guide" ? "true" : "false", onclick: function () { go("__guide"); } },
            icon("guide"), h("span", { class: "nm", text: "מדריך לאתר" }))),
          h("li", null, h("button", { class: "navitem", type: "button", onclick: function () { openModal({ kind: "contact" }); } },
            icon("msgs"), h("span", { class: "nm", text: "פנייה להנהלה" }))))),
      // the site's first days only: a quiet link to the demonstration site at the foot of the list; the management turns it off (state.demoLink)
      LIVE && state.demoLink !== false ? h("a", { class: "sw-demo-link", href: "demo.html", target: "_blank", rel: "noopener" }, DEMO_PILL ? icon("eye") : null, "צפייה באתר ההדגמה") : null)
    ]);
  }

  // in a chat only the ✦, its words in the tooltip (Moshe 12.11.2026: less on the screen)
  function aiToggle(iconOnly) {
    return h("button", { class: "ghost ai-toggle", type: "button", "aria-pressed": ui.aiOpen ? "true" : "false",
      title: iconOnly ? "עוזר AI: שאלה על השיחה, סיכום או הסבר" : null, "aria-label": iconOnly ? "עוזר AI" : null,
      onclick: function () { setAiOpen(!ui.aiOpen); } }, iconOnly ? "✦" : "✦ עוזר AI");
  }
  function setAiOpen(v) {
    ui.aiOpen = v;
    try { localStorage.setItem(KEY + ":ai", v ? "1" : "0"); } catch (e) {}
    render();
  }

  function spaceMore(s) {
    var items = [
      s.circle && s.owner === state.me ? h("button", { class: "act", type: "button", onclick: function () { ui.spMore = null; openModal({ kind: "circleMembers" }); } }, icon("people"), s.sub ? (s.kind === "chat" ? "חברי הצ'אט" : "חברי הפורום") : "חברי הקבוצה") : null,
      !s.public && (s.owner === state.me || (isAdmin() && !s.fixed && s.members.indexOf(state.me) !== -1)) ? h("button", { class: "act", type: "button", onclick: function () { ui.spMore = null; openModal({ kind: "invite" }); } }, icon("plus"), s.circle && !s.sub ? "צירוף חברים" : "הזמנת משתתפים") : null,
      // an existing private forum moves into a group (update-277): its owner, and the management
      groupsFor(s).length ? h("button", { class: "act", type: "button", onclick: function () { ui.spMore = null; openModal({ kind: "toGroup", id: s.id }); } }, icon("people"), "העברה לקבוצה…") : null,
      // a private chat can sit in the panel at the side, while the member goes on reading and writing elsewhere
      // deleting the forum: its opener while nobody else has written in it (delete_own_space, update-47), or the management (the quiet removal);
      // a window asks first (delForumModal, or the removal's own window)
      s.kind === "forum" && !s.public && !s.fixed && (ownSpaceDeletable(s) || isAdmin()) ? h("button", { class: "act", type: "button", onclick: function () { ui.spMore = null;
        if (ownSpaceDeletable(s)) openModal({ kind: "delForum", id: s.id }); else openModal({ kind: "hide", what: "space", id: s.id, title: s.name }); } }, icon("trash"), "מחיקת הפורום…") : null,
      s.kind === "chat" && !s.public && FEATURES.chat ? h("button", { class: "act", type: "button", title: "לפתוח את השיחה בחלונית בצד ולהמשיך לגלוש באתר", onclick: function () { ui.spMore = null; dockChat(s); } }, icon("msgs"), "פתיחה בחלונית בצד") : null
    ].filter(Boolean);
    if (!items.length) return null;
    var open = ui.spMore === s.id;
    return h("span", { class: "th-more" },
      h("button", { class: "act th-more-btn sp-more-btn", type: "button", "aria-haspopup": "menu", "aria-expanded": open ? "true" : "false", title: "אפשרויות", "aria-label": "אפשרויות",
        onclick: function (e) { e.stopPropagation(); ui.spMore = open ? null : s.id; renderMain(); } }, icon("more")),
      open ? h("div", { class: "th-menu", role: "menu", "aria-label": "אפשרויות", onkeydown: function (e) { if (e.key === "Escape") { ui.spMore = null; renderMain(); } } }, items) : null);
  }
  function headFor(s) {
    // the general forum has no "פתוח לכל N החברים" chip any more (the simplification scan, 12.11.2026); a private place keeps its count
    var chip = s.public ? null
      : h("span", { class: "chip lock" }, (s.sub ? "בקבוצה ״" + ((circleOf(s) || {}).name || "") + "״ · " + s.members.length + " משתתפים" : s.circle ? "קבוצה · " + s.members.length + " חברים" : "פרטי · " + s.members.length + " משתתפים"));
    var partner = circlePartner(s);
    return h("div", { class: "head" },
      h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "כל המרחבים"),
      s.id === "general" && !ui.thread ? null   // the book panel above already says "בית המדרש"
        // an inspiration opens under "השראות", a link to that page, and not under "בית המדרש" (Moshe 15.12.2026, contact 869330d1)
        : INSP_PAGE && ui.thread && (thread(ui.thread) || {}).kind === "inspiration" ? h("h2", null, h("button", { type: "button", class: "head-link",
          style: "background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer", title: "לכל ההשראות", onclick: function () { go("__insp"); } }, "השראות"))
        : h("h2", { text: spaceTitle(s) }),
      // a circle's forum and chat are two doors of one place: the other door stands right beside the name, as a main button (Moshe 13.11.2026)
      // present, not loud (Moshe 13.11.2026): quiet blue words with a small icon, and the other door's unread count when there is one
      partner && canSee(partner) ? (function (n) { return h("button", { class: "circle-door" + (n ? " has-new" : ""), type: "button", onclick: function () { go(partner.id); },
        title: (partner.kind === "chat" ? "הצ'אט של הקבוצה" : "הפורום של הקבוצה") + (n ? " · " + n + " שלא נקראו" : "") },
        icon(partner.kind === "chat" ? "chat" : "msgs"), h("span", { text: partner.kind === "chat" ? "הצ'אט של הקבוצה" : "הפורום של הקבוצה" }),
        n ? h("span", { class: "cd-n", text: String(n) }) : null); })(spaceNew(partner)) : null,
      chip,
      s.married ? h("span", { class: "chip lock", text: "לנשואים" }) : null,
      !s.public ? avatars(s.members) : null,
      typeof chavTag === "function" ? chavTag(s) : null,   // "חברותא", in the member's own chat with עוזר AI only (23)
      h("span", { class: "spacer" }),
      h("div", { class: "tools" },
        // "נדודים" (to an old discussion, at random) moved to the personal page, beside "כל ההודעות האחרונות" (Moshe 16.12.2026); it no longer stands at the head of the beit midrash
        chorusStartBtn(s),
        aiOn(s) && (aiFeat("ask") || aiFeat("summary")) ? aiToggle(s.kind === "chat") : null,
        // the group's members, adding members, the side panel and deleting the forum wait in one ⋯, the last on the left (Moshe 24.11.2026:
        // the red "מחיקת הפורום" moved inside it; the simplification scan, 12.11.2026)
        spaceMore(s)
      )
    );
  }

  // NATURE_IMAGES: the single map, page -> [file in media/, how, focus]. To swap a picture later, change one line here.
  // how: "band" = a strip above the title, "end" = a closing picture at the bottom, "veil" = a very faint picture behind the page
  var NATURE_IMAGES = true;
  var SCENES = {
    proposals:   ["cont-birds-sea", "band", "50% 70%"],   // הפורום של הפורום
    forum:       ["paint-river", "band", "50% 40%"],      // private forums
    chat:        ["nat-stream", "band", "50% 55%"],       // private chats
    thread:      ["lib-large", "band", "50% 35%"],        // a discussion or an article being read
    insp:        ["lib-reading", "band", "50% 45%"],      // an inspiration being read: the picture of the page "השראות" (inspHero; Moshe 15.12.2026)
    __articles:  ["lib-old", "band", "50% 60%"],          // the articles page
    __events:    ["nat-waterfall", "band", "50% 35%"],    // סיומים
    __chavruta:  ["paint-lake2", "band", "50% 55%"],
    __home:      ["torah", "band", "50% 45%"],            // הדף האישי: the Torah scroll (Moshe 14.12.2026; it stood over בית המדרש, which has the book panel now)
    __guide:     ["cont-birds-sun", "end", "50% 60%"],
    __saved:     ["paint-stream", "end", "50% 55%"],
    __unread:    ["nat-flowers", "end", "50% 70%"],
    __glance:    ["paint-lake", "end", "50% 55%"]
  };
  // MONTHLY_IMAGES (Moshe, 11.11.2026): the same pictures all Hebrew month, a new set the next, so a member remembers a month by its pictures.
  // SCENES above says where each picture sits; each month only changes WHICH picture sits in a slot. Slots not in SCENES (entry pages, home hero, mail, sidebar, beit-midrash entry) are fixed and never change.
  // Two themes: libraries / the Torah (pages of reading) and nature (the quiet pages); every month leans on one mood that fits its season and days.
  var MONTHLY_IMAGES = true;
  var SCENE_MONTH_FORCE = 0;   // 1-13 (Tishri .. Elul; 6 and 7 are the two Adars) to look at another month; 0 = this month
  // THEMES OF THE MONTH (Moshe 11.11.2026): a theme is a taste, not a style. Each theme mixes both worlds (libraries and nature) under one spirit,
  // names which picture sits in which slot, and carries two design lines that belong together: "lib" for the reading pages (general forum, discussions, articles)
  // and "nat" for the quiet pages. A line is only a very small shift of the picture's blue veil (rgb) and the strength of a thin gold hairline under it.
  // The general forum keeps the Torah picture in every theme. Which theme the month gets: see themeNow().
  var LIB_SLOTS = { __home: 1, thread: 1, __articles: 1 };
  var THEMES = {
    light: { name: "אור", months: [1, 3], re: /אור|נר|חנוכה|הארה|זריח|בוקר|גילוי|מאיר|זוהר/g, hero: "light-mist", veil: ["28 44 70", "30 52 74"], gold: [.3, .16],
      slots: { thread: "lib-spiral", __articles: "lib-arch", proposals: "sky-sunrise", chat: "light-mist", __events: "olive-sun", __guide: "light-forest", __saved: "lake-mist", __unread: "nat-blossom", __glance: "nat-peaks", __chavruta: "light-forest2", forum: "nat-lake-pink" } },
    water: { name: "מים חיים", months: [2, 8, 5], re: /מים|נחל|מעיין|גשם|טבילה|שפע|זרם|תהום|ריבוי|פנים|מקווה|מקוה/g, hero: "nat-lake-calm", veil: ["16 36 56", "14 44 64"], gold: [.26, .12],
      slots: { thread: "lib-reading", __articles: "lib-hall", proposals: "cont-birds-sea", chat: "nat-brook", __events: "nat-waterfall", __guide: "nat-stream", __saved: "nat-lake-calm", __unread: "nat-cascade", __glance: "nat-rocks", __chavruta: "paint-lake2", forum: "paint-river" } },
    height: { name: "גבהים", months: [10, 4], re: /הר|סיני|עלי|התעל|מעל|גבוה|גובה|מתן תורה|שבועות|קדוש/g, hero: "paint-lake", veil: ["20 32 58", "26 38 66"], gold: [.28, .14],
      slots: { thread: "lib-grand", __articles: "lib-vault", proposals: "sky-pink", chat: "lake-dusk", __events: "nat-peaks", __guide: "nat-lake-pink", __saved: "nat-lake-calm", __unread: "nat-hills", __glance: "paint-sunset", __chavruta: "lake-mist", forum: "paint-river" } },
    growth: { name: "צמיחה", months: [6, 7, 9], re: /אביב|פריח|צמיח|התחדש|גאולה|שורש|פרי|עץ|זית|תשובה|קמ[יח]/g, hero: "meadow-tree", veil: ["22 38 54", "20 44 56"], gold: [.26, .14],
      slots: { thread: "lib-shelves", __articles: "lib-old", proposals: "olive-sun", chat: "nat-brook", __events: "olive-grove", __guide: "meadow-tree", __saved: "olive-tree", __unread: "paint-lake", __glance: "light-forest2", __chavruta: "paint-stream", forum: "nat-lake-calm" } },
    dusk: { name: "דמדומים", months: [11, 12, 13], re: /תהילים|תפילה|געגוע|ציפור|שקיעה|צדיק ורע|ייסורים|ניסיון|דמעה|צער|אבל|כאב|נחמה|שקט|התבודדות|בכי/g, hero: "sky-sun", veil: ["24 30 54", "28 32 58"], gold: [.3, .18],
      slots: { thread: "lib-dark", __articles: "lib-old", proposals: "cont-birds-sea", chat: "lake-mist", __events: "desert-dusk", __guide: "cont-birds-sun", __saved: "sky-sun", __unread: "cont-birds-mtn", __glance: "nat-sea", __chavruta: "sky-pink", forum: "lake-dusk" } },
    stone: { name: "אבן וירושלים", months: [12, 1], re: /ארץ ישראל|הארץ|ירושלים|כותל|אבני|מקדש|חומה|עיר|אורות הארץ/g, hero: "olive-grove", veil: ["30 36 52", "34 40 56"], gold: [.32, .2],
      slots: { thread: "lib-vault", __articles: "book-old", proposals: "desert-dusk", chat: "nat-stream", __events: "city-wall", __guide: "olive-tree", __saved: "olive-grove", __unread: "cont-birds-sun", __glance: "paint-lake", __chavruta: "paint-lake2", forum: "nat-peaks" } },
    // the themes below take part in the monthly choice like the rest (Moshe 18.11.2026: all 13 stay); a theme given hold: true would be left out of it (THEME_FORCE still shows it)
    blossom: { name: "פריחה ואביב", months: [7, 8], re: /פריח|אביב|שקד|ניצן|פרח|ורד|נטיעה|התעוררות|פסח/g, hero: "orchard-bloom", veil: ["26 42 66", "28 48 70"], gold: [.26, .14],
      slots: { thread: "lib-large", __articles: "lib-spiral", proposals: "bl-almond", chat: "nat-brook", __events: "orchard-bloom", __guide: "bl-pink", __saved: "garden-tree", __unread: "nat-blossom", __glance: "orchard-white", __chavruta: "nat-flowers", forum: "meadow-tree" } },
    forest: { name: "יער וצל ירוק", months: [5, 9], re: /יער|צל|עצים|אילן|ענפ|שורשי|ירוק|סוכה|סוכות|סבך|חורש/g, hero: "forest-path", veil: ["16 38 54", "18 44 56"], gold: [.24, .12],
      slots: { thread: "lib-dark", __articles: "lib-old", proposals: "forest-path", chat: "forest-stream", __events: "light-forest", __guide: "light-forest2", __saved: "nat-brook", __unread: "olive-grove", __glance: "orchard-path", __chavruta: "paint-stream", forum: "nat-hills" } },
    field: { name: "שדות וקציר", months: [9, 10], re: /קציר|שדה|שדות|חיטה|שעור|לחם|עומר|תבואה|זרע|גורן|שבועות/g, hero: "wheat-sunset", veil: ["24 40 58", "26 44 62"], gold: [.3, .18],
      slots: { thread: "lib-shelves", __articles: "book-old", proposals: "wheat-sunset", chat: "nat-stream", __events: "hay-field", __guide: "wheat-hills", __saved: "paint-stream", __unread: "vine-hills", __glance: "meadow-tree", __chavruta: "paint-sunset", forum: "nat-hills" } },
    orchard: { name: "גנים ופרדסים", months: [13, 1, 5], re: /גן|פרדס|פרי|פירות|תאנ|רימון|גפן|כרם|זית|ארבעת המינים|אתרוג|ענבים|בציר/g, hero: "orchard-gold", veil: ["22 40 58", "24 46 62"], gold: [.28, .16],
      slots: { thread: "lib-reading", __articles: "lib-hall", proposals: "orchard-gold", chat: "orchard-path", __events: "vine-mist", __guide: "olive-tree", __saved: "garden-tree", __unread: "olive-grove", __glance: "nat-hills", __chavruta: "olive-sun", forum: "meadow-tree" } },
    snow: { name: "שלג ואור חורף", months: [4, 5], re: /שלג|חורף|קור|לבן|דממה|קרח|כפור|צינה/g, hero: "snow-soft", veil: ["22 36 62", "24 42 68"], gold: [.22, .1],
      slots: { thread: "lib-arch", __articles: "lib-grand", proposals: "winter-lake", chat: "snow-soft", __events: "snow-pines", __guide: "lake-mist", __saved: "sky-sunrise", __unread: "nat-peaks", __glance: "lake-dusk", __chavruta: "paint-lake2", forum: "nat-lake-pink" } },
    sea: { name: "ים וחוף", months: [11, 12, 2], re: /הים|בים|חוף|גלים|שפת הים|אניה|ספינה|מעמקים|נחשול|מפרץ/g, hero: "sea-pale", veil: ["14 36 60", "16 44 68"], gold: [.24, .12],
      slots: { thread: "lib-vault", __articles: "lib-large", proposals: "cont-birds-sea", chat: "sea-pale", __events: "shore-pink", __guide: "nat-sea", __saved: "cliffs-white", __unread: "sky-pink", __glance: "cont-birds-sun", __chavruta: "lake-dusk", forum: "paint-sunset" } },
    desert: { name: "מדבר ושחר", months: [10, 3], re: /מדבר|שחר|חול|חולות|מצדה|סיני|נדודים|ציה|ערבה|צמאון/g, hero: "desert-sun", veil: ["30 38 58", "34 42 62"], gold: [.34, .22],
      slots: { thread: "lib-dark", __articles: "book-old", proposals: "desert-sun", chat: "desert-dune", __events: "city-wall", __guide: "desert-dusk", __saved: "lake-mist", __unread: "sky-sunrise", __glance: "olive-tree", __chavruta: "paint-sunset", forum: "nat-peaks" } }
  };
  // where the best part of each picture is (object-position): found by script (the busiest band of the picture), then corrected by eye
  var FOCAL = { "torah": "50% 55%", "lib-old": "38% 65%", "lib-large": "52% 23%", "lib-grand": "46% 45%", "lib-hall": "50% 27%", "lib-spiral": "44% 62%", "lib-shelves": "50% 62%",
    "paint-river": "51% 31%", "paint-sunset": "43% 54%", "paint-lake": "57% 58%", "paint-lake2": "70% 80%", "paint-stream": "43% 46%", "cont-birds-sun": "49% 54%", "cont-birds-sea": "54% 54%", "cont-birds-mtn": "50% 35%",
    "nat-waterfall": "51% 45%", "nat-waterfall2": "48% 62%", "nat-cascade": "47% 31%", "nat-stream": "44% 45%", "nat-brook": "47% 40%", "nat-rocks": "47% 73%", "nat-lake-pink": "35% 46%", "nat-lake-calm": "53% 54%",
    "nat-peaks": "48% 38%", "nat-hills": "54% 46%", "nat-sea": "48% 50%", "nat-blossom": "45% 40%", "nat-flowers": "52% 70%", "city-wall": "49% 69%", "sky-pink": "49% 40%", "sky-sunrise": "44% 50%", "sky-sun": "53% 50%",
    "light-forest": "50% 35%", "light-forest2": "51% 20%", "light-mist": "43% 65%", "lake-mist": "40% 50%", "lake-dusk": "49% 54%", "meadow-tree": "52% 35%", "olive-sun": "41% 20%", "olive-tree": "55% 62%",
    "olive-grove": "47% 70%", "desert-dusk": "50% 80%",
    "bl-almond": "50% 50%", "bl-white": "57% 46%", "bl-pink": "53% 65%", "orchard-bloom": "44% 65%", "garden-tree": "52% 55%", "forest-path": "53% 55%", "forest-stream": "53% 55%", "wheat-sunset": "49% 38%", "wheat-soft": "47% 70%",
    "wheat-hills": "58% 35%", "hay-field": "49% 62%", "orchard-path": "47% 31%", "orchard-gold": "65% 45%", "orchard-white": "53% 69%", "vine-mist": "42% 38%", "vine-hills": "47% 46%", "snow-soft": "54% 27%", "snow-blue": "54% 65%",
    "snow-pines": "53% 55%", "winter-lake": "48% 46%", "sea-pale": "38% 70%", "shore-pink": "51% 62%", "shore-gold": "48% 62%", "cliffs-white": "37% 50%", "desert-dune": "43% 38%", "desert-soft": "54% 35%", "desert-sun": "48% 65%", "lib-reading": "47% 58%", "lib-dark": "61% 55%", "lib-arch": "47% 55%", "lib-vault": "48% 55%", "book-old": "48% 58%" };
  var THEME_FORCE = "";   // a theme's key to look at it, or to hold the management's choice; "" = chosen by the month (themeNow)
  // the month's text: the latest monthly summary (titles count double) and the names of the open forums; empty until the summary has loaded
  function monthText() {
    var t = "", b = "";
    try {
      var row = (MONTHLY.list || []).filter(function (x) { return x && !x.hidden && x.data; })[0];
      if (row) {
        var d = row.data;
        (d.topics || []).concat(d.faith || []).forEach(function (x) { t += " " + (x.title || ""); b += " " + (x.summary || ""); });
        b += " " + (d.intro || "");
      }
      state.spaces.forEach(function (s) { if (s.public && s.name) t += " " + s.name; });
    } catch (e) { }
    return { title: t, body: b, sig: String(t.length) + ":" + String(b.length) };
  }
  var themeCache = null;
  function themeNow() {
    var m = hebMonthNo(), tx = monthText(), sig = THEME_FORCE + "|" + m + "|" + tx.sig;
    if (themeCache && themeCache.sig === sig) return themeCache.key;
    var best = null, bs = -1;
    Object.keys(THEMES).forEach(function (k) {
      var t = THEMES[k], n = t.months.indexOf(m) >= 0 ? 2.5 : 0;
      if (t.hold) return;   // not approved yet
      n += 1.6 * Math.sqrt(2 * (tx.title.match(t.re) || []).length + (tx.body.match(t.re) || []).length);   // the root, so one loud subject does not drown the season
      if (n > bs) { bs = n; best = k; }
    });
    var key = THEME_FORCE && THEMES[THEME_FORCE] ? THEME_FORCE : best || "water";
    if (themeCache && themeCache.key !== key) sceneBoxes = {};   // the month's theme changed (the summary arrived): the pictures are made again
    themeCache = { sig: sig, key: key };
    // the floating chat's glass (GLASS) reads the month's picture from here
    document.documentElement.style.setProperty("--theme-img", 'url("' + mediaUrl(THEMES[key].hero, 1) + '")');
    return key;
  }
