// What the save layer of site\db.js sends for actions whose meaning is a removal or a management decision (סריקת-תקלות.md, package א).
// Runs the real db.js against the in-memory database. Run: node site\tools\tests\save-rules.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const { fakeRest } = require("./fake-rest");

const ME = "00000000-0000-4000-8000-000000000001", OTHER = "00000000-0000-4000-8000-000000000002", THIRD = "00000000-0000-4000-8000-000000000003";
const SP = "00000000-0000-4000-8000-0000000000aa", TH = "00000000-0000-4000-8000-0000000000bb", P = "00000000-0000-4000-8000-0000000000cc", EV = "00000000-0000-4000-8000-0000000000dd";
function tables(meAdmin) {
  return {
    profiles: [{ id: ME, name: "א", is_admin: meAdmin, prefs: {} }, { id: OTHER, name: "ב", is_admin: false, prefs: {} }, { id: THIRD, name: "ג", is_admin: false, prefs: {} }],
    spaces: [{ id: SP, slug: "general", kind: "forum", is_public: true, created_at: "2026-01-01T00:00:00Z" }],
    threads: [{ id: TH, space_id: SP, kind: "thread", title: "ת", author: OTHER, tags: [], pinned: false, created_at: "2026-11-01T00:00:00Z", tag_suggest: null }],
    posts: [{ id: P, space_id: SP, thread_id: TH, author: OTHER, text: "x", created_at: "2026-11-01T00:00:00Z" }],
    events: [{ id: EV, title: "שיעור", starts_at: "2026-12-01T00:00:00Z", place: "ב", created_by: OTHER }],
    event_answers: [], reports: [],
  };
}
async function open(T, meAdmin) {
  const rest = fakeRest(T);
  const box = { console, Date, Promise, JSON, Math, Map, Set, Object, Array, String, Number, setTimeout, clearTimeout, crypto: { randomUUID: () => "00000000-0000-4000-8000-0000000000ff" }, location: { origin: "x", pathname: "/" }, document: { addEventListener() {}, hidden: false } };
  box.window = { addEventListener() {}, LADAAT_CONFIG: {}, supabase: { createClient: () => rest.client } };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "db.js"), "utf8"), box);
  const DB = box.window.LADAAT_DB, st = await DB.load(ME);
  DB.remember(st);
  return { DB, st, rest, sent: () => rest.calls.map((c) => c.table + " " + c.how) };
}
const settle = () => new Promise((r) => setTimeout(r, 20));
// waits for what must be sent, up to a ceiling (a busy computer delays timers, 27.11.2026); "nothing sent" still waits the fixed moment
const until = async (ok, ms = 4000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) return false; await new Promise((r) => setTimeout(r, 5)); } return true; };

const CASES = {
  "ביטול תשובה למפגש נמחק במסד": async () => {
    const T = tables(false); T.event_answers.push({ event_id: EV, member_id: ME, answer: "going" });
    const { DB, st, sent } = await open(T, false);
    const e = st.events[0]; e.going = e.going.filter((x) => x !== ME);
    await DB.sync(st); await until(() => sent().includes("event_answers delete"));
    assert(sent().includes("event_answers delete"), sent().join());
  },
  "ההנהלה מוחקת מפגש של חבר אחר: המחיקה נשלחת": async () => {
    const { DB, st, sent } = await open(tables(true), true);
    st.events.splice(0, 1);
    await DB.sync(st); await until(() => sent().includes("events delete"));
    assert(sent().includes("events delete"), sent().join());
  },
  "חבר רגיל: מפגש של אחר לא נשלח ולא נמחק": async () => {
    const { DB, st, sent } = await open(tables(false), false);
    st.events.splice(0, 1);
    await DB.sync(st); await settle();
    assert(!sent().some((x) => x.startsWith("events")), sent().join());
  },
  "חבר מדווח על הודעה: נכתבת שורת דיווח אחת": async () => {
    const { DB, st, sent } = await open(tables(false), false);
    st.threads[0].posts[0].reports = [ME];
    await DB.sync(st); await until(() => sent().includes("reports insert")); await settle();
    assert.strictEqual(sent().filter((x) => x === "reports insert").length, 1, sent().join());
  },
  "ההנהלה סוגרת דיווח: הדיווחים של החברים נמחקים": async () => {
    const T = tables(true); T.reports.push({ post_id: P, member_id: OTHER }, { post_id: P, member_id: THIRD });
    const { DB, st, sent } = await open(T, true);
    assert.strictEqual(st.threads[0].posts[0].reports.length, 2);
    st.threads[0].posts[0].reports = [];
    await DB.sync(st); await until(() => sent().filter((x) => x === "reports delete").length >= 2); await settle();
    assert.strictEqual(sent().filter((x) => x === "reports delete").length, 2, sent().join());
    assert(!sent().includes("reports insert"));
  },
  "הצעת תגיות: ההנהלה שומרת, ונקראת שוב אחרי טעינה": async () => {
    const T = tables(true);
    const a = await open(T, true);
    a.st.threads[0].tagSuggest = { tags: ["הלכה"], by: "ai", reason: "ר" };
    await a.DB.sync(a.st); await until(() => a.rest.calls.some((c) => c.table === "threads" && c.how === "update"));
    const up = a.rest.calls.find((c) => c.table === "threads" && c.how === "update");
    assert(up && up.payload.tag_suggest && up.payload.tag_suggest.tags[0] === "הלכה", JSON.stringify(a.rest.calls));
    T.threads[0].tag_suggest = up.payload.tag_suggest;
    const b = await open(T, true);
    assert.strictEqual(b.st.threads[0].tagSuggest.tags[0], "הלכה");
  },
  "חבר רגיל לא כותב הצעת תגיות": async () => {
    const { DB, st, rest } = await open(tables(false), false);
    st.threads[0].tagSuggest = { tags: ["x"], by: "ai" };
    st.threads[0].views = 7;
    await DB.sync(st); await settle();
    assert(!rest.calls.some((c) => c.payload && "tag_suggest" in c.payload), JSON.stringify(rest.calls));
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
