// בדיקת יחידה: askParts לא מפצלת על ״ו״ שבאמצע מילה ("מהומה", "אדומי"), רק על ״ו״ בראש מילה לפני מילת שאלה.
import fs from "node:fs";
const src = fs.readFileSync(new URL("../../functions/ai/index.ts", import.meta.url), "utf8");
const fn = src.match(/^function askParts[\s\S]*?^}$/m)[0].replace(/\(q: string\): string\[\]/, "(q)");
const askParts = new Function(`const PART_STOP=new Set();${fn};return askParts;`)();
const cases = [
  ["מה היתה המהומה בעיר ירושלים בימי הבית", 0],
  ["מה אמרו חכמים על מלכות אדומי בגמרא", 0],
  ["מי כתב את הספר ומתי נכתב הספר הזה?", 2],
  ["באיזה דף מופיע הדין, ומה היה שם אשתו של רבי חנינא?", 2],
];
let bad = 0;
for (const [q, n] of cases) { const got = askParts(q).length; if (got !== n) bad++; console.log((got === n ? "עבר " : "נכשל") + " " + got + " חלקים: " + q); }
process.exit(bad ? 1 : 0);
