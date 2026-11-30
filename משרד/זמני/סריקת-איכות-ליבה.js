// סבב 2 של עוזר AI (30.11, המנהל): 8 שאלות הליבה של תחום, מול ai באתר הניסיון בלבד, כחבר בדיקה (ROLE, ברירת מחדל married).
// הבסיס: סריקת-איכות-הלכה.js. מה נוסף:
//   1. השאלות נלקחות מהסעיף "ליבה לסבב 2" שבראש עוזר-AI\<תחום>\שאלות.md: עמודת "#" בטבלה, או ONLY= בשורת ההרצה, או מספרים ברשימה
//      ("5 (…), 9 (…)"). נוסח השאלה מהטבלה הראשית של אותו קובץ, לפי המספר; ואם יש שאלות.json בתיקייה (כמו בהלכה), ממנו, עם השיחה שלפניה.
//   2. rate_limited (או 429): מחכים דקה ומנסים שוב, עד 10 פעמים, ולא סופרים כשל.
//   3. נשמרים route, ms ו-waited (g.waited, timing.wait שאתר הניסיון מחזיר).
//   4. --dry: רק קורא ומדפיס את השאלות שירוצו, בלי אתר הניסיון, בלי התור ובלי Gemini.
// התור: משרד\זמני\תור-ניסיון.txt, כמו בהלכה. 30 שניות בין שאלות (GAP=שניות).
//   node משרד\זמני\סריקת-איכות-ליבה.js <תחום|all> [--dry]      (ROLE=married, GAP=30, OUT=סבב-2.json)
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const ROOT = path.join(__dirname, "..", "..");
const BASE = path.join(__dirname, "..", "עוזר-AI");
const DRY = process.argv.includes("--dry"), ARG = process.argv.slice(2).find((a) => !a.startsWith("--"));
const GAP = +(process.env.GAP || 30) * 1000, OUT = process.env.OUT || "סבב-2.json";
const QF = path.join(__dirname, "תור-ניסיון.txt");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// the "ליבה לסבב 2" section: from its heading to the next "## "
function coreSection(md) {
  const L = md.split(/\r?\n/), i = L.findIndex((l) => /^##\s.*ליבה לסבב 2/.test(l));
  if (i < 0) return null;
  let j = i + 1; while (j < L.length && !/^##\s/.test(L[j])) j++;
  return { lines: L.slice(i + 1, j), from: i, to: j };
}
const cells = (l) => l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
// the numbers of the core questions, in their order
function coreNumbers(sec) {
  const only = sec.lines.join("\n").match(/ONLY=([\d,]+)/);
  if (only) return only[1].split(",").map(Number);
  const head = sec.lines.findIndex((l) => /^\s*\|/.test(l) && cells(l).includes("#"));
  if (head >= 0) {
    const col = cells(sec.lines[head]).indexOf("#"), out = [];
    for (const l of sec.lines.slice(head + 1)) { if (!/^\s*\|/.test(l)) break; const n = parseInt(cells(l)[col], 10); if (n) out.push(n); }
    if (out.length) return out;
  }
  const out = [];
  for (const l of sec.lines.filter((x) => /^\s*-\s/.test(x))) for (const m of l.matchAll(/(?<![\d.])(\d+)\s*\(/g)) out.push(+m[1]);
  return out;
}
// the wording of each question, in the formats the domains wrote (30.11):
//   a "### N." section with its turns ("- **אני:** …", "- **עוזר AI:** …"): the last "אני" is the question, the turns before it the talk;
//   a table whose header has "#" and "שאלה"/"השאלה": the row of that number (the core section's own table first, then the others)
function questionsFromMd(md, sec) {
  const L = md.split(/\r?\n/), fromSec = {}, inCore = {}, elsewhere = {};
  for (let i = 0; i < L.length; i++) {
    const m = /^###\s+(\d+)[.)]\s/.exec(L[i]);
    if (m) {
      const turns = [];
      for (let j = i + 1; j < L.length && !/^##/.test(L[j]); j++) {
        const t = /^\s*-\s*\*\*(אני|עוזר AI):\*\*\s*(.+)$/.exec(L[j]);
        if (t) turns.push([t[1] === "אני" ? "ME" : "עוזר AI", t[2].trim()]);
      }
      const last = turns.map((t) => t[0]).lastIndexOf("ME");
      if (last >= 0) fromSec[+m[1]] = { n: +m[1], q: turns[last][1], talk: turns.slice(0, last), note: "" };
      continue;
    }
    if (!/^\s*\|/.test(L[i]) || (i > 0 && /^\s*\|/.test(L[i - 1]))) continue;   // the first line of a table: its header
    const head = cells(L[i]), nCol = head.indexOf("#"), qCol = head.findIndex((c) => /^ה?שאלה$/.test(c));
    if (nCol < 0 || qCol < 0) continue;
    const to = i >= sec.from && i < sec.to ? inCore : elsewhere;
    for (let j = i + 1; j < L.length && /^\s*\|/.test(L[j]); j++) {
      const c = cells(L[j]), n = parseInt(c[nCol], 10);
      // a note of the team inside the cell ("(עברה)", "(מלכודת)") and bold marks are not part of the question the member asks
      if (n && c[qCol] && !(n in to)) to[n] = { n, q: c[qCol].replace(/\*\*/g, "").replace(/\s*\((עברה|נכשלה|מלכודת|נסיגה)[^)]*\)\s*$/, "").replace(/^״|״$/g, "").trim(), talk: [], note: c.filter((_, k) => k !== nCol && k !== qCol).join(" | ") };
    }
  }
  return Object.assign({}, elsewhere, inCore, fromSec);
}
function domainPlan(dom) {
  const dir = path.join(BASE, dom), mdF = path.join(dir, "שאלות.md");
  if (!fs.existsSync(mdF)) return { dom, error: "אין שאלות.md" };
  const md = fs.readFileSync(mdF, "utf8"), sec = coreSection(md);
  if (!sec) return { dom, error: "אין סעיף \"ליבה לסבב 2\"" };
  const nums = coreNumbers(sec);
  if (!nums.length) return { dom, error: "לא נמצאו מספרים בסעיף הליבה" };
  const jsF = path.join(dir, process.env.QF || "שאלות.json");
  const js = fs.existsSync(jsF) ? Object.fromEntries(JSON.parse(fs.readFileSync(jsF, "utf8")).map((x) => [x.n, x])) : {};
  const fromMd = questionsFromMd(md, sec);
  const qs = nums.map((n) => js[n] ? { n, q: js[n].q, talk: js[n].talk || [], kind: js[n].kind, from: "json" }
    : fromMd[n] ? { n, q: fromMd[n].q, talk: fromMd[n].talk, from: "md", talkNeeded: !fromMd[n].talk.length && /שיחה קודמת|שאלת המשך/.test(fromMd[n].note) } : { n, missing: true });
  return { dom, dir, qs };
}

(async () => {
  const doms = !ARG || ARG === "all" ? fs.readdirSync(BASE, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [ARG];
  const plans = doms.map(domainPlan);
  if (DRY) {
    let bad = 0;
    for (const p of plans) {
      if (p.error) { console.log("✗ " + p.dom + ": " + p.error); bad++; continue; }
      const miss = p.qs.filter((x) => x.missing), talk = p.qs.filter((x) => x.talkNeeded);
      console.log((miss.length ? "✗ " : "✓ ") + p.dom + ": " + p.qs.length + " שאלות (" + p.qs.map((x) => x.n).join(",") + ")" + (miss.length ? ", בלי נוסח: " + miss.map((x) => x.n).join(",") : "") + (talk.length ? ", צריכות שיחה קודמת שאין בקובץ: " + talk.map((x) => x.n).join(",") : ""));
      for (const x of p.qs.filter((y) => !y.missing)) console.log("    #" + x.n + " [" + x.from + (x.talk.length ? ", שיחה " + x.talk.length : "") + "] " + x.q.slice(0, 90));
      if (miss.length) bad++;
    }
    console.log("בדיקה יבשה: לא נשלח דבר לאתר הניסיון ולא נגעתי בתור. " + (bad ? bad + " תחומים לא מוכנים" : "כל התחומים מוכנים"));
    process.exit(bad ? 1 : 0);
  }
  const { STAGING, sql } = require(path.join(ROOT, "site/tools/staging/api"));
  const lib = require(path.join(ROOT, "site/tools/e2e/lib.js"));
  const ready = plans.filter((p) => !p.error);
  plans.filter((p) => p.error).forEach((p) => console.log("דילגתי על " + p.dom + ": " + p.error));
  const ME = "סריקת ליבה: " + (ready.length === 1 ? ready[0].dom : ready.length + " תחומים");
  for (;;) { const t = fs.existsSync(QF) ? fs.readFileSync(QF, "utf8").trim() : ""; if (!t || t.startsWith(ME)) break; console.log("התור תפוס: " + t.slice(0, 80)); await wait(60000); }
  fs.writeFileSync(QF, ME + ", סבב 2, מ-" + new Date().toTimeString().slice(0, 5) + "\n");
  const release = () => { if (fs.existsSync(QF) && fs.readFileSync(QF, "utf8").startsWith(ME)) fs.writeFileSync(QF, ""); };
  process.on("exit", release); process.on("SIGINT", () => process.exit(130));
  const a = await lib.session(process.env.ROLE || "married");
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  for (const p of ready) {
    const outF = path.join(p.dir, OUT), res = fs.existsSync(outF) ? JSON.parse(fs.readFileSync(outF, "utf8")) : {};
    for (const x of p.qs) {
      if (x.missing) { res[x.n] = { n: x.n, error: "אין נוסח לשאלה" }; continue; }
      const ids = [];
      try {
        const talk = x.talk || [];
        for (const [who, t] of talk) { const id = crypto.randomUUID(); ids.push(id);
          await sql(STAGING, `insert into posts (id, space_id, author, text, by_ai) values ('${id}', '${room}', '${a.id}', '${t.replace(/'/g, "''")}', ${who !== "ME"})`); }
        const mine = crypto.randomUUID(), ans = crypto.randomUUID(); ids.push(mine, ans);
        await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${mine}', '${room}', '${a.id}', '${x.q.replace(/'/g, "''")}')`);
        const lines = [...talk, ["ME", x.q]].map((t, i) => "#" + (i + 1) + " " + (t[0] === "ME" ? a.name : t[0]) + ": " + t[1].replace(/\n/g, " ")).join("\n");
        const input = "שמך כאן: \"עוזר AI\". " + a.name + " פנה אליך, ותשובתך תתפרסם בצ'אט, בשמך.\n\nהשיחה עד עכשיו:\n" + lines +
          "\n\nהבקשה של " + a.name + ": " + x.q + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם.";
        let r, j, tries = 0, limited = 0; const t0 = Date.now();
        for (;;) {
          tries++;
          await sql(STAGING, `delete from ai_gemini_calls where member='${a.id}'`);
          r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
            body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: mine }, input }) });
          j = await r.json().catch(() => ({}));
          // the helper is busy: not a failure of the answer. A minute, and again (up to 10 times)
          if ((r.status === 429 || j.code === "rate_limited") && limited < 10) { limited++; console.log("  #" + x.n + " עמוס (rate_limited), מחכה דקה, ניסיון " + (limited + 1)); await wait(60000); continue; }
          break;
        }
        const out = String((await sql(STAGING, `select text from posts where id = '${ans}'`))[0]?.text || j.text || j.error || "");
        res[x.n] = { n: x.n, q: x.q, status: r.status, ms: Date.now() - t0, waited: (j.timing && j.timing.wait) || 0, rateLimited: limited, tries,
          route: j.fellBack ? "חלופי: " + j.fellBack.join(", ") : (j.provider || null), code: j.code || null, answer: out };
        console.log(p.dom + " #" + x.n + " (" + r.status + ", " + Math.round((Date.now() - t0) / 1000) + "ש', המתנה " + Math.round(res[x.n].waited / 1000) + "ש') " + out.replace(/\n/g, " ").slice(0, 140));
      } catch (e) { res[x.n] = { n: x.n, q: x.q, error: String(e) }; console.log(p.dom + " #" + x.n + " שגיאה: " + e); }
      finally { if (ids.length) await sql(STAGING, `delete from posts where id in (${ids.map((i) => "'" + i + "'").join(",")})`).catch(() => {}); }
      fs.writeFileSync(outF, JSON.stringify(res, null, 1));
      await wait(GAP);
    }
    console.log("נשמר:", outF);
  }
  process.exit(0);
})();
