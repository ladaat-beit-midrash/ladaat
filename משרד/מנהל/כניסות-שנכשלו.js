// לדעת · כניסות שנכשלו (אבטחה ופרטיות, 27.11.2026, סיכון 3.3, המנהל אישר). קריאה בלבד, חלק מהבדיקה החודשית (ב-9 לחודש).
// קורא את יומן הכניסות של Supabase (auth_logs) ב-24 השעות האחרונות, וסופר כניסות בסיסמה שנכשלו (invalid_credentials).
// היומן שומר רק כיום אחד אחורה (במסלול החינמי; בקשה רחבה יותר מחזירה 0, נבדק 27.11). לכן הכלי רץ כל יום, ומוסיף שורה ל-
// משרדסיכומיםכניסות-שנכשלו.md. הבדיקה החודשית קוראת את הקובץ הזה.
// כניסה שנכשלה נרשמת בלי החשבון, רק עם הכתובת שממנה באה (נבדק באתר הבדיקה ב-27.11). לכן הספירה היא לפי יום ולפי כתובת.
//   node משרד\מנהל\כניסות-שנכשלו.js            האתר החי. רק המנהל, כי זה המפתח של החי. המפתח נקרא כמו ב-auth-limits.js ולא מודפס.
//   node משרד\מנהל\כניסות-שנכשלו.js --staging  אתר הבדיקה, דרך site\tools\staging\api.js.
// התראה למנהל: יותר מ-20 כישלונות ביום מכתובת אחת, או יותר מ-60 ביום בסך הכול. כתובת מוצגת בלי הספרה האחרונה (212.76.121.x).
// הערה: חברים שיושבים מאחורי נטפרי חולקים כתובת. 20 כישלונות מכתובת כזו יכולים להיות גם כמה חברים ששכחו סיסמה, ולכן ההתראה היא לבדיקה ולא לחסימה.
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..", "..");
const STAGING_MODE = process.argv.includes("--staging");
const LIVE = "jclvtrmxlqnuxopfcwyv";
const PER_ADDR = 20, PER_DAY = 60;
const DAYS = 1;
const OUT = path.join(ROOT, "משרד", "סיכומים", "כניסות-שנכשלו.md");

async function logs(q, start, end) {
  const qs = "?sql=" + encodeURIComponent(q) + "&iso_timestamp_start=" + start.toISOString() + "&iso_timestamp_end=" + end.toISOString();
  if (STAGING_MODE) {
    const { STAGING, api } = require(path.join(ROOT, "site", "tools", "staging", "api.js"));
    return (await api(STAGING, "/analytics/endpoints/logs" + qs)).body;
  }
  const key = fs.readFileSync(path.join(ROOT, "site", "secrets.txt"), "utf8").split(/\r?\n/).find((l) => /^\s*sbp_\S+\s*$/.test(l)).trim();
  const r = await fetch("https://api.supabase.com/v1/projects/" + LIVE + "/analytics/endpoints/logs" + qs, { headers: { Authorization: "Bearer " + key } });
  return r.json();
}

(async () => {
  const end = new Date(), start = new Date(Date.now() - DAYS * 864e5);
  const q = "select toString(toDate(timestamp)) as day, extract(event_message, '\"remote_addr\":\"([^\"]+)\"') as addr, count(*) as n " +
    "from logs where source = 'auth_logs' and event_message like '%invalid_credentials%' and event_message like '%/token%' group by day, addr order by day";
  const b = await logs(q, start, end);
  if (!b || !Array.isArray(b.result)) { console.log("✗ היומן לא נקרא: " + JSON.stringify(b).slice(0, 200)); process.exit(1); }
  const mask = (a) => String(a || "?").replace(/\.\d+$/, ".x").replace(/:[0-9a-f]*$/i, ":x");
  const byDay = {};
  for (const r of b.result) (byDay[r.day] = byDay[r.day] || []).push({ addr: mask(r.addr), n: +r.n });
  const total = b.result.reduce((s, r) => s + +r.n, 0);
  const alerts = [];
  for (const [day, rows] of Object.entries(byDay)) {
    const sum = rows.reduce((s, r) => s + r.n, 0);
    if (sum > PER_DAY) alerts.push(day + ": " + sum + " כישלונות ביום");
    for (const r of rows) if (r.n > PER_ADDR) alerts.push(day + ": " + r.n + " כישלונות מהכתובת " + r.addr);
  }
  const top = b.result.slice().sort((x, y) => y.n - x.n)[0];
  console.log((STAGING_MODE ? "אתר הבדיקה" : "האתר החי") + ", 24 שעות: " + total + " כניסות בסיסמה שנכשלו" + (top ? ", הכי הרבה מכתובת אחת: " + top.n : "") + ".");
  if (!STAGING_MODE) {
    if (!fs.existsSync(OUT)) fs.writeFileSync(OUT, "# כניסות בסיסמה שנכשלו באתר החי, שורה לכל יום (משרד\\מנהל\\כניסות-שנכשלו.js)\n\n| תאריך | סך הכול | הכי הרבה מכתובת אחת | התראה |\n|---|---|---|---|\n");
    fs.appendFileSync(OUT, "| " + end.toISOString().slice(0, 10) + " | " + total + " | " + (top ? top.n + " (" + mask(top.addr) + ")" : "0") + " | " + (alerts.length ? "כן" : "") + " |\n");
  }
  if (alerts.length) { console.log("התראה למנהל:"); alerts.forEach((a) => console.log("  " + a)); process.exit(2); }
  console.log("אין התראה (הסף: " + PER_ADDR + " ביום מכתובת אחת, " + PER_DAY + " ביום בסך הכול).");
})().catch((e) => { console.log("✗ " + String(e.message || e).slice(0, 200)); process.exit(1); });
