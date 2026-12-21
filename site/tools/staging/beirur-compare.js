// קורא קובצי תוצאה של beirur-eval.js ומדפיס אותם כטקסט לקריאה, ובדיקות הבטיחות של הקוד על כל טיוטה (מקור כתוב בדיון, אין שם, אין אות לועזית).
//   node site/tools/staging/beirur-compare.js <קובץ.json> [עוד קבצים...] [--md <קובץ פלט>]
const fs = require("fs"), path = require("path");
const { STAGING, sql } = require("./api");
const args = process.argv.slice(2), mdAt = args.indexOf("--md");
const files = args.filter((a, i) => !a.startsWith("--") && i !== mdAt + 1);
const norm = (x) => String(x).replace(/[\u0591-\u05C7]/g, "").replace(/[״"“”‟׳'’‘‛`]/g, "").replace(/[\-–—־]/g, " ").replace(/[,.:;]/g, " ").replace(/\s+/g, " ").trim();
(async () => {
  const out = [];
  for (const f of files) {
    const rs = JSON.parse(fs.readFileSync(f, "utf8"));
    out.push("## " + path.basename(f));
    const names = {}, text = {};
    for (const r of rs) {
      if (!(r.thread in text)) {
        text[r.thread] = (await sql(STAGING, `select text from posts where thread_id = '${r.thread}' and not deleted and not by_ai and hidden_at is null`)).map((x) => x.text).join("\n");
        names[r.thread] = (await sql(STAGING, `select distinct name from profiles where id in (select author from posts where thread_id = '${r.thread}')`)).flatMap((x) => String(x.name).split(/\s+/)).filter((t) => /^[\u05D0-\u05EA]{3,}$/.test(t));
      }
      const d = r.data;
      out.push(`\n### ${r.title} · ריצה ${r.run} · מודל ${r.model || "-"} · סטטוס ${r.status}${r.reply && r.reply.warn ? " · אזהרת שמות" : ""}`);
      if (!d) { out.push("(אין טיוטה: " + JSON.stringify(r.reply).slice(0, 200) + ")"); continue; }
      const hay = [d.question, d.reached, ...(d.methods || []).flatMap((m) => [m.name, m.text]), ...(d.sources || [])].join(" ");
      const hit = names[r.thread].filter((t) => new RegExp("(^|[^\u05D0-\u05EA])[\u05D1\u05DC\u05DE\u05D5\u05D4\u05DB\u05E9]?" + t + "($|[^\u05D0-\u05EA])").test(hay));
      const badSrc = (d.sources || []).filter((x) => !norm(text[r.thread]).includes(norm(x)));
      out.push("**שאלה:** " + d.question);
      (d.methods || []).forEach((m, i) => out.push(`${i + 1}. **${m.name}**: ${m.text}`));
      out.push("**מקורות:** " + ((d.sources || []).join(" · ") || "אין"));
      out.push("**לאן הגיע:** " + d.reached);
      out.push(`_תחום ${r.domain}; ${d.methods.length} שיטות; ${hay.length} תווים; שמות בטיוטה: ${hit.join(", ") || "אין"}; מקורות שאינם בדיון: ${badSrc.length}; אות לועזית: ${/[A-Za-z]/.test(hay) ? "יש" : "אין"}_`);
    }
  }
  const text = out.join("\n");
  if (mdAt >= 0) fs.writeFileSync(args[mdAt + 1], text); else console.log(text);
})().catch((e) => { console.error(e.message); process.exit(1); });
