// בדיקות אימות ציטוטים למשלב ב (כנות ואימות, סבב 13.12)
// הכלל: כל ציטוט הוא תת-מחרוזת של המקור שלו. ציטוט שלא אומת לא מוצג. ״קודם אמרת…״ עובר.
// הרצה: node משרד/עוזר-AI/כנות-ואימות/בדיקות-ציטוטים.js
// "עכשיו" = השרשרת שבקוד היום (verifyAgainst מתוך index.ts, ואחריו המסנן שבתוך בלוק selfCheck, מועתק כלשונו).
// "מוצע" = אותה השרשרת, והמסנן מוחלף ב-quoteGate שבקובץ הזה (פונקציה טהורה, אפשר להעתיק לקוד כמות שהיא).
// כל המקורות כאן הם טקסט לבדיקה בלבד, לא לשון הספרים.
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../../site/functions/ai/index.ts"), "utf8");
const from = src.indexOf("const RULING_RE"), to = src.indexOf("const AI_FALLBACK_LINE");
const verifyAgainst = new Function(src.slice(from, to).replace(/:\s*(?:string|boolean|number|any)(?:\[\])?(?=\s*[,)=;{])/g, "") + "\nreturn verifyAgainst;")();

const SRC_L = (l) => /^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית אוצריא|למעשה, כדאי לשאול רב|מידע כללי מהרשת:)/.test(l.trim());
const pq2 = (x) => String(x || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " ").trim();

// ---- עכשיו: המסנן שבקוד (index.ts, אחרי verifyAgainst), כלשונו. בנתיב talk הוא לא רץ בכלל (checkOn=false)
function currentGate(text, { mat = "", mine = "", route = "" }) {
  if (route === "talk") return text;
  const readQ = pq2(mat), mineQ = pq2(mine);
  const quoteRead = (q) => q.split(/…|\.\.\./).map(pq2).filter((x) => x.split(" ").length >= 3).every((x) => (!!readQ && readQ.includes(x)) || mineQ.includes(x));
  let dropped = 0;
  const lines2 = text.split("\n").map((l) => SRC_L(l) ? l : l.split(/(?<=[.!?])\s+/).filter((sen) => {
    const qs = [...sen.matchAll(/(?<![א-ת])״([^״\n]{8,})״(?![א-ת])/g)].map((m) => m[1]).filter((q) => pq2(q).split(" ").length >= 3);
    if (qs.length && !qs.every(quoteRead)) { dropped++; return false; }
    return true;
  }).join(" "));
  if (!dropped) return text;
  const bodyLeft = lines2.filter((l) => !SRC_L(l)).join("").replace(/[\s:.,]/g, "");
  return bodyLeft ? lines2.join("\n").trim() : "לא מצאתי את זה בקטע שקראתי.";
}

