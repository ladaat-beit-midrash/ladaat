  // ---------- the discussion's map (Moshe 18.11.2026) ----------
  // In a long discussion, a thin rail beside it: a small mark for each message at its place in the discussion, the messages not read yet
  // in the site's blue, the opening one in the light accent, and the part on the screen as a soft window. A click on the rail goes to that
  // place; the pointer on it says how many are still unread. No "most marked" on it (Moshe). Never in a chat, never in a short discussion
  var TMAP_MIN = 12;   // messages; and the discussion must be at least three screens long
  var tm = { el: null, view: null, tip: null, t: 0, raf: 0 };
  function tmPosts() { return [].slice.call(document.querySelectorAll("#main .article[data-post], #main .posts .post[data-post]")); }
  function tmBuild() {
    if (tm.el) return;
    tm.el = h("div", { class: "tmap", "aria-hidden": "true", hidden: true });
    tm.view = h("span", { class: "tm-view" }); tm.tip = h("span", { class: "tm-tip" });
    tm.el.addEventListener("click", function (e) {
      var sc = document.getElementById("scroller"); if (!sc) return;
      var r = tm.el.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      sc.scrollTo({ top: Math.max(0, f * sc.scrollHeight - sc.clientHeight * .3), behavior: STILL ? "auto" : "smooth" });
    });
    tm.el.addEventListener("mousemove", function (e) { var r = tm.el.getBoundingClientRect(); tm.tip.style.top = (e.clientY - r.top) + "px"; });
    document.body.appendChild(tm.el);
  }
  // where the window on the screen stands; on every scroll, cheap
  function tmView() {
    tm.raf = 0; var sc = document.getElementById("scroller"); if (!tm.el || tm.el.hidden || !sc) return;
    var H = sc.scrollHeight || 1;
    tm.view.style.top = (sc.scrollTop / H * 100) + "%"; tm.view.style.height = (sc.clientHeight / H * 100) + "%";
  }
  // the marks: after a drawing of the page or a change of size
  function tmDraw() {
    tm.t = 0;
    var s = ui.thread && space(ui.space), sc = document.getElementById("scroller"), mainEl = document.getElementById("main");
    var posts = s && s.kind !== "chat" && sc && mainEl ? tmPosts() : [];
    var long = posts.length >= TMAP_MIN && sc.scrollHeight > sc.clientHeight * 3;
    if (!long) { if (tm.el) tm.el.hidden = true; return; }
    tmBuild();
    var sr = sc.getBoundingClientRect(), mr = mainEl.getBoundingClientRect(), H = sc.scrollHeight || 1, un = 0;
    var top = sr.top + 86, height = Math.max(120, sr.height - 86 - 60);
    tm.el.style.top = top + "px"; tm.el.style.height = height + "px";
    // beside the words of the discussion: a message with a file is as wide as the column, so it is not measured (the rail may cross the empty
    // middle of such a card, never words)
    var colLeft = posts.reduce(function (m, el) { return el.querySelector(".att-doc, .att-pdf") ? m : Math.min(m, el.getBoundingClientRect().left); }, mr.left + mr.width);
    tm.el.style.left = Math.max(48, (colLeft < mr.left + mr.width ? colLeft : mr.left + 60) - 32) + "px";
    var kids = posts.map(function (el, i) {
      var y = el.getBoundingClientRect().top - sr.top + sc.scrollTop, isUn = el.classList.contains("unread");
      if (isUn) un++;
      return h("span", { class: "tm-k" + (isUn ? " un" : "") + (i === 0 ? " lead" : ""), style: "top:" + (y / H * 100).toFixed(2) + "%" });
    });
    tm.tip.textContent = un ? (un === 1 ? "הודעה אחת שעוד לא קראת" : un + " הודעות שעוד לא קראת") : "מפת הדיון · לחיצה מעבירה למקום";
    tm.el.replaceChildren.apply(tm.el, kids.concat([tm.view, tm.tip]));
    tm.el.hidden = false; tmView();
  }
  function tmSoon() { if (!tm.t) tm.t = setTimeout(tmDraw, 140); }
  (function () {
    var mainEl = document.getElementById("main"), sc = document.getElementById("scroller");
    if (!mainEl || !sc || !window.MutationObserver) return;
    // the map's own marks are outside #main, so drawing them never wakes this observer again
    new MutationObserver(tmSoon).observe(mainEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    sc.addEventListener("scroll", function () { if (tm.el && !tm.el.hidden && !tm.raf) tm.raf = requestAnimationFrame(tmView); }, { passive: true });
    window.addEventListener("resize", tmSoon);
  })();
