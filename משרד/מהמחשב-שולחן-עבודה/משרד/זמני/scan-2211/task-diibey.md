Below is the diff of the last 7 days for site/src/js/14-members-profile-publish.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/14-members-profile-publish.js b/site/src/js/14-members-profile-publish.js
index 3dce115..899d622 100644
--- a/site/src/js/14-members-profile-publish.js
+++ b/site/src/js/14-members-profile-publish.js
@@ -7,13 +7,14 @@
     visibleThreads().forEach(function (t) { t.posts.forEach(add); });
     state.spaces.forEach(function (s) { if (s.kind === "chat" && canSee(s)) (s.messages || []).forEach(add); });
     return n;
   }
   function renderMembers() {
     var likes = likesReceived();
-    var people = state.users.slice().sort(function (a, b) { return (likes[b.id] || 0) - (likes[a.id] || 0) || a.name.localeCompare(b.name, "he"); });
+    // a member the management removed (update-66) is no longer one of the members
+    var people = state.users.filter(function (u) { return !u.removed; }).sort(function (a, b) { return (likes[b.id] || 0) - (likes[a.id] || 0) || a.name.localeCompare(b.name, "he"); });
     // three cards to a row, each as wide as a third of the area allows (460 x 263 is the card's full size)
     function fit(grid) {
       if (!grid.isConnected) return;
       var top = grid.getBoundingClientRect().top + (window.pageYOffset || 0), gapY = 14, gapX = 18;
       var z = Math.max(.4, Math.min(1, (grid.clientWidth - 2 * gapX) / 3 / 460));
       grid.style.gridTemplateColumns = "repeat(3, " + (460 * z).toFixed(1) + "px)";
@@ -29,13 +30,13 @@
     setTimeout(function () { fit(grid); }, 0);
     if (!renderMembers.bound) { renderMembers.bound = true; window.addEventListener("resize", function () { var g = document.querySelector(".members-cards"); if (g) fit(g); }); }
     return h("div", { class: "main" },
       h("div", { class: "head" },
         h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
         h("h2", { text: "חברי בית המדרש" }),
-        h("span", { class: "chip pub", text: state.users.length + " חברים" })),
+        h("span", { class: "chip pub", text: people.length + " חברים" })),
       grid);
   }
 
   function emailPrefsPanel() {
     if (offlineNow()) return null;   // mail is not there without a connection
     var pref = prefsOf(state.me);
@@ -129,45 +130,331 @@
       h("div", { class: "head" }, h("h2", { text: "הגדרות אישיות" })),
       h("p", { class: "legend", text: "הבחירות שלך נשמרות בחשבון, ועוברות איתך לכל מחשב." }),
       h("div", { class: "panel prefs-panel" }, h("h4", null, "קריאה"),
         h("div", { class: "field" }, "גודל האות בהודעות ובמאמרים",
           h("div", { class: "seg", role: "group", "aria-label": "גודל האות" }, sizes.map(function (x) {
             return h("button", { type: "button", "aria-pressed": (pref.font || "m") === x[0] ? "true" : "false", onclick: function () { pref.font = x[0]; change(); renderMain(); } }, x[1]);
-          }))),
+          })),
+          // how the words will look, at once (Moshe 18.11.2026): the same size the messages, the articles and the chats take
+          h("p", { class: "fs-preview", text: "״ותלמוד תורה כנגד כולם״. כך ייראו ההודעות, המאמרים והשיחות." })),
         JUMP_UNREAD ? sw("jumpUnread", "פתיחת דיון במקום שבו עצרתי, או בהודעה הראשונה שעוד לא קראתי") : null,
         READ_TIME ? sw("readTime", "זמן קריאה משוער במאמרים") : null,
         SRC_PEEK ? sw("srcPeek", "הצצה למקור כשהעכבר עומד עליו") : null,
-        AUTO_REF ? sw("autoRef", "מראה מקום בבבלי שנכתב בהודעה נפתח בלחיצה", "למשל: ברכות ח ע״א") : null),
+        AUTO_REF ? sw("autoRef", "מראה מקום בבבלי שנכתב בהודעה נפתח בלחיצה", "למשל: ברכות ח ע״א") : null,
+        // the top bar that turns into one slim line while the page is scrolled (Moshe 20.11.2026; off unless the member turns it on)
+        h("label", { class: "pref" }, h("input", { type: "checkbox", checked: !!pref.slimTop, onchange: function (e) { if (e.target.checked) pref.slimTop = true; else delete pref.slimTop; change(); } }),
+          h("span", null, "סרגל עליון מצטמצם בגלילה", h("small", { text: "כשגוללים למטה, הסרגל העליון נעשה פס דק אחד, וחוזר כשחוזרים לראש הדף" })))),
       h("div", { class: "panel prefs-panel" }, h("h4", null, "כתיבה"),
         FLOAT_QUOTE ? sw("floatQuote", "כפתור ״ציטוט״ ליד טקסט שסימנתי בהודעה") : null,
         DRAFTS_LIST ? sw("drafts", "רשימת הטיוטות שלי ומונה מילים בדף הפרסום") : null,
         KEY_SHORTCUTS ? sw("keys", "קיצורי מקלדת", "Ctrl+K לחיפוש · j ו-k הודעה הבאה וקודמת · r תגובה · c דיון חדש · Alt+חצים אחורה וקדימה · ? כל הקיצורים") : null),
       h("div", { class: "panel prefs-panel" }, h("h4", null, "תצוגה ותנועה"),
         h("label", { class: "pref" },
           h("input", { type: "checkbox", checked: !!pref.quiet, onchange: function (e) { pref.quiet = e.target.checked; change(); } }),
           h("span", null, "תצוגה שקטה", h("small", { text: "בלי תמונות וקישוטים, ומעט תנועה." }))),
-        sw("motion", "הנפשות ותנועה במעברים")),
+        h("label", { class: "pref" },
+          h("input", { type: "checkbox", checked: !!pref.openBook, onchange: function (e) { pref.openBook = e.target.checked; change(); } }),
+          h("span", null, "ספר פתוח", h("small", { text: "בדיון ובמאמר, המקורות וההערות של כל הודעה מוצגים מולה בשוליים, כמו בדף של ספר." }))),
+        h("label", { class: "pref" },
+          h("input", { type: "checkbox", checked: !!pref.myDay, onchange: function (e) { pref.myDay = e.target.checked; change(); } }),
+          h("span", null, "סדר היום שלי", h("small", { text: "בכל כניסה לאתר, דף פתיחה שקט: מה ממתין לך, הלימוד היומי, החברותא ודיון אחד שכדאי להציץ בו." }))),
+        sw("motion", "הנפשות ותנועה במעברים"),
+        sw("sound", "צליל עדין בהודעה חדשה ובתיוג", "פעמון רך וקצר. לא כשאתה כבר בתוך אותו דיון או צ'אט")),
       GLANCE ? h("div", { class: "panel prefs-panel" }, h("h4", null, "פרטיות"),
         h("label", { class: "pref" },
           h("input", { type: "checkbox", checked: !!me().noRank, onchange: function (e) { me().noRank = e.target.checked; save(); toast(e.target.checked ? "שמך לא יופיע בדירוגים" : "שמך יופיע שוב בדירוגים"); } }),
           h("span", null, "לא להופיע בדירוגים", h("small", { text: "שמך לא יופיע בעמוד ״בית המדרש במבט״ ולא במפת הקשרים" })))) : null,
       sigAllowed() ? sigPanel() : null,
       emailPrefsPanel(),
       LIVE && deskSupported() ? deskPanel() : null,
       favoritesPanel(),
       blockedPanel(),
       LIVE ? passwordPanel() : null,
       signOutPanel());
   }
