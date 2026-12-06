// עוזר AI, verifyAgainst מתוך ai/index.ts (בלי רשת). node site\tools\tests\ai-verify-against.js
// 1. גרשיים של מספר (״ר״ו״) אינם מירכאות של ציטוט: הטקסט לא נתפר (6.12.2026, ״ר״ברורה רו א א״הואיל…״, וקודם ״קפהיינו״)
// 2. פסיקה הפוכה בלי מקור נמחקת, ופסיקה עם הציטוט שלה נשארת (הקשר ג6)
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const s = fs.readFileSync(path.join(__dirname, "..", "..", "functions", "ai", "index.ts"), "utf8");
const i = s.indexOf("const RULING_RE"), j = s.indexOf("\nconst AI_FALLBACK_LINE");
const { verifyAgainst } = new Function(strip(s.slice(i, j), { mode: "transform" }) + "; return { verifyAgainst };")();
let bad = 0;
const t = (name, ok, got) => { if (!ok) bad++; console.log((ok ? "עבר " : "נכשל") + "  " + name + (ok ? "" : ": " + JSON.stringify(got))); };
{
  const mat = "בירך על פירות האילן בורא פרי האדמה יצא ועל פירות הארץ בורא פרי העץ לא יצא\nהואיל ועיקר האילן הוא מן הארץ ולא שיקר בברכתו";
  const a = "יצאת. ״בירך על פירות האילן בורא פרי האדמה יצא״ (שולחן ערוך, אורח חיים ר״ו:א׳). ובמשנה ברורה: ״הואיל ועיקר האילן הוא מן הארץ״ (משנה ברורה ר״ו:א׳).";
  const o = verifyAgainst(a, mat);
  t("13 בחי: ״ר״ו״ אינו פותח ציטוט, והטקסט לא נתפר", o === a, o);
}
{
  const mat = "ואם לא אמרו בערבית אין מחזירין אותו בין שנזכר קודם שסיים תפלתו בין שלא נזכר עד אחר שסיים תפלתו מפני שאין מקדשין את החודש בלילה";
  const keep = "אינך חוזר. ״ואם לא אמרו בערבית אין מחזירין אותו״ (שו״ע תכב:א).";
  t("פסיקה עם הציטוט שלה נשארת", verifyAgainst(keep, mat) === keep, verifyAgainst(keep, mat));
  const o = verifyAgainst("אם שכחת בערבית, מחמירים וחוזר לראש.", mat);
  t("פסיקה הפוכה בלי מקור נמחקת", o === "", o);
}
console.log(bad ? bad + " נכשלו" : "כל הבדיקות עברו");
process.exit(bad ? 1 : 0);
