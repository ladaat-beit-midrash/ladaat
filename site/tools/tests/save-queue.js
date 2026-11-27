// What must never happen to a member's writing, tested on the real site\db.js against an in-memory database, with no network.
// Run: node site\tools\tests\save-queue.js [path to a db.js, for testing a copy]     Exit code 1 if a case fails.
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto"), assert = require("assert");
const DB_FILE = process.argv[2] || path.join(__dirname, "..", "..", "db.js");

const PK = { posts: ["id"], reactions: ["post_id", "member_id", "emoji"], notifications: ["id"], threads: ["id"], profiles: ["id"], spaces: ["id"], reads: ["member_id", "key"] };
const pause = (ms = 40) => new Promise((r) => setTimeout(r, ms));
// waits for a state, not for a fixed time: a busy computer (the gate runs everything at once) delays timers, and a fixed pause raced the quiet try more
const until = async (ok, ms = 3000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) return false; await pause(5); } return true; };

// the server, shared by every tab: `mode` says how it behaves now
function server(tables) {
  return { db: JSON.parse(JSON.stringify(tables)), calls: [], mode: "ok", refuse: {} };
}
const same = (t, a, b) => (PK[t] || ["id"]).every((k) => a[k] === b[k]);

function tab(sv, storage) {
  const query = (table) => {
    let how = "select", payload = null, filters = [], range = null;
    const q = {
      select: () => q, order: () => q, limit: () => q,
      eq: (k, v) => { filters.push([k, v]); return q; },
      range: (a, b) => { range = [a, b]; return q; },
      insert: (p) => { how = "insert"; payload = p; return q; }, upsert: (p) => { how = "upsert"; payload = p; return q; },
      update: (p) => { how = "update"; payload = p; return q; }, delete: () => { how = "delete"; return q; },
      then: (ok, no) => {
        const rows = sv.db[table] = sv.db[table] || [];
        if (how === "select") { let out = rows.filter((x) => filters.every(([k, v]) => x[k] === v)); if (range) out = out.slice(range[0], range[1] + 1); return Promise.resolve({ data: out, error: null, status: 200 }).then(ok, no); }
        sv.calls.push({ table, how, row: payload });
        if (sv.mode === "offline") return Promise.resolve({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 }).then(ok, no);
        if (sv.mode === "throws") return Promise.reject(new Error("network")).then(ok, no);
        if (sv.mode === "error500") return Promise.resolve({ data: null, error: { message: "bad gateway", code: "" }, status: 502 }).then(ok, no);
        // the member's content filter answers with its own page; supabase-js passes the page's text on as the error's message
        if (sv.filter && sv.filter[table]) return Promise.resolve({ data: null, error: { message: '<html><head><title>safepage</title></head><body>https://safepage.etrog.net.il/?url=x/rest/v1/' + table + '&cause=url_dictionary_uu</body></html>', code: "" }, status: 418 }).then(ok, no);
        if (sv.refuse[table]) return Promise.resolve({ data: null, error: { message: "new row violates row-level security policy", code: "42501" }, status: 403 }).then(ok, no);
        let res = { data: [], error: null, status: 201 };
        if (how === "insert") { if (rows.some((x) => same(table, x, payload))) res = { data: null, error: { message: 'duplicate key value violates unique constraint', code: "23505" }, status: 409 }; else rows.push({ ...payload }); }
        else if (how === "upsert") { const at = rows.findIndex((x) => same(table, x, payload)); if (at === -1) rows.push({ ...payload }); else rows[at] = { ...rows[at], ...payload }; }
        else if (how === "update") { rows.filter((x) => filters.every(([k, v]) => x[k] === v)).forEach((x) => Object.assign(x, payload)); res.data = [{ id: 1 }]; }
        else if (how === "delete") sv.db[table] = rows.filter((x) => !filters.every(([k, v]) => x[k] === v));
        if (sv.mode === "lostAnswer") { sv.mode = "ok"; return Promise.resolve({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 }).then(ok, no); }
        return Promise.resolve(res).then(ok, no);
      },
    };
    return q;
  };
  const shortTimer = (fn, ms) => setTimeout(fn, Math.min(ms, 15));   // a retry of 3 seconds runs at once here, and it still has to come from a timer
  const box = { console, Date, Promise, JSON, Math, Map, Object, Array, String, Number, setTimeout: shortTimer, clearTimeout, crypto: { randomUUID: crypto.randomUUID },
    location: { origin: "x", pathname: "/" }, document: { addEventListener() {}, hidden: false }, localStorage: storage };
  const on = {};
  const rpc = (name, args) => {
    if (name !== "poll_tally") sv.calls.push({ table: "rpc:" + name, how: "rpc", row: args });
    // the server's open_thread (update-240), when the test turns it on: the discussion and its first message in one action, both or neither
    if (name === "open_thread" && sv.openThread) {
      if (sv.mode === "offline") return Promise.resolve({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 });
      if (sv.refuse.posts || sv.refuse.threads) return Promise.resolve({ data: null, error: { message: "new row violates row-level security policy", code: "42501" }, status: 403 });
      const T0 = sv.db.threads = sv.db.threads || [], P0 = sv.db.posts = sv.db.posts || [];
      if (!T0.some((x) => x.id === args.t.id)) T0.push({ ...args.t });
      if (!P0.some((x) => x.id === args.p.id)) P0.push({ ...args.p });
      return Promise.resolve({ data: true, error: null, status: 200 });
    }
    return Promise.resolve(sv.mode === "offline" && name !== "poll_tally" ? { data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 } : { data: null, error: null, status: 200 });
  };
  box.window = { addEventListener: (n, f) => { on[n] = f; }, LADAAT_CONFIG: { againMs: sv.againMs || 40 }, supabase: { createClient: () => ({ from: query, rpc, auth: sv.auth || {}, storage: {}, functions: {}, channel: () => ({}), removeChannel() {} }) } };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(DB_FILE, "utf8"), box);
  return { DB: box.window.LADAAT_DB, on };
}
function browserStorage() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }

