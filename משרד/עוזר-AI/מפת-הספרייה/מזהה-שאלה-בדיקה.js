// מממש את שכבה 1 רק מתוך מזהה-שאלה.json, כמו שהמשלב יעשה, ובודק את tests
// node משרדעוזר-AIמפת-הספרייהמזהה-שאלה-בדיקה.js <נתיב מלא ל-מזהה-שאלה.json>
const j = require(process.argv[2]);
const P = j.patterns.map((p) => ({ ...p, R: new RegExp(p.re), G: new RegExp(p.re, "g") }));
const intents = P.filter((p) => p.id.startsWith("intent-")).sort((a, b) => a.order - b.order), doms = P.filter((p) => p.id.startsWith("domain-"));
let bad = 0;
for (const t of j.tests) {
  const s = t.q.replace(/\s+/g, " ").trim();
  const it = intents.find((p) => p.R.test(s));
  const sc = doms.map((d) => ({ d: d.domain, n: (s.match(d.G) || []).length })); const top = Math.max(...sc.map((x) => x.n));
  let domain = top ? sc.find((x) => x.n === top).d : undefined; if (it && it.domain) domain = it.domain;
  const dbl = j.extra.double.books.find((b) => s.includes(b)); if (dbl && new RegExp(j.extra.double.personIf).test(s)) domain = "people";
  const e = t.expect;
  if ((e.intent && e.intent !== (it && it.intent)) || (e.action && e.action !== (it && it.action)) || (e.domain && e.domain !== domain)) { bad++; console.log("✗", t.q, JSON.stringify(e), "→", it && it.intent, it && it.action, domain); }
}
console.log(bad ? bad + " כשלים" : "מהקובץ: כל " + j.tests.length + " הבדיקות עוברות");
