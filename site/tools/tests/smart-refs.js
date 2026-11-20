// זיהוי חכם של מקורות, שלב 1 (משה 20.11.2026): smartRefs ו-otzResolve מהחלקים עצמם, מול קטלוג אוצריא שבאתר.
// מה צריך להיות מסומן (עם מראה המקום המלא), ומה לא: מילים רגילות, מקור שלא קיים, ״מ״ב״ בלי סימן
const fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..", "..", "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const cat = JSON.parse(read("site/pwa/otzaria-catalog.json"));
const b3 = read("site/src/js/03b-content-sources-profiles.js"), o21 = read("site/src/js/21-otzaria.js");
const grab = (src, start, end) => { const a = src.indexOf(start), z = src.indexOf(end, a); if (a < 0 || z < 0) throw new Error("not found: " + start); return src.slice(a, z); };
const gem = grab(o21, "var LIB_GEM", "  function libGem(");
const code = [
  gem,
  grab(o21, "function libGem(", "\n") , grab(o21, "function libNum(", "\n"),
  grab(b3, "function otzNorm(", "\n"),
  grab(b3, "function otzResolve(", "  function otzUrl("),
  "var ui = {}; function thread() { return null; } function space() { return null; }",
  grab(b3, "var SR_NUM", "    return out.sort(") + "    return out.sort(function (a, b) { return a.at - b.at; });\n  }",
  "return { smartRefs: smartRefs };"].join("\n");
const { smartRefs } = new Function(code)();
const yes = [
  ["כותב מוהר״ן בסימן נ״ח שאין להתייאש", "ליקוטי מוהר״ן תורה נח"],
  ["עיין ליקו״מ תנינא סי׳ ז", "ליקוטי מוהר״ן תנינא תורה ז"],
  ["כמבואר בשו״ע או״ח סימן נח", "שולחן ערוך אורח חיים סימן נח"],
  ["ראה יו״ד סי׳ קטו", "שולחן ערוך יורה דעה סימן קטו"],
  ["המ״ב בסימן רכה", "משנה ברורה סימן רכה"],
  ["הרמב״ם הל׳ תפילה פרק ד הלכה ב", "רמב״ם הלכות תפילה וברכת כהנים פרק ד הלכה ב"],   // שם קצר מושלם לשם שבקטלוג
  ["בתניא פרק לב", "תניא פרק לב"],
  ["נפה״ח שער א פרק ג", "נפש החיים שער א פרק ג"],
  ["מסילת ישרים פרק יט", "מסילת ישרים פרק יט"],
  ["בראשית פרק א פסוק ב", "בראשית פרק א פסוק ב"],
];
const no = ["אורח חיים טוב הוא דבר יפה", "מ״ב אמר לי משהו", "מוהר״ן היה צדיק גדול", "שו״ע או״ח סימן תתתת", "תניא פרק שבעים ותשע"];
let bad = 0;
for (const [t, want] of yes) { const r = smartRefs(t, cat); const got = r.map((x) => x.ref).join(" | "); if (got !== want) { bad++; console.log("נכשל: " + JSON.stringify(t) + " → " + JSON.stringify(got) + " (צריך " + want + ")"); } }
for (const t of no) { const r = smartRefs(t, cat); if (r.length) { bad++; console.log("נכשל: סומן בטעות " + JSON.stringify(t) + " → " + r.map((x) => x.ref).join(" | ")); } }
// שלב 2: ההקשר
const ctx = [
  ["כותב מרן בסימן נ״ח", { part: "אורח חיים", breslov: false }, "שולחן ערוך אורח חיים סימן נח"],
  ["הרמ״א סי׳ קטו", { part: "יורה דעה", breslov: false }, "שולחן ערוך יורה דעה סימן קטו"],
  ["כותב מרן בסימן נ״ח", { part: "אורח חיים", breslov: true }, ""],     // דיון ברסלבי: לא מסומן
  ["כותב מרן בסימן נ״ח", { part: null, breslov: false }, ""],             // בלי חלק בהקשר: לא מסומן
];
for (const [s, c, want] of ctx) { const got = smartRefs(s, cat, c).map((x) => x.ref).join(" | "); if (got !== want) { bad++; console.log("נכשל (הקשר): " + JSON.stringify(s) + " → " + JSON.stringify(got) + " (צריך " + JSON.stringify(want) + ")"); } }
if (bad) process.exit(1);
console.log("זיהוי המקורות: " + (yes.length + no.length + ctx.length) + " בדיקות עברו");