const ME = "00000000-0000-4000-8000-000000000001", OTHER = "00000000-0000-4000-8000-000000000002", SPACE = "00000000-0000-4000-8000-0000000000aa", THREAD = "00000000-0000-4000-8000-0000000000bb", POST = "00000000-0000-4000-8000-0000000000cc", NEW = "00000000-0000-4000-8000-0000000000dd";
const seed = () => ({
  profiles: [{ id: ME, name: "א", is_admin: false, prefs: {} }, { id: OTHER, name: "ב", is_admin: false, prefs: {} }],
  spaces: [{ id: SPACE, slug: "general", kind: "forum", is_public: true }],
  threads: [{ id: THREAD, space_id: SPACE, kind: "thread", title: "ת", author: OTHER, tags: [], views: 1, pinned: false, created_at: "2026-11-01T00:00:00Z" }],
  posts: [{ id: POST, space_id: SPACE, thread_id: THREAD, author: OTHER, text: "שלום", created_at: "2026-11-01T00:00:00Z" }],
  reactions: [],
});
const write = (st, text = "הודעה חשובה", id = NEW) => { st.threads[0].posts.push({ id, author: ME, text, ts: Date.now(), reactions: {} }); };
const open = async (sv, storage) => { const t = tab(sv, storage); const st = await t.DB.load(ME); t.DB.remember(st); return { ...t, st }; };
const postsOf = (sv, id = NEW) => sv.db.posts.filter((p) => p.id === id);

