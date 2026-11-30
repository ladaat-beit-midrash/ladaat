// מפת הספרייה: כל קישור ובכל הטבלאות נפתח (משה 30.11; ״מקורות וחיפוש״ אחראי). קורא כל *.json ב-משרד\עוזר-AI\מפת-הספרייה, ובודק:
//   - כתובת של ספריא, או הפניה של ספריא (sefariaRef, ספריא, sample...): המקום נפתח ב-/api/v3/texts, עם טקסט עברי ו-heRef
//   - שם ספר של ספריא בלבד (sefaria, index, title...): יש לו אינדקס (/api/v2/raw/index)
//   - כתובת של ויקיפדיה: הערך קיים (גם דרך הפניה). כתובת של המכלול: נפתחת (200)
//   - נתיב של אוצריא (otzaria, אוצריא, path): קובץ בקטלוג site/pwa/otzaria-books.json, או תיקייה שיש בה קבצים
// כל טבלה קוראת לשדות בשמות שלה (30.11): הלכה sefaria/sefariaRef/otzaria, גמרא ספריא/אוצריא, אנשים מקור (המכלול).
// הרשת: מאתר הניסיון (pg_net), כי מהמחשב הזה ספריא וויקיפדיה חסומות.
//   node משרד\עוזר-AI\מפת-הספרייה\בדיקת-קישורים.js [קובץ.json]     → מפה-בדיקת-קישורים-תוצאה.json; יוצא בקוד 1 כשיש קישור שבור
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");   // משרד/עוזר-AI/מפת-הספרייה
const { STAGING, sql } = require(path.join(ROOT, "site/tools/staging/api"));
const OTZ = require(path.join(ROOT, "site/pwa/otzaria-books.json")).b, OTZSET = new Set(OTZ);
const DIR = path.join(__dirname);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const files = process.argv[2] ? [process.argv[2]] : fs.readdirSync(DIR).filter((f) => f.endsWith(".json"));

