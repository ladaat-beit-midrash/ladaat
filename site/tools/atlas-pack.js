// האטלס לקוד (המשלב ב, 13.12.2026): אטלס-אנשים.json, הכינויים שבאנשים.json ואטלס.json נארזים לטבלה אחת קטנה, ל-LIBRARY.atlas.
// משמש את library-build.js ואת בדיקת השער ai-atlas.js. force: לאריזה גם בלי meta.approved (למדידה מקומית בלבד, לעולם לא ל-index.ts)
const fs = require("fs"), path = require("path");
const MAP = path.join(__dirname, "..", "..", "משרד", "עוזר-AI", "מפת-הספרייה");
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(MAP, f), "utf8")); } catch { return null; } };
const cut = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
const FIELDS = [["תקופה", "תקופה"], ["שנים", "שנים"], ["ארץ_מוצא", "ארץ מוצא"], ["ארצות_פעילות", "מקומות"], ["מקום_קבורה", "מקום קבורה"],
  ["רבותיו", "רבותיו"], ["תלמידיו", "תלמידיו"], ["קרובים", "קרובים"], ["ספריו", "ספריו"], ["ספרים_עליו", "ספרים עליו (שכתבו אחרים)"], ["מחלוקת", "מחלוקת בנתון"]];
function pack(force = false) {
  const out = { people: {}, alias: {}, ambiguous: [], eras: [], files: [] };
  const ap = read("אטלס-אנשים.json"), ppl = read("אנשים.json"), ae = read("אטלס.json");
  if (ap && (force || ap.meta?.approved === true)) {
    for (const p of ap.extra?.["אנשים"] || []) {
      const lines = [];
      for (const [k, label] of FIELDS) {
        const v = p[k]; if (!v) continue;
        if (Array.isArray(v)) { const xs = v.filter((x) => x && x.שם); if (xs.length) lines.push(label + ": " + xs.map((x) => x.שם + (x.קשר ? " (" + x.קשר + ")" : "") + (x.קבוצה ? " (קבוצה)" : "") + (x.לשון ? " — ״" + cut(x.לשון, 160) + "״" : "")).join("; ")); }
        else if (typeof v === "object" && v.ערך) lines.push(label + ": " + v.ערך + (v.לשון ? " — ״" + cut(v.לשון, 200) + "״" : ""));
      }
      const url = (String(p.מקור || "").match(/https?:\/\/\S+?(?=\)|,|\s|$)/) || [""])[0];
      if (lines.length) out.people[p.שם] = { url, lines };
    }
    out.files.push("אטלס-אנשים.json");
    // the names: every person's own name, and the aliases of אנשים.json that point to a person of the atlas
    for (const n of Object.keys(out.people)) out.alias[n] = n;
    if (ppl?.meta?.approved === true) {
      for (const [a, v] of Object.entries(ppl.extra?.["כינויים"] || {})) if (v && out.people[v.אדם]) out.alias[a] = v.אדם;
      out.ambiguous = (ppl.extra?.["דו-משמעי"] || []).map((x) => String(x.כינוי || "")).filter(Boolean);
    }
  }
  if (ae && (force || ae.meta?.approved === true)) {
    for (const e of ae.extra?.["ציר התקופות"] || []) if (e.תקופה && e.לשון) out.eras.push({ name: e.תקופה, line: cut(e.לשון, 260) + (e.חלוקה?.לשון ? " · " + cut(e.חלוקה.לשון, 200) : ""), url: (String(e.מקור || "").match(/https?:\/\/\S+?(?=\)|,|\s|$)/) || [""])[0] });
    out.files.push("אטלס.json");
  }
  return out;
}
module.exports = { pack };
if (require.main === module) { const p = pack(process.argv.includes("--force")); console.log(Object.keys(p.people).length + " אנשים, " + Object.keys(p.alias).length + " שמות, " + p.ambiguous.length + " דו-משמעיים, " + p.eras.length + " תקופות, " + Math.round(JSON.stringify(p).length / 1024) + "KB"); }
