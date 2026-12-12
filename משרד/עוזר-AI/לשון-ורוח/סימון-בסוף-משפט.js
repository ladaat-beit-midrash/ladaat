// לשון ורוח (30.11.2026, המנהל: ״הסימון (– המידע לא אומת) שבר טקסט ב-9 וב-32 של הלכה בריצה בחי״).
// tidyMarks(text): הצעד האחרון לפני השמירה, אחרי fixSources, selfCheck ו-verifyAgainst. כל ״(לא בדקתי)״ ו״(לא מאומת)״ עובר לסוף המשפט שלו,
// לפני סימן הפיסוק, ופעם אחת בכל משפט. סוגר שנשאר פתוח לפני הסימון נסגר. שורות ״מה שקראתי״ והקישורים לא נוגעים.
//   node משרד\עוזר-AI\לשון-ורוח\סימון-בסוף-משפט.js   → הבדיקות
const { holyNames } = require("./שמות-קודש.js");   // שמות הקודש, 13.12 (985fedb): the last step, after the marks
const MARK_RE = /\s*\((?:לא בדקתי|לא מאומת)\)/g;
const SRC_LINE = /^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית אוצריא|למעשה, כדאי לשאול רב|מידע כללי מהרשת:)/;
function tidyMarks(text) {
  return holyNames(tidyOnly(text));
}
function tidyOnly(text) {
  return String(text || "").split("\n").map((line) => {
    if (SRC_LINE.test(line.trim()) || !MARK_RE.test(line)) { MARK_RE.lastIndex = 0; return line; }
    MARK_RE.lastIndex = 0;
    // first, a mark inside a bracket that was never closed ("(שולחן ערוך, אורח חיים קיא (לא בדקתי).") closes it: "(…קיא) (לא בדקתי)"
    line = line.replace(/\(([^()]*?)\s*(\((?:לא בדקתי|לא מאומת)\))(?![^(]*\))/g, "($1) $2");
    // sentences: a period inside ״…״ or inside (…) does not end a sentence
    const parts = [];
    let cur = "", q = false, depth = 0;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      cur += ch;
      if (ch === "״" && !/[א-ת]/.test(line[i - 1] || "") ) q = !q;          // an opening or closing quote (not the ״ of an acronym)
      else if (ch === "״" && q && !/[א-ת]/.test(line[i + 1] || "")) q = false;
      if (!q && ch === "(") depth++;
      if (!q && ch === ")") depth = Math.max(0, depth - 1);
      if (!q && depth === 0 && /[.!?]/.test(ch) && (i + 1 === line.length || /\s/.test(line[i + 1]))) { parts.push(cur); cur = ""; }
    }
    if (cur) parts.push(cur);
    return parts.map((s) => {
      const had = (s.match(MARK_RE) || []).length;
      if (!had) return s;
      let t = s.replace(MARK_RE, "");
      // a bracket left open by a mark that stood inside it ("(שולחן ערוך, אורח חיים קיא (לא בדקתי).") is closed
      const open = (t.match(/\(/g) || []).length - (t.match(/\)/g) || []).length;
      const end = t.match(/([.!?]?)(\s*)$/);
      let body = t.slice(0, t.length - end[0].length).replace(/\s+$/, "");
      if (open > 0) body += ")".repeat(open);
      // nothing left beside a mark ("(): לא בדקתי") but the words around it
      body = body.replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ");
      return body + " (לא בדקתי)" + end[1] + end[2];
    }).join("");
  }).join("\n");
}
module.exports = { tidyMarks };

if (require.main === module) {
  const cases = [
    // הלכה 9 בחי (180), בטקסט הגולמי: הסימון אחרי ״במשנה ברורה״, באמצע המשפט
    ["הלכה 9: באמצע המשפט", "במשנה ברורה (לא בדקתי) מבואר: ״היינו כל ברכת המזון אף ברכה רביעית שאינה אלא מדרבנן״. למעשה, כדאי לשאול רב.",
      "במשנה ברורה מבואר: ״היינו כל ברכת המזון אף ברכה רביעית שאינה אלא מדרבנן״ (לא בדקתי). למעשה, כדאי לשאול רב."],
    // הלכה 32 בחי (180): הסימון בתוך הסוגריים, והסוגר נעלם
    ["הלכה 32: בתוך סוגריים פתוחים", "אינך צריך לחזור. ״מיהו אם אמר מלך אוהב צדקה ומשפט אין צריך לחזור״ (שולחן ערוך, אורח חיים קיא (לא בדקתי). למעשה, כדאי לשאול רב.",
      "אינך צריך לחזור. ״מיהו אם אמר מלך אוהב צדקה ומשפט אין צריך לחזור״ (שולחן ערוך, אורח חיים קיא) (לא בדקתי). למעשה, כדאי לשאול רב."],
    ["כבר בסוף המשפט: בלי שינוי", "רבי יהושע אומר עד שלש שעות (לא בדקתי). זה הכול.", "רבי יהושע אומר עד שלש שעות (לא בדקתי). זה הכול."],
    ["שני סימונים במשפט אחד: אחד", "רבי (לא בדקתי) יהושע אומר (לא מאומת) עד שלש שעות.", "רבי יהושע אומר עד שלש שעות (לא בדקתי)."],
    ["נקודה בתוך ציטוט לא מסיימת משפט", "כתוב (לא בדקתי): ״אכל. ואינו יודע״ ושם.", "כתוב: ״אכל. ואינו יודע״ ושם (לא בדקתי)."],
    ["ראשי תיבות לא פותחים ציטוט", "בשו״ע (לא בדקתי) כתוב כך. ועוד.", "בשו״ע כתוב כך (לא בדקתי). ועוד."],
    ["שורת מקור לא נוגעים", "תשובה.\n\nמה שקראתי:\n• [ספריא: שולחן ערוך (לא בדקתי)](x)", "תשובה.\n\nמה שקראתי:\n• [ספריא: שולחן ערוך (לא בדקתי)](x)"],
    ["שם קודש בכתיבה, עם סימון", "אלהים אמר (לא בדקתי) כך.", "א-לוהים אמר כך (לא בדקתי)."],
    ["בלי סימון: בלי שינוי", "אינך צריך לחזור (שולחן ערוך, אורח חיים קיח, א).", "אינך צריך לחזור (שולחן ערוך, אורח חיים קיח, א)."],
  ];
  let ok = 0;
  for (const [name, input, want] of cases) { const got = tidyMarks(input), pass = got === want; ok += pass; console.log((pass ? "✓ " : "✗ ") + name + (pass ? "" : "\n   קיבלתי: " + got + "\n   צפוי:   " + want)); }
  console.log(ok + "/" + cases.length);
}
