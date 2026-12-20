// בדיקת fixSources: עמוד א מול עמוד ב (״כא.״ מול ״כא:״) ועוד. הרצה: node site/tools/staging/fix-sources-amud-test.js [index.ts]
const fs = require("fs"), path = require("path"), { stripTypeScriptTypes } = require("module");
const src = fs.readFileSync(process.argv[2] || path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
const i = src.indexOf("const SRC_BOOK_RANK"), j = src.indexOf("// ״קרא קודם את המקום המרכזי״", i);
if (i < 0 || j < 0) throw new Error("fixSources לא נמצאה");
const cut = (a, b) => { const p = src.indexOf(a); return src.slice(p, src.indexOf(b, p) + b.length) + "\n"; };   // what fixSources uses (RC, over HN and SEG)
const deps = cut("const SEG = (() => {", "\n})();") + cut("const HN = (() => {", "\n})();") + cut("// READ_MARK_BEGIN", "// READ_MARK_END");
const fixSources = new Function(stripTypeScriptTypes(deps + src.slice(i, j), { mode: "transform" }) + "\nreturn fixSources;")();
let bad = 0, n = 0;
const check = (name, ok, got) => { n++; if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + name + (ok ? "" : " → " + JSON.stringify(got))); };
const mk = (body, labels) => body + "\n\nמה שקראתי:\n" + labels.map((l) => "• [ספריא: " + l + "](https://www.sefaria.org/x)").join("\n");
const matOf = (l, t) => "מקום: " + l + "\n" + t;
// 1. אותו עמוד: נשאר
let r = fixSources(mk("היאוש מועיל (בבא מציעא כא:).", ["בבא מציעא כא:"]), matOf("בבא מציעא כא:", "יאוש"));
check("אותו עמוד ב: נשאר", r.includes("(בבא מציעא כא:)") && r.includes("מה שקראתי"), r);
// 2. עמוד שונה, והטענה אינה בלשון המקור: יוצא
r = fixSources(mk("הגמרא קובעת שגזילה אסורה (בבא מציעא כא.).", ["בבא מציעא כא:"]), matOf("בבא מציעא כא:", "יאוש שלא מדעת הוא יאוש"));
check("כא. מול קישור כא: והטענה לא במקור: (לא בדקתי)", r.includes("(לא בדקתי)") && !r.includes("(בבא מציעא כא.)"), r);
// 3. עמוד שונה והטענה במקור: מקבל את שם הקישור
r = fixSources(mk("אמר רב ״יאוש שלא מדעת לא הוי יאוש״ (בבא מציעא כא.).", ["בבא מציעא כא:"]), matOf("בבא מציעא כא:", "יאוש שלא מדעת לא הוי יאוש"));
check("כא. מול כא: והציטוט במקור: שם הקישור", r.includes("(בבא מציעא כא:)") && !r.includes("כא.)"), r);
// 4. ע״א / ע״ב
r = fixSources(mk("הדין כך (שבת מא ע״א).", ["שבת מא ע״ב"]), matOf("שבת מא ע״ב", "משהו אחר לגמרי"));
check("ע״א מול ע״ב: (לא בדקתי)", r.includes("(לא בדקתי)"), r);
// 5. אותו עמוד בכתיב אחר (נקודה מול נקודתיים בשני הצדדים) נשאר
r = fixSources(mk("הדין כך (שבת מא ע״ב).", ["שבת מא ע״ב"]), matOf("שבת מא ע״ב", "x"));
check("ע״ב מול ע״ב: נשאר", r.includes("(שבת מא ע״ב)") && !r.includes("לא בדקתי"), r);

// 7. דפים שונים כמו קודם
r = fixSources(mk("הדין כך (שבת מב.).", ["שבת מא:"]), matOf("שבת מא:", "x"));
check("דף אחר: (לא בדקתי)", r.includes("(לא בדקתי)"), r);
// 8. לא-גמרא לא מושפע
r = fixSources(mk("ראה (אור פנימי טז:ב:א).", ["אור פנימי טז:ב:א"]), matOf("אור פנימי טז:ב:א", "x"));
check("אור פנימי נשאר", r.includes("(אור פנימי טז:ב:א)"), r);
console.log(bad ? "נכשלו " + bad + " מתוך " + n : "עברו " + n + " מתוך " + n); process.exit(bad ? 1 : 0);
