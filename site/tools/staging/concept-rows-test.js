// The proposed rows for CONCEPT_CENTRAL (עיון, 20.12.2026), checked against Sefaria itself. Reads only: no site, no database, no key.
//   node site/tools/staging/concept-rows-test.js            (Sefaria slows us after a few refs in ten seconds: over a minute in all)
//   node site/tools/staging/concept-rows-test.js --no-net   (the questions alone, at once)
// 1. every ref of every row opens on Sefaria, the row's word regex is found in it, and so are the words quoted beside it in the md
// 2. two questions per row reach that row first, and no row that was in index.ts before; eleven ordinary questions reach none
// It keeps passing after the rows are pasted into index.ts (a pasted row is recognised by its own source).
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../../..");
const md = fs.readFileSync(path.join(ROOT, "משרד/עוזר-AI/עיון/שורות-לטבלה-המרכזית-20-12.md"), "utf8").replace(/\r/g, "");
const ts = fs.readFileSync(path.join(ROOT, "site/functions/ai/index.ts"), "utf8").replace(/\r/g, "");
const plain = (x) => String(x || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "");   // as in conceptCentral
const rowsOf = (src) => new Function("return [" + src + "\n]")();
const body = /```ts\n([\s\S]*?)\n```/.exec(md);
const table = /const CONCEPT_CENTRAL[^\n]*= \[\n([\s\S]*?)\n\];/.exec(ts);
if (!body || !table) { console.error("לא נמצאו השורות ב-md או הטבלה ב-index.ts"); process.exit(1); }
const rows = rowsOf(body[1]);
const mine = new Set(rows.map((r) => String(r[0])));
const all = rowsOf(table[1]), old = all.filter((r) => !mine.has(String(r[0])));
const quotes = [...md.matchAll(/^- `([^`]+)` · (.+?) · ״(.+)״$/gm)].map((m) => ({ ref: m[1], place: m[2], words: m[3] }));

// two questions per row, in the order of the rows
const ASK = [
  ["מה זה ברירה בגמרא?", "האם יש ברירה בדאורייתא?"],
  ["למה אין שליח לדבר עבירה?", "מתי יש שליח לדבר עבירה ומה המקור?"],
  ["מאיפה לומדים ששלוחו של אדם כמותו?", "מה המקור לכך שזכין לאדם שלא בפניו?"],
  ["מה הפירוש כל קבוע כמחצה על מחצה?", "מה ההבדל בין קבוע לבין ״כל דפריש מרובא פריש״?"],
  ["מאיפה יודעים שהולכים אחר הרוב?", "רוב וחזקה, מי עדיף?"],
  ["חצי שיעור אסור מן התורה?", "מה מחלוקת רבי יוחנן וריש לקיש לגבי חצי שיעור?"],
  ["מה המקור שעשה דוחה לא תעשה?", "האם עשה דוחה לא תעשה שיש בו כרת?"],
  ["מה זה מיגו?", "הפה שאסר הוא הפה שהתיר, מה המקור?"],
  ["האם ספק דאורייתא לחומרא מן התורה או מדרבנן?", "מה הדין בספק ספיקא?"],
  ["מה עושים בתרי ותרי?", "שתי כתי עדים המכחישות זו את זו, מה דינן?"],
  ["זה נהנה וזה לא חסר, חייב או פטור?", "מה הסוגיה של ״זה נהנה וזה חסר״?"],
  ["למה נשים פטורות ממצוות עשה שהזמן גרמא?", "אילו מצוות עשה שהזמן גרמן נשים חייבות בהן, ומהי מצוה שהזמן גרמה?"],
  ["למה אין אדם מקנה דבר שלא בא לעולם?", "מי סובר שאפשר להקנות דשלב״ל?"],
  ["מה זה קים ליה בדרבה מיניה?", "מתי אומרים קלב״ד, במיתה או גם במלקות?"],
  ["מאיפה לומדים שהמוציא מחברו עליו הראיה?", "ממון המוטל בספק חולקין, מי אמר?"],
  ["האם איסור חל על איסור?", "מי סובר שאין איסור חל על איסור?"],
  ["מה ההבדל בין גרמא לגרמי, ומהו דינא דגרמי?", "האם גרמא בנזיקין פטור?"],
  ["למה העוסק במצוה פטור מן המצוה?", "מה המקור שהעוסק במצווה פטור ממצווה אחרת?"],
  ["מתי עד אחד נאמן?", "מה המקור לנאמנות של עד אחד באיסורים?"],
  ["מה זו מלאכה שאינה צריכה לגופה?", "משאצל״ג, מחלוקת רבי יהודה ורבי שמעון?"],
  ["אשו משום חציו או משום ממונו?", "מה הנפקא מינה אם אש חייבת משום חיציו?"],
];
// ordinary questions, most of them with a word of a row in its everyday sense
const ORDINARY = [
  "אין לי ברירה אחרת, איך אני מתמודד עם זה?", "האם מותר לאכול גרעינים בגלל איסור ברירה בשבת?", "שמעתי חצי שיעור של הרב, איפה ההמשך?",
  "השיעור נמשך עד אחד בלילה?", "כמה גרמים במצה בליל הסדר?", "יש לי ספק אם ברכתי, מה לעשות?", "איך קובעים עתים לתורה בזמן קבוע?",
  "אני עוסק במצוות כל היום ועדיין מרגיש ריק", "למה מניחים תפילין על ראשו משום מה?", "רוב האנשים פה לומדים דף יומי?", "למה עדים זוממין נאמנים, ולא אומרים תרי ותרי?",
];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let slow = 0, pauseTill = 0;
async function segs(ref) {
  let why = "";
  for (let i = 0; i < 8; i++) {
    while (Date.now() < pauseTill) await wait(200);
    try {
      const r = await fetch("https://www.sefaria.org/api/v3/texts/" + encodeURIComponent(ref.replace(/ /g, "_")) + "?version=hebrew", { signal: AbortSignal.timeout(12000) });
      if (r.status === 429) { slow++; why = "429"; pauseTill = Date.now() + Math.min(12, Math.max(1, Number(r.headers.get("retry-after")) || 0)) * 1000; continue; }   // all the workers rest together
      if (!r.ok) { why = "HTTP " + r.status; break; }
      const t = (await r.json())?.versions?.[0]?.text || "";
      const out = (Array.isArray(t) ? t.flat(3) : [t]).map((x) => String(x || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
      if (!out.length) why = "ריק"; else return { out };
      break;
    } catch (e) { why = e.message; await wait(1000); }
  }
  return { out: [], why };
}
(async () => {
  const t0 = Date.now(), bad = [];
  if (ASK.length !== rows.length) bad.push("מספר השורות " + rows.length + ", ומספר זוגות השאלות " + ASK.length);
  rows.forEach(([re, refs], i) => {
    if (refs.length < 1 || refs.length > 5) bad.push("שורה " + (i + 1) + ": " + refs.length + " מקומות");
    for (const q of ASK[i] || []) {
      const p = plain(q), hit = rows.findIndex(([r]) => r.test(p)), was = old.find(([r]) => r.test(p));
      if (hit !== i) bad.push("שורה " + (i + 1) + ": ״" + q + "״ הגיעה לשורה " + (hit + 1));
      if (was) bad.push("שורה " + (i + 1) + ": ״" + q + "״ נתפסת בשורה קיימת " + was[0]);
    }
  });
  for (const q of ORDINARY) { const h = [...old, ...rows].find(([r]) => r.test(plain(q))); if (h) bad.push("שאלה רגילה נתפסה: ״" + q + "״ ב-" + h[0]); }
  const jobs = rows.flatMap(([, refs, word], i) => refs.map((ref) => ({ i, ref, word })));
  for (const j of jobs) if (!quotes.some((q) => q.ref === j.ref)) bad.push(j.ref + ": אין לו לשון ב-md");
  for (const q of quotes) if (!jobs.some((j) => j.ref === q.ref)) bad.push(q.ref + ": כתוב ב-md ואינו בשורות");
  let n = process.argv.includes("--no-net") ? jobs.length : 0, ok = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (n < jobs.length) {
      const j = jobs[n++], { out, why } = await segs(j.ref);
      if (!out.length) { bad.push(j.ref + ": לא נפתח (" + why + ")"); continue; }
      const text = out.map(plain), q = quotes.find((x) => x.ref === j.ref);
      const word = text.some((x) => j.word.test(x)), said = !q || text.some((x) => x.includes(plain(q.words)));
      if (!word) bad.push(j.ref + ": מילות השורה לא נמצאו");
      if (!said) bad.push(j.ref + ": הלשון שב-md לא נמצאה");
      if (word && said) ok++;
    }
  }));
  console.log("שורות: " + rows.length + " · מקומות שנפתחו ונמצאו: " + ok + " מתוך " + jobs.length + " · שאלות: " + ASK.flat().length + " · שאלות רגילות: " + ORDINARY.length +
    " · שורות קיימות: " + old.length + " · " + Math.round((Date.now() - t0) / 1000) + " שניות · האטות של ספריא: " + slow);
  if (bad.length) { console.log("נכשל:\n" + bad.map((x) => "✗ " + x).join("\n")); process.exitCode = 1; } else console.log(process.argv.includes("--no-net") ? "השאלות עברו, המקומות לא נבדקו" : "הכול עבר");
})();
