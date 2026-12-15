Below is the diff of the last 7 days for site/src/js/01-core-switches.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/01-core-switches.js b/site/src/js/01-core-switches.js
index 16a8cc0..702464e 100644
--- a/site/src/js/01-core-switches.js
+++ b/site/src/js/01-core-switches.js
@@ -62,12 +62,19 @@
   // RICH_EDITOR: the forum's writing boxes (new discussion, reply, edit) are a Word-like box with no visible marks; the stored text is still the same light markup.
   // false brings back the plain textareas (with the toolbar and the preview button) everywhere
   var RICH_EDITOR = true;
   var QUIET_CONFIRM = true;
   // a trial, off until Moshe approves: one place for navigation (the right sidebar), the top bar keeps only the name and the actions
   var ONE_NAV = false;
+  // FORUM_RECENT (a member's request, 18.11.2026): a quiet "אחרונות" beside the forum's list, the newest messages of all its discussions,
+  // newest first (14-members-profile-publish: recentPosts). Off on the live site again (Moshe 18.11.2026: the segmented control was not
+  // right); on only where config.js says forumRecent: true (the staging site), until Moshe picks one of the button options (RECENT_LOOK)
+  // Moshe chose option 2 (18.11.2026): on for everyone
+  var FORUM_RECENT = true;
+  // the button that leads to "אחרונות", three looks for Moshe to choose from (config.js recentLook: 1, 2 or 3; 14-members-profile-publish: recentBtn)
+  var RECENT_LOOK = (window.LADAAT_CONFIG && +window.LADAAT_CONFIG.recentLook) || 2;   // Moshe chose 2: the small outlined "ההודעות האחרונות" beside "כתיבה חדשה"
   // TRACKS: group study tracks (update-91.sql). A circle or a private forum picks a masechet or a sefer and a pace; one shared progress bar
   // and the order of who gives the next shiur. Moshe 12.11.2026: a switch in ניהול, "מסלולי לימוד קבוצתיים" (state.tracksOn, the setting
   // "study_tracks"), off until he opens it. On: the tracks show at the top of every circle and private forum, and as a quiet section in the right
   // sidebar for every member. Off: nothing of them shows. The demonstration also opens it with ?tracks=1 in the address, for a look
   function tracksOn() { return !!state && state.tracksOn === true || (DEMO_SITE && /[?&]tracks=1(&|$)/.test(location.search)); }
   // CHIDDUSH_WEEK: "חידוש השבוע" on "בית המדרש במבט" and in the weekly summary: the message with the most "חידוש" marks this week, counted, no AI
@@ -300,12 +307,13 @@
         if (!state || !state.me || !myPref("floatQuote") || !ui.thread) return hide();
         var sel = window.getSelection(), text = sel ? sel.toString().trim() : "";
         if (!text || !sel.rangeCount) return hide();
         var box = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
         var body = box && box.closest("#main .body"), post = body && body.closest("[data-post]");
         if (!post) return hide();
+        if (typeof mnTarget === "function" && mnTarget(sel)) return hide();   // the margin-note bubble (16-postmodern) carries "ציטוט" itself
         var r = sel.getRangeAt(0).getBoundingClientRect();
         picked = { id: post.getAttribute("data-post"), text: text.slice(0, 6000) };
         pill.style.top = Math.max(8, r.top - 38) + "px"; pill.style.left = (r.left + r.width / 2) + "px"; pill.hidden = false;
       }, 0);
     });
     pill.addEventListener("mousedown", function (e) { e.preventDefault(); });
@@ -326,15 +334,22 @@
     var showT = 0, hideT = 0, cur = null, peekMem = {};
     function place(el) {
       var r = el.getBoundingClientRect(), top = r.bottom + 8;
       if (top + 190 > window.innerHeight) top = Math.max(8, r.top - 198);
       card.style.top = top + "px"; card.style.left = Math.max(12, Math.min(window.innerWidth - 372, r.left + r.width / 2 - 180)) + "px";
     }
