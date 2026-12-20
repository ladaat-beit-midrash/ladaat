// בדיקת conceptModest (ספרינט 20.12, סבב 3): התשובה הצנועה מהמקומות המרכזיים שנקראו, כשהכותב אמר ״לא מצאתי״. הקוד נחתך מ-index.ts (בין הסמנים).
// הנתונים: אותם מקומות מרכזיים מספריא, בדיוק כמו conceptCentral. הרצה: node site/tools/staging/concept-modest-test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8");
let code = src.slice(src.indexOf("// CONCEPT_MODEST_BEGIN"), src.indexOf("// CONCEPT_MODEST_END")).replace("(material: string, re?: RegExp): string", "(material, re)").replace("const lines: string[]", "const lines").replace("(x: string) => re.test", "(x) => re.test").replace("(x: string) => String", "(x) => String");
const conceptModest = new Function(code + "\nreturn conceptModest;")();
const plain = (x) => String(x || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "");
const ROWS = [
  ["מצוות צריכות כוונה", ["Rosh Hashanah 28b", "Pesachim 114b", "Shulchan Arukh, Orach Chayim 60:4"], /כוונה|כונה|צריכות/],
  ["פסיק רישיה", ["Shabbat 41b", "Shabbat 75a"], /פסיק רישא|פסיק רישיה|מתכוין|מתכוון/],
];
async function material(refs, re) {
  const blocks = [], segsAll = [];
  for (const ref of refs) {
    const j = await (await fetch("https://www.sefaria.org/api/v3/texts/" + encodeURIComponent(ref.replace(/ /g, "_")) + "?version=hebrew")).json().catch(() => null);
    let t = j?.versions?.[0]?.text || ""; const segs = (Array.isArray(t) ? t.flat(3) : [t]).map((x) => String(x || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
    if (!segs.length) continue; const keep = segs.filter((x) => re.test(plain(x)));
    blocks.push("מקום: " + (j.heRef || ref) + "\n" + (keep.length ? keep : segs.slice(0, 2)).join("\n").slice(0, 2500)); segsAll.push(...segs);
  }
  return { mat: blocks.join("\n\n"), segsAll };
}
(async () => {
  let bad = 0; const ck = (ok, what) => { console.log((ok ? "✓ " : "✗ ") + what); if (!ok) bad++; };
  for (const [name, refs, re] of ROWS) {
    const { mat, segsAll } = await material(refs, re);
    const out = conceptModest(mat, re); console.log(out.split("\n").map((l) => "    " + l.slice(0, 150)).join("\n"));
    const lines = out.split("\n").slice(1);
    ck(out.startsWith("מצאתי את המקומות המרכזיים בעניין:"), name + ": הפתיחה");
    ck(lines.length === mat.split("\n\nמקום: ").length, name + ": שורה לכל מקום (" + lines.length + ")");
    ck(lines.every((l) => { const q = (l.match(/: ״(.+)״$/) || [])[1]; if (!q) console.log('   no q: ' + l.slice(0, 60)); return q && segsAll.some((s) => plain(s).replace(/\s+/g, " ").includes(plain(q.replace(/…$/, "")).replace(/\s+/g, " "))); }), name + ": כל ציטוט הוא לשון המקור כלשונו");
    ck(lines.filter((l) => re.test(plain(l))).length >= Math.ceil(lines.length / 2), name + ": הציטוט מהקטע שיש בו מילות הנושא");
  }
  ck(conceptModest("", /x/) === "", "חומר ריק ← ריק");
  ck(conceptModest("מקום: א\n", undefined) === "" && conceptModest("בלי מבנה", undefined) === "", "מבנה שבור ← ריק");
  ck(conceptModest("מקום: משנה א\nאחת שתיים שלוש ארבע", undefined).includes("משנה א: ״אחת שתיים שלוש ארבע״"), "בלי מילות נושא: תחילת הקטע");
  process.exit(bad ? 1 : 0);
})();
