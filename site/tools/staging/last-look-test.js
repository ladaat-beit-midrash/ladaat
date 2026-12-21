// קריאת הפירוש על הפסוק עצמו, מילות השאלה במקור, והמבט האחרון על הנוסח (צוות המחשב, 21.12.2026). בלי רשת.
//   node site/tools/staging/last-look-test.js
const fs = require("fs"), path = require("path"), { stripTypeScriptTypes: strip } = require("module");
const src = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8").replace(/\r\n/g, "\n");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) { console.log("חסר: " + a); process.exit(1); } return src.slice(i, j) + "\n"; };
const M = new Function(strip(cut("// VERSE_PART_BEGIN", "// VERSE_PART_END") + cut("// LAST_LOOK_BEGIN", "// LAST_LOOK_END"), { mode: "transform" }) + "; return { versePart, askedLine, LOOK, verseHe };")();
const F = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/verse-parts.json"), "utf8")), L = M.LOOK;
let bad = 0, n = 0; const t = (ok, what, got) => { n++; if (!ok) { bad++; console.log("נכשל | " + what + (got === undefined ? "" : "\n   יצא: " + String(got).slice(0, 300))); } };
// הפסוק עצמו
const rb = M.versePart(F.ramban, 18), rs = M.versePart(F.rashi, 18);
t(F.ramban.indexOf("ואהבת לרעך") < F.ramban.indexOf("וטעם ואהבת לרעך"), "בקובץ הרמב״ן הפסוק נזכר קודם במדרש (זה המקרה)");
t(rb.startsWith("וטעם ואהבת לרעך כמוך הפלגה") && !/פסוק יט|מדרש/.test(rb), "רמב״ן ויקרא יט:יח: דבריו על הפסוק", rb);
t(/ואהבת לרעך כמוך\. אמר רבי עקיבא/.test(rs) && !/את חקתי/.test(rs), "רש״י ויקרא יט:יח", rs);
t(/אמר רבי יצחק/.test(M.versePart(F.rashiGen, 1)) && !/והארץ/.test(M.versePart(F.rashiGen, 1).split("\n")[0]), "רש״י בראשית א:א");
t(M.versePart(F.rashi, 99) === "", "יש כותרות ואין הפסוק: ריק, ולא קטע אחר");
t(M.versePart("סתם טקסט\nבלי כותרות", 18) === null && M.versePart(F.rashi, 0) === null, "אין כותרות: null, והדרך הקודמת");
t([15, 16, 18, 115].map(M.verseHe).join() === "טו,טז,יח,קטו", "מספרי הפסוקים", [15, 16, 18, 115].map(M.verseHe));
// מילות השאלה במקור
const RQ = "מה אומר הרמב״ם בהלכות תשובה פרק ב, מה היא התשובה?";
t(/^\(ב\) ומה היא התשובה/.test(M.askedLine(F.teshuva, RQ)), "רמב״ם תשובה ב:ב", M.askedLine(F.teshuva, RQ));
t(M.askedLine(F.teshuva, "אי זו היא תשובה גמורה?") === "", "ההלכה הראשונה כבר ראשונה");
t(M.askedLine(F.teshuva, "מה כתוב בהלכות תשובה פרק ב?") === "" && M.askedLine(F.ner, "למה מדליקים נר חנוכה דווקא משמאל הפתח?") === "", "בלי מילות השאלה במקור: לא מצביעים");
// הערת המודל על עצמו
const CH = "אכל גבינה מותר לאכול אחריו בשר מיד ובלבד שיעיין ידיו שאין שום דבר מהגבינה נדבק בהם. הגה ויש מחמירין אפילו בשר אחר גבינה וכן נוהגין שכל שהגבינה קשה אין אוכלין אחריה אפילו בשר עוף כמו בגבינה אחר בשר";
t(L.ownMark("בגבינה קשה, הרמ״א כתב להחמיר ולהמתין כמו אחרי בשר (– המידע לא אומת). למעשה, כדאי לשאול רב.", CH) === "בגבינה קשה, הרמ״א כתב להחמיר ולהמתין כמו אחרי בשר. למעשה, כדאי לשאול רב.", "אכלתי גבינה: נקרא, ואין הערה");
t(/\(לא בדקתי\)/.test(L.ownMark("רבי פלוני מווילנא חלק עליו בתשובותיו משנת תקמ (המידע לא אומת).", CH)), "מה שלא נקרא: הסימן של האתר");
t(L.ownMark("דבר (לא בדקתי).", CH) === "דבר (לא בדקתי).", "הסימן של האתר נשאר");
// מה עוד פתוח
const MG = "לפי ערוך השולחן: ״מיגו במקום עדים לא אמרינן דעיקר עניין המיגו הוא להאמינו בטענה זו וכיון שהעדים מכחישים לטענתו מה לנו ולמיגו שלו״.\nמה עוד פתוח: ";
t(!/מה עוד פתוח/.test(L.openLine(MG + "האם מיגו מועיל במקום שבו קיימים עדים או הערכה עובדתית חזקה המכחישה את טענתו.\nמה שקראתי:\n• [ספריא]")), "מיגו מול עדים: כבר נענה");
t(/מה עוד פתוח/.test(L.openLine(MG + "האם מיגו מועיל להוציא ממון מיד המוחזק.")), "שאלה שלא נענתה: נשארת");
t(/מה שקראתי/.test(L.openLine("גוף.\nמה שקראתי:\n• [ספריא: א]")), "שורות המקור נשארות");
// פתיחה
t(L.opening("@משה לודמיר כלומר, התורה פתחה בבראשית.") === "@משה לודמיר התורה פתחה בבראשית." && L.opening("כלומר, לא כך") === "לא כך", "לא פותחים ב״כלומר״", L.opening("@משה לודמיר כלומר, התורה פתחה בבראשית."));
t(L.opening("לכנסת ישראל ניתנה התורה.") === "לכנסת ישראל ניתנה התורה.", "מילה שפותחת כך אינה נחתכת");
// טעם בלי מקור
const NQ = "מדליקים משמאל הפתח ״כדי שתהא מזוז' מימין ונר חנוכ' משמאל״ (שולחן ערוך, אורח חיים, סימן תרעא). ";
t(/מוקף במצוות כשנכנס לביתו \(לא בדקתי\)\./.test(L.reason(NQ + "כך נמצא האדם מוקף במצוות כשנכנס לביתו. ואם אין מזוזה בפתח, מניחו מימין.", F.ner)), "נר חנוכה: טעם שלא נקרא מסומן", L.reason(NQ + "כך נמצא האדם מוקף במצוות כשנכנס לביתו.", F.ner));
t(!/לא בדקתי/.test(L.reason(NQ + "כך תהיה המזוזה מימין ונר חנוכה משמאל.", F.ner)), "טעם שנקרא אינו מסומן", L.reason(NQ + "כך תהיה המזוזה מימין ונר חנוכה משמאל.", F.ner));
// סימוני שווא על המאגר המאושר: משפטי המפתח כמו שהם (רק משפט שפותח כטעם נבדק)
let all = 0, hit = 0; const D = path.join(__dirname, "../../../משרד/עוזר-AI/מאגר"), strs = (o) => typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(strs) : [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.jsonl$/.test(f.name)) for (const l of fs.readFileSync(p, "utf8").split("\n").filter(Boolean)) {
  let r; try { r = JSON.parse(l); } catch { continue; } const mat = (Array.isArray(r.אימות) ? r.אימות : []).map((x) => x.לשון || "").join("\n"); if (mat.length < 30) continue;
  for (const x of strs(r.מפתח).filter((x) => x.split(" ").length >= 3)) { all++; if (/לא בדקתי/.test(L.reason(x, mat))) { hit++; if (process.env.SHOW) console.log(x.slice(0, 100) + " || " + mat.slice(0, 160).replace(/\n/g, " ")); } }
} } })(D);
console.log("מאגר: " + all + " משפטים שאושרו, סימוני טעם לשווא " + hit); t(hit <= 2, "סימוני שווא במאגר", hit);
console.log(bad ? bad + " נכשלו מתוך " + n : "הכול עבר, " + n); process.exit(bad ? 1 : 0);
