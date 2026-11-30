// כותב את מפת-הספרייה\תנך-ומדרש-ומוסר.json בתבנית של המשלב ב (מפת-הספרייה\תבנית.json), מתוך מה שאומת בלבד:
// מפה-תנך-גולמי.json (ספריא: אינדקס, סכמה, מקום לדוגמה עם heRef; אוצריא: נתיב וכותרות) ו-מפה-תנך-שאלות-תוצאה.json (20 מקומות, הביטוי בלשון המקום).
//   node משרד\עוזר-AI\מפת-הספרייה\תנך-כתיבה.js      ואחר כך: node site\tools\tests\library-schema.js תנך-ומדרש-ומוסר.json
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");   // משרד/עוזר-AI/מפת-הספרייה
const RAW = JSON.parse(fs.readFileSync(path.join(ROOT, "משרד", "זמני", "מפה-תנך-גולמי.json"), "utf8"));
const TESTS = JSON.parse(fs.readFileSync(path.join(ROOT, "משרד", "זמני", "מפה-תנך-שאלות-תוצאה.json"), "utf8"));
const FILE = "תנך-ומדרש-ומוסר.json", OUT = path.join(__dirname, FILE);
const day = new Date().toISOString().slice(0, 10), dayHe = day.split("-").reverse().join(".");
const slug = (s) => s.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const plain = (s) => String(s || "").replace(/["״׳']/g, "").replace(/\s+/g, " ").trim();
const DOMAIN = { "תנ״ך": "tanach", "מפרשי התורה": "tanach", "מדרש": "midrash", "מוסר": "mussar" };
const INTENT = { "איפה": "where", "מקור": "source", "הסבר": "explain", "מה כתוב": "explain", "מדרש": "explain", "מי אמר": "who" };

// units and refForm from Sefaria's own schema: section names, lower case, a repeated one numbered ("Paragraph:Paragraph" → paragraph, paragraph2)
const unitsOf = (names) => { const seen = {}; return (names || []).map((n) => { const u = slug(n) || "section"; seen[u] = (seen[u] || 0) + 1; return seen[u] > 1 ? u + seen[u] : u; }); };
function form(r) {
  const g = r.grammar || {};
  if (g.kind === "simple") { const u = unitsOf(g.sections); return { title: g.form.split(" <")[0], units: u, refForm: g.form.split(" <")[0] + " " + u.map((x) => "{" + x + "}").join(":") }; }
  const nodes = g.nodes || [], title = nodes[0].form.split(" <")[0].split(", ")[0];
  const def = nodes.find((n) => n.default);
  if (def) { const u = unitsOf(def.sections); return { title, units: u, refForm: title + " " + u.map((x) => "{" + x + "}").join(":"), parts: nodes.filter((n) => !n.default).map((n) => n.en) }; }
  // a book of named parts ("Midrash Tanchuma, Bereshit 1:1", "Mekhilta DeRabbi Yishmael, Tractate Pischa 1:1"): {part} is one of extra.parts
  const main = nodes.find((n) => !/introduction|preface|baraita/i.test(n.en)) || nodes[0], u = unitsOf(main.sections);
  return { title, units: ["part", ...u], refForm: title + ", {part} " + u.map((x) => "{" + x + "}").join(":"), parts: nodes.map((n) => n.en) };
}

const books = [], gaps = [], parts = {}, idOf = {};
for (const r of RAW) {
  if (!r.ok) { gaps.push({ he: r.he, sefaria: r.title, why: r.why || "לא אומת" }); continue; }
  const f = form(r), id = slug(f.title);
  idOf[r.title] = id; idOf[f.title] = id;
  if (f.parts && f.parts.length) parts[id] = f.parts.slice(0, 60);
  books.push({
    id, he: r.he.replace(/"/g, "״"), aliases: [...new Set([plain(r.he)].filter((a) => a !== r.he.replace(/"/g, "״")))],
    sefaria: f.title, sefariaPath: [...(r.categories || []), f.title].join("/"),
    otzaria: r.otzaria || null, refForm: f.refForm, units: f.units,
    checked: "ספריא, " + dayHe + ": האינדקס, ו-" + r.sample + " נפתח עם טקסט (" + (r.sampleCheck?.heRef || "") + ")" + (r.otzaria ? "; אוצריא: הנתיב בקטלוג" : ""),
    family: r.family, ...(r.commentator ? { commentator: r.commentator } : {}),
  });
}
const ids = (pred) => books.filter(pred).map((b) => b.id);
const readOrder = {
  where: { books: ids((b) => b.family === "תנ״ך"), max: 2, _doc: "איפה כתוב פסוק: הפסוק עצמו, קישור אחד או שניים" },
  source: { books: [...ids((b) => b.family === "תנ״ך"), ...ids((b) => b.family === "מדרש")], max: 4, _doc: "מקור לביטוי: הפסוק, ואחריו המדרש" },
  explain: { books: [...["Rashi", "Ramban", "Ibn Ezra", "Sforno", "Or HaChaim", "Malbim"].flatMap((c) => ids((b) => b.commentator === c)), ...ids((b) => b.family === "מדרש")], max: 4, _doc: "פירוש פסוק: רש״י, רמב״ן, אבן עזרא, ספורנו, אור החיים, מלבי״ם, ואחריהם המדרש. רק המפרש על אותו ספר" },
  compare: { books: ids((b) => b.family === "מפרשי התורה"), max: 4, _doc: "השוואת פירושים: אחד לכל שיטה" },
  who: { books: ids((b) => b.family === "מדרש"), max: 2, _doc: "מי אמר: המדרש שבו נאמר" },
  personal: { books: ids((b) => b.family === "מוסר"), max: 2, _doc: "מידות ועבודת ה׳: מסילת ישרים, שערי תשובה, אורחות צדיקים" },
};
const placeOf = (ref, book) => { const b = books.find((x) => x.id === book); return b ? ref.slice(b.sefaria.length).replace(/^,?\s*/, "") : ref; };
const okTests = TESTS.filter((t) => t.ok);
const index = okTests.map((t) => ({
  terms: [t.phrase], book: idOf[t.book], place: placeOf(t.ref, idOf[t.book]), sefariaRef: t.ref,
  checked: "ספריא, " + dayHe + ": ״" + t.phrase + "״ בלשון " + t.heRef, note: "",
}));
const patterns = [
  { id: "tanach-where-quote", re: "(?:^|\\s)(?:איפה|היכן)\\s.*״[^״]{3,}״", domain: "tanach", intent: "where", action: "read:index",
    examples: ["איפה כתוב ״ואהבת לרעך כמוך״?", "איפה כתוב ״הבל הבלים״?", "איפה כתוב ״אהיה אשר אהיה״?"] },
  { id: "tanach-commentator", re: "(?:^|\\s)ה?(?:רש[״\"]?י|רמב[״\"]?ן|אבן עזרא|ספורנו|אור החיים|מלבי[״\"]?ם)\\s+(?:אומר|כותב|מפרש|על)\\s", domain: "tanach", intent: "explain", action: "read:index",
    examples: ["מה רש״י אומר על הפסוק הראשון בתורה?", "מה הרמב״ן כותב על ״לך לך״?", "מה אבן עזרא מפרש בפסוק הזה?"] },
  { id: "mussar-book", re: "(?:^|\\s)(?:מסילת ישרים|שערי תשובה|אורחות צדיקים)(?=\\s|[?.!,״]|$)", domain: "mussar", intent: "personal", action: "read:index",
    examples: ["מה כתוב בפתיחה של מסילת ישרים?", "במה פותח רבנו יונה את שערי תשובה?", "מה אומר ספר אורחות צדיקים על ענווה?"] },
];
const tests = okTests.map((t) => ({ q: t.q, expect: { domain: DOMAIN[t.domain] || "tanach", intent: INTENT[t.intent] || "where", book: idOf[t.book], place: placeOf(t.ref, idOf[t.book]) } }));
const doc = {
  meta: { file: FILE, domain: "tanach", layers: [2, 3], owner: "עוזר AI: מקורות וחיפוש", approver: "בודק ג", approved: false, updated: day,
    _doc: "תנ״ך ומפרשיו, מדרש ומוסר. כל ספר נבדק מול ספריא עצמה (/api/v2/raw/index, ומקום לדוגמה ב-/api/v3/texts עם טקסט עברי ו-heRef), דרך אתר הניסיון (pg_net), ומול קטלוג אוצריא והכותרות בקובץ עצמו. כל שורה ב-index: הביטוי נמצא בלשון המקום. שום שורה מהזיכרון. הבונים: משרד\\זמני\\מפה-תנך-בונה.js, מפה-תנך-שאלות.js, מפה-תנך-כתיבה.js" },
  books, readOrder, index, patterns, tests,
  extra: {
    parts,
    grammar: {
      sefaria: "ההפניה: refForm, בשמות המדויקים של ספריא (Sha'arei Teshuvah, Mekhilta DeRabbi Yishmael). ספר של חלקים: {part} הוא אחד מ-extra.parts. הכתובת: https://www.sefaria.org/ ואחריה ההפניה, רווח=_ (: ו-, נשארים). heRef הוא הנוסח העברי בטקסט ובקישור (fixSources, checkLinks)",
      otzaria: "הקובץ: raw.githubusercontent.com/Sivan22/otzaria-library/<SHA>/אוצריא/<otzaria>. sources חותך לפי כותרות: ״פרק <אות>״ ב-h2 הוא p<מספר> (cut), וכותרות עמוקות יותר ב-cutDeep. בתנ״ך: h2 פרק, והפסוקים שורות בתוכו. רש״י ומלבי״ם: h2 פרק, h3 פסוק. רמב״ן, אבן עזרא, ספורנו, אור החיים: הקדמה ב-h2, h3 פרק, h4 פסוק. מדרש רבה: h2 פרק. מסילת ישרים: הקדמה ב-h2, h3 פרק",
      link: "otzaria://open/book/<id>?index=<שורה> מהקטלוג שבדף (otzResolve); בלי התאמה: otzaria://open/detection?q=<המקום>",
    },
    otzHeadings: Object.fromEntries(RAW.filter((r) => r.otzHeadings && r.otzHeadings.length).map((r) => [idOf[r.title], r.otzHeadings])),
    gaps,
  },
};
fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + "\n");
console.log("ספרים " + books.length + ", index " + index.length + ", בדיקות " + tests.length + ", פערים " + gaps.length);
