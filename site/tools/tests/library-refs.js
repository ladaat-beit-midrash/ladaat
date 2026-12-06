// מפת הספרייה: כל שם ספר בספריא (books[].sefaria) בכל טבלה בתבנית נבדק בידי ספריא עצמה, validate_refs של chat.sefaria.org/mcp
// (משה אישר, 6.12.2026). שם עם {} הוא תבנית לכל מסכת, ולא נבדק כאן. שם שספריא לא מכירה נכשל. כשהשרת שלהם לא עונה, מדווח ולא נכשל: השער לא תלוי ברשת של אחרים.
//   node site\tools\tests\library-refs.js
const fs = require("fs"), path = require("path");
const DIR = path.join(__dirname, "..", "..", "..", "משרד", "עוזר-AI", "מפת-הספרייה");
const call = async (refs) => {
  const r = await fetch("https://chat.sefaria.org/mcp", { method: "POST", signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "validate_refs", arguments: { refs } } }) });
  const line = (await r.text()).split("\n").find((l) => l.startsWith("data: "));
  return JSON.parse(JSON.parse(line.slice(6)).result.content[0].text);
};
(async () => {
  const names = new Map();   // name → the files that use it
  for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".json") && x !== "תבנית.json")) {
    let j; try { j = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch { continue; }
    if (!j?.meta) continue;
    for (const b of j.books || []) if (b && typeof b.sefaria === "string" && b.sefaria.trim() && !b.sefaria.includes("{")) names.set(b.sefaria.trim(), [...(names.get(b.sefaria.trim()) || []), f + ":" + b.id]);
  }
  const all = [...names.keys()];
  let bad = 0;
  try {
    for (let i = 0; i < all.length; i += 50) for (const x of await call(all.slice(i, i + 50))) if (x && x.is_valid === false) { bad++; console.log("נכשל  ספריא לא מכירה ״" + x.input + "״ (" + names.get(x.input).join(", ") + ")"); }
  } catch (e) { console.log("שים לב: שרת הכלים של ספריא לא ענה (" + (e.name || "error") + "). שמות הספרים לא נבדקו הפעם."); process.exit(0); }
  console.log(bad ? bad + " שמות לא תקינים" : all.length + " שמות ספרים, כולם תקינים בספריא");
  process.exit(bad ? 1 : 0);
})();
