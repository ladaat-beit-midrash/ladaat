// Builds site/pwa/otzaria-catalog.json from the member's Otzaria library (seforim.db, opened READ-ONLY, never written).
// How to run:  node site/tools/otzaria/build-catalog.mjs ["<path to seforim.db>"]   (then deploy the site)
// Otzaria book ids and line numbers can change between library versions: rerun after the library is updated.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const DB = process.argv[2] || path.join(os.homedir(), "ספריית אוצריא", "ספריית אוצריא", "books", "seforim.db");
const OUT = path.join(here, "..", "..", "pwa", "otzaria-catalog.json");
// works outside the families below whose top-level table of contents is exported (so a place like "תורה ס" opens at the right spot)
const EXTRA_TOC = ['ליקוטי מוהר"ן', "ליקוטי הלכות", "ספר המידות", "סיפורי מעשיות",
  // זיהוי המקורות החכם (משה, 20.11.2026): משנה ברורה, ספרי חסידות ומחשבה. נתיבות שלום עוד לא בספריית אוצריא
  "משנה ברורה", "תניא", "נפש החיים", "מסילת ישרים", "הכוזרי", "שפת אמת", "גבורות השם", "נצח ישראל", "דרך חיים", "תפארת ישראל", "באר הגולה", "נתיבות עולם"];
const DEEP = { "תניא": "plain", "שפת אמת": "plain", "נפש החיים": "joined", 'ליקוטי מוהר"ן': "joined" };
// הכינויים שחברים כותבים, בצורה המנורמלת (בלי גרשיים): לספרים שלמעלה
const MANUAL_ALIASES = { "מב": "משנה ברורה", "המב": "משנה ברורה", "המשנה ברורה": "משנה ברורה", "ליקוטי אמרים": "תניא", "בעל התניא": "תניא", "התניא": "תניא",
  "נפהח": "נפש החיים", "הנפהח": "נפש החיים", "המסילה": "מסילת ישרים", "מסילה": "מסילת ישרים", "כוזרי": "הכוזרי", "ספר הכוזרי": "הכוזרי",
  "שפא": "שפת אמת", "השפא": "שפת אמת", "השפת אמת": "שפת אמת", "גבורות ה": "גבורות השם", "גבוה": "גבורות השם", "ליקום": "ליקוטי מוהרן", "ליקומ": "ליקוטי מוהרן" };