+  // ---------- the member's own Gemini key, and its gift to the site (update-221; Moshe 23.11.2026) ----------
+  // A free key from Google AI Studio: the member pastes it, the server checks it with Google and keeps it encrypted in the Vault. It never
+  // comes back to the page; the page knows only that it is connected, its last four, and whether it is given to the site. Given, it helps
+  // other members when their share runs out (a number of uses a month is all the giver sees). Off, or disconnected, it leaves the pool at once.
+  var keyState = null, keyBusy = false, keyDemo = false, keyAdding = false;   // keyDemo: the guide shown on the demo site (ladaatKeyGuideDemo), with no server
+  // The guide (Moshe 23.11.2026: the members "do not understand anything, act like robots, and do not read English"): one action in each
+  // step, in very short Hebrew lines, with no word a member must already know. Each step that has a place to click shows Moshe's own
+  // screenshot of Google's page with one thin arrow on the exact button: the one exception to "no arrows on the site", only here. Every
+  // English word of Google's page is shown apart, as it looks on the button (bdi.key-en). A picture is a file in site\pwa (beside the page,
+  // build.ps1); the arrow's tip is at x%, y% of it, and "dir" is where it points. In the last picture the key and the project's number are
+  // covered with solid blocks. Fields: lines (one action each), warn (a bold line), sub (a quiet line), word (big, with "העתקה"),
+  // keys (keyboard keys), link (the button that opens Google's page)
+  var KEY_STEPS = [
+    { lines: ["לחץ על הכפתור הזה. ייפתח דף של Google."], link: true, sub: "אם Google מבקש, היכנס עם חשבון ה-Gmail שלך." },
+    { lines: ["בדף של Google, לחץ על הכפתור שכתוב בו ״Create API key״."] },
+    { lines: ["ייפתח חלון כזה. תסתכל על השורה שהחץ מראה."], shot: { src: "key-step-1.png", x: 86.2, y: 58.8, dir: "sw" },
+      warn: "חשוב: בשורה הזו צריך להיות כתוב ״Create API key in new project״. אם כתוב שם משהו אחר, לחץ על השורה ובחר ״Create API key in new project״.",
+      sub: "בשורה שמעליה (״Name your key״) אל תשנה כלום." },
+    { lines: ["לחץ על הכפתור שכתוב בו ״Create key״."], shot: { src: "key-step-1.png", x: 74.5, y: 73.4, dir: "se" } },
+    { lines: ["ייפתח חלון חדש. בשורה שהחץ מראה, כתוב בדיוק את המילה הזו:"], shot: { src: "key-step-2.png", x: 70.2, y: 47.1, dir: "sw" }, word: "ladaat" },
+    { lines: ["לחץ על הכפתור שכתוב בו ״Create project״."], shot: { src: "key-step-2.png", x: 69, y: 66.7, dir: "se" } },
+    { lines: ["לחץ שוב על הכפתור שכתוב בו ״Create key״."], shot: { src: "key-step-3.png", x: 74.6, y: 74.4, dir: "se" } },
+    { lines: ["לחץ על הכפתור שכתוב בו ״Copy key״. עכשיו המפתח מועתק."], shot: { src: "key-step-4.png", x: 79.9, y: 90.4, dir: "se" } },
+    { lines: ["חזור לדף הזה.", "לחץ על התיבה שלמטה.", "לחץ יחד על שני המקשים האלה:"], keys: ["Ctrl", "V"], after: ["לחץ על ״חיבור״."] }];
+  // an arrow, drawn as plain shapes, its tip on the point
+  function keyArrow(dir) {
+    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
+    svg.setAttribute("viewBox", "0 0 48 48"); svg.setAttribute("class", "key-arrow key-arrow-" + (/^(ne|nw|se|sw)$/.test(dir) ? dir : "nw"));
+    var p = document.createElementNS(NS, "path"); p.setAttribute("d", "M44 44L8 8M8 8v15M8 8h15"); svg.appendChild(p);
+    return svg;
+  }
+  // A picture is shown only once it is really there (Moshe 23.11.2026: an empty white frame with the arrow alone, on the live site): the frame
+  // stays hidden until the picture has come, and a picture that did not come, or came as one flat colour (a filter answers a picture it has
+  // not approved with a blank of its own), is never shown, nor its arrow; the step's words stand alone
+  function keyShot(s) {
+    var img = h("img", { src: s.src, alt: "" });
+    var fig = h("button", { class: "key-shot", type: "button", title: "הגדלה", "aria-label": "הגדלת התמונה", hidden: true, onclick: function () { fig.classList.toggle("big"); } }, img);
+    fig.appendChild(h("span", { class: "key-at", style: "left:" + Math.max(0, Math.min(100, +s.x || 0)) + "%;top:" + Math.max(0, Math.min(100, +s.y || 0)) + "%" }, keyArrow(s.dir)));
+    function ok() {
+      if (!img.naturalWidth || !img.naturalHeight) return;
+      try {
+        var c = document.createElement("canvas"); c.width = 24; c.height = 16;
+        var g = c.getContext("2d"); g.drawImage(img, 0, 0, 24, 16);
+        var d = g.getImageData(0, 0, 24, 16).data, lo = 255, hi = 0;
+        for (var i = 0; i < d.length; i += 4) { var v = (d[i] + d[i + 1] + d[i + 2]) / 3; if (v < lo) lo = v; if (v > hi) hi = v; }
+        if (hi - lo < 6) return;   // one flat colour: not the picture
+      } catch (e) {}
+      fig.hidden = false;
+    }
+    if (img.complete) ok(); else img.addEventListener("load", ok);
+    return fig;
+  }
+  // the English words of Google's page (written here in ״…״) are shown apart, left to right, as they look on the button
+  function keyText(t) { return String(t).split(/״([A-Za-z][^״]*)״/).map(function (x, j) { return j % 2 ? h("bdi", { class: "key-en", dir: "ltr", text: x }) : x; }); }
+  // "לא הצלחתי": the member's own chat with עוזר AI opens, with his request in it, and the answer comes there, free (a screenshot he sends
+  // there is seen by it: site/functions/ai, postImages)
+  function keyHelp() {
+    var s = aiChatOpen();
+    var msg = { id: uid("p"), author: state.me, text: "לא הצלחתי לחבר את המפתח של Gemini. אפשר עזרה?", ts: Date.now(), reactions: {} };
+    s.messages.push(msg);
+    saveDirect(function () { return [window.LADAAT_DB.rows.post(msg, s.id, null)]; });
+    render();
+    aiCheckPost(s, null, msg);
+    toast("אפשר לשלוח לעוזר AI גם צילום מסך של מה שאתה רואה");
+  }
+  // a key pasted into a message was hidden before saving (site/db.js, keyHide): a quiet word, once in a while
+  window.addEventListener("ladaat:keypasted", function () {
+    if (Date.now() - (keyCall.told || 0) < 60000) return;
+    keyCall.told = Date.now();
+    toast("נראה שהדבקת מפתח. כדאי לחבר אותו בדף ׳הוספת מפתח AI אישי׳.");
+  });
+  function keyCall(body, er) {
+    keyBusy = true; renderMain();
+    return window.LADAAT_DB.ai(body).then(function (st) { keyBusy = false; keyState = st || { on: false }; renderMain(); return st; },
+      function (e) { keyBusy = false; renderMain(); var x = document.getElementById("key-err"); if (x) x.textContent = (e && e.message) || "לא הצלחתי כרגע. נסה שוב בעוד רגע."; throw e; });
+  }
+  // the page of its own (Moshe 23.11.2026, "__aikey"): out of the personal settings. A quiet "חזרה" at its top (no arrow) goes back where the
+  // member came from, or home
+  function renderAiKey() {
+    var back = h("button", { class: "side-empty-link key-back", type: "button", style: "display:block;width:max-content;margin:0 0 4px;margin-inline-end:auto", onclick: function () {
+      if (typeof hist !== "undefined" && hist.back.length) goBack(); else go("__home");
+    } }, "חזרה");
+    return h("div", { class: "main profile-page settings-page aikey-page" },
+      back,
+      h("div", { class: "head" }, h("h2", { text: "עוזר AI: מפתח אישי" })),
+      keyPanel(true) || h("p", { class: "legend", text: "עוזר AI כבוי כרגע." }));
+  }
+  function keyPanel(page) {
+    if (!(LIVE || keyDemo) || !FEATURES.ai || !aiCfg().enabled || offlineNow()) return null;
+    if (!keyState && keyDemo) keyState = { on: false, keys: [] };
+    if (!keyState) { keyState = { loading: true }; window.LADAAT_DB.ai({ action: "key_status" }).then(function (st) { keyState = st || { on: false }; renderMain(); }, function () { keyState = { on: false }; renderMain(); }); }
+    var head = page ? null : h("h4", null, "עוזר AI: מפתח אישי");
+    if (keyState.loading) return h("div", { class: "panel prefs-panel key-panel" }, head, h("p", { class: "sub", text: "רגע…" }));
+    var er = h("div", { class: "err", id: "key-err", "aria-live": "polite" });
+    var keys = keyState.keys || (keyState.on ? [{ id: null, last4: keyState.last4, bad: keyState.bad }] : []);
+    if (!keys.length) keyAdding = false;
+    // several keys (Moshe 23.11.2026, update-223): the list, each with its last four and its own "ניתוק"; the representative takes them in turn
+    var mine = keys.length ? h("div", { class: "panel prefs-panel key-panel" }, head,
+      h("p", { class: "key-list-h", text: keys.length === 1 ? "המפתח שלך מחובר." : "המפתחות שלך מחוברים (" + keys.length + ")." }),
+      h("ul", { class: "key-list" }, keys.map(function (k) {
+        return h("li", null,
+          h("span", null, h("span", { class: "dot" }), "המפתח שמסתיים ב-", h("bdi", { dir: "ltr", text: k.last4 || "" }),
+            k.bad ? h("span", { class: "key-bad", text: " · Google הפסיק לקבל אותו. אפשר לנתק אותו." }) : null),
+          h("button", { class: "act", type: "button", disabled: keyBusy, onclick: function () {
+            keyCall({ action: "key_drop", id: k.id || undefined }, er).then(function () { toast("המפתח נותק ונמחק"); }, function () {});
+          } }, "ניתוק"));
+      })),
+      h("p", { class: "sub", text: keys.length > 1
+        ? "עוזר AI עונה לך דרך המפתחות שלך, אחד אחרי השני. כשהמכסה של כולם נגמרת באותו יום, הוא ממשיך כרגיל דרך האתר."
+        : "עוזר AI עונה לך דרך המפתח שלך. כשהמכסה שלו נגמרת באותו יום, הוא ממשיך כרגיל דרך האתר." }),
+      // on by default (Moshe 23.11.2026), and plain about it: on, and it can be turned off at any moment
+      h("label", { class: "pref" },
+        h("input", { type: "checkbox", checked: !!keyState.donate, disabled: keyBusy, onchange: function (e) {
+          var on = e.target.checked;
+          keyCall({ action: "key_donate", on: on }, er).then(function () { toast(on ? "תודה. המפתח שלך יעזור גם לחברים אחרים" : "המפתח שלך כבר לא משמש חברים אחרים"); }, function () {});
+        } }),
+        h("span", null, "לאפשר לחברים אחרים להשתמש במפתח שלך", h("small", { text: keyState.donate
+          ? "דלוק. המפתח שלך עוזר לחברים אחרים כשהמכסה שלהם נגמרת" + (keyState.helped ? ", והשתמשו בו החודש " + keyState.helped + " פעמים" : "") + ". אפשר לכבות בכל רגע."
+          : "כבוי. אם תדליק, המפתח שלך יעזור לחברים אחרים כשהמכסה שלהם נגמרת. אפשר לכבות בכל רגע." }))),
+      keyAdding || keys.length >= 5 ? null : h("div", { class: "key-more" },
+        h("button", { class: "act", type: "button", onclick: function () { keyAdding = true; renderMain(); } }, "הוספת מפתח נוסף"),
+        h("span", { text: "מפתח נוסף עוזר רק אם הוא מפרויקט חדש ב-Google." })),
+      keyAdding ? null : er) : null;
+    if (keys.length && !keyAdding) return mine;
+    var adding = keys.length > 0;
+    // a password box (the security report, 23.11.2026): the key is not shown on the screen, not kept by the browser, and the bug flag's
+    // picture leaves it out (bf-secret, 37-bug-flag.js)
+    var inp = h("input", { id: "key-box", class: "bf-secret", dir: "ltr", type: "password", autocomplete: "off", spellcheck: "false", "data-lpignore": "true", placeholder: "הדבק כאן את המפתח", "aria-label": "המפתח" });
+    function step(st, i) {
+      var link = st.link ? h("a", { class: "btn sm key-open", href: "https://aistudio.google.com/apikey", target: "_blank", rel: "noopener noreferrer" }, "פתיחת הדף של Google") : null;
+      // another key needs another project, so another name: ladaat2, ladaat3...
+      var w = st.word && adding ? st.word + (keys.length + 1) : st.word;
+      var word = w ? h("div", { class: "key-word" }, h("bdi", { dir: "ltr", text: w }),
+        h("button", { class: "btn sm", type: "button", onclick: function () {
+          (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(w) : Promise.reject()).then(function () { toast("הועתק. עכשיו אפשר להדביק בשורה של Google (Ctrl+V)"); }, function () { toast("כתוב את המילה " + w); });
+        } }, "העתקה")) : null;
+      var kb = st.keys ? h("div", { class: "key-keys", dir: "ltr" }, st.keys.map(function (k, j) { return [j ? h("span", { class: "plus", text: "+" }) : null, h("kbd", { text: k })]; })) : null;
+      return h("li", null,
+        st.shot ? keyShot(st.shot) : null,
+        h("div", { class: "key-say" },
+          h("span", { class: "key-n", text: String(i + 1) }),
+          h("div", null,
+            st.lines.map(function (l) { return h("p", null, keyText(l)); }),
+            link, word, kb,
+            (st.after || []).map(function (l) { return h("p", null, keyText(l)); }),
+            st.warn ? h("p", { class: "key-warn" }, keyText(st.warn)) : null,
+            st.sub ? h("p", { class: "key-sub" }, keyText(st.sub)) : null)));
+    }
+    var form = h("form", { class: "panel prefs-panel key-panel", onsubmit: function (e) {
+      e.preventDefault();
+      var v = inp.value.replace(/\s+/g, "");
+      inp.value = "";   // the key is not kept on the page, also when it did not work
+      if (!v) { er.textContent = "צריך להדביק את המפתח שהעתקת."; return; }
+      keyCall({ action: "key_set", key: v }, er).then(function (st) { keyAdding = false; renderMain(); toast(st && st.same ? "המפתח הזה כבר מחובר" : "המפתח חובר"); }, function () {});
+    } },
+      adding ? h("h4", null, "מפתח נוסף") : head,
+      adding
+        ? h("p", { class: "key-warn" }, keyText("מפתח נוסף עוזר רק אם יצרת אותו בפרויקט חדש: בצעד 3 בוחרים ״Create API key in new project״, ובצעד 5 כותבים שם חדש. מפתח מאותו פרויקט חולק את אותה מכסה, ולא מוסיף כלום."))
+        : h("p", { class: "sub", text: "מפתח הוא מעין סיסמה חינמית מ-Google. איתו עוזר AI עונה לך בלי להיעצר. זה לוקח כמה דקות, ואתה עושה את זה פעם אחת." }),
+      h("ol", { class: "key-steps" }, KEY_STEPS.map(step)),
+      h("div", { class: "key-paste" }, inp, h("button", { class: "btn btn-main key-go", type: "submit", disabled: keyBusy }, keyBusy ? "בודק…" : "חיבור")),
+      er,
+      h("div", { class: "key-stuck" },
+        adding ? h("button", { class: "act", type: "button", onclick: function () { keyAdding = false; renderMain(); } }, "ביטול") : null,
+        h("button", { class: "act", type: "button", onclick: keyHelp }, "לא הצלחתי"),
+        h("span", { text: "עוזר AI יעזור לך, בחינם. אפשר לשלוח לו צילום מסך." })),
+      adding ? null : h("p", { class: "sub key-note", text: "אחרי החיבור, המפתח שלך יעזור גם לחברים אחרים כשהמכסה שלהם נגמרת. אפשר לכבות את זה בכל רגע." }),
+      h("p", { class: "sub key-note", text: "המפתח נשמר מוצפן. אף אחד לא רואה אותו, גם לא ההנהלה." }));
+    return adding ? h("div", null, mine, form) : form;
+  }
+  // "עוזר AI, כמעט בלי מגבלה" (Moshe 23.11.2026, his own words): a window that leads to the key page, once in every ten visits until the
+  // member connects a key; then never again. A visit is as for the inspirations: an opening of the site (the first page of a tab), or a
+  // return after half an hour away; a refresh is not one. The count is kept on the server (prefs.keyVisits, and prefs.keyNoteAt: the visit it
+  // was last shown in), so it is one count on every computer; "לא עכשיו" closes it until the next time. Not for the test account "לדעת את
+  // השם", not on the demo site, not on Shabbat or Yom Tov, and never over writing, another window or the tour. Its own window (the site's modal frame)
+  var keyVisitCounted = false;
+  function keyVisit() {
+    if (keyVisitCounted || !LIVE || !state.me) return;
+    keyVisitCounted = true;
+    var fresh = false, at = 0;
+    try { fresh = !sessionStorage.getItem("ladaat-key-visit"); sessionStorage.setItem("ladaat-key-visit", "1"); } catch (e) { fresh = true; }
+    try { at = +localStorage.getItem("ladaat-key-at") || 0; localStorage.setItem("ladaat-key-at", String(Date.now())); } catch (e) {}
+    if (!fresh && Date.now() - at < 30 * 60 * 1000) return;
+    var p = prefsOf(state.me);
+    p.keyVisits = (p.keyVisits || 0) + 1;
+    // who saw the window once before this rule waits ten visits from now
+    if (p.keyNote && p.keyNoteAt == null) p.keyNoteAt = p.keyVisits;
+    save();
+  }
+  // the time of this visit is kept fresh while the member is here, so half an hour away is counted from when he left
+  setInterval(function () { if (LIVE && !document.hidden) try { localStorage.setItem("ladaat-key-at", String(Date.now())); } catch (e) {} }, 5 * 60 * 1000);
+  function keyNoteDue() {
+    if (!LIVE || DEMO_SITE || !state.me || !FEATURES.ai || !aiCfg().enabled || quietNow() || document.hidden || offlineNow()) return false;
+    if (state.me === TEST_ACCOUNT) return false;   // TEST_ACCOUNT: "לדעת את השם"
+    keyVisit();
+    var p = prefsOf(state.me);
+    if (p.keyHas || !p.keyVisits || (p.keyNoteAt != null && p.keyVisits - p.keyNoteAt < 10)) return false;
+    var w = document.activeElement && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName);
+    return !w && !ui.modal && ui.tour == null && !document.getElementById("overlay") && !document.getElementById("key-note");
+  }
+  function keyNoteTick() {
+    if (!keyNoteDue() || keyNoteTick.busy) return;
+    keyNoteTick.busy = true;
+    // only for a member with no key: the server says (the key itself never comes to the page)
+    window.LADAAT_DB.ai({ action: "key_status" }).then(function (st) {
+      keyNoteTick.busy = false;
+      var p = prefsOf(state.me);
+      if (st && st.on) { keyState = st; p.keyHas = true; save(); return; }   // a key is connected: never again
+      if (!keyNoteDue()) return;
+      p.keyNote = true; p.keyNoteAt = p.keyVisits; save();
+      keyNote();
+    }, function () { keyNoteTick.busy = false; });
+  }
+  function keyNote() {
+    var overlay;
+    function close() { if (overlay) overlay.remove(); document.removeEventListener("keydown", onKey); }
+    function onKey(e) { if (e.key === "Escape") close(); }
+    var box = h("div", { class: "modal key-note", role: "dialog", "aria-modal": "true", "aria-label": "עוזר AI, כמעט בלי מגבלה" },
+      h("button", { class: "modal-x", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: close }, "✕"),
+      h("h3", { text: "עוזר AI, כמעט בלי מגבלה" }),
+      h("p", { text: "אפשר לחבר לעוזר AI מפתח חינמי משלך, ואז רוב השימוש בו יהיה בלי מכסה." }),
+      h("p", { text: "החיבור קל מאוד, כמה לחיצות בלבד. בהגדרות האישיות יש הדרכה שמראה בדיוק על מה ללחוץ." }),
+      h("p", { class: "legend", text: "נשמח מאוד אם תאפשר גם לחברים אחרים להשתמש במפתח שלך, כדי שגם הם ייהנו ממנו." }),
+      h("div", { class: "row end" },
+        h("button", { class: "btn quiet", type: "button", onclick: close }, "לא עכשיו"),
+        h("button", { class: "btn", type: "button", onclick: function () {
+          close(); go("__aikey");
+        } }, "לחיבור המפתח")));
+    overlay = h("div", { class: "overlay", id: "key-note", onclick: function (e) { if (e.target === overlay) close(); } }, box);
+    document.body.appendChild(overlay);
+    document.addEventListener("keydown", onKey);
+  }
+  if (LIVE) setTimeout(function () { keyNoteTick(); setInterval(keyNoteTick, 10000); }, 6000);
+  // for a look in the demonstration (kikar.html without login): window.ladaatKeyNoteDemo() shows the window
+  else { window.ladaatKeyNoteDemo = keyNote; window.ladaatKeyGuideDemo = function (st) { keyDemo = true; keyState = st || null; keyAdding = false; go("__aikey"); }; }   // ladaatKeyGuideDemo(st): st is a state to show, e.g. { on: true, keys: [...], donate: true }
   // ---------- browser notifications: from the page only (the Notification API), no push server ----------
   // asked once, in the personal settings, never on load. A notice shows only while the site is open in a background tab, only for a reply,
   // a tag or a message in a private chat that arrived since the last look, never in the Shabbat and Yom Tov quiet hours, and it follows
   // the member's own "which updates to bring" choices. A private chat shows the name only, never the text.
   var deskBase = null;
   function deskSupported() { return typeof window.Notification === "function"; }
