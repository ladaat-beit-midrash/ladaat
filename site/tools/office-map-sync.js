// מפת המשרד ממקור אחד (המנהל הראשי, 27.11.2026: ״תעדכן את מפת המשרד. זה כבר יתעדכן אוטומטי?״).
// המקור: משרד\מנהל\מבנה-המשרד.json. כל שינוי במבנה נעשה שם, ואז:
//   node site\tools\office-map-sync.js
// הכלי כותב שני דברים:
//   1. משרד\מנהל\מפת-המשרד.html: מחליף רק את heads ו-depts (בין שני הסימנים office-map-sync), ואת תאריך העדכון בכותרת.
//   2. משרד\זמני\office-map.sql: ה-SQL של settings.office_map בחי. רק המנהל מריץ אותו.
// לחי לא נכנסים מזהי שיחות, קישורים ונתיבים לקבצים (update-253: ״אין במפה נתיבים לקבצים ואין מזהי שיחות״).
// מצב כל מחלקה (עובדת או מחכה) הכלי לא יודע, כי הוא לא רואה את השיחות. הוא לוקח את st מהקובץ, ובלעדיו ״ok״.
// --check: רק בודק את הקובץ ומדפיס מה היה נכתב, בלי לכתוב.
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const SRC = path.join(ROOT, "משרד", "מנהל", "מבנה-המשרד.json");
const HTML = path.join(ROOT, "משרד", "מנהל", "מפת-המשרד.html");
const SQL = path.join(ROOT, "משרד", "זמני", "office-map.sql");
const CHECK = process.argv.includes("--check");

const TYPES = new Set(["owner", "chief", "dept", "sub", "test", "doc", "proc"]);
const STATES = new Set(["ok", "busy", "off", "past"]);
const FULL_ID = /^local_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function fail(msg) { console.error("office-map-sync: " + msg); process.exit(1); }

const m = JSON.parse(fs.readFileSync(SRC, "utf8"));

// 1. בדיקת הקובץ: מזהים ייחודיים, סוג ומצב מוכרים, כותרת לכל רכיב
const seen = new Set();
function checkNode(o, where, type) {
  if (!o.id || !/^[a-z][a-z0-9.]*$/.test(o.id)) fail(where + ": מזהה חסר או לא תקין: " + JSON.stringify(o.id));
  if (seen.has(o.id)) fail("מזהה כפול: " + o.id);
  seen.add(o.id);
  if (!o.t) fail(o.id + ": אין t (שם)");
  const ty = o.type || type;
  if (ty && !TYPES.has(ty)) fail(o.id + ": סוג לא מוכר: " + ty);
  if (o.st && !STATES.has(o.st)) fail(o.id + ": מצב לא מוכר: " + o.st);
}
(m.flow || []).forEach((o) => checkNode(o, "flow"));
(m.heads || []).forEach((o) => checkNode(o, "heads"));
if (!(m.heads || []).some((o) => o.id === "chief")) fail("אין chief ב-heads: כפתור הצ'אט בשורה ״ניהול״ פותח אותו");
(m.depts || []).forEach((d) => { checkNode(d, "depts", "dept"); (d.kids || []).forEach((k) => checkNode(k, d.id, "sub")); });
const partial = [];
[...(m.heads || []), ...(m.depts || [])].forEach((o) => { if (o.session && !FULL_ID.test(o.session)) partial.push(o.id + " (" + o.session + ")"); });

// 2. מה עולה לחי: בלי session, handover ו-links
const pick = (o, keys) => { const r = {}; keys.forEach((k) => { if (o[k] !== undefined) r[k] = o[k]; }); return r; };
const NODE = ["id", "type", "t", "s", "st", "future", "d"];
const live = {
  updated: m.updated,
  flow: (m.flow || []).map((o) => pick(o, ["id", "t", "s", "d"])),
  heads: (m.heads || []).map((o) => pick(Object.assign({ st: "ok" }, o), NODE)),
  depts: (m.depts || []).map((d) => Object.assign(pick(Object.assign({ st: "ok" }, d), ["id", "t", "s", "st", "future", "d"]),
    { kids: (d.kids || []).map((k) => pick(Object.assign({ type: "sub", st: "ok" }, k), NODE)) })),
};
const json = JSON.stringify(live, null, 1);
if (json.includes("$json$")) fail("הטקסט מכיל $json$");
const sql =
`-- מפת המשרד בחי (settings 'office_map'), נוצר מ-משרד\\מנהל\\מבנה-המשרד.json ב-site/tools/office-map-sync.js. רק המנהל מריץ.
-- מחליף את המפה כולה. השיחות ב-office_chat נשמרות לפי מזהה הרכיב, ולכן רכיב שיצא מהמפה, השיחה שלו נשארת במסד ולא מוצגת.
insert into public.settings (key, value) values ('office_map', $json$
${json}
$json$::jsonb)
on conflict (key) do update set value = excluded.value;

-- בדיקה: select value->>'updated', jsonb_array_length(value->'depts') from public.settings where key = 'office_map';
`;

