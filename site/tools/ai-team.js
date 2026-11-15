// צוות המודלים (משה, 15.11.2026): the free models as code partners. A Claude worker gives a model a task and code from site/src or
// site/functions; the model returns a diff or a draft; the worker reviews it, fixes it, runs the gate and checks staging. The model never
// commits, deploys or runs SQL: this tool only prints and saves its answer. The keys stay in Supabase, behind the function aiteam.
//
//   node site/tools/ai-team.js --model cerebras:qwen --task task.md --files site/src/js/17-forum-posts.js,site/src/css/02-type-header.css
//        [--mode diff|draft|review|scan|text] [--max 4000] [--temp 0.2] [--effort none|low|medium|high] [--staging]
//   node site/tools/ai-team.js --review <id> --verdict accepted|partial|rejected --fixed "what the worker changed"
//   node site/tools/ai-team.js --list [--staging]               the allowed models, Cerebras spend, Gemini calls today
//   node site/tools/ai-team.js --provider-models [--staging]    the ids each provider serves now
//   node site/tools/ai-team.js --setup staging|live             a new token: set as AITEAM_TOKEN there and kept in site\secrets-aiteam*.txt
//
// Models: groq:gpt-oss-20b (small, fast), groq:gpt-oss, groq:qwen, cerebras:qwen, cerebras:gpt-oss, gemini:flash, gemini:flash-lite,
// openrouter:<id>:free. Which model for what: משרד\סיכומים\נתב-מודלים.md, "צוות המודלים".
// Never sent: files outside site/src and site/functions, any secrets* file, and any text that looks like a key (the function checks again).
// Private chats and members' details are not in these folders; do not paste them into a task file either.
// Every call is written to משרד\סיכומים\יומן-צוות-מודלים.md; the worker fills in the verdict with --review.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOT = path.resolve(__dirname, "..", "..");
const STAGING = "qhyjtqyjidvyjxcjhcnx", LIVE = "jclvtrmxlqnuxopfcwyv";
const LOG = path.join(ROOT, "משרד", "סיכומים", "יומן-צוות-מודלים.md");
const OUTDIR = path.join(ROOT, "משרד", "זמני", "ai-team");

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true); };
const staging = !!opt("staging", false);
const ref = staging ? STAGING : LIVE;
const tokenFile = path.join(ROOT, "site", staging ? "secrets-aiteam-staging.txt" : "secrets-aiteam.txt");
const url = "https://" + ref + ".supabase.co/functions/v1/aiteam";
const SECRET_LIKE = /\b(sbp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|csk-[A-Za-z0-9]{20,}|sb_secret_[A-Za-z0-9_-]{10,}|eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

function token() {
  if (!fs.existsSync(tokenFile)) throw new Error("אין אסימון ב-" + path.basename(tokenFile) + ". הרץ קודם: node site/tools/ai-team.js --setup " + (staging ? "staging" : "live"));
  return fs.readFileSync(tokenFile, "utf8").trim();
}
async function call(body) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-aiteam-token": token() }, body: JSON.stringify(body), signal: AbortSignal.timeout(170000) });
  const b = await r.json().catch(() => ({}));
  return { status: r.status, body: b };
}

// --setup: a fresh random token, set as the function's secret and kept on this computer only (git ignores secrets*)
async function setup(where) {
  const t = crypto.randomBytes(32).toString("base64url");
  if (where === "staging") {
    const { api } = require("./staging/api");
    const r = await api(STAGING, "/secrets", { method: "POST", body: JSON.stringify([{ name: "AITEAM_TOKEN", value: t }]) });
    if (!r.ok) throw new Error("secret " + r.status);
    fs.writeFileSync(path.join(ROOT, "site", "secrets-aiteam-staging.txt"), t);
  } else if (where === "live") {
    // the live access key, read the way site\set-gemini.ps1 reads it; it is used for this one call and never printed
    const line = fs.readFileSync(path.join(ROOT, "site", "secrets.txt"), "utf8").split(/\r?\n/).find((l) => /^\s*sbp_\S+\s*$/.test(l));
    if (!line) throw new Error("no access key in site/secrets.txt");
    const r = await fetch("https://api.supabase.com/v1/projects/" + LIVE + "/secrets", { method: "POST", headers: { Authorization: "Bearer " + line.trim(), "Content-Type": "application/json" }, body: JSON.stringify([{ name: "AITEAM_TOKEN", value: t }]) });
    if (!r.ok) throw new Error("secret " + r.status);
    fs.writeFileSync(path.join(ROOT, "site", "secrets-aiteam.txt"), t);
  } else throw new Error("--setup staging | live");
  console.log("AITEAM_TOKEN נקבע ב-" + where + "; האסימון נשמר רק במחשב הזה");
}

