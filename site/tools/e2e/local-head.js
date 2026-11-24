// לדעת · a local test (on the fake server) with the code of the last commit, not with what is now in site\public, where other sessions'
// unfinished builds may lie. Writes HEAD's kikar.html to משרד\זמני\qa\kikar-head.html and runs the test with KIKAR=<that file> and OLD=1
// (each test reads one of the two), then exits with the test's own exit code.
//   node site\tools\e2e\local-head.js tour-steps.js [args...]        (a file name in site\tools\tests, or a path)
// site\deploy.ps1 runs the tour this way before every deploy, and weekly.js in the weekly round.
const path = require("path"), fs = require("fs"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const [test, ...args] = process.argv.slice(2);
if (!test) { console.log("שימוש: node site\\tools\\e2e\\local-head.js <בדיקה> [ארגומנטים]"); process.exit(2); }
const file = fs.existsSync(test) ? test : path.join(ROOT, "site", "tools", "tests", test);
const head = path.join(ROOT, "משרד", "זמני", "qa", "kikar-head.html");
const k = spawnSync("git", ["-C", ROOT, "show", "HEAD:kikar.html"], { encoding: "utf8", maxBuffer: 1 << 28 });
if (k.status !== 0) { console.log("לא נקרא kikar.html של ה-commit האחרון: " + String(k.stderr).trim()); process.exit(1); }
fs.mkdirSync(path.dirname(head), { recursive: true });
fs.writeFileSync(head, k.stdout);
const r = spawnSync(process.execPath, [file, ...args], { cwd: ROOT, stdio: "inherit", env: Object.assign({}, process.env, { KIKAR: head, OLD: "1" }) });
process.exit(r.status == null ? 1 : r.status);
