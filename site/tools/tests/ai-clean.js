// אותיות שאינן שייכות לטקסט עברי בתשובות ה-AI (משה 19.11.2026): הניקוי בשרת (site/functions/ai) ובתצוגה (site/db.js) זהה, ומתקן את הדוגמה מהאתר
const fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..", "..", "..");
const part = (f) => { const s = fs.readFileSync(path.join(root, f), "utf8"); const a = s.indexOf("AI-CLEAN-BEGIN"), b = s.indexOf("AI-CLEAN-END"); return s.slice(s.indexOf("\n", a) + 1, s.lastIndexOf("\n", b)); };
const server = part("site/functions/ai/index.ts").replace(/: string/g, "").replace(/\(c\) =>/g, "(c) =>").replace(/\(t\)/g, "(t)");
const client = part("site/db.js");
const make = (code) => new Function(code + "\nreturn cleanAI;")();
const cases = [
  ["והעמקﬨ הדעת", "והעמקת הדעת"],                     // ת רחבה, U+FB28: הדוגמה מהצילום של משה
  ["שלום יوسف", "שלום י"],                                // אותיות ערביות בתוך מילה יורדות (גם ״و״ ערבית)
  ["וּבָרוּךְ ״אשריך״ … 10, ABC", "וּבָרוּךְ ״אשריך״ … 10, ABC"],   // ניקוד, גרשיים, שלוש נקודות, ספרות ולטינית נשארים
  ["אמﬞ", "אמﬞ"],                                     // FB1E אין לה פירוק NFKC, ונשארת
  ["כﬡ", "כא"],                                          // FB21, א רחבה
  ["ﭐבג", "בג"],                                         // צורת הצגה ערבית יורדת
  ["שלום 你好 עולם", "שלום  עולם", "server"],                       // סינית יורדת (20.11, הצ'אט של משה)
  ["שלoם לך", "שלם לך", "server"],                                  // אות לטינית בתוך מילה עברית יורדת
  ["נציג ה-AI ו-Gemini", "נציג ה-AI ו-Gemini"],            // מילה לטינית לבד נשארת
];
let bad = 0;
for (const [name, code] of [["server", server], ["client", client]]) {
  const f = make(code);
  for (const [i, o, only] of cases) { if (only && only !== name) continue; const got = f(i); if (got !== o) { bad++; console.log("נכשל: " + name + ": " + JSON.stringify(i) + " → " + JSON.stringify(got) + " (צריך " + JSON.stringify(o) + ")"); } }
}
if (bad) process.exit(1);
console.log("ניקוי טקסט ה-AI: הבדיקות עברו (" + cases.length + " מקרים; המסומנים server נבדקים בשרת בלבד, עד שגם db.js יקבל אותם)");