+  // a soft bell for a new message or a tag (Moshe 20.11.2026, sound 1 of the three he heard): the same updates as the desktop notice,
+  // not for what arrives in the discussion or chat the member has open in front of him, not in the Shabbat and Yom Tov quiet hours,
+  // at most once in 6 seconds, and never at the page's first load. The member turns it off in the personal settings ("sound").
+  // The bell is drawn in code (Web Audio): a fundamental of 784Hz and two quiet inharmonic partials, fading within a second.
+  var bellBase = null, bellLast = 0, bellCtx = null, bellBuf = null;
+  function bellPlay() {
+    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
+    bellCtx = bellCtx || new AC();
+    if (!bellBuf) {
+      var sr = bellCtx.sampleRate, n = Math.round(sr * 0.95), b = bellCtx.createBuffer(1, n, sr), d = b.getChannelData(0), peak = 0, i, t, P = 2 * Math.PI;
+      // softer (Yossi 21.11.2026: "הצפצוף חזק מידי, זה אמור להיות משהו יותר ענוג"): it swells in over 35ms instead of striking, the bright
+      // partials are quieter, and the whole is about a third as loud as before (peak .18, was .55)
+      for (i = 0; i < n; i++) { t = i / sr; var sw = Math.min(1, t / 0.035); d[i] = sw * sw * (3 - 2 * sw) * (Math.sin(P * 784 * t) * Math.exp(-t * 4.2) + 0.16 * Math.sin(P * 784 * 2.76 * t) * Math.exp(-t * 8) + 0.04 * Math.sin(P * 784 * 5.4 * t) * Math.exp(-t * 14)); peak = Math.max(peak, Math.abs(d[i])); }
+      for (i = 0; i < n; i++) d[i] = d[i] / peak * 0.18 * Math.min(1, (n - i) / (sr * 0.06));
+      bellBuf = b;
+    }
+    var go = function () { var src = bellCtx.createBufferSource(); src.buffer = bellBuf; src.connect(bellCtx.destination); src.start(); };
+    if (bellCtx.state === "suspended") bellCtx.resume().then(go, function () {}); else go();
+  }
+  function bellNotify() {
+    try {
+      if (!state.me || !PERSONAL_SETTINGS) return;
+      var pool = [];
+      myNotes(0).forEach(function (n) { if (n.kind === "reply" || n.kind === "tag" || n.kind === "favorite") pool.push({ ts: n.ts, s: n.target && n.target.s, t: n.target && n.target.t }); });
+      state.spaces.forEach(function (sp) {
+        if (sp.kind !== "chat" || sp.public || sp.circle || sp.married || !canSee(sp)) return;
+        (sp.messages || []).forEach(function (p) { if (p.author !== state.me && !blockLevel(p.author) && !p.deleted && !p.pending) pool.push({ ts: p.ts, s: sp.id }); });
+      });
+      var newest = pool.reduce(function (m, x) { return Math.max(m, x.ts); }, 0);
+      if (bellBase == null) { bellBase = newest; return; }
+      var fresh = pool.filter(function (x) { return x.ts > bellBase; });
+      bellBase = Math.max(bellBase, newest);
+      // what arrives where the member is looking right now is not rung for
+      if (!document.hidden) fresh = fresh.filter(function (x) { return !(x.s && x.s === ui.space && (!x.t || !ui.thread || x.t === ui.thread)); });
+      if (!fresh.length || (prefsOf(state.me).off || {}).sound || quietNow() || Date.now() - bellLast < 6000) return;
+      bellLast = Date.now(); bellPlay();
+    } catch (e) {}
+  }
   function deskNotify() {
+    bellNotify();
     try {
       if (!LIVE || !state.me || !deskSupported()) return;
       var pool = [];
       myNotes(0).forEach(function (n) { if (n.kind === "reply" || n.kind === "tag" || n.kind === "favorite") pool.push({ ts: n.ts, id: n.id, note: n }); });
       state.spaces.forEach(function (s) {
         if (s.kind !== "chat" || s.public || s.circle || s.married || !canSee(s)) return;
@@ -232,13 +519,13 @@
           h("button", { class: "btn quiet sm", type: "button", onclick: function () { setBlocked(id, ""); } }, "ביטול חסימה")));
       })) : h("div", { class: "where", style: "padding:0 16px 12px", text: "לא חסמת אף חבר." }));
   }
   // "מועדפים" in the personal settings: what favorites do, the list with a notice switch each, and a way to add one
   function favoritesPanel() {
     var m = favMap(), ids = Object.keys(m).filter(function (id) { return state.users.some(function (u) { return u.id === id; }); });
-    var addable = state.users.filter(function (u) { return u.id !== state.me && u.id !== AI && !m[u.id] && !blockLevel(u.id); });
+    var addable = state.users.filter(function (u) { return u.id !== state.me && u.id !== AI && !u.removed && !m[u.id] && !blockLevel(u.id); });
     var allOn = ids.length && ids.every(function (id) { return m[id].notify; });
     return h("div", { class: "panel prefs-panel", id: "fav-panel" }, h("h4", null, "מועדפים"),
       h("p", { class: "sub", text: "חברים שסימנת כמועדפים באים ראשונים ברשימות ובעדכונים: הדיונים שלהם והודעותיהם לפני כל השאר. אפשר גם לקבל התראה כשמועדף פותח דיון חדש או כותב בדיון, לכל מועדף בנפרד או לכולם. הרשימה פרטית. אפשר להוסיף גם בכוכב שבפרופיל של חבר." }),
       ids.length ? h("label", { class: "pref", for: "fav-all" },
         h("input", { type: "checkbox", id: "fav-all", checked: !!allOn, onchange: function (e) { setFavNotifyAll(e.target.checked); } }), h("span", null, "התראה על כל המועדפים")) : null,
       ids.length ? h("ul", { class: "act-list" }, ids.map(function (id) {
@@ -268,12 +555,75 @@
       h("h4", null, "שינוי סיסמה"),
       h("label", { class: "field", for: "cp-pw1" }, "סיסמה חדשה", p1),
       h("label", { class: "field", for: "cp-pw2" }, "הסיסמה שוב", p2),
       er,
       h("div", { class: "row" }, h("button", { class: "btn sm", type: "submit" }, "החלפת הסיסמה")));
   }
+  // a member's work on his page (Moshe 22.11.2026, from Yossi 1d21dff8): three quiet tabs over one list. "הודעות" as before; "נושאים שפתח",
+  // the discussions and articles he opened; "תכנים שהוסיף", what else he gave the site: inspirations, polls, files, margin notes, meetings.
+  // Only what the viewer may see: places he is not in (closed forums, married places) never come in (visibleThreads, canSee, visibleEvents)
+  function profileWorks(id, mine, recent) {
+    var tab = ui.pfTab && ui.pfTab.id === id ? ui.pfTab.t : "msgs";
+    var topics = visibleThreads().filter(function (t) { return t.author === id && t.kind !== "inspiration"; })
+      .map(function (t) { var last = t.posts.reduce(function (m, p) { return Math.max(m, p.ts || 0); }, t.ts || 0); return { t: t, ts: last }; })
+      .sort(function (a, b) { return b.ts - a.ts; }).slice(0, 12);
+    function works() {
+      var out = [];
+      visibleThreads().forEach(function (t) { if (t.author === id && t.kind === "inspiration") out.push({ kind: "השראה", title: snippet(inspText(t), 90), ts: t.ts, open: function () { go(t.spaceId, t.id); } }); });
+      allItems().forEach(function (x) {
+        if (x.p.author !== id || x.s.kind !== "forum" || x.p.deleted || x.p.pending || (x.t && threadHidden(x.t))) return;
+        var at = function () { go(x.s.id, x.t ? x.t.id : null, x.p.id); };
+        if (x.p.poll) out.push({ kind: "סקר", title: snippet(x.p.poll.q, 90), ts: x.p.ts, open: at });
+        (x.p.files || []).forEach(function (fl) { if (fl && !fl.voice) out.push({ kind: /^image/.test(fl.type || "") ? "תמונה" : "קובץ", title: fl.name || "קובץ", ts: x.p.ts, open: at }); });
+      });
+      (state.margins || []).forEach(function (n) {
+        if (n.by !== id) return;
+        var c = findPost(n.post); if (!c || !c.s || !canSee(c.s) || (c.t && threadHidden(c.t))) return;
+        out.push({ kind: "הערה בשוליים", title: snippet(n.text, 90), ts: n.ts, open: function () { go(c.s.id, c.t ? c.t.id : null, n.post); } });
+      });
+      (typeof visibleEvents === "function" ? visibleEvents() : []).forEach(function (e) { if (e.by === id) out.push({ kind: S("סיום"), title: e.title, ts: e.ts, open: function () { go("__events"); } }); });
+      return out.sort(function (a, b) { return b.ts - a.ts; }).slice(0, 14);
+    }
+    function pick(t) { ui.pfTab = { id: id, t: t }; renderMain(); }
+    var tabs = h("span", { class: "pf-tabs", role: "tablist" }, [["msgs", "הודעות"], ["topics", mine ? "נושאים שפתחת" : "נושאים שפתח"], ["works", mine ? "תכנים שהוספת" : "תכנים שהוסיף"]].map(function (x) {
+      return h("button", { type: "button", role: "tab", "aria-selected": tab === x[0] ? "true" : "false", onclick: function () { pick(x[0]); } }, x[1]);
+    }));
+    var row = function (kindLabel, title, ts, open) {
+      return h("li", null, h("button", { type: "button", onclick: open }, h("span", { class: "nm", text: title }), h("span", { class: "where", text: kindLabel + " · " + ago(ts) })));
+    };
+    var body;
+    if (tab === "topics") body = topics.length ? h("ul", { class: "act-list pf-list" }, topics.map(function (x) {
+        return row((x.t.kind === "article" ? "מאמר" : W("דיון", "חידוש")) + " · " + x.t.posts.length + " הודעות", x.t.title, x.ts, function () { go(x.t.spaceId, x.t.id); });
+      })) : h("div", { class: "empty", text: mine ? "עוד לא פתחת נושא." : "עוד לא פתח נושא." });
+    else if (tab === "works") { var w = works(); body = w.length ? h("ul", { class: "act-list pf-list" }, w.map(function (x) { return row(x.kind, x.title, x.ts, x.open); }))
+      : h("div", { class: "empty", text: mine ? "עוד לא הוספת תכנים." : "עוד לא הוסיף תכנים." }); }
+    else body = recent.length ? h("ul", { class: "feed" }, recent.map(function (x) { return feedRow(x, false); })) : h("div", { class: "empty", text: "אין הודעות להצגה." });
+    return h("div", { class: "panel" }, h("h4", null, mine ? "ההודעות האחרונות שלך" : "הודעות אחרונות", tabs), body);
+  }
+  // the member's own actions on his page (Moshe 22.11.2026, "הצעה ב"): each in a row of its own, a small sign, its name in blue and a short line on
+  // what it does, fine lines between them and no frames; "יציאה מהחשבון" alone at the end, small and grey. Each action opens a page of its own:
+  // "עריכת הפרופיל" (__editprofile), "הגדרות אישיות" (__settings), and "הוספת מפתח AI אישי" (__aikey, built by the AI helper's department),
+  // which says "מפתח AI אישי: מחובר" once a key is connected
+  function profileActions() {
+    var showKey = (LIVE || keyDemo) && FEATURES.ai && aiCfg().enabled;
+    if (showKey && !keyState && LIVE && !offlineNow()) {
+      keyState = { loading: true };
+      window.LADAAT_DB.ai({ action: "key_status" }).then(function (st) { keyState = st || { on: false }; renderMain(); }, function () { keyState = { on: false }; renderMain(); });
+    }
+    var keyOn = !!(keyState && keyState.on);
+    function item(ic, name, sub, onclick) {
+      return h("li", null, h("button", { type: "button", onclick: onclick }, icon(ic), h("b", { text: name }), h("small", { text: sub })));
+    }
+    return h("div", { class: "pf-actions" },
+      h("ul", null,
+        item("edit", "עריכת הפרופיל", "תמונה, תואר, רקע וכמה מילים עליך", function () { go("__editprofile"); }),
+        PERSONAL_SETTINGS ? item("gear", "הגדרות אישיות", "קריאה, תצוגה, צליל והתראות", function () { go("__settings"); }) : null,
+        showKey ? item("lock", keyOn ? "מפתח AI אישי: מחובר" : "הוספת מפתח AI אישי",
+          keyOn ? "עוזר AI עונה לך דרך המפתח שלך" : "עוזר AI עונה לך דרך המפתח שלך, במכסה החינמית שלו", function () { go("__aikey"); }) : null),
+      LIVE ? h("div", { class: "pf-foot" }, h("button", { class: "pf-out", type: "button", onclick: signOutNow }, "יציאה מהחשבון")) : null);
+  }
   function renderProfile(id) {
     var u = user(id), mine = id === state.me;
     var items = allItems().filter(function (x) { return x.p.author === id; });
     var shared = state.spaces.filter(function (s) { return canSee(s) && members(s).indexOf(id) !== -1; });
     var reacts = 0, threadsOpened = 0;
     allItems().forEach(function (x) {
@@ -289,19 +639,17 @@
         memberCard(id),
         u.background ? h("p", { class: "pbg" }, h("b", { text: "רקע: " }), u.background) : null,
         // the card has room for one short line; a longer "על עצמי" is shown whole under it
         u.bio && u.bio.length > BIO_ON_CARD ? h("p", { class: "pbio pbio-full" }, h("b", { text: "על עצמי: " }), u.bio) : null,
         !u.bio && mine ? h("p", { class: "pbio muted", text: "עוד לא כתבת כמה מילים על עצמך." }) : null,
         mine ? learningEditor() : null,
-        h("div", { class: "row" },
-          mine ? h("button", { class: "btn sm", type: "button", onclick: function () { openModal({ kind: "profile" }); } }, "עריכת הפרופיל")
-               : h("button", { class: "btn sm", type: "button", onclick: function () { dmWith(id); } }, "שליחת הודעה פרטית"),
+        mine ? profileActions() : h("div", { class: "row" },
+          h("button", { class: "btn sm", type: "button", onclick: function () { dmWith(id); } }, "שליחת הודעה פרטית"),
           !mine && id !== AI ? h("button", { class: "btn quiet sm fav-btn", type: "button", "aria-pressed": isFav(id) ? "true" : "false", title: "מועדפים באים ראשונים ברשימות, ואפשר לקבל התראה כשהם כותבים. ההגדרות בהגדרות האישיות.", onclick: function () { setFav(id, !isFav(id), false); toast(isFav(id) ? "נוסף למועדפים" : "הוסר מהמועדפים"); } }, icon("star"), isFav(id) ? "הסרה מהמועדפים" : "הוספה למועדפים") : null,
           !mine && !u.admin && id !== AI ? blockControls(id) : null,
-          mine && PERSONAL_SETTINGS ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { go("__settings"); } }, "הגדרות אישיות") : null,
-          mine && LIVE ? h("button", { class: "btn quiet sm", type: "button", onclick: signOutNow }, "יציאה מהחשבון") : null)) :
+          null)) :
       h("div", { class: "profile-head panel" },
         avatar(id, "xl"),
         h("div", { class: "pinfo" },
           h("h2", { text: u.name }),
           u.title ? h("div", { class: "title", text: u.title }) : null,
           u.email && !prefsOf(u.id).hideMail ? h("div", { class: "since" }, "מייל: ", h("a", { href: "mailto:" + u.email, dir: "ltr", text: u.email })) : null,
@@ -316,24 +664,29 @@
         stat(threadsOpened, W("דיונים שנפתחו", "חידושים שנכתבו")),
         stat(reacts, mine ? "סימונים שקיבלת" : "סימונים שקיבל"),
         stat(shared.length, mine ? "מרחבים שאתה חבר בהם" : "מרחבים משותפים לך")),
       // with PERSONAL_SETTINGS the email choices live with the other personal choices, in "הגדרות אישיות"
       mine && !PERSONAL_SETTINGS ? emailPrefsPanel() : null,
       h("div", { class: "home-grid" },
-        h("div", { class: "panel" }, h("h4", null, mine ? "ההודעות האחרונות שלך" : "הודעות אחרונות"),
-          recent.length ? h("ul", { class: "feed" }, recent.map(function (x) { return feedRow(x, false); })) : h("div", { class: "empty", text: "אין הודעות להצגה." })),
+        profileWorks(id, mine, recent),
         h("div", { class: "panel" }, h("h4", null, mine ? "המרחבים שלך" : "מרחבים משותפים"),
           h("ul", { class: "act-list" }, shared.map(function (s) {
             return h("li", null, h("button", { type: "button", onclick: function () { go(s.id); } },
               h("span", { class: "nm", text: spaceTitle(s) }),
               h("span", { class: "where", text: s.public ? "פתוח לכולם" : "פרטי" })));
           }))))
     );
   }
 
-  function profileModal() {
+  // "עריכת הפרופיל" as a page of its own (Moshe 22.11.2026): the same form, with a quiet "חזרה"; saving or cancelling goes back to the profile
+  function renderEditProfile() {
+    return h("div", { class: "main edit-profile-page" },
+      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { goProfile(state.me); } }, "חזרה"), h("h2", { text: "עריכת הפרופיל" })),
+      profileModal(true));
+  }
+  function profileModal(asPage) {
     var u = me();
     var photo = u.photo || "";
     var prev = h("span", { id: "pf-prev" }, avatar(state.me, "xl"));
     var err = h("div", { class: "err", "aria-live": "polite" });
     var titleIn = h("input", { id: "pf-title", type: "text", placeholder: "לדוגמה: מגיד שיעור, חוקר מחשבה" }); titleIn.value = u.title || "";
     var bioIn = h("textarea", { id: "pf-bio", rows: 4, placeholder: "כמה מילים על עצמך: מה אתה לומד, מה מעניין אותך" }); bioIn.value = u.bio || "";
@@ -347,29 +700,29 @@
     function submit(e) {
       e.preventDefault();
       var em = LIVE ? u.email : emailIn.value.trim();
       if (!LIVE && !validEmail(em)) { err.textContent = "כתובת המייל לא תקינה."; return; }
       if (!LIVE && state.users.some(function (x) { return x.id !== u.id && (x.email || "").toLowerCase() === em.toLowerCase(); })) { err.textContent = "הכתובת הזו כבר רשומה אצל חבר אחר."; return; }
       u.email = em; u.title = titleIn.value.trim(); u.bio = bioIn.value.trim(); if (PROFILE_PHOTOS) u.photo = photo || undefined;
-      save(); ui.modal = null; render(); toast("הפרופיל עודכן");
+      save(); ui.modal = null; if (asPage) goProfile(state.me); else render(); toast("הפרופיל עודכן");
     }
-    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "עריכת הפרופיל", onsubmit: submit },
-      h("h3", { text: "עריכת הפרופיל" }),
+    return h("form", asPage ? { class: "panel edit-profile", "aria-label": "עריכת הפרופיל", onsubmit: submit } : { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "עריכת הפרופיל", onsubmit: submit },
+      asPage ? null : h("h3", { text: "עריכת הפרופיל" }),
       PROFILE_PHOTOS ? h("div", { class: "row", style: "gap:16px" }, prev,
         h("div", { class: "field", style: "flex:1" }, h("label", { for: "pf-photo" }, "תמונת פרופיל"), file,
           photo ? h("button", { class: "act", type: "button", style: "align-self:flex-start", onclick: function () {
             photo = ""; prev.replaceChildren(h("span", { class: "av xl", text: u.name.charAt(0) }));
           } }, "הסרת התמונה") : null)) : h("div", { class: "row" }, prev),
       h("label", { class: "field", for: "pf-email" }, "כתובת מייל", emailIn,
         LIVE ? h("small", { class: "where", text: "זו הכתובת שאיתה נכנסים לאתר. לשינוי שלה, כתוב להנהלה ב״פנייה להנהלה״." }) : null),
       h("label", { class: "field", for: "pf-title" }, "תפקיד או תיאור קצר", titleIn),
       h("label", { class: "field", for: "pf-bio" }, "על עצמי", bioIn),
       err,
       h("div", { class: "row end" },
-        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
-        h("button", { class: "btn", type: "submit" }, "שמירה")));
+        h("button", { class: "btn quiet", type: "button", onclick: asPage ? function () { goProfile(state.me); } : closeModal }, "ביטול"),
+        h("button", { class: asPage ? "btn btn-main" : "btn", type: "submit" }, "שמירה")));
   }
 
   function newThreadForm(s, fixedKind, opts) {
     var titleId = "nt-title-" + s.id, bodyId = "nt-body-" + s.id, absId = "nt-abs-" + s.id, srcKey = "new-" + s.id;
     var err = h("div", { class: "err", "aria-live": "polite" });
     // the draft keeps more than the words: the kind, the discussion types, the tags and the sources, one set per place (ui.drafts["nt-meta-…"])
@@ -485,22 +838,22 @@
         nav ? null : kindSeg),
       nav ? [bodyBlock, choose, titleBlock, absBlock] : [titleBlock, absBlock, bodyBlock],
       moreBlock,
       pv ? pv.box : null,
       DRAFTS_LIST && myPref("drafts") ? h("span", { class: "wc", id: "wc-" + bodyId, text: wordCount(ui.drafts[bodyId]) }) : null,
       // the title is suggested from what was written, so the button sits under the body and fills the title field above
