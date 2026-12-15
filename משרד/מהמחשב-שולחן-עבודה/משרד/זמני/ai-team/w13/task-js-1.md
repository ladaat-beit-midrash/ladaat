Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/src/js/01-core-switches.js b/site/src/js/01-core-switches.js
index a47d046..ac75d62 100644
--- a/site/src/js/01-core-switches.js
+++ b/site/src/js/01-core-switches.js
@@ -334,7 +334,9 @@
     document.body.appendChild(card);
     var showT = 0, hideT = 0, cur = null, peekMem = {};
+    // above the source, the card sits right on it by its own height (Yossi 13.12.2026: "אי אפשר לעבור בריחוף מזה לחלונית שצפה"): it was put
+    // 198 px up whatever its height, and a short card left a gap the pointer could not cross before it closed. Placed again when its text comes
     function place(el) {
-      var r = el.getBoundingClientRect(), top = r.bottom + 8;
-      if (top + 190 > window.innerHeight) top = Math.max(8, r.top - 198);
+      var r = el.getBoundingClientRect(), top = r.bottom + 8, ch = card.offsetHeight || 190;
+      if (top + ch > window.innerHeight) top = Math.max(8, r.top - ch - 8);
       card.style.top = top + "px"; card.style.left = Math.max(12, Math.min(window.innerWidth - 372, r.left + r.width / 2 - 180)) + "px";
     }
@@ -345,4 +347,5 @@
         h("p", { class: err ? "peek-err" : null, text: text })].concat(err ? [] : [h("span", { class: "peek-credit", text: LIB_CREDIT })])
         .concat(cur && cur.classList.contains("auto-ref") && typeof otzButton === "function" ? [h("div", { class: "row end" }, otzButton(ref, null, function () { return card; }))] : []).filter(Boolean));
+      if (cur && !card.hidden) place(cur);
     }
     // the card stays while the pointer is on it, so its button can be pressed
@@ -362,5 +365,5 @@
       }).catch(function (e) { if (cur === el) fill(ref, e && e.none ? "המקור הזה לא נמצא בספרייה." : "הספרייה לא זמינה כרגע.", true); });
     }
