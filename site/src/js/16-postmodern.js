  // ----- margin notes: a short word beside one sentence, like Rashi and Tosafot around the Gemara (Moshe 12.11.2026; update-98.sql) -----
  // An article, or a message of 500 letters or more: select a sentence, "הערה בשוליים", and a note of up to 280 letters stands beside it,
  // joined to the sentence by a hairline. Several voices on one page, none of them "winning".
  var MN_MIN = 2, MN_MAX = 280;   // a margin note on any message, a short reply too (Moshe 13.12.2026; was 120, and 500 before 13.11)
  function mnOk(t, p) {
    if (!t || !p || p.deleted || p.pending || p.author === AI || ui.editing === p.id) return false;
    // a "פן" in a "שבעים פנים" discussion is a narrow card beside the others, with no margin of its own (facesEl), so the offer would lead nowhere
    if (t.faces && t.kind !== "article" && t.kind !== "inspiration" && p !== t.posts[0] && (!p.replyTo || p.replyTo === t.posts[0].id)) return false;
    return (t.kind === "article" && t.posts[0] === p) || String(p.text || "").length >= MN_MIN;
  }
  // marks on a margin note, as in the chat (Moshe 20.11.2026, update-215; until then one like, Yossi 13.11.2026, update-117): the chat's
  // pills, one for each kind with how many chose it and every full name on the pointer, and on another's note the chat's small quick row
  // when the pointer is over it. A mark is decided and kept on the note as it is now (a live redraw may have replaced it), like toggleReact.
  function mnMarksOf(n) {
    var r = {};
    Object.keys(n.reactions || {}).forEach(function (e) { var ids = (n.reactions[e] || []).filter(function (id) { return id !== n.by; }); if (ids.length) r[e] = ids; });
    return r;
  }
  function mnToggleNote(n, e) {
    var cur = (state.margins || []).find(function (x) { return x.id === n.id; }) || n;
    if (cur.by === state.me) return;
    cur.reactions = cur.reactions || {};
    var arr = cur.reactions[e] = (cur.reactions[e] || []).slice(), i = arr.indexOf(state.me);
    if (i === -1) arr.push(state.me); else arr.splice(i, 1);
    if (!arr.length) delete cur.reactions[e];
    save(); mnSync();
  }
  // a mark on a reply (update-261, Yossi 10.12.2026: "אפשר ללייק רק לפוסט הראשון", "למה אי אפשר לעשות אימוג'י?"): the same as on a note
  function mnToggleR(n, rid, e) {
    var cur = mnNow(n), r = (cur.replies || []).find(function (x) { return x.id === rid; });
    if (!r || r.by === state.me) return;
    r.reactions = r.reactions || {};
    var arr = r.reactions[e] = (r.reactions[e] || []).slice(), i = arr.indexOf(state.me);
    if (i === -1) arr.push(state.me); else arr.splice(i, 1);
    if (!arr.length) delete r.reactions[e];
    save(); mnSync();
  }
  function mnReplyMarksOn() { return !LIVE || !!state.v261; }
  function mnMarks(n, toggle) {
    var mnToggle = toggle || mnToggleNote;
    var r = mnMarksOf(n), own = n.by === state.me;
    var keys = Object.keys(r).sort(function (a, b) { return r[b].length - r[a].length; });
    var pills = keys.length ? h("span", { class: "react-pills mn-pills" }, keys.map(function (e) {
      var info = reactInfo(e), mine = r[e].indexOf(state.me) !== -1;
      var who = info.label + ": " + r[e].map(function (id) { return user(id).name; }).join(", ");
      return h(own ? "span" : "button", { class: "react-pill" + (mine ? " mine" : ""), type: own ? null : "button", title: who, "aria-label": who, "aria-pressed": own ? null : mine ? "true" : "false",
        onclick: own ? null : function (ev) { ev.stopPropagation(); mnToggle(n, e); } },
        icon(info.icon), r[e].length > 1 ? h("span", { class: "rx-n", text: String(r[e].length) }) : null);
    })) : null;
    var quick = own ? null : h("span", { class: "hov-reacts mn-quick", role: "group", "aria-label": "סימון מהיר" }, HOVER_EMOJI.map(function (e) {
      var on = (r[e] || []).indexOf(state.me) !== -1, info = CHAT_REACT[e];
      return h("button", { type: "button", class: on ? "on" : null, title: info.label, "aria-label": info.label, "aria-pressed": on ? "true" : "false",
        onclick: function (ev) { ev.stopPropagation(); mnToggle(n, e); } }, icon(info.icon));
    }));
    return [pills ? h("div", { class: "mn-marks" }, pills) : null, quick];
  }
  function marginEl(t, p) {
    if (!mnOk(t, p)) return null;
    var notes = (state.margins || []).filter(function (n) { return n.post === p.id; });
    var draft = ui.mnDraft && ui.mnDraft.post === p.id ? ui.mnDraft : null;
    if (!notes.length && !draft) return null;
    // the notes on one sentence stay together, in the order they were written
    var groups = [], byQ = {};
    notes.forEach(function (n) { var g = byQ[n.quote]; if (!g) { g = byQ[n.quote] = { quote: n.quote, notes: [] }; groups.push(g); } g.notes.push(n); });
    var col = h("aside", { class: "mn-col on", "aria-label": "הערות בשוליים" },
      groups.map(function (g) {
        return mnKey(h("div", { class: "mn-group", "data-q": g.quote }, g.notes.map(function (n) {
          var del = n.by === state.me || isAdmin() ? h("button", { class: "mn-del", type: "button", title: "מחיקת ההערה", onclick: function (e) {
            var b = e.currentTarget;
            if (!b.classList.contains("sure")) { b.classList.add("sure"); b.textContent = "למחוק?"; setTimeout(function () { b.classList.remove("sure"); b.textContent = "מחיקה"; }, 3000); return; }
            state.margins = (state.margins || []).filter(function (x) { return x.id !== n.id; }); save(); mnSync(); toast("ההערה נמחקה");
          } }, "מחיקה") : null;
          var editing = ui.mnEdit === n.id;
          return mnKey(h("div", { class: "mn-note" },
            h("div", { class: "mn-who" }, avatar(n.by), nameBtn(n.by), h("time", { text: "· " + ago(n.ts), title: fullWhen(n.ts) }),
              n.edited ? h("span", { class: "mn-edited", title: "נערך " + fullWhen(n.edited), text: "· נערך" }) : null, del),
            // the marks come after the words (Yossi 24.11.2026: "השורה של לייקים נמצאת למעלה, צריך להוריד לאחרי ההודעה"): the pills under the
            // note's words in the row of "השב", and the small quick row at that row's far side, when the pointer is over the note
            editing ? mnEditBox(n) : mnText(n.text), editing ? null : mnActs(n, mnMarks(n)), mnReplies(n)), n.id,
            // what the note shows: while this stays the same, its element on the page stays too (mnSync)
            JSON.stringify([n, editing, ui.mnReply === n.id, ui.mnEditR, !!(ui.mnAll || {})[n.id]]));
        })), g.quote, "");
      }),
      draft ? mnKey(mnComposer(p, draft), "\u0000draft", draft.quote) : null);
    setTimeout(mnLayout, 0); setTimeout(mnLayout, 450);
    return col;
  }
  // ----- drawing only what changed (Yossi 29.12.2026: every side note shook the whole post) -----
  // A change in a margin (one's own, or one that arrived) redraws the margin alone: the messages stay as they are on the page, and in the
  // margin only the note that changed is made anew, so the box being written in keeps its words and its cursor
  function mnKey(el, key, sig) { el.__mnKey = key; el.__mnSig = sig; return el; }
  // the wanted elements under parent, moving only what is out of place (moving a box being written in takes the cursor out of it)
  function mnPut(parent, wanted) {
    [].slice.call(parent.children).forEach(function (el) { if (wanted.indexOf(el) === -1) el.remove(); });
    wanted.forEach(function (el, i) { if (parent.children[i] !== el) parent.insertBefore(el, parent.children[i] || null); });
  }
  function mnMerge(col, fresh) {
    var old = {}; [].forEach.call(col.children, function (g) { old[g.__mnKey] = g; });
    var wanted = [].map.call(fresh.children, function (g) {
      var o = old[g.__mnKey];
      if (!o) return g;
      if (g.__mnKey === "\u0000draft") return o.__mnSig === g.__mnSig ? o : g;
      var had = {}; [].forEach.call(o.children, function (x) { had[x.__mnKey] = x; });
      mnPut(o, [].map.call(g.children, function (x) { var y = had[x.__mnKey]; return y && y.__mnSig === x.__mnSig ? y : x; }));
      return o;
    });
    // the order on the page is mnLayout's (beside the sentences): a group that stays is not moved, a new one goes last
    [].slice.call(col.children).forEach(function (el) { if (wanted.indexOf(el) === -1) el.remove(); });
    wanted.forEach(function (el) { if (el.parentNode !== col) col.appendChild(el); });
  }
  function mnSync() {
    var t = ui.thread && thread(ui.thread), sc = document.getElementById("scroller");
    var hosts = t && sc ? [].slice.call(document.querySelectorAll("#main .article[data-post], #main .posts .post[data-post]")) : [];
    if (!hosts.length) { renderMain(); return; }   // not on an open discussion
    // the message at the top of the screen stays where it is, whatever grew above it
    var top = sc.getBoundingClientRect().top, a = hosts.find(function (x) { return x.getBoundingClientRect().bottom > top + 1; }), at = a && a.getBoundingClientRect().top;
    var was = mentionPlace; mentionPlace = space(t.spaceId);
    try {
      hosts.forEach(function (host) {
        var id = host.getAttribute("data-post"), p = t.posts.find(function (q) { return q.id === id; }), col = host.querySelector(":scope > .mn-col");
        var fresh = p ? marginEl(t, p) : null;
        if (fresh && col) mnMerge(col, fresh);
        else if (fresh) host.appendChild(fresh);
        else if (col) { col.remove(); host.querySelectorAll(":scope > .mn-line").forEach(function (x) { x.remove(); }); host.style.minHeight = ""; }
      });
    } finally { mentionPlace = was; }
    if (!document.querySelector(".mn-col.on") && window.CSS && CSS.highlights) CSS.highlights.delete("mn-hl");
    mnLayout();   // at once, so no frame shows the notes before they stand beside their words
    if (a) { var d = a.getBoundingClientRect().top - at; if (Math.abs(d) >= 1) sc.scrollTo({ top: sc.scrollTop + d, behavior: "instant" }); }
  }
  // ----- editing a margin note, and replies on it (Moshe 23.11.2026, from Yossi; update-231) -----
  // Under each note a quiet row: "השב" for whoever sees it, "עריכה" for its writer (words only, no frame, no arrow). The replies stand open
  // under the note, one flat thread, oldest first; after three, "עוד N תגובות" opens the rest, so a long thread does not push the next
  // note far from its sentence. The line to write a reply opens only with "השב", sends with Enter (Shift+Enter a new line) or "שליחה", and
  // closes after it. A reply, an edit and the line all keep the place's own rules: they are read and written as the note is (update-231)
  var MN_REPLY_MAX = 500, MN_SHOWN = 3;
  function mnNow(n) { return (state.margins || []).find(function (x) { return x.id === n.id; }) || n; }
  // "השב" tags the one answered (Yossi 24.11.2026: "צריך שכתיבת הערה בשוליים ותגובה יתייגו אוטומטית"): the line opens with "@name " of the
  // note's writer, or of the reply's writer when "השב" is on a reply, so he hears of it; the tag may be erased like any word. Not one's own
  // name, and not twice: a line that already holds that tag stays as it is
  function mnReplyTo(n, who) {
    var open = ui.mnReply === n.id && !who;
    ui.mnReply = open ? null : n.id; ui.mnEdit = null;
    if (!open && who && who !== state.me && !user(who).removed) {
      var tag = "@" + user(who).name + " ", cur = (ui.mnReplyText = ui.mnReplyText || {})[n.id] || "", auto = ui.mnAutoTag = ui.mnAutoTag || {};
      if (cur === auto[n.id]) cur = "";   // a tag put in a moment ago, nothing written after it: the new one takes its place
      if (cur.indexOf(tag.trim()) === -1) { ui.mnReplyText[n.id] = cur ? cur.replace(/\s*$/, " ") + tag : tag; if (!cur) auto[n.id] = tag; }
    }
    mnSync();
  }
  function mnActs(n, marks) {
    return h("div", { class: "mn-acts" },
      // "השב" is the same sign as in the chat, the word on the pointer (Moshe 24.11.2026)
      h("button", { type: "button", class: "mn-reply-ic", title: "השב", "aria-label": "השב", onclick: function (e) { e.stopPropagation(); mnReplyTo(n, ui.mnReply === n.id ? null : n.by); } }, replyDownIc()),
      n.by === state.me ? h("button", { type: "button", onclick: function (e) { e.stopPropagation(); ui.mnEdit = n.id; ui.mnReply = null; mnSync(); } }, "עריכה") : null,
      marks || null);
  }
  // Enter sends, Shift+Enter is a new line, Escape closes; not while a word is still being composed or the tag list chooses a member
  function mnKeys(ta, send, close) {
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.stopPropagation(); close(); }
      if (!e.defaultPrevented && ctrlEnterLine(e, ta)) return;
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !e.defaultPrevented) { e.preventDefault(); send(); }
    });
    setTimeout(function () { if (document.body.contains(ta)) { ta.focus({ preventScroll: true }); var k = ta.value.length; try { ta.setSelectionRange(k, k); } catch (x) {} } }, 30);
  }
  function mnEditBox(n) {
    var ta = h("textarea", { class: "mn-ta", rows: 3, maxlength: String(MN_MAX), "aria-label": "עריכת ההערה" }); ta.value = n.text;
    var tags = mentionFor(ta, mentionPlace);
    function close() { ui.mnEdit = null; mnSync(); }
    function send() {
      var v = ta.value.trim(); if (!v) { ta.focus(); return; }
      var cur = mnNow(n); if (v !== cur.text) { cur.text = v.slice(0, MN_MAX); cur.edited = Date.now(); save(); }
      ui.mnEdit = null; mnSync();
    }
    mnKeys(ta, send, close);
    return h("div", { class: "mn-edit" }, h("div", { class: "ta-wrap" }, tags, ta),
      h("div", { class: "mn-row" }, h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: close }, "ביטול"),
        h("button", { class: "btn btn-main sm", type: "button", onclick: send }, "שמירה")));
  }
  // editing one's own reply (update-261): the same box as editing a note, with the reply's length
  function mnReplyEdit(n, r) {
    var ta = h("textarea", { class: "mn-ta", rows: 2, maxlength: String(MN_REPLY_MAX), "aria-label": "עריכת התגובה" }); ta.value = r.text;
    var tags = mentionFor(ta, mentionPlace);
    function close() { ui.mnEditR = null; mnSync(); }
    function send() {
      var v = ta.value.trim(); if (!v) { ta.focus(); return; }
      var cur = mnNow(n), rr = (cur.replies || []).find(function (x) { return x.id === r.id; });
      if (rr && v !== rr.text) { rr.text = v.slice(0, MN_REPLY_MAX); rr.edited = Date.now(); save(); }
      ui.mnEditR = null; mnSync();
    }
    mnKeys(ta, send, close);
    return h("div", { class: "mn-edit" }, h("div", { class: "ta-wrap" }, tags, ta),
      h("div", { class: "mn-row" }, mnBoldBtn(ta), mnHideBtn(ta), h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: close }, "ביטול"),
        h("button", { class: "btn btn-main sm", type: "button", onclick: send }, "שמירה")));
  }
  function mnReplies(n) {
    var rs = n.replies || [], open = ui.mnReply === n.id;
    if (!rs.length && !open) return null;
    // a reply not read yet is never folded away under "עוד", and is marked "חדשה" while the discussion is open
    var seen = ui.thread ? seenTs("t:" + ui.thread) : Infinity, isFresh = function (r) { return r.by !== state.me && r.ts > seen; };
    var all = (ui.mnAll || {})[n.id] || rs.slice(MN_SHOWN).some(isFresh), shown = all ? rs : rs.slice(0, MN_SHOWN), more = rs.length - shown.length;
    return h("div", { class: "mn-replies" },
      shown.map(function (r) {
        var del = r.by === state.me || isAdmin() ? h("button", { class: "mn-del", type: "button", title: "מחיקת התגובה", onclick: function (e) {
          e.stopPropagation(); var b = e.currentTarget;
          if (!b.classList.contains("sure")) { b.classList.add("sure"); b.textContent = "למחוק?"; setTimeout(function () { b.classList.remove("sure"); b.textContent = "מחיקה"; }, 3000); return; }
          var cur = mnNow(n); cur.replies = (cur.replies || []).filter(function (x) { return x.id !== r.id; }); save(); mnSync();
        } }, "מחיקה") : null;
        // a reply is edited by its writer, and marked by the others, as a note is (update-261, Yossi 10.12.2026)
        var editingR = ui.mnEditR === r.id, on261 = mnReplyMarksOn();
        var rmarks = on261 ? mnMarks(r, function (x, e) { mnToggleR(n, r.id, e); }) : null;
        // "השב" at the end of the reply, a small sign and a quiet word, in the row of "עריכה" and the marks (Yossi 10.12.2026, "למה זה פה ולא
        // למטה?"; Moshe chose it 13.12). On one's own reply too (Yossi 10.12: "אין אפשרות להשיב על משהו שאני כתבתי"); mnReplyTo tags nobody of oneself
        var rrep = h("button", { type: "button", class: "mn-rreply", title: r.by === state.me ? "השב" : "השב ל" + user(r.by).name, onclick: function (e) { e.stopPropagation(); mnReplyTo(n, r.by); } }, replyDownIc(), "השב");
        var racts = editingR ? null : h("div", { class: "mn-acts mn-racts" }, rrep,
          on261 && r.by === state.me ? h("button", { type: "button", onclick: function (e) { e.stopPropagation(); ui.mnEditR = r.id; ui.mnReply = null; ui.mnEdit = null; mnSync(); } }, "עריכה") : null,
          rmarks);
        var fresh = isFresh(r);
        return h("div", { class: "mn-reply" + (fresh ? " fresh" : "") },
          h("div", { class: "mn-rwho" }, avatar(r.by), nameBtn(r.by), h("time", { text: "· " + ago(r.ts), title: fullWhen(r.ts) }),
            r.edited ? h("span", { class: "mn-edited", title: "נערך " + fullWhen(r.edited), text: "· נערך" }) : null,
            fresh ? h("span", { class: "new-chip", text: "חדשה" }) : null,
            del),
          editingR ? mnReplyEdit(n, r) : mnText(r.text), racts);
      }),
      more > 0 ? h("button", { class: "mn-more", type: "button", onclick: function (e) { e.stopPropagation(); (ui.mnAll = ui.mnAll || {})[n.id] = true; mnSync(); } },
        more === 1 ? "עוד תגובה אחת" : "עוד " + more + " תגובות") : null,
      open ? mnReplyBox(n) : null);
  }
  // "הסתרה" beside a note and its short reply (Moshe 30.11.2026): the chosen words, or a sample to type over, between "||" as a spoiler
  // bold in a margin note (Yossi, 14.12.2026, the discussion 8184d5ab): "**…**" as in a message, by this button or Ctrl+B (28-editor)
  function mnBoldBtn(ta) {
    return h("button", { class: "act mn-hide mn-bold", type: "button", title: "מודגש · Ctrl+B", "aria-label": "מודגש", onmousedown: function (e) { e.preventDefault(); },
      onclick: function () { fmtApply(ta, "bold"); } }, h("b", { text: "B" }));
  }
  function mnHideBtn(ta) {
    return h("button", { class: "act mn-hide", type: "button", title: "הסתרה: טקסט שנחשף בלחיצה", "aria-label": "הסתרה", onmousedown: function (e) { e.preventDefault(); },
      onclick: function () {
        var a = ta.selectionStart || 0, z = ta.selectionEnd || 0, v = ta.value, w = v.slice(a, z) || "טקסט מוסתר";
        ta.value = v.slice(0, a) + "||" + w + "||" + v.slice(z); ta.focus(); ta.setSelectionRange(a + 2, a + 2 + w.length);
        ta.dispatchEvent(new Event("input", { bubbles: true }));
      } }, icon("eye"), "הסתרה");
  }
  function mnReplyBox(n) {
    var ta = h("textarea", { class: "mn-rta", rows: 1, maxlength: String(MN_REPLY_MAX), placeholder: "תגובה קצרה…", title: "Enter לשליחה, Shift+Enter לשורה חדשה", "aria-label": "תגובה על ההערה" });
    ta.value = (ui.mnReplyText || {})[n.id] || "";
    ta.addEventListener("input", function () { (ui.mnReplyText = ui.mnReplyText || {})[n.id] = ta.value; });
    var tags = mentionFor(ta, mentionPlace);
    function close() { ui.mnReply = null; mnSync(); }
    function send() {
      var v = ta.value.trim(); if (!v) { ta.focus(); return; }
      var cur = mnNow(n); (cur.replies = cur.replies || []).push({ id: uid("r"), by: state.me, text: v.slice(0, MN_REPLY_MAX), ts: Date.now() });
      if (ui.mnReplyText) delete ui.mnReplyText[n.id];
      (ui.mnAll = ui.mnAll || {})[n.id] = true;   // the member sees his own reply at the end of the thread
      ui.mnReply = null; save(); mnSync();
    }
    mnKeys(ta, send, close);
    return h("div", { class: "mn-rbox" }, h("div", { class: "ta-wrap" }, tags, ta), mnHideBtn(ta), h("button", { class: "btn btn-main sm", type: "button", onclick: send }, "שליחה"));
  }
  // a note's words as they were written, with a tagged member drawn as a tag, and hidden words "||…||" as the spoiler of a message
  // (Moshe 30.11.2026: the spoiler in the margin notes too), and bold "**…**" (Yossi 14.12.2026); no other marks
  function mnText(text) {
    var box = h("div", { class: "mn-text" }), s = String(text || ""), sp = /\|\|((?:(?!\|\|)[^\n])+)\|\|/g, at = 0, m;
    while ((m = sp.exec(s))) {
      if (m.index > at) mnBold(box, s.slice(at, m.index));
      box.appendChild(spoilerEl(mnBold(h("span", { class: "spoil-txt" }), m[1]), false));
      at = sp.lastIndex;
    }
    if (at < s.length) mnBold(box, s.slice(at));
    return box;
  }
  function mnBold(el, s) {
    var re = /\*\*([^*\n]+)\*\*/g, at = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > at) mnTags(el, s.slice(at, m.index));
      el.appendChild(mnTags(h("b"), m[1]));
      at = re.lastIndex;
    }
    if (at < s.length) mnTags(el, s.slice(at));
    return el;
  }
  function mnTags(el, s) {
    var at = 0, m;
    if (!mentionAlt()) { el.appendChild(document.createTextNode(s)); return el; }
    var re = mentionRe();
    while ((m = re.exec(s))) {
      var who = state.users.find(function (u) { return nameNorm(u.name) === tagName(m[0]); });
      if (!who || !mentionable(who.id, mentionPlace)) continue;
      if (m.index > at) el.appendChild(document.createTextNode(s.slice(at, m.index)));
      el.appendChild(h("span", { class: "mention mention-hc" + (who.id === state.me ? " me" : ""), "data-pres": who.id, tabindex: "0", role: "link", "data-uid": who.id, text: m[0] }));
      at = re.lastIndex;
    }
    if (at < s.length) el.appendChild(document.createTextNode(s.slice(at)));
    return el;
  }
  function mnComposer(p, d) {
    var ta = h("textarea", { class: "mn-ta", rows: 3, maxlength: String(MN_MAX), placeholder: "מה המשפט הזה מעורר אצלך… (@ כדי לתייג)", "aria-label": "הערה בשוליים" });
    ta.value = d.text || "";
    // the hint is one full line under the box, the keys kept whole in their own direction (Moshe 24.11.2026, from Yossi: it was squeezed
    // beside the buttons into four broken lines, "Enter" jumping out of its place)
    var cnt = h("span", { class: "mn-cnt" });
    // the keys are on the pointer over the box, as in the reply line (the site review 24.11.2026, item 24: no key line under the boxes)
    ta.title = "Enter להוספה, Shift+Enter לשורה חדשה";
    function upd() { d.text = ta.value; cnt.textContent = "עוד " + (MN_MAX - ta.value.length) + " תווים"; }
    function add() {
      var v = ta.value.trim(); if (!v) { ta.focus(); return; }
      (state.margins = state.margins || []).push({ id: uid("m"), post: p.id, by: state.me, quote: d.quote, text: v.slice(0, MN_MAX), ts: Date.now() });
      ui.mnDraft = null; save(); mnSync(); toast("ההערה נוספה בשוליים");
    }
    ta.addEventListener("input", upd); upd();
    // the tag list first, so its Enter (choosing a member) comes before ours and stops it
    var tagList = mentionFor(ta, mentionPlace);
    // Enter adds the note, as in the chat; Shift+Enter is a new line (Moshe 22.11.2026; was Ctrl+Enter). Not while a word is still being composed
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.stopPropagation(); ui.mnDraft = null; mnSync(); }
      if (!e.defaultPrevented && ctrlEnterLine(e, ta)) return;
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !e.defaultPrevented) { e.preventDefault(); add(); }
    });
    // the cursor comes here once, when the note opens; a later drawing (a live update, a click elsewhere) does not pull it back from another box
    // (Moshe 20.11.2026: "מתחילים להקליד והטקסט נכתב בשדה"): the page is often drawn again right after the note opens (the selection
    // pill closing, a live update), and the new box lost the cursor. So the box takes it whenever no other place to write holds it, a few times
    // over the first half second; a member who moved on to write elsewhere is never pulled back
    function grab() {
      if (!document.body.contains(ta) || document.activeElement === ta) return;
      var a = document.activeElement, writing = a && a !== document.body && (a.tagName === "TEXTAREA" || a.tagName === "INPUT" || a.isContentEditable);
      if (!d.focused || !writing) { ta.focus({ preventScroll: true }); var n = ta.value.length; try { ta.setSelectionRange(n, n); } catch (e) {} }
    }
    [30, 160, 420].forEach(function (ms) { setTimeout(grab, ms); }); setTimeout(function () { d.focused = true; }, 450);
    return h("div", { class: "mn-group mn-draft", "data-q": d.quote },
      h("div", { class: "mn-head", text: "הערה קצרה על המשפט המסומן" }), h("div", { class: "ta-wrap" }, tagList, ta),
      h("div", { class: "mn-row" }, mnBoldBtn(ta), mnHideBtn(ta), cnt, h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function () { ui.mnDraft = null; mnSync(); } }, "ביטול"),
        h("button", { class: "btn btn-main sm mn-add", type: "button", onclick: add }, "הוספה")));
  }
  // the sentence inside the message, across its formatting: a Range over its text nodes (the quotes and sources inside it are skipped), or null
  function mnFind(body, quote) {
    var w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT), nodes = [], all = "";
    for (var n = w.nextNode(); n; n = w.nextNode()) {
      if (n.parentElement && n.parentElement.closest("blockquote, .src, .mn-col")) continue;
      nodes.push([n, all.length]); all += n.nodeValue;
    }
    var at = all.indexOf(quote), len = quote.length;
    if (at < 0) {
      try {
        var m = new RegExp(String(quote).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*")).exec(all);   // a line break the selection took in may be no space at all on the page, e.g. beside a hidden part (Moshe 20.12, flag aa7455e8)
        if (m) { at = m.index; len = m[0].length; }
      } catch (e) {}
    }
    if (at < 0 || !len) return null;
    var r = document.createRange(), started = false;
    for (var i = 0; i < nodes.length; i++) {
      var nd = nodes[i][0], off = nodes[i][1], end = off + nd.nodeValue.length;
      if (!started && at < end) { r.setStart(nd, at - off); started = true; }
      if (started && at + len <= end) { r.setEnd(nd, at + len - off); return r; }
    }
    return null;
  }
  // each group stands beside its sentence (pushed down when the one above is long), with a hairline to where the sentence is
  function mnLayout() {
    var marks = [];
    document.querySelectorAll(".mn-col.on").forEach(function (col) {
      var host = col.parentElement, body = host && host.querySelector(".body");
      if (!body) return;
      host.querySelectorAll(":scope > .mn-line").forEach(function (x) { x.remove(); });
      var hr = host.getBoundingClientRect(), cr = col.getBoundingClientRect(), last = -1e9;
      // in the order of the words they stand on, not the order they were written in (a member's report, 20.11.2026: a note on an earlier
      // sentence that was written later stood below the other one, far from its words); one whose words are not found goes last
      var groups = [].slice.call(col.querySelectorAll(":scope > .mn-group")).map(function (g) {
        var r = mnFind(body, g.getAttribute("data-q")), rects = r ? r.getClientRects() : [];
        // a note on words inside a closed spoiler waits until the spoiler is opened (Moshe 27.12.2026, contact f3549dc5)
        var pe = r && (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement), shut = !!(pe && pe.closest(".spoiler:not(.open)"));
        g.classList.toggle("mn-shut", shut);
        if (shut) { r = null; rects = []; }
        return { g: g, r: r, rects: rects, y: rects.length ? rects[0].top : Infinity, x: rects.length ? rects[0].right : 0 };
      }).sort(function (a, b) { return a.y - b.y || b.x - a.x; });
      // only when the order really changed, and the box being written in keeps the cursor: moving a node takes the focus out of it
    // (Moshe 20.11.2026: the note opened, and the cursor was gone half a second later)
    var order = [].slice.call(col.querySelectorAll(":scope > .mn-group"));
    if (groups.some(function (o, i) { return order[i] !== o.g; })) {
      var act = document.activeElement, inCol = act && act !== document.body && col.contains(act), selS = inCol ? act.selectionStart : null, selE = inCol ? act.selectionEnd : null;
      groups.forEach(function (o) { col.appendChild(o.g); });
      if (inCol && document.activeElement !== act && act.isConnected) { act.focus({ preventScroll: true }); try { if (selS != null) act.setSelectionRange(selS, selE); } catch (e) {} }
    }
      groups.forEach(function (o) {
        var g = o.g, r = o.r, rects = o.rects;
        if (g.classList.contains("mn-shut")) return;
        var want = rects.length ? rects[0].top - hr.top - 6 : Math.max(0, last + 16);
        var top = Math.max(want, last + 16);
        g.style.top = top + "px";
        last = top + g.offsetHeight;
        if (!rects.length) return;
        marks.push(r);
        g.onmouseenter = function () { mnHot(r); }; g.onmouseleave = function () { mnHot(null); };
        var x1 = cr.right - hr.left + 6, y1 = top + 11, x2 = rects[0].left - hr.left - 4, y2 = rects[0].top - hr.top + rects[0].height / 2;
        if (x2 - x1 < 10) return;
        var dx = x2 - x1, dy = y2 - y1;
        host.appendChild(h("div", { class: "mn-line", "aria-hidden": "true",
          style: "left:" + x1 + "px;top:" + y1 + "px;width:" + Math.hypot(dx, dy) + "px;transform:rotate(" + Math.atan2(dy, dx) + "rad)" }));
      });
      host.style.minHeight = last > 0 ? (last + 28) + "px" : "";
    });
    if (window.CSS && CSS.highlights && window.Highlight) {
      if (marks.length) CSS.highlights.set("mn-hl", new Highlight(...marks)); else CSS.highlights.delete("mn-hl");
    }
  }
  function mnHot(r) {
    if (!(window.CSS && CSS.highlights && window.Highlight)) return;
    if (r) CSS.highlights.set("mn-hot", new Highlight(r)); else CSS.highlights.delete("mn-hot");
  }
  // selecting a sentence in an article or a long message: one small bubble above it (Moshe 19.11.2026), "ציטוט" on its right and "הערה
  // בשוליים" on its left, a thin line between them, a small point toward the words. Each does what it did. A short message keeps only
  // "ציטוט" (01-core-switches: FLOAT_QUOTE), in the same look. The bubble goes as soon as the selection does
  function mnPillOff() { var p = document.getElementById("mn-pill"); if (p) p.remove(); }
  // the selection a margin note may stand on, or null (01-core-switches asks too, so its lone "ציטוט" does not show under this bubble)
  function mnTarget(sel) {
    if (!state || !state.me || !sel || sel.isCollapsed || !sel.rangeCount) return null;
    var el = function (n) { return n && (n.nodeType === 1 ? n : n.parentElement); };
    var a = el(sel.anchorNode), b = a && a.closest(".body"), host = b && b.closest("[data-post]");
    var f = el(sel.focusNode), txt = sel.toString().trim();
    if (!host || !f || f.closest(".body") !== b || host.querySelector(".body") !== b || txt.length < 6 || txt.length > 600) return null;
    var x = findPost(host.getAttribute("data-post")), p = x && x.t && x.t.posts.find(function (q) { return q.id === host.getAttribute("data-post"); });
    if (!p || !mnOk(x.t, p)) return null;
    return { x: x, p: p, txt: txt };
  }
  document.addEventListener("mouseup", function (e) {
    if (e.target.closest && e.target.closest("#mn-pill")) return;
    setTimeout(function () {
      mnPillOff();
      var sel = window.getSelection(), m = mnTarget(sel); if (!m) return;
      var rr = sel.getRangeAt(0).getBoundingClientRect(), keep = function (ev) { ev.preventDefault(); };
      var quote = FLOAT_QUOTE && myPref("floatQuote") && !!ui.thread;
      var pill = h("div", { id: "mn-pill", class: "mn-pill sel-bubble", role: "toolbar", "aria-label": "מה לעשות בקטע שסימנת" },
        quote ? h("button", { type: "button", onmousedown: keep, onclick: function () {
          mnPillOff(); lastSel = m.txt.slice(0, 6000); startReply(m.x.t ? m.x.t.id : m.x.s.id, m.p, true);
        } }, "ציטוט") : null,
        quote ? h("span", { class: "sb-sep", "aria-hidden": "true" }) : null,
        h("button", { type: "button", onmousedown: keep, onclick: function () {
          mnPillOff(); window.getSelection().removeAllRanges();
          ui.mnDraft = { post: m.p.id, quote: m.txt, text: "" }; mnSync();
        } }, "הערה בשוליים"));
      document.body.appendChild(pill);
      pill.style.top = Math.max(8, rr.top - 46) + "px";
      pill.style.left = Math.max(8, rr.left + rr.width / 2 - pill.offsetWidth / 2) + "px";
    }, 0);
  });
  // the selection cleared (a click elsewhere, Escape, the keyboard): the bubble goes with it
  document.addEventListener("selectionchange", function () {
    var s = window.getSelection(); if (s && !s.isCollapsed) return;
    mnPillOff(); var q = document.querySelector(".lx-quote"); if (q) q.hidden = true;
  });
  document.addEventListener("scroll", mnPillOff, true);
  window.addEventListener("resize", function () { if (document.querySelector(".mn-col.on")) mnLayout(); });

  // ----- "מחשבה בתהליך" (Moshe 12.11.2026; posts.mood, update-98.sql): the writer may mark a message "עוד לא גמור אצלי" or "אני לא בטוח" -----
  var MOODS = { open: "עוד לא גמור אצלי", unsure: "אני לא בטוח" };
  function moodPick(key) {
    ui.mood = ui.mood || {};
    var row = h("div", { class: "mood-pick", role: "group", "aria-label": "מחשבה בתהליך (לא חובה)" });
    function paint() {
      row.replaceChildren.apply(row, Object.keys(MOODS).map(function (k) {
        return h("button", { type: "button", "aria-pressed": ui.mood[key] === k ? "true" : "false", onclick: function () {
          if (ui.mood[key] === k) delete ui.mood[key]; else ui.mood[key] = k; paint();
        } }, MOODS[k]);
      }));
    }
    paint();
    return row;
  }
  // beside the name; the writer may change it later, or take it off once the thought is settled
  function moodMark(p) {
    if (!p.mood || p.deleted || !MOODS[p.mood]) return null;
    var mine = p.author === state.me && !p.pending;
    var label = [h("i", { "aria-hidden": "true" }), MOODS[p.mood]];
    if (!mine) return h("span", { class: "mood-mark" }, label);
    return h("button", { class: "mood-mark", type: "button", title: "לחיצה: " + (p.mood === "open" ? "״אני לא בטוח״" : "בלי סימון, המחשבה התיישבה"), onclick: function () {
      if (p.mood === "open") p.mood = "unsure"; else delete p.mood;
      save(); renderMain();
    } }, label);
  }
  function moodFoot(t, p) {
    if (!t || !p.mood || p.deleted || p.pending || p.author === state.me || !MOODS[p.mood]) return null;
    return h("div", { class: "mood-foot" }, p.mood === "open" ? "הכותב עוד חושב על זה · " : null,
      h("button", { type: "button", onclick: function () { startReply(t.id, p, false); } }, "לחשוב יחד"));
  }

  // ----- "איך זה נוגע בי" (Moshe 12.11.2026; posts.heart, update-98.sql): one personal line after the Torah, joined to it and set apart -----
  // a one-time line of explanation (Moshe 15.11.2026): the first visit a member meets "שבעים פנים", "תיקו" or "איך זה נוגע בי", one quiet
  // line says what it is. It stays for that visit, "הבנתי" closes it, and it is kept as seen in the member's own settings (all their computers)
  var ONCE_HINT = {
    faces: "שבעים פנים: כל תשובה היא פן אחד, זו לצד זו, בלי הכרעה. אפשר להצטרף לפן שמדבר אליך, או להוסיף פן משלך.",
    heart: "איך זה נוגע בי: שורה אישית שהכותב הוסיף אחרי דברי התורה, מה הדברים עושים לו. אפשר להוסיף כזו גם להודעה שלך."
  };
  function onceHint(key) {
    if (!state.me || !ONCE_HINT[key]) return null;
    ui.hintNow = ui.hintNow || {};
    // seen: in the member's settings, or in this browser (a new visit first shows the browser's copy, which may be older than the settings)
    var pr = prefsOf(state.me), lk = "ladaat:hint:" + state.me + ":" + key, seen = pr.hints && pr.hints[key];
    if (!seen) try { seen = !!localStorage.getItem(lk); } catch (e) {}
    if (ui.hintNow[key] === false || (seen && !ui.hintNow[key])) return null;
    if (!seen) { ui.hintNow[key] = true; (pr.hints = pr.hints || {})[key] = Date.now(); saveSoon(); try { localStorage.setItem(lk, "1"); } catch (e) {} }
    return h("p", { class: "once-hint", role: "note" }, h("span", { text: ONCE_HINT[key] }),
      h("button", { class: "act", type: "button", onclick: function () { ui.hintNow[key] = false; renderMain(); } }, "הבנתי"));
  }
  function heartEl(t, p) {
    if (!t || p.deleted || p.pending) return null;
    var mine = p.author === state.me, opener = t.posts[0] === p;
    if (ui.heartEdit !== p.id && ui.heartVal && ui.heartVal.id === p.id) ui.heartVal = null;   // closed some other way: the next opening starts fresh
    if (ui.heartEdit === p.id && mine) {
      // what is typed stays while the page is drawn again (ui.heartVal), and the cursor comes here only when the line opens
      var hv = ui.heartVal && ui.heartVal.id === p.id ? ui.heartVal : (ui.heartVal = { id: p.id, v: p.heart || "", fresh: true });
      var inp = h("input", { class: "heart-in", type: "text", maxlength: "240", "aria-label": "איך זה נוגע בי", placeholder: "שורה אחת: איך זה נוגע בך…", oninput: function () { hv.v = inp.value; } });
      inp.value = hv.v;
      var done = function (keep) {
        var fx = findPost(p.id), now = fx && fx.list && fx.list.find(function (q) { return q.id === p.id; });
        if (now) p = now;   // the message as it is now: the page may have been drawn again from new data meanwhile
        if (keep) { var v = inp.value.trim(); if (v) p.heart = v.slice(0, 240); else delete p.heart; save(); }
        ui.heartEdit = null; ui.heartVal = null; renderMain();
      };
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); done(true); } if (e.key === "Escape") { e.stopPropagation(); done(false); } });
      if (hv.fresh) { hv.fresh = false; setTimeout(function () { if (document.body.contains(inp)) inp.focus(); }, 30); }
      return h("div", { class: "heart-line" }, h("div", { class: "heart-rule" }), h("div", { class: "heart-lbl", text: "איך זה נוגע בי" }), inp,
        h("div", { class: "heart-row" }, h("span", { text: "רשות, לא חובה · עד 240 תווים" }), h("span", { class: "spacer" }),
          h("button", { class: "act", type: "button", onclick: function () { done(false); } }, "ביטול"),
          h("button", { class: "btn btn-main sm", type: "button", onclick: function () { done(true); } }, "שמירה")));
    }
    if (p.heart) return h("div", { class: "heart-line" }, h("div", { class: "heart-rule" }), onceHint("heart"),
      h("div", { class: "heart-lbl" }, "איך זה נוגע בי",
        mine ? h("button", { class: "heart-edit", type: "button", onclick: function () { ui.heartEdit = p.id; renderMain(); } }, "עריכה") : null),
      h("p", { text: p.heart }));
    // the opening message always offers it; a reply the member just sent offers it once, with a soft light (Moshe 15.11.2026)
    var invite = mine && !opener && ui.heartInvite === p.id;
    if (mine && (opener || invite) && p.author !== AI) return h("button", { class: "heart-add" + (invite ? " heart-invite" : ""), type: "button", onclick: function () { ui.heartInvite = null; ui.heartEdit = p.id; renderMain(); } }, "＋ איך זה נוגע בי");
    return null;
  }
  // in the new-writing form: a quiet link that opens one line
  function heartField(key) {
    ui.heartOpen = ui.heartOpen || {}; ui.heartDraft = ui.heartDraft || {};
    var box = h("div", { class: "heart-field" });
    function paint() {
      if (!ui.heartOpen[key]) { box.replaceChildren(h("button", { class: "heart-add", type: "button", onclick: function () { ui.heartOpen[key] = true; paint(); var i = box.querySelector("input"); if (i) i.focus(); } }, "＋ איך זה נוגע בי (שורה אישית אחת, לא חובה)")); return; }
      var inp = h("input", { class: "heart-in", type: "text", maxlength: "240", "aria-label": "איך זה נוגע בי", placeholder: "שורה אחת: איך זה נוגע בך…",
        oninput: function () { ui.heartDraft[key] = inp.value; } });
      inp.value = ui.heartDraft[key] || "";
      box.replaceChildren(h("div", { class: "heart-lbl", text: "איך זה נוגע בי" }), inp);
    }
    paint();
    return box;
  }

  // ----- "שבעים פנים" (Moshe 12.11.2026; threads.faces, update-98.sql): the answers to the opening question side by side, none of them chosen -----
  // Each direct answer is a "פן". Joining one is the "מסכים" mark (❤️). What answers a פן is the talk about the faces, below them.
  function facesEl(s, t, posts, byId, seen) {
    var opener = posts[0];
    if (!opener) return h("div", { class: "posts" });
    var faces = posts.filter(function (p) { return p !== opener && !p.deleted && (!p.replyTo || p.replyTo === opener.id); });
    var isFace = {}; faces.forEach(function (f) { isFace[f.id] = true; });
    var rest = posts.filter(function (p) { return p !== opener && !isFace[p.id] && !p.deleted; }).sort(function (a, b) { return a.ts - b.ts; });
    var nf = faces.length;
    function faceEl(p) {
      var n = ((p.reactions || {})["❤️"] || []).length, joined = ((p.reactions || {})["❤️"] || []).indexOf(state.me) !== -1, mine = p.author === state.me;
      return h("div", { class: "face" + freshPost(p.id, p.ts), id: "post-" + p.id, "data-post": p.id },
        h("div", { class: "face-bar", "aria-hidden": "true" }),
        h("div", { class: "face-who" }, avatar(p.author), nameBtn(p.author), moodMark(p)),
        contentEl(s, t, p),
        heartEl(t, p),
        h("div", { class: "face-n", text: n === 0 ? "עוד אין מי שמצטרף" : n === 1 ? "חבר אחד חושב כך" : n + " חברים חושבים כך" }),
        p.pending ? null : h("div", { class: "face-acts" },
          mine || p.author === AI ? null : h("button", { class: "act", type: "button", "aria-pressed": joined ? "true" : "false", onclick: function () { toggleReact(p, "❤️"); } }, joined ? "הצטרפת לפן הזה" : "גם אני חושב כך"),
          h("button", { class: "act", type: "button", onclick: function () { startReply(t.id, p, false); } }, "השב"),
          (mine || isAdmin()) && p.author !== AI ? h("button", { class: "act", type: "button", onclick: function () { ui.editing = p.id; renderMain(); } }, "עריכה") : null,
          mine && p.author !== AI && !p.heart && ui.heartEdit !== p.id ? h("button", { class: "act", type: "button", onclick: function () { ui.heartEdit = p.id; renderMain(); } }, "איך זה נוגע בי") : null));
    }
    return h("div", { class: "posts faces-wrap" },
      onceHint("faces"),
      postEl(s, t, opener, byId, { flat: true, seen: seen, mode: "flow" }),
      h("div", { class: "faces-sub", text: "שבעים פנים · " + (nf === 0 ? "עוד אין פנים" : nf === 1 ? "פן אחד עד עכשיו" : nf + " פנים עד עכשיו") + " · אין כאן תשובה נבחרת" }),
      h("div", { class: "faces" }, faces.map(faceEl),
        h("button", { class: "face add", type: "button", onclick: function () {
          delete ui.reply[t.id]; renderMain();
          var b = document.querySelector("form.composer [data-fk='" + t.id + "']") || document.getElementById("reply-" + t.id);
          if (b) { b.scrollIntoView({ block: "center", behavior: "smooth" }); b.focus(); }
        } }, "＋ פן נוסף")),
      h("div", { class: "faces-foot", text: "כל תשובה היא פן אחד. אפשר להצטרף לפן, ואי אפשר לבחור ״תשובה נכונה״." }),
      rest.length ? [h("h3", { class: "disc-head", text: "השיחה על הפנים" }), rest.map(function (p) { return postEl(s, t, p, byId, { flat: true, seen: seen, mode: "flow" }); })] : null);
  }

  // ----- the discussions this member may read, light: for "מה זה מזכיר" and "נדודים" (thread_corpus, update-98.sql; the sample site: its own) -----
  function corpusNow() {
    if (LIVE && window.LADAAT_DB.corpus) return window.LADAAT_DB.corpus().catch(function () { return corpusLocal(); });
    return Promise.resolve(corpusLocal());
  }
  function corpusLocal() {
    return visibleThreads().filter(function (t) { return t.kind !== "inspiration"; }).map(function (t) {
      var ps = t.posts.filter(function (p) { return !p.deleted && !p.pending; }), refs = [];
      ps.forEach(function (p) { (p.sources || []).forEach(function (x) { if (x && x.ref && refs.indexOf(x.ref) === -1) refs.push(x.ref); }); });
      return { id: t.id, spaceId: t.spaceId, title: t.title, tags: t.tags || [], refs: refs,
        body: ((t.abstract || "") + " " + ps.filter(function (p) { return p.author !== AI; }).map(function (p) { return String(p.text || "").slice(0, 1200); }).join(" ")).slice(0, 4000),
        ts: t.ts, last: ps.reduce(function (m, p) { return Math.max(m, p.ts || 0); }, t.ts), n: ps.length };
    });
  }
  function openCorpusThread(c) {
    var x = thread(c.id);
    if (x && space(x.spaceId)) { go(x.spaceId, x.id); return; }
    location.hash = "#t-" + c.id;   // an older discussion is read first (openFromHash)
  }

  // ----- "נדודים" (Moshe 12.11.2026): a quiet button that takes the member to a random old discussion -----
  // the sign of "השב" (Moshe 24.11.2026, option 3 turned over: "ארוך יותר"): a long gentle curved arrow that comes down from above and
  // turns to the left, in the site's thin line. It is the "reply" icon with its own path, so it keeps the icon's size, line and colour
  function replyDownIc() {
    var s = icon("reply"), p = s && s.querySelector("path");
    if (p) p.setAttribute("d", "M9.5 9.5L4.5 14.5l5 5M4.5 14.5H14a6 6 0 0 0 6-6v-4");
    return s;
  }
  function wanderBtn() {
    var w = h("button", { class: "wander-btn", type: "button", title: "לדיון ישן, באקראי", onclick: wander }, icon("wander"), "נדודים");
    // "אחרונות", the first of its three looks (RECENT_LOOK 1, 14-members-profile-publish: recentBtn): a quiet link of the same family, beside it
    var s = ui.space && space(ui.space);
    return FORUM_RECENT && RECENT_LOOK === 1 && s && s.kind === "forum" ? [recentBtn(s, 1), w] : w;
  }
  function wander() {
    corpusNow().then(function (all) {
      var cur = ui.thread, seen = ui.wanderSeen = ui.wanderSeen || [];
      var ok = function (c, days) { return c.id !== cur && c.n >= 2 && Date.now() - (c.last || c.ts) > days * DAY && seen.indexOf(c.id) === -1; };
      var pool = all.filter(function (c) { return ok(c, 30); });
      if (pool.length < 3) pool = all.filter(function (c) { return ok(c, 7); });
      if (!pool.length) { ui.wanderSeen = []; pool = all.filter(function (c) { return c.id !== cur && c.n >= 2; }); }
      if (!pool.length) { toast("עוד אין כאן דיונים ישנים לנדוד אליהם"); return; }
      var c = pool[Math.floor(Math.random() * pool.length)];
      seen.push(c.id); if (seen.length > 40) seen.shift();
      ui.wandered = c.id;
      openCorpusThread(c);
    }, function () { toast("הנדודים לא נפתחו הפעם. אפשר לנסות שוב"); });
  }
  function wanderBar(s, t) {
    if (ui.wandered !== t.id) return null;
    var who = {}; t.posts.forEach(function (p) { if (!p.deleted && p.author && p.author !== AI) who[p.author] = 1; });
    var n = Object.keys(who).length;
    return h("div", { class: "wander-bar" }, icon("wander"),
      h("span", null, "הגעת לכאן ", h("b", { text: "בנדודים" }), " · דיון מ" + hebFmt({ month: "long", year: "numeric" }).format(t.ts) + (n > 1 ? ", שהשתתפו בו " + n + " חברים" : "")),
      h("span", { class: "spacer" }),
      h("button", { type: "button", onclick: wander }, "עוד נדודים"));
  }

  // ----- "מה זה מזכיר" (Moshe 12.11.2026): at the end of a discussion, up to three that are truly near it -----
  // No AI and no cost: shared sources (the same daf counts most, the same masechet a little), shared tags, and the words themselves
  // (TF-IDF over titles and texts, Hebrew prefixes and final letters folded). Below a real connection, nothing is shown.
  var REL_STOP = ("את של על זה זו זאת הוא היא הם הן לא אם כי אבל גם יש אין מה כל עם אני אתה אנחנו רק כך כמו אלא או היה היתה היו אחד אחת " +
    "יותר מאוד כאן שם עוד כבר אז לו לה להם אצל אותו אותה אותם שלו שלה שלי שלך שלנו מי איך למה כדי אחר אחרי לפני בין תחת מתוך עצמו " +
    "דבר דברים הזה הזאת האלה אלה כאשר כשם ולא שלא שהוא שהיא שזה ואם ואין ויש וכן כן אפשר צריך נראה לומר אומר אמר אמרו כתב כתבו " +
    "ממש פשוט נכון בעצם בדיוק הרבה קצת טוב שאלה תשובה דיון שני שתי שנים אינה אינו אינם כמה כלל במה מהו להיות רוצה רוצים עולם בעולם " +
    "כוח פעם פעמים יום ימים אדם אנשים חושב חושבים יודע לדעת הכל כולם עכשיו תמיד באמת דווקא ממנו ממנה אותי אותך אליו אליה עליו עליה " +
    "כאילו כלומר אולי ודאי מצד יכול יכולים צריכים אפילו בלי רבה רבים מעט גדול קטן קטנה חדש ראשון שני שלישי עצמי בשביל מאד הייתי " +
    "מביא מביאים הביא שהביא מובא בראש בסוף נאמר רואים רואה מקום ענין עניין אחרת שונה וכו כגון למשל היינו דהיינו כיון משום לפי ולכן לכן " +
    "אולם אמנם כמובן בכלל ממילא הרי שהרי שכן ואילו ואף אף נוסף נוספת אחרים אחרות מאוחר מוקדם כעת היום אתמול מחר שבוע חודש שנה " +
    "חבר חברים כתבת שאלת כתוב תודה שלום נא לכם לנו אצלנו אצלי לגבי בנוגע שאני שאתה שאנחנו שיש שאין שהם וזה וגם ואני").split(" ");
  var REL_STOPSET = {}; REL_STOP.forEach(function (w) { REL_STOPSET[w] = 1; });
  function relStem(w) {
    w = w.replace(/[ךםןףץ]/g, function (c) { return { "ך": "כ", "ם": "מ", "ן": "נ", "ף": "פ", "ץ": "צ" }[c]; });
    for (var i = 0; i < 2 && w.length >= 4 && "והבלשכמ".indexOf(w[0]) !== -1; i++) w = w.slice(1);
    return w;
  }
  function relWords(text) {
    var out = {}, shown = {};
    String(text || "").replace(/[\u0591-\u05C7"'״׳]/g, "").split(/[^\u05D0-\u05EAa-z0-9]+/i).forEach(function (raw) {
      if (raw.length < 3 || REL_STOPSET[raw]) return;
      var w = relStem(raw.toLowerCase());
      if (w.length < 3 || REL_STOPSET[w] || (w.length === 3 && raw.length > 4)) return;   // a short stem cut from a long word is too loose to join two discussions
      out[w] = (out[w] || 0) + 1; if (!shown[w] || raw.length < shown[w].length) shown[w] = raw;
    });
    return { tf: out, shown: shown };
  }
  // a source as "masechet daf" and as "masechet" alone: from the sources, and from the text (REF_RE, the Bavli)
  function relRefs(c) {
    var full = {}, book = {}, label = {};
    function add(b, daf, lab) { b = b.trim(); if (!b) return; book[b] = 1; if (daf) { var k = b + " " + daf; full[k] = 1; label[k] = lab || k; } label[b] = label[b] || b; }
    (c.refs || []).forEach(function (r) {
      var m = /^(.*?)\s+(?:דף\s+)?([א-ת]{1,3})["״׳']?\s*[,.:]?\s*(?:ע["״']?)?([אב])?["״׳']?$/.exec(String(r).replace(/[\u0591-\u05C7]/g, "").trim());
      if (m) add(m[1], m[2], m[1] + " " + m[2]); else add(String(r), null);
    });
    var re = new RegExp(REF_RE.source, "g"), mm;
    while ((mm = re.exec(c.body || ""))) add(mm[1], String(mm[2]).replace(/["״׳']/g, ""), mm[1] + " " + String(mm[2]).replace(/["״׳']/g, ""));
    return { full: full, book: book, label: label };
  }
  var relIndex = null;
  function relBuild(all) {
    if (relIndex && relIndex.all === all) return relIndex;
    var df = {}, tagDf = {}, docs = {};
    all.forEach(function (c) {
      var t = relWords(c.title), b = relWords(c.body), tf = {};
      Object.keys(b.tf).forEach(function (w) { tf[w] = (tf[w] || 0) + b.tf[w]; });
      Object.keys(t.tf).forEach(function (w) { tf[w] = (tf[w] || 0) + 3 * t.tf[w]; });   // the title says what the discussion is about
      Object.keys(tf).forEach(function (w) { df[w] = (df[w] || 0) + 1; });
      (c.tags || []).forEach(function (g) { tagDf[g] = (tagDf[g] || 0) + 1; });
      docs[c.id] = { c: c, tf: tf, shown: Object.assign({}, b.shown, t.shown), refs: relRefs(c) };
    });
    var N = all.length || 1;
    Object.keys(docs).forEach(function (id) {
      var d = docs[id], v = {}, norm = 0;
      Object.keys(d.tf).forEach(function (w) {
        if (df[w] < 2 && N > 3) return;   // a word no other discussion has cannot join two of them
        if (df[w] > N * 0.5 && N > 6) return;   // nor one that almost all of them have
        var x = (1 + Math.log(d.tf[w])) * Math.log(1 + N / df[w]); v[w] = x; norm += x * x;
      });
      d.v = v; d.norm = Math.sqrt(norm) || 1;
    });
    relIndex = { all: all, docs: docs, tagDf: tagDf, N: N };
    return relIndex;
  }
  function relFor(id, all) {
    var ix = relBuild(all), me = ix.docs[id];
    if (!me) return [];
    var out = [], cosAll = [];
    Object.keys(ix.docs).forEach(function (oid) {
      if (oid === id) return;
      var o = ix.docs[oid], dot = 0, words = [];
      Object.keys(me.v).forEach(function (w) { if (o.v[w]) { var x = me.v[w] * o.v[w]; dot += x; words.push([w, x]); } });
      var cos = dot / (me.norm * o.norm);
      var dafs = Object.keys(me.refs.full).filter(function (k) { return o.refs.full[k]; });
      var books = Object.keys(me.refs.book).filter(function (k) { return o.refs.book[k]; });
      var tags = (me.c.tags || []).filter(function (g) { return (o.c.tags || []).indexOf(g) !== -1; });
      var tagW = tags.reduce(function (a, g) { return a + Math.log(1 + ix.N / (ix.tagDf[g] || 1)); }, 0) / Math.log(1 + ix.N);
      var score = cos + (dafs.length ? 0.35 + 0.1 * (dafs.length - 1) : 0) + (books.length ? 0.08 : 0) + 0.06 * Math.min(tagW, 2);
      // a real connection: the same daf, or words that truly meet (with a tag or a masechet beside them, a little less is enough)
      cosAll.push(cos);
      if (!dafs.length && cos < 0.12) return;
      words.sort(function (a, b) { return b[1] - a[1]; });
      var why = dafs.length ? me.refs.label[dafs[0]] : books.length ? books[0] : null;
      var bits = [why];   // only a source the two share; a tag shared by chance says nothing (Moshe)
      out.push({ c: o.c, score: score, cos: cos, daf: dafs.length > 0, near: books.length > 0 || tags.length > 0, why: bits.filter(Boolean).join(" · ") });
    });
    // a real connection stands out from what this discussion shares with all the others: the same daf, or words well above the usual
    var mean = cosAll.reduce(function (a, x) { return a + x; }, 0) / (cosAll.length || 1);
    var sd = Math.sqrt(cosAll.reduce(function (a, x) { return a + (x - mean) * (x - mean); }, 0) / (cosAll.length || 1));
    var bar = Math.max(0.2, mean + 1.6 * sd);
    out = out.filter(function (r) { return r.daf || r.cos >= bar || (r.near && r.cos >= Math.max(0.16, bar - 0.06)); });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 3);
  }
  // On the real site the pairs are the server's (update-101, site/functions/related): close in idea by the AI's reading of the content,
  // each with one short line on what they share, written by the AI and marked so. A tag shared by chance shows nothing.
  // The sample site has no server: it keeps the reckoning above, and names only a source the two share.
  function relatedLive(t) {
    var db = window.LADAAT_DB;
    if (!db || !db.client) return Promise.resolve([]);
    return db.client.rpc("related_threads", { t: t.id }).then(function (r) {
      if (r.error) return [];
      return (r.data || []).filter(function (x) { return x && x.id && x.note; }).map(function (x) {
        var tt = Date.parse(x.created_at) || 0, last = Date.parse(x.last_at) || tt;
        return { c: { id: x.id, spaceId: x.space_id, title: x.title || "", ts: tt, last: last, n: x.n > 0 ? x.n : 0 }, why: x.note, ai: true };
      });
    }, function () { return []; });
  }
  function relatedEl(s, t) {
    if (t.kind === "inspiration") return null;
    ui.relCache = ui.relCache || {};
    var box = h("div", { class: "remind", hidden: true });
    function paint(items) {
      if (!items.length) { box.hidden = true; return; }
      box.hidden = false;
      var anyAi = items.some(function (r) { return r.ai; });
      // replaceChildren is the browser's own and writes a null as the word "null" (h() skips it): the parts go through a filter first
      box.replaceChildren.apply(box, [ornRule(), h("div", { class: "remind-h", text: "דיונים קרובים" }),
        h("div", { class: "remind-g" }, items.map(function (r) {
          return h("button", { class: "remind-i", type: "button", onclick: function () { ui.wandered = null; openCorpusThread(r.c); } },
            h("div", { class: "remind-t", text: r.c.title }),
            r.why ? h("div", { class: "remind-why", title: r.ai ? "התוכן נוצר על ידי AI" : null, text: r.ai ? r.why : "גם כאן: " + r.why }) : null,
            // when and how many: each only when it is known (the server may leave the count out, and "0 הודעות" said something untrue)
            (function (d, n) { var bits = [d ? hebFmt({ month: "long", year: "numeric" }).format(d) : "", n > 0 ? (n === 1 ? "הודעה אחת" : n + " הודעות") : ""].filter(Boolean);
              return bits.length ? h("div", { class: "remind-d", text: bits.join(" · ") }) : null; })(r.c.last || r.c.ts, r.c.n));
        })),
        anyAi ? aiNote() : null].filter(Boolean));
    }
    var hit = ui.relCache[t.id];
    if (hit && Date.now() - hit.at < 600000) { paint(hit.items); return box; }
    if (LIVE) {
      // one question to the server at a time: the page is drawn many times while the answer is on its way, and each drawing waits for the same one
      ui.relAsk = ui.relAsk || {};
      var ask = ui.relAsk[t.id] = ui.relAsk[t.id] || relatedLive(t).then(function (items) {
        ui.relCache[t.id] = { at: Date.now(), items: items }; delete ui.relAsk[t.id];
        return items;
      });
      ask.then(function (items) { if (document.body.contains(box)) paint(items); });
      return box;
    }
    corpusNow().then(function (all) {
      var items = relFor(t.id, all);
      ui.relCache[t.id] = { at: Date.now(), items: items };
      if (document.body.contains(box)) paint(items);
    }, function () {});
    return box;
  }

