// בדיקת ביטוי העמוד שבהצעה 1 (otzPlaceKey, ענף הבבלי), בלי רשת: node "משרד\עוזר-AI\גמרא-ומשנה\בדיקת-עמוד.js"
const GEMS = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ך: 20, ל: 30, מ: 40, ם: 40, נ: 50, ן: 50, ס: 60, ע: 70, פ: 80, ף: 80, צ: 90, ץ: 90, ק: 100, ר: 200, ש: 300, ת: 400 };
const libNum = (v) => { v = String(v || "").replace(/["'׳״\s]/g, ""); return /^\d+$/.test(v) ? Number(v) : [...v].reduce((n, ch) => n + (GEMS[ch] || 0), 0); };
// ההצעה: "עמוד ב", "ע״ב", "ב" אחרי רווח, ":"; ובלי סימן עמוד: null בצד, כדי לקרוא את שני העמודים
function bavliKey(place) {
  const s = String(place).replace(/["״׳']/g, "").replace(/\s+/g, " ").trim();
  const m = s.match(/^(?:דף )?([א-ת]{1,3})(?:\s*(עא|עב|\.|:)|\s+(?:עמוד |ע )?([אב]))?(?![א-ת])/);
  if (!m) return null;
  const n = libNum(m[1]); if (!n) return null;
  const side = m[2] === "עב" || m[2] === ":" || m[3] === "ב" ? "b" : m[2] || m[3] ? "a" : "";
  return n + side;   // "" = no side written: read both
}
const T = [["דף כא:", "21b"], ["כא:", "21b"], ["דף כא ב", "21b"], ["כא ע״ב", "21b"], ["דף כא עמוד ב", "21b"], ["כא ע\"ב", "21b"], ["דף כא.", "21a"],
  ["דף כא עמוד א", "21a"], ["כא ע״א", "21a"], ["דף כא", "21"], ["דף יג עמוד ב", "13b"], ["דף ב.", "2a"], ["דף קכ.", "120a"], ["סד", "64"]];
let bad = 0;
for (const [p, want] of T) { const got = bavliKey(p); if (got !== want) bad++; console.log((got === want ? "עבר " : "נכשל") + "  " + p + " → " + got + (got === want ? "" : " (צריך " + want + ")")); }
console.log(bad ? bad + " נכשלו" : "כולם עברו (" + T.length + ")");
process.exit(bad ? 1 : 0);
