// Phase 2a in site\db.js (recentDays): reading the recent days only, older history on demand, keyset pages and reading only the changes.
// Runs the real db.js against the in-memory database (fake-rest.js). Run: node site\tools\tests\recent-mode.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const { fakeRest } = require("./fake-rest");

const DAY = 864e5, now = Date.now(), iso = (ms) => new Date(ms).toISOString();
let n = 0; const id = () => "00000000-0000-4000-8000-" + String(++n).padStart(12, "0");
const ME = id(), OTHER = id(), FORUM = id(), CHAT = id();

function world() {
  const old = now - 200 * DAY, T = {
    profiles: [{ id: ME, name: "א", is_admin: false, prefs: {} }, { id: OTHER, name: "ב", is_admin: false, prefs: {} }],
    spaces: [{ id: FORUM, slug: "general", kind: "forum", is_public: true, created_at: iso(old) }, { id: CHAT, slug: "lobby", kind: "chat", is_public: true, created_at: iso(old) }],
    threads: [], posts: [], reactions: [], notifications: [], deleted_rows: [], access_changes: [], categories: [{ name: "כללי", sort: 1 }],
  };
  const thread = (daysAgo, pinned) => { const t = { id: id(), space_id: FORUM, kind: "thread", title: "דיון", author: OTHER, tags: [], pinned: !!pinned, created_at: iso(now - daysAgo * DAY), updated_at: iso(now - daysAgo * DAY) }; T.threads.push(t); return t; };
  const post = (t, daysAgo, space) => { const p = { id: id(), space_id: space || FORUM, thread_id: t ? t.id : null, author: OTHER, text: "x", created_at: iso(now - daysAgo * DAY), updated_at: iso(now - daysAgo * DAY) }; T.posts.push(p); return p; };
  const oldQuiet = thread(150), oldActive = thread(150), fresh = thread(10), pinned = thread(170, true);
  post(oldQuiet, 150); post(oldQuiet, 149);
  const oldMsg = post(oldActive, 150); post(oldActive, 5);
  post(fresh, 10); post(pinned, 170);
  for (let i = 0; i < 450; i++) post(null, 100 + i * 0.1, CHAT);   // an old chat history, older than the window
  post(null, 1, CHAT);
  T.reactions.push({ post_id: oldMsg.id, member_id: ME, emoji: "👍", updated_at: iso(now - 150 * DAY) });
  return { T, oldQuiet, oldActive, fresh, pinned, oldMsg };
}
const rpcs = {
  threads_active_since: (a, db) => { const act = new Set(db.posts.filter((p) => p.thread_id && p.created_at >= a.since).map((p) => p.thread_id)); return db.threads.filter((t) => t.created_at >= a.since || t.pinned || act.has(t.id)); },
  reactions_since: (a, db) => { const ok = new Set(db.posts.filter((p) => p.created_at >= a.since).map((p) => p.id)); return db.reactions.filter((r) => ok.has(r.post_id)); },
};
// "יש שינוי?" (update-263, ביצועים 15.12.2026): the same answer as the database's changes_since, from the in-memory tables. A case that
// passes extra.probe gets it; every other case runs without it, the way db.js works before update-263 (the function is "not there")
const probeRpc = { changes_since: (a, db) => { const after = (rows, k) => (rows || []).some((r) => r[k || "updated_at"] > a.p_from);
  return { posts: after(db.posts), threads: after(db.threads), reactions: after(db.reactions), notifications: after(db.notifications),
    gone: after(db.deleted_rows, "at"), access: after(db.access_changes, "at"), settings: after(db.settings), site_texts: after(db.site_texts) }; } };
