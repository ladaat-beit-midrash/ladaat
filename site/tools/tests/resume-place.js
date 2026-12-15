// לדעת · "המשך מאיפה שעצרת" (Moshe 15.11.2026, built again 15.12.2026): a member who leaves a discussion in the middle of a long message comes
// back to the very line: the same message, at the same place on the screen, with no jump, a thin gold line "כאן עצרת" over it, and the pill
// "לתחילת הדיון · לסוף הדיון" whose second word goes to the end of the discussion.
// The real build (site/public: build first) on the fake server, in a window in focus (the animated page change runs only then).
//   node site/tools/tests/resume-place.js [phone]        exit code 1 on any failure; phone: a 375 px wide touch phone
const path = require("path"), crypto = require("crypto"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = require("../browser-path.js")();
const PORT = 8893, U = "http://127.0.0.1:" + PORT;
const SP = "00000000-0000-4000-8000-0000000000aa", ME = "00000000-0000-4000-8000-000000000001", OTHER = "00000000-0000-4000-8000-000000000002";
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), DAY = 864e5, ago = (d) => new Date(Date.now() - d * DAY).toISOString();
const rest = (t, body) => fetch(U + "/rest/v1/" + t, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const lorem = (n) => Array.from({ length: n }, (_, i) => ["בית המדרש", "סוגיא", "קושיא חזקה", "ותירוץ", "לכאורה", "ויש לעיין", "ברש״י שם", "והנה"][i % 8]).join(" ");
const INTO = 520;   // how far into the long message the reading line stands when the member leaves

async function seed() {
  const LT = crypto.randomUUID(), posts = [];
  await rest("threads", { id: LT, space_id: SP, kind: "thread", title: "דיון לבדיקת המשך מאיפה שעצרת", author: OTHER, tags: [], views: 1, pinned: false, created_at: ago(40) });
  for (let i = 0; i < 40; i++) {
    // message 20 is long: several screens of text, paragraph after paragraph
    const text = i === 20 ? Array.from({ length: 14 }, (_, k) => (k + 1) + ". " + lorem(70)).join("\n\n") : (i + 1) + ". " + lorem(10 + (i * 7) % 50);
    posts.push({ id: crypto.randomUUID(), space_id: SP, thread_id: LT, author: i % 3 ? OTHER : ME, text, files: [], created_at: ago(39 - i * 0.5) });
  }
  for (const p of posts) await rest("posts", p);
  return { LT, long: posts[20].id, last: posts[39].id };
}
async function quiet(pg) {
  for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) {
    const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו|לא תודה)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; });
    if (!shut) await pg.keyboard.press("Escape"); await wait(300);
  }
  await pg.evaluate(() => { const x = [...document.querySelectorAll("#tour button")].find((y) => y.textContent.trim() === "דילוג"); if (x) x.click(); }); await wait(300);
}
const home = (pg) => pg.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.title === "כל הדיונים הפתוחים לכל החברים"); if (b) b.click(); return !!b; });

