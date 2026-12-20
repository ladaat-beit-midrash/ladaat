// ציטוט שסטה במילה: לשון המקור באה במקומו, והמשפט נשאר; ציטוט מומצא או הפוך יוצא כמו קודם (צוות המחשב, 20.12.2026). בלי רשת.
//   node site/tools/staging/quote-mend-test.js
const fs = require("fs"), path = require("path"), strip = require("module").stripTypeScriptTypes, ROOT = path.join(__dirname, "../../..");
const src = fs.readFileSync(path.join(ROOT, "site/functions/ai/index.ts"), "utf8");
const i = src.indexOf("const RULING_RE"), j = src.indexOf("const AI_FALLBACK_FAIL");
const { quoteGate, qgNear, verifyAgainst } = new Function("console", strip(src.slice(i, j), { mode: "transform" }) + "; return { quoteGate, qgNear, verifyAgainst };")({ log() {} });
let bad = 0; const t = (ok, m, x) => { if (!ok) bad++; console.log((ok ? "עבר " : "נכשל") + " | " + m + (ok ? "" : "\n   " + x)); };
const L = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/rambam-teshuva-2.json"), "utf8")).text.map((x) => x.replace(/<[^>]+>/g, "")), mat = L.join("\n\n");
const bareW = (x) => x.replace(/[֑-ׇ]/g, "").split(/\s+/).filter(Boolean);
const two = bareW(L[1]).slice(0, 14).join(" ");
const g = (q, rest = "") => quoteGate("הרמב״ם מגדיר: ״" + q + "״." + rest, { mat });
t(g(two).includes(two), "ציטוט מדויק אינו משתנה", g(two));
const w = two.split(" ");
for (const [name, q] of [["מילה חסרה", [...w.slice(0, 6), ...w.slice(7)].join(" ")], ["כתיב", two.replace("שיעזב", "שיעזוב")], ["מילה נוספת", [...w.slice(0, 5), "הנה", ...w.slice(5)].join(" ")]]) {
  const out = g(q, " כלומר, עזיבה וקבלה.");
  t(/^הרמב״ם מגדיר: ״/.test(out) && /כלומר/.test(out), name + ": המשפט נשאר", out);
  const inside = (out.replace(/[֑-ׇ]/g, "").match(/מגדיר: ״([^״]+)״/) || [])[1] || "", n = (x) => x.replace(/[^א-ת ]/g, " ").replace(/\s+/g, " ").trim();
  t(n(mat.replace(/[֑-ׇ]/g, "")).includes(n(inside)), name + ": מה שבמירכאות כתוב במקור", inside);
}
for (const [name, q] of [["מומצא", "התשובה היא מתנה גדולה שנתן הקדוש ברוך הוא לבריותיו בכל יום"], ["קצר מדי", "שיעזוב החוטא את"], ["חצי ממנו אינו שם", w.slice(0, 5).join(" ") + " ויתענה ארבעים יום רצופים"]]) t(!g(q).includes(q), name + ": יוצא", g(q));
// a negation or a ruling turned over is never mended quietly
t(qgNear("אסור לאדם להיות אכזרי ולא יתפייס", "מותר לאדם להיות אכזרי ולא יתפייס") === null, "פסק הפוך אינו מתוקן");
t(qgNear("אדם יהיה נוח לרצות וקשה לכעוס תמיד", "אדם לא יהיה נוח לרצות וקשה לכעוס תמיד") === null, "שלילה שנשמטה אינה מתוקנת");
// every whole quote of the approved bank against itself stays as it is
t(L.every((x) => { const q = bareW(x).slice(0, 10).join(" ").replace(/["״]/g, ""); return g(q).includes(q); }), "תחילת כל הלכה נשארת כלשונה");
// the name of a sage and the verb after it (רש״י, ויקרא יט:יח; בראשית א:א)
const RA = "ואהבת לרעך כמוך אמר רבי עקיבא זה כלל גדול בתורה", RI = "בראשית אמר רבי יצחק לא היה צריך להתחיל את התורה אלא מהחודש הזה לכם";
for (const [x, m, keep] of [["רש״י מביא שרבי עקיבא אומר שזה כלל גדול בתורה.", RA, true], ["רבי עקיבא לימד שזה כלל גדול בתורה.", RA, true], ["רבי יצחק שואל למה לא התחילה התורה מהחודש הזה לכם.", RI, true],
  ["רבי ישמעאל אומר שזה כלל גדול בתורה.", RA, false], ["רבי עקיבא איגר כתב שזה כלל גדול בתורה.", RA, false], ["בספר החינוך כתוב שזה כלל גדול בתורה.", RA, false]]) t(!!verifyAgainst(x, m).trim() === keep, (keep ? "נשאר: " : "יוצא: ") + x, verifyAgainst(x, m));
console.log(bad ? bad + " נכשלו" : "הכול עבר"); process.exit(bad ? 1 : 0);
