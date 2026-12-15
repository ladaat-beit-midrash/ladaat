Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/src/js/31-live-mail-block.js b/site/src/js/31-live-mail-block.js
index ef1284d..43936b6 100644
--- a/site/src/js/31-live-mail-block.js
+++ b/site/src/js/31-live-mail-block.js
@@ -583,4 +583,28 @@
   // עוזר AI or in the discussion, and the page lands on it with its short highlight. A message no longer loaded: the chat, or the discussion,
   // still opens. A report sent by the flag or by "פנייה להנהלה" has no such message, and opens his list of contacts as before
+  // "הדיווח שלך טופל" opens the place the report was sent from (Moshe 6.12.2026, פנייה a27ecf9b: "שלחיצה על זה תעביר להודעה או למקום שבו
+  // דווח הבעיה, עם הדגשה לבועה או למקום"). A report from the flag (37-bug-flag) keeps its page, space, discussion and the chosen element
+  // in its technical lines: a message (data-post) opens and lights up as a quote's jump does (flash); another place is scrolled to and
+  // lit for a moment (spot-flash). A place that is gone opens its page, with no error. True when it went somewhere
+  function contactPlace(text) {
+    var pg = /^דף: (\S*) · מרחב: ([^·\n]*?)(?: · דיון: ([^\s·]+))?[ \t]*$/m.exec(text);
+    var sm = /^(?:מקום: |אזור שסומן: .* · באמצעו: )(.+)$/m.exec(text), sel = sm ? sm[1].trim() : "";
+    var pid = /\[data-post="([^"]+)"\]/.exec(sel), at = pid ? findPost(pid[1]) : null;
+    if (at && at.s && canSee(at.s)) { go(at.s.id, at.t ? at.t.id : null, pid[1]); return true; }
+    if (!pg) return false;
+    var sid = pg[2].trim(), tid = pg[3] || null, sp = space(sid);
+    var th = tid ? state.threads.find(function (t) { return t.id === tid; }) : null;
+    if (th && space(th.spaceId) && canSee(space(th.spaceId))) go(th.spaceId, th.id, null);
+    else if (sp && canSee(sp)) go(sp.id);
+    else if (/^__[a-z_]+$/i.test(sid)) go(sid);
+    else return false;
+    if (sel) (function spot(n) {
+      var el = null; try { el = document.querySelector(sel); } catch (e) { return; }
+      if (!el) { if (n < 20) setTimeout(function () { spot(n + 1); }, 100); return; }
+      el.scrollIntoView({ block: "center", behavior: document.documentElement.classList.contains("sw-still") ? "instant" : "smooth" });
+      el.classList.add("spot-flash"); setTimeout(function () { el.classList.remove("spot-flash"); }, 1400);
+    })(0);
+    return true;
+  }
   function openContactNote(ctId) {
     var c = (state.contacts || []).find(function (x) { return x.id === ctId; }), text = String(c && c.text || "");
@@ -589,4 +613,5 @@
     if (at && at.s) { go(at.s.id, at.t ? at.t.id : null, pm[1]); return; }
     var th = tm ? state.threads.find(function (t) { return t.id === tm[1]; }) : null;
+    if (contactPlace(text)) return;
     if (th && space(th.spaceId)) { go(th.spaceId, th.id, null); return; }
     if (/^נמסר לעוזר AI בצ'אט/.test(text) && FEATURES.ai) { aiChatWith(); return; }
diff --git a/site/src/js/37-bug-flag.js b/site/src/js/37-bug-flag.js
index eb09391..87c111e 100644
--- a/site/src/js/37-bug-flag.js
+++ b/site/src/js/37-bug-flag.js
@@ -365,20 +365,31 @@
     blob.then(function (b) {
       return up(b).catch(function () { return new Promise(function (ok) { setTimeout(ok, 3000); }).then(function () { return up(b); }); })
-        .catch(function (e) { bfNote("צילום המסך לא הצליח: " + (e && e.message || e)); if (state.me === me) bfUnsent(b, up); });
+        .catch(function (e) {
+          bfNote("צילום המסך לא הצליח: " + (e && e.message || e));
+          // kept on this computer until it is sent (Moshe 6.12.2026), also if the page closes: sent by itself when the connection returns,
+          // or at the next visit (bfShotsLater). Not with "לא לשמור כאן" (site/db.js shotKeep), where it lives in this page only, as before
+          var kept = window.LADAAT_DB.shotKeep ? window.LADAAT_DB.shotKeep(place, b).catch(function () { return false; }) : Promise.resolve(false);
+          kept.then(function (k) { if (state.me === me) bfUnsent(b, up, k, place); });
+        });
     }, function (e) { bfNote("צילום המסך לא הצליח: " + (e && e.message || e)); });
   }
   // the picture did not go, even after the quiet try more: said at the top, as a message that did not go (35: save-state is-unsent), with
   // a blue "לנסות שוב" that sends the picture kept here; the report itself is already in (Moshe 23.11.2026)
-  function bfUnsent(b, up) {
+  // kept: the picture waits on this computer (site/db.js shotKeep) and goes by itself when the connection returns, so the line says that
+  function bfUnsent(b, up, kept, place) {
     var old = document.getElementById("bf-unsent"); if (old) old.remove();
-    var again = h("button", { type: "button", class: "again", text: "לנסות שוב", onclick: function () {
+    var again = h("button", { type: "button", class: "again", text: kept ? "לנסות עכשיו" : "לנסות שוב", onclick: function () {
       again.disabled = true;
-      up(b).then(function () { box.remove(); toast("נשלח, תודה"); }, function () { again.disabled = false; });
+      up(b).then(function () { box.remove(); toast("נשלח, תודה"); if (kept && place && window.LADAAT_DB.shotDrop) window.LADAAT_DB.shotDrop(place); }, function () { again.disabled = false; });
     } });
     var box = h("div", { id: "bf-unsent", class: "save-state is-unsent bf-ui", role: "alert" },
-      h("b", { text: "צילום המסך של הדיווח לא נשלח." }), h("span", { text: "אפשר לנסות שוב, בבקשה." }), again,
-      h("button", { type: "button", text: "לא צריך", onclick: function () { box.remove(); } }));
+      h("b", { text: "צילום המסך של הדיווח לא נשלח." }), h("span", { text: kept ? "הוא שמור כאן, ויישלח לבד כשהחיבור יחזור." : "אפשר לנסות שוב, בבקשה." }), again,
+      h("button", { type: "button", text: "לא צריך", onclick: function () { box.remove(); if (kept && place && window.LADAAT_DB.shotDrop) window.LADAAT_DB.shotDrop(place); } }));
     document.body.appendChild(box);
   }
+  // the pictures that waited on this computer go when the connection returns, and once a little after every visit begins
+  function bfShotsLater() { if (LIVE && state.me && window.LADAAT_DB.shotsRetry) window.LADAAT_DB.shotsRetry().catch(function () {}); }
+  window.addEventListener("online", function () { setTimeout(bfShotsLater, 3000); });
+  setTimeout(bfShotsLater, 25000);
   // for the management's list of contacts (26a-admin): the screenshot of a bug report, if one was saved
   function bugShotOf(c) {

```
