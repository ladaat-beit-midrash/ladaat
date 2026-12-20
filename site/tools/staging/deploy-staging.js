// לדעת · the one way to put the site on STAGING by hand (16.12.2026): it takes the lock of staging (lib.js takeLock: the local file and the
// ci.lock row), builds site/public-staging, uploads with wrangler, and lets go. Two uploads at once overwrite each other (a deploy stopped
// on a missing kikar.<fingerprint>.css, 15.12.2026), so no one runs `wrangler deploy --config wrangler.staging.jsonc` directly.
// run.js, predeploy.js and nightly.js hold the same lock themselves.
//   node site/tools/staging/deploy-staging.js
const path = require("path"), fs = require("fs"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const L = require("../e2e/lib.js");
const tok = path.join(ROOT, "site", "secrets-cloudflare-token.txt");
if (process.platform !== "win32" && !process.env.CLOUDFLARE_API_TOKEN && fs.existsSync(tok)) process.env.CLOUDFLARE_API_TOKEN = fs.readFileSync(tok, "utf8").trim();
if (process.env.CLOUDFLARE_API_TOKEN && !process.env.CLOUDFLARE_ACCOUNT_ID) process.env.CLOUDFLARE_ACCOUNT_ID = "60a15d969dd089122a04f16a4b7ee280";
const npxCli = ((d) => [path.join(d, "node_modules", "npm", "bin", "npx-cli.js"), path.join(d, "..", "lib", "node_modules", "npm", "bin", "npx-cli.js")].find((f) => fs.existsSync(f)))(path.dirname(process.execPath));
(async () => {
  await L.takeLock(10 * 60 * 1000);
  await require("./drift").warn("לפני ההעלאה");   // read-only; only says so when staging lost something the live site has (20.12.2026)
  let r = spawnSync(process.execPath, [path.join(__dirname, "build.js")], { cwd: ROOT, stdio: "inherit" });
  if (r.status === 0) r = spawnSync(process.execPath, [npxCli, "--yes", "wrangler@4", "deploy", "--config", "wrangler.staging.jsonc"], { cwd: path.join(ROOT, "site"), stdio: "inherit" });
  process.exit(r.status == null ? 1 : r.status);
})().catch((e) => { console.log("✗ " + (e.message || e)); process.exit(1); });
