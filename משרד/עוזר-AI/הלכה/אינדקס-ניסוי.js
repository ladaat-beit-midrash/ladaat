// ניסוי: אם הלכה.json היה ב-LIBRARY, האם libIndexHit (המועתק מ-index.ts כמו שהוא) היה מוצא את הסעיף הנכון לשאלות הליבה והווריאציות?
//   node משרד\עוזר-AI\הלכה\אינדקס-ניסוי.js
const fs = require("fs"), path = require("path");
const H = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "מפת-הספרייה", "הלכה.json"), "utf8"));
const src = fs.readFileSync(path.join(__dirname, "..", "..", "..", "site", "functions", "ai", "index.ts"), "utf8");
const STOP = new RegExp(src.match(/const LIB_STOP = \/(.*)\/;/)[1]);
const plain = (x) => " " + String(x || "").replace(/[֑-ׇ]/g, "").replace(/["״׳']/g, "").replace(/[^א-ת ]/g, " ").replace(/\s+/g, " ").trim() + " ";
function hit(text, index) {   // libIndexHit, word for word, without the tractate part
  const t = plain(text); let best = null;
  for (const e of index) for (const term of e.terms) {
    const ws = [...new Set(plain(term).trim().split(" "))].filter((w) => w.length > 2 && !STOP.test(w));
    const found = ws.filter((w) => new RegExp("\\s[ובלהמש]{0,2}" + w + "\\s").test(t));
    if (found.some((w) => w.length >= 4) && found.length >= 2 && (!best || found.length > best.n)) best = { n: found.length, e, term };
  }
  return best;
}
const Q = JSON.parse(fs.readFileSync(path.join(__dirname, "שאלות.json"), "utf8"));
const WANT = { 1: "188:7", 2: "188:6", 3: "422:1", 4: "422:1", 5: "682:1", 6: "117:5", 7: "114:5", 8: "114:8", 9: "184:4", 10: "107:1", 11: "209:3", 12: "208:7", 13: "206:1", 14: "89:1", 15: "4:2", 16: "672:2", 17: "58:1", 18: "489:8", 19: "299:6", 20: "167:8", 21: "184:5", 22: "294:1", 24: "565:2", 25: "108:1", 26: "117:3", 27: "490:2", 28: "693:2", 29: "89:2", 30: "167:9", 31: "206:1", 32: "118:1",
  101: "188:6", 102: "188:6", 103: "294:1", 104: "294:1", 105: "206:1", 106: "206:1", 107: "167:8", 108: "167:8", 109: "117:5", 110: "117:5", 111: "118:1", 112: "582:1", 113: "184:4", 114: "184:4", 115: "58:1", 116: "58:6" };
let ok = 0, wrong = 0, none = 0; const out = [];
for (const x of Q) { const w = WANT[x.n]; if (!w) continue; const h = hit(x.q, H.index); const got = h ? h.e.place : null;
  if (got === w) ok++; else if (got) { wrong++; out.push("✗ " + x.n + " " + x.q.slice(0, 50) + " → " + got + " (״" + h.term + "״), צפוי " + w); } else { none++; out.push("· " + x.n + " " + x.q.slice(0, 50) + " → אין, צפוי " + w); } }
console.log(out.join("\n")); console.log("\nנכון " + ok + " | שגוי " + wrong + " | אין " + none + " | מתוך " + (ok + wrong + none));
