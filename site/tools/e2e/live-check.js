// לדעת · right after the upload to the live site (27.11.2026): the live page is the one that was built now, and its database answers.
// The page's script and style have the fingerprint of their content in their names (page-split.js: /app/kikar.<hash>.js), so the live page
// must name the same files as site\public\index.html of the build that went up. Then a read of the database with the live page's own
// public key (config.js), as a visitor's browser does. Nothing is written.
//   node site\tools\e2e\live-check.js [<folder of the build: the one holding site\public>]     site\deploy.ps1 runs it after the upload
const path = require("path"), fs = require("fs");
const LIVE = "https://divine-sunset-7d29.ml364412435.workers.dev/";
const base = process.argv[2] || path.resolve(__dirname, "..", "..", "..");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const names = (html) => (html.match(/\/?app\/kikar\.[0-9a-f]+\.(js|css)/g) || []).map((x) => x.replace(/^\//, "")).sort().join(" ");

(async () => {
  const built = names(fs.readFileSync(path.join(base, "site", "public", "index.html"), "utf8"));
  if (!built) throw new Error("בבנייה שעלתה אין קבצי app/kikar: אין עם מה להשוות");
  let live = "", t = Date.now();
  // the new version reaches every edge in a few seconds: up to 40 s
  for (;;) {
    const r = await fetch(LIVE + "?v=" + Date.now(), { cache: "no-store" }).catch((e) => ({ ok: false, status: e.message }));
    if (r.ok) { live = names(await r.text()); if (live === built) break; }
    if (Date.now() - t > 40000) throw new Error("האתר החי לא מגיש את הגרסה שעלתה עכשיו (" + (r.ok ? "מגיש: " + (live || "אחר") : "ענה " + r.status) + "; היה צריך: " + built + ")");
    await wait(2000);
  }
  // the stamp (stamp.js): the live page must name exactly the commit that was built, or what runs is not what went up (an upload of someone else came after)
  const head = require("child_process").spawnSync("git", ["-C", base, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim();
  // a page from an edge that has not caught up yet can still carry the previous stamp: ask again for up to 40 s
  let stamp = "";
  for (const t2 = Date.now(); ; await wait(2000)) {
    stamp = (/<meta name="ladaat-build" content="([0-9a-f]{40})">/.exec(await (await fetch(LIVE + "?v=" + Date.now(), { cache: "no-store" })).text()) || [])[1];
    if (stamp === head || Date.now() - t2 > 40000) break;
  }
  if (stamp !== head) throw new Error("החותמת באתר החי (" + (stamp ? stamp.slice(0, 7) : "אין") + ") אינה ה-commit שעלה (" + head.slice(0, 7) + "): מישהו העלה אחרי, או שהחותמת לא נכנסה לבנייה");
  const cfg = await (await fetch(LIVE + "config.js?v=" + Date.now(), { cache: "no-store" })).text();
  const url = (/supabaseUrl:\s*"([^"]+)"/.exec(cfg) || [])[1], key = (/supabaseKey:\s*"([^"]+)"/.exec(cfg) || [])[1];
  if (!url || !key) throw new Error("ב-config.js של האתר החי אין כתובת או מפתח של המסד");
  const db = await fetch(url + "/rest/v1/categories?select=name&limit=1", { headers: { apikey: key } }).catch((e) => ({ ok: false, status: e.message }));
  if (!db.ok) throw new Error("המסד של האתר החי לא עונה (" + db.status + ")");
  console.log("✓ האתר החי מגיש את הגרסה שעלתה, והמסד שלו עונה (" + Math.round((Date.now() - t) / 1000) + " שניות)");
})().catch((e) => { console.log("✗ אחרי ההעלאה: " + e.message); process.exit(1); });
