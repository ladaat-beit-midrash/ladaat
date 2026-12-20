// "הרמב״ם בהלכות X פרק Y" (צוות המחשב, 20.12.2026): שם ההלכות נעצר לפני המקום ולפני מילות השאלה, והמקום לא חוזר על שם הספר.
//   node site/tools/staging/rambam-hil-test.js      (מריץ את הקוד עצמו, חתוך מ-index.ts)
const fs = require("fs"), path = require("path"), strip = require("module").stripTypeScriptTypes;
const src = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("חסר הסימון " + a); return src.slice(i, j); };
const clean = cut("const otzCleanPlace =", "\n};") + "\n};";
const { rambamHil, otzCleanPlace } = new Function("const otzNorm = (s) => String(s||'').replace(/[֑-ׇ\"״'׳]/g,'').replace(/[^א-ת0-9 ]/g,' ').replace(/\\s+/g,' ').trim();\n" +
  strip(cut("// RAMBAM_HIL_BEGIN", "// RAMBAM_HIL_END") + clean) + "\nreturn { rambamHil, otzCleanPlace };")();
const CASES = [
  ["מה אומר הרמב״ם בהלכות תשובה פרק ב, מה היא התשובה?", "תשובה"], ["רמב״ם הלכות תשובה פרק ב", "תשובה"], ["רמב״ם הלכות תלמוד תורה פרק א הלכה ג", "תלמוד תורה"],
  ["מה כותב הרמב״ם בהלכות יסודי התורה?", "יסודי התורה"], ["הרמב״ם הלכות עבודה זרה פרק יא", "עבודה זרה"], ["מה כתוב ברמב״ם הלכות דעות על כעס?", "דעות"],
  ["הרמב״ם בהלכות מלכים מה אומר על משיח", "מלכים"], ["מה הרמב״ם כותב בהלכות?", ""], ["הלכות פרק ב", ""],
];
let bad = 0;
for (const [q, want] of CASES) { const got = rambamHil(q); if (got !== want) bad++; console.log((got === want ? "עבר " : "נכשל") + " | " + q + " → " + (got || "(אין)")); }
for (const [ob, op, want] of [["משנה תורה, הלכות תשובה", "הלכות תשובה פרק ב", "פרק ב"], ["משנה תורה, הלכות תשובה", "פרק הלכות תשובה פרק ב", "פרק ב"], ["משנה תורה, הלכות תשובה", "פרק ב", "פרק ב"], ["משנה תורה, הלכות תשובה", "", ""]]) {
  const got = otzCleanPlace(ob, op).place; if (got !== want) bad++; console.log((got === want ? "עבר " : "נכשל") + " | " + op + " → " + got);
}
console.log(bad ? bad + " נכשלו" : "הכול עבר (" + (CASES.length + 4) + ")"); process.exit(bad ? 1 : 0);
