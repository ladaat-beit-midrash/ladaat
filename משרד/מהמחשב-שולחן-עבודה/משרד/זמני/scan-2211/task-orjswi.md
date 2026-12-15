Below is the diff of the last 7 days for site/src/js/13-events.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/13-events.js b/site/src/js/13-events.js
index 07ae1d0..1010d81 100644
--- a/site/src/js/13-events.js
+++ b/site/src/js/13-events.js
@@ -14,13 +14,15 @@
       parts.forEach(function (p) { if (p.type === "day") d = parseInt(p.value, 10); if (p.type === "month") m = p.value; if (p.type === "year") y = parseInt(p.value, 10); });
       if (!d || !y || !m) throw 0;
       var wd = new Intl.DateTimeFormat("he", { weekday: "long" }).format(new Date(ts));
       return wd + ", " + gem(d) + " " + m.replace(/^ב?/, "ב") + " " + gem(y % 1000);
     } catch (e) { return new Intl.DateTimeFormat("he", { weekday: "long", day: "numeric", month: "long" }).format(new Date(ts)); }
   }
-  function hm(ts) { return new Intl.DateTimeFormat("he", { hour: "2-digit", minute: "2-digit" }).format(new Date(ts)); }
+  // one formatter for every time on the page: building a new one for each message cost about a third of a long chat's drawing (18.11.2026)
+  var HM_FMT = new Intl.DateTimeFormat("he", { hour: "2-digit", minute: "2-digit" });
+  function hm(ts) { return HM_FMT.format(new Date(ts)); }
 
   // ---------- events with RSVP ----------
   // upcoming events the member has not seen yet on the events page; the seen list lives in this browser only
   function seenEvents() { try { return JSON.parse(localStorage.getItem("ladaat.seenEvents." + state.me) || "[]"); } catch (e) { return []; } }
   function newEventsCount() {
     var seen = seenEvents(), now = Date.now() - 3 * 3600000;
@@ -50,26 +52,26 @@
           h("b", { class: "event-title", text: e.title }),
           h("span", { class: "where", text: heDate(e.ts) + " · " + hm(e.ts) + " · " + e.place }),
           e.invited ? h("span", { class: "chip lock", style: "align-self:flex-start", text: "לחברים נבחרים · " + e.invited.length + " מוזמנים" }) : null,
           e.desc ? h("p", { text: e.desc }) : null,
           h("div", { class: "row" },
             going.length ? avatars(going) : null,
-            h("span", { class: "where", text: (going.length ? going.length + " אישרו הגעה" : "עוד אין אישורי הגעה") + (maybe.length ? " · " + maybe.length + " עוד לא יודעים" : "") + (notGoing.length ? " · " + notGoing.length + " לא יוכלו" : "") }),
+            h("span", { class: "where", text: (going.length ? (going.length === 1 ? "חבר אחד אישר הגעה" : going.length + " אישרו הגעה") : "עוד אין אישורי הגעה") + (maybe.length ? " · " + (maybe.length === 1 ? "אחד עוד לא יודע" : maybe.length + " עוד לא יודעים") : "") + (notGoing.length ? " · " + (notGoing.length === 1 ? "אחד לא יוכל" : notGoing.length + " לא יוכלו") : "") }),
             h("span", { class: "spacer" }),
             !isPast ? h("div", { class: "rsvp", role: "group", "aria-label": "האם תגיע?" },
               h("button", { class: "rsvp-btn" + (mine ? " on yes" : ""), type: "button", "aria-pressed": mine ? "true" : "false", onclick: function () { answer("going"); } }, mine ? "✓ מגיע" : "מגיע"),
               h("button", { class: "rsvp-btn" + (unsure ? " on maybe" : ""), type: "button", "aria-pressed": unsure ? "true" : "false", title: S("נזכיר לך לענות כשהסיום יתקרב"), onclick: function () { answer("maybe"); } }, "עוד לא יודע"),
               h("button", { class: "rsvp-btn" + (cant ? " on no" : ""), type: "button", "aria-pressed": cant ? "true" : "false", onclick: function () { answer("notGoing"); } }, "לצערי לא אוכל")) : null),
           // the source sheet kept with the meeting (update-69): quiet and folded, for whoever sees the meeting
           e.sheet && e.sheet.text ? h("details", { class: "event-sheet" },
             h("summary", { text: "דף המקורות" + (e.sheet.title ? ": " + e.sheet.title : "") }),
             h("div", { class: "event-sheet-txt", text: e.sheet.text }),
             sourcesEl({ sources: e.sheet.srcs || [] }),
             aiNote(),
             e.by === state.me || isAdmin() ? h("div", { class: "row end" }, armBtn("evsheet-" + e.id, "הסרת הדף", "ללחוץ שוב להסרה", function () {
-              eventSheet(e, null).then(function () { toast("הדף הוסר מה" + S("סיום")); });
+              eventSheet(e, null).then(function () { toast("הדף הוסר מה" + S("סיום")); }, function () { toast("הדף לא הוסר. נסה שוב."); });
             }, "act")) : null) : null,
           !isPast && aiUse("sheet", null) && (e.by === state.me || isAdmin()) ? h("div", { class: "row" }, h("button", { class: "act ai-ask", type: "button", onclick: function () { openModal({ kind: "sheet", topic: e.title, about: e.desc, invited: e.invited, eventId: e.id }); } }, e.sheet ? "✦ הכנת דף מקורות חדש" : S("✦ הכנת דף מקורות לסיום"))) : null,
           isAdmin() || e.by === state.me ? h("div", { class: "row end" }, armBtn("event-" + e.id, S("מחיקת הסיום"), "ללחוץ שוב למחיקה", function () {
               state.events = state.events.filter(function (x) { return x.id !== e.id; }); save(); render(); toast(S("הסיום נמחק"));
             }, "act event-del")) : null));
     }
