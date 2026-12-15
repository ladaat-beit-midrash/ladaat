// ai-daf-cache: "ביאור קטע מהדף" (daf) is kept in ai_cache, which every member may read, only when the request is open sources alone
// (ביצועים, 15.12.2026; site/functions/ai/index.ts dafOpenOnly). The request is made here exactly as the page makes it (22-advisor-tracks.js
// dafModal, its own sentence read from there), and every way to slip in a member's own words must be refused.
const fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(root, "site/functions/ai/index.ts"), "utf8");
const code = src.slice(src.indexOf("\n", src.indexOf("DAF-OPEN-BEGIN")) + 1, src.indexOf("// DAF-OPEN-END")).replace(/\(t: string\): boolean/, "(t)").replace(/\(x: string\)/g, "(x)");
const dafOpenOnly = new Function(code + "\nreturn dafOpenOnly;")();
const page = fs.readFileSync(path.join(root, "site/src/js/22-advisor-tracks.js"), "utf8");
const ask = (page.match(/: "(באר בקצרה ובפשטות את הקטע הבא מהגמרא:[^"]+)"/) || [])[1];
let bad = 0;
const ok = (c, name) => { if (!c) { bad++; console.log("נכשל: " + name); } };
ok(!!ask, "המשפט של הדף לא נמצא ב-22-advisor-tracks.js");
const gemara = "מאימתי קורין את שמע בערבין משעה שהכהנים נכנסים לאכול בתרומתן עד סוף האשמורה הראשונה דברי רבי אליעזר";
const make = (o) => ask + " ציין מקור רק כשאתה בטוח בו, ואמור במפורש כשאינך בטוח. בלי Markdown.\n" + (o.learn === false ? "" : "הלימוד היום: ברכות ב.\n") +
  (o.q ? "השאלה: " + o.q + "\n" : "") + "\nהקטע:\n" + (o.text || "מֵאֵימָתַי קוֹרִין אֶת שְׁמַע בְּעַרְבִין") +
  (o.page === false ? "" : "\n\nהעמוד שבו נמצא הקטע, דף ב׳ ע״א (ספריית אוצריא). השתמש בו כדי להבין את ההקשר:\nגמרא:\n" + (o.page || gemara) + "\n\nרש״י:\nמאימתי. פירוש");
ok(dafOpenOnly(make({})), "בקשה פתוחה כמו בדף לא נשמרת");
ok(dafOpenOnly(make({ learn: false })), "בלי שורת הלימוד היום, לא נשמרת");
ok(!dafOpenOnly(make({ q: "למה דווקא כהנים?" })), "שאלה של החבר נשמרת במטמון");
ok(!dafOpenOnly(make({ text: "חידוש של חבר שלי, שלא נמצא בדף" })), "קטע שאינו בעמוד נשמר");
ok(!dafOpenOnly(make({ page: false })), "בלי עמוד מהספרייה, נשמרת");
ok(!dafOpenOnly(make({ text: "קורין" })), "קטע קצר מדי נשמר");
ok(!dafOpenOnly("סוד של חבר\n" + make({})), "שורה נוספת לפני הבקשה נשמרת");
ok(!dafOpenOnly(make({}).replace("הלימוד היום: ברכות ב.", "הלימוד היום: ברכות ב.\nסוד של חבר.")), "שורה נוספת באמצע נשמרת");
ok(!dafOpenOnly(make({}).replace("באר בקצרה", "עיין")), "בקשה אחרת (עיון מעמיק) נשמרת");
if (bad) process.exit(1);
console.log("מטמון ביאור הדף: רק מקורות פתוחים (9 מקרים)");
