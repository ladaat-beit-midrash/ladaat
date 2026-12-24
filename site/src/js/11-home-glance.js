  // ---------- "בית המדרש במבט" (GLANCE): public activity only, through publicItems(); every ranking and map node passes rankable() ----------
  var GL_PERIODS = [["week", "השבוע"], ["month", "החודש"], ["all", "מאז ומעולם"]];
  function glSince(per) { return per === "week" ? Date.now() - 7 * DAY : per === "month" ? Date.now() - 30 * DAY : 0; }
  function glItems(since) { return publicItems().filter(function (x) { return x.p.ts >= since && !isBlocked(x.p.author) && !(x.t && blockLevel(x.t.author) === "full"); }); }   // a member the viewer blocked is not quoted or ranked here
  function glParent(x) { return x.p.replyTo ? (x.t ? x.t.posts : x.s.messages || []).find(function (q) { return q.id === x.p.replyTo; }) : null; }
  function glLikes(p) { var n = 0, r = p.reactions || {}; Object.keys(r).forEach(function (e) { (r[e] || []).forEach(function (who) { if (who !== p.author) n++; }); }); return n; }
  function glTagged(p) { var text = String(p.text || ""); return state.users.filter(function (u) { return u.id !== p.author && text.indexOf("@" + u.name) !== -1; }).map(function (u) { return u.id; }); }
  // each ranking: { member: number } over the chosen period
  var GL_COUNT = {
    likes: function (xs) { var c = {}; xs.forEach(function (x) { var n = glLikes(x.p); if (n) c[x.p.author] = (c[x.p.author] || 0) + n; }); return c; },
    // who gave the most marks to others' messages: counted over the same open messages, never one's own message (update-56.sql does the same on the server)
    given: function (xs) {
      var c = {};
      xs.forEach(function (x) { if (!rankable(x.p.author)) return; var r = x.p.reactions || {}; Object.keys(r).forEach(function (e) { (r[e] || []).forEach(function (who) { if (who !== x.p.author) c[who] = (c[who] || 0) + 1; }); }); });
      return c;
    },
    posts: function (xs) { var c = {}; xs.forEach(function (x) { c[x.p.author] = (c[x.p.author] || 0) + 1; }); return c; },
    tagged: function (xs) { var c = {}; xs.forEach(function (x) { glTagged(x.p).forEach(function (id) { c[id] = (c[id] || 0) + 1; }); }); return c; },
    answers: function (xs) { var c = {}; xs.forEach(function (x) { var q = glParent(x); if (q && q.author !== x.p.author) c[x.p.author] = (c[x.p.author] || 0) + 1; }); return c; }
  };
  function glTop(c, n) {
    return Object.keys(c).filter(function (id) { return rankable(id) && c[id] > 0; })
      .sort(function (a, b) { return c[b] - c[a] || user(a).name.localeCompare(user(b).name, "he"); }).slice(0, n || 5);
  }
  function glHot(xs) {
    var by = {};
    xs.forEach(function (x) { if (!x.t) return; var k = x.t.id; by[k] = by[k] || { x: x, n: 0, people: {} }; by[k].n++; by[k].people[x.p.author] = true; if (x.p.ts > by[k].x.p.ts) by[k].x = x; });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || b.x.p.ts - a.x.p.ts; })[0] || null;
  }
  function glChiddush(xs) {
    return xs.filter(function (x) { return rankable(x.p.author) && glLikes(x.p) > 0; })
      .sort(function (a, b) { return glLikes(b.p) - glLikes(a.p) || b.p.ts - a.p.ts; })[0] || null;
  }
  function glNewest(since) {
    return state.users.filter(function (u) { return rankable(u.id) && u.joined && u.joined >= since; })
      .sort(function (a, b) { return b.joined - a.joined; }).slice(0, 5);
  }
  function learningLine(u, cls) {
    return LEARNING_STATUS && u.learningNow ? h("span", { class: cls || "learning-now" }, icon("book"), h("span", { text: u.learningNow })) : null;
  }
  function glWho(id, figure) {
    var u = user(id);
    return h("li", null,
      h("button", { class: "gl-who", type: "button", onclick: function () { openProfile(id); } }, avatar(id, "sm"),
        h("span", { class: "gl-name" }, h("b", { text: u.name }))),
      figure != null ? h("span", { class: "gl-fig", text: figure }) : null);
  }
  function glPeriodSeg(per, set) {
    return h("div", { class: "seg gl-seg", role: "group", "aria-label": "תקופה" }, GL_PERIODS.map(function (x) {
      return h("button", { type: "button", "aria-pressed": per === x[0] ? "true" : "false", onclick: function () { set(x[0]); } }, x[1]);
    }));
  }
  // each window of the page can be hidden from the members, or given another title and description, by the management
  // (state.glanceWin, kept in the settings table under "glance_windows"); the management always sees every window
  function glCfg(key) { return (state.glanceWin || {})[key] || {}; }
  function glText(key, title, sub) { var c = glCfg(key); return { title: c.title || title, sub: c.sub ? c.sub : sub }; }
  function glSet(key, patch, what) {
    state.glanceWin = state.glanceWin || {};
    state.glanceWin[key] = Object.assign({}, state.glanceWin[key], patch);
    adminLog(what + " בעמוד ״בית המדרש במבט״"); save(); renderMain();
  }
  // the windows of the page, with the wording the page falls back on (the same as in the glCard / weekCard / simchasCard calls); the management edits
  // each one's title and description, and whether the members see it, in ניהול (glanceCardsPanel), not on the page itself
  var GL_CARDS = [["week", "השבוע בבית המדרש", ""], ["likes", "אהובי בית המדרש", "מי שקיבל הכי הרבה סימונים"], ["given", "נדיבי הסימונים", "מי שסימן הכי הרבה הודעות של אחרים"],
    ["posts", "מרבים לכתוב", "הכי הרבה הודעות ותגובות"], ["tagged", "המתויגים", "מי שתויג הכי הרבה פעמים"], ["newest", "ברוכים הבאים", "החברים שהצטרפו לאחרונה"],
    ["map", "רשת הקשרים", "מי משיב למי, מי מתייג את מי ומי מסמן את דברי מי"], ["sim", "שמחות בבית המדרש", "הבשורות הטובות של החודש האחרון"],
    ["quotes", "ציטוטים נבחרים", "מי שהכי הרבה מהודעותיו נבחרו. לחיצה על המספר מראה את הציטוטים"]];
  function glanceCardsPanel() {
    return h("div", { class: "panel prefs-panel", id: "gl-cards-panel" }, h("h4", null, "החלונות של ״בית המדרש במבט״"),
      h("p", { class: "sub", text: "לכל חלון אפשר לשנות כותרת ותיאור, ולהציג אותו לחברים או להסתיר אותו. כשהשדה ריק, העמוד משתמש בנוסח המקורי, שמופיע כאן באפור. העמוד עצמו נראה להנהלה כמו לכולם." }),
      h("ul", { class: "gl-cards-list" }, GL_CARDS.map(function (g) {
        var key = g[0], c = glCfg(key), t = glText(key, g[1], g[2]);
        var ti = h("input", { type: "text", id: "glc-t-" + key, maxlength: "60", value: c.title || "", placeholder: g[1] });
        var su = h("input", { type: "text", id: "glc-s-" + key, maxlength: "120", value: c.sub || "", placeholder: g[2] || "בלי תיאור" });
        // one closed line for each window, its name and whether the members see it; a click opens it for editing (Moshe 27.11.2026:
        // "לכווץ את כל המתגים האלה לשורה אחת נפתחת"). The open one stays open when the page is drawn again after a save
        return h("li", { class: "gl-cards-item" + (c.hidden ? " is-off" : "") }, h("details", { class: "adm-fold", open: ui.glCardOpen === key,
          ontoggle: function (e) { if (e.target.open) ui.glCardOpen = key; else if (ui.glCardOpen === key) ui.glCardOpen = null; } },
          h("summary", null, h("b", { text: t.title }), h("span", { class: "adm-fold-st", text: c.hidden ? "מוסתר" : "מוצג לחברים" }), icon("down")),
          h("form", { onsubmit: function (e) {
          e.preventDefault();
          glSet(key, { title: ti.value.trim() === g[1] ? "" : ti.value.trim(), sub: su.value.trim() === g[2] ? "" : su.value.trim() }, "שינה את הטקסט של החלון ״" + g[1] + "״"); toast("נשמר");
        } },
          h("div", { class: "gl-cards-head" },
            h("label", { class: "pref", style: "padding:0" }, h("input", { type: "checkbox", checked: !c.hidden, onchange: function (e) {
              glSet(key, { hidden: !e.target.checked }, (e.target.checked ? "הציג" : "הסתיר") + " את החלון ״" + t.title + "״");
            } }), h("span", { text: "מוצג לחברים" }))),
          h("div", { class: "gl-cards-fields" },
            h("label", { class: "field", for: "glc-t-" + key }, "כותרת", ti),
            h("label", { class: "field", for: "glc-s-" + key }, "תיאור", su)),
          h("div", { class: "row", style: "gap:8px" },
            h("button", { class: "btn btn-main sm", type: "submit" }, "שמירה"),
            h("button", { class: "btn quiet sm", type: "button", onclick: function () { glSet(key, { title: "", sub: "" }, "החזיר את הטקסט המקורי של החלון ״" + g[1] + "״"); } }, "החזרת הנוסח המקורי")))));
      })));
  }
  // a status card redraws only itself when its period changes
  function glCard(key, title0, sub0, body, opts) {
    ui.glancePer = ui.glancePer || {};
    if (glCfg(key).hidden) return null;
    function build() {
      var per = ui.glancePer[key] || (opts && opts.per) || "week", tx = glText(key, title0, sub0);
      var attrs = { class: "gl-card" + (opts && opts.wide ? opts.wide === 3 ? " wide3" : " wide" : "") };
      if (opts && opts.id) attrs.id = opts.id;
      var el = h("section", attrs,
        h("div", { class: "gl-card-head" }, h("div", null, h("h3", { text: tx.title }), h("p", { text: tx.sub })),
          // the card is drawn again, and the keyboard stays on the period just chosen (the cross-model review, 27.11.2026)
          opts && opts.noPeriod ? null : glPeriodSeg(per, function (v) {
            ui.glancePer[key] = v; var nu = build(); el.replaceWith(nu);
            var b = nu.querySelector('.gl-seg button[aria-pressed="true"]'); if (b) b.focus({ preventScroll: true });
          })),
        body(glSince(per), per));
      return el;
    }
    return build();
  }
  function glQuiet(per) { return h("p", { class: "gl-empty", text: per === "week" ? "השבוע עוד שקט כאן." : per === "month" ? "החודש עוד שקט כאן." : "עוד אין כאן נתונים." }); }
  // the numbers count every space, private ones too: on the real site the server counts them (glance_stats, update-32.sql) and
  // hands over only per-member numbers; the contents shown on this page (the hot discussion, the chiddush, the map) stay open-only.
  // In the demonstration, and if the server is not answering, they are counted from what this browser holds.
  var glStats = { at: 0, data: null, busy: false, failed: false };
  function glStatsEnsure() {
    if (!LIVE || !window.LADAAT_DB.glance || glStats.busy || Date.now() - glStats.at < 30000) return;
    glStats.busy = true;
    window.LADAAT_DB.glance().then(function (d) { glStats.data = d; glStats.failed = false; }, function () { glStats.failed = true; })
      .then(function () { glStats.busy = false; glStats.at = Date.now(); if (glStats.data && ui.space === "__glance") renderMain(); });
  }
  function glServer(per) { return LIVE && glStats.data && glStats.data[per] || null; }
  function glWaiting() { return LIVE && !!window.LADAAT_DB.glance && !glStats.data && !glStats.failed; }
  function glAll(since) {
    var out = [];
    function take(p, s, t) { if (!p.deleted && !p.pending && p.author && p.author !== AI && p.ts >= since) out.push({ p: p, s: s, t: t }); }
    state.spaces.forEach(function (s) { (s.messages || []).forEach(function (p) { take(p, s, null); }); });
    state.threads.forEach(function (t) { var s = space(t.spaceId); if (s) t.posts.forEach(function (p) { take(p, s, t); }); });
    return out;
  }
  function glRank(kind, unit) {
    return function (since, per) {
      if (glWaiting()) return h("p", { class: "gl-empty", text: "הנתונים בדרך…" });
      var srv = glServer(per), c = srv && srv[kind] ? srv[kind] : GL_COUNT[kind](LIVE ? glItems(since) : glAll(since)), top = glTop(c);
      return top.length ? h("ol", { class: "gl-list" }, top.map(function (id) { return glWho(id, c[id] + " " + unit); })) : glQuiet(per);
    };
  }
  function glPost(x, label) {
    return h("button", { class: "gl-post", type: "button", onclick: function () { go(x.s.id, x.t ? x.t.id : null, x.p.id); } },
      h("span", { class: "gl-post-where", text: x.t ? x.t.title : spaceTitleNeutral(x.s) }),
      h("span", { class: "gl-post-text", text: snippet(x.p.text || "", 160) }),
      h("span", { class: "gl-post-meta", text: user(x.p.author).name + " · " + label }));
  }
  // "השבוע בבית המדרש": the week's figures, the hot discussion, the chiddush and the new members, all computed
  function weekCard() {
    var since = glSince("week"), xs = glItems(since), hot = glHot(xs), fresh = glNewest(since);
    // the figures count every space (server totals); the hot discussion and the chiddush below come from the open discussions only
    var srvWeek = glServer("week"), allWeek = srvWeek ? null : glAll(since);
    // the chiddush comes from another discussion than the hot one when there is one, so the two never repeat each other
    var best = glChiddush(xs.filter(function (x) { return !hot || !x.t || x.t.id !== hot.x.t.id; })) || glChiddush(xs);
    if (best && hot && best.t && best.t.id === hot.x.t.id) best = null;
    var threadsNew = state.threads.filter(function (t) { var s = space(t.spaceId); return s && (LIVE ? s.public && !s.fixed : true) && t.ts >= since; }).length;
    var people = {}; (allWeek || xs).forEach(function (x) { people[x.p.author] = true; });
    var marks = (allWeek || xs).reduce(function (n, x) { return n + glLikes(x.p); }, 0);
    var figPosts = (allWeek || xs).length, writers = Object.keys(people).length;
    if (srvWeek && srvWeek.totals) { figPosts = srvWeek.totals.posts; threadsNew = srvWeek.totals.threads; marks = srvWeek.totals.marks; writers = srvWeek.totals.writers; }
    // the figures are the server's, for the last seven days (a member's report, 18.11.2026: "85 הודעות כבר חודש"): until it answers they wait ("…")
    // instead of a count of the few days this page holds, and the words and the title say which days
    var wait = glWaiting(), per = "בשבעת הימים האחרונים, בכל המרחבים";
    function fig(n, label) { return h("div", { class: "wk-fig", title: per }, h("b", { text: wait ? "…" : String(n) }), h("span", { text: label })); }
    if (glCfg("week").hidden) return null;
    var wtx = glText("week", "השבוע בבית המדרש", "");
    return h("section", { class: "wk-card" },
      h("div", { class: "wk-head" }, h("span", { class: "wk-kicker", text: wtx.title }), wtx.sub ? h("p", { class: "wk-sub", text: wtx.sub }) : null, h("h3", { text: figPosts ? "שבוע של תורה" : "שבוע שקט" })),
      h("div", { class: "wk-figs" }, fig(figPosts, "הודעות השבוע"), fig(threadsNew, "דיונים חדשים"), fig(writers, "חברים כתבו"), fig(marks, "סימונים")),
      h("div", { class: "wk-row" },
        // the hot discussion is shown by its opening message, so it never repeats the chiddush beside it
        hot ? h("div", { class: "wk-part" }, h("span", { class: "wk-label", text: "הדיון החם" }), glPost({ p: hot.x.t.posts.find(function (q) { return !q.deleted; }) || hot.x.p, s: hot.x.s, t: hot.x.t }, hot.n + " הודעות השבוע")) : null,
        best && !CHIDDUSH_WEEK ? h("div", { class: "wk-part" }, h("span", { class: "wk-label", text: "חידוש השבוע" }), glPost(best, glLikes(best.p) + " סימונים")) : null,
        fresh.length ? h("div", { class: "wk-part" }, h("span", { class: "wk-label", text: "הצטרפו השבוע" }),
          h("div", { class: "wk-faces" }, fresh.map(function (u) { return h("button", { type: "button", title: u.name, onclick: function () { openProfile(u.id); } }, avatar(u.id, "sm"), h("span", { text: first(u.id) })); }))) : null));
  }

  // ---------- the network map: who replied to or tagged whom in public; a light force layout in SVG ----------
  function glEdges(xs) {
    var e = {};
    // a tie between two members, by kind: r = replies in the open discussions, t = tags, l = likes (a mark one gave to the other's message).
    // Only the open discussions the viewer can read are used; private chats and private forums are never part of the map.
    function add(a, b, kind) { if (a === b || !rankable(a) || !rankable(b)) return; var k = a < b ? a + "|" + b : b + "|" + a; var o = e[k] = e[k] || { r: 0, t: 0, l: 0 }; o[kind]++; }
    xs.forEach(function (x) {
      var q = glParent(x); if (q) add(x.p.author, q.author, "r");
      glTagged(x.p).forEach(function (id) { add(x.p.author, id, "t"); });
      var rx = x.p.reactions || {}; Object.keys(rx).forEach(function (em) { (rx[em] || []).forEach(function (who) { if (who !== x.p.author) add(who, x.p.author, "l"); }); });
    });
    return e;
  }
  var NET_KINDS = [["r", "תגובות בדיונים", ""], ["t", "תיוגים", "5 4"], ["l", "סימונים", "1.5 4"]];
  var netPos = {};
  function netMap(since, per) {
    var W = 760, H = 400, SVG = "http://www.w3.org/2000/svg";
    var edges = glEdges(glItems(since)), deg = {};
    var links = Object.keys(edges).map(function (k) {
      var ab = k.split("|"), o = edges[k], w = o.r + o.t + o.l;
      deg[ab[0]] = (deg[ab[0]] || 0) + w; deg[ab[1]] = (deg[ab[1]] || 0) + w; return { a: ab[0], b: ab[1], w: w, kinds: o };
    });
    var ids = Object.keys(deg);
    if (ids.length < 2) return glQuiet(per);
    var nodes = {}, list = ids.map(function (id, i) {
      var ang = i / ids.length * Math.PI * 2;
      return nodes[id] = { id: id, x: W / 2 + Math.cos(ang) * 140, y: H / 2 + Math.sin(ang) * 110, vx: 0, vy: 0, r: 14, ph: i * 1.7 };   // the same size for everyone: no message numbers on this map (they are for the management's map only)
    });
    // the same members and the same ties as the last drawing: the places settled then are used again, without the whole settling
    // (the cross-model review, 27.11.2026: with hundreds of members it would weigh on every opening)
    var nkey = links.map(function (l) { return l.a + "-" + l.b + ":" + l.w; }).sort().join(","), kept = netPos.key === nkey ? netPos.at : null;
    if (kept) list.forEach(function (n) { n.x = kept[n.id][0]; n.y = kept[n.id][1]; });
    else {
    // settle the layout before drawing: repulsion between all, springs along the lines, a pull to the middle
    for (var it = 0; it < 260; it++) {
      list.forEach(function (a) { list.forEach(function (b) {
        if (a === b) return; var dx = a.x - b.x, dy = a.y - b.y, d2 = Math.max(80, dx * dx + dy * dy), f = 9000 / d2, d = Math.sqrt(d2);
        a.vx += dx / d * f; a.vy += dy / d * f;
      }); });
      links.forEach(function (l) {
        var a = nodes[l.a], b = nodes[l.b], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 170) * .006 * 1.5;
        a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f;
      });
      list.forEach(function (n) {
        n.vx += (W / 2 - n.x) * .003; n.vy += (H / 2 - n.y) * .005; n.vx *= .82; n.vy *= .82;
        n.x = Math.max(n.r + 30, Math.min(W - n.r - 30, n.x + n.vx)); n.y = Math.max(n.r + 8, Math.min(H - n.r - 24, n.y + n.vy));
      });
    }
    // then spread the settled shape over the whole frame, keeping its proportions within each axis
    ["x", "y"].forEach(function (k) {
      var lo = Math.min.apply(null, list.map(function (n) { return n[k]; })), hi = Math.max.apply(null, list.map(function (n) { return n[k]; }));
      var a = k === "x" ? 70 : 40, b = k === "x" ? W - 70 : H - 46;
      list.forEach(function (n) { n[k] = hi - lo < 1 ? (a + b) / 2 : a + (n[k] - lo) / (hi - lo) * (b - a); });
    });
    netPos = { key: nkey, at: {} }; list.forEach(function (n) { netPos.at[n.id] = [n.x, n.y]; });
    }
    function el(tag, attrs) { var e = document.createElementNS(SVG, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
    var svg = el("svg", { class: "net-map", viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "מפת הקשרים בין חברי בית המדרש" });
    // one connection per pair: a soft curve that is thin at both members and fuller in its middle (a filled crescent, not a stroke),
    // its weight and its depth of colour by how strong the tie is, relative to the strongest on the map (no numbers here).
    // The kinds of tie sit as tiny dots on the curve's middle: blue for replies, gold for tags, pale blue for marks
    var maxW = Math.max.apply(null, links.map(function (l) { return l.w; })) || 1;
    var linkEls = links.map(function (l) {
      var rel = l.w / maxW, g = el("g", { class: "net-tie" });
      var p = el("path", { class: "net-line", "fill-opacity": (.16 + .4 * rel).toFixed(2) });
      g.appendChild(p);
      var dots = NET_KINDS.filter(function (k) { return l.kinds[k[0]] > 0; }).map(function (k) { var d = el("circle", { class: "net-kind k-" + k[0], r: "2.1" }); g.appendChild(d); return d; });
      // a pair bows to one side or the other by its names, so neighbouring ties curve apart instead of crossing on top of each other
      g._l = l; g._p = p; g._dots = dots; g._wd = .7 + 2.4 * rel; g._bow = ((l.a + l.b).length % 2 ? 1 : -1) * .14;
      svg.appendChild(g); return g;
    });
    var nodeEls = list.map(function (n) {
      // a node is the member's seal, as everywhere on the site: initials in the display type on a pale blue disc with a fine blue rim,
      // and the gold ring of "באתר עכשיו" around it when they are on the site (data-pres: the live presence toggles it in place)
      var g = el("g", { class: "net-node" + (isHere(n.id) ? " on" : ""), "data-pres": n.id, tabindex: "0", role: "button", "aria-label": user(n.id).name });
      var t = el("title", {}); t.textContent = user(n.id).name; g.appendChild(t);
      g.appendChild(el("circle", { class: "net-disc", r: String(n.r) }));
      g.appendChild(el("circle", { class: "net-pres", cx: (n.r * .707).toFixed(1), cy: (-n.r * .707).toFixed(1), r: "3.4" }));
      var ini = el("text", { class: "net-ini", "text-anchor": "middle", dy: ".35em" }); ini.textContent = initials(user(n.id).name); g.appendChild(ini);
      var lab = el("text", { class: "net-label", "text-anchor": "middle", dy: String(n.r + 16) }); lab.textContent = user(n.id).name; g.appendChild(lab);
      // under the pointer: this member's own ties come forward and the rest of the map fades back
      function hi(on) {
        svg.classList.toggle("focus", on); g.classList.toggle("hl", on);
        var near = {}; near[n.id] = 1;
        linkEls.forEach(function (e) { var mine = on && (e._l.a === n.id || e._l.b === n.id); e.classList.toggle("hl", mine); if (mine) { near[e._l.a] = 1; near[e._l.b] = 1; } });
        nodeEls.forEach(function (o) { o.classList.toggle("near", on && !!near[o._n.id] && o !== g); });
      }
      g.addEventListener("mouseenter", function () { hi(true); }); g.addEventListener("mouseleave", function () { hi(false); });
      g.addEventListener("focus", function () { hi(true); }); g.addEventListener("blur", function () { hi(false); });
      g.addEventListener("click", function () { openProfile(n.id); });
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openProfile(n.id); } });
      g._n = n; svg.appendChild(g); return g;
    });
    function draw(t) {
      list.forEach(function (n) { n.dx = STILL ? 0 : Math.sin(t / 5200 + n.ph) * 3; n.dy = STILL ? 0 : Math.cos(t / 6100 + n.ph * 1.3) * 2.5; });
      linkEls.forEach(function (e) {
        var a = nodes[e._l.a], b = nodes[e._l.b], x1 = a.x + a.dx, y1 = a.y + a.dy, x2 = b.x + b.dx, y2 = b.y + b.dy;
        var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / len, ny = dx / len;
        // the curve's control point, bowed off the straight line; the crescent is that curve widened at its middle and pinched at its ends
        var cx = (x1 + x2) / 2 + nx * len * e._bow, cy = (y1 + y2) / 2 + ny * len * e._bow, wd = e._wd, we = .35;
        e._p.setAttribute("d", "M" + (x1 + nx * we).toFixed(1) + " " + (y1 + ny * we).toFixed(1) +
          " Q" + (cx + nx * wd).toFixed(1) + " " + (cy + ny * wd).toFixed(1) + " " + (x2 + nx * we).toFixed(1) + " " + (y2 + ny * we).toFixed(1) +
          " L" + (x2 - nx * we).toFixed(1) + " " + (y2 - ny * we).toFixed(1) +
          " Q" + (cx - nx * wd).toFixed(1) + " " + (cy - ny * wd).toFixed(1) + " " + (x1 - nx * we).toFixed(1) + " " + (y1 - ny * we).toFixed(1) + "Z");
        // the kind dots, side by side along the curve's middle
        var mx = .25 * x1 + .5 * cx + .25 * x2, my = .25 * y1 + .5 * cy + .25 * y2, tx = dx / len, ty = dy / len;
        e._dots.forEach(function (d, i) { var o = (i - (e._dots.length - 1) / 2) * 6; d.setAttribute("cx", (mx + tx * o).toFixed(1)); d.setAttribute("cy", (my + ty * o).toFixed(1)); });
      });
      nodeEls.forEach(function (g) { var n = g._n; g.setAttribute("transform", "translate(" + (n.x + n.dx).toFixed(1) + " " + (n.y + n.dy).toFixed(1) + ")"); });
    }
    draw(0);
    // a slow drift while the map is on screen; none when motion is off, paused in a hidden tab, gone once the page changes
    if (!STILL && window.requestAnimationFrame) (function loop(t) {
      if (!svg.isConnected && t > 2000) return;
      if (document.visibilityState === "visible" && svg.isConnected) draw(t);
      requestAnimationFrame(loop);
    })(0);
    var NS2 = "http://www.w3.org/2000/svg";
    // the legend: the three kinds as the same small dots, and a tapered stroke for "a fuller line is a stronger tie"
    var legend = h("ul", { class: "net-legend", "aria-label": "מקרא" }, NET_KINDS.map(function (k) {
      return h("li", null, h("i", { class: "net-dot k-" + k[0], "aria-hidden": "true" }), h("span", { text: k[1] }));
    }).concat([h("li", { class: "net-weight" }, (function () {
      var s2 = document.createElementNS(NS2, "svg"); s2.setAttribute("width", "40"); s2.setAttribute("height", "10"); s2.setAttribute("viewBox", "0 0 40 10"); s2.setAttribute("aria-hidden", "true");
      var pth = document.createElementNS(NS2, "path"); pth.setAttribute("d", "M1 5 Q20 1.2 39 5 Q20 8.8 1 5Z"); pth.setAttribute("class", "net-line"); pth.setAttribute("fill-opacity", ".5");
      s2.appendChild(pth); return s2;
    })(), h("span", { text: "קו מלא יותר: קשר חזק יותר" }))]));
    return h("div", { class: "net-wrap" }, svg, legend, h("p", { class: "gl-note", text: "קו מחבר בין שני חברים שהשיבו זה לזה, תייגו זה את זה או סימנו זה את דברי זה, בדיונים הפתוחים בלבד. מעבר עם העכבר מראה את השם, ולחיצה פותחת את הפרופיל." }));
  }

  // ---------- mazal tov (MAZAL_TOV): a simcha announced once, a quiet popup on each member's next visit ----------
  var SIMCHA_KINDS = [
    ["wedding", "חתונה", "wedding", "לרגל החתונה", "יהי רצון שיזכה לבנות בית נאמן בישראל, בית של תורה ויראת שמים, ושתשרה השכינה ביניהם."],
    ["engaged", "אירוסין", "other", "לרגל האירוסין", "יהי רצון שיזכה לבנות בית נאמן בישראל, ושתהיה החתונה בשעה טובה ומוצלחת."],
    ["son", "הולדת בן", "birth", "להולדת הבן", "יהי רצון שיזכה לגדלו לתורה, לחופה ולמעשים טובים, ולרוות ממנו רוב נחת."],
    ["daughter", "הולדת בת", "birth", "להולדת הבת", "יהי רצון שיזכה לגדלה לחופה ולמעשים טובים, ולרוות ממנה רוב נחת."],
    ["barmitzva", "בר מצווה", "barmitzva", "לרגל בר המצווה של בנו", "יהי רצון שיזכה הבן לגדול בתורה וביראת שמים, ושירוו ממנו הוריו רוב נחת."],
    ["siyum", "סיום מסכת", "siyum", "לרגל סיום מסכת", "יישר כוח! יהי רצון שיזכה להתחיל מסכתות אחרות ולסיימן, ושלא תמוש התורה מפיו ומפי זרעו."],
    ["other", "שמחה אחרת", "other", "", ""]];
  function simchaLine(s) { return "לר׳ " + user(s.member).name + " " + (s.text || ""); }
  var SIM_NAME = "{שם}";
  // the head of a line on the card: "מזל טוב" before the name, unless the wording already says it (a blessing that opens with "ברכת מזל טוב")
  function simchaHead(s, occasion) { return (/מזל טוב/.test(occasion) ? "" : "מזל טוב ") + "לר׳ " + user(s.member).name + " " + occasion; }
  // the occasion ("לרגל החתונה.") and the blessing after it, for the short line of the card; an older simcha is all occasion
  function simchaParts(s) { var t = s.text || "", i = t.search(/[.!?](\s|$)/); return i > 0 && i < t.length - 1 ? [t.slice(0, i + 1), t.slice(i + 1).trim()] : [t, ""]; }
  function nextSimcha() {
    if (!MAZAL_TOV || quietNow()) return null;
    var seen = (state.simchasSeen || {})[state.me] || [];
    return (state.simchas || []).find(function (s) {
      // not one the member already wished (a wish is an answer: it is not offered again), and not one this browser already showed (the
      // database's copy of "seen" can be late, or not read, on a slow or filtered network: Moshe 17.12.2026, "ברוך הבא!" offered three times)
      return s.member !== state.me && s.by !== state.me && Date.now() - s.ts < 14 * DAY && seen.indexOf(s.id) === -1 && (s.wishes || []).indexOf(state.me) === -1 && !simchaSeenHere(s.id) && state.users.some(function (u) { return u.id === s.member; });
    }) || null;
  }
  // the simchas this browser already showed this member: kept here too, because the copy in the member's prefs is written after a delay
  // and a page closed in that moment (or a read of the prefs that failed) forgot it
  function simchaSeenKey() { return "ladaat-simchas-seen-" + state.me; }
  function simchaSeenHere(id) { try { return JSON.parse(localStorage.getItem(simchaSeenKey()) || "[]").indexOf(id) !== -1; } catch (e) { return false; } }
  function simchaSeenMark(id) { try { var a = JSON.parse(localStorage.getItem(simchaSeenKey()) || "[]"); if (a.indexOf(id) === -1) { a.push(id); localStorage.setItem(simchaSeenKey(), JSON.stringify(a.slice(-60))); } } catch (e) {} }
  // the wish goes straight into the save queue (db.js rows.wish), not through the comparison of the whole state: that waits behind a write
  // still on its way (the "seen" mark, a few moments before), and a page closed or reloaded in that wait lost the wish with no trace.
  // s may be from a state the page has since replaced: the wish is written on the one the page holds now
  function wish(s) {
    var cur = (state.simchas || []).find(function (x) { return x.id === s.id; }) || s;
    [cur, s].forEach(function (x) { if ((x.wishes = x.wishes || []).indexOf(state.me) === -1) x.wishes.push(state.me); });
    simchaSeenMark(cur.id);
    if (LIVE && window.LADAAT_DB.write && window.LADAAT_DB.write([window.LADAAT_DB.rows.wish(cur.id)])) saveLocal();
    save();   // and the comparison, as a net
  }
  // the welcome: three short steps, each skippable; closing the window at any point ends it
  function welcomeModal(m) {
    var steps = 3, dots = h("div", { class: "tour-dots", "aria-hidden": "true", style: "justify-content:center" }, [0, 1, 2].map(function (j) { return h("span", { class: j === m.step ? "on" : "" }); }));
    function next() { m.step++; renderModal(); }
    function end() { closeModal(); render(); }   // the tour, offered to a new member, follows
    var box = h("div", { class: "modal mazal-modal welcome-modal", role: "dialog", "aria-modal": "true", "aria-label": "ברוך הבא לבית המדרש" }, h("span", { class: "mazal-rule", "aria-hidden": "true" }));
    if (m.step === 0) {
      // "מה זה לדעת" is part of the welcome (Moshe 24.11.2026: only for new members, as a window), not a card on the home page
      box.append(h("span", { class: "mazal-kicker", text: "בית המדרש" }), h("h3", { class: "mazal-title", text: "ברוך הבא" }),
        h("p", { class: "mazal-line", text: "טוב שהצטרפת. שלושה צעדים קצרים, ואפשר להתחיל. על כל אחד מהם אפשר לדלג." }),
        h("p", { class: "mazal-sub welcome-about" }, h("b", { text: FEATURES.aboutTitle + " " }), T("home.about")), dots,
        h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: end }, "דילוג"), h("button", { class: "btn", type: "button", onclick: next }, "המשך")));
    } else if (m.step === 1) {
      var inp = h("input", { id: "wl-bio", type: "text", maxlength: "140", value: m.bio || me().title || "", placeholder: "למשל: לומד בכולל, אוהב סוגיות בנזיקין", "aria-label": "משפט על עצמך" });
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go2(); } });
      var go2 = function () { var v = inp.value.trim(); m.bio = v; if (v) { me().title = v; save(); } next(); };
      box.append(h("h3", { class: "mazal-title", style: "font-size:1.5rem", text: "משפט על עצמך" }),
        h("p", { class: "mazal-sub", text: "מה אתה לומד, או מה מעניין אותך. החברים יראו אותו מתחת לשמך. לא חובה." }), inp, dots,
        h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: next }, "דילוג"), h("button", { class: "btn", type: "button", onclick: go2 }, "המשך")));
      setTimeout(function () { if (inp.isConnected) inp.focus(); }, 60);
    } else {
      var own = state.spaces.filter(function (x) { return !x.public && !x.fixed && (x.kind === "forum" || x.kind === "chat") && canSee(x) && members(x).indexOf(state.me) !== -1; }).slice(0, 4);
      var places = own.map(function (x) { return [x.id, spaceTitle(x), x.kind === "chat" ? "שיחה פרטית" : "פורום פרטי"]; });
      var open = [["general", "בית המדרש", "הפורום הפתוח לכולם"]]; if (space("lobby") && canSee(space("lobby"))) open.push(["lobby", "הצ'אט הפתוח", "שיחה פתוחה לכולם"]); open.push(["__chavruta", "חברותא", "מחפשים עם מי ללמוד"]);
      function row(p) { return h("button", { type: "button", class: "btn quiet", style: "display:flex;justify-content:space-between;gap:12px;width:100%;text-align:start", onclick: function () { closeModal(); go(p[0]); } }, h("b", { text: p[1] }), h("span", { class: "where", text: p[2] })); }
      box.append(h("h3", { class: "mazal-title", style: "font-size:1.5rem", text: places.length ? "הצטרפו אליך" : "איפה מתחילים" }),
        h("p", { class: "mazal-sub", text: places.length ? "צירפו אותך למקומות האלה. אפשר להיכנס, או להתחיל מהמקומות הפתוחים." : "המקומות הפתוחים לכולם. אפשר להיכנס לאחד, או לדלג." }),
        h("div", { style: "display:flex;flex-direction:column;gap:8px;width:100%;margin:6px 0" }, places.concat(places.length ? [] : open).map(row)), dots,
        h("div", { class: "row end" }, h("button", { class: "btn", type: "button", onclick: end }, "דילוג, אסתכל בעצמי")));
    }
    return box;
  }
  // a gift of credits from the management (update-67.sql): shown once, on the member's next visit, with thanks
  var giftQueue = [];
  function giftModal(m) {
    var g = m.gift || { credits: 0 };
    return h("div", { class: "modal mazal-modal gift-modal", role: "dialog", "aria-modal": "true", "aria-label": "מתנה מהנהלת בית המדרש" },
      h("span", { class: "mazal-rule", "aria-hidden": "true" }),
      h("span", { class: "mazal-kicker", text: "מהנהלת בית המדרש" }),
      h("p", { class: "gift-num", text: String(g.credits) }),
      h("p", { class: "gift-unit", text: "קרדיטים לעוזר ה-AI" }),
      h("p", { class: "mazal-line gift-line", text: "הנהלת בית המדרש נתנה לך " + g.credits + " קרדיטים לעוזר ה-AI, כדי שתוכל לנסות אותו." }),
      h("p", { class: "gift-thanks", text: "תודה שאתה איתנו." }),
      h("span", { class: "mazal-rule", "aria-hidden": "true" }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: function () { closeModal(); ui.guideTab = "ai"; go("__guide"); } }, "לנסות את העוזר"),
        h("button", { class: "btn", type: "button", onclick: closeModal }, "תודה")));
  }
  function mazalModal(m) {
    var s = (state.simchas || []).find(function (x) { return x.id === m.id; });
    if (!s) return h("div", { class: "modal" }, h("p", { text: "הבשורה כבר אינה כאן." }));
    var done = (s.wishes || []).indexOf(state.me) !== -1 || s.member === state.me || s.by === state.me, n = (s.wishes || []).length;
    // a new member (update-131, Moshe 16.11.2026): the same quiet window, and the button sends him "ברוך הבא"
    if (s.kind === "welcome") return h("div", { class: "modal mazal-modal", role: "dialog", "aria-modal": "true", "aria-label": "חבר חדש בבית המדרש" },
      h("span", { class: "mazal-rule", "aria-hidden": "true" }),
      h("span", { class: "mazal-kicker", text: "חבר חדש בבית המדרש" }),
      h("h3", { class: "mazal-title", text: "ברוך הבא" }),
      h("p", { class: "mazal-line", text: "ר׳ " + user(s.member).name + " הצטרף לבית המדרש." }),
      h("p", { class: "mazal-sub", text: n ? "כבר בירכו אותו " + n + " מחברי בית המדרש." : "אפשר להיות הראשון לברך אותו." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה"),
        done ? h("button", { class: "btn", type: "button", disabled: true }, "בירכת") :
        h("button", { class: "btn mazal-btn", type: "button", onclick: function () { wish(s); closeModal(); toast("הברכה נשלחה ל" + user(s.member).name); } }, "ברוך הבא!")));
    return h("div", { class: "modal mazal-modal", role: "dialog", "aria-modal": "true", "aria-label": "מזל טוב" },
      h("span", { class: "mazal-rule", "aria-hidden": "true" }),
      h("span", { class: "mazal-kicker", text: "בשורה טובה בבית המדרש" }),
      h("h3", { class: "mazal-title", text: "מזל טוב" }),
      h("p", { class: "mazal-line", text: simchaLine(s) }),
      h("p", { class: "mazal-sub", text: n ? "כבר איחלו " + n + " מחברי בית המדרש." : "אפשר להיות הראשון לאחל." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה"),
        done ? h("button", { class: "btn", type: "button", disabled: true }, "איחלת") :
        h("button", { class: "btn mazal-btn", type: "button", onclick: function () { wish(s); closeModal(); toast("האיחול נשלח ל" + user(s.member).name); if (ui.space === "__glance") renderMain(); } }, "מזל טוב!")));
  }
  // the monthly question (Moshe 18.11.2026): one small window, once a month, asking for an efficiency suggestion; the answer goes to the
  // management as a contact of type "idea" (the manager's site check reads them)
  function askIdea() {}
  function askIdeaMonth() { return new Date().toISOString().slice(0, 7); }
  function askIdeaDue() {
    if (!state || !state.me || DEMO_SITE || quietNow() || !me().joined || Date.now() - me().joined < 2 * DAY) return false;
    return prefsOf(state.me).ideaAsk !== askIdeaMonth();
  }
  function askIdeaModal(m) {
    var ta = h("textarea", { id: "idea-text", rows: 3, maxlength: "1500", placeholder: "במשפט או שניים" });
    ta.value = m.text || ""; ta.oninput = function () { m.text = ta.value; };
    setTimeout(function () { ta.focus(); }, 0);
    function send(e) {
      e.preventDefault(); var t = cleanPaste(ta.value).trim(); if (!t) { ta.focus(); return; }
      (state.contacts = state.contacts || []).push({ id: uid("ct"), by: state.me, type: "idea", subject: "הצעת ייעול (השאלה החודשית)", text: t, ts: Date.now(), status: "new" });
      save(); closeModal(); toast("תודה. ההצעה הגיעה להנהלה.");
    }
    return h("form", { class: "modal idea-modal", role: "dialog", "aria-modal": "true", "aria-label": "הצעת ייעול", onsubmit: send },
      h("h3", { class: "idea-q", text: "איזו הצעת ייעול יש לך לאתר?" }),
      h("p", { class: "legend", text: "משהו שיכול לעבוד פשוט יותר, מהר יותר או נוח יותר. ההצעה מגיעה להנהלה בלבד." }),
      ta,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet sm", type: "button", onclick: closeModal }, "לא עכשיו"),
        h("button", { class: "btn btn-main sm", type: "submit" }, "שליחה")));
  }
  // a one-time offer to bring back a mail the member switched off (Moshe 15.12.2026): the management puts prefs.mailAsk = "weekly" or
  // "daily" (or a list of both) on a member; after the entry one quiet window asks, and any click removes that key and saves through the
  // usual prefs save. "weekly": prefs.weekly = true. "daily": prefs.freq = "day". A question whose answer is already so is dropped silently.
  var MAIL_ASK = {
    weekly: { q: "לקבל את הסיכום השבועי במייל?", note: "הוא כבוי אצלך כרגע. אפשר לשנות בכל עת ב״החשבון שלי״.", yes: "כן, לקבל", no: "לא, תודה", done: "הסיכום השבועי יגיע אליך" },
    daily: { q: "לקבל את העדכונים במייל, במייל היומי?", note: "אפשר לשנות בכל עת ב״החשבון שלי״.", yes: "כן, לקבל", no: "לא, תודה", done: "העדכונים יגיעו אליך כל יום" }
  };
  function mailAskList(p) { var v = p.mailAsk, l = Array.isArray(v) ? v : v ? [v] : []; return l.filter(function (k, i) { return MAIL_ASK[k] && l.indexOf(k) === i; }); }
  function mailAskSettle(p, key, yes) {
    if (yes) { if (key === "weekly") p.weekly = true; else p.freq = "day"; }
    var rest = mailAskList(p).filter(function (k) { return k !== key; });
    if (rest.length) p.mailAsk = rest; else delete p.mailAsk;
    delete p.mailAskLater;
    save();
  }
  // "לא כעת": mailAsk stays, the day it was put off is kept (prefs.mailAskLater, ms), and the window comes again after 3 days
  function mailAskLater(p) { p.mailAskLater = Date.now(); save(); }
  function mailAskNext() {
    if (!state || !state.me || DEMO_SITE || !prefsOf(state.me).mailAsk) return null;
    var p = prefsOf(state.me);
    if (p.mailAskLater && Date.now() - p.mailAskLater < 3 * DAY) return null;
    var l = mailAskList(p), k = l[0];
    while (k && ((k === "weekly" && p.weekly) || (k === "daily" && p.freq === "day"))) { mailAskSettle(p, k, false); l = mailAskList(p); k = l[0]; }
    if (!k && p.mailAsk) { delete p.mailAsk; save(); }
    return k || null;
  }
  function mailAskModal(m) {
    var c = MAIL_ASK[m.key];
    function answer(yes) { m.done = true; mailAskSettle(prefsOf(state.me), m.key, yes); closeModal(); if (yes) toast(c.done); }
    function later() { mailAskLater(prefsOf(state.me)); m.done = true; closeModal(); }
    return h("form", { class: "modal idea-modal mailask-modal", role: "dialog", "aria-modal": "true", "aria-label": "מייל", onsubmit: function (e) { e.preventDefault(); answer(true); } },
      h("h3", { class: "idea-q", text: c.q }),
      h("p", { class: "legend", text: c.note }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { answer(false); } }, c.no),
        h("button", { class: "btn quiet sm mailask-later", type: "button", onclick: later }, "לא כעת"),
        h("button", { class: "btn btn-main sm", type: "submit" }, c.yes)));
  }
  // the new member's side of "ברוך הבא": who welcomed him, shown again only when more have
  function welcomedModal(m) {
    var s = (state.simchas || []).find(function (x) { return x.id === m.id; }), ids = s ? (s.wishes || []) : [];
    var names = ids.filter(function (id) { return state.users.some(function (u) { return u.id === id; }); }).map(function (id) { return user(id).name; }), line = !names.length ? "חברי בית המדרש בירכו אותך" : names.length === 1 ? names[0] + " בירך אותך" :
      names.slice(0, -1).join(", ") + " ו" + names[names.length - 1] + " בירכו אותך";
    return h("div", { class: "modal mazal-modal", role: "dialog", "aria-modal": "true", "aria-label": "ברוך הבא" },
      h("span", { class: "mazal-rule", "aria-hidden": "true" }),
      h("span", { class: "mazal-kicker", text: "מחברי בית המדרש" }),
      h("h3", { class: "mazal-title", text: "ברוך הבא, " + first(state.me) }),
      h("p", { class: "mazal-line", text: line + " בכניסתך לבית המדרש." }),
      h("div", { class: "row end" }, h("button", { class: "btn", type: "button", onclick: closeModal }, "תודה")));
  }
  function simchaModal() {
    // any member may announce a simcha for any member (update 71); the member themself is chosen to begin with
    var who = h("select", { id: "sim-who" }, state.users.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "he"); }).map(function (u) {
      return h("option", { value: u.id, selected: u.id === state.me }, u.name + (u.id === state.me ? " (אני)" : ""));
    }));
    var kind = h("select", { id: "sim-kind" }, SIMCHA_KINDS.map(function (k) { return h("option", { value: k[0] }, k[1]); }));
    // each simcha comes with its own blessing, ready in the box (Moshe 12.11.2026): it can be sent as is, or changed and written at length;
    // a blessing the member changed stays as written when the masechet's name changes, and gives way only to another kind of simcha
    var extra = h("input", { id: "sim-extra", type: "text", maxlength: "60", placeholder: "למשל: ברכות" });
    var extraBox = h("label", { class: "field", for: "sim-extra" }, "איזו מסכת", extra);
    var words = h("textarea", { id: "sim-text", rows: "4", maxlength: "1500", class: "sim-text" });
    var preview = h("p", { class: "mazal-line sim-preview" });
    var made = "";
    // the wording kept for this kind (Moshe 17.12.2026): in the announcer's own prefs (prefs.simchaText[kind]), the beneficiary's name held as a token
    function savedText(k) { var d = prefsOf(state.me).simchaText; return d && typeof d[k] === "string" ? d[k] : ""; }
    function unname(t) { var n = user(who.value).name; return n ? t.split(n).join(SIM_NAME) : t; }
    function ready() {
      var k = SIMCHA_KINDS.find(function (x) { return x[0] === kind.value; }), v = extra.value.trim(), sv = savedText(k[0]);
      if (sv) return sv.split(SIM_NAME).join(user(who.value).name);
      if (k[0] === "other") return "";
      return (k[0] === "siyum" ? (v ? k[3] + " " + v : "לרגל סיום המסכת") : k[3]) + ". " + k[4];
    }
    function phrase() { return words.value.trim().replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\n{3,}/g, "\n\n"); }
    function sync(fill) {
      var k = kind.value;
      extraBox.hidden = k !== "siyum";
      words.placeholder = k === "other" ? "על מה המזל טוב, וברכה. למשל: לרגל קבלת הסמיכה. יהי רצון שיזכה להורות הלכה לאמיתה." : "";
      if (fill && (!words.value.trim() || words.value === made || fill === "kind")) { made = ready(); words.value = made; }
      // the same line the members see under the title "מזל טוב" (simchaLine): the title is not said twice
      preview.textContent = simchaLine({ member: who.value, text: phrase() });
      var sv = savedText(k), cur = unname(phrase());
      keep.textContent = sv && sv === cur ? "נשמר כנוסח קבוע לסוג הזה. לביטול" : "לשמור כנוסח קבוע לסוג הזה";
    }
    var keep = h("button", { class: "btn quiet sm sim-keep", type: "button", onclick: function () {
      var k = kind.value, p = prefsOf(state.me), cur = unname(phrase());
      if (savedText(k) && savedText(k) === cur) { delete p.simchaText[k]; save(); toast("הנוסח הקבוע בוטל"); }
      else {
        if (cur.length < 3) { toast("כתוב קודם את הנוסח"); words.focus(); return; }
        (p.simchaText = p.simchaText || {})[k] = cur; save(); toast("הנוסח נשמר לסוג הזה, בלי השם");
      }
      sync();
    } });
    kind.onchange = function () { sync("kind"); }; who.onchange = function () { sync(true); }; extra.oninput = function () { sync(true); }; words.oninput = function () { sync(); };
    setTimeout(function () { sync("kind"); }, 0);
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "בשורה טובה", onsubmit: function (e) {
      e.preventDefault();
      var k = SIMCHA_KINDS.find(function (x) { return x[0] === kind.value; }), text = phrase();
      if (!text || text.length < 3) { toast("כתוב על מה המזל טוב"); words.focus(); return; }
      (state.simchas = state.simchas || []).unshift({ id: uid("s"), member: who.value, kind: k[2], text: text, by: state.me, ts: Date.now(), wishes: [] });
      save(); ui.modal = null; renderModal(); go(glanceVisible() ? "__glance" : "__home"); toast("הבשורה פורסמה. החברים יראו אותה בכניסה הבאה");
    } },
      h("h3", { text: "בשורה טובה" }),
      h("p", { class: "legend", text: "אפשר לבשר על שמחה של כל אחד מחברי בית המדרש, וגם על שמחה שלך. החברים יראו אותה פעם אחת, בכניסה הבאה שלהם לאתר." }),
      h("label", { class: "field", for: "sim-who" }, "בעל השמחה", who),
      h("label", { class: "field", for: "sim-kind" }, "השמחה", kind),
      extraBox,
      h("label", { class: "field", for: "sim-text" }, "הברכה (מוכנה, ואפשר לשנות ולהאריך)", words),
      preview,
      h("div", { class: "sim-keep-row" }, keep),
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn", type: "submit" }, "פרסום הבשורה")));
  }
  function simchasCard() {
    var list = (state.simchas || []).filter(function (s) { return s.kind !== "welcome" && Date.now() - s.ts < 30 * DAY && state.users.some(function (u) { return u.id === s.member; }); });
    if (glCfg("sim").hidden) return null;
    var stx = glText("sim", "שמחות בבית המדרש", "הבשורות הטובות של החודש האחרון");
    return h("section", { class: "gl-card sim-card" },
      h("div", { class: "gl-card-head" }, h("div", null, h("h3", { text: stx.title }), h("p", { text: stx.sub })),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "simcha" }); } }, icon("plus"), "מזל טוב!")),
      list.length ? h("ul", { class: "sim-list" }, list.map(function (s) {
        var mine = s.by === state.me || s.member === state.me, done = (s.wishes || []).indexOf(state.me) !== -1, n = (s.wishes || []).length;
        return h("li", null,
          avatar(s.member, "sm"),
          // Moshe 18.12.2026 (flag 9056f6cf): a click on the simcha opens the same window that pops up for it
          h("div", { class: "sim-body", role: "button", tabindex: "0", title: "לפתיחת הבשורה", onclick: function (e) { if (e.target.closest("button")) return; ui.modal = { kind: "mazal", id: s.id }; render(); }, onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ui.modal = { kind: "mazal", id: s.id }; render(); } } },
            h("b", { text: simchaHead(s, simchaParts(s)[0]) }),
            simchaParts(s)[1] ? h("span", { class: "sim-wish", text: simchaParts(s)[1] }) : null,
            h("span", { class: "gl-post-meta", text: ago(s.ts) + (n ? " · " + n + " איחולים" : "") }),
            mine && n ? h("span", { class: "sim-wishers", text: "איחלו: " + s.wishes.map(function (id) { return user(id).name; }).join(", ") }) : null),
          mine ? null : done ? h("span", { class: "sim-done", text: "איחלת" }) :
            h("button", { class: "btn sm mazal-btn", type: "button", onclick: function () { wish(s); toast("האיחול נשלח"); renderMain(); } }, "מזל טוב!"),
          // Moshe 18.12.2026 (flag ebda7dde): the removal behind three dots, not out in the row
          s.by === state.me || isAdmin() ? h("span", { class: "sim-more" },
            h("button", { class: "act sim-more-btn", type: "button", "aria-label": "אפשרויות", "aria-expanded": ui.simMore === s.id ? "true" : "false", onclick: function (e) {
              e.stopPropagation(); ui.simMore = ui.simMore === s.id ? null : s.id; ui.armed = null; renderMain();
              if (ui.simMore) setTimeout(function () { document.addEventListener("click", function off() { if (ui.simMore) { ui.simMore = null; renderMain(); } }, { once: true }); }, 0);
            } }, icon("more")),
            ui.simMore === s.id ? h("div", { class: "sim-menu", role: "menu", onclick: function (e) { e.stopPropagation(); } },
              armBtn("simcha-" + s.id, "הסרה", "ללחוץ שוב להסרה", function () {
                ui.simMore = null; state.simchas = state.simchas.filter(function (x) { return x.id !== s.id; }); save(); renderMain(); toast("הבשורה הוסרה");
              })) : null) : null);
      })) : h("p", { class: "gl-empty", text: "אין בשורות בחודש האחרון. כשיש שמחה, אפשר לבשר עליה כאן." }));
  }

  // ---------- "חידוש השבוע" (Moshe, 12.11.2026): the message written this week that got the most "חידוש" marks (💡), counted, no AI.
  // From the open discussions only (glItems), like the rest of this page; the author's own mark is not counted, nor members who asked not to be ranked.
  // The weekly mail carries the same (update-91.sql, week_chiddush), and so does the weekly summary's preview (digest)
  // the visit is the inspirations' own count (14: inspMemory, a new one after half an hour away or in a new tab); within a visit the same card stays
  // Moshe 24.11.2026: once in seven visits (the first, the eighth, the fifteenth…), one card, a different one each time; no card in the others
  function oneInspCard() {
    var v = Math.max(1, (inspMemory() || {}).visit || 1);
    if ((v - 1) % 7) return null;
    var cards = [weekQuestion(), issueCard(), inspirationStrip(), monthlyCard()].filter(Boolean);
    if (!cards.length) return null;
    return cards[Math.floor((v - 1) / 7) % cards.length];
  }
  function chiddushCount(p) { return ((p.reactions || {})["💡"] || []).filter(function (who) { return who !== p.author; }).length; }
  // all of the week's marked messages, the most marked first (4c714524: more than one "חידוש השבוע" may stand); weekChiddush is the first of them
  function weekChiddushAll(xs) {
    return xs.filter(function (x) { return x.t && !x.p.deleted && x.p.author !== AI && rankable(x.p.author) && chiddushCount(x.p) > 0; })
      .sort(function (a, b) { return chiddushCount(b.p) - chiddushCount(a.p) || b.p.ts - a.p.ts; });
  }
  function weekChiddush(xs) { return weekChiddushAll(xs)[0] || null; }
  function chiddushSeal(p) { return CHIDDUSH_SEAL && !!p && !p.deleted && !p.pending && p.author !== AI && chiddushCount(p) >= CHIDDUSH_SEAL_MIN; }
  function sealTag(p) { return h("span", { class: "ch-tag", title: chiddushWord(chiddushCount(p)), text: "חידוש" }); }
  function chiddushWord(n) { return n === 1 ? "סימון ״חידוש״ אחד" : n + " סימוני ״חידוש״"; }
  function chiddushCard() {
    var all = weekChiddushAll(glItems(glSince("week")));
    if (!all.length) return null;
    var CW_SHOW = 3, shown = ui.cwAll ? all : all.slice(0, CW_SHOW), word = all.length > 1 ? "חידושי השבוע" : "חידוש השבוע";
    return h("section", { class: "cw-card", "aria-label": word },
      h("span", { class: "cw-kicker", text: word }),
      shown.map(function (x) {
        return h("div", { class: "cw-item" },
          h("h3", { class: "cw-title", text: x.t.title }),
          h("blockquote", { class: "cw-quote", text: snippet(x.p.text || "", 320) }),
          h("div", { class: "cw-foot" },
            h("button", { class: "av-btn", type: "button", onclick: function () { openProfile(x.p.author); } }, avatar(x.p.author, "sm")),
            nameBtn(x.p.author),
            h("span", { class: "cw-n", text: chiddushWord(chiddushCount(x.p)) }),
            h("span", { class: "spacer" }),
            h("button", { class: "btn quiet sm", type: "button", onclick: function () { go(x.s.id, x.t.id, x.p.id); } }, "לקריאה בדיון")));
      }),
      all.length > CW_SHOW ? h("button", { class: "act cw-more", type: "button", onclick: function () { ui.cwAll = !ui.cwAll; renderMain(); } }, ui.cwAll ? "פחות" : "עוד " + (all.length - CW_SHOW)) : null);
  }
  // "במה עסקת לאחרונה" (Moshe 27.11.2026: "שיראה כמו 2, אבל בתוספת השורה הראשונה מהדמיה 1"): the member's own last two weeks, seen by him
  // alone. A fixed wording, no AI. On the site the numbers come from my_recent() (update-258: only his rows, only what is still open to him);
  // until it answers, or where it is not installed, from what the page already holds, which is his own and already open to him
  var myRecentSrv = { at: 0, data: null, busy: false };
  var RECENT_DAYS = 14;
  function myRecentLocal() {
    var since = Date.now() - RECENT_DAYS * 864e5, mine = (state.reads || {})[state.me] || {}, wrote = [], read = [], per = {};
    state.threads.forEach(function (t) {
      var s = space(t.spaceId); if (!s || t.deleted) return;
      var n = (t.posts || []).filter(function (p) { return p.author === state.me && !p.deleted && p.ts >= since; }).length;
      if (n) { wrote.push({ t: t.id, s: s.id, title: t.title, n: n, last: Math.max.apply(null, t.posts.map(function (p) { return p.author === state.me ? p.ts : 0; })) }); per[s.id] = (per[s.id] || 0) + n; }
      else if ((mine["t:" + t.id] || 0) >= since) read.push({ t: t.id, s: s.id, title: t.title, at: mine["t:" + t.id] });
    });
    wrote.sort(function (a, b) { return b.n - a.n || b.last - a.last; });
    read.sort(function (a, b) { return b.at - a.at; });
    // "עסקת בעיקר ב…": the tag he wrote under most (not the plain ones), else the forum he wrote in most, unless it is the general one
    var tags = {}; wrote.forEach(function (x) { var th = state.threads.find(function (t) { return t.id === x.t; }); (th.tags || []).forEach(function (g) { if (g !== "כללי" && g !== "לנשואים") tags[g] = (tags[g] || 0) + x.n; }); });
    var tg = Object.keys(tags).sort(function (a, b) { return tags[b] - tags[a]; })[0];
    var top = Object.keys(per).filter(function (id) { return space(id).name !== "בית המדרש"; }).sort(function (a, b) { return per[b] - per[a]; })[0], ts = top && space(top);
    return { main: tg || (ts ? spaceTitleNeutral(ts) : null), wrote: wrote.slice(0, 2), read: read.slice(0, 2) };
  }
  function myRecent() {
    if (LIVE && window.LADAAT_DB.myRecent && !myRecentSrv.busy && Date.now() - myRecentSrv.at > 60000) {
      myRecentSrv.busy = true;
      window.LADAAT_DB.myRecent().then(function (d) {
        var was = JSON.stringify(myRecentSrv.data); myRecentSrv.data = d || null;
        // painted again only when the server says something else than what is on the page (no flicker)
        if (d && JSON.stringify(d) !== was && ui.space === "__glance") renderMain();
      }, function () {}).then(function () { myRecentSrv.busy = false; myRecentSrv.at = Date.now(); });
    }
    return LIVE && myRecentSrv.data || myRecentLocal();
  }
  function recentCard() {
    var u = me(); if (!u) return null;
    var r = myRecent(), wrote = r.wrote || [], read = r.read || [], learn = LEARNING_STATUS && u.learningNow;
    var main = r.main;
    function link(x) { return h("button", { class: "rc-link", type: "button", onclick: function () { go(x.s, x.t); } }, "״" + x.title + "״"); }
    function list(xs, num) {
      var out = [];
      xs.forEach(function (x, i) { if (i) out.push(h("span", { class: "rc-sep", text: " · " })); out.push(link(x)); if (num) out.push(h("span", { class: "rc-n", title: x.n === 1 ? "הודעה אחת" : x.n + " הודעות", text: " " + x.n })); });
      return out;
    }
    function row(k, body) { return h("p", { class: "rc-row" }, h("span", { class: "rc-k", text: k }), h("span", null, body)); }
    var quiet = !wrote.length && !read.length;
    return h("section", { class: "rc", "aria-label": "במה עסקת לאחרונה" },
      h("div", { class: "gl-card-head" }, h("h3", { text: "במה עסקת לאחרונה" }), h("span", { class: "rc-mine", text: "רק אתה רואה את זה" })),
      h("p", { class: "rc-open", text: quiet ? "בשבועיים האחרונים לא כתבת ולא קראת כאן." : main ? "בשבועיים האחרונים עסקת בעיקר ב" + main + "." : "בשבועיים האחרונים עסקת בדיונים האלה:" }),
      wrote.length ? row("כתבת ב", list(wrote, true)) : null,
      read.length ? row("קראת ב", list(read, false)) : null,
      learn ? row("לומד כעת", u.learningNow) : null);
  }
  function renderGlance() {
    var hidden = me().noRank;
    glStatsEnsure();
    return h("div", { class: "main glance" },
      h("div", { class: "head" }, h("h2", { text: "בית המדרש במבט" }),
        state.glanceOn !== true ? h("span", { class: "chip", title: "אפשר להציג לחברים מתוך ניהול", text: "טיוטה · גלוי רק להנהלה" }) : null,
        h("span", { class: "spacer" }),
        !glCfg("quotes").hidden ? h("button", { class: "btn quiet sm gl-quotes-jump", type: "button", onclick: function () {
          var el = document.getElementById("gl-quotes"); if (!el) return; el.scrollIntoView({ behavior: STILL ? "auto" : "smooth", block: "center" });
          el.classList.remove("gl-flash"); void el.offsetWidth; el.classList.add("gl-flash");
        } }, "❦ ציטוטים נבחרים") : null,
        // "קיר בית המדרש" (Moshe 15.11.2026): the live wall of words, shown on request (36-openbook-wall.js)
        h("button", { class: "btn quiet sm gl-wall-btn", type: "button", "aria-pressed": ui.glanceWall ? "true" : "false", onclick: function () { ui.glanceWall = !ui.glanceWall; renderMain(); } }, ui.glanceWall ? "הסתרת הקיר" : "קיר בית המדרש"),
        MAZAL_TOV ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "simcha" }); } }, "מזל טוב!") : null,
        // ״החוברות החודשיות״ (39-booklets.js), like its neighbours in this row; while the newest booklet is a trial, it says so
        (bookletsLoad(), h("button", { class: "btn quiet sm gl-booklets-btn", type: "button", onclick: function () { go("__booklets"); } }, bookletsTrial() ? "החוברות החודשיות · ניסיון" : "החוברות החודשיות"))),
      ui.glanceWall ? glanceWallEl() : null,
      h("p", { class: "legend", text: "הדירוגים, הדיון החם והחידוש נלקחים מהדיונים הפתוחים בלבד, אלה שכל חבר יכול לקרוא. מרחבים פרטיים ושיחות פרטיות אינם נספרים כאן." + (hidden ? " ביקשת לא להופיע בדירוגים, ולכן שמך לא מופיע בעמוד." : "") }),
      recentCard(),
      WEEK_CARD ? weekCard() : null,
      CHIDDUSH_WEEK ? chiddushCard() : null,
      h("div", { class: "gl-grid" },
        // ״ציטוטים נבחרים״ (33-guard.js, update-114): the members by how many of their messages the committee chose; a click shows them
        glCard("quotes", "ציטוטים נבחרים", "מי שהכי הרבה מהודעותיו נבחרו. לחיצה על המספר מראה את הציטוטים", quotesCardBody, { noPeriod: true, id: "gl-quotes" }),
        glCard("likes", "אהובי בית המדרש", "מי שקיבל הכי הרבה סימונים", glRank("likes", "סימונים")),
        glCard("given", "נדיבי הסימונים", "מי שסימן הכי הרבה הודעות של אחרים", glRank("given", "סימונים")),
        glCard("posts", "מרבים לכתוב", "הכי הרבה הודעות ותגובות", glRank("posts", "הודעות")),
        glCard("tagged", "המתויגים", "מי שתויג הכי הרבה פעמים", glRank("tagged", "תיוגים")),
        glCard("newest", "ברוכים הבאים", "החברים שהצטרפו לאחרונה", function () {
          var list = state.users.filter(function (u) { return rankable(u.id) && u.joined; }).sort(function (a, b) { return b.joined - a.joined; }).slice(0, 5);
          return list.length ? h("ol", { class: "gl-list" }, list.map(function (u) { return glWho(u.id, ago(u.joined)); })) : glQuiet("all");
        }, { noPeriod: true }),
        // five lists and the simchas, then the map across the full width. "הדיון החם" and "חידוש השבוע" live in the week card at the top only.
        // The map here shows the kinds of tie only, never message numbers (those are in the management's map: ניהול › מבנה הרשת)
        MAZAL_TOV ? simchasCard() : null,
        glCard("map", "רשת הקשרים", "מי משיב למי, מי מתייג את מי ומי מסמן את דברי מי", netMap, { wide: 3, per: "all" })));
  }
  // "לומד כעת" on the profile: one line, set or cleared in place
  function learningEditor() {
    if (!LEARNING_STATUS) return null;
    var u = me();
    if (!ui.learnEdit) return h("div", { class: "learn-edit" },
      u.learningNow ? learningLine(u, "learning-now big") : h("span", { class: "learning-none", text: "עוד לא כתבת מה אתה לומד כעת." }),
      h("button", { class: "act learn-upd", type: "button", onclick: function () { ui.learnEdit = true; renderMain(); setTimeout(function () { var i = document.getElementById("learn-in"); if (i) i.focus(); }, 0); } }, "עדכון"));
    var inp = h("input", { id: "learn-in", type: "text", maxlength: "60", value: u.learningNow || "", placeholder: "למשל: מסכת שבת, פרק כלל גדול", "aria-label": "לומד כעת" });
    function done(v) { u.learningNow = v; ui.learnEdit = false; save(); render(); toast(v ? "עודכן" : "נוקה"); }
    return h("form", { class: "learn-edit", onsubmit: function (e) { e.preventDefault(); done(inp.value.trim().slice(0, 60)); } },
      icon("book"), inp,
      h("button", { class: "btn btn-main sm", type: "submit" }, "שמירה"),
      u.learningNow ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { done(""); } }, "ניקוי") : null,
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.learnEdit = false; renderMain(); } }, "ביטול"));
  }

  // every message not read yet, grouped by the discussion or chat it is in, newest place first
  function renderUnread() {
    var groups = {}, order = [];
    allItems().forEach(function (x) {
      if (!isNew(x.p, x.key) || x.p.deleted) return;
      if (!groups[x.key]) { groups[x.key] = { s: x.s, t: x.t, list: [] }; order.push(x.key); }
      groups[x.key].list.push(x);
    });
    // the same count as the sidebar's "לא נקראו" (spaceNew/countNew): with the small sign-in the page holds only the last days, and the
    // server counts older unread messages too. A place counted above what the page holds is listed with "ועוד…", so the number always
    // leads somewhere, and "סימון הכול כנקרא" reaches it too (a member's report, 18.11.2026: a badge of 1 and an empty page)
    // one line for a run of one writer (newRuns, 03a-state): its first message, with the words of the whole run
    order.forEach(function (k) {
      var g = groups[k], byId = {};
      g.list.forEach(function (x) { byId[x.p.id] = x; });
      g.list = newRuns(g.list[0].t ? g.list[0].t.posts : g.list[0].s.messages, k).map(function (run) {
        var x = byId[run[0].id];
        if (run.length === 1) return x;
        return { p: Object.assign({}, x.p, { text: run.map(function (p) { return p.text; }).filter(Boolean).join(" · ") }), s: x.s, t: x.t, key: x.key, list: x.list };
      });
    });
    var places = [];
    state.spaces.filter(canSee).forEach(function (s) {
      if (s.kind === "chat") places.push({ s: s, t: null, key: "s:" + s.id, n: countNew(s.messages || [], "s:" + s.id) });
      else threadsOf(s.id).forEach(function (t) { places.push({ s: s, t: t, key: "t:" + t.id, n: threadNew(t) }); });
    });
    places.forEach(function (pl) {
      var have = groups[pl.key] ? groups[pl.key].list.length : 0;
      if (pl.n <= have) return;
      if (!groups[pl.key]) { groups[pl.key] = { s: pl.s, t: pl.t, list: [] }; order.push(pl.key); }
      groups[pl.key].more = pl.n - have;
    });
    function lastOf(g) { return g.list.reduce(function (m, x) { return Math.max(m, x.p.ts); }, g.t ? lastTs(g.t) || 0 : 0); }
    order.sort(function (a, b) { return lastOf(groups[b]) - lastOf(groups[a]); });
    var total = order.reduce(function (n, k) { return n + groups[k].list.length + (groups[k].more || 0); }, 0);
    // a member who joined after the beit midrash already learned: two parts, "מאז שבאת" (counted, as always) and "לפני שבאת" (the
    // discussions he never opened, quietly, no count; Moshe 26.11.2026: "עם חלוקה בין מאז שבאת לבין לפני שבאת")
    var before = beforeJoinList();
    var beforePart = before.length ? [
      h("h3", { class: "disc-head", text: "לפני שבאת" }),
      h("p", { class: "bj-note", text: "מה שבית המדרש למד לפני שהגעת. " + (before.length === 1 ? "דיון אחד" : before.length + " דיונים") + " שעוד לא פתחת." }),
      h("div", { class: "panel" }, h("ul", { class: "feed bj-list" }, before.slice().sort(function (a, b) { return (b.n || 0) - (a.n || 0) || b.ts - a.ts; }).map(function (t) {
        var s = space(t.spaceId);
        return h("li", null, h("button", { class: "feed-row", type: "button", onclick: function () { go(t.spaceId, t.id); } },
          h("span", { class: "bj-ring", "aria-hidden": "true" }),
          h("span", { class: "t" }, h("span", { class: "fr-title", text: t.title }),
            h("span", { class: "where", text: (s ? spaceTitle(s) : "") + (t.n ? " · " + (t.n === 1 ? "הודעה אחת" : t.n + " הודעות") : "") }))));
      })))] : null;
    if (before.length) return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__home"); } }, "לדף האישי"),
        h("h2", { text: "לא נקראו" }), h("span", { class: "spacer" }),
        total ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          var at = Date.now(); places.forEach(function (pl) { (state.reads[state.me] = state.reads[state.me] || {})[pl.key] = at; });
          save(); renderMain(); toast("ההודעות החדשות סומנו כנקראו");
        } }, "סימון הכול כנקרא") : null),
      h("h3", { class: "disc-head", text: "הודעות חדשות שלא קראת" + (total ? " · " + total : "") }),
      order.length ? order.map(unreadGroup) : h("p", { class: "bj-note", text: "קראת את כל ההודעות החדשות." }),
      beforePart);
    function unreadGroup(k) {
      var g = groups[k], more = g.more || 0;
      g.list.sort(function (a, b) { return a.p.ts - b.p.ts; });
      var open = function () { go(g.s.id, g.t ? g.t.id : null, g.list.length ? g.list[0].p.id : null); };
      return h("div", { class: "panel" },
        h("h4", null, h("button", { class: "unread-place", type: "button", onclick: open },
          g.t ? g.t.title : spaceTitle(g.s), h("span", { class: "new-pill", text: (g.list.length + more) + " חדשות" }),
          h("span", { class: "where", text: g.t ? spaceTitle(g.s) : "צ'אט" }))),
        g.list.length ? h("ul", { class: "feed" }, g.list.map(function (x) { return feedRow(x); })) : null,
        more ? h("p", { style: "margin:0;padding:4px 16px 12px" }, h("button", { class: "act", type: "button", onclick: function () { go(g.s.id, g.t ? g.t.id : null); } },
          (g.list.length ? "ועוד " : "") + (more === 1 ? "הודעה אחת" : more + " הודעות") + " מלפני כמה ימים · לפתיחה")) : null);
    }
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__home"); } }, "לדף האישי"),
        h("h2", { text: "הודעות שלא קראת" }), h("span", { class: "chip pub", text: total + " הודעות" }),
        h("span", { class: "spacer" }),
        // from here to all the last messages too, read or not (a member, 28.11.2026: "להוסיף כאן כפתור לכל ההודעות האחרונות שנכתבו")
        FORUM_RECENT && space("general") ? h("button", { class: "btn quiet sm unread-recent", type: "button", title: "ההודעות האחרונות מכל הדיונים, החדשה ראשונה",
          onclick: function () { ui.forumRecent = "general"; go("general"); } }, icon("msgs"), "ההודעות האחרונות") : null,
        total ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          var at = Date.now(); places.forEach(function (pl) { (state.reads[state.me] = state.reads[state.me] || {})[pl.key] = at; });
          save(); go("__home"); toast("הכול סומן כנקרא");
        } }, "סימון הכול כנקרא") : null),
      order.length ? order.map(function (k) {
        var g = groups[k], more = g.more || 0;
        g.list.sort(function (a, b) { return a.p.ts - b.p.ts; });
        var open = function () { go(g.s.id, g.t ? g.t.id : null, g.list.length ? g.list[0].p.id : null); };
        return h("div", { class: "panel" },
          h("h4", null, h("button", { class: "unread-place", type: "button", onclick: open },
            g.t ? g.t.title : spaceTitle(g.s), h("span", { class: "new-pill", text: (g.list.length + more) + " חדשות" }),
            h("span", { class: "where", text: g.t ? spaceTitle(g.s) : "צ'אט" }))),
          g.list.length ? h("ul", { class: "feed" }, g.list.map(function (x) { return feedRow(x); })) : null,
          more ? h("p", { style: "margin:0;padding:4px 16px 12px" }, h("button", { class: "act", type: "button", onclick: function () { go(g.s.id, g.t ? g.t.id : null); } },
            (g.list.length ? "ועוד " : "") + (more === 1 ? "הודעה אחת" : more + " הודעות") + " מלפני כמה ימים · לפתיחה")) : null);
      }) : emptyAct("קראת הכול. כשתגיע הודעה חדשה, היא תחכה לך כאן.", "לדף האישי", function () { go("__home"); }));
  }

  // a short thought from the home page, without opening a full thread: it becomes a thread of its own in the open forum
  // (marked "שיח פתוח", its title the first words of the thought), so it is read, answered, tagged and mailed like any other
  function quickTitle(text) {
    // the words only: a link inside the line (an otzaria:// source, 16.11.2026) gave the title its address
    var first = plainShow(text.split(/\n/)[0]).trim(), m = /^(.{12,}?[.?!:])(\s|$)/.exec(first), t = m ? m[1] : first;
    if (t.length > 70) { var sp = t.lastIndexOf(" ", 70); t = t.slice(0, sp > 35 ? sp : 70) + "…"; }
    return t;
  }
  function quickShare() {
    var s = space("general"); if (!s || !canSee(s)) return null;
    var ta = draftInput("textarea", "qs-home", "מה על לבך? מחשבה קצרה, חידוש בשורה או שתיים, שאלה.", { rows: 2, maxlength: "500", rich: true });
    function send(e) {
      if (e) e.preventDefault();
      var text = ta.value.trim(); if (!text) return;
      var p = { id: uid("p"), author: state.me, text: text, ts: Date.now(), reactions: {} };
      var tg = mentionedIds(text); if (tg.length) p.mentions = tg;
      var t = { id: uid("t"), spaceId: s.id, title: quickTitle(text), author: state.me, ts: Date.now(), posts: [p], tags: [], flavor: "open" };
      state.threads.push(t); tagMails(state, p, s, t); autoFollow(t); newThreadNotes(state, s, t, p);
      delete ui.drafts["qs-home"]; save(); render(); toast("פורסם בפורום");
      aiCheckPost(s, t, p);
    }
    ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) send(e); });
    // the simplification scan (12.11.2026): "פרסום" comes only once there are words in the box, and goes again when it is emptied
    var pubBtn = h("button", { class: "btn btn-main sm qs-pub", type: "submit" }, "פרסום");
    function pubSync() { pubBtn.hidden = !String(ta.value || "").trim(); }
    pubSync(); ta.addEventListener("input", pubSync); ta.addEventListener("keyup", pubSync);
    return h("form", { class: "qshare", onsubmit: send, "aria-label": "מחשבה קצרה" },
      h("div", { class: "row", style: "gap:6px;align-items:center" }, h("span", { class: "qs-kicker", text: "מחשבה קצרה" }), h("span", { class: "spacer" }),
        ta.rich ? h("button", { class: "act", type: "button", title: "סרגל העיצוב", "aria-label": "סרגל העיצוב", "aria-expanded": ui.qsBar ? "true" : "false", style: "padding:0 8px;font-size:1.05rem;line-height:1.3;color:var(--muted)", onclick: function (ev) {
          ui.qsBar = !ui.qsBar; var f = ev.currentTarget.closest("form"), bar = f && f.querySelector(".fmt-bar");
          if (bar) bar.style.display = ui.qsBar ? "" : "none"; ev.currentTarget.setAttribute("aria-expanded", ui.qsBar ? "true" : "false");
        } }, "⋯") : null), ta.rich ? (function () { var bar = fmtBar("qs-home"); if (!ui.qsBar) bar.style.display = "none"; return bar; })() : null, ta,
      h("div", { class: "row" }, h("span", { class: "where", text: "תתפרסם בפורום כשרשור של שיח פתוח" }), h("span", { class: "spacer" }), pubBtn));
  }

  // "מה חדש מאז ביקורך": what is unread (the same read marks as everywhere else), by place, newest first; nothing at all when nothing is new
  // audit 10.11.2026: a row that joins a home list while the page is open (a live message from someone else) eases in once;
  // the first drawing of each list, a redraw, and a row that only moved up stay still
  var ROWS = {};
  function rowMarker(group) {
    var first = !ROWS[group], known = ROWS[group] || (ROWS[group] = {});
    return function (k) { var isNew = !first && !known[k] && !STILL; known[k] = 1; return isNew ? "row-in" : ""; };
  }
  var sinceWasEmpty = null;
  // "מה שנלמד לפני שהצטרפת" (update-245, Moshe approved the mockup 26.11.2026): for a member who joined after the beit midrash already
  // learned, what came before is offered quietly, no count and no "new": the central discussions, then the two most written-in topics,
  // three each, a thin ring beside each. "להסתיר" folds it away for good (prefs.bjHide)
  // the list comes from the server once a visit (before_join_threads): the page holds only the last days' discussions
  function beforeJoinList() {
    if (!newMember() || !LIVE || !window.LADAAT_DB || !window.LADAAT_DB.beforeJoinThreads) return [];
    if (ui.bjList === undefined) { ui.bjList = null; window.LADAAT_DB.beforeJoinThreads().then(function (l) { ui.bjList = l || []; renderMain(); }, function () { ui.bjList = []; }); }
    var reads = state.reads[state.me] || {};
    return (ui.bjList || []).filter(function (t) { var s = space(t.spaceId); return s && canSee(s) && !reads["t:" + t.id]; });
  }
  function beforeJoinPanel(list) {
    if (!list.length || prefsOf(state.me).bjHide) return null;
    var size = function (t) { return t.n || 0; }, byMost = function (a, b) { return size(b) - size(a) || b.ts - a.ts; };
    var central = list.slice().sort(byMost).slice(0, 3), used = central.map(function (t) { return t.id; });
    var tagN = {}; list.forEach(function (t) { (t.tags || []).forEach(function (g) { tagN[g] = (tagN[g] || 0) + 1; }); });
    var cols = [["המרכזיים", central]];
    Object.keys(tagN).sort(function (a, b) { return tagN[b] - tagN[a]; }).forEach(function (g) {
      if (cols.length >= 3) return;
      var ts = list.filter(function (t) { return used.indexOf(t.id) === -1 && (t.tags || []).indexOf(g) !== -1; }).sort(byMost).slice(0, 3);
      if (ts.length) { cols.push([g, ts]); ts.forEach(function (t) { used.push(t.id); }); }
    });
    return h("div", { class: "panel bj-panel", id: "bj-panel", role: "region", "aria-label": "מה שנלמד לפני שהצטרפת" },
      h("div", { class: "bj-head" }, h("h4", { text: "מה שנלמד לפני שהצטרפת" }), h("span", { class: "spacer" }),
        h("button", { class: "bj-hide", type: "button", onclick: function () { prefsOf(state.me).bjHide = true; save(); renderMain(); } }, "להסתיר")),
      h("p", { class: "bj-note", text: "מה שבית המדרש למד לפני שהגעת. אפשר להתחיל מהמרכזיים." }),
      h("div", { class: "bj-grid" }, cols.map(function (c) {
        return h("div", null, h("h6", { text: c[0] }), h("ul", null, c[1].map(function (t) {
          return h("li", null, h("button", { type: "button", "aria-label": t.title + ", עוד לא נפתח", onclick: function () { go(t.spaceId, t.id); } },
            h("span", { class: "bj-ring", "aria-hidden": "true" }), h("span", { text: t.title })));
        })));
      })));
  }
  function sinceVisitPanel() {
    var mark = rowMarker("since"), groups = {}, order = [], total = 0;
    allItems().forEach(function (x) {
      if (!isNew(x.p, x.key) || x.p.deleted || x.p.pending) return;
      var g = groups[x.key]; if (!g) { g = groups[x.key] = { s: x.s, t: x.t, n: 0, last: x.p }; order.push(x.key); }
      g.n++; total++; if (x.p.ts > g.last.ts) g.last = x.p;
    });
    var appears = sinceWasEmpty === true && !!total && !STILL; sinceWasEmpty = !total;
    if (!total) return null;
    order.sort(function (a, b) { return groups[b].last.ts - groups[a].last.ts; });
    order = favFirst(order, function (k) { return groups[k].last.author; });   // by the ranking of who wrote last, nothing left out
    // and what is new in the member's own groups comes first of all
    order = order.filter(function (k) { return !groups[k].s.public; }).concat(order.filter(function (k) { return groups[k].s.public; }));
    return h("div", { class: "panel since-panel" + (appears ? " row-in" : "") }, h("h4", null, "מה חדש מאז ביקורך"),
      h("ul", { class: "act-list" }, order.slice(0, 6).map(function (k) {
        var g = groups[k];
        return h("li", { class: mark(k) }, h("button", { type: "button", onclick: function () { go(g.s.id, g.t ? g.t.id : null); } },
          h("span", { class: "nm" }, h("b", { text: g.t ? g.t.title : spaceTitle(g.s) }), h("br"),
            h("span", { class: "where", text: (g.t ? spaceTitle(g.s) + " · " : "") + user(g.last.author).name + " · " + ago(g.last.ts) })),
          h("span", { class: "new-pill", text: g.n + (g.n === 1 ? " חדשה" : " חדשות") })));
      })),
      h("div", { style: "padding:6px 16px 12px" },h("button", { class: "act", type: "button", onclick: function () { go("__unread"); } }, "לרשימה המלאה")));
  }

  // the home page's cards come in one after another, only the first time it is reached in a visit (never on a return or a live redraw)
  var homeEntered = false;
  function homeIn() {
    if (homeEntered || STILL) return "";
    homeEntered = true;
    setTimeout(function () { document.querySelectorAll(".home-grid.home-in").forEach(function (g) { g.classList.remove("home-in"); }); }, 1400);
    return " home-in";
  }
  // "ממתין לתשובתך" (Moshe 12.11.2026), first in the home page's wide column: who tagged the member or answered them in the last month and
  // has not been answered since, one row per discussion, each with its own "השב". Above the list, the member's week in one quiet line
  // (what took the place of the "השבוע שלך" card and of the "תייגו אותך" and "הגיבו לך" lists). Nothing at all when nobody is waiting
  // the list itself: one row per discussion, without what the member let go
  function awaitingList(items) {
    var since = Date.now() - 30 * DAY;
    // "אין צורך לענות" (Moshe 12.11.2026): messages the member let go, by message, in the member's prefs (kept across devices);
    // a new mention or reply is a new message and comes up as usual
    var off = prefsOf(state.me).awaitOff || [];
    var seenKey = {};
    return (items || allItems()).filter(function (x) {
      return x.p.ts >= since && !x.p.deleted && !x.p.pending && !isBlocked(x.p.author) && (mentionsMe(x.p) || repliesToMe(x)) && awaitingMe(x) && off.indexOf(x.p.id) === -1;
    }).sort(function (a, b) { return b.p.ts - a.p.ts; }).filter(function (x) { if (seenKey[x.key]) return false; seenKey[x.key] = 1; return true; });
  }
  function awaitPanel(capped) {
    var now = Date.now(), week = now - 7 * DAY, items = allItems();
    var waiting = awaitingList(items);
    ui.awaitShown = !!waiting.length;   // the tour skips its step on this panel when it is not drawn
    if (!waiting.length) return null;
    // the line "השבוע שלך" is gone (the simplification scan, 12.11.2026)
    var list = capped("await", waiting, 4);
    function setOff(list) { prefsOf(state.me).awaitOff = list.slice(-300); save(); renderMain(); tabTitle(); }
    function letGo(pid) {
      setOff((prefsOf(state.me).awaitOff || []).concat(pid));
      toast("הוסר");
      var tb = document.querySelector(".toast");
      if (tb) tb.appendChild(h("button", { class: "toast-undo", type: "button", onclick: function () {
        setOff((prefsOf(state.me).awaitOff || []).filter(function (id) { return id !== pid; })); tb.remove();
      } }, "ביטול"));
    }
    function reply(x) {
      var key = x.t ? x.t.id : x.s.id;
      go(x.s.id, x.t ? x.t.id : null);
      setTimeout(function () { startReply(key, x.p, false); }, 0);
    }
    return h("div", { class: "panel await" },
      h("h4", null, "ממתין לתשובתך", h("span", { class: "aw-n", text: String(waiting.length) })),
      h("ul", { class: "feed aw-list" }, list.shown.map(function (x) {
        var li = feedRow(x, false);
        li.classList.add("aw-li");
        li.appendChild(h("button", { class: "aw-reply", type: "button", title: "תגובה ל" + user(x.p.author).name + ", ישר בדיון", onclick: function () { reply(x); } }, icon("reply"), "השב"));
        li.appendChild(h("button", { class: "aw-off", type: "button", title: "אין צורך לענות", "aria-label": "אין צורך לענות ל" + user(x.p.author).name, onclick: function () { letGo(x.p.id); } }, icon("check"), "פתור"));
        return li;
      })), list.more);
  }
  // "שאלות שטרם נענו": questions in the open forums of the last two months that nobody but their writer has answered yet; the member's own are left out
  function openQuestionsPanel(capped) {
    var since = Date.now() - 60 * DAY;
    var qs = visibleThreads().filter(function (t) {
      var sp = space(t.spaceId);
      if (!sp || !sp.public || sp.kind !== "forum" || t.kind === "article" || t.kind === "inspiration" || t.ts < since || t.author === state.me) return false;
      if (flavorsOf(t).indexOf("question") === -1 && !/[?？]\s*$/.test(t.title || "")) return false;
      return !t.posts.some(function (p, i) { return i > 0 && !p.deleted && !p.pending && p.author !== t.author; });
    }).sort(function (a, b) { return b.ts - a.ts; });
    if (!qs.length) return null;
    var list = capped("openq", qs, 4);
    return h("div", { class: "panel openq" }, h("h4", null, "שאלות שטרם נענו"),
      h("ul", { class: "act-list" }, list.shown.map(function (t) {
        return h("li", null, h("button", { type: "button", onclick: function () { go(t.spaceId, t.id); } },
          icon("msgs"), h("span", { class: "nm" }, h("b", { class: "oq-t", text: t.title }), h("br"),
            h("span", { class: "where", text: user(t.author).name + " · " + ago(t.ts) }))));
      })), list.more);
  }
  // one notice at a time at the top of the home page (Moshe 12.11.2026), instead of a stack: the most needed one, by this order
  function homeNotice() {
    // "מה זה לדעת" left the home page (Moshe 24.11.2026): a new member reads it in the welcome window; the card stays here, unused, for now
    var about = false ? h("div", { class: "about-card" },
      h("div", { class: "row" }, h("b", { text: FEATURES.aboutTitle }), h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function (ev) { dismissCard(ev.currentTarget.closest(".about-card"), function () { (state.aboutSeen = state.aboutSeen || {})[state.me] = true; save(); renderMain(); }); if (FEATURES.guide) toast("אפשר לקרוא שוב ב״מדריך לאתר״"); } }, "הבנתי, להסתיר")),
      h("p", { text: T("home.about") })) : null;
    // the nudge to choose favourites waits for the fourth visit (the quiet entry)
    return phoneNotice() || about || (calmVisit() >= 4 ? favNudgeCard() : null) || (FEATURES.haredi ? h("div", { class: "home-dedication", text: T("site.dedication") }) : null);
  }
  // the panel at the top of בית המדרש (Moshe 14.12.2026, it stood on the personal page): the book, the name, the greeting, "סימון הכול כנקרא"
  function homeHero() {
    var pref = prefsOf(state.me), total = unreadAll(), beforeOld = beforeJoinList();
    // no address by default: the photo is inside the style sheet (--hero-gevilim, 22-hero-photo.css); only heroCheck's fallback sets one
    return h("div", { class: "home-hero", style: FEATURES.photos && bookPhoto ? "--hero-img:url('" + bookPhoto + "')" : null },
      h("div", null,
        h("h2", { text: FEATURES.kollelBrand ? T("site.brand") : "בית המדרש" }),
        h("p", null, "שלום " + first(state.me) + ". ",
          total ? h("button", { class: "unread-link", type: "button", title: "להצגת כל ההודעות שלא קראת", onclick: function () { go("__unread"); } }, total === 1 ? "יש הודעה אחת שלא קראת" : "יש " + total + " הודעות שלא קראת") : "קראת הכול."),
        // what was learned before the member joined: one soft line, no count of messages (update-245, Moshe 26.11.2026)
        beforeOld.length && !pref.bjHide ? h("p", { class: "before-line" }, "לפני שבאת נלמדו כאן " + (beforeOld.length === 1 ? "דיון אחד" : beforeOld.length + " דיונים") + " · ",
          h("button", { type: "button", onclick: function () { go("__home"); setTimeout(function () { var el = document.getElementById("bj-panel"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60); } }, "לעיון")) : null,
        hanukkahLine()),
      h("span", { class: "spacer" }),
      total ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
        var at = Date.now(), reads = (state.reads[state.me] = state.reads[state.me] || {});
        allItems().forEach(function (x) { reads[x.key] = at; });
        // every place the number counts (unreadAll), also those the page has not loaded, so it reaches 0 (weekly AI-team scan, 22.11.2026)
        state.spaces.filter(canSee).forEach(function (s) {
          if (s.kind === "chat") reads["s:" + s.id] = at;
          else threadsOf(s.id).forEach(function (t) { reads["t:" + t.id] = at; });
        });
        save(); render(); toast("הכול סומן כנקרא");
      } }, "סימון הכול כנקרא") : null);
  }
  function renderHome() {
    // recent public discussions with the words of their latest message (public forums only; closed tags and removed items never get here:
    // visibleThreads leaves them out, and a deleted message is skipped)
    var recent = visibleThreads().filter(function (t) { var sp = space(t.spaceId); return sp.public && !sp.fixed && sp.kind === "forum"; })
      .map(function (t) { var last = null; for (var i = t.posts.length - 1; i >= 0; i--) { if (!t.posts[i].deleted && !t.posts[i].pending) { last = t.posts[i]; break; } } return last ? { t: t, p: last } : null; })
      .filter(Boolean).sort(function (a, b) { return b.p.ts - a.p.ts; });
    // of the 30 freshest, what fits this member first ("for you"), then older ones by time; up to 48 are drawn, and balanceHome keeps
    // as many as end level with the other column, measured after drawing and again on resize (never fewer than 6; Moshe 10.11.2026)
    recent = recent.slice(0, 30).map(function (x, i) { return [x, i, threadScore(x.t)]; }).sort(function (a, b) { return b[2] - a[2] || a[1] - b[1]; }).map(function (x) { return x[0]; }).concat(recent.slice(30, 48));
    // the side column's lists stay short, with a quiet "עוד" for the rest, so the two columns end together
    function capped(key, items, n) {
      if ((ui.homeMore || {})[key] || items.length <= n) return { shown: items, more: null };
      return { shown: items.slice(0, n), more: h("button", { class: "home-more", type: "button", onclick: function () { (ui.homeMore = ui.homeMore || {})[key] = true; renderMain(); } },
        "עוד " + (items.length - n), h("span", { class: "home-more-chev", "aria-hidden": "true" })) };
    }
    var fl = capped("follows", follows().map(thread).filter(function (t) { return t && canSee(space(t.spaceId)); }), 4);
    var events = visibleEvents().filter(function (e) { return e.ts >= Date.now() - 3 * 3600000; }).sort(function (a, b) { return a.ts - b.ts; }).slice(0, 2);
    var pref = prefsOf(state.me);
    var myMail = state.outbox.filter(function (m) { return m.to === state.me; }).length;
    var total = unreadAll();   // unread messages, the same number as "לא נקראו" in the side bar (the numbers rule, Moshe 22.11.2026)
    var beforeOld = beforeJoinList();

    return h("div", { class: "main" },
      // the panel with the book moved to the top of בית המדרש (Moshe 14.12.2026); here, under the Torah scroll, a quiet title
      h("div", { class: "head home-title" }, h("h2", { text: "הדף האישי" })),
      homeNotice(),
      // one inspiration card a visit (Moshe 24.11.2026, the simplification scan 12.11, item 10): "שאלת השבוע", the issue on the agenda,
      // the inspirations' strip and the monthly summary take turns, one in each visit, so the page opens light; each stays on its own page
      typeof weekDiscussedStrip === "function" ? weekDiscussedStrip() : null,
      oneInspCard(),
      h("div", { class: "home-grid" + homeIn() },
        h("div", { class: "main" },
          beforeJoinPanel(beforeOld),
          // Moshe 19.11.2026: the right column opens with the latest discussions, with a quiet "כל ההודעות האחרונות" at the left of their heading
          // (the forum's "אחרונות" view); "ממתין לתשובתך" and "מה חדש מאז ביקורך" follow below. No frame or box is added
          h("div", { class: "panel" },
            h("h4", { class: "has-all" }, W("דיונים ומאמרים אחרונים", "חידושים ומאמרים אחרונים"),
              // "נדודים" (to an old discussion, at random) beside it (Moshe 16.12.2026; it left the head of the beit midrash)
              typeof wanderBtn === "function" ? wanderBtn() : null,
              FORUM_RECENT && space("general") ? h("button", { class: "home-all-recent", type: "button", onclick: function () { ui.forumRecent = "general"; go("general"); } }, "כל ההודעות האחרונות") : null),
            recent.length ? h("ul", { class: "feed home-excerpts" }, (function () { var mark = rowMarker("recent"); return recent.map(function (x) {
              var r = feedRow({ p: x.p, s: space(x.t.spaceId), t: x.t, key: "t:" + x.t.id }, false, true), c = mark(x.t.id); if (c && r && r.classList) r.classList.add(c); return r;
            }); })()) : h("div", { class: "empty", text: W("עוד אין דיונים.", "עוד אין חידושים.") }),
            h("div", { style: "padding:10px 16px" }, h("button", { class: "act", type: "button", onclick: function () { go("general"); } }, W(H("לכל הדיונים בפורום", "לכל הדיונים בבית המדרש"), "לכל החידושים בבית המדרש")))),
          awaitPanel(capped),
          sinceVisitPanel()),
        h("div", { class: "main" },
          learnPanel(),
          quickShare(),
          openQuestionsPanel(capped),
          // the member's own lists live here, not in the sidebar (Moshe, 6.11.2026)
          h("div", { class: "panel" }, h("h4", null, "הרשימות שלך"),
            h("ul", { class: "act-list" },
              h("li", null, h("button", { type: "button", onclick: function () { go("__saved"); } }, icon("bookmark"), h("span", { class: "nm", text: "שמורים" }))),
              h("li", null, h("button", { type: "button", onclick: function () { go("__drafts"); } }, icon("msgs"), h("span", { class: "nm", text: "טיוטות" }),
                draftEntries().n ? h("span", { class: "new-pill", text: String(draftEntries().n) }) : null)))),
          fl.shown.length ? h("div", { class: "panel" }, h("h4", null, "במעקב שלך"),
            h("ul", { class: "act-list" }, fl.shown.map(function (t) {
              var n = threadNew(t);
              return h("li", null, h("button", { type: "button", onclick: function () { go(t.spaceId, t.id); } },
                icon("bookmark"), h("span", { class: "nm", text: t.title }), n ? h("span", { class: "new-pill", text: n + " חדשות" }) : null));   // no "אין חדש" (the simplification scan): a number only when something is new
            })), fl.more) : null,
          // empty panels are not drawn (Moshe 12.11.2026)
          events.length ? h("div", { class: "panel" }, h("h4", null, S("סיומים קרובים")),
            h("ul", { class: "act-list" }, events.map(function (e) {
              return h("li", null, h("button", { type: "button", onclick: function () { go("__events"); } },
                icon("cal"), h("span", { class: "nm" }, h("b", { text: e.title }), h("br"), h("span", { class: "where", text: heDate(e.ts) + " · " + hm(e.ts) + " · " + e.place }))));
            }))) : null
        )
      )
    );
  }