(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  const fails = [], ok = (c, what) => { console.log((c ? "  ✓ " : "  ✗ ") + what); if (!c) fails.push(what); };
  let b;
  try {
    await wait(2500);
    const data = await seed();
    b = await chromium.launch({ executablePath: exe, headless: true });
    const phone = process.argv[2] === "phone";
    const ctx = await b.newContext(phone ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, serviceWorkers: "block" } : { viewport: { width: 1440, height: 860 }, serviceWorkers: "block" });
    ctx.on("page", async (p) => { try { const c = await ctx.newCDPSession(p); await c.send("Emulation.setFocusEmulationEnabled", { enabled: true }); } catch (e) {} });
    const pg = await ctx.newPage();
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000); await quiet(pg);

    // 1. into the discussion, down to INTO px inside the long message, and out again
    await pg.evaluate((t) => { location.hash = "#t-" + t; }, data.LT); await wait(2500); await quiet(pg);
    // the long message opens in full ("עוד" under it draws the discussion again)
    await pg.evaluate((id) => { const f = document.querySelector("#post-" + id + " .fold-more"); if (f) f.click(); }, data.long); await wait(800);
    const put = await pg.evaluate(({ id, into }) => {
      const el = document.getElementById("post-" + id), sc = document.getElementById("scroller"); if (!el || !sc) return null;
      const line = sc.getBoundingClientRect().top + sc.clientHeight * .3;
      sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - (line - into), behavior: "instant" });
      return Math.round(el.getBoundingClientRect().height);
    }, { id: data.long, into: INTO });
    ok(put && put > INTO + 200, "the long message is drawn and longer than the place inside it (" + put + " px)");
    await wait(600);
    await home(pg); await wait(1500);
    const kept = await pg.evaluate(({ me, t }) => { try { return JSON.parse(localStorage.getItem("lx-stop:" + me) || "{}")[t] || null; } catch (e) { return null; } }, { me: ME, t: data.LT });
    ok(kept && kept.p === data.long, "the place is kept on the long message");
    ok(kept && Math.abs((kept.o || 0) - INTO) <= 4, "and how far into it the member had read (" + (kept && kept.o) + " px, " + INTO + " expected)");

    // 2. back into the discussion: the long message lands where it stood, and stays
    await pg.evaluate((id) => {
      window.__rec = []; const t0 = performance.now();
      const loop = () => { const el = document.getElementById("post-" + id), sc = document.getElementById("scroller"); if (el && sc) window.__rec.push([Math.round(performance.now() - t0), Math.round(el.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight * .3)]); requestAnimationFrame(loop); };
      loop();
    }, data.long);
    await pg.evaluate((t) => { location.hash = "#t-" + t; }, data.LT); await wait(6000);
    const r = await pg.evaluate(() => window.__rec.slice());
    const xs = r.filter((x) => x[1] > -5000), end = xs.length ? xs[xs.length - 1][1] : null;
    ok(end != null && Math.abs(end + INTO) <= 6, "it comes back to the same line: the reading line stands " + (end == null ? "?" : -end) + " px into the message (" + INTO + " expected)");
    // once it first stands at its place, it does not move again (a jump: more than 3 px)
    const first = xs.findIndex((x) => Math.abs(x[1] - end) <= 3), moves = xs.slice(first).filter((x, i, a) => i && Math.abs(x[1] - a[i - 1][1]) > 3);
    ok(first >= 0 && !moves.length, "no jump after it landed (" + moves.length + " moves)");
    const look = await pg.evaluate((id) => {
      const el = document.getElementById("post-" + id), ln = el && el.querySelector(":scope > .resume-line"), pill = document.querySelector(".lx-top-pill");
      const cs = ln && getComputedStyle(ln), words = pill ? [...pill.querySelectorAll(".lx-pill-w")].map((x) => x.textContent) : [];
      return { line: !!ln, text: ln && ln.textContent, pos: cs && cs.position, others: document.querySelectorAll(".resume-line").length, old: document.querySelectorAll(".resume-mark").length, pill: !!pill && !pill.hidden, words };
    }, data.long);
    ok(look.line && look.text === "כאן עצרת" && look.pos === "absolute", "a thin line \"כאן עצרת\" over the message, outside the flow of the page");
    ok(look.others === 1 && look.old === 0, "only one such line, and no pill of the old kind");
    ok(look.pill && look.words.join(" · ") === "לתחילת הדיון · לסוף הדיון", "the pill says \"" + look.words.join(" · ") + "\"");

    // 3. "לסוף הדיון" reaches the end
    await pg.evaluate(() => { const w = [...document.querySelectorAll(".lx-top-pill .lx-pill-w")].find((x) => x.textContent === "לסוף הדיון"); if (w) w.click(); }); await wait(2500);
    const atEnd = await pg.evaluate(() => { const sc = document.getElementById("scroller"); return Math.round(sc.scrollHeight - sc.scrollTop - sc.clientHeight); });
    ok(atEnd < 40, "\"לסוף הדיון\" goes to the end of the discussion (" + atEnd + " px left)");
    ok(await pg.evaluate(() => document.querySelector(".lx-top-pill").hidden), "and the pill leaves there");
  } catch (e) { console.log("ERR", e.message); fails.push("error"); }
  if (b) await b.close(); srv.kill();
  console.log(fails.length ? "resume-place: " + fails.length + " failed" : "resume-place: all passed");
  process.exit(fails.length ? 1 : 0);
})();
