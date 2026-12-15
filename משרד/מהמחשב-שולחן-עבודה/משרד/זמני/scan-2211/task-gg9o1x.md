Below is the diff of the last 7 days for site/src/js/30-join-invites-gate.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/30-join-invites-gate.js b/site/src/js/30-join-invites-gate.js
index e9c235a..6575a09 100644
--- a/site/src/js/30-join-invites-gate.js
+++ b/site/src/js/30-join-invites-gate.js
@@ -3,26 +3,71 @@
     var list = (state.chavruta || []).slice().sort(function (a, b) { return b.ts - a.ts; });
     return h("div", { class: "main" },
       h("div", { class: "head" },
         h("h2", { text: "חברותא" }),
         h("span", { class: "chip pub", text: list.length + " בקשות" }),
         h("span", { class: "spacer" }),
+        h("button", { class: "btn quiet sm", type: "button", "aria-expanded": ui.chFind ? "true" : "false", onclick: function () { ui.chFind = ui.chFind ? null : { q: "" }; renderMain(); } }, "מצא לי חברותא"),
         h("button", { class: "btn sm", type: "button", onclick: function () { openModal({ kind: "chavruta" }); } }, "＋ אני מחפש חברותא")),
       h("p", { class: "legend", text: "מחפש שותף ללימוד? פרסם מה תרצה ללמוד ומתי, וחברי בית המדרש יוכלו לפנות אליך בשיחה פרטית." }),
+      ui.chFind ? chavrutaFinder() : null,
       list.length ? h("div", { class: "chav-grid" }, list.map(function (c) {
         var mine = c.by === state.me;
         return h("div", { class: "chav" },
           h("div", { class: "row" }, avatar(c.by), h("div", null, nameBtn(c.by), h("div", { class: "where", text: ago(c.ts) }))),
           h("b", { class: "chav-topic", text: c.topic }),
           h("div", { class: "tagbar" }, h("span", { class: "tag", text: c.when }), h("span", { class: "tag", text: c.mode }), c.level ? h("span", { class: "tag", text: c.level }) : null),
           c.note ? h("p", { text: c.note }) : null,
           h("div", { class: "row end" }, mine
             ? h("button", { class: "act", type: "button", onclick: function () { state.chavruta = state.chavruta.filter(function (x) { return x.id !== c.id; }); save(); render(); toast("הבקשה הוסרה"); } }, "הסרת הבקשה")
             : h("button", { class: "btn sm", type: "button", onclick: function () { dmWith(c.by, "שלום, ראיתי את הבקשה לחברותא ב״" + c.topic + "״. אשמח ללמוד יחד."); } }, "פנייה בשיחה פרטית")));
       })) : h("div", { class: "panel empty", text: "עוד אין בקשות. אפשר לפרסם את הראשונה." }));
   }
