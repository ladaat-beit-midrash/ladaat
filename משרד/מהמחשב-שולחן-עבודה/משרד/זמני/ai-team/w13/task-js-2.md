Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/src/js/04-utils-dom.js b/site/src/js/04-utils-dom.js
index d3d0a5b..477adb1 100644
--- a/site/src/js/04-utils-dom.js
+++ b/site/src/js/04-utils-dom.js
@@ -100,2 +100,8 @@
   }
 
+  // no red spelling marks under the words in a writing box (Yossi 8.12.2026, in a private chat: "שגיאה שמסמנת את הכל באדום"): a browser
+  // without a Hebrew dictionary underlines every Hebrew word. Every textarea and editable box on the site, unless it says otherwise
+  document.addEventListener("focusin", function (e) {
+    var t = e.target; if (!t || !t.getAttribute || t.hasAttribute("spellcheck")) return;
+    if (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && /^(text|search|)$/.test(t.type || "")) || t.isContentEditable) t.setAttribute("spellcheck", "false");
+  }, true);
diff --git a/site/src/js/05-render-top.js b/site/src/js/05-render-top.js
index 002d973..1d9193a 100644
--- a/site/src/js/05-render-top.js
+++ b/site/src/js/05-render-top.js
@@ -14,4 +14,24 @@
   // and only on the home page (the site review 24.11.2026, item 1): a window does not come in the middle of writing, the settings or a profile
   function calmSlot() { if (calmTaken() || quietNow() || (ui.space !== "__home" && ui.space !== "general") || ui.thread) return false; return !(newMember() && calmVisit() <= 3); }
+  // the shared computer's question: asked once per browser; a way chosen in the settings (or the older switch) counts as an answer
+  // the visit's one thing, on the opening pages and never on Shabbat, as calmSlot; but also in a new member's first three visits: it is a
+  // quiet line, not a window, and it guards exactly the newcomer's first visits, when the content would otherwise be kept on a shared
+  // computer before anyone asked (6.12.2026)
+  function sharedSlot() { return !calmTaken() && !quietNow() && (ui.space === "__home" || ui.space === "general") && !ui.thread; }
+  function sharedAsked() { try { return !!(localStorage.getItem("ladaat-offline-asked") || localStorage.getItem("ladaat-offline-mode") || localStorage.getItem("ladaat-offline-off")); } catch (e) { return true; } }
+  function sharedAsk() {
+    var done = function (way, msg) {
+      try { localStorage.setItem("ladaat-offline-asked", "1"); } catch (e) {}
+      window.LADAAT_DB.offlineMode(way);
+      if (state.me) { prefsOf(state.me).offlineIntro = true; save(); }
+      line.remove(); if (msg) toast(msg);
+    };
+    var line = h("div", { id: "shared-ask", class: "shared-ask", role: "region", "aria-label": "מחשב משותף" },
+      h("b", { text: "זה מחשב משותף?" }),
+      h("span", { text: "אם כן, לא נשמור כאן תוכן לקריאה בלי רשת. אפשר לשנות בכל עת בהגדרות, תחת ״החשבון״." }),
+      h("button", { type: "button", class: "btn-thin", onclick: function () { done("off", "לא נשמר כאן דבר. אפשר לשנות בהגדרות, תחת ״החשבון״."); } }, "כן, משותף"),
+      h("button", { type: "button", class: "link", onclick: function () { done("light"); } }, "לא, הוא שלי"));
+    document.body.appendChild(line);
+  }
   function calmTake() { ui.calmTaken = true; try { sessionStorage.setItem("ladaat-calm", String(calmVisit())); } catch (e) {} }
   window.ladaatCalmPopped = function () { try { return calmTaken(); } catch (e) { return false; } };
@@ -95,8 +115,9 @@
     // a credit gift from the management: one thank-you window per gift, once, marked seen as it is shown (never on Shabbat or Yom Tov)
     if (LIVE && !ui.modal && ui.tour == null && giftQueue.length && !writing && calmSlot()) { var gf = giftQueue.shift(); calmTake(); ui.modal = { kind: "gift", gift: gf }; window.LADAAT_DB.markGiftSeen(gf.id).then(function () {}, function () {}); }
