// Phase 2b, step 2 (config liveInPlace): a live message or mark changes the state the page holds in place. This checks, over thousands of
// random live changes, that the state changed in place is always exactly what a whole build from the same rows gives, and that the next
// save finds nothing to send back. Runs the real db.js against the in-memory database (fake-rest.js). Run: node site\tools\tests\in-place.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert"), crypto = require("crypto");
const { fakeRest } = require("./fake-rest");

let n = 0; const id = () => "00000000-0000-4000-8000-" + String(++n).padStart(12, "0");
const ME = id(), OTHER = id(), THIRD = id(), FORUM = id(), CHAT = id(), CLOSED = id();
const sha = (k) => crypto.createHash("sha256").update(k, "utf8").digest("hex");
const settle = (ms = 5) => new Promise((r) => setTimeout(r, ms));
// waits for a state, up to a ceiling, not for a fixed time (a busy computer delays timers, 27.11.2026)
const until = async (ok, ms = 4000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) return false; await settle(5); } return true; };

// a small seeded random, so a failure can be run again exactly
function rnd(seed) { let x = seed >>> 0 || 1; return () => ((x ^= x << 13, x ^= x >>> 17, x ^= x << 5) >>> 0) / 4294967296; }

function world(R) {
  const T = {
    profiles: [ME, OTHER, THIRD].map((m, i) => ({ id: m, name: "חבר " + i, is_admin: false, prefs: {} })),
    spaces: [{ id: FORUM, slug: "general", kind: "forum", is_public: true, created_at: "2026-01-01T00:00:00Z" }, { id: CHAT, slug: "lobby", kind: "chat", is_public: true, created_at: "2026-01-01T00:00:00Z" },
      { id: CLOSED, slug: "x", kind: "forum", is_public: true, created_at: "2026-01-01T00:00:00Z" }],
    threads: [], posts: [], reactions: [], notifications: [], deleted_rows: [], access_changes: [], categories: [{ name: "כללי", sort: 1 }],
  };
  for (let i = 0; i < 6; i++) T.threads.push({ id: id(), space_id: FORUM, kind: "thread", title: "דיון " + i, author: OTHER, tags: [], pinned: false, created_at: "2026-10-0" + (i + 1) + "T00:00:00Z", updated_at: "2026-10-01T00:00:00Z" });
  for (let i = 0; i < 40; i++) T.posts.push(postRow(R, T));
  return T;
}
const WHO = [ME, OTHER, THIRD], EMO = ["👍", "❤", "ok", "constructor"];
function postRow(R, T) {
  const inChat = R() < 0.4, th = T.threads[Math.floor(R() * T.threads.length)];
  // created times collide on purpose, so the order by id is tested too
  const at = new Date(Date.UTC(2026, 9, 1 + Math.floor(R() * 20), Math.floor(R() * 3))).toISOString();
  return { id: id(), space_id: inChat ? CHAT : FORUM, thread_id: inChat ? null : th.id, author: WHO[Math.floor(R() * 3)], text: "הודעה " + n, created_at: at, updated_at: at,
    deleted: false, edited_at: null, mentions: [], files: [], sources: [] };
}

function site(T, cfg = { liveInPlace: true }) {
  const rest = fakeRest(T, {});
  const box = { console, Date, Promise, JSON, Math, Map, Set, Object, Array, String, Number, Uint8Array, TextEncoder, setTimeout, clearTimeout,
    crypto: { randomUUID: id, subtle: globalThis.crypto.subtle }, location: { origin: "x", pathname: "/" }, document: { addEventListener() {}, hidden: false },
    navigator: { userAgent: "test", onLine: true }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  box.window = { addEventListener() {}, LADAAT_CONFIG: cfg, supabase: { createClient: () => rest.client } };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "db.js"), "utf8"), box);
  return { DB: box.window.LADAAT_DB, rest };
}

