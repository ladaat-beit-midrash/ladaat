// לדעת · puts the commit the build was made from into the live page (16.12.2026): <meta name="ladaat-build" content="<40 hex>">, the same name
// that staging's page has had since 19.11 (site/tools/staging/build.js). Run by site\build.ps1 at its end, on site\public\index.html only.
// Before the upload, site/tools/e2e/overwrite-guard.js reads it from the live site; after it, live-check.js demands it equals HEAD.
//   node site/tools/stamp.js <folder holding index.html> [<repo folder for HEAD>]
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const dir = process.argv[2], repo = process.argv[3] || path.resolve(__dirname, "..", "..");
if (!dir) { console.log("node site/tools/stamp.js <folder> [<repo>]"); process.exit(2); }
const sha = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("HEAD is not a commit id: " + sha);
const f = path.join(dir, "index.html");
let html = fs.readFileSync(f, "utf8");
html = html.replace(/<meta name="ladaat-build" content="[0-9a-f]*">\r?\n?/, "");
const m = /<meta name="viewport"[^>]*>/.exec(html);
if (!m) throw new Error("stamp: no viewport meta in " + f);
html = html.slice(0, m.index + m[0].length) + '\n<meta name="ladaat-build" content="' + sha + '">' + html.slice(m.index + m[0].length);
fs.writeFileSync(f, html);
console.log("stamped: " + sha.slice(0, 7));
