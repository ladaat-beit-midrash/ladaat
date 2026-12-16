// The wait for staging's style sheet (site/tools/e2e/wait-css.js, 16.12.2026): served after a moment, never served, and a page that names no sheet.
// Also run as a separate process, as run.js runs it: the first version was a string inside run.js and died of a SyntaxError in 65 ms every time.
// Run: node site/tools/tests/wait-css.js
const http = require("http"), path = require("path"), { spawn } = require("child_process");
const { waitForCss } = require("../e2e/wait-css.js");
const CLI = path.join(__dirname, "..", "e2e", "wait-css.js");
let bad = 0;
const ok = (name, cond, extra) => { if (!cond) { bad++; console.log("נכשל: " + name + (extra ? " (" + extra + ")" : "")); } else console.log("  ✓ " + name); };
const serve = (handler) => new Promise((res) => { const s = http.createServer(handler); s.listen(0, "127.0.0.1", () => res({ s, url: "http://127.0.0.1:" + s.address().port })); });
const cli = (url, secs) => new Promise((res) => { const p = spawn(process.execPath, [CLI, url, String(secs)]); let out = ""; p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d)); p.on("close", (code) => res({ code, out })); });
const PAGE = '<html><link rel="stylesheet" href="app/kikar.0123abcdef.css"></html>';
(async () => {
  let hits = 0;
  const slow = await serve((q, r) => {
    if (q.url.startsWith("/app/")) { hits++; if (hits <= 2) { r.writeHead(404); return r.end("no"); } r.writeHead(200, { "content-type": "text/css" }); return r.end("a{}"); }
    r.writeHead(200, { "content-type": "text/html" }); r.end(PAGE);
  });
  const t = Date.now(), a = await waitForCss(slow.url, 30);
  ok("the sheet is served after two 404s: waits, then passes", a.ok && hits === 3 && Date.now() - t < 12000, a.last + ", hits " + hits);
  hits = 0;
  const b = await cli(slow.url, 30);
  ok("as its own process (what run.js starts): exit code 0", b.code === 0 && /answers 200 text\/css/.test(b.out), b.code + " " + b.out.slice(0, 200));
  slow.s.close();

  const never = await serve((q, r) => { if (q.url.startsWith("/app/")) { r.writeHead(404); return r.end("no"); } r.writeHead(200); r.end(PAGE); });
  const c = await waitForCss(never.url, 3);
  ok("a sheet that is never served: fails and says what it saw", !c.ok && /404/.test(c.last), c.last);
  const c2 = await cli(never.url, 3);
  ok("as its own process: exit code 1, with the last answer", c2.code === 1 && /404/.test(c2.out), c2.code + " " + c2.out.slice(0, 200));
  never.s.close();

  const html = await serve((q, r) => { r.writeHead(200, { "content-type": "text/html" }); r.end("<html>no sheet</html>"); });
  const d = await waitForCss(html.url, 3);
  ok("a page that names no sheet: fails", !d.ok && /names no style sheet/.test(d.last), d.last);
  html.s.close();

  const wrong = await serve((q, r) => { if (q.url.startsWith("/app/")) { r.writeHead(200, { "content-type": "text/html" }); return r.end("<html>fallback</html>"); } r.writeHead(200); r.end(PAGE); });
  const e = await waitForCss(wrong.url, 3);
  ok("a sheet answered as HTML (a fallback page) is not a sheet", !e.ok && /text\/html/.test(e.last), e.last);
  wrong.s.close();
  console.log(bad ? "\n" + bad + " נכשלו" : "\nכל בדיקות ההמתנה לגיליון הסגנון עברו");
  process.exit(bad ? 1 : 0);
})();
