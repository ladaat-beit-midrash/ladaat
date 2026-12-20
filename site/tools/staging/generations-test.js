// בדיקת סדר הדורות (GEN_BEGIN/END) ותוויות העמוד (amudFix), ספרינט 20.12, גמרא ומשנה. מריצה את הקוד שעולה, חתוך מ-site/functions/ai/index.ts.
// הרצה: node site/tools/staging/generations-test.js          בלי רשת, שניות ספורות
//        node site/tools/staging/generations-test.js --live   ועוד: genSugya מול ספריא האמיתית (שלוש קריאות)
const fs = require("fs"), path = require("path"), { stripTypeScriptTypes } = require("module");
const src = fs.readFileSync(process.argv.find((a) => a.endsWith(".ts")) || path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
const strip = (s) => { const w = process.emitWarning; process.emitWarning = () => {}; try { return stripTypeScriptTypes(s, { mode: "transform" }); } finally { process.emitWarning = w; } };
let bad = 0, n = 0;
const ok = (name, got, want) => { n++; const g = JSON.stringify(got), w = JSON.stringify(want), p = g === w; if (!p) bad++; console.log((p ? "✓ " : "✗ ") + name + (p ? "" : "\n    יצא:  " + g + "\n    צריך: " + w)); };
strip(src); ok("index.ts נקרא כקובץ TypeScript תקין", true, true);   // a syntax error throws here
if (!src.includes("// GEN_BEGIN")) { console.log("✗ אין בקובץ הזה עוזר דורות (לפני התיקון)"); process.exit(1); }
const line = (re) => src.split("\n").find((l) => re.test(l));
const fn = (head) => { const i = src.indexOf(head); return src.slice(i, src.indexOf("\n}\n", i) + 3); };
const code = strip([line(/^const atlasN = /), line(/^const LIBRARY: /), line(/^const BAVLI_TR/), line(/^const heNum = /), line(/^const CONCEPT_ASKW = /),
  src.slice(src.indexOf("// GEN_BEGIN"), src.indexOf("// GEN_END")), "let sefariaSearch: any;", fn("function sugyaWords("), fn("async function genSugya(")].join("\n"));
const M = new Function(code + "\nreturn { genOf, genPick, genNote, amudFix, genSugya: (f, q, p) => { sefariaSearch = f; return genSugya(null, q, p); } };")();
const gen = (s) => M.genOf(s).gen, H = (...a) => a.map((heRef) => ({ heRef })), R = (x) => x.hits.map((h) => h.heRef);

// ---- the generation of a title, in the forms Sefaria writes ----
for (const [t, want] of [
  ["רשימות שיעורים על בבא מציעא כ״א ב:ג׳", "חדש"], ["קהתי על משנה בבא מציעא ב׳:א׳:א׳", "חדש"], ["קובץ יסודות וחקירות, יאוש שלא מדעת", "חדש"],
  ["רש\"י על בבא מציעא כ״א ב:א׳:א׳", "ראשונים"], ["רי\"ף בבא מציעא י״ב א:ו׳", "ראשונים"], ["חידושי רמב\"ן על בבא מציעא כ״א א:א׳", "ראשונים"],
  ["פסקי הרא\"ש על בבא מציעא ב׳:ב׳:א׳", "ראשונים"], ["רבינו חננאל על מסכת בבא מציעא כ״א ב:ב׳", "ראשונים"],
  ["פני יהושע על בבא מציעא כ״א א:ד׳", "אחרונים"], ["חדושי הלכות על בבא מציעא כ״ו א:ב׳", "אחרונים"],
  ["קצות החושן על שולחן ערוך חושן משפט רנ״ט:א׳:ג׳", "אחרונים"],   // by his years in the atlas
  ["תוספות יום טוב על משנה ברכות א׳:א׳", "אחרונים"], ["תוספות על ברכות ב׳ א", "ראשונים"],   // the longer name wins
  ["בבא מציעא כ״א ב:א׳", "אמוראים"], ["משנה ברכות א׳:ב׳", "תנאים"],
  ["שבת הארץ, מבוא", gen("שבת הארץ, מבוא") === "אמוראים" ? "לא מסכת שבת" : gen("שבת הארץ, מבוא")],   // not the tractate
  ["ספר שלא היה ולא נברא ג׳:א׳", ""], ["המידות לחקר ההלכה, חלק ב, יג; שלילה והעדר נ״ג:א׳", ""],   // unknown is never guessed
]) ok("דור: " + t + " → " + (want || "לא ידוע"), gen(t), want);

// ---- what goes to the writer ----
const Q = "מה המחלוקת של אביי ורבא ביאוש שלא מדעת?";
const HITS = H("רשימות שיעורים על בבא מציעא כ״א ב:ג׳", "פני יהושע על בבא מציעא כ״א א:ד׳", "המידות לחקר ההלכה, חלק ב, יג", "רשב״א על בבא מציעא כ״א א:ב׳", "רש\"י על בבא מציעא כ״א ב:א׳", "בבא מציעא כ״א ב:א׳");
ok("מחלוקת: בלי ״רשימות שיעורים״, לפי סדר הדורות, והלא ידוע בסוף", R(M.genPick(HITS, Q, 5)), ["בבא מציעא כ״א ב:א׳", "רש\"י על בבא מציעא כ״א ב:א׳", "רשב״א על בבא מציעא כ״א א:ב׳", "פני יהושע על בבא מציעא כ״א א:ד׳", "המידות לחקר ההלכה, חלק ב, יג"]);
ok("שאלה שאינה מחלוקת: הסדר של החיפוש נשאר, רק הספר החדש יוצא", R(M.genPick(HITS, "מהו יאוש שלא מדעת", 2)), ["פני יהושע על בבא מציעא כ״א א:ד׳", "המידות לחקר ההלכה, חלק ב, יג"]);
ok("ספר חדש שהחבר ביקש בשמו נשאר, וראשון", R(M.genPick(HITS, "מה כתוב ברשימות שיעורים על מחלוקת אביי ורבא ביאוש?", 5))[0], "רשימות שיעורים על בבא מציעא כ״א ב:ג׳");
ok("רק ספר חדש נמצא: נאמר מה נקרא", M.genPick(H("רשימות שיעורים על קידושין נ״ב א:ד׳", "רשימות שיעורים על בבא מציעא כ״א ב:ג׳"), Q, 5).modern, ["רשימות שיעורים"]);
ok("רשימה ריקה נשארת ריקה", M.genPick([], Q, 5), { hits: [], modern: [] });
const note = M.genNote(["רש\"י על בבא מציעא כ״א ב", "המידות לחקר ההלכה, חלק ב", "פני יהושע על בבא מציעא כ״א א"]);
ok("ההנחיה לכותב: סדר הדורות, והלא ידוע אינו ״שיטה״", [/ראשונים: רש"י; אחרונים: פני יהושע/.test(note), /המידות לחקר ההלכה: .*אל תקרא לו ״שיטה״/.test(note)], [true, true]);

// ---- the side of the daf ----
const FOOT = (p) => "\n\n(מתוך ספריית אוצריא: שבת, " + p + ")", B = "מַאי חֲנוּכָּה דתנו רבנן בכ״ה בכסליו יומי דחנוכה תמניא אינון", A = "ואמר רבא פתילות ושמנים שאמרו חכמים אין מדליקין בהן";
const BOTH = "[עמוד א]\n" + A + "\n[עמוד ב]\n" + B;
ok("נקרא כא:, והנתב כתב כא.: התווית כא:", M.amudFix("הגמרא שואלת ״מאי חנוכה דתנו רבנן״." + FOOT("דף כא."), B, "21b"), "הגמרא שואלת ״מאי חנוכה דתנו רבנן״." + FOOT("דף כא:"));
ok("שני העמודים נקראו, הציטוט מעמוד ב", M.amudFix("בשבת דף כא. ״מאי חנוכה דתנו רבנן״." + FOOT("דף כא"), BOTH, "21"), "בשבת דף כא: ״מאי חנוכה דתנו רבנן״." + FOOT("דף כא:"));
ok("שני העמודים, ציטוט מכל אחד: כל שורה בעמוד שלה, והתווית בלי עמוד", M.amudFix("דף כ״א ע״ב: ״פתילות ושמנים שאמרו״\nדף כא עמוד א: ״יומי דחנוכה תמניא״" + FOOT("דף כא."), BOTH, "21"), "דף כ״א ע״א: ״פתילות ושמנים שאמרו״\nדף כא עמוד ב: ״יומי דחנוכה תמניא״" + FOOT("דף כא"));
ok("כא. שנכון נשאר", M.amudFix("״פתילות ושמנים שאמרו״ (שבת כא.)" + FOOT("דף כא עמוד א"), A, "21a"), "״פתילות ושמנים שאמרו״ (שבת כא.)" + FOOT("דף כא."));
ok("דף אחר אינו משתנה", M.amudFix("כמו בדף כב. ״מאי חנוכה דתנו רבנן״" + FOOT("21b"), B, "21b"), "כמו בדף כב. ״מאי חנוכה דתנו רבנן״" + FOOT("דף כא:"));
ok("ציטוט שלא נקרא אינו קובע עמוד", M.amudFix("דף כא. ״דבר שאינו כתוב שם״" + FOOT("דף כא"), BOTH, "21"), "דף כא. ״דבר שאינו כתוב שם״" + FOOT("דף כא"));
ok("משנה (פרק) אינה דף", M.amudFix("x" + "\n\n(מתוך ספריית אוצריא: משנה ברכות, פרק א)", "y", "p1"), "x\n\n(מתוך ספריית אוצריא: משנה ברכות, פרק א)");

(async () => {
  // ---- the dispute's own search ----
  const T = "איתמר יאוש שלא מדעת אביי אמר לא הוי יאוש ורבא אמר הוי יאוש";
  const hit = (heRef, text = T) => ({ ref: heRef, heRef, text, url: "" });
  const stub = async (_a, q, _n, p) => /Rishonim/.test(p) ? [hit("תוספות על סוכה ל׳ ב:ב׳:א׳"), hit("רשב״א על בבא מציעא כ״א ב:ב׳"), hit("רשב״א על בבא מציעא כ״ו ב:ד׳"), hit("רש\"י על בבא מציעא כ״א ב:א׳:א׳"), hit("מאירי על בבא מציעא כ״א א:ב׳", "דברים אחרים לגמרי")]
    : [hit("פני יהושע על גיטין י״א ב:י״ז"), hit("גליון הש\"ס על בבא מציעא כ״א ב:א׳")];
  ok("genSugya: אחד מכל מפרש, מי שעל הדף קודם, ומה שאינו מדבר בעניין יוצא", (await M.genSugya(stub, Q, "בבא מציעא כ״א ב")).map((x) => x.heRef), ["רש\"י על בבא מציעא כ״א ב:א׳:א׳", "תוספות על סוכה ל׳ ב:ב׳:א׳", "רשב״א על בבא מציעא כ״א ב:ב׳", "גליון הש\"ס על בבא מציעא כ״א ב:א׳"]);
  // ---- the wiring itself, cut from the concept branch and the library branch, so a name out of scope or a wrong order fails here ----
  const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
  const cB = cut("const s2 = askSubject(mineText), none0", "if (cr.material) {"), aB = cut("if (oa.mat) {\n          const fm", "// (גמרא ומשנה, 13.12.2026) on the Talmud");
  const link = (he) => "• [ספריא: " + he + "](u) · אמינות גבוהה", res = (...a) => ({ refs: a, modern: [], material: a.map((x) => "מקום: " + x + "\nלשון").join("\n\n"), links: a.map(link).join("\n") });
  const run = async (mineText, cc, cs) => new Function("stub", "mineText", "cc0", "cs0", code + strip("async function go() { const admin = null, auth = '', two: any = null, quoteAsk = false, readTwoSides: any = null; let dbgQ = mineText; sefariaSearch = stub; const askSubject = (x) => x, trustTag = () => '', wait = (ms) => new Promise(() => {}), conceptCentral = async () => cc0, conceptRead = async () => cs0;" + cB + "\nreturn { cr, onlyModern, refs: refsOf(cr.links) }; }") + "\nreturn go();")(stub, mineText, cc, cs);
  const central = { material: "מקום: בבא מציעא כ״א ב\nלשון", links: link("בבא מציעא כ״א ב") }, none = { material: "", links: "" };
  const r1 = await run(Q, central, res("רשימות שיעורים על בבא מציעא כ״א ב:ג׳"));
  ok("הנתיב: המקום המרכזי, ואחריו ראשונים ואחרונים בסדר, בלי הספר החדש", [r1.refs.map((x) => gen(x)), r1.cr.material.includes("רשימות שיעורים")], [["אמוראים", "ראשונים", "ראשונים", "ראשונים", "אחרונים"], false]);
  const r2 = await run("מה המחלוקת בעניין זוטא פלוני אלמוני?", none, { ...res("רשימות שיעורים על קידושין נ״ב א:ד׳"), modern: ["רשימות שיעורים"] });
  ok("הנתיב: רק ספר חדש נמצא, והוא מסומן כך", [r2.onlyModern, r2.refs.length], [["רשימות שיעורים"], 1]);
  const r3 = await run("מהי השגחה פרטית?", none, res("מורה נבוכים, חלק שלישי י״ז"));
  ok("הנתיב: שאלה שאינה מחלוקת אינה משתנה", r3.refs, ["מורה נבוכים, חלק שלישי י״ז"]);
  const oaRun = new Function("oa", "refKey", code + strip("const otzPlaceKey: any = () => '21b';" + aB) + "\nreturn oa.text;");
  ok("נתיב אוצריא: התווית לפי מה שנקרא", oaRun({ text: "״מאי חנוכה דתנו רבנן״" + FOOT("דף כא."), mat: B }, "21b"), "״מאי חנוכה דתנו רבנן״" + FOOT("דף כא:"));
  if (process.argv.includes("--live")) {
    const real = async (_a, q, size, p) => { const r = await fetch("https://www.sefaria.org/api/search-wrapper", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" },
      body: JSON.stringify({ query: q, type: "text", field: "naive_lemmatizer", size: size * 3, slop: 10, source_proj: true, filters: [p], filter_fields: ["path"] }) }); const j = await r.json().catch(() => null); if (!j?.hits) { console.log("  ספריא: " + r.status); return []; }
      return j.hits.hits.map((x) => ({ ref: x._source.ref, heRef: x._source.heRef, text: String(x._source.exact || x._source.naive_lemmatizer || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 400), url: "" })).slice(0, size); };
    const got = await M.genSugya(real, Q, "בבא מציעא כ״א ב");
    const show = (q, l) => { console.log("ספריא, " + q + (l.length ? "" : " → כלום")); for (const x of l) console.log("  " + gen(x.heRef) + " | " + x.heRef + " | " + x.text.slice(0, 80)); };
    show(Q, got);
    for (const [q, p] of [["במה נחלקו רבי יוחנן וריש לקיש בחצי שיעור אסור מן התורה?", "יומא ע״ד א"], ["מה המחלוקת אם מצוות צריכות כוונה?", "ראש השנה כ״ח ב"], ["שיטות הראשונים בדבר שאין מתכוין", ""]]) { await new Promise((r) => setTimeout(r, 1500)); show(q, await M.genSugya(real, q, p)); }
    ok("בספריא האמיתית: שני מפרשים ויותר, כולם ראשונים ואחרונים", got.length >= 2 && got.every((x) => ["ראשונים", "אחרונים"].includes(gen(x.heRef))), true);
  }
  console.log("\n" + (n - bad) + " מתוך " + n); process.exitCode = bad ? 1 : 0;
})();