-      aiUse("title", s) && kind !== "inspiration" ? h("div", { class: "row" }, h("button", { class: "act ai-ask", type: "button", disabled: !!ui.aiTitle,
-        onclick: function () { suggestTitle(s, titleId, bodyId, err); } }, ui.aiTitle ? "מנסח כותרת…" : "✦ הצעת כותרת לפי מה שכתבת")) : null,
+      // ״עזור לי לנסח״ (משה 19.11.2026): כותרת וניסוח חד יותר של השאלה הפותחת, כהצעה שהחבר מקבל או לא (29: phraseBox)
+      aiUse("title", s) && kind !== "inspiration" ? phraseBox(s, titleId, bodyId, err) : null,
       (ui.src[srcKey] || []).length ? h("div", { class: "src-chips" }, ui.src[srcKey].map(function (x) { return h("span", { class: "src-chip", text: "מקור: " + x.ref }); })) : null,
       ui.srcOpen[srcKey] ? srcForm(srcKey) : null,
       attChips(srcKey), pollChip(srcKey), ui.pollOpen[srcKey] ? pollForm(srcKey) : null,
       h("span", { class: "draft-note", id: "draft-note-" + bodyId, text: ui.drafts[bodyId] ? "הטיוטה נשמרה" : "" }),
       FEATURES.tags && kind !== "inspiration" ? h("div", { class: "field", style: "font-weight:600" }, "תגיות", picks) : null,
       h("div", { class: "row" },
         composerExtras(srcKey, true), pv ? pv.btn : null,
-        h("span", { class: "spacer" }), h("span", { class: "hint", text: "Ctrl+Enter מפרסם · Enter לשורה חדשה · @ לתיוג" }), err, h("button", { class: "btn", type: "submit" }, "פרסום")));
+        h("span", { class: "spacer" }), h("span", { class: "hint", text: "Ctrl+Enter מפרסם · Enter לשורה חדשה · @ לתיוג" }), err, h("button", { class: "btn btn-main", type: "submit" }, "פרסום")));
   }
   // publishing has its own page; buttons elsewhere just lead here
   function openPublish(sid, kind) { ui.pubSpace = sid || "general"; ui.newKind = kind || "article"; ui.pubDest = null; ui.pubSub = null; go("__publish"); }
   // the navigation trial: where a writing goes is chosen by KIND, in one row of quiet tiles; only then, when needed, which private forum or chat (the member's own)
   // or which topic, and then the type where it applies (a discussion, an article; השראות is its own destination)
   var PUB_DESTS = [["open", "בית המדרש", "book", "הפורום הפתוח לכולם"], ["chat", "הצ'אט", "chat", "הצ'אט הפתוח"], ["pforum", "פורום פרטי", "people", "לחבורה שלך"],
@@ -612,13 +965,13 @@
       return h("li", null, h("div", { class: "feed-row saved-row" },
         h("button", { class: "saved-open", type: "button", onclick: onOpen }, h("span", { class: "t" }, h("b", { text: label }), h("span", { class: "where", text: where }))),
         h("button", { class: "act", type: "button", onclick: onDrop }, "מחיקת הטיוטה")));
     }
     return h("div", { class: "main" },
       h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { go("__home"); } }, "לבית המדרש"), h("h2", { text: "הטיוטות שלי" }), h("span", { class: "chip pub", text: String(d.n) })),
