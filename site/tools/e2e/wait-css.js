// לדעת · waits until the staging page's style sheet is served as CSS (16.12.2026).
// Right after an upload the page can already name the new sheet (app/kikar.<fingerprint>.css) while the sheet still answers 404 for a
// moment, and a test then reads a broken sheet (SecurityError on cssRules). Exit code 0: served as CSS. Exit code 1: not within the time.
//   node site/tools/e2e/wait-css.js <staging url> [seconds, default 90]
// It is a file of its own, not a string inside run.js: the first version (15.12, 19:56) was a template string, whose backslashes in the
// regular expression were eaten, so the script failed with a SyntaxError in 65 ms every time, and run.js blamed "90 seconds" (found 16.12).
// The same function is exported, for the test (site/tools/e2e/wait-css.test.js).
const SHEET = /app\/kikar\.[0-9a-f]+\.css/;

async function waitForCss(base, seconds = 90, log = () => {}) {
  const u = String(base).replace(/\/+$/, "");
  let last = "no answer yet";
  for (let t = 0; t < seconds; t += 3) {
    try {
      const h = await (await fetch(u + "/?w=" + Date.now(), { cache: "no-store" })).text();
      const m = h.match(SHEET);
      if (!m) last = "the page names no style sheet (" + h.length + " characters)";
      else {
        const r = await fetch(u + "/" + m[0], { cache: "no-store" });
        const type = r.headers.get("content-type") || "";
        last = m[0] + " answers " + r.status + " " + type;
        if (r.ok && /css/.test(type)) return { ok: true, last };
      }
    } catch (e) { last = "fetch failed: " + (e && e.message || e); }
    log(last);
    await new Promise((r) => setTimeout(r, 3000));
  }
  return { ok: false, last };
}

module.exports = { waitForCss, SHEET };

if (require.main === module) {
  const url = process.argv[2], secs = Number(process.argv[3]) || 90;
  if (!url) { console.log("node site/tools/e2e/wait-css.js <staging url> [seconds]"); process.exit(2); }
  waitForCss(url, secs).then((r) => { console.log(r.last); process.exit(r.ok ? 0 : 1); });
}
