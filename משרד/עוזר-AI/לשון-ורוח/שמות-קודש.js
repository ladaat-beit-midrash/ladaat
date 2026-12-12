// לשון ורוח (13.12.2026): שמות הקודש בהגהה בקוד, לפי ההנחיה של משה בהוראות הבסיס (985fedb): ״אל תכתוב שם קודש בכתיבתך, גם בציטוט
// פסוק. במקום יהוה כתוב ה׳…; במקום אלוהים כתוב א-לוהים…; במקום אדני כתוב ה׳״. אין כאן סינון מילים (הכלל של משה מ-13.12): רק שלושת השמות.
//   holyNames(text, {quotes})  → הטקסט אחרי ההחלפה. quotes: false משאיר את מה שבין ״ ״ כמו שהוא (ברירת המחדל: true, כמו ההנחיה)
//   holyNorm(text)             → אותה החלפה, בלי ניקוד, להשוואה: ציטוט בתשובה מול המקור שנקרא (verifyAgainst, inSource, alignSegments)
//   node משרד\עוזר-AI\לשון-ורוח\שמות-קודש.js   → הבדיקות
const N = "[\\u0591-\\u05C7]*";                          // ניקוד וטעמים, בין כל שתי אותיות
const W = (letters) => [...letters].map((c) => c + N).join("");
const PRE = "(?<![א-ת\\u0591-\\u05C7])((?:[והבלמכש]" + N + "){0,3})";   // אותיות שימוש בראש המילה
const END = "(?![א-ת\\u0591-\\u05C7])";
// השם המפורש, בכל כתיב וניקוד (יְהוָה, יְהֹוָה, יהוה), ו״ה׳״ אחרי אות שימוש: ״וה׳״, ״לה׳״
const YHWH = new RegExp(PRE + W("יהוה") + END, "g");
// אלהים / אלוהים, ובסמיכות אלהי / אלוהי (״אלהי ישראל״). לא ״אלהים אחרים״ (עבודה זרה), ולא ״אלהיהם״ של העמים
const ELOHIM = new RegExp(PRE + "(" + W("אל") + "(?:" + W("ו") + ")?" + W("ה") + "(?:" + W("ים") + "|" + W("י") + "|" + W("יך") + "|" + W("ינו") + "|" + W("יכם") + "))" + END + "(?!\\s+(?:אחרים|אחרים,|נכר|העמים|מסכה|כסף|זהב))", "g");
// אדני רק כשם: מנוקד אֲדֹנָי (קמץ תחת הנ), או לפני השם המפורש או לפני אלהים (״אדני יהוה״). ״אדני״ בלי ניקוד הוא בדרך כלל ״אדוני״
const ADONAI = new RegExp(PRE + "(" + "א\\u05B2?ד\\u05B9?נ\\u05B8י" + ")" + END, "g");
const ADONAI_BEFORE = new RegExp(PRE + W("אדני") + END + "(?=\\s+(?:ה׳|" + W("יהוה") + "|" + W("אלהים") + "))", "g");

