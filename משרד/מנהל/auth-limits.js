// reads (or with --set v,t raises) the live sign-in rate limits; the key is read the way backup.js does and never printed
const fs = require("fs"), path = require("path");
const key = fs.readFileSync(path.join(__dirname, "..", "..", "site", "secrets.txt"), "utf8").split(/\r?\n/).find((l) => /^\s*sbp_\S+\s*$/.test(l)).trim();
const url = "https://api.supabase.com/v1/projects/jclvtrmxlqnuxopfcwyv/config/auth";
const pick = (j) => Object.fromEntries(Object.entries(j).filter(([k]) => k.startsWith("rate_limit")));
(async () => {
  const i = process.argv.indexOf("--set");
  if (i > 0) { const [v, t] = process.argv[i + 1].split(",").map(Number);
    const r = await fetch(url, { method: "PATCH", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ rate_limit_verify: v, rate_limit_token_refresh: t }) });
    console.log("set", r.status); }
  const r = await fetch(url, { headers: { Authorization: "Bearer " + key } });
  console.log(r.status, JSON.stringify(pick(await r.json())));
})();
