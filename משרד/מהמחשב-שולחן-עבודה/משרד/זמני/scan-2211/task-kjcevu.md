Below is the diff of the last 7 days for site/src/js/34-bridge-circles-dev.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/34-bridge-circles-dev.js b/site/src/js/34-bridge-circles-dev.js
index d2ff9f4..3bfc495 100644
--- a/site/src/js/34-bridge-circles-dev.js
+++ b/site/src/js/34-bridge-circles-dev.js
@@ -17,15 +17,15 @@
   }
   function renderBridge() {
     if (bridgeData === null) loadBridge();
     var d = bridgeData, members = state.users.filter(function (u) { return u.id !== AI; });
     return h("div", { class: "main" },
       h("div", { class: "head" },
-        h("button", { class: "back", type: "button", onclick: function () { bridgeData = null; go("__admin"); } }, "→ לניהול"),
+        h("button", { class: "back", type: "button", onclick: function () { bridgeData = null; go("__admin"); } }, "לניהול"),
         h("h2", { text: "גשר מייל" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
-      h("p", { class: "legend", text: "החבר מקבל בכתובת המייל שבפרופיל שלו את ההודעות החדשות במרחבים שלו, ומשיב להן במייל כדי שהתשובה תתפרסם באתר בשמו, ושימו לב שתוכן הצ'אטים הפרטיים שלו מגיע לתיבת המייל שלו." }),
+      h("p", { class: "legend", text: "החבר מקבל בכתובת המייל שבפרופיל שלו את ההודעות החדשות במרחבים שלו, ומשיב להן במייל כדי שהתשובה תתפרסם באתר בשמו. שים לב: תוכן הצ'אטים הפרטיים שלו מגיע לתיבת המייל שלו." }),
       !d ? h("div", { class: "panel" }, skel(3)) : h("div", { class: "panel" }, h("ul", { class: "inv-list" }, members.map(function (u) {
         return h("li", null,
           h("div", { style: "flex:1;min-width:0" }, h("b", { text: u.name })),
           h("label", { class: "pref", for: "bridge-" + u.id },
             h("input", { type: "checkbox", id: "bridge-" + u.id, checked: !!d.on[u.id], onchange: function (e) { setBridge(u, e.target.checked); } }),
             h("span", null, "גשר מייל")));
@@ -99,12 +99,19 @@
     var picks = h("div", { class: "pick" }, others.filter(function (u) { return !isBlocked(u.id); }).map(function (u) {
       var already = m.kind === "invite" && s.members.indexOf(u.id) !== -1;
       return labels[u.id] = h("label", null,
         h("input", { type: "checkbox", value: u.id, checked: already, disabled: already, id: "m-pick-" + u.id }),
         avatar(u.id), h("span", { text: u.name }));
     }));
+    // a private chat with the AI representative (Moshe 18.11.2026): a quiet row after all the members, like theirs, that opens it at once
+    // (the member's own one, or a new one); the representative answers every message there
+    if (m.kind === "chat" && FEATURES.ai && aiCfg().enabled && aiCfg().answerTag === true) picks.appendChild(h("label", { class: "pick-ai", role: "button", tabindex: "0",
+      onclick: function (e) { e.preventDefault(); aiChatOpen(); },
+      onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); aiChatOpen(); } } },
+      h("input", { type: "checkbox", tabindex: "-1", "aria-hidden": "true", disabled: true, style: "visibility:hidden" }),
+      avatar(AI), h("span", { text: aiCfg().name }), h("small", { class: "where", text: " · שיחה פרטית" })));
     // a place for married members only: offered only to whom the database shows married content, and then only married members can be chosen
     var marriedBox = m.kind !== "invite" && marriedOn() ? h("input", { type: "checkbox", id: "m-married", onchange: function () { onlyMarried(marriedBox.checked); } }) : null;
     function onlyMarried(on) {
       loadMarriedPeers(function () {
         Object.keys(labels).forEach(function (id) {
           var hide = on && marriedPeers && marriedPeers.indexOf(id) === -1;
@@ -216,13 +223,13 @@
         h("td", { class: "where", text: billing().routes[k] === "gemini" ? "Gemini, חינם" : "Claude, בקרדיטים" }),
         h("td", null, AI_AUTO.indexOf(k) === -1 ? null : h("label", { style: "display:inline-flex;gap:6px;align-items:center", title: AUTO_NOTE[k] },
           h("input", { type: "checkbox", "data-auto": k, checked: (c.features[k] || {}).auto !== false }), h("small", { text: "גם מעצמו: " + AUTO_NOTE[k] }))));
     });
     function num(id, v) { var i = h("input", { type: "number", id: id, min: 0, style: "width:90px" }); i.value = v; return i; }
     var limDaily = num("ai-lim-daily", c.limits.daily), limReserve = num("ai-lim-reserve", c.limits.reserve),
-      limMember = num("ai-lim-member", c.limits.perMember), limMinute = num("ai-lim-minute", c.limits.perMinute);
+      limMember = num("ai-lim-member", c.limits.perMemberFixed || ""), limMinute = num("ai-lim-minute", c.limits.perMinute);
     var maskOn = h("input", { type: "checkbox", id: "ai-mask", checked: c.maskNames });
     var laDay = function (ts) { return new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }); };
     var usedToday = (state.aiUsage || []).filter(function (x) { return x.provider === "gemini" && laDay(x.ts) === laDay(Date.now()); }).length;
     // the instructions of each task (site/functions/ai, PROMPTS): the default text comes from the server, and what the
     // management writes here replaces it; an empty text brings the default back
     var PROMPT_KEYS = [["base", "הקול המשותף לכל המשימות"], ["gemini", "תוספת לכל מה שהולך ל-Gemini"], ["claude", "תוספת לכל מה שהולך ל-Claude"]]
@@ -254,15 +261,20 @@
         var v = String(pe.drafts[k] || "").trim();
         if (!v || v === pDefault(k).trim()) delete c.prompts[k]; else c.prompts[k] = v.slice(0, 6000);
       });
       pe.drafts = {};
       form.querySelectorAll("input[data-feat]").forEach(function (i) { var f = c.features[i.dataset.feat] = c.features[i.dataset.feat] || {}; f.on = i.checked; });
       form.querySelectorAll("input[data-auto]").forEach(function (i) { var f = c.features[i.dataset.auto] = c.features[i.dataset.auto] || {}; f.auto = i.checked; });
-      [["daily", limDaily], ["reserve", limReserve], ["perMember", limMember], ["perMinute", limMinute]].forEach(function (x) {
+      [["daily", limDaily], ["reserve", limReserve], ["perMinute", limMinute]].forEach(function (x) {
+        if (!String(x[1].value).trim()) return;   // an empty field keeps the limit as it was, never 0
         var v = Math.round(Number(x[1].value)); if (v >= 0 && v < 100000) c.limits[x[0]] = v;
       });
+      // the member's share: empty is automatic (update-126); a number is the management's own, fixed
+      var fixedV = Math.round(Number(limMember.value));
+      if (limMember.value.trim() && fixedV > 0 && fixedV < 100000) c.limits.perMemberFixed = fixedV; else delete c.limits.perMemberFixed;
+      MEMBER_CAP = null; memberCapAsk = null;
       c.maskNames = maskOn.checked;
       c.enabled = on.checked; c.name = nameIn.value.trim(); c.profile = prof.value.trim(); c.style = style.value.trim();
       c.answerRules = ansR.value.trim(); c.summaryRules = sumR.value.trim(); c.publicRules = pubR.value.trim(); c.allowPublic = pubOn.checked;
       c.spaces = {}; c.users = {};
       form.querySelectorAll('input[data-k="space"]').forEach(function (i) { if (!i.checked) c.spaces[i.value] = false; });
       form.querySelectorAll('input[data-k="user"]').forEach(function (i) { if (!i.checked) c.users[i.value] = false; });
@@ -297,13 +309,19 @@
       h("div", { class: "rules-box" },
         h("b", { text: "המכסה החינמית של Gemini" }),
         h("span", { class: "legend", text: "היום נוצלו " + usedToday + " פניות מתוך " + c.limits.daily + ". המכסה מתחדשת כל יום בסביבות עשר בבוקר." }),
         h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
           h("label", { class: "field", for: "ai-lim-daily" }, "פניות ביום, לכל האתר", limDaily),
           h("label", { class: "field", for: "ai-lim-reserve" }, "מהן שמורות למשימות האוטומטיות", limReserve),
-          h("label", { class: "field", for: "ai-lim-member" }, "פניות ביום לכל חבר", limMember),
+          h("label", { class: "field", for: "ai-lim-member" }, "פניות ביום לכל חבר (ריק = אוטומטי)", limMember,
+          (function () {
+            function say(m) { return m && m.auto ? "אוטומטי עכשיו: " + m.auto + " ביום (" + m.capacity + " ביום לאתר, ב-" + m.keys + " מפתחות, חלקי " + m.active + " חברים פעילים ב-14 הימים האחרונים)" : "המכסה האוטומטית לא זמינה כרגע."; }
+            var note = h("small", { class: "legend", text: MEMBER_CAP ? say(MEMBER_CAP) : "מחשב את המכסה האוטומטית…" });
+            if (!MEMBER_CAP) memberCapLoad().then(function (m) { note.textContent = say(m); });
+            return note;
+          })()),
           h("label", { class: "field", for: "ai-lim-minute" }, "פניות בדקה", limMinute)),
         h("span", { class: "legend", text: "Google מאפשרת בשירות החינמי כ-500 פניות ביום וכ-10 בדקה. את המספרים המדויקים לחשבון שלך רואים ב-AI Studio, בעמוד Rate limit." })),
       h("div", { class: "rules-box" },
         h("b", { text: "פרטיות" }),
         h("label", { class: "pref", for: "ai-mask", style: "padding:0" }, maskOn,
           h("span", null, h("b", null, "החלפת שמות החברים בכינויים"), h("small", { text: "לפני השליחה שמות החברים מוחלפים ב״חבר 1״, ״חבר 2״, ובתשובה הם חוזרים למקומם." }))),
@@ -313,68 +331,47 @@
         h("span", { class: "legend", text: usageSummary() + ". התמחור, המודל ודוח העלויות נמצאים בניהול, בעמוד ״קופת הקרדיטים״." })),
       err,
       h("div", { class: "row end" }, h("button", { class: "btn", type: "submit" }, "שמירת ההגדרות")));
     return form;
   }
 
-  // ---------- development requests: an approved improvement, written as an instruction for Claude ----------
-  function devText(i) {
-    return "בקשת פיתוח לאתר ״לדעת״\n" +
-      "מאת: " + me().name + ", הנהלת בית המדרש · " + dfmt.format(Date.now()) + "\n" +
-      "הקובץ: Desktop\\לדעת\\kikar.html (פורסם בקישור " + PAGE_URL + ")\n\n" +
-      "הרעיון שאושר (הצעה של נציג ה-AI באתר):\n" + i.text + "\n" +
-      (i.reason ? "\nהנימוק: " + i.reason + "\n" : "") +
-      "\nבבקשה: הצע איך ליישם את זה באתר, ואחרי אישורי יישם, בדוק ופרסם באותו קישור. שמור על העיצוב הקיים ועל כל ההתנהגות שכבר עובדת.";
-  }
-  function devModal(m) {
-    var i = (state.aiIdeas || []).find(function (x) { return x.id === m.ideaId; });
-    if (!i) return h("div", { class: "modal" }, h("p", { text: "הרעיון כבר אינו ברשימה." }));
-    var text = devText(i);
-    var box = h("textarea", { id: "dev-text", rows: 10, readonly: true, dir: "rtl" }); box.value = text;
-    function sent() { i.sent = Date.now(); adminLog("שלח לפיתוח את הרעיון ״" + snippet(i.text, 60) + "״"); save(); }
-    return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "בקשת פיתוח" },
-      h("h3", { text: "בקשת פיתוח לקלוד" }),
-      h("p", { text: "הרעיון אושר. אם הוא דורש שינוי באתר עצמו, זו ההנחיה המוכנה לקלוד: מעתיקים ומדביקים בשיחה עם קלוד, והוא יציע איך ליישם, ויישם רק אחרי אישורך." }),
-      box,
-      h("div", { class: "row end" },
-        h("button", { class: "btn quiet", type: "button", onclick: function () { ui.modal = { kind: "train", tab: "learn" }; render(); } }, "לא עכשיו"),
-        h("a", { class: "btn quiet", href: "https://claude.ai/new?q=" + encodeURIComponent(text), target: "_blank", rel: "noopener", onclick: sent }, "פתיחה בשיחה חדשה עם Claude"),
-        h("button", { class: "btn", type: "button", onclick: function () {
-          var ok = function () { sent(); toast("ההנחיה הועתקה. הדבק אותה בשיחה עם קלוד"); };
-          try { navigator.clipboard.writeText(text).then(ok, function () { box.select(); toast("ההנחיה מסומנת. לחץ Ctrl+C"); }); } catch (e) { box.select(); toast("ההנחיה מסומנת. לחץ Ctrl+C"); }
-        } }, "העתקת ההנחיה")));
-  }
-
   // the representative's suggestions waiting for approval (guidelines and ideas); in the management's "יועץ ה-AI" page and in the representative's window
   function aiPropList() {
     var props = state.proposals;
     return props.length ? h("ul", { class: "guides props" }, props.map(function (p) {
       var ta = h("textarea", { id: "prop-" + p.id, "aria-label": "נוסח ההנחיה", rows: 2 });
       ta.value = p.text;
       return h("li", null,
         h("span", { class: "scope", text: p.kind === "idea" ? "רעיון לשיפור ולייעול" : "הנחיה · חלה על: " + scopeLabel(p.scope) }),
         ta,
         p.reason ? h("small", { text: "למה: " + p.reason }) : null,
         h("div", { class: "row end" },
-          h("button", { class: "btn quiet sm", type: "button", onclick: function () {
-            state.proposals = state.proposals.filter(function (x) { return x.id !== p.id; }); save(); render();
-          } }, "דחייה"),
-          h("button", { class: "btn ai sm", type: "button", onclick: function () {
-            var text = ta.value.trim(); if (!text) return;
-            var idea = null;
-            if (p.kind === "idea") { idea = (state.aiIdeas || []).find(function (x) { return x.text === text; }) || null; if (!idea) { idea = { id: uid("i"), text: text, reason: p.reason, ts: Date.now() }; (state.aiIdeas = state.aiIdeas || []).push(idea); } }
-            else state.guides.push({ id: uid("g"), scope: p.scope, author: state.me, ts: Date.now(), text: text, learned: true });
-            state.proposals = state.proposals.filter(function (x) { return x.id !== p.id; });
-            adminLog(p.kind === "idea" ? "אישר רעיון לשיפור מנציג ה-AI: ״" + snippet(text, 60) + "״" : "אישר הנחיה לנציג ה-AI");
-            save();
-            // an approved idea that needs a change in the site itself goes on as a development request for Claude
-            if (idea) openModal({ kind: "dev", ideaId: idea.id }); else { render(); toast("ההנחיה אושרה ונכנסה לתוקף"); }
-          } }, "אישור"))
+          h("button", { class: "act", type: "button", onclick: function () { aiPropReject(p); } }, icon("close"), "דחייה"),
+          h("button", { class: "act", type: "button", onclick: function () { aiPropApprove(p, ta.value); } }, icon("tick"), "אישור"))
       );
     })) : h("div", { class: "empty", style: "padding:14px", text: "אין הצעות שממתינות לאישור." });
   }
