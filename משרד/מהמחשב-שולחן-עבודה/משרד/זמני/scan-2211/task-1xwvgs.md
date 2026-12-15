Below is the diff of the last 7 days for site/src/js/26a-admin.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/26a-admin.js b/site/src/js/26a-admin.js
index d9c72b1..c93ed4e 100644
--- a/site/src/js/26a-admin.js
+++ b/site/src/js/26a-admin.js
@@ -6,13 +6,13 @@
     ["site.donor", "שורה שנייה מתחת לשם", "נוסד ומתקיים בנדבת ליבו הטהור של הנגיד הרבני הנכבד, אוהב תורה ומחזיק לומדיה, ר׳ שלום וויצהנדלער הי״ו"],
     ["site.phoneNotice", "הבהרה בולטת (בדף הכניסה ובעמוד הבית)", "בהוראת מורנו ראש הכולל שליט״א, המערכת הממוחשבת תפעל במקביל למערכת הטלפונית."],
     ["site.dedication", "ההקדשה (בדף הכניסה ובעמוד הבית)", "בית המדרש מתקיים בסיועו של הנגיד הרבני הנכבד, עוסק בצדקה וחסד, ר׳ שלום וויצהנדלער הי״ו, לעילוי נשמת הרב יחיאל בן הרב שלמה זצ״ל. ת.נ.צ.ב.ה."],
     ["home.about", "על המקום (בעמוד הבית, בסיור ובמדריך)", "בית המדרש המשותף של כולל ״זכרון יחיאל״, חברים שלומדים ודנים יחד. כאן מעלים הלומדים את חידושי התורה שחידשו בלימודם, נושאים ונותנים בדברי תורה ומחדדים זה את זה, כדרכה של תורה."],
     ["gate.halacha", "דף הכניסה · ההלכה המלאה", "ובאותו הזמן לא יהיה שם לא רעב ולא מלחמה, ולא קנאה ותחרות, שהטובה תהיה מושפעת הרבה, וכל המעדנים מצויין כעפר. ולא יהיה עסק כל העולם אלא לדעת את ה׳ בלבד. ולפיכך יהיו ישראל חכמים גדולים ויודעים דברים הסתומים, וישיגו דעת בוראם כפי כח האדם, שנאמר: כי מלאה הארץ דעה את ה׳ כמים לים מכסים."],
     ["gate.halachaRef", "דף הכניסה · מקור ההלכה", "רמב״ם, הלכות מלכים ומלחמותיהם, פרק יב, הלכה ה"],
-    ["gate.welcome", "דף הכניסה · שורה מעל השם", "ברוכים הבאים אל"],
+    ["gate.welcome", "דף הכניסה · שורה מעל השם", "ברוך הבא אל"],
     ["gate.intro", "דף הכניסה · פסקת פתיחה", "בית מדרש משותף לחברים שלומדים ודנים יחד, להעלאת חידושי תורה על הנלמד ולמשא ומתן של תורה."],
     ["gate.joinTitle", "דף הכניסה · כותרת ההרשמה", "הצטרפות לבית המדרש"],
     ["gate.realName", "דף הכניסה · הבהרה על שם אמיתי", "בבית המדרש נרשמים בשם האמיתי המלא, שם פרטי ושם משפחה, כפי שמכירים אותך. אין להירשם בכינוי או בשם עט."],
     ["gate.joinHint", "דף הכניסה · הסבר ההרשמה", "מלא את הפרטים, ספר קצת על עצמך וציין מי ממליץ עליך. הבקשה תעבור להנהלת בית המדרש."],
     ["gate.loginNote", "דף הכניסה · הערה ליד הכניסה לחברים", "בכניסה הראשונה, אחרי שהבקשה אושרה, בוחרים סיסמה קבועה."],
     ["gate.aboutTitle", "דף הכניסה · כותרת הטור הצדדי", "על בית המדרש"],
@@ -75,22 +75,24 @@
         ta.value = (state.texts || {})[row[0]] || defText(row);
         boxes[row[0]] = ta;
         return h("div", { class: "text-item" }, h("b", { text: row[1] }), ta,
           h("span", { class: "where", text: (state.texts || {})[row[0]] ? "נוסח מותאם" : "נוסח מקורי" }));
       })),
       h("div", { class: "row" }, h("span", { class: "spacer" }),
-        h("button", { class: "btn", type: "button", onclick: function () {
+        h("button", { class: "btn quiet sm", type: "button", onclick: function () {
           state.texts = {};
           TEXTS.forEach(function (row) { var v = boxes[row[0]].value.trim(); if (v && v !== defText(row)) state.texts[row[0]] = v; });
           adminLog("עדכן טקסטים באתר"); save(); render(); toast("הטקסטים נשמרו");
         } }, "שמירת הטקסטים")));
   }
 
   // ---------- admin hub: everything waiting for the admin, in one place ----------
   function adminPending() {
-    return inactiveWaiting().length + (FEATURES.ai ? state.proposals.length + adviceNew().length : 0) + state.threads.filter(function (t) { return t.tagSuggest; }).length + appsWaiting() + contactsNew() + bugsNew()
+    // only what waits for Moshe himself (18.11.2026): joining requests, the suggestions the manager passed on, the advisor's, and the committee's
+    // decisions. Members' contacts, bug groups, tag suggestions and quiet members go to the manager by the site check; their pages still show them
+    return appsWaiting() + (FEATURES.ai ? state.proposals.length + adviceNew().length : 0)
       + ((GUARD && GUARD.count) || 0);   // ועדת רוח האתר: what waits for a decision (the chip, the sidebar badge and "ממתין לאישורך" agree)
   }
 
   // ---------- "עוזר באגים": the errors members met, grouped (update-30.sql: bug_marks, scanned every night) ----------
   // the site cannot mend its own code; this list is what the daily review reads and fixes, and the management sees it here
   function bugList() {
@@ -127,36 +129,48 @@
     if (/paypal|payment|purchase/.test(t)) return { title: "בעיה בתשלום ב-PayPal", what: "תשלום או קניית קרדיטים לא הושלמו כרגיל. כדאי לבדוק ביומן התשלומים שחבר לא חויב בלי שקיבל קרדיטים." };
     if (/gemini|anthropic|claude|\bai\b|credit/.test(t)) return { title: "תקלה בעוזר החכם", what: "בקשה לעוזר לא נענתה. אם הייתה בה עלות, לא חויבו עליה." };
     if (/mail|resend|smtp/.test(t)) return { title: "תקלה בשליחת מייל", what: "מייל (הזמנה, עדכון או התראה) לא יצא, ועלול לא להגיע לחבר." };
     if (/:\d+ · /.test(pl) || /^promise · /.test(pl)) return { title: "תקלה בקוד האתר", what: "משהו באתר נשבר בדפדפן של חבר, ולרוב הדף ממשיך לעבוד חלקית. הבדיקה היומית קוראת זאת ומתקנת." };
     return null;
   }
+  // "תקלות ותיקונים" (Moshe 19.11.2026): everything about faults in one window. The members' reports of a fault (contacts of type bug, also the
+  // flag's, with its screenshot), the faults the site met by itself (bug_marks), and what was fixed. The other contacts stay in "פניות להנהלה"
   function renderBugs() {
     var list = bugList(), open = list.filter(function (b) { return b.status !== "resolved"; }), done = list.filter(function (b) { return b.status === "resolved"; });
+    var reports = (state.contacts || []).filter(function (c) { return c.type === "bug"; }).sort(function (a, b) { return b.ts - a.ts; });
+    var repOpen = reports.filter(function (c) { return c.status !== "done"; }), repDone = reports.filter(function (c) { return c.status === "done"; });
     function row(b) {
       var info = bugInfo(b);
       return h("li", null,
         h("div", { style: "flex:1;min-width:0" },
           h("div", { class: "row", style: "gap:8px" }, h("span", { class: "chip" + (b.status === "new" || b.status === "recurring" ? " lock" : ""), text: BUG_STATUS[b.status] || b.status }),
             h("b", { text: info ? info.title : (b.source === "cron" ? "משימה מתוזמנת · " : "") + snippet(b.sample, 140) })),
           info ? h("p", { class: "legend", style: "margin:4px 0", text: info.what + (info.nums ? " " + info.nums + "." : "") }) : null,
           info ? h("details", { style: "font-size:.82rem;color:var(--muted);margin:2px 0" }, h("summary", { text: "פרטים טכניים" }), h("div", { dir: "ltr", style: "text-align:left;word-break:break-word" }, snippet(b.sample, 300) + (b.place ? " | " + b.place : ""))) : null,
           h("div", { class: "where", text: b.n + " פעמים" + (b.members ? " · " + b.members + " חברים" : "") + " · לראשונה " + ago(b.first) + " · לאחרונה " + ago(b.last) + (b.place ? " · " + b.place : "") })),
-        state.bugs ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
+        state.bugs ? h("button", { class: "act", type: "button", onclick: function () {
           if (b.status === "resolved") { b.status = "open"; b.resolvedAt = null; b.resolvedBy = null; adminLog("פתח מחדש תקלה: " + snippet(b.sample, 60)); }
           else { b.status = "resolved"; b.resolvedAt = Date.now(); b.resolvedBy = state.me; adminLog("סימן כטופלה תקלה: " + snippet(b.sample, 60)); }
           save(); renderMain();
-        } }, b.status === "resolved" ? "פתיחה מחדש" : "סומן כטופל") : null);
+        } }, icon(b.status === "resolved" ? "reply" : "tick"), b.status === "resolved" ? "פתיחה מחדש" : "סומן כטופל") : null);
     }
