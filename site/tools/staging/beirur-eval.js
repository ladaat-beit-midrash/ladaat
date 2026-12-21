// "ספריית הבירורים": ריצה חוזרת של כתיבת הטיוטה על דיונים אמיתיים, לפני ואחרי שינוי פרומפט (כללי-פרומפט.md, כלל 14). אתר הניסיון בלבד.
//   node site/tools/staging/beirur-eval.js --out <תיקייה> --label <שם> [--threads id,id] [--runs 3] [--prompt-file קובץ.txt] [--fn קובץ.ts] [--limit-rpd 200]
// לכל דיון ולכל ריצה: נכנסת שורת ״הוצע״ זמנית, פונקציית ה-AI (action beirur) כותבת טיוטה כמו בלחיצה על ״כן״, הטיוטה נקראת ונשמרת
// ב-<out>/<label>.json, והשורה נמחקת. --prompt-file מחליף את הפרומפט רק בהגדרות אתר הניסיון (settings.ai.prompts.beirur) ומחזיר בסוף.
// --limit-rpd מעלה בהגדרות אתר הניסיון את המכסה היומית שהשער סופר למודל החזק (ומחזיר בסוף); מכסת גוגל עצמה לא משתנה.
const path = require("path"), fs = require("fs");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const OUT = path.resolve(opt("out", path.join(__dirname, "..", "..", "..", "משרד", "זמני")));
const LABEL = opt("label", "run");
const THREADS = opt("threads", "50ae58a8-b61f-4b35-b497-7a3f611a19b4,e2353ceb-13e1-4e49-8d4d-fd9fef8d1b27,fe8e9bac-2646-486d-84be-ef9bfb600cc0").split(",");
const RUNS = Number(opt("runs", "3"));
const PROMPT = opt("prompt-file", "");
const RPD = Number(opt("limit-rpd", "0"));
const MODEL = opt("model", "");
const FN = opt("fn", "");   // a file of the function "ai" to put on staging first (the staging lock is ours by then; another run may have left its own version there)
const lit = (s) => "'" + String(s).replace(/\u0000/g, "").replace(/'/g, "''") + "'";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await lib.takeLock(40 * 60 * 1000);
  const adm = await lib.session("admin");
  const deploy = () => { const { spawnSync } = require("child_process"); const r = spawnSync(process.execPath, [path.join(__dirname, "deploy-fn.js"), "ai"].concat(FN ? [FN] : []), { encoding: "utf8" }); console.log((r.stdout || r.stderr || "").trim()); if (r.status) process.exit(1); };
  deploy(); await wait(8000);
  const old = (await sql(STAGING, "select value from settings where key = 'ai'"))[0].value;
  const set = (v) => sql(STAGING, "update settings set value = " + lit(JSON.stringify(v)) + "::jsonb where key = 'ai'");
  const restore = async () => { await set(old); };
  const next = JSON.parse(JSON.stringify(old));
  next.prompts = { ...(next.prompts || {}) }; delete next.prompts.beirur;
  if (PROMPT) next.prompts.beirur = fs.readFileSync(PROMPT, "utf8");
  if (RPD) next.modelLimits = { ...(next.modelLimits || {}), "gemini-3.6-flash": { rpm: 5, rpd: RPD, tpm: 250000 } };
  if (MODEL) next.monthlyModel = MODEL;
  await set(next);
  await wait(32000);   // the function keeps the settings for 30 seconds
  const results = [];
  // --models a,b,c: one draft for each model named (settings.ai.monthlyModel is the strong one of the draft), to see which of them the free key can use at all:
  // the draft's `model` is the one that wrote it, and it is the light one when the named one was refused
  const MODELS = opt("models", "").split(",").filter(Boolean);
  if (MODELS.length) {
    const id = THREADS[0], [t] = await sql(STAGING, `select id, space_id, title from threads where id = '${id}'`);
    try {
      for (const m of MODELS) {
        await set({ ...next, monthlyModel: m }); await wait(32000);
        await sql(STAGING, `delete from beirur_library where thread_id = '${id}'; insert into beirur_library (thread_id, space_id, state, offered_to) values ('${id}', '${t.space_id}', 'offered', '${adm.id}')`);
        const t0 = Date.now();
        const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + adm.s.access_token, "content-type": "application/json" }, body: JSON.stringify({ action: "beirur", thread: id }) });
        const j = await r.json().catch(() => ({}));
        const [row] = await sql(STAGING, `select model from beirur_library where thread_id = '${id}'`);
        console.log(`${m}: ${r.status} נכתב ב-${(row && row.model) || "-"} ${Date.now() - t0}ms ${j.error || ""}`);
        await sql(STAGING, `delete from beirur_library where thread_id = '${id}'`);
        await wait(16000);
      }
    } finally { await restore(); }
    process.exit(0);
  }
  process.on("SIGINT", async () => { await restore(); process.exit(1); });
  try {
    for (const id of THREADS) {
      const [t] = await sql(STAGING, `select id, space_id, title from threads where id = '${id}'`);
      for (let i = 0; i < RUNS; i++) {
        await sql(STAGING, `delete from beirur_library where thread_id = '${id}'; insert into beirur_library (thread_id, space_id, state, offered_to) values ('${id}', '${t.space_id}', 'offered', '${adm.id}')`);
        const t0 = Date.now();
        // staging is shared: another run may have put its own version of the function there (400 "בקשה לא תקינה" is the old one, with no such action),
        // and a busy moment answers 429. The first is answered with our own function again, the second with a wait
        let r, j;
        for (let tries = 0; tries < 4; tries++) {
          r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + adm.s.access_token, "content-type": "application/json" }, body: JSON.stringify({ action: "beirur", thread: id }) });
          j = await r.json().catch(() => ({}));
          if (r.status === 400 && /בקשה לא תקינה/.test(j.error || "")) { console.log("  (הפונקציה באתר הניסיון הוחלפה בידי ריצה אחרת: מעלה שוב)"); deploy(); await wait(8000); }
          else if (r.status === 429 || r.status === 409) { await wait(65000); }
          else break;
          await sql(STAGING, `delete from beirur_library where thread_id = '${id}'; insert into beirur_library (thread_id, space_id, state, offered_to) values ('${id}', '${t.space_id}', 'offered', '${adm.id}')`);
        }
        const [row] = await sql(STAGING, `select state, domain, model, data from beirur_library where thread_id = '${id}'`);
        const rec = { thread: id, title: t.title, run: i + 1, status: r.status, ms: Date.now() - t0, reply: j, model: row && row.model, domain: row && row.domain, data: row && row.data };
        results.push(rec);
        console.log(`${t.title.slice(0, 30)} #${i + 1}: ${r.status} ${rec.model || "-"} ${rec.ms}ms ${j.error || (j.skip ? "skip" : "")}${j.warn ? " warn:" + j.warn : ""}`);
        await sql(STAGING, `delete from beirur_library where thread_id = '${id}'`);
        fs.writeFileSync(path.join(OUT, LABEL + ".json"), JSON.stringify(results, null, 1));
        await wait(16000);   // the gate lets a model take about four requests a minute
      }
    }
  } finally { await restore(); }
  console.log("נשמר: " + path.join(OUT, LABEL + ".json"));
  process.exit(0);
})().catch(async (e) => { console.error("נכשל:", e.message); process.exit(1); });
