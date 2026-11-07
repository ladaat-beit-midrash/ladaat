// Does the keyset paging of site\db.js (afterRow) read every row exactly once through the REAL PostgREST, with awkward values?
// On STAGING only: writes 2,500 texts with quotes, commas, parentheses and backslashes into site_texts (a table anyone may read), pages
// through them with the public key exactly as the page does, then removes them.   Run: node site\tools\staging\keyset-test.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const { STAGING, api, sql, ROOT } = require("./api");

// afterRow, taken from site\db.js itself so the test checks the code that runs
const src = fs.readFileSync(path.join(ROOT, "site", "db.js"), "utf8");
const fn = /function afterRow\(cols, row\) \{[\s\S]*?\n  \}\n/.exec(src)[0];
const box = {}; vm.createContext(box); vm.runInContext(fn + "this.afterRow = afterRow;", box);

(async () => {
  const keys = await api(STAGING, "/api-keys?reveal=false");
  const pub = keys.body.find((k) => k.type === "publishable" || k.name === "anon").api_key;
  const N = 2500, mark = "keyset-test:";
  const values = Array.from({ length: N }, (_, i) => mark + `ת"ג, (${String(i).padStart(4, "0")}) \\ "כ" ,.)(`);
  await sql(STAGING, `delete from site_texts where key like '${mark}%'; insert into site_texts (key, value) select k, '"x"'::jsonb from jsonb_array_elements_text($json$${JSON.stringify(values)}$json$::jsonb) k`);
  const seen = []; let last = null, pages = 0;
  for (;;) {
    const u = new URL(`https://${STAGING}.supabase.co/rest/v1/site_texts`);
    u.searchParams.append("select", "key");
    u.searchParams.append("key", "like." + mark + "*");
    u.searchParams.append("order", "key.asc");
    if (last) u.searchParams.append("or", "(" + box.afterRow(["key"], last) + ")");
    u.searchParams.append("limit", "1000");
    const r = await fetch(u, { headers: { apikey: pub } });
    if (!r.ok) throw new Error("PostgREST " + r.status + ": " + (await r.text()).slice(0, 300));
    const rows = await r.json(); pages++;
    seen.push(...rows.map((x) => x.key));
    if (rows.length < 1000) break;
    last = rows[rows.length - 1];
  }
  await sql(STAGING, `delete from site_texts where key like '${mark}%'`);
  const unique = new Set(seen);
  const ok = seen.length === N && unique.size === N && values.every((v) => unique.has(v));
  console.log((ok ? "עובר" : "נכשל") + `  ${seen.length} שורות ב-${pages} עמודים, ${unique.size} שונות, מתוך ${N}`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
