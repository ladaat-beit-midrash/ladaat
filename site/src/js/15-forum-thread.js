  // ----- thread as a reply tree -----
  function renderThread(s, t) { return quietFirst("t:" + t.id, function () { var was = mentionPlace; mentionPlace = s; try { return renderThreadBody(s, t); } finally { mentionPlace = was; } }); }
  function renderThreadBody(s, t) {
    var byId = {}, kids = {}, roots = [];
    var isArticle = t.kind === "article", lead = isArticle ? t.posts[0] : null;
    var posts = isArticle ? t.posts.slice(1) : t.posts;
    posts.forEach(function (p) { byId[p.id] = p; });
    posts.forEach(function (p) {
      if (p.replyTo && byId[p.replyTo]) (kids[p.replyTo] = kids[p.replyTo] || []).push(p);
      else roots.push(p);
    });
    function descendants(id) { return (kids[id] || []).reduce(function (a, c) { return a + 1 + descendants(c.id); }, 0); }
    var key = keyOf(s, t), seen = seenTs(key);
    var newOnes = t.posts.filter(function (p) { return isNew(p, key, seen); });
    function node(p, depth) {
      var el = postEl(s, t, p, byId, { flat: depth > 3, seen: seen, mode: "tree" });
      var ch = kids[p.id];
      if (!ch) return el;
      var n = descendants(p.id), closed = !!ui.collapsed[p.id];
      var toggle = h("button", { class: "subtoggle", type: "button", "aria-expanded": closed ? "false" : "true",
        onclick: function () { ui.collapsed[p.id] = !closed; renderMain(); } },
        closed ? "▸ הצגת " + n + " תגובות להודעה של " + first(p.author) : "▾ " + n + " תגובות להודעה של " + first(p.author) + " · קיפול");
      if (closed) return [el, toggle];
      if (depth >= 3) return [el].concat(ch.map(function (c) { return node(c, depth + 1); }));
      return [el, toggle, h("div", { class: "kids" }, ch.map(function (c) { return node(c, depth + 1); }))];
    }
    var flow = ui.threadMode === "flow", facesOn = !!t.faces && !isArticle && t.kind !== "inspiration";
    var list = flow
      ? posts.slice().sort(function (a, b) { return a.ts - b.ts; }).map(function (p) { return postEl(s, t, p, byId, { flat: true, seen: seen, mode: "flow" }); })
      : roots.map(function (p) { return node(p, 0); });
    var canPin = isAdmin();
    var mineT = t.author === state.me;
    return h("div", { class: "main" },
      h("button", { class: "back", type: "button", onclick: function () { go.dir = "back"; go(s.id); } }, "כל השרשורים ב" + s.name),
      // Moshe 12.11.2026: the discussion's name comes first; under it one quiet line, who opened it, when and how many answered,
      // with the thread's tools at its far (left) end
      wanderBar(s, t),
      h("div", { class: "thread-title" },
        h("h2", { text: t.title }),
        behindEl(t),
        h("div", { class: "row th-meta" },
          t.pinned ? h("span", { class: "pin-chip", text: "נעוץ" }) : null,
          isArticle ? h("span", { class: "lbl", style: "color:var(--gilt)", text: "מאמר לדיון" }) : null,
          flavorsOf(t).map(function (k) { return h("span", { class: "chip flavor-chip", text: FLAVORS[k] }); }),
          t.faces && !isArticle ? h("span", { class: "chip flavor-chip", text: "שבעים פנים" }) : null,
          TEIKU && t.teiku ? h("span", { class: "teiku-chip", text: "תיקו" }) : null,
          h("span", { class: "th-sub" }, isArticle ? null : h("span", { text: "נפתח בידי " + user(t.author).name }),
            h("time", { text: hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(t.ts), title: fullWhen(t.ts) }),
            h("span", { text: (function (n) { return n === 0 ? "עוד אין תגובות" : n === 1 ? "תגובה אחת" : n + " תגובות"; })(posts.filter(function (p) { return !p.deleted && !p.pending; }).length - (isArticle ? 0 : 1)) })),
          h("span", { class: "spacer" }),
          // light and airy (Moshe): following, saving and search stay in view, "סימון כלא נקרא" as a small envelope;
          // the rest wait in "אפשרויות" under ⋯, deleting last and in calm red
          followBtn(t), saveBtn(t, null),
          h("button", { class: "act", type: "button", title: "חיפוש בכל ההודעות של השרשור", onclick: function () { ui.tsOpen = ui.tsOpen === t.id ? null : t.id; ui.tsQ = ""; renderMain(); } }, icon("search"), "חיפוש בשרשור"),
          unreadBtn(s, t, true),
          threadMore(s, t, canPin)),
        threadSearch(s, t),
        FEATURES.tags ? tagEditor(t, mineT || isAdmin()) : null,
        t.tagSuggest && isAdmin() ? h("p", { class: "legend", text: "הצעת נציג ה-AI לתגיות, ממתינה לאישורך בניהול תוכן: " + t.tagSuggest.tags.join(", ") }) : null),
      lead ? h("article", { class: "article" + (lead.mood ? " mood-on" : "") + (isNew(lead, key, seen) ? " unread" : "") + (chiddushSeal(lead) ? " ch-seal" : ""), id: "post-" + lead.id, "data-post": lead.id },
        h("div", { class: "byline" }, h("button", { class: "av-btn", type: "button", onclick: function () { openProfile(lead.author); } }, avatar(lead.author)),
          h("div", null, nameBtn(lead.author), h("div", { class: "where", text: (user(lead.author).title || "") + " · " + hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(lead.ts)
            + (READ_TIME && isArticle && myPref("readTime") ? " · " + readTime(lead.text) : "") })), chiddushSeal(lead) ? sealTag(lead) : null, moodMark(lead)),
        t.abstract ? h("p", { class: "abstract", text: t.abstract }) : null,
        contentEl(s, t, lead),
        moodFoot(t, lead),
        heartEl(t, lead),
        lead.author === AI ? aiNote() : null,
        actions(s, t, lead), marginEl(t, lead)) : null,
      lead ? ornRule("art-end") : null,   // the article ends as in a sefer, and the discussion begins
      lead ? h("h3", { class: "disc-head", text: "הדיון במאמר · " + posts.length + " תגובות" }) : null,
      facesOn ? null : h("div", { class: "thread-bar" },
        h("div", { class: "seg", role: "group", "aria-label": "אופן התצוגה" },
          [["tree", "עץ הדיון"], ["flow", "קריאה רציפה"]].map(function (x) {
            // the member's choice is kept with their settings (Moshe 12.11.2026), and every discussion opens the way they last read
            return h("button", { type: "button", "aria-pressed": ui.threadMode === x[0] ? "true" : "false", title: x[0] === "flow" ? "כל ההודעות לפי סדר הכתיבה" : "כל תגובה מתחת להודעה שהיא עונה לה",
              onclick: function () { ui.threadMode = x[0]; if (state.me) { prefsOf(state.me).threadMode = x[0]; save(); } renderMain(); } }, x[1]);
          })),
        newOnes.length ? h("button", { class: "new-chip", type: "button", style: "border:none;padding:3px 10px;font-size:.8rem", onclick: function () { flash(newOnes[0].id); } },
          newOnes.length + " הודעות חדשות · מעבר לראשונה") : null),
      threadNav(t),
      facesOn ? facesEl(s, t, posts, byId, seen) : h("div", { class: "posts" }, list),
      teikuEl(s, t),
      relatedEl(s, t),
      composer(s, t)
    );
  }

