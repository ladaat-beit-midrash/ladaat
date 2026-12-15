Below is the diff of the last 7 days for site/functions/related/index.ts (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/functions/related/index.ts b/site/functions/related/index.ts
index f7a13b0..fd317a8 100644
--- a/site/functions/related/index.ts
+++ b/site/functions/related/index.ts
@@ -128,12 +128,17 @@ async function run(admin: any) {
       if (rows.length) { const { error } = await admin.from("thread_vectors").upsert(rows); if (error) throw new Stop("save vectors: " + error.message); }
       embedded += rows.length;
     }
   } catch (e) { if (!(e instanceof Stop)) throw e; out.stopped = e.message; }
   out.embedded = embedded;
 
+  // 1b. the closed forums (update-220; Moshe 22.11.2026): their discussions get a vector of their own, in private_thread_vectors, which only
+  // the server reads. They are never paired with any other discussion (no thread_links), and a search shows them only to a member of the forum
+  // (search_scope_private). Never a chat, never married-only content, never a closed tag (private_vector_candidates). At most 100 a run
+  try { out.privateEmbedded = await privateVectors(admin, c, embedModel); } catch (e) { if (!(e instanceof Stop)) throw e; out.stopped = (out.stopped ? out.stopped + " · " : "") + "private: " + e.message; }
+
   // 4a. the side of each discussion: from its writing type, else the light model (30 in a request, at most 60 a run); kept once found
   const MIND = ["chiddush", "article"], HEART = ["heart", "musing", "poem", "story"];
   const sideOf: Record<string, string> = {};
   (vs || []).forEach((v: any) => { if (v.side) sideOf[v.thread_id] = v.side; });
   const byT: Record<string, any> = {}; threads.forEach((t: any) => { byT[t.id] = t; });
   const unsided = ids.filter((id: string) => vec[id] && !sideOf[id]);
@@ -239,23 +244,75 @@ async function run(admin: any) {
     }
   } catch (e) { if (!(e instanceof Stop)) throw e; out.stopped = (out.stopped ? out.stopped + " · " : "") + e.message; }
   out.noted = noted;
   return out;
 }
 
+// ---------- the vectors of the closed forums (update-220) ----------
+// deno-lint-ignore no-explicit-any
+async function privateVectors(admin: any, c: any, embedModel: string): Promise<number> {
+  const { data: cand, error } = await admin.rpc("private_vector_candidates");
+  if (error) throw new Stop("candidates: " + error.message);
+  const ok = new Map((cand || []).map((r: any) => [String(r.thread_id), String(r.space_id)]));
+  const { data: have } = await admin.from("private_thread_vectors").select("thread_id, n_posts, model");
+  // a discussion that no longer qualifies (deleted, moved, tagged for the married, made closed) loses its vector at once
+  const gone = (have || []).filter((v: any) => !ok.has(String(v.thread_id))).map((v: any) => v.thread_id);
+  for (let i = 0; i < gone.length; i += 200) await admin.from("private_thread_vectors").delete().in("thread_id", gone.slice(i, i + 200));
+  const old: Record<string, any> = {}; (have || []).forEach((v: any) => { old[v.thread_id] = v; });
+  const ids = [...ok.keys()];
+  if (!ids.length) return 0;
+  const { data: ths } = await admin.from("threads").select("id, title, abstract").in("id", ids.slice(0, 2000));
+  const posts: Record<string, any[]> = {};
+  for (let i = 0; i < ids.length; i += 200) {
+    const { data: ps } = await admin.from("posts").select("thread_id, text").in("thread_id", ids.slice(i, i + 200))
+      .eq("deleted", false).is("hidden_at", null).eq("by_ai", false).order("created_at").limit(20000);
+    (ps || []).forEach((p: any) => { (posts[p.thread_id] = posts[p.thread_id] || []).push(p); });
+  }
+  const due = (ths || []).filter((t: any) => {
+    const n = (posts[t.id] || []).length, o = old[t.id];
+    return n && (!o || o.model !== embedModel || (n >= o.n_posts * 1.5 && n - o.n_posts >= 3));
+  }).slice(0, 100);
+  const text = (t: any) => { const ps = posts[t.id] || []; return clean([t.title, t.abstract || "", (ps[0]?.text || "").slice(0, 1200), ...ps.slice(1, 5).map((p: any) => String(p.text || "").slice(0, 200))].join("\n")).slice(0, 2000); };
+  let n = 0;
+  for (let i = 0; i < due.length; ) {
+    const batch: any[] = []; let tok = 0;
+    while (i < due.length && batch.length < 50) { const t = due[i], k = text(t).length / 3 + 20; if (batch.length && tok + k > 24000) break; batch.push(t); tok += k; i++; }
+    const j = await google(admin, c, embedModel, embedModel + ":batchEmbedContents", { requests: batch.map((t) => ({ model: "models/" + embedModel,
+      content: { parts: [{ text: text(t) }] }, taskType: "SEMANTIC_SIMILARITY", outputDimensionality: DIM })) }, tok);
+    const es = j.embeddings || [];
+    const rows = batch.map((t, k) => {
+      const v: number[] = es[k]?.values || [], norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1;
+      return { thread_id: t.id, space_id: ok.get(String(t.id)), vec: v.map((x) => Math.round((x / norm) * 1e6) / 1e6), n_posts: (posts[t.id] || []).length, model: embedModel, at: new Date().toISOString() };
+    }).filter((r) => r.vec.length);
+    if (rows.length) { const { error: e2 } = await admin.from("private_thread_vectors").upsert(rows); if (e2) throw new Stop("save private vectors: " + e2.message); }
+    n += rows.length;
+  }
+  return n;
+}
+
 // ---------- ״✦ חיפוש חכם״ (Yossi Cohen, bceb33d7; Moshe 15.11.2026) ----------
 // A member asks in plain words; the answer is real discussions, with the message in each that fits best. Only the discussions that have a
 // vector, which are the places open to all (never a private forum, never married-only content, never a closed tag, never a chat), so
 // nothing private is searched or sent. The member's own place in the gate (kind "search", their share), not the background's.
 // deno-lint-ignore no-explicit-any