@@ -131,13 +133,13 @@
   // ---------- the assistant prepares a source sheet for a lesson or an evening of study, only when asked ----------
   function sheetModal(m) {
     var topic = h("input", { id: "sh-topic", type: "text", placeholder: "לדוגמה: הלכות שבת, או: הקדמת מורה נבוכים" });
     var about = h("textarea", { id: "sh-about", rows: 2, placeholder: "על מה רוצים להתמקד, מה כבר ידוע (לא חובה)" });
     // the meeting's title and description fill the fields once, and stay there when the window is drawn again
     if (!m.started) { if (m.topic) topic.value = m.topic; about.value = m.about || ""; m.topicDraft = topic.value; m.aboutDraft = about.value; m.started = true; }
-    else { topic.value = m.topicV || m.topicDraft || ""; about.value = m.aboutV || m.aboutDraft || ""; }
+    else { topic.value = m.topicDraft != null ? m.topicDraft : (m.topicV || ""); about.value = m.aboutDraft != null ? m.aboutDraft : (m.aboutV || ""); }   // what was typed last stays
     topic.oninput = function () { m.topicDraft = topic.value; }; about.oninput = function () { m.aboutDraft = about.value; };
     var out = h("div", { id: "sheet-out", class: "sum-out" + (m.text ? (m.ai ? " ai-made" : "") : " idle"), "aria-live": "polite", text: m.text || "דף המקורות יופיע כאן: מקורות לפי הסדר (עם מראה מקום), שורה קצרה על כל מקור, ושאלות לדיון." });
     var err = h("div", { class: "err", "aria-live": "polite" });
     function make(e) {
       e.preventDefault();
       if (!topic.value.trim()) { err.textContent = "כתוב את נושא השיעור."; topic.focus(); return; }
@@ -145,16 +147,16 @@
       m.topicV = topic.value.trim(); m.aboutV = about.value.trim();
       var prompt = "אתה עוזר ה-AI של בית המדרש ״לדעת״. ביקשו ממך להכין דף מקורות לשיעור או לערב עיון.\n" +
         guideText("all") +
         "הנושא: " + m.topicV + "\n" + (m.aboutV ? "דגשים: " + m.aboutV + "\n" : "") + "\n" +
         "מבנה הדף:\nכותרת\nמקורות: 6 עד 10 מקורות לפי סדר הלימוד. לכל מקור: מראה מקום מדויק בשורה נפרדת, ומתחתיה שורה אחת על מה ללמוד ממנו. אל תצטט את לשון המקור ואל תמציא מקורות; אם אינך בטוח במראה מקום, כתוב ״לבדוק:״ לפניו.\nשאלות לדיון: 4 עד 6 שאלות פתוחות.\n" +
         "כתוב בעברית, כל כותרת בשורה נפרדת ותבליטים שמתחילים ב-•. בלי Markdown.";
-      m.busy = true; m.ai = false; m.text = "מכין את הדף…"; renderModal();
+      m.busy = true; m.ai = false; m.failed = false; m.text = "מכין את הדף…"; renderModal();
       sample(prompt, { cache: false, onText: function (u) { m.text = u.text; m.ai = true; var el = document.getElementById("sheet-out"); if (el) { el.textContent = u.text; el.className = "sum-out ai-made"; } } })
         .then(function (r) { m.text = r.text; m.ai = true; })
-        .catch(function (e2) { refund("sheet"); m.ai = false; m.text = aiError(e2); })
+        .catch(function (e2) { refund("sheet"); m.ai = false; m.failed = true; m.text = aiError(e2); })
         .then(function () { m.busy = false; if (ui.modal === m) renderModal(); });
     }
     function toDraft() {
       ui.drafts["nt-title-general"] = "דף מקורות: " + (m.topicV || topic.value.trim());
       ui.drafts["nt-body-general"] = m.text;
       if ((m.srcs || []).length) ui.src["new-general"] = (ui.src["new-general"] || []).concat(m.srcs);
@@ -183,23 +185,24 @@
       h("label", { class: "field", for: "sh-topic" }, "נושא השיעור", topic),
       m.eventId ? null : audienceField(m, "sh-p-"),
       h("label", { class: "field", for: "sh-about" }, "דגשים", about),
       err, out,
       // the exact text of a source, from the library, added at the end of the sheet
       m.busy ? null : libPicker(m.lib = m.lib || {}, renderModal, function (src) {
+        if (m.failed) { m.text = ""; m.failed = false; }   // a source added after a failed try starts the sheet clean
         m.text = (m.text ? m.text + "\n\n" : "") + src.ref + "\n" + src.text + "\n(" + LIB_CREDIT + ")";
         // the sheet's text carries the passage; the post also gets a link that opens it in full inside the site
         (m.srcs = m.srcs || []).push(Object.assign({}, src, { text: "" }));
         renderModal(); toast("המקור נוסף לדף: " + src.ref);
       }),
       h("div", { class: "row end" },
         m.text && !m.busy ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
           try { navigator.clipboard.writeText(m.text).then(function () { toast("הדף הועתק"); }); } catch (e) { toast("לא הצלחתי להעתיק"); }
         } }, "העתקה") : null,