const SEF_URL = /^https:\/\/(?:www\.)?sefaria\.org(?:\.il)?\/[A-Z]/;
const WIKI_URL = /^https:\/\/[a-z]+\.wikipedia\.org\/wiki\//;
const MICHLOL_URL = /^https:\/\/(?:www\.)?hamichlol\.org\.il\//;
const SEF_KEY = /^(?:sefaria|sefariaRef|ספריא|index|sample|title)$/;
const OTZ_KEY = /^(?:otzaria|אוצריא|path)$/;
const SEF_VALUE = /^[A-Z][A-Za-z' ,.\-]+(?:[ .]\d[\dab:.\-]*)?$/;   // "Shulchan Arukh, Orach Chayim 1:1", "Berakhot.2a", "Mishnah Berakhot"
const found = [];   // { file, kind, value, where }
function walk(o, file, where, key) {
  if (typeof o === "string") {
    if (SEF_URL.test(o)) found.push({ file, kind: "sefaria", value: o, where });
    else if (WIKI_URL.test(o)) found.push({ file, kind: "wiki", value: o, where });
    else if (MICHLOL_URL.test(o)) found.push({ file, kind: "web", value: o, where });
    else if (OTZ_KEY.test(key) && /[א-ת]/.test(o) && !/^https?:/.test(o) && !/[{<]/.test(o)) found.push({ file, kind: /\.txt$/.test(o) ? "otzaria" : "otzdir", value: o, where });
    else if (SEF_KEY.test(key) && SEF_VALUE.test(o) && !/[{<]/.test(o)) found.push({ file, kind: /[ .]\d/.test(o) ? "sefref" : "sefbook", value: o, where });
    return;
  }
  if (Array.isArray(o)) { o.forEach((x, i) => walk(x, file, where + "[" + i + "]", key)); return; }
  if (o && typeof o === "object") for (const k of Object.keys(o)) walk(o[k], file, where ? where + "." + k : k, k);
}
for (const f of files) walk(JSON.parse(fs.readFileSync(path.isAbsolute(f) ? f : path.join(DIR, f), "utf8")), path.basename(f), "", "");

// the management API allows few queries a minute (429 "Too Many Requests" at 320 of 677, 30.11): one query sends a whole batch, one polls
// it, and a 429 waits and tries again
async function sqlRetry(s) {
  for (let k = 0; ; k++) {
    try { return await sql(STAGING, s); }
    catch (e) { if (!/429|Too Many/.test(String(e.message)) || k > 8) throw e; await wait(15000 * (k + 1)); }
  }
}
async function getMany(urls, extract) {
  const out = {}, B = 20;
  for (let i = 0; i < urls.length; i += B) {
    const part = urls.slice(i, i + B);
    const ids = (await sqlRetry(`select net.http_get(u, timeout_milliseconds => 20000) id from unnest(array[${part.map(q).join(",")}]::text[]) with ordinality t(u, o) order by o`)).map((r) => r.id);
    let rows = [];
    for (let k = 0; k < 12; k++) {
      await wait(4000);
      rows = await sqlRetry(`select id, status_code, ${extract} x from net._http_response where id in (${ids.join(",")})`);
      if (rows.length === ids.length) break;
    }
    part.forEach((u, k) => { const r = rows.find((y) => y.id === ids[k]); out[u] = r ? { status: r.status_code, x: r.x } : null; });
    console.log("  … " + Math.min(i + B, urls.length) + " מתוך " + urls.length);
  }
  return out;
}
// the place the texts API opens: its Hebrew name, and whether it has text (in SQL, without carrying the text here)
const TEXT_X = "json_build_object('heRef', substring(content from '\"heRef\": \"([^\"]+)\"'), 'hasText', content ~ '\"text\": (\\[\\s*)?\"[^\"]')::text";
const textOk = (r) => { let x = {}; try { x = JSON.parse(r?.x || "{}"); } catch { /* none */ } return { ok: r?.status === 200 && !!x.heRef && !!x.hasText, why: r ? r.status + (x.heRef ? " " + x.heRef : " בלי heRef") + (x.hasText ? "" : " בלי טקסט") : "אין תשובה" }; };
const textApi = (ref) => "https://www.sefaria.org/api/v3/texts/" + encodeURIComponent(ref) + "?version=hebrew";

(async () => {
  const uniq = (kind) => [...new Set(found.filter((f) => f.kind === kind).map((f) => f.value))];
  console.log("נמצאו: " + ["sefaria", "sefref", "sefbook", "wiki", "web", "otzaria", "otzdir"].map((k) => k + " " + uniq(k).length).join(", "));
  const res = {};
  // Sefaria addresses and refs
  const sefUrls = uniq("sefaria"), urlRef = (u) => decodeURIComponent(new URL(u).pathname.slice(1)).replace(/_/g, " ");
  const refs = [...new Set([...sefUrls.map(urlRef), ...uniq("sefref")])];
  const s = await getMany(refs.map(textApi), TEXT_X);
  for (const r of refs) res[r] = textOk(s[textApi(r)]);
  for (const u of sefUrls) res[u] = res[urlRef(u)];
  // Sefaria book names
  const bks = uniq("sefbook"), bkApi = (t) => "https://www.sefaria.org/api/v2/raw/index/" + encodeURIComponent(t.replace(/ /g, "_"));
  const sb = await getMany(bks.map(bkApi), "(content like '{\"title\"%' or content like '%\"schema\"%')::text");
  for (const t of bks) { const r = sb[bkApi(t)]; res[t] = { ok: r?.status === 200 && r.x === "true", why: r ? r.status + (r.x === "true" ? "" : " אין אינדקס") : "אין תשובה" }; }
  // Wikipedia: the article exists
  const wk = uniq("wiki"), wkApi = (u) => { const x = new URL(u); return x.origin + "/w/api.php?action=query&format=json&formatversion=2&redirects=1&titles=" + encodeURIComponent(decodeURIComponent(x.pathname.replace(/^\/wiki\//, "")).replace(/_/g, " ")); };
  const w = await getMany(wk.map(wkApi), "(content like '%\"missing\"%' or content like '%\"invalid\"%')::text");
  for (const u of wk) { const r = w[wkApi(u)]; res[u] = { ok: r?.status === 200 && r.x === "false", why: r ? r.status + (r.x === "true" ? " אין ערך" : "") : "אין תשובה" }; }
  // המכלול and the like: it opens
  // a Cloudflare check ("Just a moment...", 403) turns every server away: the link cannot be checked from here, it is not broken (המכלול, 30.11)
  const web = uniq("web"), wb = await getMany(web, "(content like '%Just a moment%' or content like '%challenge-platform%')::text");
  for (const u of web) { const r = wb[u]; res[u] = r?.x === "true" ? { ok: true, unchecked: true, why: "Cloudflare: לא ניתן לבדוק מהשרת" } : { ok: r?.status === 200, why: r ? String(r.status) : "אין תשובה" }; }
  // Otzaria: a file in the catalog, or a folder with files
  for (const p of uniq("otzaria")) res[p] = { ok: OTZSET.has(p), why: OTZSET.has(p) ? "בקטלוג" : "לא בקטלוג" };
  for (const p of uniq("otzdir")) { const d = p.replace(/\/$/, "") + "/", ok = OTZ.some((x) => x.startsWith(d)); res[p] = { ok, why: ok ? "תיקייה בקטלוג" : "אין תיקייה כזו בקטלוג" }; }

  const report = files.map((f) => {
    const mine = found.filter((x) => x.file === path.basename(f));
    return { file: path.basename(f), links: mine.length, unchecked: mine.filter((x) => res[x.value]?.unchecked).length, broken: mine.filter((x) => !res[x.value]?.ok).map((x) => ({ where: x.where, value: x.value, why: res[x.value]?.why })) };
  });
  fs.writeFileSync(path.join(ROOT, "משרד", "זמני", "מפה-בדיקת-קישורים-תוצאה.json"), JSON.stringify(report, null, 1));
  for (const r of report) console.log((r.broken.length ? "✗ " : "✓ ") + r.file + ": " + r.links + " קישורים, " + r.broken.length + " שבורים" + (r.unchecked ? ", " + r.unchecked + " לא ניתנים לבדיקה מהשרת" : "") + r.broken.slice(0, 6).map((b) => "\n    " + b.where + ": " + b.value + " (" + b.why + ")").join(""));
  process.exit(report.some((r) => r.broken.length) ? 1 : 0);
})().catch((e) => { console.log("שגיאה: " + e.message); process.exit(1); });