+    // what was fixed: the members' reports and the site's own faults together, newest first
+    var fixed = repDone.map(function (c) { return { ts: c.handledAt || c.ts, el: contactItem(c) }; })
+      .concat(done.map(function (b) { return { ts: b.resolvedAt || b.last, el: h("div", { class: "panel" }, h("ul", { class: "inv-list" }, row(b))) }; }))
+      .sort(function (a, b) { return b.ts - a.ts; }).slice(0, 30);
     return h("div", { class: "main adm" },
       h("div", { class: "head" },
-        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "→ לניהול"),
-        h("h2", { text: "עוזר באגים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
-      h("p", { class: "legend", text: "התקלות שהאתר נתקל בהן אצל חברים, ומשימות מתוזמנות שנכשלו, מקובצות לפי סוג. בכל לילה נבדק מה חדש ומה חזר אחרי שסומן כטופל, ובדיקה יומית קוראת את הרשימה הזו ומתקנת את הקוד." }),
+        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
+        h("h2", { text: "תקלות ותיקונים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
+      h("p", { class: "legend", text: "כל מה שקשור לתקלות, בחלון אחד: מה שחברים דיווחו, מה שהאתר נתקל בו בעצמו, ומה כבר תוקן. המנהל קורא כאן, מתקן, ומסמן." }),
+      h("h3", { class: "disc-head", text: "דיווחים של חברים" + (repOpen.length ? " (" + repOpen.length + ")" : "") }),
+      repOpen.length ? repOpen.map(contactItem) : h("div", { class: "panel empty", text: "אין דיווחים פתוחים." }),
+      h("h3", { class: "disc-head", text: "תקלות שהאתר נתקל בהן" + (open.length ? " (" + open.length + ")" : "") }),
+      h("p", { class: "legend", text: "תקלות אצל חברים ומשימות מתוזמנות שנכשלו, מקובצות לפי סוג. בכל לילה נבדק מה חדש ומה חזר אחרי שסומן כטופל." }),
       open.length ? h("div", { class: "panel" }, h("ul", { class: "inv-list" }, open.map(row))) : h("div", { class: "panel empty", text: "אין תקלות פתוחות." }),
-      done.length ? [h("h3", { class: "disc-head", text: "טופלו" }), h("div", { class: "panel" }, h("ul", { class: "inv-list" }, done.slice(0, 30).map(row)))] : null);
+      fixed.length ? [h("h3", { class: "disc-head", text: "מה תוקן" }), fixed.map(function (x) { return x.el; })] : null);
   }
 
   // ---------- writing to the management: a bug, a request, a suggestion ----------
   var CONTACT_TYPES = [["bug", "דיווח על תקלה"], ["request", "בקשה מההנהלה"], ["idea", "המלצה או הצעה"], ["other", "אחר"]];
   function contactLabel(k) { var x = CONTACT_TYPES.find(function (c) { return c[0] === k; }); return x ? x[1] : "פנייה"; }
   function contactsNew() { return (state.contacts || []).filter(function (c) { return c.status === "new"; }).length; }
@@ -196,42 +210,96 @@
       err,
       myContacts(),
       h("div", { class: "row end" },
         h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
         h("button", { class: "btn", type: "submit" }, "שליחה להנהלה")));
   }