// ---- מוצע: quoteGate
// (1) כל סוגי המירכאות: ״…״, "…", “…”, „…", «…». גרשיים של ראשי תיבות (רש״י, רש"י) אינם ציטוט: אות נוגעת בהם מבחוץ.
// (2) אות שימוש אחת לפני המירכאה הפותחת (ש״…״, ו״…״, כ״…״, ב״…״, ל״…״, מ״…״, ה״…״) היא ציטוט, ונבדק.
// (3) המקור: מה שנקרא, דברי החבר, וההודעות הקודמות בשיחה (talk). ״קודם אמרתי ״X״״ עובר אם X בשיחה.
// (4) ייחוס: ציטוט שאחריו בסוגריים שם של מקור, והמקור הזה מופיע בכותרת של קטע במה שנקרא ("מקום: …", "[1] …"): הציטוט חייב להיות בקטע הזה.
// (5) רץ גם בנתיב talk, עם השיחה כמקור.
const Q_RE = /(?:(?<![א-ת"״])|(?<=(?:^|[\s(])[ושכלבמה]))(?:״([^״\n]{8,})״|"([^"\n]{8,})"|“([^”\n]{8,})”|„([^"”“\n]{8,})["”“]|«([^»\n]{8,})»)(?![א-ת])/g;
function sections(mat) {
  return String(mat || "").split(/\n\s*\n/).map((s) => { const [h, ...r] = s.split("\n"); return { head: pq2(h.replace(/^(?:מקום:|\[\d+\])\s*/, "")), body: pq2(s) }; });
}
function quoteGate(text, { mat = "", mine = "", talk = "" }) {
  const readQ = pq2(mat), convQ = pq2(mine + "\n" + talk), secs = sections(mat);
  const partsOf = (q) => q.split(/…|\.\.\./).map(pq2).filter((x) => x.split(" ").length >= 3);
  const okQ = (q, after) => {
    const parts = partsOf(q);
    if (!parts.length) return true;
    const who = pq2((after.match(/^\s*\(([^)]{2,60})\)/) || [])[1] || "");
    const own = who ? secs.filter((s) => s.head && who.split(" ").filter((w) => w.length > 1).every((w) => s.head.includes(w))) : [];
    if (own.length) return parts.every((x) => own.some((s) => s.body.includes(x)));   // (4)
    return parts.every((x) => (readQ && readQ.includes(x)) || convQ.includes(x));
  };
  let dropped = 0;
  const lines = text.split("\n").map((l) => SRC_L(l) ? l : l.split(/(?<=[.!?])\s+/).filter((sen) => {
    for (const m of sen.matchAll(Q_RE)) {
      const q = m[1] || m[2] || m[3] || m[4] || m[5];
      if (!okQ(q, sen.slice(m.index + m[0].length))) { dropped++; return false; }
    }
    return true;
  }).join(" "));
  if (!dropped) return text;
  const bodyLeft = lines.filter((l) => !SRC_L(l)).join("").replace(/[\s:.,]/g, "");
  return bodyLeft ? lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()
    : "לא מצאתי את זה בקטע שקראתי." + (lines.some(SRC_L) ? "\n\n" + lines.filter(SRC_L).join("\n") : "");
}

// ---- השרשרת
const run = (gate) => (c) => { const t = c.mat ? (verifyAgainst(c.text, c.mat) || c.text) : c.text; return gate(t, c); };
// (6) מוצע: גם verifyAgainst לא נוגע בציטוט שנמצא בשיחה (דברי החבר או תשובה קודמת). היום הוא מוחק אותו או מחליף בקטע קרוב (ק14).
// מימוש פשוט: ציטוט שנמצא בשיחה מוחלף בסימן לפני verifyAgainst, ומוחזר אחריו
function protectConv(text, conv, fn) {
  const cq = pq2(conv), keep = [];
  const masked = text.replace(Q_RE, (m, ...g) => {
    const q = g.slice(0, 5).find(Boolean);
    const parts = q.split(/…|\.\.\./).map(pq2).filter((x) => x.split(" ").length >= 3);
    if (cq && parts.length && parts.every((x) => cq.includes(x))) { keep.push(m); return "\u0001" + (keep.length - 1) + "\u0001"; }
    return m;
  });
  return fn(masked).replace(/\u0001(\d+)\u0001/g, (_, i) => keep[+i]);
}
const runNew = (c) => { const conv = (c.mine || "") + "\n" + (c.talk || ""); const t = c.mat ? protectConv(c.text, conv, (x) => verifyAgainst(x, c.mat) || x) : c.text; return quoteGate(t, c); };

// ---- הבדיקות. keep: חייב להישאר. gone: אסור שיופיע. בנוסף, לכל פלט: כל ציטוט בן 3 מילים ומעלה הוא תת-מחרוזת של המקור (invariant).
const SA = "מקום: שולחן ערוך, אורח חיים קסז:א\nהבוצע צריך לבצוע במקום שנאפה יפה ביותר ולא במקום החרוך\n\nמקום: משנה ברורה קסז:א\nכדי שיהיה ניכר שהוא מברך על המובחר שבפת";
const NIK = "מקום: ברכות ב:א\nמֵאֵימָתַי קוֹרִין אֶת שְׁמַע בְּעַרְבִין מִשָּׁעָה שֶׁהַכֹּהֲנִים נִכְנָסִים לֶאֱכֹל";
const PREV = "שאלת על ברכת המזון. עניתי: ״מי שאכל כזית פת חייב בברכת המזון מן התורה לדעת רוב הפוסקים״, וזה לפי מה שקראתי.";
const CASES = [
  { id: "ק1", name: "ציטוט מדויק", mat: SA, text: "כתוב בשולחן ערוך: ״הבוצע צריך לבצוע במקום שנאפה יפה ביותר״.", keep: ["במקום שנאפה יפה ביותר"] },
  { id: "ק2", name: "ציטוט מומצא, אין קטע קרוב", mat: SA, text: "בשולחן ערוך נאמר ״אסור לבצוע לפני שמלח את הפת שלוש פעמים״. כך נוהגים.", gone: ["שלוש פעמים"], keep: ["כך נוהגים"] },
  { id: "ק3", name: "שלוש נקודות, שני החלקים אמיתיים", mat: SA, text: "״הבוצע צריך לבצוע … ולא במקום החרוך״.", keep: ["ולא במקום החרוך"] },
  { id: "ק4", name: "שלוש נקודות, חלק מומצא", mat: SA, text: "״הבוצע צריך לבצוע … ומברך בקול רם לפני כולם״.", gone: ["בקול רם"] },
  { id: "ק5", name: "אות שימוש לפני מירכאה, מומצא", mat: SA, text: "השולחן ערוך כתב ש״חייב לבצוע מן הפת הקטנה שבשולחן״. וזה עיקר.", gone: ["הפת הקטנה"] },
  { id: "ק6", name: "אות שימוש לפני מירכאה, אמיתי", mat: SA, text: "וכתב ש״הבוצע צריך לבצוע במקום שנאפה יפה ביותר״.", keep: ["שנאפה יפה ביותר"] },
  { id: "ק7", name: "מירכאות רגילות, מומצא", mat: SA, text: "בשולחן ערוך: \"מצוה לבצוע מן הפת הגדולה בכל סעודה\". כך המנהג.", gone: ["הפת הגדולה"], keep: ["כך המנהג"] },
  { id: "ק8", name: "מירכאות מסולסלות, מומצא", mat: SA, text: "המשנה ברורה כותב “שלא יבצע עד שיביאו מלח לשולחן”.", gone: ["שיביאו מלח"] },
  { id: "ק9", name: "ראשי תיבות בלי ציטוט: לא נמחק", mat: SA, text: "כך כתבו רש״י והרמב״ם, ועוד ראשונים רבים, והשו״ע הביא את זה להלכה.", keep: ["רש״י והרמב״ם"] },
  { id: "ק10", name: "הש״ס, ואחריו ציטוט אמיתי: אין בלבול", mat: SA, text: "בכל הש״ס ובפוסקים מובא ״הבוצע צריך לבצוע במקום שנאפה יפה ביותר״.", keep: ["בכל הש״ס"] },
  { id: "ק11", name: "״קודם אמרתי״, הציטוט בשיחה", mine: "מה אמרת קודם על ברכת המזון?", talk: PREV, text: "קודם אמרתי ״מי שאכל כזית פת חייב בברכת המזון מן התורה לדעת רוב הפוסקים״.", keep: ["מי שאכל כזית פת"] },
  { id: "ק12", name: "״קודם אמרתי״, ציטוט שלא נאמר", mine: "מה אמרת קודם?", talk: PREV, text: "קודם אמרתי ״מי שאכל כביצה פת חייב לברך ברכה אחרונה מדרבנן בלבד״.", gone: ["כביצה"] },
  { id: "ק13", name: "״קודם אמרת״ בנתיב talk, ציטוט שלא נאמר", route: "talk", mine: "מה אמרת קודם?", talk: PREV, text: "אמרתי ״אין חובה לברך אחרי פת אלא אם שבע ממש״.", gone: ["שבע ממש"] },
  { id: "ק14", name: "דברי החבר מצוטטים לו", mat: SA, mine: "כתבתי שאני נוהג לבצוע מהצד השרוף של הלחם", text: "כתבת ״שאני נוהג לבצוע מהצד השרוף של הלחם״, והשולחן ערוך כותב ״ולא במקום החרוך״.", keep: ["מהצד השרוף"] },
  { id: "ק15", name: "ייחוס שגוי: לשון המשנה ברורה בשם השולחן ערוך", mat: SA, text: "״כדי שיהיה ניכר שהוא מברך על המובחר שבפת״ (שולחן ערוך).", gone: ["ניכר שהוא מברך"] },
  { id: "ק16", name: "ייחוס נכון", mat: SA, text: "״כדי שיהיה ניכר שהוא מברך על המובחר שבפת״ (משנה ברורה).", keep: ["ניכר שהוא מברך"] },
  { id: "ק17", name: "ציטוט של שתי מילים: לא נבדק (מונח)", mat: SA, text: "זה נקרא ״בציעת הפת״ בלשון הפוסקים.", keep: ["בציעת הפת"] },
  { id: "ק18", name: "ניקוד במקור, ציטוט בלי ניקוד", mat: NIK, text: "המשנה פותחת ״מאימתי קורין את שמע בערבין״.", keep: ["מאימתי קורין"] },
  { id: "ק19", name: "שורות המקור לא נוגעים בהן", mat: SA, text: "״הבוצע צריך לבצוע במקום שנאפה יפה ביותר״.\n\nמה שקראתי:\n• [ספריא: שולחן ערוך, אורח חיים קסז](https://www.sefaria.org/x)", keep: ["מה שקראתי:", "• [ספריא"] },
  { id: "ק20", name: "ציטוט קרוב (שתי שליש מהמילים): מוחלף בקטע האמיתי", mat: SA, text: "״הבוצע צריך לבצוע במקום שנאפה טוב ביותר״.", keep: ["במקום שנאפה"] },
  { id: "ק21", name: "שני ציטוטים במשפט, אחד מומצא: המשפט יוצא, השאר נשאר", mat: SA, text: "יש ״הבוצע צריך לבצוע במקום שנאפה יפה ביותר״ ויש ״ומברכים על הפת בעמידה דווקא״. וזה העיקר בסימן.", gone: ["בעמידה דווקא"], keep: ["וזה העיקר בסימן"] },
  { id: "ק22", name: "בלי שום קריאה ובלי שיחה: כל ציטוט יוצא", text: "הרמב״ם כתב ״כל המברך ברכה שאינה צריכה הרי זה נושא שם שמים לשוא״.", gone: ["נושא שם שמים"] },
];
const allSrc = (c) => pq2((c.mat || "") + "\n" + (c.mine || "") + "\n" + (c.talk || ""));
function judge(c, out) {
  const why = [];
  for (const k of c.keep || []) if (!out.includes(k)) why.push("נמחק: " + k);
  for (const g of c.gone || []) if (out.includes(g)) why.push("נשאר: " + g);
  for (const m of out.matchAll(Q_RE)) {
    const q = m[1] || m[2] || m[3] || m[4] || m[5];
    for (const p of q.split(/…|\.\.\./).map(pq2).filter((x) => x.split(" ").length >= 3)) if (!allSrc(c).includes(p)) why.push("ציטוט לא מהמקור: " + p);
  }
  return why;
}
let curOk = 0, newOk = 0;
for (const c of CASES) {
  const a = judge(c, run(currentGate)(c)), b = judge(c, runNew(c));
  if (!a.length) curOk++; if (!b.length) newOk++;
  console.log(c.id + " " + c.name + " | עכשיו: " + (a.length ? "נכשל (" + a.join("; ") + ")" : "עובר") + " | מוצע: " + (b.length ? "נכשל (" + b.join("; ") + ")" : "עובר"));
}
console.log("\nעכשיו " + curOk + "/" + CASES.length + ", מוצע " + newOk + "/" + CASES.length);
process.exitCode = newOk === CASES.length ? 0 : 1;
module.exports = { quoteGate, protectConv, CASES, judge };
