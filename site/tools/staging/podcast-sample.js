// the podcast trial on STAGING only: node site/tools/staging/podcast-sample.js [tts model] [writer model]; the sample goes to משרד/זמני/podcast-sample.wav and .txt
// the podcast trial on STAGING: lists the speech models, then makes one sample and saves it as משרד/זמני/podcast-sample.wav (and the script beside it)
const fs = require('fs'), path = require('path');
const { STAGING, api, sql } = require('./api.js');
(async () => {
  const anon = (await api(STAGING, '/api-keys?reveal=true')).body.find(k => k.name === 'anon').api_key;
  const [{ k }] = await sql(STAGING, `select decrypted_secret k from vault.decrypted_secrets where name = 'mail_hook_key'`);
  const call = async (b) => { const r = await fetch(`https://${STAGING}.supabase.co/functions/v1/podcast`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ key: k, ...b }) }); return [r.status, await r.json().catch(() => ({}))]; };
  const [s1, m] = await call({ action: 'models' }); console.log('models', s1, JSON.stringify(m));
  const tts = process.argv[2] || (m.tts || []).find(x => /flash.*tts/.test(x)) || 'models/gemini-2.5-flash-preview-tts';
  const [s2, p] = await call({ action: 'sample', tts: tts.replace(/^models\//, ''), days: 60, writer: process.argv[3] || undefined });
  console.log('sample', s2, p.error || '', p.status || '', String(p.raw || '').slice(0, 300), p.detail || '', 'seconds=' + p.seconds, JSON.stringify(p.ms || {}), p.tts || '');
  if (p.wav) {
    fs.writeFileSync(path.join(__dirname, '..', '..', '..', 'משרד', 'זמני', 'podcast-sample.wav'), Buffer.from(p.wav, 'base64'));
    fs.writeFileSync(path.join(__dirname, '..', '..', '..', 'משרד', 'זמני', 'podcast-sample.txt'), (p.lines || []).map(l => l.who + ': ' + l.text).join('\n\n'));
    console.log('saved');
  } else if (p.lines) console.log(JSON.stringify(p.lines).slice(0, 600));
})().catch(e => console.log('ERR', e.message));
