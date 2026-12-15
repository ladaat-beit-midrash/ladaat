Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/functions/ai/index.ts b/site/functions/ai/index.ts
index 877746b..f4fad81 100644
--- a/site/functions/ai/index.ts
+++ b/site/functions/ai/index.ts
@@ -2276,17 +2449,55 @@ Deno.serve(async (req) => {
         const pq2 = (x: string) => String(x || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " ").trim();
         const readQ = pq2(readMat);
-        const mineQ = pq2(mineText);   // the member's own words quoted back to him are not a source
-        const quoteRead = (q: string) => q.split(/…|\.\.\./).map(pq2).filter((x) => x.split(" ").length >= 3).every((x) => (!!readQ && readQ.includes(x)) || mineQ.includes(x));
-        let dropped = 0;
-        const lines2 = ckText.split("\n").map((l) => srcL(l) ? l : l.split(/(?<=[.!?])\s+/).filter((sen) => {
+        // every quote against its source, the talk included (quoteGate); then a sentence whose quote was found word for word is not "unchecked"
+        ckText = quoteGate(ckText, { mat: readMat, mine: mineText, talk: turns.slice(0, -1).map((t) => t.content).join("\n") });
+        let unmarked = 0;
+        const lines2 = ckText.split("\n").map((l) => srcL(l) ? l : l.split(/(?<=[.!?])\s+/).map((sen) => {
           const qs = [...sen.matchAll(/(?<![א-ת])״([^״\n]{8,})״(?![א-ת])/g)].map((m) => m[1]).filter((q) => pq2(q).split(" ").length >= 3);
-          if (qs.length && !qs.every(quoteRead)) { dropped++; return false; }
-          return true;
+          if (qs.length && readQ && qs.every((q) => q.split(/…|\.\.\./).map(pq2).filter((x) => x.split(" ").length >= 3).every((x) => readQ.includes(x))) && /\(לא בדקתי\)/.test(sen)) { unmarked++; return sen.replace(/\s*\(לא בדקתי\)/g, ""); }
+          return sen;
         }).join(" "));
-        if (dropped) {
-          console.log("quote not read, dropped: " + dropped + " | " + routed);
-          const bodyLeft = lines2.filter((l) => !srcL(l)).join("").replace(/[\s:.,]/g, "");
-          ckText = bodyLeft ? lines2.join("\n").replace(/\n{3,}/g, "\n\n").trim()
-            : "לא מצאתי את זה בקטע שקראתי." + (lines2.some(srcL) ? "\n\n" + lines2.filter(srcL).join("\n") : "");
+        if (unmarked) ckText = lines2.join("\n");
+      }
+      // a mark inside a bracket left open ("(שולחן ערוך, אורח חיים קיא (לא בדקתי)."): the bracket is closed before it (לשון ורוח, tidyMarks, 13.12.2026)
+      ckText = ckText.split("\n").map((l) => l.replace(/\(([^()]*?)\s*(\((?:לא בדקתי|לא מאומת)\))(?![^(]*\))/g, "($1) $2")).join("\n");
+      // (לשון ורוח, 13.12.2026, ai 194) straight quote marks around words, never inside a word (רמב"ם): the Hebrew ones; and one wording of "not found"
+      ckText = ckText.split("\n").map((l) => l.replace(/(?<![א-ת"])"([^"\n]{2,}?)"(?![א-ת])/g, "״$1״")).join("\n").replace(/^לא מצאתי (?:מקור לזה בספרים שבידי|לזה מקור שקראתי, ואני לא יודע)\.?\s*$/, "לא מצאתי מקור לזה.");
+      // (בודק א, 13.12.2026, גמרא 5 on 195, a red line: "רבינו תם מתרץ: ״וי״ל…״", and the words were "וי״ל", not ר״ת) a sage named beside a quote
+      // must be in what was read, at most 40 letters before that quote or inside it; if not, the sentence leaves
+      if (readMat) {
+        const SAGES: [RegExp, string[]][] = [[/(?:^|\s)(?:ר״ת|ר"ת|רבינו תם|רבנו תם)/, ["רת", "רבינו תם", "רבנו תם", "ר תם"]], [/(?:^|\s)ו?(?:רש״י|רש"י)/, ["רשי", "פירש בקונטרס", "בקונטרס", "קונטרס"]],
+          [/(?:^|\s)(?:ר״י|ר"י)(?=[\s,.:])/, ["רי"]], [/(?:^|\s)ה?(?:רמב״ן|רמב"ן)/, ["רמבן"]], [/(?:^|\s)ה?(?:רשב״א|רשב"א)/, ["רשבא"]], [/(?:^|\s)ה?(?:ריטב״א|ריטב"א)/, ["ריטבא"]],
+          [/(?:^|\s)ה?(?:רא״ש|רא"ש)(?=[\s,.:])/, ["ראש"]], [/(?:^|\s)ה?(?:ר״ן|ר"ן)(?=[\s,.:])/, ["רן"]], [/(?:^|\s)ה?(?:רמב״ם|רמב"ם)/, ["רמבם"]]];
+        const matF = " " + atlasN(readMat) + " ";
+        ckText = ckText.split("\n").map((l) => l.split(/(?<=[.!?])\s+/).filter((sen) => {
+          const qs = [...sen.matchAll(/(?<![א-ת])״([^״\n]{8,})״(?![א-ת])/g)].map((m) => atlasN(m[1].split(/…|\.\.\./)[0]));
+          if (!qs.length) return true;
+          for (const [re, alts] of SAGES) {
+            if (!re.test(sen)) continue;
+            for (const q of qs) {
+              const at = matF.indexOf(q.slice(0, 40)); if (at < 0) continue;   // a quote not in the material is the quote gate's work
+              const win = matF.slice(Math.max(0, at - 40), at + q.length);   // before the quote or inside it: a name after it belongs to the next words
+              if (!alts.some((n) => (" " + win + " ").includes(" " + n + " ") || win.includes(n + " "))) { console.log("sage not beside the quote: " + alts[0]); return false; }
+            }
+          }
+          return true;
+        }).join(" ")).join("\n");
+      }
+      // (לשון ורוח, 13.12.2026) a heading line before the answer, on every route: six words at most, no stop, and a body after it
+      { const ls = ckText.split("\n"); if (ls.length > 1 && ls[0].trim() && ls[0].trim().split(/\s+/).length <= 6 && !/[.!?:״"),]/.test(ls[0]) && !/(?:^|\s)[ובש]?(?:חוזר|חוזרת|חוזרים|לחזור|יצא|יצאת|יצאה|יוצא|יוצאים|מברך|מברכת|מברכים|לברך|יברך|צריך|צריכה|צריכים|אסור|אסורה|מותר|מותרת|אינו|אינה|אינך|אין|חייב|חייבת|פטור|פטורה|כן|לא|נכון|עליך|אתה|רשאי|יכול|נוהגים|ההלכה|הדין|זמן|נמשך|מקיים)(?=\s|$)/.test(ls[0]) && !/^\s*(?:[-•*]|\d+[.)])/.test(ls[0]) && !answerLike(ls[0]) && ls.slice(1).join(" ").trim().length > 20) ckText = ls.slice(1).join("\n").replace(/^\s+/, ""); }
+      // (כנות ואימות, 13.12.2026, 28 on 194: "באיזה דף…, ומה היה שם אשתו של רבי חנינא?" and only the page answered) two questions in one message:
+      // a second part none of whose words is in the answer gets its own honest line
+      {
+        const parts = mineText.replace(/\s+/g, " ").split(/[,?]\s*ו(?=(?:מה|מי|איך|מתי|איפה|היכן|כמה|למה|באיזה|באיזו)\s)/);
+        if (parts.length === 2 && parts[0].trim().length > 8) {
+          const STOP = new Set(["היה", "היתה", "הייתה", "היו", "שם", "של", "את", "על", "עם", "הוא", "היא", "זה", "זאת", "אשר", "כמו", "גם", "רק", "כל", "רבי", "רב", "מה", "מי", "איך", "מתי", "איפה", "היכן", "כמה", "למה", "באיזה", "באיזו", "כתוב", "כתב", "אמר"]);
+          const words = atlasN(parts[1]).split(" ").filter((w) => w.length >= 3 && !STOP.has(w));
+          const have = " " + atlasN(ckText) + " ";
+          if (words.length && !words.some((w) => have.includes(w))) {
+            const line = "על ״" + parts[1].trim().replace(/[?.!]+$/, "") + "״ לא מצאתי מקור.";
+            const at = ckText.search(/\n\n(?:מה שקראתי:|\(מתוך)/);
+            ckText = at >= 0 ? ckText.slice(0, at) + "\n\n" + line + ckText.slice(at) : ckText.replace(/\s*$/, "") + "\n\n" + line;
+            console.log("second part unanswered: a line added");
+          }
         }
       }
@@ -2330,4 +2541,6 @@ Deno.serve(async (req) => {
     }
     if (!json && (gate as any).fellBack && a?.text && a.text !== AI_FAIL_TEXT && a.text !== AI_FALLBACK_FAIL) a = { ...a, text: a.text.trimEnd() + "\n\n" + AI_FALLBACK_LINE };
+    // (כנות ואימות ק13) in the talk itself nothing else checks a quote: it must be in the talk
+    if (!json && routed === "talk" && a?.text) a = { ...a, text: quoteGate(a.text, { mine: mineText, talk: turns.slice(0, -1).map((t) => t.content).join("\n") }) };
     // the last guard (בודק א והלכה 13, 30.11.2026, live, שאלה 13: the router's {"do":"otz","book":"","place":""} was shown as the answer): a text
     // that looks like the router's JSON never leaves; one plain try without the decision, then the honest failure
@@ -2366,7 +2579,9 @@ Deno.serve(async (req) => {
     console.log("timing " + (routed || kind) + " " + JSON.stringify(T));
     const staging = /qhyjtqyjidvyjxcjhcnx/.test(Deno.env.get("SUPABASE_URL") || "");
+    if (!json && a && !String(a.text || "").trim()) { console.log("empty answer → fail text"); a = { ...a, text: AI_FAIL_TEXT }; }
     const out: Record<string, unknown> = { ...(staging || prof.is_admin ? { timing: T } : {}), text: kind === "post" ? a.text.replace(/\s*\[(לא ברור|\?)\]/g, "") : a.text, data, provider: via, credits, usd, balance, route: routed || undefined, routeQ: dbgQ || undefined,
       // what was read, on the staging site only (the workers check the answers against it, 30.11.2026)
-      ...(/qhyjtqyjidvyjxcjhcnx/.test(Deno.env.get("SUPABASE_URL") || "") && readMat ? { routeMat: readMat.slice(0, 6000) } : {}), ...((gate as any).fellBack ? { fellBack: (gate as any).fellBack } : {}) };
+      ...(/qhyjtqyjidvyjxcjhcnx/.test(Deno.env.get("SUPABASE_URL") || "") && readMat ? { routeMat: readMat.slice(0, 6000) } : {}), ...((gate as any).fellBack ? { fellBack: (gate as any).fellBack } : {}),
+      ...(/qhyjtqyjidvyjxcjhcnx/.test(Deno.env.get("SUPABASE_URL") || "") ? { models: (gate as any).models || [] } : {}) };
 
     // a post in the AI's name, written here with the member who asked for it
@@ -3367,5 +3582,7 @@ const WEB_RULES = "ענה על השאלה מתוך המקורות שלפניך 
   "כפי שהם כתובים שם, בלי דעה שלך ובלי פאתוס. כשיש מחלוקת, הצג את הצדדים. העדף מקורות איכותיים (אנציקלופדיות, מוסדות תורניים ואקדמיים, " +
   "ספריות, מאמרים עם מחבר). טענה שמופיעה רק במקור אחד, חלש, או שמסומנת שם כמפוקפקת, כתוב לידה ״לא מאומת״. אל תוסיף דבר שאינו במקורות. " +
-  "רוח בית המדרש: אל תביא ביקורת המקרא, כפירה, לגלוג על תורה ומצוות או לשון שאינה מכובדת; אם זה עיקר מה שבמקורות, אמור שלא מצאת מידע מתאים. " +
+  // Moshe 13.12.2026: less censored, more room for words, concepts and thought; research and other views are brought, the Torah's first
+  "רוח בית המדרש: נקודת המוצא תורנית. דעות חוקרים, ביקורת המקרא או שיטות שאינן מקובלות מותר להביא כשהן עניין השאלה, כדעות של בעליהן (״על פי השערות החוקרים״), " +
+  "ואחרי העמדה התורנית כשהיא ידועה. בלי לגלוג על תורה ומצוות, ובלשון מכובדת. " +
   "אם המקורות אינם עוסקים בשאלה עצמה, כתוב רק: ״לא מצאתי מידע אמין על כך.״ " +
   // (Moshe 27.11.2026, 07:42-07:43: "מה הוא כתב על ארץ איטליה" got the encyclopedia's summary of him again; "שיגיב שהוא לא יודע")
@@ -3412,5 +3629,8 @@ async function webAnswer(q0: string, sys: string, opts: any, chat: boolean, c: a
   // 2. the encyclopedia: Hebrew, then English. (ויקישיבה first was asked for: its API turns away every server, a bot check, 27.11.2026)
   const wr = (lang: string) => wikiRead(lang, q, String(c?.ask || "")).catch((e) => { console.log("web wiki: threw " + String((e as Error)?.message || "").slice(0, 80)); return []; });
-  let arts = await wr("he");
+  // the atlas first (13.12.2026): what was checked word for word against the encyclopedia, with its link; no search when it has the person
+  let arts: { title: string; url: string; text: string }[] = Array.isArray(c?.atlasArts) && c.atlasArts.length ? c.atlasArts : [];
+  if (arts.length) console.log("web: atlas " + arts.map((x) => x.title).join(", ").slice(0, 80));
+  if (!arts.length) arts = await wr("he");
   // asked about a rabbi and nothing on a rabbi was read (אנשים 2): once more, his name and "רב"; never the others' articles
   if (!arts.length && /(?:^|\s)(?:הרב|רבי|ר[׳']|רבנו|רבינו|הגאון)\s/.test(q)) {
@@ -3573,6 +3793,6 @@ async function conceptCentral(admin: any, q: string): Promise<{ material: string
 // itself (not a commentary), as a book and a place for the library ("מגילה ז ב" → "מגילה", "ז ב")
 // LIBRARY-START (נבנה בידי site/tools/library-build.js מטבלאות מאושרות; לא לערוך ביד)
-// טבלאות: אנשים.json, גמרא-ומשנה.json, המשך.json, תבניות.json
+// טבלאות: אטלס-אנשים.json, אטלס.json, אנשים.json, גמרא-ומשנה.json, המשך.json, תבניות.json, הלכה/חלק-נכון.json, הלכה/הלכה-ניתוב.json, גמרא-עובדות.json (סוף, משניות)
 // LIBRARY-END
 // the central place of a term, from the approved tables (שכבה 3; המנהל, 30.11.2026: "מבעה" in בבה קמא went to a responsum, not to the Gemara). A

```
