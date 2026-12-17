// לדעת · aiteam: the door through which the workers' tool (site/tools/ai-team.js) gives code tasks to the free models (Moshe, 15.11.2026).
// The keys never leave Supabase: the tool sends the task here with a token, and this function calls Groq, Cerebras, OpenRouter or Gemini.
// Guards, all of them on every call:
//   - a token (secret AITEAM_TOKEN); a copy sits only on the owner's computer, in site\secrets-aiteam*.txt (git ignores it)
//   - an allow-list of models; OpenRouter only its ":free" models
//   - Cerebras: a spend counter (update-120, aiteam_spend) that reserves the worst case before each call and refuses past $4;
//     a billing error (402, "billing", "quota exceeded", "insufficient") stops Cerebras for good, until someone clears it by hand
//   - Gemini: at most GEMINI_DAILY calls a day, from the last key, so the site's own free quota is left to the members
//   - no secrets in the text: a request that looks like it carries a key is refused before it goes anywhere
// No browser calls this (no CORS). It never writes code anywhere: it only returns the model's answer to the worker, who reviews it.
// Secrets: AITEAM_TOKEN, GROQ_API_KEY, CEREBRAS_API_KEY, OPENROUTER_API_KEY, GEMINI_API_KEY (_2, _3 ...); SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY come with every function.

const CEREBRAS_CAP_USD = 4;
// Cerebras is priced by tokens; these are deliberately ABOVE its list prices, so the counter runs ahead of the real bill
const CEREBRAS_USD_PER_M = { in: 1.0, out: 2.0 };
const GEMINI_DAILY = 150;
const MAX_IN_CHARS = 160_000;
const MAX_OUT_TOKENS = 8_000;

type Msg = { role: "system" | "user" | "assistant"; content: string };

// the allowed models: a short name for the tool, and the provider's own id
const MODELS: Record<string, Record<string, string>> = {
  // checked with action "provider-models" on 15.11.2026: Groq no longer serves llama-3.1-8b-instant; gpt-oss-20b is its small fast one
  groq: { "gpt-oss": "openai/gpt-oss-120b", "gpt-oss-20b": "openai/gpt-oss-20b", "qwen": "qwen/qwen3.8-27b" },
  cerebras: { "qwen": "qwen-3.8-27b", "gpt-oss": "gpt-oss-120b" },
  openrouter: {},   // any id ending in ":free", and nothing else
  gemini: { "flash": "gemini-3.6-flash", "flash-lite": "gemini-3.5-flash-lite" },
};
function pick(spec: string): { provider: string; id: string } | null {
  const i = spec.indexOf(":");
  if (i < 1) return null;
  const provider = spec.slice(0, i), name = spec.slice(i + 1);
  const list = MODELS[provider];
  if (!list) return null;
  if (provider === "openrouter") return /^[\w.-]+\/[\w.:-]+:free$/.test(name) ? { provider, id: name } : null;
  if (list[name]) return { provider, id: list[name] };
  if (Object.values(list).includes(name)) return { provider, id: name };
  return null;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const env = (k: string) => Deno.env.get(k) || "";

// constant-time compare, so the token cannot be guessed letter by letter from the answer times
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0 && x.length > 0;
}