+  // a bug sent with the flag (37-bug-flag) may carry a screenshot: "צילום מסך" opens it below the report, through a signed link
+  // that only the management can get (update-170); a click on the picture opens it whole in a new tab
+  function inboxShot(c) {
+    if (!c.shot && !/^צילום מסך: bugshots:\S+$/m.test(c.text || "")) return null;
+    var wrap = h("div", { class: "inbox-shot", style: "margin:6px 0" });
+    var link = h("button", { class: "act", type: "button", "aria-expanded": "false", onclick: function () {
+      var open = wrap.querySelector("img, .where");
+      if (open) { open.remove(); link.setAttribute("aria-expanded", "false"); return; }
+      link.setAttribute("aria-expanded", "true");
+      var p = bugShotOf(c);
+      if (!p) { wrap.appendChild(h("div", { class: "where", text: "הצילום לא זמין" })); return; }
+      p.then(function (u) {
+        if (link.getAttribute("aria-expanded") !== "true") return;
+        var img = h("img", { src: u, alt: "צילום המסך שנשלח עם הדיווח", style: "display:block;max-width:100%;margin-top:6px;border:1px solid var(--line);border-radius:var(--r-s);cursor:zoom-in" });
+        img.onclick = function () { if (c.shot) { var w = window.open("", "_blank"); if (w) { w.document.title = "צילום מסך"; var im = w.document.createElement("img"); im.src = u; im.style.maxWidth = "100%"; w.document.body.appendChild(im); } } else window.open(u, "_blank", "noopener"); };
+        wrap.appendChild(img);
+      }, function () { wrap.appendChild(h("div", { class: "where", text: "הצילום לא זמין" })); });
+    } }, "צילום מסך");
+    wrap.appendChild(link);
+    return wrap;
+  }
+  // the update and the question to the member (Moshe 23.11.2026, a standing rule; update-225): written by עוזר AI in the member's own chat
+  // with it. "טופל ושלח עדכון" marks it handled and sends the answer; "שאלה לחבר" asks him there, and his answer comes back to this card
+  function contactTalk(c) {
+    if (!LIVE || !c.by || !window.LADAAT_DB.client) return null;
+    var box = h("textarea", { class: "ct-reply", rows: "2", placeholder: c.status === "done" ? "עדכון נוסף לחבר" : "תשובה לחבר, או שאלה אליו", "aria-label": "תשובה לחבר" });
+    function send(fn, what) {
+      var t = box.value.trim();
+      if (!t) { box.focus(); toast("צריך לכתוב קודם " + (what === "ask" ? "את השאלה" : "את התשובה")); return; }
+      window.LADAAT_DB.client.rpc(fn, { p_id: c.id, p_reply: what === "ask" ? undefined : t, p_question: what === "ask" ? t : undefined }).then(function (r) {
+        if (r && r.error) { toast("לא נשלח: " + r.error.message); return; }
+        if (what === "ask") { c.status = "waiting"; c.ask = t; c.askAt = Date.now(); c.answer = ""; adminLog("שאל את " + user(c.by).name + " על פנייה: " + t.slice(0, 60)); toast("השאלה נשלחה לחבר בצ'אט עוזר AI"); }
+        else { c.status = "done"; c.reply = t; c.replyAt = Date.now(); c.handledAt = c.handledAt || Date.now(); adminLog("ענה ל" + user(c.by).name + " וסימן כטופלה: " + t.slice(0, 60)); toast("העדכון נשלח לחבר בצ'אט עוזר AI"); }
+        box.value = ""; render();
+      }, function () { toast("לא נשלח. נסה שוב בעוד רגע."); });
+    }
+    return h("div", { class: "ct-talk" },
+      box,
+      h("div", { class: "row end" },
+        h("button", { class: "act", type: "button", onclick: function () { send("contact_ask", "ask"); } }, icon("chat"), "שאלה לחבר"),
+        h("button", { class: "act", type: "button", onclick: function () { send("contact_reply", "reply"); } }, icon("tick"), c.status === "done" ? "שליחת עדכון" : "טופל ושלח עדכון")));
+  }
+  // one contact, as a card: in "פניות להנהלה", and a report of a fault in "תקלות ותיקונים"
+  function contactItem(c) {
+    return h("div", { class: "panel inbox-item" + (c.status !== "done" ? " new" : "") },
+      h("div", { class: "row", style: "gap:10px" }, avatar(c.by),
+        h("div", { style: "flex:1;min-width:0" },
+          h("div", { class: "row", style: "gap:8px" }, nameBtn(c.by), h("span", { class: "ct-badge ct-" + c.type, text: contactLabel(c.type) }),
+            c.status === "new" ? h("span", { class: "new-chip", text: c.answer ? "החבר ענה" : "חדשה" })
+            : c.status === "waiting" ? h("span", { class: "where", text: "מחכה לתשובת החבר" })
+            : h("span", { class: "where", text: "טופלה " + ago(c.handledAt) })),
+          h("div", { class: "where", text: dfmt.format(c.ts) + " · " + ago(c.ts) }))),
+      c.subject ? h("b", { class: "inbox-subj", text: cleanPaste(c.subject) }) : null,
+      bodyEl(cleanPaste(c.text)),
+      c.type === "bug" ? inboxShot(c) : null,
+      c.ask ? h("p", { class: "ct-line" }, h("span", { class: "where", text: "שאלה לחבר" + (c.askAt ? " · " + ago(c.askAt) : "") + ": " }), c.ask) : null,
+      c.answer ? h("p", { class: "ct-line ct-answer" }, h("span", { class: "where", text: "החבר ענה" + (c.answerAt ? " · " + ago(c.answerAt) : "") + ": " }), c.answer) : null,
+      c.reply ? h("p", { class: "ct-line" }, h("span", { class: "where", text: "נשלח עדכון" + (c.replyAt ? " · " + ago(c.replyAt) : "") + ": " }), c.reply) : null,
+      contactTalk(c),
+      h("div", { class: "row end" },
+        h("button", { class: "act", type: "button", onclick: function () { dmWith(c.by, "שלום " + first(c.by) + ", בהמשך לפנייתך (" + contactLabel(c.type) + "): "); } }, icon("chat"), "תשובה בשיחה פרטית"),
+        c.status !== "done"
+          ? h("button", { class: "act", type: "button", onclick: function () {
+              c.status = "done"; c.handledAt = Date.now(); c.handledBy = state.me;
+              if (!LIVE) notify(state, c.by, "admin", "הדיווח שלך טופל: " + cleanPaste(c.subject || c.text || "").replace(/\s+/g, " ").trim().slice(0, 60), { ct: c.id });
+              adminLog("סימן כטופלה פנייה של " + user(c.by).name + " (" + contactLabel(c.type) + ")"); save(); render(); toast("הפנייה סומנה כטופלה");
+            } }, icon("tick"), LIVE && c.by ? "סימון כטופלה בלי עדכון" : "סימון כטופלה")
+          : h("button", { class: "act", type: "button", onclick: function () { c.status = "new"; save(); render(); } }, icon("reply"), "החזרה לפתוחות")));
+  }
   function renderInbox() {
-    var all = (state.contacts || []).slice().sort(function (a, b) { return (a.status === "new" ? 0 : 1) - (b.status === "new" ? 0 : 1) || b.ts - a.ts; });
+    // a report of a fault lives in "תקלות ותיקונים" (Moshe 19.11.2026); here the requests, suggestions and the rest
+    var all = (state.contacts || []).filter(function (c) { return c.type !== "bug"; })
+      .sort(function (a, b) { return (a.status !== "done" ? 0 : 1) - (b.status !== "done" ? 0 : 1) || b.ts - a.ts; });
+    var fresh = all.filter(function (c) { return c.status === "new"; }).length;
     return h("div", { class: "main adm" },
       h("div", { class: "head" },
         h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
-        h("h2", { text: "פניות להנהלה" }), h("span", { class: "chip lock", text: contactsNew() + " חדשות" })),
-      all.length ? all.map(function (c) {
-        return h("div", { class: "panel inbox-item" + (c.status === "new" ? " new" : "") },
-          h("div", { class: "row", style: "gap:10px" }, avatar(c.by),
-            h("div", { style: "flex:1;min-width:0" },
-              h("div", { class: "row", style: "gap:8px" }, nameBtn(c.by), h("span", { class: "ct-badge ct-" + c.type, text: contactLabel(c.type) }),
-                c.status === "new" ? h("span", { class: "new-chip", text: "חדשה" }) : h("span", { class: "where", text: "טופלה " + ago(c.handledAt) })),
-              h("div", { class: "where", text: dfmt.format(c.ts) + " · " + ago(c.ts) }))),
-          c.subject ? h("b", { class: "inbox-subj", text: cleanPaste(c.subject) }) : null,
-          bodyEl(cleanPaste(c.text)),
-          h("div", { class: "row end" },
-            h("button", { class: "btn quiet sm", type: "button", onclick: function () { dmWith(c.by, "שלום " + first(c.by) + ", בהמשך לפנייתך (" + contactLabel(c.type) + "): "); } }, "תשובה בשיחה פרטית"),
-            c.status === "new"
-              ? h("button", { class: "btn sm", type: "button", onclick: function () {
-                  c.status = "done"; c.handledAt = Date.now(); c.handledBy = state.me;
-                  if (!LIVE) notify(state, c.by, "admin", "הדיווח שלך טופל: " + cleanPaste(c.subject || c.text || "").replace(/\s+/g, " ").trim().slice(0, 60), { ct: c.id });
-                  adminLog("סימן כטופלה פנייה של " + user(c.by).name + " (" + contactLabel(c.type) + ")"); save(); render(); toast("הפנייה סומנה כטופלה");
-                } }, "סימון כטופלה")
-              : h("button", { class: "act", type: "button", onclick: function () { c.status = "new"; save(); render(); } }, "החזרה לפתוחות")));
-      }) : h("div", { class: "panel empty", text: "אין פניות עדיין." }));
+        h("h2", { text: "פניות להנהלה" }), h("span", { class: "chip lock", text: fresh ? fresh + " חדשות" : "אין חדשות" })),
+      h("p", { class: "legend" }, "בקשות, המלצות ושאר מה שהחברים כותבים להנהלה. דיווחים על תקלות נמצאים ב",
+        h("button", { class: "act", type: "button", onclick: function () { go("__bugs"); } }, "תקלות ותיקונים"), "."),
+      all.length ? all.map(contactItem) : h("div", { class: "panel empty", text: "אין פניות עדיין." }));
   }
   function appsWaiting() { return (state.applications || []).filter(function (a) { return a.status === "pending"; }).length;
   }
-  // the management area: folders and sub-folders. The path of the open folder is kept in ui.adminPath (a list of folder ids), so going back
-  // from a page opened inside a folder returns to that folder
   // ---------- members who stopped writing (update-66.sql) ----------
   // The server writes once to a member silent for "warn" days, and asks the management after "alert" days. Nobody leaves by themselves:
   // here the management keeps them, or removes them (their messages stay; they can no longer come in), and can bring them back
   function inactiveDays() { var c = state.inactiveCfg || {}; return { warn: +c.warn || 30, alert: +c.alert || 60 }; }
   function inactiveWaiting() { return (state.inactive || []).filter(function (n) { return !n.decided && !(user(n.member) || {}).removed; }); }
   var inactiveAsk = null;
@@ -250,157 +318,318 @@
         adminLog("שינה את " + label + " ל-" + v + " ימים"); save(); renderMain();
       } });
       return h("label", { class: "pref" }, h("span", { text: label }), i, h("span", { text: "ימים" }));
     }
     return h("div", { class: "main adm" },
       h("div", { class: "head" },
-        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "→ לניהול"),
+        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
         h("h2", { text: "חברים שהפסיקו לכתוב" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
       h("p", { class: "legend", text: "חבר שלא כתב " + d.warn + " ימים מקבל מכתב אישי וחם, פעם אחת. אחרי " + d.alert + " ימים ההנהלה נשאלת כאן. אף אחד לא מוסר מעצמו. חבר שהוסר לא יכול להיכנס, וההודעות שלו נשארות. חשבון הבדיקה ״לדעת את השם״ לא נספר." }),
       h("div", { class: "panel" }, h("h4", null, "מתי"), h("div", { style: "padding:4px 16px 12px;display:flex;gap:18px;flex-wrap:wrap" },
         dayBox("warn", "מכתב אחרי", 7), dayBox("alert", "שאלה להנהלה אחרי", 8))),
       h("div", { class: "panel" }, h("h4", null, "ממתינים להחלטה (" + waiting.length + ")"),
         waiting.length ? h("ul", { class: "inv-list" }, waiting.map(function (n) {
           var u = user(n.member);
           return h("li", null, avatar(n.member, "sm"), h("b", { text: u.name }), h("span", { class: "legend", text: "לא כתב " + n.days + " ימים · " + ago(n.ts) }),
             h("span", { class: "spacer" }),
-            h("button", { class: "btn sm", type: "button", onclick: function () { decide(n.member, true); } }, "להשאיר"),
-            h("button", { class: "btn sm ghost", type: "button", onclick: function () { decide(n.member, false); } }, inactiveAsk === n.member ? "להסיר באמת?" : "להסיר"));
+            h("button", { class: "act", type: "button", onclick: function () { decide(n.member, true); } }, icon("tick"), "להשאיר"),
+            h("button", { class: "act", type: "button", onclick: function () { decide(n.member, false); } }, icon("close"), inactiveAsk === n.member ? "להסיר באמת?" : "להסיר"));
         })) : h("div", { class: "empty", text: "אין חברים שממתינים להחלטה." })),
       removed.length ? h("div", { class: "panel" }, h("h4", null, "הוסרו (" + removed.length + ")"),
         h("ul", { class: "inv-list" }, removed.map(function (u) {
           return h("li", null, avatar(u.id, "sm"), h("b", { text: u.name }), h("span", { class: "legend", text: "הוסר " + ago(u.removed) }), h("span", { class: "spacer" }),
-            h("button", { class: "btn sm", type: "button", onclick: function () { decide(u.id, true); } }, "להחזיר"));
+            h("button", { class: "act", type: "button", onclick: function () { decide(u.id, true); } }, icon("reply"), "להחזיר"));
         }))) : null);
   }