+    // the mock-up Moshe saw (20.11.2026): the place, a quiet line when it was found from the discussion, the text, and ״פתיחה באוצריא״
     function fill(ref, text, err) {
-      card.replaceChildren.apply(card, [h("b", { text: ref }), h("p", { class: err ? "peek-err" : null, text: text })].concat(err ? [] : [h("span", { class: "peek-credit", text: LIB_CREDIT })]));
+      var ctx = cur && cur.getAttribute("data-ctx");
+      card.replaceChildren.apply(card, [h("b", { text: ref }), ctx ? h("span", { class: "peek-credit", text: "זוהה מההקשר של הדיון" }) : null,
+        h("p", { class: err ? "peek-err" : null, text: text })].concat(err ? [] : [h("span", { class: "peek-credit", text: LIB_CREDIT })])
+        .concat(cur && cur.classList.contains("auto-ref") && typeof otzButton === "function" ? [h("div", { class: "row end" }, otzButton(ref, null, function () { return card; }))] : []).filter(Boolean));
     }
+    // the card stays while the pointer is on it, so its button can be pressed
+    card.addEventListener("mouseenter", function () { clearTimeout(hideT); });
+    card.addEventListener("mouseleave", function () { hide(); });
     function show(el) {
       var ref = el.getAttribute("data-ref") || el.textContent.trim(); cur = el;
       place(el); card.hidden = false;
       if (peekMem[ref]) { fill(ref, peekMem[ref]); return; }
       fill(ref, "מביא את המקור…", true);
       libResolve({ ref: ref }).then(function (loc) {
@@ -380,16 +395,19 @@
   });
   // inside a thread: a thin line at the top of the page that fills as one reads (LX_PROGRESS), and the thread's title
   // in a quiet glass strip once its heading has scrolled out of view (LX_STICKY)
   if (LX_PROGRESS || LX_STICKY) (function () {
     var sc = document.getElementById("scroller"), mainEl = document.getElementById("main");
     if (!sc || !mainEl) return;
-    var bar = document.createElement("div"), prog = document.createElement("div"), ttl = document.createElement("div");
+    var bar = document.createElement("div"), prog = document.createElement("div"), ttl = document.createElement("div"), unr = document.createElement("div");
     bar.id = "lx-bar"; prog.className = "lx-prog"; ttl.className = "lx-ttl"; prog.setAttribute("aria-hidden", "true"); ttl.setAttribute("aria-hidden", "true");
     if (LX_STICKY) bar.appendChild(ttl);
-    if (LX_PROGRESS) bar.appendChild(prog);
+    // the unread part (Moshe 18.11.2026): from where the first message not read yet stands, the line takes another colour, and the pointer
+    // on that stretch says so. No mark of its own beside the messages
+    unr.className = "lx-unr"; unr.hidden = true; unr.appendChild(document.createElement("span"));
+    if (LX_PROGRESS) { bar.appendChild(prog); bar.appendChild(unr); }
     // "הבאה שלא נקראה" (Moshe 12.11.2026): a small pill at the strip's far end, "3 שלא נקראו · הבאה ↓", and the key n. It only moves the reader
     // down to the next unread message; the messages keep their order, by the time they were written
     var nx = document.createElement("button"); nx.type = "button"; nx.className = "lx-next"; nx.hidden = true; bar.appendChild(nx);
     var passed = {}, passedIn = null, ahead = [];
     function unreadAhead() {
       if (passedIn !== ui.thread) { passed = {}; passedIn = ui.thread; }
@@ -420,77 +438,89 @@
       nx.hidden = !ahead.length; bar.classList.toggle("has-next", !!ahead.length);
       if (ahead.length) {
         var lbl = ahead.length === 1 ? "הודעה אחת שלא נקראה" : ahead.length + " הודעות שלא נקראו";
         if (nx.textContent !== lbl) { nx.textContent = lbl; nx.title = "מעבר להודעה הבאה שלא קראת (מקש n)"; }
         nx.style.left = (mainEl.getBoundingClientRect().left - bar.getBoundingClientRect().left + 10) + "px";
       }
-      if (!h2) { bar.classList.remove("stuck"); return; }
+      if (!h2) { bar.classList.remove("stuck"); unr.hidden = true; return; }
       var max = sc.scrollHeight - sc.clientHeight;
       var sr = sc.getBoundingClientRect(), hr = h2.getBoundingClientRect(), mr = mainEl.getBoundingClientRect(), br = bar.getBoundingClientRect();
       // the reading line stands upright at the outer (left) edge of the thread column and fills from the top down
       prog.style.setProperty("--p", (max > 0 ? Math.min(1, sc.scrollTop / max) : 0).toFixed(4));
-      prog.style.top = (sr.top + 18) + "px"; prog.style.height = Math.max(80, sc.clientHeight - 36) + "px"; prog.style.left = Math.max(6, mr.left - 16) + "px";
+      var pTop = sr.top + 18, pH = Math.max(80, sc.clientHeight - 36), pLeft = Math.max(6, mr.left - 16);
+      prog.style.top = pTop + "px"; prog.style.height = pH + "px"; prog.style.left = pLeft + "px";
+      // where the unread part starts on the line: the place in the scroll at which its first message reaches the reading line
+      var un = [].slice.call(mainEl.querySelectorAll(".posts .post.unread, .article.unread")), u = 1;
+      if (un.length && max > 0) u = Math.max(0, Math.min(1, (un[0].getBoundingClientRect().top - sr.top + sc.scrollTop - sc.clientHeight * .45) / max));
+      prog.style.setProperty("--u", u.toFixed(4));
+      unr.hidden = !(un.length && u < 1);
+      if (!unr.hidden) {
+        unr.style.top = (pTop + u * pH) + "px"; unr.style.height = Math.max(14, (1 - u) * pH) + "px"; unr.style.left = (pLeft - 5) + "px";
+        var ul = un.length === 1 ? "מכאן הודעה שלא נקראה" : "מכאן הודעות שלא נקראו";   // no number: the pill above counts what is still ahead
+        if (unr.firstChild.textContent !== ul) unr.firstChild.textContent = ul;
+      }
       var stuck = hr.bottom < sr.top + 4;
       if (stuck) { ttl.textContent = h2.textContent; ttl.style.left = (mr.left - br.left) + "px"; ttl.style.width = mr.width + "px"; }
       bar.classList.toggle("stuck", stuck);
     }
     // scroll events already come once per frame, so the bar is updated right in them
     sc.addEventListener("scroll", update, { passive: true });
     window.addEventListener("resize", update);
     new MutationObserver(update).observe(mainEl, { childList: true });
     // a message opened or closed in the tree, or one arriving live, changes what is ahead
     new MutationObserver(function () { if (ui.thread) update(); }).observe(mainEl, { childList: true, subtree: true });
   })();
-  // luxury layer: on every page, cards rise in each time they are scrolled to, from below when scrolling down and from above when
-  // scrolling up; what is already on screen is left alone, so re-renders never flicker. It is only a transform and an opacity (cheap),
-  // one observer for all cards, and it stops at once when the member turned motion off or the computer asks for reduced motion.
-  // audit 10.11.2026: switched off, scrolling must not move anything (רוח-העיצוב)
-  var SCROLL_RISE = false;
-  if (SCROLL_RISE && LUXE && window.IntersectionObserver && window.MutationObserver) (function () {
-    var scroller = document.getElementById("scroller"), mainEl = document.getElementById("main");
-    if (!scroller || !mainEl) return;
-    var CARDS = ".panel, .post, .article, .member-card, .mcard, .gl-card, .wk-card, .thread-row, .event, .stat";
-    var io = new IntersectionObserver(function (es) {
-      es.forEach(function (e) {
-        var el = e.target;
-        if (!el.isConnected) { io.unobserve(el); return; }
-        if (STILL || e.isIntersecting) { el.classList.remove("lx-wait", "lx-wait-up"); return; }
-        var below = e.boundingClientRect.top > (e.rootBounds ? e.rootBounds.top : 0);
-        el.classList.toggle("lx-wait", below); el.classList.toggle("lx-wait-up", !below);
-      });
-    }, { root: scroller, rootMargin: "-6px 0px -40px 0px" });
-    var pending = false;
-    new MutationObserver(function () {
-      if (pending) return; pending = true;
-      setTimeout(function () {
-        pending = false;
-        mainEl.querySelectorAll(CARDS).forEach(function (el) { if (!el.hasAttribute("data-lx")) { el.setAttribute("data-lx", ""); io.observe(el); } });
-      }, 30);
-    }).observe(mainEl, { childList: true, subtree: true });
-  })();
   function brandName() { return FEATURES.kollelBrand ? T("site.brand") : "לדעת"; }
   // the site can be installed as an app (manifest.webmanifest); sw.js keeps the app's shell for use without a connection.
-  // A new version (every upload) is looked for when the page comes back to the front and every half hour; once it took over, the page
-  // reloads itself at a quiet moment: nobody typing, nothing on its way to the database, no button pressed; at once if it is in the background.
-  // Drafts are kept as they are typed, so a reload loses nothing (13.11.2026)
+  // A new version (every upload) is looked for when the page comes back to the front and every half hour; once it took over, a page in
+  // front offers a quiet "רענון" button (swOffer), and a page in the background reloads alone. Drafts are kept as they are typed (13.11.2026)
   // installing the site as an app on the computer (15.11.2026): the browser says when it can (beforeinstallprompt), and the button
   // in הגדרות אישיות › החשבון uses that moment (installApp). Inside the installed app, or where the browser cannot, there is no button
   var INSTALL_EVT = null;
   function appInstalled() { try { return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches; } catch (e) { return false; } }
   window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); INSTALL_EVT = e; if (typeof ui !== "undefined" && ui && ui.space === "__settings") try { renderMain(); } catch (x) {} });
   window.addEventListener("appinstalled", function () { INSTALL_EVT = null; try { toast("לדעת הותקן כאפליקציה. אפשר לפתוח אותו מסמל בשולחן העבודה או מתפריט ההתחלה."); if (ui && ui.space === "__settings") renderMain(); } catch (x) {} });
   function installApp() { var e = INSTALL_EVT; if (!e) return; INSTALL_EVT = null; e.prompt(); e.userChoice.then(function () { try { renderMain(); } catch (x) {} }, function () {}); }
