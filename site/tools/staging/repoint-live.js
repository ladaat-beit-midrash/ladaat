// Every update from 57 up brings back the functions that call the LIVE project (pg_cron's jobs: related_call, welcome_call...). On staging they must
// point at staging (privacy-leaks.js checks it). Shared by weekly.js and the "order" suite of sql-tests.js. Throws when it fails.
const { STAGING, sql } = require("./api");
const LIVE = "jclvtrmxlqnuxopfcwyv";
async function repointLive() {
  if (STAGING === LIVE) throw new Error("staging and live are the same project");
  const rows = await sql(STAGING, `select pg_get_functiondef(p.oid) d from pg_proc p where p.prokind = 'f' and p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and position('${LIVE}' in pg_get_functiondef(p.oid)) > 0`);
  for (const r of rows) await sql(STAGING, r.d.split(LIVE).join(STAGING));
  return rows.length;
}
// the API answers with the quotes escaped (\"), so the pattern allows an optional backslash before each quote
const BENIGN = /schema \\?"cron\\?" does not exist|cannot change return type of existing function/;
module.exports = { repointLive, BENIGN };