// a key, a token or a private key in the text: the request is refused whole
const SECRET_LIKE = /\b(sbp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|csk-[A-Za-z0-9]{20,}|sb_secret_[A-Za-z0-9_-]{10,}|eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

async function rpc(name: string, args: Record<string, unknown>) {
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error("counter " + r.status);
  return r.json();
}

const BILLING = /billing|payment|insufficient|quota exceeded|credit|402/i;

// members' names never reach a model (spirit-guard, 15.11.2026: gpt-oss and nemotron repeated real names found inside message bodies).
// Every member's full display name, anywhere in the text, becomes a stable nickname made from their id ("חבר·3f9a"), longest names first.
// Full names only: a first name alone ("משה") is also a word of the sources, and masking it would spoil the text
let namesCache: { at: number; list: { re: RegExp; nick: string }[] } | null = null;
async function memberNames() {
  if (namesCache && Date.now() - namesCache.at < 10 * 60_000) return namesCache.list;
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/profiles?select=id,name", { headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY") } });
  if (!r.ok) throw new Error("names " + r.status);
  const rows = (await r.json()) as { id: string; name: string | null }[];
  const list: { re: RegExp; nick: string }[] = [];
  for (const p of rows) {
    const name = String(p.name || "").trim();
    if (name.length < 3) continue;
    const h = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(p.id)))).slice(0, 2).map((b) => b.toString(16).padStart(2, "0")).join("");
    // the name with its gershayim/quotes written either way, between non-letters (up to three Hebrew prefix letters before it, like ו+ל, still count)
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/["״]/g, "[\"״]").replace(/['׳]/g, "['׳]").replace(/\s+/g, "\\s+");
    list.push({ re: new RegExp("(^|[^A-Za-z\\u05D0-\\u05EA])([ובהלשכמ]{0,3})" + esc + "(?![A-Za-z\\u05D0-\\u05EA])", "g"), nick: "חבר·" + h });
  }
  list.sort((a, b) => b.re.source.length - a.re.source.length);
  namesCache = { at: Date.now(), list };
  return list;
}
async function maskNames(messages: Msg[]) {
  const list = await memberNames();
  let n = 0;
  const out = messages.map((m) => ({ ...m, content: list.reduce((t, x) => t.replace(x.re, (_all, pre, prefix) => { n++; return pre + prefix + x.nick; }), m.content) }));
  return { out, n };
}

// thinking models spend max_tokens on thinking before they answer, so it is kept short by default (measured 15.11.2026):
// qwen ignores "low" and needs "none"; gpt-oss does well on "low"; OpenRouter takes its own "reasoning" field, and its free
// thinking models spent 6000 tokens without an answer, so there it is off unless asked
async function openaiLike(url: string, key: string, id: string, messages: Msg[], max: number, temperature: number, effort: string) {
  const extra: Record<string, unknown> = {};
  const e = effort || (/qwen/.test(id) || url.includes("openrouter.ai") ? "none" : "low");
  if (url.includes("openrouter.ai")) extra.reasoning = e === "none" ? { enabled: false } : { effort: e };
  else if (/gpt-oss|qwen/.test(id)) extra.reasoning_effort = /gpt-oss/.test(id) && e === "none" ? "low" : e;
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ model: id, messages, max_tokens: max, temperature, ...extra }),
    signal: AbortSignal.timeout(140_000),
  });
  const body = await r.json().catch(() => ({}));
  return { status: r.status, body, text: body?.choices?.[0]?.message?.content ?? "", cut: body?.choices?.[0]?.finish_reason === "length", tin: body?.usage?.prompt_tokens ?? 0, tout: body?.usage?.completion_tokens ?? 0 };
}

