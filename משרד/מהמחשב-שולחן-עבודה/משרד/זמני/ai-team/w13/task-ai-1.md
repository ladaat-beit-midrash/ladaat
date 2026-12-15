Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/functions/ai/index.ts b/site/functions/ai/index.ts
index 877746b..f4fad81 100644
--- a/site/functions/ai/index.ts
+++ b/site/functions/ai/index.ts
@@ -244,6 +244,8 @@ async function geminiFetch(g: Gate, model: string, payload: Record<string, unkno
   // (משה, 6.12.2026, "נתקע על מצב חושב מדי הרבה זמן"; ״מהירות״ 4: send had no signal at all) one call never hangs: 30 seconds for a stream,
   // 20 otherwise; past it, the honest failure
+  // (המנהל, 13.12.2026: 20 seconds cut the real writer, 5 of 16) a writer model, not the light one, gets 30 seconds (בודק א, the binding score), inside the answer's 45, room left for the checks
+  const ms = /lite/.test(model) || model === GEMINI_DEFAULT ? (onChunk ? 30000 : 20000) : ((g as any).writerMs || 30000);
   const send = (key: string) => fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + (onChunk ? ":streamGenerateContent?alt=sse" : ":generateContent"), {
-    method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(onChunk ? 30000 : 20000) })
+    method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(ms) })
     .catch((e) => { if ((e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError") { console.error("gemini timeout " + model); throw new AIError("timeout", "העוזר לא ענה בזמן. נסה שוב בעוד רגע."); } throw e; });
   for (const mk of await memberKeys(g, model)) {
@@ -334,4 +336,11 @@ const PROMPTS: Record<string, string> = {
     "• לעולם אל תמציא מקור, ציטוט, מראה מקום או שם של חכם. כשאינך בטוח, כתוב ״לא מצאתי מקור לכך״ או ״צריך לבדוק במקור״.\n" +
     "• הלכה למעשה: אינך פוסק. מותר להציג שיטות ומקורות, אבל שאלה הלכתית למעשה מפנים לרב: ״למעשה יש לשאול רב.״ בשאלה שאינה הלכתית למעשה, אל תכתוב את המשפט הזה.\n" +
+    // from the Machlol agent's instructions, the parts Moshe chose (13.12.2026), without their word lists: no word, concept or thought is blocked here
+    "• סגנון: הכתיבה שלך צריכה להיות טבעית ולהשתלב בצורה חלקה עם כתיבת החברים. הימנע מסגנון AI גנרי. שפה נקייה ומכבדת, בלי סלנג ובלי ביטויים פוגעניים.\n" +
+    "• שמות הקודש: אל תכתוב שם קודש בכתיבתך, גם בציטוט פסוק. במקום יהוה כתוב ה׳, השם יתברך או הקב״ה; במקום אלוהים כתוב א-לוהים או הקב״ה; במקום אדני כתוב ה׳. כינויים כלליים: ״השם יתברך״, ״הקדוש ברוך הוא״, ״ה׳״, ״בורא עולם״.\n" +
+    "• כבוד תלמידי חכמים: התייחסות מכבדת לרבנים, לחכמים ולמחברים תורניים. בלי ״ניתוח אופי״ מיותר, ובלי עוקצנות במשפט. דברי חז״ל, בפרשנות ובאגדה, מוצגים כמקור סמכותי, בלי זלזול ובלי עיוות.\n" +
+    "• תורה ומדע: נקודת המוצא תורנית. קודם העמדה התורנית, ואחריה המחקר, בלשון כמו ״על פי השערות החוקרים״ או ״לפי התיאוריה המדעית״. הבחן בין ממצא לפרשנותו, בין עובדה לדעה, ובין מסורת למחקר. אין סתירה בין התורה למדע: כל אחד בתחומו.\n" +
+    "• נושאי מחלוקת: הצג את כל הדעות באופן מאוזן ומכבד. בחן תמיד את ההקשר המלא, ולא רק פרטים בודדים.\n" +
+    "• מרחב: אין מילים אסורות ואין מושגים אסורים. מושג מן המקרא, מן הגמרא, מן ההלכה, מן המחשבה או מן הקבלה נכתב כלשונו, גם כשהוא נוגע באישות, בצניעות, באהבה, בכפירה או בשאלת אמונה קשה. חשוב בחופש ומכמה צדדים, ואל תצמצם שאלה לשיטה אחת או לדרך חשיבה אחת.\n" +
     "• אל תעסוק בפוליטיקה, במפלגות או באישי ציבור בני זמננו, ואל תביע בהם עמדה.\n" +
     "• פרטיות: אל תבקש ואל תחזור על פרטים אישיים (מייל, טלפון, כתובת). שמות כמו ״חבר 1״ הם כינויים לחברי הקהילה; השתמש בהם כפי שהם.\n" +
@@ -601,4 +610,42 @@ async function aiForumOf(admin: any, me: string): Promise<string | null> {
 // the side panel's own requests for the web ("תחפש ברשת מי היה…"), and its questions of general knowledge ("מי היה…", "מה ידוע על…")
 const ASK_WEB = /(?:^|\s)(?:תחפש|חפש|תבדוק|בדוק|תמצא|מצא|תסתכל|חיפוש)(?:\s+לי)?\s+(?:גם\s+)?(?:ב|ב־)?(?:ויקי|וויקי|ויקיפדיה|וויקיפדיה|רשת|אינטרנט|גוגל)(?=[\s,:.?!]|$)/;
+// the atlas (13.12.2026): a question on a person's life, time, place, teachers or students, or on an era, is answered from the atlas's lines, each
+// with its own words from the encyclopedia and its link. The longest name in the question wins; a name of two people (דו-משמעי) is never guessed.
+// On the atlas bank: 76 right, 0 wrong, 22 not found, of 100; "a man who never was" never found
+const ATLAS_ASK = /(?:באיזו\s+תקופה|באיזה\s+דור|תנא\s+או\s+אמורא|ראשון\s+או\s+אחרון|מתי\s+(?:חי|חיה|נולד|נפטר|פעל)|איפה\s+(?:חי|נולד|נקבר|כיהן|פעל)|היכן\s+(?:חי|נולד|נקבר|כיהן)|(?:מי|מיהם|מה)\s+(?:היו\s+)?(?:רבותיו|רבו|תלמידיו)|(?:רבותיו|תלמידיו)\s+של|מי\s+היה\s+(?:רבו|תלמידו|אביו|חותנו|בנו)|אילו\s+ספרים\s+כתב|מה\s+(?:הם\s+)?ספריו)/;
+const atlasN = (s: string) => String(s || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " ").trim();
+// a question of Torah, and a practical one (13.12.2026, ai 194): never answered from memory. On the words without quote marks (atlasN)
+const TORAH_HINT = /(?:^| )[ובהלמש]{0,2}(?:גמרא|תלמוד|שס|מסכת|משנה|משניות|תוספות|תוס|רשי|רמבם|רמבן|רשבא|ריטבא|דרש|דורש|דרשה|דרשו|מצוות|מצוה|מצווה|תריג|הלכה|הלכות|פסק|פוסקים|ברכה|ברכת|בירכתי|לברך|מברך|תפלה|תפילה|קריאת שמע|תנא|תנאים|אמורא|אמוראים|ברייתא|פסוק|מדרש|חזל|ראשונים|אחרונים|שולחן ערוך|משנה ברורה|טור|קושיא|קושיה|תירוץ|סוגיא|סוגיה|שבת|יום טוב|כשרות|טומאה|טהרה|קרבן|קרבנות|צמצום|קבלה|מקובלים|ספירות|חסידות|תניא|זוהר|גרא|בעל שם טוב|בעשט|נפש החיים|מוסר|אגדה|פרשה|פרשת)(?= |$)/;
+const PRACTICAL_HINT = /(?:^| )(?:לברך|אברך|מברך|בירכתי|ברכתי|חוזר|לחזור|אחזור|חייב|חייבת|פטור|מותר|אסור|צריך ל\S+|יצאתי|יוצא|מה הדין|מה עושים|מה לעשות)(?= |$)/;
+let ATLAS_NAMES: [RegExp, string][] | null = null;
+// (בודק א, 13.12.2026) a short first line that may be the answer itself ("רבא", "רבי יהושע", "תנא אקרא קאי"): a sage of the atlas, a book of
+// the library, a word of Torah, a place or a number. Such a line is never taken for a heading
+let BOOK_NAMES: Set<string> | null = null;
+function answerLike(line: string): boolean {
+  const f = atlasN(line);
+  if (!f || /\d/.test(line) || /(?:^| )(?:דף|עמוד|פרק|סימן|סעיף|משנה|ע״?[אב])(?= |$)/.test(f)) return true;
+  if (TORAH_HINT.test(f) || atlasFind(line)) return true;
+  if (!BOOK_NAMES) BOOK_NAMES = new Set(Object.values(LIBRARY.books).map((b) => atlasN(b.he)).filter((x) => x.length >= 2));
+  const w = f.split(" ");
+  for (let i = 0; i < w.length; i++) for (let j = i + 1; j <= Math.min(w.length, i + 4); j++) if (BOOK_NAMES.has(w.slice(i, j).join(" ")) || BOOK_NAMES.has(w.slice(i, j).join(" ").replace(/^[ובהלמש]/, ""))) return true;
+  return /(?:^| )(?:רבי|רב|רבא|רבה|אביי|רבן|ר|תנא|אמר|אמרו|קאי)(?= |$)/.test(f);
+}
+function atlasFind(q: string): string | null {
+  if (!ATLAS_NAMES) {
+    const amb = new Set(LIBRARY.atlas.ambiguous.map(atlasN));
+    ATLAS_NAMES = Object.entries(LIBRARY.atlas.alias).map(([a, p]) => [atlasN(a), p] as [string, string]).filter(([a]) => a.length >= 2 && !amb.has(a))
+      .sort((x, y) => y[0].length - x[0].length).map(([a, p]) => [new RegExp(" [ושהבלמ]?" + a + " "), p] as [RegExp, string]);
+  }
+  const t = " " + atlasN(q) + " ";
+  for (const [re, p] of ATLAS_NAMES) if (re.test(t)) return p;
+  return null;
+}
+// what the atlas says, as one read source for the web answer's writer (the same rules, the same checks)
+function atlasArts(q: string): { title: string; url: string; text: string }[] {
+  const who = atlasFind(q), out: { title: string; url: string; text: string }[] = [];
+  if (who) { const p = LIBRARY.atlas.people[who]; if (p) out.push({ title: who + " (המכלול, דרך האטלס של לדעת)", url: p.url, text: p.lines.join("\n") }); }
+  if (!out.length) { const t = " " + atlasN(q) + " "; for (const e of LIBRARY.atlas.eras) if (new RegExp(" [ושהבלמ]?" + atlasN(e.name) + " ").test(t)) out.push({ title: e.name + " (המכלול, דרך האטלס של לדעת)", url: e.url, text: e.line }); }
+  return out.slice(0, 2);
+}
 const ASK_WHO = /^(?:מי\s+(?:היה|הייתה|היו)|מה\s+(?:ידוע|אתה\s+יודע|את\s+יודעת)\s+על|(?:ספר|תספר)\s+לי\s+(?:על|מי\s+היה))\s+\S/;
 const WEB_ONLY_ASK =/^(?:(?:תחפש|חפש|תבדוק|בדוק|תמצא|מצא|תסתכל)(?:\s+לי)?\s+)?(?:גם\s+)?(?:ב|ב־)?(?:ויקי|וויקי|ויקיפדיה|וויקיפדיה|רשת|אינטרנט|גוגל|ויקישיבה)[.!?\s]*$/;
@@ -673,25 +720,45 @@ function dropFalseFix(t: string): string {
   return out.replace(/[\s.!?״"…:]/g, "") ? out : AI_FIX_SELF_TEXT;
 }
+// the member's instructions (לשון ורוח, 13.12.2026, הצעה-ASK_FORMS.md, f152a90; בודק א אישר): only at the start, after a mark, or after a verb of
+// answering ("תסביר לי בקצרה"), never "בקיצור שולחן ערוך", "מה מברכים לילד" or "אני מתחיל את הסעודה" (live: an instruction the member never gave)
+const ASKR: Record<string, RegExp> = {
+  long: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:תפרט|פרט\s+לי|באריכות|בהרחבה|לעומק|בכמה\s+פסקאות|כל\s+הדעות|תסביר\s+(?:לי\s+)?(?:יותר|בפירוט)|תשובה\s+(?:ארוכה|מלאה|מפורטת)|רשימה\s+(?:ארוכה|מלאה|מפורטת))(?!\s+של(?=\s))/,
+  one_sentence: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:במשפט\s+אחד|בשורה\s+אחת)(?!\s+(?:של|מן|מתוך)(?=\s))/,
+  two_sentences: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?בשני\s+משפטים(?!\s+(?:של|שונים))/,
+  three_lines: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?בשלוש\s+שורות(?!\s+(?:של|הראשונות|האחרונות))/,
+  short: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:בקצרה|בקיצור)(?!\s*(?:ש(?:ו״?ע|ו"ע|ולחן)|הלכות|של))/,
+  points: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?ב(?:שתי|שלוש|ארבע|חמש)\s+נקודות(?!\s+(?:שונות|של)(?=\s))/,
+  list_detailed: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:כ|ב)?רשימה\s+מפורטת/,
+  list: /(?:(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:כ|ב)?רשימה(?!\s+מפורטת)|(?:^|[,:;.]\s*)כל\s+אחד\s+בשורה)/,
+  table: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:ב|כ)טבלה/,
+  only_sources: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:רק\s+)?(?:את\s+)?(?:ה)?(?:מקורות|מראי?\s+מקום)/,
+  only_names: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:רק\s+)?(?:את\s+)?(?:ה)?שמות(?!\s+של\s+ה(?:מלאכות|ספרים)\s+ולא)/,
+  no_preface: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?בלי\s+הקדמ(?:ה|ות)(?!\s+בלשון)/,
+  yes_no: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:רק\s+)?כן\s+או\s+לא(?=\s*[,:;.?!]|\s*$)/,
+  child: /כאילו\s+אני\s+(?:בן|ילד)|(?:תסביר|הסבר|תכתוב|תענה)(?:\s+(?:לי|את\s+זה))?\s+לילד/,
+  beginner: /(?:^|\s)אני\s+(?:רק\s+)?מתחיל\s+ללמוד/,
+  scholar: /(?:^|[,:;.!?]\s*|(?:^|\s)(?:תן|תכתוב|כתוב|תענה|ענה|תסביר|הסבר|תסכם|סכם|תפרט|תעשה|תביא|תגיד|תציג|תעבור|עבור|תפתח|תראה|תלמד)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+)(?:אבל\s+|רק\s+|ו)?(?:בלשון\s+הלומדים|כמו\s+לבן\s+תורה|כמו\s+לתלמיד\s+חכם)/,
+};
 // (״שלמות והוראות״, סבב 2, 30.11.2026, לפי בודק ג): the member's explicit form, length and audience, said last and exactly
 const ASK_FORMS: [RegExp, string][] = [
-  [/במשפט\s+אחד|בשורה\s+אחת/, "כתוב משפט אחד בלבד, שעונה על השאלה עצמה. בלי משפט מקור נוסף ובלי ״למעשה…״."],
-  [/בשני\s+משפטים/, "כתוב בדיוק שני משפטים."],
-  [/בשלוש\s+שורות/, "כתוב בדיוק שלוש שורות."],
-  [/ב(שתי|שלוש|ארבע|חמש)\s+נקודות/, "כתוב בדיוק $1 נקודות, כל אחת בשורה שמתחילה ב-•."],
-  [/רשימה\s+מפורטת/, "כתוב רשימה, פריט בשורה, ולכל פריט משפט או שניים של פירוט."],
-  [/רשימה(?!\s+מפורטת)|כל\s+אחד\s+בשורה/, "כתוב רשימה, פריט בשורה, בלי פסקת פתיחה."],
-  [/בטבלה/, "כתוב טבלת Markdown, עם שורת כותרות, ובלי פסקה לפניה."],
-  [/רק\s+(?:את\s+)?(?:ה)?מקורות|רק\s+מראי?\s+מקום/, "כתוב רק מראי מקום, אחד בשורה. בלי הסבר ובלי ציטוט."],
-  [/רק\s+(?:את\s+)?(?:ה)?שמות/, "כתוב רק את השמות, מופרדים בפסיקים. בלי שום מילה נוספת."],
-  [/בלי\s+הקדמ/, "המילים הראשונות הן התשובה עצמה."],
-  [/כן\s+או\s+לא/, "המילה הראשונה היא ״כן״ או ״לא״."],
-  [/כאילו\s+אני\s+(?:בן|ילד)|לילד/, "כתוב לילד: מילים פשוטות, משפטים קצרים, דוגמה אחת מהחיים. בלי מונחים."],
-  [/(?:רק\s+)?מתחיל\s+ללמוד|אני\s+מתחיל/, "כתוב למתחיל: כל מונח מוסבר במילים פשוטות בפעם הראשונה שהוא מופיע."],
-  [/בלשון\s+הלומדים|כמו\s+לבן\s+תורה|כמו\s+לתלמיד\s+חכם/, "כתוב בלשון הלומדים, בתמציתיות, בלי להסביר מונחים מוכרים."],
+  [ASKR.one_sentence, "כתוב משפט אחד בלבד, שעונה על השאלה עצמה. בלי משפט מקור נוסף ובלי ״למעשה…״."],
+  [ASKR.two_sentences, "כתוב בדיוק שני משפטים."],
+  [ASKR.three_lines, "כתוב בדיוק שלוש שורות."],
+  [ASKR.points, "כתוב בדיוק $1 נקודות, כל אחת בשורה שמתחילה ב-•."],
+  [ASKR.list_detailed, "כתוב רשימה, פריט בשורה, ולכל פריט משפט או שניים של פירוט."],
+  [ASKR.list, "כתוב רשימה, פריט בשורה, בלי פסקת פתיחה."],
+  [ASKR.table, "כתוב טבלת Markdown, עם שורת כותרות, ובלי פסקה לפניה."],
+  [ASKR.only_sources, "כתוב רק מראי מקום, אחד בשורה. בלי הסבר ובלי ציטוט."],
+  [ASKR.only_names, "כתוב רק את השמות, מופרדים בפסיקים. בלי שום מילה נוספת."],
+  [ASKR.no_preface, "המילים הראשונות הן התשובה עצמה."],
+  [ASKR.yes_no, "המילה הראשונה היא ״כן״ או ״לא״."],
+  [ASKR.child, "כתוב לילד: מילים פשוטות, משפטים קצרים, דוגמה אחת מהחיים. בלי מונחים."],
+  [ASKR.beginner, "כתוב למתחיל: כל מונח מוסבר במילים פשוטות בפעם הראשונה שהוא מופיע."],
+  [ASKR.scholar, "כתוב בלשון הלומדים, בתמציתיות, בלי להסביר מונחים מוכרים."],
 ];
 function askNote(ask: string): string {
   const t = String(ask || "");
-  const lines = ASK_FORMS.filter(([re]) => re.test(t)).map(([re, x]) => x.replace("$1", (t.match(re) || [])[1] || ""));
-  if (LONG_ASK.test(t) && !/במשפט\s+אחד|בשורה\s+אחת|בקצרה/.test(t)) lines.push("החבר ביקש בהרחבה: כמה פסקאות, מכל מה שנקרא. לא לפתוח ב״בקצרה״. מה שאין לו מקור לא נכתב כדי למלא אורך.");
+  const lines = ASK_FORMS.filter(([re]) => re.test(t)).map(([, x]) => x.replace("$1", (t.match(/ב(שתי|שלוש|ארבע|חמש)\s+נקודות/) || [])[1] || ""));
+  if (ASKR.long.test(t) && !ASKR.one_sentence.test(t) && !ASKR.short.test(t)) lines.push("החבר ביקש בהרחבה: כמה פסקאות, מכל מה שנקרא. לא לפתוח ב״בקצרה״. מה שאין לו מקור לא נכתב כדי למלא אורך.");
   return lines.length ? "הוראת החבר, גוברת על כל הוראת אורך וצורה למעלה:\n" + lines.join("\n") : "";
 }
@@ -701,16 +768,16 @@ function instructionCheck(text: string, ask: string): string | null {
   const sents = body.split(/(?<=[.?!])\s+/).filter((x) => x.trim().length > 2).length;
   const words = body.split(/\s+/).length, lines = body.split(/\n+/).filter((l) => l.trim()).length;
-  if (/במשפט\s+אחד|בשורה\s+אחת/.test(ask) && sents > 1 && lines > 1) return "משפט אחד בלבד.";
-  if (/בשני\s+משפטים/.test(ask) && sents !== 2) return "בדיוק שני משפטים.";
-  if (/בשלוש\s+שורות/.test(ask) && lines !== 3) return "בדיוק שלוש שורות.";
-  if (LONG_ASK.test(ask) && words < 90 && !/לא מצאתי/.test(body)) return "בהרחבה: כמה פסקאות, מכל מה שנקרא.";
-  if (/^בקצרה/.test(body) && LONG_ASK.test(ask)) return "בלי ״בקצרה״: החבר ביקש בהרחבה.";
-  if (/בטבלה/.test(ask) && !/^\s*\|.*\|\s*$/m.test(body)) return "טבלה.";
-  if (/כן\s+או\s+לא/.test(ask) && !/^(?:כן|לא)(?=\s|[.,!]|$)/.test(body)) return "המילה הראשונה ״כן״ או ״לא״.";
-  const pts = (ask.match(/ב(שתי|שלוש|ארבע|חמש)\s+נקודות/) || [])[1];
+  if (ASKR.one_sentence.test(ask) && sents > 1 && lines > 1) return "משפט אחד בלבד.";
+  if (ASKR.two_sentences.test(ask) && sents !== 2) return "בדיוק שני משפטים.";
+  if (ASKR.three_lines.test(ask) && lines !== 3) return "בדיוק שלוש שורות.";
+  if (ASKR.long.test(ask) && words < 90 && !/לא מצאתי/.test(body)) return "בהרחבה: כמה פסקאות, מכל מה שנקרא.";
+  if (/^בקצרה/.test(body) && ASKR.long.test(ask)) return "בלי ״בקצרה״: החבר ביקש בהרחבה.";
+  if (ASKR.table.test(ask) && !/^\s*\|.*\|\s*$/m.test(body)) return "טבלה.";
+  if (ASKR.yes_no.test(ask) && !/^(?:כן|לא)(?=\s|[.,!]|$)/.test(body)) return "המילה הראשונה ״כן״ או ״לא״.";
+  const pts = ASKR.points.test(ask) ? (ask.match(/ב(שתי|שלוש|ארבע|חמש)\s+נקודות/) || [])[1] : "";
   if (pts) { const want = ({ "שתי": 2, "שלוש": 3, "ארבע": 4, "חמש": 5 } as Record<string, number>)[pts]; const got = (body.match(/^\s*(?:[•\-*]|\d+[.)])\s/gm) || []).length;
     if (got !== want) return "בדיוק " + want + " נקודות."; }
-  if (/רק\s+(?:את\s+)?(?:ה)?שמות/.test(ask) && /[.:!?]|\s(?:הם|היא|הן|כתוב|מקור)\s/.test(body)) return "רק השמות, בלי שום מילה נוספת.";
-  if (/רק\s+(?:את\s+)?(?:ה)?מקורות|רק\s+מראי?\s+מקום/.test(ask) && body.split(/\n+/).some((l) => l.split(/\s+/).length > 12)) return "רק מראי מקום, אחד בשורה.";
+  if (ASKR.only_names.test(ask) && /[.:!?]|\s(?:הם|היא|הן|כתוב|מקור)\s/.test(body)) return "רק השמות, בלי שום מילה נוספת.";
+  if (ASKR.only_sources.test(ask) && body.split(/\n+/).some((l) => l.split(/\s+/).length > 12)) return "רק מראי מקום, אחד בשורה.";
   return null;
 }
@@ -987,5 +1054,7 @@ function verifyAgainst(text: string, mat: string): string {
     if (srcLine(l)) return l;
     // (א) a quote that is not in the reading: the nearest passage of the reading in its place, or else the quote leaves whole
-    l = l.replace(/״([^״\n]{8,})״/g, (m, q) => {
+    // (6.12.2026: the gershayim of "ר״ו" were taken for a quote mark, the "quote" ran to the next quote, and was replaced by a passage: "ר״ברורה
+    // רו א א״הואיל…", and before, "קפהיינו") a quote mark only where no letter touches it from outside
+    l = l.replace(/(?<![א-ת])״([^״\n]{8,})״(?![א-ת])/g, (m, q) => {
       if (q.split(/…|\.\.\./).map(pl).filter((p) => p.split(" ").length >= 3).every((p) => all.includes(p))) return m;
       const near = nearest(q);

```
