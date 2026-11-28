// לדעת · every panel the top bar opens, at every width from 500 to 1600 (steps of 50), with the bar whole and slim (Moshe 23.11.2026: "החלונית
// הרבה פעמים לא בדיוק במקום, תטפל שהכל יהיה במקום, שיהיה מושלם"). For each button of the bar (the bell, the search, "כתיבה חדשה", the
// member's menu, the pin): what opens is found (what appeared on the screen after the click, fixed or floating), and it must lie wholly
// inside the window; one that drops from its button (not a window across the screen) must start right under the bar and stand by its
// button, not off to the side. Exit code 1 on any panel out of place.
//   node site\tools\tests\top-panels.js        KIKAR=<file>: that kikar.html · VERBOSE=1: every panel · SHOTS=1: a picture of each one out of place
const path = require("path"), fs = require("fs"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = +process.env.PORT || 8600 + (process.pid % 97), U = "http://127.0.0.1:" + PORT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const H = +process.env.H || 700, WIDTHS = []; for (let w = 500; w <= 1600; w += 50) WIDTHS.push(w);
if (process.env.ONLY) WIDTHS.splice(0, WIDTHS.length, ...process.env.ONLY.split(",").map(Number));   // ONLY=529,800: just those widths
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small", "--prefs"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  const b = await chromium.launch({ executablePath: exe, headless: true });
  const bad = [], seen = [];
  for (const w of WIDTHS) {
    const ctx = await b.newContext({ viewport: { width: w, height: H }, serviceWorkers: "block" });
    if (process.env.KIKAR) {
      const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
      const k = fs.readFileSync(process.env.KIKAR, "utf8"), files = splitPage(k, padFor(k)).files;
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: files[Object.keys(files).find((n) => n.endsWith(".js"))] }));
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.css$/, (r) => r.fulfill({ contentType: "text/css", body: files[Object.keys(files).find((n) => n.endsWith(".css"))] }));
    }
    const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
    // --prefs above: the member toured already. Without it the tour started on every visit and lay over the bar; each click on a button
    // waited its 30 s, and the round never ended (28.11.2026: 25 minutes, no line, the night stopped it). And "דילוג" if it came all the same
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(2500);
    await pg.evaluate(() => { const x = [...document.querySelectorAll("#tour button")].find((y) => /דילוג/.test(y.textContent)); if (x) x.click(); });
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(250); }
    for (const mode of ["whole", "whole+pin", "slim"]) {
      // the state held for the whole round: the page's own drawing puts the member's choices back on <html> (applyPersonal), so it is kept
      await pg.evaluate((mode) => {
        const r = document.documentElement, sw = mode !== "whole", sl = mode === "slim", put = () => { r.classList.toggle("sw-slimtop", sw); r.classList.toggle("top-slim", sl); r.classList.remove("top-pinned"); };
        if (window.__hold) window.__hold.disconnect();
        window.__hold = new MutationObserver(() => { if (r.classList.contains("top-slim") !== sl || r.classList.contains("sw-slimtop") !== sw || r.classList.contains("top-pinned")) put(); });
        put(); window.__hold.observe(r, { attributes: true, attributeFilter: ["class"] });
      }, mode);
      await wait(400);
      const bar = await pg.evaluate(() => { const t = document.querySelector("header.top"); const r = t.getBoundingClientRect(); return { bottom: Math.round(r.bottom), h: Math.round(r.height), overflow: t.scrollWidth > t.clientWidth + 1 }; });
      if (bar.overflow) bad.push(w + " " + mode + ": the bar itself is wider than the window");
      const lay = await pg.evaluate(() => {
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
        const rows = (sel) => { const ts = [...document.querySelectorAll(sel)].filter(vis).map((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2)); return ts.length ? Math.max(...ts) - Math.min(...ts) : 0; };
        const box = (e) => e && vis(e) ? e.getBoundingClientRect() : null, hit = (a, b) => a && b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const brand = box(document.querySelector(".brand")), nav = [...document.querySelectorAll("#topnav button")].filter(vis).map(box), tools = [...document.querySelectorAll(".top-tools > *")].filter(vis).map(box);
        const out = [], vw = innerWidth;
        if (rows(".top-tools > *") > 8) out.push("the tools fall onto two lines");
        if (rows("#topnav button") > 8) out.push("the tabs fall onto two lines");
        if (brand && nav.concat(tools).some((b) => hit(brand, b))) out.push("the name runs into a tab or a tool");
        if (nav.some((n) => tools.some((t) => hit(n, t)))) out.push("a tab runs into a tool");
        if (nav.concat(tools).some((b) => b.left < -1 || b.right > vw + 1)) out.push("a tab or a tool outside the window");
        return out;
      });
      lay.forEach((x) => bad.push(w + " " + mode + ": " + x));
      for (const sel of ["#bellslot button", "#searchbtn", "#pub", "#mebtn", "#pinbtn"]) {
        const btn = await pg.$(sel); if (!btn || !(await btn.isVisible())) continue;
        // everything floating on the screen before the click, by its element
        await pg.evaluate(() => { window.__before = new Set([...document.querySelectorAll("body *")].filter((e) => { const cs = getComputedStyle(e); return cs.position === "fixed" || cs.position === "absolute"; })); });
        const br = await pg.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }, sel);
        // a button something else covers cannot be pressed: that is itself a fault of the bar
        try { await btn.click({ timeout: 3000 }); } catch (e) { const by = String(e.message).split(String.fromCharCode(10)).find((l) => l.includes("intercepts")) || "something"; bad.push(w + " " + mode + " " + sel + ": the button cannot be pressed, covered (" + by.slice(0, 90) + ")"); for (let i = 0; i < 3 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(200); } continue; }
        await wait(600);
        const p = await pg.evaluate(() => {
          const vw = innerWidth, vh = innerHeight, cand = [...document.querySelectorAll("body *")].filter((e) => {
            if (window.__before.has(e) && !e.matches(".bell-panel, .me-panel, .modal, [role=dialog], [role=menu]")) return false;
            const cs = getComputedStyle(e); if (!(cs.position === "fixed" || cs.position === "absolute") || cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) return false;
            const r = e.getBoundingClientRect(); return r.width * r.height > 6000 && !e.closest(".toast") && !e.matches(".toast, .photo-bg, .slide, #gate-bg");
          }).map((e) => ({ e, r: e.getBoundingClientRect() }));
          // the outermost newly shown floating panel (a panel inside it is part of it)
          const top = cand.filter((c) => !cand.some((o) => o !== c && o.e.contains(c.e))).sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height);
          const pick = top.find((c) => !(c.r.width >= vw - 2 && c.r.height >= vh - 2)) || top[0];
          if (!pick) return null;
          const inner = pick.r.width >= vw - 2 && pick.r.height >= vh - 2 ? (pick.e.querySelector(".modal, [role=dialog], .panel, .sheet") || pick.e) : pick.e, r = inner.getBoundingClientRect();
          return { name: (inner.id ? "#" + inner.id : "") + "." + String(inner.className).split(" ").slice(0, 2).join("."), l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), vw, vh, across: inner.matches(".modal") || (pick.r.width >= vw - 2 && pick.r.height >= vh - 2) };
        });
        const tag = w + " " + mode + " " + sel;
        if (!p) { seen.push(tag + ": nothing opened"); }
        else {
          const why = [];
          if (p.l < 0 || p.r > p.vw + 1) why.push("out of the window sideways (" + p.l + "…" + p.r + " of " + p.vw + ")");
          if (p.t < 0 || p.b > p.vh + 1) why.push("out of the window in height (" + p.t + "…" + p.b + " of " + p.vh + ")");
          if (!p.across) {
            if (p.t < br.b - 6 || p.t > Math.max(br.b, bar.bottom) + 28) why.push("not right under its button (its top " + p.t + ", the button's bottom " + Math.round(br.b) + ", the bar's " + bar.bottom + ")");
            const near = Math.min(Math.abs(p.r - br.r), Math.abs(p.l - br.l), p.l <= br.r && p.r >= br.l ? 0 : 1e9);
            if (near > 28) why.push("off to the side of its button (the panel " + p.l + "…" + p.r + ", the button " + Math.round(br.l) + "…" + Math.round(br.r) + ")");
          }
          seen.push(tag + " → " + p.name + " " + p.w + "×" + p.h + " @" + p.l + "," + p.t + (p.across ? " (across)" : "") + (why.length ? " ✗ " + why.join("; ") : ""));
          if (why.length) { bad.push(tag + " → " + p.name + ": " + why.join("; ")); if (process.env.SHOTS) await pg.screenshot({ path: path.join(ROOT, "משרד", "זמני", "perf", "panel-" + w + "-" + mode + "-" + sel.replace(/[^a-z]/gi, "") + ".png") }); }
        }
        // closed again: Escape, a click in an empty place, and back home if the click went somewhere
        await pg.keyboard.press("Escape"); await wait(200);
        if (await pg.evaluate(() => !!document.querySelector(".bell-panel, .me-panel"))) { await pg.mouse.click(w / 2, H - 20); await wait(200); }
        if (await pg.evaluate(() => location.hash && location.hash !== "#")) { await pg.evaluate(() => { location.hash = ""; }); await wait(600); }
        for (let i = 0; i < 3 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(200); }
      }
      if (process.env.SHOTS_ALL) await pg.screenshot({ path: path.join(ROOT, "משרד", "זמני", "perf", "bar-" + w + "-" + mode.replace("+", "-") + ".png"), clip: { x: 0, y: 0, width: w, height: Math.min(H, bar.bottom + 40) } });
    }
    if (errs.length) bad.push(w + ": page errors: " + errs.slice(0, 2).join(" | "));
    await ctx.close();
  }
  if (process.env.VERBOSE) console.log(seen.join("\n"));
  console.log(bad.length ? bad.map((x) => "  ✗ " + x).join("\n") + "\n✗ " + bad.length + " panels out of place" : "✓ every panel of the top bar in its place, " + WIDTHS.length + " widths × 3 (whole, whole with the pin, slim)");
  process.exitCode = bad.length ? 1 : 0;
  await b.close(); srv.kill();
})().catch((e) => { console.log("ERR", e.message); process.exitCode = 1; process.exit(1); });
