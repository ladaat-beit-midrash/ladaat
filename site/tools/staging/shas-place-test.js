// בדיקת המקום בגמרא כשהחבר לא כתב דף (SHAS_PLACE_BEGIN/END), ספרינט 20.12 סבב 2. מריצה את הקוד שעולה, חתוך מ-site/functions/ai/index.ts.
// הרצה: node site/tools/staging/shas-place-test.js          בלי רשת
//        node site/tools/staging/shas-place-test.js --live   ועוד: החיפוש בתלמוד של ספריא, ודף עם רש״י ותוספות מאוצריא
const fs = require("fs"), path = require("path"), { stripTypeScriptTypes } = require("module");
process.removeAllListeners("warning"); process.on("warning", () => {});
const src = fs.readFileSync(process.argv.find((a) => a.endsWith(".ts")) || path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
if (!src.includes("// SHAS_PLACE_BEGIN")) { console.log("✗ אין בקובץ הזה את תיקון המקום (לפני התיקון)"); process.exit(1); }
const strip = (s) => stripTypeScriptTypes(s, { mode: "transform" });
let n = 0, bad = 0;
const ok = (name, got, want) => { n++; const g = JSON.stringify(got), w = JSON.stringify(want), p = g === w; if (!p) bad++; console.log((p ? "✓ " : "✗ ") + name + (p ? "" : "\n    יצא:  " + g + "\n    צריך: " + w)); };
const line = (re) => src.split("\n").find((l) => re.test(l)), cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("לא נמצא בקובץ: " + a.slice(0, 60)); return src.slice(i, j); };
const code = strip([line(/^const atlasN = /), line(/^const LIBRARY: /), line(/^const BAVLI_TR/), line(/^const heNum = /), line(/^const CONCEPT_ASKW = /), line(/^const libNum = /), cut("const GEMS", ";") + ";",
  cut("// GEN_BEGIN", "// GEN_END"), cut("const REF = (() => {", "// (גמרא 3ב 2"), "let sefariaSearch: any, trustTag: any = () => '', otzBooks: any, otzCatalog: any, otzBookPath: any, Deno: any;", cut("// SHAS_PLACE_BEGIN", "// SHAS_PLACE_END")].join("\n"));
const M = new Function(code + "\nreturn { quotesInBook, shasPlaceFix, shasTerm, dafWithComm, sugyaWords, REF };")();
// as the handler does: the locator's place first
const fix = (mine, ob, op) => { const pr = M.REF.parseRef(mine) || {}; let key = "", o = ob; if (pr.key && !pr.yer) { o = pr.book; key = String(pr.key).replace(/m\d+$/, ""); } const r = M.shasPlaceFix(mine, o, op, key, String(pr.key || "")); return [r.book, r.place, r.refKey]; };
const ZV = "בריש זבחים: מאיפה הגמרא יודעת ששינוי בעלים פוסל, אם המשנה מדברת רק בשינוי קודש? מה אומרים התוספות ורש״י?", MB = "מה המחלוקת בגמרא מה זה ״מבעה״?";
ok("בריש זבחים, והמילה ״המשנה״ בשאלה: גמרא ב.", fix(ZV, "משנה זבחים", "דף ב עמוד ב"), ["זבחים", "דף ב עמוד א", "2a"]);
ok("למה המשנה בריש בבא קמא: גמרא ב.", fix("למה המשנה בריש בבא קמא מונה שור, בור, מבעה והבער בסדר הזה?", "משנה בבא קמא", "פרק א"), ["בבא קמא", "דף ב עמוד א", "2a"]);
ok("״משנה X״ עם דף מהנתב היא הגמרא", fix("מה אומרת הגמרא על שינוי בעלים?", "משנה זבחים", "דף ז עמוד ב"), ["זבחים", "דף ז עמוד ב", ""]);
ok("משנה עם פרק נשארת משנה", fix("מה כתוב במשנה ברכות פרק א משנה ב?", "משנה ברכות", "פרק א"), ["משנה ברכות", "פרק א", "p1"]);
ok("דף שהחבר כתב גובר על ״בריש״", fix("בריש פרק היה קורא, ברכות יג.: מה הגמרא רוצה?", "ברכות", "דף יג.")[2], "13a");
ok("ירושלמי בריש פסחים אינו הבבלי", M.shasPlaceFix("בירושלמי בריש פסחים: למה בודקים חמץ?", "תלמוד ירושלמי פסחים", "פרק א", ""), { book: "תלמוד ירושלמי פסחים", place: "פרק א", refKey: "" });
ok("אבות אין עליו גמרא, ונשאר משנה", M.shasPlaceFix("בריש אבות", "משנה אבות", "פרק א", "p1", "p1").book, "משנה אבות");
ok("המילים של השאלה בלי מילות השאלה", M.sugyaWords(MB), ["מבעה"]);

