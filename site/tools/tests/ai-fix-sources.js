// עוזר AI, fixSources מתוך ai/index.ts, על שתי תשובות אמיתיות מהחי (180, הלכה 9 ו-32, 30.11.2026). בלי רשת.
//   node site\tools\tests\ai-fix-sources.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "functions", "ai", "index.ts"), "utf8");
const i = src.indexOf("const SRC_BOOK_RANK"), j = src.indexOf("\nfunction fixSources(", i), k = src.indexOf("\n}\n", j) + 3;
// the helpers fixSources uses (RC, over HN and SEG)
const cut = (a, b) => { const x = src.indexOf(a), y = src.indexOf(b, x); return src.slice(x, y + b.length) + "\n"; };
const deps = cut("const SEG = (() => {", "\n})();") + cut("const HN = (() => {", "\n})();") + cut("// READ_MARK_BEGIN", "// READ_MARK_END");
const { fixSources } = new Function(strip(deps + src.slice(i, k), { mode: "transform" }) + "; return { fixSources };")();
let bad = 0;
const t = (name, got, ok) => { if (!ok) bad++; console.log((ok ? "עבר " : "נכשל") + "  " + name + (ok ? "" : ": " + JSON.stringify(got))); };
const L = (he, ref) => "• [ספריא: " + he + "](https://www.sefaria.org/" + ref + ") · אמינות גבוהה";
const block = (he, text) => "<source name=\"ספריא\" place=\"" + he + "\">\n" + text + "\n</source>";
// 9: a quote word for word from the Mishna Berura that was read, beside a place without the book's name
{
  const mat = block("שולחן ערוך, אורח חיים קפ״ד:ד׳", "אכל ואינו יודע אם בירך ברכת המזון אם לאו צריך לברך מספק מפני שהיא מן התורה") + "\n" +
    block("משנה ברורה קפ״ד:ט״ו", "היינו כל ברכת המזון אף ברכה רביעית שאינה אלא מדרבנן כי היכי דלא לזלזולי בה");
  const a = "צריך לברך מספק. ״אכל ואינו יודע אם בירך ברכת המזון אם לאו צריך לברך מספק״ (שולחן ערוך, אורח חיים קפ״ד:ד׳).\nבמשנה ברורה (קפ״ד, ס״ק טו) מבואר: ״היינו כל ברכת המזון אף ברכה רביעית שאינה אלא מדרבנן״.\n\nמה שקראתי:\n" +
    L("שולחן ערוך, אורח חיים קפ״ד:ד׳", "Shulchan_Arukh,_Orach_Chayim.184.4") + "\n" + L("משנה ברורה קפ״ד:ט״ו", "Mishnah_Berurah.184.15");
  const o = fixSources(a, mat, true);
  t("9: הציטוט מהמשנה ברורה לא מסומן ״לא בדקתי״", o, !/לא בדקתי/.test(o));
  t("9: הקישור למשנה ברורה נשאר", o, /Mishnah_Berurah\.184\.15/.test(o));
}
// 32: a place in nested parentheses, with a siman other than the one read
{
  const mat = block("שולחן ערוך, אורח חיים קי״ח:א׳", "מיהו אם אמר מלך אוהב צדקה ומשפט אין צריך לחזור");
  const a = "אינך צריך לחזור. ״מיהו אם אמר מלך אוהב צדקה ומשפט אין צריך לחזור״ (שולחן ערוך, אורח חיים קי״א (הגה)).\n\nמה שקראתי:\n" + L("שולחן ערוך, אורח חיים קי״ח:א׳", "Shulchan_Arukh,_Orach_Chayim.118.1");
  const o = fixSources(a, mat, true);
  const body = o.split("מה שקראתי:")[0];
  t("32: אין סוגר פתוח", o, (body.match(/\(/g) || []).length === (body.match(/\)/g) || []).length);
  t("32: המקום בגוף הוא מה שנקרא, קי״ח:א׳", o, /קי״ח:א׳/.test(body) && !/קי״א/.test(body));
}
// f98b8f09 (פניות י״א, 15.12.2026): "כאן, במה אפשר לעזור?" with a heading and a link from the talk before. No material read: no heading at all;
// material read that does not hold the link: no heading; the body names the place and it was read: the heading stays
{
  const a = "כאן, במה אפשר לעזור?\n\nמה שקראתי:\n" + L("חומת אנך על שמואל ב׳", "Chomat_Anakh_on_II_Samuel.1");
  t("f98b8f09: בלי חומר שנקרא אין כותרת", fixSources(a, ""), !/מה שקראתי/.test(fixSources(a, "")));
  const o2 = fixSources(a, block("שולחן ערוך, אורח חיים קי״ח:א׳", "מיהו אם אמר מלך"));
  t("f98b8f09: חומר אחר שנקרא, בלי כותרת", o2, !/מה שקראתי|חומת/.test(o2));
  const b = "המן נתלה (ספריא: חומת אנך על שמואל ב׳).\n\nמה שקראתי:\n" + L("ספריא: חומת אנך על שמואל ב׳", "Chomat_Anakh_on_II_Samuel.1");
  const o3 = fixSources(b, block("ספריא: חומת אנך על שמואל ב׳", "המן נתלה על העץ"));
  t("f98b8f09: מקור שנקרא ושהגוף מזכיר נשאר", o3, /מה שקראתי/.test(o3) && /Chomat_Anakh/.test(o3));
}
console.log(bad ? bad + " נכשלו" : "כל הבדיקות עברו");
process.exit(bad ? 1 : 0);
