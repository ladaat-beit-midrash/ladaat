// ניסיון חוזר אחד לספריא (429, 5xx, ניתוק): מריץ את sefariaGet מתוך index.ts עם fetch מדומה, בלי רשת.
//   node site/tools/staging/sefaria-retry-test.js
const fs = require("fs"), path = require("path"), strip = require("module").stripTypeScriptTypes;
const src = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
const code = strip(src.slice(src.indexOf("// SEF_GET_BEGIN"), src.indexOf("// SEF_GET_END")));
let bad = 0; const t = (ok, m) => { if (!ok) bad++; console.log((ok ? "עבר " : "נכשל") + " | " + m); };
const R = (status, h = {}) => new Response(status === 200 ? "ok" : "busy", { status, headers: h });
(async () => {
  for (const [name, seq, calls, want] of [["תקין: קריאה אחת", [R(200)], 1, 200], ["429 ואז תקין", [R(429, { "retry-after": "1" }), R(200)], 2, 200], ["503 ואז תקין", [R(503), R(200)], 2, 200],
    ["ניתוק ואז תקין", [null, R(200)], 2, 200], ["404 אינו חוזר", [R(404)], 1, 404], ["429 פעמיים: לא יותר משתיים", [R(429, { "retry-after": "1" }), R(429), R(200)], 2, 429]]) {
    let n = 0; const get = new Function("fetch", "AbortSignal", "console", code + "\nreturn sefariaGet;")(async () => { const r = seq[n++]; if (!r) throw new Error("net"); return r; }, AbortSignal, { log() {} });
    const r = await get("https://example.test/"); t(n === calls && r?.status === want, name);
  }
  const t0 = Date.now(); let k = 0;
  await new Function("fetch", "AbortSignal", "console", code + "\nreturn sefariaGet;")(async () => (k++ ? R(200) : R(429, { "retry-after": "60" })), AbortSignal, { log() {} })("x");
  t(Date.now() - t0 < 5000, "ההמתנה עד ארבע שניות, גם כשביקשו דקה");
  t((src.match(/await sefariaGet\(/g) || []).length >= 2, "מחובר בקריאת סעיף ובמקום המרכזי");
  console.log(bad ? bad + " נכשלו" : "הכול עבר"); process.exit(bad ? 1 : 0);
})();