// 3. הקובץ המקומי: אותו מבנה, עם קישורים לשיחה, לדוח המסירה ולקבצים
const q = (s) => JSON.stringify(String(s));
function linkJs(l) { const [label, to] = l; return "[" + q(label) + ", " + (/^https?:/.test(to) ? q(to) : "F(" + q(to) + ")") + "]"; }
function linksOf(o) {
  const l = [];
  if (o.session && FULL_ID.test(o.session)) l.push("[" + q("פתיחת השיחה") + ", S(" + q(o.session) + ")]");
  if (o.handover) l.push("[" + q("דוח המסירה") + ", R(" + q(o.handover) + ")]");
  (o.links || []).forEach((x) => l.push(linkJs(x)));
  return "[" + l.join(", ") + "]";
}
function nodeJs(o, extra) {
  const parts = [];
  if (o.id) parts.push("id: " + q(o.id));
  if (o.type) parts.push("type: " + q(o.type));
  parts.push("t: " + q(o.t), "s: " + q(o.s || ""), "st: " + q(o.st || "ok"));
  if (o.future) parts.push("future: 1");
  parts.push("d: " + q(o.d || ""), "l: " + linksOf(o));
  if (extra) parts.push(extra);
  return "{ " + parts.join(", ") + " }";
}
const block = [
  "// <<office-map-sync: נוצר מ-משרד\\מנהל\\מבנה-המשרד.json. לא עורכים כאן ביד: משנים את ה-JSON ומריצים node site\\tools\\office-map-sync.js",
  "const heads = [",
  ...(m.heads || []).map((o) => "  " + nodeJs(o) + ","),
  "];",
  "const depts = [",
  ...(m.depts || []).map((d) => "  " + nodeJs(d, "\n    kids: [" + (d.kids || []).map((k) => nodeJs(Object.assign({ type: "sub" }, k))).join(",\n           ") + "]") + ","),
  "];",
  "// office-map-sync>>",
].join("\r\n");

let html = fs.readFileSync(HTML, "utf8");
const eol = html.includes("\r\n") ? "\r\n" : "\n";
const out = block.replace(/\r\n/g, eol);
let a = html.indexOf("// <<office-map-sync"), b = html.indexOf("// office-map-sync>>");
if (a >= 0 && b > a) {
  html = html.slice(0, a) + out + html.slice(b + "// office-map-sync>>".length);
} else {
  a = html.indexOf("const heads = [");
  b = html.indexOf("// the way every change");
  if (a < 0 || b < a) fail("לא נמצא המקום של heads ו-depts ב-מפת-המשרד.html");
  html = html.slice(0, a) + out + eol + html.slice(b);
}
const [y, mo, da] = String(m.updated || "").split("-");
if (da) html = html.replace(/מעודכן ל-[0-9.]+/, "מעודכן ל-" + Number(da) + "." + Number(mo) + "." + y);

if (CHECK) {
  console.log("הקובץ תקין: " + (m.depts || []).length + " מחלקות, " + seen.size + " רכיבים.");
} else {
  fs.writeFileSync(HTML, html);
  fs.mkdirSync(path.dirname(SQL), { recursive: true });
  fs.writeFileSync(SQL, sql);
  console.log("נכתבו: משרד\\מנהל\\מפת-המשרד.html ו-משרד\\זמני\\office-map.sql (" + (m.depts || []).length + " מחלקות). ה-SQL להרצה בחי, אצל המנהל.");
}
if (partial.length) console.log("בלי קישור לשיחה, כי המזהה לא מלא: " + partial.join(", "));
