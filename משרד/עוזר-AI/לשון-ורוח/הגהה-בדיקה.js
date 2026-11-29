// לשון ורוח (30.11): בדיקת השמירה בקוד של ״הגהה״ (applyProof), בלי מודל: פלט מודל מדומה, טוב ורע.
// node משרד\זמני\לשון-הגהה-בדיקה.js
function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
const ACR = { "רשי": "רש״י", "רמבם": "רמב״ם", "רמבן": "רמב״ן", "מהרל": "מהר״ל", "משנב": "משנ״ב", "חזל": "חז״ל", "רזל": "רז״ל", "בעשט": "בעש״ט", "רשבא": "רשב״א", "ריטבא": "ריטב״א", "גרא": "גר״א", "ראבד": "ראב״ד" };
const H = "א-ת";
const fin = (c) => ({ "ך": "כ", "ם": "מ", "ן": "נ", "ף": "פ", "ץ": "צ" })[c] || c;
function applyProof(text, fixes, mat) {
  const readF = String(mat || "").replace(/[֑-ׇ]/g, "");
  let out = String(text || ""), n = 0;
  // 1. בקוד: ראשי תיבות בלי גרשיים, רק בגוף (לא בשורות המקורות והקישורים)
  out = out.split("\n").map((l) => /^(?:מה שקראתי:|•\s*\[)/.test(l.trim()) ? l : l.replace(new RegExp("(?<![" + H + "״\"'׳])([הובלכמש]?)(" + Object.keys(ACR).join("|") + ")(?![" + H + "״\"'׳])", "g"), (m, p, a) => p + ACR[a])).join("\n");
  // 2. מה שהמודל מצא: רק מילה שלמה, מחוץ למירכאות, שאינה במה שנקרא, ושינוי של עד 2 אותיות
  for (const f of (fixes || []).slice(0, 6)) {
    const w = String(f.wrong || "").trim(), r = String(f.right || "").trim();
    if (!w || !r || w === r || /\s/.test(w) || r.split(/\s+/).length > 2 || lev(w, r) > 2 || (!/d/.test(w) && (fin(w[0]) !== fin(r[0]) || fin(w.slice(-1)) !== fin(r.slice(-1)))) || readF.includes(w)) continue;
    const re = new RegExp("(?<![" + H + "])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![" + H + "])");
    const lines = out.split("\n"); let done = false;
    out = lines.map((l) => { if (done || /^(?:מה שקראתי:|•\s*\[)/.test(l.trim())) return l;
      // מחוץ ל״…״ בלבד
      // and not in a name: the two words after רבי, הרב, בן, בעל
      const parts = l.split(/(״[^״]*״|(?:רבי|הרב|רב|ר׳|בן|בעל|מהר״?ר)\s+[א-ת]+(?:\s+[א-ת]+)?)/);
      return parts.map((p) => !done && !/^(?:״|(?:רבי|הרב|רב|ר׳|בן|בעל|מהר״?ר)\s)/.test(p) && re.test(p) ? (done = true, p.replace(re, r)) : p).join("");
    }).join("\n");
    if (done) n++;
  }
  return { text: out, n };
}
module.exports = { applyProof };
if (require.main === module) {
  const cases = [
    ["תיקון טוב", "יש בזה שני כ1ליים חשובים.", [{ wrong: "כ1ליים", right: "כללים" }], "", "יש בזה שני כללים חשובים."],
    ["תיקון טוב", "הוא המתטיב עם הבריות.", [{ wrong: "המתטיב", right: "המיטיב" }], "", "הוא המיטיב עם הבריות."],
    ["תיקון טוב", "כך כתב לחזכרון בלבד.", [{ wrong: "לחזכרון", right: "לזכרון" }], "", "כך כתב לזכרון בלבד."],
    ["גרשיים בקוד", "כתב המהרל בספרו, וכן רשי.", [], "", "כתב המהר״ל בספרו, וכן רש״י."],
    ["לא נוגע בציטוט", "כתוב: ״התתירו הכל הכלים״.", [{ wrong: "התתירו", right: "הותרו" }], "", "כתוב: ״התתירו הכל הכלים״."],
    ["לא נוגע במה שבמקור", "כמו שכתב בעל הסולם: מסאר.", [{ wrong: "מסאר", right: "מסר" }], "חוץ מן מסאר הגדול", "כמו שכתב בעל הסולם: מסאר."],
    ["לא משכתב סגנון", "זה עניין נשגב מאוד.", [{ wrong: "נשגב", right: "חשוב" }], "", "זה עניין נשגב מאוד."],
    ["לא משנה שם", "כתב רבי יונתן אייבשיץ.", [{ wrong: "אייבשיץ", right: "אייבשוץ" }], "", "כתב רבי יונתן אייבשיץ."],
    ["לא משנה שם", "כתב הרב פראנק.", [{ wrong: "פראנק", right: "פרנק" }], "", "כתב הרב פראנק."],
    ["לא נוגע בשורת מקור", "תשובה.\n\nמה שקראתי:\n• [ספריא: רשי על בראשית](x)", [], "", "תשובה.\n\nמה שקראתי:\n• [ספריא: רשי על בראשית](x)"],
  ];
  let ok = 0;
  for (const [name, t, fx, mat, want] of cases) { const got = applyProof(t, fx, mat).text; const pass = got === want; ok += pass;
    console.log((pass ? "✓ " : "✗ ") + name + (pass ? "" : "  קיבלתי: " + got)); }
  console.log(ok + "/" + cases.length);
}
