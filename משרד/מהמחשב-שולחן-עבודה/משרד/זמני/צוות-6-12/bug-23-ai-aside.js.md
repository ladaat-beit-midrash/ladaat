Weekly bug hunt: the diff below is this week's change to site/src/js/23-ai-aside.js (one part of a single SPA script/stylesheet; other parts define helpers it calls).
Find REAL bugs in the changed (+) lines only: wrong behaviour, crashes (null/undefined), wrong selectors, events bound twice, leaked listeners, XSS (unescaped member text into innerHTML), Also Hebrew spelling mistakes in user-facing strings. Do not report style or missing helpers defined elsewhere. Max 6 items.

diff --git a/site/src/js/23-ai-aside.js b/site/src/js/23-ai-aside.js
index 4af8c8a..8c13650 100644
--- a/site/src/js/23-ai-aside.js
+++ b/site/src/js/23-ai-aside.js
@@ -17,121 +17,164 @@
   var AI_STARTS = ["תבנה לי סוגיה על ", "מה פספסתי?"];
   // send: a whole question (״מה פספסתי?״) goes to עוזר AI at once, through the chat's own form, as if the member pressed "שליחה" (Yossi
   // 25.11.2026: "הוא לא שולח לבד את השאלה"). A beginning that needs the member's words (״תבנה לי סוגיה על״) only waits in the box
   function aiChatWith(words, send) {
     var s = aiChatOpen(); if (!s) return;
     var k = "reply-" + s.id, was = ui.drafts[k] || "";
     if (!words) { if (AI_STARTS.indexOf(was) !== -1) { delete ui.drafts[k]; renderMain(); } return; }
     if (was && AI_STARTS.indexOf(was) === -1 && !send) return;
     if (!send) ui.drafts[k] = words;
     else if (AI_STARTS.indexOf(was) !== -1) delete ui.drafts[k];
     renderMain();
     setTimeout(function () {
       var form = document.querySelector("#main form.composer"), ta = form && form.querySelector("textarea"); if (!ta) return;
       if (!send) { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { } return; }
       var keep = ta.value;   // words the member had begun stay for after it
       ta.value = words; ta.dispatchEvent(new Event("input", { bubbles: true }));
       try { form.requestSubmit(); } catch (e) { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }
       if (keep && AI_STARTS.indexOf(keep) === -1) setTimeout(function () { var t2 = document.querySelector("#main form.composer textarea"); if (t2 && !t2.value) { t2.value = keep; ui.drafts[k] = keep; } }, 60);
     }, 30);
   }
   // "חברותא" (Moshe approved mockup 3, part ג, 29.11.2026): one quiet tag at the head of the member's own chat with עוזר AI (rule 16א).
   // While it is on, עוזר AI brings the source and asks what the member understands before it says its own view (askPublic, 29); an
   // explicit request ("תגיד לי כבר") wins. Kept for this chat, in the member's own prefs
   function chavOn(s) { return !!(s && state.me && (prefsOf(state.me).chav || {})[s.id]); }
   function chavTag(s) {
     if (!FEATURES.ai || !isAiChat(s)) return null;
     var on = chavOn(s);
     return h("span", { class: "chav-row" },
       h("button", { class: "tag-btn chav-tag", type: "button", "aria-pressed": on ? "true" : "false", title: "עוזר AI לומד איתך כמו חברותא: שואל ומקשה, ולא נותן מיד את התשובה",
         onclick: function () { var p = prefsOf(state.me), c = p.chav = p.chav || {}; if (on) delete c[s.id]; else c[s.id] = 1; save(); renderMain(); } }, "חברותא"),
-      on ? h("span", { class: "chav-line", text: "עוזר AI שואל ומקשה איתך, ולא נותן מיד את התשובה. לחיצה נוספת מחזירה לרגיל." }) : null);
+      on ? h("span", { class: "chav-line", text: "עוזר AI שואל ומקשה איתך, ולא נותן מיד את התשובה. לחיצה נוספת מחזירה לרגיל." }) : aiGuideHint(s));
+  }
+  // "איך עובדים איתי? כאן" (Moshe 29.11.2026): one grey line at the head of the member's own chat with עוזר AI, the first time only. It is
+  // marked seen as soon as it is drawn, so it never comes back
+  function aiGuideHint(s) {
+    if (!FEATURES.ai || !isAiChat(s) || !state.me) return null;
+    var p = prefsOf(state.me);
+    if (p.aiGuideSeen && p.aiGuideSeen !== ui.aiGuideNow) return null;
+    if (!p.aiGuideSeen) { p.aiGuideSeen = ui.aiGuideNow = Date.now(); setTimeout(save, 0); }
+    return h("span", { class: "ai-guide-hint" }, "איך עובדים איתי? ", h("a", { href: "#", onclick: function (e) { e.preventDefault(); ui.aiGuideNow = null; go("__aiguide"); } }, "כאן"));
+  }
+  // the page "איך עובדים עם עוזר AI" (Moshe approved the guide, 29.11.2026; the text of משרד\זמני\מדריך-עוזר-AI.md): short, in the
+  // singular, the site's own quiet page, with a quiet word back to the page of עוזר AI
+  function renderAiGuide() {
+    var b = function (t, rest) { return h("li", null, h("b", { text: t }), " " + rest); };
+    var part = function (title, items) { return [h("h3", { text: title }), h("ul", { class: "ai-guide-list" }, items)]; };
+    var sign = avatar(AI); sign.classList.add("chat-sign", "ai-hub-sign");
+    return h("div", { class: "main ai-hub ai-guide" },
+      h("div", { class: "head" }, sign, h("h2", { text: "איך עובדים עם עוזר AI" }), h("span", { class: "spacer" }),
+        h("button", { class: "act", type: "button", onclick: function () { go("__ai"); } }, "לעמוד עוזר AI")),
+      h("p", { class: "ai-hub-lead", text: "עוזר AI הוא עוד יד בבית המדרש. הוא מחפש, קורא, מסכם ושואל, ואתה מחליט מה לעשות עם זה. הוא רואה רק את מה שמותר לך לראות." }),
+      part("איך מדברים איתו", [
+        b("בשיחה הפרטית שלך:", "״עוזר AI״ בסרגל. כותבים כמו לחבר. השיחה שלך בלבד."),
+        b("בדיון או בצ'אט:", "מתייגים ״@עוזר AI״, או בקיצור ״@שן״, והוא עונה שם, לעיני כולם."),
+        b("ליד דיון ארוך:", "הכפתור ״עוזר AI״ בראש הדיון פותח חלונית בצד. אפשר לבקש סיכום, הסבר, או ״מה פספסתי״.")]),
+      part("מה הוא יודע לעשות", [
+        b("לענות ממקורות:", "מאוצריא, מספריא ומהרשת. מתחת לתשובה כתוב מאיפה היא באה, ולצד כל מקור רמת האמינות שלו. מה שלא נבדק מסומן ״(– המידע לא אומת)״."),
+        b("דף מקורות או סוגיה:", "כותבים נושא, ומקבלים מקורות מסודרים."),
+        b("למצוא דיונים:", "״איפה דיברו על…״, גם כשהמילים אחרות."),
+        b("שאלה על צילום:", "מדביקים צילום של דף ושואלים. התשובה רק ממה שבצילום, ומה שלא נקרא, הוא אומר."),
+        b("הקלטה או סרטון קצר:", "לפעמים קל יותר לומר או להראות."),
+        b("ללמוד בחברותא:", "בראש השיחה, ״חברותא״. במצב הזה הוא שואל ומקשה, ולא נותן מיד את התשובה. ״תגיד לי כבר״ עובד תמיד."),
+        b("להעביר לפורום:", "תשובה ארוכה מתאימה לדיון. ״העברה לפורום״ פותח דיון בפורום הפרטי שלך עם עוזר AI.")]),
+      part("מה כדאי לדעת", [
+        b("הוא זוכר את השיחה:", "את מה שנאמר בה, עד כ-30 הודעות אחורה. ״מה שאלתי קודם?״ עובד. משיחה לשיחה הוא לא זוכר."),
+        b("קצר או ארוך, לפי מה שתבקש.", "בצ'אט הוא קצר כברירת מחדל."),
+        b("הוא לא ממציא:", "כשאין מקור, הוא אומר ״לא מצאתי״. בשאלה מעשית בהלכה הוא מביא את הלשון, ומפנה לרב."),
+        b("״עזר לי״ או ״לא עזר״", "מתחת לתשובה. ״לא עזר״ שואל מה היה חסר, ורק ההנהלה רואה."),
+        b("מחיקה:", "תשובה שביקשת אפשר למחוק, בשקט ולצמיתות."),
+        b("משהו לא עובד?", "כתוב לו. זה מגיע ישר להנהלה, בלי עלות.")]),
+      part("כמה זה עולה", [
+        h("li", null, "כל יום יש מכסה חינמית. מפתח אישי, ״המפתח האישי שלי״ בעמוד עוזר AI, נותן כמעט בלי מגבלה. החיבור לוקח כמה לחיצות, ויש הדרכה עם צילומים.")]),
+      h("div", { class: "ai-hub-acts", style: "margin-top:22px" }, h("button", { class: "btn btn-main", type: "button", onclick: function () { aiChatWith(); } }, "השיחה שלי עם עוזר AI")));
   }
   var CHAV_NOTE = "מצב חברותא (החבר בחר בו): למד איתו כמו חברותא. הבא את המקור, ולפני שאתה אומר מה אתה חושב, שאל אותו שאלה אחת או שתיים: מה הוא מבין, " +
     "או קושיה שתעזור לו לחשוב. אל תיתן מיד את כל התשובה. אם הוא מבקש במפורש שתגיד כבר, אמור. קצר, חם, ובגובה העיניים.";
   // a question on a photo (mockup 3, part ב): in his own chat, when the message he asks about carries a picture
   var PHOTO_NOTE = "החבר צירף צילום. אם יש בצילום טקסט (דף, ספר, מכתב), ענה מתוך מה שכתוב בצילום בלבד, ואל תשלים מהזיכרון. מה שלא נקרא בבירור, " +
     "אמור בפשטות שלא הצלחת לקרוא אותו. אם ענית מתוך הצילום, הוסף בסוף, בשורה נפרדת, בדיוק: (מתוך הצילום)";
   // a quiet "העתקה" under an answer of עוזר AI in a panel (Yossi 25.11.2026: "כפתור העתק חסר"): the answer's words, without the AI line
   function aiCopy(id) {
     return h("button", { class: "act ai-copy", type: "button", title: "העתקת התשובה", onclick: function () {
       var el = document.getElementById(id), t = el && !el.classList.contains("idle") ? el.textContent.trim() : "";
       if (!t) { toast("עוד אין מה להעתיק"); return; }
       try { navigator.clipboard.writeText(t).then(function () { toast("הועתק"); }, function () { toast("לא הצלחתי להעתיק"); }); } catch (e) { toast("לא הצלחתי להעתיק"); }
     } }, icon("copy"), "העתקה");
   }
   // the member's own forum with עוזר AI: already in the page, or made by the server (ai_forum) and read in; then the writing of a new
   // discussion opens in it (openPublish, the private forum chosen)
   function aiForumNew(btn) {
     var own = state.spaces.find(function (x) { return isAiForum(x); });
     if (own) { openPublish(own.id, "thread"); return; }
     if (btn.disabled) return;
     btn.disabled = true;
     window.LADAAT_DB.ai({ action: "ai_forum" }).then(function (r) {
       if (!r || !r.space) throw new Error((r && r.error) || "");
       refreshLive(true);
       (function open(n) {
         var sp = space(r.space);
         if (sp) { btn.disabled = false; openPublish(sp.id, "thread"); return; }
         if (n > 24) { btn.disabled = false; toast("הפורום ״העיון שלי עם עוזר AI״ נפתח. אפשר לכתוב בו מהסרגל, בפורומים הפרטיים."); return; }
         setTimeout(function () { open(n + 1); }, 500);
       })(0);
     }).catch(function (e) { btn.disabled = false; toast((e && e.message) || "לא הצלחתי לפתוח את הפורום כרגע. נסה שוב בעוד רגע."); });
   }
   function renderAiHub() {
     if (!aiDay && LIVE && window.LADAAT_DB && window.LADAAT_DB.ai) { aiDay = { loading: true }; window.LADAAT_DB.ai({ action: "my_day" }).then(function (d) { aiDay = d || {}; if (ui.space === "__ai") renderMain(); }, function () { aiDay = {}; }); }
     var d = aiDay || {}, keyLine = d.own ? "המפתח שלך מחובר: עוזר AI עונה לך דרכו קודם, בלי המגבלה היומית."
       : d.cap ? "היום שאלת " + Math.min(d.used || 0, d.cap) + " מתוך " + d.cap + " השאלות החינמיות. עם מפתח אישי, בלי המגבלה."
       : "עם מפתח אישי, עוזר AI עונה לך בלי המגבלה היומית.";
     function row(title, line, go1) {
       return h("li", { class: "ai-hub-row" }, h("button", { class: "ai-hub-go", type: "button", onclick: go1 }, title), h("p", { class: "ai-hub-line", text: line }));
     }
     var sign = avatar(AI); sign.classList.add("chat-sign", "ai-hub-sign");
     return h("div", { class: "main ai-hub" },
       h("div", { class: "head" }, sign, h("h2", { text: "עוזר AI" })),
       h("p", { class: "ai-hub-lead", text: "כל מה שעוזר AI יודע לעשות בשבילך, במקום אחד. הוא רואה רק את מה שמותר לך לראות." }),
       h("div", { class: "ai-hub-main" },
         h("div", { class: "ai-hub-acts" },
           h("button", { class: "btn btn-main", type: "button", onclick: function () { aiChatWith(); } }, "השיחה שלי עם עוזר AI"),
           // the credits (Moshe 24.11.2026, the site review, item 8): here too, beside the side bar's line ("זה בסדר שזה כפול")
           FEATURES.ai ? h("button", { class: "btn ai-hub-credits", type: "button", onclick: function () { openCredits(); } }, "הקרדיטים שלי", h("b", { text: String(balance()) })) : null,
           // "דיון חדש עם עוזר AI" (Moshe 27.11.2026): a gentle button, like its neighbour; a new discussion in his own forum with עוזר AI
           FEATURES.ai && LIVE ? h("button", { class: "btn ai-hub-credits", type: "button", onclick: function (e) { aiForumNew(e.currentTarget); } }, "דיון חדש עם עוזר AI") : null),
         h("p", { class: "ai-hub-line", text: "שאלה, בקשה, או סתם מחשבה. השיחה הזו שלך בלבד." })),
       h("ul", { class: "ai-hub-list" },
         row("דף מקורות או סוגיה", "כותבים נושא, ומקבלים מקורות מסודרים, בדוקים מול אוצריא.", function () { aiChatWith("תבנה לי סוגיה על "); }),
         row("חיפוש בכל הדיונים", "מוצא דיונים לפי הכוונה, גם כשהמילים אחרות.", function () { go("__search"); }),
         row("סיכום דיון והמשך עיון", "בכל דיון, ״✦ עוזר AI״ מסכם, מסביר, ומציע לאן להמשיך.", function () { go("general"); }),
         row("מה פספסתי", "מה התחדש בדיונים שלך מאז שהיית כאן.", function () { aiChatWith("מה פספסתי?", true); }),
         row("הקלטה או סרטון קצר", "לפעמים קל יותר לומר או להראות: הקלטה, או סרטון קצר בהדבקה.", function () { aiChatWith(); }),
         row("המפתח האישי שלי", keyLine, function () { go("__aikey"); }),
-        row("פנייה להנהלה", "משהו לא עובד, או רעיון טוב? זה מגיע ישר להנהלה.", function () { openModal({ kind: "contact" }); })),
+        row("פנייה להנהלה", "משהו לא עובד, או רעיון טוב? זה מגיע ישר להנהלה.", function () { openModal({ kind: "contact" }); }),
+        row("איך עובדים עם עוזר AI", "מדריך קצר: איך מדברים איתו, מה הוא יודע לעשות, ומה כדאי לדעת.", function () { go("__aiguide"); })),
       isAdmin() && LIVE ? aiFbWeekEl() : null);
   }
   // the management's weekly summary of "עזר לי" / "לא עזר" (update-256, ai_feedback_week; Moshe approved the tool with a weekly summary,
   // 27.11.2026): three numbers and what members wrote was missing, each with a quiet link to the answer. Here, under the page of עוזר AI,
   // for the management only; "ניהול" leads here too (26a)
   var aiFbWeek = null;
   function aiFbWeekEl() {
     if (!aiFbWeek && window.LADAAT_DB && window.LADAAT_DB.client) {
       aiFbWeek = { loading: true };
       window.LADAAT_DB.client.rpc("ai_feedback_week").then(function (r) { aiFbWeek = (r && r.data) || { failed: true }; if (ui.space === "__ai") renderMain(); }, function () { aiFbWeek = { failed: true }; });
     }
     var w = aiFbWeek || {};
     if (w.loading) return h("section", { class: "ai-fbw", id: "ai-fbw" }, h("h3", { text: "עוזר AI השבוע" }), h("p", { class: "ai-hub-line", text: "טוען…" }));
     if (w.failed) return h("section", { class: "ai-fbw", id: "ai-fbw" }, h("h3", { text: "עוזר AI השבוע" }), h("p", { class: "ai-hub-line", text: "לא הצלחתי לטעון את הסיכום כרגע." }));
     var day = function (at) { var d = new Date(at); return d.toDateString() === new Date().toDateString() ? "היום" : ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"][d.getDay()]; };
     return h("section", { class: "ai-fbw", id: "ai-fbw" },
       h("h3", { text: "עוזר AI השבוע" }),
       h("p", { class: "ai-hub-line", text: "מה החברים סימנו על התשובות בשבעת הימים האחרונים. רק ההנהלה רואה את זה, ובלי חשבון הבדיקה." }),
       h("div", { class: "ai-fbw-nums" }, h("span", null, "עזר ", h("b", { text: String(w.up || 0) })), h("span", null, "לא עזר ", h("b", { text: String(w.down || 0) })),
         h("span", null, "כתבו מה היה חסר ", h("b", { text: String(w.wrote || 0) }))),
       (w.items || []).length ? h("ul", { class: "ai-fbw-list" }, w.items.map(function (x) {
         // a member's own chat with עוזר AI is his alone: it is named, and not opened from here
         var own = !x.t && x.space === "עוזר AI";
         var where = x.place === "aside" ? "בחלונית שליד דיון" : own ? "בצ'אט של חבר עם עוזר AI" : x.title ? "בדיון ״" + x.title + "״" : x.space ? "ב" + x.space : "בצ'אט";
         return h("li", null, h("div", null, h("div", { text: "״" + x.missing + "״" }), h("div", { class: "ai-fbw-q", text: where + " · " + day(x.at) })),
           x.p && !own && space(x.s) ? h("button", { class: "act", type: "button", onclick: function () { go(x.s, x.t || null, x.p); } }, "לתשובה") : null);
       })) : null);
   }
   // the members' names in a summary of עוזר AI, each a quiet link to the member's card (Moshe approved Yossi's suggestion, 25.11.2026): the
   // same hover card and click as a tag, with no "@", no tag and no notification. Only a full name (two words or more), whole, of a member
