  // ---------- "ספר פתוח" and "קיר בית המדרש" (Moshe approved, 15.11.2026) ----------

  // "ספר פתוח", a member's own choice in the personal settings (prefs.openBook, class sw-openbook on <html>): a discussion or an article
  // read like a page of a sefer, the words on one side and, facing them, their margin: the sources the writer attached and the notes
  // written on words in the text. A note and its words are linked: the pointer on either lights both, a click on one brings the other into view.
  // Only messages that have a source or a note take a margin; the rest read as before. Nothing is stored and nothing is fetched: it reads the page.
  function obDecorate() {
    if (!document.documentElement.classList.contains("sw-openbook")) return;
    var main = document.getElementById("main"); if (!main) return;
    main.querySelectorAll(".post:not([data-ob]), .article:not([data-ob])").forEach(function (post) {
      post.setAttribute("data-ob", "1");
      if (post.closest(".chat-panel, .dock-panel")) return;
      var body = post.querySelector(".body"); if (!body) return;
      var srcs = [].slice.call(post.querySelectorAll(".src")).filter(function (x) { return !x.closest(".ob-margin") && x.closest(".post, .article") === post; });
      var notes = [].slice.call(body.querySelectorAll(".note-m[data-note]"));
      if (!srcs.length && !notes.length) return;
      var holder = (srcs[0] && srcs[0].parentElement) || body.parentElement;
      var margin = h("aside", { class: "ob-margin", "aria-label": "שולי הדף: מקורות והערות" });
      notes.forEach(function (n, i) {
        var k = i + 1;
        n.setAttribute("data-ob-n", k); n.setAttribute("data-ob-l", hebNum(k).replace(/[׳״'"]/g, ""));
        var entry = h("button", { class: "ob-note", type: "button", "data-ob-n": k, title: "אל המילים בהודעה" },
          h("span", { class: "ob-num", text: hebNum(k) }),
          h("span", { class: "ob-words", text: n.textContent }),
          h("span", { class: "ob-text", text: n.getAttribute("data-note") }));
        function hot(on) { n.classList.toggle("ob-hot", on); entry.classList.toggle("ob-hot", on); }
        [n, entry].forEach(function (el) { el.addEventListener("mouseenter", function () { hot(true); }); el.addEventListener("mouseleave", function () { hot(false); }); });
        entry.addEventListener("click", function () { n.scrollIntoView({ block: "center", behavior: STILL ? "auto" : "smooth" }); hot(true); setTimeout(function () { hot(false); }, 1400); });
        n.addEventListener("click", function () { entry.scrollIntoView({ block: "nearest", behavior: STILL ? "auto" : "smooth" }); hot(true); setTimeout(function () { hot(false); }, 1400); });
        margin.appendChild(entry);
      });
      if (srcs.length) {
        margin.appendChild(h("div", { class: "ob-h", text: srcs.length === 1 ? "המקור" : "המקורות" }));
        srcs.forEach(function (x) { margin.appendChild(x); });
      }
      holder.classList.add("ob-page");
      holder.appendChild(margin);
    });
  }
  var obQueued = false;
  function obSoon() { if (obQueued) return; obQueued = true; requestAnimationFrame(function () { obQueued = false; obDecorate(); }); }
  (function obWatch() {
    var main = document.getElementById("main");
    if (!main || !window.MutationObserver) return;
    new MutationObserver(obSoon).observe(main, { childList: true, subtree: true });
    obSoon();
  })();

  // "קיר בית המדרש", an option inside "בית המדרש במבט": the words being written in the open forums rise slowly and fade, like the hum of a
  // full beit midrash. Only what every member may read: open forums, never a private forum or a chat; a thread for married members only
  // reaches only married members (visibleThreads and canSee decide, as everywhere). Hidden text (||...||) never shows; the AI does not speak here.
  // The newest words (the last hour) come up more often. One wall for the page: it is kept between redraws, so the words do not start over.
  // Moshe 19.11.2026: fewer words at once, more room, and layers of depth: a near line large and clear, a far one small and faint, slower;
  // a line may pass behind another, on purpose. A new line keeps away from where the last ones rose
  var WALL_EVERY = 3400, WALL_DAYS = 30, WALL_MAX = 6, wallSpots = [];
  var wallBox = null, wallTimer = null, wallLast = {};
  // a quiet month falls back to the latest lines of any age (the same rules of who may read them)
  function wallPool(any) {
    var since = any ? 0 : Date.now() - WALL_DAYS * 86400000, out = [];
    visibleThreads().forEach(function (t) {
      var s = space(t.spaceId);
      if (!s || !s.public || s.kind === "chat" || !canSee(s)) return;
      (t.posts || []).forEach(function (p) {
        if (!p || p.deleted || p.pending || p.author === AI || p.ts < since || blockLevel(p.author) === "full") return;
        var txt = plain(String(p.text || "").replace(/\|\|[\s\S]*?\|\|/g, " ")).replace(/https?:\/\/\S+/g, " ").replace(/@\S+/g, " ").replace(/\s+/g, " ").trim();
        txt.split(/(?<=[.!?:;])\s+|\n+|\s[-–]\s/).forEach(function (seg) {
          var w = seg.trim().split(" ").filter(Boolean);
          if (w.length < 3) return;
          if (w.length > 11) w = w.slice(0, 9).concat("…");
          out.push({ text: w.join(" "), author: p.author, ts: p.ts, id: p.id + ":" + seg.length });
        });
      });
    });
    out.sort(function (a, b) { return b.ts - a.ts; });
    return out.length || any ? out.slice(0, 400) : wallPool(true);
  }
  function wallPick(pool) {
    if (!pool.length) return null;
    var fresh = pool.filter(function (x) { return Date.now() - x.ts < 3600000 && !wallLast[x.id]; });
    var from = fresh.length && Math.random() < .6 ? fresh : pool.slice(0, 160);
    for (var i = 0; i < 6; i++) { var x = from[Math.floor(Math.random() * from.length)]; if (!wallLast[x.id] || i === 5) { wallLast[x.id] = Date.now(); return x; } }
    return null;
  }
  function wallSpawn(field) {
    var x = wallPick(wallPool()); if (!x) return;
    Object.keys(wallLast).forEach(function (k) { if (Date.now() - wallLast[k] > 60000) delete wallLast[k]; });
    if (field.querySelectorAll(".wall-word").length >= WALL_MAX) return;
    var layer = Math.random() < .3 ? 1 : Math.random() < .55 ? 2 : 3;   // 1 near, 2 middle, 3 far
    var size = layer === 1 ? 1.28 + Math.random() * .14 : layer === 2 ? 1.02 + Math.random() * .1 : .84 + Math.random() * .08;
    var left = 4, tries = 0;
    do { left = 4 + Math.random() * 52; tries++; } while (tries < 14 && wallSpots.some(function (v) { return Math.abs(v - left) < 14; }));
    wallSpots = wallSpots.concat(left).slice(-4);
    var el = h("div", { class: "wall-word d" + layer + (Date.now() - x.ts < 3600000 ? " now" : ""), style: "inset-inline-start:" + left.toFixed(1) + "%;font-size:" + size.toFixed(2) + "rem;animation-duration:" + ((layer === 1 ? 13 : layer === 2 ? 16 : 20) + Math.random() * 3).toFixed(1) + "s" },
      h("span", { class: "ww-t", text: x.text }), h("span", { class: "ww-a", text: user(x.author).name }));
    el.addEventListener("animationend", function () { el.remove(); });
    field.appendChild(el);
  }
  function glanceWallEl() {
    if (!wallBox) {
      var field = h("div", { class: "wall-field", "aria-hidden": "true" });
      wallBox = h("section", { class: "panel gl-wall", "aria-label": "קיר בית המדרש" },
        h("div", { class: "gl-wall-head" }, h("h4", { class: "sec-h", text: "קיר בית המדרש" }),
          h("span", { class: "gl-wall-sub", text: "מילים שנכתבו לאחרונה בפורומים הפתוחים, עולות ונמוגות" })),
        field);
      wallBox._field = field;
    }
    var f = wallBox._field;
    if (STILL) {
      // no motion: a quiet still page of the latest lines, renewed with each redraw
      clearInterval(wallTimer); wallTimer = null;
      f.classList.add("still");
      f.replaceChildren.apply(f, wallPool().slice(0, 9).map(function (x) { return h("div", { class: "wall-line" }, h("span", { class: "ww-t", text: x.text }), h("span", { class: "ww-a", text: user(x.author).name })); }));
      if (!f.children.length) f.appendChild(h("p", { class: "wall-empty", text: "עוד לא נכתב בפורומים הפתוחים בחודש האחרון." }));
      return wallBox;
    }
    f.classList.remove("still"); f.querySelectorAll(".wall-line, .wall-empty").forEach(function (e) { e.remove(); });
    if (!wallPool().length) { f.replaceChildren(h("p", { class: "wall-empty", text: "עוד לא נכתבו כאן דברים בפורומים הפתוחים." })); return wallBox; }
    if (!wallTimer) {
      for (var i = 0; i < 3; i++) setTimeout(function () { if (wallBox && wallBox.isConnected) wallSpawn(f); }, i * 1100);
      wallTimer = setInterval(function () {
        if (!wallBox || !wallBox.isConnected) { clearInterval(wallTimer); wallTimer = null; return; }
        if (document.hidden) return;
        wallSpawn(f);
      }, WALL_EVERY);
    }
    return wallBox;
  }

  // ---------- "סדר היום שלי" (Moshe approved, 15.11.2026; prefs.myDay) ----------
  // A quiet personal opening page, once a visit, for a member who chose it in the personal settings: what waits for the member (tags and replies
  // not yet answered, as "ממתין לתשובתך" counts them), the day's learning, the chavruta board, and one open discussion worth a look. One key leads on.
  // ״מה קרה בזמן שלא היית״ (משה 15.12.2026, פנייה 892d07e6: ״לחשוב איך להחזיר אותם״): a member who comes back after 14 days or more gets this page once,
  // even if they did not choose "סדר היום שלי", with what happened since. Their last visit is prefs.lastVisit (kept at most every 6 hours), or, for
  // those who have none yet, the latest time they read anything (state.reads)
  var AWAY = null, AWAY_DAYS = 14;
  function awayNote(pr) {
    var last = pr.lastVisit || 0, rd = (state.reads && state.reads[state.me]) || {};
    Object.keys(rd).forEach(function (k) { if (+rd[k] > last) last = +rd[k]; });
    if (last && Date.now() - last >= AWAY_DAYS * DAY) AWAY = { since: last };
    if (!pr.lastVisit || Date.now() - pr.lastVisit > 6 * 3600 * 1000) { pr.lastVisit = Date.now(); save(); }
  }
  function awayPanel() {
    var since = AWAY.since, vis = visibleThreads().filter(function (t) { var sp = space(t.spaceId); return sp && sp.public && sp.kind === "forum" && t.kind !== "inspiration"; });
    var rows = vis.map(function (t) {
      var fresh = t.posts.filter(function (p) { return p.ts > since && !p.deleted && p.author !== state.me; });
      var first = t.posts.reduce(function (a, p) { return Math.min(a, p.ts); }, Infinity);
      return { t: t, n: fresh.length, born: first > since };
    }).filter(function (x) { return x.n > 0; });
    var posts = rows.reduce(function (a, x) { return a + x.n; }, 0), born = rows.filter(function (x) { return x.born; }).length;
    var weeks = Math.round((Date.now() - since) / (7 * DAY));
    var top = rows.sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    return h("div", { class: "panel myday-away" }, h("h4", { class: "sec-h", text: "מה קרה בזמן שלא היית" }),
      h("p", { text: (weeks > 1 ? "עברו כ-" + weeks + " שבועות מהביקור האחרון שלך. " : "") + (posts ? "בפורומים הפתוחים נכתבו " + posts + " הודעות" + (born ? ", ב-" + born + " דיונים חדשים" : "") + "." : "הפורומים היו שקטים.") }),
      top.length ? h("div", { class: "myday-away-list" }, top.map(function (x) {
        return h("button", { class: "myday-worth", type: "button", onclick: function () { go(x.t.spaceId, x.t.id); } }, x.t.title, h("span", { class: "where", text: " · " + x.n + (x.n === 1 ? " הודעה" : " הודעות") }));
      })) : null);
  }
  function myDayFirst() {
    if (!PERSONAL_SETTINGS || !state || !state.me || location.hash) return false;
    try { if (sessionStorage.getItem("ladaat-myday") === String(state.me)) return false; sessionStorage.setItem("ladaat-myday", String(state.me)); } catch (e) { return false; }
    var pr = prefsOf(state.me); if (!pr) return false;
    awayNote(pr);
    return !!pr.myDay || !!AWAY;
  }
  function renderMyDay() {
    var hr = new Date().getHours(), hi = hr < 5 ? "לילה טוב" : hr < 12 ? "בוקר טוב" : hr < 17 ? "צהריים טובים" : hr < 21 ? "ערב טוב" : "לילה טוב";
    var first = (me().name || "").split(" ")[0];
    var items = allItems(), waiting = awaitingList(items).slice(0, 4), week = Date.now() - 7 * DAY;
    var kindOf = function (x) { return mentionsMe(x.p) ? "תייג אותך" : "השיב לך"; };
    // a tag deep in a long message: the line shows the words around it, not the opening (Yossi 14.12.2026: ״איפה בדיוק הוא תייג אותי?״)
    var lineOf = function (x) {
      var t = plainShow(x.p.text || "").replace(/\s+/g, " ").trim(), at = mentionsMe(x.p) ? t.indexOf("@" + me().name) : -1;
      if (at > 30) { var from = t.lastIndexOf(" ", at - 20); t = "…" + t.slice(from > 0 ? from + 1 : at); }
      return snippet(t, 90);
    };
    // one discussion worth a look: in an open forum, not the member's own, the most written in this week by others, still unread
    var worth = visibleThreads().filter(function (t) {
      var sp = space(t.spaceId); return sp && sp.public && sp.kind === "forum" && t.author !== state.me && t.kind !== "inspiration";
    }).map(function (t) {
      var fresh = t.posts.filter(function (p) { return p.ts >= week && !p.deleted && p.author !== state.me; });
      var unread = t.posts.some(function (p) { return isNew(p, keyOf(null, t)); });
      return { t: t, n: fresh.length, who: fresh.reduce(function (a, p) { if (a.indexOf(p.author) === -1) a.push(p.author); return a; }, []).length, unread: unread };
    }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return (b.unread - a.unread) || (b.n - a.n); })[0];
    var chav = (state.chavruta || []).slice().sort(function (a, b) { return b.ts - a.ts; });
    var mineCh = chav.filter(function (c) { return c.by === state.me; })[0], otherCh = chav.filter(function (c) { return c.by !== state.me; })[0];
    var learn = typeof learnPanel === "function" ? learnPanel() : null;
    return h("div", { class: "main myday" },
      h("div", { class: "myday-head" },
        h("h2", { class: "myday-hi", text: hi + (first ? ", " + first : "") }),
        h("p", { class: "myday-date", text: hebFmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()) })),
      AWAY ? awayPanel() : null,
      h("div", { class: "myday-grid" },
        h("div", { class: "panel myday-wait" }, h("h4", { class: "sec-h", text: "ממתין לך" }),
          waiting.length ? h("ul", { class: "myday-list" }, waiting.map(function (x) {
            return h("li", null, h("button", { class: "myday-row", type: "button", onclick: function () { go(x.s.id, x.t ? x.t.id : null, x.p.id); } },
              avatar(x.p.author, "sm"),
              h("span", { class: "myday-t" },
                h("span", { class: "myday-kind", text: kindOf(x) }),
                h("span", null, h("b", { text: user(x.p.author).name }), " · ", h("span", { class: "muted", text: "״" + lineOf(x) + "״" })),
                h("span", { class: "where", text: (x.t ? x.t.title + " · " : "") + ago(x.p.ts) }))));
          })) : h("p", { class: "muted myday-quiet", text: "אין כרגע מי שממתין לתשובתך." })),
        h("div", { class: "myday-side" },
          learn,
          h("div", { class: "panel" }, h("h4", { class: "sec-h", text: "חברותא" }),
            mineCh ? h("p", null, "הבקשה שלך: ", h("b", { text: mineCh.topic }), h("span", { class: "where", text: " · " + mineCh.when }))
              : otherCh ? h("p", null, avatar(otherCh.by, "sm"), " ", h("b", { text: user(otherCh.by).name }), " מחפש חברותא: ", h("span", { text: otherCh.topic }))
              : h("p", { class: "muted", text: "אין כרגע בקשות לחברותא." }),
            h("button", { class: "btn quiet sm", type: "button", onclick: function () { go("__chavruta"); } }, "ללוח החברותא")),
          worth ? h("div", { class: "panel" }, h("h4", { class: "sec-h", text: "דיון שכדאי להציץ בו" }),
            h("button", { class: "myday-worth", type: "button", onclick: function () { go(worth.t.spaceId, worth.t.id); } }, worth.t.title),
            h("p", { class: "where", text: worth.who + (worth.who === 1 ? " חבר כתב" : " חברים כתבו") + " השבוע" + (worth.unread ? " · עוד לא קראת" : "") })) : null)),
      ornRule("myday-end"),
      h("div", { class: "myday-go" }, h("button", { class: "btn", type: "button", onclick: function () { go("__home"); } }, "לבית המדרש")));
  }
