// 20 שאלות בדיקה למפת ״גמרא ומשנה״ (כלל 3 במפת-הספרייה.md). בלי רשת. המשלב מריץ את זה בשער:
//   node "משרד\עוזר-AI\מפת-הספרייה\גמרא-ומשנה-בדיקה.js"
// לכל שאלה: התחום, הספר והמקום שהקוד צריך להגיע אליהם מהמפה בלבד, בלי מודל.
// השכבות: 1. מראה מקום מפורש (parseRef מ-גמרא-ומשנה\בדיקת-מראה-מקום.js). 2. אינדקס הסוגיות: ביטוי מהשאלה, או שם הסוגיה.
const path = require("path"), fs = require("fs");
const MAP0 = JSON.parse(fs.readFileSync(path.join(__dirname, "גמרא-ומשנה.json"), "utf8"));
const MAP = MAP0.extra || MAP0;   // the old fields live in extra, since the template (30.11)
// parseRef from the unit tests file, without running its tests
const src = fs.readFileSync(path.join(__dirname, "..", "גמרא-ומשנה", "בדיקת-מראה-מקום.js"), "utf8").split("// [מה שהחבר כתב")[0]
  .replace('require("./סוף-מסכתות.json")', 'require(' + JSON.stringify(path.join(__dirname, "..", "גמרא-ומשנה", "סוף-מסכתות.json")) + ')');
const parseRef = new Function("require", src + "\nreturn parseRef;")(require);
const flat = (s) => String(s).replace(/[֑-ׇ]/g, "").replace(/["״׳'?!.,:;()]/g, " ").replace(/\s+/g, " ").trim();
function locate(q) {
  // a sugya by its saying or its name, when the question names no place (the longest match wins)
  const fq = " " + flat(q) + " ";
  const hit = MAP.סוגיות.map((s) => ({ s, n: [s.ביטוי, s.סוגיה.split(":").pop()].map(flat).filter((x) => x.length > 5 && fq.includes(" " + x + " ")).reduce((a, x) => Math.max(a, x.length), 0) }))
    .filter((x) => x.n).sort((a, b) => b.n - a.n)[0];
  const r = parseRef(q);
  if (r && r.key) return { תחום: r.yer ? "ירושלמי" : /^משנה /.test(r.book) ? "משנה" : "בבלי", ספר: r.book, מקום: r.key, ...(r.beyond ? { מעבר: true } : {}) };
  if (r && r.yer) return { תחום: "ירושלמי", ספר: r.book, מקום: null };
  if (hit) return { תחום: "בבלי", ספר: hit.s.מסכת, מקום: hit.s.דף };
  if (r && r.book) return { תחום: /^משנה /.test(r.book) ? "משנה" : "בבלי", ספר: r.book, מקום: null };
  return null;
}
const T = JSON.parse(fs.readFileSync(path.join(__dirname, "גמרא-ומשנה-בדיקה-שאלות.json"), "utf8"));
let bad = 0;
for (const [q, dom, book, place, over] of T) {
  const r = locate(q) || {};
  const ok = r.תחום === dom && r.ספר === book && (r.מקום ?? null) === place && !!r.מעבר === !!over;
  if (!ok) bad++;
  console.log((ok ? "עבר " : "נכשל") + "  " + q + " → " + (r.תחום || "—") + " | " + (r.ספר || "—") + " | " + (r.מקום ?? "—") + (r.מעבר ? " | מעבר לסוף" : "") +
    (ok ? "" : "   (צריך: " + dom + " | " + book + " | " + place + ")"));
}
// sanity of the map itself
const errs = [];
if (MAP.סוגיות.length < 200) errs.push("פחות מ-200 סוגיות: " + MAP.סוגיות.length);
for (const t of MAP.מסכתות) if (t.בבלי && !/^\d+[ab]$/.test(t.בבלי["דף אחרון"])) errs.push("דף אחרון חסר: " + t.שם);
for (const s of MAP.סוגיות) { const t = MAP.מסכתות.find((x) => x.שם === s.מסכת); const e = t?.בבלי?.["דף אחרון"]; if (!e) errs.push("סוגיה במסכת לא ידועה: " + s.סוגיה); }
errs.forEach((e) => console.log("שגיאה במפה: " + e));
console.log((T.length - bad) + "/" + T.length + (errs.length ? ", ושגיאות במפה: " + errs.length : ", המפה תקינה (" + MAP.סוגיות.length + " סוגיות, " + MAP.מסכתות.length + " מסכתות, " + MAP.מפרשים.length + " מפרשים)"));
process.exit(bad || errs.length ? 1 : 0);
