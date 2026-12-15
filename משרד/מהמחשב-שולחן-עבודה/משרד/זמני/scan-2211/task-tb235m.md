Below is the diff of the last 7 days for site/src/js/16-postmodern.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/16-postmodern.js b/site/src/js/16-postmodern.js
index 1d55c54..66d7073 100644
--- a/site/src/js/16-postmodern.js
+++ b/site/src/js/16-postmodern.js
@@ -5,24 +5,45 @@
   function mnOk(t, p) {
     if (!t || !p || p.deleted || p.pending || p.author === AI || ui.editing === p.id) return false;
     // a "פן" in a "שבעים פנים" discussion is a narrow card beside the others, with no margin of its own (facesEl), so the offer would lead nowhere
     if (t.faces && t.kind !== "article" && t.kind !== "inspiration" && p !== t.posts[0] && (!p.replyTo || p.replyTo === t.posts[0].id)) return false;
     return (t.kind === "article" && t.posts[0] === p) || String(p.text || "").length >= MN_MIN;
   }
-  // a like on a margin note (Yossi 13.11.2026, update-117): the chat's small like. On another's note it is a quiet button; on one's own, only the count
-  function mnLike(n) {
-    var likes = (n.likes || []).filter(function (id) { return id !== n.by; }), mine = likes.indexOf(state.me) !== -1, info = CHAT_REACT["👍"];
-    var who = likes.length ? likes.map(function (id) { return user(id).name; }).join(", ") : "";
-    if (n.by === state.me) return likes.length ? h("span", { class: "mn-like own", title: "סימנו לייק: " + who }, icon(info.icon), h("span", { text: String(likes.length) })) : null;
-    return h("button", { class: "mn-like" + (mine ? " on" : "") + (likes.length ? " has" : ""), type: "button", "aria-pressed": mine ? "true" : "false",
-      title: mine ? "ביטול הלייק" + (who ? " · " + who : "") : "לייק" + (who ? " · " + who : ""), "aria-label": info.label,
-      onclick: function (e) {
-        e.stopPropagation();
-        n.likes = mine ? (n.likes || []).filter(function (id) { return id !== state.me; }) : (n.likes || []).concat([state.me]);
-        save(); renderMain();
-      } }, icon(info.icon), likes.length ? h("span", { text: String(likes.length) }) : null);
+  // marks on a margin note, as in the chat (Moshe 20.11.2026, update-215; until then one like, Yossi 13.11.2026, update-117): the chat's
+  // pills, one for each kind with how many chose it and every full name on the pointer, and on another's note the chat's small quick row
+  // when the pointer is over it. A mark is decided and kept on the note as it is now (a live redraw may have replaced it), like toggleReact.
+  function mnMarksOf(n) {
+    var r = {};
+    Object.keys(n.reactions || {}).forEach(function (e) { var ids = (n.reactions[e] || []).filter(function (id) { return id !== n.by; }); if (ids.length) r[e] = ids; });
+    return r;
+  }
+  function mnToggle(n, e) {
+    var cur = (state.margins || []).find(function (x) { return x.id === n.id; }) || n;
+    if (cur.by === state.me) return;
+    cur.reactions = cur.reactions || {};
+    var arr = cur.reactions[e] = (cur.reactions[e] || []).slice(), i = arr.indexOf(state.me);
+    if (i === -1) arr.push(state.me); else arr.splice(i, 1);
+    if (!arr.length) delete cur.reactions[e];
+    save(); renderMain();
+  }
+  function mnMarks(n) {
+    var r = mnMarksOf(n), own = n.by === state.me;
+    var keys = Object.keys(r).sort(function (a, b) { return r[b].length - r[a].length; });
+    var pills = keys.length ? h("span", { class: "react-pills mn-pills" }, keys.map(function (e) {
+      var info = reactInfo(e), mine = r[e].indexOf(state.me) !== -1;
+      var who = info.label + ": " + r[e].map(function (id) { return user(id).name; }).join(", ");
+      return h(own ? "span" : "button", { class: "react-pill" + (mine ? " mine" : ""), type: own ? null : "button", title: who, "aria-label": who, "aria-pressed": own ? null : mine ? "true" : "false",
+        onclick: own ? null : function (ev) { ev.stopPropagation(); mnToggle(n, e); } },
+        icon(info.icon), r[e].length > 1 ? h("span", { class: "rx-n", text: String(r[e].length) }) : null);
+    })) : null;
+    var quick = own ? null : h("span", { class: "hov-reacts mn-quick", role: "group", "aria-label": "סימון מהיר" }, HOVER_EMOJI.map(function (e) {
+      var on = (r[e] || []).indexOf(state.me) !== -1, info = CHAT_REACT[e];
+      return h("button", { type: "button", class: on ? "on" : null, title: info.label, "aria-label": info.label, "aria-pressed": on ? "true" : "false",
+        onclick: function (ev) { ev.stopPropagation(); mnToggle(n, e); } }, icon(info.icon));
+    }));
+    return [quick, pills ? h("div", { class: "mn-marks" }, pills) : null];
   }
   function marginEl(t, p) {
     if (!mnOk(t, p)) return null;
     var notes = (state.margins || []).filter(function (n) { return n.post === p.id; });
     var draft = ui.mnDraft && ui.mnDraft.post === p.id ? ui.mnDraft : null;
     if (!notes.length && !draft) return null;
@@ -35,14 +56,14 @@
           var del = n.by === state.me || isAdmin() ? h("button", { class: "mn-del", type: "button", title: "מחיקת ההערה", onclick: function (e) {
             var b = e.currentTarget;
             if (!b.classList.contains("sure")) { b.classList.add("sure"); b.textContent = "למחוק?"; setTimeout(function () { b.classList.remove("sure"); b.textContent = "מחיקה"; }, 3000); return; }
             state.margins = (state.margins || []).filter(function (x) { return x.id !== n.id; }); save(); renderMain(); toast("ההערה נמחקה");
           } }, "מחיקה") : null;
           return h("div", { class: "mn-note" },
-            h("div", { class: "mn-who" }, avatar(n.by), nameBtn(n.by), h("time", { text: "· " + ago(n.ts), title: fullWhen(n.ts) }), mnLike(n), del),
-            mnText(n.text));
+            h("div", { class: "mn-who" }, avatar(n.by), nameBtn(n.by), h("time", { text: "· " + ago(n.ts), title: fullWhen(n.ts) }), del),
+            mnText(n.text), mnMarks(n));
         }));
       }),
       draft ? mnComposer(p, draft) : null);
     setTimeout(mnLayout, 0); setTimeout(mnLayout, 450);
     return col;
   }