const ADONAI_YHWH = new RegExp(PRE + W("אדני") + "\\s+" + W("יהוה") + END, "g");
function replaceOutsideQuotes(text, fn, quotes) {
  if (quotes) return fn(text);
  // ״ of an acronym (רש״י) is not a quote
  return String(text).split(/((?<![א-ת])״[^״\n]*״(?![א-ת]))/).map((p) => /^״/.test(p) ? p : fn(p)).join("");
}
function holyNames(text, opt = {}) {
  const quotes = opt.quotes !== false;
  return String(text || "").split("\n").map((line) => {
    // the links and the source lines keep the book's own name (״ספריא: …״)
    if (/^(?:•\s*\[|מה שקראתי:)/.test(line.trim())) return line;
    return replaceOutsideQuotes(line, (s) => s
      // "אדני יהוה": the name read as Elohim (ה׳ א-לוהים), as it is written in the books
      .replace(ADONAI_YHWH, (m, p) => p.replace(/[֑-ׇ]/g, "") + "ה׳ א-לוהים")
      .replace(YHWH, (m, p) => p.replace(/[֑-ׇ]/g, "") + "ה׳")
      .replace(ADONAI, (m, p) => p.replace(/[֑-ׇ]/g, "") + "ה׳")
      .replace(ADONAI_BEFORE, (m, p) => p.replace(/[֑-ׇ]/g, "") + "ה׳")
      .replace(ELOHIM, (m, p, w) => {
        const bare = w.replace(/[֑-ׇ]/g, ""), suf = bare.replace(/^אלו?ה/, "");
        return p.replace(/[֑-ׇ]/g, "") + "א-לוה" + suf;
      }), quotes);
  }).join("\n");
}
// for comparing a quote with what was read: both sides the same way, without vowels
const holyNorm = (s) => holyNames(String(s || "").replace(/[֑-ׇ]/g, ""));
module.exports = { holyNames, holyNorm };

if (require.main === module) {
  const cases = [
    ["השם המפורש, מנוקד, בציטוט פסוק", "כתוב: ״וַיֹּאמֶר יְהוָה אֶל מֹשֶׁה״.", {}, "כתוב: ״וַיֹּאמֶר ה׳ אֶל מֹשֶׁה״."],
    ["השם המפורש עם אות שימוש", "ושב לה׳, כמו שכתוב ״שובה ישראל עד יהוה אלהיך״.", {}, "ושב לה׳, כמו שכתוב ״שובה ישראל עד ה׳ א-לוהיך״."],
    ["והיהוה בלי ניקוד, עם ו׳", "ויהוה הוא האלהים.", {}, "וה׳ הוא הא-לוהים."],
    ["אלהים בכתיבה", "אלהים ברא את העולם.", {}, "א-לוהים ברא את העולם."],
    ["אלוהים בכתיב מלא, עם ב׳", "האמונה באלוהים.", {}, "האמונה בא-לוהים."],
    ["אלהי ישראל, בסמיכות", "אלהי ישראל.", {}, "א-לוהי ישראל."],
    ["אלהים אחרים לא משתנה", "לא יהיה לך אלהים אחרים.", {}, "לא יהיה לך אלהים אחרים."],
    ["אדני מנוקד כשם", "אֲדֹנָי שְׂפָתַי תִּפְתָּח.", {}, "ה׳ שְׂפָתַי תִּפְתָּח."],
    ["אדני בלי ניקוד, בלי שם אחריו: נשאר", "אמר לו: אדני המלך.", {}, "אמר לו: אדני המלך."],
    ["אדני יהוה: ה׳ א-לוהים", "כה אמר אדני יהוה.", {}, "כה אמר ה׳ א-לוהים."],
    ["quotes: false, ציטוט נשאר", "כתוב ״שמע ישראל יהוה אלהינו״, ויהוה אחד.", { quotes: false }, "כתוב ״שמע ישראל יהוה אלהינו״, וה׳ אחד."],
    ["שורת מקור לא נוגעים", "תשובה.\n\nמה שקראתי:\n• [ספריא: בראשית א]", {}, "תשובה.\n\nמה שקראתי:\n• [ספריא: בראשית א]"],
    ["בלי שם: בלי שינוי", "הקב״ה ברא את העולם, ובורא עולם הוא אחד.", {}, "הקב״ה ברא את העולם, ובורא עולם הוא אחד."],
    ["ה׳ כבר כתוב: בלי שינוי", "ברוך ה׳ לעולם.", {}, "ברוך ה׳ לעולם."],
  ];
  let ok = 0;
  for (const [name, input, opt, want] of cases) { const got = holyNames(input, opt), pass = got === want; ok += pass; console.log((pass ? "✓ " : "✗ ") + name + (pass ? "" : "\n   קיבלתי: " + got + "\n   צפוי:   " + want)); }
  // the comparison: a quote with ה׳ in the answer against the verse as read, with the name and vowels
  const read = "וַיֹּאמֶר יְהוָה אֶל מֹשֶׁה לֵּאמֹר", quote = "ויאמר ה׳ אל משה";
  const cmp = holyNorm(read).includes(holyNorm(quote));
  console.log((cmp ? "✓ " : "✗ ") + "השוואה: ציטוט עם ה׳ מול הפסוק כפי שנקרא");
  console.log((ok + cmp) + "/" + (cases.length + 1));
}
