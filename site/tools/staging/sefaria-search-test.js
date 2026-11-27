// חיפוש מילים בכל הטקסט דרך ספריא (sources, action "search"; המנהל אישר 27.11.2026, במקום R2). אתר הניסיון בלבד.
//   node site/tools/staging/sefaria-search-test.js
// 1. ״טלטול מן הצד״ מחזיר מקומות עם מראה מקום בעברית, קטע קצר וקישור לספריא, ובהם שבת מג ב.
// 2. אותו חיפוש שוב: מהמטמון, מהר. 3. בלי כניסה: 401. 4. בקשה ריקה: 400.
const path = require("path");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session("married");
  const call = (b, auth = true) => fetch(lib.SB + "/functions/v1/sources", { method: "POST",
    headers: { apikey: lib.anonKey(), ...(auth ? { Authorization: "Bearer " + a.s.access_token } : {}), "content-type": "application/json" }, body: JSON.stringify(b) })
    .then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) }));
  let x = await call({ action: "search", q: "טלטול מן הצד", size: 6 });
  const rs = x.j.results || [];
  if (x.status !== 200 || !rs.length) fail("1. אין תוצאות (" + x.status + ")");
  else if (!rs.every((r) => r.heRef && r.text && /^https:\/\/www\.sefaria\.org\//.test(r.url))) fail("1. תוצאה בלי מראה מקום, קטע או קישור");
  else if (!rs.some((r) => /^שבת מ״ג ב/.test(r.heRef))) fail("1. שבת מג ב לא בתוצאות: " + rs.map((r) => r.heRef).join(" | "));
  else console.log("1. " + rs.length + " מקומות: " + rs.map((r) => r.heRef).join(" | "));
  const t = Date.now(); x = await call({ action: "search", q: "טלטול מן הצד", size: 6 });
  if (x.status !== 200 || Date.now() - t > 1500) fail("2. החיפוש השני לא מהמטמון (" + (Date.now() - t) + " מ״ש)"); else console.log("2. מהמטמון: " + (Date.now() - t) + " מ״ש");
  x = await call({ action: "search", q: "שבת" }, false);
  if (x.status !== 401) fail("3. בלי כניסה: " + x.status); else console.log("3. בלי כניסה: 401");
  x = await call({ action: "search", q: " " });
  if (x.status !== 400) fail("4. בקשה ריקה: " + x.status); else console.log("4. בקשה ריקה: 400");
  // מחבר או ספר בראש החיפוש (משה 27.11.2026, ״תשפר!״): רק בספריו
  const only = async (n, q, re) => {
    const y = await call({ action: "search", q, size: 6 }), r = y.j.results || [];
    if (y.status !== 200 || !r.length) fail(n + ". ״" + q + "״: אין תוצאות (" + y.status + ")");
    else if (!r.every((z) => re.test(z.heRef))) fail(n + ". ״" + q + "״: גם מקומות שאינם בספריו: " + r.map((z) => z.heRef).join(" | "));
    else console.log(n + ". ״" + q + "״: " + r.map((z) => z.heRef).join(" | "));
  };
  await only(5, "רמבם ארץ ישראל", /^(?:משנה תורה|מורה נבוכים)/);
  await only(6, "רמב״ן ארץ ישראל", /^רמב["״]ן/);
  await only(7, "משנה ברורה מוקצה", /^משנה ברורה/);
  // מילה אחת שאינה ראשי תיבות היא נושא, לא ספר: ״תורה לשמה״ מחפש בכל הספרייה
  x = await call({ action: "search", q: "תורה לשמה", size: 6 });
  if (!(x.j.results || []).some((z) => !/^(?:בראשית|שמות|ויקרא|במדבר|דברים)/.test(z.heRef))) fail("8. ״תורה לשמה״ חיפש רק בחומש");
  else console.log("8. ״תורה לשמה״: בכל הספרייה");
  if (bad) process.exit(1);
  console.log("חיפוש המילים דרך ספריא: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
