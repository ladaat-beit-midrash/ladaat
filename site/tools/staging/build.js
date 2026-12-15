// Builds the staging site into site\public-staging, from the last commit (not from files someone is in the middle of editing).
// The page is the same as the real one; only its config points at the staging project, and a quiet mark says it is staging.
//   node site\tools\staging\build.js              to put it on staging use site\tools\staging\deploy-staging.js (it holds the staging lock; never run wrangler on staging directly)
// The staging key for the browser is the project's PUBLISHABLE key: public by design, read here through api.js.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { STAGING, PRODUCTION, api, ROOT } = require("./api");
const SITE = path.join(ROOT, "site"), OUT = path.join(SITE, "public-staging");
const GIT = process.platform === "win32" ? "C:\\Program Files\\Git\\cmd\\git.exe" : "git";

(async () => {
  const keys = await api(STAGING, "/api-keys?reveal=false");
  if (!keys.ok) throw new Error("לא הצלחתי לקרוא את המפתח הציבורי של פרויקט הבדיקה (" + keys.status + ")");
  const pub = (keys.body || []).find((k) => k.type === "publishable" || k.name === "anon");
  if (!pub || !pub.api_key) throw new Error("אין לפרויקט הבדיקה מפתח ציבורי");
  if (/^sb_secret_|service_role/.test(pub.api_key + pub.name)) throw new Error("זה לא מפתח ציבורי");

  // one commit for everything, named in the page, so the browser tests compare with exactly what was built (e2e/run.js, 19.11.2026)
  const SHA = execFileSync(GIT, ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const src = execFileSync(GIT, ["show", SHA + ":kikar.html"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
  const build = fs.readFileSync(path.join(SITE, "build.ps1"), "utf8");
  const lib = /<script src="(https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[\d.]+\/dist\/umd\/supabase\.js)"><\/script>/.exec(build)[1];
  const marker = /<script>\r?\n\(function \(\) \{/.exec(src);
  if (!marker) throw new Error("the main script was not found in kikar.html");
  const head = '<!doctype html>\n<html lang="he" dir="rtl">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="noindex">\n<meta name="ladaat-build" content="' + SHA + '">\n';
  const mark = '<div style="position:fixed;top:0;inset-inline-start:0;z-index:9999;padding:2px 10px;background:#7a3b00;color:#fff;font:13px/1.6 Arial,sans-serif">סביבת בדיקה</div>\n';
  const scripts = `<script src="${lib}"></script>\n<script src="config.js"></script>\n<script src="db.js"></script>\n`;
  const page = head + src.slice(0, marker.index) + mark + scripts + src.slice(marker.index);
  if (page.includes(PRODUCTION)) throw new Error("נמצאה הפניה לאתר החי בדף");

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "index.html"), page);
  // the guest's entry button (accounts.js guest): a staging-only test account, its password a test one, in the staging page by design
  let guest = null;
  try { guest = JSON.parse(fs.readFileSync(path.join(SITE, "secrets-staging-accounts.json"), "utf8")).find((x) => x.role === "guest"); } catch (e) {}
  const guestCfg = guest ? `,
  guestEntry: "כניסה עבור מכון חכמת התורה", netfreeEmail: ${JSON.stringify(guest.email)}, netfreePassword: ${JSON.stringify(guest.password)}` : "";
  fs.writeFileSync(path.join(OUT, "config.js"), `// staging: the test project, never the real site\nwindow.LADAAT_CONFIG = {\n  supabaseUrl: "https://${STAGING}.supabase.co",\n  supabaseKey: "${pub.api_key}",\n  paypalClientId: "",\n  // phase 2a, tried here first: the sign-in reads 90 days, older history on demand\n  recentDays: 90,\n  // phase 2b, all on here (update-58 and update-62 run on staging): direct writes, the state changed in place, partial redraw,\n  // search and counts by the server, and a sign-in of 3 days\n  directWrites: true, liveInPlace: true, partialRedraw: true, serverSearch: true, smallSignIn: 3,\n  // tried here first (18.11.2026): the forum's "אחרונות" (FORUM_RECENT)\n  forumRecent: true${guestCfg}\n};\n`);
  fs.writeFileSync(path.join(OUT, "db.js"), execFileSync(GIT, ["show", SHA + ":site/db.js"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }));
  fs.cpSync(path.join(ROOT, "media"), path.join(OUT, "media"), { recursive: true });
  for (const f of fs.readdirSync(path.join(SITE, "pwa"))) fs.copyFileSync(path.join(SITE, "pwa", f), path.join(OUT, f));
  fs.copyFileSync(path.join(SITE, "_headers"), path.join(OUT, "_headers"));
  // the service worker's version: a fingerprint of the page and its scripts, as in build.ps1 (a new version replaces the kept shell)
  const swPath = path.join(OUT, "sw.js");
  if (fs.existsSync(swPath)) {
    const sw = fs.readFileSync(swPath, "utf8");
    const ver = require("crypto").createHash("sha256").update(page + fs.readFileSync(path.join(OUT, "db.js"), "utf8") + fs.readFileSync(path.join(OUT, "config.js"), "utf8") + sw).digest("hex").slice(0, 12);
    fs.writeFileSync(swPath, sw.replace("__LADAAT_BUILD__", ver));
  }
  // the style and the script in their own files, as in build.ps1 (site/tools/page-split.js)
  const app = require(path.join(SITE, "tools", "page-split.js")).splitFolder(OUT, src);
  for (const f of ["index.html", "config.js", "db.js"].concat(app)) if (fs.readFileSync(path.join(OUT, f), "utf8").includes(PRODUCTION)) throw new Error("נמצאה הפניה לאתר החי ב-" + f);
  console.log("נבנה:", OUT);
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
