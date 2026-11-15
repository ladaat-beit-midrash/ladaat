// prompts-to-settings: copies PROMPTS.base and PROMPTS.monthly from site/functions/ai/index.ts into the "ai" settings' own overrides,
// so the code and the management's settings hold the same text. --staging writes it to staging (api.js); --sql writes an SQL file for the
// live site (run with site/db/run.ps1), with the texts in base64 so no encoding on the way can change them. Changes nothing else.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'site', 'functions', 'ai', 'index.ts'), 'utf8');
const block = src.slice(src.indexOf('const PROMPTS'), src.indexOf('// PROMPTS-END'));
const obj = block.slice(block.indexOf('{'), block.lastIndexOf('}') + 1).replace(/^\s*\/\/.*$/gm, '');
const P = Function('return (' + obj + ')')();
const want = { base: P.base, monthly: P.monthly };
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const q = `update settings set value = jsonb_set(jsonb_set(value, '{prompts,base}', to_jsonb(convert_from(decode('${b64(want.base)}', 'base64'), 'UTF8'))),
  '{prompts,monthly}', to_jsonb(convert_from(decode('${b64(want.monthly)}', 'base64'), 'UTF8'))) where key = 'ai'
  returning md5(value->'prompts'->>'base') as base_md5, md5(value->'prompts'->>'monthly') as monthly_md5;`;
const md5 = (s) => require('crypto').createHash('md5').update(s, 'utf8').digest('hex');
console.log('code md5', md5(want.base), md5(want.monthly));
if (process.argv[2] === '--sql') { fs.writeFileSync(process.argv[3], q); console.log('written', process.argv[3]); }
if (process.argv[2] === '--staging') {
  const { STAGING, sql } = require(path.join(ROOT, 'site', 'tools', 'staging', 'api.js'));
  sql(STAGING, q).then((r) => console.log('staging', JSON.stringify(r)));
}