+  // the two decisions on a suggestion of the representative; here and on the management home ("מחכה להחלטה שלך")
+  function aiPropReject(p) {
+    // a rejected suggestion is kept apart (update-155), so the learning never suggests it again
+    state.proposals = state.proposals.filter(function (x) { return x.id !== p.id; });
+    (state.proposalsRejected = state.proposalsRejected || []).push(Object.assign({}, p, { rejected: Date.now() }));
+    adminLog("דחה הצעה של נציג ה-AI: ״" + snippet(p.text, 60) + "״");
+    save(); render(); toast("ההצעה נדחתה");
+  }
+  function aiPropApprove(p, text) {
+    text = String(text == null ? p.text : text).trim(); if (!text) return;
+    var idea = null;
+    if (p.kind === "idea") { idea = (state.aiIdeas || []).find(function (x) { return x.text === text; }) || null; if (!idea) { idea = { id: uid("i"), text: text, reason: p.reason, ts: Date.now() }; (state.aiIdeas = state.aiIdeas || []).push(idea); } idea.sent = Date.now(); idea.done = null; }
+    else state.guides.push({ id: uid("g"), scope: p.scope, author: state.me, ts: Date.now(), text: text, learned: true });
+    state.proposals = state.proposals.filter(function (x) { return x.id !== p.id; });
+    adminLog(p.kind === "idea" ? "אישר רעיון לשיפור מנציג ה-AI: ״" + snippet(text, 60) + "״" : "אישר הנחיה לנציג ה-AI");
+    save();
+    // an approved idea needs no copying to Claude any more (Moshe 18.11.2026; update-132) it goes to the manager by itself: the site check reads the approved ideas not done yet
+    render(); toast(idea ? "הרעיון אושר ועבר למנהל לביצוע" : "ההנחיה אושרה ונכנסה לתוקף");
+  }
   function trainModal(m) {
     var guides = state.guides.slice().sort(function (a, b) { return (a.scope === "all" ? 0 : 1) - (b.scope === "all" ? 0 : 1) || a.ts - b.ts; });
     var props = state.proposals;
     var propList = aiPropList();
 
     var guideList = guides.length ? h("ul", { class: "guides" }, guides.map(function (g) {
@@ -404,27 +401,27 @@
       [["settings", "הגדרות ופרופיל"], ["learn", "הנחיות והצעות" + (props.length ? " (" + props.length + ")" : "")]].map(function (x) {
         return h("button", { type: "button", "aria-pressed": tab === x[0] ? "true" : "false", onclick: function () { m.tab = x[0]; renderModal(); } }, x[1]);
       }));
     if (tab === "settings") return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "ניהול נציג ה-AI" },
       h("h3", { text: "ניהול נציג ה-AI" }), tabs, aiSettings(),
       h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
-    var ideas = state.aiIdeas || [];
+    // only what the manager has not done yet; a done idea leaves the list (update-132)
+    var ideas = (state.aiIdeas || []).filter(function (i) { return !i.done; });
 
     return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "ניהול נציג ה-AI" },
       h("h3", { text: "ניהול נציג ה-AI" }),
       tabs,
       h("p", { text: "הנציג לומד את השפה, הסגנון והכיוון של בית המדרש ושל כל פורום, מנסח לעצמו הנחיות ומציע רעיונות לשיפור. שום דבר לא נכנס לתוקף בלי אישור שלך." }),
-      ideas.length ? h("div", null, h("h4", { text: "רעיונות שאישרת" }),
+      ideas.length ? h("div", null, h("h4", { text: "רעיונות שאישרת ועוד בביצוע" }),
         h("ul", { class: "guides" }, ideas.map(function (i) {
-          return h("li", null, h("div", { class: "g" }, h("div", { text: i.text }), h("small", { text: dfmt.format(i.ts) + (i.sent ? " · נשלח לפיתוח" : "") })),
-            h("button", { class: "x", type: "button", onclick: function () { openModal({ kind: "dev", ideaId: i.id }); } }, "בקשת פיתוח"),
-            h("button", { class: "x", type: "button", onclick: function () { state.aiIdeas = ideas.filter(function (x) { return x.id !== i.id; }); save(); render(); } }, "הסרה"));
+          return h("li", null, h("div", { class: "g" }, h("div", { text: i.text }), h("small", { text: dfmt.format(i.ts) + " · אצל המנהל, בביצוע" })),
+            h("button", { class: "x", type: "button", onclick: function () { state.aiIdeas = (state.aiIdeas || []).filter(function (x) { return x.id !== i.id; }); save(); render(); } }, "הסרה"));
         }))) : null,
       h("div", { class: "row" },
         h("h4", { style: "flex:1", text: "הצעות שממתינות לאישור" }),
-        h("button", { class: "btn ai sm", type: "button", disabled: ui.learning, onclick: function () { runLearning(false); } }, ui.learning ? "לומד את הפורומים…" : "✦ ללמוד מהפורומים ולהציע הנחיות")),
+        h("button", { class: "btn quiet sm", type: "button", disabled: ui.learning, onclick: function () { runLearning(false); } }, ui.learning ? "לומד את הפורומים…" : "✦ ללמוד מהפורומים ולהציע הנחיות")),
       propList,
       h("h4", { text: "הנחיות פעילות" }),
       guideList,
       h("form", { class: "field", onsubmit: addManual, style: "gap:8px" },
         h("label", { for: "g-text" }, "הוספת הנחיה ידנית"),
         ta,
