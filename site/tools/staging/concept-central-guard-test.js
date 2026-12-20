// שורות הצמצום והעיגולים/יושר ב-CONCEPT_CENTRAL (ספרינט 20.12, סבב 4): צרות מספיק, ולא חוטפות שאלה על ״פסוק כפשוטו״ או ״יושר בעסקים״.
// הרצה: node site/tools/staging/concept-central-guard-test.js   (בלי רשת)
const fs = require("fs"), path = require("path");
const ts = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8").replace(/\r/g, "");
const table = /const CONCEPT_CENTRAL[^\n]*= \[\n([\s\S]*?)\n\];/.exec(ts);
const rows = new Function("return [" + table[1] + "\n]")();
const plain = (x) => String(x || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "");
const hit = (q) => rows.find(([re]) => re.test(plain(q)));
const NOT = ["האם הפסוק כפשוטו או דרשה?", "יושר בעסקים, איך מתנהלים?", "איך לפרש את הפסוק כפשוטו?", "מה זה יושר ומוסר בעבודה?", "האם דברי הרמב״ם כפשוטם או כפשוטו של מקרא?", "איך לנהוג ביושר מול הלקוחות?"];
const YES = [["מה זה צמצום כפשוטו?", /צמצ/], ["מה הכוונה חלל פנוי?", /צמצ/], ["מה הם עיגולים ויושר?", /עגול|עיגול/], ["מהו אור היושר באצילות?", /עגול|עיגול/]];
let bad = 0; const ck = (ok, w) => { console.log((ok ? "✓ " : "✗ ") + w); if (!ok) bad++; };
for (const q of NOT) ck(!hit(q), "לא נחטפת: " + q);
for (const [q, w] of YES) { const h = hit(q); ck(!!h && w.test(plain(h[2].source)), "נתפסת: " + q + (h ? " → " + h[1][0] : "")); }
process.exit(bad ? 1 : 0);
