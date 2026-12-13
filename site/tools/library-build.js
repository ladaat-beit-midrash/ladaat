// מפת הספרייה ← הקוד (המשלב ב, 30.11.2026). בונה את הבלוק LIBRARY בתוך site/functions/ai/index.ts, בין הסימנים, רק מטבלאות שהבודק אישר
// (meta.approved === true) ושיש לכל ספר בהן era. כך הפריסה, לאתר הניסיון ולחי, נשארת קובץ אחד, index.ts.
//   node site\tools\library-build.js          בונה ומחליף את הבלוק
//   node site\tools\library-build.js --check  בודק שהבלוק בקוד זהה לטבלאות (לשער)
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const DIR = path.join(ROOT, "משרד", "עוזר-AI", "מפת-הספרייה");
const TS = path.join(ROOT, "site", "functions", "ai", "index.ts");
const START = "// LIBRARY-START (נבנה בידי site/tools/library-build.js מטבלאות מאושרות; לא לערוך ביד)", END = "// LIBRARY-END";
const lib = { files: [], books: {}, index: [], halCases: [], halRoutes: [], atlas: { people: {}, alias: {}, ambiguous: [], eras: [], files: [] }, gemaraFacts: { סוף: {}, משניות: {} } };
// the atlas (אנשים ורשת, בודק ב, 13.12.2026): only when its files are approved (meta.approved), packed by atlas-pack.js
{ const at = require("./atlas-pack.js").pack(false); lib.atlas = at; }
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".json") && x !== "תבנית.json").sort()) {
  let j; try { j = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch { continue; }
  if (!j?.meta || j.meta.approved !== true) continue;
  const books = Array.isArray(j.books) ? j.books : [];
  if (books.some((b) => !b.era)) { console.log("דילוג  " + f + ": ספר בלי era"); continue; }
  lib.files.push(f);
  for (const b of books) lib.books[b.id] = { he: b.he, sefaria: b.sefaria || null, otzaria: b.otzaria || null, era: b.era, ...(Array.isArray(b.aliases) && b.aliases.length ? { aliases: b.aliases.map(String) } : {}) };
  for (const x of j.index || []) if (Array.isArray(x.terms) && x.terms.length && lib.books[x.book] && x.place)
    lib.index.push({ terms: x.terms.map(String), book: x.book, place: String(x.place) });
}
// the cases of one sif (הלכה, 13.12.2026: חלק-נכון.json, 14 sifim and 32 cases, every clause found in the library's text)
try {
  const hc = JSON.parse(fs.readFileSync(path.join(ROOT, "משרד", "עוזר-AI", "הלכה", "חלק-נכון.json"), "utf8"));
  lib.halCases = (hc.sifim || []).map((x) => ({ ref: String(x.ref), cases: (x.cases || []).map((c) => ({ id: String(c.id), when: String(c.when), clause: String(c.clause), verdict: String(c.verdict) })) }));
  lib.files.push("הלכה/חלק-נכון.json");
} catch { /* no cases yet */ }
// the halacha's routing rules (הלכה, 13.12.2026: הלכה-ניתוב.json, 34 rules, 59 right and 0 wrong of 205 questions): the sif of a question
try {
  const hr = JSON.parse(fs.readFileSync(path.join(ROOT, "משרד", "עוזר-AI", "הלכה", "הלכה-ניתוב.json"), "utf8"));
  lib.halRoutes = (hr.rules || []).map((r) => ({ place: String(r.place), all: (r.all || []).map(String), not: (r.not || []).map(String) }));
  lib.files.push("הלכה/הלכה-ניתוב.json");
} catch { /* no rules yet */ }
// the small facts of the Gemara (גמרא ומשנה, גמרא-עובדות.json): the end of every tractate and the mishnayot of every chapter. The headings of
// the commentaries (דה, 3.6MB) stay out: they are for the tests only
try {
  const gf = JSON.parse(fs.readFileSync(path.join(DIR, "גמרא-עובדות.json"), "utf8"));
  lib.gemaraFacts = { סוף: gf.סוף || {}, משניות: gf.משניות || {} };
  lib.files.push("גמרא-עובדות.json (סוף, משניות)");
} catch { /* no facts yet */ }
const block = START + "\n// טבלאות: " + lib.files.join(", ") + "\nconst LIBRARY: { files: string[]; books: Record<string, { he: string; sefaria: string | null; otzaria: string | null; era: string; aliases?: string[] }>; index: { terms: string[]; book: string; place: string }[]; halCases: { ref: string; cases: { id: string; when: string; clause: string; verdict: string }[] }[]; halRoutes: { place: string; all: string[]; not: string[] }[]; atlas: { people: Record<string, { url: string; lines: string[] }>; alias: Record<string, string>; ambiguous: string[]; eras: { name: string; line: string; url: string }[]; files: string[] }; gemaraFacts: { סוף: Record<string, string>; משניות: Record<string, number[]> } } = " +
  JSON.stringify(lib) + ";\n" + END;
const src = fs.readFileSync(TS, "utf8");
const a = src.indexOf(START), b = src.indexOf(END);
if (a < 0 || b < 0) { console.log("נכשל  אין סימני LIBRARY ב-index.ts"); process.exit(1); }
const now = src.slice(a, b + END.length);
if (process.argv.includes("--check")) {
  if (now !== block) { console.log("נכשל  הבלוק LIBRARY ב-index.ts לא תואם לטבלאות המאושרות. להריץ: node site\\tools\\library-build.js"); process.exit(1); }
  console.log("LIBRARY תואם: " + lib.files.length + " טבלאות, " + Object.keys(lib.books).length + " ספרים, " + lib.index.length + " מקומות"); process.exit(0);
}
fs.writeFileSync(TS, src.slice(0, a) + block + src.slice(b + END.length));
console.log("נבנה: " + lib.files.join(", ") + " · " + Object.keys(lib.books).length + " ספרים, " + lib.index.length + " מקומות, " + Math.round(block.length / 1024) + "KB");