const CASES = {
  "שתי לשוניות של אותו חבר חולקות תור אחד: כל הודעה מגיעה פעם אחת, ושני התורים מתרוקנים": async () => {
    const sv = server(seed()), storage = browserStorage();
    const one = await open(sv, storage), two = await open(sv, storage);
    sv.mode = "offline";
    write(one.st, "מהלשונית הראשונה", NEW);
    write(two.st, "מהלשונית השנייה", "00000000-0000-4000-8000-0000000000de");
    await one.DB.sync(one.st); await two.DB.sync(two.st);
    sv.mode = "ok"; await pause(150);
    await one.DB.retrySaves(); await two.DB.retrySaves();
    await until(() => postsOf(sv, NEW).length && postsOf(sv, "00000000-0000-4000-8000-0000000000de").length && one.DB.saveState().waiting + two.DB.saveState().waiting === 0);
    assert.strictEqual(postsOf(sv, NEW).length, 1, "הראשונה פעם אחת");
    assert.strictEqual(postsOf(sv, "00000000-0000-4000-8000-0000000000de").length, 1, "השנייה פעם אחת");
    assert.strictEqual(one.DB.saveState().waiting + two.DB.saveState().waiting, 0, "שני התורים ריקים");
    assert.strictEqual(one.DB.saveState().refused.length + two.DB.saveState().refused.length, 0, "בלי סירובים");
  },
  "המסנן של החבר חסם הודעה: מסומנת כחסומה, לא נשלחת שוב לבד, שאר השורות ממשיכות, ואפשר לבטל": async () => {
    const sv = server(seed()); sv.filter = { posts: true };
    const { DB, st } = await open(sv, browserStorage());
    write(st, "מילים שהמסנן לא אוהב"); st.notes.push({ id: "00000000-0000-4000-8000-0000000000ef", to: OTHER, kind: "reply", text: "ה", target: {}, ts: Date.now() });
    await DB.sync(st); await until(() => DB.saveState().filtered.length === 1 && sv.db.notifications.length === 1);
    const s1 = DB.saveState();
    assert.strictEqual(s1.filtered.length, 1, "חסומה");
    assert.strictEqual(s1.filtered[0].text, "מילים שהמסנן לא אוהב");
    assert.strictEqual(s1.filtered[0].thread, THREAD);
    assert.strictEqual(s1.waiting, 0, "לא ממתינה לחיבור");
    assert.strictEqual(s1.refused.length, 0, "לא סירוב של השרת");
    assert.strictEqual(sv.db.notifications.length, 1, "השורה הבאה נשלחה");
    const tries = sv.calls.filter((c) => c.table === "posts").length;
    await pause(150); await DB.sync(st); await pause(60);
    assert.strictEqual(sv.calls.filter((c) => c.table === "posts").length, tries, "לא נשלחת שוב לבד");
    DB.dropSave(s1.filtered[0].k);
    assert.strictEqual(DB.saveState().filtered.length, 0, "בוטלה");
  },
  // Eliyahu, 15-16.11.2026: three discussions with no message in them
  "דיון חדש שההודעה הראשונה שלו נחסמה: ויתור עליה מוחק גם את הדיון, ״לערוך״ משאיר אותו, ודיון ריק לא מוצג לאחרים": async () => {
    const sv = server(seed()); sv.filter = { posts: true };
    const { DB, st } = await open(sv, browserStorage());
    const T1 = "00000000-0000-4000-8000-0000000000e1", P1 = "00000000-0000-4000-8000-0000000000e2";
    st.threads.push({ id: T1, spaceId: "general", title: "מזמור קז", author: ME, ts: Date.now(), tags: [], posts: [{ id: P1, author: ME, text: "מילים שהמסנן לא אוהב", ts: Date.now(), reactions: {} }] });
    await DB.sync(st); await until(() => sv.db.threads.some((t) => t.id === T1) && DB.saveState().filtered.length === 1);
    assert(sv.db.threads.some((t) => t.id === T1), "הדיון נשלח");
    const f = DB.saveState().filtered[0];
    assert.strictEqual(f.thread, T1, "ההודעה הראשונה חסומה");
    DB.dropSave(f.k, true); await pause(30);
    assert(!sv.calls.some((c) => c.table === "rpc:drop_my_empty_thread"), "״לערוך״: הדיון נשאר, ההודעה נכתבת בו שוב");
    // written again in its place, and stopped again: given up this time
    st.threads.find((t) => t.id === T1).posts.push({ id: "00000000-0000-4000-8000-0000000000e5", author: ME, text: "שוב מילים שהמסנן לא אוהב", ts: Date.now(), reactions: {} });
    await DB.sync(st); await until(() => DB.saveState().filtered.length === 1);
    DB.dropSave(DB.saveState().filtered[0].k); await until(() => sv.calls.some((c) => c.table === "rpc:drop_my_empty_thread"));
    const call = sv.calls.find((c) => c.table === "rpc:drop_my_empty_thread");
    assert(call && call.row.t === T1, "ויתור: השרת מתבקש למחוק את הדיון הריק");
    // a discussion with no message, opened by another member more than two minutes ago, is not in the lists; one of mine is
    const sv2 = server(seed());
    sv2.db.threads.push({ id: T1, space_id: SPACE, kind: "thread", title: "ריק", author: OTHER, tags: [], views: 1, pinned: false, created_at: new Date(Date.now() - 3600e3).toISOString() });
    sv2.db.threads.push({ id: "00000000-0000-4000-8000-0000000000e3", space_id: SPACE, kind: "thread", title: "ריק שלי", author: ME, tags: [], views: 1, pinned: false, created_at: new Date(Date.now() - 3600e3).toISOString() });
    sv2.db.threads.push({ id: "00000000-0000-4000-8000-0000000000e4", space_id: SPACE, kind: "thread", title: "רגע נפתח", author: OTHER, tags: [], views: 1, pinned: false, created_at: new Date().toISOString() });
    const two = await open(sv2, browserStorage()), ids = two.st.threads.map((t) => t.id);
    assert(!ids.includes(T1), "דיון ריק של חבר אחר לא מוצג");
    assert(ids.includes("00000000-0000-4000-8000-0000000000e3"), "דיון ריק שלי מוצג לי");
    assert(ids.includes("00000000-0000-4000-8000-0000000000e4"), "דיון שנפתח לפני רגע מוצג (ההודעה הראשונה בדרך)");
    assert(ids.includes(THREAD), "דיון רגיל מוצג");
  },
  // Eliyahu, 15-16.11.2026, on a network that blocks the live connection and drops now and then
  "דיון חדש וההודעה הראשונה שלו נשמרים בפעולה אחת: שניהם או אף אחד, גם בלי רשת באמצע; ובלי הפונקציה בשרת, כמו קודם": async () => {
    const T1 = "00000000-0000-4000-8000-0000000000f1", P1 = "00000000-0000-4000-8000-0000000000f2";
    const opened = (st) => st.threads.push({ id: T1, spaceId: "general", title: "מזמור קז", author: ME, ts: Date.now(), tags: [], posts: [{ id: P1, author: ME, text: "הודו לה׳ כי טוב", ts: Date.now(), reactions: {} }] });
    // with the function: one action, no separate rows
    let sv = server(seed()); sv.openThread = true;
    const both = () => sv.db.threads.some((x) => x.id === T1) && (sv.db.posts || []).some((x) => x.id === P1);
    let t = await open(sv, browserStorage()); opened(t.st); await t.DB.sync(t.st); await until(() => both() && t.DB.saveState().waiting === 0);
    assert.strictEqual(sv.calls.filter((c) => c.table === "rpc:open_thread").length, 1, "פעולה אחת");
    assert(!sv.calls.some((c) => (c.table === "threads" || c.table === "posts") && c.how !== "select"), "בלי שורות נפרדות");
    assert(sv.db.threads.some((x) => x.id === T1) && sv.db.posts.some((x) => x.id === P1), "שניהם נשמרו");
    assert.strictEqual(t.DB.saveState().waiting, 0, "התור ריק");
    // no network in the middle: neither is saved, and both go when it comes back
    sv = server(seed()); sv.openThread = true;
    t = await open(sv, browserStorage()); sv.mode = "offline"; opened(t.st); await t.DB.sync(t.st); await pause(60);
    assert(!sv.db.threads.some((x) => x.id === T1) && !(sv.db.posts || []).some((x) => x.id === P1), "בלי רשת: אף אחד");
    sv.mode = "ok"; await t.DB.retrySaves(); await until(both);
    assert(sv.db.threads.some((x) => x.id === T1) && sv.db.posts.some((x) => x.id === P1), "כשהרשת חוזרת: שניהם");
    // the message refused: the discussion is not saved either
    sv = server(seed()); sv.openThread = true; sv.refuse.posts = true;
    t = await open(sv, browserStorage()); opened(t.st); await t.DB.sync(t.st); await until(() => t.DB.saveState().refused.length >= 1);
    assert(!sv.db.threads.some((x) => x.id === T1), "ההודעה נדחתה: גם הדיון לא נשמר");
    assert(t.DB.saveState().refused.length >= 1, "ונאמר לחבר");
    // without the function on the server (update-240 not installed): one by one, as before
    sv = server(seed());
    t = await open(sv, browserStorage()); opened(t.st); await t.DB.sync(t.st); await until(both);
    assert(sv.db.threads.some((x) => x.id === T1) && sv.db.posts.some((x) => x.id === P1), "בלי הפונקציה: שניהם, בנפרד");
  },
  "ביטול שינוי שתקוע בדרך": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    sv.mode = "offline"; write(st); await DB.sync(st);
    assert.strictEqual(DB.saveState().waiting, 1);
    DB.dropSave();
    assert.strictEqual(DB.saveState().waiting, 0);
    sv.mode = "ok"; await pause(80);
    assert.strictEqual(postsOf(sv).length, 0, "לא נשלח אחרי הביטול");
  },
  "כתיבה ישירה (שלב 2ב): הודעה, סימון וסימון קריאה יוצאים פעם אחת, וההשוואה שאחריהם לא שולחת אותם שוב": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    write(st);
    const p = st.threads[0].posts.find((x) => x.id === NEW);
    assert.strictEqual(DB.write([DB.rows.post(p, st.threads[0].spaceId, THREAD)]), true);
    st.threads[0].posts[0].reactions = { ok: [ME] };
    DB.write([DB.rows.reaction(POST, "ok", true)]);
    const key = "s:" + st.threads[0].spaceId, at = Date.now();
    (st.reads[ME] = st.reads[ME] || {})[key] = at;
    DB.write([DB.rows.read(key, at)]);
    await until(() => ["posts", "reactions", "reads"].every((t) => sv.calls.some((c) => c.table === t)));
    await pause(30);   // and nothing more after them
    const sent = () => ({ posts: sv.calls.filter((c) => c.table === "posts").length, reactions: sv.calls.filter((c) => c.table === "reactions").length, reads: sv.calls.filter((c) => c.table === "reads").length });
    assert.deepStrictEqual(sent(), { posts: 1, reactions: 1, reads: 1 });
    const before = sv.calls.length;
    await DB.sync(st); await pause(60);
    assert.strictEqual(sv.calls.length, before, "ההשוואה המלאה לא מצאה מה לשלוח: " + JSON.stringify(sv.calls.slice(before).map((c) => c.table)));
    // taking the mark back: a delete, once, and the comparison again finds nothing
    st.threads[0].posts[0].reactions = {};
    DB.write([DB.rows.reaction(POST, "ok", false)]); await until(() => sv.calls.some((c) => c.table === "reactions" && c.how === "delete")); await pause(30);
    assert.strictEqual(sv.calls.filter((c) => c.table === "reactions" && c.how === "delete").length, 1);
    const after = sv.calls.length; await DB.sync(st); await pause(60);
    assert.strictEqual(sv.calls.length, after);
    assert.strictEqual(sv.db.reactions.length, 0);
  },
  "כתיבה ישירה לפני שהדף לקח מצב: מסרבת, והדף חוזר להשוואה המלאה": async () => {
    const sv = server(seed()), t = tab(sv, browserStorage()); await t.DB.load(ME);
    assert.strictEqual(t.DB.write([t.DB.rows.read("x", Date.now())]), false);
  },
  "בלי רשת: ההודעה נשלחת לבד כשהרשת חוזרת, גם אחרי הרבה ניסיונות": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    sv.mode = "offline"; write(st);
    for (let i = 0; i < 5; i++) await DB.sync(st);
    await pause();
    assert.strictEqual(postsOf(sv).length, 0);
    assert.strictEqual(DB.saveState().waiting, 1, "מוצגת כממתינה");
    sv.mode = "ok"; await until(() => postsOf(sv).length === 1 && DB.saveState().waiting === 0);
    assert.strictEqual(postsOf(sv).length, 1, "נשלחה בלי שהחבר עשה דבר");
    assert.strictEqual(DB.saveState().waiting, 0);
  },
  "שגיאת רשת שנזרקת ושגיאת שרת 502 נחשבות כניתוק, לא כסירוב": async () => {
    for (const mode of ["throws", "error500"]) {
      const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
      sv.mode = mode; write(st); await DB.sync(st);
      assert.strictEqual(DB.saveState().refused.length, 0, mode);
      assert.strictEqual(DB.saveState().waiting, 1, mode);
      sv.mode = "ok"; await until(() => postsOf(sv).length === 1);
      assert.strictEqual(postsOf(sv).length, 1, mode);
    }
  },
  "סירוב של השרת: לא נזנח, ניסיון שקט אחד ועוד, מסומן קבוע, ושאר השורות ממשיכות": async () => {
    const sv = server(seed()), errs = []; sv.refuse.posts = true; sv.againMs = 400;   // the quiet try more far enough that a slow timer does not overtake the first check
    const { DB, st } = await open(sv, browserStorage());
    DB.onError = (e) => errs.push(e);
    write(st); st.notes.push({ id: "00000000-0000-4000-8000-0000000000ee", to: OTHER, kind: "reply", text: "ה", target: {}, ts: Date.now() });
    await DB.sync(st); await pause(30);
    assert.strictEqual(DB.saveState().refused.length, 0, "הסירוב הראשון לא מוצג: ניסיון שקט נוסף (משה, 23.11)");
    assert.strictEqual(sv.db.notifications.length, 1, "השורה הבאה נשלחה בינתיים");
    assert(await until(() => DB.saveState().refused.length === 1), "אחרי הניסיון השקט: מסומן");
    assert.strictEqual(DB.saveState().refused[0].text, "הודעה חשובה", "החבר רואה מה לא נשמר");
    assert.strictEqual(sv.calls.filter((c) => c.table === "posts").length, 2, "פעם אחת ועוד ניסיון שקט אחד, ולא חוזר על עצמו");
    await pause(200);
    assert.strictEqual(sv.calls.filter((c) => c.table === "posts").length, 2, "ולא עוד");
    assert.strictEqual(sv.db.notifications.length, 1, "השורה הבאה נשלחה");
    assert(errs.length, "דווח לדף");
    assert(DB.build().threads[0].posts.some((p) => p.id === NEW), "עדיין על המסך");
    sv.refuse.posts = false; await DB.retrySaves();
    assert.strictEqual(postsOf(sv).length, 1, "ניסיון חוזר ביד מצליח");
    assert.strictEqual(DB.saveState().refused.length, 0);
  },
  "ויתור על סירוב מוציא מהתור ומהמסך": async () => {
    const sv = server(seed()); sv.refuse.posts = true;
    const { DB, st } = await open(sv, browserStorage());
    write(st); await DB.sync(st); await until(() => DB.saveState().refused.length === 1);   // after the quiet try more
    DB.dropRefused();
    assert.strictEqual(DB.saveState().refused.length, 0);
    const st2 = await DB.load(ME);
    assert(!st2.threads[0].posts.some((p) => p.id === NEW));
  },
  "טעינה מחדש באמצע: ההודעה עדיין על המסך, נשלחת פעם אחת": async () => {
    const sv = server(seed()), storage = browserStorage(), first = await open(sv, storage);
    sv.mode = "offline"; write(first.st); await first.DB.sync(first.st);
    const second = await open(sv, storage);   // אותו דפדפן, אחרי רענון
    assert(second.st.threads[0].posts.some((p) => p.id === NEW), "על המסך בלי שהגיעה למסד");
    assert.strictEqual(postsOf(sv).length, 0);
    sv.mode = "ok"; await second.DB.sync(second.st); await until(() => postsOf(sv).length === 1 && second.DB.saveState().waiting === 0);
    assert.strictEqual(postsOf(sv).length, 1);
    assert.strictEqual(second.DB.saveState().waiting, 0);
  },
  "התשובה אבדה אחרי שהשורה נכתבה: אין כפילות": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    sv.refuse = {}; sv.mode = "lostAnswer"; write(st);
    await DB.sync(st); await until(() => postsOf(sv).length === 1 && DB.saveState().waiting === 0);
    assert.strictEqual(postsOf(sv).length, 1);
    assert.strictEqual(DB.saveState().waiting, 0);
    assert.strictEqual(DB.saveState().refused.length, 0, "מפתח כפול אינו סירוב");
  },
  "הוספה שמזהה שלה כבר קיים נחשבת הצלחה": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    sv.mode = "lostAnswer"; st.threads[0].posts[0].reactions = { ok: [ME] };
    await DB.sync(st); await until(() => sv.db.reactions.length === 1 && DB.saveState().waiting === 0);
    assert.strictEqual(sv.db.reactions.length, 1);
    assert.strictEqual(DB.saveState().refused.length, 0);
  },
  "טעינה מלאה שנזרקה לא מוחקת סימון של החבר": async () => {
    const sv = server(seed()), { DB, st: stale } = await open(sv, browserStorage());
    sv.db.reactions.push({ post_id: POST, member_id: ME, emoji: "ok" });   // סימן בכרטיסייה אחרת
    await DB.load(ME);                                                     // טעינה שהדף זורק (refreshLive)
    sv.calls.length = 0; await DB.sync(stale);
    assert(!sv.calls.some((c) => c.table === "reactions" && c.how === "delete"));
    assert.strictEqual(sv.db.reactions.length, 1);
  },
  "מחיקה שנכשלה ברשת נשלחת שוב": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    st.threads[0].posts[0].reactions = { ok: [ME] }; await DB.sync(st);
    sv.mode = "offline"; st.threads[0].posts[0].reactions = {}; await DB.sync(st);
    assert.strictEqual(sv.db.reactions.length, 1);
    sv.mode = "ok"; await until(() => sv.db.reactions.length === 0);
    assert.strictEqual(sv.db.reactions.length, 0);
  },
  "הסדר נשמר: הודעה לפני ההתראה עליה": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    sv.mode = "offline"; write(st); await DB.sync(st);
    st.notes.push({ id: "00000000-0000-4000-8000-0000000000ef", to: OTHER, kind: "reply", text: "ה", target: {}, ts: Date.now() }); await DB.sync(st);
    sv.calls.length = 0; sv.mode = "ok"; await until(() => DB.saveState().waiting === 0 && sv.calls.some((c) => c.table === "notifications"));
    const order = sv.calls.map((c) => c.table);
    assert(order.indexOf("posts") < order.indexOf("notifications"), order.join());
  },
  "עריכה בזמן ניתוק: נשלח רק הנוסח האחרון, פעם אחת": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    sv.mode = "offline"; write(st, "ראשון"); await DB.sync(st);
    st.threads[0].posts[1].text = "אחרון"; await DB.sync(st);
    assert.strictEqual(DB.saveState().waiting, 1);
    sv.mode = "ok"; await until(() => postsOf(sv).length === 1 && DB.saveState().waiting === 0);
    assert.strictEqual(postsOf(sv).length, 1);
    assert.strictEqual(postsOf(sv)[0].text, "אחרון");
  },
  "שתי כרטיסיות, אותו תור: אין כפילות ושום דבר לא אובד": async () => {
    const sv = server(seed()), storage = browserStorage(), a = await open(sv, storage), b = await open(sv, storage);
    sv.mode = "offline"; write(a.st, "מ-א", NEW); await a.DB.sync(a.st);
    write(b.st, "מ-ב", "00000000-0000-4000-8000-0000000000de"); await b.DB.sync(b.st);
    sv.mode = "ok"; await until(() => postsOf(sv).length && postsOf(sv, "00000000-0000-4000-8000-0000000000de").length && a.DB.saveState().waiting + b.DB.saveState().waiting === 0);
    assert.strictEqual(postsOf(sv).length, 1);
    assert.strictEqual(postsOf(sv, "00000000-0000-4000-8000-0000000000de").length, 1);
    assert.strictEqual(a.DB.saveState().waiting + b.DB.saveState().waiting, 0);
  },
  "האחסון של הדפדפן מלא: התור ממשיך בזיכרון": async () => {
    const sv = server(seed()), s = browserStorage(); s.setItem = () => { throw new Error("QuotaExceededError"); };
    const { DB, st } = await open(sv, s);
    sv.mode = "offline"; write(st); await DB.sync(st);
    assert.strictEqual(DB.saveState().waiting, 1);
    sv.mode = "ok"; await until(() => postsOf(sv).length === 1);
    assert.strictEqual(postsOf(sv).length, 1);
  },
  "הודעה על צ'אט חדש: אחרי השורות שלו, גם אחרי ניתוק, ורק פעם אחת": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    const CHAT = "00000000-0000-4000-8000-0000000000fa";
    sv.mode = "offline";
    st.spaces.push({ id: CHAT, kind: "chat", public: false, name: "", owner: ME, members: [ME, OTHER], created: Date.now(), messages: [], announce: true });
    await DB.sync(st); sv.calls.length = 0;
    sv.mode = "ok"; await until(() => DB.saveState().waiting === 0 && sv.calls.some((c) => c.table === "rpc:chat_opened")); await pause(30);
    const order = sv.calls.map((c) => c.table);
    assert.strictEqual(order.filter((t) => t === "rpc:chat_opened").length, 1, order.join());
    assert(order.lastIndexOf("space_members") < order.indexOf("rpc:chat_opened"), order.join());
    assert.strictEqual(sv.calls.find((c) => c.table === "rpc:chat_opened").row.s, CHAT);
    sv.calls.length = 0; await DB.sync(st);
    assert(!sv.calls.some((c) => c.table === "rpc:chat_opened"));
    assert.strictEqual(DB.saveState().waiting, 0);
  },
  "צ'אט שנפתח בלחיצה על שם: בלי הודעה": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    st.spaces.push({ id: "00000000-0000-4000-8000-0000000000fb", kind: "chat", public: false, name: "", owner: ME, members: [ME, OTHER], created: Date.now(), messages: [] });
    await DB.sync(st);
    assert(!sv.calls.some((c) => c.table === "rpc:chat_opened"));
  },
  "לפני שהדף קיבל נתונים לא נשלח כלום": async () => {
    const sv = server(seed()), t = tab(sv, browserStorage()), st = await t.DB.load(ME);
    sv.calls.length = 0; await t.DB.sync(st);
    assert.strictEqual(sv.calls.length, 0);
  },
  // Yossi 17.11.2026: an expired sign-in, not yet renewed, sent the queue as a visitor; every row was refused and his message went back to the drafts
  "בלי כניסה בתוקף התור מחכה, ונשלח כשהכניסה חוזרת": async () => {
    const sv = server(seed()), { DB, st } = await open(sv, browserStorage());
    let signed = true; const sess = () => Promise.resolve({ data: { session: signed ? { user: { id: ME }, expires_at: Date.now() / 1000 + 3600 } : null }, error: null });
    sv.auth = { getSession: sess, refreshSession: sess };
    const tab2 = await open(sv, browserStorage());
    signed = false;   // the page is open, and the sign-in expired (a night away, the network back before the renewal)
    write(tab2.st); await tab2.DB.sync(tab2.st); await pause(60);
    assert.strictEqual(postsOf(sv).length, 0, "נשלח בלי כניסה");
    assert(tab2.DB.saveState().waiting > 0, "התור לא מחכה");
    assert.strictEqual(tab2.DB.saveState().refused.length, 0);
    signed = true; await tab2.DB.retrySaves(); await until(() => postsOf(sv).length === 1 && tab2.DB.saveState().waiting === 0);
    assert.strictEqual(postsOf(sv).length, 1);
    assert.strictEqual(tab2.DB.saveState().waiting, 0);
  },
};

(async () => {
  let failed = 0;
  for (const name of Object.keys(CASES)) {
    try { await CASES[name](); console.log("עובר  " + name); }
    catch (e) { failed++; console.log("נכשל  " + name + "\n       " + e.message); }
  }
  console.log(failed ? failed + " נכשלו" : "הכול עובר");
  setTimeout(() => process.exit(failed ? 1 : 0), 30);   // retry timers still pending in the tabs that stayed offline
})();
