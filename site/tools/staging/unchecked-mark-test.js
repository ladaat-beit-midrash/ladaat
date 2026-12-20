// ״(לא בדקתי)״ רק על מה שלא נקרא (כנות ואימות, 20.12.2026). לשון הרמב״ם, הלכות תשובה פרק ב, מספריא; הקוד עצמו נחתך מ-ai/index.ts.
//   node site/tools/staging/unchecked-mark-test.js [קובץ index.ts אחר, להשוואה]
// המודל כאן מחמיר בכוונה: הוא מדווח על כל משפט כ״חסר״. משפט שנקרא צריך לצאת בלי סימון, ומשפט שאינו בלשון, מסומן.
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const src = fs.readFileSync(process.argv[2] || path.join(__dirname, "../../functions/ai/index.ts"), "utf8").replace(/\r\n/g, "\n");
const cut = (a, b, inc = "") => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("לא נמצא בקוד: " + a); return src.slice(i, j) + inc; };
const hasRC = src.includes("// READ_MARK_BEGIN");
const code = [cut("const SEG = (() => {", "\n})();", "\n})();"), cut("const HN = (() => {", "\n})();", "\n})();"), hasRC ? cut("// READ_MARK_BEGIN", "// READ_MARK_END") : "",
  cut("const YEAR_TAIL =", "\n// the rules of every answer from the web"), cut("const SRC_BOOK_RANK", "\nfunction fixSources("), cut("\nfunction fixSources(", "\n}\n", "\n}\n")].join("\n");
const { selfCheck, fixSources, RC, HN, stub } = new Function("console", "const stub = {}; const PROVIDERS = { gemini: async (m) => ({ text: JSON.stringify({ missing: stub.miss(m[0].content) }), tin: 0, tout: 0 }) }; const parseJSON = (x) => JSON.parse(x);\n" +
  strip(code, { mode: "transform" }) + "\nreturn { selfCheck, fixSources, RC: typeof RC === 'undefined' ? null : RC, HN, stub };")({ log() {}, error: console.error });