-      h("p", { class: "legend", text: "מה שהתחלת לכתוב ולא פורסם. הטיוטות נשמרות לבד, ורק בדפדפן הזה. לחיצה על טיוטה פותחת אותה במקום שבו כתבת." }),
+      h("p", { class: "legend", text: LIVE && draftsMerge.done ? "מה שהתחלת לכתוב ולא פורסם. הטיוטות נשמרות לבד, רק לך, והן מחכות לך גם במחשב אחר שתיכנס ממנו. לחיצה על טיוטה פותחת אותה במקום שבו כתבת." : "מה שהתחלת לכתוב ולא פורסם. הטיוטות נשמרות לבד, ורק בדפדפן הזה. לחיצה על טיוטה פותחת אותה במקום שבו כתבת." }),
       d.posts.length ? h("div", { class: "panel" }, h("h4", null, "פרסומים חדשים"), h("ul", { class: "feed" }, d.posts.map(function (x) {
         var sp = space(x.sid), label = x.title || x.body.split(/\s+/).slice(0, 9).join(" ") || "טיוטה ללא כותרת";
         var extras = [(x.meta.kind === "article" ? "מאמר" : null), (x.meta.flavors || []).map(function (k) { return FLAVORS[k]; }).join(" · ") || null, (x.meta.tags || []).length ? (x.meta.tags || []).join(", ") : null, x.body ? wordCount(x.body) : null].filter(Boolean);
         return row(label, (sp.public ? "בית המדרש" : sp.name) + (extras.length ? " · " + extras.join(" · ") : ""),
           function () { ui.pubSpace = x.sid; ui.newKind = x.meta.kind || "thread"; go("__publish"); },
           function () { discard(["nt-title-" + x.sid, "nt-body-" + x.sid, "nt-abs-" + x.sid, "nt-meta-" + x.sid]); });
@@ -670,24 +1023,87 @@
         h("span", { class: "insp-text", text: snippet(inspText(t), 420) }),
         t.abstract ? h("span", { class: "insp-src", text: "— " + t.abstract }) : null,
         h("span", { class: "insp-by", text: user(t.author).name + " · " + ago(lastTs(t) && t.ts ? t.ts : t.ts) })));
     }));
   }
   // a quiet strip on the home page: the latest inspirations, each a sentence and its source; nothing at all when there are none
