// לדעת · "דיונים קרובים" by content (Moshe 12.11.2026; update-101.sql). A Supabase Edge Function that runs by itself, never for a browser.
// 1. Each discussion in the places open to all members gets one vector (Gemini embedding, the free tier): its title, its summary line,
//    the opening and the start of a few answers. A vector is made once, and again only when the discussion has grown by half (and 3 posts).
//    Private forums, "לנשואים בלבד" and closed tags are never read here, so nothing private goes to Google and nothing private is ever paired.
// 2. Pairs: cosine similarity, at most 3 neighbours for each discussion, and only above a high threshold (settings.ai.relatedMin).
// 3. For a new pair, the light model writes once a short line on the idea they share (4 to 8 words), shown as AI content on the page.
// Every request to Google takes its place first in the one gate of update-89 (ai_gemini_take), as an automatic background task,
// so it never eats the members' share or the reserve. Called by related_call() (pg_cron, every three hours) with the key in the vault.
// 4. ״עיון ולב״ (Moshe 13.11.2026, update-119): each discussion gets a side once, kept beside its vector: 'mind' (learning), 'heart' (the heart,
//    the personal) or 'both'. From its writing type when it has one (חידוש, עיון / גילוי לב, הגיג, שיר, סיפור), otherwise from the light model,
//    through the gate. Among the neighbours that already passed the bar, a learning discussion beside a heart one counts a little higher,
//    and the short line of such a pair says the bridge: "שניהם על ענווה: אחד בסוגיה, אחד מהחיים".
import { createClient } from "jsr:@supabase/supabase-js@2";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const EMBED_DEFAULT = "gemini-embedding-001";
const NOTE_DEFAULT = "gemini-3.5-flash-lite";
// the free tier of each model (the same numbers as site/functions/ai, with a 10% margin); settings.ai.modelLimits may correct them
const MODEL_LIMITS: Record<string, { rpm: number; rpd: number; tpm: number }> = {
  "gemini-embedding-001": { rpm: 100, rpd: 1000, tpm: 30000 },
  "gemini-3.5-flash-lite": { rpm: 10, rpd: 500, tpm: 250000 },
};
const LIMITS = { daily: 450, reserve: 80, perMinute: 8, autoDaily: 250 };
const DIM = 768;

class Stop extends Error {}

