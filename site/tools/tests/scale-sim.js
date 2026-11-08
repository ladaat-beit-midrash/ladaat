// How the real site\db.js behaves with many members and a long history, offline. Measures what one sign-in downloads, how long it takes to read
// and build, and how long the page's data is rebuilt for one incoming message. Compare the loading modes with the same data.
//   node site\tools\tests\scale-sim.js <members> <months> [recentDays]      recentDays 0 = everything (today's behaviour)
// History is shaped like the site's: 1.34 messages per member per day (measured), a discussion lives about three weeks, a fifth of messages are in the chat.
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const { fakeRest } = require("./fake-rest");

const M = +process.argv[2] || 100, MONTHS = +process.argv[3] || 12, RECENT = +process.argv[4] || 0;
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const uuid = () => "00000000-0000-4000-8000-" + Math.floor(rnd() * 1e12).toString(16).padStart(12, "0");
const WORDS = "אמר רבא הלכה כמותו מאי טעמא דתניא תנן התם קשיא תירוץ שמע מינה איבעיא להו ת״ש אלא מעתה והא אמרת סברא דרבנן דאורייתא".split(" ");
const text = () => Array.from({ length: 40 + Math.floor(rnd() * 50) }, () => WORDS[Math.floor(rnd() * WORDS.length)]).join(" ");
const DAY = 864e5, now = Date.now(), span = MONTHS * 30 * DAY, iso = (ms) => new Date(ms).toISOString();

const ids = Array.from({ length: M }, uuid), me = ids[0];
const forum = { id: uuid(), slug: "general", kind: "forum", is_public: true, name: "", owner: null, fixed: false, created_at: iso(now - span) };
const chat = { id: uuid(), slug: "lobby", kind: "chat", is_public: true, name: "", owner: null, fixed: false, created_at: iso(now - span) };
const T = {
  profiles: ids.map((id, i) => ({ id, name: "חבר " + i, email: "m" + i + "@example.com", title: "ת", bio: text().slice(0, 120), is_admin: false, is_inner: false, joined_at: iso(now - span), prefs: { ui: { toured: true } }, learning_now: "", no_rank: false })),
  spaces: [forum, chat], threads: [], posts: [], reactions: [], reads: [], notifications: [], follows: [], credit_balances: [{ member_id: me, balance: 10 }], ai_usage: [],
  space_members: [], poll_votes: [], categories: [{ name: "הלכה", sort: 1, restricted: false }], events: [], event_answers: [], chavruta: [], site_texts: [], settings: [], contacts: [], purchases: [],
  applications: [], app_recommenders: [], tag_access: [], saved_items: [], simchas: [], simcha_wishes: [],
};
const nPosts = Math.round(M * 1.34 * 30 * MONTHS), nThreads = Math.round(nPosts * 0.8 / 6);
for (let i = 0; i < nThreads; i++) T.threads.push({ id: uuid(), space_id: forum.id, kind: "thread", title: "דיון " + i, author: ids[i % M], pinned: false, tags: ["הלכה"], views: 5, created_at: iso(now - span * rnd()) });
for (let i = 0; i < nPosts; i++) {
  const th = i % 5 ? T.threads[Math.floor(rnd() * nThreads)] : null;
  const at = th ? Math.min(now, Date.parse(th.created_at) + 21 * DAY * rnd() * rnd()) : now - span * rnd();
  T.posts.push({ id: uuid(), space_id: th ? forum.id : chat.id, thread_id: th ? th.id : null, author: ids[Math.floor(rnd() * M)], by_ai: false, text: text(), sources: [], files: [], mentions: [], deleted: false, created_at: iso(at) });
}
for (let i = 0; i < Math.round(nPosts * 0.39); i++) T.reactions.push({ post_id: T.posts[Math.floor(rnd() * nPosts)].id, member_id: ids[Math.floor(rnd() * M)], emoji: "👍" });
for (let i = 0; i < Math.round(nThreads * 0.25); i++) T.reads.push({ member_id: me, key: "t:" + T.threads[i].id, read_at: iso(now) });
for (let i = 0; i < Math.round(nThreads * 0.1); i++) T.follows.push({ member_id: me, thread_id: T.threads[i].id, following: true });
for (let i = 0; i < 300; i++) T.notifications.push({ id: uuid(), to_member: me, kind: "follow", text: "ה".repeat(60), target: {}, popped: true, created_at: iso(now - i * 1e6) });

