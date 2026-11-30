// החוברת החודשית של ״לדעת״: מה נאמר בבית המדרש בחודש העברי שעבר, מהמקומות הפתוחים בלבד, כ-PDF בגודל A5 להדפסה (משה, 19.11.2026).
// מבנה: שער, מוטו, תוכן, מאמר החודש, סקירה לכל דיון (עד עשרה; הפנים השונות ומי אמר מה, עם ציטוטים קצרים כלשונם), ״בין הדיונים״ (הקבלות).
//
// שני שלבים:
//   1. node site\tools\booklet\build.js --pack [--month 2026-10-20] [--skip <thread_id,...>]
//      בוחר את הדיונים (מכנית: כותבים, הודעות, 💡, עומק) וכותב חבילת מקור לכותב: משרד\זמני\חוברת\מקור-<חודש>.md
//   2. הכותב (מודל או אדם) כותב משרד\זמני\חוברת\תוכן-<חודש>.md לפי המבנה שבראש חבילת המקור, ואז:
//      node site\tools\booklet\build.js --content <קובץ התוכן> [--month ...] [--out <pdf>] [--issue 1] [--html]
//      כל ציטוט («שם|ציטוט») נבדק מילה במילה מול ההודעות של אותו כותב בחודש. ציטוט אחד שלא נמצא, והחוברת לא נבנית.
// הסינון כמו digest_source: פורום פתוח, לא קבוע, לא לנשואים, לא מעגל, בלי תגית נשואים ובלי תגית סגורה, בלי הודעות AI, מחוקות או מוסתרות.
// המקור: אתר הניסיון (api.js מסרב לאתר החי), או עם --backup הגיבוי הלילי של האתר החי שעל המחשב. לחוברת שמופצת: --backup.
const fs = require("fs"), path = require("path");
const { STAGING, sql, ROOT } = require("../staging/api.js");
const { chromium } = require(path.join(ROOT, "site", "tools", "e2e", "node_modules", "playwright-core"));

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes("--" + k);
const TEST_MEMBER = "לדעת את השם";
const MAX_THREADS = 10;
const DIR = path.join(ROOT, "משרד", "זמני", "חוברת");
// ---------- החודש העברי ----------
const hebFmt = new Intl.DateTimeFormat("he-u-ca-hebrew", { timeZone: "Asia/Jerusalem", day: "numeric", month: "long", year: "numeric" });
const hebParts = (d) => { const p = Object.fromEntries(hebFmt.formatToParts(d).map((x) => [x.type, x.value])); return { day: +p.day, month: p.month.replace(/^ב/, ""), year: +p.year }; };
const dayMs = 864e5;
function monthOf(date) {           // [תחילה, סוף) של החודש העברי שבו נמצא התאריך, בחצות שעון ירושלים
  const noon = (d) => new Date(d.toISOString().slice(0, 10) + "T12:00:00+02:00");
  let a = noon(date); while (hebParts(new Date(a - dayMs)).month === hebParts(a).month) a = new Date(a - dayMs);
  let b = noon(date); while (hebParts(b).month === hebParts(a).month) b = new Date(+b + dayMs);
  const mid = (d) => new Date(d.toISOString().slice(0, 10) + "T00:00:00+02:00");
  return { from: mid(a), to: mid(b), name: hebParts(a).month, year: hebParts(a).year };
}
function gematria(n, withMarks = true) {
  const ones = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"], tens = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"], hund = ["", "ק", "ר", "ש", "ת"];
  let s = ""; n = n % 1000;
  while (n >= 400) { s += "ת"; n -= 400; }
  if (n >= 100) { s += hund[Math.floor(n / 100)]; n %= 100; }
  if (n === 15) s += "טו"; else if (n === 16) s += "טז"; else { s += tens[Math.floor(n / 10)] + ones[n % 10]; }
  if (!withMarks) return s;
  return s.length === 1 ? s + "׳" : s.slice(0, -1) + "״" + s.slice(-1);
}
const hebDate = (d) => { const p = hebParts(new Date(d)); return gematria(p.day) + " " + p.month; };

// ---------- שם ה׳: אותה המרה שהאתר מציג (godName ב-03a-state.js), כי חוברת מודפסת לא תכיל שמות ----------
const godName = (() => {
  const src = fs.readFileSync(path.join(ROOT, "site", "src", "js", "03a-state.js"), "utf8");
  const a = src.indexOf("var GN_M"), b = src.indexOf("function scopeLabel");
  if (a < 0 || b < 0) throw new Error("לא נמצאה godName ב-03a-state.js");
  return new Function("var GOD_NAME = true;\n" + src.slice(a, b) + "\nreturn godName;")();
})();

