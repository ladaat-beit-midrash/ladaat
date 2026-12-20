// (ספרינט 20.12) unit test of otzPlaceFromQuote against the real Sefaria (no mocks of the search).
// Run: node --experimental-transform-types site/tools/staging/place-from-quote-test.js
// The block between "place-from-quote begin/end" is taken from site/functions/ai/index.ts itself, so the test runs the shipped code.
const fs = require("fs"), path = require("path"), os = require("os");
const src = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
const block = src.slice(src.indexOf("// place-from-quote begin"), src.indexOf("// place-from-quote end"));
// the same sefariaSearch as in index.ts, without the cache table (admin is a stub that has no cache)
const ss = src.slice(src.indexOf("async function sefariaSearch("), src.indexOf("// a whole place from Sefaria, not the search's 400"));
const onorm = src.split("\n").find((l) => l.startsWith("const otzNorm = "));
const sgS = src.indexOf("async function sefariaGet("), sget = sgS < 0 ? "" : src.slice(sgS, src.indexOf("\n}\n", sgS) + 3);   // (the PC's shared Sefaria fetch, 20.12)
const pre = onorm + "\n" + sget + "\nconst sefSortOn = false; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)); const qk = async (s: string) => s;\n";
const tmp = path.join(os.tmpdir(), "place-from-quote-" + process.pid + ".mts");
fs.writeFileSync(tmp, pre + ss + "\n" + block + "\nexport { tanyaFromQuote, sefCommentRead, otzCleanPlace, commentaryFromQuote, shasFromQuote, otzPlaceFromQuote, otzQuoteOf, otzQuoteHit };\n");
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
// part 2: "איפה בגמרא כתוב ״…״" → book + place as shasFind gives them (null = no place may be found)
const SHAS = [
  ["איפה בגמרא כתוב ״אלו ואלו דברי אלהים חיים״, ועל מה זה נאמר?", "עירובין", "יג:"],
  ["איפה בגמרא כתוב ״אין מעבירין על המצות״?", "יומא", "לג."],
  ["איפה בגמרא כתוב ״אלפים דובדבנים מרקדים בחצות״?", null, null],
];
(async () => {
  const m = await import(require("url").pathToFileURL(tmp).href);
  let bad = 0;
  for (const [q, title, want] of CASES) {
    const quote = m.otzQuoteOf(q, title);
    const r = await m.otzPlaceFromQuote(admin, q, title);
    const got = r ? r.place : null, ok = got === want;
    if (!ok) bad++;
    console.log((ok ? "OK  " : "FAIL") + " | " + q + " | quote=«" + quote + "» | " + (r ? r.heRef + " → " + r.place : "null") + (ok ? "" : " | expected " + want));
  }
  for (const [q, book, place] of SHAS) {
    const r = await m.shasFromQuote(admin, q);
    const ok = book ? !!r && r.book === book && r.place === place : r === null;
    if (!ok) bad++;
    console.log((ok ? "OK  " : "FAIL") + " | " + q + " | " + (r ? r.heRef + " → " + r.book + " " + r.place : "null") + (ok ? "" : " | expected " + book + " " + place));
  }
  // part 3: a verse + a commentator; a router place that repeats the book
  const c1 = await m.commentaryFromQuote(admin, "מה פירוש ״ואהבת לרעך כמוך״ לפי רש״י ורמב״ן?");
  const ok1 = !!c1 && c1.book.replace(/["״]/g, "") === "רשי על ויקרא" && c1.place === "פרק יט";
  // round 2: both commentators named are returned, the first as the book to read and the others as "also"
  const alsoOk = !!c1 && JSON.stringify(c1.also.map((n) => n.replace(/["״]/g, ""))) === JSON.stringify(["רמבן על ויקרא"]);
  const c3 = await m.commentaryFromQuote(admin, "מה פירש רש״י על ״ואהבת לרעך כמוך״?");
  const c4 = await m.commentaryFromQuote(admin, "מה פירוש ״ואהבת לרעך כמוך״ לפי רש״י, רמב״ן ואבן עזרא?");
  const c2 = await m.commentaryFromQuote(admin, "מה פירש רש״י על ״שפופרת זהב מעופפת באוויר״?");
  const CL = [["משנה תורה, הלכות תשובה", "פרק הלכות תשובה פרק ב", "פרק ב"], ["משנה תורה, הלכות תשובה פרק", "הלכות תשובה פרק ב", "פרק ב"], ["רמבם", "פרק ב", "פרק ב"], ["שולחן ערוך", "סימן שח", "סימן שח"]];
  const clBad = CL.filter(([b, p, w]) => m.otzCleanPlace(b, p).place !== w);
  for (const [name, ok] of [["verse+commentator → " + (c1 ? c1.book + " " + c1.place : "null"), ok1], ["both commentators named → also=" + (c1 ? JSON.stringify(c1.also) : "null"), alsoOk], ["one commentator → also empty", !!c3 && c3.also.length === 0 && c3.book.replace(/["״]/g, "") === "רשי על ויקרא"], ["three commentators → 2 also", !!c4 && c4.also.length === 2], ["verse not found → null", c2 === null], ["otzCleanPlace " + CL.length + " cases", !clBad.length]]) { if (!ok) bad++; console.log((ok ? "OK  " : "FAIL") + " | " + name); }
  // round 5: five known verses with a commentator's name
  const VERSES = [
    ["מה פירש אבן עזרא על ״וידבר אלהים את כל הדברים האלה לאמר״?", "אבן עזרא על שמות", "פרק כ"],
    ["מה אומר ספורנו על ״שמע ישראל ה׳ אלהינו ה׳ אחד״?", "ספורנו על דברים", "פרק ו"],
    ["מה פירש הרמב״ן על ״קדשים תהיו״?", "רמבן על ויקרא", "פרק יט"],
    ["מה פירש הרמב״ן על ״ויאמר אלהים יהי אור״?", "רמבן על בראשית", "פרק א"],
    ["מה פירש ספורנו על ״והאלהים נסה את אברהם״?", "ספורנו על בראשית", "פרק כב"],
  ];
  for (const [q, book, place] of VERSES) {
    const r = await m.commentaryFromQuote(admin, q), ok = !!r && r.book.replace(/["״]/g, "") === book && r.place === place;
    if (!ok) bad++;
    console.log((ok ? "OK  " : "FAIL") + " | " + q + " | " + (r ? r.heRef + " → " + r.book + " " + r.place : "null") + (ok ? "" : " | expected " + book + " " + place));
  }
  // round 6 (live 142): the Ramban read from Sefaria holds the quote, so the writer gets the passage with the verse
  const rb = await m.sefCommentRead(["רמב״ן"], "Leviticus 19:18");
  const rbOk = rb.length === 1 && rb[0].text.replace(/[\u0591-\u05C7]/g, "").replace(/[־\-–]/g, " ").replace(/["״׳']/g, "").includes("ואהבת לרעך כמוך");
  if (!rbOk) bad++;
  console.log((rbOk ? "OK  " : "FAIL") + " | Ramban on Leviticus 19:18 holds the quote (" + (rb[0] ? rb[0].text.length : 0) + " chars)");
  // round 3: the commentators from Sefaria itself, when Otzaria does not hold them
  const sc = await m.sefCommentRead(["רש״י", "רמב״ן"], c1 ? c1.ref : "Leviticus 19:18");
  const sc0 = await m.sefCommentRead(["רש״י"], "Leviticus 99:99");
  const sc1 = await m.sefCommentRead(["רש״י", "מי שלא קיים"], "Leviticus 19:18");
  for (const [name, ok] of [["sefCommentRead Rashi+Ramban on 19:18 → " + sc.map((c) => c.ref + " (" + c.text.length + ")").join(", "), sc.length === 2 && sc.every((c) => /אהבת|רע/.test(c.text.replace(/[\u0591-\u05C7]/g, "")))], ["a verse that does not exist → none", sc0.length === 0], ["an unknown commentator is not written", sc1.length === 1 && sc1[0].name === "רש״י"]]) { if (!ok) bad++; console.log((ok ? "OK  " : "FAIL") + " | " + name); }
  // round 4: the Tanya with no part named
  const TANYA = [
    ["מה זה תשובה עילאה ותתאה בתניא?", "אגרת התשובה פרק ד"],
    ["מה זה ״שתי נפשות״ בתניא?", "ליקוטי אמרים"],
    ["מה זה אתערותא דלתתא בתניא?", "ליקוטי אמרים פרק כז"],
    ["מה פירוש ״שמע ישראל״ בזהר לפי התניא?", "שער היחוד והאמונה פרק ז"],
    ["מה אומר התניא על ״מצות הצדקה״?", "אגרת הקודש"],
    ["מה אומר התניא על ״ליתן נפשינו ממש עליה״?", "קונטרס אחרון"],
    ["מה זה ״אלפים דובדבנים מרקדים בחצות״ בתניא?", null],
    ["מה זה תשובה עילאה ותתאה באגרת התשובה פרק ב?", null],
  ];
  for (const [q, want] of TANYA) {
    const r = await m.tanyaFromQuote(admin, q), ok = want === null ? r === null : !!r && r.place.startsWith(want);
    if (!ok) bad++;
    console.log((ok ? "OK  " : "FAIL") + " | " + q + " | " + (r ? r.heRef + " → " + r.place : "null") + (ok ? "" : " | expected " + want));
  }
  fs.unlinkSync(tmp);
  console.log(bad ? bad + " failed" : "all " + (CASES.length + SHAS.length + 23) + " passed");
  process.exit(bad ? 1 : 0);
})();