+  var swAgain = null;   // set once the new-version card is shown: go() calls it, so a card put away with "אחר כך" returns on the next page
   if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
-    var swHad = !!navigator.serviceWorker.controller, swReload = false;
-    var swQuiet = function () {
-      var a = document.activeElement, typing = a && (a.tagName === "TEXTAREA" || a.tagName === "INPUT" || a.isContentEditable) && String(a.value != null ? a.value : a.textContent || "").trim();   // an empty box in focus is not typing
+    // Moshe 18.11.2026 (a member: the reload felt like signing in again): a page in front of the member never reloads by itself. A small
+    // quiet slip of paper at the bottom right, "נוסף משהו חדש באתר" with "לרענן", waits for the member's click, like a gentle F5. A page in the background (hidden)
+    // still loads the new version alone, when nothing is on its way to the database; one that goes to the background later does the same
+    var swHad = !!navigator.serviceWorker.controller, swReload = false, swBtn = null;
+    var swHidden = function () {
+      if (!document.hidden) { swOffer(); return; }
       var busy = window.LADAAT_DB && window.LADAAT_DB.busy && window.LADAAT_DB.busy();
-      if (document.hidden || (!typing && !busy && !pointerDown && !save.waiting)) { location.reload(); return; }
-      setTimeout(swQuiet, 3000);
+      if (!busy && !save.waiting) { location.reload(); return; }
+      setTimeout(swHidden, 3000);
+    };
+    var swOffer = function () {
+      if (swBtn || !document.body) return;
+      // Moshe 18.11.2026: a small slip of paper at the bottom right, in the site's own language (a gold hairline, ❦, the display font), not a
+      // widget: one quiet rise as it comes, nothing more. "אחר כך" puts it away until the next page change
+      var rule = document.createElement("span"); rule.className = "vn-rule"; rule.setAttribute("aria-hidden", "true");
+      var line = document.createElement("p"); line.className = "vn-line";
+      var orn = document.createElement("span"); orn.className = "vn-orn"; orn.setAttribute("aria-hidden", "true"); orn.textContent = "❦\uFE0E";
+      line.append(orn, "נוסף משהו חדש באתר");
+      var sub = document.createElement("small"); sub.className = "vn-sub"; sub.textContent = "מה שכתבת נשמר.";
+      var go1 = document.createElement("button"); go1.type = "button"; go1.className = "btn sm vn-go"; go1.textContent = "לרענן"; go1.title = "טעינת האתר מחדש, עם מה שנוסף";
+      var later = document.createElement("button"); later.type = "button"; later.className = "vn-later"; later.textContent = "אחר כך";
+      go1.addEventListener("click", function () { go1.disabled = true; location.reload(); });
+      later.addEventListener("click", function () { swBtn.classList.add("away"); setTimeout(function () { if (swBtn.classList.contains("away")) swBtn.hidden = true; }, 260); });
+      var acts = document.createElement("span"); acts.className = "vn-acts"; acts.append(go1, later);
+      swBtn = document.createElement("div");
+      swBtn.className = "ver-new"; swBtn.setAttribute("role", "status"); swBtn.setAttribute("aria-live", "polite");
+      swBtn.append(rule, line, sub, acts);
+      document.body.appendChild(swBtn);
+      // the next page change brings it back, with its entrance once more
+      swAgain = function () { if (!swBtn.hidden) return; swBtn.classList.remove("away"); swBtn.hidden = false; swBtn.style.animation = "none"; void swBtn.offsetWidth; swBtn.style.animation = ""; };
+    };
+    var swNew = function () {
+      if (swReload || !swHad) return; swReload = true;
+      document.addEventListener("visibilitychange", function () { if (document.hidden) setTimeout(swHidden, 1500); });
+      if (document.hidden) setTimeout(swHidden, 1500); else swOffer();
     };
-    var swNew = function () { if (swReload || !swHad) return; swReload = true; setTimeout(swQuiet, 1500); };
     navigator.serviceWorker.addEventListener("controllerchange", function () { if (swHad) swNew(); swHad = true; });
     window.addEventListener("load", function () {
       try {
         navigator.serviceWorker.register("sw.js").then(function (reg) {
           var look = function () { reg.update().catch(function () {}); };
           document.addEventListener("visibilitychange", function () { if (!document.hidden) look(); });
@@ -580,20 +610,22 @@
     expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
     shrink: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
     print: "M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z",
     // the management (Moshe 12.11.2026): three fine sliders with their knobs, in place of the gear
     gear: "M4 8h10M18 8h2M16 6.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2zM4 16h2M10 16h10M8 14.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z",
     // the guide: a question mark in a ring, so it is not the book of "חברותא"
-    guide: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6M12 16.8v.2",
+    guide: "M12 22V2.5M12 4.5h6.5L21 7.5l-2.5 3H12M12 12.5H5.5L3 15.5l2.5 3H12",   // a signpost, "showing the way" (Moshe chose it, 19.11.2026)
     // the sidebar's places (Moshe 12.11.2026, one family of thin line icons in place of the mixed signs)
     home: "M4 11l8-6 8 6v8.5H4zM10 19.5V14h4v5.5",
     lock: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3",
     ring: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
-    // "השראות" (Moshe 12.11.2026): a quill, from lucide (ISC license), for short lines and slow reading
-    feather: "M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1zM16 8L2 22M17.5 15H9",
-    people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-3.5 3.2-5.5 6.5-5.5s6 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c2 .7 3.3 2.5 3.6 5.2"
+    // "השראות" (Moshe chose it 16.11.2026, from the AI-team icon contest, Gemini Flash): a sprout rising from a line of writing
+    feather: "M4 19.5h16M12 19.5V11M12 11c0-3.5 2.5-6.5 6-6.5 0 3.5-3 6.5-6 6.5zM12 14c0-2.5-2-4.5-4.5-4.5 0 2.5 2 4.5 4.5 4.5z",
+    people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-3.5 3.2-5.5 6.5-5.5s6 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c2 .7 3.3 2.5 3.6 5.2",
+    // "דיווח על תקלה" (Moshe approved the mockup, 18.11.2026): a small flag on its pole
+    flag: "M6.5 21V3.5M6.5 5c2-1.2 4-1.2 6 0s4 1.2 5.5 0v7c-1.5 1.2-3.5 1.2-5.5 0s-4-1.2-6 0"
   };
   function icon(name, cls) {
     var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
     s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ic" + (cls ? " " + cls : "")); s.setAttribute("aria-hidden", "true");
     var p = document.createElementNS(NS, "path"); p.setAttribute("d", ICONS[name] || ""); s.appendChild(p);
     return s;