-    // "חדש: מצב אופליין": once per member (prefs.offlineIntro, on the server), marked as it is shown; not on the demo site, not while offline
-    if (LIVE && !DEMO_SITE && state.me && !ui.modal && ui.tour == null && !writing && calmSlot() && window.LADAAT_DB.offlineCopy && !(window.LADAAT_DB.offline && window.LADAAT_DB.offline())) {
-      var pfo = prefsOf(state.me); if (!pfo.offlineIntro) { calmTake(); pfo.offlineIntro = true; save(); ui.modal = { kind: "offlineIntro" }; }
-    }
+    // "זה מחשב משותף?" (Moshe 6.12.2026): once in a new browser, a quiet line at the bottom and not a window, in place of the old window
+    // "חדש: מצב אופליין". It is this visit's one thing (calmSlot): when another window came first, it waits for the next visit. Not on the
+    // demo site, not while offline, not in a browser where the way was already chosen (by this line or in the settings)
+    if (LIVE && !DEMO_SITE && state.me && !ui.modal && ui.tour == null && !writing && window.LADAAT_DB.offlineMode && !(window.LADAAT_DB.offline && window.LADAAT_DB.offline())
+      && !sharedAsked() && !document.getElementById("shared-ask") && sharedSlot()) { calmTake(); sharedAsk(); }
     // a member who has written 50 messages is offered a personal signature, once (afterwards it lives in the personal settings)
     if (!ui.modal && ui.tour == null && !DEMO_SITE && !writing && calmSlot()) { var pf = prefsOf(state.me); if (!pf.sigAsked && !pf.sig && myPostCount() >= SIG_MIN) { calmTake(); pf.sigAsked = true; save(); ui.modal = { kind: "sig" }; } }