(async () => {
  const hits = [{ heRef: "בבא קמא ב׳ א:א׳", text: "ארבעה אבות נזיקין השור והבור והמבעה וההבער" }, { heRef: "בבא קמא ג׳ ב:י״ג", text: "מאי ״מבעה״? רב אמר: מבעה זה אדם, ושמואל אמר: מבעה זה השן." }];
  const S = (l) => async () => l;
  ok("מבעה: המקום שבו שניים חלוקים", await M.shasTerm(null, MB, "בבא קמא", S(hits)), { book: "בבא קמא", place: "דף ג עמוד ב", key: "3b" });
  ok("בלי מחלוקת בשאלה: הראשון בחיפוש", (await M.shasTerm(null, "מה זה ״מבעה״ בגמרא?", "", S(hits))).key, "2a");
  ok("מקום שאין בו המילים אינו מובא", await M.shasTerm(null, MB, "", S([{ heRef: "שבת ב׳ א:א׳", text: "יציאות השבת" }])), null);
  ok("ספר שאינו מסכת אינו מובא", await M.shasTerm(null, MB, "", S([{ heRef: "רש״י על בבא קמא ג׳ ב:י״ג", text: "מבעה זה השן" }])), null);
  const read = async (nm) => ({ "זבחים": "כל הזבחים שנזבחו", "רשי על זבחים": "שורה אחרת\nשינוי בעלים כו", "תוספות על זבחים": "" }[nm]);
  ok("דף עם המפרשים שהתבקשו; מי שלא נקרא אינו נזכר", (await M.dafWithComm("", "זבחים", "2a", ZV, read)).names, ["זבחים", "רשי על זבחים"]);
  ok("לא ביקשו מפרש: הדף לבדו, כמו קודם", await M.dafWithComm("", "זבחים", "2a", MB, read), null);
  ok("״תוספות יום טוב״ אינו התוספות", await M.dafWithComm("", "נזיר", "2a", "בריש נזיר, התוספות יום טוב הקשה", async () => "x"), null);

  // ---- the handler's own lines ----
  const H = strip("async function go() { let dbgQ = '', refKey = ''; const cqFocus = '', cqAlso: any = [], cqRef = '', cqNames: any = [], noRead = '', sq0: any = null, follow = false, pq = '', admin = null, auth = '', turns: any = [], oSys = '', sys = '', TRIAGE_NOTE = '~', b = {}, gate = {}, pkind = 'comment';"
    + "const dropFalseFix = (x: any) => x, askSubject = (x: any) => x, PROVIDERS = { gemini: async () => { W.push('כותב'); return { text: W.gem || 'לא מצאתי', tin: 1, tout: 1 }; } };"
    + "const otzPlaceKey = (_p: any, pl: any) => { const m = String(pl).match(/^דף ([א-ת]+) עמוד ([אב])/); return m ? libNum(m[1]) + (m[2] === 'ב' ? 'b' : 'a') : null; };"
    + "const otzAnswer = async (_a: any, bk: any, pl: any) => { W.push(bk + ' | ' + pl); return W.past ? { text: W.past, tin: 1, tout: 1 } : W.ans[bk + ' | ' + pl] ? { text: W.ans[bk + ' | ' + pl], tin: 1, tout: 1, mat: 'm' } : { text: 'לא מצאתי את זה ב' + bk + ', ' + pl + '.', tin: 1, tout: 1 }; };"
    + "const conceptCentral = async () => ({ material: '', links: '' }); const conceptRead = async (_a: any, x: any) => { W.push('ספרים: ' + x); return { material: W.books || '', links: 'L' }; };"
    + line(/^ {6}const ownPlace = /) + "\n" + line(/^ {6}const PLACE_RE = /) + "\nconst pr: any = REF.parseRef(mineText); let ob = W.ob, op = W.op;"
    + cut("if (!noRead) ({ book: ob, place: op, refKey } = shasPlaceFix", "if (/^לא מצאתי באוצריא ספר בשם/.test(oa.text) && ") + cut("const trG = ob.replace(", "// (ספרינט 20.12, סבב 3) the commentators on a quoted verse") + "\nreturn { oa, refKey, dbgQ }; }");
  const go = async (mineText, W) => { Object.assign(W, { push: (x) => W.log.push(x), log: [], ans: W.ans || {} }); const r = await new Function("W", "mineText", "S", code + "\nsefariaSearch = S;" + H + "\nreturn go();")(W, mineText, S(hits)); return [r.oa.text, W.log]; };
  ok("מהתחלה לסוף: הניחוש ב. לא ענה, ונקרא ג:", await go(MB, { ob: "בבא קמא", op: "דף ב עמוד א", ans: { "בבא קמא | דף ג עמוד ב": "רב אמר אדם, בדף ג:." } }), ["רב אמר אדם, בדף ג:", ["בבא קמא | דף ב עמוד א", "בבא קמא | דף ג עמוד ב"]]);
  ok("גם בש״ס אין: הספרים", (await go(MB, { ob: "בבא קמא", op: "דף ב עמוד א", books: "מקום: x", gem: "תשובה" }))[0], "תשובה\n\nמה שקראתי:\nL");
  const TN = "היכן בתניא מובאת החלוקה ל״תשובה תתאה״ ו״תשובה עילאה״?", PAST = "ב״ליקוטי אמרים״ יש נג פרקים, ואין בו פרק עה.";
  ok("פרק שהנתב המציא (תניא): הספרים, והמילים המצוטטות בתוך הספר", await go(TN, { ob: "תניא", op: "פרק עה", past: PAST, books: "מקום: x", gem: "תשובה" }), ["תשובה\n\nמה שקראתי:\nL", ["תניא | פרק עה", "ספרים: " + TN, "כותב"]]);
  const TH = [{ heRef: "לקוטי תורה, נצבים ג׳:כ״ז", text: "תשובה תתאה", url: "" }, { heRef: "תניא, חלק שלישי; אגרת התשובה ד׳:ב׳", text: "והיא תשובה תתאה", url: "" }, { heRef: "תניא, חלק ראשון; ליקוטי אמרים א׳", text: "דבר אחר", url: "" }];
  const T1 = await M.quotesInBook(null, TN, "תניא", S(TH));
  ok("המילים המצוטטות בתוך הספר שהחבר נקב, ולא בספר אחר", T1.material, "מקום: תניא, חלק שלישי; אגרת התשובה ד׳:ב׳\nוהיא תשובה תתאה");
  ok("ספר שהחבר לא נקב בשמו אינו מצמצם", (await M.quotesInBook(null, "מהי ״תשובה תתאה״?", "תניא", S(TH))).material, "");
  ok("פרק שהחבר כתב ואיננו: התשובה על מספר הפרקים נשארת", (await go("מה כתוב בתניא פרק עה?", { ob: "תניא", op: "פרק עה", past: PAST, books: "מקום: x", gem: "תשובה" }))[0], PAST);
  ok("הניחוש ענה: אין קריאה נוספת", (await go(MB, { ob: "בבא קמא", op: "דף ג עמוד ב", ans: { "בבא קמא | דף ג עמוד ב": "תשובה" } }))[1], ["בבא קמא | דף ג עמוד ב"]);
  ok("החבר כתב דף: לא מחליפים את המקום שלו", (await go("מה המחלוקת בבבא קמא דף ב. על מבעה?", { ob: "בבא קמא", op: "דף ב." }))[1], ["בבא קמא | דף ב."]);
  ok("״דף ב..״ נעשה ״דף ב.״", (await go("מה המחלוקת בבבא קמא דף ב. על מבעה?", { ob: "בבא קמא", op: "דף ב." }))[0], "לא מצאתי את זה בבבא קמא, דף ב.");

  if (process.argv.includes("--live")) {
    const sef = async (_a, q, size, p) => { const r = await fetch("https://www.sefaria.org/api/search-wrapper", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" },
      body: JSON.stringify({ query: q, type: "text", field: "naive_lemmatizer", size: size * 3, slop: 10, source_proj: true, filters: [p], filter_fields: ["path"] }) }); const j = await r.json().catch(() => null), seen = new Set(); if (!j?.hits) console.log("  ספריא: " + r.status);
      return (j?.hits?.hits || []).map((x) => ({ heRef: x._source.heRef, text: String(x._source.exact || x._source.naive_lemmatizer || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").slice(0, 400) })).filter((x) => !seen.has(x.heRef) && seen.add(x.heRef)).slice(0, size); };
    ok("ספריא: מבעה → ב״ק ג:", await M.shasTerm(null, MB, "בבא קמא", sef), { book: "בבא קמא", place: "דף ג עמוד ב", key: "3b" });
    for (const q of ["במה נחלקו בגמרא ב״אין קנין לגוי״?", "מה המחלוקת בגמרא על ״ברירה״?", "מי חולק בגמרא על ״שליחות לדבר עבירה״?"]) { await new Promise((r) => setTimeout(r, 1200)); console.log("  " + q + " → " + JSON.stringify(await M.shasTerm(null, q, "", sef))); }
    const sefAll = async (_a, q, size) => { const r = await fetch("https://www.sefaria.org/api/search-wrapper", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" },
      body: JSON.stringify({ query: q, type: "text", field: "naive_lemmatizer", size: size * 3, slop: 10, source_proj: true }) }); const j = await r.json().catch(() => null), seen = new Set(); if (!j?.hits) console.log("  ספריא: " + r.status);
      return (j?.hits?.hits || []).filter((x) => !seen.has(x._source.ref) && seen.add(x._source.ref)).slice(0, size).map((x) => ({ heRef: x._source.heRef, url: "", text: String(x._source.exact || x._source.naive_lemmatizer || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 400) })); };
    const tn = (await M.quotesInBook(null, TN, "תניא", sefAll)).material; ok("ספריא: ״תשובה תתאה״ בתניא → אגרת התשובה", /^מקום: תניא.*אגרת התשובה/m.test(tn), true); console.log(tn.split("\n").filter((x) => x.startsWith("מקום")).map((x) => "  " + x).join("\n"));
    const R = "https://raw.githubusercontent.com/Sivan22/otzaria-library/d1106d9a66528dc3e39cf1ea0732782927d9f678/", P = { "זבחים": "סדר קדשים/זבחים", "רשי על זבחים": "ראשונים/רשי/סדר קדשים/רשי על זבחים", "תוספות על זבחים": "ראשונים/תוספות/סדר קדשים/תוספות על זבחים" };
    const otz = async (nm) => { const t = await (await fetch(R + ("אוצריא/תלמוד בבלי/" + P[nm] + ".txt").split("/").map(encodeURIComponent).join("/"))).text(); return (t.split(/<h2>דף ב\.<\/h2>/)[1] || "").split("<h2>")[0].replace(/<[^>]+>/g, "").replace(/\n{2,}/g, "\n"); };
    const d = await M.dafWithComm("", "זבחים", "2a", ZV, otz);
    ok("אוצריא: זבחים ב. עם רש״י ותוספות", d?.names, ["זבחים", "רשי על זבחים", "תוספות על זבחים"]);
    ok("ובתוספות שנקראו: ״לשם ששה דברים״ (המפתח שבמאגר)", /לשם ששה דברים/.test(d?.mat.split("[תוספות")[1] || ""), true); console.log("  אורך החומר: " + d?.mat.length);
  }
  console.log("\n" + (n - bad) + " מתוך " + n); process.exitCode = bad ? 1 : 0;
})();
