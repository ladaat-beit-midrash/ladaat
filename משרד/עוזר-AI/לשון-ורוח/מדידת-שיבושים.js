// לשון ורוח (30.11): מודד שיבושים ומשפטים ארוכים בתשובות שמורות. node משרד\עוזר-AI\לשון-ורוח\מדידת-שיבושים.js
const fs = require("fs"), path = require("path");
const files = ["../../זמני/סריקת-איכות-אחרי-סבב.json", "תוצאות-גולמי.json"];
// ראשי תיבות נפוצים שנכתבים בלי גרשיים
const ACR = { "רשי": "רש״י", "רמבם": "רמב״ם", "רמבן": "רמב״ן", "מהרל": "מהר״ל", "משנב": "משנ״ב", "חזל": "חז״ל", "רזל": "רז״ל", "בעשט": "בעש״ט", "רשבא": "רשב״א", "ריטבא": "ריטב״א", "שוע": "שו״ע", "גרא": "גר״א", "ראבד": "ראב״ד", "רמא": "רמ״א", "שך": null };
const body = (a) => String(a || "").split("\n").filter((l) => !/^(?:מה שקראתי:|•\s*\[)/.test(l.trim())).join("\n").replace(/\[[^\]]*\]\([^)]*\)/g, "");
function scan(a) {
  const t = body(a), hits = [];
  for (const m of t.matchAll(/[א-ת]+\d+[א-ת]*|\d+[א-ת]{2,}/g)) hits.push(["ספרה במילה", m[0]]);
  for (const m of t.matchAll(/(?<![א-ת״"'׳])([א-ת]{3,5})(?![א-ת״"'׳])/g)) if (ACR[m[1]]) hits.push(["בלי גרשיים", m[1]]);
  for (const m of t.matchAll(/(?<![א-ת])ו?התת[א-ת]+/g)) hits.push(["התת", m[0]]);
  const long = t.split(/(?<=[.!?:])\s+|\n+/).map((s) => s.trim().split(/\s+/).filter(Boolean).length).filter((n) => n > 25);
  return { hits, long };
}
let n = 0, withHit = 0, longS = 0, ans = 0;
for (const f of files) {
  const r = JSON.parse(fs.readFileSync(path.join(__dirname, f), "utf8"));
  for (const x of Object.values(r)) {
    if (!x.answer || /^לא הצלחתי/.test(x.answer)) continue; ans++;
    const s = scan(x.answer);
    if (s.hits.length) { withHit++; console.log(path.basename(f).slice(0, 14) + " #" + x.n + ": " + s.hits.map((h) => h[0] + ": " + h[1]).join(" | ")); }
    if (s.long.length) { longS++; n += s.long.length; }
  }
}
console.log("תשובות:", ans, "· עם חשד לשיבוש:", withHit, "· תשובות עם משפט מעל 25 מילים:", longS, "(" + n + " משפטים)");
