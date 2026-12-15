Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/functions/ai/index.ts b/site/functions/ai/index.ts
index 877746b..f4fad81 100644
--- a/site/functions/ai/index.ts
+++ b/site/functions/ai/index.ts
@@ -4258,4 +4612,39 @@ async function mbOn(admin: any, saRef: string): Promise<{ ref: string; heRef: st
 // the whole sif and the Mishnah Berurah on it; only when it brought nothing, Sefaria's wider search. The answer only from what was read: the ruling,
 // a quote of it that must be found in what was read, and the place. Nothing that answers the question itself: HALACHA_NONE. Never from memory
+// the right part of a sif with opposite cases (הלכה, 13.12.2026; the code of משרד\עוזר-AI\הלכה\חלק-נכון-בדיקה.js, 34/34 questions and 6/6 answers):
+// the member's case by the sif's own table (LIBRARY.halCases); exactly one case matches, or no decision is made
+const halP = (x: string) => String(x || "").replace(/<[^>]+>/g, " ").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/\s+/g, " ").trim();
+function pickCase(q: string, ref: string): { cases: { id: string; when: string; clause: string; verdict: string }[]; c: { id: string; when: string; clause: string; verdict: string } } | null {
+  const sif = LIBRARY.halCases.find((x) => x.ref === ref); if (!sif) return null;
+  const hit = sif.cases.filter((c) => { try { return new RegExp(c.when).test(halP(q)); } catch { return false; } });
+  return hit.length === 1 ? { cases: sif.cases, c: hit[0] } : null;
+}
+function checkAnswer(answer: string, ref: string, q: string): { ok: boolean; why: string } {
+  const k = pickCase(q, ref); if (!k) return { ok: true, why: "אין הכרעה" };
+  const a = halP(answer);
+  const other = k.cases.filter((c) => c.id !== k.c.id).find((c) => a.includes(halP(c.clause)) && !a.includes(halP(k.c.clause)));
+  if (other) return { ok: false, why: "ציטוט של מקרה אחר: " + other.id };
+  const first = halP(answer.split(/[.״\n]/)[0]);
+  const vNeg = /^(?:לא|אין|אינו|אסור)/.test(halP(k.c.verdict)), aNeg = /(?:^|\s)(?:לא|אין|אינו|אינך|אינה)(?=\s)/.test(" " + first + " ");
+  if (vNeg !== aNeg && /יצא|חוזר|מחזירין|מברך/.test(first)) return { ok: false, why: "פסק הפוך: " + first.slice(0, 40) + " / " + k.c.verdict };
+  return { ok: true, why: k.c.id };
+}
+// the sif of a practical question, by the halacha's own rules (הלכה, 13.12.2026; הלכה-ניתוב-בדיקה.js): every condition of a rule on the member's
+// words, none of its "not"; the rule with the most conditions wins, and a tie routes nothing. "אוח:188:6" → Shulchan Arukh, Orach Chayim 188:6
+function routeHalacha(q: string): string | null {
+  // the punctuation out too (הלכה, df6060b: "…דילגתי על רצה, הבנתי…" failed on the comma)
+  const t = String(q || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " ").trim();
+  let best: { n: number; place: string } | null = null, tie = false;
+  for (const r of LIBRARY.halRoutes) {
+    let ok = false;
+    try { ok = r.all.every((x) => new RegExp(x).test(t)) && !r.not.some((x) => new RegExp(x).test(t)); } catch { ok = false; }
+    if (!ok) continue;
+    const n = r.all.length;
+    if (!best || n > best.n) { best = { n, place: r.place }; tie = false; } else if (n === best.n && r.place !== best.place) tie = true;
+  }
+  return best && !tie ? best.place : null;
+}
+const HAL_PART: Record<string, [string, string]> = { "אוח": ["Orach Chayim", "אורח חיים"], "יוד": ["Yoreh De'ah", "יורה דעה"], "אהע": ["Even HaEzer", "אבן העזר"], "חומ": ["Choshen Mishpat", "חושן משפט"] };
+const heNum = (n: number): string => { let o = ""; for (const [v, ch] of [[400, "ת"], [300, "ש"], [200, "ר"], [100, "ק"], [90, "צ"], [80, "פ"], [70, "ע"], [60, "ס"], [50, "נ"], [40, "מ"], [30, "ל"], [20, "כ"], [10, "י"], [9, "ט"], [8, "ח"], [7, "ז"], [6, "ו"], [5, "ה"], [4, "ד"], [3, "ג"], [2, "ב"], [1, "א"]] as [number, string][]) while (n >= v) { if (n === 15) { o += "טו"; n = 0; break; } if (n === 16) { o += "טז"; n = 0; break; } o += ch; n -= v; } return o.length > 1 ? o.slice(0, -1) + "״" + o.slice(-1) : o + "׳"; };
 async function halachaAnswer(admin: any, q0: string, mine: string, turns: Turn[], sys: string, opts: any, hint: { sa?: string[]; part?: string } = {}): Promise<{ text: string; tin: number; tout: number; mat?: string }> {
   const none = { text: HALACHA_NONE, tin: 0, tout: 0 };
@@ -4297,6 +4686,18 @@ async function halachaAnswer(admin: any, q0: string, mine: string, turns: Turn[]
     return n;
   };
-  const saTop = saHits.map((x) => ({ ...x, n: x.n + coreS.filter((w) => plainH(x.text).includes(w)).length + caseScore(x.text) })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 2);
+  let saTop = saHits.map((x) => ({ ...x, n: x.n + coreS.filter((w) => plainH(x.text).includes(w)).length + caseScore(x.text) })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 2);
   const saRead: { ref: string; heRef: string; text: string; url: string; hal?: boolean }[] = [];
+  // the sif the halacha's rules route to is read first, whatever the search found (הלכה, 13.12.2026: 2 and 32 were "not found" with the search alone)
+  const routedPlace = routeHalacha(mine);
+  if (routedPlace) {
+    const [pc, si, sf] = routedPlace.split(":"), pt = HAL_PART[pc];
+    if (pt && +si && +sf) {
+      const ref = "Shulchan Arukh, " + pt[0] + " " + si + ":" + sf;
+      console.log("DBGHAL routed " + ref);
+      saTop = [{ ref, heRef: "שולחן ערוך, " + pt[1] + " " + heNum(+si) + ":" + heNum(+sf), text: "", url: "https://www.sefaria.org/" + encodeURIComponent(ref.replace(/ /g, "_")).replace(/%3A/g, ":").replace(/%2C/g, ","), n: 99 },
+      ];
+      // (בודק א, 22 on 194: the search's רצד:ג came beside the routed רצד:א, and the answer stood on it) the routed sif is read alone
+    }
+  }
   if (saTop.length) {
     const [texts, mb] = await Promise.all([Promise.all(saTop.map((x) => sefariaPlace(admin, x.ref).catch(() => ""))), mbOn(admin, saTop[0].ref).catch(() => [])]);
@@ -4333,4 +4734,7 @@ async function halachaAnswer(admin: any, q0: string, mine: string, turns: Turn[]
   if (!read.length) return none;
   const mat = read.map((x) => "<source name=\"ספריא\" place=\"" + x.heRef.replace(/"/g, "״") + "\">\n" + x.text + "\n</source>").join("\n");
+  const sifRef = saRead.find((x) => /^Shulchan Arukh,/.test(x.ref))?.ref || "";
+  const myCase = sifRef ? pickCase(mine, sifRef) : null;
+  const caseNote = myCase ? "\n\nהמקרה של החבר בסעיף הזה הוא: ״" + myCase.c.clause + "״. צטט מהפסוקית הזו בלבד, והדין הוא: " + myCase.c.verdict + "." : "";
   const halSys = sys + "\n\n" +
     "<task>לפניך לשון מספרי הלכה שנמצאו לשאלת החבר. הראשונים הם השולחן ערוך, והמשנה ברורה עליו. ענה רק מתוך הלשון הזו.</task>\n<rules>\n" +
@@ -4339,6 +4743,9 @@ async function halachaAnswer(admin: any, q0: string, mine: string, turns: Turn[]
     "2. המשפט הראשון: הדין, במילים פשוטות. מיד אחריו לשון המקור במרכאות ״…״, עד 20 מילים, מועתקת כמו שהיא, והמקום בסוגריים כפי שהוא כתוב ב-place.\n" +
     "3. כשיש במקור חילוק (נזכר לפני או אחרי, עקר רגליו או לא, ביום או בלילה, ספק או ודאי), כתוב כל צד בשורה קצרה משלו.\n" +
-    "4. ״הגה״ בתוך סעיף שנקרא היא דברי הרמ״א, והיא תמיד נכנסת לתשובה כשהיא מוסיפה, מסייגת או חולקת: ״והרמ״א כתב: ״…״ (המקום)״. כשהרמ״א חולק על המחבר, כתוב את שתי הדעות, ובסוף: ״ספרדים נוהגים כמחבר, ואשכנזים כרמ״א״. כשהמשנה ברורה מוסיף, משפט אחד: ״במשנה ברורה: …״, עם המקום.\n" +
+    "0. התשובה מתחילה בפסק עצמו, במילה הראשונה, בלי כותרת ובלי שם של נושא לפניו (״עיוות המטבע…״, כנות ואימות 27).\n" +
+    "4. ״הגה״ בתוך סעיף שנקרא היא דברי הרמ״א, והיא תמיד נכנסת לתשובה כשהיא מוסיפה, מסייגת או חולקת: ״והרמ״א כתב: ״…״ (המקום)״. כשהרמ״א חולק על המחבר, כתוב את שתי הדעות, ובסוף: ״ספרדים נוהגים כמחבר, ואשכנזים כרמ״א״ (ההגה היא הפסק לאשכנזים, לעולם לא להפך; ובלי הגה שנקראה, אל תכתוב מה נוהגים אשכנזים). כשהמשנה ברורה מוסיף, משפט אחד: ״במשנה ברורה: …״, עם המקום.\n" +
     "5. ערוך השולחן, קיצור שולחן ערוך ופניני הלכה, רק כשאין כאן שולחן ערוך שעונה על השאלה.\n" +
+    // (בודק א, 13.12.2026, מהמוח-התורני א.4; מקרים: או״ח לט:ד, נה:כ, פט:ה, תקכז)
+    "5א. כשבסעיף דין סתם, ואחריו ״ויש אומרים״, ההלכה כסתם, ולאשכנזים כהגה של הרמ״א כשהיא מכריעה. כתוב את הפסק, ואחריו בקצרה את הדעה השנייה. ״יש בזה שתי דעות״ בלי פסק, רק כשכתוב ״יש אומרים… ויש אומרים…״, או כשהמשנה ברורה כותב במפורש שלא הוכרע.\n" +
     "6. אם אף מקור כאן לא עוסק באותו מקרה, החזר רק את המילים ״לא מצאתי״.\n</rules>\n" +
     // the example was read in the Shulchan Arukh, Orach Chayim 422:1, on Sefaria (the halacha worker, 30.11.2026)
@@ -4346,5 +4753,5 @@ async function halachaAnswer(admin: any, q0: string, mine: string, turns: Turn[]
     "בשחרית ובמנחה כן חוזרים: נזכר לפני שסיים, חוזר לרצה; סיים את התפילה, חוזר לראש.</example>\n" +
     // (הלכה 15: read in רו:א on Sefaria by the halacha worker)
-    "<example>שאלה: בירכתי בורא פרי האדמה על תפוח. יצאתי?\nתשובה: יצאת. ״בירך על פירות האילן בורא פרי האדמה יצא״ (שולחן ערוך, אורח חיים ר״ו:א׳). ההפך, בורא פרי העץ על פרי האדמה, לא יוצאים.</example>\n\n<sources>\n" + mat + "\n</sources>";
+    "<example>שאלה: בירכתי בורא פרי האדמה על תפוח. יצאתי?\nתשובה: יצאת. ״בירך על פירות האילן בורא פרי האדמה יצא״ (שולחן ערוך, אורח חיים ר״ו:א׳). ההפך, בורא פרי העץ על פרי האדמה, לא יוצאים.</example>\n\n<sources>\n" + mat + "\n</sources>" + caseNote;
   const r = await PROVIDERS.gemini([{ role: "user", content: "השאלה: " + mine }], halSys, false, opts);
   let t = dropFalseFix(String(r.text || "").trim());
@@ -4373,5 +4780,5 @@ async function halachaAnswer(admin: any, q0: string, mine: string, turns: Turn[]
   const all = flat(mat);
   const inMat = (q: string) => q.split(/…|\.\.\./).map(flat).filter((p) => p.split(" ").length >= 3).every((p) => all.includes(p));
-  const quotes = [...t.matchAll(/״([^״]{8,})״/g)].map((m) => m[1]);
+  const quotes = [...t.matchAll(/(?<![א-ת])״([^״\n]{8,})״(?![א-ת])/g)].map((m) => m[1]);   // no gershayim of "ר״ו" as a quote mark
   if (!quotes.some(inMat)) { console.log("DBGHAL no quote in the reading: " + quotes.length); return { text: HALACHA_NONE, tin: r.tin, tout: r.tout }; }
   // the verdict must be the one of the quoted half (הלכה 15, 30.11.2026, live 177: "לא יצאת" from the other half of רו:א)
@@ -4381,4 +4788,50 @@ async function halachaAnswer(admin: any, q0: string, mine: string, turns: Turn[]
   const vq = flat(q0q).match(VERD)?.[1], va = flat(t.split(/[.״]/)[0]).match(VERD)?.[1];
   if (vq && va && negV(vq) !== negV(va)) { console.log("DBGHAL verdict flips the quote: " + va + " / " + vq); return { text: HALACHA_NONE, tin: r.tin, tout: r.tout }; }
+  if (sifRef) { const ca = checkAnswer(t, sifRef, mine); if (!ca.ok) { console.log("DBGHAL case: " + ca.why); return { text: HALACHA_NONE, tin: r.tin, tout: r.tout }; } }
+  // (בודק א, 13.12.2026, 22 on 192) a quote from the middle of a sif whose opening names a case the member did not ask (a day, a time, a meal of
+  // the same family as his, "תשעה באב" in a question on מוצאי שבת): that sif is another case, and the answer does not stand on it
+  {
+    const wordIn = (str: string, w: string) => new RegExp("(?:^|\\s)[ובלהמש]{0,2}" + plainH(w) + "(?=\\s|$)").test(str);
+    const askedF = flat(q0 + " " + mine);
+    for (const x of read.filter((y) => /^Shulchan Arukh,/.test(y.ref))) {
+      const st = flat(x.text), qq = quotes.filter(inMat).map((q) => flat(q.split(/…|\.\.\./)[0])).find((q) => q && st.includes(q));
+      if (!qq) continue;
+      const pos = st.indexOf(qq); if (pos < 15) continue;
+      const opening = st.slice(0, Math.min(pos, 80));
+      const other = FAMILIES.flat().flat().find((w) => wordIn(opening, w) && !wordIn(askedF, w) && !wordIn(qq, w));
+      if (other) { console.log("DBGHAL quote from a sif of another case: " + x.ref + " (" + other + ")"); return { text: HALACHA_NONE, tin: r.tin, tout: r.tout }; }
+    }
+  }
+  // (בודק א, 13.12.2026, הלכה 32 on 194, a red line: "אשכנזים נוהגים כמחבר", reversed) a sentence on the custom of Ashkenaz or Sefarad leaves when it
+  // is reversed (Ashkenaz as the מחבר, Sefarad as the רמ״א), or when no הגה was read at all, so nothing says what Ashkenaz holds
+  {
+    const anyHaga = read.some((x) => /^Shulchan Arukh,/.test(x.ref) && /(?:^|\s)הגה(?=[\s:])/.test(plainH(x.text)));
+    t = t.split("\n").map((l) => l.split(/(?<=[.!?])\s+/).filter((sen) => {
+      const f = plainH(sen);
+      if (!/(?:אשכנז|ספרד)/.test(f) || !/(?:נוהג|נהג|פוסק|הולכ|מנהג)/.test(f)) return true;
+      const rev = /אשכנז\S*(?:\s+(?!ו?כ)(?![^\s]*(?:ספרד|אשכנז))\S+){0,4}\s+ו?כ(?:מחבר|שולחן ערוך|שוע|בית יוסף)/.test(f) || /ספרד\S*(?:\s+(?!ו?כ)(?![^\s]*(?:ספרד|אשכנז))\S+){0,4}\s+ו?כ(?:רמא|הרמא)/.test(f);
+      const noBase = !anyHaga && /אשכנז/.test(f);
+      if (rev || noBase) { console.log("DBGHAL custom sentence out: " + (rev ? "reversed" : "no הגה read")); return false; }
+      return true;
+    }).join(" ")).join("\n");
+  }
+  // a first line of six words at most, with no stop and no verb of an answer, before the body ("בירור עמוק בשיטת הפסיקה", בודק א ולשון ורוח, 32)
+  { const ls = t.split("\n"); if (ls.length > 1 && ls[0].trim() && ls[0].trim().split(/\s+/).length <= 6 && !/[.!?:״"]/.test(ls[0]) && !/(?:^|\s)[ובש]?(?:חוזר|חוזרת|חוזרים|לחזור|יצא|יצאת|יצאה|יוצא|יוצאים|מברך|מברכת|מברכים|לברך|יברך|צריך|צריכה|צריכים|אסור|אסורה|מותר|מותרת|אינו|אינה|אינך|אין|חייב|חייבת|פטור|פטורה|כן|לא|נכון|עליך|אתה|רשאי|יכול|נוהגים|ההלכה|הדין|זמן|נמשך|מקיים)(?=\s|$)/.test(ls[0]) && ls.slice(1).join(" ").trim().length > 20) { console.log("DBGHAL heading out: " + ls[0].trim().slice(0, 40)); t = ls.slice(1).join("\n").replace(/^\s+/, ""); } }
+  // a sentence that is only a book and a place ("במשנה ברורה קס״ז:מ״ז.", בודק א, 20): it leaves
+  t = t.split("\n").map((l) => l.split(/(?<=[.!?])\s+/).filter((sen) => !/^\s*(?:ו?ב?(?:משנה ברורה|שולחן ערוך|ביאור הלכה|רמ״א|הרמ״א)[,\s]*)(?:[א-ת]{1,4}[״׳]?[א-ת]?[:\s,]*){1,3}\.?\s*$/.test(sen)).join(" ")).join("\n");
+  // (הלכה, כללי-פסיקה.md, בודק א, 13.12.2026) a sif that rules first, without a name, and brings "ויש אומרים" after it, and no הגה: an answer
+  // whose quote is all from the "ויש אומרים" part rules by the second view; one more writing, told that the plain ruling is the halacha
+  {
+    const sifText = flat(saRead.find((x) => x.ref === sifRef)?.text || "");
+    const ya = sifText.search(/(?:^|\s)(?:ויש אומרים|ויא)(?=\s)/);
+    const quotedHere = quotes.filter(inMat).map((q) => flat(q.split(/…|\.\.\./)[0])).filter((q) => q && sifText.includes(q));
+    if (sifRef && ya > 20 && !/(?:^|\s)הגה(?=\s)/.test(sifText) && quotedHere.length && quotedHere.every((q) => sifText.indexOf(q) > ya)) {
+      console.log("DBGHAL ruled by the יש אומרים part, once more");
+      const r3 = await PROVIDERS.gemini([{ role: "user", content: "השאלה: " + mine }], halSys + "\n\nבסעיף הזה הדין הסתום הוא ההלכה, ו״ויש אומרים״ שאחריו הוא הדעה השנייה. כתוב את הסתם כפסק, ואחריו בקצרה את הדעה השנייה.", false, opts).catch(() => null);
+      const t3 = r3 ? dropFalseFix(String(r3.text || "").trim()) : "";
+      if (r3) { r.tin += r3.tin; r.tout += r3.tout; }
+      if (t3 && !/^לא מצאתי/.test(t3) && [...t3.matchAll(/(?<![א-ת])״([^״\n]{8,})״(?![א-ת])/g)].some((m) => inMat(m[1]))) t = t3;
+    }
+  }
   // the source the verified quote stands in must be about the question: two of its distinctive words (״הלכה״ 7, 30.11.2026: a ruling on
   // "מעין שלוש" was dressed on Grace after Meals; one on Tisha B'Av on Havdalah)

```
