// בדיקת הלכה-ניתוב.json: כל שאלות מאגר ההלכה הפעילות (בלי שרשראות ומשנ״ב) והווריאציות, מול המקום שבמפתח.
// node משרד\עוזר-AI\הלכה\הלכה-ניתוב-בדיקה.js   (יוצא בקוד 1 כשיש ניתוב שגוי: ״אין ניתוב״ מותר, ״שגוי״ אסור)
const fs = require("fs"), path = require("path");
const T = JSON.parse(fs.readFileSync(path.join(__dirname, "הלכה-ניתוב.json"), "utf8"));
// without nikkud, gershayim and punctuation, so "רצה," is the word רצה (13.12, a free question missed on the comma)
const P = (s) => String(s || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " ").trim();
// ---- the code proposed for halachaAnswer, before the Shulchan Arukh search ----
function routeHalacha(q) {
  const t = P(q); let best = null, tie = false;
  for (const r of T.rules) {
    if (!r.all.every((x) => new RegExp(x).test(t)) || (r.not || []).some((x) => new RegExp(x).test(t))) continue;
    const n = r.all.length;
    if (!best || n > best.n) { best = { n, place: r.place }; tie = false; } else if (n === best.n && r.place !== best.place) tie = true;
  }
  return best && !tie ? best.place : null;
}
module.exports = { routeHalacha };
if (require.main !== module) return;
const D = path.join(__dirname, "..", "מאגר");
const R = new Set(JSON.parse(fs.readFileSync(path.join(D, "הלכה-מוחלפות.json"), "utf8")).שאלות.map((x) => x.id));
const bank = fs.readdirSync(D).filter((f) => /^הלכה-מנה-\d+\.jsonl$/.test(f)).flatMap((f) => fs.readFileSync(path.join(D, f), "utf8").trim().split("\n").map(JSON.parse))
  .filter((x) => !R.has(x.id) && !/משנ/.test(x.מפתח.מקום) && x.סוג !== "מקור לדין, שרשרת" && x.סוג !== "מלכודת")
  .map((x) => ({ id: x.id, q: x.שאלה, want: x.מפתח.מקום.replace(/^(או״ח|יו״ד|אה״ע|חו״מ)\s/, (m, p) => ({ "או״ח": "אוח", "יו״ד": "יוד", "אה״ע": "אהע", "חו״מ": "חומ" })[p] + ":") }));
const V = JSON.parse(fs.readFileSync(path.join(__dirname, "שאלות.json"), "utf8")).filter((x) => x.n >= 101);
const VW = { 101: "אוח:188:6", 102: "אוח:188:6", 103: "אוח:294:1", 104: "אוח:294:1", 105: "אוח:206:1", 106: "אוח:206:1", 107: "אוח:167:8", 108: "אוח:167:8", 109: "אוח:117:5", 110: "אוח:117:5", 111: "אוח:118:1", 112: "אוח:582:1", 113: "אוח:184:4", 114: "אוח:184:4", 115: "אוח:58:1", 116: "אוח:58:6" };
const all = [...bank, ...V.map((x) => ({ id: "וריאציה-" + x.n, q: x.q, want: VW[x.n] }))];
let ok = 0, wrong = 0, none = 0; const bad = [];
for (const x of all) { const got = routeHalacha(x.q); if (!got) none++; else if (got === x.want) ok++; else { wrong++; bad.push("✗ " + x.id + " | " + x.q.slice(0, 60) + " → " + got + " (צפוי " + x.want + ")"); } }
console.log(bad.join("\n"));
console.log("נותבו נכון: " + ok + " | שגוי: " + wrong + " | בלי ניתוב (לחיפוש הקיים): " + none + " | מתוך " + all.length);
process.exit(wrong ? 1 : 0);
