  // ---------- where the unread part of a discussion starts (Moshe 18.11.2026) ----------
  // The discussion map with a line for every message was taken down (Moshe: "תוריד אותו"). In its place: one small thin mark on the left of
  // the discussion, at the height of the first message not read yet, and on the pointer a small quiet word. Moshe: it must be seen at a glance:
  // a short bar in the site's blue with a gold edge, and below it a soft line along the whole unread stretch, fading out. Nothing when the whole discussion
  // is new (the first message is unread) or nothing is; never in a chat
  var um = { t: 0 };
  function umDraw() {
    um.t = 0;
    var s = ui.thread && space(ui.space), posts = s && s.kind !== "chat" ? [].slice.call(document.querySelectorAll("#main .article[data-post], #main .posts .post[data-post]")) : [];
    var i = posts.findIndex(function (el) { return el.classList.contains("unread"); }), at = i > 0 ? posts[i] : null;
    [].forEach.call(document.querySelectorAll("#main .unread-start"), function (m) { if (m.parentNode !== at) m.remove(); });
    if (!at) return;
    var last = posts[posts.length - 1], span = Math.max(30, Math.round(last.getBoundingClientRect().bottom - at.getBoundingClientRect().top - 12));
    var have = at.querySelector(":scope > .unread-start");
    if (have) { if (have.style.height !== span + "px") have.style.height = span + "px"; return; }
    var n = posts.length - i;
    at.classList.add("has-unread-start");
    at.appendChild(h("span", { class: "unread-start", "aria-hidden": "true", style: "height:" + span + "px" },
      h("span", { class: "us-cap" }), h("span", { class: "us-tip", text: n === 1 ? "מכאן הודעה אחת שעוד לא קראת" : "מכאן " + n + " הודעות שעוד לא קראת" })));
  }
  function umSoon() { if (!um.t) um.t = setTimeout(umDraw, 140); }
  (function () {
    var mainEl = document.getElementById("main");
    if (!mainEl || !window.MutationObserver) return;
    // a mark already in its place changes nothing, so drawing it does not wake this observer in a loop
    new MutationObserver(umSoon).observe(mainEl, { childList: true, subtree: true });
    window.addEventListener("resize", umSoon);
  })();
