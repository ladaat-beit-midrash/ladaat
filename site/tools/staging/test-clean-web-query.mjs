// בדיקת יחידה: cleanWebQuery (ניתוב, סעיף 3). מחלצת את הפונקציה מ-index.ts, בלי לטעון את הקובץ כולו.
import fs from "node:fs";
const src = fs.readFileSync(new URL("../../functions/ai/index.ts", import.meta.url), "utf8");
const norm = src.match(/^const otzNorm = .*$/m)[0];
const fn = src.match(/^const cleanWebQuery = [\s\S]*?^};$/m)?.[0];
const mk = (withFn) => new Function(norm.replace(/: string/g, "") + "\n" + (withFn ? fn.replace(/: string/g, "").replace(/ = ""\)/, ' = "")') : "const cleanWebQuery=(w)=>w;") + "\nreturn cleanWebQuery;")();
const before = mk(false), after = fn ? mk(true) : before;
const cases = [
  ["רבן יוחנן בן זכאי יבנה ת", "כמה תלמידים ישבו ביבנה בימי רבן יוחנן בן זכאי?", "", "רבן יוחנן בן זכאי יבנה"],
  ["רמד ואלי קבלה איטליה", "מי היה הרמד ואלי?", "", "רמד ואלי"],
  ["צדוק הכהן מלובלין", "מי היה רבי צדוק הכהן מלובלין?", "", "צדוק הכהן מלובלין"],
  ["נצי\"ב", "מי היה הנצי\"ב?", "", "נצי\"ב"],
  ["ומה החיבור הידוע שלו", "ומה החיבור הידוע שלו?", "מי היה הנצי\"ב?", "ומה החיבור הידוע שלו"],
  ["אורחות חיים", "מה זה?", "", "אורחות חיים"], // לא נשארה מילה: לא משתנה
];
let bad = 0;
for (const [q, m, p, want] of cases) {
  const b = before(q, m, p), a = after(q, m, p), ok = a === want;
  if (!ok) bad++;
  console.log((ok ? "עבר " : "נכשל") + " | לפני: " + b + " | אחרי: " + a);
}
console.log(bad ? "נכשלו " + bad : "הכול עבר");
process.exit(bad ? 1 : 0);