+  // how often an inspiration is shown on the home page (Moshe 22.11.2026): each one in the first two visits in which the member sees it, and after
+  // that in one visit of every seven; a new inspiration starts its own count. A visit is an opening of the site, not a redraw or a refresh: the
+  // first home page of a tab (sessionStorage), or one after half an hour away. Kept in this browser only (localStorage "ladaat-insp"): no save,
+  // nothing sent; a member on two computers counts each apart. A visit's choice is kept, so redraws within it show the same cards
+  var inspMem = null;
+  function inspMemory() {
+    if (inspMem) return inspMem;
+    var m = null; try { m = JSON.parse(localStorage.getItem("ladaat-insp") || "null"); } catch (e) {}
+    m = m && typeof m === "object" ? m : { visit: 0, at: 0, seen: {} }; m.seen = m.seen || {};
+    var fresh = false; try { fresh = !sessionStorage.getItem("ladaat-insp-visit"); sessionStorage.setItem("ladaat-insp-visit", "1"); } catch (e) { fresh = true; }
+    if (fresh || Date.now() - (m.at || 0) > 30 * 60 * 1000) m.visit = (m.visit || 0) + 1;
+    m.at = Date.now(); inspMem = m; inspKeep();
+    return m;
+  }
+  function inspKeep() {
+    try {
+      var ids = Object.keys(inspMem.seen); if (ids.length > 300) ids.sort(function (x, y) { return inspMem.seen[x].v - inspMem.seen[y].v; }).slice(0, ids.length - 300).forEach(function (k) { delete inspMem.seen[k]; });
+      localStorage.setItem("ladaat-insp", JSON.stringify(inspMem));
+    } catch (e) {}
+  }
+  // a visit after half an hour away is a new one even in the same tab; the time is kept fresh while the member is here
+  setInterval(function () { if (inspMem && !document.hidden) { inspMem.at = Date.now(); inspKeep(); } }, 5 * 60 * 1000);
+  function inspShowNow(t) {
+    var m = inspMemory(), r = m.seen[t.id];
+    if (!r) r = m.seen[t.id] = { n: 0, v: 0, show: true };
+    if (r.v !== m.visit) { r.n++; r.v = m.visit; r.show = r.n <= 2 || (r.n - 2) % 7 === 0; inspKeep(); }
+    return r.show;
+  }
   function inspirationStrip() {
     if (!navOn()) return null;
     var list = visibleThreads().filter(function (t) { var sp = space(t.spaceId); return t.kind === "inspiration" && sp && sp.public; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 3);
+    list = list.filter(inspShowNow);
     if (!list.length) return null;
     return h("section", { class: "insp-strip", "aria-label": "השראות" },
       h("div", { class: "insp-head" }, h("span", { class: "insp-kicker", text: "השראה" }), h("span", { class: "spacer" }),
         h("button", { class: "act", type: "button", onclick: function () { if (INSP_PAGE) go("__insp"); else { ui.forumTab = "insp"; go("general"); } } }, "כל ההשראות")),
       h("div", { class: "insp-row" }, list.map(function (t) {
         return h("button", { type: "button", class: "insp-card", onclick: function () { go(t.spaceId, t.id); } },
           h("span", { class: "insp-text", text: snippet(inspText(t), 200) }), t.abstract ? h("span", { class: "insp-src", text: "— " + t.abstract }) : null);
       })));
   }
+  // "אחרונות" (FORUM_RECENT): the newest messages of the discussions in view (the filters above still apply), newest first: a few words of each,
+  // who wrote it, in which discussion and when. A click opens the message in its discussion
+  function recentPosts(s, threads) {
+    var xs = [];
+    threads.forEach(function (t) { t.posts.forEach(function (p) { if (!p.deleted && !p.pending && !isBlocked(p.author)) xs.push({ t: t, p: p }); }); });
+    xs.sort(function (a, b) { return b.p.ts - a.p.ts; });
+    xs = xs.slice(0, 40);
+    if (!xs.length) return h("div", { class: "panel" }, h("div", { class: "empty", text: "עוד לא נכתבו כאן הודעות." }));
+    return h("div", { class: "panel" }, h("ul", { class: "threads recent-posts" }, xs.map(function (x) {
+      var open = function () { go(s.id, x.t.id, x.p.id); };
+      return h("li", null, h("div", { class: "thread-row", role: "button", tabindex: "0", onclick: open, onkeydown: function (e) { if (e.key === "Enter") open(); } },
+        h("span", { class: "t" },
+          h("span", { class: "row", style: "gap:8px" },
+            h("b", { text: user(x.p.author).name }),
+            h("span", { class: "where", text: (x.t.kind === "article" ? "במאמר" : "ב" + W("דיון", "חידוש")) + " ״" + snippet(x.t.title, 70) + "״" }),
+            h("span", { class: "spacer" }),
+            h("span", { class: "where", title: new Date(x.p.ts).toLocaleString("he-IL"), text: ago(x.p.ts) })),
+          h("span", { class: "last-msg" }, h("span", { class: "txt", text: snippet(x.p.text, 220) })))));
+    })));
+  }
+  // the button that leads to "אחרונות" (Moshe 18.11.2026: not a bar and not a switch, one button that brings the member there).
+  // Three looks for Moshe to choose from (RECENT_LOOK, config.js recentLook):
+  //   1: a quiet blue text link with a small icon in the forum's head, beside "נדודים" (16-postmodern: wanderBtn)
+  //   2: a small pill beside "כתיבה חדשה"
+  //   3: a line in the display font above the list, with a small gold mark, like a heading in a sefer
+  function recentOpen(s) { ui.forumRecent = s.id; renderMain(); toTop(); }
+  function recentBtn(s, look) {
+    look = look || RECENT_LOOK;
+    var tip = "ההודעות האחרונות מכל הדיונים, החדשה ראשונה";
+    if (look === 1) return h("button", { class: "wander-btn recent-link", type: "button", title: tip, onclick: function () { recentOpen(s); } }, icon("msgs"), "אחרונות");
+    if (look === 2) return h("button", { class: "recent-pill", type: "button", title: tip, onclick: function () { recentOpen(s); } }, icon("msgs"), "ההודעות האחרונות");
+    return h("div", { class: "recent-line" }, h("button", { type: "button", title: tip, onclick: function () { recentOpen(s); } },
+      h("span", { class: "rl-orn", "aria-hidden": "true", text: "❦" }), h("span", { text: "ההודעות האחרונות בפורום" })));
+  }
   function renderThreadList(s) {
     var all = threadsOf(s.id);
     // the navigation trial: the open forum holds all the writing, in tabs (הכול, דיונים, מאמרים, השראות)
     var tab = navOn() && s.id === "general" ? (ui.forumTab || "all") : null;
     function tabOf(t) { return t.kind === "article" ? "articles" : t.kind === "inspiration" ? "insp" : "disc"; }
     if (tab && tab !== "all") all = all.filter(function (t) { return tabOf(t) === tab; });
@@ -705,27 +1121,41 @@
         var nx = bs[(i + (e.key === "ArrowLeft" ? 1 : -1) + bs.length) % bs.length]; nx.click();
         var lab = nx.textContent; setTimeout(function () { var b = [].slice.call(document.querySelectorAll(".forum-tabs button")).find(function (x) { return x.textContent === lab; }); if (b) b.focus(); }, 0);
       } },
       [["all", "הכול"], ["disc", "דיונים"], ["articles", "מאמרים"], ["insp", "השראות"]].map(function (x) {
         return h("button", { type: "button", role: "tab", "aria-selected": tab === x[0] ? "true" : "false", onclick: function () { if (x[0] === "insp" && INSP_PAGE) { go("__insp"); return; } ui.forumTab = x[0]; ui.tag = null; ui.flavorFilter = null; renderMain(); } }, x[1]);
       }));