+  // "מצא לי חברותא" (Moshe 15.11.2026): one question, and two or three members who may fit, each with the reason, and a door to write to them.
+  // Matched here in the page, for free and with no AI: the words of the answer against what each member wrote they learn now (learningNow),
+  // their requests on this board, and the titles of the discussions they wrote in. Only members who may be shown (not test accounts)
+  function chWords(s) {
+    return String(s || "").replace(/[֑-ׇ"'״׳.,:;!?()\-–]/g, " ").split(/\s+/).map(function (w) {
+      return w.length > 3 && /^[ובלמהשכ]/.test(w) ? w.slice(1) : w;   // a prefix letter off: "במסכת" meets "מסכת"
+    }).filter(function (w) { return w.length >= 3 && !/^(אני|אתה|הוא|היא|עכשיו|כרגע|נוח|שלי|מתי|עוסק|לומד|לפעמים|אחרי|לפני|בערך)$/.test(w); });
+  }
+  function chavrutaMatches(q) {
+    var mine = {}; chWords(q).forEach(function (w) { mine[w] = 1; });
+    function hit(text) { return chWords(text).filter(function (w, i, a) { return mine[w] && a.indexOf(w) === i; }); }
+    var wrote = {};
+    allItems().forEach(function (x) { if (x.t && x.s.kind === "forum" && x.s.public) (wrote[x.p.author] = wrote[x.p.author] || {})[x.t.title] = 1; });
+    return state.users.filter(function (u) { return u.id !== state.me && u.id !== AI && rankable(u.id) && !u.removed; }).map(function (u) {
+      var score = 0, why = null, h1;
+      if ((h1 = hit(u.learningNow)).length) { score += 3 * h1.length; why = "לומד כעת: " + u.learningNow; }
+      (state.chavruta || []).forEach(function (c) {
+        if (c.by !== u.id) return;
+        var h2 = hit(c.topic), h3 = hit(c.when);
+        if (h2.length) { score += 3 * h2.length; why = why || "מחפש חברותא ב" + c.topic + (c.when ? ", " + c.when : ""); }
+        if (h3.length) score += h3.length;
+      });
+      Object.keys(wrote[u.id] || {}).forEach(function (title) {
+        var h4 = hit(title); if (h4.length) { score += h4.length; why = why || "כתב בדיון ״" + title + "״"; }
+      });
+      return { u: u, score: score, why: why, near: personScore(u.id) };
+    }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score || b.near - a.near; }).slice(0, 3);
+  }
+  function chavrutaFinder() {
+    var f = ui.chFind, did = "ch-find";
+    var ta = draftInput("textarea", did, "למשל: מסכת ברכות בעיון, בערבים אחרי תשע", { rows: 2, maxlength: "300", class: "ch-find-in" });
+    function run() { f.q = String(ui.drafts[did] || "").trim(); f.res = f.q.length >= 3 ? chavrutaMatches(f.q) : null; if (f.q.length < 3) toast("כתוב במה אתה עוסק ומתי נוח לך."); renderMain(); }
+    return h("section", { class: "panel ch-find" },
+      h("label", { class: "field", for: did }, "במה אתה עוסק עכשיו, ומתי נוח לך?", ta),
+      h("div", { class: "row" }, h("button", { class: "btn sm", type: "button", onclick: run }, "חיפוש"),
+        h("button", { class: "act", type: "button", onclick: function () { ui.chFind = null; renderMain(); } }, "סגירה")),
+      f.res ? (f.res.length ? h("ul", { class: "ch-find-list" }, f.res.map(function (x) {
+          return h("li", null, avatar(x.u.id), h("div", { class: "ch-find-who" }, nameBtn(x.u.id), h("span", { class: "where", text: x.why })),
+            h("button", { class: "btn quiet sm", type: "button", onclick: function () { dmWith(x.u.id, "שלום, אני מחפש חברותא: " + f.q + ". אולי נלמד יחד?"); } }, "פנייה"));
+        }))
+        : h("p", { class: "legend", text: "לא מצאתי עכשיו מי שעוסק בזה. אפשר לפרסם בקשה בלוח, וכשמישהו יחפש משהו קרוב הוא יראה אותה." },
+            " ", h("button", { class: "act", type: "button", onclick: function () { openModal({ kind: "chavruta" }); setTimeout(function () { var t = document.getElementById("ch-topic"); if (t) t.value = f.q; }, 30); } }, "לפרסום בקשה"))) : null);
+  }
   function chavrutaModal() {
     var err = h("div", { class: "err", "aria-live": "polite" });
     var topic = h("input", { id: "ch-topic", type: "text", placeholder: "לדוגמה: מסכת ברכות בעיון, מורה נבוכים, כוזרי" });
     var when = h("input", { id: "ch-when", type: "text", placeholder: "לדוגמה: ימי ראשון בערב, חצי שעה לפני שחרית" });
     var mode = h("select", { id: "ch-mode" }, ["פנים אל פנים", "בטלפון", "בשיחת וידאו", "כל אפשרות"].map(function (x) { return h("option", { value: x, text: x }); }));
     var level = h("select", { id: "ch-level" }, ["בקיאותי", "עיוני", "לפי העניין", "לפי הספק"].map(function (x) { return h("option", { value: x, text: x }); }));
@@ -40,23 +85,23 @@
       h("label", { class: "field", for: "ch-when" }, "מתי", when),
       h("div", { class: "row", style: "align-items:flex-start" },
         h("label", { class: "field", for: "ch-mode", style: "flex:1;min-width:160px" }, "איך", mode),
         h("label", { class: "field", for: "ch-level", style: "flex:1;min-width:160px" }, "סגנון לימוד", level)),
       h("label", { class: "field", for: "ch-note" }, "הערה", note),
       err,
-      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn", type: "submit" }, "פרסום הבקשה")));
+      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn btn-main", type: "submit" }, "פרסום הבקשה")));
   }
 
   // ---------- joining by recommendation ----------
   // an application waits for its recommenders and for the beit midrash management; only then does a member exist
   var REC_STATUS = { pending: "ממתין לתשובה", yes: "המליץ", no: "לא אישר שהוא ממליץ" };
   function appStatusCard(app) {
     var key = app.status === "approved" ? "app.approved" : app.status === "paused" ? "app.paused" : app.status === "declined" ? "app.declined" : "app.pending";
     var answered = app.recommenders.filter(function (r) { return r.status !== "pending"; }).length;
     return h("div", { class: "gate-card center app-status app-" + app.status },
-      h("h2", { text: app.status === "approved" ? "ברוכים הבאים" : app.status === "pending" ? "הבקשה התקבלה" : "מצב הבקשה" }),
+      h("h2", { text: app.status === "approved" ? "ברוך הבא" : app.status === "pending" ? "הבקשה התקבלה" : "מצב הבקשה" }),
       app.name ? h("p", { class: "app-name", text: app.name }) : null,
       h("p", { class: "app-msg", text: T(key) }),
       app.status === "pending" ? h("div", { class: "app-steps" },
         h("div", { class: "app-step done" }, h("span", { text: "✓" }), "הבקשה נשלחה"),
         app.recommenders.length ? h("div", { class: "app-step" + (answered === app.recommenders.length ? " done" : "") }, h("span", { text: answered === app.recommenders.length ? "✓" : "…" }),
           "תשובות הממליצים (" + answered + " מתוך " + app.recommenders.length + ")") : null,
@@ -70,13 +115,17 @@
       return a.status === "pending" && !(ui.recLater || {})[a.id] && a.recommenders.some(function (r) { return r.id === state.me && r.status === "pending"; });
     });
   }
   function recommendModal(m) {
     var app = (state.applications || []).find(function (a) { return a.id === m.appId; });
     if (!app) return h("div", { class: "modal" }, h("p", { text: "הבקשה כבר אינה פעילה." }));
-    var rec = app.recommenders.find(function (r) { return r.id === state.me; });
+    var rec = (app.recommenders || []).find(function (r) { return r.id === state.me; });
+    // opened from a letter in "המיילים שלי" (31) after the answer was given, or by a member who is not asked: no form to send twice, no crash on rec
+    if (!rec || rec.status !== "pending" || app.status !== "pending") return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "בקשת המלצה" },
+      h("p", { text: !rec ? "בקשת ההמלצה הזו מיועדת לחבר אחר." : app.status !== "pending" ? "הבקשה כבר אינה פעילה." : "כבר השבת על בקשת ההמלצה הזו. תודה." }),
+      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
     function later() { (ui.recLater = ui.recLater || {})[app.id] = true; closeModal(); }
     if (!m.step) return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "בקשת המלצה" },
       h("h3", { text: "בקשת המלצה" }),
       h("p", { text: "שלום " + first(state.me) + ". ״" + app.name + "״ ביקש להצטרף לבית המדרש, וכתב שאתה ממליץ עליו. האם זה נכון?" }),
       h("div", { class: "app-card" },
         h("b", { text: app.name }),
@@ -108,13 +157,13 @@
       h("label", { class: "field", for: "rec-weak" }, "נקודות לתשומת לב", weak),
       h("label", { class: "field", for: "rec-fit" }, "האם הוא מתאים לבית המדרש?", fit),
       h("label", { class: "field", for: "rec-note" }, "הערות", note),
       err,
       h("div", { class: "row end" },
         h("button", { class: "btn quiet", type: "button", onclick: function () { m.step = 0; renderModal(); } }, "חזרה"),
-        h("button", { class: "btn", type: "submit" }, "שליחת ההמלצה")));
+        h("button", { class: "btn btn-main", type: "submit" }, "שליחת ההמלצה")));
   }
   // each recommender gets an email with a link straight to the recommendation form
   function recMails(app) {
     app.recommenders.forEach(function (r) {
       state.outbox.push({ id: uid("m"), to: r.id, ts: Date.now(), kind: "recommend", appId: app.id, link: PAGE_URL + "#rec-" + app.id,
         subject: app.name + " ביקש שתמליץ עליו להצטרפות ל״לדעת״",
@@ -254,13 +303,13 @@
         aiUse("invite", null) ? h("div", { class: "row", style: "gap:10px;flex-wrap:wrap;align-items:center" },
           h("label", { class: "where", for: "inv-ask" }, "מה לשנות?"), ask,
           h("button", { class: "act ai-ask", type: "button", disabled: !!ui.invBusy, onclick: wordInvite }, ui.invBusy ? "מנסח…" : "✦ ניסוח ההזמנה בעזרת העוזר"),
           ui.invUndo && !ui.invBusy ? h("button", { class: "act", type: "button", onclick: function () { ui.invBody = ui.invUndo; ui.invUndo = null; renderMain(); } }, "ביטול הניסוח") : null) : null,
         aiUse("invite", null) ? h("span", { class: "where", text: ui.invUndo ? "אפשר לערוך את הנוסח לפני השליחה." : "כתובות המייל לא נשלחות לעוזר: רק הנוסח ומה שביקשת לשנות." }) : null,
         err,
-        h("div", { class: "row end" }, h("button", { class: "btn", type: "submit" }, "שליחת ההזמנות"))),
+        h("div", { class: "row end" }, h("button", { class: "btn btn-main", type: "submit" }, "שליחת ההזמנות"))),
       list.length ? h("div", { class: "panel" }, h("h4", null, "הזמנות שנשלחו"),
         h("ul", { class: "inv-list" }, list.map(function (inv) {
           var app = inv.appId && (state.applications || []).find(function (a) { return a.id === inv.appId; });
           return h("li", null,
             h("div", { style: "flex:1;min-width:0" }, h("b", { dir: "ltr", text: inv.email }),
               h("div", { class: "where", text: "נשלחה " + ago(inv.ts) + " · " + (inv.mergedInto ? "נשלחה שוב; הקישור הזה מוביל להזמנה החדשה" : st[inv.status]) + (app ? " · " + app.name : "") })),
@@ -302,15 +351,15 @@
               h("div", { class: "row" }, avatar(r.id, "sm"), nameBtn(r.id), h("span", { class: "rec-st", text: REC_STATUS[r.status] }), r.fit ? h("span", { class: "tag", text: r.fit }) : null),
               r.strengths ? h("p", null, h("b", { text: "חוזקות: " }), r.strengths) : null,
               r.weaknesses ? h("p", null, h("b", { text: "לתשומת לב: " }), r.weaknesses) : null,
               r.note ? h("p", null, h("b", { text: "הערות: " }), r.note) : null);
           })),
           app.status !== "approved" ? h("div", { class: "row end" },
-            app.status !== "declined" ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { app.status = "declined"; app.decidedAt = Date.now(); adminLog("דחה את בקשת ההצטרפות של " + app.name); save(); render(); toast("הבקשה נדחתה"); } }, "דחייה") : null,
-            app.status !== "paused" ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { app.status = "paused"; app.decidedAt = Date.now(); adminLog("השהה את בקשת ההצטרפות של " + app.name); save(); render(); toast("הבקשה הושהתה"); } }, "השהיה") : null,
-            h("button", { class: "btn sm", type: "button", onclick: function () { approveApp(app); adminLog("אישר את הצטרפותו של " + app.name); save(); render(); toast(app.name + " צורף לבית המדרש"); } }, "אישור והצטרפות")) : null);
+            app.status !== "declined" ? h("button", { class: "act", type: "button", onclick: function () { app.status = "declined"; app.decidedAt = Date.now(); app.decidedBy = state.me; adminLog("דחה את בקשת ההצטרפות של " + app.name); save(); render(); toast("הבקשה נדחתה"); } }, icon("close"), "דחייה") : null,
+            app.status !== "paused" ? h("button", { class: "act", type: "button", onclick: function () { app.status = "paused"; app.decidedAt = Date.now(); app.decidedBy = state.me; adminLog("השהה את בקשת ההצטרפות של " + app.name); save(); render(); toast("הבקשה הושהתה"); } }, icon("cal"), "השהיה") : null,
+            h("button", { class: "act", type: "button", onclick: function () { approveApp(app); adminLog("אישר את הצטרפותו של " + app.name); save(); render(); toast(app.name + " צורף לבית המדרש"); } }, icon("tick"), "אישור והצטרפות")) : null);
       }) : h("div", { class: "panel empty", text: "אין בקשות הצטרפות." }));
   }
 
   // ---------- sign-up gate ----------
   function prefsOf(id) {
     var p = state.prefs[id] = state.prefs[id] || {};
@@ -364,27 +413,39 @@
     toast("ברוך הבא, " + first(id));
     openFromHash();
   }
 
   // ---------- the real site: a session with the database ----------
   // after signing in, everything the member may see is read; changes by others arrive live
