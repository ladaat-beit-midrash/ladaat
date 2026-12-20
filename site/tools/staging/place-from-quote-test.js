// (ספרינט 20.12) unit test of otzPlaceFromQuote against the real Sefaria (no mocks of the search).
// Run: node --experimental-transform-types site/tools/staging/place-from-quote-test.js
// The block between "place-from-quote begin/end" is taken from site/functions/ai/index.ts itself, so the test runs the shipped code.
const fs = require("fs"), path = require("path"), os = require("os");
const src = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
const block = src.slice(src.indexOf("// place-from-quote begin"), src.indexOf("// place-from-quote end"));
// the same sefariaSearch as in index.ts, without the cache table (admin is a stub that has no cache)
const ss = src.slice(src.indexOf("async function sefariaSearch("), src.indexOf("// a whole place from Sefaria, not the search's 400"));
const pre = "const sefSortOn = false; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)); const qk = async (s: string) => s;\n";
const tmp = path.join(os.tmpdir(), "place-from-quote-" + process.pid + ".mts");
fs.writeFileSync(tmp, pre + ss + "\n" + block + "\nexport { otzPlaceFromQuote, otzQuoteOf, otzQuoteHit };\n");
const admin = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };

const CASES = [
  // [question, otz title, expected chapter place (or null = must not find)]
  ["מה פירש רש״י על ״בראשית ברא״?", "רשי על בראשית", "פרק א"],
  ["מה פירש רש״י על ״לך לך מארצך״?", "רשי על בראשית", "פרק יב"],
  ["מה כתוב במשנה: מאימתי קורין את שמע בערבית", "משנה ברכות", "פרק א"],
  ["איפה הרמב״ם כותב ״יסוד היסודות ועמוד החכמות״", "משנה תורה, הלכות יסודי התורה", "פרק א"],
  ["מה פירש רש״י על ״שפופרת זהב מעופפת באוויר״?", "רשי על בראשית", null],
  ["מה כתוב במשנה: ״אלפים דובדבנים מרקדים בחצות״", "משנה ברכות", null],
];
(async () => {
  const m = await import(tmp);
  let bad = 0;
  for (const [q, title, want] of CASES) {
    const quote = m.otzQuoteOf(q, title);
    const r = await m.otzPlaceFromQuote(admin, q, title);
    const got = r ? r.place : null, ok = got === want;
    if (!ok) bad++;
    console.log((ok ? "OK  " : "FAIL") + " | " + q + " | quote=«" + quote + "» | " + (r ? r.heRef + " → " + r.place : "null") + (ok ? "" : " | expected " + want));
  }
  fs.unlinkSync(tmp);
  console.log(bad ? bad + " failed" : "all " + CASES.length + " passed");
  process.exit(bad ? 1 : 0);
})();
