// decodes run.ps1 JSON whose Hebrew came out as cp1252 mojibake
const fs = require('fs');
let s = fs.readFileSync(process.argv[2], 'utf8').replace(/^﻿/, '');
const m = {8364:128,8218:130,402:131,8222:132,8230:133,8224:134,8225:135,710:136,8240:137,352:138,8249:139,338:140,381:142,8216:145,8217:146,8220:147,8221:148,8226:149,8211:150,8212:151,732:152,8482:153,353:154,8250:155,339:156,382:158,376:159};
const fix = t => { const b = []; for (const ch of String(t)) { const c = ch.codePointAt(0); b.push(c < 256 ? c : (m[c] ?? 63)); } return Buffer.from(b).toString('utf8'); };
if (!s.trim()) { console.log('nothing new'); process.exit(0); }
let rows = JSON.parse(s); if (!Array.isArray(rows)) rows = [rows];
for (const r of rows) console.log(r.k, r.type, r.t, '|', r.k === 'bug' ? r.txt : fix(r.txt), r.name ? '| ' + fix(r.name) : '');