-        m.text && !m.busy ? (m.eventId
-          ? h("button", { class: "btn sm", type: "button", onclick: toEvent }, "צירוף ל" + S("סיום"))
+        m.text && !m.failed && !m.busy ? (m.eventId   // an error message is never attached, sent or moved to a draft
+          ? h("button", { class: "btn quiet sm", type: "button", onclick: toEvent }, "צירוף ל" + S("סיום"))
           : m.aud === "some"
           ? h("button", { class: "btn quiet sm", type: "button", onclick: toChosen }, "שליחה לחברים הנבחרים")
           : h("button", { class: "btn quiet sm", type: "button", onclick: toDraft }, "העברה לטיוטת מאמר")) : null,
         h("button", { class: "btn ai", type: "submit", disabled: !!m.busy }, m.busy ? "מכין…" : m.text ? "הכנה מחדש" : "הכנת הדף")));
   }
 
@@ -216,13 +219,15 @@
     title.oninput = function () { d.title = title.value; }; when.oninput = function () { d.when = when.value; };
     place.oninput = function () { d.place = place.value; }; desc.oninput = function () { d.desc = desc.value; };
     function submit(e) {
       e.preventDefault();
       var ts = when.value ? new Date(when.value).getTime() : NaN;
       if (!title.value.trim()) { err.textContent = S("תן לסיום שם."); return; }
-      if (isNaN(ts)) { err.textContent = "בחר תאריך ושעה."; return; }
+      if (isNaN(ts)) { err.textContent = "בחר תאריך ושעה."; return; }
+      // a date that already passed is not blocked (a siyum may be recorded afterwards), only asked about once (Moshe 18.11.2026)
+      if (ts < Date.now() && m.pastOk !== ts) { m.pastOk = ts; err.textContent = "התאריך כבר עבר. לשמור בכל זאת? לחיצה נוספת תשמור."; return; }
       if (!place.value.trim()) { err.textContent = S("כתוב איפה הסיום מתקיים."); return; }
       if (m.aud === "some" && !m.picked.length) { err.textContent = "בחר לפחות חבר אחד להזמנה."; return; }
       var ev = { id: uid("e"), title: title.value.trim(), ts: ts, place: place.value.trim(), desc: desc.value.trim(), by: state.me, going: [state.me] };
       if (m.aud === "some") ev.invited = m.picked.slice();
       (state.events = state.events || []).push(ev);
       var to = ev.invited || state.users.map(function (u) { return u.id; });
@@ -237,8 +242,8 @@
         h("label", { class: "field", for: "ev-place", style: "flex:1;min-width:200px" }, "איפה", place)),
       h("label", { class: "field", for: "ev-desc" }, "פרטים", desc),
       audienceField(m, "ev-p-"),
       err,
       h("div", { class: "row end" },
         h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
-        h("button", { class: "btn", type: "submit" }, S("פתיחת הסיום"))));
+        h("button", { class: "btn btn-main", type: "submit" }, S("פתיחת הסיום"))));
   }
