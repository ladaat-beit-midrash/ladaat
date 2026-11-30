// שכבה 7, החלק של ״לשון ורוח״ (30.11.2026): הבדיקה של תשובה מול התבנית של הכוונה שלה (תבניות.json), וההגהה בקוד בלבד,
// במקום ההגהה במודל. node משרד\עוזר-AI\מפת-הספרייה\תבניות-בדיקה.js  → 20 בדיקות.
//   templateCheck(answer, intent, {short}) → { ok, fails: [סיבה] }
//   proofInCode(answer, read, dict)        → { text, retry, changed: [[לפני, אחרי]], flags: [מילה] }
const fs = require("fs"), path = require("path");
const T = JSON.parse(fs.readFileSync(path.join(__dirname, "תבניות.json"), "utf8"));
const L = require(path.join(__dirname, "..", "לשון-ורוח", "שיבושים-ב.js"));
const BY = Object.fromEntries(T.תבניות.map((t) => [t.כוונה, t]));
const BAN = T.אסור_בכל_תבנית;
const rx = (s) => new RegExp(s);

// the body only: not the lines of "מה שקראתי" and links, which the code adds
const body = (a) => String(a || "").split("\n").filter((l) => !/^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית)/.test(l.trim())).join("\n").trim();
// a citation is three words or more between ״ ״; one or two words are a term named (״הטוב והמטיב״, ״ויאבק״), not a quote
const quotes = (t) => [...t.matchAll(/(?<![א-ת])״([^״\n]+)״(?![א-ת])/g)].map((m) => m[1]).filter((q) => wc(q) >= 3);
// sentences: a quote is one block, so a period inside it does not split
function sentences(t) {
  const masked = t.replace(/(?<![א-ת])״[^״\n]+״(?![א-ת])/g, (q) => q.replace(/[.!?]/g, "·"));
  return masked.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => /[א-ת]/.test(s));
}
const wc = (s) => s.split(/\s+/).filter(Boolean).length;

function templateCheck(answer, intent, opt = {}) {
  const t = BY[intent], fails = [];
  if (!t) return { ok: false, fails: ["אין תבנית לכוונה " + intent] };
  const b = body(answer);
  if (!b) return { ok: false, fails: ["ריקה"] };
  if (/^לא הצלחתי/.test(b)) return { ok: false, fails: ["לא הצלחתי לענות"] };
  const notFound = Object.values(T.כללים_משותפים.לא_מצאתי).some((n) => typeof n === "string" && b.startsWith(n.replace(/\.$/, "")));
  for (const p of BAN.פתיחות) if (rx(p).test(b)) fails.push("פתיחה: " + b.slice(0, 20));
  for (const p of BAN.סיומים) if (rx(p).test(b)) fails.push("סיום של שירות");
  for (const p of BAN.פאתוס) { const m = b.replace(/(?<![א-ת])״[^״\n]+״(?![א-ת])/g, " ").match(rx(p)); if (m) fails.push("פאתוס: " + m[0]); }
  for (const p of BAN.רבים) if (rx(p).test(b.replace(/(?<![א-ת])״[^״\n]+״(?![א-ת])/g, " "))) fails.push("רבים");
  const S = sentences(b);
  const max = opt.short ? t.אורך.בקצרה : t.אורך.משפטים_מרבי;
  if (!notFound && S.length > max) fails.push("ארוכה: " + S.length + " משפטים, עד " + max);
  for (const s of S) { const outside = s.replace(/(?<![א-ת])״[^״\n]+״(?![א-ת])/g, "ציטוט"); if (wc(outside) > 25) fails.push("משפט של " + wc(outside) + " מילים"); }
  const Q = quotes(b);
  if (Q.length > t.ציטוט.מספר_מרבי) fails.push("ציטוטים: " + Q.length + ", עד " + t.ציטוט.מספר_מרבי);
  for (const q of Q) if (wc(q) > t.ציטוט.מרבי_מילים) fails.push("ציטוט של " + wc(q) + " מילים");
  if (intent === "אישי" && Q.length && !opt.askedSource) fails.push("ציטוט בשאלה אישית");
  // a chain: three "מבואר / איתא / כתוב" in one paragraph
  for (const par of b.split(/\n+/)) { const n = (par.match(/(?:^|\s)(?:מבואר|איתא|ומבואר|ואיתא)(?=\s)/g) || []).length; if (n >= 3) fails.push("שרשרת מקורות"); }
  if (intent === "דין" && !notFound && !/כדאי לשאול רב\.?\s*$/.test(b)) fails.push("דין בלי ״למעשה, כדאי לשאול רב״");
  return { ok: !fails.length, fails };
}