// the same normalisation the site uses (otzNorm in kikar.html): no vowel marks or quote marks, one space
export const norm = (s) => String(s || "").replace(/[\u0591-\u05C7]/g, "").replace(/["״׳'“”‘’`]/g, "").replace(/[־\-–,.:;()]/g, " ").replace(/\s+/g, " ").trim();
const gem = (s) => { let n = 0; for (const c of s) { const i = "אבגדהוזחטיכלמנסעפצקרשת".indexOf(c); if (i < 0) continue; n += i < 9 ? i + 1 : i < 18 ? (i - 8) * 10 : [100, 200, 300, 400][i - 18]; if (c === "ך") n += 0; } return n; };
const FIN = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };
const num = (s) => gem(String(s).replace(/[ךםןףץ]/g, (c) => FIN[c]));

const db = new DatabaseSync(DB, { readOnly: true });
const q = (s, ...p) => db.prepare(s).all(...p);
const meta = Object.fromEntries(q("select key,value from schema_meta").map((r) => [r.key, r.value]));
const books = q("select id,title,isBaseBook,totalLines from book");
const isCommentary = (t) => / על /.test(t);
const tocOf = (id) => q("select e.level,t.text,l.lineIndex li from tocEntry e join tocText t on t.id=e.textId left join line l on l.id=e.lineId where e.bookId=? order by e.id", id);
const k = {}, warn = [];
const stat = { g: 0, c: 0, t: 0, n: 0, bad: 0 };

for (const b of books) {
  if (!b.isBaseBook && !EXTRA_TOC.includes(b.title)) continue;
  // ספרים שהפרקים שלהם ברמה השנייה (משה, 20.11.2026): תניא ושפת אמת לפי שם הפרק או הפרשה, נפש החיים לפי ״שער א פרק ג״
  const deep = DEEP[b.title];
  let parent = "";
  const toc = deep ? tocOf(b.id).filter((x) => (x.level === 1 || x.level === 2) && x.li != null).map((x) => { if (x.level === 1) { parent = x.text; return x; } return { ...x, text: deep === "joined" ? parent + " " + x.text : x.text }; })
    : tocOf(b.id).filter((x) => x.level === 1 && x.li != null);
  const title = b.title;
  let key, ent;
  if (/^משנה תורה, הלכות /.test(title)) key = norm(title.replace(/^משנה תורה, /, ""));
  else key = norm(title);
  const dafs = toc.map((x) => x.text.match(/^דף ([א-ת]+)([.:])$/));
  if (toc.length > 5 && dafs.every(Boolean) && !/ירושלמי|תוספתא/.test(title)) {
    // Bavli: lines of each amud in order, starting at the first daf; null where an amud is missing
    const by = new Map(dafs.map((m, i) => [num(m[1]) * 2 + (m[2] === ":" ? 1 : 0), toc[i].li]));
    const first = Math.min(...by.keys()), last = Math.max(...by.keys());
    const arr = []; for (let i = first; i <= last; i++) arr.push(by.has(i) ? by.get(i) : null);
    ent = ["g", b.id, first, arr]; stat.g++;
  } else if ((/^(משנה |משנה תורה, הלכות )/.test(title) || b.id <= 39) && toc.length && toc.every((x) => /^פרק [א-ת]+$/.test(x.text))) {
    // chapters: the line of the first item (verse, mishna, halacha) of each chapter; item n is at first+n-1 (checked below; a negative number = a chapter whose items are not in plain order, only the chapter heading -number is opened)
    const chap = new Map(), lines = q("select lineIndex li, substr(content,1,12) c from line where bookId=? order by lineIndex", b.id);
    const byLine = new Map(lines.map((l) => [l.li, l.c]));
    const arr = []; let bad = 0;
    for (const x of toc) {
      const n = num(x.text.replace("פרק ", "")); if (!n) continue;
      const first = x.li + 1; arr[n - 1] = first;
      // every line up to the next heading must be item 1, 2, 3 ... in order, or the chapter is marked unusable (null) and the site falls back
      let ok = true; for (let i = 1; ; i++) { const c = byLine.get(first + i - 1); if (c == null || /^<h/.test(c)) break; const m = c.match(/^\(([א-ת]{1,3})\)/); if (!m || num(m[1]) !== i) { ok = false; break; } }
      if (!ok) { bad++; arr[n - 1] = -x.li; }
    }
    for (let i = 0; i < arr.length; i++) if (arr[i] == null) arr[i] = null;
    stat.bad += bad; if (bad) warn.push(`${title}: ${bad} chapters whose items do not start at (א)`);
    ent = ["c", b.id, arr, b.totalLines]; stat.c++;
  } else if (toc.length) {
    // the first of a repeated label stays (a later part with the same chapter names is reached by its own name)
    const seen = new Set(); ent = ["t", b.id, toc.map((x) => [norm(x.text), x.li]).filter((x) => !seen.has(x[0]) && seen.add(x[0]))]; stat.t++;
  }
  else { ent = ["n", b.id]; stat.n++; }
  if (k[key]) { warn.push("duplicate name: " + key + " (" + k[key][1] + " / " + b.id + "); the first stays"); continue; }
  k[key] = ent;
  b._key = key;
}
// shorthand names (acronyms) for the exported works
const keyOf = new Map(books.filter((b) => b._key).map((b) => [b.id, b._key]));
const a = {};
// no short names for daf, mishna or halacha works: a few letters there could swallow the start of a reference
for (const r of q("select bookId,term from book_acronym")) { const kk = keyOf.get(r.bookId); const t = norm(r.term); if (kk && (k[kk][0] === "g" || /^(משנה|הלכות)/.test(kk))) continue; if (kk && t && !k[t] && !a[t]) a[t] = kk; }
for (const [t, kk] of Object.entries(MANUAL_ALIASES)) if (k[kk] && !k[t] && !a[t]) a[t] = kk; else if (!k[kk]) warn.push("alias without its book: " + t + " -> " + kk);
// natural short names: "רמבם הלכות X" is handled by the site; "X" alone for a Rambam halacha book and for a Mishna tractate
const cat = { v: { library: "seforim.db db_version " + meta.db_version + ", schema " + meta.db_schema_version, dbVersion: meta.db_version, dbMtime: Math.round(fs.statSync(DB).mtimeMs), dbSize: fs.statSync(DB).size, books: books.length, made: new Date().toISOString().slice(0, 10) }, k, a };
fs.writeFileSync(OUT, JSON.stringify(cat));
console.log("written", OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + "KB", Object.keys(k).length + " works", Object.keys(a).length + " aliases", JSON.stringify(stat));
for (const w of warn.slice(0, 20)) console.log("warn:", w);
