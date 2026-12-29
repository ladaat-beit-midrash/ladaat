// The whole of Supabase on this computer, just enough for the real client library to talk to: REST, sign-in and a real WebSocket for the live connection.
// The page is the real build, with the real db.js and the real library, so what is tested is what members run. Nothing leaves this computer.
// Run: node site\tools\tests\fake-server.js [path to supabase.js]     then open http://127.0.0.1:8794
// Control and watch: /debug (what happened), /debug/drop (cut every socket), /debug/refuse?n=3 (refuse the next joins), /debug/push (a new post arrives live;
// ?space=<id>&thread=<id>&files=<json> sends it to another place, e.g. the chat)
// --recent=90: the page reads in recent mode (config recentDays), and the forum and a chat get an old history to ask for
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const SITE = path.join(__dirname, "..", ".."), PUBLIC = path.join(SITE, "public");
// the library: a path given, else the copy in משרד/זמני/lib (gitignored, only on Moshe's computer), else the one the site itself serves (site/vendor), so a clean checkout (the cloud, Actions) works too
const LIB = process.argv.slice(2).find((a) => !a.startsWith("--")) || [path.join(SITE, "..", "משרד", "זמני", "lib", "supabase.js")].concat((fs.existsSync(path.join(SITE, "vendor")) ? fs.readdirSync(path.join(SITE, "vendor")).filter((f) => /^supabase-js-.*\.js$/.test(f)).sort().reverse().map((f) => path.join(SITE, "vendor", f)) : [])).find((f) => fs.existsSync(f));
const { fakeRest } = require("./fake-rest");
const RECENT = +((process.argv.find((a) => a.startsWith("--recent=")) || "=0").split("=")[1]);
const DIRECT = process.argv.includes("--direct");   // --direct: phase 2b step 1, the common actions write their own rows (config directWrites)
const IN_PLACE = process.argv.includes("--inplace");   // --inplace: phase 2b step 2, a live message changes the state in place (config liveInPlace)
const PARTIAL = process.argv.includes("--partial");   // --partial: phase 2b step 3, only the open list is drawn again (config partialRedraw)
// --prefs: profile_private() as update-248, so the page reads each member's prefs from here (calm-entry.js). Off by default: without it the
// page reads every member's prefs as empty, and the other page tests (the tour among them) were made on that
const PREFS = process.argv.includes("--prefs");
const PORT = +process.env.PORT || 8794,   // PORT lets a second copy run beside one already up
   ME = "00000000-0000-4000-8000-000000000001", OTHER = "00000000-0000-4000-8000-000000000002", SP = "00000000-0000-4000-8000-0000000000aa", TH = "00000000-0000-4000-8000-0000000000bb";

