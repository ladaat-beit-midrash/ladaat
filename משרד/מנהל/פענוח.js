// decodes run.ps1 JSON. On Windows (PowerShell 5.1) the Hebrew comes out as cp1252 mojibake and is turned back here;
// in the cloud (pwsh, Linux) it is already proper UTF-8 and is left as it is (14.12.2026: it used to become '?').
// The output is written as UTF-8 bytes, whatever the console's locale.
//   node משרד/מנהל/פענוח.js <file.json>          the rows of משרד/מנהל/בדיקה.sql
//   node משרד/מנהל/פענוח.js <file.json> --all    any rows: every value, joined by ' | '
const fs = require('fs');
const m = {8364:128,8218:130,402:131,8222:132,8230:133,8224:134,8225:135,710:136,8240:137,352:138,8249:139,338:140,381:142,8216:145,8217:146,8220:147,8221:148,8226:149,8211:150,8212:151,732:152,8482:153,353:154,8250:155,339:156,382:158,376:159};
// text that is not mojibake (a character no cp1252 byte makes, or bytes that are not UTF-8) is already right: returned unchanged
const fix = (t) => {
  t = t == null ? '' : String(t); const b = [];
  for (const ch of t) { const c = ch.codePointAt(0); const v = c < 256 ? c : m[c]; if (v === undefined) return t; b.push(v); }
  const out = Buffer.from(b).toString('utf8');
  return out.includes('�') ? t : out;
};
module.exports = { fix };
if (require.main === module) {
  const say = (line) => fs.writeSync(1, Buffer.from(line + '\n', 'utf8'));
  const s = fs.readFileSync(process.argv[2], 'utf8').replace(/^﻿/, '');
  if (!s.trim()) { say('nothing new'); process.exit(0); }
  let rows = JSON.parse(s); if (!Array.isArray(rows)) rows = [rows];
  if (process.argv.includes('--all')) for (const r of rows) say('-- ' + Object.values(r).map((v) => fix(typeof v === 'object' && v ? JSON.stringify(v) : v)).join(' | '));
  else for (const r of rows) say([r.k, r.type, r.t, '|', fix(r.txt), r.name ? '| ' + fix(r.name) : ''].join(' ').trimEnd());
}
