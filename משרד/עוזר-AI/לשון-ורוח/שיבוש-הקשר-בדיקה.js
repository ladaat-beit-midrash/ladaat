// בדיקת יחידה ל-fixContextWord (site/functions/ai/index.ts, הצעות ט.1, ״הקשר משני הצדדים״). node משרד/עוזר-AI/לשון-ורוח/שיבוש-הקשר-בדיקה.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "..", "site", "functions", "ai", "index.ts"), "utf8").replace(/\r/g, "");
const code = src.slice(src.indexOf("function fixContextWord"), src.indexOf("function applyProof"))
  .replace(/\(text: string, mat: string\): string/, "(text, mat)").replace(/\(w\) =>/g, "(w) =>").replace(/new Map<string, Set<string>>\(\)/, "new Map()").replace(/new Set\(\)\)\.get\(k\)!/, "new Set()).get(k)")
  .replace(/\(a: string, b: string\): boolean/, "(a, b)").replace(/\(l: string\)/g, "(l)").replace(/\(p: string\): string/, "(p)");
const fixContextWord = eval("(()=>{" + code + ";return fixContextWord})()");
const MAT = "מאימתי קוראין את שמע בערבית. משעה שהכהנים נכנסים לאכול בתרומתן. אמר רבי אליעזר דבר. אמר רבי אלעזר דבר אחר. עד סוף האשמורה הראשונה.";
const cases = [
  ["תיקון אמיתי: שמש ← שמע בין שני שכנים", "קראו את שמש בערבית", "קראו את שמע בערבית"],
  ["מילה נכונה נשארת", "קראו את שמע בערבית", "קראו את שמע בערבית"],
  ["שכן אחד בלבד: לא נוגעים", "קראו את שמש בבוקר", "קראו את שמש בבוקר"],
  ["אחרי תואר לא מחליפים (אליעזר/אלעזר)", "אמר רבי אליעוזר דבר", "אמר רבי אליעוזר דבר"],
  ["שני שמות קרובים בחומר: לא מחליפים (שני רצפים)", "אמר רבי אלעוזר דבר", "אמר רבי אלעוזר דבר"],
  ["מילה רחוקה יותר מאות אחת: לא נוגעים", "קראו את תפילה בערבית", "קראו את תפילה בערבית"],
  ["בתוך ציטוט לא נוגעים", "כתוב ״קוראין את שמש בערבית״ בלבד", "כתוב ״קוראין את שמש בערבית״ בלבד"],
  ["שורת מקור לא נוגעת", "• [ספריא: את שמש בערבית]", "• [ספריא: את שמש בערבית]"],
  ["הה בודד יוצא", "הה הלכה כך היא", "הלכה כך היא"],
  ["הה שבמקור נשאר", "הה הלכה", "הה הלכה", "הה הלכה כך"],
  ["בלי חומר: לא נוגעים", "קראו את שמש בערבית", "קראו את שמש בערבית", ""],
];
let bad = 0;
for (const [name, inp, want, mat] of cases) {
  const got = fixContextWord(inp, mat === undefined ? MAT : mat);
  if (got !== want) { bad++; console.log("✗ " + name + "\n  קיבלתי: " + got + "\n  ציפיתי: " + want); } else console.log("✓ " + name);
}
console.log(bad ? "✗ " + bad + " נכשלו" : "✓ כל " + cases.length + " המקרים עוברים");
process.exit(bad ? 1 : 0);
