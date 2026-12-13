// שכבה 7, החלק של ״לשון ורוח״ (30.11.2026): הבדיקה של תשובה מול התבנית של הכוונה שלה (תבניות.json), וההגהה בקוד בלבד,
// במקום ההגהה במודל. node משרד\עוזר-AI\מפת-הספרייה\תבניות-בדיקה.js  → 20 בדיקות.
//   templateCheck(answer, intent, {short}) → { ok, fails: [סיבה] }
//   proofInCode(answer, read, dict)        → { text, retry, changed: [[לפני, אחרי]], flags: [מילה] }
const fs = require("fs"), path = require("path");
// the file is in the library's frame (תבנית.json): meta and tests at the root, the templates themselves in extra
const J = JSON.parse(fs.readFileSync(path.join(__dirname, "תבניות.json"), "utf8"));
const T = J.extra || J;
const L = require(path.join(__dirname, "..", "לשון-ורוח", "שיבושים-ב.js"));
const { holyNames } = require(path.join(__dirname, "..", "לשון-ורוח", "שמות-קודש.js"));   // 13.12, 985fedb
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

// the analysis of its own, allowed only in its own sentence with Moshe's mark (30.11)
const OWN_MARK = "אולי אפשר לומר, וזה ניתוח שלי, לא ממקור";
function templateCheck(answer, intent, opt = {}) {
  // a domain may widen a template (קבלה: a full explanation from the Zohar and the Ari)
  const base = BY[intent], t = base && opt.domain && base.לפי_תחום && base.לפי_תחום[opt.domain] ? { ...base, ...base.לפי_תחום[opt.domain] } : base, fails = [];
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
  // a comparison is one line per view, so "מבואר" three times there is not a chain (בודק א, תנאי 3)
  if (intent !== "השוואה") for (const par of b.split(/\n+/)) { const n = (par.match(/(?:^|\s)(?:מבואר|איתא|ומבואר|ואיתא)(?=\s)/g) || []).length; if (n >= 3) fails.push("שרשרת מקורות"); }
  // (13.12, the core on ai 194) a heading line before the answer ("בירור עמוק בשיטת הפסיקה"): the template of an AI, not of a friend
  const first = b.split("\n")[0].trim();
  if (b.includes("\n") && first && !/[.!?:״"]$/.test(first) && wc(first) <= 6 && !/^(?:לספרדים|לאשכנזים|רבי|חכמים)/.test(first)) fails.push("כותרת: " + first);
  // (גמרא 2, ai 194) only the source's own words, pointed, and not one sentence of the answer's own: a copy, not an answer
  const ownLines = b.split("\n").map((l) => l.trim()).filter((l) => l && !/^\(מתוך ספריית/.test(l));
  if (/[ְ-ּ]/.test(b) && ownLines.length && ownLines.every((l) => /[ְ-ּ]/.test(l.replace(/״[^״]*״/g, "")))) fails.push("רק לשון המקור, בלי משפט של תשובה");
  // quotation marks of another script around a quote ("תנא אקרא קאי"): the house writes ״ ״
  if (/(?<![א-ת])"[^"\n]{6,}"(?![א-ת])/.test(b)) fails.push("מירכאות \" במקום ״ ״");
  // "not found" in one of the fixed wordings only (כללים_משותפים.לא_מצאתי)
  const NF = Object.values(T.כללים_משותפים.לא_מצאתי).filter((n) => typeof n === "string" && /^לא מצאתי/.test(n));
  if (/^לא מצאתי/.test(b) && !NF.includes(b.trim())) fails.push("נוסח ״לא מצאתי״ לא אחיד: " + b.trim().slice(0, 40));
  // שמות הקודש (985fedb): no name left in the body, a quote included
  if (holyNames(b) !== b) fails.push("שם קודש בכתיבה");
  if (intent === "דין" && !notFound && !/כדאי לשאול רב\.?\s*$/.test(b)) fails.push("דין בלי ״למעשה, כדאי לשאול רב״");
  // own analysis: one sentence at most, opening with the mark; never in a ruling or a personal question
  const own = S.filter((s) => /ניתוח שלי/.test(s));
  if (own.length > 1) fails.push("יותר ממשפט אחד של ניתוח שלי");
  if (own.some((s) => !s.startsWith(OWN_MARK))) fails.push("ניתוח שלי בלי הסימון בפתיחת המשפט");
  if (own.length && (intent === "דין" || intent === "אישי")) fails.push("ניתוח שלי ב" + intent);
  return { ok: !fails.length, fails };
}

// the proofing, in code only: what the code is sure of is changed; what it only suspects sends the answer back once (retry)
function proofInCode(answer, read, dict) {
  // the holy names the same way on both sides first, so a quote with ה׳ is not "fixed" back to the name as read
  read = holyNames(String(read || "").replace(/[֑-ׇ]/g, ""));
  let text = holyNames(String(answer || ""));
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
  for (const t of T.תבניות) if (t.דוגמה && t.דוגמה.תשובה) cases.push(["דוגמה: " + t.כוונה, t.דוגמה.תשובה, t.כוונה, {}, true]);
  // Moshe's decisions, 30.11
  const ownOk = "״ויאבק״ פירושו שנאבקו גוף אל גוף. רש״י (בראשית לב, כה): ״לשון ויתקשר״. אולי אפשר לומר, וזה ניתוח שלי, לא ממקור: שהמאבק הוא גם קשר.";
  cases.push(["החלטה 3: ניתוח שלי מסומן, בהסבר", ownOk, "הסבר", {}, true]);
  cases.push(["החלטה 3: ניתוח שלי בלי הסימון", "״ויאבק״ פירושו שנאבקו. זה ניתוח שלי: המאבק הוא קשר.", "הסבר", {}, false]);
  cases.push(["החלטה 3: ניתוח שלי בדין", "אומרים ברוך שנתן. אולי אפשר לומר, וזה ניתוח שלי, לא ממקור: שזה קל. למעשה, כדאי לשאול רב.", "דין", {}, false]);
  cases.push(["החלטה 2: אשכנז וספרד בדין", "אם נזכרת לפני ״הטוב והמטיב״, אומרים ברכה קצרה.\nלספרדים (שולחן ערוך): כך.\nלאשכנזים (רמ״א): כך.\nלמעשה, כדאי לשאול רב.", "דין", {}, true]);
  const kab = Array.from({ length: 9 }, (_, i) => "משפט " + (i + 1) + " בהסבר של הצמצום.").join(" ");
  cases.push(["החלטה 4: קבלה, 9 משפטים בתחום קבלה", kab, "הסבר", { domain: "קבלה" }, true]);
  cases.push(["החלטה 4: אותם 9 משפטים בלי תחום", kab, "הסבר", {}, false]);
  // 13.12, the core on ai 194
  cases.push(["כותרת לפני התשובה (הלכה 32, ai 194)", "בירור עמוק בשיטת הפסיקה\nאינך צריך לחזור. למעשה, כדאי לשאול רב.", "דין", {}, false]);
  cases.push(["מירכאות לועזיות (גמרא 3, ai 194)", "הגמרא עונה \"תנא אקרא קאי\" (ברכות ב.).", "מקור", {}, false]);
  cases.push(["״לא מצאתי״ בנוסח אחר (גמרא 8, ai 194)", "לא מצאתי לזה מקור שקראתי, ואני לא יודע.", "השוואה", {}, false]);
  cases.push(["השוואה עם שורת פתיחה ושורות שיטה אינה כותרת", "יש בזה שלוש שיטות במשנה (ברכות א, א).\nרבי אליעזר: ״עד סוף האשמורה הראשונה״.", "השוואה", {}, true]);
  cases.push(["רק לשון המקור, מנוקדת (גמרא 2, ai 194)", "רַבִּי אֱלִיעֶזֶר אוֹמֵר, בֵּין תְּכֵלֶת לְכַרְתִּי. וְגוֹמְרָהּ עַד הָנֵץ הַחַמָּה.\n\n(מתוך ספריית אוצריא: משנה ברכות, פרק א משנה ב)", "השוואה", {}, false]);
  cases.push(["ציטוט מנוקד עם משפט משלו עובר (גמרא 16, ai 194)", "רבא אמר זאת, כמבואר במסכת מגילה (ז, ב): ״אָמַר רָבָא: מִיחַיַּיב אִינִישׁ לְבַסּוֹמֵי בְּפוּרַיָּא״.", "מי אמר", {}, true]);
  cases.push(["שם קודש בכתיבה", "אלהים ברא את העולם, כמו שכתוב בבראשית.", "הסבר", {}, false]);
  cases.push(["שם קודש בציטוט פסוק", "כתוב: ״וַיֹּאמֶר יְהוָה אֶל מֹשֶׁה״ (שמות ו, א).", "מקור", {}, false]);
  cases.push(["ה׳ ו-א-לוהים: עובר", "כתוב: ״ויאמר ה׳ אל משה״, וא-לוהים הוא אחד (שמות ו, א).", "מקור", {}, true]);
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
  cases.push(["״במה אפשר לעזור?״ בסוף", "רבי יהושע. במה אפשר לעזור?", "מי אמר", {}, false]);
  cases.push(["״אתם״ בתשובה", "אתם יכולים להתחיל בפרק אחד בשבוע.", "אישי", {}, false]);
  cases.push(["רבים בתוך ציטוט אינו רבים", "הלשון במשנה: ״חיבין אתם לקרות״ (ברכות א, א).", "מקור", {}, true]);
  cases.push(["פאתוס בתוך ציטוט אינו פאתוס", "רש״י כותב: ״לשון ויתקשר, ולשון ארמי הוא״, וזה ״נצחי ועצום״ רק כמונח.", "הסבר", {}, true]);
  cases.push(["שרשרת בהשוואה מותרת", "יש בזה שלוש שיטות.\nלרבי אליעזר מבואר ״עד סוף האשמורה הראשונה״, וחכמים מבואר ״עד חצות״, ורבן גמליאל מבואר ״עד שיעלה עמוד השחר״.", "השוואה", {}, true]);
  let ok = 0;
  for (const [name, a, intent, opt, want] of cases) {
    const r = templateCheck(a, intent, opt), pass = r.ok === want;
    ok += pass;
    console.log((pass ? "✓ " : "✗ ") + name + (r.fails.length ? " · " + r.fails.slice(0, 3).join(" | ") : ""));
  }
  console.log("templateCheck: " + ok + "/" + cases.length);
  // the 20 test questions: the router's own table (מזהה-שאלה.json), and PERSONAL_ASK before it
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, "מזהה-שאלה.json"), "utf8"));
  const PERSONAL = /(?:^|\s)(?:קשה\s+לי|אני\s+מרגיש|אני\s+מרגישה|אולי\s+אני|יש\s+לך\s+(?:עצה|טיפ)|אני\s+לא\s+(?:מצליח|מתקדם|מבין\s+את\s+עצמי))/;
  const NAMES = /(?:הרמב״?ם|רש״?י|הרב\s|רבי\s|ר׳\s|בספר|הגמרא|הזוהר|התניא|שיטת|המהר״?ל|הרמב״?ן|שו״?ע|משנ״?ב|ה?משנה\s+ברורה)/;
  // the router (מזהה-שאלה.json, in the library's frame): the first pattern "intent-…" that matches gives the code's intent and its slug;
  // PERSONAL_ASK before it. The template is chosen by the slug (extra.תבנית_לפי_slug)
  const slugOf = (id) => { const n = Object.values(R.extra.intentNames).find((v) => id === "intent-" + v.slug + "1" || id.replace(/d+$/, "") === "intent-" + v.slug); return n ? n.slug : null; };
  const intentOf = (q) => { if (PERSONAL.test(q) && !NAMES.test(q)) return "personal";
    const p = R.patterns.find((p) => /^intent-/.test(p.id) && new RegExp(p.re).test(q)); return p ? (p.intent ?? null) : "explain"; };
  const templateOf = (q) => { if (PERSONAL.test(q) && !NAMES.test(q)) return "אישי";
    const p = R.patterns.find((p) => /^intent-/.test(p.id) && new RegExp(p.re).test(q)); return T.תבנית_לפי_slug[p ? slugOf(p.id) : "explain"]; };
  for (const [q, want] of [["תפתח לי את הנושא של נר חנוכה מהמקרא ועד היום", "גלדי בצל"], ["מה שיטת ברסלב בעניין השמחה?", "שיטה במחשבה"], ["תסביר לי את הסוגיה של שניים אוחזין", "עיון"]])
    console.log((templateOf(q) === want ? "✓ " : "✗ ") + "תבנית: " + q + " → " + templateOf(q));
  let iq = 0; const im = [];
  for (const t of J.tests) { const got = intentOf(t.q); if (got === t.expect.intent) iq++; else im.push(t.q.slice(0, 40) + " → " + got + " (צפוי " + t.expect.intent + ")"); }
  console.log("כוונות (מזהה-שאלה + PERSONAL_ASK): " + iq + "/" + J.tests.length + (im.length ? "\n    " + im.join("\n    ") : ""));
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
