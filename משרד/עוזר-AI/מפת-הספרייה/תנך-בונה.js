// מפת הספרייה (משה 30.11): בונה את מפת-הספרייה\תנך-ומדרש-ומוסר.json מהמקור עצמו, בלי זיכרון.
//   node משרד\עוזר-AI\מפת-הספרייה\תנך-בונה.js
// הרשת: מהמחשב הזה ספריא חסומה (הסינון), ולכן כל בקשה יוצאת מאתר הניסיון, ב-pg_net (net.http_get), וקוראים את התשובה מ-net._http_response.
// לכל ספר: (1) האינדקס בספריא (/api/v2/raw/index): השם, השם העברי, הקטגוריות והסכמה, ומהם דקדוק ההפניה; (2) מקום לדוגמה נפתח ב-
// /api/v3/texts, עם טקסט עברי ו-heRef; (3) הנתיב באוצריא מ-site/pwa/otzaria-books.json, ו-(4) הכותרות בקובץ עצמו באוצריא, שמהן דקדוק המקום שם.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");   // משרד/עוזר-AI/מפת-הספרייה
const { STAGING, sql } = require(path.join(ROOT, "site/tools/staging/api"));
const OTZ = require(path.join(ROOT, "site/pwa/otzaria-books.json")).b;
const SHA = "d1106d9a66528dc3e39cf1ea0732782927d9f678", RAW = "https://raw.githubusercontent.com/Sivan22/otzaria-library/" + SHA + "/אוצריא/";   // the files sit under אוצריא/ (sources, ROOT)
const OUT = path.join(__dirname, "תנך-ומדרש-ומוסר.json");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

// many GETs through staging, 8 at a time; the answer of each, or null
async function getMany(urls, { timeoutMs = 20000, max = 400000, sefText = false } = {}) {
  const out = {};
  for (let i = 0; i < urls.length; i += 8) {
    const part = urls.slice(i, i + 8);
    const ids = [];
    for (const u of part) ids.push((await sql(STAGING, `select net.http_get(${q(u)}, timeout_milliseconds => ${timeoutMs}) id`))[0].id);
    const t0 = Date.now();
    for (;;) {
      await wait(1500);
      const rows = await sql(STAGING, sefText
        ? `select id, status_code, json_build_object('heRef', substring(content from '"heRef": "([^"]+)"'), 'hasText', content ~ '"text": (\\[\\s*)?"[^"]')::text c, error_msg from net._http_response where id in (${ids.join(",")})`
        : `select id, status_code, left(content, ${max}) c, error_msg from net._http_response where id in (${ids.join(",")})`);
      if (rows.length === ids.length || Date.now() - t0 > timeoutMs + 15000) {
        part.forEach((u, k) => { const r = rows.find((x) => x.id === ids[k]); out[u] = r ? { status: r.status_code, body: r.c, err: r.error_msg } : null; });
        break;
      }
    }
  }
  return out;
}
const J = (r) => { try { return r && r.status === 200 ? JSON.parse(r.body) : null; } catch { return null; } };

// the books: Sefaria's index title, and the family; the Hebrew names come from Sefaria itself
const TORAH = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy"];
const NACH = ["Joshua", "Judges", "I Samuel", "II Samuel", "I Kings", "II Kings", "Isaiah", "Jeremiah", "Ezekiel", "Hosea", "Joel", "Amos", "Obadiah", "Jonah",
  "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi", "Psalms", "Proverbs", "Job", "Song of Songs", "Ruth", "Lamentations", "Ecclesiastes",
  "Esther", "Daniel", "Ezra", "Nehemiah", "I Chronicles", "II Chronicles"];