// the server functions phase 2a adds (update-58.sql), in JavaScript; rules of access are not modelled
const since = (a) => String(a.since);
const rpcs = {
  threads_active_since: (a, db) => {
    const active = new Set(db.posts.filter((p) => p.thread_id && p.created_at >= since(a)).map((p) => p.thread_id));
    return db.threads.filter((t) => t.created_at >= since(a) || t.pinned || active.has(t.id));
  },
  reactions_since: (a, db) => { const recent = new Set(db.posts.filter((p) => p.created_at >= since(a)).map((p) => p.id)); return db.reactions.filter((r) => recent.has(r.post_id)); },
};

(async () => {
  const rest = fakeRest(T, rpcs);
  const box = { console, Date, Promise, JSON, Math, Map, Set, Object, Array, String, Number, setTimeout, clearTimeout, navigator: { userAgent: "sim", onLine: true }, crypto: { randomUUID: crypto.randomUUID }, location: { origin: "x", pathname: "/" }, document: { addEventListener() {}, hidden: false } };
  box.window = { addEventListener() {}, LADAAT_CONFIG: { recentDays: RECENT, liveInPlace: true }, supabase: { createClient: () => rest.client } };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "db.js"), "utf8"), box);
  const DB = box.window.LADAAT_DB;
  global.gc && global.gc();
  const h0 = process.memoryUsage().heapUsed, t0 = performance.now();
  const st = await DB.load(me);
  const loadMs = performance.now() - t0, heap = process.memoryUsage().heapUsed - h0;
  DB.remember(st);
  const t1 = performance.now(); for (let i = 0; i < 3; i++) DB.build(); const buildMs = (performance.now() - t1) / 3;
  const t2 = performance.now(); await DB.sync(st); const syncMs = performance.now() - t2;
  const shownPosts = st.threads.reduce((n, t) => n + t.posts.length, 0) + st.spaces.reduce((n, s) => n + (s.messages || []).length, 0);
  // phase 2b: an incoming message changed in place (liveInPlace), and a message of one's own written directly (directWrites)
  DB.live(() => {});
  const onPost = rest.client.heard.find((h) => h.filter && h.filter.table === "posts").fn, th = T.threads.find((t) => st.threads.some((x) => x.id === t.id));
  let inPlaceMs = 0, writeMs = 0;
  for (let i = 0; i < 20; i++) {
    const r = { id: crypto.randomUUID(), space_id: th.space_id, thread_id: th.id, author: ids[1], text: "חדש", created_at: iso(now + i * 1000), updated_at: iso(now + i * 1000) };
    onPost({ eventType: "INSERT", new: r, old: {} });
    const a = performance.now(); DB.current(); inPlaceMs += performance.now() - a;
    const p = { id: crypto.randomUUID(), author: me, text: "שלי", ts: now + i * 1000, reactions: {} };
    const b = performance.now(); DB.write([DB.rows.post(p, th.space_id, th.id)]); writeMs += performance.now() - b;
  }
  console.log(JSON.stringify({ members: M, months: MONTHS, recentDays: RECENT, postsInDb: nPosts, threadsInDb: nThreads, postsLoaded: shownPosts, threadsLoaded: st.threads.length,
    signInMB: +(rest.stats.bytes / 1e6).toFixed(2), requests: rest.stats.requests, loadMs: Math.round(loadMs), rebuildPerMessageMs: Math.round(buildMs), saveDiffMs: Math.round(syncMs), heapMB: Math.round(heap / 1e6),
    inPlacePerMessageMs: +(inPlaceMs / 20).toFixed(1), directWriteMs: +(writeMs / 20).toFixed(1) }));
})().catch((e) => { console.error(e); process.exit(1); });