// the files a model may see: only site/src and site/functions, never a secrets file, never text that looks like a key
function readFiles(list) {
  return list.map((f) => {
    const abs = path.resolve(ROOT, f), rel = path.relative(ROOT, abs).replace(/\\/g, "/");
    // the site's own code only: its parts, its server functions, the data layer and the Worker (none of them holds a key)
    if (!/^site\/(src|functions)\//.test(rel) && !/^site\/(db|worker)\.js$/.test(rel)) throw new Error("רק קבצים מ-site/src, ‏site/functions, ‏site/db.js ו-site/worker.js: " + rel);
    if (/secret|סוד|סיסמ|\.env/i.test(rel)) throw new Error("קובץ סודות לא נשלח: " + rel);
    const text = fs.readFileSync(abs, "utf8");
    if (SECRET_LIKE.test(text)) throw new Error("בקובץ יש משהו שנראה כמו מפתח, לא נשלח: " + rel);
    return { rel, text };
  });
}

const MODES = {
  diff: "Return ONLY a unified diff (git format, paths as given, enough context lines to apply with `git apply`) that does the task. Touch only what the task needs. Keep the file's style: two-space indent, ES5-style `var`/`function` in site/src/js, English code comments. No explanations outside the diff, except one short line before it if something is uncertain.",
  draft: "Write the requested code as a draft the reviewer will adapt. Keep the project's style. Code first, then at most five short bullet notes on assumptions.",
  review: "Review the code for real bugs only (wrong behaviour, crashes, races, security, privacy leaks). For each: file:line, what goes wrong, a concrete fix. Numbered list, most severe first, at most 10. Say 'none' if none.",
  text: "Answer in prose, in the language the task asks for, in exactly the format the task asks for. No code unless the task asks for code.",
  scan: "Scan the files for the issue described in the task. Output a numbered list: file:line, what you found, why it matters. Short. Say 'none' if none.",
};
const SYSTEM = "You are a code partner on 'לדעת', a Hebrew (RTL) desktop web app: one SPA assembled from site/src (js parts are pieces of ONE script inside one wrapping function; css parts are one stylesheet), Supabase (Postgres, edge functions in Deno) and a Cloudflare Worker. A senior reviewer reads everything you return before anything is used; you never commit, deploy or run SQL. Be precise and brief. User-facing text is Hebrew, addressing one member in singular; code comments are English.";

// models often leave the hunk headers bare ("@@") or with wrong numbers: each hunk is found in its file by its old lines
// (context and removed lines; exact, then ignoring trailing spaces) and given true numbers, so git apply can check it
function fixHunks(diff, files) {
  const out = [], lines = diff.replace(/\r\n/g, "\n").split("\n");
  let file = null, crlf = false, shift = 0, i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (l.startsWith("+++ ")) {
      const rel = l.slice(4).replace(/^b\//, "").trim(), f = files.find((x) => x.rel === rel);
      file = f ? f.text.replace(/\r\n/g, "\n").split("\n") : null; crlf = !!f && /\r\n/.test(f.text); shift = 0; out.push(l); i++; continue;
    }
    if (!l.startsWith("@@") || !file) { out.push(l); i++; continue; }
    const body = []; i++;
    while (i < lines.length && !lines[i].startsWith("@@") && !lines[i].startsWith("--- ") && !lines[i].startsWith("diff ")) body.push(lines[i++]);
    while (body.length && body[body.length - 1] === "") body.pop();
    const fixed = body.map((b) => (b === "" ? " " : b));
    const old = fixed.filter((b) => b[0] === " " || b[0] === "-").map((b) => b.slice(1));
    const added = fixed.filter((b) => b[0] === " " || b[0] === "+").length;
    const at = (eq) => { for (let k = 0; k + old.length <= file.length; k++) if (old.every((o, j) => eq(file[k + j], o))) return k; return -1; };
    let k = at((x, y) => x === y); if (k < 0) k = at((x, y) => x.trimEnd() === y.trimEnd());
    if (k < 0) { out.push(l, ...body); continue; }   // not found: left as the model wrote it, and git apply --check will say so
    // context and removed lines are taken from the file itself (its spaces), and every line gets the file's own line ending
    let n = k; const eol = crlf ? "\r" : "";
    const real = fixed.map((b) => (b[0] === "+" ? b : b[0] + file[n++]) + eol);
    out.push("@@ -" + (k + 1) + "," + old.length + " +" + (k + 1 + shift) + "," + added + " @@", ...real);
    shift += added - old.length;
  }
  return out.join("\n").replace(/\n*$/, "\n");
}

function logRow(cells) {
  if (!fs.existsSync(LOG)) fs.writeFileSync(LOG, "# יומן צוות המודלים\n\nכל קריאה של `site/tools/ai-team.js`. את ״התקבל״ ו״מה תוקן״ ממלא עובד Claude שבדק, עם `--review <מזהה>`.\nבסוף שבוע: איזה מודל הצליח באיזה סוג משימה (נתב-מודלים.md, צוות המודלים).\n\n| מזהה | זמן | מודל | סוג | משימה | קבצים | טוקנים (נכנס/יצא) | זמן תגובה | התקבל | מה תוקן |\n|---|---|---|---|---|---|---|---|---|---|\n");
  fs.appendFileSync(LOG, "| " + cells.map((c) => String(c).replace(/\|/g, "/").replace(/\r?\n/g, " ")).join(" | ") + " |\n");
}

(async () => {
  if (opt("setup")) return setup(opt("setup"));
  if (opt("list")) { const r = await call({ action: "list" }); console.log(JSON.stringify(r.body, null, 1)); return; }
  if (opt("provider-models")) { const r = await call({ action: "provider-models" }); console.log(JSON.stringify(r.body, null, 1)); return; }
  if (opt("review")) {
    const id = String(opt("review")), verdict = String(opt("verdict", "")), fixed = String(opt("fixed", "—"));
    if (!/^(accepted|partial|rejected)$/.test(verdict)) throw new Error("--verdict accepted | partial | rejected");
    const he = { accepted: "כן", partial: "חלקית", rejected: "לא" }[verdict];
    const lines = fs.readFileSync(LOG, "utf8").split("\n");
    const i = lines.findIndex((l) => l.startsWith("| " + id + " |"));
    if (i < 0) throw new Error("אין שורה " + id);
    const c = lines[i].split(" | "); c[8] = he; c[9] = fixed.replace(/\|/g, "/") + " |"; lines[i] = c.slice(0, 10).join(" | ");
    fs.writeFileSync(LOG, lines.join("\n")); console.log("עודכן " + id); return;
  }

  const model = opt("model"), taskFile = opt("task"), mode = String(opt("mode", "diff"));
  if (!model || !taskFile) throw new Error("--model <provider:model> --task <file> [--files a,b] [--mode diff|draft|review|scan|text]");
  if (!MODES[mode]) throw new Error("--mode diff | draft | review | scan | text");
  const task = fs.readFileSync(path.resolve(ROOT, taskFile), "utf8");
  if (SECRET_LIKE.test(task)) throw new Error("בקובץ המשימה יש משהו שנראה כמו מפתח. לא נשלח");
  const files = opt("files") ? readFiles(String(opt("files")).split(",").map((s) => s.trim()).filter(Boolean)) : [];
  const user = "TASK:\n" + task.trim() + "\n\n" + files.map((f) => "=== FILE " + f.rel + " ===\n" + f.text).join("\n\n") + "\n\nOUTPUT: " + MODES[mode];

  const id = new Date().toISOString().replace(/[-:T]/g, "").slice(2, 14) + "-" + crypto.randomBytes(2).toString("hex");
  const r = await call({ model, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }], max_tokens: +opt("max", 4000), temperature: +opt("temp", 0.2), reasoning_effort: opt("effort") ? String(opt("effort")) : undefined });
  const firstLine = task.trim().split(/\r?\n/)[0].slice(0, 70);
  const when = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", hour12: false }).slice(0, 17);
  if (r.status !== 200) {
    logRow([id, when, model, mode, firstLine, files.map((f) => f.rel.replace(/^site\//, "")).join(", ") || "—", "—", "—", "נכשל: " + r.status + " " + String(r.body.error || "").slice(0, 60), "—"]);
    console.error("נכשל " + r.status + ": " + JSON.stringify(r.body).slice(0, 400)); process.exit(1);
  }
  fs.mkdirSync(OUTDIR, { recursive: true });
  const out = path.join(OUTDIR, id + "-" + model.replace(/[^\w.-]+/g, "_") + (mode === "diff" ? ".diff" : ".md"));
  let text = r.body.text;
  if (mode === "diff") { const m = /```(?:diff|patch)?\r?\n([\s\S]*?)```/.exec(text); if (m) text = m[1]; text = fixHunks(text, files); }
  fs.writeFileSync(out, text);
  logRow([id, when, model, mode, firstLine, files.map((f) => f.rel.replace(/^site\//, "")).join(", ") || "—", r.body.tokens_in + "/" + r.body.tokens_out, (r.body.ms / 1000).toFixed(1) + " ש׳", "ממתין לבדיקה", "—"]);
  if (r.body.cut) console.log("שים לב: התשובה נקטעה באמצע (--max גבוה יותר)");
  console.log("מזהה: " + id + "\nנשמר: " + path.relative(ROOT, out) + (mode === "diff" ? "\nלבדיקה: git apply --check " + path.relative(ROOT, out) : "") + "\n\n" + text);
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
