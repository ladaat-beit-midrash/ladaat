// לדעת · the offline ways and privacy (Moshe 6.12.2026, "מאשר, תעלה"): with "לא לשמור כאן", and after "זה מחשב משותף?" answered "כן",
// nothing of the content stays in the browser. On STAGING, in a real browser, as the married test member, who may read closed places:
//   1. control: with "קל" a copy really is kept (otherwise the check below is blind)
//   2. "לא לשמור כאן": no IndexedDB of the site is left, and no closed content (PRIVLEAK-…) or id of it in localStorage
//   3. a new browser: the line "זה מחשב משותף?" comes, and "כן, משותף" leaves the same nothing
// Exit code 1 on any failure.   node site\tools\tests\offline-ways.js
// (to be joined to privacy-leaks.js once that file is free; it was held by another department when this was written)
const path = require("path");
const L = require(path.join(__dirname, "..", "e2e", "lib.js"));
const fails = [], ok = (c, what, more) => { if (!c) fails.push(what); console.log((c ? "  ✓ " : "  ✗ ") + what + (c || !more ? "" : "  (" + String(more).slice(0, 200) + ")")); };
const stored = (p) => p.evaluate(async () => {
  const dbs = (await indexedDB.databases()).map((d) => d.name).filter((n) => /^ladaat/.test(n));
  const ls = Object.keys(localStorage).map((k) => k + "=" + localStorage.getItem(k)).join("\n");
  return { dbs, marks: (ls.match(/PRIVLEAK-[A-Z][A-Z0-9-]*/g) || []).slice(0, 3), mode: localStorage.getItem("ladaat-offline-mode") };
});
const until = async (fn, ms) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 500)); } };
(async () => {
  await L.takeLock(10 * 60 * 1000);
  console.log("אופליין ופרטיות, באתר הניסיון (הנשוי):");
  // 1-2. "קל" keeps, "לא לשמור כאן" leaves nothing
  const p = await L.pageAs("married");
  await p.evaluate(() => window.LADAAT_DB.offlineMode("light"));
  const kept = await until(async () => (await stored(p)).dbs.includes("ladaat-offline"), 40000);
  ok(kept, "ביקורת: ב״קל״ נשמר עותק בדפדפן");
  await p.evaluate(() => window.LADAAT_DB.offlineMode("off"));
  await p.waitForTimeout(2000);
  const s1 = await stored(p);
  ok(!s1.dbs.length && !s1.marks.length && s1.mode === "off", "״לא לשמור כאן״: לא נשאר תוכן בדפדפן", JSON.stringify(s1));
  await p.reload(); await p.waitForTimeout(6000);
  const s1b = await stored(p);
  ok(!s1b.dbs.length && !s1b.marks.length, "וגם אחרי רענון ושימוש באתר", JSON.stringify(s1b));
  await p.context().close();
  // 3. a new browser, "זה מחשב משותף?" → "כן, משותף"
  const q = await L.pageAs("married", { keepOverlays: true });
  await L.closeOverlays(q).catch(() => {});
  // the line is the visit's one thing (calmSlot): when another window of the test member took this visit, it comes in the next one, and a
  // new tab is a new visit (inspMemory)
  // and only on the opening pages (calmSlot): a member whose visit opens on "סדר היום שלי" meets it on "בית המדרש"
  const toForum = (pg) => pg.evaluate(() => { const b = [...document.querySelectorAll("button[aria-current]")].find((x) => /^(בית המדרש|פורום)/.test(x.textContent.trim())); if (b) b.click(); });
  await toForum(q);
  let r = q, line = await q.waitForSelector("#shared-ask", { timeout: 20000 }).then(() => true, () => false);
  if (!line) {
    r = await q.context().newPage();
    await r.goto(L.STAGING_URL, { waitUntil: "domcontentloaded" });
    await L.closeOverlays(r).catch(() => {});
    await toForum(r);
    line = await r.waitForSelector("#shared-ask", { timeout: 30000 }).then(() => true, () => false);
  }
  ok(line, "דפדפן חדש: השורה ״זה מחשב משותף?״ הופיעה");
  if (line) {
    await r.click("#shared-ask .btn-thin");
    await r.waitForTimeout(2500);
    const s2 = await stored(r);
    ok(!s2.dbs.length && !s2.marks.length && s2.mode === "off", "״כן, משותף״: לא נשאר תוכן בדפדפן", JSON.stringify(s2));
  }
  await q.context().close();
  await L.close().catch(() => {});
  console.log(fails.length ? "✗ " + fails.length + " נכשלו" : "✓ אופליין ופרטיות: עבר");
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.log("✗ הבדיקה נעצרה: " + String(e.message || e).split("\n")[0]); process.exit(1); });
