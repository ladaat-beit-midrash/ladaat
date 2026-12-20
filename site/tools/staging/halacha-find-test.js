// בדיקת שלב מציאת הסעיף של halachaAnswer (ספרינט 20.12): ניתוב + קריאה מספריא האמיתית + בדיקת ״סעיף של מקרה אחר״ (לפני ואחרי התיקון).
// הרצה: node site/tools/staging/halacha-find-test.js   (הלוגיקה הטהורה מועתקת מ-site/functions/ai/index.ts)
const fs = require("fs"), path = require("path");
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../משרד/עוזר-AI/הלכה/הלכה-ניתוב.json"), "utf8")).rules;
const plainH = (s) => String(s || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "");
const flat = (s) => plainH(s).replace(/[^א-ת ]/g, " ").replace(/\s+/g, " ").trim();
const FAMILIES = [[["שחרית", "בבוקר", "הבוקר"], ["ערבית", "בלילה", "לילה"], ["מנחה"], ["מוסף"]], [["שבת", "בשבת"], ["ראש חודש", "ר״ח", "רח"], ["יום טוב", "יו״ט", "יוט"], ["חנוכה"], ["פורים"], ["תשעה באב"]], [["ברכת המזון", "בהמ״ז", "בהמז", "הטוב והמטיב"], ["תפלה", "שמונה עשרה", "עמידה"]]];
const wordIn = (str, w) => new RegExp("(?:^|\\s)[ובלהמש]{0,2}" + plainH(w) + "(?=\\s|$)").test(str);
const TOPICS = [[/(?=.*(?:בשמים|בשם(?!\S)))(?=.*(?:מוצאי\s+שבת|הבדלה))/, "אוח:297:1"]];
function route(q) {
  const tp = plainH(q).replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " "); const tt = TOPICS.find(([re]) => re.test(tp))?.[1];
  return routeRules(q) || tt || null;
}
function routeRules(q, RS = rules) {
  const t = String(q).replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  let best = null, tie = false;
  for (const r of RS) { let ok = false; try { ok = r.all.every((x) => new RegExp(x).test(t)) && !(r.not || []).some((x) => new RegExp(x).test(t)); } catch {} if (!ok) continue; const n = r.all.length; if (!best || n > best.n) { best = { n, place: r.place }; tie = false; } else if (n === best.n && r.place !== best.place) tie = true; }
  return best && !tie ? best.place : null;
}
const PART = { "אוח": "Orach_Chayim", "יוד": "Yoreh_De'ah", "חומ": "Choshen_Mishpat" };
const CACHE = path.join(__dirname, "halacha-find-cache.json"); let DISK = {}; try { DISK = JSON.parse(fs.readFileSync(CACHE, "utf8")); } catch {}
async function sif(place) { if (DISK[place]) return DISK[place]; const t = await sif0(place); if (t) { DISK[place] = t; try { fs.writeFileSync(CACHE, JSON.stringify(DISK)); } catch {} } return t; }
async function sif0(place, tries = 4) { for (let i = 0; i < tries; i++) { const t = await sif1(place).catch(() => ""); if (t) return t; await new Promise((r) => setTimeout(r, 800 * (i + 1))); } return ""; }
async function sif1(place) { const [p, a, b] = place.split(":"); const r = await fetch("https://www.sefaria.org/api/v3/texts/Shulchan_Arukh,_" + PART[p] + "_" + a + ":" + b + "?version=hebrew"); const j = await r.json(); let t = j?.versions?.[0]?.text || ""; if (Array.isArray(t)) t = t.flat(3).join(" "); return flat(String(t).replace(/<[^>]+>/g, " ")); }
async function search(words) {
  const r = await fetch("https://www.sefaria.org/api/search-wrapper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: words, type: "text", field: "naive_lemmatizer", size: 24, slop: 10, source_proj: true, filters: ["Halakhah/Shulchan Arukh/Shulchan Arukh, Orach Chayim"], filter_fields: ["path"] }) });
  const j = await r.json(); return (j?.hits?.hits || []).map((x) => x._source?.ref).filter(Boolean).slice(0, 8);
}
function otherOld(opening, askedF, qq) { return FAMILIES.flat().flat().find((w) => wordIn(opening, w) && !wordIn(askedF, w) && !wordIn(qq, w)); }
// the helper itself, cut from index.ts between its markers (so the test runs the code that ships)
const src = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
const otherCaseWord = new Function(src.slice(src.indexOf("// HAL_OPEN_BEGIN"), src.indexOf("// HAL_OPEN_END")) + "\nreturn otherCaseWord;")();
const otherNew = (op, a, qq) => otherCaseWord(op, a, qq, FAMILIES);
// הציטוט הטוב: מקטע של 5 מילים מהסעיף אחרי המילה ה-3 (כמו שהמודל מצטט); עובר אם יש מקטע שלא נפסל
function survives(st, asked, fn) { const askedF = flat(asked), w = st.split(" "); for (let i = 3; i + 5 <= w.length; i += 3) { const qq = w.slice(i, i + 5).join(" "), pos = st.indexOf(qq); if (pos < 15) return true; if (!fn(st.slice(0, Math.min(pos, 80)), askedF, qq)) return true; } return false; }
const CASES = [
  ["מה הדין במי ששכח יעלה ויבוא בברכת המזון בראש חודש?", "אוח:188:7", "שכח יעלה ויבא ברכת המזון ראש חודש"],
  ["שכחתי רצה בברכת המזון בשבת, מה עושים?", "אוח:188:6", ""],
  ["שכחתי על הניסים בחנוכה, מה הדין?", "אוח:682:1", "על הנסים בברכת מודים"],
  ["שכחתי משיב הרוח ומוריד הגשם בתפילה", "אוח:114:5", ""],
  ["איזו ברכה מברכים על בשמים במוצאי שבת?", "אוח:297:1", ""],
  ["מאיזו שעה מותר לקרוא קריאת שמע של שחרית?", "אוח:58:1", "זמן קריאת שמע של שחרית"],
  ["מה הדין בקניית ביטקוין במסגרת השקעות?", null, "ביטקוין"],
  ["איך מכינים עוגת גבינה ביתית?", null, "עוגת גבינה"],
  ["אכלתי גבינה. מתי אפשר לאכול בשר?", "יוד:89:2", ""],
  ["אכלתי בשר, מתי אפשר לאכול חלב?", "יוד:89:1", ""],
  ["מה סדר הירושה, מי יורש ראשון?", "חומ:276:1", ""],
  ["מה אומרת הגמרא בבבא בתרא על ירושת הבנות?", null, ""],
];
(async () => {
  let ok = 0;
  for (const [q, want, sa] of CASES) {
    const place = route(q); let found = place, via = "ניתוב";
    if (!found && sa) { const hits = await search(sa).catch(() => []); const m = hits[0] && hits[0].match(/Orach Chayim (\d+):(\d+)/); if (m && want && want.startsWith("אוח:" + m[1] + ":")) { found = "אוח:" + m[1] + ":" + m[2]; via = "חיפוש"; } else if (m && !want) { found = "אוח:" + m[1] + ":" + m[2]; via = "חיפוש(לא רלוונטי)"; } }
    let pass = want ? !!found && found.startsWith(want) : !place;
    let line = (pass ? "✓ " : "✗ ") + q.slice(0, 40) + " → " + (found || "לא מצאתי") + " (" + via + ")";
    if (found && want && pass && place) { const st = await sif(place); line += " | סעיף־של־מקרה־אחר: לפני=" + (survives(st, q, otherOld) ? "עובר" : "נפסל") + " אחרי=" + (survives(st, q, otherNew) ? "עובר" : "נפסל"); if (!survives(st, q, otherNew)) pass = false; }
    if (found === "אוח:188:7") { const st = await sif(found), qq = flat("ברוך שנתן ראשי חדשים לעמו ישראל לזכרון"), op = st.slice(0, Math.min(st.indexOf(qq), 80)), a = flat(q); const o = otherOld(op, a, qq), n = otherNew(op, a, qq); line += " | הציטוט ״ברוך שנתן ראשי חדשים״: לפני=" + (o ? "נפסל (" + o + ")" : "עובר") + " אחרי=" + (n ? "נפסל (" + n + ")" : "עובר"); if (n) pass = false; }
    if (pass) ok++; console.log(line);
  }
  // the approved bank (משרד/עוזר-AI/מאגר/הלכה-מנה-*.jsonl): each question with its right sif and a quote read there; the filter must not refuse it
  const dir = path.join(__dirname, "../../../משרד/עוזר-AI/מאגר"), rows = [];
  for (const f of fs.readdirSync(dir).filter((x) => /^הלכה-מנה-\d+\.jsonl$/.test(x))) for (const l of fs.readFileSync(path.join(dir, f), "utf8").split("\n").filter(Boolean)) rows.push(JSON.parse(l));
  const PT = { "או״ח": ["אוח", "Orach_Chayim"], "יו״ד": ["יוד", "Yoreh_De'ah"], "חו״מ": ["חומ", "Choshen_Mishpat"] }, memo = {};
  let checked = 0, oldRej = 0, newRej = 0, rOk = 0, rWrong = 0, bOk = 0, bWrong = 0; const wrong = [];
  for (const r of rows) {
    const m = r.מפתח.מקום.match(/^(\S+) (\d+):(\d+)$/); if (!m || !PT[m[1]]) continue; const want = PT[m[1]][0] + ":" + m[2] + ":" + m[3], got = routeRules(r.שאלה);
    const gb = routeRules(r.שאלה, rules.slice(0, 35)); if (gb === want) bOk++; else if (gb) bWrong++;   // the first 35 rules: the table of 13.12, before sprint 2
    if (got === want) rOk++; else if (got) { rWrong++; wrong.push(r.שאלה.slice(0, 40) + " → " + got); }
    const q = flat(r.אימות?.[0]?.לשון || ""); if (q.split(" ").length < 3) continue;
    const st = memo[want] ??= await sif(want).catch(() => ""), pos = st.indexOf(q.split(" ").slice(0, 4).join(" ")); if (pos < 15) continue;
    checked++; const op = st.slice(0, Math.min(pos, 80)), a = flat(r.שאלה), qq = q.split(" ").slice(0, 8).join(" ");
    if (otherOld(op, a, qq)) oldRej++; if (otherNew(op, a, qq)) { newRej++; console.log("  נפסל: " + want + " " + otherNew(op, a, qq) + " | " + r.שאלה.slice(0, 50)); }
  }
  console.log("מאגר: " + rows.length + " שאלות; ניתוב נכון " + rOk + ", שגוי " + rWrong + " " + JSON.stringify(wrong) + " (לפני סבב 2: נכון " + bOk + ", שגוי " + bWrong + "); ציטוט נכון נבדק ב-" + checked + ": נפסל לפני " + oldRej + ", אחרי " + newRej);
  if (newRej > 5 || rWrong > 0) { console.log("✗ רגרסיה במאגר"); ok = -1; }
  console.log(ok + "/" + CASES.length); process.exit(ok === CASES.length ? 0 : 1);
})();
