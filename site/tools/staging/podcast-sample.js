// the podcast trial on STAGING only:
//   node site/tools/staging/podcast-sample.js script [writer]      the script and the code's checks only (no voices)
//   node site/tools/staging/podcast-sample.js full [writer] [tts]  the whole sample: משרד/זמני/podcast-sample.wav and .txt
const fs = require('fs'), path = require('path');
const { STAGING, api, sql } = require('./api.js');
const OUT = path.join(__dirname, '..', '..', '..', 'משרד', 'זמני');
(async () => {
  const [mode, writer, tts] = process.argv.slice(2);
  const anon = (await api(STAGING, '/api-keys?reveal=true')).body.find(k => k.name === 'anon').api_key;
  const [{ k }] = await sql(STAGING, `select decrypted_secret k from vault.decrypted_secrets where name = 'mail_hook_key'`);
  const t0 = Date.now();
  const r = await fetch(`https://${STAGING}.supabase.co/functions/v1/podcast`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: k, action: 'sample', days: 60, scriptOnly: mode !== 'full', writer: writer || undefined, tts: tts || undefined }) });
  const p = await r.json().catch(() => ({}));
  console.log(r.status, (Date.now() - t0) + 'ms', p.error || '', p.detail || '', 'seconds=' + (p.seconds || '-'), JSON.stringify(p.ms || {}));
  console.log('checks failed: ' + JSON.stringify(p.bad || []));
  const txt = (p.lines || []).map(l => l.who + ': ' + l.text).join('\n\n');
  fs.writeFileSync(path.join(OUT, 'podcast-sample.txt'), txt);
  if (p.material) fs.writeFileSync(path.join(OUT, 'podcast-material.txt'), p.material);
  if (p.wav) { fs.writeFileSync(path.join(OUT, 'podcast-sample.wav'), Buffer.from(p.wav, 'base64')); console.log('wav saved'); }
})().catch(e => console.log('ERR', e.message));