-    function hide() { clearTimeout(showT); hideT = setTimeout(function () { card.hidden = true; cur = null; }, 120); }
+    function hide() { clearTimeout(showT); hideT = setTimeout(function () { card.hidden = true; cur = null; }, 300); }   // time to reach the card
     document.addEventListener("mouseover", function (e) {
       var el = e.target.closest && e.target.closest(".auto-ref, .src .ref-link");
diff --git a/site/src/js/03a-state.js b/site/src/js/03a-state.js
index 7bf7f5d..7379ffd 100644
--- a/site/src/js/03a-state.js
+++ b/site/src/js/03a-state.js
@@ -81,5 +81,7 @@
     var me = state.me; state.drafts = state.drafts || {};
     var cur = state.drafts[me] = state.drafts[me] || {}, adopted = [];
-    if (draftsBase) {
+    // "לא לשמור כאן": this browser holds only part of the drafts (draftsToKeep), so what is missing there is not "deleted in another tab";
+    // reading it as such would delete the member's draft here and on the server. The tabs then do not merge each other's drafts
+    if (draftsBase && !draftsNoKeep()) {
       var other = null;
       try { var l = JSON.parse(lsGet(KEY + ":local:" + me) || "null"); other = l && l.drafts ? (l.drafts[me] || {}) : null; } catch (e) { other = null; }
@@ -95,7 +97,25 @@
   function saveLocal() {
     if (!state.me) return;
-    try { draftsTabMerge(); lsSet(KEY + ":local:" + state.me, JSON.stringify({ drafts: state.drafts, aiChats: state.aiChats })); } catch (e) {}
+    try { draftsTabMerge(); lsSet(KEY + ":local:" + state.me, JSON.stringify({ drafts: draftsToKeep(), aiChats: state.aiChats })); } catch (e) {}
+    if (draftsNoKeep()) try { lsSet(draftsShadowKey(), null); } catch (e) {}
     draftsSyncSoon();
   }
+  // "לא לשמור כאן" (Moshe 6.12.2026): a draft of the member's own stays in this browser only until the server holds it, and then it is
+  // removed from here (it lives on in the page and on the server); a shared draft that others wrote in is not written here at all; and
+  // the shadow of what the server holds lives in this page only. The other ways keep everything here, as before
+  function draftsNoKeep() { return LIVE && window.LADAAT_DB && window.LADAAT_DB.offlineMode && window.LADAAT_DB.offlineMode() === "off"; }
+  function draftsToKeep() {
+    if (!draftsNoKeep()) return state.drafts;
+    var me = state.me, cur = (state.drafts || {})[me] || {}, sh = draftsShadow(), keep = {}, shared = {};
+    // the boxes of a shared draft opened for writing: its title, body and meta, by the key they share ("nt-meta-<k>" with sd)
+    Object.keys(cur).forEach(function (k) { var m = /^nt-meta-(.+)$/.exec(k); if (m) { try { if ((JSON.parse(cur[k] || "{}") || {}).sd) shared[m[1]] = 1; } catch (e) {} } });
+    Object.keys(cur).forEach(function (k) {
+      var g = /^nt-(?:title|body|meta)-(.+)$/.exec(k);
+      if (g && shared[g[1]]) return;                                   // a shared draft: never here
+      if (sh[k] && sh[k].v === cur[k]) return;                         // the server holds it: not here any more
+      keep[k] = cur[k];
+    });
+    var out = {}; out[me] = keep; return out;
+  }
   function loadLocal() {
     try { var l = JSON.parse(lsGet(KEY + ":local:" + state.me) || "null"); if (l) { state.drafts = l.drafts || {}; state.aiChats = l.aiChats || {}; } } catch (e) {}
@@ -121,6 +141,10 @@
   // here and not sent yet stays, and goes out. A deleted draft is sent as null, so it is gone on the other computer too.
   function draftsShadowKey() { return KEY + ":drafts-sync:" + state.me; }
-  function draftsShadow() { try { return JSON.parse(lsGet(draftsShadowKey()) || "{}") || {}; } catch (e) { return {}; } }
-  function draftsShadowSave(sh) { try { lsSet(draftsShadowKey(), JSON.stringify(sh)); } catch (e) {} }
+  // a new way of this browser (site/db.js offlineMode): the drafts are written again under it, so "לא לשמור כאן" takes them out at once
+  window.addEventListener("ladaat-offline-mode", function () { if (state.me) saveLocal(); });
+  var draftsShadowMem = null;   // "לא לשמור כאן": the shadow in this page only
+  // (on the way to "לא לשמור כאן" the shadow still kept here is taken into the page first, so what the server already holds is known)
+  function draftsShadow() { if (draftsNoKeep()) { if (!draftsShadowMem) try { draftsShadowMem = JSON.parse(lsGet(draftsShadowKey()) || "{}") || {}; } catch (e) { draftsShadowMem = {}; } return draftsShadowMem; } try { return JSON.parse(lsGet(draftsShadowKey()) || "{}") || {}; } catch (e) { return {}; } }
+  function draftsShadowSave(sh) { if (draftsNoKeep()) { draftsShadowMem = sh; return; } try { lsSet(draftsShadowKey(), JSON.stringify(sh)); } catch (e) {} }
   function draftsSyncSoon() {
     if (!LIVE || !state.me || !window.LADAAT_DB || !window.LADAAT_DB.draftsPush || !draftsMerge.done) return;
@@ -134,4 +158,6 @@
         if (!ok || state.me !== me) return;
         var s2 = draftsShadow(); rows.forEach(function (x) { s2[x.key] = { v: x.value, at: x.at }; }); draftsShadowSave(s2);
+        // "לא לשמור כאן": what the server took leaves this browser at once
+        if (draftsNoKeep()) try { lsSet(KEY + ":local:" + me, JSON.stringify({ drafts: draftsToKeep(), aiChats: state.aiChats })); } catch (e) {}
       }, function () {});
     }, 2000);
@@ -160,5 +186,5 @@
         draftsShadowSave(sh);
         draftsMerge.done = true;
-        if (changed) { ui.drafts = cur; saveLocal(); if (typeof render === "function") render(); } else draftsSyncSoon();
+        if (changed) { ui.drafts = cur; saveLocal(); if (typeof render === "function") render(); } else if (draftsNoKeep()) saveLocal(); else draftsSyncSoon();   // "לא לשמור כאן": what the server holds leaves this browser now
       }, function () { if (tries < 5) draftsMerge(tries + 1); });
     }, tries ? 2000 : 1200);
