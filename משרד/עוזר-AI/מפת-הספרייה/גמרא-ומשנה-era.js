// era לכל ספר במפת גמרא ומשנה (המשלב ב, 30.11: ״הערך ממקור, לא מחישוב״). רץ פעם אחת עם רשת, וכותב גמרא-ומשנה-era.json, שהבונה קורא.
//   node "משרד\עוזר-AI\מפת-הספרייה\גמרא-ומשנה-era.js"
// הסדר: 1. השדה era באינדקס של ספריא (/api/v2/raw/index), כשהכותרת שחזרה זהה. 2. הקטגוריה שם (״Rishonim on…״ / ״Acharonim on…״).
//        3. תיקיית אוצריא (״ראשונים״ / ״אחרונים״). סתירה בין המקורות נכתבת ב-eraSource, והערך לפי הסדר הזה.
// גם: השם בספריא לירושלמי (Jerusalem Talmud X), שעוד לא אומת, נבדק כאן לפי זהות הכותרת.
const { execFileSync } = require("child_process"), fs = require("fs"), path = require("path");
const M = require("./גמרא-ומשנה.json");
// 4. the generation in the local Otzaria database (book_generation), by the book's own file: written by the Python step, גמרא-ומשנה-דור-אוצריא.json
const GEN = require("./גמרא-ומשנה-דור-אוצריא.json");
const fromGen = (id) => { const g = GEN[id]?.דור; return g === "ראשונים" || g === "אחרונים" || g === "גאונים" ? g : g === "מחברי זמננו" ? "דורנו" : null; };
const CODE = { T: "תנאים", A: "אמוראים", GN: "גאונים", RI: "ראשונים", AH: "אחרונים", CO: "דורנו" };
const cache = {};
const get = (t) => { if (t in cache) return cache[t];
  try { cache[t] = JSON.parse(execFileSync("curl", ["--ssl-no-revoke", "-s", "-m", "25", "-A", "LadaatStudyHall/1.0", "https://www.sefaria.org/api/v2/raw/index/" + encodeURIComponent(t)], { encoding: "utf8" })); }
  catch { cache[t] = {}; } return cache[t]; };
const fromCat = (cats) => { const c = (cats || []).join("/"); return /Rishonim on/.test(c) ? "ראשונים" : /Acharonim on|Commentary/.test(c) && /Acharonim/.test(c) ? "אחרונים" : null; };
const fromFolder = (p) => /(?:^|\/)ראשונים\//.test(p || "") ? "ראשונים" : /(?:^|\/)אחרונים\//.test(p || "") ? "אחרונים" : /(?:^|\/)מחברי זמננו\//.test(p || "") ? "דורנו" : null;
const out = {};
for (const b of M.books) {
  // the Sefaria title to ask: the book itself, or one tractate of a commentator, or the Yerushalmi tractate by its Bavli or Mishna name
  let title = b.sefaria, sefYer = null;
  if (title && title.includes("{}")) title = title.replace("{}", b.id.endsWith("-mishna") ? (M.books.find((x) => x.id.startsWith("mishna-") && b.tractates.includes(x.he.replace(/^משנה /, "")))?.sefaria || "")
    : b.id.endsWith("-yerushalmi") ? "Jerusalem Talmud " + (M.books.find((x) => x.id.startsWith("bavli-") && b.tractates.includes(x.he))?.sefaria || "")
    : (M.books.find((x) => x.id.startsWith("bavli-") && b.tractates.includes(x.he))?.sefaria || ""));
  if (b.id.startsWith("yerushalmi-")) {
    const t = b.he.replace(/^תלמוד ירושלמי /, ""), en = (M.books.find((x) => x.id.startsWith("bavli-") && x.he === t) || M.books.find((x) => x.id.startsWith("mishna-") && x.he === "משנה " + t))?.sefaria;
    const cand = en ? "Jerusalem Talmud " + en.replace(/^Mishnah /, "") : null;
    if (cand && get(cand).title === cand) { title = cand; sefYer = cand; }
  }
  const j = title ? get(title) : {};
  const same = j.title && j.title === title;
  const e1 = same && CODE[j.era] ? CODE[j.era] : null, e2 = same ? fromCat(j.categories) : null, e3 = fromFolder(b.otzaria);
  const e4 = fromGen(b.id);
  // the Yerushalmi is one work: where Sefaria left era empty for one tractate (חלה), the era of its other tractates, said so
  let e5 = null;
  if (!e1 && b.id.startsWith("yerushalmi-")) { const sib = Object.values(out).find((v) => v.yer && v.era); if (sib) e5 = sib.era; }
  const era = e1 || e2 || e3 || e4 || e5;
  const src = e1 ? "ספריא, השדה era באינדקס של " + title + ": " + j.era : e2 ? "ספריא, הקטגוריה של " + title + ": " + (j.categories || []).join("/") : e3 ? "אוצריא, תיקיית הקובץ: " + b.otzaria
    : e4 ? "אוצריא המקומי, דור הספר במסד (book_generation): " + GEN[b.id].דור + ", " + GEN[b.id].קובץ : e5 ? "ספריא: era=A בשאר מסכתות הירושלמי; בחלה השדה ריק. אוצריא המקומי: חז״ל" : null;
  const clash = [e1, e2, e3, e4].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
  out[b.id] = { era, eraSource: src + (clash.length > 1 ? " (סתירה: ספריא era=" + (e1 || "—") + ", קטגוריה=" + (e2 || "—") + ", תיקיית אוצריא=" + (e3 || "—") + ", דור באוצריא=" + (e4 || "—") + ")" : ""), ...(sefYer ? { sefaria: sefYer } : {}), ...(b.id.startsWith("yerushalmi-") ? { yer: true } : {}) };
  console.log(b.id.padEnd(34), (era || "—").padEnd(9), clash.length > 1 ? "סתירה" : "");
}
fs.writeFileSync(path.join(__dirname, "גמרא-ומשנה-era.json"), JSON.stringify(out, null, 1));
const missing = Object.entries(out).filter(([, v]) => !v.era).map(([k]) => k);
console.log("נכתב. בלי era: " + missing.length + (missing.length ? " (" + missing.join(", ") + ")" : ""));
