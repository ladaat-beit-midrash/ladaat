// לדעת · the dress rehearsal (16.12.2026): site\deploy.ps1 -FromHead -Full, exactly as a real deploy runs it (a clean copy of the last
// commit, its build and gate, predeploy.js --full on staging), but it stops before the upload to Cloudflare and before the live check.
// Why: the tools were written when Moshe's computer already held what they need (a built site\public, public-staging, משרד\זמני\lib,
// Windows paths), and in a clean checkout (the cloud, Actions) they broke only at the real deploy. Run weekly on GitHub, from a fresh
// clone, it shows such a break days before. Never uploads, never writes to the live site.
//   node site/tools/e2e/rehearsal.js        exit code 1 when anything failed (the failing lines start with ✗, as ci-run.js reads them)
// GitHub: .github/workflows/rehearsal.yml, through site/tools/ci-run.js, which writes office_tasks only on a failure.
const path = require("path"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const r = spawnSync(process.platform === "win32" ? "powershell.exe" : "pwsh",
  ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(ROOT, "site", "deploy.ps1"), "-FromHead", "-Full", "-NoUpload"],
  { cwd: ROOT, stdio: "inherit", timeout: 55 * 60 * 1000 });
if (r.error) { console.log("✗ החזרה הגנרלית לא הופעלה: " + r.error.message); process.exit(1); }
if (r.status !== 0) console.log("✗ החזרה הגנרלית נכשלה (קוד " + r.status + "): ההעלאה האמיתית הייתה נעצרת באותו מקום");
process.exit(r.status === 0 ? 0 : 1);
