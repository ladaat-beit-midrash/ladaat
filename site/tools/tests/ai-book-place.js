// עוזר AI: ספר ומקום (גמרא 3ב, בודק א, 30.11.2026; הבאג בחי: ״מגילה ז״ נשלח כספר). splitBookPlace, ואחריו otzPlaceKey, על כל הצורות של
// ״מסכת + דף״ ו״משנה X Y:Z״, בלי רשת. node site\tools\tests\ai-book-place.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "functions", "ai", "index.ts"), "utf8");
const pick = (start, end) => { const i = src.indexOf(start); const j = src.indexOf(end, i); if (i < 0 || j < 0) throw new Error("missing " + start); return src.slice(i, j); };
const code = [
  pick("const GEMS:", "\n") , pick("const otzNorm", "\n"), pick("const libNum", "\n"),
  pick("const BAVLI_TR", "\n"), pick("function splitBookPlace(", "\nasync function shasFind("), pick("function otzPlaceKey(", "\nasync function otzAnswer("),
].join("\n");
const { splitBookPlace, otzPlaceKey } = new Function(strip(code, { mode: "transform" }) + "; return { splitBookPlace, otzPlaceKey };")();
const BAVLI = (t) => "תלמוד בבלי/סדר/" + t + ".txt", MISHNA = (t) => "משנה/סדר/" + t + ".txt";
// [book from the router, place from the router, the file it should be, the key it should read]
const T = [
  ["מגילה ז", "", BAVLI("מגילה"), "7"], ["מכות כג:", "", BAVLI("מכות"), "23b"], ["מכות", "כג:", BAVLI("מכות"), "23b"], ["ברכות ב.", "", BAVLI("ברכות"), "2a"],
  ["בבא קמא ג עב", "", BAVLI("בבא קמא"), "3b"], ["בבא מציעא נט", "ב", BAVLI("בבא מציעא"), "59b"], ["מסכת שבת כא", "", BAVLI("שבת"), "21"],
  ["ראש השנה טז:", "", BAVLI("ראש השנה"), "16b"], ["עבודה זרה ב", "", BAVLI("עבודה זרה"), "2"], ["יומא דף פה עמוד ב", "", BAVLI("יומא"), "85b"],
  ["שבת", "דף כא עמוד א", BAVLI("שבת"), "21a"], ["מגילה", "ז ב", BAVLI("מגילה"), "7b"],
  ["משנה ברכות א:ב", "", MISHNA("משנה ברכות"), "p1"], ["משנה ברכות", "א:ב", MISHNA("משנה ברכות"), "p1"], ["משנה ברכות ב", "", MISHNA("משנה ברכות"), "p2"],
  ["משנה שבת ז:ב", "", MISHNA("משנה שבת"), "p7"], ["משנה ברכות", "פרק א משנה ב", MISHNA("משנה ברכות"), "p1"],
];
let bad = 0;
for (const [b, p, file, key] of T) {
  const sp = splitBookPlace(b, p), name = file.split("/").pop().replace(/\.txt$/, "");
  const k = otzPlaceKey(file, sp.place);
  const ok = sp.book.replace(/^מסכת\s+/, "") === name && k === key;
  if (!ok) bad++;
  console.log((ok ? "עבר " : "נכשל") + "  ״" + b + "״ + ״" + p + "״ → " + sp.book + " | " + sp.place + " → " + k);
}
// a book that is not a tractate is left as it is
for (const [b, p] of [["משנה ברורה", "סימן א"], ["תניא", "פרק ב"], ["שולחן ערוך", "קיח"]]) { const sp = splitBookPlace(b, p); const ok = sp.book === b && sp.place === p; if (!ok) bad++; console.log((ok ? "עבר " : "נכשל") + "  ״" + b + "״ נשאר"); }
console.log(bad ? bad + " נכשלו" : "כל הבדיקות עברו");
process.exit(bad ? 1 : 0);
