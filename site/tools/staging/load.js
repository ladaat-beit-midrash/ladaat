// Load test on the STAGING project only (Moshe approved, 8.11.2026): up to 200 members sign in, each reads what a sign-in reads and opens
// the live connection; then members write to the public chat while everyone listens. Measures sign-in time, delivery time of a message to
// every listener, lost messages, errors, and the database's connections. Run after: node site\tools\staging\accounts.js load 200
//   node site\tools\staging\load.js [members=200] [gap between sign-ins, ms=2100]
// The gap keeps the sign-ins under staging's own limit (150 sign-ins per 5 minutes from one address); members on the real site come
// from many addresses. Nothing here touches the live site: the address is checked to be staging's before anything is sent.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, ROOT } = require("./api");
const N = +process.argv[2] || 200, GAP = +process.argv[3] || 2100;
const cfg = fs.readFileSync(path.join(ROOT, "site", "public-staging", "config.js"), "utf8");
const URL_ = /supabaseUrl: "([^"]+)"/.exec(cfg)[1], KEY = /supabaseKey: "([^"]+)"/.exec(cfg)[1];
if (URL_ !== "https://" + STAGING + ".supabase.co") throw new Error("not staging: " + URL_);
const LOBBY = "00000000-0000-4000-8000-00000000e002", RUN = crypto.randomBytes(3).toString("hex");
const accounts = JSON.parse(fs.readFileSync(path.join(ROOT, "site", "secrets-staging-accounts.json"), "utf8")).filter((a) => /^load\d+@/.test(a.email)).slice(0, N);
if (accounts.length < N) throw new Error("only " + accounts.length + " load members; run accounts.js load " + N);

const pct = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const stats = { signIn: [], signInErr: 0, readErr: 0, bytes: 0, joined: 0, joinErr: 0, closed: 0, sent: [], sendErr: 0, got: new Map(), rest: [], restErr: 0, db: [] };

async function json(url, init) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
  const t = await r.text(); stats.bytes += t.length;
  if (!r.ok) throw new Error(r.status + " " + t.slice(0, 120));
  return t ? JSON.parse(t) : null;
}
// what a sign-in reads (site/db.js: the member tables, the recent days of three, and the server's counts)
const TABLES = ["profiles", "spaces", "space_members", "poll_votes", "categories", "events", "event_answers", "chavruta", "reads", "follows", "credit_balances",
  "site_texts", "settings", "contacts", "purchases", "ai_usage", "applications", "app_recommenders", "simchas", "simcha_wishes", "tag_access", "saved_items"];
async function signIn(a) {
  const t0 = Date.now();
  const s = await json(URL_ + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: a.email, password: a.password }) });
  const H = { apikey: KEY, Authorization: "Bearer " + s.access_token, "Content-Type": "application/json" };
  const since = new Date(Date.now() - 3 * 864e5).toISOString();
  const reads = TABLES.map((t) => json(URL_ + "/rest/v1/" + t + "?select=*&limit=1000", { headers: H }))
    .concat([json(URL_ + "/rest/v1/posts?select=*&created_at=gte." + since + "&order=created_at,id&limit=1000", { headers: H }),
      json(URL_ + "/rest/v1/notifications?select=*&order=created_at.desc&limit=300", { headers: H }),
      json(URL_ + "/rest/v1/rpc/threads_active_since", { method: "POST", headers: H, body: JSON.stringify({ since }) }),
      json(URL_ + "/rest/v1/rpc/reactions_since", { method: "POST", headers: H, body: JSON.stringify({ since }) }),
      json(URL_ + "/rest/v1/rpc/unread_counts", { method: "POST", headers: H, body: "{}" })]);
  const res = await Promise.allSettled(reads);
  stats.readErr += res.filter((x) => x.status === "rejected").length;
  stats.signIn.push(Date.now() - t0);
  return { ...a, token: s.access_token, H };
}
// the live connection as the page opens it: new messages and the list of deletions, under the reading rules
function listen(m) {
  return new Promise((done) => {
    const ws = new WebSocket(URL_.replace("https", "wss") + "/realtime/v1/websocket?apikey=" + KEY + "&vsn=1.0.0");
    let ref = 1, ok = false;
    const send = (topic, event, payload) => ws.send(JSON.stringify({ topic, event, payload, ref: String(ref++) }));
    ws.onopen = () => {
      send("realtime:ladaat", "phx_join", { config: { broadcast: { self: false }, presence: { key: "" }, private: false,
        postgres_changes: [{ event: "INSERT", schema: "public", table: "posts" }, { event: "INSERT", schema: "public", table: "deleted_rows" }] }, access_token: m.token });
      m.beat = setInterval(() => { try { send("phoenix", "heartbeat", {}); } catch (e) {} }, 25000);
    };
    ws.onmessage = (e) => {
      const x = JSON.parse(e.data);
      if (x.event === "phx_reply" && x.topic === "realtime:ladaat" && !ok) { ok = true; if (x.payload.status === "ok") stats.joined++; else stats.joinErr++; done(); }
      if (x.event === "postgres_changes") {
        const rec = x.payload && x.payload.data && x.payload.data.record;
        const mt = rec && /^עומס (\w+) (\d+) (\d+)$/.exec(rec.text || "");
        if (mt && mt[1] === RUN) { const k = +mt[2]; (stats.got.get(k) || stats.got.set(k, []).get(k)).push(Date.now() - +mt[3]); }
      }
    };
    ws.onclose = () => { stats.closed++; clearInterval(m.beat); if (!ok) { stats.joinErr++; done(); } };
    ws.onerror = () => {};
    m.ws = ws;
    setTimeout(() => { if (!ok) { ok = true; stats.joinErr++; done(); } }, 20000);
  });
}
async function dbSample(label) {
  try {
    const [r] = await sql(STAGING, `select count(*)::int conns, count(*) filter (where state = 'active')::int active,
      (select count(*)::int from pg_stat_activity where application_name ilike '%realtime%') realtime from pg_stat_activity`);
    stats.db.push({ label, ...r });
  } catch (e) { stats.db.push({ label, error: e.message.slice(0, 80) }); }
}
async function restProbe(m) {
  const t = Date.now();
  try { await json(URL_ + "/rest/v1/posts?select=id&space_id=eq." + LOBBY + "&order=created_at.desc&limit=20", { headers: m.H }); stats.rest.push(Date.now() - t); } catch (e) { stats.restErr++; }
}

