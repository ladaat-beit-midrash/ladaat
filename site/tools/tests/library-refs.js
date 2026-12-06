// מפת הספרייה: כל שם ספר בספריא (books[].sefaria) בכל טבלה בתבנית נבדק ב-API הציבורי של ספריא, api/v2/index (משה אישר, 6.12.2026;
// לא דרך chat.sefaria.org/mcp, עד שספריא יענו). שם עם {} הוא תבנית לכל מסכת, ולא נבדק כאן. שם שספריא לא מכירה (״No book named״) נכשל.
// שם שנמצא נשמר ב-משרד\זמני\library-refs-cache.json, כדי שהשער לא ישלח 300 בקשות בכל ריצה. כשספריא לא עונה: מדווח, ולא נכשל.
//   node site\tools\tests\library-refs.js
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const DIR = path.join(ROOT, "משרד", "עוזר-AI", "מפת-הספרייה"), CACHE = path.join(ROOT, "משרד", "זמני", "library-refs-cache.json");
const UA = { "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" };
(async () => {
  const names = new Map();   // name → the files that use it
  for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".json") && x !== "תבנית.json")) {
    let j; try { j = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch { continue; }
    if (!j?.meta) continue;
    for (const b of j.books || []) if (b && typeof b.sefaria === "string" && b.sefaria.trim() && !b.sefaria.includes("{")) names.set(b.sefaria.trim(), [...(names.get(b.sefaria.trim()) || []), f + ":" + b.id]);
  }
  let known = {}; try { known = JSON.parse(fs.readFileSync(CACHE, "utf8")); } catch { known = {}; }
  const todo = [...names.keys()].filter((n) => known[n] !== true);
  let bad = 0, down = 0;
  for (let i = 0; i < todo.length; i += 8) await Promise.all(todo.slice(i, i + 8).map(async (n) => {
    try {
      const r = await fetch("https://www.sefaria.org/api/v2/index/" + encodeURIComponent(n), { headers: UA, signal: AbortSignal.timeout(10000) });
      const j = await r.json();
      if (j && !j.error && j.title) known[n] = true;
      else if (j && j.error) { bad++; console.log("נכשל  ספריא לא מכירה ״" + n + "״ (" + names.get(n).join(", ") + "): " + String(j.error).slice(0, 80)); }
      else down++;
    } catch { down++; }
  }));
  try { fs.writeFileSync(CACHE, JSON.stringify(known)); } catch { /* the cache is only a saving */ }
  if (down) console.log("שים לב: " + down + " שמות לא נבדקו הפעם, כי ספריא לא ענתה.");
  console.log(bad ? bad + " שמות לא תקינים" : names.size + " שמות ספרים, כולם תקינים בספריא (" + (names.size - todo.length) + " מהמטמון)");
  process.exit(bad ? 1 : 0);
})();
