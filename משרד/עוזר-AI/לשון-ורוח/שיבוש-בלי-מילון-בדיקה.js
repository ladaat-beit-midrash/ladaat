// בדיקת יחידה ל-fixBrokenWords (site/functions/ai/index.ts, הצעות ט.1): הגהה בלי מילון. node משרד/עוזר-AI/לשון-ורוח/שיבוש-בלי-מילון-בדיקה.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "..", "site", "functions", "ai", "index.ts"), "utf8").replace(/\r/g, "");
const code = src.slice(src.indexOf("const FINAL_OF"), src.indexOf("// a word broken between two true neighbours"))
  .replace(/: Record<string, string>/, "").replace(/\(text: string, mat: string\): string/, "(text, mat)").replace(/\(l: string\)/g, "(l)").replace(/\(j: string\): string/, "(j)").replace(/\(p: string\): string/, "(p)").replace(/\(s\) =>/g, "(s) =>").replace(/\(s: string\)/g, "(s)").replace(/\(m, a, b\)/, "(m, a, b)").replace(/\(m, w\)/, "(m, w)");
const fixBrokenWords = eval("(()=>{" + code + ";return fixBrokenWords})()");
const MAT = "ארבעה אבות נזיקין: השור והבור והמבעה וההבער. מאימתי קוראין את שמע בערבית. עד סוף האשמורה הראשונה.";
const cases = [
  ["ישות בתוך מילה: מחזירים את מילת המקור", "והמב&#;ה וההבער", "והמבעה וההבער"],
  ["ישות בלי מילה במקור: רק מחברים", "הגעתי אל השמ&#;ש", "הגעתי אל השמש", "דבר אחר"],
  ["אות לא סופית בסוף מילה", "זה האשמ בעצמו", "זה האשם בעצמו"],
  ["בלי חומר: האות הסופית מתוקנת גם כך", "קראתי ממשלתמ", "קראתי ממשלתם", ""],
  ["מילה תקינה נשארת", "הבור והשור ואת שמע", "הבור והשור ואת שמע"],
  ["בתוך ציטוט לא נוגעים", "כתוב: ״האשמ והבור״ ועוד", "כתוב: ״האשמ והבור״ ועוד"],
  ["שורת מקור לא נוגעת", "• [ספריא: האשמ]", "• [ספריא: האשמ]"],
  ["ראשי תיבות עם גרשיים לא נוגעים", "הרמב״מ והגר״א", "הרמב״מ והגר״א"],
  ["שתי מילים קצרות (פחות משלוש אותיות) לא נוגעים", "אמ לא", "אמ לא"],
  ["מילה אחרי מקף או ניקוד רגיל: אות סופית תקינה", "הם ברכו על הלחם ועל הים", "הם ברכו על הלחם ועל הים"],
];
let bad = 0;
for (const [name, inp, want, mat] of cases) {
  const got = fixBrokenWords(inp, mat === undefined ? MAT : mat);
  if (got !== want) { bad++; console.log("✗ " + name + "\n  קיבלתי: " + got + "\n  ציפיתי: " + want); } else console.log("✓ " + name);
}
console.log(bad ? "✗ " + bad + " נכשלו" : "✓ כל " + cases.length + " המקרים עוברים");
process.exit(bad ? 1 : 0);