// several Gemini keys (update-110): GEMINI_API_KEY, GEMINI_API_KEY_2 ... the same rule as site/functions/ai. Google's free quota belongs to
// the Google Cloud project, not the key: a key helps only from a different project or account.
function geminiKeys(): { n: number; key: string }[] {
  const out: { n: number; key: string }[] = [];
  for (let n = 1; n <= 9; n++) { const v = Deno.env.get(n === 1 ? "GEMINI_API_KEY" : "GEMINI_API_KEY_" + n); if (v && v.trim()) out.push({ n, key: v.trim() }); }
  return out;
}
// a place in the gate for one key; false when that key's day (for this model) is used or the minute is full, so the next key may try
// deno-lint-ignore no-explicit-any
async function take(admin: any, c: any, model: string, tokens: number, keyN: number, nKeys: number): Promise<boolean> {
  const own = c?.modelLimits?.[model];
  const m = { ...(MODEL_LIMITS[model] || { rpm: 5, rpd: 20, tpm: 125000 }), ...(own && typeof own === "object" ? own : {}) };
  const L = { ...LIMITS, ...(c?.limits || {}) }, k = Math.max(1, nKeys);
  const { data, error } = await admin.rpc("ai_gemini_take", { p_member: null, p_kind: "related", p_model: model, p_auto: true, p_bg: true,
    p_tokens: Math.ceil(tokens), p_member_cap: 0, p_key: keyN,
    p_lim: { rpm: Math.max(1, Math.floor(m.rpm * 0.9)), rpd: Math.max(1, Math.floor(m.rpd * 0.9)), tpm: Math.max(1000, Math.floor(m.tpm * 0.9)),
      daily: L.daily * k, reserve: L.reserve * k, perMinute: L.perMinute * k, autoDaily: L.autoDaily * k, keys: k } });
  if (error) throw new Stop("gate: " + error.message);
  if (data?.ok) return true;
  if (data?.why === "model_day" || data?.why === "busy") return false;
  throw new Stop("gate: " + (data?.why || "closed"));   // the site's day: stop now, go on in the next run
}
// one request: the keys in turn, each with its own place in the gate
// deno-lint-ignore no-explicit-any
async function google(admin: any, c: any, model: string, path: string, body: unknown, tokens: number) {
  const keys = geminiKeys();
  if (!keys.length) throw new Stop("no GEMINI_API_KEY");
  for (const k of keys) {
    if (!(await take(admin, c, model, tokens, k.n, keys.length))) continue;
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + path, {
      method: "POST", headers: { "x-goog-api-key": k.key, "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) continue;
    if (!r.ok) throw new Stop("google " + r.status + ": " + (j?.error?.message || ""));
    return j;
  }
  throw new Stop("gate: no key has room now");   // no place on any key: stop now, go on in the next run
}
// names and @mentions stay out of what is sent
const clean = (s: string) => String(s || "").replace(/@[^\s@]{1,30}(\s[^\s@]{1,30})?/g, "").replace(/\s+/g, " ").trim();

// deno-lint-ignore no-explicit-any
async function run(admin: any) {
  const { data: sa } = await admin.from("settings").select("value").eq("key", "ai").maybeSingle();
  const c = sa?.value || {};
  const embedModel = /^[a-z0-9.\-]+$/.test(c.relatedEmbed || "") ? c.relatedEmbed : EMBED_DEFAULT;
  const noteModel = /^[a-z0-9.\-]+$/.test(c.relatedModel || "") ? c.relatedModel : NOTE_DEFAULT;
  const minScore = Number(c.relatedMin) > 0 ? Number(c.relatedMin) : 0.78;
  const out: Record<string, unknown> = { embedModel, minScore };

  // the discussions of the places open to all, without closed tags
  const [{ data: sps }, { data: cats }] = await Promise.all([
    admin.from("spaces").select("id").eq("is_public", true).eq("kind", "forum").is("deleted_at", null).or("married_only.is.null,married_only.eq.false"),
    admin.from("categories").select("name, restricted, married_only")]);
  const closed = new Set((cats || []).filter((x: any) => x.restricted || x.married_only).map((x: any) => x.name));
  const spaceIds = (sps || []).map((s: any) => s.id);
  if (!spaceIds.length) return { ...out, threads: 0 };
  const { data: ths } = await admin.from("threads").select("id, title, abstract, tags, kind, flavors").in("space_id", spaceIds).is("deleted_at", null).neq("kind", "inspiration").limit(5000);
  const threads = (ths || []).filter((t: any) => !(t.tags || []).some((g: string) => closed.has(g)));
  const ids = threads.map((t: any) => t.id);
  out.threads = ids.length;

  const posts: Record<string, any[]> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const { data: ps } = await admin.from("posts").select("thread_id, text, created_at").in("thread_id", ids.slice(i, i + 200))
      .eq("deleted", false).is("hidden_at", null).eq("by_ai", false).order("created_at").limit(20000);
    (ps || []).forEach((p: any) => { (posts[p.thread_id] = posts[p.thread_id] || []).push(p); });
  }
  const { data: vs } = await admin.from("thread_vectors").select("thread_id, vec, n_posts, model, side").in("thread_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const vec: Record<string, number[]> = {}, old: Record<string, any> = {};
  (vs || []).forEach((v: any) => { old[v.thread_id] = v; if (v.model === embedModel) vec[v.thread_id] = v.vec; });

  // 1. vectors: new discussions, and ones that grew by half
  const due = threads.filter((t: any) => {
    const n = (posts[t.id] || []).length, o = old[t.id];
    if (!n) return false;
    return !o || o.model !== embedModel || (n >= o.n_posts * 1.5 && n - o.n_posts >= 3);
  });
  let embedded = 0;
  const text = (t: any) => {
    const ps = posts[t.id] || [];
    return clean([t.title, t.abstract || "", (ps[0]?.text || "").slice(0, 1200), ...ps.slice(1, 5).map((p: any) => String(p.text || "").slice(0, 200))].join("\n")).slice(0, 2000);
  };
  try {
    for (let i = 0; i < due.length; ) {
      // a batch within the model's tokens a minute (about one token for three letters of Hebrew, counted high)
      const batch: any[] = []; let tok = 0;
      while (i < due.length && batch.length < 50) { const t = due[i], k = text(t).length / 3 + 20; if (batch.length && tok + k > 24000) break; batch.push(t); tok += k; i++; }
      const j = await google(admin, c, embedModel, embedModel + ":batchEmbedContents", { requests: batch.map((t) => ({ model: "models/" + embedModel,
        content: { parts: [{ text: text(t) }] }, taskType: "SEMANTIC_SIMILARITY", outputDimensionality: DIM })) }, tok);
      const es = j.embeddings || [];
      const rows = batch.map((t, k) => {
        const v: number[] = es[k]?.values || [];
        const norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1;
        const u = v.map((x) => Math.round((x / norm) * 1e6) / 1e6);
        vec[t.id] = u;
        return { thread_id: t.id, vec: u, n_posts: (posts[t.id] || []).length, model: embedModel, at: new Date().toISOString() };
      }).filter((r) => r.vec.length);
      if (rows.length) { const { error } = await admin.from("thread_vectors").upsert(rows); if (error) throw new Stop("save vectors: " + error.message); }
      embedded += rows.length;
    }
  } catch (e) { if (!(e instanceof Stop)) throw e; out.stopped = e.message; }
  out.embedded = embedded;

  // 1b. the closed forums (update-220; Moshe 22.11.2026): their discussions get a vector of their own, in private_thread_vectors, which only
  // the server reads. They are never paired with any other discussion (no thread_links), and a search shows them only to a member of the forum
  // (search_scope_private). Never a chat, never married-only content, never a closed tag (private_vector_candidates). At most 100 a run
  try { out.privateEmbedded = await privateVectors(admin, c, embedModel); } catch (e) { if (!(e instanceof Stop)) throw e; out.stopped = (out.stopped ? out.stopped + " · " : "") + "private: " + e.message; }

  // 4a. the side of each discussion: from its writing type, else the light model (30 in a request, at most 60 a run); kept once found
  const MIND = ["chiddush", "article"], HEART = ["heart", "musing", "poem", "story"];
  const sideOf: Record<string, string> = {};
  (vs || []).forEach((v: any) => { if (v.side) sideOf[v.thread_id] = v.side; });
  const byT: Record<string, any> = {}; threads.forEach((t: any) => { byT[t.id] = t; });
  const unsided = ids.filter((id: string) => vec[id] && !sideOf[id]);
  const fromType: { id: string; side: string }[] = [], ask: string[] = [];
  unsided.forEach((id: string) => {
    const f: string[] = byT[id]?.flavors || [], m = f.some((x) => MIND.includes(x)), h = f.some((x) => HEART.includes(x));
    if (m || h) fromType.push({ id, side: m && h ? "both" : m ? "mind" : "heart" }); else ask.push(id);
  });
  for (const x of fromType) { await admin.from("thread_vectors").update({ side: x.side, side_from: "flavor" }).eq("thread_id", x.id); sideOf[x.id] = x.side; }
  let sided = fromType.length;
  try {
    for (let i = 0; i < ask.length && i < 60; i += 30) {
      const part = ask.slice(i, i + 30);
      const prompt = part.map((id, n) => (n + 1) + ". " + clean(byT[id].title + " · " + (byT[id].abstract || (posts[id]?.[0]?.text || "")).slice(0, 300))).join("\n");
      const system = "לפניך דיונים מבית מדרש. סווג כל אחד: \"עיון\" (תורה ולימוד: סוגיה, פסוק, הלכה, חידוש, פרשנות), " +
        "\"לב\" (אישי ונפשי: חוויה, רגש, תפילה, גילוי לב, הגיג, שאלה מהחיים) או \"שניהם\". החזר JSON בלבד: מערך של מחרוזות, לפי סדר הדיונים.";
      const j = await google(admin, c, noteModel, noteModel + ":generateContent", { systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 600, responseMimeType: "application/json" } },
        (system.length + prompt.length) / 3 + 200);
      const raw = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
      let arr: unknown[] | null = null; try { arr = JSON.parse(raw); } catch { arr = null; }
      if (!Array.isArray(arr)) { out.sideRaw = raw.slice(0, 200); continue; }
      for (let n = 0; n < part.length; n++) {
        const v = String(arr[n] || "").trim(), side = v === "עיון" ? "mind" : v === "לב" ? "heart" : v === "שניהם" ? "both" : "";
        if (!side) continue;
        await admin.from("thread_vectors").update({ side, side_from: "model" }).eq("thread_id", part[n]); sideOf[part[n]] = side; sided++;
      }
    }
  } catch (e) { if (!(e instanceof Stop)) throw e; out.stopped = (out.stopped ? out.stopped + " · " : "") + e.message; }
  out.sided = sided;
  const cross = (a: string, b: string) => (sideOf[a] === "mind" && sideOf[b] === "heart") || (sideOf[a] === "heart" && sideOf[b] === "mind");

  // 2. pairs: the nearest three of each discussion, above the threshold
  const have = ids.filter((id: string) => vec[id]);
  const best: Record<string, [string, number][]> = {};
  const all: number[] = [], sims: [number, number, number][] = [];
  for (let x = 0; x < have.length; x++) for (let y = x + 1; y < have.length; y++) {
    const a = vec[have[x]], b = vec[have[y]];
    let s = 0; for (let k = 0; k < a.length && k < b.length; k++) s += a[k] * b[k];
    all.push(s); sims.push([x, y, s]);
  }
  // embeddings of one site sit close together: a real pair stands well above what any two of its discussions share
  const mean = all.reduce((p, q) => p + q, 0) / (all.length || 1);
  const sd = Math.sqrt(all.reduce((p, q) => p + (q - mean) * (q - mean), 0) / (all.length || 1));
  const bar = Math.max(minScore, mean + (Number(c.relatedSd) > 0 ? Number(c.relatedSd) : 2.2) * sd);
  out.bar = Math.round(bar * 1000) / 1000;
  sims.forEach(([x, y, s]) => {
    if (s < bar) return;
    (best[have[x]] = best[have[x]] || []).push([have[y], s]); (best[have[y]] = best[have[y]] || []).push([have[x], s]);
  });
  const keep: Record<string, number> = {};
  // ״ציטוט נבחר״ (update-114): among the neighbours that already passed the bar, one holding an approved quote counts a little higher
  const { data: qt } = await admin.rpc("quote_thread_ids");
  const quoted = new Set((qt || []).map((x: any) => String(typeof x === "string" ? x : x?.quote_thread_ids || x)));
  const qb = (id: string) => quoted.has(id) ? 0.01 : 0;
  // ״עיון ולב״ (update-119): a learning discussion beside a heart one counts a little higher, again only among those already above the bar
  const xb = (id: string, o: string) => cross(id, o) ? 0.015 : 0;
  Object.keys(best).forEach((id) => best[id].sort((p, q) => (q[1] + qb(q[0]) + xb(id, q[0])) - (p[1] + qb(p[0]) + xb(id, p[0]))).slice(0, 3).forEach(([o, s]) => { keep[id < o ? id + "|" + o : o + "|" + id] = s; }));
  out.crossPairs = Object.keys(keep).filter((k) => { const [a, b] = k.split("|"); return cross(a, b); }).length;
  all.sort((p, q) => q - p);
  out.pairsSeen = all.length;
  out.scoreTop = all.slice(0, 5).map((s) => Math.round(s * 1000) / 1000);
  out.scoreMedian = all.length ? Math.round(all[Math.floor(all.length / 2)] * 1000) / 1000 : null;
  const { data: cur } = await admin.from("thread_links").select("a, b, note").limit(20000);
  const curSet: Record<string, any> = {}; (cur || []).forEach((l: any) => { curSet[l.a + "|" + l.b] = l; });
  const gone = Object.keys(curSet).filter((k) => !(k in keep));
  for (const k of gone) { const [a, b] = k.split("|"); await admin.from("thread_links").delete().eq("a", a).eq("b", b); }
  const ups = Object.keys(keep).map((k) => { const [a, b] = k.split("|"); return { a, b, score: keep[k], at: new Date().toISOString() }; });
  if (ups.length) { const { error } = await admin.from("thread_links").upsert(ups, { onConflict: "a,b" }); if (error) throw new Error("save links: " + error.message); }
  out.links = ups.length; out.removed = gone.length;

  // 3. a short line on the shared idea, once for each new pair (15 pairs in one request, at most two requests a run)
  const byId: Record<string, any> = {}; threads.forEach((t: any) => { byId[t.id] = t; });
  const need = Object.keys(keep).filter((k) => curSet[k]?.note == null).slice(0, 30);   // "" = the model found no shared idea: never asked again
  let noted = 0;
  try {
    for (let i = 0; i < need.length; i += 15) {
      const part = need.slice(i, i + 15);
      const brief = (id: string) => { const t = byId[id]; return clean(t.title + " · " + (t.abstract || (posts[id]?.[0]?.text || "")).slice(0, 300)); };
      const prompt = part.map((k, n) => { const [a, b] = k.split("|"); return "זוג " + (n + 1) + (cross(a, b) ? " (אחד עיון, אחד מהלב)" : "") + ":\nא. " + brief(a) + "\nב. " + brief(b); }).join("\n\n");
      const system = "לפניך זוגות של דיונים מבית מדרש. לכל זוג כתוב שורה אחת של 4 עד 8 מילים בעברית, שאומרת מה הרעיון המשותף לשניהם, " +
        "למשל: ״ספק שלא מבטל אמונה״. בזוג שמסומן ״אחד עיון, אחד מהלב״ כתוב את הגשר ביניהם, עד 12 מילים, למשל: ״מה שהסוגיה מתירה, הלב עוד לא מוכן לקבל״. " +
        "אל תפתח ב״שניהם״: כל שורה מדויקת לזוג שלה, ולא תבנית שחוזרת. " +
        "בגובה העיניים, פשוט ומדויק, בלי מליצות, בלי שמות של אנשים ובלי סימני הדגשה. " +
        "אם אין ביניהם רעיון משותף ממשי, החזר null לאותו זוג. החזר JSON בלבד: מערך של מחרוזות או null, לפי סדר הזוגות.";
      const j = await google(admin, c, noteModel, noteModel + ":generateContent", { systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 1200, responseMimeType: "application/json" } },
        (system.length + prompt.length) / 3 + 400);
      const raw = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
      let arr: unknown[] | null = null; try { arr = JSON.parse(raw); } catch { arr = null; }
      if (!Array.isArray(arr)) { out.noteRaw = raw.slice(0, 300); continue; }   // an answer that cannot be read: the pairs wait for the next run
      for (let n = 0; n < part.length; n++) {
        const v = arr[n];
        const note = typeof v === "string" ? v.replace(/[*_#`״"]/g, (ch) => (ch === "״" || ch === "\"" ? "״" : "")).replace(/\s+/g, " ").trim().slice(0, 80) : "";
        const [a, b] = part[n].split("|");
        const words = note.split(" ").filter(Boolean).length;
        // a pair the model found no shared idea for is kept with an empty line: never shown, and never asked about again
        if (!note || words < 3 || words > (cross(a, b) ? 14 : 10)) { await admin.from("thread_links").update({ note: "", note_at: new Date().toISOString() }).eq("a", a).eq("b", b); out.noShared = (Number(out.noShared) || 0) + 1; continue; }
        await admin.from("thread_links").update({ note, note_at: new Date().toISOString() }).eq("a", a).eq("b", b);
        noted++;
      }
      if (i + 15 < need.length) await wait(1500);
    }
  } catch (e) { if (!(e instanceof Stop)) throw e; out.stopped = (out.stopped ? out.stopped + " · " : "") + e.message; }
  out.noted = noted;
  return out;
}

// ---------- the vectors of the closed forums (update-220) ----------
// deno-lint-ignore no-explicit-any
async function privateVectors(admin: any, c: any, embedModel: string): Promise<number> {
  const { data: cand, error } = await admin.rpc("private_vector_candidates");
  if (error) throw new Stop("candidates: " + error.message);
  const ok = new Map((cand || []).map((r: any) => [String(r.thread_id), String(r.space_id)]));
  const { data: have } = await admin.from("private_thread_vectors").select("thread_id, n_posts, model");
  // a discussion that no longer qualifies (deleted, moved, tagged for the married, made closed) loses its vector at once
  const gone = (have || []).filter((v: any) => !ok.has(String(v.thread_id))).map((v: any) => v.thread_id);
  for (let i = 0; i < gone.length; i += 200) await admin.from("private_thread_vectors").delete().in("thread_id", gone.slice(i, i + 200));
  const old: Record<string, any> = {}; (have || []).forEach((v: any) => { old[v.thread_id] = v; });
  const ids = [...ok.keys()];
  if (!ids.length) return 0;
  const { data: ths } = await admin.from("threads").select("id, title, abstract").in("id", ids.slice(0, 2000));
  const posts: Record<string, any[]> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const { data: ps } = await admin.from("posts").select("thread_id, text").in("thread_id", ids.slice(i, i + 200))
      .eq("deleted", false).is("hidden_at", null).eq("by_ai", false).order("created_at").limit(20000);
    (ps || []).forEach((p: any) => { (posts[p.thread_id] = posts[p.thread_id] || []).push(p); });
  }
  const due = (ths || []).filter((t: any) => {
    const n = (posts[t.id] || []).length, o = old[t.id];
    return n && (!o || o.model !== embedModel || (n >= o.n_posts * 1.5 && n - o.n_posts >= 3));
  }).slice(0, 100);
  const text = (t: any) => { const ps = posts[t.id] || []; return clean([t.title, t.abstract || "", (ps[0]?.text || "").slice(0, 1200), ...ps.slice(1, 5).map((p: any) => String(p.text || "").slice(0, 200))].join("\n")).slice(0, 2000); };
  let n = 0;
  for (let i = 0; i < due.length; ) {
    const batch: any[] = []; let tok = 0;
    while (i < due.length && batch.length < 50) { const t = due[i], k = text(t).length / 3 + 20; if (batch.length && tok + k > 24000) break; batch.push(t); tok += k; i++; }
    const j = await google(admin, c, embedModel, embedModel + ":batchEmbedContents", { requests: batch.map((t) => ({ model: "models/" + embedModel,
      content: { parts: [{ text: text(t) }] }, taskType: "SEMANTIC_SIMILARITY", outputDimensionality: DIM })) }, tok);
    const es = j.embeddings || [];
    const rows = batch.map((t, k) => {
      const v: number[] = es[k]?.values || [], norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1;
      return { thread_id: t.id, space_id: ok.get(String(t.id)), vec: v.map((x) => Math.round((x / norm) * 1e6) / 1e6), n_posts: (posts[t.id] || []).length, model: embedModel, at: new Date().toISOString() };
    }).filter((r) => r.vec.length);
    if (rows.length) { const { error: e2 } = await admin.from("private_thread_vectors").upsert(rows); if (e2) throw new Stop("save private vectors: " + e2.message); }
    n += rows.length;
  }
  return n;
}

// ---------- ״✦ חיפוש חכם״ (Yossi Cohen, bceb33d7; Moshe 15.11.2026) ----------
// A member asks in plain words; the answer is real discussions, with the message in each that fits best. Only the discussions that have a
// vector, which are the places open to all (never a private forum, never married-only content, never a closed tag, never a chat), so
// nothing private is searched or sent. The member's own place in the gate (kind "search", their share), not the background's.
// deno-lint-ignore no-explicit-any
let capMemo = { at: 0, v: 0 };   // the member's daily share (update-126), as in site/functions/ai
// deno-lint-ignore no-explicit-any
async function memberCapNow(admin: any, fallback: number): Promise<number> {
  if (Date.now() - capMemo.at < 600000 && capMemo.v) return capMemo.v;
  const { data, error } = await admin.rpc("ai_member_cap");
  const v = !error && Number(data?.cap) > 0 ? Number(data.cap) : 0;
  if (v) capMemo = { at: Date.now(), v };
  return v || fallback;
}
// deno-lint-ignore no-explicit-any
async function takeMember(admin: any, c: any, me: string, model: string, tokens: number, keyN: number, nKeys: number, free = false): Promise<boolean> {
  const own = c?.modelLimits?.[model];
  const m = { ...(MODEL_LIMITS[model] || { rpm: 5, rpd: 20, tpm: 125000 }), ...(own && typeof own === "object" ? own : {}) };
  const L = { ...LIMITS, perMember: 15, ...(c?.limits || {}) }, k = Math.max(1, nKeys);
  const { data, error } = await admin.rpc("ai_gemini_take", { p_member: me, p_kind: "search", p_model: model, p_auto: false, p_bg: false,
    p_tokens: Math.ceil(tokens), p_member_cap: free ? 0 : await memberCapNow(admin, L.perMember), p_key: keyN,
    p_lim: { rpm: Math.max(1, Math.floor(m.rpm * 0.9)), rpd: Math.max(1, Math.floor(m.rpd * 0.9)), tpm: Math.max(1000, Math.floor(m.tpm * 0.9)),
      daily: L.daily * k, reserve: L.reserve * k, perMinute: L.perMinute * k, autoDaily: L.autoDaily * k, keys: k } });
  if (error) throw new Stop("gate: " + error.message);
  if (data?.ok) return true;
  if (data?.why === "model_day" || data?.why === "busy") return false;
  throw new Stop(data?.why === "member" || data?.why === "member_day" ? "member" : "closed");
}
// deno-lint-ignore no-explicit-any
async function googleMember(admin: any, c: any, me: string, model: string, path: string, body: unknown, tokens: number, free = false) {
  for (const k of geminiKeys()) {
    if (!(await takeMember(admin, c, me, model, tokens, k.n, geminiKeys().length, free))) continue;
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + path, {
      method: "POST", headers: { "x-goog-api-key": k.key, "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) continue;
    if (!r.ok) throw new Stop("google " + r.status);
    return j;
  }
  throw new Stop("busy");
}
// the words of a question that say something: not "האם", "איך", "מה"... (they would choose a message by the way it asks, not by what)
const STOP = new Set("האם איך למה מתי איפה מדוע כיצד היום אפשר מותר צריך יש אין כמו של על עם את זה זאת הוא היא הם הן אני אתה אנחנו כל גם רק עוד כבר אחד אחת".split(" "));
const words = (s: string) => String(s || "").replace(/[\u0591-\u05C7]/g, "").split(/[^\u05D0-\u05EAa-zA-Z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));
// deno-lint-ignore no-explicit-any
async function search(admin: any, me: string, q: string, withPrivate = false) {
  const { data: sa } = await admin.from("settings").select("value").eq("key", "ai").maybeSingle();
  const c = sa?.value || {};
  if (c.enabled === false || c.features?.search?.on === false) return { error: "off" };
  const embedModel = /^[a-z0-9.\-]+$/.test(c.relatedEmbed || "") ? c.relatedEmbed : EMBED_DEFAULT;
  const noteModel = /^[a-z0-9.\-]+$/.test(c.relatedModel || "") ? c.relatedModel : NOTE_DEFAULT;
  // the same places as the vectors: open forums, not married-only, without closed tags
  const [{ data: sps }, { data: cats }] = await Promise.all([
    admin.from("spaces").select("id, name").eq("is_public", true).eq("kind", "forum").is("deleted_at", null).or("married_only.is.null,married_only.eq.false"),
    admin.from("categories").select("name, restricted, married_only")]);
  const closed = new Set((cats || []).filter((x: any) => x.restricted || x.married_only).map((x: any) => x.name));
  const spName: Record<string, string> = {}; (sps || []).forEach((s: any) => { spName[s.id] = s.name || ""; });
  const spaceIds = Object.keys(spName);
  if (!spaceIds.length) return { results: [] };
  const { data: ths } = await admin.from("threads").select("id, title, abstract, tags, space_id").in("space_id", spaceIds).is("deleted_at", null).limit(5000);
  const threads: Record<string, any> = {};
  (ths || []).filter((t: any) => !(t.tags || []).some((g: string) => closed.has(g))).forEach((t: any) => { threads[t.id] = t; });
  const { data: vs0 } = await admin.from("thread_vectors").select("thread_id, vec, model").eq("model", embedModel);
  // the closed forums (update-220): only the discussions the asker may see now (search_scope_private: a member of the forum, not removed,
  // the discussion open to him; never married-only content). Checked here, on the server, for every search
  // Only when the caller asked for them (withPrivate; 23.11.2026, a security fix): the member's own search box, whose results only he sees,
  // and עוזר AI in the member's own chat with it. An answer of עוזר AI in any place others read (an open forum, the general chat, a
  // discussion) asks without them, so no title, forum name or line of a closed forum ever reaches readers who may not see it
  const { data: scope } = withPrivate ? await admin.rpc("search_scope_private", { p_member: me }) : { data: [] };
  const priv = new Map((scope || []).map((r: any) => [String(r.thread_id), String(r.space_id)]));
  let pv: any[] = [];
  if (priv.size) {
    const pids = [...priv.keys()];
    for (let i = 0; i < pids.length; i += 300) {
      const { data: part } = await admin.from("private_thread_vectors").select("thread_id, vec, model").eq("model", embedModel).in("thread_id", pids.slice(i, i + 300));
      pv = pv.concat(part || []);
    }
    // in parts of 300, as the vectors above: every id goes into the request's address, and with many closed discussions (towards 500
    // members) one request for all of them grew past what the address may hold and failed (the model team's scan, 22.11.2026)
    const tids = pv.map((v: any) => v.thread_id);
    let pth: any[] = [];
    for (let i = 0; i < tids.length; i += 300) {
      const { data: part } = await admin.from("threads").select("id, title, abstract, tags, space_id").in("id", tids.slice(i, i + 300)).is("deleted_at", null);
      pth = pth.concat(part || []);
    }
    const { data: psp } = await admin.from("spaces").select("id, name").in("id", [...new Set(pv.map((v: any) => priv.get(String(v.thread_id))))]);
    (psp || []).forEach((x: any) => { spName[x.id] = x.name || "פורום"; });
    (pth || []).forEach((t: any) => { if (priv.get(String(t.id)) === String(t.space_id)) threads[t.id] = t; });
  }
  const vs = (vs0 || []).concat(pv);
  const j = await googleMember(admin, c, me, embedModel, embedModel + ":embedContent", { model: "models/" + embedModel,
    content: { parts: [{ text: clean(q) }] }, taskType: "SEMANTIC_SIMILARITY", outputDimensionality: DIM }, q.length / 3 + 20, true);   // the embedding is plentiful: it does not count against the member's own share
  const v: number[] = j?.embedding?.values || [];
  const norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1, u = v.map((x) => x / norm);
  if (!u.length) return { results: [] };
  // a short question beside long discussions scores close together, so the question's own words in the title or the summary line add a little
  const qw = new Set(words(q));
  const lift = (t: any) => Math.min(0.06, words(t.title + " " + (t.abstract || "")).filter((w) => qw.has(w)).length * 0.02);
  const scored = (vs || []).filter((r: any) => threads[r.thread_id] && Array.isArray(r.vec) && r.vec.length === u.length)
    .map((r: any) => ({ id: r.thread_id, score: r.vec.reduce((a: number, x: number, i: number) => a + x * u[i], 0) + lift(threads[r.thread_id]) }))
    .sort((a: any, b: any) => b.score - a.score);
  const best = scored.length ? scored[0].score : 0;
  const top = scored.filter((x: any) => x.score >= Math.max(0.5, best - 0.12)).slice(0, 12);
  if (!top.length) return { results: [] };
  // the message in each discussion that holds most of the question's words (no AI); the opening when none does
  const { data: ps } = await admin.from("posts").select("id, thread_id, text, created_at").in("thread_id", top.map((x: any) => x.id))
    .is("hidden_at", null).or("deleted.is.null,deleted.eq.false").order("created_at").limit(2000);
  const byT: Record<string, any[]> = {}; (ps || []).forEach((p: any) => { (byT[p.thread_id] = byT[p.thread_id] || []).push(p); });
  const results = top.map((x: any) => {
    const t = threads[x.id], list = byT[x.id] || [];
    let hit = list[0], n = 0;
    list.forEach((p: any) => { const k = words(p.text).filter((w) => qw.has(w)).length; if (k > n) { n = k; hit = p; } });
    return { thread_id: x.id, title: t.title, space_id: t.space_id, space_name: spName[t.space_id], score: Math.round(x.score * 1000) / 1000,
      post_id: n ? hit?.id || null : null, excerpt: clean(String(hit?.text || t.abstract || "")).slice(0, 220), why: "" };
  });
  // one short line for each: why it answers the question; the light model may also say a result does not fit, and it is left out
  try {
    // each discussion as the model sees it: the title, its summary line, the opening and the message found (enough to judge it)
    const list = results.map((r: any, i: number) => {
      const t = threads[r.thread_id], open = clean(String((byT[r.thread_id] || [])[0]?.text || "")).slice(0, 700);
      return (i + 1) + ". " + clean(r.title) + (t?.abstract ? " · " + clean(t.abstract).slice(0, 160) : "") + "\nפתיחה: " + open +
        (r.post_id && r.excerpt && open.indexOf(r.excerpt.slice(0, 40)) === -1 ? "\nמתוך הדיון: " + clean(String((byT[r.thread_id] || []).find((p: any) => p.id === r.post_id)?.text || r.excerpt)).slice(0, 400) : "");
    }).join("\n\n");
    const sys = "לפניך שאלה של חבר בבית מדרש ורשימה ממוספרת של דיונים. לכל דיון שעונה לשאלה או נוגע בה, גם במילים אחרות, כתוב שורה אחת של עד 12 מילים " +
      "בעברית, בגובה העיניים, שאומרת במה הוא נוגע בשאלה. בלי שמות של אנשים ובלי מליצות. השמט רק דיון שאינו נוגע בשאלה כלל; כשיש ספק, השאר אותו. " +
      "החזר JSON בלבד: {\"fit\":[{\"n\":1,\"why\":\"...\"}]}";
    const g = await googleMember(admin, c, me, noteModel, noteModel + ":generateContent", { systemInstruction: { parts: [{ text: sys }] },
      contents: [{ role: "user", parts: [{ text: "השאלה: " + clean(q) + "\n\nהדיונים:\n" + list }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 800, responseMimeType: "application/json" } }, list.length / 3 + 300);
    const txt = (g?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
    const fit = JSON.parse(txt.replace(/^```(json)?|```$/g, "").trim())?.fit;
    if (Array.isArray(fit)) {
      const keep: Record<number, string> = {}; fit.forEach((f: any) => { if (Number(f?.n) >= 1) keep[Number(f.n)] = String(f.why || "").slice(0, 120); });
      const kept = results.filter((_: any, i: number) => i + 1 in keep).map((r: any) => ({ ...r, why: keep[results.indexOf(r) + 1] }));
      return { results: kept, ai: true };   // none that fits is an honest answer: the browser says so, beside the plain search
    }
  } catch (e) { if (e instanceof Stop && e.message === "member") return { results: results.slice(0, 5), ai: false, note: "member" }; }
  return { results: results.slice(0, 5), ai: false };
}

Deno.serve(async (req) => {
  // a member's own search comes from the browser: CORS and the member's sign-in
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region", "Access-Control-Allow-Methods": "POST, OPTIONS" };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => null);
    if (body?.kind === "search") {
      const reply = (x: unknown, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { ...cors, "content-type": "application/json" } });
      const tok = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = tok ? await admin.auth.getUser(tok) : { data: null };
      const me = u?.user?.id;
      if (!me) return reply({ error: "auth" }, 401);
      const { data: prof } = await admin.from("profiles").select("id, removed_at").eq("id", me).maybeSingle();
      if (!prof || prof.removed_at) return reply({ error: "auth" }, 403);
      const q = String(body.q || "").trim().slice(0, 300);
      if (q.length < 3) return reply({ results: [] });
      try { return reply(await search(admin, me, q, body.private === true)); }
      catch (e) { return reply({ error: e instanceof Stop ? e.message : "failed" }, e instanceof Stop ? 429 : 500); }
    }
    if (body?.kind !== "related_run" || typeof body.key !== "string" || body.key.length < 20) return json({ error: "bad request" }, 400);
    const { data: ok } = await admin.rpc("guard_key_ok", { key: body.key });
    if (ok !== true) return json({ error: "bad key" }, 403);
    // a check from the database (body.wait) gets the result; the scheduled run answers at once and goes on after the answer
    if (body.wait) return json(await run(admin));
    const job = run(admin).catch((e) => console.error("related:", e?.message || e));
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil ? (globalThis as any).EdgeRuntime.waitUntil(job) : await job;
    return json({ started: true });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