function site(T, days = 90, fast = 1, extra = {}) {
  const rest = fakeRest(T, extra.probe ? Object.assign({}, rpcs, probeRpc) : rpcs), redraws = [];
  // fast > 1: the page's own waits pass that many times quicker (minutes of retries in a test that lasts a moment)
  const wait = fast > 1 ? (fn, ms) => setTimeout(fn, (ms || 0) / fast) : setTimeout;
  // clock.off moves the page's clock forward (an hour away), and only Date.now: rows keep their own times
  const clock = { off: 0 }, PageDate = class extends Date { static now() { return Date.now() + clock.off; } };
  const box = { console, Date: PageDate, Promise, JSON, Math, Map, Set, Object, Array, String, Number, Uint8Array, TextEncoder, setTimeout: wait, clearTimeout, navigator: { userAgent: "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36 Edg/130.0", onLine: true }, crypto: { randomUUID: id, subtle: globalThis.crypto.subtle }, location: { origin: "x", pathname: "/" }, document: { addEventListener(t, fn) { (docOn[t] = docOn[t] || []).push(fn); }, hidden: false } }, docOn = {};
  box.window = { addEventListener() {}, LADAAT_CONFIG: Object.assign({ recentDays: days }, extra), supabase: { createClient: () => rest.client } };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "db.js"), "utf8"), box);
  const DB = box.window.LADAAT_DB;
  return { DB, rest, redraws, box, docOn, clock };
}
const settle = () => new Promise((r) => setTimeout(r, 30));
// waits for a state, up to a ceiling, and not for a fixed time: on a busy computer (the gate beside three browsers, 450 MB free, 27.11.2026)
// timers come late, and a fixed wait counted too few (the deploy stopped on "קורא בקצב קבוע: 8")
const until = async (ok, ms = 4000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) return false; await new Promise((r) => setTimeout(r, 5)); } return true; };
const threadOf = (st, t) => st.threads.find((x) => x.id === t.id);
// the page's redraw after an on-demand read goes through live(onChange); here a stand-in records it
function listen(DB, redraws) { DB.client = null; }