// the member here already pressed "הבנתי" on "בקשה קטנה מהנהלת בית המדרש" (b122fc5, prefs.hushOk), as every member does once: the window, which
// goes only by that button, stood over every test of the page and stopped them (chat-follow failed on HEAD)
const db = {
  profiles: [{ id: ME, name: "משה בדיקה", email: "a@example.com", is_admin: false, is_inner: false, joined_at: "2026-01-01T00:00:00Z", prefs: { hushOk: 1, ui: { toured: true, noTips: true, aboutSeen: true, aiToured: true } } }, { id: OTHER, name: "ראובן בדיקה", email: "b@example.com", is_admin: false, joined_at: "2026-01-01T00:00:00Z", prefs: {} }],
  spaces: [{ id: SP, slug: "general", kind: "forum", is_public: true, name: "", created_at: "2026-01-01T00:00:00Z" }],
  threads: [{ id: TH, space_id: SP, kind: "thread", title: "דיון לבדיקה", author: OTHER, tags: [], views: 1, pinned: false, created_at: "2026-11-01T00:00:00Z" }],
  posts: [{ id: "00000000-0000-4000-8000-0000000000cc", space_id: SP, thread_id: TH, author: OTHER, text: "הודעה ראשונה", created_at: "2026-11-01T00:00:00Z" }],
  categories: [{ name: "כללי", sort: 1, restricted: false }],
};
if (RECENT) {
  const DAY = 864e5, ago = (d) => new Date(Date.now() - d * DAY).toISOString(), CH = "00000000-0000-4000-8000-0000000000ab", OLD = "00000000-0000-4000-8000-0000000000bc";
  db.spaces[0].created_at = ago(400);
  db.spaces.push({ id: CH, slug: "lobby", kind: "chat", is_public: true, name: "", created_at: ago(400) });
  db.threads.push({ id: OLD, space_id: SP, kind: "thread", title: "דיון ישן", author: OTHER, tags: [], views: 1, pinned: false, created_at: ago(200) });
  db.posts.push({ id: "00000000-0000-4000-8000-0000000000bd", space_id: SP, thread_id: OLD, author: OTHER, text: "הודעה ישנה בדיון ישן", created_at: ago(200) });
  for (let i = 0; i < 260; i++) db.posts.push({ id: "00000000-0000-4000-8000-1" + String(i).padStart(11, "0"), space_id: CH, thread_id: null, author: OTHER, text: "הודעה ישנה " + i, created_at: ago(100 + i / 10) });
  db.posts.push({ id: "00000000-0000-4000-8000-0000000000be", space_id: CH, thread_id: null, author: OTHER, text: "הודעה מאתמול", created_at: ago(1) });
}
const rest = fakeRest(db, {
  // update-248: the page reads prefs and is_inner only through profile_private(). Without it here (an unknown function answers null) every
  // member's prefs read as empty: the seed's hushOk and toured were lost, "בקשה קטנה" and the tour stood over every page, and a test's prefs were
  // written over by the page's defaults (27.11.2026)
  profile_private: (a, d) => d.profiles.map((p) => ({ id: p.id, prefs: p.prefs || {}, is_inner: !!p.is_inner })),
  threads_active_since: (a, d) => { const act = new Set(d.posts.filter((p) => p.thread_id && p.created_at >= a.since).map((p) => p.thread_id)); return d.threads.filter((t) => t.created_at >= a.since || t.pinned || act.has(t.id)); },
  reactions_since: (a, d) => { const ok = new Set(d.posts.filter((p) => p.created_at >= a.since).map((p) => p.id)); return (d.reactions || []).filter((r) => ok.has(r.post_id)); },
  // update-62.sql, in JavaScript (no reading rules: every member here sees everything)
  // as update-81.sql: every word of the query (two letters or more), each as written or without up to three joining letters (ו ה ב כ ל מ ש) while three letters remain
  search_posts: (a, d) => {
    const forms = (w) => { const out = [w]; for (let k = 1; k <= 3 && w.length - k >= 3 && /^[והבכלמש]+$/.test(w.slice(0, k)); k++) out.push(w.slice(k)); return out; };
    const ws = String(a.q || "").trim().split(/\s+/).filter((w) => w.length >= 2);
    return d.posts.filter((p) => !p.deleted && ws.length && ws.every((w) => forms(w).some((f) => String(p.text).toLowerCase().includes(f.toLowerCase()))) && (!a.before || p.created_at < a.before))
      .sort((x, y) => (x.created_at < y.created_at ? 1 : -1)).slice(0, a.lim || 50);
  },
  unread_counts: (a, d) => {
    const out = {}, readAt = (k) => ((d.reads || []).find((r) => r.member_id === ME && r.key === k) || {}).read_at || "";
    d.posts.forEach((p) => { const k = p.thread_id ? "t:" + p.thread_id : "s:" + p.space_id; if (p.author !== ME && p.created_at > readAt(k)) out[k] = (out[k] || 0) + 1; });
    return Object.entries(out).map(([k, n]) => ({ k, n })).concat([{ k: "me", n: d.posts.filter((p) => p.author === ME).length }]);
  },
});
// PostgREST's query string, read into the in-memory engine's calls
function readQuery(q, params) {
  for (const [k, v] of params) {
    if (k === "select" || k === "columns") continue;
    if (k === "order") { v.split(",").forEach((o) => { const [c, dir] = o.split("."); q = q.order(c, { ascending: dir !== "desc" }); }); continue; }
    if (k === "limit") { q = q.limit(+v); continue; }
    if (k === "offset") continue;
    if (k === "or") { q = q.or(v.slice(1, -1)); continue; }
    const dot = v.indexOf("."), op = v.slice(0, dot), val = v.slice(dot + 1);
    if (op === "in") q = q.in(k, val.slice(1, -1).split(",").map((x) => x.replace(/^"|"$/g, "")));
    else if (op === "is") q = q.is(k, val === "null" ? null : val);
    // a filter the engine does not know is left out and said, not a crash of the whole server under the test
    else if (typeof q[op] === "function") q = q[op](k, val.replace(/^"|"$/g, ""));
    else console.error("fake-server: filter not supported, left out: " + k + "=" + v);
  }
  const off = +params.get("offset") || 0, lim = params.get("limit");
  if (off) q = q.range(off, off + (lim ? +lim : 1000) - 1);
  return q;
}
const seen = { connections: 0, closed: 0, joins: [], heartbeats: [], presence: [], writes: [], formats: new Set(), frames: 0, errors: [] };
let sockets = new Set(), refuseNext = 0, restMode = "ok";