@@ -62,26 +83,38 @@
     return box;
   }
   function mnComposer(p, d) {
     var ta = h("textarea", { class: "mn-ta", rows: 3, maxlength: String(MN_MAX), placeholder: "מה המשפט הזה מעורר אצלך… (@ כדי לתייג)", "aria-label": "הערה בשוליים" });
     ta.value = d.text || "";
     var cnt = h("span");
-    function upd() { d.text = ta.value; cnt.textContent = "עוד " + (MN_MAX - ta.value.length) + " תווים · יופיע כאן בשוליים"; }
+    function upd() { d.text = ta.value; cnt.textContent = "עוד " + (MN_MAX - ta.value.length) + " תווים · יופיע כאן בשוליים · Enter להוספה · Shift+Enter לשורה חדשה"; }
     function add() {
       var v = ta.value.trim(); if (!v) { ta.focus(); return; }
       (state.margins = state.margins || []).push({ id: uid("m"), post: p.id, by: state.me, quote: d.quote, text: v.slice(0, MN_MAX), ts: Date.now() });
       ui.mnDraft = null; save(); renderMain(); toast("ההערה נוספה בשוליים");
     }
     ta.addEventListener("input", upd); upd();
+    // the tag list first, so its Enter (choosing a member) comes before ours and stops it
+    var tagList = mentionFor(ta, mentionPlace);
+    // Enter adds the note, as in the chat; Shift+Enter is a new line (Moshe 22.11.2026; was Ctrl+Enter). Not while a word is still being composed
     ta.addEventListener("keydown", function (e) {
       if (e.key === "Escape") { e.stopPropagation(); ui.mnDraft = null; renderMain(); }
-      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); }
+      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !e.defaultPrevented) { e.preventDefault(); add(); }
     });