-  function startSession(id) {
+  function startSession(id, tries) {
+    tries = tries || 0;
+    var read = false;
     // the Shabbat times first, so the AI's automatic tasks know whether to wait; at most two seconds, because with no network the
     // library holds every request while it tries to renew an expired sign-in, and the site must open from its copy at once (13.11.2026)
     return Promise.race([loadQuiet(), new Promise(function (ok) { setTimeout(ok, 2000); })]).then(function () { return window.LADAAT_DB.load(id); }).then(function (st) {
+      read = true;
       if (!st) { window.LADAAT_DB.signOut(); toast("החשבון הזה עוד לא פעיל. פנה להנהלת בית המדרש."); return; }
       state = st; window.LADAAT_DB.remember(state); loadLocal(); enterAs(id);
       // the members this member blocked (private table, update-63.sql); the page is drawn again once they are known
       blocksLive = {}; favsLive = {};
       if (window.LADAAT_DB.loadBlocks) window.LADAAT_DB.loadBlocks().then(function (l) { if (!l || !l.length) return; l.forEach(function (b) { blocksLive[b.id] = b.level; }); render(); }, function () {});
       giftQueue = []; if (window.LADAAT_DB.loadGifts) window.LADAAT_DB.loadGifts().then(function (l) { if (l && l.length) { giftQueue = l; render(); } }, function () {});
       if (window.LADAAT_DB.loadFavs) window.LADAAT_DB.loadFavs().then(function (l) { if (!l || !l.length) return; l.forEach(function (f) { favsLive[f.id] = { notify: f.notify }; }); render(); }, function () {});
       window.LADAAT_DB.onPresence = setPresence;
       window.LADAAT_DB.onTyping = onTyping;
       window.LADAAT_DB.live(refreshLive);
-    }).catch(function (e) { toast(calmErr(e, "load", "לא הצלחנו לטעון את בית המדרש. נסה לרענן את הדף בעוד רגע.")); });
+    }).catch(function (e) {
+      // a passing failure of the first read (the server took too long, or answered 500): the member IS signed in, and until now
+      // stayed on the sign-in page with a toast. Now the read is tried again by itself, three times, at growing pauses (qa-e2e 18.11.2026)
+      var m = String((e && (e.code || "") + " " + (e.message || e)) || "");
+      if (!read && !state.me && tries < 3 && /57014|timeout|timed out|50[0234]|fetch|network|load failed|not_the_server/i.test(m)) {
+        if (!tries) toast("בית המדרש נטען לאט מהרגיל. עוד רגע…");
+        return new Promise(function (ok) { setTimeout(ok, 3000 * (tries + 1)); }).then(function () { return state.me ? null : startSession(id, tries + 1); });
+      }
+      toast(calmErr(e, "load", "לא הצלחנו לטעון את בית המדרש. נסה לרענן את הדף בעוד רגע."));
+    });
   }
   // full: read everything again; otherwise the page is rebuilt from the rows that already arrived
   var refreshWaiting = false, refreshFull = false;
   function refreshLive(full) {
     if (full === true) refreshFull = true;
     if (!state.me) return;
@@ -411,16 +472,18 @@
       if (wantFull && !window.LADAAT_DB.loadChanged()) return;
       if (st !== state) {
         var keep = { drafts: state.drafts, aiChats: state.aiChats };
         state = st; state.drafts = keep.drafts; state.aiChats = keep.aiChats;
         window.LADAAT_DB.remember(state);
       }
-      deskNotify();
+      deskNotify(); readOnScreen();   // what arrived in the place the member is reading now is read, before the badges are drawn
       var b = document.activeElement;
       if (soft && b === a && a.isConnected) { if (!softLive()) refreshWaiting = true; }
-      else drawTimed(PARTIAL && st === state ? "partial" : "full", function () { if (!(PARTIAL && st === state && partialLive())) render(); });
+      // a full read (after a reconnect, or back from another window) is drawn whole: the partial drawing follows lastChanges, which only a
+      // live message fills, so a message written while the connection was down stayed off the open discussion (the smoke test, 20.11.2026)
+      else { var part = PARTIAL && st === state && !wantFull; drawTimed(part ? "partial" : "full", function () { if (!(part && partialLive())) render(); }); }
     }, function () { refreshFull = true; });
   }
   // Phase 2b, step 3 (config.js partialRedraw; off unless set): when a live message or mark changed the state in place (step 2), only
   // what shows messages is drawn again: the open chat or discussion, the side panel's chat, and the side list with its unread counts.
   // Any other screen (the home page, a list, a member's page) is drawn whole, as before. What sits around the open list (the head's
   // "new messages" line) catches up on the next move.
