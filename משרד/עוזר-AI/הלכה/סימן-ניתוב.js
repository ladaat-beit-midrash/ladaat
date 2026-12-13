// ניתוב כללי לסימן בשו״ע: מילות השאלה מול כותרת הסימן ומונחי האינדקס של הלכה.json, במשקל IDF (מילה נדירה שווה יותר),
// עם סף ומרווח מהסימן השני. לא נבנה משאלות: רק מהכותרות ומהאינדקס המאושר. node משרד\עוזר-AI\הלכה\סימן-ניתוב.js
const fs = require("fs"), path = require("path");
const H = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "מפת-הספרייה", "הלכה.json"), "utf8"));
const P = (s) => String(s || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/[^א-ת ]/g, " ").replace(/\s+/g, " ").trim();
const STOP = new Set("של על את אם מה מי לא כן גם או אבל כי זה זו זאת יש אין הוא היא הם אני אתה לי לו לה עם כל עוד כבר רק אחרי לפני בין אחר אחד שני דין דיני הדין מותר אסור צריך חייב אפשר האם מתי איך כמה איזה איזו למה עושים מה דבר ובו סעיף סעיפים סימן הלכות ענין".split(" "));
const stem = (w) => w.replace(/^(?:וה|וב|ול|ומ|וש|שה|שב|של|מה|כש|וכ|ו|ה|ב|ל|מ|ש|כ)(?=[א-ת]{3,})/, "").replace(/(?:ים|ות|תי|נו|ה)$/, (m, i, s) => s.length - m.length >= 3 ? "" : m);
const toks = (s) => [...new Set(P(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w)).map(stem).filter((w) => w.length > 1))];
const PART = { "sa-oc": "אוח", "sa-yd": "יוד", "sa-eh": "אהע", "sa-cm": "חומ" }, RP = { "או״ח": "sa-oc", "יו״ד": "sa-yd", "אה״ע": "sa-eh", "חו״מ": "sa-cm" };
// documents: siman title + the index terms that point into it
const docs = new Map();
for (const [book, titles] of Object.entries(H.extra.simanTitles)) for (const [n, t] of Object.entries(titles)) docs.set(PART[book] + ":" + n, toks(t));
for (const e of H.index) { const k = PART[e.book] + ":" + e.place.split(":")[0]; const d = docs.get(k) || []; docs.set(k, [...new Set([...d, ...e.terms.flatMap(toks)])]); }
const df = new Map(); for (const d of docs.values()) for (const w of d) df.set(w, (df.get(w) || 0) + 1);
const N = docs.size, idf = (w) => Math.log(N / (df.get(w) || N));
function routeSiman(q, minScore = 7, margin = 1.35) {
  const qt = toks(q); const sc = [];
  for (const [k, d] of docs) { let s = 0; for (const w of qt) if (d.includes(w)) s += idf(w); if (s > 0) sc.push([k, s]); }
  sc.sort((a, b) => b[1] - a[1]);
  if (!sc.length || sc[0][1] < minScore || (sc[1] && sc[0][1] < sc[1][1] * margin)) return null;
  return sc[0][0];
}
module.exports = { routeSiman };
if (require.main !== module) return;
const D = path.join(__dirname, "..", "מאגר");
const R = new Set(JSON.parse(fs.readFileSync(path.join(D, "הלכה-מוחלפות.json"), "utf8")).שאלות.map((x) => x.id));
const bank = fs.readdirSync(D).filter((f) => /^הלכה-מנה-\d+\.jsonl$/.test(f)).flatMap((f) => fs.readFileSync(path.join(D, f), "utf8").trim().split("\n").map(JSON.parse))
  .filter((x) => !R.has(x.id) && !/משנ/.test(x.מפתח.מקום) && x.סוג !== "מקור לדין, שרשרת" && x.סוג !== "מלכודת")
  .map((x) => { const m = x.מפתח.מקום.match(/^(\S+)\s(\d+)/); return { q: x.שאלה, want: PART[RP[m[1]]] + ":" + m[2] }; });
const args = process.argv.slice(2).map(Number); const minS = args[0] || 7, mar = args[1] || 1.35;
let ok = 0, wrong = 0, none = 0; const bad = [];
for (const x of bank) { const g = routeSiman(x.q, minS, mar); if (!g) none++; else if (g === x.want) ok++; else { wrong++; if (bad.length < 15) bad.push("✗ " + x.q.slice(0, 55) + " → " + g + " (צפוי " + x.want + ")"); } }
console.log(bad.join("\n")); console.log("סף " + minS + ", מרווח " + mar + ": נכון " + ok + " | שגוי " + wrong + " | בלי " + none + " | מתוך " + bank.length);
