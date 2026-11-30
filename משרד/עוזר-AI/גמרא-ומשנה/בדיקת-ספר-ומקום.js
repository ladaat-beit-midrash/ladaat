// shasFind: מראה מקום של ספריא (heRef) ← ספר ומקום לאוצריא. בלי רשת: node "משרד\עוזר-AI\גמרא-ומשנה\בדיקת-ספר-ומקום.js"
// הפורמט של ספריא: "מגילה ז׳ ב:י״ג" (דף, עמוד, ואחרי הנקודתיים מספר הקטע); "משנה ברכות א׳:ב׳" (פרק:משנה). נראה בסבב 1 (רשימות שיעורים כ״ב ב:ה׳)
const strip = (he) => String(he).replace(/["״׳']/g, "").trim();
// היום (ai 177)
function oldParse(ref, he0) {
  const he = strip(he0), m = he.match(/^(?:משנה\s+)?(.+?)\s+([א-ת]{1,3})(?:[\s:]+([א-ת]{1,3}))?$/);
  if (!m) return null;
  return /^Mishnah /.test(ref) ? { book: "משנה " + m[1], place: "פרק " + m[2] } : { book: m[1], place: m[2] + (m[3] ? " " + m[3] : "") };
}
// ההצעה: הבבלי הוא <מסכת> <דף> <א|ב>[:קטע]; המשנה היא משנה <מסכת> <פרק>[:משנה]. הקטע נזרק, והמקום נכתב כמו שהחבר כותב
function newParse(ref, he0) {
  const he = strip(he0).replace(/[–-].*$/, "").trim();   // a range ("ז ב:יג-ח א:ב") from its start
  if (/^Mishnah /.test(ref)) {
    const m = he.match(/^משנה\s+(.+?)\s+([א-ת]{1,3})(?::([א-ת]{1,3}))?$/);
    return m ? { book: "משנה " + m[1], place: "פרק " + m[2] + (m[3] ? " משנה " + m[3] : "") } : null;
  }
  const m = he.match(/^(.+?)\s+([א-ת]{1,3})\s+([אב])(?::[א-ת]{1,3})?$/);
  return m ? { book: m[1], place: m[2] + (m[3] === "ב" ? ":" : ".") } : null;
}
const T = [
  ["Megillah 7b:13", "מגילה ז׳ ב:י״ג", "מגילה", "ז:"], ["Makkot 23b:30", "מכות כ״ג ב:ל׳", "מכות", "כג:"], ["Berakhot 2a:1", "ברכות ב׳ א:א׳", "ברכות", "ב."],
  ["Bava Kamma 3b:10", "בבא קמא ג׳ ב:י׳", "בבא קמא", "ג:"], ["Bava Metzia 59b:5", "בבא מציעא נ״ט ב:ה׳", "בבא מציעא", "נט:"], ["Shabbat 21b:7", "שבת כ״א ב:ז׳", "שבת", "כא:"],
  ["Rosh Hashanah 16b:12", "ראש השנה ט״ז ב:י״ב", "ראש השנה", "טז:"], ["Avodah Zarah 2a:1", "עבודה זרה ב׳ א:א׳", "עבודה זרה", "ב."],
  ["Mishnah Berakhot 1:2", "משנה ברכות א׳:ב׳", "משנה ברכות", "פרק א משנה ב"], ["Mishnah Pesachim 1:1", "משנה פסחים א׳:א׳", "משנה פסחים", "פרק א משנה א"],
  ["Eruvin 13b:10-11", "עירובין י״ג ב:י׳-י״א", "עירובין", "יג:"], ["Yoma 85b", "יומא פ״ה ב", "יומא", "פה:"],
];
let bad = 0, oldBad = 0;
for (const [ref, he, book, place] of T) {
  const o = oldParse(ref, he), n = newParse(ref, he);
  const ok = n && n.book === book && n.place === place; if (!ok) bad++;
  const oOk = o && o.book === book; if (!oOk) oldBad++;
  console.log((ok ? "עבר " : "נכשל") + "  " + he + " → " + (n ? n.book + " | " + n.place : "null") + "    (היום: " + (o ? o.book + " | " + o.place : "null") + ")");
}
console.log("ההצעה: " + (T.length - bad) + "/" + T.length + ".  היום, ספר נכון: " + (T.length - oldBad) + "/" + T.length);
process.exit(bad ? 1 : 0);
