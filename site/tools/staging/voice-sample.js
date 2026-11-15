// voice-sample: a check of the AI's voice on STAGING only (api.js refuses the live site). Copies base and monthly from the code into staging's
// settings (prompts-to-settings), then asks, as the single test member on the free route and through the gate: a summary of the richest open
// thread, and an answer about each of the two richest. Writes משרד/זמני/voice-sample.txt; prints no key and no token.
//   node site/tools/staging/voice-sample.js            (deploy ai to staging first: node site/tools/staging/deploy-fn.js ai)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { STAGING, api, sql, ROOT } = require('./api.js');
const BASE = `https://${STAGING}.supabase.co`;
(async () => {
  execFileSync(process.execPath, [path.join(ROOT, 'site', 'tools', 'prompts-to-settings.js'), '--staging'], { stdio: 'inherit' });
  const keys = (await api(STAGING, '/api-keys?reveal=true')).body;
  const svc = keys.find(k => k.name === 'service_role').api_key, anon = keys.find(k => k.name === 'anon').api_key;
  const [{ email }] = await sql(STAGING, `select email from profiles where name = 'רווק בדיקה'`);
  const g = await (await fetch(BASE + '/auth/v1/admin/generate_link', { method: 'POST', headers: { apikey: svc, Authorization: 'Bearer ' + svc, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'magiclink', email }) })).json();
  const tok = new URLSearchParams(((await fetch(g.action_link, { redirect: 'manual' })).headers.get('location') || '').split('#')[1] || '').get('access_token');
  if (!tok) throw new Error('no token');
  const ths = await sql(STAGING, `select t.title, t.space_id, string_agg(coalesce(pr.name,'?') || ': ' || p.text, E'\n\n' order by p.created_at) txt
    from threads t join spaces s on s.id = t.space_id join posts p on p.thread_id = t.id left join profiles pr on pr.id = p.author
    where s.is_public and p.hidden_at is null and p.text not like 'הודעת הדגמה%' and p.text not like 'בדיקה:%' group by t.id order by sum(length(p.text)) desc limit 2`);
  const call = async (kind, th, input) => (await (await fetch(BASE + '/functions/v1/ai', { method: 'POST', headers: { apikey: anon, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, input, spaces: [th.space_id], engine: 'gemini' }) })).json());
  const out = [];
  const s = await call('summary', ths[0], 'תפקידך כאן לסכם.\nסכם את הדיון הבא. מבנה הסיכום:\nנושא הדיון\nהעמדות העיקריות (מי טען מה ובאיזה נימוק)\nשאלות פתוחות להמשך\n\nכתוב כל כותרת בשורה נפרדת, ומתחתיה תבליטים שמתחילים ב-•. שמור על הקול של כל כותב. בלי Markdown.\n\nהחומר:\n' + ths[0].txt.slice(0, 9000));
  out.push('## סיכום · ' + ths[0].title, s.text || JSON.stringify(s));
  for (const th of ths) {
    const a = await call('ask', th, 'חבר פונה אליך באופן פרטי, בחלונית צד; התשובה שלך לא מתפרסמת בפורום.\nנושא השרשור: ' + th.title + '\n\nהתוכן:\n' + th.txt.slice(0, 9000) + '\n\nהשאלה: מה לדעתך הנקודה החזקה ביותר כאן, ומה עדיין לא ברור?');
    out.push('## תשובת עוזר · ' + th.title, a.text || JSON.stringify(a));
  }
  fs.writeFileSync(path.join(ROOT, 'משרד', 'זמני', 'voice-sample.txt'), out.join('\n\n'));
  console.log('done');
})().catch(e => console.log('ERR', e.message));
