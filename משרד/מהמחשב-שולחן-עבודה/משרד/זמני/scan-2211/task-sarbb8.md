Below is the diff of the last 7 days for site/src/js/32-modals-hidden.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/32-modals-hidden.js b/site/src/js/32-modals-hidden.js
index c07748e..87095ce 100644
--- a/site/src/js/32-modals-hidden.js
+++ b/site/src/js/32-modals-hidden.js
@@ -61,25 +61,25 @@
   function offlineIntroModal() {
     var on = window.LADAAT_DB.offlineCopy ? window.LADAAT_DB.offlineCopy() : false;
     function done() { closeModal(); }
     return h("div", { class: "modal offline-intro", role: "dialog", "aria-modal": "true", "aria-label": "חדש: מצב אופליין" },
       h("h3", { text: "חדש: מצב אופליין" }),
       h("p", { class: "legend", text: (on ? "מצב אופליין כבר פועל אצלך: " : "") + "אפשר לקרוא ולכתוב בפורום גם בלי רשת. התוכן נשמר במחשב הזה, וכשהרשת חוזרת, מה שכתבת נשלח לבד." }),
-      h("p", { class: "legend", text: "במחשב משותף כדאי לכבות. אפשר לשנות בכל עת בהגדרות אישיות › החשבון." }),
+      h("p", { class: "legend", text: "במחשב משותף כדאי לכבות. אפשר לשנות בכל עת בהגדרות אישיות, בחלק ״החשבון״." }),
       h("div", { class: "row end" },
         h("button", { class: "side-empty-link", type: "button", onclick: function () { closeModal(); go("__settings"); } }, "להגדרות"),
         h("span", { class: "spacer" }),
         on ? h("button", { class: "btn quiet", type: "button", onclick: function () { window.LADAAT_DB.offlineCopy(false); closeModal(); toast("מצב אופליין כבוי במחשב הזה, ומה שנשמר בו נמחק."); } }, "לכבות") : null,
         on ? h("button", { class: "btn", type: "button", onclick: done }, "הבנתי")
           : h("button", { class: "btn", type: "button", onclick: function () { window.LADAAT_DB.offlineCopy(true); closeModal(); toast("מצב אופליין פועל."); } }, "להפעיל")));
   }
   function renderModal() {
     var old = document.getElementById("overlay"); if (old) old.remove();
     var m = ui.modal; if (!m) return;
-    if ((m.kind === "train" || m.kind === "dev") && !isAdmin()) { ui.modal = null; return; }
-    var box = m.kind === "profileNeeded" ? profileNeededModal(m) : m.kind === "offlineIntro" ? offlineIntroModal(m) : m.kind === "sdShare" ? sdShareModal(m) : m.kind === "slow" ? slowModal(m) : m.kind === "serialAdd" ? serialAddModal(m) : m.kind === "lineAdd" ? lineAddModal(m) : m.kind === "track" ? trackModal(m) : m.kind === "threadSources" ? threadSourcesModal(m) : m.kind === "welcome" ? welcomeModal(m) : m.kind === "gift" ? giftModal(m) : m.kind === "mazal" ? mazalModal(m) : m.kind === "simcha" ? simchaModal() : m.kind === "aiConsent" ? aiConsentModal(m) : m.kind === "daf" ? dafModal(m) : m.kind === "dafim" ? dafimModal(m) : m.kind === "source" ? sourceModal(m) : m.kind === "study" ? studyModal() : m.kind === "train" ? trainModal(m) : m.kind === "profile" ? profileModal() : m.kind === "mail" ? mailModal(m) : m.kind === "credits" ? creditsModal(m) : m.kind === "link" ? linkModal(m) : m.kind === "event" ? eventModal(m) : m.kind === "search" ? searchModal() : m.kind === "keys" ? keysModal() : m.kind === "chavruta" ? chavrutaModal() : m.kind === "recommend" ? recommendModal(m) : m.kind === "invite" && m.noteId ? inviteModal(m) : m.kind === "circleMembers" ? circleMembersModal() : m.kind === "contact" ? contactModal(m) : m.kind === "sheet" ? sheetModal(m) : m.kind === "dev" ? devModal(m) : m.kind === "forward" ? forwardModal(m) : m.kind === "file" ? fileModal(m) : m.kind === "tourAsk" ? tourAskModal() : m.kind === "hide" ? hideModal(m) : m.kind === "waitingApps" ? waitingAppsModal() : m.kind === "aitour" ? aiTourModal(m) : m.kind === "invJoined" ? invJoinedModal(m) : m.kind === "branch" ? branchModal(m) : m.kind === "sig" ? sigModal() : peopleModal(m);
+    if (m.kind === "train" && !isAdmin()) { ui.modal = null; return; }
+    var box = m.kind === "profileNeeded" ? profileNeededModal(m) : m.kind === "offlineIntro" ? offlineIntroModal(m) : m.kind === "sdShare" ? sdShareModal(m) : m.kind === "askIdea" ? askIdeaModal(m) : m.kind === "slow" ? slowModal(m) : m.kind === "serialAdd" ? serialAddModal(m) : m.kind === "lineAdd" ? lineAddModal(m) : m.kind === "track" ? trackModal(m) : m.kind === "threadSources" ? threadSourcesModal(m) : m.kind === "welcome" ? welcomeModal(m) : m.kind === "gift" ? giftModal(m) : m.kind === "mazal" ? mazalModal(m) : m.kind === "welcomed" ? welcomedModal(m) : m.kind === "simcha" ? simchaModal() : m.kind === "aiConsent" ? aiConsentModal(m) : m.kind === "daf" ? dafModal(m) : m.kind === "dafim" ? dafimModal(m) : m.kind === "source" ? sourceModal(m) : m.kind === "study" ? studyModal() : m.kind === "train" ? trainModal(m) : m.kind === "profile" ? profileModal() : m.kind === "mail" ? mailModal(m) : m.kind === "credits" ? creditsModal(m) : m.kind === "link" ? linkModal(m) : m.kind === "event" ? eventModal(m) : m.kind === "search" ? searchModal() : m.kind === "keys" ? keysModal() : m.kind === "chavruta" ? chavrutaModal() : m.kind === "recommend" ? recommendModal(m) : m.kind === "invite" && m.noteId ? inviteModal(m) : m.kind === "circleMembers" ? circleMembersModal() : m.kind === "contact" ? contactModal(m) : m.kind === "sheet" ? sheetModal(m) : m.kind === "forward" ? forwardModal(m) : m.kind === "file" ? fileModal(m) : m.kind === "tourAsk" ? tourAskModal() : m.kind === "hide" ? hideModal(m) : m.kind === "waitingApps" ? waitingAppsModal() : m.kind === "aitour" ? aiTourModal(m) : m.kind === "invJoined" ? invJoinedModal(m) : m.kind === "branch" ? branchModal(m) : m.kind === "sig" ? sigModal() : peopleModal(m);
     if (m.kind !== "profileNeeded") box.insertBefore(h("button", { class: "modal-x", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: closeModal }, icon("close")), box.firstChild);
     var overlay = h("div", { class: "overlay", id: "overlay", onclick: function (e) { if (e.target === overlay && m.kind !== "profileNeeded") closeModal(); } }, box);
     document.body.appendChild(overlay);
     // the window grows from the button that opened it (its spring stays the shared MODAL_RISE one)
     if (!STILL && Date.now() - lastPress.t < 800) setOrigin(box, lastPress.x, lastPress.y);
     if (m.kind !== "train" && m.kind !== "credits" && m.kind !== "aitour") { var f = overlay.querySelector("input:not([type=checkbox])"); if (f) f.focus(); }
@@ -102,14 +102,15 @@
   }
   function setHidden(what, id, title, on) {
     var s = what === "space" ? space(id) : null, label = hideLabel(what, s), fem = label === "ההודעה" || label === "השיחה";
     var log = (on ? "מחק את " : "החזיר את ") + label + " ״" + title + "״";
     // leave the removed item before it disappears
     if (on && (what === "thread" ? ui.thread === id || ui.peekThread === id : ui.space === id || ui.peek === id)) {
-      ui.thread = null; ui.peekThread = null; ui.peek = null; ui.space = isAdmin() ? "__spaces" : "__home";
-      if (what === "thread") ui.space = "__home";
+      // a discussion: back to the forum (or the private-space viewer) it was in; a space: out of it
+      if (what === "thread") { if (ui.peekThread === id) ui.peekThread = null; else ui.thread = null; }
+      else { ui.thread = null; ui.peekThread = null; ui.peek = null; ui.space = isAdmin() ? "__spaces" : "__home"; }
     }
     if (LIVE) {
       window.LADAAT_DB.hide(what, id, on).then(function () {
         adminLog(log); save(); refreshLive(true);
         toast(label + (on ? (fem ? " נמחקה" : " נמחק") : (fem ? " הוחזרה" : " הוחזר"))); if (ui.space === "__hidden") loadHidden();
       }, function (e) { toast(calmErr(e, "hide", "הפעולה לא הצליחה. נסה שוב בעוד רגע.")); });
@@ -164,19 +165,19 @@
       if (x.what === "post") return "הודעה של " + (x.members && x.members[0] ? user(x.members[0]).name : "חבר") + " · " + (x.spaceName || "");
       var kind = (x.spaceKind || (x.space || {}).kind) === "forum" ? "פורום פרטי" : "צ'אט";
       return kind + (x.members && x.members.length ? " · " + x.members.map(first).join(", ") : "");
     }
     return h("div", { class: "main" },
       h("div", { class: "head" },
-        h("button", { class: "back", type: "button", onclick: function () { hiddenList = null; go("__admin"); } }, "→ לניהול"),
+        h("button", { class: "back", type: "button", onclick: function () { hiddenList = null; go("__admin"); } }, "לניהול"),
         h("h2", { text: "שרשורים שנמחקו" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
       h("p", { class: "legend", text: "מה שנמחק כאן אינו גלוי לאף חבר, ואין לו זכר באתר. שחזור מחזיר אותו בדיוק כפי שהיה, עם ההודעות שבו." }),
       list === null ? h("div", { class: "panel" }, skel(3)) :
       list.length ? h("div", { class: "panel" }, h("ul", { class: "inv-list" }, list.map(function (x) {
         return h("li", null,
           h("div", { style: "flex:1;min-width:0" },
             h("b", { text: x.title || (x.what === "space" ? "צ'אט פרטי" : "שרשור") }),
             h("div", { class: "where", text: where(x) + " · נמחק " + ago(x.at) + (x.by ? " על ידי " + user(x.by).name : "") })),
-          h("button", { class: "btn quiet sm", type: "button", onclick: function () { setHidden(x.what, x.id, x.title || "", false); if (!LIVE) { hiddenList = null; renderMain(); } } }, "שחזור"));
+          h("button", { class: "act", type: "button", onclick: function () { setHidden(x.what, x.id, x.title || "", false); if (!LIVE) { hiddenList = null; renderMain(); } } }, icon("reply"), "שחזור"));
       }))) : h("div", { class: "panel empty", text: "לא נמחק דבר." }));
   }
 
