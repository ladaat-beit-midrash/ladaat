// שלמות והוראות, 20.12.2026: בדיקת יחידה לשאלה בכמה חלקים (askParts, unansweredParts), חתוכות מ-site/functions/ai/index.ts. בלי רשת.
//   node site/tools/staging/multipart-test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "functions", "ai", "index.ts"), "utf8").replace(/\r\n/g, "\n");
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const atlas = src.match(/const atlasN = .*\n/)[0];
const code = (atlas + cut("const PART_STOP", "// the member's instructions (")).replace(/: string\[\]|: string|\(x\)|: Set<string>/g, (m) => m === "(x)" ? m : "");
const { askParts, unansweredParts } = new Function(code.replace(/\(([^()]*?): string\)/g, "($1)").replace(/\): string\[\] \{/g, ") {") + "; return { askParts, unansweredParts };")();
// the old logic: one comma or ?, exactly two parts
const oldParts = (q) => { const p = q.replace(/\s+/g, " ").split(/[,?]\s*ו(?=(?:מה|מי|איך|מתי|איפה|היכן|כמה|למה|באיזה|באיזו)\s)/); return p.length === 2 && p[0].trim().length > 8 ? p : []; };
const cases = [
  ["באיזה דף כתוב ״אלו ואלו״, ומה היה שם אשתו של רבי חנינא?", 2, "הדף הוא עירובין יג ע״ב.", ["ומה היה שם אשתו של רבי חנינא"].length],
  ["מי כתב את ספר החינוך ומתי הוא חי?", 2, "ספר החינוך נכתב בידי הרא״ה מברצלונה.", 0], // ״מתי הוא חי״: no word of its own, cannot be judged
  ["מה כתב הרמב״ם על תשובה ומה כתב על צדקה ולמה זה חשוב?", 3, "הרמב״ם כתב על תשובה בהלכות תשובה.", 2],
  ["כמה פעמים נזכר ״אלו ואלו״ ולמה?", 2, "נזכר בעירובין ובגיטין.", 0],
  ["מה דין ברכת הגומל ואיך מברכים?", 2, "הדין הוא שמברכים ברכת הגומל. מברכים אותה בפני עשרה.", 0],
  ["מה הדין בבשר וחלב ומה הדין בעוף?", 2, "אסור לאכול בשר וחלב יחד. גם העוף נאסר מדרבנן.", 0],
  ["מה כתוב ברמב״ם ומה ברש״י ובראב״ד?", 2, "כתוב ברמב״ם הלכות תשובה.", 1], // Rashi not answered
  // right answers in other words: no line may be added
  ["מי כתב את ספר החינוך ומה היה שם אשתו?", 2, "ספר החינוך נכתב בידי הרא״ה. רעייתו נקראה מרים.", 0],
  ["מה הדין בשבת ומה העונש למחלל?", 2, "מלאכה בשבת אסורה מן התורה. המחלל בזדון חייב כרת.", 0],
  ["איפה נזכר רבי עקיבא ומה היה עיסוקו לפני שלמד?", 2, "רבי עקיבא נזכר במשנה בברכות. הוא היה רועה צאן עד גיל ארבעים.", 0],
  // ״ומה״ and ״ומי״ inside a word are not a second part
  ["מה אומר השולחן ערוך על חומה בשבת?", 0, "מותר לטלטל בחצר שיש לה חומה.", 0],
  ["איזה קיסר רומי החריב את בית המקדש?", 0, "טיטוס החריב את בית המקדש.", 0],
  ["מה כתב הרב שלומי על כל הנדרים כולם?", 0, "הוא כתב על הנדרים.", 0],
  ["מי בנה את חומת ירושלים ומה היה גובהה?", 2, "נחמיה בנה את החומה.", 1],
  ["מה זה חמץ?", 0, "חמץ הוא תבואה שהחמיצה.", 0],
];
let bad = 0;
for (const [q, n, ans, miss] of cases) {
  const got = askParts(q), un = unansweredParts(q, ans);
  const ok = got.length === n && un.length === miss;
  if (!ok) bad++;
  console.log((ok ? "ok  " : "FAIL") + " חלקים " + got.length + "/" + n + " לא נענו " + un.length + "/" + miss + " (לפני: " + oldParts(q).length + " חלקים) | " + q);
}
// an honest short "not found" is not doubled
const none = unansweredParts("מי כתב ומתי הוא חי?", "לא מצאתי מקור.");
console.log((none.length === 0 ? "ok  " : "FAIL") + " ״לא מצאתי״ קצר לא מוכפל"); if (none.length) bad++;
// the footer is not counted as an answer
const foot = unansweredParts("מי כתב את ספר החינוך ומה היה שם אשתו?", "ספר החינוך נכתב בידי הרא״ה.\n\nמה שקראתי: ספר החינוך, ושם אשתו.");
console.log((foot.length === 1 ? "ok  " : "FAIL") + " השורה ״מה שקראתי״ לא נחשבת תשובה"); if (foot.length !== 1) bad++;
console.log(bad ? bad + " נכשלו" : "הכול עבר");
process.exit(bad ? 1 : 0);