(async () => {
  console.log("עומס על פרויקט הבדיקה: " + N + " חברים, כניסה כל " + GAP + " מ\"ש, ריצה " + RUN);
  const members = [];
  await dbSample("before");
  // 1. sign-ins spread in time, each followed by its live connection
  for (let i = 0; i < accounts.length; i++) {
    const t = Date.now();
    signIn(accounts[i]).then((m) => { members.push(m); return listen(m); }, (e) => { stats.signInErr++; if (stats.signInErr < 4) console.log("כניסה נכשלה:", e.message); });
    if (i % 25 === 24) { await dbSample("signed " + (i + 1)); console.log("נכנסו " + (i + 1) + ", מחוברים " + stats.joined); }
    await wait(Math.max(0, GAP - (Date.now() - t)));
  }
  await wait(15000);
  await dbSample("all connected");
  console.log("מחוברים " + stats.joined + " מתוך " + N);
  // 2. writing while everyone listens: a message every 3 seconds for two minutes (about 67 deliveries a second at 200 listeners),
  //    then one a second for 30 seconds (about 200 a second, past the free plan's 100 messages a second)
  const writers = members.slice(0, 10);
  let k = 0;
  async function post(m) {
    const n = k++, at = Date.now();
    stats.sent.push({ n, phase: at });
    try { await json(URL_ + "/rest/v1/posts", { method: "POST", headers: { ...m.H, Prefer: "return=minimal" }, body: JSON.stringify({ id: crypto.randomUUID(), space_id: LOBBY, author: m.id, text: "עומס " + RUN + " " + n + " " + at }) }); }
    catch (e) { stats.sendErr++; if (stats.sendErr < 4) console.log("כתיבה נכשלה:", e.message); }
  }
  const phaseA = k;
  for (let i = 0; i < 40; i++) { post(writers[i % writers.length]); if (i % 10 === 0) restProbe(members[(i * 7) % members.length]); await wait(3000); }
  await dbSample("writing every 3s");
  const phaseB = k;
  for (let i = 0; i < 30; i++) { post(writers[i % writers.length]); if (i % 5 === 0) restProbe(members[(i * 11) % members.length]); await wait(1000); }
  await dbSample("writing every 1s");
  await wait(10000);
  members.forEach((m) => { try { m.ws.close(); } catch (e) {} });
  // 3. what arrived
  const sum = (from, to) => {
    const lat = [], lost = []; for (let n = from; n < to; n++) { const g = stats.got.get(n) || []; lat.push(...g); lost.push(stats.joined - g.length); }
    return { messages: to - from, deliveries: lat.length, expected: (to - from) * stats.joined, lostDeliveries: lost.reduce((a, b) => a + b, 0), p50ms: pct(lat, 0.5), p95ms: pct(lat, 0.95), maxms: pct(lat, 1) };
  };
  const out = { members: N, signedIn: stats.signIn.length, signInErrors: stats.signInErr, readErrors: stats.readErr,
    signInP50ms: pct(stats.signIn, 0.5), signInP95ms: pct(stats.signIn, 0.95), signInMB: +(stats.bytes / 1e6).toFixed(1),
    liveJoined: stats.joined, liveJoinErrors: stats.joinErr, writeErrors: stats.sendErr,
    every3s: sum(phaseA, phaseB), every1s: sum(phaseB, k),
    restDuringLoad: { p50ms: pct(stats.rest, 0.5), p95ms: pct(stats.rest, 0.95), errors: stats.restErr }, db: stats.db };
  console.log(JSON.stringify(out, null, 1));
  fs.writeFileSync(path.join(ROOT, "משרד", "זמני", "load-" + RUN + ".json"), JSON.stringify(out, null, 1));
  // the test's messages leave the chat again
  await sql(STAGING, `delete from public.posts where space_id = '${LOBBY}' and text like 'עומס ${RUN} %'`).catch(() => {});
  process.exit(0);
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
