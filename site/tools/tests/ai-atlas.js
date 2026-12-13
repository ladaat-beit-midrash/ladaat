// עוזר AI, האטלס: atlasFind מתוך ai/index.ts על מאגר האטלס (100). שם שגוי אחד, או ״אדם שאינו קיים״ שנמצא, נכשל. בלי רשת.
// הטבלה נארזת כאן ב-atlas-pack.js עם force, כדי שהבדיקה תרוץ גם לפני ש-meta.approved הודלק.   node site\tools\tests\ai-atlas.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const ROOT = path.join(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "ai", "index.ts"), "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return src.slice(i, j); };
const LIBRARY = { atlas: require("../atlas-pack.js").pack(true) };
const code = strip(cut("const ATLAS_ASK = ", "const ASK_WHO = "), { mode: "transform" });
const { atlasFind, atlasArts, ATLAS_ASK } = new Function("LIBRARY", code + "; return { atlasFind, atlasArts, ATLAS_ASK };")(LIBRARY);
const N = (s) => String(s || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const D = path.join(ROOT, "משרד", "עוזר-AI", "מאגר");
const bank = fs.readdirSync(D).filter((f) => /^אטלס-מנה-\d+\.jsonl$/.test(f)).flatMap((f) => fs.readFileSync(path.join(D, f), "utf8").trim().split("\n").map(JSON.parse));
let ok = 0, wrong = 0, none = 0; const bad = [];
for (const x of bank) {
  const got = atlasFind(x.שאלה), want = (x.מפתח?.אנשים || []).map((p) => p.שם);
  if (/אינו קיים/.test(x.סוג)) { if (got) { wrong++; bad.push("✗ מלכודת " + x.id + " → " + got); } else ok++; continue; }
  if (!got) { none++; continue; }
  const al = Object.entries(LIBRARY.atlas.alias).filter(([, p]) => p === got).map(([a]) => N(a));
  if (want.includes(got) || want.map(N).some((w) => al.includes(w) || N(got) === w)) ok++; else { wrong++; bad.push("✗ " + x.id + " | " + x.שאלה.slice(0, 50) + " → " + got + " (מפתח: " + want.join(", ") + ")"); }
}
// the question forms the atlas route takes, and one it must not
const forms = [["באיזו תקופה חי אביי?", true], ["מי היו רבותיו של הרא״ש?", true], ["איפה נקבר האר״י?", true], ["מתי נפטר החתם סופר?", true], ["מה כתב הרמב״ם על תשובה?", false]];
for (const [q, want] of forms) if (ATLAS_ASK.test(q) !== want) { wrong++; bad.push("✗ צורה: " + q); }
if (!atlasArts("באיזו תקופה חי אביי?").length) { wrong++; bad.push("✗ atlasArts ריק לאביי"); }
if (bad.length) console.log(bad.join("\n"));
console.log("האטלס: נכון " + ok + " | שגוי " + wrong + " | בלי " + none + " | מתוך " + bank.length);
process.exit(wrong ? 1 : 0);
