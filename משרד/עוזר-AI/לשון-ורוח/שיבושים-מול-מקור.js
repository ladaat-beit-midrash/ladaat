// לשון ורוח (30.11, לפי בודק א): שיבושים בקוד בלבד. השוואה למקור שנקרא, ומילון של מילים נפוצות.
//   node משרד\עוזר-AI\לשון-ורוח\שיבושים-מול-מקור.js
// המקור: לשון ספריא של הקישורים שבתשובה (נשמר במטמון). המילון: הודעות אתר הניסיון, ותשובות שמורות (מילה בשתי תשובות לפחות).
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const TMP = path.join(ROOT, "משרד", "זמני");
const { STAGING, sql } = require(path.join(ROOT, "site/tools/staging/api"));
const CACHE = path.join(TMP, "לשון-מטמון-ספריא.json");
const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, "utf8")) : {};
const inTruth = (w) => TRUTH.find((t) => w === t || (w.endsWith(t) && PRE.test(w.slice(0, w.length - t.length)) && w.length - t.length <= 2));
const TRUTH = ["לחזכרון", "יוורה", "נייני", "כנה", "הוחלן", "ההחזיקה", "התתירו", "מסאר"];

const clean = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/[֑-ׇ]/g, "").replace(/&[a-z]+;/g, " ");
const words = (s) => (clean(s).match(/[א-ת]+(?:[״"'׳][א-ת]+)?/g) || []);
const fin = (w) => w.replace(/ך/g, "כ").replace(/ם/g, "מ").replace(/ן/g, "נ").replace(/ף/g, "פ").replace(/ץ/g, "צ");
function lev(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
const body = (a) => String(a || "").split("\n").filter((l) => !/^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית)/.test(l.trim())).join("\n").replace(/\[[^\]]*\]\([^)]*\)/g, "");
const PRE = /^(?:ו|ה|ב|ל|מ|ש|כ|וה|וב|ול|ומ|וש|שה|שב|של|כש|מה|לה|בה|כה|וכש|ושה|מש)/;

async function sefaria(ref) {
  if (cache[ref] !== undefined) return cache[ref];
  try {
    const r = await fetch("https://www.sefaria.org/api/v3/texts/" + ref + "?version=hebrew", { signal: AbortSignal.timeout(20000) });
    const j = await r.json(); const t = j.versions?.[0]?.text; cache[ref] = JSON.stringify(t || "");
  } catch { cache[ref] = ""; }
  return cache[ref];
}

// the check itself, as it would run in ai/index.ts: answer, what was read, a dictionary (Set) → {replace: [[w, r]], flag: [w]}
function check(answer, read, dict) {
  const src = new Set(words(read).map(fin)), srcList = [...src].filter((w) => w.length >= 3);
  const known = (w) => src.has(w) || dict.has(w);
  const out = { replace: [], flag: [] };
  for (const w0 of new Set(words(body(answer)))) {   // quotes too: most garbles are born in copying from the source
    if (/[״"'׳]/.test(w0) || w0.length < 3) continue;
    const w = fin(w0);
    if (known(w)) continue;
    const m = w.match(PRE); if (m && w.length - m[0].length >= 2 && known(w.slice(m[0].length))) continue;
    // 1. close to a word of the source: the copy went wrong
    let best = null, bd = 9;
    for (const s of srcList) { const d = lev(w, s); if (d < bd) { bd = d; best = s; } if (bd === 1) break; }
    if (best && best[0] === w[0] && best.slice(-1) === w.slice(-1) && (bd === 1 || (bd === 2 && w.length >= 5))) { out.replace.push([w0, best]); continue; }
    // 2. a word that is neither in the source nor in the dictionary: flagged, not replaced
    out.flag.push(w0);
  }
  return out;
}
module.exports = { check, words, fin };

if (require.main === module) (async () => {
  const sets = [["סבב 0", require(path.join(TMP, "סריקת-איכות-אחרי-סבב.json"))], ["סבב 1", require("./תוצאות-גולמי.json")]];
  // the dictionary: staging posts, and every saved answer in זמני (a word in two different answers at least)
  const df = new Map();
  const addDoc = (t) => { for (const w of new Set(words(t).map(fin))) df.set(w, (df.get(w) || 0) + 1); };
  for (const p of await sql(STAGING, "select text from posts")) addDoc(p.text);
  const measured = new Set(sets.flatMap(([, set]) => Object.values(set).map((x) => x.answer)));
  const seen = new Set();
  for (const f of fs.readdirSync(TMP).filter((f) => /^(?:סריקת|סריקה)/.test(f) && f.endsWith(".json"))) {
    try { const j = JSON.parse(fs.readFileSync(path.join(TMP, f), "utf8")); for (const x of Object.values(j)) if (x && x.answer && !measured.has(x.answer) && !seen.has(x.answer)) { seen.add(x.answer); addDoc(x.answer); } } catch {}
  }
  // the texts of the library, and the encyclopedia: a word met once there is a word
  const lib = new Set();
  for (const t of Object.values(cache)) for (const w of words(t)) lib.add(fin(w));
  const WIKI = path.join(TMP, "לשון-מטמון-ויקי.json");
  let wiki = fs.existsSync(WIKI) ? JSON.parse(fs.readFileSync(WIKI, "utf8")) : null;
  if (!wiki) { wiki = [];
    const T = ["תלמוד בבלי","משנה","הלכה","שולחן ערוך","משנה ברורה","חסידות","קבלה","תניא","רמב\"ם","רש\"י","שבת","חנוכה","תפילה","ברכות","ישיבה","תנועת המוסר","בעל שם טוב","הגר\"א","חפץ חיים","רמח\"ל","תורה שבעל פה","ספר הזוהר","עשרת הדיברות","ארץ ישראל","בית המקדש","פסח","יום הכיפורים","ראש השנה","סוכות","פורים","תשובה (יהדות)","צדקה","גמילות חסדים","כשרות","טהרת המשפחה","בית כנסת","ספר תורה","תפילין","ציצית","מזוזה","לימוד תורה","חברותא","פלפול","בקיאות","פרשנות המקרא","ספר בראשית","יעקב","משה","דוד המלך","ירושלים","עברית","לשון חז\"ל","ארמית","ספרות השו\"ת","הרב קוק","אמונה","פילוסופיה יהודית","מורה נבוכים","כוזרי","מהר\"ל","חתם סופר","רבי עקיבא איגר","בן איש חי","של\"ה","ליטאים","ישיבת וולוז'ין","חסידות חב\"ד","ברסלב","רבי נחמן מברסלב","צמצום (קבלה)","ספירות","אר\"י","ספרד","פולין","איטליה","בבל","תנאים","אמוראים","ראשונים","אחרונים","מוקצה","עירוב","נטילת ידיים","ברכת המזון","קריאת שמע","שמונה עשרה","מניין","בר מצווה","חתונה יהודית","ברית מילה","אבלות ביהדות","תורה לשמה","יראת שמים","מוסר","ספר החינוך","תרי\"ג מצוות","ירושלמי","מדרש","אגדה","פשט","דרש","רמז","סוד"];
    for (let i = 0; i < T.length; i++) {
      const u = "https://he.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&format=json&redirects=1&titles=" + encodeURIComponent(T[i]);
      await new Promise((r) => setTimeout(r, 1500));
      try { const j = await (await fetch(u, { headers: { "User-Agent": "lang-check-script/1.0 (research)" } })).json(); for (const p of Object.values(j.query.pages)) wiki.push(p.extract || ""); } catch (e) { console.log("ויקי:", e.message); }
    }
    fs.writeFileSync(WIKI, JSON.stringify(wiki)); }
  for (const t of wiki) for (const w of words(t)) lib.add(fin(w));
  const dict = new Set([...[...df].filter(([, n]) => n >= 3).map(([w]) => w), ...lib]);
  console.log("מילון:", dict.size, "מילים");
  fs.writeFileSync(path.join(__dirname, "מילון-מילים.txt"), [...dict].sort().join("\n"));
  let caught = new Set(), falseFlags = [], falseRepl = [], goodRepl = [], answers = 0;
  for (const [name, set] of sets) for (const x of Object.values(set)) {
    if (!x.answer || /^לא הצלחתי/.test(x.answer)) continue; answers++;
    const refs = (x.answer.match(/sefaria\.org\/([^)\s]+)/g) || []).map((u) => u.replace(/^sefaria\.org\//, ""));
    let read = ""; for (const r of refs) read += " " + await sefaria(r);
    const c = check(x.answer, read, dict);
    for (const [w, r] of c.replace) (inTruth(w) ? (caught.add(inTruth(w)), goodRepl) : falseRepl).push(name + " #" + x.n + ": " + w + " → " + r);
    for (const w of c.flag) inTruth(w) ? caught.add(inTruth(w)) : falseFlags.push(name + " #" + x.n + ": " + w);
  }
  fs.writeFileSync(CACHE, JSON.stringify(cache));
  console.log("תשובות:", answers);
  console.log("שיבושים שנתפסו:", caught.size + "/" + TRUTH.length, [...caught].join(", "), "· לא נתפסו:", TRUTH.filter((w) => !caught.has(w)).join(", ") || "אין");
  console.log("החלפות נכונות:", goodRepl.join(" | ") || "אין");
  console.log("החלפות אחרות (" + falseRepl.length + "):", falseRepl.join(" | ") || "אין");
  console.log("סימונים אחרים (" + falseFlags.length + "):", falseFlags.join(" | "));
  process.exit(0);
})();