async function gemini(id: string, messages: Msg[], max: number, temperature: number) {
  // the last Gemini key: the first ones carry the site's own traffic
  const keys = ["", "_2", "_3", "_4", "_5", "_6"].map((s) => env("GEMINI_API_KEY" + s)).filter(Boolean);
  const key = keys[keys.length - 1];
  const sys = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const contents = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + id + ":generateContent", {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ contents, systemInstruction: sys ? { parts: [{ text: sys }] } : undefined, generationConfig: { maxOutputTokens: max, temperature } }),
    signal: AbortSignal.timeout(140_000),
  });
  const body = await r.json().catch(() => ({}));
  const text = (body?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
  return { status: r.status, body, text, cut: body?.candidates?.[0]?.finishReason === "MAX_TOKENS", tin: body?.usageMetadata?.promptTokenCount ?? 0, tout: body?.usageMetadata?.candidatesTokenCount ?? 0 };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const token = env("AITEAM_TOKEN");
  if (!token || !same(req.headers.get("x-aiteam-token") || "", token)) return json({ error: "no" }, 401);

  let q: { model?: string; messages?: Msg[]; max_tokens?: number; temperature?: number; action?: string; reasoning_effort?: string };
  try { q = await req.json(); } catch { return json({ error: "bad json" }, 400); }

  // what is allowed and how much was spent, for the tool's --list
  if (q.action === "list") {
    let spend: unknown = null;
    try {
      const r = await fetch(env("SUPABASE_URL") + "/rest/v1/aiteam_spend?select=bucket,amount,calls,stopped&order=bucket", { headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY") } });
      spend = r.ok ? await r.json() : "counter " + r.status;
    } catch { spend = "counter missing"; }
    return json({ models: MODELS, openrouter: "any id ending in :free", cerebras_cap_usd: CEREBRAS_CAP_USD, gemini_daily: GEMINI_DAILY, spend });
  }

  // speech to text for the office (Moshe 17.12.2026): one audio part (base64, up to ~20MB) to Groq's Whisper, Hebrew by default
  if (q.action === "transcribe") {
    const a = q as unknown as { audio?: string; name?: string; language?: string; model?: string };
    if (!a.audio) return json({ error: "no audio" }, 400);
    const bin = Uint8Array.from(atob(a.audio), (c) => c.charCodeAt(0));
    const fd = new FormData();
    fd.append("file", new Blob([bin]), a.name || "part.mp3");
    fd.append("model", a.model === "turbo" ? "whisper-large-v3-turbo" : "whisper-large-v3");
    fd.append("language", a.language || "he");
    fd.append("response_format", "text");
    const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: "Bearer " + env("GROQ_API_KEY") }, body: fd, signal: AbortSignal.timeout(140_000) });
    const text = await r.text();
    return json(r.ok ? { text } : { error: "groq " + r.status, detail: text.slice(0, 300) }, r.ok ? 200 : 502);
  }

  // speech to text with speakers (Moshe 17.12.2026): one audio part (base64) to Gemini, with the speakers' names and the text so far
  if (q.action === "transcribe-speakers") {
    const a = q as unknown as { audio?: string; mime?: string; prompt?: string; model?: string };
    if (!a.audio || !a.prompt) return json({ error: "no audio or prompt" }, 400);
    const keys = ["", "_2", "_3", "_4", "_5", "_6"].map((s) => env("GEMINI_API_KEY" + s)).filter(Boolean);
    const id = /^gemini-[a-z0-9.-]+$/.test(a.model || "") ? a.model! : a.model === "pro" ? "gemini-pro-latest" : a.model === "flash" ? "gemini-3.8-flash" : a.model === "f25" ? "gemini-2.5-flash" : MODELS.gemini.flash;
    let last = "";
    for (const key of keys.slice().reverse()) {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + id + ":generateContent", {
        method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ inline_data: { mime_type: a.mime || "audio/mp3", data: a.audio } }, { text: a.prompt }] }],
          generationConfig: { maxOutputTokens: 60000, temperature: 0 },
          safetySettings: ["HARASSMENT", "HATE_SPEECH", "SEXUALLY_EXPLICIT", "DANGEROUS_CONTENT"].map((c) => ({ category: "HARM_CATEGORY_" + c, threshold: "BLOCK_ONLY_HIGH" })) }),
        signal: AbortSignal.timeout(145_000),
      });
      const body = await r.json().catch(() => ({}));
      const text = (body?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
      if (r.ok && text) return json({ text, model: id, finish: body?.candidates?.[0]?.finishReason });
      last = r.status + " " + JSON.stringify(body).slice(0, 300);
      if (r.status !== 429) break;
    }
    return json({ error: "gemini " + last }, 502);
  }

  // the ids each provider serves right now (costs nothing), to keep MODELS true
  if (q.action === "provider-models") {
    const get = async (url: string, headers: Record<string, string>) => {
      try { const r = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) }); const b = await r.json(); return (b.data || b.models || []).map((x: { id?: string; name?: string }) => x.id || x.name); } catch (e) { return ["error " + String(e).slice(0, 80)]; }
    };
    return json({
      groq: await get("https://api.groq.com/openai/v1/models", { Authorization: "Bearer " + env("GROQ_API_KEY") }),
      cerebras: await get("https://api.cerebras.ai/v1/models", { Authorization: "Bearer " + env("CEREBRAS_API_KEY") }),
      openrouter_free: (await get("https://openrouter.ai/api/v1/models", {})).filter((x: string) => /:free$/.test(x)),
      gemini: (await get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { "x-goog-api-key": env("GEMINI_API_KEY") })).filter((x: string) => /flash|pro/.test(x)),
    });
  }

  const m = pick(String(q.model || ""));
  if (!m) return json({ error: "model not allowed", allowed: MODELS }, 400);
  const messages = Array.isArray(q.messages) ? q.messages.filter((x) => x && ["system", "user", "assistant"].includes(x.role) && typeof x.content === "string") : [];
  if (!messages.length) return json({ error: "no messages" }, 400);
  const size = messages.reduce((n, x) => n + x.content.length, 0);
  if (size > MAX_IN_CHARS) return json({ error: "too long", chars: size, max: MAX_IN_CHARS }, 413);
  if (messages.some((x) => SECRET_LIKE.test(x.content))) return json({ error: "the text looks like it carries a key or token; nothing was sent" }, 422);
  // names masked before anything leaves; if the list of names cannot be read, nothing is sent
  let masked = 0;
  try { const mk = await maskNames(messages); messages.splice(0, messages.length, ...mk.out); masked = mk.n; }
  catch (e) { return json({ error: "could not read the members' names to mask them; nothing was sent (" + String((e as Error).message).slice(0, 60) + ")" }, 503); }
  const max = Math.max(64, Math.min(MAX_OUT_TOKENS, Number(q.max_tokens) || 2000));
  const temperature = Math.max(0, Math.min(1.2, Number(q.temperature ?? 0.2)));

  const effort = ["none", "low", "medium", "high"].includes(String(q.reasoning_effort)) ? String(q.reasoning_effort) : "";
  const t0 = Date.now();
  let res: { status: number; body: any; text: string; cut?: boolean; tin: number; tout: number };
  try {
    if (m.provider === "cerebras") {
      // the worst case is reserved first: every character counted as a token, and the whole answer
      const est = (size / 1e6) * CEREBRAS_USD_PER_M.in + (max / 1e6) * CEREBRAS_USD_PER_M.out;
      const take = await rpc("aiteam_take", { b: "cerebras", est, cap: CEREBRAS_CAP_USD });
      if (!take?.ok) return json({ error: take?.stopped ? "cerebras stopped: " + take.stopped : "cerebras spend cap reached", spent_usd: take?.amount, cap_usd: CEREBRAS_CAP_USD }, 429);
      res = await openaiLike("https://api.cerebras.ai/v1/chat/completions", env("CEREBRAS_API_KEY"), m.id, messages, max, temperature, effort);
      const real = (res.tin / 1e6) * CEREBRAS_USD_PER_M.in + (res.tout / 1e6) * CEREBRAS_USD_PER_M.out;
      // a failed call keeps nothing reserved, unless it was a billing error: then Cerebras stops for good
      await rpc("aiteam_settle", { b: "cerebras", delta: (res.status === 200 ? real : 0) - est });
      if (res.status === 402 || (res.status >= 400 && BILLING.test(JSON.stringify(res.body)))) {
        await rpc("aiteam_stop", { b: "cerebras", why: res.status + " " + JSON.stringify(res.body).slice(0, 160) });
      }
    } else if (m.provider === "gemini") {
      const take = await rpc("aiteam_take", { b: "gemini:" + new Date().toISOString().slice(0, 10), est: 1, cap: GEMINI_DAILY });
      if (!take?.ok) return json({ error: "gemini daily limit for the team reached", calls: take?.amount, cap: GEMINI_DAILY }, 429);
      res = await gemini(m.id, messages, max, temperature);
    } else if (m.provider === "groq") {
      res = await openaiLike("https://api.groq.com/openai/v1/chat/completions", env("GROQ_API_KEY"), m.id, messages, max, temperature, effort);
    } else {
      res = await openaiLike("https://openrouter.ai/api/v1/chat/completions", env("OPENROUTER_API_KEY"), m.id, messages, max, temperature, effort);
    }
  } catch (e) {
    return json({ error: "call failed: " + String((e as Error).message || e).slice(0, 200) }, 502);
  }
  if (res.status === 200 && !res.text && res.cut) {
    return json({ error: "the answer was cut before it began (the model spent max_tokens thinking): raise --max or lower --effort", tokens_out: res.tout, model: m, detail: JSON.stringify(res.body?.choices?.[0] || res.body?.candidates?.[0] || {}).slice(0, 300) }, 502);
  }
  if (res.status !== 200 || !res.text) {
    return json({ error: "provider " + res.status, detail: JSON.stringify(res.body).slice(0, 400), model: m }, res.status === 429 ? 429 : 502);
  }
  return json({ model: m, text: res.text, cut: !!res.cut, names_masked: masked, tokens_in: res.tin, tokens_out: res.tout, ms: Date.now() - t0 });
});
