// לדעת · בדיקת האתר, הבאגים ויומן התקלות בלי מודל (משה 15.12.2026: לחסוך בקרדיטים בלי לאבד בדיקה).
// במקום שלוש משימות ענן שהפעילו מודל כדי לכתוב ״אין חדש״: GitHub Actions (.github/workflows/site-check.yml) שלוש פעמים ביום.
// שורה ל-office_tasks (שמעירה את המנהל, ורק אז מופעל מודל) נכתבת רק כשיש משהו שעוד לא דווח:
//   פנייה של חבר, רעיון / הצעה / עצה של ה-AI, מייל בתיבה, באג (bug_report), סוג תקלה חדש בדפדפנים, התראה (מסד, קבצים,
//   cron, מייל, Gemini, אוצריא), משימה קבועה שלא רצה, גיבוי ב-GitHub שלא הצליח, והאתר החי שלא נפתח.
//
//   node site/tools/site-check.js            כותב למנהל ומעדכן את מה שכבר דווח
//   node site/tools/site-check.js --dry      קורא בלבד: לא כותב למסד ולא לקובץ המצב, ומדפיס ספירות בלבד
//   --force   גם בשבת ובחג        --no-browser   בלי פתיחת האתר בדפדפן
//
// מה שכבר דווח נשמר ב-STATE (בגיטהאב: actions/cache). בלי הקובץ (הריצה הראשונה) מה שכבר פתוח נרשם כידוע, ונכתבת שורה
// אחת עם הספירות; דחוף, משימה שלא רצה ובדיקה שנכשלה נשלחים גם אז. פנייה נרשמת כ״דווחה״ רק אם נכנסה לשורה
// שנכתבה בפועל. ביומן של GitHub מודפסות ספירות בלבד, בלי טקסט של חברים.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const db = require("./live-db.js"), pulse = require("./pulse.js");
const ROOT = db.ROOT;
const DRY = process.argv.includes("--dry");
const STATE = process.env.STATE_FILE || path.join(ROOT, "משרד", "זמני", "site-check-state.json");
const SITE_URL = "https://divine-sunset-7d29.ml364412435.workers.dev/demo.html";
const H = 36e5, DAY = 24 * H, PER_GROUP = 8;

const hash = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);
const one = (s, n = 220) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
const il = (d) => new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).slice(0, 16);
const today = il(Date.now()).slice(0, 10);

// ---------- what there is now. Each item: { group, key, keep, line } ----------
// keep: how long a reported key is remembered after it is no longer seen (0: forgotten at once, so a return is reported again)
const items = [];
const add = (group, key, line, keep = 0) => items.push({ group, key: group + ":" + hash(key), line: one(line, 320), keep });

