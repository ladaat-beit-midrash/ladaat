Below is the diff of the last 7 days for site/src/js/36-openbook-wall.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/36-openbook-wall.js b/site/src/js/36-openbook-wall.js
new file mode 100644
index 0000000..f5417d2
--- /dev/null
+++ b/site/src/js/36-openbook-wall.js
@@ -0,0 +1,179 @@
+  // ---------- "ספר פתוח" and "קיר בית המדרש" (Moshe approved, 15.11.2026) ----------
+
+  // "ספר פתוח", a member's own choice in the personal settings (prefs.openBook, class sw-openbook on <html>): a discussion or an article
+  // read like a page of a sefer, the words on one side and, facing them, their margin: the sources the writer attached and the notes
+  // written on words in the text. A note and its words are linked: the pointer on either lights both, a click on one brings the other into view.
+  // Only messages that have a source or a note take a margin; the rest read as before. Nothing is stored and nothing is fetched: it reads the page.
+  function obDecorate() {
+    if (!document.documentElement.classList.contains("sw-openbook")) return;
+    var main = document.getElementById("main"); if (!main) return;
+    main.querySelectorAll(".post:not([data-ob]), .article:not([data-ob])").forEach(function (post) {
+      post.setAttribute("data-ob", "1");
+      if (post.closest(".chat-panel, .dock-panel")) return;
+      var body = post.querySelector(".body"); if (!body) return;
+      var srcs = [].slice.call(post.querySelectorAll(".src")).filter(function (x) { return !x.closest(".ob-margin") && x.closest(".post, .article") === post; });
+      var notes = [].slice.call(body.querySelectorAll(".note-m[data-note]"));
+      if (!srcs.length && !notes.length) return;
+      var holder = (srcs[0] && srcs[0].parentElement) || body.parentElement;
+      var margin = h("aside", { class: "ob-margin", "aria-label": "שולי הדף: מקורות והערות" });
+      notes.forEach(function (n, i) {
+        var k = i + 1;
+        n.setAttribute("data-ob-n", k); n.setAttribute("data-ob-l", hebNum(k).replace(/[׳״'"]/g, ""));
+        var entry = h("button", { class: "ob-note", type: "button", "data-ob-n": k, title: "אל המילים בהודעה" },
+          h("span", { class: "ob-num", text: hebNum(k) }),
+          h("span", { class: "ob-words", text: n.textContent }),
+          h("span", { class: "ob-text", text: n.getAttribute("data-note") }));
+        function hot(on) { n.classList.toggle("ob-hot", on); entry.classList.toggle("ob-hot", on); }
+        [n, entry].forEach(function (el) { el.addEventListener("mouseenter", function () { hot(true); }); el.addEventListener("mouseleave", function () { hot(false); }); });
+        entry.addEventListener("click", function () { n.scrollIntoView({ block: "center", behavior: STILL ? "auto" : "smooth" }); hot(true); setTimeout(function () { hot(false); }, 1400); });
+        n.addEventListener("click", function () { entry.scrollIntoView({ block: "nearest", behavior: STILL ? "auto" : "smooth" }); hot(true); setTimeout(function () { hot(false); }, 1400); });
+        margin.appendChild(entry);
+      });
+      if (srcs.length) {
+        margin.appendChild(h("div", { class: "ob-h", text: srcs.length === 1 ? "המקור" : "המקורות" }));
+        srcs.forEach(function (x) { margin.appendChild(x); });
+      }
+      holder.classList.add("ob-page");
+      holder.appendChild(margin);
+    });
+  }
+  var obQueued = false;
+  function obSoon() { if (obQueued) return; obQueued = true; requestAnimationFrame(function () { obQueued = false; obDecorate(); }); }
+  (function obWatch() {
+    var main = document.getElementById("main");
+    if (!main || !window.MutationObserver) return;
+    new MutationObserver(obSoon).observe(main, { childList: true, subtree: true });
+    obSoon();
+  })();
+
+  // "קיר בית המדרש", an option inside "בית המדרש במבט": the words being written in the open forums rise slowly and fade, like the hum of a
+  // full beit midrash. Only what every member may read: open forums, never a private forum or a chat; a thread for married members only
+  // reaches only married members (visibleThreads and canSee decide, as everywhere). Hidden text (||...||) never shows; the AI does not speak here.
+  // The newest words (the last hour) come up more often. One wall for the page: it is kept between redraws, so the words do not start over.
+  // Moshe 19.11.2026: fewer words at once, more room, and layers of depth: a near line large and clear, a far one small and faint, slower;
+  // a line may pass behind another, on purpose. A new line keeps away from where the last ones rose
+  var WALL_EVERY = 3400, WALL_DAYS = 30, WALL_MAX = 6, wallSpots = [];
+  var wallBox = null, wallTimer = null, wallLast = {};
+  // a quiet month falls back to the latest lines of any age (the same rules of who may read them)
+  function wallPool(any) {
+    var since = any ? 0 : Date.now() - WALL_DAYS * 86400000, out = [];
+    visibleThreads().forEach(function (t) {
+      var s = space(t.spaceId);
+      if (!s || !s.public || s.kind === "chat" || !canSee(s)) return;
+      (t.posts || []).forEach(function (p) {
+        if (!p || p.deleted || p.pending || p.author === AI || p.ts < since || blockLevel(p.author) === "full") return;
+        var txt = plain(String(p.text || "").replace(/\|\|[\s\S]*?\|\|/g, " ")).replace(/https?:\/\/\S+/g, " ").replace(/@\S+/g, " ").replace(/\s+/g, " ").trim();
+        txt.split(/(?<=[.!?:;])\s+|\n+|\s[-–]\s/).forEach(function (seg) {
+          var w = seg.trim().split(" ").filter(Boolean);
+          if (w.length < 3) return;
+          if (w.length > 11) w = w.slice(0, 9).concat("…");
+          out.push({ text: w.join(" "), author: p.author, ts: p.ts, id: p.id + ":" + seg.length });
+        });
+      });
+    });
+    out.sort(function (a, b) { return b.ts - a.ts; });
+    return out.length || any ? out.slice(0, 400) : wallPool(true);
+  }
+  function wallPick(pool) {
+    if (!pool.length) return null;
+    var fresh = pool.filter(function (x) { return Date.now() - x.ts < 3600000 && !wallLast[x.id]; });
+    var from = fresh.length && Math.random() < .6 ? fresh : pool.slice(0, 160);
+    for (var i = 0; i < 6; i++) { var x = from[Math.floor(Math.random() * from.length)]; if (!wallLast[x.id] || i === 5) { wallLast[x.id] = Date.now(); return x; } }
+    return null;
+  }
+  function wallSpawn(field) {
+    var x = wallPick(wallPool()); if (!x) return;
+    Object.keys(wallLast).forEach(function (k) { if (Date.now() - wallLast[k] > 60000) delete wallLast[k]; });
+    if (field.querySelectorAll(".wall-word").length >= WALL_MAX) return;
+    var layer = Math.random() < .3 ? 1 : Math.random() < .55 ? 2 : 3;   // 1 near, 2 middle, 3 far
+    var size = layer === 1 ? 1.28 + Math.random() * .14 : layer === 2 ? 1.02 + Math.random() * .1 : .84 + Math.random() * .08;
+    var left = 4, tries = 0;
+    do { left = 4 + Math.random() * 52; tries++; } while (tries < 14 && wallSpots.some(function (v) { return Math.abs(v - left) < 14; }));
+    wallSpots = wallSpots.concat(left).slice(-4);
+    var el = h("div", { class: "wall-word d" + layer + (Date.now() - x.ts < 3600000 ? " now" : ""), style: "inset-inline-start:" + left.toFixed(1) + "%;font-size:" + size.toFixed(2) + "rem;animation-duration:" + ((layer === 1 ? 13 : layer === 2 ? 16 : 20) + Math.random() * 3).toFixed(1) + "s" },
+      h("span", { class: "ww-t", text: x.text }), h("span", { class: "ww-a", text: user(x.author).name }));
+    el.addEventListener("animationend", function () { el.remove(); });
+    field.appendChild(el);
+  }
+  function glanceWallEl() {
+    if (!wallBox) {
+      var field = h("div", { class: "wall-field", "aria-hidden": "true" });
+      wallBox = h("section", { class: "panel gl-wall", "aria-label": "קיר בית המדרש" },
+        h("div", { class: "gl-wall-head" }, h("h4", { class: "sec-h", text: "קיר בית המדרש" }),
+          h("span", { class: "gl-wall-sub", text: "מילים שנכתבו לאחרונה בפורומים הפתוחים, עולות ונמוגות" })),
+        field);
+      wallBox._field = field;
+    }
+    var f = wallBox._field;
+    if (STILL) {
+      // no motion: a quiet still page of the latest lines, renewed with each redraw
+      clearInterval(wallTimer); wallTimer = null;
+      f.classList.add("still");
+      f.replaceChildren.apply(f, wallPool().slice(0, 9).map(function (x) { return h("div", { class: "wall-line" }, h("span", { class: "ww-t", text: x.text }), h("span", { class: "ww-a", text: user(x.author).name })); }));
+      if (!f.children.length) f.appendChild(h("p", { class: "wall-empty", text: "עוד לא נכתב בפורומים הפתוחים בחודש האחרון." }));
+      return wallBox;
+    }
+    f.classList.remove("still"); f.querySelectorAll(".wall-line, .wall-empty").forEach(function (e) { e.remove(); });
+    if (!wallPool().length) { f.replaceChildren(h("p", { class: "wall-empty", text: "עוד לא נכתבו כאן דברים בפורומים הפתוחים." })); return wallBox; }
+    if (!wallTimer) {
+      for (var i = 0; i < 3; i++) setTimeout(function () { if (wallBox && wallBox.isConnected) wallSpawn(f); }, i * 1100);
+      wallTimer = setInterval(function () {
+        if (!wallBox || !wallBox.isConnected) { clearInterval(wallTimer); wallTimer = null; return; }
+        if (document.hidden) return;
+        wallSpawn(f);
+      }, WALL_EVERY);
+    }
+    return wallBox;
+  }
+
+  // ---------- "סדר היום שלי" (Moshe approved, 15.11.2026; prefs.myDay) ----------
+  // A quiet personal opening page, once a visit, for a member who chose it in the personal settings: what waits for the member (tags and replies
+  // not yet answered, as "ממתין לתשובתך" counts them), the day's learning, the chavruta board, and one open discussion worth a look. One key leads on.
+  function myDayFirst() {
+    if (!PERSONAL_SETTINGS || !state || !state.me || !(prefsOf(state.me) || {}).myDay || location.hash) return false;
+    try { if (sessionStorage.getItem("ladaat-myday") === String(state.me)) return false; sessionStorage.setItem("ladaat-myday", String(state.me)); } catch (e) { return false; }
+    return true;
+  }
+  function renderMyDay() {
+    var hr = new Date().getHours(), hi = hr < 5 ? "לילה טוב" : hr < 12 ? "בוקר טוב" : hr < 17 ? "צהריים טובים" : hr < 21 ? "ערב טוב" : "לילה טוב";
+    var first = (me().name || "").split(" ")[0];
+    var items = allItems(), waiting = awaitingList(items).slice(0, 4), week = Date.now() - 7 * DAY;
+    var kindOf = function (x) { return mentionsMe(x.p) ? "תייג אותך" : "השיב לך"; };
+    // one discussion worth a look: in an open forum, not the member's own, the most written in this week by others, still unread
+    var worth = visibleThreads().filter(function (t) {
+      var sp = space(t.spaceId); return sp && sp.public && sp.kind === "forum" && t.author !== state.me && t.kind !== "inspiration";
+    }).map(function (t) {
+      var fresh = t.posts.filter(function (p) { return p.ts >= week && !p.deleted && p.author !== state.me; });
+      var unread = t.posts.some(function (p) { return isNew(p, keyOf(null, t)); });
+      return { t: t, n: fresh.length, who: fresh.reduce(function (a, p) { if (a.indexOf(p.author) === -1) a.push(p.author); return a; }, []).length, unread: unread };
+    }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return (b.unread - a.unread) || (b.n - a.n); })[0];
+    var chav = (state.chavruta || []).slice().sort(function (a, b) { return b.ts - a.ts; });
+    var mineCh = chav.filter(function (c) { return c.by === state.me; })[0], otherCh = chav.filter(function (c) { return c.by !== state.me; })[0];
+    var learn = typeof learnPanel === "function" ? learnPanel() : null;
+    return h("div", { class: "main myday" },
+      h("div", { class: "myday-head" },
+        h("h2", { class: "myday-hi", text: hi + (first ? ", " + first : "") }),
+        h("p", { class: "myday-date", text: hebFmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()) })),
+      h("div", { class: "myday-grid" },
+        h("div", { class: "panel myday-wait" }, h("h4", { class: "sec-h", text: "ממתין לך" }),
+          waiting.length ? h("ul", { class: "myday-list" }, waiting.map(function (x) {
+            return h("li", null, h("button", { class: "myday-row", type: "button", onclick: function () { go(x.s.id, x.t ? x.t.id : null, x.p.id); } },
+              avatar(x.p.author, "sm"),
+              h("span", { class: "myday-t" },
+                h("span", { class: "myday-kind", text: kindOf(x) }),
+                h("span", null, h("b", { text: user(x.p.author).name }), " · ", h("span", { class: "muted", text: "״" + snippet(plain(x.p.text || ""), 90) + "״" })),
+                h("span", { class: "where", text: (x.t ? x.t.title + " · " : "") + ago(x.p.ts) }))));
+          })) : h("p", { class: "muted myday-quiet", text: "אין כרגע מי שממתין לתשובתך." })),
+        h("div", { class: "myday-side" },
+          learn,
+          h("div", { class: "panel" }, h("h4", { class: "sec-h", text: "חברותא" }),
+            mineCh ? h("p", null, "הבקשה שלך: ", h("b", { text: mineCh.topic }), h("span", { class: "where", text: " · " + mineCh.when }))
+              : otherCh ? h("p", null, avatar(otherCh.by, "sm"), " ", h("b", { text: user(otherCh.by).name }), " מחפש חברותא: ", h("span", { text: otherCh.topic }))
+              : h("p", { class: "muted", text: "אין כרגע בקשות לחברותא." }),
+            h("button", { class: "btn quiet sm", type: "button", onclick: function () { go("__chavruta"); } }, "ללוח החברותא")),
+          worth ? h("div", { class: "panel" }, h("h4", { class: "sec-h", text: "דיון שכדאי להציץ בו" }),
+            h("button", { class: "myday-worth", type: "button", onclick: function () { go(worth.t.spaceId, worth.t.id); } }, worth.t.title),
+            h("p", { class: "where", text: worth.who + (worth.who === 1 ? " חבר כתב" : " חברים כתבו") + " השבוע" + (worth.unread ? " · עוד לא קראת" : "") })) : null)),
+      ornRule("myday-end"),
+      h("div", { class: "myday-go" }, h("button", { class: "btn", type: "button", onclick: function () { go("__home"); } }, "לבית המדרש")));
+  }
