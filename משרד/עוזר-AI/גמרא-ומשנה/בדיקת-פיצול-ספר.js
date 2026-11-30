// פיצול ספר ומקום שנדבקו (בודק א, סבב 2: ״ספר בשם ׳מגילה ז׳״). לפני otzBookPath, כשהמקום ריק או כשהספר נגמר בדף.
// node "משרד\עוזר-AI\גמרא-ומשנה\בדיקת-פיצול-ספר.js"
const TR = Object.keys(require("./ספריא-מסכתות.json")).filter((k) => !/^משנה /.test(k));   // 37 מסכתות הבבלי, השמות של אוצריא
function splitBookPlace(book0, place0) {
  const book = String(book0 || "").replace(/["״׳']/g, "").replace(/^(?:מסכת|גמרא|בבלי)\s+/, "").replace(/\s+/g, " ").trim();
  const place = String(place0 || "").trim();
  // the longest tractate name at the start, then a daf ("ז", "כג:", "ב.", "ג ע״ב", "דף ג עמוד ב")
  const tr = TR.filter((t) => book === t || book.startsWith(t + " ")).sort((a, b) => b.length - a.length)[0];
  if (!tr || book === tr) return { book: book0, place: place0 };
  const rest = book.slice(tr.length).trim().replace(/^דף\s+/, "");
  if (!/^[א-ת]{1,3}(?:\s*[.:]|\s+(?:עמוד\s+|ע)?[אב])?$/.test(rest)) return { book: book0, place: place0 };
  // a place that is only a side ("ב", "עמוד ב") belongs to the daf in the book: "בבא מציעא נט" + "ב" is נט:
  return { book: tr, place: !place ? rest : /^(?:עמוד\s+|ע)?[אב]$/.test(place) ? rest + " " + place : place };
}
const T = [["מגילה ז", "", "מגילה", "ז"], ["מכות כג:", "", "מכות", "כג:"], ["ברכות ב.", "", "ברכות", "ב."], ["בבא קמא ג עב", "", "בבא קמא", "ג עב"],
  ["בבא מציעא נט", "ב", "בבא מציעא", "נט ב"], ["מסכת שבת כא", "", "שבת", "כא"], ["ראש השנה טז:", "", "ראש השנה", "טז:"], ["עבודה זרה ב", "", "עבודה זרה", "ב"],
  ["יומא דף פה עמוד ב", "", "יומא", "פה עמוד ב"], ["בבא בתרא", "דף ב", "בבא בתרא", "דף ב"], ["משנה ברורה", "סימן א", "משנה ברורה", "סימן א"], ["תניא", "פרק ב", "תניא", "פרק ב"]];
let bad = 0;
for (const [b, p, wb, wp] of T) { const r = splitBookPlace(b, p); const ok = r.book === wb && r.place === wp; if (!ok) bad++;
  console.log((ok ? "עבר " : "נכשל") + "  ״" + b + "״ + ״" + p + "״ → " + r.book + " | " + r.place); }
console.log((T.length - bad) + "/" + T.length); process.exit(bad ? 1 : 0);