async function fromCheckSql() {
  const rows = await db.sql(fs.readFileSync(path.join(ROOT, "משרד", "מנהל", "בדיקה.sql"), "utf8"));
  const kinds = { contact: "פנייה", idea: "רעיון של AI", proposal: "הצעה של AI", advice: "עצה מאושרת של AI", inbox: "מייל באתר" };
  for (const r of rows) {
    if (r.k === "bug") continue;   // the whole bug_report is read below, not only the last 3 hours
    if (kinds[r.k]) {
      // a member's bug / other contact is the manager's standing rule: its own heading
      const group = r.k === "contact" && (r.type === "bug" || r.type === "other") ? "report" : "site";
      add(group, [r.k, r.type, r.t, r.txt].join("|"), [kinds[r.k], r.type, r.t, r.name, r.txt].filter(Boolean).join(" · "));
    } else {
      // limits, cron, mail, errors, otzaria: their time and counts change by the hour, so once a day for each kind and subject
      const subject = r.k === "cron" ? String(r.txt).split(/[: (]/)[0] : r.k === "limit" ? String(r.txt).split(/[ :,]/).slice(0, 2).join(" ") : "";
      add("alert", [r.k, r.type, subject, today].join("|"), ["התראה", r.k, r.type, r.txt, r.name].filter(Boolean).join(" · "), 3 * DAY);
    }
  }
}

async function bugs() {
  const rows = await db.sql("select signature, status, times, members, last_seen_il, place, sample from public.bug_report where status in ('new','open','recurring')");
  for (const r of rows) add("report", "bug|" + r.signature + (r.status === "recurring" ? "|r" : ""),
    ["באג", r.status === "recurring" ? "חזר" : "", r.last_seen_il, r.members + " חברים", r.place, r.sample].filter(Boolean).join(" · "));
}

// a kind of browser error not seen in the last 30 days (bug_report is built once a night; this is the fresh side)
async function faults() {
  const rows = await db.sql("select message, place, count(*)::int n, count(distinct member_id)::int members from public.client_errors " +
    "where created_at > now() - interval '24 hours' and not (message like '[live connection]%' or message like '[sign-in]%' or message like '[info]%') " +
    "group by 1,2 order by n desc limit 200");
  for (const r of rows) add("fault", "err|" + String(r.message).replace(/\d+/g, "0").replace(/https?:\/\/\S+/g, "u") + "|" + String(r.place).replace(/\d+/g, "0"),
    [r.n + " פעמים, " + r.members + " חברים", r.place, r.message].join(" · "), 30 * DAY);
}

async function siteOpens() {
  const bad = (why) => add("urgent", "site|" + today + "|" + why, "דחוף: האתר לא נפתח · " + why, DAY);
  const html = fs.readFileSync(path.join(ROOT, "kikar.html"), "utf8");
  // the built page may end without these tags; when one is there, it must be only at the very end
  for (const tag of ["</body>", "</html>"]) if (html.includes(tag) && html.indexOf(tag) < html.length - 200) add("urgent", "tag|" + today + tag, "ב-kikar.html המחרוזת " + tag + " לא רק בסוף הדף", DAY);
  if (process.argv.includes("--no-browser")) return;
  let chromium, exe;
  try { chromium = require(path.join(ROOT, "site", "tools", "e2e", "node_modules", "playwright-core")).chromium; exe = require("./browser-path.js")(); } catch (e) {}
  if (!chromium || !exe) throw new Error("אין דפדפן לבדיקת האתר (playwright-core או chromium)");
  const browser = await chromium.launch({ executablePath: exe });
  try {
    let why = "";
    for (let attempt = 1; attempt <= 2; attempt++) {
      const page = await browser.newPage(), errors = [];
      page.on("pageerror", (e) => errors.push(e.name + ": " + e.message));
      try {
        await page.goto(SITE_URL, { waitUntil: "load", timeout: 60000 });
        await page.waitForTimeout(1500);
        const seen = await page.evaluate(() => ({ main: (document.querySelector("#main") || {}).innerText || "", all: document.body.innerText }));
        why = !seen.main.trim() ? "התוכן הראשי ריק" : /(^|\n)\s*var |\bfunction\s*\(/.test(seen.all) ? "קוד נראה בדף" : errors.find((e) => /SyntaxError/.test(e)) || "";
      } catch (e) { why = e.message.split("\n")[0]; }
      await page.close();
      if (!why) return;
    }
    bad(why);
  } finally { await browser.close(); }
}

// scheduled tasks: by the pulse in the database. GitHub's backup: by its runs (only inside Actions, with GITHUB_TOKEN)
async function missed() {
  const c = pulse.check(Date.now(), await db.pulseRows());
  if (!DRY) for (const name of c.fresh || []) await db.beat(name, "עוד לא רצה מאז שהדופק התחיל");
  for (const x of c) add("task", x.task + "|" + today, x.text, 2 * DAY);
  const repo = process.env.GITHUB_REPOSITORY, key = process.env.GITHUB_TOKEN;
  if (!repo || !key) return;
  const r = await fetch("https://api.github.com/repos/" + repo + "/actions/workflows/nightly-backup.yml/runs?status=success&per_page=1",
    { headers: { Authorization: "Bearer " + key, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error("GitHub ענה " + r.status);
  const last = ((await r.json()).workflow_runs || [])[0];
  if (!last || Date.now() - Date.parse(last.updated_at) > 30 * H)
    add("task", "backup|" + today, "גיבוי המסד ב-GitHub (nightly-backup) לא הצליח " + (last ? "מאז " + il(last.updated_at) : "אף פעם"), 2 * DAY);
}

const HEADS = { urgent: "בדיקת אתר, דחוף:", report: "דיווח חברים לטיפול:", task: "משימה שלא רצה:", fault: "תקלות חדשות בדפדפנים:", alert: "בדיקת אתר, התראות:", site: "בדיקת אתר:", check: "בדיקת אתר, חלק מהבדיקה לא רץ:" };

(async () => {
  pulse.useWindows(await db.quietWindows().catch(() => null));
  const q = pulse.quiet();
  if (q.quiet && !process.argv.includes("--force")) {
    console.log("שבת או חג: לא בודקים");
    if (!DRY) await db.beat("ladaat-site-check", "דילגתי: שבת/חג");
    return;
  }
  // one check that fails does not hide the others; it is reported too, and the run fails at the end
  let failed = 0;
  for (const [name, fn] of [["בדיקה.sql", fromCheckSql], ["באגים", bugs], ["תקלות", faults], ["האתר החי", siteOpens], ["משימות", missed]]) {
    try { await fn(); }
    catch (e) { failed++; console.log("נכשל: " + name + " · " + one(e.message, 160)); add("check", "fail|" + name + "|" + today, name + ": " + one(e.message, 200), DAY); }
  }

  let state = null;
  try { state = JSON.parse(fs.readFileSync(STATE, "utf8")); } catch (e) {}
  const first = !state;
  if (first) state = {};
  const now = Date.now(), present = new Set(items.map((i) => i.key));
  let news = items.filter((i) => !state[i.key]);
  let known = [];
  if (first) { known = news.filter((i) => !["urgent", "task", "check"].includes(i.group)); news = news.filter((i) => !known.includes(i)); }
  // what was reported and is still there stays; the rest stays only as long as its keep says (a failed check keeps everything)
  const next = {};
  for (const [k, v] of Object.entries(state)) if (present.has(k)) next[k] = { at: now, keep: v.keep }; else if (failed || now - v.at < v.keep) next[k] = v;

  console.log("נמצאו " + items.length + ", חדשים " + news.length + " (" + Object.keys(HEADS).map((g) => g + " " + news.filter((i) => i.group === g).length).join(", ") + ")");
  if (DRY) return;
  if (known.length) {
    const n = (g) => known.filter((i) => i.group === g).length;
    await db.officeTask("בדיקת אתר בלי מודל התחילה לרוץ. כבר פתוחים ולא ידווחו שוב: " + n("report") + " דיווחי חברים ובאגים, " + n("site") + " פניות ורעיונות אחרים, " +
      n("fault") + " סוגי תקלות, " + n("alert") + " התראות. מכאן והלאה נשלח רק מה שחדש.");
    for (const i of known) next[i.key] = { at: now, keep: i.keep };
  }
  for (const group of Object.keys(HEADS)) {
    let list = news.filter((i) => i.group === group);
    if (!list.length) continue;
    // what does not fit goes in the next run: it is not marked as reported
    const sent = [];
    let body = HEADS[group];
    for (const i of list) { const line = "\n" + (sent.length + 1) + ". " + i.line; if (sent.length >= PER_GROUP || body.length + line.length > 3800) break; body += line; sent.push(i); }
    if (list.length > sent.length) body += "\nועוד " + (list.length - sent.length) + ", בריצה הבאה";
    await db.officeTask(body);
    for (const i of sent) next[i.key] = { at: now, keep: i.keep };
    fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(next));
  }
  fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(next));
  await db.beat("ladaat-site-check", news.length ? "דווחו " + news.length : "אין חדש");
  if (failed) process.exitCode = 1;
})().catch((e) => { console.log("בדיקת האתר נכשלה: " + one(e.message, 200)); process.exit(1); });
