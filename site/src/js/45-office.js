  // ---------- "המשרד": the office map, and a conversation with every part of it (Moshe 27.11.2026, through the chief manager) ----------
  // Step 1: "פתח לזה קישור בהנהלה באתר, ושיוכלו לשלוח משם משימות למחלקות". Step 2: "אני אוכל להיכנס למפה בתוך האתר… ללחוץ על המנהל
  // הראשי, ולכתוב לו ולהתכתב. או עם כל מחלקה או תת מחלקה… ושהעיצוב שם יהיה בהתאם לעיצוב של המפה, לא בהתאם לעיצוב של האתר."
  // So this page alone is drawn like the office map (משרד\מנהל\מפת-המשרד.html), on purpose, and not by the site's design rules (21-office.css).
  // The map lives in settings 'office_map' (update-252/253): the chief manager changes it without a deploy. A click on a part opens its
  // details in the side panel, and under them the conversation with it (office_chat, update-253): Moshe writes as 'moshe', the office
  // answers as 'office' and marks "המנהל קיבל" ('seen') from the server only. A task (office_tasks, update-252) is sent from the same box.
  // The conversation is asked again every five seconds while the page is open and the window is in front. For the management only.
  var OFFICE = { map: null, tasks: null, chat: null, busy: false, at: 0, failed: false, sel: "chief", draft: "", asTask: false, sending: false, sig: "", seen: null };
  var OFFICE_TYPE = { owner: ["בעלים", "#3f4a58"], chief: ["מנהל", "#4a6380"], dept: ["מחלקה", "#6b86a3"], sub: ["תת מחלקה", "#9aa6b2"], test: ["בדיקה", "#6f938e"],
    doc: ["מסמך", "#a89270"], proc: ["תהליך רקע", "#7d98a8"], flow: ["שלב בדרך לאתר החי", "#c3ccd5"] };
  var OFFICE_ST = { ok: ["פעיל", "#79a487"], busy: ["עובד עכשיו", "#c9a25a"], off: ["מחכה / בבנייה", "#b3bcc5"], past: ["בארכיון", "#b3bcc5"] };
  var OFFICE_TASK_ST = { "new": "משימה חדשה", doing: "משימה בטיפול", done: "משימה שהושלמה" };
  var OFFICE_NS = "http://www.w3.org/2000/svg";
  // the demo site has no database: a short map, and what is written stays in the page
  var OFFICE_DEMO = { updated: "2026-11-27",
    flow: [{ id: "flow.dept", t: "מחלקה", s: "כותבת ובודקת" }, { id: "flow.chief", t: "אישור המנהל", s: "מאשר ומעלה" }, { id: "flow.live", t: "האתר החי", s: "מה שהחברים רואים" }],
    heads: [{ id: "moshe", type: "owner", t: "משה", s: "הבעלים · מאשר או דוחה", st: "ok", d: "מאשר או דוחה. מדבר רק עם המנהל הראשי." },
      { id: "chief", type: "chief", t: "המנהל הראשי", s: "הבוס של כל המחלקות", st: "busy", d: "מחלק משימות ועוקב, מאשר ומעלה לאתר. כל המחלקות מדווחות רק אליו." },
      { id: "watch", type: "proc", t: "מעקב הפניות", s: "תהליך רקע · כל 30 שניות", st: "busy", d: "בודק הודעות ומשימות מהמפה הזו, ומעיר את המנהל מיד." }],
    depts: [{ id: "design", t: "עיצוב ודף הבית", s: "ממשק, עיצוב ועימוד", st: "ok", d: "כל מה שרואים באתר.", kids: [{ id: "design.greet", type: "sub", t: "ברכות ״הי, ערב טוב״", s: "מחכה לאישור", st: "off", future: true }] },
      { id: "content", t: "תוכן ותקשורת", s: "חוברת · מיילים · ניהול", st: "ok", d: "החוברת החודשית, המיילים, ואזור הניהול.", kids: [{ id: "content.booklet", type: "sub", t: "חוברת חודשית", s: "כסלו · בסביבות 7.12", st: "off" }] }] };
  // the shape of update-252 (chief, watch, departments without ids for their sub-departments) is read as well
  function officeMap() {
    var m = OFFICE.map;
    if (!m && LIVE) { try { m = OFFICE.map = JSON.parse(localStorage.getItem("ladaat-office-map") || "null"); } catch (e) { m = null; } if (m) OFFICE.at = 0; }
    if (!m) return null;
    if (m.heads) return m;
    var st = function (x) { return x === "wait" ? "off" : x || "ok"; };
    return { updated: m.updated, flow: [],
      heads: [m.chief ? Object.assign({ id: "chief", type: "chief" }, m.chief, { st: st(m.chief.st) }) : null,
        m.watch ? Object.assign({ id: "watch", type: "proc" }, m.watch, { st: st(m.watch.st) }) : null].filter(Boolean),
      depts: (m.depts || []).map(function (d) {
        return Object.assign({}, d, { st: st(d.st), kids: (d.kids || []).map(function (k, i) { return Object.assign({ id: d.id + "." + (i + 1), type: "sub" }, k, { st: st(k.st) }); }) });
      }) };
  }
  function officeNodes(m) {
    var all = {};
    (m.flow || []).forEach(function (o) { all[o.id] = Object.assign({ type: "flow", st: "ok" }, o); });
    (m.heads || []).forEach(function (o) { all[o.id] = o; });
    (m.depts || []).forEach(function (d) { all[d.id] = Object.assign(d, { type: "dept" }); (d.kids || []).forEach(function (k) { all[k.id] = Object.assign({ type: "sub" }, k); }); });
    return all;
  }
  // a conversation with every part except Moshe himself, the steps of the way to the live site and the watcher
  function officeTalks(o) { return !!o && o.type !== "owner" && o.type !== "flow" && o.type !== "proc"; }
  function officeSeen() {
    if (!OFFICE.seen) { try { OFFICE.seen = JSON.parse(localStorage.getItem("ladaat-office-seen") || "{}") || {}; } catch (e) { OFFICE.seen = {}; } }
    return OFFICE.seen;
  }
  function officeMarkSeen(id) { officeSeen()[id] = Date.now(); try { localStorage.setItem("ladaat-office-seen", JSON.stringify(OFFICE.seen)); } catch (e) {} }
  function officeUnread(id) {
    var since = officeSeen()[id] || 0;
    return (OFFICE.chat || []).filter(function (c) { return c.node === id && c.side === "office" && new Date(c.at).getTime() > since; }).length;
  }
  // Moshe 27.11.2026 (פנייה 0690d63a): "תיצור כפתור ישיר לצאט בשורה שלך בסרגל הימני": on the row "ניהול" of the side bar, a small quiet
  // speech bubble, as on the rows of "החבר'ה שלי" (circleRow, 06), opens "המשרד" on the conversation with the chief manager, ready to write
  function officeChiefRow(li) {
    li.classList.add("circle-li");
    var n = officeUnread("chief"), on = ui.space === "__office" && OFFICE.sel === "chief";
    li.appendChild(h("button", { class: "circle-chat" + (n ? " has-new" : ""), type: "button", "aria-current": on ? "true" : "false",
      title: "שיחה עם המנהל הראשי" + (n ? " · " + n + " תשובות שלא נקראו" : ""), "aria-label": "שיחה עם המנהל הראשי",
      onclick: function () {
        if (OFFICE.sel !== "chief") { OFFICE.draft = ""; OFFICE.asTask = false; }
        OFFICE.sel = "chief";
        if (ui.space !== "__office") { OFFICE.at = 0; go("__office"); toTop(); } else officePick("chief");
        setTimeout(function () { var ta = document.querySelector(".ofm-compose textarea"); if (ta) ta.focus({ preventScroll: true }); }, 60);
      } }, icon("chat"), n ? h("span", { class: "cc-n", text: String(n) }) : null));
    return li;
  }
  function officeFetch(withMap) {
    var c = window.LADAAT_DB.client;
    return Promise.all([
      withMap ? c.from("settings").select("value").eq("key", "office_map").maybeSingle() : Promise.resolve(null),
      c.from("office_tasks").select("id,dept,body,sent_by,sent_at,status,status_at").order("sent_at", { ascending: false }).limit(200),
      c.from("office_chat").select("*").order("at", { ascending: false }).limit(600)
    ]).then(function (r) {
      if ((r[0] && r[0].error) || r[1].error || r[2].error) throw new Error("office");
      if (r[0]) { OFFICE.map = (r[0].data && r[0].data.value) || { depts: [] }; try { localStorage.setItem("ladaat-office-map", JSON.stringify(OFFICE.map)); } catch (e) {} }
      OFFICE.tasks = r[1].data || [];
      OFFICE.chat = (r[2].data || []).reverse();
      if (withMap) officeHealthFetch(c);
    });
  }
  // ---- the health line (Moshe 27.11.2026, "8. כן, מאשר"): one line, "האתר תקין" or how many faults there were in the last day. The
  // errors members' pages reported (client_errors) are counted here; the deploys that stopped and the night's tests come once a day from
  // the chief manager's computer (site/tools/health-line.js, settings 'office_health', update-257). Read with the map, never in the
  // quick five-second look, and a failure only leaves the line as it was ----
  function officeHealthFetch(c) {
    Promise.all([
      c.from("settings").select("value").eq("key", "office_health").maybeSingle(),
      c.from("client_errors").select("id", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - 864e5).toISOString()).not("message", "like", "[info]%").not("message", "like", "[sign-in]%").not("message", "like", "[live connection] reading every%")
    ]).then(function (r) {
      OFFICE.health = { daily: r[0].error ? null : (r[0].data && r[0].data.value) || null, errors: r[1].error ? null : r[1].count || 0 };
      var el = document.querySelector(".ofm-health"); if (el) el.replaceWith(officeHealthLine());
    }, function () {});
  }
  function officeHealthLine() {
    var hl = OFFICE.health;
    if (!hl) return h("div", { class: "ofm-health" }, h("b", { style: "background:" + OFFICE_ST.off[1] }), h("span", { text: "בודק את מצב האתר…" }));
    // since the work moved to the cloud (16.12.2026) no computer writes d.at every day: the night's tests, written from GitHub every night,
    // count as the check too (Moshe 27.12.2026: "לא נבדקו מאז 14.12" while they ran each night). A sign-in is not an error.
    var d = hl.daily, dAt = d ? Math.max(d.at ? new Date(d.at).getTime() : 0, d.nightly && d.nightly.at ? new Date(d.nightly.at).getTime() : 0) : 0;
    if (d && dAt) d = Object.assign({}, d, { at: new Date(dAt).toISOString() });
    var fresh = !!(d && d.at && Date.now() - new Date(d.at).getTime() < 36 * 3600000);
    var stops = fresh && d.deploys ? d.deploys.stops || 0 : 0, night = fresh && d.nightly && d.nightly.ok === false;
    var parts = [];
    if (hl.errors) parts.push(hl.errors === 1 ? "שגיאה אחת בדפים של חברים" : hl.errors + " שגיאות בדפים של חברים");
    if (stops) parts.push(stops === 1 ? "העלאה אחת שנעצרה" : stops + " העלאות שנעצרו");
    if (night) parts.push("בדיקות הלילה נכשלו");
    var n = (hl.errors || 0) + stops + (night ? 1 : 0);
    var known = fresh && hl.errors !== null;
    var text = !n ? (known ? "האתר תקין. ב-24 השעות האחרונות לא היו תקלות" : "לא ידוע על תקלות ב-24 השעות האחרונות") : (n === 1 ? "תקלה אחת" : n + " תקלות") + " ב-24 השעות האחרונות: " + parts.join(" · ");
    var hm = function (t) { return new Date(t).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }); };
    var when = fresh ? "ההעלאות ובדיקות הלילה נבדקו ב-" + hm(d.at) : d && d.at ? "ההעלאות ובדיקות הלילה לא נבדקו מאז " + hm(d.at) : "ההעלאות ובדיקות הלילה עוד לא נבדקו";
    if (fresh && (!d.nightly || d.nightly.ok == null)) when += " · אין נתון על בדיקות הלילה";
    if (hl.errors === null) when = "השגיאות אצל החברים לא נקראו כרגע · " + when;
    var tip = [fresh && d.deploys && d.deploys.last ? "ההעלאה האחרונה שנעצרה: " + d.deploys.last : "", fresh && d.nightly && d.nightly.note ? "בדיקות הלילה: " + d.nightly.note : ""].filter(Boolean).join("\n");
    return h("div", { class: "ofm-health", title: tip || null },
      h("b", { style: "background:" + (n ? OFFICE_ST.busy[1] : known ? OFFICE_ST.ok[1] : OFFICE_ST.off[1]) }),
      h("span", { text: text }), h("span", { class: "ofm-health-when", text: when }));
  }
  function officeSig() {
    return (OFFICE.chat || []).map(function (c) { return c.id + c.status + (c.task || ""); }).join(",") + "|" + (OFFICE.tasks || []).map(function (t) { return t.id + t.status; }).join(",");
  }
  function officeLoad(force) {
    if (OFFICE.busy) return;
    if (!force && OFFICE.map && Date.now() - OFFICE.at < 30000) return;
    if (!force && OFFICE.failed && Date.now() - OFFICE.at < 600000) return;   // a failure waits ten minutes, so drawing the page cannot loop requests
    if (!LIVE) {
      OFFICE.map = OFFICE.map || OFFICE_DEMO; OFFICE.tasks = OFFICE.tasks || [];
      OFFICE.chat = OFFICE.chat || [{ id: 1, node: "chief", side: "office", body: "כאן אפשר לכתוב לי ישירות. אני רואה כל הודעה תוך חצי דקה, ועונה כאן.", at: new Date(Date.now() - 36e5).toISOString(), status: "seen" }];
      OFFICE.health = OFFICE.health || { errors: 0, daily: { at: new Date(Date.now() - 3 * 36e5).toISOString(), deploys: { stops: 0, last: null }, nightly: { ok: true, note: "הכול עבר" } } };
      OFFICE.at = Date.now(); return;
    }
    if (!window.LADAAT_DB || !window.LADAAT_DB.client) return;
    OFFICE.busy = true;
    officeFetch(true).then(function () { OFFICE.busy = false; OFFICE.at = Date.now(); OFFICE.failed = false; OFFICE.sig = officeSig(); if (ui.space === "__office") renderMain(); },
      function () { OFFICE.busy = false; OFFICE.at = Date.now(); OFFICE.failed = true; if (ui.space === "__office") renderMain(); });
  }
  // every five seconds while the page is open: a new answer, or "המנהל קיבל", without reloading; only the conversation is drawn again
  setInterval(function () {
    if (ui.space !== "__office" || !LIVE || OFFICE.busy || !OFFICE.map || document.visibilityState !== "visible") return;
    if (!window.LADAAT_DB || !window.LADAAT_DB.client) return;
    OFFICE.busy = true;
    officeFetch(false).then(function () {
      OFFICE.busy = false;
      var s = officeSig(); if (s === OFFICE.sig) return;
      OFFICE.sig = s; officePaintThread(); officeBadges();
    }, function () { OFFICE.busy = false; });
  }, 5000);
  // "the map is open" (Moshe 27.11.2026, through the chief manager): while the page is open and in front, a small mark in settings
  // 'office_open' every 30 seconds; the chief manager's watcher then looks every 5 seconds, and every 30 otherwise. Closing the page
  // or leaving it behind another tab just stops the mark, nothing is deleted. Members never read it (update-253).
  var OFFICE_BEAT = { at: 0, busy: false };
  function officeBeat() {
    if (ui.space !== "__office" || !LIVE || !isAdmin() || OFFICE_BEAT.busy || document.visibilityState !== "visible") return;
    if (Date.now() - OFFICE_BEAT.at < 29000 || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
    OFFICE_BEAT.busy = true;
    window.LADAAT_DB.client.from("settings").upsert({ key: "office_open", value: { at: new Date().toISOString(), by: state.me } }).then(function (r) {
      OFFICE_BEAT.busy = false; if (!(r && r.error)) OFFICE_BEAT.at = Date.now();
    }, function () { OFFICE_BEAT.busy = false; });
  }
  setInterval(officeBeat, 5000);
  document.addEventListener("visibilitychange", officeBeat);
  function officeSend() {
    var body = String(OFFICE.draft || "").trim(), id = OFFICE.sel, task = OFFICE.asTask;
    if (!body || OFFICE.sending) return;
    function sent() {
      OFFICE.sending = false; OFFICE.draft = ""; OFFICE.asTask = false;
      officePaintAside();
      if (task) toast("המשימה נשלחה. המנהל הראשי יקבל אותה תוך חצי דקה.");
    }
    function failed(e) { OFFICE.sending = false; officePaintAside(); toast(calmErr(e, "office", task ? "המשימה לא נשלחה. נסה שוב בעוד רגע." : "ההודעה לא נשלחה. נסה שוב בעוד רגע.")); }
    var now = new Date().toISOString();
    if (!LIVE) {
      if (task) OFFICE.tasks.unshift({ id: Date.now(), dept: id, body: body, sent_by: state.me, sent_at: now, status: "new" });
      else OFFICE.chat.push({ id: Date.now(), node: id, side: "moshe", body: body, by_id: state.me, at: now, status: "new" });
      sent(); return;
    }
    OFFICE.sending = true; officePaintAside();
    var c = window.LADAAT_DB.client;
    (task ? c.from("office_tasks").insert({ dept: id, body: body }).select("id,dept,body,sent_by,sent_at,status,status_at").single()
      : c.from("office_chat").insert({ node: id, side: "moshe", body: body }).select("*").single()).then(function (r) {
      if (r && r.error) { failed(r.error); return; }
      if (r && r.data) { if (task) OFFICE.tasks.unshift(r.data); else OFFICE.chat.push(r.data); OFFICE.sig = officeSig(); }
      sent();
    }, failed);
  }

  // ---- the map, drawn like the org chart of a good professional tool (Moshe 27.11.2026: "לשפר את העיצוב, משבצות יותר קטנות, ומראה יותר
  // איכותי ופחות מראה של AI"): small dense boxes, one line of name (the rest in the tooltip and the side panel), a 2px bar in one muted
  // colour for each kind, a small dot for the state, hairlines with square corners. No shadows, no gradients, no sentences in a box.
  // Drawn at its own size (never scaled up); a narrow frame gets fewer departments to a row ----
  function officeSvg(m, avail) {
    var DW = 150, DH = 34, KW = 146, KH = 28, KSTEP = 34, CW = 168, M = 20;
    var COLS = Math.max(3, Math.min(7, avail ? Math.floor((avail - M * 2) / CW) : 6, (m.depts || []).length || 3));
    var W = M * 2 + COLS * CW, MID = W / 2;
    var svg = document.createElementNS(OFFICE_NS, "svg");
    svg.setAttribute("role", "group"); svg.setAttribute("aria-label", "מפת המשרד");
    function E(tag, a, p) { var e = document.createElementNS(OFFICE_NS, tag); for (var k in a) e.setAttribute(k, a[k]); (p || svg).appendChild(e); return e; }
    function T(a, text, room, p, font) { var e = E("text", a, p); officeFitText(e, String(text || ""), room, font); return e; }
    var edges = E("g", {}), nodes = E("g", {});
    function ortho(pts, dash) { return E("path", { class: "edge" + (dash ? " dash" : ""), d: "M" + pts.map(function (p) { return p.join(" "); }).join(" L") }, edges); }
    function node(o, x, y, w, hh, small) {
      var bx = x - w / 2, by = y - hh / 2, ty = OFFICE_TYPE[o.type] || OFFICE_TYPE.doc, st = OFFICE_ST[o.st] || OFFICE_ST.ok;
      var g = E("g", { class: "nd" + (o.future ? " future" : "") + (o.type === "flow" ? " flow" : "") + (small ? " small" : "") + (o.id === OFFICE.sel ? " on" : ""), "data-id": o.id,
        opacity: o.st === "past" ? .55 : 1, tabindex: 0, role: "button", "aria-label": o.t + " · " + ty[0] + " · " + st[0] + (o.s ? " · " + o.s : "") }, nodes);
      E("title", {}, g).textContent = o.t + (o.s ? " · " + o.s : "");
      E("rect", { class: "box", x: bx + .5, y: by + .5, width: w - 1, height: hh - 1, rx: 3 }, g);
      E("rect", { x: bx + w - 2.5, y: by + .5, width: 2, height: hh - 1, fill: ty[1] }, g);   // the kind: a 2px bar on the right edge
      if (o.type !== "flow") E("circle", { cx: bx + 10, cy: y, r: 2.6, fill: st[1] }, g);   // the state: a small dot on the left
      if (officeTalks(o)) {   // answers not read yet: a small count beside the dot
        var bg = E("g", { class: "badge", visibility: "hidden" }, g);
        E("circle", { cx: bx + 22, cy: y, r: 6.5 }, bg);
        T({ x: bx + 22, y: y + 3.3, "text-anchor": "middle" }, "", 0, bg);
      }
      T({ class: "t", x: bx + w - 10, y: y + 4.2, "text-anchor": "start" }, o.t, w - (officeTalks(o) ? 42 : 26), g, small ? "12px" : "12.5px");
      function pick() { officePick(o.id); }
      g.addEventListener("click", pick);
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      return g;
    }
    var y = M;
    // the chain of command: Moshe, the chief manager, the watcher beside him
    var heads = m.heads || [], owner = heads.find(function (o) { return o.type === "owner"; }), chief = heads.find(function (o) { return o.id === "chief"; });
    var ownerY = y + DH / 2, chiefY = owner ? ownerY + DH + 22 : y + DH / 2;
    if (owner) { ortho([[MID, ownerY + DH / 2], [MID, chiefY - DH / 2]]); node(owner, MID, ownerY, DW, DH); }
    if (chief) node(chief, MID, chiefY, DW + 10, DH);
    var prev = MID - (DW + 10) / 2;
    heads.filter(function (o) { return o !== owner && o !== chief; }).forEach(function (o) {
      var wx = Math.max(M + KW / 2, prev - 24 - KW / 2); ortho([[prev, chiefY], [wx + KW / 2, chiefY]], 1); node(o, wx, chiefY, KW, KH, true); prev = wx - KW / 2;
    });
    y = chiefY + DH / 2 + 22;
    // the departments, rows of COLS from the right; one trunk from the chief, a bus for every row; the sub-departments hang below,
    // each by a short elbow from a spine near the department's right edge
    var depts = m.depts || [], rows = [];
    for (var i = 0; i < depts.length; i += COLS) rows.push(depts.slice(i, i + COLS));
    var TRUNK = W - 6, busYs = [];
    rows.forEach(function (row, r) {
      var busY = y, top = busY + 18;
      busYs.push(busY);
      var xs = row.map(function (_, j) { return W - M - CW / 2 - j * CW; });
      var right = r === 0 ? Math.max(xs[0], MID, rows.length > 1 ? TRUNK : 0) : TRUNK, left = Math.min(xs[xs.length - 1], r === 0 ? MID : Infinity);
      ortho([[right, busY], [left, busY]]);
      var deepest = 0;
      row.forEach(function (d, j) {
        var cx = xs[j], kids = d.kids || [];
        ortho([[cx, busY], [cx, top]]);
        node(Object.assign({}, d, { type: "dept" }), cx, top + DH / 2, DW, DH);
        var sx = cx + DW / 2 - 8, ky0 = top + DH + 8 + KH / 2, kx = cx + DW / 2 - 12 - KW / 2;
        if (kids.length) ortho([[sx, top + DH], [sx, ky0 + (kids.length - 1) * KSTEP]]);
        kids.forEach(function (k, n) { var ky = ky0 + n * KSTEP; ortho([[sx, ky], [kx + KW / 2, ky]]); node(k, kx, ky, KW, KH, true); });
        deepest = Math.max(deepest, kids.length);
      });
      y = top + DH + (deepest ? 8 + deepest * KSTEP - (KSTEP - KH) : 0) + 26;
    });
    if (busYs.length) ortho([[MID, chiefY + DH / 2], [MID, busYs[0]]]);
    if (rows.length > 1) ortho([[TRUNK, busYs[0]], [TRUNK, busYs[busYs.length - 1]]]);
    // the way of every change to the live site: below the tree, a quiet secondary row (Moshe 27.11.2026: "למה זה מעל ׳שרשרת הפיקוד׳ של המשרד?")
    var flow = m.flow || [];
    if (flow.length) {
      var FL = flow.length, FG = 22, FH = 26, RG = 22, fits = Math.max(1, Math.floor((W - M * 2 + FG) / (112 + FG)));
      var nRows = Math.ceil(FL / Math.min(FL, fits)), per = Math.ceil(FL / nRows), FW = Math.min(150, (W - M * 2 - (per - 1) * FG) / per);
      y += 4;
      T({ class: "grph", x: W - M, y: y + 9, "text-anchor": "start" }, "הדרך של כל שינוי עד האתר החי", 0, nodes);
      y += 18;
      E("path", { d: "M0 0 L10 5 L0 10 z", fill: "#b6c0cb" }, E("marker", { id: "ofm-ah", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 5, markerHeight: 5, orient: "auto-start-reverse" }, E("defs", {})));
      flow.forEach(function (f, i) {
        var r = Math.floor(i / per), c = i % per, cx = W - M - FW / 2 - c * (FW + FG), ry = y + r * (FH + RG);
        if (c) E("path", { class: "edge", d: "M" + (cx + FW / 2 + FG - 2) + " " + (ry + FH / 2) + " L" + (cx + FW / 2 + 3) + " " + (ry + FH / 2), "marker-end": "url(#ofm-ah)" }, edges);
        else if (r) { var px = W - M - FW / 2 - (per - 1) * (FW + FG), my = ry - RG / 2;
          E("path", { class: "edge", d: "M" + px + " " + (ry - RG) + " L" + px + " " + my + " L" + cx + " " + my + " L" + cx + " " + (ry - 3), "marker-end": "url(#ofm-ah)" }, edges); }
        node(Object.assign({ type: "flow", st: "ok" }, f), cx, ry + FH / 2, FW, FH, true);
      });
      y += nRows * FH + (nRows - 1) * RG + 26;
    }
    var H = y - 26 + M;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("width", W); svg.setAttribute("height", H);   // its own size: small words stay small and sharp
    return svg;
  }
  // a text that does not fit its box is cut with "…", and the whole of it is in the tooltip. Measured on a canvas in the map's own face,
  // so the box is drawn once, already cut (cutting after the paint moved the words, "יש קפיצות בטעינה", Moshe 27.11.2026)
  var OFFICE_CTX = null;
  function officeFitText(e, full, max, font) {
    e.textContent = full;
    if (!max || !font) return;
    OFFICE_CTX = OFFICE_CTX || document.createElement("canvas").getContext("2d");
    if (!OFFICE_CTX) return;
    OFFICE_CTX.font = font + ' "Segoe UI", Arial, sans-serif';
    if (OFFICE_CTX.measureText(full).width <= max) return;
    var cut = full;
    while (cut.length > 1 && OFFICE_CTX.measureText(cut.trimEnd() + "…").width > max) cut = cut.slice(0, -1);
    e.textContent = cut.trimEnd() + "…";
    var ti = document.createElementNS(OFFICE_NS, "title"); ti.textContent = full; e.appendChild(ti);
  }
  function officeFit() {
    document.querySelectorAll(".ofm svg text[data-room]").forEach(function (t) {
      var max = +t.getAttribute("data-room"), full = t.textContent, s = full;
      if (!max || t.getComputedTextLength() <= max) return;
      while (s.length > 1 && t.getComputedTextLength() > max) { s = s.slice(0, -1); t.textContent = s.trimEnd() + "…"; }
      var ti = document.createElementNS(OFFICE_NS, "title"); ti.textContent = full; t.appendChild(ti);
    });
  }
  function officeBadges() {
    document.querySelectorAll(".ofm .nd[data-id]").forEach(function (g) {
      var b = g.querySelector(".badge"); if (!b) return;
      var n = g.getAttribute("data-id") === OFFICE.sel ? 0 : officeUnread(g.getAttribute("data-id"));
      b.setAttribute("visibility", n ? "visible" : "hidden"); b.querySelector("text").textContent = n > 9 ? "9+" : String(n);
    });
  }
  function officePick(id) {
    if (OFFICE.sel !== id) { OFFICE.draft = ""; OFFICE.asTask = false; }
    OFFICE.sel = id;
    document.querySelectorAll(".ofm .nd.on").forEach(function (g) { g.classList.remove("on"); });
    var g = document.querySelector('.ofm .nd[data-id="' + id + '"]'); if (g) g.classList.add("on");
    officePaintAside(); officeBadges();
    var ta = document.querySelector(".ofm-compose textarea"); if (ta) ta.focus({ preventScroll: true });
  }

  // ---- the side panel: the details of the chosen part, and the conversation with it ----
  function officeThreadItems(id) {
    var chat = (OFFICE.chat || []).filter(function (c) { return c.node === id; }).map(function (c) { return { at: c.at, c: c }; });
    var tasks = (OFFICE.tasks || []).filter(function (t) { return t.dept === id; }).map(function (t) { return { at: t.sent_at, t: t }; });
    return chat.concat(tasks).sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
  }
  function officePaintThread(el) {
    el = el || document.querySelector(".ofm-thread"); if (!el) return;
    var all = officeNodes(officeMap()), o = all[OFFICE.sel], items = officeThreadItems(OFFICE.sel);
    // a page drawn anew (by any change on the site) keeps the conversation where it was read: at its end, or where the member scrolled
    var live = el.isConnected, stick = live ? el.scrollHeight - el.scrollTop - el.clientHeight < 40 : OFFICE.threadStick !== false;
    el.replaceChildren(); add(el, items.length ? items.map(function (x) {
      if (x.t) return h("div", { class: "ofm-msg moshe task" },
        h("span", { class: "ofm-kind", text: OFFICE_TASK_ST[x.t.status] || "משימה" }), h("div", { class: "ofm-body", text: x.t.body }),
        h("div", { class: "ofm-when", text: ago(new Date(x.t.sent_at).getTime()) }));
      var c = x.c, mine = c.side === "moshe";
      return h("div", { class: "ofm-msg " + (mine ? "moshe" : "office") + (c.task ? " task" : "") },
        mine ? null : h("span", { class: "ofm-kind", text: o ? o.t : "המשרד" }),
        // a message the chief manager took as a task (office_chat.task, update-254): a small mark on it, "בטיפול" and then "הושלמה"
        c.task ? h("span", { class: "ofm-kind", text: c.task === "done" ? "משימה · הושלמה" : "משימה · בטיפול" }) : null,
        h("div", { class: "ofm-body", text: c.body }),
        c.audio || c.audioUrl ? officeAudio(c) : null,
        h("div", { class: "ofm-when", text: ago(new Date(c.at).getTime()) + (mine ? (c.status === "seen" ? " · המנהל קיבל" : " · נשלח") : "") }));
    }) : h("div", { class: "ofm-empty", text: "עוד לא נכתב כאן דבר. מה שתכתוב יגיע אל המנהל הראשי תוך חצי דקה, והתשובה תופיע כאן." }));
    if (live) { if (stick || !el.dataset.painted) el.scrollTop = el.scrollHeight; }
    else requestAnimationFrame(function () { el.scrollTop = stick || OFFICE.threadTop == null ? el.scrollHeight : OFFICE.threadTop; });
    if (!el.dataset.watch) { el.dataset.watch = "1"; el.addEventListener("scroll", function () { OFFICE.threadStick = el.scrollHeight - el.scrollTop - el.clientHeight < 40; OFFICE.threadTop = el.scrollTop; }, { passive: true }); }
    el.dataset.painted = "1";
    officeMarkSeen(OFFICE.sel);
  }
  // ---- a recording in the conversation (update-254; Moshe 27.11.2026: "תגדיר שאני אוכל גם לשלוח לך הודעות בהקלטה, ואתה תקבל את ההודעה
  // או התמלול שלה, לפי מה שיותר טוב ואיכותי"). The same recorder as the site's chats (Opus, 24 kbit/s, up to five minutes). The file goes to
  // the private bucket "office" (the management only), Gemini writes it out on the server ("transcribe_office"), and the message is
  // its text, "אמר: …", with the recording beside it, so the chief manager reads it and can listen when the text is not clear ----
  function officeRecStart() {
    if (OFFICE.rec || OFFICE.sending) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast("הדפדפן הזה לא מאפשר הקלטה. נסה דפדפן עדכני, ובאתר המאובטח בלבד."); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
      if (OFFICE.rec) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      var mt = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); }) || "";
      var mr;
      try { mr = new MediaRecorder(stream, mt ? { mimeType: mt, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 }); }
      catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); toast("לא הצלחנו להתחיל הקלטה בדפדפן הזה."); return; }
      var r = OFFICE.rec = { mr: mr, stream: stream, chunks: [], t0: Date.now(), cancel: false, node: OFFICE.sel };
      mr.ondataavailable = function (e) { if (e.data && e.data.size) r.chunks.push(e.data); };
      mr.onstop = function () {
        clearInterval(r.timer); r.stream.getTracks().forEach(function (t) { t.stop(); });
        if (OFFICE.rec === r) OFFICE.rec = null;
        var dur = (Date.now() - r.t0) / 1000;
        if (!r.cancel && r.chunks.length) { if (dur < 1) toast("ההקלטה קצרה מדי."); else officeVoiceSend(r.node, new Blob(r.chunks, { type: r.mr.mimeType || mt || "audio/webm" }), dur); }
        officePaintAside();
      };
      mr.start(1000);
      r.timer = setInterval(function () {
        var el = (Date.now() - r.t0) / 1000, tm = document.querySelector(".ofm-rec-time");
        if (tm) tm.textContent = fmtDur(el);
        // the recording belongs to the part it started on: leaving the page or choosing another part ends it
        if (ui.space !== "__office" || OFFICE.sel !== r.node) { officeRecStop(true); toast("ההקלטה בוטלה כי עזבת את מקום הכתיבה."); return; }
        if (el >= 300) { toast("הגעת לחמש דקות, ההקלטה נעצרה ונשלחה."); officeRecStop(false); }
      }, 250);
      officePaintAside();
    }, function (err) { toast(micMsg(err)); });
  }
  function officeRecStop(cancel) {
    var r = OFFICE.rec; if (!r) return;
    r.cancel = !!cancel; clearInterval(r.timer);
    if (r.mr.state !== "inactive") r.mr.stop();
  }
  function officeRecRow() {
    return h("div", { class: "ofm-compose-row ofm-rec", role: "group", "aria-label": "הקלטה בעיצומה" },
      h("i", { class: "ofm-rec-dot", "aria-hidden": "true" }), h("span", { class: "ofm-rec-time", text: fmtDur((Date.now() - OFFICE.rec.t0) / 1000) }),
      h("button", { class: "act", type: "button", onclick: function () { officeRecStop(true); } }, "ביטול"),
      h("button", { class: "ofm-send", type: "button", onclick: function () { officeRecStop(false); } }, "סיום ושליחה"));
  }
  function officeVoiceSend(node, blob, dur) {
    var type = String(blob.type || "audio/webm").split(";")[0], ext = /mp4/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
    var len = "הקלטה קולית (" + fmtDur(dur) + ")";
    if (!LIVE) {   // the demo site keeps the recording in the page; it has no server to write it out
      OFFICE.chat.push({ id: Date.now(), node: node, side: "moshe", body: len, audioUrl: URL.createObjectURL(blob), dur: Math.round(dur), by_id: state.me, at: new Date().toISOString(), status: "new" });
      officePaintThread(); return;
    }
    if (blob.size > 10 * 1024 * 1024) { toast("ההקלטה גדולה מדי."); return; }
    var c = window.LADAAT_DB.client, path = state.me + "/" + String(crypto.randomUUID()).replace(/-/g, "") + "." + ext;
    OFFICE.sending = true; officePaintAside(); toast("ההקלטה נשלחת ונכתבת…");
    function fail(e) { OFFICE.sending = false; officePaintAside(); toast(calmErr(e, "office voice", "ההקלטה לא נשלחה. נסה שוב בעוד רגע.")); }
    function post(body) {
      c.from("office_chat").insert({ node: node, side: "moshe", body: body, audio: "office:" + path, dur: Math.round(dur) }).select("*").single().then(function (r) {
        if (r && r.error) { fail(r.error); return; }
        if (r && r.data) { OFFICE.chat.push(r.data); OFFICE.sig = officeSig(); }
        OFFICE.sending = false; officePaintAside();
      }, fail);
    }
    c.storage.from("office").upload(path, blob, { contentType: type }).then(function (u) {
      if (u && u.error) { fail(u.error); return; }
      window.LADAAT_DB.ai({ action: "transcribe_office", file: path }).then(function (r) {
        var said = txPlain(String((r && r.text) || "").trim());
        post(said ? "אמר: " + said : len + ". לא נשמע בה דיבור שאפשר לכתוב.");
      }, function () { post(len + ". הטקסט שלה לא נכתב, אפשר לשמוע אותה כאן."); });
    }, fail);
  }
  function officeAudio(c) {
    var a = h("audio", { class: "ofm-audio", controls: true, preload: "none" });
    if (c.audioUrl) a.src = c.audioUrl;
    else if (window.LADAAT_DB && window.LADAAT_DB.fileUrl) window.LADAAT_DB.fileUrl(c.audio).then(function (u) { a.src = u; }, function () {});
    return a;
  }
  // "ל" before a name: "למנהל הראשי", not "להמנהל הראשי"
  function officeTo(t) { t = String(t || ""); return "ל" + (t.charAt(0) === "ה" ? t.slice(1) : t); }
  function officePaintAside(el) {
    el = el || document.querySelector(".ofm-aside"); if (!el) return;
    var all = officeNodes(officeMap()), o = all[OFFICE.sel] || all.chief;
    if (!o) { el.replaceChildren(); return; }
    OFFICE.sel = o.id;
    var ty = OFFICE_TYPE[o.type] || OFFICE_TYPE.doc, st = OFFICE_ST[o.st] || OFFICE_ST.ok, talk = officeTalks(o);
    var ta = talk ? h("textarea", { rows: 3, maxlength: 4000, "aria-label": (OFFICE.asTask ? "משימה חדשה " : "הודעה ") + officeTo(o.t),
      placeholder: OFFICE.asTask ? "מה צריך לעשות, ולמה." : "לכתוב " + officeTo(o.t) + "…",
      oninput: function (e) { OFFICE.draft = e.target.value; var b = el.querySelector(".ofm-send"); if (b) b.disabled = !e.target.value.trim(); },
      // Enter sends; Ctrl+Enter and Shift+Enter are a new line (Moshe 27.11.2026: "תגדיר שאנטר ישלח את ההודעה, וקונטרול אנטר יוריד שורה")
      onkeydown: function (e) {
        if (e.key !== "Enter" || e.isComposing || e.shiftKey) return;
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) { var t = e.target; t.setRangeText("\n", t.selectionStart, t.selectionEnd, "end"); t.dispatchEvent(new Event("input", { bubbles: true })); return; }
        if (!e.repeat) officeSend();
      } }, OFFICE.draft) : null;
    el.replaceChildren(); add(el, [
      h("span", { class: "ofm-tag", style: "background:" + ty[1], text: ty[0] }),
      h("h2", { text: o.t }),
      h("div", { class: "ofm-st" }, h("span", { class: "ofm-dot", style: "background:" + st[1] }), h("span", { text: st[0] + (o.s ? " · " + o.s : "") })),
      o.d ? h("p", { text: o.d }) : null,
      talk ? h("div", { class: "ofm-talk" },
        h("div", { class: "ofm-talk-h", text: "השיחה" }),
        h("div", { class: "ofm-thread", "aria-live": "polite" }),
        h("div", { class: "ofm-compose" + (OFFICE.asTask ? " task" : "") }, ta,
          OFFICE.rec ? officeRecRow() : h("div", { class: "ofm-compose-row" },
            OFFICE.asTask ? null : h("button", { class: "act tool-voice", type: "button", disabled: OFFICE.sending, title: "הקלטה קולית, עד חמש דקות", "aria-label": "הקלטה קולית", onclick: officeRecStart }, icon("mic")),
            // no "משימה חדשה" box (Moshe 27.11.2026: "זה לא מזהה אוטומטי אם זה משימה?"): every message is a message, and the chief
            // manager decides which is a task; he marks it in the database (office_chat.task, update-254) and the mark shows on the message
            h("span", { class: "ofm-gap" }),
            h("button", { class: "ofm-send", type: "button", disabled: OFFICE.sending || !String(OFFICE.draft).trim(), onclick: officeSend },
              OFFICE.sending ? "שולח…" : OFFICE.asTask ? "שליחת המשימה" : "שליחה")))) : null]);
    if (talk) officePaintThread(el.querySelector(".ofm-thread"));
  }
  // the frame's width, from the page it is drawn into (its padding, the side panel and the gap between them)
  function officeAvail() { var el = document.getElementById("main"); return el && el.clientWidth ? el.clientWidth - 44 - 320 - 22 - 2 : 0; }
  // ---- the side bar on this page (Moshe 27.11.2026: "כשפותחים את מפת המשרד, הסרגל הימני זז, ׳נדחק׳ הצידה, והוא רק ׳יציץ׳ מעט, עם אופציה
  // לשלוף אותו"): folded to a narrow strip at the edge, out over the page on hover or a click on the strip, back on a click outside it.
  // The map takes the width. Leaving the page brings the bar back as it was (the class goes as soon as the page is no longer drawn) ----
  function officeSideTop() {
    // where the bar used to start: the top of the page's own area; once that scrolls away, 12 pixels under the dark top bar, which stays
    // in its place (Moshe 27.11.2026: open, it covered the top bar and its picture)
    var app = document.querySelector(".app"), top = document.querySelector(".top"), r = top && top.getBoundingClientRect();
    var floor = r && r.height ? Math.max(0, Math.round(r.bottom)) + 12 : 12;
    if (app) app.style.setProperty("--ofm-side-top", Math.max(floor, Math.round(app.getBoundingClientRect().top + 16)) + "px");
  }
  function officeSide(on) {
    var app = document.querySelector(".app"), side = document.getElementById("side");
    if (!app) return;
    if (on === app.classList.contains("ofm-peek")) { if (on) officeSideTop(); return; }
    app.classList.toggle("ofm-peek", on);
    if (side && !on) side.classList.remove("ofm-out");
    if (on) officeSideTop(); else app.style.removeProperty("--ofm-side-top");
  }
  (function () {
    var main = document.getElementById("main"), sc = document.getElementById("scroller");
    if (main && window.MutationObserver) new MutationObserver(function () { if (ui.space !== "__office") officeSide(false); }).observe(main, { childList: true });
    (sc || window).addEventListener("scroll", function () { if (ui.space === "__office") officeSideTop(); }, { passive: true });
    window.addEventListener("resize", function () { if (ui.space === "__office") officeSideTop(); });
    document.addEventListener("click", function (e) {
      var side = document.getElementById("side"), app = document.querySelector(".app.ofm-peek");
      if (!side || !app) return;
      if (side.contains(e.target)) { if (!side.classList.contains("ofm-out")) side.classList.add("ofm-out"); return; }
      side.classList.remove("ofm-out");
    }, true);
  })();
  function renderOffice() {
    officeSide(true);
    officeLoad(false);
    var m = officeMap();
    var bar = h("div", { class: "ofm-bar" },
      h("button", { class: "ofm-back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
      h("h1", { text: "מפת המשרד" }),
      h("span", { class: "ofm-meta", text: (m && m.updated ? "מעודכן ל-" + dfmt.format(new Date(m.updated).getTime()) + " · " : "") + "לחיצה על רכיב פותחת את הפרטים שלו ואת השיחה איתו" }));
    // the first visit on this computer, before the server answers: the same frame, with its places kept, and the words inside it
    if (!m) return h("div", { class: "main ofm" }, bar, officeHealthLine(),
      h("div", { class: "ofm-grid" }, h("div", { class: "ofm-canvas ofm-wait" }, h("div", { class: "ofm-calm", text: OFFICE.failed ? "המפה לא נטענה כרגע. נסה שוב בעוד רגע." : "טוען…" })),
        h("aside", { class: "ofm-aside" })));
    var aside = h("aside", { class: "ofm-aside" });
    officePaintAside(aside);
    var legend = h("div", { class: "ofm-legend" },
      ["owner", "chief", "dept", "sub", "test", "doc", "proc"].map(function (k) { return h("span", null, h("i", { style: "background:" + OFFICE_TYPE[k][1] }), OFFICE_TYPE[k][0]); }),
      h("span", null, h("i", { class: "future" }), "עתידי"),
      ["ok", "busy", "off"].map(function (k) { return h("span", null, h("b", { style: "background:" + OFFICE_ST[k][1] }), k === "off" ? "מחכה, בבנייה או בארכיון" : OFFICE_ST[k][0]); }));
    var page = h("div", { class: "main ofm" }, bar, officeHealthLine(),
      h("div", { class: "ofm-grid" }, h("div", { class: "ofm-canvas" }, officeSvg(m, officeAvail())), aside),
      legend);
    setTimeout(officeBadges, 0);
    return page;
  }
