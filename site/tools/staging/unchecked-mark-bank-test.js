// סימוני שווא של ״היפוך מול הלשון״ (RC.flipped, RC.turned) על המאגר המאושר (כנות ואימות, 20.12.2026). בלי רשת, כמה שניות.
//   node site/tools/staging/unchecked-mark-bank-test.js        (SHOW=1 מדפיס כל סימון)
// כל שורה במאגר אושרה מול הלשון שבה, ולכן כל סימון כאן הוא סימון שווא, או מקום לבדוק. נכשל כשהמספר עולה על מה שנמדד.
// ובכיוון ההפוך: בכל לשון שיש בה מילת פסק אחת, הפסק מתהפך, ונמדד כמה נתפסים
const fs = require("fs"), path = require("path"), { stripTypeScriptTypes: strip } = require("module");
const src = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8").replace(/\r\n/g, "\n");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return src.slice(i, j + b.length) + "\n"; };
const RC = new Function("console", strip(cut("const SEG = (() => {", "\n})();") + cut("const HN = (() => {", "\n})();") + cut("// READ_MARK_BEGIN", "// READ_MARK_END"), { mode: "transform" }) + "\nreturn RC;")({ log() {} });
const D = path.join(__dirname, "../../../משרד/עוזר-AI/מאגר"), files = [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.jsonl$/.test(f.name)) files.push(p); } })(D);
const strs = (o) => typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(strs) : [];
const SWAP = { "מותר": "אסור", "אסור": "מותר", "חייב": "פטור", "פטור": "חייב", "כשר": "פסול", "פסול": "כשר", "טהור": "טמא", "טמא": "טהור" }, SW = new RegExp("(?<![א-ת])(" + Object.keys(SWAP).join("|") + ")(?![א-ת])", "g");
let rows = 0, key = 0, own = 0, tried = 0, caught = 0; const n = { fk: [], tk: [], fo: [], to: [] };
for (const f of files) for (const l of fs.readFileSync(f, "utf8").split("\n").filter(Boolean)) {
  let r; try { r = JSON.parse(l); } catch { continue; }
  const mat = (Array.isArray(r.אימות) ? r.אימות : []).map((x) => x.לשון || "").join("\n"); if (mat.length < 30) continue; rows++;
  for (const x of strs(r.מפתח).filter((x) => x.split(" ").length >= 3)) { key++; const a = RC.flipped(x, mat), b = RC.turned(x, mat), w = " | " + x.slice(0, 120) + " || " + mat.slice(0, 200).replace(/\n/g, " / "); if (a) n.fk.push(a + w); if (b) n.tk.push(b + w); }
  for (const x of mat.split(/[.:\n]/).filter((x) => x.split(" ").length >= 4)) {
    own++; const a = RC.flipped(x, mat), b = RC.turned(x, mat); if (a) n.fo.push(a + " | " + x.slice(0, 120)); if (b) n.to.push(b + " | " + x.slice(0, 120));
    if ((x.match(SW) || []).length === 1) { tried++; if (RC.turned(x.replace(SW, (m) => SWAP[m]), mat)) caught++; }
  }
}
console.log(rows + " שורות. משפטי מפתח " + key + ": מילה שלולה " + n.fk.length + ", פסק הפוך " + n.tk.length + ". לשון המקור מול עצמה " + own + ": " + n.fo.length + ", " + n.to.length + ". פסק שהפכנו: נתפסו " + caught + " מתוך " + tried);
if (process.env.SHOW) for (const [k, v] of Object.entries(n)) for (const x of v) console.log(k + " - " + x);
const MAX = { fk: 8, tk: 0, fo: 2, to: 0 }, over = Object.keys(MAX).filter((k) => n[k].length > MAX[k]);
console.log(over.length ? "נכשל: יותר סימוני שווא מהמדידה: " + over.join(", ") : "עבר"); process.exit(over.length ? 1 : 0);