// ---------- הנתונים ----------
// --backup: מהגיבוי הלילי של האתר החי שעל המחשב (בלי גישה לאתר), במקום מאתר הניסיון, שיש בו גם נתוני בדיקה.
// אותו סינון כמו בשאילתה שלמטה, ונקראות רק הטבלאות והשדות שהיא קוראת. שדה פרטיות חסר = המקום לא נכנס.
function loadBackup(m) {
  const home = process.env.LADAAT_BACKUP_DIR || path.join(require("os").homedir(), "לדעת-גיבויים");
  const need = ["posts", "threads", "spaces", "categories", "profiles", "reactions"];
  const name = fs.readdirSync(home).filter((n) => /^\d{4}-\d\d-\d\d_/.test(n) && need.every((t) => fs.existsSync(path.join(home, n, "data", "public." + t + ".jsonl")))).sort().pop();
  if (!name) throw new Error("אין גיבוי ב-" + home);
  const table = (t) => fs.readFileSync(path.join(home, name, "data", "public." + t + ".jsonl"), "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  const cats = table("categories"), closed = new Set(cats.filter((c) => c.married_only !== false || c.restricted !== false).map((c) => c.name));
  const spaces = new Set(table("spaces").filter((x) => x.kind === "forum" && x.is_public === true && x.fixed === false && x.married_only === false && x.circle === null && x.deleted_at === null).map((x) => x.id));
  const threads = new Map(table("threads").filter((t) => t.deleted_at === null && !(t.tags || []).some((g) => closed.has(g))).map((t) => [t.id, t]));
  const names = new Map(table("profiles").map((p) => [p.id, p.name || ""]));
  const reacts = new Map();
  for (const r of table("reactions")) { const o = reacts.get(r.post_id) || {}; o[r.emoji] = (o[r.emoji] || 0) + 1; reacts.set(r.post_id, o); }
  const posts = table("posts");
  const inMonth = new Set(posts.filter((p) => { const d = new Date(p.created_at); return d >= m.from && d < m.to && spaces.has(p.space_id) && threads.has(p.thread_id); }).map((p) => p.thread_id));
  console.log("המקור: הגיבוי " + name);
  return posts.filter((p) => inMonth.has(p.thread_id) && p.deleted === false && p.hidden_at === null && String(p.text || "").trim())
    .map((p) => ({ id: p.id, thread_id: p.thread_id, title: threads.get(p.thread_id).title, tags: threads.get(p.thread_id).tags, author: names.get(p.author) || "", by_ai: p.by_ai, created_at: p.created_at, text: p.text, quote: p.quote, reacts: reacts.get(p.id) || {} }))
    .sort((a, b) => a.thread_id.localeCompare(b.thread_id) || new Date(a.created_at) - new Date(b.created_at));
}
async function load(m) {
  if (has("backup")) return loadBackup(m);
  const q = `
    with t as (
      select distinct th.id from posts po join threads th on th.id = po.thread_id join spaces sp on sp.id = po.space_id
      where po.created_at >= '${m.from.toISOString()}' and po.created_at < '${m.to.toISOString()}'
        and sp.kind = 'forum' and sp.is_public and not sp.fixed and not sp.married_only and sp.circle is null and sp.deleted_at is null
        and th.deleted_at is null and not public.tags_married(th.tags)
        and not exists (select 1 from categories c where c.restricted and c.name = any(th.tags)))
    select po.id, po.thread_id, th.title, th.tags, coalesce(pr.name, '') author, po.by_ai, po.created_at, po.text, po.quote,
      (select coalesce(jsonb_object_agg(emoji, n), '{}') from (select emoji, count(*) n from reactions r where r.post_id = po.id group by 1) z) reacts
    from posts po join threads th on th.id = po.thread_id left join profiles pr on pr.id = po.author
    where po.thread_id in (select id from t) and not po.deleted and po.hidden_at is null and length(trim(po.text)) > 0
    order by po.thread_id, po.created_at`;
  return sql(STAGING, q);
}

// ---------- הבחירה (מכנית, לא AI) ----------
const plain = (t) => t.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/\{\{([^|}]*)\|[^}]*\}\}/g, "$1")
  .replace(/\*\*|__|\|\||##|^>\s?/gm, "").replace(/@\S+/g, "").replace(/\s+/g, " ").trim();
const ideas = (p) => p.reacts["💡"] || 0;
const reactsAll = (p) => Object.values(p.reacts).reduce((a, b) => a + b, 0);
// הודעה של ממש: לא רק ״וואו״, ״?״ או קישור
const substantive = (p) => plain(p.text).length >= 60 || (ideas(p) > 0 && plain(p.text).length >= 20);
const human = (rows) => rows.filter((p) => !p.by_ai && p.author && p.author !== TEST_MEMBER);

function threads(rows) {
  const by = new Map();
  for (const p of human(rows)) { if (!by.has(p.thread_id)) by.set(p.thread_id, []); by.get(p.thread_id).push(p); }
  return by;
}
function choose(rows, m, skip) {
  const cands = [];
  for (const [id, all] of threads(rows)) {
    if (skip.has(id) || id.startsWith("00000000-")) continue;
    const posts = all.filter(substantive);
    if (!posts.length || !all.some((p) => new Date(p.created_at) >= m.from && new Date(p.created_at) < m.to)) continue;
    const people = new Set(posts.map((p) => p.author)).size;
    const idea = all.reduce((a, p) => a + ideas(p), 0), reacts = all.reduce((a, p) => a + reactsAll(p), 0);
    const depth = posts.reduce((a, p) => a + plain(p.text).length, 0) / 1000;
    // חי (שלושה כותבים), או חידוש עם עומק, או שיחה של שניים עם עומק
    if (!((people >= 3 && posts.length >= 4) || (idea >= 1 && depth >= 1.5) || (people >= 2 && depth >= 1.5))) continue;
    cands.push({ id, title: all[0].title, posts, people, idea, depth, score: posts.length + 3 * people + 4 * idea + 0.5 * reacts + Math.min(depth, 10) });
  }
  return cands.sort((a, b) => b.score - a.score).slice(0, MAX_THREADS);
}

// ---------- חבילת המקור לכותב ----------
const STYLE = `# הנחיות לכותב החוברת

כתוב את קובץ התוכן בעברית, במבנה הזה בדיוק:

# מאמר | <כותרת המאמר>
מאמר החודש: 900 עד 1300 מילים על כל מה שהיה בחודש. הרעיונות, הפנים השונות וההקבלות. לא רשימת דיונים אלא מהלך אחד.

# דיון | <thread_id>
סקירה לכל דיון, בסדר שנראה לך: 180 עד 400 מילים. פסקת פתיחה: מי פתח ומה שאל.
אחריה פסקה לכל ״פנים״, שמתחילה ב-\`@שם הכותב:\` ואומרת מה הוא אמר, ומה הוא השיב למי.

# הקבלות | בין הדיונים
שלוש עד חמש הקבלות. כל אחת עם כותרת \`## \` ופסקה אחת: מה מחבר בין דיונים שונים.

ציטוטים:
- \`«שם הכותב|הציטוט»\`, בתוך המשפט. קצרים (עד שורה וחצי), מדויקים אות באות מתוך דבריו, כולל שגיאות הכתיב שלו.
- ״…״ מסמן דילוג באמצע ציטוט.
- ציטוט בשורה משלו: \`> «שם|ציטוט»\`.
- הכלי בודק כל ציטוט מול המקור, וציטוט שלא נמצא עוצר את הבנייה.

סגנון:
- ברוח בית המדרש, בגובה העיניים, בלי מליצה ובלי הגזמה. משפטים פשוטים.
- שומרים על הקול של כל כותב: הציטוט נושא את הסגנון שלו.
- לא ״מסע״, ״צלילה״, ״מרתק״, ״עולם ומלואו״, ״לא רק... אלא גם״ וכדומה.
- לא ממציאים: כל עובדה וכל ייחוס מתוך המקור בלבד.
- פנייה לקורא ביחיד. שם ה׳ בכינוי (ה׳, אלקים).
`;
function pack(m, chosen, rows) {
  fs.mkdirSync(DIR, { recursive: true });
  const out = path.join(DIR, "מקור-" + m.name + ".md");
  const by = threads(rows);
  // בראש החבילה המפרט הקבוע (מפרט-החוברת.md), כך שכל כותב, בכל חודש, עובד לפי אותם כללים
  const spec = fs.readFileSync(path.join(__dirname, "מפרט-החוברת.md"), "utf8");
  fs.writeFileSync(out, spec + "\n\n---\n\n" + STYLE + "\n# המקור: הדיונים שנבחרו לחודש " + m.name + " " + gematria(m.year) + "\n\n" + chosen.map((c) =>
    "## " + c.title + "\nthread_id: " + c.id + "\n\n" + by.get(c.id).map((p) => "### " + p.author + " · " + hebDate(p.created_at) + (ideas(p) ? " · 💡" + ideas(p) : "") + "\n" + p.text.trim()).join("\n\n")).join("\n\n---\n\n") + "\n");
  console.log("חבילת המקור: " + path.relative(ROOT, out));
}

// ---------- הבדיקה של הציטוטים: אות באות מול המקור ----------
// הערת עמידה {{מילה|הסבר}} נשארת בשני חלקיה (ציטוט יכול לבוא מן ההסבר), ובציטוט שמדלג עליה כותבים ״…״
const norm = (s) => godName(String(s)).replace(/\{\{([^|}]*)\|([^}]*)\}\}/g, "$1 $2").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|__|\|\|/g, "")
  .replace(/''/g, "\"").replace(/[״“”]/g, "\"").replace(/[׳‘’`]/g, "'").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
function verify(quotes, rows) {
  const by = new Map();
  for (const p of human(rows)) { if (!by.has(p.author)) by.set(p.author, []); by.get(p.author).push(norm(p.text)); }
  const bad = [];
  for (const { who, text } of quotes) {
    const pieces = text.split("…").map((x) => norm(x).replace(/^[\s,;:]+|[\s,;:]+$/g, "")).filter(Boolean);
    const hit = (t) => { let at = 0; for (const x of pieces) { const i = t.indexOf(x, at); if (i < 0) return false; at = i + x.length; } return true; };
    if ((by.get(who) || []).some(hit)) continue;
    const other = [...by].find(([, ts]) => ts.some(hit));
    bad.push("«" + who + "|" + text + "»" + (other ? "  (נמצא אצל " + other[0] + ")" : by.has(who) ? "  (לא נמצא בדבריו)" : "  (אין כותב בשם הזה)"));
  }
  return bad;
}

// ---------- התוכן ----------
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const Q = /«([^|«»]+)\|([^«»]+)»/g;
const ORD = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שביעי", "שמיני", "תשיעי", "עשירי"];
function parse(text, rows) {
  const by = threads(rows), quotes = [], chapters = [];
  for (const sec of text.replace(/\r/g, "").split(/^# /m).map((s) => s.trim()).filter(Boolean)) {
    const [head, ...body] = sec.split("\n"), parts = head.split("|").map((s) => s.trim());
    const ch = { kind: parts[0], paras: body.join("\n").split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean) };
    if (ch.kind === "מאמר") { ch.kicker = "מאמר החודש"; ch.title = parts[1]; ch.head = parts[1]; }
    else if (ch.kind === "הקבלות") { ch.kicker = "הקבלות"; ch.title = parts[1] || "בין הדיונים"; ch.head = ch.title; }
    else if (ch.kind === "מפתח") { ch.kicker = "מפתח"; ch.title = parts[1] || "מראי מקומות"; ch.head = ch.title; }
    else if (ch.kind === "דיון") {
      const posts = by.get(parts[1]);
      if (!posts) throw new Error("דיון " + parts[1] + " אינו בין הדיונים הפתוחים של החודש. לא נכנס לחוברת");
      const n = chapters.filter((c) => c.kind === "דיון").length;
      ch.id = parts[1]; ch.title = godName(parts[2] || posts[0].title).replace(/"/g, "״").replace(/\.$/, "").trim();
      ch.kicker = "דיון " + ORD[n]; ch.head = ch.title; ch.n = n;
      ch.who = [...new Set(posts.filter(substantive).map((p) => p.author))]; ch.opened = posts[0].created_at;
    } else throw new Error("כותרת לא מוכרת: # " + head);
    for (const p of ch.paras) for (const q of p.matchAll(Q)) quotes.push({ who: q[1].trim(), text: q[2].trim() });
    chapters.push(ch);
  }
  return { chapters, quotes };
}
function inline(s) {
  let out = "", last = 0;
  for (const q of s.matchAll(Q)) {
    out += esc(s.slice(last, q.index)) + "״<span class=\"q\">" + esc(godName(q[2].trim())) + "</span>״"; last = q.index + q[0].length;
  }
  return out + esc(s.slice(last));
}
let NAMES = [];   // שמות הכותבים בחודש, הארוך קודם (נקבע בבנייה)
function chapterHtml(ch, i) {
  let first = true, epi = "";
  // מפתח: ״## קבוצה״, ואחריה שורות ״- ערך :: איפה עלה״
  if (ch.kind === "מפתח") {
    const body = ch.paras.map((p) => {
      const lines = p.split("\n"), h = /^##\s*/.test(lines[0]) ? lines.shift().replace(/^##\s*/, "") : "";
      return (h ? "<h3>" + esc(h) + "</h3>" : "") + "<ul class=\"idx\">" + lines.filter((l) => /^-\s/.test(l)).map((l) => {
        const [ref, where] = l.replace(/^-\s*/, "").split("::").map((s) => s.trim());
        return `<li><span class="r">${esc(ref)}</span><span class="d"></span><span class="w">${esc(where || "")}</span></li>`;
      }).join("") + "</ul>";
    }).join("\n");
    return `<section class="chap idx-chap" style="page:c${i}"><header class="chap-head"><div class="kicker">${esc(ch.kicker)}</div><h2>${esc(ch.title)}</h2><div class="rule"><span>❦</span></div></header>${body}</section>`;
  }
  const body = ch.paras.map((p) => {
    // מוטו של הפרק: ״! «שם|ציטוט»״, מוצג מתחת לכותרת
    if (/^!\s/.test(p)) { const q = [...p.matchAll(Q)][0]; if (q) epi = `<div class="epi"><span class="q">${esc(godName(q[2].trim()))}</span><cite>${esc(q[1].trim())}</cite></div>`; return ""; }
    if (/^##\s/.test(p)) { first = false; return "<h3>" + esc(p.replace(/^##\s*/, "").split("\n")[0]) + "</h3>" + (p.includes("\n") ? para(p.split("\n").slice(1).join(" ")) : ""); }
    if (/^>\s/.test(p)) { const q = [...p.matchAll(Q)][0]; return q ? `<blockquote class="bq"><span class="q">${esc(godName(q[2].trim()))}</span><cite>${esc(q[1].trim())}</cite></blockquote>` : ""; }
    const face = /^@([^:\n]+):\s*/.exec(p);
    if (face) { first = false; return `<p class="face"><span class="who">${esc(face[1].trim())}</span>${inline(p.slice(face[0].length).replace(/\n/g, " "))}</p>`; }
    return para(p.replace(/\n/g, " "));
  }).join("\n");
  function para(t) {
    if (!first) return "<p>" + inline(t) + "</p>";
    first = false;
    // פרק שנפתח בשם של כותב: השם כולו בכחול, כמו בפסקאות של הפנים, ולא חצי שם מודגש
    const nm = NAMES.find((n) => t.startsWith(n + " "));
    if (nm) return `<p class="lead"><span class="who">${esc(nm)}</span>${inline(t.slice(nm.length + 1))}</p>`;
    const m = /^(\S+)(\s[\s\S]*)?$/.exec(t);   // פתיחת תיבה: המילה הראשונה של הפרק בהדגשה, כמו בספרים
    return `<p class="lead"><span class="fw">${inline(m[1])}</span>${inline(m[2] || "")}</p>`;
  }
  const meta = ch.kind === "דיון" ? `<div class="byline">${ch.who.map(esc).join(" · ")}<br><span class="when">נפתח ב${hebDate(ch.opened)}</span></div>` : "";
  const num = ch.kind === "דיון" ? `<div class="num">${gematria(ch.n + 1, false)}</div>` : "";
  return `<section class="chap" style="page:c${i}"><header class="chap-head"><div class="kicker">${esc(ch.kind === "דיון" ? "דיון" : ch.kicker)}</div>${num}<h2>${esc(ch.title)}</h2>${meta}<div class="rule"><span>❦</span></div>${epi}</header>
${body}
<div class="fin">❦</div></section>`;
}

// ---------- העמוד ----------
const FONT_DIR = path.join(__dirname, "fonts");
const FONTS_CSS = fs.readFileSync(path.join(FONT_DIR, "fonts.css"), "utf8").replace(/url\(([^)]+\.woff2)\)/g, (_, f) => "url(data:font/woff2;base64," + fs.readFileSync(path.join(FONT_DIR, f)).toString("base64") + ")");
// כותרות רצות כמו בספר: בעמוד הימני של הפרישה שם החוברת, בשמאלי שם הפרק
const css = (chapters, book) => `
@page { size: 148mm 210mm; margin: 19mm 18mm 22mm; }
@page cover { margin: 0; }
${chapters.map((c, i) => `@page c${i} {
  @top-center { font: 400 7.4pt "Frank Ruhl Libre"; color: #7a8590; letter-spacing: .08em; vertical-align: bottom; padding-bottom: 5mm; }
  @bottom-center { content: counter(page, hebrew); font: 500 8.4pt "Frank Ruhl Libre"; color: #2a4766; letter-spacing: .08em; vertical-align: top; padding-top: 6mm; } }
@page c${i}:right { @top-center { content: "${book.replace(/"/g, "\\\"")}"; } }
@page c${i}:left { @top-center { content: "${c.head.replace(/"/g, "\\\"")}"; } }`).join("\n")}
/* כחול עם נגיעות זהב, כמו באתר (כללי-עיצוב.md, סעיף 5): הכחול לשמות, למספרים ולכותרות, הזהב לקישוטים ולקווים הדקים בלבד */
:root { --ink: #1b2631; --soft: #5e6a76; --faint: #98a2ac; --blue: #23405e; --hair: #b9c4ce; --gold: #b08d45; --gold-hair: #d8c79f; }
* { box-sizing: border-box; }
html { direction: rtl; }
body { margin: 0; font-family: "Frank Ruhl Libre", serif; font-size: 10.5pt; line-height: 1.66; color: var(--ink); font-kerning: normal; font-variant-ligatures: common-ligatures; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.orn, .rule span, .fin, .toc-orn { font-family: "Fleuron", serif; }

/* השער: בלי מסגרת. ״בית המדרש״ ו״לדעת״ יחידה אחת, ומתחתם קו דק עם ❦ */
.cover { page: cover; width: 148mm; height: 210mm; position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; break-after: page; }
.cover .unit { margin-top: 50mm; }
.cover .bm { font-family: "Noto Rashi Hebrew"; font-size: 11pt; color: var(--soft); letter-spacing: .06em; margin-bottom: 1.2mm; }
.cover h1 { margin: 0; font-family: "Suez One"; font-weight: 400; font-size: 60pt; line-height: 1; color: var(--blue); letter-spacing: .015em; }
.cover .rule { margin-top: 11mm; }
.cover .rule::before, .cover .rule::after { width: 21mm; }
.cover .what { margin-top: 10mm; font-size: 9.6pt; letter-spacing: .2em; color: var(--soft); }
.cover .month { margin-top: 2.5mm; font-size: 17pt; font-weight: 500; color: var(--ink); letter-spacing: .02em; }
.cover .year { margin-top: .5mm; font-size: 10pt; color: var(--soft); letter-spacing: .14em; }
.cover .issue { position: absolute; bottom: 20mm; left: 0; right: 0; font-size: 7.8pt; letter-spacing: .3em; color: var(--faint); }

.rule { display: flex; align-items: center; justify-content: center; gap: 3mm; color: var(--gold); font-size: 9pt; line-height: 1; }
.rule::before, .rule::after { content: ""; width: 13mm; border-top: .45pt solid var(--gold-hair); }

/* המוטו ותוכן העניינים */
.front { page: front; break-after: page; }
.motto { height: 168mm; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.motto .t { font-family: "Noto Rashi Hebrew"; font-size: 11pt; line-height: 2; color: var(--ink); }
.motto .by { margin-top: 6mm; font-size: 8.2pt; color: var(--soft); letter-spacing: .08em; }
.toc-h { text-align: center; margin: 16mm 0 9mm; }
.toc-h h2 { margin: 0 0 3mm; font-size: 14pt; font-weight: 700; letter-spacing: .12em; color: var(--blue); }
.toc { list-style: none; margin: 0; padding: 0; }
.toc li { display: flex; align-items: baseline; gap: 2mm; margin-bottom: 3.6mm; }
.toc li.gap { margin-top: 6mm; }
.toc .k { flex: none; width: 15mm; font-size: 7.6pt; color: var(--soft); letter-spacing: .04em; }
.toc .t { flex: 0 1 auto; font-size: 10.4pt; line-height: 1.35; }
.toc .d { flex: 1 1 6mm; border-bottom: .5pt dotted var(--faint); transform: translateY(-1.1mm); min-width: 6mm; }
.toc .p { flex: none; font-size: 9.6pt; font-weight: 500; color: var(--blue); }

/* פרק */
.chap { break-before: page; }
.chap-head { padding-top: 14mm; margin-bottom: 8mm; text-align: center; }
.kicker { font-size: 7.6pt; letter-spacing: .32em; color: var(--soft); }
.chap-head h2 { margin: 3mm 3mm 2.6mm; font-size: 17.5pt; font-weight: 700; line-height: 1.28; color: var(--ink); }
.byline { font-size: 8.1pt; line-height: 1.7; color: var(--soft); letter-spacing: .02em; }
.byline .when { font-size: 7.6pt; color: var(--faint); letter-spacing: .06em; }
.num { margin-top: 2.5mm; font-size: 26pt; font-weight: 300; line-height: 1; color: var(--blue); opacity: .8; }
.num + h2 { margin-top: 2mm; }
/* מוטו הפרק: שורה אחת מתוך הדיון, בכתב רש״י, מתחת לקו */
.epi { margin: 5.5mm 9mm 0; text-align: center; }
.epi .q { font-size: 9.6pt; line-height: 1.75; color: var(--ink); }
.epi cite { display: block; margin-top: 1.2mm; font-style: normal; font-size: 7.4pt; color: var(--soft); letter-spacing: .1em; }
/* מפתח מראי המקומות */
.idx { list-style: none; margin: 0 0 2mm; padding: 0; }
.idx li { display: flex; align-items: baseline; gap: 2mm; font-size: 9.4pt; line-height: 1.55; margin-bottom: .6mm; }
.idx .r { flex: 0 1 auto; }
.idx .d { flex: 1 1 4mm; min-width: 4mm; border-bottom: .5pt dotted var(--hair); transform: translateY(-1mm); }
.idx .w { flex: none; font-size: 7.8pt; color: var(--soft); }
/* המפתח בעמוד אחד: ראש פרק נמוך ושורות צפופות */
.idx-chap .chap-head { padding-top: 0; margin-bottom: 3mm; }
.idx-chap .chap-head h2 { margin: 1.5mm 0 1.5mm; font-size: 15pt; }
.idx-chap .chap-head .rule { margin-top: 2.5mm; }
.idx-chap h3 { margin: 2.6mm 0 .6mm; font-size: 10pt; }
.idx-chap .idx li { font-size: 8.8pt; line-height: 1.38; margin-bottom: 0; }
.chap-head .rule { margin-top: 5mm; }
p { margin: 0; text-indent: 1.2em; text-align: justify; text-justify: inter-word; orphans: 2; widows: 2; }
p.lead { text-indent: 0; }
.fw { font-weight: 700; font-size: 1.06em; }
p.face { text-indent: 0; margin-top: 2.8mm; }
.who { font-weight: 700; color: var(--blue); font-size: .97em; margin-inline-end: .4em; }
.q { font-family: "Noto Rashi Hebrew"; font-size: .9em; color: #24303c; }
h3 { margin: 6mm 0 1.4mm; font-size: 10.6pt; font-weight: 700; color: var(--blue); letter-spacing: .02em; break-after: avoid; }
h3 + p { text-indent: 0; }
blockquote.bq { margin: 6mm 7mm 2mm; text-align: center; break-inside: avoid; }
.bq .q { font-family: "Frank Ruhl Libre"; font-size: 11.2pt; line-height: 2; color: var(--ink); }
.bq cite { display: block; margin-top: 2mm; font-style: normal; font-size: 8pt; color: var(--soft); letter-spacing: .08em; }
/* הקישוט שבסוף פרק נשאר צמוד לשורות האחרונות, ולא יורד לבדו לעמוד חדש */
.fin { text-align: center; color: var(--gold); font-size: 10pt; margin-top: 6mm; break-before: avoid; }
.chap p { widows: 3; }

.blank { page: front; break-before: page; height: 1px; }
.colophon { page: front; break-before: page; height: 169mm; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; text-align: center; font-size: 8.2pt; line-height: 1.8; color: var(--soft); }
.colophon .b { font-family: "Suez One"; font-size: 15pt; color: var(--blue); line-height: 1; }
.colophon .bm { font-family: "Noto Rashi Hebrew"; font-size: 8.6pt; margin-bottom: 4mm; }
.colophon .rule { margin: 4mm 0; }
`;

function html(m, chapters, opt) {
  const monthName = m.name + " " + gematria(m.year);
  const tocRow = (c, i) => `<li${c.kind !== "דיון" && i ? " class=\"gap\"" : ""}><span class="k">${c.kind === "דיון" ? "דיון " + gematria(c.n + 1) : esc(c.kicker)}</span><span class="t">${esc(c.title)}</span><span class="d"></span><span class="p">${opt.pages ? gematria(opt.pages[i], false) : "?"}</span></li>`;
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>לדעת · ${monthName}</title><style>${FONTS_CSS}${css(chapters, "לדעת · " + monthName)}</style></head><body>
${opt.front === false ? "" : `<section class="cover"><div class="unit"><div class="bm">בית המדרש</div><h1>לדעת</h1></div><div class="rule"><span>❦</span></div>
  <div class="what">מה נאמר בבית המדרש</div><div class="month">חודש ${esc(m.name)}</div><div class="year">${gematria(m.year)}</div><div class="issue">גיליון ${gematria(opt.issue)}</div></section>
${opt.motto ? `<section class="front motto"><div class="t">${esc(opt.motto.text).replace(/\n/g, "<br>")}</div><div class="by">${esc(opt.motto.by)}</div></section>` : ""}
<section class="front"><div class="toc-h"><h2>בחוברת</h2><div class="rule"><span>❦</span></div></div><ol class="toc">${chapters.map(tocRow).join("")}</ol></section>`}
${chapters.map((c) => chapterHtml(c, chapters.indexOf(c))).join("\n")}
${"<div class=\"blank\"></div>".repeat(opt.pad || 0)}
${opt.front === false ? "" : `<section class="colophon"><div class="b">לדעת</div><div class="bm">בית המדרש</div>
  חוברת חודש ${esc(monthName)} · גיליון ${gematria(opt.issue)}<br>נאספה מן הדיונים הפתוחים באתר<div class="rule"><span>❦</span></div>
  הסקירות והמאמר נכתבו בסיוע בינה מלאכותית<br>כל ציטוט הועתק כלשונו ונבדק מילה במילה מול המקור</section>`}
</body></html>`;
}

const pageCount = (buf) => (buf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) || []).length;

(async () => {
  const at = arg("month") ? new Date(arg("month") + "T12:00:00+02:00") : (() => { const cur = monthOf(new Date()); return new Date(+cur.from - dayMs); })();
  const m = monthOf(at);
  console.log("חודש " + m.name + " " + gematria(m.year) + ": " + m.from.toISOString().slice(0, 10) + " עד " + m.to.toISOString().slice(0, 10));
  const rows = await load(m);

  if (has("pack")) {
    // דיונים שכבר הופיעו בחוברת קודמת (printed.json) לא חוזרים, וגם מה שהמנהל הוציא ביד (--skip)
    const printed = JSON.parse(fs.readFileSync(path.join(__dirname, "printed.json"), "utf8"));
    const skip = new Set([...(arg("skip", "") || "").split(",").filter(Boolean), ...Object.keys(printed).filter((k) => k !== "_").flatMap((k) => printed[k])]);
    const chosen = choose(rows, m, skip);
    chosen.forEach((c, i) => console.log((i + 1) + ". " + c.title + " · " + c.posts.length + " הודעות, " + c.people + " כותבים, 💡" + c.idea + ", ציון " + c.score.toFixed(1)));
    return pack(m, chosen, rows);
  }
  if (!arg("content")) throw new Error("חסר --content <קובץ התוכן> (או --pack לחבילת המקור)");
  const { chapters, quotes } = parse(fs.readFileSync(arg("content"), "utf8"), rows);
  NAMES = [...new Set(human(rows).map((p) => p.author))].sort((a, b) => b.length - a.length);
  const bad = verify(quotes, rows);
  if (bad.length) throw new Error(bad.length + " ציטוטים לא נמצאו כלשונם במקור:\n" + bad.join("\n"));
  console.log(quotes.length + " ציטוטים נבדקו מילה במילה מול המקור, וכולם נמצאו");

  // המוטו: מתוך התוכן (שורה ״מוטו: «שם|...»״ אין), כאן ברירת מחדל מהקובץ --motto אם ניתן
  let motto = null;
  if (arg("motto")) { const t = fs.readFileSync(arg("motto"), "utf8").replace(/\r/g, "").trim().split("\n"); motto = { text: t.slice(0, -1).join("\n"), by: t[t.length - 1] }; }
  if (motto) { const b = verify([{ who: motto.by.split(",")[0].trim(), text: motto.text.replace(/\n/g, " ") }], rows); if (b.length) throw new Error("המוטו לא נמצא כלשונו: " + b[0]); }
  const issue = +arg("issue", 1);

  const exe = [process.env.E2E_BROWSER, "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"].find((x) => x && fs.existsSync(x));
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage();
  const pdfOf = async (doc) => { await page.setContent(doc, { waitUntil: "load" }); await page.evaluate(() => document.fonts.ready); return page.pdf({ preferCSSPageSize: true, printBackground: true }); };

  // מספרי העמודים לתוכן העניינים: מודדים את עמודי הפתיחה, ואחר כך כל פרק לבדו (כל פרק מתחיל בעמוד חדש)
  const base = { motto, issue };
  let start = pageCount(await pdfOf(html(m, [], base).replace(/<section class="colophon"[\s\S]*?<\/section>/, ""))) + 1;
  const pages = [];
  for (const c of chapters) { pages.push(start); start += pageCount(await pdfOf(html(m, [c], { front: false }))); }
  const pad = (4 - (start % 4)) % 4;   // חוברת מקופלת: מספר העמודים כפולה של ארבע (start הוא כבר עמוד הסיום)
  const doc = html(m, chapters, { ...base, pages, pad });
  const buf = await pdfOf(doc);
  await browser.close();
  const out = arg("out", path.join(ROOT, "משרד", "זמני", "חוברת-דוגמה-2.pdf"));
  fs.writeFileSync(out, buf);
  if (has("html")) fs.writeFileSync(out.replace(/\.pdf$/, ".html"), doc);
  console.log("נשמר: " + path.relative(ROOT, out) + " · " + pageCount(buf) + " עמודים");
})().catch((e) => { console.error("נכשל: " + e.message); process.exit(1); });