-    setTimeout(function () { if (document.body.contains(ta) && document.activeElement !== ta) ta.focus(); }, 40);
+    // the cursor comes here once, when the note opens; a later drawing (a live update, a click elsewhere) does not pull it back from another box
+    // (Moshe 20.11.2026: "מתחילים להקליד והטקסט נכתב בשדה"): the page is often drawn again right after the note opens (the selection
+    // pill closing, a live update), and the new box lost the cursor. So the box takes it whenever no other place to write holds it, a few times
+    // over the first half second; a member who moved on to write elsewhere is never pulled back
+    function grab() {
+      if (!document.body.contains(ta) || document.activeElement === ta) return;
+      var a = document.activeElement, writing = a && a !== document.body && (a.tagName === "TEXTAREA" || a.tagName === "INPUT" || a.isContentEditable);
+      if (!d.focused || !writing) { ta.focus({ preventScroll: true }); var n = ta.value.length; try { ta.setSelectionRange(n, n); } catch (e) {} }
+    }
+    [30, 160, 420].forEach(function (ms) { setTimeout(grab, ms); }); setTimeout(function () { d.focused = true; }, 450);
     return h("div", { class: "mn-group mn-draft", "data-q": d.quote },
-      h("div", { class: "mn-head", text: "הערה קצרה על המשפט המסומן" }), h("div", { class: "ta-wrap" }, mentionFor(ta, mentionPlace), ta),
+      h("div", { class: "mn-head", text: "הערה קצרה על המשפט המסומן" }), h("div", { class: "ta-wrap" }, tagList, ta),
       h("div", { class: "mn-row" }, cnt, h("span", { class: "spacer" }),
         h("button", { class: "act", type: "button", onclick: function () { ui.mnDraft = null; renderMain(); } }, "ביטול"),
         h("button", { class: "act mn-add", type: "button", onclick: add }, "הוספה")));
   }
   // the sentence inside the message, across its formatting: a Range over its text nodes (the quotes and sources inside it are skipped), or null
   function mnFind(body, quote) {
@@ -111,14 +144,28 @@
     var marks = [];
     document.querySelectorAll(".mn-col.on").forEach(function (col) {
       var host = col.parentElement, body = host && host.querySelector(".body");
       if (!body) return;
       host.querySelectorAll(":scope > .mn-line").forEach(function (x) { x.remove(); });
       var hr = host.getBoundingClientRect(), cr = col.getBoundingClientRect(), last = -1e9;
-      col.querySelectorAll(":scope > .mn-group").forEach(function (g) {
+      // in the order of the words they stand on, not the order they were written in (a member's report, 20.11.2026: a note on an earlier
+      // sentence that was written later stood below the other one, far from its words); one whose words are not found goes last
+      var groups = [].slice.call(col.querySelectorAll(":scope > .mn-group")).map(function (g) {
         var r = mnFind(body, g.getAttribute("data-q")), rects = r ? r.getClientRects() : [];
+        return { g: g, r: r, rects: rects, y: rects.length ? rects[0].top : Infinity, x: rects.length ? rects[0].right : 0 };
+      }).sort(function (a, b) { return a.y - b.y || b.x - a.x; });
+      // only when the order really changed, and the box being written in keeps the cursor: moving a node takes the focus out of it
+    // (Moshe 20.11.2026: the note opened, and the cursor was gone half a second later)
+    var order = [].slice.call(col.querySelectorAll(":scope > .mn-group"));
+    if (groups.some(function (o, i) { return order[i] !== o.g; })) {
+      var act = document.activeElement, inCol = act && act !== document.body && col.contains(act), selS = inCol ? act.selectionStart : null, selE = inCol ? act.selectionEnd : null;
+      groups.forEach(function (o) { col.appendChild(o.g); });
+      if (inCol && document.activeElement !== act && act.isConnected) { act.focus({ preventScroll: true }); try { if (selS != null) act.setSelectionRange(selS, selE); } catch (e) {} }
+    }
+      groups.forEach(function (o) {
+        var g = o.g, r = o.r, rects = o.rects;
         var want = rects.length ? rects[0].top - hr.top - 6 : Math.max(0, last + 16);
         var top = Math.max(want, last + 16);
         g.style.top = top + "px";
         last = top + g.offsetHeight;
         if (!rects.length) return;
         marks.push(r);
@@ -136,36 +183,52 @@
     }
   }
   function mnHot(r) {
     if (!(window.CSS && CSS.highlights && window.Highlight)) return;
     if (r) CSS.highlights.set("mn-hot", new Highlight(r)); else CSS.highlights.delete("mn-hot");
   }
-  // selecting a sentence in an article or a long message offers "הערה בשוליים" just above it
+  // selecting a sentence in an article or a long message: one small bubble above it (Moshe 19.11.2026), "ציטוט" on its right and "הערה
+  // בשוליים" on its left, a thin line between them, a small point toward the words. Each does what it did. A short message keeps only
+  // "ציטוט" (01-core-switches: FLOAT_QUOTE), in the same look. The bubble goes as soon as the selection does
   function mnPillOff() { var p = document.getElementById("mn-pill"); if (p) p.remove(); }
+  // the selection a margin note may stand on, or null (01-core-switches asks too, so its lone "ציטוט" does not show under this bubble)
+  function mnTarget(sel) {
+    if (!state || !state.me || !sel || sel.isCollapsed || !sel.rangeCount) return null;
+    var el = function (n) { return n && (n.nodeType === 1 ? n : n.parentElement); };
+    var a = el(sel.anchorNode), b = a && a.closest(".body"), host = b && b.closest("[data-post]");
+    var f = el(sel.focusNode), txt = sel.toString().trim();
+    if (!host || !f || f.closest(".body") !== b || host.querySelector(".body") !== b || txt.length < 6 || txt.length > 600) return null;
+    var x = findPost(host.getAttribute("data-post")), p = x && x.t && x.t.posts.find(function (q) { return q.id === host.getAttribute("data-post"); });
+    if (!p || !mnOk(x.t, p)) return null;
+    return { x: x, p: p, txt: txt };
+  }
   document.addEventListener("mouseup", function (e) {
     if (e.target.closest && e.target.closest("#mn-pill")) return;
     setTimeout(function () {
       mnPillOff();
-      var sel = window.getSelection();
-      if (!state || !state.me || !sel || sel.isCollapsed || !sel.rangeCount) return;
-      var el = function (n) { return n && (n.nodeType === 1 ? n : n.parentElement); };
-      var a = el(sel.anchorNode), b = a && a.closest(".body"), host = b && b.closest("[data-post]");
-      var f = el(sel.focusNode), txt = sel.toString().trim();
-      if (!host || !f || f.closest(".body") !== b || host.querySelector(".body") !== b || txt.length < 6 || txt.length > 600) return;
-      var x = findPost(host.getAttribute("data-post")), p = x && x.t && x.t.posts.find(function (q) { return q.id === host.getAttribute("data-post"); });
-      if (!p || !mnOk(x.t, p)) return;
-      var rr = sel.getRangeAt(0).getBoundingClientRect();
-      var pill = h("div", { id: "mn-pill", class: "mn-pill", role: "toolbar" },
-        h("button", { type: "button", onmousedown: function (ev) { ev.preventDefault(); }, onclick: function () {
+      var sel = window.getSelection(), m = mnTarget(sel); if (!m) return;
+      var rr = sel.getRangeAt(0).getBoundingClientRect(), keep = function (ev) { ev.preventDefault(); };
+      var quote = FLOAT_QUOTE && myPref("floatQuote") && !!ui.thread;
+      var pill = h("div", { id: "mn-pill", class: "mn-pill sel-bubble", role: "toolbar", "aria-label": "מה לעשות בקטע שסימנת" },
+        quote ? h("button", { type: "button", onmousedown: keep, onclick: function () {
+          mnPillOff(); lastSel = m.txt.slice(0, 6000); startReply(m.x.t ? m.x.t.id : m.x.s.id, m.p, true);
+        } }, "ציטוט") : null,
+        quote ? h("span", { class: "sb-sep", "aria-hidden": "true" }) : null,
+        h("button", { type: "button", onmousedown: keep, onclick: function () {
           mnPillOff(); window.getSelection().removeAllRanges();
-          ui.mnDraft = { post: p.id, quote: txt, text: "" }; renderMain();
+          ui.mnDraft = { post: m.p.id, quote: m.txt, text: "" }; renderMain();
         } }, "הערה בשוליים"));
       document.body.appendChild(pill);
-      pill.style.top = Math.max(8, rr.top - 42) + "px";
+      pill.style.top = Math.max(8, rr.top - 46) + "px";
       pill.style.left = Math.max(8, rr.left + rr.width / 2 - pill.offsetWidth / 2) + "px";
-    }, 10);
+    }, 0);
+  });
+  // the selection cleared (a click elsewhere, Escape, the keyboard): the bubble goes with it
+  document.addEventListener("selectionchange", function () {
+    var s = window.getSelection(); if (s && !s.isCollapsed) return;
+    mnPillOff(); var q = document.querySelector(".lx-quote"); if (q) q.hidden = true;
   });
   document.addEventListener("scroll", mnPillOff, true);
   window.addEventListener("resize", function () { if (document.querySelector(".mn-col.on")) mnLayout(); });
 
   // ----- "מחשבה בתהליך" (Moshe 12.11.2026; posts.mood, update-98.sql): the writer may mark a message "עוד לא גמור אצלי" or "אני לא בטוח" -----
   var MOODS = { open: "עוד לא גמור אצלי", unsure: "אני לא בטוח" };
@@ -197,34 +260,58 @@
     if (!t || !p.mood || p.deleted || p.pending || p.author === state.me || !MOODS[p.mood]) return null;
     return h("div", { class: "mood-foot" }, p.mood === "open" ? "הכותב עוד חושב על זה · " : null,
       h("button", { type: "button", onclick: function () { startReply(t.id, p, false); } }, "לחשוב יחד"));
   }
 
   // ----- "איך זה נוגע בי" (Moshe 12.11.2026; posts.heart, update-98.sql): one personal line after the Torah, joined to it and set apart -----
+  // a one-time line of explanation (Moshe 15.11.2026): the first visit a member meets "שבעים פנים", "תיקו" or "איך זה נוגע בי", one quiet
+  // line says what it is. It stays for that visit, "הבנתי" closes it, and it is kept as seen in the member's own settings (all their computers)
+  var ONCE_HINT = {
+    faces: "שבעים פנים: כל תשובה היא פן אחד, זו לצד זו, בלי הכרעה. אפשר להצטרף לפן שמדבר אליך, או להוסיף פן משלך.",
+    heart: "איך זה נוגע בי: שורה אישית שהכותב הוסיף אחרי דברי התורה, מה הדברים עושים לו. אפשר להוסיף כזו גם להודעה שלך."
+  };
+  function onceHint(key) {
+    if (!state.me || !ONCE_HINT[key]) return null;
+    ui.hintNow = ui.hintNow || {};
+    // seen: in the member's settings, or in this browser (a new visit first shows the browser's copy, which may be older than the settings)
+    var pr = prefsOf(state.me), lk = "ladaat:hint:" + state.me + ":" + key, seen = pr.hints && pr.hints[key];
+    if (!seen) try { seen = !!localStorage.getItem(lk); } catch (e) {}
+    if (ui.hintNow[key] === false || (seen && !ui.hintNow[key])) return null;
+    if (!seen) { ui.hintNow[key] = true; (pr.hints = pr.hints || {})[key] = Date.now(); saveSoon(); try { localStorage.setItem(lk, "1"); } catch (e) {} }
+    return h("p", { class: "once-hint", role: "note" }, h("span", { text: ONCE_HINT[key] }),
+      h("button", { class: "act", type: "button", onclick: function () { ui.hintNow[key] = false; renderMain(); } }, "הבנתי"));
+  }
   function heartEl(t, p) {
     if (!t || p.deleted || p.pending) return null;
     var mine = p.author === state.me, opener = t.posts[0] === p;
+    if (ui.heartEdit !== p.id && ui.heartVal && ui.heartVal.id === p.id) ui.heartVal = null;   // closed some other way: the next opening starts fresh
     if (ui.heartEdit === p.id && mine) {
-      var inp = h("input", { class: "heart-in", type: "text", maxlength: "240", "aria-label": "איך זה נוגע בי", placeholder: "שורה אחת: איך זה נוגע בך…" });
-      inp.value = p.heart || "";
+      // what is typed stays while the page is drawn again (ui.heartVal), and the cursor comes here only when the line opens
+      var hv = ui.heartVal && ui.heartVal.id === p.id ? ui.heartVal : (ui.heartVal = { id: p.id, v: p.heart || "", fresh: true });
+      var inp = h("input", { class: "heart-in", type: "text", maxlength: "240", "aria-label": "איך זה נוגע בי", placeholder: "שורה אחת: איך זה נוגע בך…", oninput: function () { hv.v = inp.value; } });
+      inp.value = hv.v;
       var done = function (keep) {
+        var fx = findPost(p.id), now = fx && fx.list && fx.list.find(function (q) { return q.id === p.id; });
+        if (now) p = now;   // the message as it is now: the page may have been drawn again from new data meanwhile
         if (keep) { var v = inp.value.trim(); if (v) p.heart = v.slice(0, 240); else delete p.heart; save(); }
-        ui.heartEdit = null; renderMain();
+        ui.heartEdit = null; ui.heartVal = null; renderMain();
       };
       inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); done(true); } if (e.key === "Escape") { e.stopPropagation(); done(false); } });
-      setTimeout(function () { if (document.body.contains(inp)) inp.focus(); }, 30);
+      if (hv.fresh) { hv.fresh = false; setTimeout(function () { if (document.body.contains(inp)) inp.focus(); }, 30); }
       return h("div", { class: "heart-line" }, h("div", { class: "heart-rule" }), h("div", { class: "heart-lbl", text: "איך זה נוגע בי" }), inp,
         h("div", { class: "heart-row" }, h("span", { text: "רשות, לא חובה · עד 240 תווים" }), h("span", { class: "spacer" }),
           h("button", { class: "act", type: "button", onclick: function () { done(false); } }, "ביטול"),
           h("button", { class: "act", type: "button", style: "color:var(--accent)", onclick: function () { done(true); } }, "שמירה")));
     }
-    if (p.heart) return h("div", { class: "heart-line" }, h("div", { class: "heart-rule" }),
+    if (p.heart) return h("div", { class: "heart-line" }, h("div", { class: "heart-rule" }), onceHint("heart"),
       h("div", { class: "heart-lbl" }, "איך זה נוגע בי",
         mine ? h("button", { class: "heart-edit", type: "button", onclick: function () { ui.heartEdit = p.id; renderMain(); } }, "עריכה") : null),
       h("p", { text: p.heart }));
-    if (mine && opener && p.author !== AI) return h("button", { class: "heart-add", type: "button", onclick: function () { ui.heartEdit = p.id; renderMain(); } }, "＋ איך זה נוגע בי");
+    // the opening message always offers it; a reply the member just sent offers it once, with a soft light (Moshe 15.11.2026)
+    var invite = mine && !opener && ui.heartInvite === p.id;
+    if (mine && (opener || invite) && p.author !== AI) return h("button", { class: "heart-add" + (invite ? " heart-invite" : ""), type: "button", onclick: function () { ui.heartInvite = null; ui.heartEdit = p.id; renderMain(); } }, "＋ איך זה נוגע בי");
     return null;
   }
   // in the new-writing form: a quiet link that opens one line
   function heartField(key) {
     ui.heartOpen = ui.heartOpen || {}; ui.heartDraft = ui.heartDraft || {};
     var box = h("div", { class: "heart-field" });
@@ -247,61 +334,38 @@
     var faces = posts.filter(function (p) { return p !== opener && !p.deleted && (!p.replyTo || p.replyTo === opener.id); });
     var isFace = {}; faces.forEach(function (f) { isFace[f.id] = true; });
     var rest = posts.filter(function (p) { return p !== opener && !isFace[p.id] && !p.deleted; }).sort(function (a, b) { return a.ts - b.ts; });
     var nf = faces.length;
     function faceEl(p) {
       var n = ((p.reactions || {})["❤️"] || []).length, joined = ((p.reactions || {})["❤️"] || []).indexOf(state.me) !== -1, mine = p.author === state.me;
-      return h("div", { class: "face" + freshPost(p.id), id: "post-" + p.id, "data-post": p.id },
+      return h("div", { class: "face" + freshPost(p.id, p.ts), id: "post-" + p.id, "data-post": p.id },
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
+      onceHint("faces"),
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
 
-  // ----- "תיקו" (Moshe 12.11.2026; threads.teiku, update-98.sql): the opener may seal the discussion as a question left open -----
-  // off for now (Moshe 12.11.2026, "להוריד לבינתיים"): nothing of it shows, not in the ⋯ menu, not at the end, not in the list; true brings it back
-  var TEIKU = false;
-  function teikuEl(s, t) {
-    if (!TEIKU) return null;
-    var can = t.author === state.me || isAdmin();
-    if (!t.teiku && ui.teikuDraft === t.id && can) {
-      var inp = h("input", { type: "text", maxlength: "400", "aria-label": "מה נשאר פתוח", placeholder: "מה נשאר פתוח? שורה אחת (לא חובה)" });
-      var seal = function () { t.teiku = { q: inp.value.trim().slice(0, 400), by: state.me, at: Date.now() }; ui.teikuDraft = null; save(); renderMain(); toast("הדיון נחתם בתיקו"); };
-      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); seal(); } if (e.key === "Escape") { e.stopPropagation(); ui.teikuDraft = null; renderMain(); } });
-      return h("div", { class: "teiku-form" }, h("div", { class: "teiku-w" }, h("span", { class: "teiku-t", text: "תיקו" })), inp,
-        h("div", { class: "heart-row", style: "justify-content:center" },
-          h("button", { class: "act", type: "button", onclick: function () { ui.teikuDraft = null; renderMain(); } }, "ביטול"),
-          h("button", { class: "act", type: "button", style: "color:var(--accent)", onclick: seal }, "חתימה בתיקו")));
-    }
-    if (!t.teiku) return null;
-    var k = t.teiku, by = k.by || t.author;
-    return h("div", { class: "teiku", role: "note", "aria-label": "תיקו: השאלה נשארת פתוחה" },
-      h("div", { class: "teiku-w" }, h("span", { class: "teiku-t", text: "תיקו" })),
-      h("div", { class: "teiku-q", text: k.q ? "השאלה נשארת פתוחה: " + k.q : "השאלה נשארת פתוחה." }),
-      h("div", { class: "teiku-m" }, "נחתם בתיקו בידי " + user(by).name + (k.at && !isNaN(new Date(k.at)) ? " · " + hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(new Date(k.at)) : "") + " · אפשר עדיין להוסיף",
-        can ? [" · ", h("button", { type: "button", onclick: function () { delete t.teiku; save(); renderMain(); toast("התיקו נפתח"); } }, "פתיחת התיקו")] : null));
-  }
-
   // ----- the discussions this member may read, light: for "מה זה מזכיר" and "נדודים" (thread_corpus, update-98.sql; the sample site: its own) -----
   function corpusNow() {
     if (LIVE && window.LADAAT_DB.corpus) return window.LADAAT_DB.corpus().catch(function () { return corpusLocal(); });
     return Promise.resolve(corpusLocal());
   }
   function corpusLocal() {
@@ -318,13 +382,16 @@
     if (x && space(x.spaceId)) { go(x.spaceId, x.id); return; }
     location.hash = "#t-" + c.id;   // an older discussion is read first (openFromHash)
   }
 
   // ----- "נדודים" (Moshe 12.11.2026): a quiet button that takes the member to a random old discussion -----
   function wanderBtn() {
-    return h("button", { class: "wander-btn", type: "button", title: "לדיון ישן, באקראי", onclick: wander }, icon("wander"), "נדודים");
+    var w = h("button", { class: "wander-btn", type: "button", title: "לדיון ישן, באקראי", onclick: wander }, icon("wander"), "נדודים");
+    // "אחרונות", the first of its three looks (RECENT_LOOK 1, 14-members-profile-publish: recentBtn): a quiet link of the same family, beside it
+    var s = ui.space && space(ui.space);
+    return FORUM_RECENT && RECENT_LOOK === 1 && s && s.kind === "forum" ? [recentBtn(s, 1), w] : w;
   }
   function wander() {
     corpusNow().then(function (all) {
       var cur = ui.thread, seen = ui.wanderSeen = ui.wanderSeen || [];
       var ok = function (c, days) { return c.id !== cur && c.n >= 2 && Date.now() - (c.last || c.ts) > days * DAY && seen.indexOf(c.id) === -1; };
       var pool = all.filter(function (c) { return ok(c, 30); });
@@ -449,40 +516,46 @@
     var db = window.LADAAT_DB;
     if (!db || !db.client) return Promise.resolve([]);
     return db.client.rpc("related_threads", { t: t.id }).then(function (r) {
       if (r.error) return [];
       return (r.data || []).filter(function (x) { return x && x.id && x.note; }).map(function (x) {
         var tt = Date.parse(x.created_at) || 0, last = Date.parse(x.last_at) || tt;
-        return { c: { id: x.id, spaceId: x.space_id, title: x.title || "", ts: tt, last: last, n: x.n || 0 }, why: x.note, ai: true };
+        return { c: { id: x.id, spaceId: x.space_id, title: x.title || "", ts: tt, last: last, n: x.n > 0 ? x.n : 0 }, why: x.note, ai: true };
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
-      box.replaceChildren(ornRule(), h("div", { class: "remind-h", text: "דיונים קרובים" }),
+      // replaceChildren is the browser's own and writes a null as the word "null" (h() skips it): the parts go through a filter first
+      box.replaceChildren.apply(box, [ornRule(), h("div", { class: "remind-h", text: "דיונים קרובים" }),
         h("div", { class: "remind-g" }, items.map(function (r) {
           return h("button", { class: "remind-i", type: "button", onclick: function () { ui.wandered = null; openCorpusThread(r.c); } },
             h("div", { class: "remind-t", text: r.c.title }),
             r.why ? h("div", { class: "remind-why", title: r.ai ? "התוכן נוצר על ידי AI" : null, text: r.ai ? r.why : "גם כאן: " + r.why }) : null,
-            h("div", { class: "remind-d", text: hebFmt({ month: "long", year: "numeric" }).format(r.c.last || r.c.ts) + " · " + (r.c.n === 1 ? "הודעה אחת" : r.c.n + " הודעות") }));
+            // when and how many: each only when it is known (the server may leave the count out, and "0 הודעות" said something untrue)
+            (function (d, n) { var bits = [d ? hebFmt({ month: "long", year: "numeric" }).format(d) : "", n > 0 ? (n === 1 ? "הודעה אחת" : n + " הודעות") : ""].filter(Boolean);
+              return bits.length ? h("div", { class: "remind-d", text: bits.join(" · ") }) : null; })(r.c.last || r.c.ts, r.c.n));
         })),
-        anyAi ? aiNote() : null);
+        anyAi ? aiNote() : null].filter(Boolean));
     }
     var hit = ui.relCache[t.id];
     if (hit && Date.now() - hit.at < 600000) { paint(hit.items); return box; }
     if (LIVE) {
-      relatedLive(t).then(function (items) {
-        ui.relCache[t.id] = { at: Date.now(), items: items };
-        if (document.body.contains(box)) paint(items);
+      // one question to the server at a time: the page is drawn many times while the answer is on its way, and each drawing waits for the same one
+      ui.relAsk = ui.relAsk || {};
+      var ask = ui.relAsk[t.id] = ui.relAsk[t.id] || relatedLive(t).then(function (items) {
+        ui.relCache[t.id] = { at: Date.now(), items: items }; delete ui.relAsk[t.id];
+        return items;
       });
+      ask.then(function (items) { if (document.body.contains(box)) paint(items); });
       return box;
     }
     corpusNow().then(function (all) {
       var items = relFor(t.id, all);
       ui.relCache[t.id] = { at: Date.now(), items: items };
       if (document.body.contains(box)) paint(items);
