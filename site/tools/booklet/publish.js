// Puts a booklet on the site: the PDF into the private bucket "booklets", and its row into the table booklets (update-211).
// Staging only (api.js refuses the live site); on the live site the manager does the same: the file into the bucket, and the row by SQL
// (the script prints that SQL, to run as it is).
//   node site\tools\booklet\publish.js --pdf <file> --month 2026-10-20 --line "<a short line>" [--final]
//   --final: not a trial (without it the booklet is marked ״מודל ניסיון״)
const fs = require("fs"), path = require("path");
const { STAGING, api, sql } = require("../staging/api.js");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const named = new Intl.DateTimeFormat("he-u-ca-hebrew", { timeZone: "Asia/Jerusalem", month: "long", year: "numeric" });
function gematriaYear(y) {
  const L = [[400, "ת"], [300, "ש"], [200, "ר"], [100, "ק"], [90, "צ"], [80, "פ"], [70, "ע"], [60, "ס"], [50, "נ"], [40, "מ"], [30, "ל"], [20, "כ"], [10, "י"], [9, "ט"], [8, "ח"], [7, "ז"], [6, "ו"], [5, "ה"], [4, "ד"], [3, "ג"], [2, "ב"], [1, "א"]];
  let n = y % 1000, s = ""; for (const [v, c] of L) while (n >= v) { if (n === 15 || n === 16) { s += n === 15 ? "טו" : "טז"; n = 0; break; } s += c; n -= v; }
  return s.slice(0, -1) + "״" + s.slice(-1);
}
(async () => {
  const file = arg("pdf"), at = new Date((arg("month") || "") + "T12:00:00+02:00");
  if (!file || !fs.existsSync(file) || isNaN(at)) throw new Error("--pdf <קובץ> --month <תאריך בתוך החודש> חסרים");
  // the id sorts by the order of the months from Tishrei (Intl gives the Hebrew month by name only)
  const ORDER = { "תשרי": 1, "חשוון": 2, "כסלו": 3, "טבת": 4, "שבט": 5, "אדר": 6, "אדר א׳": 6, "אדר ב׳": 7, "ניסן": 8, "אייר": 9, "סיוון": 10, "תמוז": 11, "אב": 12, "אלול": 13 };
  const n = Object.fromEntries(named.formatToParts(at).map((x) => [x.type, x.value]));
  const mon = n.month.replace(/^ב/, "");
  if (!ORDER[mon]) throw new Error("חודש לא מוכר: " + mon);
  const id = n.year + "-" + String(ORDER[mon]).padStart(2, "0");
  const monthName = mon + " " + gematriaYear(+n.year);
  const buf = fs.readFileSync(file), pages = (buf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
  const objectPath = id + ".pdf";
  // the service key of the staging project, read through the management API, kept in memory only
  const keys = await api(STAGING, "/api-keys?reveal=true");
  const key = (keys.body || []).find((k) => k.name === "service_role" || k.type === "secret");
  if (!key || !key.api_key) throw new Error("לא נמצא מפתח שירות לפרויקט הניסיון");
  const r = await fetch("https://" + STAGING + ".supabase.co/storage/v1/object/booklets/" + objectPath, {
    method: "POST", body: buf, headers: { Authorization: "Bearer " + key.api_key, apikey: key.api_key, "Content-Type": "application/pdf", "x-upsert": "true" } });
  if (!r.ok) throw new Error("ההעלאה נכשלה: " + r.status + " " + (await r.text()).slice(0, 200));
  const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const row = `insert into public.booklets (id, month_name, line, path, pages, trial) values (${q(id)}, ${q(monthName)}, ${q(arg("line", ""))}, ${q(objectPath)}, ${pages}, ${process.argv.includes("--final") ? "false" : "true"})
on conflict (id) do update set month_name = excluded.month_name, line = excluded.line, path = excluded.path, pages = excluded.pages, trial = excluded.trial;`;
  await sql(STAGING, row);
  console.log("עלה לניסיון: booklets/" + objectPath + " · " + monthName + " · " + pages + " עמודים\nלחי (המנהל): הקובץ לדלי booklets בנתיב " + objectPath + ", ואז:\n" + row);
})().catch((e) => { console.error("נכשל: " + e.message); process.exit(1); });
