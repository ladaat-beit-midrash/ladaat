// רמת אמינות לכל מקור מהרשת (משה 27.11.2026: ״שינפה רמת אמינות ושידווח מה הרמה״). בלי רשת: הקוד של webTrust נקרא מ-ai/index.ts ונבדק כאן.
//   node site/tools/staging/web-trust-test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "functions", "ai", "index.ts"), "utf8");
const pick = (re) => { const m = src.match(re); if (!m) throw new Error("לא נמצא בקוד: " + re); return m[0]; };
const code = [pick(/const TRUST_HIGH = [^\n]+\n/), pick(/const TRUST_MID = [^\n]+\n/), pick(/const TRUST_LOW = [^\n]+\n/),
  pick(/function webTrust\([\s\S]*?\n}\n/).replace("(url: string): Trust", "(url)"),
  pick(/const trustTag = [^\n]+\n/).replace("(t: Trust)", "(t)")].join("");
const { webTrust, trustTag } = new Function(code + "; return { webTrust, trustTag };")();
let bad = 0;
const cases = [
  ["https://www.sefaria.org.il/Mishneh_Torah", false, "גבוהה"],
  ["https://hebrewbooks.org/1234", false, "גבוהה"],
  ["https://www.nli.org.il/he/books/x", false, "גבוהה"],
  ["https://www.wikishiva.org/wiki/x", false, "גבוהה"],
  ["https://www.yeshiva.org.il/midrash/1", false, "גבוהה"],
  ["https://www.biu.ac.il/x", false, "גבוהה"],
  // ויקיפדיה: כלל אחד, תמיד ״גבוהה״ (המנהל 27.11, סעיף 13 בסריקת האיכות)
  ["https://he.wikipedia.org/wiki/x", false, "גבוהה"],
  ["https://en.wikipedia.org/wiki/x", false, "גבוהה"],
  ["https://www.kipa.co.il/x", false, "בינונית"],
  ["https://www.hamichlol.org.il/x", false, "בינונית"],
  ["https://www.facebook.com/x", false, "נמוכה"],
  ["https://someone.blogspot.com/2020/x", false, "נמוכה"],
  ["https://www.example.co.il/forum/thread/5", false, "נמוכה"],
  ["https://www.bhol.co.il/forums/topic.asp?x", false, "נמוכה"],
  ["https://unknown-site.com/x", false, "נמוכה"],
  ["not a url", false, "נמוכה"],
];
for (const [u, refs, want] of cases) {
  const got = webTrust(u);
  if (got !== want) { bad++; console.log("נכשל: " + u + ": " + got + " במקום " + want); }
}
if (trustTag("גבוהה") !== " · אמינות גבוהה") { bad++; console.log("נכשל: נוסח התווית השתנה"); }
// the page draws "מה שקראתי" by its lines that open with "• ": the level stays inside that line
const line = "• [ויקיפדיה: משה דוד ואלי](https://he.wikipedia.org/wiki/x)" + trustTag("גבוהה");
if (!/^•\s/.test(line) || !/\[(?:ויקיפדיה|Wikipedia): ([^\]]{2,60})\]/.test(line)) { bad++; console.log("נכשל: שורת המקור לא מזוהה"); }
if (bad) process.exit(1);
console.log("רמת אמינות: כל " + cases.length + " המקרים עברו");