@@ -381,5 +407,8 @@
       .replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, "$1").replace(/\{-([^{}\n]+)-\}|\{\+([^{}\n]+)\+\}/g, "$1$2").replace(/\*\*(\*[^*\n]+\*|[^*\n]+)\*\*/g, "$1").replace(/__([^_\n]+)__/g, "$1").replace(/(?<![*\w])\*([^*\n]+)\*(?![*\w])/g, "$1");
   }
-  function snippet(text, n) { text = godName(plain(text)).replace(/\s+/g, " ").trim(); return text.length > n ? text.slice(0, n) + "…" : text; }
+  // a preview (a list's "הודעה אחרונה", a notification, the home page) shows a spoiler as the word "ספוילר", never its words (6.12.2026: they
+  // stood in plain sight there). plain() keeps them: search, copying and the AI's reading still have the whole text
+  function plainShow(t) { return plain(String(t == null ? "" : t).replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, " ספוילר ")).replace(/[ \t]{2,}/g, " "); }
+  function snippet(text, n) { text = godName(plainShow(text)).replace(/\s+/g, " ").trim(); return text.length > n ? text.slice(0, n) + "…" : text; }
   // "שמירת שם ה׳" (Moshe 15.11.2026, from a member's request): what the site SHOWS of a message or a source writes the Name as people write it
   // on paper that may be thrown away. What is stored does not change (editing shows the words as written, search finds them).