+  // ---------- the management home (Moshe 19.11.2026): he only approves or rejects; the manager (Claude) handles the rest ----------
+  // 1. "מחכה להחלטה שלך": one line for each thing that waits for him, with אישור / דחייה and "פרטים"
+  // 2. "מה המנהל טיפל בו השבוע": read only, from admin_week (update-200)
+  // 3. the tools, in five groups with plain names; the rarely used ones behind "עוד". No counters on the tools: the count lives once, above
+  function adminDecisions() {
+    var out = [];
+    function recsLine(app) {
+      return (app.recommenders || []).map(function (r) { return user(r.id).name + (r.status === "yes" ? " ממליץ" : r.status === "no" ? " אינו ממליץ" : " טרם השיב"); }).join(" · ");
+    }
+    waitingApps().forEach(function (app) {
+      out.push({ key: "app:" + app.id, kind: "בקשת הצטרפות", title: app.name,
+        why: app.invitedBy ? "הוזמן בידי ההנהלה" : recsLine(app) || app.title || "",
+        details: function () {
+          return [app.title ? h("p", null, h("b", { text: "במה הוא עוסק: " }), app.title) : null,
+            app.bio ? h("p", { text: app.bio }) : null,
+            app.background ? h("p", null, h("b", { text: "מה עשה בחיים: " }), app.background) : null,
+            (app.recommenders || []).filter(function (r) { return r.strengths || r.weaknesses || r.note; }).map(function (r) {
+              return h("p", null, h("b", { text: user(r.id).name + ": " }), [r.strengths, r.weaknesses ? "לתשומת לב: " + r.weaknesses : "", r.note].filter(Boolean).join(" · "));
+            }),
+            h("button", { class: "act", type: "button", onclick: function () { go("__applications"); } }, "הבקשה המלאה, עם השהיה")];
+        },
+        yes: function () { approveApp(app); adminLog("אישר את הצטרפותו של " + app.name); save(); render(); toast(app.name + " צורף לבית המדרש"); },
+        no: function () { app.status = "declined"; app.decidedAt = Date.now(); app.decidedBy = state.me; adminLog("דחה את בקשת ההצטרפות של " + app.name); save(); render(); toast("הבקשה נדחתה"); } });
+    });
+    if (FEATURES.ai) {
+      (state.proposals || []).forEach(function (p) {
+        out.push({ key: "prop:" + p.id, kind: p.kind === "idea" ? "רעיון מנציג ה-AI" : "הנחיה לנציג ה-AI", title: snippet(p.text, 110),
+          why: p.reason ? "למה: " + snippet(p.reason, 140) : p.kind === "idea" ? "אחרי אישור המנהל מבצע" : "חלה על: " + scopeLabel(p.scope),
+          details: function () { return [h("p", { text: p.text }), p.reason ? h("p", { class: "where", text: "למה: " + p.reason }) : null,
+            h("button", { class: "act", type: "button", onclick: function () { go("__advice"); } }, "לעריכת הנוסח לפני אישור")]; },
+          yes: function () { aiPropApprove(p); }, no: function () { aiPropReject(p); } });
+      });
+      adviceNew().forEach(function (a) {
+        var act = adviceAction(a), fwd = a.kind === "design" || a.kind === "code";
+        out.push({ key: "adv:" + a.id, kind: "הצעה מהיועץ", title: a.title,
+          why: a.why ? "למה: " + snippet(a.why, 140) : "",
+          details: function () { return [a.why ? h("p", { text: "למה: " + a.why }) : null,
+            h("p", { class: "where", text: "מה ייעשה באישור: " + (act || (fwd ? "ההצעה עוברת למנהל, ושום דבר באתר לא משתנה עכשיו." : "מסומן כטופל.")) })]; },
+          yes: function () { adviceDo(a); },
+          no: function () { a.status = "dismissed"; a.by = state.me; a.decided = Date.now(); adminLog("דחה את הצעת היועץ: " + a.title); save(); render(); toast("ההצעה נדחתה"); } });
+      });
+    }
+    if (GUARD && GUARD.count) out.push({ key: "guard", kind: gName("committee"), title: GUARD.count === 1 ? "דבר אחד לבדיקה" : GUARD.count + " דברים לבדיקה",
+      why: "הודעות ש" + gName("tool") + " או חברי הוועדה סימנו, והצעות ל״" + gName("quote") + "״", open: function () { guardOpen("open"); } });
+    return out;
+  }
+  function decisionsEl(list) {
+    ui.decOpen = ui.decOpen || {};
+    if (!list.length) return h("div", { class: "adm-calm", text: "אין כרגע דבר שמחכה לך. המנהל מטפל בשאר." });
+    return h("ul", { class: "dec-list" }, list.map(function (d) {
+      var open = !!ui.decOpen[d.key];
+      return h("li", { class: "dec" + (open ? " open" : "") },
+        h("div", { class: "dec-line" },
+          h("span", { class: "dec-kind", text: d.kind }),
+          h("div", { class: "dec-what" }, h("b", { text: d.title }), d.why ? h("span", { class: "dec-why", text: d.why }) : null),
+          d.details ? h("button", { class: "act", type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { ui.decOpen[d.key] = !open; renderMain(); } }, icon("textlines"), open ? "סגירה" : "פרטים") : null,
+          d.open ? h("button", { class: "act", type: "button", onclick: d.open }, icon("eye"), "לתור הוועדה")
+            : [h("button", { class: "act", type: "button", onclick: d.no }, icon("close"), "דחייה"), h("button", { class: "act", type: "button", onclick: d.yes }, icon("tick"), "אישור")]),
+        open && d.details ? h("div", { class: "dec-more" }, d.details()) : null);
+    }));
+  }
+
+  // ---------- the week (update-200): admin_week from the database; the demonstration counts from what is in this browser ----------
+  var WEEK = { data: null, busy: false, at: 0, failed: false };
+  function weekDemo() {
+    var since = Date.now() - 7 * DAY, posts = [], lively = [];
+    state.threads.forEach(function (t) {
+      var s = space(t.spaceId), mine = t.posts.filter(function (p) { return p.ts >= since && !p.deleted && p.author !== AI; });
+      posts = posts.concat(mine);
+      if (s && s.public && s.id !== "proposals" && mine.length) lively.push({ id: t.id, title: t.title, n: mine.length, writers: Object.keys(mine.reduce(function (m, p) { m[p.author] = 1; return m; }, {})).length });
+    });
+    state.spaces.forEach(function (s) { if (s.kind === "chat") posts = posts.concat((s.messages || []).filter(function (p) { return p.ts >= since && p.author !== AI; })); });
+    var writers = {}; posts.forEach(function (p) { writers[p.author] = 1; });
+    return { from: new Date(since).toISOString(), to: new Date().toISOString(),
+      new_members: state.users.filter(function (u) { return u.joined >= since; }).map(function (u) { return { id: u.id, name: u.name, joined: u.joined }; }),
+      members: state.users.length, posts: posts.length, writers: Object.keys(writers).length,
+      new_threads: state.threads.filter(function (t) { return t.ts >= since && (space(t.spaceId) || {}).public; }).length,
+      lively: lively.sort(function (a, b) { return b.n - a.n; }).slice(0, 5),
+      contacts_done: (state.contacts || []).filter(function (c) { return c.status === "done" && c.handledAt >= since; }).map(function (c) { return { type: c.type, subject: snippet(c.subject || c.text, 90), at: c.handledAt }; }),
+      contacts_new: contactsNew(),
+      bugs_fixed: bugList().filter(function (b) { return b.status === "resolved" && b.resolvedAt >= since; }).length,
+      ideas_done: (state.aiIdeas || []).filter(function (i) { return i.done && i.done >= since; }).map(function (i) { return { text: i.text, at: i.done }; }),
+      note: state.weekNote || null };
+  }
+  function weekData() {
+    if (!LIVE) return weekDemo();
+    // asked again only after ten minutes, also after a failure (otherwise a missing admin_week would ask on every drawing)
+    if (!WEEK.busy && (!WEEK.at || Date.now() - WEEK.at > 10 * 60000) && window.LADAAT_DB && window.LADAAT_DB.client) {
+      WEEK.busy = true;
+      window.LADAAT_DB.client.rpc("admin_week", {}).then(function (r) {
+        WEEK.busy = false; WEEK.at = Date.now();
+        if (r && !r.error && r.data) { WEEK.data = r.data; WEEK.failed = false; } else WEEK.failed = true;
+        if (ui.space === "__admin" || ui.space === "__week") renderMain();
+      }, function () { WEEK.busy = false; WEEK.at = Date.now(); WEEK.failed = true; if (ui.space === "__admin" || ui.space === "__week") renderMain(); });
+    }
+    return WEEK.data;
+  }
+  function weekFixes(w) {
+    var out = ((w.note && w.note.fixes) || []).map(String);
+    (w.ideas_done || []).forEach(function (i) { out.push("רעיון של נציג ה-AI בוצע: " + snippet(i.text, 90)); });
+    if (w.bugs_fixed) out.push(w.bugs_fixed === 1 ? "תקלה אחת שחברים נתקלו בה תוקנה" : w.bugs_fixed + " תקלות שחברים נתקלו בהן תוקנו");
+    return out;
+  }
+  function handledEl(max) {
+    var w = weekData();
+    if (!w) return h("div", { class: "adm-calm", text: WEEK.failed ? "הסיכום לא נטען כרגע. ננסה שוב בכניסה הבאה." : "טוען…" });
+    var done = w.contacts_done || [], fixes = weekFixes(w), lines = [];
+    if (done.length) lines.push(h("li", null, h("b", { text: done.length === 1 ? "פנייה אחת של חבר טופלה" : done.length + " פניות של חברים טופלו" }),
+      h("span", { class: "where", text: done.slice(0, 3).map(function (c) { return c.subject; }).join(" · ") })));
+    var room = Math.max(1, (max || 5) - lines.length);
+    fixes.slice(0, room).forEach(function (f) { lines.push(h("li", null, h("span", { text: f }))); });
+    if (fixes.length > room) lines.push(h("li", null, h("span", { class: "where", text: "ועוד " + (fixes.length - room) + " בסיכום המלא" })));
+    return lines.length ? h("ul", { class: "handled" }, lines) : h("div", { class: "adm-calm", text: "השבוע עוד לא היה במה לטפל." });
+  }
+
+  // the members' own Gemini keys (Moshe 23.11.2026, update-224): how many connected one, how many share it, and for each member his
+  // number of keys, whether he shares, since when, and this month's requests through them, his own and for others. No key is ever here,
+  // not even its last four: the database function returns none, and it answers only the management (is_admin, checked there)
+  var aiKeysData = null;
+  function renderAiKeys() {
+    if (!aiKeysData) {
+      aiKeysData = { loading: true };
+      window.LADAAT_DB.client.rpc("admin_ai_keys").then(function (r) {
+        aiKeysData = r && !r.error ? r.data || { rows: [] } : { err: (r && r.error && r.error.message) || "לא נטען" }; renderMain();
+      }, function () { aiKeysData = { err: "לא נטען" }; renderMain(); });
+    }
+    var d = aiKeysData, rows = d.rows || [];
+    function day(t) { try { return new Date(t).toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "2-digit" }); } catch (e) { return ""; } }
+    return h("div", { class: "main adm" },
+      h("div", { class: "head" },
+        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
+        h("h2", { text: "מפתחות AI של החברים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
+      d.loading ? h("p", { class: "legend", text: "רגע…" })
+      : d.err ? h("p", { class: "err", text: "הפירוט לא נטען (" + d.err + "). אולי עדכון 224 עוד לא הותקן." })
+      : [
+        h("p", { class: "ai-keys-sum", style: "font-weight:600;font-size:1.05rem;margin:4px 0 2px", text: (d.members || 0) + " חברים חיברו מפתח, " + (d.sharing || 0) + " מהם משתפים." + (d.keys > d.members ? " " + d.keys + " מפתחות בסך הכול." : "") }),
+        h("p", { class: "legend", text: "המפתחות עצמם לא מוצגים כאן, גם לא בחלקם. השימוש הוא של החודש הזה: בקשות שעברו במפתחות של החבר, בשבילו ובשביל חברים אחרים." }),
+        rows.length ? h("div", { class: "panel" },
+          h("table", { class: "price-table ledger-table" },
+            h("thead", null, h("tr", null, ["החבר", "מפתחות", "משתף", "חיבר", "בשבילו", "בשביל אחרים"].map(function (x) { return h("th", { text: x }); }))),
+            h("tbody", null, rows.map(function (r) {
+              return h("tr", null,
+                h("td", null, h("button", { class: "act", type: "button", onclick: function () { goProfile(r.id); } }, r.name || "")),
+                h("td", { text: String(r.keys || 0) }),
+                h("td", { text: r.donate ? "כן" : "לא" }),
+                h("td", { text: day(r.since) }),
+                h("td", { text: String(r.mine || 0) }),
+                h("td", { text: String(r.others || 0) }));
+            })))) : h("p", { class: "legend", text: "עוד אף חבר לא חיבר מפתח." })]);
+  }
   function renderAdmin() {
-    var tagsWaiting = state.threads.filter(function (t) { return t.tagSuggest; }).length;
-    function C(title, desc, count, onclick, show) { return { title: title, desc: desc, count: count, onclick: onclick, show: show !== false }; }
-    function F(id, title, desc, kids) { return { id: id, title: title, desc: desc, kids: kids.filter(function (k) { return k && k.show !== false; }) }; }
     var ai = FEATURES.ai;
-    var aiWaiting = ai ? (aiFeat("advise") ? adviceNew().length : 0) + (state.proposals || []).length : 0;
+    // departments within departments (Moshe 19.11.2026): a few tiles at the top, one for each department; a click opens it, and a tool
+    // with several parts opens once more. The open path is ui.adminPath, so a page opened from a department returns to it ("לניהול")
+    function K(title, desc, onclick, count, show) { return show === false ? null : { title: title, desc: desc, onclick: onclick, count: count || 0 }; }
+    function F(id, title, desc, kids, show) { return show === false ? null : { id: id, title: title, desc: desc, kids: kids.filter(Boolean) }; }
     var tree = [
-      // ועדת רוח האתר and עוזר AI: קוד אתי (update-99; 33-guard.js): first on the page, with its members a click away (Moshe 12.11.2026)
-      LIVE ? F("spirit", gName("committee"), "מה ש" + gName("tool") + " מציע לבדוק, הצעות ל״" + gName("quote") + "״, ובחירת חברי הוועדה", [
-        C("ממתין להחלטה", "הצעות לבדיקה ול״" + gName("quote") + "״, וסימונים של חברי הוועדה", (GUARD && GUARD.count) || null, function () { guardOpen("open"); }),
-        C("חברי הוועדה", "בחירת החברים שרואים את התור ומחליטים בו. המינוי אינו גלוי לחברים", null, function () { guardOpen("committee"); })]) : null,
-      F("members", "חברים וקבלה", "בקשות הצטרפות, הזמנות, החבורה הפנימית והחברים שמגיעים במייל", [
-        C("בקשות הצטרפות", "מבקשים חדשים, עם תשובות הממליצים", appsWaiting(), function () { go("__applications"); }),
-        C("הזמנות להצטרפות", "שליחת הזמנה במייל. המוזמנים מצטרפים בלי ממליצים", null, function () { go("__invites"); }),
-        C("החבורה הפנימית", "חברים בכוכב, עם צ'אט קבוע משלהם. הסימון לא גלוי לאיש", null, function () { go("__inner"); }),
-        C("נשואים", "מי רואה תוכן לנשואים בלבד. הסימון שמור בצד, ואף חבר לא רואה אותו", null, function () { maritalMap = null; go("__marital"); }, LIVE && !!state.v57),
-        C("חברים שהפסיקו לכתוב", "מכתב חם אחרי " + inactiveDays().warn + " ימים בלי הודעה, ושאלה להנהלה אחרי " + inactiveDays().alert + ": להשאיר או להסיר", inactiveWaiting().length || null, function () { go("__inactive"); }, LIVE && !!state.inactiveCfg),
-        C("מייל לחברים", "שליחת מייל חופשי מכתובת האתר, לחברים שנבחרו ולכתובות נוספות", null, function () { ui.notice = null; go("__notice"); }),
-        C("גשר מייל", "חבר שמגיע לאתר רק דרך המייל: מקבל את ההודעות החדשות במייל ומשיב להן משם", null, function () { bridgeData = null; go("__bridge"); })]),
-      F("content", "תוכן ובית המדרש", "מה שנכתב באתר, התגיות, הסוגיה והלימוד היומי, והמרחבים", [
-        F("moderation", "ניהול תוכן", "הודעות שדווחו, שרשורים שנמחקו ותגיות", [
-          C("תוכן ודיווחים", "הודעות שדווחו ותגיות שהציע הנציג", null, function () { go("__mod"); }),
-          C("שרשורים שנמחקו", "מה שנמחק בשקט מהאתר, עם אפשרות לשחזר", null, function () { hiddenList = null; go("__hidden"); }),
-          C("תגיות", "הוספה, עריכה והסרה של תגיות הנושא", null, function () { go("__tags"); }, !!FEATURES.tags)]),
-        F("today", "על הפרק", "הסוגיה שעל הפרק והלימוד היומי של דף הבית", [
-          C("הסוגיה שעל הפרק", state.issue && state.issue.on ? "פועלת עכשיו, ומוצגת בדף הבית" : "אפשרות, כבויה כרגע. בחירת סוגיה לדף הבית וארכיון הסוגיות", null, function () { go("__issue"); }),
-          C("הלימוד היומי", todayDafim() ? todayDafim().label : "המסכת ושלושת הדפים של כל יום, לדף הבית", null, function () { openModal({ kind: "study" }); }, !!STUDY_ON),
-          C("קריאה איטית", state.slowRead && state.slowRead.t ? "יש קטע לחודש הזה. אפשר להחליף אותו" : "קטע קצר לחודש, שהחברים כותבים עליו הערות, בראש ״השראות״", null, function () { openModal({ kind: "slow" }); }, SLOW_READING),
-          C("משפטים לראש דף הבית", "המשפטים שהוסיפו החברים, עם אפשרות להסתיר או למחוק", null, function () { LINES.list = LIVE ? null : LINES.list; go("__lines"); }, MONTH_LINE)]),
-        F("spaces", "מרחבים ורשת", "מפת הקשרים והצפייה במרחבים פרטיים, בלי להשתתף", [
-          C("מבנה הרשת", "מפת קשרים, חברים ומרחבים. בלי תוכן פרטי", null, function () { go("__network"); }),
-          C("מרחבים פרטיים", "צפייה בפורומים ובשיחות הפרטיים, בלי להשתתף", null, function () { go("__spaces"); })])]),
-      F("support", "פניות ותקלות", "מה שהחברים כותבים להנהלה, ותקלות שהאתר נתקל בהן", [
-        C("פניות להנהלה", "דיווחי תקלות, בקשות והצעות מהחברים", contactsNew(), function () { go("__inbox"); }),
-        C("עוזר באגים", "תקלות שהאתר נתקל בהן אצל חברים, מקובצות, עם סימון ״טופל״", bugsNew() || null, function () { go("__bugs"); })]),
-      !ai ? null : F("ai", "בינה מלאכותית", "כל מה שקשור לנציג ה-AI, ליועץ החכם ולקרדיטים", [
-        F("advice", "יועץ והצעות", "ההצעות של היועץ ושל נציג ה-AI, במקום אחד", [
-          C("יועץ ה-AI", "היועץ החכם והצעות נציג ה-AI: הנחיות ורעיונות לאישור, בעמוד אחד", aiWaiting || null, function () { go("__advice"); }),
-          C("תגיות שהציע נציג ה-AI", "הצעות לסיווג שרשורים לפי נושא", tagsWaiting, function () { go("__mod"); })]),
-        F("agent", "הנציג והקרדיטים", "ניהול הנציג, והכסף שנכנס ויוצא", [
-          C("ניהול נציג ה-AI", "הפעלה וכיבוי, פרופיל, סגנון, הרשאות ומחירון", null, function () { openModal({ kind: "train", tab: "settings" }); }),
-          C("קופת הקרדיטים", pricesStale() ? "המחירים לא נבדקו יותר מחודש. כדאי לעדכן" : "כמה שילמו החברים, כמה עלה בפועל, ומצב המרווח", pricesStale() ? "!" : null, function () { go("__ledger"); })])]),
-      F("site", "האתר עצמו", "טקסטים, יומן פעולות והגדרות כלליות", [
-        C("טקסטים באתר", "עריכת כל הטקסטים המסבירים בדף הכניסה ובאתר", null, function () { go("__texts"); }),
-        C("יומן פעולות", "מה עשתה ההנהלה, מי ומתי", null, function () { go("__log"); }),
-        { show: true, node: true }])
+      F("members", "חברים", "בקשות הצטרפות, הזמנות, החבורה הפנימית ומי שהפסיק לכתוב", [
+        K("בקשות הצטרפות", "מבקשים חדשים, עם תשובות הממליצים", function () { go("__applications"); }, appsWaiting()),
+        K("הזמנות להצטרפות", "שליחת הזמנה במייל. המוזמנים מצטרפים בלי ממליצים", function () { go("__invites"); }),
+        K("החבורה הפנימית", "חברים בכוכב, עם צ'אט קבוע משלהם. הסימון לא גלוי לאיש", function () { go("__inner"); }),
+        K("נשואים", "מי רואה תוכן לנשואים בלבד. הסימון שמור בצד", function () { maritalMap = null; go("__marital"); }, 0, LIVE && !!state.v57),
+        K("חברים שהפסיקו לכתוב", "מכתב חם אחרי " + inactiveDays().warn + " ימים, ושאלה אחרי " + inactiveDays().alert, function () { go("__inactive"); }, 0, LIVE && !!state.inactiveCfg),
+        K("מבנה הרשת", "מפת הקשרים בין החברים והמרחבים, בלי תוכן פרטי", function () { go("__network"); })]),
+      F("content", "תוכן ופורומים", "דיווחים, תגיות, מה שנמחק, ומה שעומד בראש דף הבית", [
+        K("תוכן ודיווחים", "הודעות שדווחו, ותגיות שהציע הנציג", function () { go("__mod"); }),
+        K("תגיות", "הוספה, עריכה והסרה של תגיות הנושא", function () { go("__tags"); }, 0, !!FEATURES.tags),
+        K("שרשורים שנמחקו", "מה שנמחק בשקט, עם אפשרות לשחזר", function () { hiddenList = null; go("__hidden"); }),
+        K("מרחבים פרטיים", "צפייה בפורומים ובשיחות הפרטיים, בלי להשתתף", function () { go("__spaces"); }),
+        F("today", "על הפרק בדף הבית", "הסוגיה, הלימוד היומי, הקריאה האיטית והמשפטים שבראש הדף", [
+          K("הסוגיה שעל הפרק", state.issue && state.issue.on ? "פועלת עכשיו בדף הבית" : "כבויה כרגע. בחירת סוגיה לדף הבית", function () { go("__issue"); }),
+          K("הלימוד היומי", todayDafim() ? todayDafim().label : "המסכת והדפים של כל יום, לדף הבית", function () { openModal({ kind: "study" }); }, 0, !!STUDY_ON),
+          K("קריאה איטית", "קטע קצר לחודש, שהחברים כותבים עליו הערות", function () { openModal({ kind: "slow" }); }, 0, SLOW_READING),
+          K("משפטים לראש דף הבית", "המשפטים שהוסיפו החברים, להסתיר או למחוק", function () { LINES.list = LIVE ? null : LINES.list; go("__lines"); }, 0, MONTH_LINE)])]),
+      F("spirit", gName("committee"), "מה שהוועדה בודקת, ומי חבר בה", [
+        K("ממתין להחלטה", "הצעות לבדיקה ול״" + gName("quote") + "״, וסימונים של חברי הוועדה", function () { guardOpen("open"); }, (GUARD && GUARD.count) || 0),
+        K("חברי הוועדה", "בחירת החברים שרואים את התור ומחליטים בו. המינוי אינו גלוי לחברים", function () { guardOpen("committee"); })], LIVE),
+      F("ai", "נציג ה-AI", "היועץ, ההצעות, התגיות שהנציג מציע וההגדרות שלו", [
+        K("יועץ ה-AI", "ההצעות של היועץ ושל הנציג, וסקירה עכשיו", function () { go("__advice"); }, (state.proposals || []).length + adviceNew().length),
+        K("תגיות שהציע נציג ה-AI", "הצעות לסיווג שרשורים לפי נושא", function () { go("__mod"); }),
+        K("ניהול נציג ה-AI", "הפעלה וכיבוי, פרופיל, סגנון, הרשאות ומחירון", function () { openModal({ kind: "train", tab: "settings" }); }),
+        K("מפתחות AI של החברים", "מי חיבר מפתח Gemini משלו, מי משתף, וכמה השתמשו בהם החודש", function () { aiKeysData = null; go("__aikeys"); }, 0, LIVE)], ai),
+      F("faults", "תקלות ופניות", "מה שהחברים כותבים להנהלה, והתקלות באתר ומה שתוקן", [
+        K("תקלות ותיקונים", "דיווחי החברים על תקלות, מה שהאתר נתקל בו, ומה כבר תוקן. בחלון אחד", function () { go("__bugs"); }),
+        K("פניות להנהלה", "בקשות והמלצות מהחברים. המנהל עונה ומסמן", function () { go("__inbox"); })]),
+      F("mail", "דואר", "מיילים לחברים, וגשר המייל למי שמגיע רק משם", [
+        K("מייל לחברים", "מייל חופשי מכתובת האתר, לחברים שנבחרו", function () { ui.notice = null; go("__notice"); }),
+        K("גשר מייל", "חבר שמגיע לאתר רק דרך המייל, ומשיב משם", function () { bridgeData = null; go("__bridge"); })]),
+      ai ? K("כספים", pricesStale() ? "קופת הקרדיטים. המחירים לא נבדקו יותר מחודש" : "קופת הקרדיטים: כמה שילמו החברים, כמה עלה, ומצב המרווח", function () { go("__ledger"); }) : null,
+      F("site", "אתר והגדרות", "השבוע בבית המדרש, הטקסטים, המתגים ויומן הפעולות", [
+        K("השבוע בבית המדרש", "סיכום השבוע: מי הצטרף, מה נכתב, ומה תוקן", function () { go("__week"); toTop(); }),
+        K("טקסטים באתר", "כל הטקסטים המסבירים בדף הכניסה ובאתר", function () { go("__texts"); }),
+        K("יומן פעולות", "מה עשתה ההנהלה, מי ומתי", function () { go("__log"); }),
+        { switches: true }])
     ].filter(Boolean);
-    function sum(f) { return (f.kids || []).reduce(function (n, k) { return n + (k.kids ? sum(k) : (typeof k.count === "number" ? k.count : k.count ? 1 : 0)); }, 0); }
+    function sum(x) { return x.kids ? x.kids.reduce(function (n, k) { return n + sum(k); }, 0) : x.count || 0; }
     // walk down the open path; a path that no longer exists falls back to the top
-    var path = ui.adminPath || [], cur = { title: "ניהול", kids: tree }, trail = [];
+    var path = ui.adminPath || [], cur = { kids: tree }, trail = [];
     for (var i = 0; i < path.length; i++) {
       var nxt = (cur.kids || []).find(function (k) { return k.kids && k.id === path[i]; });
-      if (!nxt) { path = []; cur = { title: "ניהול", kids: tree }; trail = []; break; }
+      if (!nxt) { path = []; cur = { kids: tree }; trail = []; break; }
       cur = nxt; trail.push(nxt);
     }
+    ui.adminPath = path;
     function open(p) { ui.adminPath = p; renderMain(); toTop(); }
-    function card(c) {
-      var folder = !!c.kids, n = folder ? sum(c) : c.count;
-      return h("button", { class: "admin-card" + (folder ? " folder" : ""), type: "button", onclick: folder ? function () { open(path.concat([c.id])); } : c.onclick },
-        n ? h("span", { class: "count", text: String(n) }) : null,
-        h("b", { text: c.title }), h("span", { text: c.desc }));
+    function tile(t) {
+      var n = sum(t);
+      return h("button", { class: "adm-tile" + (t.kids ? " folder" : ""), type: "button", onclick: t.kids ? function () { open(path.concat([t.id])); } : t.onclick },
+        h("b", { text: t.title }), n ? h("span", { class: "adm-count", title: "מחכה להחלטה שלך", text: String(n) }) : null,
+        h("span", { class: "adm-desc", text: t.desc }));
     }
-    function settingsBox() {
-      return h("div", { class: "panel admin-prefs" },
-        h("label", { class: "pref", for: "set-demo-link" },
-          h("input", { type: "checkbox", id: "set-demo-link", checked: state.demoLink !== false, onchange: function (e) {
-            state.demoLink = e.target.checked;
-            adminLog(e.target.checked ? "הציג את הקישור לאתר ההדגמה בסרגל הצד" : "הסתיר את הקישור לאתר ההדגמה בסרגל הצד");
-            save(); render();
-          } }),
-          h("span", null, "קישור ל״אתר ההדגמה״ בראש סרגל הצד, לימיו הראשונים של האתר")),
-        GLANCE ? h("label", { class: "pref", for: "set-glance-on" },
-          h("input", { type: "checkbox", id: "set-glance-on", checked: state.glanceOn === true, onchange: function (e) {
-            state.glanceOn = e.target.checked;
-            adminLog(e.target.checked ? "הציג את ״בית המדרש במבט״ לחברים" : "הסתיר את ״בית המדרש במבט״ מהחברים");
-            save(); render();
-          } }),
-          h("span", null, "הצגת ״בית המדרש במבט״ לחברים (כל עוד כבוי, רק ההנהלה רואה אותו)")) : null,
-        h("label", { class: "pref", for: "set-daf-close" },
-          h("input", { type: "checkbox", id: "set-daf-close", checked: state.dafCloseOn === true, onchange: function (e) {
-            state.dafCloseOn = e.target.checked;
-            adminLog(e.target.checked ? "הפעיל את ״סגירת דף״ בכרטיס הלימוד" : "כיבה את ״סגירת דף״ בכרטיס הלימוד");
-            save(); render();
-          } }),
-          h("span", null, "סגירת דף: ״סיימתי את הלימוד היום״ בכרטיס הלימוד, והכרטיס מתכסה לרגע בכחול עמוק וחוזר, כמו דף שמתהפך (מופיע רק כשהלימוד היומי פעיל)")),
-        h("label", { class: "pref", for: "set-serial-on" },
-          h("input", { type: "checkbox", id: "set-serial-on", checked: state.serialOn === true, onchange: function (e) {
-            state.serialOn = e.target.checked;
-            adminLog(e.target.checked ? "הפעיל את ״ספר בהמשכים״" : "כיבה את ״ספר בהמשכים״");
-            save(); render();
-          } }),
-          h("span", null, "ספר בהמשכים: פרקים שההנהלה מפרסמת אחד אחד ב״השראות״, והחברים קוראים ודנים בהם")),
-        h("label", { class: "pref", for: "set-tracks-on" },
-          h("input", { type: "checkbox", id: "set-tracks-on", checked: state.tracksOn === true, onchange: function (e) {
-            state.tracksOn = e.target.checked;
-            adminLog(e.target.checked ? "הפעיל את מסלולי הלימוד הקבוצתיים" : "כיבה את מסלולי הלימוד הקבוצתיים");
-            save(); render();
-          } }),
-          h("span", null, "מסלולי לימוד קבוצתיים: מסכת או ספר וקצב בכל קבוצה ופורום פרטי, פס התקדמות משותף ותור מוסרי השיעור, ובסרגל הצד לכל החברים")),
-        h("label", { class: "pref", for: "set-nav-trial" },
-          h("input", { type: "checkbox", id: "set-nav-trial", checked: navOn(), onchange: function (e) {
-            state.navTrial = e.target.checked;
-            adminLog(e.target.checked ? "הפעיל את הניווט החדש (ניסוי)" : "חזר לניווט הקודם");
-            if (!e.target.checked && ui.space === "general") ui.forumTab = "all";
-            save(); render();
-          } }),
-          h("span", null, "ניווט חדש (ניסוי): המקומות בסרגל העליון, כל הכתיבה בפורום בלשוניות, בסרגל הצד רק החלקים האישיים, וכפתור אחד ״כתיבה חדשה״. כיבוי מחזיר את הפריסה הקודמת בדיוק")),
-        GLANCE ? glanceCardsPanel() : null);
-    }
-    // what waits for a decision stays one click away on the top page
-    var waiting = [];
-    (function collect(list) { list.forEach(function (k) { if (k.kids) collect(k.kids); else if (k.count && k.count !== "!" && k.onclick) waiting.push(k); }); })(tree);
-    return h("div", { class: "main adm" },
+    var tiles = h("div", { class: "adm-tiles" }, cur.kids.filter(function (k) { return !k.switches; }).map(tile));
+    if (path.length) return h("div", { class: "main adm adm-home" },
       h("div", { class: "head" },
-        path.length ? h("button", { class: "back", type: "button", onclick: function () { open(path.slice(0, -1)); } }, path.length > 1 ? trail[trail.length - 2].title : "לניהול") : null,
-        h("h2", { text: path.length ? cur.title : "ניהול" }),
-        h("span", { class: "chip lock", text: adminPending() ? adminPending() + " ממתינים לאישורך" : "אין דברים שממתינים לאישור" })),
-      path.length ? h("nav", { class: "admin-crumbs", "aria-label": "מיקום" },
+        h("button", { class: "back", type: "button", onclick: function () { open(path.slice(0, -1)); } }, path.length > 1 ? trail[trail.length - 2].title : "לניהול"),
+        h("h2", { text: cur.title })),
+      h("nav", { class: "admin-crumbs", "aria-label": "מיקום" },
         h("button", { class: "act", type: "button", onclick: function () { open([]); } }, "ניהול"),
-        trail.map(function (f, k) { return [h("span", { "aria-hidden": "true", text: "›" }), h("button", { class: "act", type: "button", "aria-current": k === trail.length - 1 ? "true" : "false", onclick: function () { open(path.slice(0, k + 1)); } }, f.title)]; })) : null,
-      !path.length && waiting.length ? h("div", { class: "admin-waiting" }, h("h3", { class: "disc-head", text: "ממתין לאישורך" }),
-        h("div", { class: "admin-grid" }, waiting.map(card))) : null,
-      !path.length ? h("h3", { class: "disc-head", text: "תיקיות" }) : cur.desc ? h("p", { class: "legend", text: cur.desc }) : null,
-      h("div", { class: "admin-grid" }, cur.kids.filter(function (k) { return !k.node; }).map(card)),
-      cur.kids.some(function (k) { return k.node; }) ? settingsBox() : null,
-      !path.length ? h("p", { class: "legend", text: "כהנהלת בית המדרש אפשר גם לנעוץ שרשור בראש הפורום, למחוק כל הודעה ולערוך את הנושאים, ישירות מתוך הדיונים." }) : null);
+        trail.map(function (f, k) { return [h("span", { "aria-hidden": "true", text: "·" }), h("button", { class: "act", type: "button", "aria-current": k === trail.length - 1 ? "true" : "false", onclick: function () { open(path.slice(0, k + 1)); } }, f.title)]; })),
+      h("p", { class: "legend", text: cur.desc }),
+      tiles,
+      cur.kids.some(function (k) { return k.switches; }) ? h("section", { class: "adm-sec" }, h("h3", { class: "adm-sub", text: "מתגים באתר" }), adminSwitches()) : null);
+    var dec = adminDecisions();
+    return h("div", { class: "main adm adm-home" },
+      h("div", { class: "head" }, h("h2", { text: "ניהול" })),
+      h("section", { class: "adm-sec" },
+        h("h3", { class: "disc-head", text: "מחכה להחלטה שלך" + (dec.length ? " (" + dec.length + ")" : "") }),
+        decisionsEl(dec)),
+      h("section", { class: "adm-sec" },
+        h("div", { class: "adm-sec-head" }, h("h3", { class: "disc-head", text: "מה המנהל טיפל בו השבוע" }),
+          h("button", { class: "adm-tool", type: "button", onclick: function () { go("__week"); toTop(); } }, "לסיכום המלא")),
+        handledEl(3)),
+      h("section", { class: "adm-sec" }, h("h3", { class: "disc-head", text: "המחלקות" }), tiles));
+  }
+  function adminSwitches() {
+    function sw(id, on, onText, offText, label, set) {
+      return h("label", { class: "pref", for: id },
+        h("input", { type: "checkbox", id: id, checked: on, onchange: function (e) { set(e.target.checked); adminLog(e.target.checked ? onText : offText); save(); render(); } }),
+        h("span", null, label));
+    }
+    return h("div", { class: "panel admin-prefs" },
+      sw("set-demo-link", state.demoLink !== false, "הציג את הקישור לאתר ההדגמה בסרגל הצד", "הסתיר את הקישור לאתר ההדגמה בסרגל הצד",
+        "קישור ל״אתר ההדגמה״ בראש סרגל הצד, לימיו הראשונים של האתר", function (v) { state.demoLink = v; }),
+      GLANCE ? sw("set-glance-on", state.glanceOn === true, "הציג את ״בית המדרש במבט״ לחברים", "הסתיר את ״בית המדרש במבט״ מהחברים",
+        "הצגת ״בית המדרש במבט״ לחברים (כל עוד כבוי, רק ההנהלה רואה אותו)", function (v) { state.glanceOn = v; }) : null,
+      sw("set-daf-close", state.dafCloseOn === true, "הפעיל את ״סגירת דף״ בכרטיס הלימוד", "כיבה את ״סגירת דף״ בכרטיס הלימוד",
+        "סגירת דף: ״סיימתי את הלימוד היום״ בכרטיס הלימוד (מופיע רק כשהלימוד היומי פעיל)", function (v) { state.dafCloseOn = v; }),
+      sw("set-serial-on", state.serialOn === true, "הפעיל את ״ספר בהמשכים״", "כיבה את ״ספר בהמשכים״",
+        "ספר בהמשכים: פרקים שההנהלה מפרסמת אחד אחד ב״השראות״", function (v) { state.serialOn = v; }),
+      sw("set-tracks-on", state.tracksOn === true, "הפעיל את מסלולי הלימוד הקבוצתיים", "כיבה את מסלולי הלימוד הקבוצתיים",
+        "מסלולי לימוד קבוצתיים: מסכת או ספר וקצב בכל קבוצה ופורום פרטי", function (v) { state.tracksOn = v; }),
+      sw("set-nav-trial", navOn(), "הפעיל את הניווט החדש (ניסוי)", "חזר לניווט הקודם",
+        "ניווט חדש (ניסוי): המקומות בסרגל העליון, וכפתור אחד ״כתיבה חדשה״. כיבוי מחזיר את הפריסה הקודמת", function (v) { state.navTrial = v; if (!v && ui.space === "general") ui.forumTab = "all"; }),
+      GLANCE ? glanceCardsPanel() : null);
+  }
+
+  // ---------- "השבוע בבית המדרש": Moshe's page once a week ----------
+  function renderWeek() {
+    var w = weekData(), dec = adminDecisions();
+    var head = h("div", { class: "head" },
+      h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
+      h("h2", { text: "השבוע בבית המדרש" }),
+      w ? h("span", { class: "where", text: dfmt.format(new Date(w.from).getTime()) + " עד " + dfmt.format(new Date(w.to).getTime()) }) : null);
+    if (!w) return h("div", { class: "main adm adm-week" }, head, h("div", { class: "adm-calm", text: WEEK.failed ? "הסיכום לא נטען כרגע. נסה שוב בעוד רגע." : "טוען…" }));
+    var news = (w.new_members || []).filter(function (m) { return m.id !== TEST_ACCOUNT; }), fixes = weekFixes(w), done = w.contacts_done || [];
+    function num(n, one, many) { return h("div", { class: "wk-num" }, h("b", { text: String(n || 0) }), h("span", { text: n === 1 ? one : many })); }
+    function block(title, body) { return h("section", { class: "wk-block" }, h("h3", { class: "disc-head", text: title }), body); }
+    var note = w.note && w.note.body ? w.note : null;
+    return h("div", { class: "main adm adm-week" }, head,
+      h("div", { class: "wk-note" + (note ? "" : " empty") },
+        note ? [bodyEl(note.body), h("div", { class: "wk-sign", text: "המנהל · " + ago(new Date(note.updated_at).getTime()) })]
+          : h("span", { text: "המנהל עוד לא כתב את דבריו לשבוע הזה." })),
+      h("div", { class: "wk-nums" },
+        num(news.length, "חבר חדש", "חברים חדשים"), num(w.posts, "הודעה נכתבה", "הודעות נכתבו"),
+        num(w.writers, "חבר כתב", "חברים כתבו"), num(w.new_threads, "דיון חדש", "דיונים חדשים")),
+      news.length ? block("הצטרפו השבוע", h("p", { class: "wk-names", text: news.map(function (m) { return m.name; }).join(" · ") })) : null,
+      block("הדיונים החיים", (w.lively || []).length ? h("ol", { class: "wk-list" }, w.lively.map(function (t) {
+        var th = thread(t.id);
+        return h("li", null, th ? h("button", { class: "act", type: "button", onclick: function () { go(th.spaceId, th.id); } }, t.title) : h("span", { text: t.title }),
+          h("span", { class: "where", text: t.n + " הודעות · " + t.writers + " כותבים" }));
+      })) : h("div", { class: "adm-calm", text: "השבוע היה שקט בפורומים הפתוחים." })),
+      block("
...(cut)