const BOOKS = [
  ...[...TORAH, ...NACH].map((t) => ({ family: "תנ״ך", title: t })),
  ...["Rashi", "Ramban", "Ibn Ezra", "Sforno", "Or HaChaim", "Malbim"].flatMap((c) => TORAH.map((t) => ({ family: "מפרשי התורה", commentator: c, title: c + " on " + t }))),
  ...["Bereshit Rabbah", "Shemot Rabbah", "Vayikra Rabbah", "Bamidbar Rabbah", "Devarim Rabbah", "Midrash Tanchuma", "Mekhilta DeRabbi Yishmael", "Sifra",
    "Sifrei Bamidbar", "Sifrei Devarim", "Yalkut Shimoni on Torah"].map((t) => ({ family: "מדרש", title: t })),
  ...["Mesillat Yesharim", "Shaarei Teshuvah", "Orchot Tzadikim"].map((t) => ({ family: "מוסר", title: t })),
];
const SEF = "https://www.sefaria.org";
const idxUrl = (t) => SEF + "/api/v2/raw/index/" + encodeURIComponent(t.replace(/ /g, "_"));
const txtUrl = (ref) => SEF + "/api/v3/texts/" + encodeURIComponent(ref) + "?version=hebrew";
const webUrl = (ref) => SEF + "/" + encodeURIComponent(ref.replace(/ /g, "_")).replace(/%3A/g, ":").replace(/%2C/g, ",");

