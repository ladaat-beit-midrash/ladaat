// ---------- ״מקורות וקישורים״: הצעת קוד למשלב (בודק ג, סבבים 0–1, 30.11). לשים ליד conceptRead ב-site/functions/ai/index.ts ----------
// One pass over every answer that ends with "מה שקראתי:" (all paths), right before selfCheck, with mat (what was read):
// 1. a place named in the body (in parentheses) that has no link of its own:
//    - same book as one link, and the claim beside it is in that source's own words (its quote, or most of its words, in mat): the place
//      becomes that link's name. Never a silent swap: only what the source itself says
//    - anything else: the place leaves the text, and the sentence is marked "(לא בדקתי)" (בודק ג, 1)
// 2. the list keeps only the links the body names (none named: the first only). Every place the body names keeps its link, even past 4:
//    a place that was read is never marked "(לא בדקתי)"; "up to 4" is the prompt's rule (2 for each claim), and the checker counts it
// 3. a practical question: שולחן ערוך and משנה ברורה first
// Pure code, no model, no network.
const SRC_BOOK_RANK = [/^שולחן ערוך/, /^משנה ברורה/, /^ביאור הלכה/, /^משנה תורה/, /^טור/];
const srcNorm = (s: string) => String(s || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳,.:()\-–]/g, " ").replace(/\s+/g, " ").trim();
// the book's name without the place's numbers, by whole words: only a trailing run of short tokens with at least one mark (׳ ״ " ' :) is a
// number ("אור פנימי טז:ב:א" → "אור פנימי", "שבת קכ״ב ב" → "שבת"); "תורה אור", "שבת" and "בבא מציעא" stay as they are
function srcBook(raw: string): string {
  const tok = String(raw || "").replace(/[,()]/g, " ").trim().split(/\s+/).filter(Boolean);
  // the trailing run of short tokens; the number starts at its first marked token ("בבא מציעא נ״ט ב" → from "נ״ט"; "תורה אור א׳" → from "א׳")
  let i = tok.length;
  while (i > 0 && /^[א-ת׳'״":\-–]{1,12}$/.test(tok[i - 1]) && tok[i - 1].replace(/[^א-ת]/g, "").length <= 4) i--;
  const first = tok.slice(i).findIndex((x) => /[׳'״":]/.test(x));
  return srcNorm((first < 0 ? tok : tok.slice(0, i + first)).join(" "));
}
const SRC_REF = /[׳'״":]|(?:^|\s)(?:דף|סימן|סעיף|פרק|הלכה)\s/;
function fixSources(text: string, mat = "", halacha = false): string {
  const t = String(text || ""), at = t.lastIndexOf("\nמה שקראתי:");
  if (at < 0) return t;
  let body = t.slice(0, at).replace(/\s+$/, "");
  const lines = t.slice(at + "\nמה שקראתי:".length).split("\n").map((l) => l.trim()).filter((l) => /^•\s*\[/.test(l));
  if (!lines.length) return t;
  const links = lines.map((l) => {
    const label = ((l.match(/^•\s*\[([^\]]+)\]/) || [])[1] || "").replace(/^(?:ספריא|אוצריא):\s*/, "");
    return { line: l, label, n: srcNorm(label), book: srcBook(label) };
  });
  const flat = (s: string) => srcNorm(s).replace(/(?<=[א-ת])יי(?=[א-ת])/g, "י").replace(/(?<=[א-ת])וו(?=[א-ת])/g, "ו");
  // what was read for one link: its block in mat ("מקום: <name>" or "[ספריא: <name>]"), up to the next one
  const segOf = (k: any) => {
    const m = String(mat || ""), i = [m.indexOf("מקום: " + k.label), m.indexOf(k.label)].find((x) => x >= 0);
    return i == null || i < 0 ? "" : m.slice(i, i + 4000).split(/\n\n(?=מקום: |\[)/)[0];
  };
  // the claim beside a place is in the source: its quote ״…״, or 60% of its own words (three letters and more)
  const inSource = (sentence: string, seg: string) => {
    if (!seg) return false;
    const fs = flat(seg), q = sentence.match(/״([^״]{6,})״/);
    if (q) return fs.includes(flat(q[1]));
    const w = flat(sentence.replace(/\([^()]*\)/g, " ")).split(" ").filter((x) => x.length >= 3);
    return w.length >= 3 && w.filter((x) => fs.includes(x)).length / w.length >= 0.6;
  };
  // 1. places in the body
  body = body.replace(/\(([^()]{2,90})\)/g, (all, p, off) => {
    if (!SRC_REF.test(p) || /לא בדקתי|לא מאומת/.test(p)) return all;
    const np = srcNorm(p);
    if (links.some((k) => k.n.includes(np) || np.startsWith(k.n))) return all;   // its own link (the name, or its end: "ט״ז:ב׳:א׳")
    const sentence = body.slice(Math.max(0, body.lastIndexOf(".", off) + 1), (body.indexOf(".", off) + 1 || body.length));
    const pb = srcBook(p);
    const same = pb.length > 2 ? links.filter((k) => (" " + k.book + " ").includes(" " + pb + " ")) : [];
    const ok = same.filter((k) => inSource(sentence, segOf(k)));
    if (ok.length === 1) return "(" + ok[0].label + ")";
    return "(לא בדקתי)";   // the place leaves, and the claim it stood beside is marked there
  });
  body = body.replace(/(?:\s*\(לא בדקתי\)){2,}/g, " (לא בדקתי)").replace(/\s+([,.:;])/g, "$1").replace(/\s{2,}/g, " ");
  // 2. only what the body names
  const named = [...body.matchAll(/\(([^()]{2,90})\)/g)].map((m) => srcNorm(m[1])).filter((p) => p.length > 1);
  const nb = srcNorm(body);
  let kept = links.filter((k) => k.n && (nb.includes(k.n) || named.some((p) => k.n.includes(p) || p.startsWith(k.n))));
  if (!kept.length) kept = links.slice(0, 1);
  // 3. a practical question: the code first
  if (halacha) {
    const r = (k: any) => { const i = SRC_BOOK_RANK.findIndex((re) => re.test(k.label)); return i < 0 ? 99 : i; };
    kept = [...kept].sort((a, b) => r(a) - r(b));
  }
  return body + "\n\nמה שקראתי:\n" + kept.map((k) => k.line).join("\n");
}
// use (one line, in the handler, after the answer text is final and before selfCheck):
//   if (a?.text && /\nמה שקראתי:/.test(a.text)) a = { ...a, text: fixSources(a.text, readMat, HALACHA_ASK.test(mineText)) };
// HALACHA_ASK: /(?:מה\s+הדין|מותר|אסור|צריך\s+ל|חייב|שכחתי|מה\s+עושים)/

// ---------- conceptRead: a source of a topic page also needs a key word of the question (בודק ג, 5: "מקור שאין בו מונח המפתח לא נכנס") ----------
// in conceptRead, instead of   if (x?.topic === true) return true;
//   if (x?.topic === true) return core.some((w) => plain(String(x?.text || "")).includes(w.slice(0, 4)));   // the stem, first 4 letters
