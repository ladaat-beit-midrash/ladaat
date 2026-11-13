// copies the watcher's prompts and fixed examples, word for word, from משרד/רוח/הנחיות-משגיח.md into site/functions/ai/index.ts,
// together with the watcher's code (everything after the GUARD-BEGIN mark is written here).
// Run from the project folder after every change to the instructions: node site\tools\guard-prompt-sync.js
// then deploy: & .\site\deploy-functions.ps1 -name ai
const fs = require('fs');
const doc = fs.readFileSync('משרד/רוח/הנחיות-משגיח.md', 'utf8').split(/\r?\n/);
const fences = doc.map((l, i) => /^```/.test(l) ? i : -1).filter((i) => i >= 0);
const block = (k) => doc.slice(fences[k] + 1, fences[k + 1]).join('\n');
const prompt = block(0);
const examples = JSON.parse(block(2));
// a prompt that follows a marker line ("GUARD:SWEEP", "GUARD:WEEK"): the first fenced block after it
const after = (mark) => { const at = doc.findIndex((l) => l.trim() === mark); if (at < 0) throw new Error('missing ' + mark); const k = fences.findIndex((i) => i > at); return block(k); };
const sweep = after('GUARD:SWEEP'), week = after('GUARD:WEEK');
const f = 'site/functions/ai/index.ts';
let src = fs.readFileSync(f, 'utf8');
const MARK = '// ---------- GUARD-BEGIN';
if (src.includes(MARK)) src = src.slice(0, src.indexOf(MARK)).replace(/\s*$/, '\n');
src += `
${MARK}: the watcher (משרד/רוח). Its prompts and fixed examples are copied word for word from משרד/רוח/הנחיות-משגיח.md ----------
// Written by site/tools/guard-prompt-sync.js; change the code there, not here.
// Every call goes through the one gate of update-89 as a background job. Names go out as "חבר N" only.
// The strong model decides; the light one only sorts what the strong one reads first (Moshe 12.11.2026), and never falls in for it.
const GUARD_PROMPT = ${JSON.stringify(prompt)};
const GUARD_SWEEP = ${JSON.stringify(sweep)};
const GUARD_WEEK = ${JSON.stringify(week)};
const GUARD_EXAMPLES = ${JSON.stringify(examples)};
const GUARD_BATCH = 15;
class GuardStop extends Error {}
function guardModels(c: any) {
  return { strong: /^[a-z0-9.\\-]+$/.test(c.guardModel || "") ? c.guardModel : "gemini-3.6-flash",
    light: /^[a-z0-9.\\-]+$/.test(c.guardLight || "") ? c.guardLight : GEMINI_DEFAULT };
}
// the strong model leaves a reserve of its day to "מה למדנו", the monthly summaries and the members' own tasks
// (Moshe 12.11.2026: about 4 calls; 13.11.2026, with three keys: about 12)
const GUARD_RESERVE = 12;
async function guardRoom(admin: any, key: string, c: any): Promise<void> {
  const { strong } = guardModels(c);
  const { data: used } = await admin.rpc("guard_model_used", { key, p_model: strong });
  // the strong model's day on all keys together (update-110), less the reserve
  const day = modelLimits(strong, c).rpd * Math.max(1, geminiKeys().length);
  if (Number(used) >= day - (Number(c.guardReserve) >= 0 ? Number(c.guardReserve) : GUARD_RESERVE)) throw new GuardStop("reserve");
}
// one call: models in order; "busy" waits and tries again; the strong model's day being used stops the run (GuardStop)
async function guardAsk(admin: any, c: any, models: string[], system: string, input: string, maxOut = 6000): Promise<{ out: any; model: string }> {
  const payload = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: input }] }],
    generationConfig: { maxOutputTokens: maxOut, temperature: 0.2, responseMimeType: "application/json" } };
  let err: unknown = null;
  for (const model of models) {
    try {
      const { j } = await geminiFetch(gateOf(admin, null, "guard", c, { bg: true }), model, payload, (system.length + input.length) / 3);
      return { out: parseJSON((j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("")), model };
    } catch (e) {
      err = e;
      if (e instanceof AIError && (e.code === "model_day" || e.code === "free_quota")) throw new GuardStop(e.code);
      if (!(e instanceof AIError) || !["rate_limited", "invalid_json"].includes(e.code)) throw e;
      await wait(35000);
    }
  }
  throw err;
}
// the batch as the watcher sees it: every name (writers, the context's writers, @mentions) becomes "חבר N"
function guardMask(rows: any[]) {
  const label: Record<string, string> = {}, byId: Record<string, string> = {};
  const nm = (n: string) => { if (!n || n === "AI") return n; if (!label[n]) label[n] = "חבר " + (Object.keys(label).length + 1); return label[n]; };
  rows.forEach((r: any) => { nm(r.author_name); if (r.author) byId[r.author] = nm(r.author_name); (r.context || []).forEach((x: any) => nm(x.author)); });
  const byLen = Object.keys(label).sort((x, y) => y.length - x.length);
  const mask = (t: string) => byLen.reduce((s, n) => s.split(n).join(label[n]), String(t || ""));
  const unmask = (t: string) => Object.keys(label).sort((x, y) => label[y].length - label[x].length).reduce((s, n) => s.split(label[n]).join(n), String(t || ""));
  const posts = rows.map((r: any) => ({ id: r.id, place: r.place, thread: r.thread ? mask(r.thread) : "", author: nm(r.author_name),
    replyTo: r.reply_text ? mask(r.reply_text) : "", context: (r.context || []).map((x: any) => nm(x.author) + ": " + mask(x.text)), text: mask(r.text) }));
  return { posts, label, byId, mask, unmask };
}
// the examples: the committee's own decisions first (they are the highest authority), then the fixed ones
async function guardExamples(admin: any, key: string) {
  const { data } = await admin.rpc("guard_examples", { key, p_lim: 20 });
  return [...(data || []).map((x: any) => ({ text: x.text, decision: x.decision, why: x.why })), ...GUARD_EXAMPLES];
}
// the strong model reads a batch and decides; the result goes to the queue (guard_put review)
async function guardReview(admin: any, key: string, c: any, rows: any[], examples: any[]) {
  const m = guardMask(rows);
  const authors = [...new Set(rows.map((r: any) => r.author).filter(Boolean))];
  const { data: hist } = await admin.rpc("guard_history", { key, p_authors: authors });
  const history: Record<string, string> = {};
  (hist || []).forEach((h: any) => { if (h.summary && m.byId[h.author]) history[m.byId[h.author]] = m.mask(h.summary); });
  const { strong } = guardModels(c);
  await guardRoom(admin, key, c);
  const { out, model } = await guardAsk(admin, c, [strong, strong], GUARD_PROMPT, JSON.stringify({ posts: m.posts, history, examples }));
  const ids = new Set(rows.map((r: any) => r.id));
  const keep = (a: any) => Array.isArray(a) ? a.filter((x: any) => x && ids.has(x.id)) : [];
  const flags = keep(out?.flags).map((x: any) => ({ ...x, why: m.unmask(x.why), note: m.unmask(x.note), quote: m.unmask(x.quote) }));
  const gems = keep(out?.gems).slice(0, 2).map((x: any) => ({ ...x, why: m.unmask(x.why) }));
  const { error } = await admin.rpc("guard_put", { key, p_mode: "review", p: { model, ids: [...ids], flags, truth: keep(out?.truth), gems } });
  if (error) throw new Error("guard_put: " + error.message);
}
// the runs (update-99, guard_call): sweep (the light model, by day), night (the strong model), week (the strong model, whole threads)
async function guardRun(admin: any, key: string, mode: string): Promise<void> {
  const { data: sa } = await admin.from("settings").select("value").eq("key", "ai").maybeSingle();
  const c = sa?.value || {};
  if (c.enabled === false || c.features?.guard?.on === false) return;
  try {
    if (mode === "sweep") {
      const { data: rows } = await admin.rpc("guard_pending", { key, p_mode: "sweep", p_lim: 40 });
      if (!rows?.length) return;
      const m = guardMask(rows);
      const { light } = guardModels(c);
      const { out } = await guardAsk(admin, c, [light], GUARD_SWEEP, JSON.stringify({ posts: m.posts.map((p: any) => ({ id: p.id, place: p.place, thread: p.thread, author: p.author, text: p.text.slice(0, 1500) })) }), 1500);
      const ids = new Set(rows.map((r: any) => r.id)), only = (a: any) => Array.isArray(a) ? a.filter((x: any) => ids.has(x)) : [];
      const urgent = only(out?.urgent);
      await admin.rpc("guard_put", { key, p_mode: "sweep", p: { ids: [...ids], urgent, look: only(out?.look) } });
      // what the light model thinks urgent goes at once to the strong one, which alone decides
      if (urgent.length) {
        const { data: u } = await admin.rpc("guard_pending", { key, p_mode: "urgent", p_lim: GUARD_BATCH });
        if (u?.length) await guardReview(admin, key, c, u, await guardExamples(admin, key));
      }
      return;
    }
    if (mode === "night") {
      const examples = await guardExamples(admin, key);
      for (let b = 0; b < 3; b++) {
        const { data: rows } = await admin.rpc("guard_pending", { key, p_mode: "night", p_lim: GUARD_BATCH });
        if (!rows?.length) { await admin.rpc("guard_more", { key, p_on: false }); return; }   // all read: back to the four-hour rhythm
        await guardReview(admin, key, c, rows, examples);
        if (b < 2) await wait(30000);   // the gate keeps two calls a minute for the members
      }
      // messages may still wait: the mark asks for the next run a few minutes from now (update-113), and is cleared when they are read
      const { data: left } = await admin.rpc("guard_pending", { key, p_mode: "night", p_lim: 1 });
      await admin.rpc("guard_more", { key, p_on: !!left?.length });
      return;
    }
    if (mode === "week") {
      const { data: threads } = await admin.rpc("guard_threads", { key, p_lim: 3 });
      const { strong } = guardModels(c);
      for (const [i, t] of (threads || []).entries()) {
        const label: Record<string, string> = {}, who: Record<string, { id: string; name: string }> = {};
        const posts = (t.posts || []).map((p: any) => {
          if (!label[p.author]) { label[p.author] = "חבר " + (Object.keys(label).length + 1); who[label[p.author]] = { id: p.author_id, name: p.author }; }
          return p;
        });
        const byLen = Object.keys(label).sort((x, y) => y.length - x.length);
        const mask = (s: string) => byLen.reduce((a, n) => a.split(n).join(label[n]), String(s || ""));
        const unmask = (s: string) => Object.keys(who).sort((x, y) => y.length - x.length).reduce((a, l) => a.split(l).join(who[l].name), String(s || ""));
        await guardRoom(admin, key, c);
        const { out, model } = await guardAsk(admin, c, [strong, strong], GUARD_WEEK,
          JSON.stringify({ title: mask(t.title), posts: posts.map((p: any) => ({ author: label[p.author], text: mask(p.text) })) }), 2000);
        const authors = (Array.isArray(out?.authors) ? out.authors : []).filter((a: any) => who[a?.author])
          .map((a: any) => ({ author_id: who[a.author].id, author: who[a.author].name, pattern: unmask(a.pattern) }));
        await admin.rpc("guard_put", { key, p_mode: "thread", p: { thread_id: t.thread_id, model, level: Number(out?.level) || 0, pattern: unmask(out?.pattern), good: unmask(out?.good), authors } });
        if (i < (threads || []).length - 1) await wait(30000);
      }
    }
  } catch (e) {
    // the strong model's day (or its share, past the reserve) is used: the rest waits for the next four-hour slot, without chaining
    if (e instanceof GuardStop) { if (mode === "night") await admin.rpc("guard_more", { key, p_on: false }); return; }
    console.error("guard", mode, String((e as Error).message || e));
  }
}
// ext: messages from outside the site (a thread Moshe brought for calibration), already without names and addresses; never stored but the answer
async function guardDry(admin: any, key: string, run: string, offset: number, batches: number, ext: any[] | null = null): Promise<void> {
  const { data: sa } = await admin.from("settings").select("value").eq("key", "ai").maybeSingle();
  const c = sa?.value || {};
  const { strong } = guardModels(c);
  for (let b = 0; b < batches; b++) {
    const at = offset + b * GUARD_BATCH;
    const { data: rows, error } = ext
      ? { data: ext.slice(at, at + GUARD_BATCH).map((m: any) => ({ id: String(m.id).slice(0, 40), place: "פורום כללי", thread: String(m.thread || ""), author_name: String(m.author || ""),
          reply_text: "", context: Array.isArray(m.context) ? m.context.slice(0, 3) : [], text: String(m.text || "").slice(0, 8000) })), error: null }
      : await admin.rpc("guard_source", { key, p_offset: at, p_limit: GUARD_BATCH });
    if (error) { await admin.rpc("guard_dry_put", { key, p_run: run, p_batch: at, p_model: null, p_names: null, p_posts: null, p_result: null, p_error: "source: " + error.message }); return; }
    if (!rows?.length) return;
    const m = guardMask(rows), names: Record<string, string> = {};
    Object.keys(m.label).forEach((n) => { names[m.label[n]] = n; });
    let used = strong, out: any = null, err = "";
    try { await guardRoom(admin, key, c); const r = await guardAsk(admin, c, [strong, strong], GUARD_PROMPT, JSON.stringify({ posts: m.posts, history: {}, examples: GUARD_EXAMPLES })); out = r.out; used = r.model; }
    catch (e) { err = String((e as Error).message || e); }
    await admin.rpc("guard_dry_put", { key, p_run: run, p_batch: at, p_model: used, p_names: names, p_posts: rows.map((r: any) => r.id), p_result: out, p_error: err || null });
    if (err || b < batches - 1) { if (err) return; await wait(25000); }
  }
}
`;
fs.writeFileSync(f, src);
console.log('prompt', prompt.length, 'sweep', sweep.length, 'week', week.length, 'examples', examples.length);
