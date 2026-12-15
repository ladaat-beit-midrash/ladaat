Below is the diff of the last 7 days for site/src/js/03b-content-sources-profiles.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/03b-content-sources-profiles.js b/site/src/js/03b-content-sources-profiles.js
index 91e654c..cbc831f 100644
--- a/site/src/js/03b-content-sources-profiles.js
+++ b/site/src/js/03b-content-sources-profiles.js
@@ -69,23 +69,135 @@
       var rest = t.slice(i).filter(function (w) { return !/^(פרק|פסוק|הלכה|משנה|סימן|דף)$/.test(w); });
       if (e[0] === "c") {
         var ch = rest.length ? libNum(rest[0]) : 0, r = ch && !/^(\d+|[א-ת]{1,3})$/.test(rest[0]) ? null : chapter(e, ch, rest[1] ? libNum(rest[1]) : 0);
         return r || (rest.length ? null : { id: e[1], index: 0, mark: false });
       }
       if (e[0] === "t" && rest.length) {
-        var label = rest.join(" "), hit = null;
-        [label, rest[0]].forEach(function (l) { ["", "סימן ", "פרק ", "תורה ", "פרשה ", "שער ", "מאמר "].forEach(function (p) {
+        // the place exactly as written first: a joined label of the catalog (״תנינא תורה ז״ in ליקוטי מוהר״ן, ״שער א פרק ג״ in נפש החיים;
+        // Moshe 20.11.2026), then as before
+        var label = rest.join(" "), hit = null, raw = t.slice(i).join(" ");
+        [raw, label, rest[0]].forEach(function (l) { ["", "סימן ", "פרק ", "תורה ", "פרשה ", "שער ", "מאמר "].forEach(function (p) {
           if (!hit) hit = e[2].find(function (x) { return x[0] === p + l; }); }); });
         if (hit) return { id: e[1], index: hit[1], mark: false };
       }
       return { id: e[1], index: 0, mark: false };
     }
     return null;
   }
   function otzUrl(cat, ref) { var r = otzResolve(cat, ref); return r ? "otzaria://open/book/" + r.id + "?index=" + r.index + (r.mark ? "&mark" : "") : null; }
   // ===== end of exact links =====
+  // ---------- זיהוי חכם של מקורות, שלב 1 (משה 20.11.2026): בדפדפן, בלי מודל ----------
+  // מראי מקום מקוצרים בטקסט של חבר: שולחן ערוך לפי חלק (או״ח, יו״ד, אה״ע, חו״מ), משנה ברורה, רמב״ם, משנה, תנ״ך, ליקוטי מוהר״ן (גם תנינא),
+  // תניא, נפש החיים, מסילת ישרים וכוזרי, גם עם כינוי (״מוהר״ן בסימן נ״ח״). כל אחד נבדק מול קטלוג אוצריא: מה שלא נמצא בו, או שנמצא רק
+  // כתחילת הספר בלי המקום, לא מסומן. כך לא מסומן מקור מומצא. מחזיר [{ at, end, ref }], כש-ref הוא מראה המקום המלא
+  var SR_NUM = "(\\d{1,3}|[א-ת]{1,2}[״\"][א-ת]|[א-ת]{1,3}[׳']?)";
+  var SR_PRE = "(?:^|(?<=[^א-ת]))(?:[ובלמה]{0,2})";
+  var SR_PART = { "אוח": "אורח חיים", "אורח חיים": "אורח חיים", "יוד": "יורה דעה", "יורה דעה": "יורה דעה", "אהע": "אבן העזר", "אבן העזר": "אבן העזר", "חומ": "חושן משפט", "חושן משפט": "חושן משפט" };
+  var SR_TANAKH = "בראשית|שמות|ויקרא|במדבר|דברים|יהושע|שופטים|שמואל [אב]|מלכים [אב]|ישעיהו?|ירמיהו?|יחזקאל|הושע|יואל|עמוס|עובדיה|יונה|מיכה|נחום|חבקוק|צפניה|חגי|זכריה|מלאכי|תהי?לים|משלי|איוב|שיר השירים|רות|איכה|קהלת|אסתר|דניאל|עזרא|נחמיה|דברי הימים [אב]";
+  var SR_RULES = [
+    // שולחן ערוך: ״שו״ע או״ח סימן נח״, ״או״ח נח״, ״יו״ד סי׳ קטו״
+    { re: SR_PRE + "(?:(?:שו[״\"]ע|שולחן ערוך)\\s+)?(או[״\"]ח|אורח חיים|יו[״\"]ד|יורה דעה|אה[״\"]ע|אבן העזר|חו[״\"]מ|חושן משפט)\\s+(?:ב?סי(?:מן|[׳'])?\\s*)?" + SR_NUM,
+      ref: function (m) { return "שולחן ערוך " + SR_PART[otzNorm(m[1])] + " סימן " + m[2]; } },
+    // משנה ברורה, רק עם ״סימן״ (״מ״ב״ לבדו הוא גם מלכים ב)
+    { re: SR_PRE + "(?:מ[״\"]ב|משנה ברורה)\\s+ב?סי(?:מן|[׳'])\\s*" + SR_NUM, ref: function (m) { return "משנה ברורה סימן " + m[1]; } },
+    // רמב״ם: ״רמב״ם הל׳ תפילה פרק ד הלכה ב״, ״רמב״ם תפילה פ״ד״
+    { re: SR_PRE + "רמב[״\"]ם\\s+(?:הל(?:כות|[׳'])\\s+)?([א-ת]+(?:\\s[א-ת]+){0,2}?)\\s+(?:פרק\\s+|פ[׳']\\s*|פ(?=[א-ת]{0,2}[״\"]))" + SR_NUM + "(?:\\s+(?:הלכה\\s+|ה[׳']\\s*)" + SR_NUM + ")?",
+      ref: function (m, cat) {
+        var n = otzNorm(m[1]), keys = cat ? Object.keys(cat.k).filter(function (k) { return k === "הלכות " + n || k.indexOf("הלכות " + n + " ") === 0; }) : [];
+        var name = keys.length === 1 ? keys[0].slice(6) : m[1];
+        return "רמב״ם הלכות " + name + " פרק " + m[2] + (m[3] ? " הלכה " + m[3] : ""); } },
+    // משנה: ״משנה ברכות פרק ב משנה א״
+    { re: SR_PRE + "משנה\\s+(?:מסכת\\s+)?([א-ת]+(?:\\s[א-ת]+)?)\\s+(?:פרק\\s+|פ[׳']\\s*)" + SR_NUM + "(?:\\s+(?:משנה\\s+|מ[׳']\\s*)" + SR_NUM + ")?",
+      ref: function (m) { return "משנה " + m[1] + " פרק " + m[2] + (m[3] ? " משנה " + m[3] : ""); } },
+    // תנ״ך, רק עם ״פרק״: ״בראשית פרק א פסוק ב״
+    { re: SR_PRE + "(" + SR_TANAKH + ")\\s+פרק\\s+" + SR_NUM + "(?:\\s*,?\\s*(?:פסוק\\s+)" + SR_NUM + ")?",
+      ref: function (m) { return m[1] + " פרק " + m[2] + (m[3] ? " פסוק " + m[3] : ""); } },
+    // ליקוטי מוהר״ן: ״מוהר״ן בסימן נ״ח״, ״ליקו״מ תנינא סי׳ ז״, ״ליקוטי מוהר״ן תורה ס״
+    { re: SR_PRE + "(?:ליקוטי מוהר[״\"]ן|ליקו[״\"]מ|מוהר[״\"]ן)\\s+(?:(תנינא)\\s+)?(?:ב?(?:סי(?:מן|[׳'])|תורה)\\s*)?" + SR_NUM,
+      ref: function (m) { return "ליקוטי מוהר״ן " + (m[1] ? "תנינא " : "") + "תורה " + m[2]; } },
+    { re: SR_PRE + "(?:תניא|ליקוטי אמרים)\\s+(?:פרק\\s+|פ[׳']\\s*)" + SR_NUM, ref: function (m) { return "תניא פרק " + m[1]; } },
+    { re: SR_PRE + "(?:נפש החיים|נפה[״\"]ח)\\s+שער\\s+" + SR_NUM + "\\s+(?:פרק\\s+|פ[׳']\\s*)" + SR_NUM, ref: function (m) { return "נפש החיים שער " + m[1] + " פרק " + m[2]; } },
+    { re: SR_PRE + "(?:מסילת ישרים|המסילה)\\s+(?:פרק\\s+|פ[׳']\\s*)" + SR_NUM, ref: function (m) { return "מסילת ישרים פרק " + m[1]; } },
+    { re: SR_PRE + "(?:ה)?כוזרי\\s+מאמר\\s+" + SR_NUM, ref: function (m) { return "הכוזרי מאמר " + m[1]; } },
+    // שלב 2: ״מרן בסימן נ״ח״, ״הרמ״א סי׳ רכה״, ״השו״ע סימן קטו״, בלי חלק. החלק בא מההקשר של הדיון (refContext), רק כשהוא מפורש בו.
+    // ״מרן״ בדיון שמוזכרים בו מוהר״ן או ברסלב לא מסומן (שיבוש ״מוהר״ן״ שכיח בהקלטה), ובלי חלק בהקשר אין סימון
+    { re: SR_PRE + "(מרן|המחבר|השו[״\"]ע|שו[״\"]ע|שולחן ערוך|הרמ[״\"]א|רמ[״\"]א)\\s+(?:ב?סי(?:מן|[׳'])?\\s*)" + SR_NUM, ctx: true,
+      ref: function (m, cat, ctx) {
+        var key = otzNorm(m[0]);
+        // already solved by the AI in this discussion (stage 4)
+        if (ctx && ctx.ai && ctx.ai[key]) return ctx.ai[key];
+        if (!ctx || !ctx.part || (ctx.breslov && m[1] === "מרן")) {
+          // unclear: kept with its sentence, for the AI (srcAiAsk), and not marked meanwhile
+          if (ctx && ctx.unsure && !ctx.unsure[key]) { var at = Math.max(0, (ctx.cur || "").indexOf(m[0]) - 90); ctx.unsure[key] = (ctx.cur || "").slice(at, at + 220); }
+          return null;
+        }
+        return "שולחן ערוך " + ctx.part + " סימן " + m[2];
+      } }
+  ].map(function (r) { return { re: new RegExp(r.re, "g"), ref: r.ref, ctx: !!r.ctx }; });
+  // ההקשר של המקום שמוצג עכשיו (דיון, או צ'אט): איזה חלק של שולחן ערוך מוזכר בו במפורש הכי הרבה, ואם מוזכרים מוהר״ן או ברסלב.
+  // נשמר עד שנוספת הודעה
+  var refCtxMemo = { key: "", v: null };
+  function refContext() {
+    var t = ui.thread ? thread(ui.thread) : null, s = !t && ui.space ? space(ui.space) : null;
+    var items = t ? t.posts : s && s.messages ? s.messages : null;
+    if (!items) return null;
+    var key = (t ? "t:" + t.id : "s:" + s.id) + ":" + items.length;
+    if (refCtxMemo.key === key) return refCtxMemo.v;
+    var all = (t ? t.title + "\n" : "") + items.map(function (p) { return p.text || ""; }).join("\n"), n = {}, m, re = /(או[״"]ח|אורח חיים|יו[״"]ד|יורה דעה|אה[״"]ע|אבן העזר|חו[״"]מ|חושן משפט)/g;
+    while ((m = re.exec(all))) { var p = SR_PART[otzNorm(m[1])]; n[p] = (n[p] || 0) + 1; }
+    var part = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; })[0] || null;
+    var id = t ? "t:" + t.id : "s:" + s.id, A = ui.srcAi = ui.srcAi || {};
+    refCtxMemo = { key: key, v: { id: id, open: !!(t ? (space(t.spaceId) || {}).public : s.public), title: t ? t.title : "", all: all,
+      part: part, breslov: /מוהר[״"]ן|ברסלב|רבי נחמן|רבנו נחמן|ליקו[״"]מ/.test(all), unsure: {}, ai: A[id] = A[id] || {} } };
+    return refCtxMemo.v;
+  }
+  // שלב 4 (משה 20.11.2026): מה שנשאר עמום אחרי הקטלוג וההקשר (״מרן בסימן נ״ח״ בלי חלק, או בדיון ברסלבי) עובר ל-Gemini החינמי (המשימה
+  // srcfind): רק בדיון או בצ'אט פתוחים, עד 6 משפטים בבת אחת, עם הכותרת ושמות הספרים שהוזכרו. כל מראה מקום שחוזר נבדק מול הקטלוג, ונשמר
+  // לדיון (ui.srcAi). השרת שומר את התשובה במטמון (ai_cache), ושואל רק פעם אחת על אותו משפט בביקור (ui.srcAsked)
+  function srcAiAsk(ctx) {
+    if (!LIVE || !ctx || !ctx.open || !FEATURES.ai || !sample || !aiFeat("srcfind") || !otzCat || quietNow()) return;
+    var asked = ui.srcAsked = ui.srcAsked || {};
+    var keys = Object.keys(ctx.unsure).filter(function (k) { return !asked[ctx.id + "|" + k]; }).slice(0, 6);
+    if (!keys.length || srcAiAsk.busy) return;
+    keys.forEach(function (k) { asked[ctx.id + "|" + k] = 1; });
+    var books = {}; SR_RULES.forEach(function (r) { r.re.lastIndex = 0; });
+    smartRefs(ctx.all, otzCat, null).forEach(function (x) { books[x.ref.replace(/ (סימן|פרק|תורה|שער|מאמר|תנינא) .*$/, "")] = 1; });
+    var input = "כותרת הדיון: " + ctx.title + "\nספרים שהוזכרו בדיון במפורש: " + (Object.keys(books).join(", ") || "אין") +
+      (ctx.breslov ? "\nבדיון מוזכרים מוהר״ן או ברסלב." : "") + "\n\nהמשפטים:\n" + keys.map(function (k, i) { return (i + 1) + ". " + aiText(ctx.unsure[k]); }).join("\n");
+    if (!charge("srcfind")) return;
+    srcAiAsk.busy = true;
+    var sp = ui.thread ? space((thread(ui.thread) || {}).spaceId) : space(ui.space);
+    aiSend([sp], false);
+    sample.json(input.slice(0, 7000), { cache: false }).then(function (r) {
+      (r && Array.isArray(r.items) ? r.items : []).forEach(function (x) {
+        var k = keys[(Number(x && x.i) || 0) - 1], ref = String(x && x.ref || "").trim().slice(0, 120);
+        if (!k || !ref) return;
+        var hit = otzResolve(otzCat, ref);
+        if (hit && !(hit.index === 0 && !hit.mark)) ctx.ai[k] = ref;
+      });
+    }, function () { refund("srcfind"); }).then(function () { srcAiAsk.busy = false; refCtxMemo.key = ""; if (Object.keys(ctx.ai).length) renderMain(); });
+  }
+  function smartRefs(text, cat, ctx) {
+    var out = [], s = String(text || "");
+    if (ctx) ctx.cur = s;
+    if (!cat || !/[א-ת]/.test(s)) return out;
+    SR_RULES.forEach(function (r) {
+      var m; r.re.lastIndex = 0;
+      while ((m = r.re.exec(s))) {
+        var ref = r.ref.call(null, [m[0]].concat([].slice.call(m, 1).map(function (x) { return x == null ? x : String(x).replace(/["״׳']/g, ""); })), cat, ctx);
+        if (!ref) continue;
+        // the number must be a real one, and the place must exist in the catalog (not only the start of the book)
+        var hit = otzResolve(cat, ref);
+        if (!hit || (hit.index === 0 && !hit.mark) || /סימן 0|פרק 0/.test(ref)) continue;
+        // where the reference begins: after the prefix letters and the word before it
+        var at = m.index + m[0].search(/[א-ת]/), end = m.index + m[0].length;
+        if (!out.some(function (o) { return at < o.end && end > o.at; })) out.push({ at: at, end: end, ref: ref, ctx: r.ctx });
+      }
+    });
+    return out.sort(function (a, b) { return a.at - b.at; });
+  }
   // ---------- opening the member's Otzaria (Moshe 13.11.2026). A browser cannot ask whether a program is installed, so the page tries the
   // otzaria:// address: when the program is there, the browser hands it over and the page loses its focus (its question, or the program itself).
   // No focus lost within 1.8 seconds means nothing answered, and a quiet note says so where the member clicked, with the way to download it
   var OTZ_HOME = "https://github.com/Sivan22/otzaria/releases";
   function otzSearchHref(ref) {
     return (T("otzaria.link") || "otzaria://open/detection?q={ref}").split("{ref}").join(encodeURIComponent(String(ref || "").replace(/["״“”]/g, "").replace(/\s+/g, " ").trim()));
@@ -187,14 +299,56 @@
           h("div", { class: "tsrc-who" },
             h("span", { text: e.posts.length === 1 ? "הובא בהודעה של" : "הובא ב-" + e.posts.length + " הודעות:" }),
             e.posts.map(function (p) {
               return h("button", { type: "button", title: snippet(p.text || "", 120), onclick: function () { closeModal(); go(s.id, t.id, p.id); } }, user(p.author).name + " · " + day.format(p.ts));
             })));
       })) : null,
+      threadSourcesMore(s, t, list),
       h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
   }
+  // ״מקורות שכדאי להכיר״ (משה 19.11.2026): שניים או שלושה מקורות שעוד לא הובאו, מהמשימה tsrc. התשובה נשמרת לכל הדיון בשרת (כמו faces).
+  // מוצג רק מקור שקיים בקטלוג של אוצריא (otzResolve): מראה מקום שלא נמצא שם יורד, כך שמקור מומצא לא מגיע לחבר.
+  // תוכן לנשואים: התשובה נשארת אצל מי ששאל, והמטמון נפתח רק למי שמחזיק באותו תוכן בדיוק
+  function threadSourcesMore(s, t, have) {
+    if (!FEATURES.ai) return null;
+    var V = ui.tsrcAI = ui.tsrcAI || {}, v = V[t.id];
+    // the demonstration (kikar.html without login) shows how it looks, with a fixed example
+    if (!LIVE && !v) v = V[t.id] = { items: [{ ref: "ברכות ח ע״א", why: "על לימוד בציבור ועל ״המתפלל עם הציבור״, שהדיון נוגע בו." },
+      { ref: "רמב״ם הלכות תלמוד תורה פרק א הלכה ח", why: "חובת לימוד התורה לכל אדם, עני ועשיר, בריא וחולה." }] };
+    if (LIVE && (!sample || !aiUse("tsrc", s))) return null;
+    if (!v) {
+      v = V[t.id] = { busy: true };
+      (function ask(ok) {
+        if (!ok) return aiGate("tsrc", [s], function (cs) { ask({ consent: cs }); });
+        if (!charge("tsrc")) { v.busy = false; v.none = true; return; }
+        aiBegin();
+        var live = t.posts.filter(function (p) { return !p.deleted && !p.pending; }).slice(0, 40);
+        var input = "נושא הדיון: " + t.title + "\n\nהמקורות שכבר הובאו: " + (have.map(function (e) { return e.ref; }).join(", ") || "אין") +
+          "\n\nהדיון:\n" + live.map(function (p) { return "— " + aiName(p.author) + ": " + aiText(plain(p.text || "")).slice(0, 1200); }).join("\n");
+        aiSend([s], ok.consent);
+        Promise.all([sample.json(input.slice(0, 38000), { cache: false }), otzCatalog()]).then(function (r) {
+          var cat = r[1], seen = {};
+          have.forEach(function (e) { seen[otzNorm(e.ref)] = 1; });
+          var list = (r[0] && Array.isArray(r[0].sources) ? r[0].sources : []).map(function (x) { return { ref: String(x && x.ref || "").trim().slice(0, 120), why: String(x && x.why || "").trim().slice(0, 240) }; })
+            .filter(function (x) { return x.ref && !seen[otzNorm(x.ref)] && cat && otzResolve(cat, x.ref); }).slice(0, 3);
+          V[t.id] = list.length ? { items: list } : { none: true };
+        }, function () { refund("tsrc"); V[t.id] = { none: true }; }).then(function () { if (ui.modal && ui.modal.kind === "threadSources") renderModal(); });
+      })();
+    }
+    return h("div", { class: "tsrc-more" },
+      h("h4", { text: "מקורות שכדאי להכיר" }),
+      v.busy ? h("p", { class: "legend", text: "מחפש מקורות…" })
+      : v.none ? h("p", { class: "legend", text: "לא נמצא כרגע מקור שאפשר לסמוך עליו." })
+      : [h("ol", { class: "tsrc-list" }, v.items.map(function (e) {
+          return h("li", null,
+            h("div", { class: "tsrc-ref" },
+              h("button", { class: "tsrc-open", type: "button", title: "פתיחת המקור", onclick: function () { openModal({ kind: "source", src: { ref: e.ref } }); } }, e.ref),
+              otzariaLink(e.ref)),
+            e.why ? h("div", { class: "tsrc-who", text: e.why }) : null);
+        })), aiNote()]);
+  }
   function sourcesEl(p) {
     return (p.sources || []).map(function (x) {
       var open = function (e) { if (e && (e.ctrlKey || e.metaKey)) return; if (e) e.preventDefault(); openModal({ kind: "source", src: x }); };
       var card = h("div", { class: "src" });
       // the link opens the source from the Otzaria library inside the site; one that the library does not have opens outside, as before
       card.appendChild(h("a", { class: "ref ref-link", href: sourceUrl(x.ref), target: "_blank", rel: "noopener", title: "פתיחת המקור", onclick: open }, x.ref));
@@ -236,39 +390,51 @@
   function contentEl(s, t, p) {
     if (p.deleted) return h("div", { class: "body", style: "font-style:italic;color:var(--muted)", text: p.deletedBy && p.deletedBy !== p.author ? "ההודעה הוסרה על ידי הנהלת בית המדרש." : "ההודעה נמחקה." });
     // a message from a member the reader blocked stays folded until the reader opens it
     if (isBlocked(p.author) && ui.editing !== p.id && !(ui.blockShow || {})[p.id])
       return h("div", { class: "body", style: "color:var(--muted);font-size:.92em" }, "הודעה מחבר שחסמת. ",
         h("button", { class: "act", type: "button", onclick: function () { (ui.blockShow = ui.blockShow || {})[p.id] = true; renderMain(); } }, "הצגה"));
+    // an edit closed some other way: the next opening starts from the message as it is (ui.editDraft, below)
+    if (ui.editing !== p.id && ui.editDraft && ui.editDraft.pid === p.id) { ui.editDraft = null; if (ui.pollEd && ui.pollEd.pid === p.id) ui.pollEd = null; }
     if (ui.editing === p.id) {
-      var ta = RICH_EDITOR && (findPost(p.id) || {}).t ? richBox({ id: "edit-" + p.id, "aria-label": "עריכת ההודעה", rows: 10 }) : h("textarea", { id: "edit-" + p.id, "aria-label": "עריכת ההודעה", rows: (findPost(p.id) || {}).t ? 10 : 3 }); ta.value = p.text;
+      // what is changed in the form is kept while the page is drawn again (a live update, another button): the words, the title, the
+      // summary, the types and the tags, for this message until it is saved or the edit is cancelled. The cursor comes in once, at the start
+      var ed = ui.editDraft && ui.editDraft.pid === p.id ? ui.editDraft : (ui.editDraft = { pid: p.id, fresh: true });
+      var ta = RICH_EDITOR && (findPost(p.id) || {}).t ? richBox({ id: "edit-" + p.id, "aria-label": "עריכת ההודעה", rows: 10 }) : h("textarea", { id: "edit-" + p.id, "aria-label": "עריכת ההודעה", rows: (findPost(p.id) || {}).t ? 10 : 3 });
+      ta.value = ed.text != null ? ed.text : p.text;
+      ta.addEventListener("input", function () { ed.text = ta.value; });
       var at0 = findPost(p.id) || {}, inForum = !!at0.t;
+      var endEdit = function () { ui.editing = null; ui.editDraft = null; ui.pollEd = null; };
       // the opening post of a thread opens the same full form as a new thread: title, types, tags (and the summary of an article).
       // Only the thread's author or an admin may rename it (the database holds the same rule: guard_thread, update-1.sql)
       var th = at0.t, opener = !!(th && th.posts && th.posts[0] && th.posts[0].id === p.id && (th.author === state.me || isAdmin()));
       var titleIn = opener ? h("input", { type: "text", id: "edit-title-" + p.id, "aria-label": "כותרת", placeholder: "כותרת" }) : null;
-      if (titleIn) titleIn.value = th.title || "";
+      if (titleIn) { titleIn.value = ed.title != null ? ed.title : th.title || ""; titleIn.addEventListener("input", function () { ed.title = titleIn.value; }); }
       var absIn = opener && th.kind === "article" ? h("input", { type: "text", id: "edit-abs-" + p.id, "aria-label": "תקציר", placeholder: "תקציר בשורה או שתיים (לא חובה)" }) : null;
-      if (absIn) absIn.value = th.abstract || "";
-      var eflav = opener ? (th.flavors || (th.flavor ? [th.flavor] : [])).filter(function (k) { return FLAVORS[k]; }) : [];
+      if (absIn) { absIn.value = ed.abs != null ? ed.abs : th.abstract || ""; absIn.addEventListener("input", function () { ed.abs = absIn.value; }); }
+      var eflav = opener ? (ed.flav || (ed.flav = (th.flavors || (th.flavor ? [th.flavor] : [])).filter(function (k) { return FLAVORS[k]; }))) : [];
       var flavBox = opener ? h("div", { class: "tagbar flavor-pick", role: "group", "aria-label": "סוג הדיון (לא חובה, אפשר כמה)" },
         h("span", { class: "lbl", text: "סוג (לא חובה, אפשר כמה):" }),
         Object.keys(FLAVORS).map(function (k) {
           return h("button", { class: "tag-btn", type: "button", "aria-pressed": eflav.indexOf(k) !== -1 ? "true" : "false", onclick: function (ev) {
             var i = eflav.indexOf(k); if (i === -1) eflav.push(k); else eflav.splice(i, 1);
             ev.currentTarget.setAttribute("aria-pressed", i === -1 ? "true" : "false");
           } }, FLAVORS[k]);
         })) : null;
       // a discussion becomes married only when it is opened; later only the management may mark it (update-59.sql)
       var tagBox = opener && FEATURES.tags ? h("div", { class: "field", style: "font-weight:600" }, "תגיות", h("div", { class: "tagbar" }, shownTags().filter(function (c) { return isAdmin() || !(state.tagMarried || {})[c] || (th.tags || []).indexOf(c) !== -1; }).map(function (c) {
         return h("label", { class: "tag-btn", style: "display:inline-flex;gap:4px;align-items:center" },
-          h("input", { type: "checkbox", value: c, checked: (th.tags || []).indexOf(c) !== -1 }), c);
+          h("input", { type: "checkbox", value: c, checked: (ed.tags || th.tags || []).indexOf(c) !== -1 }), c);
       }))) : null;
+      if (tagBox) tagBox.addEventListener("change", function () { ed.tags = [].slice.call(tagBox.querySelectorAll("input:checked")).map(function (i) { return i.value; }); });
       var pollEd = p.poll && !pollVoted(p) ? pollEditor(p) : null;
       var pollNote = p.poll && !pollEd ? h("p", { class: "hint", text: "כבר הצביעו בסקר, אז הוא נשאר כמו שהוא." }) : null;
       function done() {
+        // the message and its discussion as they are now: the page may have been drawn again from new data while the form was open
+        var cur = findPost(p.id), cp = cur && cur.list.find(function (q) { return q.id === p.id; });
+        if (cp) { p = cp; if (cur.t) th = cur.t; }
         var v = ta.value.trim(); if (!v && !p.poll) return;
         if (pollEd) {
           var np = pollEd.read(); if (np === false) return;
           // a vote that came while the poll was being edited keeps it as it was
           if (pollVoted(p)) toast("בינתיים הצביעו בסקר, אז הוא נשאר כמו שהיה.");
           else if (!np) { if (!v) { toast("הודעה בלי סקר צריכה טקסט."); return; } delete p.poll; p.edited = Date.now(); }
@@ -291,23 +457,23 @@
           p.text = v; p.edited = Date.now();
           // a member tagged while editing is told once, like a tag in a new message (those tagged before are not told again)
           var now = mentionedIds(v, at0.s), old = p.mentions || [], added = now.filter(function (id) { return old.indexOf(id) === -1; });
           p.mentions = now;
           if (added.length && at0.s) tagMails(state, Object.assign({}, p, { ts: Date.now() }), at0.s, at0.t || null, added);
         }
-        ui.editing = null; save(); renderMain(); if (QUIET_CONFIRM) toast("השינויים נשמרו");
+        endEdit(); save(); renderMain(); if (QUIET_CONFIRM) toast("השינויים נשמרו");
       }
       ta.addEventListener("keydown", function (e) {
         if (e.key === "Enter" && !e.isComposing && (inForum ? (e.ctrlKey || e.metaKey) : !e.shiftKey)) { e.preventDefault(); done(); }
-        if (e.key === "Escape") { e.stopPropagation(); ui.editing = null; renderMain(); }
+        if (e.key === "Escape") { e.stopPropagation(); endEdit(); renderMain(); }
       });
-      setTimeout(function () { ta.focus(); }, 0);
+      if (ed.fresh) { ed.fresh = false; setTimeout(function () { if (ta.isConnected) ta.focus(); }, 0); }
       var pv = ta.rich ? null : previewBox(ta);
       return h("div", { class: "edit-box" + (inForum ? " full" : "") }, flavBox, titleIn, absIn, fmtBar("edit-" + p.id), h("div", { class: "ta-wrap" }, mentionFor(ta, at0.s), ta), pv ? pv.box : null, pollEd ? pollEd.el : null, pollNote, tagBox, h("div", { class: "row" },
         h("button", { class: "btn sm", type: "button", onclick: done }, "שמירה"),
-        h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.editing = null; renderMain(); } }, "ביטול"),
+        h("button", { class: "btn quiet sm", type: "button", onclick: function () { endEdit(); renderMain(); } }, "ביטול"),
         pv ? pv.btn : null, h("span", { class: "spacer" }),
         h("span", { class: "hint", text: inForum ? "Ctrl+Enter שומר · Enter לשורה חדשה · @ לתיוג" : "Enter שומר · Shift+Enter לשורה חדשה · @ לתיוג" })));
     }
     return [voiceOnly(p) ? null : foldBody(p, t), sourcesEl(p), pollEl(p), attachmentsEl(p), p.edited && p.edited - (p.ts || 0) > EDIT_GRACE ? h("span", { class: "edited", title: "נערך " + ago(p.edited), text: "נערך" }) : null, p.viaMail ? h("span", { class: "edited", text: "נשלח במייל" }) : null];
   }
   // where a message lives: its space, its thread (null in a chat) and the list that holds it
@@ -439,12 +605,16 @@
   function applyPersonal() {
     var p = (PERSONAL_SETTINGS && state && state.me && state.prefs && state.prefs[state.me]) || {}, f = p.font || "m", root = document.documentElement;
     ["s", "l", "xl"].forEach(function (k) { root.classList.toggle("sw-fs-" + k, f === k); });
     // "תצוגה שקטה" (Moshe 12.11.2026): no pictures but the three, almost no gold, and the least motion
     var quiet = !!(PERSONAL_SETTINGS && p.quiet);
     root.classList.toggle("sw-quiet", quiet);
+    // "ספר פתוח" (Moshe 15.11.2026): a message's sources and notes facing its words, in the margin (36-openbook-wall.js)
+    root.classList.toggle("sw-openbook", !!(PERSONAL_SETTINGS && p.openBook));
+    root.classList.toggle("sw-slimtop", !!(PERSONAL_SETTINGS && p.slimTop));   // the top bar that slims while scrolling (35-top-bar-boot)
+    if (typeof obSoon === "function") obSoon();
     var calm = !myPref("motion") || quiet;
     root.classList.toggle("sw-still", calm);
     STILL = STILL_MQ || calm;
   }
   // the member's business card: fine coated card stock in the site's blue, a faint grain, the name and "לדעת" pressed into it
   var BIO_ON_CARD = 48;
@@ -553,12 +723,21 @@
     // only a chat that is on the screen now (the main window or the side panel) is told; the rest is dropped at once
     if (ui.space !== s.id && !(ui.dockOpen && (ui.dockSpace || "lobby") === s.id)) return;
     ((ui.typing = ui.typing || {})[s.id] = ui.typing[s.id] || {})[from] = Date.now();
     paintTyping(s.id);
     setTimeout(function () { paintTyping(s.id); }, TYPING_MS + 100);
   }
+  // the chats on the screen now (the main window and the side panel): a private chat's "מקליד…" is heard only on its own channel, and the
+  // database layer joins just these (update-162)
+  function typingSpaces() {
+    var out = [], main = ui.space && space(ui.space);
+    if (main && main.kind === "chat") out.push(main.id);
+    if (ui.dockOpen) out.push(ui.dockSpace || "lobby");
+    return out;
+  }
+  if (LIVE) window.LADAAT_DB.typingSpaces = typingSpaces;
   function setPresence(ids) {
     ONLINE = {}; (ids || []).forEach(function (i) { ONLINE[i] = true; });
     Array.prototype.forEach.call(document.querySelectorAll("[data-pres]"), function (el) { el.classList.toggle("on", isHere(el.getAttribute("data-pres"))); });
   }
   function dmWith(id, prefill, toDock) {
     if (isBlocked(id)) { toast("חסמת את החבר הזה. אפשר לבטל את החסימה בהגדרות האישיות."); return; }