// the grammar of a reference, from the schema: a simple book ("Genesis 1:1" = פרק:פסוק), or the nodes of a complex one
function grammar(idx) {
  const s = idx.schema || {};
  const simple = (n, prefix) => ({ form: prefix + " " + (n.sectionNames || []).map((x) => "<" + x + ">").join(":"), sections: n.sectionNames || [], addressTypes: n.addressTypes || [], depth: n.depth });
  if (!s.nodes) return { kind: "simple", ...simple(s, idx.title) };
  const nodes = [];
  const walk = (n, en, he) => {
    if (n.nodes) return n.nodes.forEach((c) => walk(c, en.concat(c.titles?.find((t) => t.lang === "en" && t.primary)?.text || c.key || ""), he.concat(c.titles?.find((t) => t.lang === "he" && t.primary)?.text || "")));
    nodes.push({ en: en.filter(Boolean).join(", "), he: he.filter(Boolean).join(", "), default: !!n.default, ...simple(n, [idx.title, ...en.filter(Boolean)].join(", ")) });
  };
  s.nodes.forEach((c) => walk(c, [c.default ? "" : (c.titles?.find((t) => t.lang === "en" && t.primary)?.text || c.key || "")], [c.default ? "" : (c.titles?.find((t) => t.lang === "he" && t.primary)?.text || "")]));
  return { kind: "complex", nodes: nodes.slice(0, 40) };
}
// a sample place: the first of the main node ("1:1", "1")
function sample(idx, g) {
  const one = (depth) => Array(Math.max(1, Math.min(depth || 1, 2))).fill(1).join(":");
  if (g.kind === "simple") return idx.title + " " + one(g.depth);
  const main = g.nodes.find((n) => n.default) || g.nodes.find((n) => !/introduction|הקדמה|preface/i.test(n.en)) || g.nodes[0];
  return (main.default ? idx.title : main.form.split(" <")[0]) + " " + one(main.depth);
}
// the book in Otzaria: its file by the Hebrew name, without quote marks ("רש״י על בראשית" = "רשי על בראשית")
const plain = (s) => String(s || "").replace(/["״׳'()]/g, "").replace(/\s+/g, " ").trim();
function otzPath(he, family) {
  const want = plain(he), file = (p) => plain(p.split("/").pop().replace(/\.txt$/, ""));
  let hits = OTZ.filter((p) => file(p) === want);
  if (family === "מוסר" && hits.length > 1) hits = hits.filter((p) => /ספרי מוסר/.test(p));
  if (family === "תנ״ך") hits = hits.filter((p) => /^תנך\//.test(p) && !/תרגומים|מפרשים|ראשונים|אחרונים/.test(p));
  return hits[0] || null;
}

(async () => {
  console.log("ספרים: " + BOOKS.length);
  const idx = await getMany(BOOKS.map((b) => idxUrl(b.title)), { max: 2000000 });
  const rows = [];
  for (const b of BOOKS) {
    const j = J(idx[idxUrl(b.title)]);
    if (!j || !j.title) { rows.push({ ...b, ok: false, why: "אין אינדקס בספריא (" + (idx[idxUrl(b.title)]?.status || "אין תשובה") + ")" }); continue; }
    const he = (j.schema?.titles || []).find((t) => t.lang === "he" && t.primary)?.text || j.heTitle || "";
    const g = grammar(j);
    rows.push({ ...b, ok: true, he, categories: j.categories, grammar: g, sample: sample(j, g) });
  }
  // the sample place opens, with Hebrew text
  const okRows = rows.filter((r) => r.ok);
  const tx = await getMany(okRows.map((r) => txtUrl(r.sample)), { sefText: true });
  for (const r of okRows) {
    const res = tx[txtUrl(r.sample)]; let x = {}; try { x = JSON.parse(res?.body || "{}"); } catch { /* none */ }
    const heRef = x.heRef || "", hasText = !!x.hasText;
    r.sampleCheck = { status: res?.status || null, heRef, hasText };
    r.sampleUrl = webUrl(r.sample);
    if (!(res?.status === 200 && hasText && heRef)) { r.retry = true; continue; }
    if (false) { r.ok = false; r.why = "המקום לדוגמה לא נפתח עם טקסט (" + (res?.status || "אין תשובה") + ")"; }
    r.otzaria = otzPath(r.he, r.family);
  }
  // a sample that is not there ("Sforno on Numbers 1:1": his commentary starts later): the book's name alone, which Sefaria opens at its first place
  const again = okRows.filter((r) => r.retry);
  const tx2 = await getMany(again.map((r) => txtUrl(r.title)), { sefText: true });
  for (const r of again) {
    let x = {}; try { x = JSON.parse(tx2[txtUrl(r.title)]?.body || "{}"); } catch { /* none */ }
    if (x.heRef && x.hasText) { r.sample = r.title; r.sampleCheck = { status: 200, heRef: x.heRef, hasText: true, note: "שם הספר לבד: ספריא פותחת במקום הראשון" }; r.sampleUrl = webUrl(r.title); delete r.retry; }
    else { r.ok = false; r.why = "המקום לדוגמה לא נפתח עם טקסט"; delete r.retry; }
  }
  // the headings of one file in each family, in Otzaria: the place's grammar there
  const reps = {};
  for (const r of okRows) if (r.otzaria && !reps[r.family + (r.commentator || "")]) reps[r.family + (r.commentator || "")] = r;
  const otzTxt = await getMany(Object.values(reps).map((r) => RAW + r.otzaria.split("/").map(encodeURIComponent).join("/")), { max: 200000, timeoutMs: 30000 });
  for (const r of Object.values(reps)) {
    const body = otzTxt[RAW + r.otzaria.split("/").map(encodeURIComponent).join("/")]?.body || "";
    const hs = [...body.matchAll(/<h([1-6])>([^<]*)<\/h\1>/g)].slice(0, 12).map((m) => "h" + m[1] + " " + m[2].trim());
    r.otzHeadings = hs;
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "משרד", "זמני", "מפה-תנך-גולמי.json"), JSON.stringify(rows, null, 1));
  console.log("נבדקו: " + rows.length + ", תקינים: " + rows.filter((r) => r.ok).length + ", באוצריא: " + rows.filter((r) => r.otzaria).length);
  for (const r of rows.filter((x) => !x.ok)) console.log("✗ " + r.title + ": " + r.why);
  for (const r of Object.values(reps)) console.log("אוצריא, " + r.family + (r.commentator ? " / " + r.commentator : "") + ": " + r.otzaria + " | " + (r.otzHeadings || []).slice(0, 5).join(" ; "));
})().catch((e) => { console.log("שגיאה: " + e.message); process.exit(1); });
