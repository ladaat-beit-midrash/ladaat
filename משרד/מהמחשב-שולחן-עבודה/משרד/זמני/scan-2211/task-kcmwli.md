Below is the diff of the last 7 days for site/src/js/20-ai-privacy.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/20-ai-privacy.js b/site/src/js/20-ai-privacy.js
index 5744d42..bcbc9c3 100644
--- a/site/src/js/20-ai-privacy.js
+++ b/site/src/js/20-ai-privacy.js
@@ -20,18 +20,37 @@
     c.limits = Object.assign({ daily: 450, reserve: 80, perMember: 15, perMinute: 8 }, c.limits || {});
     if (c.maskNames == null) c.maskNames = true;
     // what the beit midrash is learning: the tractate, the daf it started from and the day it started; three dafim a day
     c.study = c.study || { masechet: "", daf: 2, from: "" };
     return c;
   }
+  // the member's own daily share of the free AI (update-126, Moshe 15.11.2026): computed by the database from the site's capacity and the
+  // members active in the last 14 days, or the management's fixed number. Read once a visit; until then, the number the settings hold
+  var MEMBER_CAP = null, memberCapAsk = null;
+  // the number, once read: a promise every caller may wait on (the AI settings window updates its own line when it comes)
+  function memberCapLoad() {
+    if (!memberCapAsk) memberCapAsk = !LIVE || !window.LADAAT_DB || !window.LADAAT_DB.client ? Promise.resolve(null)
+      : window.LADAAT_DB.client.rpc("ai_member_cap").then(function (r) { if (r && !r.error && r.data && r.data.cap) { MEMBER_CAP = r.data; renderMain(); } return MEMBER_CAP; }, function () { return null; });
+    return memberCapAsk;
+  }
+  function memberCap() {
+    memberCapLoad();
+    var c = aiCfg();
+    return MEMBER_CAP && MEMBER_CAP.cap ? MEMBER_CAP.cap : c.limits.perMemberFixed || c.limits.perMember;
+  }
   // the assistant answers only when asked, and only where the admin allows it
   function aiOn(s) {
     if (!FEATURES.ai) return false;
     var c = aiCfg();
+    // a private place (a chat between two among them, since Moshe 23.11.2026; before it, never) goes only with the member's approval at that
+    // moment (aiGate), and only what he himself may see; the answer stays in that place, for those who may see it
     return c.enabled && c.users[state.me] !== false && (!s || c.spaces[s.id] !== false);
   }
+  // the member's private chat with the AI representative (Moshe 18.11.2026): a private chat whose only member is the member himself (the
+  // management's "עוזר AI" chats are the same). Its content goes to the models by his own choice, and never into summaries, learning or rankings
+  function isAiChat(s) { return !!s && s.kind === "chat" && !s.public && !s.fixed && (s.members || []).length === 1 && s.members[0] === state.me; }
   function aiFeat(kind) { return (kind !== "chazara" || STUDY_ON) && (aiCfg().features[kind] || {}).on !== false; }
   function aiAuto(kind) { return !quietNow() && aiFeat(kind) && (aiCfg().features[kind] || {}).auto !== false; }
   // Shabbat and Yom Tov in Jerusalem, candle-lighting to havdalah (update-11.sql): the AI does nothing on its own then
   // when the times could not be read, the guard errs toward quiet: Friday from 12:00 to Saturday 23:00, Israel time
   var quietWins = [], quietKnown = false;
   var IL_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", weekday: "short", hour: "numeric", hourCycle: "h23" });
@@ -79,14 +98,15 @@
   function unmaskText(text, names) {
     return Object.keys(names).sort(function (a, b) { return b.length - a.length; })
       .reduce(function (t, k) { return t.split(k).join(names[k]); }, String(text || ""));
   }
   // open spaces go without asking; a private forum or chat only after the member approves, each time
   function aiGate(kind, spaces, run) {
-    var priv = spaces.filter(function (s) { return s && !s.public; });
-    if (!priv.length) return run(false);
+    var priv = spaces.filter(function (s) { return s && !s.public && !isAiChat(s); });
+    // his own chat with the representative is his consent already
+    if (!priv.length) return run(spaces.some(isAiChat));
     if (AI_AUTO.indexOf(kind) !== -1) return;
     openModal({ kind: "aiConsent", task: kind, where: priv, run: run });
   }
   function aiConsentModal(m) {
     var gem = freeAI(m.task);
     function go() { var run = m.run; ui.modal = null; renderModal(); run(true); }
