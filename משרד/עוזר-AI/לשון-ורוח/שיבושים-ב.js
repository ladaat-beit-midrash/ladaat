// לשון ורוח (30.11, לפי בודק א, הוראה שלישית): בדיקת שיבושים, גרסה ב.
//   node משרד\עוזר-AI\לשון-ורוח\שיבושים-ב.js
// מודד: (א) 55 התשובות של סבב 0 וסבב 1 (8 השיבושים, וסימונים שגויים לתשובה), (ב) 9 שיבושים חדשים מהתחומים האחרים,
// שהבדיקה לא נבנתה לפיהם, (ג) 5 מקרים עם לשון אמיתית מספריא: החלפה מול המקור, (ד) הזמן של הקוד.
// המילון: מילון-מילים.txt (נבנה ב-שיבושים-מול-מקור.js). המקור: ספריא, במטמון.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const TMP = path.join(ROOT, "משרד", "זמני");
const CACHE = path.join(TMP, "לשון-מטמון-ספריא.json");
const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, "utf8")) : {};

const clean = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/[֑-ׇ]/g, "").replace(/&(?:[a-z]+|#\d+);/gi, " ");
const WORD = /[א-ת]+(?:[״"'׳][א-ת]+)?/g;
const words = (s) => (clean(s).match(WORD) || []);
const fin = (w) => w.replace(/ך/g, "כ").replace(/ם/g, "מ").replace(/ן/g, "נ").replace(/ף/g, "פ").replace(/ץ/g, "צ");
function lev(a, b, max = 2) { if (Math.abs(a.length - b.length) > max) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
const body = (a) => String(a || "").split("\n").filter((l) => !/^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית)/.test(l.trim())).join("\n").replace(/\[[^\]]*\]\([^)]*\)/g, "");
const PRE = /^(?:ו|ה|ב|ל|מ|ש|כ|וה|וב|ול|ומ|וש|שה|שב|של|כש|מה|לה|בה|כה|וכש|ושה|מש)/;
const NONFINAL_END = /[כמנפצ]$/;   // a Hebrew word never ends in these forms: "האשמ"
const NOT_WORDS = new Set(["הה", "וו", "הו"]);
// w is s with one letter more, and that letter is a slip: doubled (not ו or י, the letters of full spelling), or a letter that is not
// a vowel letter (א is allowed: "מסאר"); never at the head, where letters of use stand
function extraOf(w, s) {
  for (let i = 1; i < w.length; i++) {
    if (w.slice(0, i) + w.slice(i + 1) !== s) continue;
    const c = w[i], dbl = w[i - 1] === c || w[i + 1] === c;
    if (/[וי]/.test(c)) continue;
    if (dbl || !/[ה]/.test(c)) return true;
  }
  return false;
}

// a dictionary with a fast lookup of the words one letter away (by length)
function makeDict(list) {
  const set = new Set(list.map(fin));
  // an extra letter (the common slip in copying: "התתירו", "לחזכרון", "מסאר", "והמטיבב"): taking one letter out leaves a word.
  // A doubled letter counts always; a single ו or י only when doubled, since they are the vowels of full spelling ("רופא" → "רפא")
  const extra = (w) => { for (let i = 0; i < w.length; i++) { const c = w[i], dbl = w[i - 1] === c || w[i + 1] === c;
    // default: a doubled letter only (LOOSE=1: any extra letter but a single ו or י)
    if (process.env.LOOSE ? (!dbl && /[וי]/.test(c)) : !dbl) continue;
    const s = w.slice(0, i) + w.slice(i + 1); if (s.length >= 2 && set.has(s)) return s; } return null; };
  return { has: (w) => set.has(w), extra, size: set.size };
}

// the check, as it would run in ai/index.ts: answer, what was read, the dictionary →
//   replace: [[wrong, right]] (from the source only), flag: [word] (to the model, which may fix only these)
function check(answer, read, dict) {
  const out = { replace: [], flag: [] };
  const seen = new Set();
  const add = (kind, x) => { const k = kind + ":" + (Array.isArray(x) ? x[0] : x); if (!seen.has(k)) { seen.add(k); out[kind].push(x); } };
  let t = body(answer);
  // an HTML entity left inside a word ("המב&#;ה"): the word is joined back, and checked against the source, or flagged
  const joined = new Set();
  t = t.replace(/([א-ת]*)&#?[a-z0-9]*;([א-ת]*)/gi, (m, a, b) => { if (a || b) { joined.add(fin(a + b)); return a + b; } add("flag", m); return " "; });
  const srcRaw = words(read), srcSeq = srcRaw.map(fin), src = new Set(srcSeq), srcList = [...src].filter((w) => w.length >= 3);
  const form = new Map(); srcRaw.forEach((w) => form.set(fin(w), w));   // the word as it is written in the source, with its final letter
  const orig = (s) => form.get(s) || s;
  const srcDict = makeDict(srcSeq);
  const after = new Map();   // a word of the source → the words that follow it there
  for (let i = 0; i + 1 < srcSeq.length; i++) { if (!after.has(srcSeq[i])) after.set(srcSeq[i], new Set()); after.get(srcSeq[i]).add(srcSeq[i + 1]); }
  const known = (w) => { if (src.has(w) || dict.has(w)) return true; const m = w.match(PRE); return !!(m && w.length - m[0].length >= 2 && (src.has(w.slice(m[0].length)) || dict.has(w.slice(m[0].length)))); };
  const nearSrc = (w, max) => { let best = null, bd = 9; for (const s of srcList) { const d = lev(w, s, max); if (d < bd) { bd = d; best = s; } if (bd === 1) break; } return bd <= max ? best : null; };
  const seq = (t.match(WORD) || []);
  for (let i = 0; i < seq.length; i++) {
    const w0 = seq[i], w = fin(w0);
    if (/[״"'׳]/.test(w0)) continue;
    if (NOT_WORDS.has(w0)) { add("flag", w0); continue; }
    if (w.length < 3) continue;
    // 1. a joined word, or a word that ends in a non-final letter ("האשמ", "החמצ"): from the source if close, otherwise flagged
    //    the source word must be the same word with its final letter ("החמצ"), the whole of a cut word ("האשמ" → "האשמורה", one such
    //    word only), or, for a joined word, one letter away ("המבה" → "המבעה"). Never just the nearest ("האשמ" is not "האדם")
    if (joined.has(w) || NONFINAL_END.test(w0)) {
      const cut = srcList.filter((s) => s.length > w.length && s.startsWith(w));
      const s = src.has(w) ? w : cut.length === 1 ? cut[0] : joined.has(w) ? srcList.find((s) => lev(w, s, 1) === 1) : null;
      s ? add("replace", [w0, orig(s)]) : add("flag", w0); continue;
    }
    if (src.has(w)) continue;
    // 2. the context of the source, on both sides: the words before and after it are there around a word one letter away, of the
    //    same length ("את שמש בערבית" → "את שמע בערבית"). One side is not enough: "החמץ באור ליד" is not "החמץ לאור הנר"
    const prev = i > 0 ? fin(seq[i - 1]) : null, next = i + 1 < seq.length ? fin(seq[i + 1]) : null;
    const nexts = prev && next && after.get(prev);
    if (nexts) { const s = [...nexts].find((s) => s.length === w.length && lev(w, s, 1) === 1 && after.get(s)?.has(next)); if (s) { add("replace", [w0, orig(s)]); continue; } }
    if (known(w)) continue;
    // 3. the word of the source with one letter more: the copy went wrong ("התתירו" → "התירו", "ניטלינן" → "ניטלין").
    //    Not a letter of use at its head ("הסובלים" is "סובלים" with ה), and not a single ו or י (full spelling: "בתפילה", "בתפלה")
    const s = srcList.find((s) => s.length === w.length - 1 && extraOf(w, s));
    if (s) { add("replace", [w0, orig(s)]); continue; }
    // 4. not in the source, not in the dictionary: to the model only when it looks like a word with an extra letter
    const m = w.match(PRE), core = m && w.length - m[0].length >= 3 ? w.slice(m[0].length) : null;
    // with no dictionary (round 3, ט.1), the words of what was read stand in for it
    if (dict.extra(w) || (core && dict.extra(core)) || srcDict.extra(w) || (core && srcDict.extra(core))) add("flag", w0);
  }
  return out;
}
// a run of words presented as the source (inside ״ ״, or after ״כתוב:״ / ״שנינו:״ / ״כתב:״), set beside the closest run in what was read.
// A small difference with no explanation is a slip of copying: the run is given back in the source's own words. A larger one goes to
// the model with the source's words beside it. A name or a place (רבי…, דף, פרק, סימן, a number) is never changed: then only flagged
const QUOTE_LEAD = /(?:כתוב|כתב|שנינו|תנן|תניא|אמרו|נאמר|לשונו)\s*:\s*([^.\n;״]{6,160})|(?<![א-ת])״([^״\n]{6,160})״(?![א-ת])/g;   // ״ of an acronym (י״א) is not a quote
const QUOTE_SOFT = /(?:כתוב|כתב|נאמר|מבואר|שנינו)\s+ש([^.\n;,]{6,160})/g;
const PROTECT =/^(?:רבי|ר׳|רב|הרב|רבן|דף|פרק|סימן|סעיף|הלכה|משנה|עמוד|ע״[אב]|[א-ת]{1,3}[״'׳][א-ת]?|\d+)$/;
function alignSegments(answer, read, opt = {}) {
  const REPLACE = opt.replace ?? 0.3, FLAG = opt.flag ?? 0.5, SOFT = opt.soft ?? 0.25;   // "כתוב ש…" is a telling: flagged only when nearly a copy
  const raw = words(read), norm = raw.map(fin);
  const out = [];
  if (raw.length < 3) return out;
  const flat = (a) => a.join(" ");
  const b = String(body(answer)).replace(/\s*\((?:לא בדקתי|לא מאומת)\)/g, "");
  const runs = [...[...b.matchAll(QUOTE_LEAD)].map((m) => [(m[1] || m[2]), true]), ...[...b.matchAll(QUOTE_SOFT)].map((m) => [m[1], false])];
  for (const [segRaw, quoted] of runs) {
    const seg = segRaw.replace(/\([^)]*\)/g, " ").trim(), aw = words(seg);
    if (aw.length < 2) continue;
    const an = aw.map(fin), A = flat(an);
    if (flat(norm).includes(A)) continue;   // the run is in the source as it is
    let best = null;
    for (let L = Math.max(2, an.length - 2); L <= an.length + 2; L++)
      for (let i = 0; i + L <= norm.length; i++) {
        const B = flat(norm.slice(i, i + L));
        if (Math.abs(B.length - A.length) > A.length * FLAG) continue;
        const d = lev(A, B, Math.ceil(A.length * FLAG)), r = d / A.length;
        // the closest; on a tie, the run of the same length (no word added at its end: "…עד חצות רבן")
        if (!best || r < best.r || (r === best.r && Math.abs(L - an.length) < Math.abs(best.L - an.length))) best = { r, i, L };
      }
    if (!best || best.r > (quoted ? FLAG : SOFT)) continue;
    const srcRun = raw.slice(best.i, best.i + best.L);
    // what changes, word by word: a protected word that is not in the source run blocks the replacing
    const touched = aw.filter((w) => !srcRun.map(fin).includes(fin(w)));
    const blocked = touched.some((w) => PROTECT.test(w));
    // a telling ("כתוב ש…") that differs from the source only by words that join ("הם", "של", "כי") is the answer's own phrasing: no flag
    if (!quoted && touched.every((w) => /^(?:ו?(?:הם|הן|הוא|היא|זה|זו|של|כי|את|עם|על|אל|גם|רק|כל|אשר|ש|ה|ו|ב|ל|כ|מ)|.{1,2})$/.test(w))) continue;
    // only a quote is given back in the source's words; "כתוב ש…" is the answer's own telling, and only flagged
    out.push({ from: seg, to: flat(srcRun), ratio: +best.r.toFixed(2), action: quoted && best.r <= REPLACE && !blocked ? "replace" : "flag" });
  }
  return out;
}
// numbers in Hebrew: words ("ארבעה עשר", "שלוש", "לארבעה"), letters ("י״ד", "ג׳", "קפ״ח") and digits → values
const UNITS = { "אחד": 1, "אחת": 1, "שנים": 2, "שניים": 2, "שתים": 2, "שתיים": 2, "שני": 2, "שתי": 2, "שלשה": 3, "שלושה": 3, "שלש": 3, "שלוש": 3, "שלשת": 3, "שלושת": 3,
  "ארבעה": 4, "ארבע": 4, "ארבעת": 4, "חמשה": 5, "חמישה": 5, "חמש": 5, "חמשת": 5, "חמישת": 5, "ששה": 6, "שישה": 6, "שש": 6, "ששת": 6, "שבעה": 7, "שבע": 7, "שבעת": 7,
  "שמונה": 8, "שמנה": 8, "שמונת": 8, "תשעה": 9, "תשע": 9, "תשעת": 9, "עשרה": 10, "עשר": 10, "עשרת": 10 };
const TENS = { "עשרים": 20, "שלשים": 30, "שלושים": 30, "ארבעים": 40, "חמשים": 50, "חמישים": 50, "ששים": 60, "שישים": 60, "שבעים": 70, "שמונים": 80, "תשעים": 90, "מאה": 100 };
const GEM = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ך: 20, ל: 30, מ: 40, ם: 40, נ: 50, ן: 50, ס: 60, ע: 70, פ: 80, ף: 80, צ: 90, ץ: 90, ק: 100, ר: 200, ש: 300, ת: 400 };
const numWord = (w) => { if (UNITS[w] || TENS[w]) return UNITS[w] || TENS[w]; const m = w.match(/^(?:ו|ב|ל|מ|כ|ה|ש|וב|ול|ומ|וה|בה|לה|מה|שב|של)(.+)$/); return m ? (UNITS[m[1]] || TENS[m[1]] || 0) : 0; };
// letters as a number only in the order of a number (hundreds, tens, units, with ט״ו and ט״ז): never an acronym like רש״י
const gem = (t) => { const l = t.replace(/[״"'׳]/g, ""); if (!/[״"'׳]/.test(t) || l.length > 4) return 0; const v = [...l].map((c) => GEM[c] || 0);
  if (v.some((x) => !x)) return 0; if (!/^(?:טו|טז)$/.test(l)) for (let i = 1; i < v.length; i++) if (v[i] >= v[i - 1]) return 0; return v.reduce((a, b) => a + b, 0); };
function numbers(text) {
  const toks = clean(text).replace(/[,.:;()]/g, " ").split(/\s+/).filter(Boolean), out = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (/^\d+$/.test(t)) { out.push(+t); continue; }
    const g = gem(t.replace(/^[והבלמכש](?=[א-ת][״"'׳]|[א-ת]{2}[״"'׳])/, "")); if (g) { out.push(g); continue; }
    const u = numWord(t); if (!u) continue;
    // "ארבעה עשר", "ארבע עשרה": a unit and then ten
    const nx = toks[i + 1]; if (u < 10 && nx && /^(?:עשר|עשרה)$/.test(nx)) { out.push(10 + u); i++; continue; }
    out.push(u);
  }
  return out;
}
// a number told in the answer's own words ("כתוב ש…", or a quote), where the parallel passage of the source has another number:
// a slip of content, not of language ("באור ליד עשרה" for "אור לארבעה עשר"). Flagged and sent back; never replaced. A number with no
// other number beside it in the source is never flagged (the source may say it in other words: "ג׳ שעות", "י״ד")
function numberConflicts(answer, read) {
  const raw = words(read), norm = raw.map(fin), out = [];
  if (raw.length < 3) return out;
  const b = String(body(answer)).replace(/\s*\((?:לא בדקתי|לא מאומת)\)/g, "");
  const runs = [...[...b.matchAll(QUOTE_LEAD)].map((m) => m[1] || m[2]), ...[...b.matchAll(QUOTE_SOFT)].map((m) => m[1])];
  for (const seg of runs) {
    const aw = words(seg), A = aw.map(fin).join(" "), mine = numbers(seg);
    if (!mine.length || aw.length < 2) continue;
    let best = null;
    for (let L = Math.max(2, aw.length - 2); L <= aw.length + 2; L++) for (let i = 0; i + L <= norm.length; i++) {
      const B = norm.slice(i, i + L).join(" "); if (Math.abs(B.length - A.length) > A.length * 0.6) continue;
      const r = lev(A, B, Math.ceil(A.length * 0.6)) / A.length; if (!best || r < best.r) best = { r, i, L };
    }
    if (!best || best.r > 0.6) continue;   // no parallel passage in the source
    // the passage, and eight words on each side of it: the number may stand just before ("אור לארבעה עשר, בודקין…")
    const around = raw.slice(Math.max(0, best.i - 8), best.i + best.L + 8).join(" "), theirs = numbers(around);
    for (const n of mine) if (!theirs.includes(n) && theirs.some((m) => m !== n)) out.push({ from: seg.trim(), number: n, source: theirs, around });
  }
  return out;
}
module.exports = { check, makeDict, alignSegments, numbers, numberConflicts };

async function sefaria(ref) {
  if (cache[ref] === "∅") return "";   // known to fail: not asked again
  if (cache[ref]) return cache[ref];
  for (let k = 0; k < 2; k++) {
    try { const j = await (await fetch("https://www.sefaria.org/api/v3/texts/" + encodeURIComponent(ref).replace(/%3A/g, ":") + "?version=hebrew", { signal: AbortSignal.timeout(30000) })).json();
      const t = JSON.stringify(j.versions?.[0]?.text || ""); if (t.length > 2) return (cache[ref] = t); } catch {}
    await new Promise((r) => setTimeout(r, 1500));
  }
  cache[ref] = "∅";
  return "";
}
const refsOf = (a) => (String(a).match(/sefaria\.org\/([^)\s]+)/g) || []).map((u) => u.replace(/^sefaria\.org\//, ""));
const hit = (w, t) => fin(w) === fin(t) || (fin(w).endsWith(fin(t)) && PRE.test(fin(w).slice(0, w.length - t.length)) && w.length - t.length <= 2);

if (require.main === module) (async () => {
  // DICT_FILE= another dictionary, DICT=none: none (the measure of a small dictionary for round 3)
  let list = process.env.DICT === "none" ? [] : fs.readFileSync(path.join(__dirname, process.env.DICT_FILE || "מילון-מילים.txt"), "utf8").split("\n").filter(Boolean);
  const dict = makeDict(list);
  console.log("מילון: " + dict.size + " מילים");
  const times = [];
  const run = (a, r) => { const t0 = process.hrtime.bigint(); const c = check(a, r, dict); times.push(Number(process.hrtime.bigint() - t0) / 1e6); return c; };

  // (א) the 55 answers
  const TRUTH = ["לחזכרון", "יוורה", "נייני", "כנה", "הוחלן", "ההחזיקה", "התתירו", "מסאר"];
  const sets = [["סבב 0", require(path.join(TMP, "סריקת-איכות-אחרי-סבב.json"))], ["סבב 1", require("./תוצאות-גולמי.json")]];
  let n = 0; const caught = new Set(), other = [], repl = [];
  for (const [name, set] of sets) for (const x of Object.values(set)) {
    if (!x.answer || /^לא הצלחתי/.test(x.answer)) continue; n++;
    let read = ""; for (const r of refsOf(x.answer)) read += " " + await sefaria(r);
    const c = run(x.answer, read);
    for (const w of [...c.flag, ...c.replace.map((p) => p[0])]) { const tt = TRUTH.find((t) => hit(w, t)); tt ? caught.add(tt) : other.push(name + " #" + x.n + ": " + w); }
    for (const [w, r] of c.replace) repl.push(name + " #" + x.n + ": " + w + " → " + r);
  }
  console.log("(א) " + n + " תשובות: נתפסו " + caught.size + "/8 (" + TRUTH.filter((t) => !caught.has(t)).join(", ") + " חסרים) · סימונים אחרים: " + other.length + " (" + (other.length / n).toFixed(2) + " לתשובה)");
  console.log("    האחרים: " + other.join(" | "));
  console.log("    החלפות: " + (repl.join(" | ") || "אין"));

  // (ב) 9 new garbles, from the other fields: the real answers, with the source they quote
  const NEW = require(path.join(TMP, "לשון-מבחן-חדש.json"));
  const SRC = { "קריאת שמש": ["Mishnah_Berakhot.1.1"], "האשמ": ["Mishnah_Berakhot.1.1"], "באור ליד עשרה": ["Mishnah_Pesachim.1.1"], "המב&#;ה": ["Mishnah_Bava_Kamma.1.1"], "הה הלכה": ["Eruvin.13b"] };
  const BAD = { "קריאת שמש": ["שמש"], "האשמ": ["האשמ"], "באור ליד עשרה": ["ליד", "עשרה", "באור"], "הבבריאה": ["הבבריאה"], "מן הברכת": ["הברכת"], "הה הלכה": ["הה"], "כאובדים": ["כאובדים"], "ששס דעירובין": ["ששס"], "המב&#;ה": ["המב&#;ה", "המבה"] };
  let got = 0; const lines = [];
  for (const [p, x] of Object.entries(NEW)) {
    let read = ""; for (const r of [...refsOf(x.answer), ...(SRC[p] || [])]) read += " " + await sefaria(r);
    const c = run(x.answer, read);
    const all = [...c.flag, ...c.replace.map((q) => q[0])];
    const ok = all.some((w) => BAD[p].some((b) => hit(w, b) || w.includes(b)));
    got += ok; const r = c.replace.find((q) => BAD[p].some((b) => hit(q[0], b) || q[0].includes(b)));
    lines.push((ok ? "✓ " : "✗ ") + p + (r ? " → הוחלף ב״" + r[1] + "״" : ok ? " → סומן" : "") + " · בתשובה סומנו עוד " + (all.length - (ok ? 1 : 0)));
  }
  console.log("(ב) שיבושים חדשים: " + got + "/9\n    " + lines.join("\n    "));

  // (ג) 5 cases from the real text of Sefaria: a garbled answer and what was read; the right word must come back, and nothing else change
  const CASES = [
    ["Shabbat.122b", "במשנה כתוב: ״כל הכלים ניטלינן בשבת, ודלתותיהן עמהן״.", "ניטלינן", "ניטלין"],
    ["Mishnah_Berakhot.1.1", "במשנה הראשונה בברכות: ״מאימתי קורין את שמש בערבית״.", "שמש", "שמע"],
    ["Mishnah_Pesachim.1.1", "בליל ארבעה עשר בודקין את החמצ לאור הנר.", "החמצ", "החמץ"],
    ["Shulchan_Arukh,_Orach_Chayim.188.7", "כתוב שם שאם נזכר קודם שהתחיל הטוב והמטיבב, אומר ברוך שנתן ראשי חדשים.", "והמטיבב", "והמטיב"],
    ["Mishnah_Bava_Kamma.1.1", "ארבעה אבות נזיקין: השור והבור והמב&#;ה וההבער.", "המבה", "והמבעה"],
  ];
  let good = 0; const cl = [];
  for (const [ref, ans, wrong, right] of CASES) {
    const c = run(ans, await sefaria(ref));
    const r = c.replace.find((q) => fin(q[0]).includes(fin(wrong).replace(/^ו/, "")) || fin(wrong).includes(fin(q[0])));
    const ok = r && (fin(r[1]) === fin(right) || fin(r[1]) === fin(right).replace(/^ו/, ""));
    const extra = c.replace.length - (r ? 1 : 0) + c.flag.length;
    good += ok && !extra ? 1 : 0;
    cl.push((ok && !extra ? "✓ " : "✗ ") + ref + ": " + wrong + " → " + (r ? r[1] : "לא הוחלף") + (extra ? " · עוד " + extra + " שינויים או סימונים: " + JSON.stringify(c) : ""));
  }
  console.log("(ג) מקרי ספריא: " + good + "/5\n    " + cl.join("\n    "));

  // (ד) time
  times.sort((a, b) => a - b);
  console.log("(ד) זמן הקוד לתשובה: חציון " + times[Math.floor(times.length / 2)].toFixed(1) + " מ״ש, מרבי " + times[times.length - 1].toFixed(1) + " מ״ש (" + times.length + " תשובות). טעינת המילון לא כלולה.");
  fs.writeFileSync(CACHE, JSON.stringify(cache));
  process.exit(0);
})();