const MARK = /\(לא בדקתי\)/, gem = (n) => ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט", "י", "י״א"][n];
// נקרא: אותה לשון בכתיב אחר, בנטייה אחרת, בציטוט, או עם מקום כתוב אחרת
const READ = [
  "הרמב״ם כותב בהלכות תשובה פרק ב: התשובה היא שיעזוב החוטא את חטאו, ויסירו ממחשבתו, ויגמור בליבו שלא יעשהו עוד.",
  "לפי הרמב״ם, מהי התשובה? שהחוטא יעזוב חטאו ויסיר אותו ממחשבתו.",
  "וצריך להתוודות בשפתיו ולומר עניינות אלו שגמר בליבו (הלכות תשובה פרק ב, הלכה ב).",
  "תשובה גמורה היא כשבא לידו דבר שעבר בו, ואפשר בידו לעשותו, ופירש ולא עשה מפני התשובה, לא מיראה ולא מכישלון כוח.",
  "המתוודה בדברים ולא גמר בלבו לעזוב דומה לטובל ושרץ בידו.",
  "הטבילה אינה מועלת לו עד שישליך השרץ.",
  "לא רצה חברו למחול לו, מביא לו שורה של 3 בני אדם מרעיו.",
  "מדרכי התשובה להיות השב צועק תמיד לפני ה׳ בבכי ובתחנונים (ב׳:ד׳).",
  "אסור לאדם להיות אכזרי ולא יתפייס.",
];
// לא נקרא: פסק הפוך, שלילה שהושמטה או נוספה, מספר, שם, טענה מוספת ומקום
const NOT_READ = [
  ["פסק הפוך", "מותר לאדם להיות אכזרי ולא יתפייס, כך כתב הרמב״ם, פרק ב."],
  ["שלילה שהושמטה", "הרמב״ם, פרק ב: הטבילה מועלת לו עד שישליך השרץ."],
  ["שלילה שהושמטה", "הרמב״ם, פרק ב: המתוודה בדברים וגמר בלבו לעזוב דומה לטובל ושרץ בידו."],
  ["שלילה שנוספה", "הרמב״ם, פרק ב: אינו צריך להתוודות בשפתיו ולומר עניינות אלו שגמר בלבו."],
  ["״אלא״ שהושמט", "הרמב״ם, פרק ב: אין התשובה ולא יום הכפורים מכפרין על עבירות שבין אדם למקום."],
  ["שלילה שהושמטה", "הרמב״ם, פרק ב: יום הכפורים מכפר על עבירות שבין אדם לחברו."],
  ["מספר אחר", "הרמב״ם, פרק ב: לא רצה חברו למחול לו, מביא לו שורה של עשרה בני אדם מרעיו."],
  ["שם אחר", "רבי עקיבא אומר שהתשובה היא שיעזוב החוטא חטאו ויסירו ממחשבתו."],
  ["שם אחר", "הרמב״ן כתב שהתשובה היא שיעזוב החוטא חטאו ויסירו ממחשבתו."],
  ["טענה מוספת", "הרמב״ם, פרק ב: התשובה היא שיעזוב החוטא חטאו ויסירו ממחשבתו ויצום ארבעים יום."],
  ["מילה אחת אחרת", "הרמב״ם, פרק ב: וצריך להתוודות ברבים ולומר עניינות אלו שגמר בלבו."],
  ["מקום אחר", "התשובה היא שיעזוב החוטא חטאו ויסירו ממחשבתו (הלכות תשובה פרק ה, הלכה ב)."],
  ["מקום אחר", "הרמב״ם בהלכות תשובה פרק ז: התשובה היא שיעזוב החוטא חטאו ויסירו ממחשבתו."],
  ["שני דינים מעורבבים", "הרמב״ם, פרק ב: החוטא לחברו ומת חברו קודם שיבקש מחילה, מניחו והולך לו."],
];
// מה שנכתב באתר הניסיון, 20.12.2026 (ברמב״ם: ״לא מיראה ולא מכשלון כח״): מסומן גם כשהמודל לא דיווח על דבר
const FLIP = ["תשובה גמורה היא כשהאדם עומד באותו מצב שחטא בו ופורש מיראת ה׳ בלבד (משנה תורה, הלכות תשובה ב׳:א׳-ה׳).", "הרמב״ם, פרק ב: בא לידו דבר שעבר בו ואפשר בידו לעשותו, ופירש מכשלון כח."];
// ולא מסומן בקוד כשאין היפוך
const NO_FLIP = ["הרמב״ם, פרק ב: בא לידו דבר שעבר בו ופירש מפני התשובה, ולא מיראה.", "הרמב״ם, פרק ב: הטבילה תועיל לטובל רק אם ישליך השרץ.", "הרמב״ם, פרק ב: אסור לנקום ולנטור גם כשהצר לו וחטא לו הרבה.", "הרמב״ם, פרק ב: אפילו הקניט את חברו בדברים, צריך לפייסו.", "הרמב״ם, פרק ב: אם נתרצה חברו ומחל לו, אין מביא לו שורה שנייה ושלישית."];
(async () => {
  // הלשון הובאה פעם אחת מ-api/v3/texts של ספריא ונשמרה, כדי לא להעמיס עליהם בכל הרצה
  const t = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/rambam-teshuva-2.json"), "utf8")).text;
  const he = (i) => "משנה תורה, הלכות תשובה ב׳:" + (i + 1 === 11 ? "י״א" : gem(i + 1) + "׳");
  const sefaria = HN.holyNorm(t.map((x, i) => "מקום: " + he(i) + "\n" + x).join("\n\n")), library = HN.holyNorm(t.join("\n")) + "\n(מתוך ספריית אוצריא: משנה תורה, הלכות תשובה, פרק ב)";
  let bad = 0; const say = (ok, name, got) => { if (!ok) bad++; console.log((ok ? "עבר   " : "נכשל  ") + name + (ok ? "" : "\n        " + got)); };
  const run = async (s, mat, strict) => { stub.miss = () => strict ? [s.replace(/\s*\([^()]*\)/g, "").replace(/[.?!]+$/, "").split(/[?]\s/).pop()] : []; return (await selfCheck(s, "מה היא התשובה?", mat, "", {})).text; };
  for (const s of READ) { const o = await run(s, sefaria, true); say(!MARK.test(o), "נקרא, בלי סימון: " + s.slice(0, 60), o); }
  for (const s of READ.filter((x) => !/הלכה ב\)|ב׳:ד׳/.test(x))) { const o = await run(s, library, true); say(!MARK.test(o), "נקרא (אוצריא): " + s.slice(0, 60), o); }
  for (const [why, s] of NOT_READ) for (const [n, m] of [["ספריא", sefaria], ["אוצריא", library]]) { const o = await run(s, m, true); say(MARK.test(o), why + ", מסומן (" + n + "): " + s.slice(0, 60), o); }
  // העוזר עצמו, בלי תלות במה שהמודל נשאל עליו
  if (RC) { for (const s of READ) say(RC.heads(s, sefaria).length === 1, "heads, נקרא: " + s.slice(0, 60), JSON.stringify(RC.heads(s, sefaria)));
    for (const [why, s] of NOT_READ) for (const m of [sefaria, library]) say(!RC.heads(s, m).length, "heads, לא נקרא, " + why + ": " + s.slice(0, 60), JSON.stringify(RC.heads(s, m)));
    for (const s of FLIP) say(!RC.heads(s, sefaria).length, "heads, היפוך אינו מתנקה: " + s.slice(0, 60), ""); }
  for (const s of FLIP) for (const m of [sefaria, library]) { const o = await run(s, m, false); say(MARK.test(o), "היפוך מול הלשון, מסומן: " + s.slice(0, 60), o); }
  for (const s of [...NO_FLIP, ...READ]) { const o = await run(s, sefaria, false); say(!MARK.test(o), "אין היפוך, בלי סימון: " + s.slice(0, 60), o); }
  // לשון הרמב״ם עצמה, משפט אחר משפט: הקוד אינו מסמן אותה
  { let n = 0, f = []; if (RC) for (const s of HN.holyNorm(t.join(" ").replace(/<[^>]+>/g, " ")).split(/[.:]\s+/).filter((x) => x.length > 20)) { n++; const w = RC.flipped(s, sefaria); if (w) f.push(w + ": " + s); } say(RC && !f.length, "לשון הרמב״ם עצמה, " + n + " משפטים, בלי סימון היפוך", f.join("\n        ")); }
  // fixSources: המקום שליד הטענה
  const foot = "\n\nמה שקראתי:\n" + t.map((_, i) => "• [ספריא: " + he(i) + "](https://www.sefaria.org/Mishneh_Torah,_Repentance.2." + (i + 1) + ") · אמינות גבוהה").join("\n");
  const fx = (s) => fixSources(s + foot, sefaria).split("\nמה שקראתי:")[0];
  const F1 = "התשובה היא שיעזוב החוטא חטאו ויסירו ממחשבתו";
  for (const s of [F1 + " (הלכות תשובה, פרק ב, הלכה ב).", F1 + ". (רמב״ם, הלכות תשובה, פרק ב הלכה ב)", "אסור לאדם להיות אכזרי ולא יתפייס (הלכות תשובה פרק ב, הלכה י).", "חוזר ומתוודה עליהן ביום הכפורים אחר (הלכות תשובה, פרק ב, הלכה ח)."]) { const o = fx(s); say(!MARK.test(o) && /משנה תורה, הלכות תשובה ב׳:[ביח]׳/.test(o), "מקום שנכתב אחרת, בלי סימון: " + s.slice(-45), o); }
  for (const s of ["התשובה היא תענית ארבעים יום ולבישת שק (הלכות תשובה, פרק ב, הלכה ב).", "הצדקה מצילה ממיתה ומקרבת הגאולה (הלכות מתנות עניים, פרק י)."]) { const o = fx(s); say(MARK.test(o), "טענה שאינה שם, מסומנת: " + s.slice(0, 45), o); }
  console.log(bad ? "נכשלו " + bad : "הכול עבר"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("נכשל: " + e.stack); process.exit(1); });