+let capMemo = { at: 0, v: 0 };   // the member's daily share (update-126), as in site/functions/ai
+// deno-lint-ignore no-explicit-any
+async function memberCapNow(admin: any, fallback: number): Promise<number> {
+  if (Date.now() - capMemo.at < 600000 && capMemo.v) return capMemo.v;
+  const { data, error } = await admin.rpc("ai_member_cap");
+  const v = !error && Number(data?.cap) > 0 ? Number(data.cap) : 0;
+  if (v) capMemo = { at: Date.now(), v };
+  return v || fallback;
+}
+// deno-lint-ignore no-explicit-any
 async function takeMember(admin: any, c: any, me: string, model: string, tokens: number, keyN: number, nKeys: number, free = false): Promise<boolean> {
   const own = c?.modelLimits?.[model];
   const m = { ...(MODEL_LIMITS[model] || { rpm: 5, rpd: 20, tpm: 125000 }), ...(own && typeof own === "object" ? own : {}) };
   const L = { ...LIMITS, perMember: 15, ...(c?.limits || {}) }, k = Math.max(1, nKeys);
   const { data, error } = await admin.rpc("ai_gemini_take", { p_member: me, p_kind: "search", p_model: model, p_auto: false, p_bg: false,
-    p_tokens: Math.ceil(tokens), p_member_cap: free ? 0 : L.perMember, p_key: keyN,
+    p_tokens: Math.ceil(tokens), p_member_cap: free ? 0 : await memberCapNow(admin, L.perMember), p_key: keyN,
     p_lim: { rpm: Math.max(1, Math.floor(m.rpm * 0.9)), rpd: Math.max(1, Math.floor(m.rpd * 0.9)), tpm: Math.max(1000, Math.floor(m.tpm * 0.9)),
       daily: L.daily * k, reserve: L.reserve * k, perMinute: L.perMinute * k, autoDaily: L.autoDaily * k, keys: k } });
   if (error) throw new Stop("gate: " + error.message);
   if (data?.ok) return true;
   if (data?.why === "model_day" || data?.why === "busy") return false;
   throw new Stop(data?.why === "member" || data?.why === "member_day" ? "member" : "closed");
@@ -274,13 +331,13 @@ async function googleMember(admin: any, c: any, me: string, model: string, path:
   throw new Stop("busy");
 }
 // the words of a question that say something: not "האם", "איך", "מה"... (they would choose a message by the way it asks, not by what)
 const STOP = new Set("האם איך למה מתי איפה מדוע כיצד היום אפשר מותר צריך יש אין כמו של על עם את זה זאת הוא היא הם הן אני אתה אנחנו כל גם רק עוד כבר אחד אחת".split(" "));
 const words = (s: string) => String(s || "").replace(/[\u0591-\u05C7]/g, "").split(/[^\u05D0-\u05EAa-zA-Z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));
 // deno-lint-ignore no-explicit-any
-async function search(admin: any, me: string, q: string) {
+async function search(admin: any, me: string, q: string, withPrivate = false) {
   const { data: sa } = await admin.from("settings").select("value").eq("key", "ai").maybeSingle();
   const c = sa?.value || {};
   if (c.enabled === false || c.features?.search?.on === false) return { error: "off" };
   const embedModel = /^[a-z0-9.\-]+$/.test(c.relatedEmbed || "") ? c.relatedEmbed : EMBED_DEFAULT;
   const noteModel = /^[a-z0-9.\-]+$/.test(c.relatedModel || "") ? c.relatedModel : NOTE_DEFAULT;
   // the same places as the vectors: open forums, not married-only, without closed tags
@@ -291,13 +348,33 @@ async function search(admin: any, me: string, q: string) {
   const spName: Record<string, string> = {}; (sps || []).forEach((s: any) => { spName[s.id] = s.name || ""; });
   const spaceIds = Object.keys(spName);
   if (!spaceIds.length) return { results: [] };
   const { data: ths } = await admin.from("threads").select("id, title, abstract, tags, space_id").in("space_id", spaceIds).is("deleted_at", null).limit(5000);
   const threads: Record<string, any> = {};
   (ths || []).filter((t: any) => !(t.tags || []).some((g: string) => closed.has(g))).forEach((t: any) => { threads[t.id] = t; });
-  const { data: vs } = await admin.from("thread_vectors").select("thread_id, vec, model").eq("model", embedModel);
+  const { data: vs0 } = await admin.from("thread_vectors").select("thread_id, vec, model").eq("model", embedModel);
+  // the closed forums (update-220): only the discussions the asker may see now (search_scope_private: a member of the forum, not removed,
+  // the discussion open to him; never married-only content). Checked here, on the server, for every search
+  // Only when the caller asked for them (withPrivate; 23.11.2026, a security fix): the member's own search box, whose results only he sees,
+  // and עוזר AI in the member's own chat with it. An answer of עוזר AI in any place others read (an open forum, the general chat, a
+  // discussion) asks without them, so no title, forum name or line of a closed forum ever reaches readers who may not see it
+  const { data: scope } = withPrivate ? await admin.rpc("search_scope_private", { p_member: me }) : { data: [] };
+  const priv = new Map((scope || []).map((r: any) => [String(r.thread_id), String(r.space_id)]));
+  let pv: any[] = [];
+  if (priv.size) {
+    const pids = [...priv.keys()];
+    for (let i = 0; i < pids.length; i += 300) {
+      const { data: part } = await admin.from("private_thread_vectors").select("thread_id, vec, model").eq("model", embedModel).in("thread_id", pids.slice(i, i + 300));
+      pv = pv.concat(part || []);
+    }
+    const { data: pth } = await admin.from("threads").select("id, title, abstract, tags, space_id").in("id", pv.map((v: any) => v.thread_id)).is("deleted_at", null);
+    const { data: psp } = await admin.from("spaces").select("id, name").in("id", [...new Set(pv.map((v: any) => priv.get(String(v.thread_id))))]);
+    (psp || []).forEach((x: any) => { spName[x.id] = x.name || "פורום"; });
+    (pth || []).forEach((t: any) => { if (priv.get(String(t.id)) === String(t.space_id)) threads[t.id] = t; });
+  }
+  const vs = (vs0 || []).concat(pv);
   const j = await googleMember(admin, c, me, embedModel, embedModel + ":embedContent", { model: "models/" + embedModel,
     content: { parts: [{ text: clean(q) }] }, taskType: "SEMANTIC_SIMILARITY", outputDimensionality: DIM }, q.length / 3 + 20, true);   // the embedding is plentiful: it does not count against the member's own share
   const v: number[] = j?.embedding?.values || [];
   const norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1, u = v.map((x) => x / norm);
   if (!u.length) return { results: [] };
   // a short question beside long discussions scores close together, so the question's own words in the title or the summary line add a little
@@ -359,13 +436,13 @@ Deno.serve(async (req) => {
       const me = u?.user?.id;
       if (!me) return reply({ error: "auth" }, 401);
       const { data: prof } = await admin.from("profiles").select("id, removed_at").eq("id", me).maybeSingle();
       if (!prof || prof.removed_at) return reply({ error: "auth" }, 403);
       const q = String(body.q || "").trim().slice(0, 300);
       if (q.length < 3) return reply({ results: [] });
-      try { return reply(await search(admin, me, q)); }
+      try { return reply(await search(admin, me, q, body.private === true)); }
       catch (e) { return reply({ error: e instanceof Stop ? e.message : "failed" }, e instanceof Stop ? 429 : 500); }
     }
     if (body?.kind !== "related_run" || typeof body.key !== "string" || body.key.length < 20) return json({ error: "bad request" }, 400);
     const { data: ok } = await admin.rpc("guard_key_ok", { key: body.key });
     if (ok !== true) return json({ error: "bad key" }, 403);
     // a check from the database (body.wait) gets the result; the scheduled run answers at once and goes on after the answer
