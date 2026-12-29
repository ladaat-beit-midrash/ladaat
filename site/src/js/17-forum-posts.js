  // any member can tag a thread from the fixed list; the author and the admin can also remove tags.
  // the tag's options open on hover (or keyboard focus), with no arrow to click
  // a tag added to someone else's discussion is a proposal (update-123, Moshe 15.11.2026): its author or the committee approves it, and with
  // no answer in two days it is approved by itself. The proposals of a discussion are read once per visit (tag_proposals_for)
  var tagProps = {}, tagPropsAsked = {};
  function loadTagProps(t) {
    if (!LIVE || tagPropsAsked[t.id]) return;
    tagPropsAsked[t.id] = true;
    window.LADAAT_DB.client.rpc("tag_proposals_for", { thread: t.id }).then(function (r) {
      if (r.error) return;
      var rows = r.data || [];
      if (!rows.length) return;
      tagProps[t.id] = rows;
      renderMain();
    });
  }
  function tagEditor(t, canRemove) {
    var open = ui.tagAdd === t.id;
    loadTagProps(t);
    var props = tagProps[t.id] || [];
    var pendingTags = props.map(function (p) { return p.tag; });
    var free = shownTags().filter(function (c) { return (t.tags || []).indexOf(c) === -1 && pendingTags.indexOf(c) === -1 && (isAdmin() || !(state.tagMarried || {})[c]); });   // married: only when opened (update-59.sql)
    function addTag(v) {
      t.tags = t.tags || [];
      if (LIVE && t.author !== state.me && !isAdmin()) {
        window.LADAAT_DB.client.rpc("tag_propose", { thread: t.id, tag: v }).then(function (r) {
          if (r.error) { toast("לא הצלחתי לשלוח את ההצעה. נסה שוב."); return; }
          ui.tagAdd = null;
          tagProps[t.id] = tagProps[t.id] || [];
          tagProps[t.id].push({ tag: v, mine: true });
          renderMain();
          toast("ההצעה נשלחה לכותב הדיון. אם לא יענה תוך יומיים, התגית תתווסף מעצמה.");
        });
        return;
      }
      if (state.categories.indexOf(v) !== -1 && t.tags.indexOf(v) === -1) t.tags.push(v);
      ui.tagAdd = null; save(); render(); toast("התגית נוספה");
    }
    var propEls = props.map(function (p) {
      if (p.can_decide) {
        return h("span", { class: "tag-prop" }, "＋ " + p.tag, h("small", { text: " · הציע " + first(p.by_member) }),
          h("button", { class: "act", type: "button", onclick: function () {
            window.LADAAT_DB.client.rpc("tag_decide", { proposal: p.id, ok: true }).then(function (r) {
              if (r.error) { toast("לא הצלחתי לאשר. נסה שוב."); return; }
              tagProps[t.id] = (tagProps[t.id] || []).filter(function (x) { return x.id !== p.id; });
              // the page may have been drawn again meanwhile: the discussion as it is now, not the one this bar was drawn from
              var tt = thread(t.id) || t; tt.tags = tt.tags || []; if (tt.tags.indexOf(p.tag) === -1) tt.tags.push(p.tag);
              renderMain(); toast("התגית נוספה");
            });
          } }, "אישור"),
          h("button", { class: "act", type: "button", onclick: function () {
            window.LADAAT_DB.client.rpc("tag_decide", { proposal: p.id, ok: false }).then(function (r) {
              if (r.error) { toast("לא הצלחתי לדחות. נסה שוב."); return; }
              tagProps[t.id] = (tagProps[t.id] || []).filter(function (x) { return x.id !== p.id; });
              renderMain(); toast("ההצעה נדחתה");
            });
          } }, "לא"));
      }
      if (p.mine) {
        return h("span", { class: "tag-prop mine", title: "ממתין לאישור כותב הדיון" }, p.tag + " · ממתין לאישור");
      }
      return null;
    });
    return h("div", { class: "tagbar" },
      (t.tags || []).map(function (g) {
        // removing a tag is tucked inside its hover menu, so a stray click never deletes it
        return h("span", { class: "tag-wrap" + (canRemove ? " has-menu" : "") },
          h("button", { class: "tag-btn", type: "button", onclick: function () { openTopic(g); } }, g),
          canRemove ? h("span", { class: "tag-menu", role: "menu" },
            h("button", { type: "button", role: "menuitem", onclick: function () { openTopic(g); } }, "מעבר לנושא"),
            h("button", { type: "button", role: "menuitem", class: "danger", onclick: function () {
              t.tags = t.tags.filter(function (x) { return x !== g; }); save(); render(); toast("התגית הוסרה");
            } }, "הסרת התגית")) : null);
      }),
      propEls,
      open ? [free.length ? free.map(function (c) { return h("button", { class: "tag-btn tag-pick", type: "button", onclick: function () { addTag(c); } }, "＋ " + c); })
                          : h("span", { class: "legend", text: "כל התגיות כבר מסומנות." }),
              h("button", { class: "act", type: "button", onclick: function () { ui.tagAdd = null; renderMain(); } }, "ביטול")]
           : free.length ? h("button", { class: "tag-btn add-tag", type: "button", onclick: function () { ui.tagAdd = t.id; renderMain(); } }, "＋ תגית") : null);
  }

  // a like on a quote (Moshe 24.11.2026, from Yossi: option 2, "זה"): a plain like, counted for the writer of the quoted words. It is the 👍 on the
  // quoted message itself (toggleReact: the same rule, the same notice, the same count in the rankings), so nothing new is kept. Only on a real
  // quote whose message is still here, and not on one's own words or the AI helper's
  function quoteLike(id) {
    var p = postNow({ id: id });
    if (!p || !p.text || p.deleted || p.pending || p.author === state.me || p.author === AI) return null;
    var cnt = h("span", { class: "ql-n" });
    var b = h("button", { class: "q-like", type: "button", "data-ql": p.id, title: "לייק לציטוט: נספר כלייק להודעה של " + user(p.author).name,
      onclick: function (e) { e.stopPropagation(); toggleReact(p, "👍"); p = postNow(p); paint(); },
      onkeydown: function (e) { e.stopPropagation(); } }, icon("like"), cnt);
    function paint() {
      var who = ((p.reactions || {})["👍"] || []), on = who.indexOf(state.me) !== -1;
      cnt.textContent = who.length ? String(who.length) : ""; b.classList.toggle("on", on); b.classList.toggle("has", !!who.length);
      b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-label", (on ? "ביטול הלייק לציטוט" : "לייק לציטוט") + (who.length ? ", " + who.length + " לייקים" : ""));
    }
    b.__paint = function () { p = postNow(p); paint(); };   // another member's like on the same words (patchMarks)
    paint(); return b;
  }
  // a whole message quoted keeps its marks, so its links stay links (יוסי 30.11.2026); snippet() kept only the bare words. A long one is cut
  // at 300 letters, never inside a link, a spoiler or a bold mark
  function quoteRaw(t) {
    t = String(t || "").replace(/\s+/g, " ").trim();
    if (t.length <= 320) return t;
    var c = t.slice(0, 300), lb = c.lastIndexOf("[");
    if (lb !== -1 && !/^\[[^\]]*\]\([^)\s]*\)/.test(c.slice(lb))) c = c.slice(0, lb);
    ["||", "**", "__"].forEach(function (mk) { if (c.split(mk).length % 2 === 0) c = c.slice(0, c.lastIndexOf(mk)); });
    return c.replace(/\s+\S*$/, "") + "…";
  }
  function quoteBlock(q, jumpId, label) {
    var more = Array.isArray(q.more) ? q.more.slice(0, 6).filter(function (x) { return x && typeof x.text === "string"; }) : [];
    var one = function (x, jump) {
      var attrs = { class: "q" + (jump ? " jump" : "") };
      if (jump) { attrs.tabindex = "0"; attrs.role = "button"; attrs.title = "מעבר להודעה המקורית";
        // a link inside the quote opens itself, not the jump to the message
        attrs.onclick = function (e) { if (e.target.closest && e.target.closest("a, button")) return; flash(jump); };
        attrs.onkeydown = function (e) { if (e.key === "Enter" && !(e.target.closest && e.target.closest("a, button"))) flash(jump); }; }
      // the quoted words keep their links (יוסי 30.11.2026: "לאיפה נעלמו הקישורים"): plain() made a link its bare words. Only the line marks
      // (heading, quote, bullet) go; the rest is drawn as in the message itself (inlineInto, 28-editor: text nodes only, links only http/https)
      var said = h("span", { class: "q-text" });
      inlineInto(said, String(x.text || "").replace(/^[ \t]*#{1,6}[ \t]+/gm, "").replace(/^[ \t]*>[ \t]?/gm, "").replace(/^[ \t]*[•-][ \t]+/gm, ""), 0);
      return h("blockquote", attrs, h("b", { text: (label || "") + user(x.author).name + " " + quoteSaid(x) }), "\"", said, "\"", jump && !label ? quoteLike(jump) : null);
    };
    if (!more.length) return one(q, jumpId);
    return h("div", { class: "qs" }, one(q, jumpId), more.map(function (x) { return one(x, null); }));
  }

  function postEl(s, t, p, byId, opt) {
    var target = p.replyTo && byId[p.replyTo];
    var unread = isNew(p, keyOf(s, t), opt.seen);
    var quote = p.quote ? quoteBlock(p.quote, target ? target.id : null, "")
      : opt.mode === "flow" && target ? quoteBlock({ author: target.author, text: snippet(target.text, 160) }, target.id, "בתגובה ל") : null;
    var seal = chiddushSeal(p);
    return h("article", { class: "post " + (target ? "reply" : "root") + (unread ? " unread" : "") + (p.author === AI ? " ai" : "") + (p.pending ? " pending" : "") + (seal ? " ch-seal" : "") + (p.mood && !p.deleted ? " mood-on" : "") + freshPost(p.id, p.ts), "data-post": p.id, id: "post-" + p.id },
      ui.resumeAt === p.id ? resumeLine() : null,   // "כאן עצרת": a thin gold line across the head of the message (06-side, resumeMark)
      h("button", { class: "av-btn", type: "button", "aria-label": "הפרופיל של " + user(p.author).name, onclick: function () { openProfile(p.author); } }, avatar(p.author)),
      h("div", { class: "b" },
        h("div", { class: "meta" },
          seal ? sealTag(p) : null,
          nameBtn(p.author),
          target && (opt.flat || opt.mode === "tree") ? h("button", { class: "re", type: "button", onclick: function () { flash(target.id); } }, "בתגובה ל" + first(target.author)) : null,
          h("time", { text: ago(p.ts), title: fullWhen(p.ts), datetime: new Date(p.ts).toISOString() }),
          // ״ציטוט נבחר״ (33-guard.js): a tiny ❦ beside the time, nothing more
          quoteMark(p),
          sendMark(p),
          moodMark(p),
          // no "חדש" label: the message is already marked as unread (the simplification scan, 12.11.2026)
          isAdmin() && p.reports && p.reports.length ? h("span", { class: "report-flag", text: "דווח · " + p.reports.length }) : null
        ),
        // ״בלי לציין את שמי״ (משה, 16.12.2026): ASKED_HIDDEN_LINE = "member" shows ״לבקשת חבר״, "none" shows no line at all. The id stays in
        // the page only for the asker himself (update-274: for everyone else asked_by is empty), for the checks of own AI messages, and is never drawn
        p.askedHidden ? (ASKED_HIDDEN_LINE === "none" ? null : h("div", { class: "asked-by", text: "לבקשת חבר" })) :
        p.askedBy ? h("div", { class: "asked-by" }, "לבקשת ", nameBtn(p.askedBy), p.request ? h("span", { text: ": ״" + snippet(p.request, 160) + "״" }) : null) : null,
        quote,
        !target && p.quote ? branchBack(p.quote) : null,
        contentEl(s, t, p),
        writtenLine(p),
        moodFoot(t, p),
        heartEl(t, p),
        p.author === AI ? aiNote() : null,
        sigLine(p.author),
        actions(s, t, p),
        t && opt.mode !== "tree" ? repliesFold(t, p) : null
      ),
      t ? marginEl(t, p) : null
    );
  }

  // under a message, a quiet line "3 תגובות" that opens its direct replies (by replyTo) in place, and closes them again
  function repliesFold(t, p) {
    var kids = t.posts.filter(function (q) { return q.replyTo === p.id && !q.deleted; });
    if (!kids.length) return null;
    ui.repOpen = ui.repOpen || {};
    var wrap = h("div", { class: "rep-fold" });
    function paint() {
      var open = !!ui.repOpen[p.id];
      wrap.replaceChildren(
        h("button", { class: "act rep-toggle", type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { ui.repOpen[p.id] = !open; paint(); } },
          (open ? "▾ " : "▸ ") + (kids.length === 1 ? "תגובה אחת" : kids.length + " תגובות")),
        open ? h("ul", { class: "feed rep-list" }, kids.map(function (q) {
          return h("li", null, h("button", { class: "feed-row", type: "button", onclick: function () { flash(q.id); } }, avatar(q.author),
            h("span", { class: "t" }, h("span", { class: "row", style: "gap:6px" }, h("b", { text: user(q.author).name }), h("span", { class: "where", text: ago(q.ts) })), bodyEl(snippet(q.text, 240)))));
        })) : "");
    }
    paint();
    return wrap;
  }

  // a thin navigator for long threads (20 messages or more): "הודעה 37 מתוך 120", with jumps to the start and the end
  function threadNav(t) {
    var list = t.posts.filter(function (p) { return !p.deleted && !p.pending; }).sort(function (a, b) { return a.ts - b.ts; });
    if (list.length < 20) return null;
    var lab = h("span", { class: "tn-lab", "aria-live": "off", title: "הודעה 1 מתוך " + list.length, text: "1 / " + list.length });
    function jump(p) { var el = document.getElementById("post-" + p.id); if (!el) { ui.collapsed = {}; renderMain(); setTimeout(function () { flash(p.id); }, 60); } else flash(p.id); }
    var bar = h("div", { class: "thread-nav", role: "navigation", "aria-label": "ניווט בשרשור" },
      // Moshe 12.11.2026: a small capsule in the middle, two quiet arrows (their words in the tooltip) and "1 / 27" between them
      h("button", { class: "tn-btn", type: "button", title: "לתחילת הדיון", "aria-label": "לתחילת הדיון", onclick: function () { jump(list[0]); } }, icon("totop")), lab,
      h("button", { class: "tn-btn", type: "button", title: "לסוף הדיון", "aria-label": "לסוף הדיון", onclick: function () { jump(list[list.length - 1]); } }, icon("tobottom")));
    // the number follows the message at the top of the screen
    var sc = document.getElementById("scroller");
    if (sc) {
      if (threadNav.off) threadNav.off();
      var tick = false, upd = function () {
        if (tick) return; tick = true;
        setTimeout(function () {
          tick = false;
          var lab = document.querySelector(".thread-nav .tn-lab");
          if (!lab) return;
          var top = sc.getBoundingClientRect().top + 90, at = 0;
          for (var i = 0; i < list.length; i++) { var el = document.getElementById("post-" + list[i].id); if (el && el.getBoundingClientRect().top <= top) at = i; }
          lab.textContent = (at + 1) + " / " + list.length; lab.title = "הודעה " + (at + 1) + " מתוך " + list.length;
        }, 80);
      };
      sc.addEventListener("scroll", upd, { passive: true });
      threadNav.off = function () { sc.removeEventListener("scroll", upd); threadNav.off = null; };
    }
    return bar;
  }

  // ---------- a long discussion is drawn in windows (Moshe 15.11.2026, from the AI team scan) ----------
  // Measured on staging: a discussion of 400 messages took 0.7 s to draw, with ~13,700 elements, and every scroll and key was slow.
  // Now only its newest messages are drawn (THREAD_WIN); above them one quiet line opens the earlier ones, by itself when it comes into
  // view, keeping the place on the screen. The window always reaches down to what must be seen: the first message the member has not
  // read (when not too far back) and a message a link or a search leads to (threadReveal, from flash). Printing opens it all first.
  // items: the discussion's top-level pieces in their order (messages in continuous reading, roots in the tree); size(i): how many
  // messages piece i draws; must: the index of the piece with the first unread message, or -1; holds(item, pid): does the piece hold that message
  var THREAD_WIN = 80, THREAD_STEP = 120, THREAD_UNREAD_REACH = 250;
  function threadWindow(t, items, size, must, holds) {
    ui.thWin = ui.thWin || {};
    var want = ui.thWin[t.id] || THREAD_WIN, n = items.length, start = n, drawn = 0;
    while (start > 0 && drawn < want) { start--; drawn += size(start); }
    var pid = ui.thShow && ui.thShow[t.id], reveal = pid ? threadIndexOf(items, holds, pid) : -1;
    if (reveal >= 0 && reveal < start) start = reveal;
    else if (must >= 0 && must < start) {
      var far = 0; for (var i = must; i < start; i++) far += size(i);
      if (far + drawn <= THREAD_UNREAD_REACH) start = must;
    }
    if (start > 0 && (start === reveal || start === must)) start--;   // one piece of context above it
    // the window never loses its top while the discussion is open: counted from the end, every reply that arrived took one message off
    // its top, and a member reading the earlier messages saw them taken from above (the place held, the screen landed on the window's
    // first line; Moshe 22.11.2026: jumps while scrolling). It is kept from the message it began with; a new opening starts it again (05)
    var fromId = ui.thWin["from:" + t.id], fi = fromId ? threadIndexOf(items, holds, fromId) : -1;
    if (fi >= 0 && fi < start) start = fi;
    if (start < n && items[start] && items[start].id) ui.thWin["from:" + t.id] = items[start].id;
    var earlier = 0; for (var j = 0; j < start; j++) earlier += size(j);
    return { start: start, earlier: earlier };
  }
  // the line above the window: "הודעות קודמות", opening THREAD_STEP more, by a click or by itself as it comes into view
  function threadEarlier(t, w) {
    if (!w.start) return null;
    var btn = h("button", { class: "btn quiet thread-earlier", type: "button", title: "להציג את ההודעות שלפני אלה", style: "display:block;margin:4px auto 16px",
      onclick: function () { open(); } }, "הודעות קודמות (" + w.earlier + ")");
    var done = false;
    function open() {
      if (done) return; done = true;
      // the first message under the line stays where it is on the screen
      var anchor = null;
      for (var n = btn.nextElementSibling; n && !anchor; n = n.nextElementSibling) anchor = n.matches && n.matches("[data-post]") ? n : n.querySelector && n.querySelector("[data-post]");
      var aid = anchor && anchor.id, top0 = anchor ? anchor.getBoundingClientRect().top : 0;
      ui.thWin = ui.thWin || {}; ui.thWin[t.id] = (ui.thWin[t.id] || THREAD_WIN) + THREAD_STEP;
      renderMain();
      if (!aid) return;
      // held there while the new messages settle above it, for two seconds, and never against the member's own scrolling: it went on
      // with the wheel, and the hold let go at the first notch, so a shift that came a moment later was left (keepAnchor, 08)
      keepAnchor({ id: aid, top: top0 }, 2000);
    }
    // by itself only when the member scrolls up towards it (a wheel up, ↑, PageUp, Home): never just because the discussion landed by it
    function up(e) {
      if (!btn.isConnected || done) { window.removeEventListener("wheel", up, true); window.removeEventListener("keydown", up, true); return; }
      if (e.type === "wheel" ? e.deltaY >= 0 : !/^(ArrowUp|PageUp|Home)$/.test(e.key)) return;
      // looked at once the scroll itself has happened (Home jumps all the way up in one key)
      clearTimeout(up.t);
      up.t = setTimeout(function () {
        if (!btn.isConnected || done || btn.getBoundingClientRect().bottom <= -400) return;
        window.removeEventListener("wheel", up, true); window.removeEventListener("keydown", up, true); open();
      }, 250);
    }
    window.addEventListener("wheel", up, true); window.addEventListener("keydown", up, true);
    return btn;
  }
  // a message of the discussion on the screen that is outside its window: remembered, and the window reaches down to it on the next drawing
  function threadReveal(pid) {
    var t = ui.thread && thread(ui.thread);
    if (!t || !t.posts.some(function (p) { return p.id === pid; })) return false;
    ui.thShow = ui.thShow || {};
    if (ui.thShow[t.id] === pid) return false;
    ui.thShow[t.id] = pid;
    return true;
  }
  // the index, among items, of the piece that holds message pid (a message, or a root whose subtree has it)
  function threadIndexOf(items, holds, pid) { for (var i = 0; i < items.length; i++) if (holds(items[i], pid)) return i; return -1; }

  // A link to one message lands on it exactly (Moshe 12.11.2026): it waits for the message to be drawn (a discussion still being read, a page
  // change still running), puts its top just under the discussion's sticky bar, and keeps it there for a few seconds while pictures and
  // older messages above it load and push it down; a wheel, a key or a click of the member's own ends the holding at once.
  // instant: on arrival from another page (go); a jump inside the same page glides there first.
  // where a landed message stands: a chat bubble in the middle of its talk, a message just under the discussion's sticky bar
  function landOff(el, sc) {
    var sr = sc.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (el.classList.contains("bubble")) return er.top + er.height / 2 - (sr.top + sc.clientHeight / 2);
    var nav = sc.querySelector(".thread-nav"), top = sr.top + (nav && nav.offsetParent ? nav.offsetHeight : 0) + 12;
    // and the discussion's floating title (#lx-bar, 01-core-switches), so the message is not hidden under it (the site review 24.11.2026, item 3)
    // Counted when the discussion has its title (as #lx-bar turns "on"), not by "on" itself: the strip is turned on only after the page is
    // drawn, so the landing inside the animated page change (preLand) left it out and the hold then moved the message 41 px (jumps.js A)
    var ttl = sc.querySelector(".thread-title h2") && document.querySelector("#lx-bar .lx-ttl"); if (ttl) top += ttl.offsetHeight;
    // "המשך מאיפה שעצרת" (Moshe 15.12.2026): the message the discussion came back to stands as it stood when the member left, its line
    // that was at the reading line (a third of the way down, stopSave in 06-side) at that line again; never deeper than its own end
    var ro = ui.resumeOff;
    if (ro && ro.p === el.getAttribute("data-post")) return er.top - (sr.top + sc.clientHeight * .3 - Math.min(ro.o, Math.max(0, er.height - 40)));
    return er.top - top;
  }
  function flash(id, instant, tries) {
    var el = document.getElementById("post-" + id);
    if (!el) {
      tries = tries || 0;
      // a message of this discussion outside the window drawn now: the window opens down to it (threadWindow)
      if (tries === 1 && threadReveal(id)) renderMain();
      if (tries === 1 && ui.collapsed && Object.keys(ui.collapsed).length) { ui.collapsed = {}; renderMain(); }
      if (tries < 80) setTimeout(function () { flash(id, instant, tries + 1); }, 75);
      return;
    }
    var fold = el.querySelector(".body.folded");
    if (fold) { (ui.unfold = ui.unfold || {})[id] = true; fold.classList.remove("folded"); var fm = el.querySelector(".fold-more"); if (fm) fm.remove(); }
    el.classList.add("flash"); setTimeout(function () { el.classList.remove("flash"); }, 1400);
    var sc = scrollerOf(el);
    if (!sc || sc === document.scrollingElement) { el.scrollIntoView({ block: "center", behavior: instant ? "instant" : "smooth" }); return; }
    if (flash.stop) flash.stop();   // one hold at a time: a newer jump replaces an older one
    var bubble = el.classList.contains("bubble");
    function off() {
      var cur = document.getElementById("post-" + id); if (cur && cur !== el) el = cur;
      // a chat bubble lands in the middle of its talk, and once the landing has settled it stays where it is on the screen: the list's own
      // height may change under it (the writing bar, the "כותב…" line), and holding it at the middle moved it by that much (measured: 168 px)
      if (lockTop != null && el.classList.contains("bubble")) return el.getBoundingClientRect().top - sc.getBoundingClientRect().top - lockTop;
      return landOff(el, sc);
    }
    // still arriving above the message: older messages of the discussion, or pictures not loaded yet
    function settling() {
      var t = space(ui.space) && ui.thread ? thread(ui.thread) : null;
      if (t && t.older && LIVE) return true;
      var top = el.getBoundingClientRect().top;
      return [].some.call(sc.querySelectorAll("img"), function (im) { return !im.complete && im.getBoundingClientRect().top < top; });
    }
    var stop = false, start = Date.now(), quiet = Date.now(), EVS = ["wheel", "keydown", "mousedown", "touchstart"];
    function quit() { stop = true; }
    var watch = [], glideTill = 0;
    // the move that keeps the message in place, within what the scroller can do: a message near the end of a talk cannot come to its middle,
    // and is then simply left where it is (not asked to move again and again)
    var lockTop = null;
    function keep(min) { var d = off(), to = Math.max(0, Math.min(sc.scrollHeight - sc.clientHeight, sc.scrollTop + d)); if (Math.abs(to - sc.scrollTop) > min) { sc.scrollTo({ top: to, behavior: "instant" }); quiet = Date.now(); } }
    function fix() { if (stop || Date.now() < glideTill || (!el.isConnected && !document.getElementById("post-" + id))) return; keep(1); }
    function done() { if (ui.resumeOff && ui.resumeOff.p === id) ui.resumeOff = null;   // the place left behind is used once, for this landing
      watch.forEach(function (w) { try { w.disconnect(); } catch (e) {} }); watch = []; EVS.forEach(function (ev) { window.removeEventListener(ev, quit, true); }); if (flash.stop === quit) flash.stop = null; }
    flash.stop = quit;
    EVS.forEach(function (ev) { window.addEventListener(ev, quit, { passive: true, capture: true }); });
    var glide = !instant && !STILL;
    glideTill = glide ? Date.now() + 650 : 0;
    // every child of the scroller is watched for its size, also one drawn again later (a bubble merged in anew: its picture loads after)
    var ro = window.ResizeObserver ? new ResizeObserver(fix) : null, seeAll = function () { if (ro) [].forEach.call(sc.children, function (c) { ro.observe(c); }); };
    if (ro) { seeAll(); watch.push(ro); }
    if (window.MutationObserver) { var mo = new MutationObserver(function () { seeAll(); fix(); }); mo.observe(sc, { childList: true, subtree: true }); watch.push(mo); }
    // the scroller glides by its own CSS (scroll-behavior: smooth), so the holding moves are said to be instant
    sc.scrollTo({ top: sc.scrollTop + off(), behavior: glide ? "smooth" : "instant" });
    // the place a bubble is held at: taken when the landing (and the panel's own opening) is over, after one last move to the middle
    if (el.classList.contains("bubble")) setTimeout(function () { if (stop) return; keep(1); lockTop = el.getBoundingClientRect().top - sc.getBoundingClientRect().top; }, glide ? 1300 : 700);
    // after the glide (if any), the place is held for at least 3 seconds, and on while anything above it still loads (12 at most):
    // whatever grows above the message, it stays where it landed
    setTimeout(function hold() {
      if (stop || (!el.isConnected && !document.getElementById("post-" + id))) { done(); return; }
      keep(2);
      var now = Date.now();
      if (now - start < 12000 && (now - start < 3000 || settling() || now - quiet < 1500)) setTimeout(hold, 50); else done();
    }, glide ? 650 : 50);
  }

  // audit 10.11.2026: a mark someone else just added (it came live) ticks once on its count; one's own marks have their own motion
  var RX_SEEN = {};
  function rxTick(p, e, n, mine) {
    var k = p.id + "|" + e, was = RX_SEEN[k], known = RX_SEEN[p.id];
    RX_SEEN[k] = n + "|" + mine;
    if (STILL || !known) return "";
    var w = was ? was.split("|") : ["0", String(mine)];
    return n > +w[0] && w[1] === String(mine) ? " rx-tick" : "";
  }
  function actions(s, t, p) {
    if (p.deleted) return null;
    var r = p.reactions || {};
    var chips = EMOJI.filter(function (e) { return r[e] && r[e].length; }).map(function (e) {
      var mine = r[e].indexOf(state.me) !== -1;
      return h("button", { class: "react" + rxTick(p, e, r[e].length, mine), type: "button", "aria-pressed": mine ? "true" : "false", "data-rx": e,
        title: REACT[e].label + ": " + r[e].map(function (id) { return user(id).name; }).join(", "),
        onclick: function () { toggleReact(p, e); } }, icon(REACT[e].icon), h("span", { class: "rx-n", text: String(r[e].length) }));
    });
    RX_SEEN[p.id] = 1;
    var key = t ? t.id : s.id;
    var likedMe = (r["👍"] || []).indexOf(state.me) !== -1;
    // Moshe 12.11.2026: "השב" and the like stand at rest; quoting and keeping (.sec) come up with the message under the pointer or in focus
    var ro = isReadOnly();   // "צפייה בלבד" (update-275): no like, reply, quote, edit or saving; the copying and the unread mark stay
    return h("div", { class: "acts" },
      chips,
      // the like first, at the right, and "השב" after it (Moshe 22.11.2026)
      p.author === state.me || ro ? null : likeButton(p, likedMe),
      ro ? null : h("button", { class: "act act-reply", type: "button", onclick: function () { startReply(key, p, false); } }, icon("reply"), "השב"),
      h("span", { class: "sec" },
      ro ? null : h("button", { class: "act", type: "button",
        onmousedown: function () { captureSel(p.id); },
        onclick: function () { startReply(key, p, true); } }, icon("quote"), "ציטוט"),
      // one's own message: "עריכה" in the row itself, beside "השב" and "ציטוט" (Israel 1.12.2026; Moshe approved, 6.12): there is no like
      // on one's own message, so the row is no longer. Editing another's message (the management) stays in ⋯
      p.author === state.me && !p.pending && !ro ? h("button", { class: "act", type: "button", onclick: function () { ui.editing = p.id; ui.more = null; renderMain(); } }, icon("edit"), "עריכה") : null,
      // the simplification scan (12.11.2026): on hover only "השב", the like and the quote; link, saving, unread and editing wait in ⋯
      moreMenu(p, [
      h("button", { class: "act", type: "button", title: "העתקת קישור ישיר להודעה", onclick: function () { copyLink(p); renderMain(); } }, icon("link"), "קישור"),
      p.pending ? null : h("button", { class: "act", type: "button", title: "העתקת ההודעה כטקסט נקי, עם שם הכותב והקישור אליה", onclick: function () { copyMessage(p); renderMain(); } }, icon("copy"), "העתקת הודעה"),
      t && !p.pending && p.author !== AI && !ro ? saveBtn(t, p) : null,
      t && !p.pending && p.author !== AI && !ro ? laterBtn(t, p) : null,
      // "סימון כלא נקרא" on a message: it and what comes after it are unread again, and the discussion waits in "לא נקראו"
      t && !p.pending && p.author !== state.me ? h("button", { class: "act", type: "button", title: "ההודעה, וכל מה שאחריה, יחזרו ל״לא נקראו״ שבסרגל הצד", onclick: function () {
        markUnread("t:" + t.id, p.ts - 1);
        go(s.id); toast("ההודעה סומנה כלא נקראה. היא מחכה לך ב״לא נקראו״ שבסרגל הצד");
      } }, icon("unread"), "סימון כלא נקרא") : null,
      // one's own message, or any message for the management: editing leaves a quiet "נערך" mark
      isAdmin() && p.author !== state.me && !p.pending && p.author !== AI ? h("button", { class: "act", type: "button", onclick: function () { ui.editing = p.id; ui.more = null; renderMain(); } }, icon("edit"), "עריכה") : null]))
    );
  }

  // "העתקת הודעה" (a member's request, 18.11.2026): the words as clean text, without the writing marks (plain), the Name as the site shows it,
  // and under them a line with the writer's name and the link to the message (as copyLink builds it)
  function copyMessage(p) {
    var text = godName(plain(p.text)).replace(/\n{3,}/g, "\n\n").trim();
    var all = (text ? text + "\n\n" : "") + user(p.author).name + " · " + PAGE_URL + "#m-" + p.id;
    var fail = function () { toast("לא הצלחתי להעתיק"); };
    try { navigator.clipboard.writeText(all).then(function () { toast("ההודעה הועתקה"); }, fail); } catch (e) { fail(); }
  }

  // a click likes; resting on the button (or a long press) opens the other reactions.
  // Moshe 22.11.2026: a member may give several different marks to one message, as in the margin notes; each mark is given or taken back
  // by itself (a click on a mark already given takes back only that one). The like is no longer swapped for a mark picked right after it
  function likeButton(p, likedMe) {
    var pop = h("span", { class: "react-pop", role: "menu", hidden: true }, EMOJI.map(function (e) {
      var on = ((p.reactions || {})[e] || []).indexOf(state.me) !== -1;
      return h("button", { type: "button", role: "menuitem", class: on ? "on" : null, title: REACT[e].label, "data-rx": e,
        onclick: function (ev) {
          ev.stopPropagation();
          toggleReact(p, e);   // the mark as it is now (postNow inside): given if not, taken back if it is, the others untouched
        } }, icon(REACT[e].icon), h("span", { text: REACT[e].label }));
    }));
    var showT, hideT, pressT, longPressed = false;
    // the list shows the marks as they are now, each time it opens
    function show() { clearTimeout(hideT); var r = postNow(p).reactions || {}; pop.querySelectorAll("button[data-rx]").forEach(function (b) { b.classList.toggle("on", (r[b.getAttribute("data-rx")] || []).indexOf(state.me) !== -1); }); pop.hidden = false; }
    function hide() { clearTimeout(showT); hideT = setTimeout(function () { pop.hidden = true; }, 220); }
    var btn = h("button", { class: "act like-btn", type: "button", "aria-pressed": likedMe ? "true" : "false", "aria-haspopup": "menu", "data-rx": "👍",
      title: "לייק. השהה את העכבר לסימונים נוספים",
      onclick: function () {
        if (longPressed) { longPressed = false; return; }
        toggleReact(p, "👍");
      },
      onkeydown: function (e) { if (e.key === "ArrowUp") { e.preventDefault(); show(); var f = pop.querySelector("button"); if (f) f.focus(); } },
      onpointerdown: function (e) { if (e.pointerType === "touch") pressT = setTimeout(function () { longPressed = true; show(); }, 450); },
      onpointerup: function () { clearTimeout(pressT); } },
      icon("like"), "לייק");
    return h("span", { class: "like-wrap",
      onmouseenter: function () { clearTimeout(hideT); showT = setTimeout(show, 380); },
      onmouseleave: hide,
      onkeydown: function (e) { if (e.key === "Escape") { pop.hidden = true; btn.focus(); } } }, pop, btn);
  }

  function captureSel(pid) {
    lastSel = "";
    try {
      var sel = window.getSelection();
      var box = document.querySelector('[data-post="' + pid + '"] .body');
      if (sel && box && sel.rangeCount && box.contains(sel.anchorNode)) lastSel = sel.toString().trim();
    } catch (e) {}
  }

  function startReply(key, p, withQuote) {
    var text = withQuote ? (lastSel || quoteRaw(p.text)) : null;
    lastSel = "";
    var old = ui.reply[key], q = withQuote ? { author: p.author, text: text } : null;
    if (old && old.quote && q) {
      // a second quote joins the first in the same message (up to 6); the same passage twice is kept once
      var all = [old.quote].concat(old.more || []);
      if (!all.some(function (x) { return x.author === q.author && x.text === q.text; }) && all.length < 6) old.more = (old.more || []).concat([q]);
    } else ui.reply[key] = { to: p.id, author: p.author, quote: q, preview: snippet(p.text, 120) };
    // replying to a member tags them, with or without a quote (a member's report, 11.11.2026), unless it is a private talk between two (where they are the only other reader anyway)
    if (p.author !== state.me && p.author !== AI) {
      var at = findPost(p.id), sp = at && at.s;
      if (!(sp && sp.kind === "chat" && !sp.public && sp.members.length <= 2)) {
        var dk = "reply-" + key, nm = "@" + user(p.author).name, cur = ui.drafts[dk] || "";
        if (cur.indexOf(nm) === -1) ui.drafts[dk] = nm + " " + cur;
        if (replyDraftOf(thread(key) || { id: key })) draftRestored(dk);   // an older unsent draft in this box: the box says so before the new reply joins it
      }
    }
    renderMain();
    // the writing box comes to the reader softly: a gentle scroll to it, the cursor already inside, and the "replying to" strip settling in once
    var ta = document.getElementById("reply-" + key);
    if (ta) {
      ta.focus({ preventScroll: true }); ta.scrollIntoView({ block: "center", behavior: STILL ? "auto" : "smooth" });
      var box = ta.closest(".composer"), rp = box && box.querySelector(".replying");
      if (rp && !STILL) { rp.classList.remove("rp-in"); void rp.offsetWidth; rp.classList.add("rp-in"); }
    }
  }

  // the message as it is now, by its id: a live redraw may have replaced the state since the button was drawn, and a mark made on the old
  // copy was decided by the old marks and kept on a copy no one sees ("הלייק לא נכתב, ו׳מסכים׳ עולה ונעלם", a member's report, 18.11.2026)
  function postNow(p) { var c = p && findPost(p.id), q = c && c.list.find(function (x) { return x.id === p.id; }); return q || p; }
  function toggleReact(p, e) {
    p = postNow(p);
    p.reactions = p.reactions || {};
    var arr = p.reactions[e] = p.reactions[e] || [];
    var i = arr.indexOf(state.me);
    // no marking one's own message (the database holds the same rule, update-48.sql); taking back an old mark is still allowed
    if (i === -1 && p.author === state.me) { if (!arr.length) delete p.reactions[e]; toast("אי אפשר לסמן את ההודעה של עצמך."); return; }
    if (i === -1) arr.push(state.me); else arr.splice(i, 1);
    if (!arr.length) delete p.reactions[e];
    if (i === -1 && p.author !== state.me) {
      var x = allItems().find(function (y) { return y.p === p; });
      // where the message is, and a few of its words: in a chat there is no title, so without them the notice said nothing (a member, 15.11.2026)
      var where = !x ? "" : x.t ? " " + W("בדיון", "בחידוש") + " \"" + plain(x.t.title) + "\"" : x.s.name ? " בקבוצה \"" + x.s.name + "\"" : " בצ'אט", few = snippet(p.text, 40);
      if (x) notify(state, p.author, "like", me().name + " סימן " + reactName(e) + " על ההודעה שלך" + where + (few ? ": «" + few + "»" : ""), { s: x.s.id, t: x.t ? x.t.id : null, p: p.id });
    }
    // a mark changes only that message's marks, wherever it is shown: nothing else is drawn again, so neither the talk nor the discussion
    // moves under the member's hand (Moshe 12.11.2026 for the chat, 29.12.2026 for all the rest)
    saveDirect(function () { return [window.LADAAT_DB.rows.reaction(p.id, e, i === -1)]; });
    if (!patchMarks(p.id)) keepReading(document.getElementById("scroller"), renderMain);
    // a mark just added comes alive (LX_REACT); one taken back settles back
    popMark(p.id, e, i === -1);
  }
  // The motion of a mark is remembered for a moment, so it survives the redraws that follow a click on the real site: the write goes out
  // and the live channel echoes it back, which rebuilds the page and replaces the button a few hundred milliseconds into its motion.
  // After every redraw, applyPops finds the new button and carries the motion on from the point it had reached (a negative delay),
  // so it plays once, whole, and never restarts.
  var POPS = {};
  // the marks of one message put anew where it is shown (a post, an article, a bubble, a like on its quoted words), the message being
  // read staying where it is. false: it is shown in a way that has to be drawn whole (the faces view)
  function patchMarks(id) {
    var x = allItems().find(function (y) { return y.p.id === id; }), whole = false;
    if (!x) return true;
    var p = x.p;
    document.querySelectorAll('[data-post="' + id + '"]').forEach(function (el) {
      if (el.classList.contains("face")) { whole = true; return; }
      var sc = el.parentElement;
      while (sc && !(/(auto|scroll)/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
      keepReading(sc, function () {
        if (el.classList.contains("bubble")) {
          patchChatPills(x.s, p, el);
          el.querySelectorAll(".hov-reacts button[data-rx]").forEach(function (b) {
            var on = ((p.reactions || {})[b.getAttribute("data-rx")] || []).indexOf(state.me) !== -1;
            b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
          });
          if (el.__sig != null) bubbleSig(el, el.__m, el.__s);
          return;
        }
        var old = el.querySelector(":scope > .acts, :scope > .b > .acts"), fresh = old && actions(x.s, x.t, p);
        if (!fresh) return;
        var at = document.activeElement, had = old.contains(at) && at.getAttribute("data-rx");
        old.replaceWith(fresh);
        if (had) { var f = fresh.querySelector('button.react[data-rx="' + had + '"], button.like-btn[data-rx="' + had + '"]'); if (f) f.focus({ preventScroll: true }); }
        // the ״חידוש״ seal comes and goes with its marks
        var seal = chiddushSeal(p), head = el.querySelector(":scope > .b > .meta, :scope > .byline"), tag = head && head.querySelector(".ch-tag");
        el.classList.toggle("ch-seal", !!seal);
        if (tag && !seal) tag.remove(); else if (tag && seal) tag.replaceWith(sealTag(p)); else if (seal && head) head.insertBefore(sealTag(p), head.classList.contains("meta") ? head.firstChild : null);
      });
    });
    document.querySelectorAll('[data-ql="' + id + '"]').forEach(function (b) { if (b.__paint) b.__paint(); });
    return !whole;
  }
  function popMark(pid, e, given) {
    if (!LX_REACT || STILL) return;
    POPS[pid + "|" + e] = { t: performance.now(), cls: given ? "lx-pop" : "lx-unpop" };
    applyPops();
  }
  // the bloom of a mark just given, centred on its icon: a fine ring that opens out and fades, and five tiny sparks, blue and gold,
  // that drift outward and vanish. Drawn on the button itself, so it follows the button through a redraw like the rest of the motion
  function burst(b, age) {
    var old = b.querySelector(".rx-burst"); if (old) old.remove();
    var ic = b.querySelector(".ic"); if (!ic) return;
    var br = b.getBoundingClientRect(), ir = ic.getBoundingClientRect();
    var bu = h("span", { class: "rx-burst", "aria-hidden": "true", style: "left:" + Math.round(ir.left - br.left + ir.width / 2 - b.clientLeft) + "px;top:" + Math.round(ir.top - br.top + ir.height / 2 - b.clientTop) + "px" },
      h("i", { class: "rx-ring" }));
    [0, 72, 144, 216, 288].forEach(function (a) { bu.appendChild(h("i", { class: "rx-spark", style: "--a:" + (a + 18) + "deg" })); });
    b.appendChild(bu);
    setTimeout(function () { bu.remove(); }, Math.max(0, 760 - (age || 0)));
  }
  function applyPops() {
    if (STILL) { POPS = {}; return; }
    var now = performance.now();
    Object.keys(POPS).forEach(function (k) {
      var pp = POPS[k], age = now - pp.t;
      if (age > 760) { delete POPS[k]; return; }
      var cut = k.lastIndexOf("|"), pid = k.slice(0, cut), e = k.slice(cut + 1);
      document.querySelectorAll('[id="post-' + pid + '"] [data-rx="' + e + '"]').forEach(function (b) {
        if (b._popT === pp.t) return;   // already moving
        b.classList.remove("lx-pop", "lx-unpop");
        b.style.setProperty("--pop-d", (-age / 1000).toFixed(3) + "s");
        void b.offsetWidth; b.classList.add(pp.cls); b._popT = pp.t;
        if (pp.cls === "lx-pop") burst(b, age);
        setTimeout(function () { b.classList.remove(pp.cls); b.style.removeProperty("--pop-d"); b._popT = null; }, Math.max(0, 760 - age));
      });
    });
  }

