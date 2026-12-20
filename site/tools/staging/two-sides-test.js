// בדיקת ״מה ההבדל בין X ל-Y״ (ספרינט 20.12, מחשבה וחסידות): פיצול השאלה לשני צדדים, המקום המרכזי לכל צד, וקריאה אמיתית מספריא.
// הרצה: node site/tools/staging/two-sides-test.js   (הקוד עצמו נחתך מ-site/functions/ai/index.ts, בין TWO_SIDES_BEGIN ל-TWO_SIDES_END)
const fs = require("fs"), path = require("path"), { stripTypeScriptTypes } = require("module");
const src = fs.readFileSync(process.argv[2] || path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
stripTypeScriptTypes(src, { mode: "transform" });   // הקובץ כולו נקרא כ-TypeScript תקין, אחרת נזרקת שגיאה
const cut = (from, to) => { const i = src.indexOf(from), j = src.indexOf(to, i); if (i < 0 || j < 0) throw new Error("לא נמצא: " + from); return src.slice(i, j); };
// conceptCentral עצמה נקראת כמות שהיא, עם מטמון ריק וקריאה אמיתית מספריא; conceptRead (פונקציית sources, צריכה חבר מחובר) מוחלפת בתוצאה קבועה
const admin = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
let searched = [], searchGives = () => ({ material: "", links: "" });
const { twoSides, sideKey, sideIn, mergeSides, twoSidesNote, readTwoSides, sidesOf, SIDE_PLACE, conceptCentral, rows } = new Function("conceptRead", "trustTag", "console", "atlasN", "LIBRARY", stripTypeScriptTypes(
  cut("async function sefariaGet(", "\n}\n") + "\n}\n" + cut("const CONCEPT_CENTRAL:", "// (גמרא 5, 30.11.2026)"), { mode: "transform" }) + "\nreturn { twoSides, sideKey, sideIn, mergeSides, twoSidesNote, readTwoSides, sidesOf, SIDE_PLACE, conceptCentral, rows: CONCEPT_CENTRAL };")(
  async (auth, q) => { searched.push(q); return searchGives(q); }, () => "", { log() {}, error() {} }, (v) => String(v).replace(/["״'׳]/g, "").trim(), { atlas: { alias: { 'הרא"ש': 1, 'ר"ן': 1, "הנזיר": 1 } } });
let bad = 0, n = 0;
const check = (name, ok, got) => { n++; if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + name + (got === undefined ? "" : " → " + got)); };
// [שאלה, צד א, צד ב] ; null: אין שני צדדים, והכול כמו קודם
const SPLIT = [
  ["מה ההבדל בין הנפש הבהמית לנפש האלקית בתניא?", "הנפש הבהמית", "נפש האלקית"],
  ["ההבדל בין הנפש הבהמית לאלקית בתניא", "הנפש הבהמית", "הנפש האלקית"],
  ["מה ההבדל בין נפש אלוקית לבין נפש בהמית?", "נפש אלוקית", "נפש בהמית"],
  ["מה ההבדל בין תורה לשמה לתורה שלא לשמה?", "תורה לשמה", "תורה שלא לשמה"],
  ["גברא או חפצא: מה ההבדל בין נדר לשבועה, ומה הנפקא מינה?", "נדר", "שבועה"],
  ["מה ההבדל בין גלגול לעיבור בשער הגלגולים של האר״י?", "גלגול", "עיבור"],
  ["מה ההבדל בין נשים לאנשים לפי הגמרא?", "נשים", "אנשים"],
  ["מה בין צדיק ל-בינוני?", "צדיק", "בינוני"],
  ["מה ההבדל בין לשון הרע לרכילות?", "לשון הרע", "רכילות"],
  ["מה החילוק בין חסד ודין?", "חסד", "דין"],
  ["עיגולים לעומת יושר", "עיגולים", "יושר"],
  ["מה ההבדל בין רש״י לתוספות ביאוש שלא מדעת?", null],
  ["מה ההבדל בין הבעש״ט, כפי שמובא בבעל שם טוב על התורה (נח), לבין בעל התניא בעניין מחשבות זרות?", null],
  ["מהי הנפש הבהמית?", null],
  ["מה ההבדל בין השיטות?", null],
  ["איך מבדילים בין קודש לחול בהבדלה?", null],
  ["מי שעמד מול הארון, מה יאמר?", null],
  ["מצוות שבין אדם לחברו, מה מקורן?", null],
  ["מה כתוב בתניא פרק ב על הנפש?", null],
];
for (const [q, a, b] of SPLIT) { const r = twoSides(q); check(q, a === null ? r === null : !!r && r.a === a && r.b === b, r ? r.a + " | " + r.b : "אין שני צדדים"); }
check("שם מהאטלס אינו צד", twoSides("מה ההבדל בין פלוני לאלמוני?", (x) => x === "פלוני") === null);
for (const [q, want] of [["מה ההבדל בין הרא״ש לר״ן?", false], ["מה ההבדל בין הראש ללב?", true], ["מה ההבדל בין נזיר לכהן?", true], ["מה ההבדל בין רב לתלמיד?", true], ["מה ההבדל בין בעל תשובה לצדיק?", true], ["מה ההבדל בין רב לשמואל?", false]]) check((want ? "שני עניינים: " : "שמות, ולא עניינים: ") + q, !!sidesOf(q) === want);
for (const [q, want] of [["מה ההבדל בין פרק א לפרק ב במסילת ישרים?", true], ["מה ההבדל בין עדה לציבור בסנהדרין דף ב?", true], ["הסבר את ההבדל בין הנפש הבהמית לאלקית בתניא.", false], ["גברא או חפצא: מה ההבדל בין נדר לשבועה?", false]]) check((want ? "מקום של החבר: " : "בלי מקום: ") + q, SIDE_PLACE.test(q) === want);
// כל צד מוצא את השורה שלו בטבלה, גם בכתיב אחר
const row = (x) => (rows.find(([re]) => re.test(sideKey(x))) || [, []])[1][0] || "";
for (const x of ["הנפש האלקית", "נפש אלוקית", "הנפש האלהית", "נפש א־להית"]) check("כתיב: " + x, / 2$/.test(row(x)), row(x));
check("הנפש הבהמית: פרק א", / 1$/.test(row("הנפש הבהמית")), row("הנפש הבהמית"));
{ const B = (h, t) => ({ material: "מקום: " + h + "\n" + t, links: "• [ספריא: " + h + "](u)" });
  const m = mergeSides([B("תניא א", "על הבהמית"), B("תניא א", "על האלקית")]); check("אותו מקום לשני הצדדים נכתב פעם אחת, עם מילות שניהם", m.length === 1 && m[0].sides.length === 2 && /בהמית\nעל האלקית/.test(m[0].text));
  const many = { material: [1, 2, 3, 4, 5].map((i) => "מקום: א" + i + "\nx").join("\n\n"), links: [1, 2, 3, 4, 5].map((i) => "l" + i).join("\n") };
  const m2 = mergeSides([many, B("ב", "y")]); check("צד ארוך אינו דוחק את הצד השני", m2.length === 4 && m2.some((x) => x.sides[0] === 1)); }
(async () => {
  const none = { material: "", links: "" }, q = "מה ההבדל בין הנפש הבהמית לנפש האלקית בתניא?";
  const bare = (v) => v.replace(/[֑-ׇ]/g, "");
  const before = await conceptCentral(admin, q); console.log("לפני (המקום הראשון בלבד):\n" + before.links);
  check("לפני: תניא ב לא הגיע", !/חלק אלוה/.test(bare(before.material)));
  for (const x of [q, "ההבדל בין הנפש הבהמית לאלקית בתניא"]) {
    searched = []; const r = await readTwoSides(admin, "", twoSides(x), none);
    console.log("אחרי: " + x + "\n" + r.links);
    check("ספריא: תניא א (״קליפה וסטרא אחרא״) ותניא ב (״חלק אלוה״) הגיעו", /קליפה וסטרא אחרא/.test(bare(r.material)) && /חלק אלוה/.test(bare(r.material)) && r.found.every((f) => f.length === 1), r.found.join(" | "));
    check("שני הצדדים בטבלה: אין חיפוש נוסף", searched.length === 0);
  }
  searchGives = (w) => /צדיק/.test(w) ? { material: "מקום: ספר פלוני א\nהצדיק הוא", links: "• [ספריא: ספר פלוני א](u1)" } : none;
  const r2 = await readTwoSides(admin, "", twoSides("מה ההבדל בין צדיק לבינוני?"), none);
  check("צד שאינו בטבלה מקבל חיפוש משלו, והשני את מקומו", searched.join() === "צדיק" && r2.found[0][0] === "ספר פלוני א" && /י״ב/.test(r2.found[1][0]), r2.found.join(" | "));
  const r3 = await readTwoSides(admin, "", { a: "גלגול", b: "הבינוני" }, none);
  check("צד שלא נמצא נאמר בגלוי", /על ״גלגול״ לא נמצא מקום/.test(r3.note) && /על ״הבינוני״: \S/.test(r3.note));
  check("אף צד לא נמצא: חוזרים לדרך הקודמת", await readTwoSides(admin, "", { a: "גלגול", b: "עיבור" }, none) === null);
  console.log(n - bad + "/" + n); process.exit(bad ? 1 : 0);
})();
