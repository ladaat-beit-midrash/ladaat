// מפת הספרייה (משה, 30.11.2026): בודק שכל קובץ תחום ב-משרד\עוזר-AI\מפת-הספרייה בנוי לפי תבנית.json, לפני שהמשלב מחבר אותו
// ל-site/functions/ai/library.json. בלי רשת.   node site\tools\tests\library-schema.js [קובץ]
// קובץ שעוד אין בו meta מדווח כ״עוד לא בתבנית״, ולא נכשל. קובץ עם meta חייב לעבור הכול
const fs = require("fs"), path = require("path");
const DIR = process.env.LIB_DIR || path.join(__dirname, "..", "..", "..", "משרד", "עוזר-AI", "מפת-הספרייה");
// "all" and "any": a check of layer 7 holds in every domain and intent (בודק-סופי.json)
const DOMAINS = ["all", "halacha", "gemara", "machshava", "kabbala", "chassidut", "mussar", "tanach", "midrash", "people", "site"];
const INTENTS = ["any", "din", "source", "explain", "who", "where", "compare", "followup", "personal"];
const ERAS = ["תנאים", "אמוראים", "סבוראים", "גאונים", "ראשונים", "אחרונים", "דורנו"];
const ACTION = /^(?:route:[a-z]+|read:index|read:book:[\w-]+|check:[\w-]+|refuse|ask)$/;
const only = process.argv[2];
let bad = 0, checked = 0;
const noEra = {};
const fail = (f, m) => { bad++; console.log("נכשל  " + f + ": " + m); };
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".json") && x !== "תבנית.json" && (!only || x === only))) {
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch (e) { fail(f, "JSON לא תקין: " + e.message); continue; }
  if (!j || typeof j !== "object" || !j.meta) { console.log("עוד לא בתבנית  " + f); continue; }
  checked++;
  const m = j.meta;
  if (m.file !== f) fail(f, "meta.file צריך להיות שם הקובץ");
  if (!DOMAINS.includes(m.domain)) fail(f, "meta.domain לא מוכר: " + m.domain);
  for (const k of ["owner", "approver", "updated"]) if (!m[k]) fail(f, "חסר meta." + k);
  const books = Array.isArray(j.books) ? j.books : [], ids = new Set();
  for (const b of books) {
    if (!b.id || ids.has(b.id)) fail(f, "ספר בלי id, או id כפול: " + b.id); ids.add(b.id);
    if (!b.he || !b.checked) fail(f, "ספר " + b.id + ": חסר he או checked");
    // era from a source, never computed (the manager, 30.11.2026)
    // until every head has added it: reported, and the table is not connected to library.json without it; a wrong value fails at once
    if (b.era == null || !b.eraSource) noEra[f] = (noEra[f] || 0) + 1;
    else if (!ERAS.includes(b.era)) fail(f, "ספר " + b.id + ": era לא מוכר, אחד מ: " + ERAS.join(", "));
    if (b.refForm) for (const u of b.units || []) if (!b.refForm.includes("{" + u + "}")) fail(f, "ספר " + b.id + ": refForm בלי {" + u + "}");
  }
  for (const [intent, o] of Object.entries(j.readOrder || {})) {
    if (intent.startsWith("_")) continue;
    if (!INTENTS.includes(intent)) fail(f, "readOrder: כוונה לא מוכרת " + intent);
    for (const id of (o && o.books) || []) if (!ids.has(id)) fail(f, "readOrder." + intent + ": אין ספר " + id);
  }
  for (const [i, x] of (j.index || []).entries()) {
    if (!Array.isArray(x.terms) || !x.terms.length) fail(f, "index " + i + ": אין terms");
    if (!ids.has(x.book)) fail(f, "index " + i + ": אין ספר " + x.book);
    if (!x.place || !x.checked) fail(f, "index " + i + ": חסר place או checked");
  }
  const pids = new Set();
  for (const p of j.patterns || []) {
    if (!p.id || pids.has(p.id)) fail(f, "pattern בלי id, או id כפול: " + p.id); pids.add(p.id);
    let re; try { re = new RegExp(p.re); } catch (e) { fail(f, "pattern " + p.id + ": רגקס לא תקין"); continue; }
    if (p.domain && !DOMAINS.includes(p.domain)) fail(f, "pattern " + p.id + ": domain לא מוכר");
    if (p.intent && !INTENTS.includes(p.intent)) fail(f, "pattern " + p.id + ": intent לא מוכר");
    if (!ACTION.test(String(p.action || ""))) fail(f, "pattern " + p.id + ": action לא מוכר: " + p.action);
    const ex = p.examples || [];
    if (ex.length !== 3) fail(f, "pattern " + p.id + ": צריך בדיוק 3 דוגמאות");
    for (const e of ex) if (!re.test(e)) fail(f, "pattern " + p.id + ": הדוגמה ״" + e + "״ לא תואמת");
  }
  const tests = j.tests || [];
  if (tests.length < 20) fail(f, "רק " + tests.length + " שאלות בדיקה, צריך 20 לפחות");
  for (const [i, t] of tests.entries()) {
    if (!t.q || !t.expect || typeof t.expect !== "object") { fail(f, "בדיקה " + i + ": חסר q או expect"); continue; }
    if (t.expect.book && !ids.has(t.expect.book) && f !== "אנשים.json") fail(f, "בדיקה " + i + ": אין ספר " + t.expect.book);
    if (t.expect.domain && !DOMAINS.includes(t.expect.domain)) fail(f, "בדיקה " + i + ": domain לא מוכר");
  }
  if (!bad) console.log("עבר  " + f + ": " + books.length + " ספרים, " + (j.index || []).length + " מקומות, " + (j.patterns || []).length + " ביטויים, " + tests.length + " בדיקות");
}
for (const [f, n] of Object.entries(noEra)) console.log("חסר era  " + f + ": " + n + " ספרים בלי era או eraSource (חובה לפני חיבור ל-library.json)");
console.log(bad ? bad + " כשלים" : "נבדקו " + checked + " קבצים בתבנית, בלי כשל");
process.exit(bad ? 1 : 0);
