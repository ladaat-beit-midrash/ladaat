  // ---------- network view (admin only) ----------
  // on the real site the management cannot read other members' private spaces, so the ties and counts come from the server
  // (network_structure, update-32.sql): numbers and member ids only, no content and no space names
  var netSrv = { at: 0, data: null, busy: false };
  function netEnsure() {
    if (!LIVE || !window.LADAAT_DB.network || netSrv.busy || Date.now() - netSrv.at < 30000) return;
    netSrv.busy = true;
    window.LADAAT_DB.network().then(function (d) { netSrv.data = d; }, function () {})
      .then(function () { netSrv.busy = false; netSrv.at = Date.now(); if (netSrv.data && ui.space === "__network") renderMain(); });
  }
  function renderNetwork() {
    netEnsure();
    var srv = LIVE ? netSrv.data : null;
    var since = Date.now() - 30 * DAY;
    var priv = state.spaces.filter(function (s) { return !s.public; });
    var msgs30 = 0;
    var perUser = {};
    state.users.forEach(function (u) { perUser[u.id] = { msgs: 0, last: 0, spaces: 0, ties: {} }; });
    state.spaces.forEach(function (s) {
      itemsOfSpace(s).forEach(function (p) {
        if (p.ts >= since) msgs30++;
        var pu = perUser[p.author];
        if (pu) { if (p.ts >= since) pu.msgs++; pu.last = Math.max(pu.last, p.ts); }
      });
    });
    var edges = {};
    priv.forEach(function (s) {
      s.members.forEach(function (a) {
        if (perUser[a]) perUser[a].spaces++;
        s.members.forEach(function (b) {
          if (a < b) { var k = a + "|" + b; edges[k] = (edges[k] || 0) + 1; }
          if (a !== b && perUser[a]) perUser[a].ties[b] = 1;
        });
      });
    });
    var privCount = priv.length;
    if (srv) {
      msgs30 = srv.msgs30 || 0; privCount = srv.private || 0; edges = {};
      (srv.edges_spaces || []).forEach(function (e) { edges[e[0] + "|" + e[1]] = e[2]; });
      state.users.forEach(function (u) {
        var m = (srv.members || {})[u.id] || {}, ties = {};
        for (var i = 0; i < (m.ties || 0); i++) ties["k" + i] = 1;
        perUser[u.id] = { msgs: m.msgs || 0, last: m.last || 0, spaces: m.spaces || 0, ties: ties };
      });
    }
    var active = state.users.filter(function (u) { return perUser[u.id].msgs > 0; }).length;

    // second kind of tie: who replies to or tags whom, across every space
    var talk = {}, daily = {};
    state.users.forEach(function (u) { daily[u.id] = new Array(30).fill(0); });
    function tie(a, b) { if (!a || !b || a === b || a === AI || b === AI) return; var k = a < b ? a + "|" + b : b + "|" + a; talk[k] = (talk[k] || 0) + 1; }
    state.spaces.forEach(function (s) {
      var lists = s.kind === "chat" ? [s.messages] : threadsOf(s.id).map(function (t) { return t.posts; });
      lists.forEach(function (list) {
        var byId = {}; list.forEach(function (p) { byId[p.id] = p; });
        list.forEach(function (p) {
          if (p.replyTo && byId[p.replyTo]) tie(p.author, byId[p.replyTo].author);
          state.users.forEach(function (u) { if (String(p.text).indexOf("@" + u.name) !== -1) tie(p.author, u.id); });
          var dayAgo = Math.floor((Date.now() - p.ts) / DAY);
          if (daily[p.author] && dayAgo >= 0 && dayAgo < 30) daily[p.author][29 - dayAgo]++;
        });
      });
    });
    if (srv) {
      talk = {}; (srv.edges_talk || []).forEach(function (e) { talk[e[0] + "|" + e[1]] = e[2]; });
      state.users.forEach(function (u) { var m = (srv.members || {})[u.id]; daily[u.id] = m && m.daily && m.daily.length === 30 ? m.daily : new Array(30).fill(0); });
    }
    var useTalk = ui.netMode === "talk", E = useTalk ? talk : edges, sel = ui.netSel;
    var maxE = Object.keys(E).reduce(function (m, k) { return Math.max(m, E[k]); }, 1);

    var W = 420, cx = 210, cy = 190, R = 145, pos = {};
    state.users.forEach(function (u, i) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / state.users.length;
      pos[u.id] = { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
    });
    var NS = "http://www.w3.org/2000/svg";
    function sv(tag, attrs, text) { var el = document.createElementNS(NS, tag); for (var k in attrs) el.setAttribute(k, attrs[k]); if (text) el.textContent = text; return el; }
    var svg = sv("svg", { viewBox: "0 0 " + W + " 385", role: "img", "aria-label": "מפת הקשרים בין חברי הרשת" });
    // the same look as the members' map: no guide rings, soft blue ties whose weight and depth follow their strength, gold for the chosen member
    Object.keys(E).forEach(function (k) {
      var ab = k.split("|"), p1 = pos[ab[0]], p2 = pos[ab[1]];
      if (!p1 || !p2) return;
      var on = !sel || ab[0] === sel || ab[1] === sel;
      var mx = (p1.x + p2.x) / 2 + (cy - (p1.y + p2.y) / 2) * .18, my = (p1.y + p2.y) / 2 + ((p1.x + p2.x) / 2 - cx) * -.18;
      svg.appendChild(sv("path", { d: "M" + p1.x + " " + p1.y + " Q" + mx + " " + my + " " + p2.x + " " + p2.y, fill: "none",
        style: "stroke:" + (sel && on ? "var(--pres-gold)" : "var(--accent)") + ";transition:stroke-opacity .24s ease", "stroke-opacity": on ? (sel ? .8 : .14 + .4 * E[k] / maxE) : .05, "stroke-width": .7 + 2.6 * E[k] / maxE, "stroke-linecap": "round" }));
    });
    state.users.forEach(function (u) {
      var p = pos[u.id], r = 10 + Math.min(perUser[u.id].msgs, 10) * 1.1;
      var dim = sel && sel !== u.id && !E[u.id < sel ? u.id + "|" + sel : sel + "|" + u.id];
      var g = sv("g", { tabindex: "0", role: "button", "aria-label": u.name, style: "cursor:pointer;opacity:" + (dim ? .3 : 1) });
      g.appendChild(sv("title", {}, u.name + " · " + perUser[u.id].msgs + " הודעות ב-30 יום"));
      // the presence ring (gold, thin, set apart) when the member is on the site; the chosen member a deep blue seal with a gold rim
      g.appendChild(sv("circle", { cx: p.x, cy: p.y, r: r, style: "fill:" + (sel === u.id ? "var(--accent)" : "color-mix(in srgb, var(--accent) 10%, var(--surface))") + ";stroke:" + (sel === u.id ? "var(--pres-gold)" : "color-mix(in srgb, var(--accent) 55%, transparent)"), "stroke-width": sel === u.id ? 1.5 : 1 }));
      g.appendChild(sv("circle", { cx: (p.x + r * .707).toFixed(1), cy: (p.y - r * .707).toFixed(1), r: 3.6, "data-pres": u.id, class: "net-ring" + (isHere(u.id) ? " on" : "") }));
      g.appendChild(sv("text", { x: p.x, y: p.y + 5, "text-anchor": "middle", style: "fill:" + (sel === u.id ? "var(--surface)" : "var(--accent)"), "font-size": 14, "font-weight": 700, "font-family": "Frank Ruhl Libre, serif", "pointer-events": "none" }, u.name.charAt(0)));
      var below = p.y > cy + 10, ly = below ? p.y + r + 16 : p.y - r - 8;
      g.appendChild(sv("text", { x: p.x, y: ly, "text-anchor": "middle", style: "fill:var(--ink)", "font-size": 13.5, "font-weight": sel === u.id ? 700 : 500, "font-family": "Frank Ruhl Libre, serif" }, first(u.id)));
      var choose = function () { ui.netSel = sel === u.id ? null : u.id; renderMain(); };
      g.addEventListener("click", choose);
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); } });
      svg.appendChild(g);
    });

    function detail() {
      if (!sel) return h("div", { class: "detail" },
        h("p", { class: "legend", text: "לחץ על אדם במפה כדי לראות את הקשרים שלו, את המרחבים שהוא חבר בהם ואת קצב הפעילות שלו." }),
        h("div", { class: "tags" }, state.users.map(function (u) {
          return h("button", { class: "tag", type: "button", style: "border:none;cursor:pointer", onclick: function () { ui.netSel = u.id; renderMain(); } }, u.name);
        })));
      var u = user(sel), pu = perUser[sel];
      var contacts = Object.keys(E).filter(function (k) { return k.split("|").indexOf(sel) !== -1; })
        .map(function (k) { var ab = k.split("|"); return { id: ab[0] === sel ? ab[1] : ab[0], w: E[k] }; })
        .sort(function (a, b) { return b.w - a.w; }).slice(0, 5);
      var cMax = contacts.reduce(function (m, c) { return Math.max(m, c.w); }, 1);
      var inSpaces = state.spaces.filter(function (s) { return members(s).indexOf(sel) !== -1; });
      var days = daily[sel], dMax = Math.max.apply(null, days.concat([1]));
      var spark = sv("svg", { viewBox: "0 0 300 44", style: "width:100%;height:auto", role: "img", "aria-label": "הודעות ביום, 30 הימים האחרונים" });
      days.forEach(function (n, i) {
        var hgt = n ? 4 + 34 * n / dMax : 2;
        spark.appendChild(sv("rect", { x: i * 10 + 1, y: 40 - hgt, width: 8, height: hgt, rx: 2, style: "fill:var(--accent);opacity:" + (n ? 1 : .25) }));
      });
      return h("div", { class: "detail" },
        h("div", { class: "who" }, avatar(sel, "lg"), h("div", null, h("b", { text: u.name }), h("div", { class: "where", style: "color:var(--muted);font-size:.88rem", text: u.title || "" })),
          h("span", { class: "spacer" }), h("button", { class: "act", type: "button", onclick: function () { openProfile(sel); } }, "לפרופיל")),
        h("div", { class: "kv" },
          h("div", null, h("b", { text: String(pu.msgs) }), h("span", { text: "הודעות ב-30 יום" })),
          h("div", null, h("b", { text: String(srv ? pu.spaces : inSpaces.length) }), h("span", { text: "מרחבים" })),
          h("div", null, h("b", { text: String(contacts.length) }), h("span", { text: useTalk ? "בני שיח" : "שותפים במרחבים" }))),
        h("span", { class: "lbl", text: "פעילות יומית, 30 הימים האחרונים" }), spark,
        h("span", { class: "lbl", text: useTalk ? "מגיב ומתייג הכי הרבה את" : "חבר במרחבים פרטיים עם" }),
        contacts.length ? contacts.map(function (c) {
          return h("div", { class: "contact" }, avatar(c.id, "sm"), h("span", { style: "width:90px", text: user(c.id).name }),
            h("span", { class: "bar", style: "width:" + Math.round(100 * c.w / cMax) + "px" }), h("span", { class: "where", text: String(c.w) }));
        }) : h("span", { class: "legend", text: "אין עדיין קשרים מהסוג הזה." }),
        srv ? null : h("span", { class: "lbl", text: "מרחבים" }),
        srv ? null : h("div", { class: "tags" }, inSpaces.map(function (s) { return h("span", { class: "tag" + (s.public ? "" : " lock"), text: spaceTitleNeutral(s) }); })));
    }

    var spaceRows = state.spaces.map(function (s) {
      var items = itemsOfSpace(s);
      var last = items.reduce(function (m, p) { return Math.max(m, p.ts); }, 0);
      var n30 = items.filter(function (p) { return p.ts >= since; }).length;
      var type = s.public ? (s.kind === "chat" ? "צ'אט ציבורי" : "פורום ציבורי") : (s.kind === "chat" ? "צ'אט פרטי" : "פורום פרטי");
      return h("tr", null,
        h("td", null, h("b", { text: spaceTitleNeutral(s) })),
        h("td", { text: type }),
        h("td", { text: s.owner ? user(s.owner).name : "—" }),
        h("td", null, h("span", { class: "row", style: "gap:6px;flex-wrap:nowrap" }, avatars(members(s)), h("span", { class: "num", text: String(members(s).length) }))),
        h("td", { class: "num", text: String(n30) }),
        h("td", { text: last ? ago(last) : "—" })
      );
    });
    var userRows = state.users.slice().sort(function (a, b) { return perUser[b.id].msgs - perUser[a.id].msgs; }).map(function (u) {
      var pu = perUser[u.id];
      return h("tr", null,
        h("td", null, h("span", { class: "row", style: "gap:8px;flex-wrap:nowrap" }, avatar(u.id), h("b", { text: u.name }))),
        h("td", { class: "num", text: String(pu.msgs) }),
        h("td", { class: "num", text: String(pu.spaces) }),
        h("td", { class: "num", text: String(Object.keys(pu.ties).length) }),
        h("td", { text: pu.last ? ago(pu.last) : "—" })
      );
    });

    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "כל המרחבים"),
        h("h2", { text: "מבנה הרשת" }),
        h("span", { class: "chip lock" }, "גלוי רק להנהלת בית המדרש")),
      h("p", { class: "muted", style: "margin:0" }, "כאן רואים מי חבר באיזה מרחב ועד כמה הוא פעיל. תוכן ההודעות במרחבים פרטיים לא מוצג כאן."),
      h("div", { class: "stats" },
        stat(state.users.length, "חברים ברשת"),
        stat(active, "פעילים ב-30 הימים האחרונים"),
        stat(privCount, "פורומים וצ'אטים פרטיים"),
        stat(msgs30, "הודעות ב-30 הימים האחרונים")),
      h("div", { class: "net" },
        h("div", { class: "panel" }, h("h4", null, "מפת קשרים"),
          h("div", { class: "net-tools" },
            h("div", { class: "seg", role: "group", "aria-label": "סוג הקשר" },
              [["spaces", "מרחבים פרטיים משותפים"], ["talk", "מי מגיב ומתייג את מי"]].map(function (x) {
                return h("button", { type: "button", "aria-pressed": ui.netMode === x[0] ? "true" : "false", onclick: function () { ui.netMode = x[0]; renderMain(); } }, x[1]);
              }))),
          h("p", { class: "sub", text: useTalk
            ? "קו עבה = הרבה תגובות ותיוגים בין השניים. עיגול גדול = יותר הודעות."
            : "קו בין שני אנשים = חברים יחד במרחב פרטי. קו עבה = יותר מרחבים משותפים. עיגול גדול = יותר הודעות." }),
          svg),
        h("div", { class: "panel" }, h("h4", null, sel ? "פרטי הקשרים" : "בחירת אדם"), detail())
      ),
      h("div", { class: "panel" }, h("h4", null, "חברים"), h("div", { class: "tablewrap" }, h("table", null,
        h("thead", null, h("tr", null, h("th", null, "שם"), h("th", null, "הודעות (30 יום)"), h("th", null, "מרחבים פרטיים"), h("th", null, "אנשי קשר"), h("th", null, "פעילות אחרונה"))),
        h("tbody", null, userRows)))),
      h("div", { class: "panel" }, h("h4", null, "כל המרחבים"), h("div", { class: "tablewrap" }, h("table", null,
        h("thead", null, h("tr", null, h("th", null, "שם"), h("th", null, "סוג"), h("th", null, "נפתח ע\"י"), h("th", null, "משתתפים"), h("th", null, "הודעות (30 יום)"), h("th", null, "פעילות אחרונה"))),
        h("tbody", null, spaceRows))))
    );
  }
  function stat(v, label) { return h("div", { class: "stat" }, h("b", { text: String(v) }), h("span", { text: label })); }


  // ---------- "מתי כל חבר היה באתר" (update-246, Moshe 26.11.2026): one row per member, a square per day, darker = more done that day ----------
  // Read fresh from the server every time the page opens (admin_member_activity): numbers and times only, no content
  var presenceData = null;
  function renderPresence() {
    var DAYS = 30;
    if (presenceData === null) {
      presenceData = "loading";
      window.LADAAT_DB.client.rpc("admin_member_activity", { p_days: DAYS }).then(function (r) {
        presenceData = r.error ? { error: true } : r.data || [];
        if (ui.space === "__presence") renderMain();
      }, function () { presenceData = { error: true }; if (ui.space === "__presence") renderMain(); });
    }
    var head = h("div", { class: "row page-head" },
      h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
      h("h2", { text: "מתי כל חבר היה באתר" }));
    if (presenceData === "loading") return h("div", { class: "main" }, head, h("p", { class: "hint", text: "טוען…" }));
    if (!Array.isArray(presenceData)) return h("div", { class: "main" }, head, h("p", { class: "hint", text: "לא הצלחתי לקרוא את הנתונים כרגע. כדאי לנסות שוב בעוד רגע." }));
    var ilDay = function (ms) { return new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" }); };
    var today = ilDay(Date.now()), days = [];
    for (var i = DAYS - 1; i >= 0; i--) days.push(ilDay(Date.now() - i * 86400000));
    var HEB = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
    var shade = function (n) { return !n ? "pr-0" : n < 5 ? "pr-1" : n < 20 ? "pr-2" : n < 60 ? "pr-3" : "pr-4"; };
    var ago = function (t) {
      if (!t) return "לא נכנס";
      var d = Math.round((Date.parse(today) - Date.parse(ilDay(Date.parse(t)))) / 86400000);
      return d <= 0 ? "היום" : d === 1 ? "אתמול" : "לפני " + d + " ימים";
    };
    var cols = "minmax(150px, max-content) repeat(" + DAYS + ", 1fr) minmax(220px, max-content)";
    var dayHead = days.map(function (d) { var x = new Date(d + "T12:00:00"); return h("div", { class: "pr-day", title: d }, h("span", { text: x.getDate() + "." + (x.getMonth() + 1) }), h("span", { class: "pr-dow", text: HEB[x.getDay()] })); });
    var rows = presenceData.map(function (m) {
      var act = 0;
      // a day restored from the backups (update-262, 15-24.11) is an estimate: a quiet mark and " · משוער" in its title (m.est, the days of this member)
      var cells = days.map(function (d) { var n = (m.days || {})[d] || 0, est = (m.est || []).indexOf(d) !== -1; if (n) act++; return h("div", { class: "pr-cell " + shade(n) + (est ? " pr-est" : ""), title: m.name + " · " + d + (n ? " · " + n + " פעולות" : " · לא נכנס") + (est ? " · משוער" : "") }); });
      return [h("div", { class: "pr-name", text: m.name })].concat(cells, [h("div", { class: "pr-info", text: ago(m.last) + " · " + act + " ימים מתוך " + DAYS + " · " + (m.posts || 0) + " הודעות" })]);
    });
    return h("div", { class: "main presence" }, head,
      h("p", { class: "hint", text: "כל ריבוע הוא יום. ככל שהוא כהה יותר, החבר עשה יותר באותו יום: קרא דיונים, כתב או סימן. חבר שנכנס רק לדף הבית ולא פתח דיון לא נספר. מתעדכן בכל פתיחה של הדף." }),
      h("div", { class: "pr-grid", style: "grid-template-columns:" + cols },
        [h("div")].concat(dayHead, [h("div")]),
        [].concat.apply([], rows)),
      h("div", { class: "pr-legend" }, [["pr-0", "לא נכנס", "0"], ["pr-1", "מעט", "1 עד 4"], ["pr-2", "בינוני", "5 עד 19"], ["pr-3", "הרבה", "20 עד 59"], ["pr-4", "מאוד", "60 ומעלה"], ["pr-2 pr-est", "משוער", "שוחזר מגיבויים"]].map(function (x) { return h("span", null, h("i", { class: "pr-cell " + x[0] }), x[1], h("small", { class: "pr-n", text: x[2] })); })));
  }