+    // "אחרונות" (Moshe 18.11.2026): its own view, reached by one quiet button (recentBtn, three looks: RECENT_LOOK), with a way back to the
+    // discussions; it belongs to the forum it was opened from
+    var recent = FORUM_RECENT && tab !== "insp" && ui.forumRecent === s.id;
+    if (recent) return h("div", { class: "main recent-page" },
+      tabBar,
+      h("div", { class: "recent-head" },
+        // Moshe 22.11.2026: one title, "ההודעות האחרונות"; above it, small and grey, "כל הדיונים" with no arrow
+        h("button", { class: "back", type: "button", onclick: function () { ui.forumRecent = null; renderMain(); } }, "כל הדיונים"),
+        h("h3", { text: "ההודעות האחרונות" })),
+      recentPosts(s, all));   // all of the forum's discussions: the filters of the list are not seen here
+    var rb = FORUM_RECENT && tab !== "insp" ? recentBtn(s) : null;
     return h("div", { class: "main" },
       tabBar,
-      h("div", { class: "row" }, h("span", { class: "spacer" }),
-        h("button", { class: "btn sm", type: "button", onclick: function () { openPublish(s.id, tab === "articles" ? "article" : tab === "insp" ? "inspiration" : "thread"); } }, tab ? "＋ כתיבה חדשה" : W("＋ פתיחת דיון חדש", "＋ חידוש חדש"))),
+      h("div", { class: "row" },
+        h("span", { class: "spacer" }),
+        rb && RECENT_LOOK === 2 ? rb : null,
+        h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openPublish(s.id, tab === "articles" ? "article" : tab === "insp" ? "inspiration" : "thread"); } }, tab ? "＋ כתיבה חדשה" : W("＋ פתיחת דיון חדש", "＋ חידוש חדש"))),
       kindsUsed.length ? h("div", { class: "tagbar kind-filter" },
         h("span", { class: "lbl", text: "סינון לפי סוג:" }),
         h("button", { class: "tag-btn", type: 
...(cut)