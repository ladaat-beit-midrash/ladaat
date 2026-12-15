// ai-team.js, recommendation 2 of the structure review (the manager approved 27.11.2026): a busy model is tried once more, then the next
// one; a call without a verdict for a day stops a new task; --review-last and --stats. All against a local fake server and a ledger of its
// own (AITEAM_URL, AITEAM_LOG), so nothing reaches a model and the real ledger is not touched.
//   node site/tools/tests/ai-team-fallback.js
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), { execFile } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const TOOL = process.env.AITEAM_TOOL || path.join(ROOT, "site", "tools", "ai-team.js");   // AITEAM_TOOL: an older copy, to see the test fail before
fs.mkdirSync(path.join(ROOT, "משרד", "זמני"), { recursive: true });
const dir = fs.mkdtempSync(path.join(ROOT, "משרד", "זמני", "ai-team-test-"));
const LOG = path.join(dir, "יומן.md"), TASK = path.join(dir, "task.md");
fs.writeFileSync(TASK, "בדיקה של הכלי");
let bad = 0, seen = [];
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const busy = new Set(["gemini:flash"]);   // flash answers 429, every time
const srv = http.createServer((q, s) => {
  let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => {
    const j = JSON.parse(b || "{}"); seen.push(j.model);
    if (busy.has(j.model)) { s.writeHead(429, { "content-type": "application/json" }); s.end(JSON.stringify({ error: "provider 429" })); return; }
    s.writeHead(200, { "content-type": "application/json" }); s.end(JSON.stringify({ text: "תשובה מ-" + j.model, tokens_in: 1, tokens_out: 1, ms: 5 }));
  });
});
const run = (a) => new Promise((res) => execFile("node", [TOOL, ...a], { cwd: ROOT, encoding: "utf8",
  env: { ...process.env, AITEAM_URL: "http://127.0.0.1:" + srv.address().port, AITEAM_LOG: LOG, AITEAM_WAIT_MS: "50" } },
  (e, so, se) => res({ ok: !e, out: String(so || "") + String(se || "") })));
const rows = () => fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("\n").filter((l) => /^\| \d{12}-/.test(l)) : [];
srv.listen(0, "127.0.0.1", async () => {
  try {
    // 1. a busy model: two tries, then the next one, and the ledger says so
    let r = await run(["--model", "gemini:flash", "--mode", "text", "--task", path.relative(ROOT, TASK)]);
    if (!r.ok || !/תשובה מ-gemini:flash-lite/.test(r.out)) fail("לא עבר למודל הבא: " + r.out.slice(0, 200));
    else if (seen.join(",") !== "gemini:flash,gemini:flash,gemini:flash-lite") fail("סדר הניסיונות: " + seen.join(","));
    else console.log("1. מודל עמוס: ניסיון חוזר אחד, ואז המודל הבא");
    const L = rows();
    if (L.length !== 3 || !/נכשל: 429/.test(L[0]) || !/gemini:flash-lite/.test(L[2]) || !/עבר מ-gemini:flash/.test(L[2])) fail("היומן: " + L.join("\n"));
    else console.log("2. ביומן: שני הכישלונות, והתשובה עם ״עבר מ-״");
    // 3. --no-fallback stops at the busy model
    seen = [];
    r = await run(["--model", "gemini:flash", "--mode", "text", "--no-fallback", "--task", path.relative(ROOT, TASK)]);
    if (r.ok || seen.some((m) => m !== "gemini:flash")) fail("--no-fallback עבר למודל אחר"); else console.log("3. --no-fallback: נעצר במודל שביקשו");
    // 4. --review-last gives the newest waiting call its verdict
    r = await run(["--review-last", "--verdict", "accepted", "--fixed", "בדיקה"]);
    if (!r.ok || !rows().some((l) => / \| כן \| בדיקה \|$/.test(l))) fail("--review-last: " + r.out); else console.log("4. --review-last: הציון נכתב");
    // 5. eleven old calls with no verdict stop a new task; --force passes; --retire-old clears them
    const old = Array.from({ length: 11 }, (_, i) => "| 2611200000" + String(i).padStart(2, "0") + "-ab" + String(i).padStart(2, "0") + " | ישן | groq:gpt-oss | text | ישנה | — | — | — | ממתין לבדיקה | — |");
    fs.appendFileSync(LOG, old.join("\n") + "\n");
    r = await run(["--model", "groq:gpt-oss", "--mode", "text", "--task", path.relative(ROOT, TASK)]);
    if (r.ok || !/קריאות שמחכות לבדיקה יותר מיום/.test(r.out)) fail("לא נחסם עם 11 קריאות ישנות"); else console.log("5. 11 קריאות ישנות בלי ציון: משימה חדשה נחסמת");
    r = await run(["--model", "groq:gpt-oss", "--mode", "text", "--force", "--task", path.relative(ROOT, TASK)]);
    if (!r.ok) fail("--force לא עבר"); else console.log("6. --force: עובר");
    r = await run(["--retire-old"]);
    if (!/סומנו 11/.test(r.out)) fail("--retire-old: " + r.out); else console.log("7. --retire-old: 11 סומנו ״לא נבדק (ישן)״");
    r = await run(["--model", "groq:gpt-oss", "--mode", "text", "--task", path.relative(ROOT, TASK)]);
    if (!r.ok) fail("אחרי הניקוי עדיין נחסם"); else console.log("8. אחרי הניקוי: עובר בלי --force");
    // 9. --stats
    r = await run(["--stats", "--days", "30"]);
    if (!/gemini:flash · text \| 4 \| 4 \|/.test(r.out) || !/gemini:flash-lite · text \| 1 \| 0 \| 1 \| 1 \/ 0 \/ 0 \| 100% \|/.test(r.out)) fail("--stats:\n" + r.out);
    else console.log("9. --stats: קריאות, כישלונות ואחוז קבלה לכל מודל");
  } finally {
    srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  }
  if (bad) process.exit(1);
  console.log("ai-team.js, מעבר אוטומטי ויומן: כל הבדיקות עברו");
});