async function run(seed, steps) {
  const R = rnd(seed), T = world(R), { DB, rest } = site(T);
  const st = await DB.load(ME); DB.remember(st); DB.live(() => {});
  const ear = (table) => rest.client.heard.find((h) => h.filter && h.filter.table === table).fn;
  const onPost = ear("posts"), onReact = ear("reactions"), onGone = ear("deleted_rows"), onNote = ear("notifications");
  let checks = 0, inPlace = 0;
  for (let i = 0; i < steps; i++) {
    const pick = R(), posts = T.posts;
    // notifications: a new one (the server writes one for a mark or a reply), one read (popped), one removed (a mark taken back)
    if (R() < 0.25) {
      const k = R();
      if (k < 0.5 || !T.notifications.length) {
        // times collide on purpose, so the order by id is tested too
        const at = new Date(Date.UTC(2026, 10, 1 + Math.floor(R() * 5))).toISOString();
        const n = { id: id(), to_member: R() < 0.8 ? ME : OTHER, from_member: R() < 0.5 ? OTHER : null, kind: R() < 0.5 ? "like" : "reply", text: "התראה " + i,
          target: { s: R() < 0.5 ? CHAT : FORUM, t: T.threads[0].id, p: posts.length ? posts[0].id : undefined }, created_at: at, updated_at: at, popped: false };
        T.notifications.push(n); onNote({ eventType: "INSERT", new: { ...n }, old: {} });
      } else if (k < 0.75) {
        const at = Math.floor(R() * T.notifications.length), n = { ...T.notifications[at], popped: true };
        T.notifications[at] = n; onNote({ eventType: "UPDATE", new: { ...n }, old: {} });
      } else {
        const n = T.notifications.splice(Math.floor(R() * T.notifications.length), 1)[0];
        onGone({ new: { id: i, tbl: "notifications", h: sha(n.id), to_member: n.to_member } }); await settle(25);
      }
    }
    else if (pick < 0.3) { const r = postRow(R, T); T.posts.push(r); onPost({ eventType: "INSERT", new: r, old: {} }); }
    else if (pick < 0.45 && posts.length) {
      // a new object, as the server sends: the fake database hands the page its own row objects, which must not change under it
      const at = Math.floor(R() * posts.length), r = { ...posts[at] };
      if (R() < 0.5) { r.text = "נערך " + i; r.edited_at = new Date().toISOString(); } else { r.deleted = true; r.deleted_by = r.author; }
      posts[at] = r;
      onPost({ eventType: "UPDATE", new: { ...r }, old: {} });
    }
    else if (pick < 0.75 && posts.length) {
      const r = { post_id: posts[Math.floor(R() * posts.length)].id, member_id: WHO[Math.floor(R() * 3)], emoji: EMO[Math.floor(R() * EMO.length)] };
      if (!T.reactions.some((x) => x.post_id === r.post_id && x.member_id === r.member_id && x.emoji === r.emoji)) { T.reactions.push(r); onReact({ eventType: "INSERT", new: r, old: {} }); }
    }
    else if (pick < 0.88 && T.reactions.length) {
      const r = T.reactions.splice(Math.floor(R() * T.reactions.length), 1)[0];
      onGone({ new: { id: i, tbl: "reactions", h: sha(r.post_id + "|" + r.member_id + "|" + r.emoji) } }); await settle(25);
    }
    else if (posts.length) {
      const r = posts.splice(Math.floor(R() * posts.length), 1)[0];
      onGone({ new: { id: i, tbl: "posts", h: sha(r.id) } }); await settle(25);
    }
    if (R() < 0.15 || i === steps - 1) {
      const now = DB.current();
      assert.strictEqual(now, st, "the same state, changed in place (step " + i + ")");
      inPlace++;
      const whole = DB.build();
      const a = JSON.stringify(now), b = JSON.stringify(whole);
      if (a !== b) { let k = 0; while (a[k] === b[k]) k++; throw new Error("not equal to a whole build (seed " + seed + ", step " + i + "):\n in place " + a.slice(k - 150, k + 150) + "\n whole    " + b.slice(k - 150, k + 150)); }
      // the next save finds nothing of mine to send back: what the in-place change wrote into the state is remembered as sent
      const sent = rest.calls.length; await DB.sync(now); await settle(30);
      const extra = rest.calls.slice(sent).filter((c) => c.table === "posts" || c.table === "reactions");
      assert.strictEqual(extra.length, 0, "nothing sent back (seed " + seed + ", step " + i + "): " + JSON.stringify(extra.map((c) => c.table + " " + c.how)));
      checks++;
    }
  }
  return { checks, inPlace };
}

const CASES = {
  "שינויים אקראיים חיים: המצב שהשתנה במקום זהה תמיד לבנייה מלאה, ושום דבר לא נשלח בחזרה": async () => {
    let total = 0;
    // 3 seeds in every deploy (the gate); all 12 with --full or IN_PLACE_SEEDS=12, in the weekly round (27.11.2026: 50 s → 13 s)
    const SEEDS = process.argv.includes("--full") ? 12 : +process.env.IN_PLACE_SEEDS || 3;
    for (let seed = 1; seed <= SEEDS; seed++) total += (await run(seed, 300)).checks;
    assert(total > SEEDS * 30, "נבדקו " + total);   // about 50 comparisons a seed
    console.log("       " + total + " השוואות, " + SEEDS * 300 + " שינויים");
  },
  "שינוי בטבלה אחרת: הבנייה הבאה מלאה, לא במקום": async () => {
    const R = rnd(99), T = world(R), { DB, rest } = site(T);
    const st = await DB.load(ME); DB.remember(st); let redrawn = 0; DB.live(() => { redrawn++; });
    T.profiles[1] = { ...T.profiles[1], name: "שם חדש" };
    rest.client.heard.find((h) => h.filter && h.filter.table === "profiles").fn({ eventType: "UPDATE", new: { ...T.profiles[1] }, old: {} });
    await until(() => redrawn >= 1);   // the page is asked to redraw: only then does it build (current() itself would build too early)
    const now = DB.current();
    assert.notStrictEqual(now, st, "מצב חדש");
    assert.strictEqual(now.users.find((u) => u.id === OTHER).name, "שם חדש");
  },
  "המתג כבוי: current בונה הכול, כמו היום": async () => {
    const R = rnd(7), T = world(R), { DB, rest } = site(T, {});
    const st = await DB.load(ME); DB.remember(st); DB.live(() => {});
    const r = postRow(R, T); T.posts.push(r);
    rest.client.heard.find((h) => h.filter && h.filter.table === "posts").fn({ eventType: "INSERT", new: r, old: {} });
    const now = DB.current();
    assert.notStrictEqual(now, st, "מצב חדש, בנוי מחדש");
    assert.strictEqual(JSON.stringify(now), JSON.stringify(DB.build()));
  },
};

(async () => {
  let failed = 0;
  for (const name of Object.keys(CASES)) {
    try { await CASES[name](); console.log("עובר  " + name); }
    catch (e) { failed++; console.log("נכשל  " + name + "\n       " + String(e.message).split("\n").slice(0, 4).join(" ")); }
  }
  console.log(failed ? failed + " נכשלו" : "הכול עובר");
  setTimeout(() => process.exit(failed ? 1 : 0), 20);
})();