@@ -467,27 +530,31 @@
       if (el) el.replaceWith(postEl(s, t, p, byId, opt));
       else if (p === lastP && (flow || depth === 0)) list.appendChild(postEl(s, t, p, byId, opt));
       else return false;
     }
     return true;
   }
+  // drawOnly redraws only the page's own list: the side panel's talk is brought up to date too (softDock), or a message arriving in it
+  // stayed unseen while a discussion was open on the page (chat-scan 18.11.2026)
   function partialLive() {
     var s = space(ui.space);
     var ch = window.LADAAT_DB.lastChanges && window.LADAAT_DB.lastChanges();
     if (ch && ch.some(function (c) { return c.note; })) renderBell();   // a notification arrived or went (a mark on the member's message, taken back)
     // the line above a discussion ("טוען את ההודעות הקודמות…" or "לא נטענו. לנסות שוב") lies outside the messages the soft paths redraw:
     // once the read of the older messages ended, well or not, the whole page is drawn, or the line stays "טוען…" for ever (QA 12.11.2026)
     var ol = ui.thread && document.querySelector(".main .older-line"), olStale = false;
     if (ol) {
       var ot = state.threads.find(function (x) { return x.id === ui.thread; });
       var oFailed = !!(ot && window.LADAAT_DB.threadFailed && window.LADAAT_DB.threadFailed(ot.id));
       olStale = !ot || !ot.older || oFailed !== !!ol.querySelector("button");
     }
-    if (!olStale && s && (s.kind === "chat" ? document.getElementById("bubbles") : ui.thread && document.querySelector(".main .posts")) && (drawOnly() || softLive())) { renderSide(); applyPops(); return true; }
+    if (!olStale && s && (s.kind === "chat" ? document.getElementById("bubbles") : ui.thread && document.querySelector(".main .posts")) && (drawOnly() ? (softDock(), true) : softLive())) { renderSide(); renderTop(); applyPops(); return true; }
     if (!state.me || ui.modal || !document.getElementById("main")) return false;
-    renderMain(); renderSide(); softDock(); applyPops();
+    // the top bar's counts and the bell too: what was read here (readOnScreen) changes them, and until now they waited for a page change
+    // (Yossi b1714918: "המספרים לא זזים"; the numbers rule, Moshe 22.11.2026)
+    renderMain(); renderSide(); renderTop(); softDock(); applyPops();
     return true;
   }
   function drawTimed(kind, fn) {
     var t0 = performance.now(); fn();
     var list = window.LADAAT_DRAW = window.LADAAT_DRAW || [];
     list.push({ kind: kind, ms: Math.round((performance.now() - t0) * 10) / 10, screen: ui.space || "" }); if (list.length > 50) list.shift();