@@ -196,5 +217,5 @@
     });
     out.forEach(function (g) {
-      g.ids = g.all.map(function (x) { return x.id; }); g.unread = g.all.some(noteUnread); g.text = plain(g.n.text);
+      g.ids = g.all.map(function (x) { return x.id; }); g.unread = g.all.some(noteUnread); g.text = plainShow(g.n.text);
       if (g.all.length > 1) {
         // members, not marks (Yossi 27.11.2026: "משה לודמיר ועוד אחד" when only Moshe was there, with two marks): each member counts once;
diff --git a/site/src/js/06-side.js b/site/src/js/06-side.js
index ea140ca..00e7b44 100644
--- a/site/src/js/06-side.js
+++ b/site/src/js/06-side.js
@@ -378,5 +378,5 @@
             icon("book"), h("span", { class: "nm", text: "חברותא" }), (state.chavruta || []).length ? h("span", { class: "ct", text: String(state.chavruta.length) }) : null)),
           h("li", null, h("button", { class: "navitem", type: "button", "aria-current": ui.space === "__members" ? "true" : "false", onclick: function () { go("__members"); } },
-            icon("people"), h("span", { class: "nm", text: "חברי בית המדרש" }), (function () {
+            icon("people"), h("span", { class: "nm", text: "חברי בית המדרש" }), onlineEl(), (function () {
               var n = state.users.filter(function (u) { return u.id !== AI && !u.removed && u.joined && Date.now() - u.joined < 7 * DAY; }).length;
               return n ? h("span", { class: "ct ct-new", title: "הצטרפו בשבוע האחרון", text: n + (n === 1 ? " חדש" : " חדשים") }) : null;
diff --git a/site/src/js/09-chat-dock.js b/site/src/js/09-chat-dock.js
index a1e4b32..f596dd5 100644
--- a/site/src/js/09-chat-dock.js
+++ b/site/src/js/09-chat-dock.js
@@ -321,5 +321,6 @@
     // drew the whole page again when it came. A read that failed brings the line back (forumListCame), so the press can try again
     var reading = ui.listRead && ui.listRead[s.id] === "reading";
-    main.replaceChildren.apply(main, [headFor(s), olderLine, !t ? trackPanel(s) : null, body, !t && s.olderThreads && LIVE && !reading ? olderThreadsLine(s) : null].filter(Boolean));
+    // "מאז שהיית כאן" (23: backSumEl; Moshe chose proposal 3, 6.12.2026): on the beit midrash, under the picture and above its head
+    main.replaceChildren.apply(main, [!t && s.id === "general" && typeof backSumEl === "function" ? backSumEl() : null, headFor(s), olderLine, !t ? trackPanel(s) : null, body, !t && s.olderThreads && LIVE && !reading ? olderThreadsLine(s) : null].filter(Boolean));
   }
   // a forum's quiet read came (above): the state takes what came, and if the member is still on that forum's list, only the list and the
diff --git a/site/src/js/11-home-glance.js b/site/src/js/11-home-glance.js
index 6aae1ee..bce04d7 100644
--- a/site/src/js/11-home-glance.js
+++ b/site/src/js/11-home-glance.js
@@ -734,5 +734,5 @@
   function quickTitle(text) {
     // the words only: a link inside the line (an otzaria:// source, 16.11.2026) gave the title its address
-    var first = plain(text.split(/\n/)[0]).trim(), m = /^(.{12,}?[.?!:])(\s|$)/.exec(first), t = m ? m[1] : first;
+    var first = plainShow(text.split(/\n/)[0]).trim(), m = /^(.{12,}?[.?!:])(\s|$)/.exec(first), t = m ? m[1] : first;
     if (t.length > 70) { var sp = t.lastIndexOf(" ", 70); t = t.slice(0, sp > 35 ? sp : 70) + "…"; }
     return t;
diff --git a/site/src/js/14-members-profile-publish.js b/site/src/js/14-members-profile-publish.js
index 81cfa49..e3c9dfb 100644
--- a/site/src/js/14-members-profile-publish.js
+++ b/site/src/js/14-members-profile-publish.js
@@ -107,4 +107,29 @@
     state.me = null; save(); var open = ui.aiOpen; ui = freshUI(); ui.aiOpen = open; render(); toTop();
   }
+  // reading with no network, on this computer (Moshe 6.12.2026, "מאשר, תעלה"): three ways, as the site's choices (tags, rule 16א: quiet;
+  // the chosen one bold, blue, with a blue line; never filled). Kept per browser (site/db.js offlineMode): a shared computer is a property
+  // of the computer. "מלא" says plainly what it keeps, and that it may cost in the future; married-only content is never named
+  var OFF_WAYS = [["off", "לא לשמור כאן", "שום דבר מהפורומים ומהשיחות לא נשמר על המחשב הזה. בלי רשת אפשר רק לכתוב, ומה שנכתב יישלח כשהחיבור יחזור."],
+    ["light", "קל", "מה שקראת בחודשים האחרונים נשמר כאן, טקסט בלבד. בלי רשת אפשר לקרוא ולכתוב, והכתיבה נשלחת לבד כשהחיבור חוזר. גם צילום המסך של דיווח בדגל מחכה כאן עד שיישלח."],
+    ["full", "מלא", "כמו ״קל״, ובנוסף כל הקבצים והתמונות, וכל מה שנכתב, גם לפני חודשים רבים."]];
+  function offlineModeRow() {
+    var cur = window.LADAAT_DB.offlineMode(), way = OFF_WAYS.find(function (w) { return w[0] === cur; }) || OFF_WAYS[1];
+    var pick = function (k) {
+      if (k === cur) return;
+      window.LADAAT_DB.offlineMode(k);
+      prefsOf(state.me).offlineIntro = true; save();   // who chose by hand needs no window about it
+      try { localStorage.setItem("ladaat-offline-asked", "1"); } catch (e) {}
+      toast(k === "off" ? "לא נשמר כאן דבר, ומה שנשמר עד עכשיו נמחק מהמחשב הזה." : k === "light" ? "קל: מה שקראת בחודשים האחרונים נשמר כאן." : "מלא: התוכן נשמר כאן ברקע, לאט, כשיש חיבור.");
+      renderMain();
+    };
+    return h("div", { class: "pref off-ways" },
+      h("div", { class: "off-ways-head", text: "קריאה בלי רשת, במחשב הזה" }),
+      h("div", { class: "mood-pick", role: "group", "aria-label": "קריאה בלי רשת" }, OFF_WAYS.map(function (w) {
+        return h("button", { type: "button", "aria-pressed": w[0] === cur ? "true" : "false", onclick: function () { pick(w[0]); } }, w[1]);
+      })),
+      h("small", { text: way[2] }),
+      cur === "full" ? h("p", { class: "off-full-note" }, "כל מה שאתה רשאי לקרוא יישמר על המחשב הזה. במחשב משותף, אל תדליק.",
+        h("small", { text: "בעתיד, כשיתרבו ספסלי בית המדרש, ייתכן שהמסלול המלא יהיה כרוך בעלות." })) : null);
+  }
   function signOutPanel() {
     if (!LIVE) return null;
@@ -119,5 +144,5 @@
       appInstalled() || INSTALL_EVT ? lockOffer() : null,
       // kept per browser, not in the account: a shared computer is a property of the computer (site/db.js offlineCopy)
-      window.LADAAT_DB.offlineCopy ? h("label", { class: "pref" },
+      window.LADAAT_DB.offlineMode ? offlineModeRow() : window.LADAAT_DB.offlineCopy ? h("label", { class: "pref" },
         h("input", { type: "checkbox", checked: offOk, onchange: function (e) {
           var on = window.LADAAT_DB.offlineCopy(e.target.checked);
@@ -176,4 +201,5 @@
         FLOAT_QUOTE ? sw("floatQuote", "כפתור ״ציטוט״ ליד טקסט שסימנתי בהודעה") : null,
         DRAFTS_LIST ? sw("drafts", "רשימת הטיוטות שלי ומונה מילים בדף הפרסום") : null,
+        sw("enterLine", "Enter יורד שורה, ו-Ctrl+Enter שולח", "בצ'אט, בתגובה לדיון ובכל תיבה שבה Enter שולח"),
         KEY_SHORTCUTS ? sw("keys", "קיצורי מקלדת", "הקיצורים עצמם מפורטים ב״מדריך לאתר״") : null),
       h("div", { class: "panel prefs-panel" }, h("h4", null, "תצוגה ותנועה"),
@@ -685,5 +711,5 @@
           h("h2", { text: u.name }),
           u.title ? h("div", { class: "title", text: u.title }) : null,
-          u.email && !prefsOf(u.id).hideMail ? h("div", { class: "since" }, "מייל: ", h("a", { href: "mailto:" + u.email, dir: "ltr", text: u.email })) : null,
+          u.email && !prefsOf(u.id).hideMail ? h("div", { class: "since" }, "מייל: ", h("a", { href: "mailto:" + u.email, dir: "ltr", text: u.email }), mailWays(u.email)) : null,
           u.background ? h("p", { class: "pbg" }, h("b", { text: "רקע: " }), u.background) : null,
           u.bio ? h("p", { class: "pbio", text: u.bio }) : (mine ? h("p", { class: "pbio muted", text: "עוד לא כתבת כמה מילים על עצמך." }) : null),
@@ -803,6 +829,8 @@
     var flavors = (md.flavors || []).filter(function (k) { return FLAVORS[k]; });
     var picks = h("div", { class: "tagbar" }, shownTags().map(function (c) {
-      return h("label", { class: "tag-btn", style: "display:inline-flex;gap:4px;align-items:center" },
-        h("input", { type: "checkbox", value: c, checked: (md.tags || []).indexOf(c) !== -1, onchange: function () {
+      // "on" on the tag itself, beside :has() in the CSS: a browser without :has (an older Firefox) showed no choice at all (Yossi 8.12.2026)
+      return h("label", { class: "tag-btn" + ((md.tags || []).indexOf(c) !== -1 ? " on" : ""), style: "display:inline-flex;gap:4px;align-items:center" },
+        h("input", { type: "checkbox", value: c, checked: (md.tags || []).indexOf(c) !== -1, onchange: function (e) {
+          e.target.parentNode.classList.toggle("on", e.target.checked);
           setMeta({ tags: [].slice.call(picks.querySelectorAll("input:checked")).map(function (i) { return i.value; }) });
         } }), c);
@@ -935,5 +963,6 @@
       kind === "thread" && s.circle === s.id && /^קול משותף/.test(String(ui.drafts[titleId] || "")) ? h("p", { class: "chorus-intro" },
         h("b", { text: "קול משותף: " }), "כותבים כאן שאלה אחת. כל חבר בקבוצה מוסיף לה משפט אחד, ובסוף נארגת מהמשפטים תשובה אחת משותפת.") : null,
-      nav ? [bodyBlock, tagAsk, choose, titleBlock, absBlock] : [titleBlock, absBlock, bodyBlock, tagAsk],
+      // the title first, then the kind, then the body, as when editing and everywhere else (the design scan 13.12.2026, item 2; Moshe approved)
+      nav ? [titleBlock, absBlock, choose, bodyBlock, tagAsk] : [titleBlock, absBlock, bodyBlock, tagAsk],
       moreBlock,
       pv ? pv.box : null,

```