// ---------- a WebSocket by hand: Node has a client built in, but no server ----------
function frame(text) {
  const body = Buffer.from(text), n = body.length;
  const head = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); return h; })();
  return Buffer.concat([head, body]);
}
function readFrames(sock, onText) {
  let buf = Buffer.alloc(0);
  sock.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const op = buf[0] & 15, masked = buf[1] & 128;
      let n = buf[1] & 127, at = 2;
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10; }
      if (buf.length < at + (masked ? 4 : 0) + n) return;
      const mask = masked ? buf.subarray(at, at + 4) : null; if (masked) at += 4;
      const body = Buffer.from(buf.subarray(at, at + n)); if (mask) for (let i = 0; i < n; i++) body[i] ^= mask[i % 4];
      buf = buf.subarray(at + n);
      if (op === 8) { sock.end(); return; }
      if (op === 9) { sock.write(Buffer.concat([Buffer.from([0x8a, body.length]), body])); continue; }
      if (op === 1) onText(body.toString());
      else if (op === 2) seen.errors.push("binary frame " + body.length);
    }
  });
}
function onSocket(sock) {
  seen.connections++; sockets.add(sock);
  sock.topics = new Map();
  const close = () => { if (sockets.delete(sock)) seen.closed++; };
  sock.on("close", close); sock.on("error", close);
  readFrames(sock, (text) => {
    seen.frames++;
    const m = JSON.parse(text), isArr = Array.isArray(m);
    seen.formats.add(isArr ? "array" : "object");
    const [joinRef, ref, topic, event, payload] = isArr ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload];
    const say = (jr, r, t, e, p) => sock.write(frame(JSON.stringify(isArr ? [jr, r, t, e, p] : { join_ref: jr, ref: r, topic: t, event: e, payload: p })));
    const ok = (response = {}) => say(joinRef, ref, topic, "phx_reply", { status: "ok", response });
    if (event === "heartbeat") { seen.heartbeats.push(Date.now()); return ok(); }
    if (event === "phx_join") {
      seen.joins.push({ at: Date.now(), topic, config: Object.keys((payload && payload.config) || {}) });
      if (refuseNext > 0) { refuseNext--; return say(joinRef, ref, topic, "phx_reply", { status: "error", response: { reason: "InitializingProjectConnection" } }); }
      const changes = ((payload.config && payload.config.postgres_changes) || []).map((c, i) => ({ ...c, id: i + 1 }));
      sock.topics.set(topic, { changes, joinRef });
      return ok({ postgres_changes: changes });
    }
    if (event === "phx_leave") { sock.topics.delete(topic); return ok(); }
    if (event === "presence") { seen.presence.push({ at: Date.now(), what: payload && payload.event }); return ok(); }
    if (event === "access_token") return ok();
    return ok();
  });
}
function push(table, record) {
  for (const sock of sockets) for (const [topic, t] of sock.topics) {
    const hit = t.changes.find((c) => c.table === table); if (!hit) continue;
    const payload = { ids: [hit.id], data: { type: "INSERT", schema: "public", table, commit_timestamp: new Date().toISOString(), errors: null, columns: Object.keys(record).map((name) => ({ name, type: "text" })), record } };
    sock.write(frame(JSON.stringify(seen.formats.has("array") ? [null, null, topic, "postgres_changes", payload] : { topic, event: "postgres_changes", payload, ref: null })));
  }
}

