// אותיות שאינן שייכות לטקסט עברי בתשובות ה-AI (משה 19.11.2026): הניקוי בשרת (site/functions/ai) ובתצוגה (site/db.js) זהה, ומתקן את הדוגמה מהאתר
const fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..", "..", "..");
const part = (f) => { const s = fs.readFileSync(path.join(root, f), "utf8"); const a = s.indexOf("AI-CLEAN-BEGIN"), b = s.indexOf("AI-CLEAN-END"); return s.slice(s.indexOf("\n", a) + 1, s.lastIndexOf("\n", b)); };
const server = part("site/functions/ai/index.ts").replace(/: string/g, "").replace(/\(c\) =>/g, "(c) =>");
const client = part("site/db.js");
const make = (code) => new Function(code + "\nreturn cleanAI;")();
const cases = [
  ["והעמקﬨ הדעת", "והעמקת הדעת"],                     // ת רחבה, U+FB28: הדוגמה מהצילום של משה
  ["שלום יوسف", "שלום י"],                                // אותיות ערביות בתוך מילה יורדות (גם ״و״ ערבית)
  ["וּבָרוּךְ ״אשריך״ … 10, ABC", "וּבָרוּךְ ״אשריך״ … 10, ABC"],   // ניקוד, גרשיים, שלוש נקודות, ספרות ולטינית נשארים
  ["אמﬞ", "אמﬞ"],                                     // FB1E אין לה פירוק NFKC, ונשארת
  ["כﬡ", "כא"],                                          // FB21, א רחבה
  ["ﭐבג", "בג"],                                         // צורת הצגה ערבית יורדת
];
let bad = 0;
for (const [name, code] of [["server", server], ["client", client]]) {
  const f = make(code);
  for (const [i, o] of cases) { const got = f(i); if (got !== o) { bad++; console.log("נכשל: " + name + ": " + JSON.stringify(i) + " → " + JSON.stringify(got) + " (צריך " + JSON.stringify(o) + ")"); } }
}
if (bad) process.exit(1);
console.log("ניקוי טקסט ה-AI: " + cases.length * 2 + " בדיקות עברו");
