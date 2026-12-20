// בדיקת fixSources שלב 2: קישור נשאר רק אם שמו מופיע בטקסט כמילים שלמות. הרצה: node site/tools/staging/fix-sources-word-test.js [index.ts]
const fs = require("fs"), path = require("path"), { stripTypeScriptTypes } = require("module");
const src = fs.readFileSync(process.argv[2] || path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
const i = src.indexOf("const SRC_BOOK_RANK"), j = src.indexOf("// ״קרא קודם את המקום המרכזי״", i);
const fixSources = new Function(stripTypeScriptTypes(src.slice(i, j), { mode: "transform" }) + "\nreturn fixSources;")();
let bad = 0, n = 0;
const check = (name, ok, got) => { n++; if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + name + (ok ? "" : " → " + JSON.stringify(got))); };
const mk = (body, labels) => body + "\n\nמה שקראתי:\n" + labels.map((l) => "• [ספריא: " + l + "](https://www.sefaria.org/x)").join("\n");
const mat = (ls) => ls.map((l) => "מקום: " + l + "\nטקסט").join("\n\n");
let r = fixSources(mk("דיברו על בראשית אברהם ועל הליכתו.", ["בראשית א"]), mat(["בראשית א"]));
check("״בראשית א״ אינו בתוך ״בראשית אברהם״: אין כותרת", !r.includes("מה שקראתי"), r);
r = fixSources(mk("ראו בראשית א ובו הבריאה.", ["בראשית א"]), mat(["בראשית א"]));
check("שם שלם בטקסט: נשאר", r.includes("מה שקראתי"), r);
r = fixSources(mk("ראו (בראשית א׳).", ["בראשית א"]), mat(["בראשית א"]));
check("עם סימן בסוגריים: נשאר", r.includes("מה שקראתי"), r);
r = fixSources(mk("ראו (ברכות לג ב).", ["ברכות לג ב"]), mat(["ברכות לג ב"]));
check("ברכות לג ב: נשאר", r.includes("מה שקראתי"), r);
console.log(bad ? "נכשלו " + bad + " מתוך " + n : "עברו " + n + " מתוך " + n); process.exit(bad ? 1 : 0);