// ---------- the page, REST and sign-in ----------
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const FAR = Math.floor(Date.now() / 1000) + 86400;
const token = b64({ alg: "HS256" }) + "." + b64({ sub: ME, role: "authenticated", exp: FAR, aud: "authenticated" }) + ".x";
const user = { id: ME, aud: "authenticated", role: "authenticated", email: "a@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
// the member signed in on every load, unless the code lock keeps the sign-in sealed here, or a test signed out on purpose (code-lock.js)
const SEED = `<script>if (!localStorage.getItem("ladaat-lock") && !sessionStorage.getItem("fake-no-seed")) localStorage.setItem("sb-127-auth-token", ${JSON.stringify(JSON.stringify({ access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 86400, expires_at: FAR, user }))});
window.__workers = 0; (function () { var W = window.Worker; window.Worker = function (u) { window.__workers++; window.__workerUrl = String(u).slice(0, 5); return new W(u); }; })();</script>`;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Expose-Headers": "*" };
const json = (res, status, o) => { res.writeHead(status, { ...CORS, "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };

http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"), p = decodeURIComponent(u.pathname);
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
  if (p === "/") {
    const page = fs.readFileSync(path.join(PUBLIC, "index.html"), "utf8").replace(/<script src="(https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*|app\/supabase\.[0-9a-f]+\.js)"[^>]*><\/script>/, SEED + '<script src="supabase.js"></script>');
    // ?smoke: the page also runs the smoke run (smoke-page.js) once it has loaded
    // (the built page has no closing body tag: the script goes at its very end)
    const withSmoke = u.searchParams.has("smoke") ? page + '<script src="smoke.js"></script>' : page;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end(withSmoke);
  }
  if (p === "/smoke.js") { res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" }); return res.end(fs.readFileSync(path.join(__dirname, "smoke-page.js"))); }
  if (p === "/supabase.js") { res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" }); return res.end(fs.readFileSync(LIB)); }
  if (p === "/db.js") { res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" }); return res.end(fs.readFileSync(path.join(SITE, "db.js"))); }
  if (p === "/config.js") { res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" }); return res.end(`window.LADAAT_CONFIG = { supabaseUrl: "http://127.0.0.1:${PORT}", supabaseKey: "fake-public-key", recentDays: ${RECENT}, directWrites: ${DIRECT}, liveInPlace: ${IN_PLACE}, partialRedraw: ${PARTIAL}, serverSearch: ${process.argv.includes("--search")}, smallSignIn: ${process.argv.includes("--small") ? 3 : 0} };`); }
  if (p === "/debug") { const hb = seen.heartbeats, gaps = hb.slice(1).map((t, i) => Math.round((t - hb[i]) / 1000)); return json(res, 200, { ...seen, formats: [...seen.formats], heartbeats: hb.length, heartbeatGaps: gaps.slice(-6), open: sockets.size, posts: db.posts.length, joins: seen.joins.length, joinConfig: seen.joins.slice(-1)[0], presence: seen.presence.slice(-4).map((x) => x.what) }); }
  if (p === "/debug/rest") { restMode = u.searchParams.get("mode") || "ok"; return json(res, 200, { restMode }); }
  if (p === "/debug/drop") { const n = sockets.size; for (const s of sockets) s.destroy(); return json(res, 200, { dropped: n }); }
  if (p === "/debug/refuse") { refuseNext = +u.searchParams.get("n") || 1; return json(res, 200, { refuseNext }); }
  if (p === "/debug/row") { const tb = u.searchParams.get("table"), r = JSON.parse(u.searchParams.get("row")); (db[tb] = db[tb] || []).push(r); push(tb, r); return json(res, 200, { pushed: r.id || tb }); }
  if (p === "/debug/push") { const sp = u.searchParams.get("space"); const r = { id: crypto.randomUUID(), space_id: sp || SP, thread_id: sp ? u.searchParams.get("thread") || null : TH, author: OTHER, text: u.searchParams.get("text") || "הודעה חיה", files: JSON.parse(u.searchParams.get("files") || "[]"), created_at: new Date().toISOString() }; db.posts.push(r); push("posts", r); return json(res, 200, { pushed: r.id }); }
  if (p.startsWith("/auth/v1/user")) return json(res, 200, user);
  if (p.startsWith("/auth/v1/token")) return json(res, 200, { access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 86400, expires_at: FAR, user });
  if (p.startsWith("/auth/v1/logout")) { res.writeHead(204, CORS); return res.end(); }
  if (p.startsWith("/rest/v1/rpc/")) {
    let body = ""; req.on("data", (d) => (body += d));
    return req.on("end", async () => {
      const name = p.split("/").pop(), args = body ? JSON.parse(body) : Object.fromEntries(u.searchParams);
      if (!["threads_active_since", "reactions_since", "search_posts", "unread_counts"].concat(PREFS ? ["profile_private"] : []).includes(name)) return json(res, 200, null);
      const r = await readQuery(rest.client.rpc(name, args), u.searchParams);
      return json(res, 200, r.data);
    });
  }
  if (p.startsWith("/rest/v1/")) {
    const table = p.split("/").pop(); let body = ""; req.on("data", (d) => (body += d));
    return req.on("end", () => {
      const rows = (db[table] = db[table] || []);
      const eq = [...u.searchParams].filter(([, v]) => /^eq\./.test(v)).map(([k, v]) => [k, v.slice(3)]);
      const hit = (x) => eq.every(([k, v]) => String(x[k]) === v);
      if (req.method === "GET") return readQuery(rest.client.from(table), u.searchParams).then((r) => json(res, 200, r.data));
      seen.writes.push([table, req.method]);
      if (restMode === "down" && table !== "client_errors") return req.socket.destroy();
      if (restMode === "refuse" && table === "posts") return json(res, 403, { code: "42501", message: "new row violates row-level security policy", details: null, hint: null });
      if (req.method === "POST") { const row = JSON.parse(body); const list = Array.isArray(row) ? row : [row]; list.forEach((r) => { const at = r.id ? rows.findIndex((x) => x.id === r.id) : -1; if (at >= 0) Object.assign(rows[at], r); else rows.push(r); }); return json(res, 201, []); }
      if (req.method === "PATCH") { rows.filter(hit).forEach((x) => Object.assign(x, JSON.parse(body))); return json(res, 200, rows.filter(hit)); }
      if (req.method === "DELETE") { db[table] = rows.filter((x) => !hit(x)); return json(res, 200, []); }
      return json(res, 405, {});
    });
  }
  const file = path.join(PUBLIC, p);
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": { ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json" }[path.extname(file)] || "application/octet-stream" });
  res.end(fs.readFileSync(file));
}).on("upgrade", (req, sock) => {
  const accept = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
  onSocket(sock);
}).listen(PORT, "127.0.0.1", () => console.log("http://127.0.0.1:" + PORT));
