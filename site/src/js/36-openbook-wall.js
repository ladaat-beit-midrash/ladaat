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
  var WALL_EVERY = 2300, WALL_DAYS = 30;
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
    var size = .92 + Math.random() * .5, left = 3 + Math.random() * 50;
    var el = h("div", { class: "wall-word" + (Date.now() - x.ts < 3600000 ? " now" : ""), style: "inset-inline-start:" + left.toFixed(1) + "%;font-size:" + size.toFixed(2) + "rem;animation-duration:" + (11 + Math.random() * 5).toFixed(1) + "s" },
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
      for (var i = 0; i < 4; i++) setTimeout(function () { if (wallBox && wallBox.isConnected) wallSpawn(f); }, i * 450);
      wallTimer = setInterval(function () {
        if (!wallBox || !wallBox.isConnected) { clearInterval(wallTimer); wallTimer = null; return; }
        if (document.hidden) return;
        wallSpawn(f);
      }, WALL_EVERY);
    }
    return wallBox;
  }