@@ -534,4 +563,7 @@
   var NQ_RE = /[֑-ֽ֯ׄ-׆]/;
   function bodyEl(text, cls) {
+    // a run of spaces (a pasted text's double spaces, its non-breaking ones) is drawn as one: the body keeps every space (pre-wrap), and a
+    // justified line opened wide holes and seemed stuck to one side (Yossi 10.12.2026, "שבירה הטקסט נתקע בצד"). What is stored is not touched
+    text = String(text == null ? "" : text).replace(/[  ]{2,}/g, " ").replace(/ /g, " ");
     cls = (cls || "body") + (NQ_RE.test(String(text)) ? " nq" : "");
     var parts = spoilParts(text);
diff --git a/site/src/js/03b-content-sources-profiles.js b/site/src/js/03b-content-sources-profiles.js
index 6e290ef..525e9b2 100644
--- a/site/src/js/03b-content-sources-profiles.js
+++ b/site/src/js/03b-content-sources-profiles.js
@@ -3,4 +3,23 @@
   // שורה", a standing line for the whole site). Shift+Enter already is. A rich box (28-editor) gets Shift+Enter, so its own new line
   // is made; a plain textarea gets the line put in here. True when it handled the key
+  // "Enter יורד שורה, ו-Ctrl+Enter שולח": a member's own switch, off by default (Moshe 6.12.2026: "כן, תוסיף", from אברהם ברוורמן's request).
+  // When it is on, the two keys change places in every box where Enter sends, before the box's own handler sees them: Enter makes a new
+  // line (the rich editor gets Shift+Enter, so its own new line is made), and Ctrl+Enter reaches the box as a plain Enter, so the box sends
+  // as it always does. Boxes where Enter is already a new line (a new writing, an edit in the forum) are not in the list. An open list of
+  // members to tag keeps its Enter (choosing a name)
+  var ENTER_SENDS = "form.composer:not(.new-card) [data-fk], .mn-ta, .mn-rta, [id^='ai-ask-'], [id^='aireq-'], .ofm-compose textarea, #bf-line, .edit-box:not(.full) textarea, .edit-box:not(.full) .rich-ta";
+  document.addEventListener("keydown", function (e) {
+    if (e.key !== "Enter" || e.__swap || e.isComposing || e.shiftKey || e.altKey || !myPref("enterLine")) return;
+    var t = e.target, box = t && t.closest && t.closest(ENTER_SENDS);
+    if (!box || document.querySelector(".mention-pop:not([hidden]) button")) return;
+    e.preventDefault(); e.stopImmediatePropagation();
+    if (e.ctrlKey || e.metaKey) {
+      var send = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true });
+      send.__swap = true; t.dispatchEvent(send); return;
+    }
+    if (typeof t.setRangeText === "function") { t.setRangeText(String.fromCharCode(10), t.selectionStart, t.selectionEnd, "end"); t.dispatchEvent(new Event("input", { bubbles: true })); return; }
+    var nl = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", shiftKey: true, bubbles: true, cancelable: true });
+    nl.__swap = true; t.dispatchEvent(nl);
+  }, true);
   function ctrlEnterLine(e, box) {
     if (e.key !== "Enter" || e.isComposing || e.shiftKey || e.altKey || !(e.ctrlKey || e.metaKey)) return false;
@@ -553,5 +572,8 @@
       ta.addEventListener("input", function () { ed.text = ta.value; });
       var at0 = findPost(p.id) || {}, inForum = !!at0.t;
-      var endEdit = function () { ui.editing = null; ui.editDraft = null; ui.pollEd = null; };
+      // the message's files while it is edited (Yossi 8.12.2026: "בעריכת הודעה אי אפשר להעלות או למחוק קבצים"): its files are the box's own
+      // list from the start, as in a new message (ui.att), so one can be taken off (✕) or another added; "שמירה" keeps the list as it is then
+      var attKey = "edit-" + p.id; if (!ed.attInit) { ui.att[attKey] = (p.files || []).slice(); ed.attInit = true; }
+      var endEdit = function () { ui.editing = null; ui.editDraft = null; ui.pollEd = null; delete ui.att[attKey]; };
       // the opening post of a thread opens the same full form as a new thread: title, types, tags (and the summary of an article).
       // Only the thread's author or an admin may rename it (the database holds the same rule: guard_thread, update-1.sql)
@@ -572,6 +594,7 @@
       // a discussion becomes married only when it is opened; later only the management may mark it (update-59.sql)
       var tagBox = opener && FEATURES.tags ? h("div", { class: "field", style: "font-weight:600" }, "תגיות", h("div", { class: "tagbar" }, shownTags().filter(function (c) { return isAdmin() || !(state.tagMarried || {})[c] || (th.tags || []).indexOf(c) !== -1; }).map(function (c) {
-        return h("label", { class: "tag-btn", style: "display:inline-flex;gap:4px;align-items:center" },
-          h("input", { type: "checkbox", value: c, checked: (ed.tags || th.tags || []).indexOf(c) !== -1 }), c);
+        var on = (ed.tags || th.tags || []).indexOf(c) !== -1;   // "on" beside :has(), for a browser without it (14, Yossi 8.12.2026)
+        return h("label", { class: "tag-btn" + (on ? " on" : ""), style: "display:inline-flex;gap:4px;align-items:center" },
+          h("input", { type: "checkbox", value: c, checked: on, onchange: function (e) { e.target.parentNode.classList.toggle("on", e.target.checked); } }), c);
       }))) : null;
       if (tagBox) tagBox.addEventListener("change", function () { ed.tags = [].slice.call(tagBox.querySelectorAll("input:checked")).map(function (i) { return i.value; }); });
@@ -582,5 +605,8 @@
         var cur = findPost(p.id), cp = cur && cur.list.find(function (q) { return q.id === p.id; });
         if (cp) { p = cp; if (cur.t) th = cur.t; }
-        var v = ta.value.trim(); if (!v && !p.poll) return;
+        var v = ta.value.trim(), nf = ui.att[attKey] || [];
+        if (attBusy(attKey)) return;
+        if (!v && !p.poll && !nf.length) return;
+        if (JSON.stringify(nf) !== JSON.stringify(p.files || [])) { if (nf.length) p.files = nf.slice(); else delete p.files; p.edited = Date.now(); }
         if (pollEd) {
           var np = pollEd.read(); if (np === false) return;
@@ -622,8 +648,8 @@
       if (ed.fresh) { ed.fresh = false; setTimeout(function () { if (ta.isConnected) ta.focus(); }, 0); }
       var pv = ta.rich ? null : previewBox(ta);
-      return h("div", { class: "edit-box" + (inForum ? " full" : "") }, flavBox, titleIn, absIn, fmtBar("edit-" + p.id), h("div", { class: "ta-wrap" }, mentionFor(ta, at0.s), ta), pv ? pv.box : null, pollEd ? pollEd.el : null, pollNote, tagBox, h("div", { class: "row" },
+      return h("div", { class: "edit-box" + (inForum ? " full" : "") }, flavBox, titleIn, absIn, fmtBar("edit-" + p.id), h("div", { class: "ta-wrap" }, mentionFor(ta, at0.s), ta), attChips(attKey), pv ? pv.box : null, pollEd ? pollEd.el : null, pollNote, tagBox, h("div", { class: "row" },
         h("button", { class: "btn btn-main sm", type: "button", onclick: done }, "שמירה"),
         h("button", { class: "btn quiet sm", type: "button", onclick: function () { endEdit(); renderMain(); } }, "ביטול"),
-        pv ? pv.btn : null, h("span", { class: "spacer" }),
+        attachBtn(attKey), pv ? pv.btn : null, h("span", { class: "spacer" }),
         // the keys are in "מדריך לאתר" only (Moshe 24.11.2026, the site review, item 24)
         null));
@@ -799,5 +825,5 @@
   // a switch off by default (Moshe 6.12.2026, פנייה d0f19209, on "זמן קריאה משוער במאמרים": "שברירת מחדל המתג יהיה כבוי"): on only for a member
   // who turned it on himself (prefs.on). Every other switch stays on until the member turns it off (prefs.off)
-  var PREF_OFF_FIRST = { readTime: 1 };
+  var PREF_OFF_FIRST = { readTime: 1, enterLine: 1 };
   function myPref(key) {
     var p = PERSONAL_SETTINGS && state && state.me && state.prefs && state.prefs[state.me];
@@ -824,4 +850,16 @@
   // the member's business card: fine coated card stock in the site's blue, a faint grain, the name and "לדעת" pressed into it
   var BIO_ON_CARD = 48;
+  // a member's address with two quiet words beside it (Yossi 8.12.2026; Moshe chose it 13.12): "כתיבה ב-Gmail" opens Gmail's own writing
+  // window in a new tab with the address in it (a click on the address opened the computer's mail program, and most have none), and
+  // "העתקת הכתובת" copies it. The address itself stays a mailto link for whoever has a mail program
+  function mailWays(email) {
+    return h("span", { class: "mail-ways" },
+      h("a", { href: "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(email), target: "_blank", rel: "noopener noreferrer" }, "כתיבה ב-Gmail"),
+      h("button", { type: "button", onclick: function (e) { e.preventDefault(); e.stopPropagation();
+        var ok = function () { toast("הכתובת הועתקה"); };
+        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(email).then(ok, function () { toast("לא הצלחתי להעתיק. הכתובת: " + email); });
+        else toast("הכתובת: " + email);
+      } }, "העתקת הכתובת"));
+  }
   function memberCard(id) {
     var u = user(id);
@@ -836,5 +874,5 @@
       u.bio && u.bio.length <= BIO_ON_CARD ? h("p", { class: "mcard-bio", title: u.bio, text: u.bio }) : null,
       h("div", { class: "mcard-foot" },
-        u.email && !prefsOf(id).hideMail ? h("a", { class: "mcard-mail", href: "mailto:" + u.email, dir: "ltr", text: u.email }) : h("span")),
+        u.email && !prefsOf(id).hideMail ? h("span", { class: "mcard-mail-row" }, h("a", { class: "mcard-mail", href: "mailto:" + u.email, dir: "ltr", text: u.email }), mailWays(u.email)) : h("span")),
       h("span", { class: "mcard-sheen", "aria-hidden": "true" }));
     var card = h("div", { class: "mcard", role: "group", "aria-label": "כרטיס הביקור של " + u.name }, face);
@@ -944,4 +982,16 @@
     ONLINE = {}; (ids || []).forEach(function (i) { ONLINE[i] = true; });
     Array.prototype.forEach.call(document.querySelectorAll("[data-pres]"), function (el) { el.classList.toggle("on", isHere(el.getAttribute("data-pres"))); });
+    onlinePaint();
+  }
+  // how many other members are on the site now, beside "חברי בית המדרש" (Yossi 5.12.2026; Moshe chose "ב": a thin gold ring and the number):
+  // not the member himself, not עוזר AI and not the test account; drawn in place as the presence changes, and nothing when nobody else is here
+  function onlineCount() {
+    return state.users.filter(function (u) { return ONLINE[u.id] && u.id !== state.me && u.id !== AI && u.id !== TEST_ACCOUNT && !u.removed; }).length;
+  }
+  function onlineEl() { var n = onlineCount(); return h("span", { class: "ct ct-online", hidden: n ? null : "hidden", title: onlineTitle(n) }, h("i", { "aria-hidden": "true" }), h("span", { text: n ? String(n) : "" })); }
+  function onlineTitle(n) { return n === 1 ? "חבר אחד באתר עכשיו" : n + " חברים באתר עכשיו"; }
+  function onlinePaint() {
+    var n = onlineCount();
+    Array.prototype.forEach.call(document.querySelectorAll(".ct-online"), function (el) { el.hidden = !n; el.title = onlineTitle(n); el.lastChild.textContent = n ? String(n) : ""; });
   }
   function dmWith(id, prefill, toDock) {

```
