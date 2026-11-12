// copies the watcher's prompt and fixed examples, word for word, from משרד/רוח/הנחיות-משגיח.md into site/functions/ai/index.ts.
// Run from the project folder after every change to the instructions: node site\tools\guard-prompt-sync.js
// then deploy: & .\site\deploy-functions.ps1 -name ai
const fs = require('fs');
const doc = fs.readFileSync('משרד/רוח/הנחיות-משגיח.md', 'utf8').split(/\r?\n/);
const fences = doc.map((l, i) => /^```/.test(l) ? i : -1).filter((i) => i >= 0);
const prompt = doc.slice(fences[0] + 1, fences[1]).join('\n');
const examples = JSON.parse(doc.slice(fences[2] + 1, fences[3]).join('\n'));
const f = 'site/functions/ai/index.ts';
let src = fs.readFileSync(f, 'utf8');
const MARK = '// ---------- GUARD-BEGIN';
if (src.includes(MARK)) src = src.slice(0, src.indexOf(MARK)).replace(/\s*$/, '\n');
src += `
${MARK}: the watcher (משרד/רוח). Its prompt and fixed examples are copied word for word from משרד/רוח/הנחיות-משגיח.md ----------
// Stage 3, the quiet run (update-96): read what the watcher may read, in batches of up to 15, through the one gate of update-89 as a
// background job, and keep the answers in guard_dry for the management. Names go out as "חבר N" and come back through the names map.
const GUARD_PROMPT = ${JSON.stringify(prompt)};
const GUARD_EXAMPLES = ${JSON.stringify(examples)};
const GUARD_BATCH = 15;
// ext: messages from outside the site (a thread Moshe brought for calibration), already without names and addresses; never stored but the answer
async function guardDry(admin: any, key: string, run: string, offset: number, batches: number, ext: any[] | null = null): Promise<void> {
  const { data: sa } = await admin.from("settings").select("value").eq("key", "ai").maybeSingle();
  const c = sa?.value || {};
  const strong = /^[a-z0-9.\\-]+$/.test(c.guardModel || "") ? c.guardModel : "gemini-3.6-flash";
  for (let b = 0; b < batches; b++) {
    const at = offset + b * GUARD_BATCH;
    const { data: rows, error } = ext
      ? { data: ext.slice(at, at + GUARD_BATCH).map((m: any) => ({ id: String(m.id).slice(0, 40), place: "פורום כללי", thread: String(m.thread || ""), author_name: String(m.author || ""),
          reply_text: "", context: Array.isArray(m.context) ? m.context.slice(0, 3) : [], text: String(m.text || "").slice(0, 8000) })), error: null }
      : await admin.rpc("guard_source", { key, p_offset: at, p_limit: GUARD_BATCH });
    if (error) { await admin.rpc("guard_dry_put", { key, p_run: run, p_batch: at, p_model: null, p_names: null, p_posts: null, p_result: null, p_error: "source: " + error.message }); return; }
    if (!rows?.length) return;
    // every name in the batch (authors, and the authors of the context) becomes "חבר N"; @mentions too
    const names: Record<string, string> = {}, label: Record<string, string> = {};
    const nm = (n: string) => { if (!n || n === "AI") return n; if (!label[n]) { label[n] = "חבר " + (Object.keys(label).length + 1); names[label[n]] = n; } return label[n]; };
    rows.forEach((r: any) => { nm(r.author_name); (r.context || []).forEach((x: any) => nm(x.author)); });
    const byLen = Object.keys(label).sort((x, y) => y.length - x.length);
    const mask = (t: string) => byLen.reduce((s, n) => s.split(n).join(label[n]), String(t || ""));
    const posts = rows.map((r: any) => ({ id: r.id, place: r.place, thread: r.thread ? mask(r.thread) : "", author: nm(r.author_name),
      replyTo: r.reply_text ? mask(r.reply_text) : "", context: (r.context || []).map((x: any) => nm(x.author) + ": " + mask(x.text)), text: mask(r.text) }));
    const input = JSON.stringify({ posts, history: {}, examples: GUARD_EXAMPLES });
    const payload = { systemInstruction: { parts: [{ text: GUARD_PROMPT }] }, contents: [{ role: "user", parts: [{ text: input }] }],
      generationConfig: { maxOutputTokens: 6000, temperature: 0.2, responseMimeType: "application/json" } };
    let used = strong, out: any = null, err = "";
    // the light model is far too lenient for this task (calibration 12.11): the strong one gets a second chance after a pause, and only then the light one
    for (const model of [strong, strong, GEMINI_DEFAULT]) {
      used = model;
      try {
        const { j } = await geminiFetch(gateOf(admin, null, "guard", c, { bg: true }), model, payload, (GUARD_PROMPT.length + input.length) / 3);
        out = parseJSON((j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("")); err = ""; break;
      } catch (e) { err = String((e as Error).message || e); if (!(e instanceof AIError) || !["model_day", "rate_limited", "invalid_json"].includes(e.code)) break; await wait(35000); }
    }
    await admin.rpc("guard_dry_put", { key, p_run: run, p_batch: at, p_model: used, p_names: names, p_posts: rows.map((r: any) => r.id), p_result: out, p_error: err || null });
    if (b < batches - 1) await wait(25000);   // the gate keeps two calls a minute for the members; the next batch waits its turn
  }
}
`;
fs.writeFileSync(f, src);
console.log('prompt chars', prompt.length, 'examples', examples.length);