const CASES = {
  "קריאה ראשונה: רק הימים האחרונים, ודיונים שיש בהם משהו עכשווי": async () => {
    const w = world(), { DB } = site(w.T), st = await DB.load(ME);
    assert(!threadOf(st, w.oldQuiet), "דיון ישן ושקט לא נקרא");
    assert(threadOf(st, w.oldActive) && threadOf(st, w.fresh) && threadOf(st, w.pinned), "פעיל, חדש ונעוץ נקראים");
    assert.strictEqual(threadOf(st, w.oldActive).posts.length, 1, "רק ההודעה העכשווית");
    assert.strictEqual(threadOf(st, w.oldActive).older, true);
    assert.strictEqual(threadOf(st, w.fresh).older, undefined);
    assert.strictEqual(st.spaces.find((s) => s.kind === "chat").older, true);
    assert.strictEqual(st.spaces.find((s) => s.kind === "forum").olderThreads, true);
  },
  "פתיחת דיון עם עבר: כל ההודעות והסימונים מגיעים, והדף מתבקש לצייר": async () => {
    const w = world(), { DB } = site(w.T); await DB.load(ME);
    let redraw = 0; DB.live(() => { redraw++; });
    assert.strictEqual(DB.loadThread(w.oldActive.id), true);
    await until(() => threadOf(DB.build(), w.oldActive).posts.length === 2 && redraw >= 1);
    const st = DB.build(), t = threadOf(st, w.oldActive);
    assert.strictEqual(t.posts.length, 2); assert.strictEqual(t.older, undefined);
    assert.strictEqual(JSON.stringify(Object.keys(t.posts[0].reactions)), JSON.stringify(["👍"]));
    assert(redraw >= 1, "הדף התבקש לצייר");
    assert.strictEqual(DB.loadThread(w.oldActive.id), false, "אין מה לקרוא שוב");
  },
  "קישור לדיון שלא נקרא כלל: נקרא; דיון שלא קיים: מסומן ולא נקרא שוב": async () => {
    const w = world(), { DB, rest } = site(w.T); await DB.load(ME); DB.live(() => {});
    DB.loadThread(w.oldQuiet.id); await until(() => (threadOf(DB.build(), w.oldQuiet) || { posts: [] }).posts.length === 2);
    assert.strictEqual(threadOf(DB.build(), w.oldQuiet).posts.length, 2);
    const ghost = id(); assert.strictEqual(DB.loadThread(ghost), true); await DB.threadLoaded(ghost); await settle();
    const before = rest.stats.requests;
    assert.strictEqual(DB.loadThread(ghost), false); assert.strictEqual(rest.stats.requests, before);
  },
  "צ'אט: הודעות קודמות במנות של 200 עד הסוף": async () => {
    const w = world(), { DB } = site(w.T); await DB.load(ME); DB.live(() => {});
    const chat = () => DB.build().spaces.find((s) => s.kind === "chat");
    assert.strictEqual(chat().messages.length, 1);
    DB.loadOlderChat("lobby"); await until(() => chat().messages.length === 201); assert.strictEqual(chat().messages.length, 201); assert.strictEqual(chat().older, true);
    DB.loadOlderChat("lobby"); await until(() => chat().messages.length === 401); assert.strictEqual(chat().messages.length, 401);
    DB.loadOlderChat("lobby"); await until(() => chat().messages.length === 451); assert.strictEqual(chat().messages.length, 451); assert.strictEqual(chat().older, undefined);
    assert.strictEqual(DB.loadOlderChat("lobby"), false);
  },
  "פורום: דיונים ישנים יותר, כל אחד עם כל הודעותיו": async () => {
    const w = world(), { DB } = site(w.T); await DB.load(ME); DB.live(() => {});
    DB.loadOlderThreads("general"); await until(() => !!threadOf(DB.build(), w.oldQuiet) && !DB.build().spaces.find((s) => s.kind === "forum").olderThreads);
    const st = DB.build();
    assert(threadOf(st, w.oldQuiet) && threadOf(st, w.oldQuiet).posts.length === 2 && !threadOf(st, w.oldQuiet).older);
    assert.strictEqual(st.spaces.find((s) => s.kind === "forum").olderThreads, undefined);
  },
  "חזרה לדף: רק מה שהשתנה, כולל עריכה, הודעה חדשה ומחיקה": async () => {
    const w = world(), { DB, rest } = site(w.T); await DB.load(ME);
    const later = iso(now + 1000), fresh = w.T.posts.find((p) => p.thread_id === w.fresh.id);
    fresh.text = "נערך"; fresh.updated_at = later;
    w.T.posts.push({ id: id(), space_id: FORUM, thread_id: w.fresh.id, author: OTHER, text: "חדש", created_at: later, updated_at: later });
    const gone = w.T.posts.find((p) => p.thread_id === w.oldActive.id && p.created_at > iso(now - 90 * DAY));
    w.T.posts = w.T.posts.filter((p) => p !== gone);
    // the list holds only a fingerprint of the key (update-58.sql), as the database writes it
    w.T.deleted_rows.push({ id: 1, tbl: "posts", h: require("crypto").createHash("sha256").update(gone.id, "utf8").digest("hex"), at: later });
    rest.stats.byTable = {};
    const st = await DB.load(ME);
    assert.strictEqual(rest.stats.byTable.posts !== undefined, true);
    assert(!("rpc:threads_active_since" in rest.stats.byTable), "לא קריאה מלאה");
    const t = threadOf(st, w.fresh);
    assert.strictEqual(JSON.stringify(t.posts.map((p) => p.text)), JSON.stringify(["נערך", "חדש"]));
    assert(!threadOf(st, w.oldActive).posts.some((p) => p.id === gone.id), "ההודעה שנמחקה ירדה");
  },
  "שינוי בהרשאות בזמן שהדף היה בחוץ (access_changes): החזרה קוראת הכול": async () => {
    const w = world(), { DB, rest } = site(w.T); await DB.load(ME);
    w.T.access_changes.push({ id: 1, member_id: ME, at: iso(now + 1000) });
    rest.stats.byTable = {};
    await DB.load(ME);
    assert("rpc:threads_active_since" in rest.stats.byTable, "קריאה מלאה");
  },
  "סימון שנמחק נמצא לפי טביעת האצבע ויורד": async () => {
    const w = world(), { DB } = site(w.T), st = await DB.load(ME);
    const r = w.T.reactions[0], key = r.post_id + "|" + r.member_id + "|" + r.emoji;
    // the reaction is on a message from before the window: read its discussion first, so the page holds it
    DB.live(() => {}); DB.loadThread(w.oldActive.id); await until(() => !!((threadOf(DB.build(), w.oldActive).posts[0] || {}).reactions || {})["👍"]);
    assert(DB.build().threads.find((t) => t.id === w.oldActive.id).posts[0].reactions["👍"], "הסימון על המסך");
    w.T.reactions = []; const later = iso(now + 2000);
    w.T.deleted_rows.push({ id: 9, tbl: "reactions", h: require("crypto").createHash("sha256").update(key, "utf8").digest("hex"), at: later });
    w.T.posts[0].updated_at = later;   // something changed, so the return reads changes at all
    const st2 = await DB.load(ME);
    assert(!st2.threads.find((t) => t.id === w.oldActive.id).posts[0].reactions["👍"], "הסימון ירד");
  },
  "שינוי במה שמותר לראות: קריאה מלאה, לא רק שינויים": async () => {
    const w = world(), { DB, rest } = site(w.T); await DB.load(ME);
    let cb; DB.live((full) => { cb = full; });
    // the hide broadcast is one of the triggers; here the switch is reached through the exported path a test can touch: a sign-out and in
    await DB.signOut().catch(() => {});
    rest.stats.byTable = {};
    await DB.load(ME);
    assert("rpc:threads_active_since" in rest.stats.byTable, "קריאה מלאה");
  },
  "דפדוף לפי ערך: ערכים עם מירכאות, פסיקים וסוגריים, יותר מעמוד אחד, כל שורה פעם אחת": async () => {
    const w = world();
    w.T.categories = Array.from({ length: 2500 }, (_, i) => ({ name: `ת"ג, (${String(i).padStart(4, "0")}) \\ "כ"`, sort: 1 }));
    const { DB } = site(w.T), st = await DB.load(ME);
    assert.strictEqual(st.categories.length, 2500);
    assert.strictEqual(new Set(st.categories).size, 2500);
  },
  "מחיקה בזמן אמת מגיעה כרשומה ברשימת המחיקות: ההודעה יורדת והדף מצייר": async () => {
    const w = world(), { DB, rest } = site(w.T); await DB.load(ME);
    let redraw = 0; DB.live(() => { redraw++; });
    const ear = rest.client.heard.find((h) => h.filter && h.filter.table === "deleted_rows");
    assert(ear && ear.filter.event === "INSERT", "הדף מקשיב לרשימת המחיקות");
    const gone = w.T.posts.find((p) => p.thread_id === w.fresh.id);
    ear.fn({ new: { id: 1, tbl: "posts", h: require("crypto").createHash("sha256").update(gone.id, "utf8").digest("hex") } });
    // wait for the real outcome (the message gone and a redraw asked for), up to 3s: two fixed 30ms waits failed now and then on a busy
    // computer, and stopped a deploy for nothing (the gate, 22.11.2026). The test is as strict as before; only the waiting changed
    // (its only message: the discussion is left with none, and so is no longer shown at all, update-240 / db.js build)
    const postsNow = () => (threadOf(DB.build(), w.fresh) || { posts: [] }).posts;
    const gotIt = () => !postsNow().some((p) => p.id === gone.id) && redraw >= 1;
    for (let t = 0; t < 3000 && !gotIt(); t += 30) await settle();
    assert(!postsNow().some((p) => p.id === gone.id), "ההודעה ירדה");
    assert(redraw >= 1, "הדף התבקש לצייר");
    ear.fn({ new: { id: 2, tbl: "posts", h: "0".repeat(64) } });   // a fingerprint of nothing this page holds: no redraw
    // "nothing happens" has no event to wait for: a wait well past the time the real redraw above took
    const before = redraw; await new Promise((r) => setTimeout(r, 400));
    assert.strictEqual(redraw, before);
  },
  "הזמנה לתגית סגורה שלי בוטלה: קריאה מלאה": async () => {
    const w = world(), { DB, rest } = site(w.T); await DB.load(ME);
    let full = null; DB.live((f) => { full = f; });
    rest.client.heard.find((h) => h.filter && h.filter.table === "deleted_rows").fn({ new: { id: 3, tbl: "tag_access", h: "a".repeat(64), to_member: ME } });
    await until(() => full === true);
    assert.strictEqual(full, true);
  },
  "בלי update-58 (אין updated_at): הדף לא מקשיב לטבלה שאינה קיימת": async () => {
    const w = world(); w.T.posts.forEach((p) => delete p.updated_at);
    const { DB, rest } = site(w.T, 0); await DB.load(ME); DB.live(() => {});
    assert(!rest.client.heard.some((h) => h.filter && h.filter.table === "deleted_rows"));
  },
  "רשת שחוסמת את החיבור החי: אחרי ארבעה כשלים קריאה בקצב קבוע, ניסיון חיבור רק כל כמה דקות, ושורה אחת ביומן": async () => {
    const w = world(), { DB, rest } = site(w.T, 90, 1000); await DB.load(ME);
    rest.client.liveCut = true;
    let reads = 0; DB.live((full) => { if (full) reads++; });
    // after the first four retries (up to 65 seconds of the page's time) the page writes its note and reads at a pace: waited for as it happens
    const noteOf = () => rest.calls.filter((c) => c.table === "client_errors" && /reading every 30s/.test(c.payload.message));
    assert(await until(() => noteOf().length >= 1), "עבר לקריאה בקצב");
    const opened = rest.client.opened, readsThen = reads, t0 = Date.now();
    // at least ten minutes of the page's time (600 ms), and longer when a busy computer delays the timers, until ten reads came
    // (a fixed 600 ms gave 8 on a busy computer, 27.11.2026)
    await until(() => Date.now() - t0 >= 600 && reads - readsThen >= 10, 8000);
    const took = Date.now() - t0;
    assert(reads - readsThen >= 10, "קורא בקצב קבוע: " + (reads - readsThen));
    // a try every 2.5 to 5 minutes (150 ms or more here), counted against the time that really passed: late timers only make tries fewer.
    // Two more for the fourth retry's own try landing just after the count began. Before the change: one every 30 s, 13 in 600 ms
    assert(rest.client.opened - opened <= Math.floor(took / 150) + 2, "לא פותח חיבור כל חצי דקה: " + (rest.client.opened - opened) + " ב-" + took + " ms");
    const note = noteOf();
    assert.strictEqual(note.length, 1, "שורה אחת ביומן");
    assert.strictEqual(note[0].payload.place, "never live · Edge 130 / Windows");
    rest.client.liveCut = false;   // the network lets it through again: the next try connects and the beat stops
    const back = rest.client.opened; await until(() => rest.client.opened > back, 8000);
    // the beat stops: waited for as a state, a quiet stretch of 250 ms with no read (more than 8 beats of 30 s, here 30 ms each), up to 8 s.
    // Not "no read in a fixed 120 ms after a fixed 100 ms": beside three browsers the connection's answer and a read already on its way came
    // late, inside the count (the deploy of 12:33, 27.11.2026). A beat that never stops never leaves 250 ms quiet, and fails as before
    const after = reads; let last = reads, lastAt = Date.now();
    const quiet = await until(() => { if (reads !== last) { last = reads; lastAt = Date.now(); } return Date.now() - lastAt >= 250; }, 8000);
    assert(quiet, "הקצב נעצר כשהחיבור חזר: עוד " + (reads - after) + " קריאות");
  },
  "צ'אט מול העיניים וחיבור חסום: קריאה קלה כל 5 שניות, הודעה חדשה מגיעה במקום, בלי קריאה מלאה": async () => {
    const w = world(), { DB, rest } = site(w.T, 90, 1000, { liveInPlace: true }); const st = await DB.load(ME); DB.remember(st);
    DB.inFront = () => true;
    rest.client.liveCut = true;
    let full = 0, light = 0; DB.live((f) => { if (f) full++; else light++; });
    // into the beat (up to 65 seconds of retries first), waited for as it happens
    await until(() => rest.calls.some((c) => c.table === "client_errors" && /reading every 30s/.test(c.payload.message)));
    const fullThen = full, at = new Date(now + 5000).toISOString();
    w.T.posts.push({ id: id(), space_id: CHAT, thread_id: null, author: OTHER, text: "הגיעה בקריאה קלה", created_at: at, updated_at: at });
    // up to 120 seconds of the page's time, until the light read brings it: about 24 beats, every sixth of them the usual read
    await until(() => light >= 1);   // counted in beats below, not in time
    assert(light >= 1, "נקרא בקריאה קלה");
    assert(full - fullThen <= 5, "קריאות מלאות רק כל שישית: " + (full - fullThen));
    const now2 = DB.current();
    assert.strictEqual(now2, st, "השתנה במקום");
    assert(now2.spaces.find((s) => s.kind === "chat").messages.some((p) => p.text === "הגיעה בקריאה קלה"));
  },
  "יש שינוי? (update-263): חיבור חסום וצ'אט מול העיניים, הודעה חדשה מגיעה במקום, ובפעימה שקטה רק שאלה אחת": async () => {
    const w = world(), { DB, rest } = site(w.T, 90, 1000, { liveInPlace: true, probe: true }); const st = await DB.load(ME); DB.remember(st);
    DB.inFront = () => true;
    rest.client.liveCut = true;
    let full = 0, light = 0; DB.live((f) => { if (f) full++; else light++; });
    await until(() => rest.calls.some((c) => c.table === "client_errors" && /reading every 30s/.test(c.payload.message)));
    const fullThen = full, at = new Date(now + 5000).toISOString();
    w.T.posts.push({ id: id(), space_id: CHAT, thread_id: null, author: OTHER, text: "הגיעה אחרי שאלה אחת", created_at: at, updated_at: at });
    await until(() => light >= 1);
    assert(light >= 1, "נקרא בקריאה קלה");
    assert(full - fullThen <= 5, "קריאות מלאות רק כל שישית: " + (full - fullThen));
    assert(DB.current().spaces.find((s) => s.kind === "chat").messages.some((p) => p.text === "הגיעה אחרי שאלה אחת"), "ההודעה הגיעה");
    // nothing changes now: the beats ask the one question, and read no list of changes (deleted_rows, access_changes) at all
    const b = rest.stats.byTable, del0 = b.deleted_rows || 0, acc0 = b.access_changes || 0, q0 = b["rpc:changes_since"] || 0;
    const asked = () => (rest.stats.byTable["rpc:changes_since"] || 0) > q0 * 1 + 3 * Buffer.byteLength(JSON.stringify(probeRpc.changes_since({ p_from: "" }, w.T)));
    assert(await until(asked, 8000), "הפעימות שואלות ״יש שינוי?״");
    assert.strictEqual(rest.stats.byTable.deleted_rows || 0, del0, "בפעימה שקטה לא נקראת רשימת המחיקות");
    assert.strictEqual(rest.stats.byTable.access_changes || 0, acc0, "בפעימה שקטה לא נקראת רשימת שינויי הגישה");
  },
  // ביצועים ב, 15.12.2026: on staging, a browser that knew its line was blocked failed before the discussion was drawn, and the light beat
  // began only after the slow 30 seconds (some 40 seconds into the visit). Here the page is "not yet in front" at the beat's very start
  // (the first look), and in front from then on: the light read must come before any slow read, and the message with it
  "חיבור חסום שנכשל לפני שהדף מוכן: הפעימה הקלה מתחילה מיד כשהדף מוכן, לא אחרי 30 שניות": async () => {
    const w = world(), { DB, rest } = site(w.T, 90, 1000, { liveInPlace: true, probe: true }); const st = await DB.load(ME); DB.remember(st);
    const seen = []; let mark = -1;
    // the first look is the connection's first failure asking "is a chat in front?" (a chat in front goes to the beat at once, livewait, 15.12.2026);
    // the second is the beat's own very first look, which is the one this test counts from
    let looks = 0;
    DB.inFront = () => { if (++looks === 1) return false; if (mark < 0) { mark = seen.length; return false; } return true; };
    // the message is there from the start: the first read of the beat, whichever it is, brings it
    const at = new Date(now + 5000).toISOString();
    w.T.posts.push({ id: id(), space_id: CHAT, thread_id: null, author: OTHER, text: "הגיעה לפני הקריאה האיטית", created_at: at, updated_at: at });
    rest.client.liveCut = true;
    DB.live((f) => { seen.push(f ? "full" : "light"); });
    await until(() => mark >= 0, 8000);
    assert(await until(() => seen.indexOf("light", mark) >= 0, 8000), "הייתה קריאה קלה");
    const after = seen.slice(mark, seen.indexOf("light", mark));
    assert(!after.includes("full"), "לפני הקריאה הקלה לא הייתה קריאה איטית: " + after.join(","));
    assert(DB.current().spaces.find((s) => s.kind === "chat").messages.some((p) => p.text === "הגיעה לפני הקריאה האיטית"), "ההודעה הגיעה");
  },
  "יש שינוי? (update-263): חיבור חי פועל אבל הודעה נשמטה, והבדיקה של כל דקה מביאה אותה": async () => {
    const w = world(), { DB } = site(w.T, 90, 1000, { liveInPlace: true, probe: true }); const st = await DB.load(ME); DB.remember(st);
    let light = 0; DB.live((f) => { if (!f) light++; });
    const at = new Date(now + 5000).toISOString();
    w.T.posts.push({ id: id(), space_id: CHAT, thread_id: null, author: OTHER, text: "נשמטה ונמצאה", created_at: at, updated_at: at });
    await until(() => light >= 1);
    assert(light >= 1, "הבדיקה רצה");
    assert(DB.current().spaces.find((s) => s.kind === "chat").messages.some((p) => p.text === "נשמטה ונמצאה"));
  },
  "חיבור חי פועל אבל הודעה נשמטה בדרך: קריאת הביטחון של כל דקה מביאה אותה, במקום": async () => {
    const w = world(), { DB } = site(w.T, 90, 1000, { liveInPlace: true }); const st = await DB.load(ME); DB.remember(st);
    let light = 0; DB.live((f) => { if (!f) light++; });
    const at = new Date(now + 5000).toISOString();
    // a message the live connection never delivered
    w.T.posts.push({ id: id(), space_id: CHAT, thread_id: null, author: OTHER, text: "נשמטה בחיבור החי", created_at: at, updated_at: at });
    await until(() => light >= 1);   // the safety read of every minute
    assert(light >= 1, "קריאת הביטחון רצה");
    const now2 = DB.current();
    assert.strictEqual(now2, st, "השתנה במקום");
    assert(now2.spaces.find((s) => s.kind === "chat").messages.some((p) => p.text === "נשמטה בחיבור החי"));
  },
  "החיבור החי מלא (מכסת 200 של התוכנית): קריאה בקצב מיד, בלי ארבעה ניסיונות, וניסיון חיבור רק כל כמה דקות": async () => {
    const w = world(), { DB, rest } = site(w.T, 90, 1000); await DB.load(ME);
    rest.client.liveCut = true; rest.client.liveErr = { message: "Too many connected users" };
    let reads = 0; DB.live((full) => { if (full) reads++; });
    // the switch to reading at a pace comes at once (no four retries first); waited for as it happens, up to 2 s of a busy computer (27.11.2026:
    // the gate now runs beside three browsers, and a fixed 20 ms was not always enough for it to be written)
    const noteOf = () => rest.calls.filter((c) => c.table === "client_errors" && /reading every 30s/.test(c.payload.message));
    for (let t = 0; t < 2000 && !noteOf().length; t += 5) await new Promise((r) => setTimeout(r, 5));
    const note = noteOf();
    assert.strictEqual(note.length, 1, "עבר לקריאה בקצב מיד");
    // three paced reads, waited for as they happen (27.11.2026: a fixed 200 ms gave only 2 when the gate ran beside three browsers)
    // and at least 200 ms (200 seconds of the page's time), so that tries every 30 s would show; the tries counted against the time that passed
    const t0 = Date.now(); await until(() => Date.now() - t0 >= 200 && reads >= 3, 3000);
    const took = Date.now() - t0;
    assert(rest.client.opened <= 1 + Math.floor(took / 150), "לא מנסה שוב ושוב: " + rest.client.opened + " ב-" + took + " ms");
    assert(reads >= 3, "קורא בקצב: " + reads);
  },
  "דף ברקע 3 דקות מחזיר את מקומו בחיבור החי, וחזרה אליו פותחת אותו שוב וקוראת מה שהשתנה": async () => {
    const w = world(), { DB, rest, box, docOn } = site(w.T, 90, 1000); await DB.load(ME);
    let full = 0; DB.live((f) => { if (f) full++; });
    await until(() => rest.client.opened >= 1);
    const opened = rest.client.opened, removed = rest.client.removed || 0;
    box.document.hidden = true; docOn.visibilitychange.forEach((fn) => fn());
    // when it closes, measured, and not looked at after a fixed wait: a timer never comes early, so a close before 3 minutes
    // (180 ms here) is a real fault, and a late one on a busy computer is not
    const hidAt = Date.now();
    assert(await until(() => (rest.client.removed || 0) > removed), "נסגר");
    assert(Date.now() - hidAt >= 170, "לא נסגר לפני 3 דקות: " + (Date.now() - hidAt) + " ms");
    assert.strictEqual(rest.client.removed, removed + 1, "נסגר פעם אחת");
    const fullThen = full;
    box.document.hidden = false; docOn.visibilitychange.forEach((fn) => fn());
    await until(() => rest.client.opened > opened && full > fullThen);
    assert.strictEqual(rest.client.opened, opened + 1, "נפתח שוב");
    assert(full > fullThen, "קרא מה שהשתנה");
  },
  "livePollSeconds 0: בלי קצב קריאה, רק ניסיונות חיבור": async () => {
    const w = world(), { DB, rest } = site(w.T, 90, 1000, { livePollSeconds: 0 }); await DB.load(ME);
    rest.client.liveCut = true;
    let reads = 0; DB.live((full) => { if (full) reads++; });
    await new Promise((r) => setTimeout(r, 90));
    const then = reads, tries0 = rest.client.opened || 0; await new Promise((r) => setTimeout(r, 140));
    // only the tries themselves read: at most one read per connection try in the window, and one more for a try that began just before
    // the count (a poll would read between the tries: 5 or more). Counted against the tries, not the clock: on a busy computer more of the
    // sped-up retries fit in 140ms, and a fixed "at most 2" stopped the gate now and then (22.11.2026)
    const tries = (rest.client.opened || 0) - tries0;
    assert(reads - then <= tries + 1, "רק הניסיון עצמו קורא: " + (reads - then) + " קריאות, " + tries + " ניסיונות");
  },
  "כניסה קטנה (smallSignIn): רק הימים האחרונים ממש, ומונה מהשרת לפי מפתחות הדף": async () => {
    const w = world();
    rpcs.unread_counts = () => [{ k: "t:" + w.oldActive.id, n: 3 }, { k: "s:" + CHAT, n: 2 }, { k: "me", n: 7 }];
    const { DB } = site(w.T, 90, 1, { smallSignIn: 3 }), st = await DB.load(ME);
    delete rpcs.unread_counts;
    // the chat's message of yesterday comes; the discussion's message of 5 days ago does not, until it is opened
    assert(st.spaces.find((s) => s.kind === "chat").messages.some((p) => p.ts > now - 2 * DAY), "אתמול נקרא");
    assert.strictEqual(threadOf(st, w.oldActive), undefined, "דיון שהודעתו מלפני 5 ימים לא נקרא בכניסה");
    assert.deepStrictEqual(Object.assign({}, st.unread.n), { ["t:" + w.oldActive.id]: 3, "s:lobby": 2, me: 7 });
    assert(st.unread.at <= Date.now());
  },
  "קריאה מלאה שחזרה לשרת (אחרי שעה) שומרת את ההיסטוריה הישנה שנקראה; שינוי במה שמותר לראות לא שומר אותה": async () => {
    // 27.11.2026, "P live up": a full read dropped the older chat the member had scrolled into, the side panel lost the message its window
    // began at and threw the reader to the last messages
    const w = world(), { DB, clock } = site(w.T); await DB.load(ME); DB.live(() => {});
    const chat = () => DB.build().spaces.find((s) => s.kind === "chat");
    DB.loadOlderChat("lobby"); await until(() => chat().messages.length === 201);
    DB.loadThread(w.oldActive.id); await until(() => threadOf(DB.build(), w.oldActive).posts.length === 2);
    clock.off = 2 * 3600e3;   // two hours away: the next read is a whole one
    await DB.load(ME);
    assert.strictEqual(chat().messages.length, 201, "הצ'אט הישן נשאר");
    assert.strictEqual(threadOf(DB.build(), w.oldActive).posts.length, 2, "הדיון הישן נשאר שלם");
    assert.strictEqual(threadOf(DB.build(), w.oldActive).older, undefined, "ונחשב שלם");
    // what this member may see changed: everything older goes, and is read again on demand
    w.T.access_changes.push({ id: 7, member_id: ME, at: new Date(Date.now() + clock.off + 1000).toISOString() });
    await DB.load(ME);
    assert.strictEqual(chat().messages.length, 1, "אחרי שינוי הרשאות: רק הימים האחרונים");
    assert.strictEqual(threadOf(DB.build(), w.oldActive).posts.length, 1);
  },
  // report f447fe84 (31.12.2026): "why does only one discussion show": a full read that starts the history anew left the forum's list on the
  // screen with the last days alone
  "רשימת הדיונים שעל המסך נשארת שלמה בקריאה מלאה אחרי שינוי הרשאות": async () => {
    const w = world(), { DB } = site(w.T); await DB.load(ME); DB.live(() => {});
    DB.openList = () => "general";
    await DB.loadOlderThreads("general", true);
    assert(threadOf(DB.build(), w.oldQuiet), "הדיון הישן נקרא");
    w.T.access_changes.push({ id: 1, at: iso(Date.now() + 1000) });
    const t = threadOf(await DB.load(ME), w.oldQuiet);
    assert(t, "הדיון הישן נשאר אחרי הקריאה המלאה");
    assert.strictEqual(t.posts.length, 2, "עם כל ההודעות שלו");
    assert.strictEqual(t.older, undefined);
  },
  "רשימה על המסך נשארת שלמה גם כשלא נכתב דבר בימים האחרונים (דף שקט)": async () => {
    const w = world(); w.T.posts = w.T.posts.filter((p) => p.created_at < iso(now - 4 * DAY));
    const { DB, clock } = site(w.T, 90, 1, { smallSignIn: 3 }); await DB.load(ME); DB.live(() => {});
    DB.openList = () => "general";
    await DB.loadOlderThreads("general", true);
    const had = DB.build().threads.length;
    assert.strictEqual(had, w.T.threads.length, "כל הדיונים");
    clock.off = 2 * 3600000;
    assert.strictEqual((await DB.load(ME)).threads.length, had, "אף דיון לא נעלם");
  },
  "המתג כבוי: הכול נקרא כמו היום, בלי פונקציות שרת חדשות": async () => {
    const w = world(), { DB, rest } = site(w.T, 0), st = await DB.load(ME);
    assert(threadOf(st, w.oldQuiet)); assert.strictEqual(st.spaces.find((s) => s.kind === "chat").messages.length, 451);
    assert(!Object.keys(rest.stats.byTable).some((k) => k.startsWith("rpc:threads") || k.startsWith("rpc:reactions")));
    assert.strictEqual(DB.loadThread(w.oldQuiet.id), false);
  },
};

(async () => {
  let failed = 0;
  for (const name of Object.keys(CASES)) {
    try { await CASES[name](); console.log("עובר  " + name); }
    catch (e) { failed++; console.log("נכשל  " + name + "\n       " + String(e.message).split("\n").slice(0, 3).join(" ")); }
  }
  console.log(failed ? failed + " נכשלו" : "הכול עובר");
  setTimeout(() => process.exit(failed ? 1 : 0), 20);
})();
