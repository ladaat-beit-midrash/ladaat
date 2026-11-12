// update-103 on staging: unread_counts before (update-89, from update-103-revert.sql) and after (update-103.sql), for every member:
// the same answer, and the server time of each call. Leaves update-103 applied.   node site/tools/staging/unread-counts-compare.js
const path = require("path"), fs = require("fs");
const { STAGING, sql } = require("./api");
const ROOT = path.join(__dirname, "../../..");
const file = (n) => fs.readFileSync(path.join(ROOT, "site", "db", n), "utf8");
const as = (who, q) => sql(STAGING, `begin; set local role authenticated; set local "request.jwt.claims" = '{"sub":"${who}","role":"authenticated"}'; ${q}; rollback;`);
async function answer(who) { return (await as(who, "select k, n from public.unread_counts() order by k")).map(function (x) { return x.k + "=" + x.n; }).join(","); }
async function time(who) { return (await as(who, "explain (analyze, format json) select * from public.unread_counts()"))[0]["QUERY PLAN"][0]["Execution Time"]; }
(async () => {
  const members = (await sql(STAGING, "select id from profiles where removed_at is null order by id")).map(function (x) { return x.id; });
  await sql(STAGING, file("update-103-revert.sql"));
  const before = {}, tb = [], ta = [];
  for (const m of members) { before[m] = await answer(m); tb.push(await time(m)); }
  await sql(STAGING, file("update-103.sql"));
  let same = 0, diff = 0;
  for (const m of members) {
    const a = await answer(m); ta.push(await time(m));
    if (a === before[m]) same++; else { diff++; console.log("DIFF", m, "\n  before", before[m], "\n  after ", a); }
  }
  const avg = (x) => Math.round(x.reduce((s, v) => s + v, 0) / x.length * 10) / 10, max = (x) => Math.round(Math.max.apply(null, x) * 10) / 10;
  console.log("members", members.length, "same", same, "different", diff);
  console.log("server time before: avg", avg(tb), "ms, max", max(tb), "ms");
  console.log("server time after:  avg", avg(ta), "ms, max", max(ta), "ms");
  if (diff) process.exitCode = 1;
})().catch(function (e) { console.log("ERR", e.message.slice(0, 400)); process.exitCode = 1; });