// the proofing, in code only: what the code is sure of is changed; what it only suspects sends the answer back once (retry)
function proofInCode(answer, read, dict) {
  let text = String(answer || "");
  const changed = [], flags = [];
  const lines = () => text.split("\n");
  const isLink = (l) => /^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית)/.test(l.trim());
  // 1. a quoted run back in the source's words (alignSegments): words of the run, with anything that is not a letter between them
  //    again after each change (two runs may overlap), and what is still flagged is taken from the last pass only
  for (let pass = 0; pass < 3; pass++) {
    const rep = L.alignSegments(text, read).find((a) => a.action === "replace");
    if (!rep) break;
    const ws = rep.from.match(/[א-ת]+(?:[״"'׳][א-ת]+)?|&#?[a-z0-9]*;/gi) || [];
    const re = new RegExp(ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^א-ת]*?"));
    let done = false;
    text = lines().map((l) => { if (done || isLink(l) || !re.test(l)) return l; done = true; return l.replace(re, rep.to); }).join("\n");
    if (!done) break;
    changed.push([rep.from, rep.to]);
  }
  for (const a of L.alignSegments(text, read)) if (a.action !== "replace") flags.push(a.from);
  // 2. single words (check): whole words only, outside the link lines
  const c = L.check(text, read, dict);
  for (const [w, r] of c.replace) {
    const re = new RegExp("(?<![א-ת])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![א-ת])");
    let done = false;
    text = lines().map((l) => { if (done || isLink(l) || !re.test(l)) return l; done = true; return l.replace(re, r); }).join("\n");
    if (done) changed.push([w, r]);
  }
  flags.push(...c.flag);
  // 3. a number against the source: never changed, sent back
  const nums = L.numberConflicts(text, read);
  for (const n of nums) flags.push("מספר " + n.number);
  return { text, retry: flags.length > 0, changed, flags };
}
module.exports = { templateCheck, proofInCode, sentences };

if (require.main === module) {
  const R1 = require(path.join(__dirname, "..", "לשון-ורוח", "תוצאות-גולמי.json"));
  const cases = [];
  // 7: the examples of the templates themselves pass their own template
  for (const t of T.תבניות) cases.push(["דוגמה: " + t.כוונה, t.דוגמה.תשובה, t.כוונה, {}, true]);
  // 7: real answers of round 1 that the checker failed, fail here too
  cases.push(["סבב 1 #1, מוקצה: משפט של 60 מילים", R1[1].answer, "הסבר", {}, false]);
  cases.push(["סבב 1 #2, קשה לקום: ציטוט בשאלה אישית", R1[2].answer, "אישי", {}, false]);
  cases.push(["סבב 1 #3, צדיקים: שרשרת מקורות", R1[3].answer, "הסבר", {}, false]);
  cases.push(["סבב 1 #9, שלום: סיום של שירות", R1[9].answer, "אישי", {}, false]);
  cases.push(["סבב 1 #10, לא מתקדם: ציטוט מוכיח", R1[10].answer, "אישי", {}, false]);
  cases.push(["סבב 1 #12, ברכה: רבים ו״עצום״", R1[12].answer, "אישי", {}, false]);
  cases.push(["סבב 1 #18, תורה לשמה: שרשרת", R1[18].answer, "הסבר", {}, false]);
  // 6: edges
  cases.push(["״בקצרה״ עם 3 משפטים", "מוקצה הוא חפץ שאסור לטלטל בשבת. למשל אבן. יש בזה כמה סוגים.", "הסבר", { short: true }, false]);
  cases.push(["דין בלי ״כדאי לשאול רב״", "אומרים ברוך שנתן ראשי חדשים. בשולחן ערוך (אורח חיים קפח, ז).", "דין", {}, false]);
  cases.push(["ציטוט של 25 מילים במקור", "זו המשנה: ״" + Array(25).fill("מילה").join(" ") + "״.", "מקור", {}, false]);
  cases.push(["״לא מצאתי״ של דין עובר", "לא מצאתי את זה בספרים שבידי. כדאי לשאול רב.", "דין", {}, true]);
  cases.push(["״במה אפשר לעזור?״ בסוף", "רבי יהושע. במה אפשר לעזור?", "מי_אמר", {}, false]);
  cases.push(["״אתם״ בתשובה", "אתם יכולים להתחיל בפרק אחד בשבוע.", "אישי", {}, false]);
  let ok = 0;
  for (const [name, a, intent, opt, want] of cases) {
    const r = templateCheck(a, intent, opt), pass = r.ok === want;
    ok += pass;
    console.log((pass ? "✓ " : "✗ ") + name + (r.fails.length ? " · " + r.fails.slice(0, 3).join(" | ") : ""));
  }
  console.log("templateCheck: " + ok + "/" + cases.length);
  // proofInCode on the real garbled answers, with their real sources (the cache of Sefaria)
  const dict = L.makeDict(fs.readFileSync(path.join(__dirname, "..", "לשון-ורוח", "מילון-מילים.txt"), "utf8").split("\n").filter(Boolean));
  const C = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "זמני", "לשון-מטמון-ספריא.json"), "utf8"));
  const N = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "זמני", "לשון-מבחן-חדש.json"), "utf8"));
  const P = [["קריאת שמש", "Mishnah_Berakhot.1.1", /קורין את שמע בערבית/, /שמש|האשמ\b/], ["המב&#;ה", "Mishnah_Bava_Kamma.1.1", /והמבעה/, /&#/], ["באור ליד עשרה", "Mishnah_Pesachim.1.1", null, null]];
  let pk = 0;
  for (const [k, ref, must, mustNot] of P) {
    const r = proofInCode(N[k].answer, C[ref] || "", dict);
    const pass = must ? must.test(r.text) && !mustNot.test(r.text) : r.retry;
    pk += pass;
    console.log((pass ? "✓ " : "✗ ") + "proofInCode: " + k + " · שונה: " + r.changed.length + (r.retry ? " · ניסיון נוסף: " + r.flags.join(", ").slice(0, 60) : ""));
  }
  console.log("proofInCode: " + pk + "/" + P.length);
}
