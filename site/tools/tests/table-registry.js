// The table registry in site\db.js (TABLE_DEFS) must give exactly the lists the code used before it, and must know every table the page writes.
// Run: node site\tools\tests\table-registry.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "db.js"), "utf8");
const box = { console, Date, Promise, JSON, Math, Map, Object, Array, String, Number, setTimeout, clearTimeout, crypto: { randomUUID: () => "x" }, location: { origin: "x", pathname: "/" }, document: { addEventListener() {}, hidden: false } };
box.window = { addEventListener() {}, LADAAT_CONFIG: {}, supabase: { createClient: () => ({ from() {}, rpc() {}, auth: {}, storage: {}, functions: {}, channel() {}, removeChannel() {} }) } };
vm.createContext(box);
// the registry is inside the module's closure: read the derived lists by running a copy that hands them out
vm.runInContext(src.replace('window.LADAAT_DB = {', 'window.__lists = { TABLES: TABLES, ADMIN_TABLES: ADMIN_TABLES, OPTIONAL_TABLES: OPTIONAL_TABLES, DELETABLE: DELETABLE, LIVE_TABLES: LIVE_TABLES, KEYS: KEYS, TABLE_DEFS: TABLE_DEFS, rowsOf: rowsOf };\n  window.LADAAT_DB = {'), box);
const L = box.window.__lists, J = (x) => JSON.parse(JSON.stringify(x)), sorted = (a) => a.slice().sort();

// the lists as they were written by hand before the registry (commit 3070e82), with the one deliberate change since:
// update-59 (commit 895a9c4) took space_members and categories off the live connection, for the privacy of married-only content;
// package א made event_answers and reports deletable (taking back an answer, the management closing a report);
// update-98 added margin_notes (the margin notes beside a sentence: optional, live, deletable); update-117 margin_note_likes, the same way
// update-215: a mark on a margin note has its kind, as in the chat, so the key of margin_note_likes has emoji too
// update-261: margin_reply_likes, the marks on a reply (optional, live, deletable)
// update-231: margin_note_replies, the replies on a margin note (optional, live, deletable, keyed by id)
const BEFORE = {
  TABLES: ["profiles", "spaces", "space_members", "threads", "posts", "reactions", "poll_votes", "categories", "events", "event_answers", "chavruta", "notifications", "reads", "follows", "credit_balances", "site_texts", "settings", "contacts", "purchases", "ai_usage", "applications", "app_recommenders", "simchas", "simcha_wishes", "tag_access", "saved_items", "margin_notes", "margin_note_likes", "margin_note_replies", "margin_reply_likes"],
  ADMIN_TABLES: ["invitations", "admin_log", "reports", "ai_guides", "ai_proposals", "ai_ideas", "ai_advice", "client_errors", "bug_marks", "inactive_notes"],
  OPTIONAL: ["simchas", "simcha_wishes", "bug_marks", "tag_access", "saved_items", "inactive_notes", "margin_notes", "margin_note_likes", "margin_note_replies", "margin_reply_likes"],
  DELETABLE: ["reactions", "poll_votes", "categories", "chavruta", "events", "ai_guides", "ai_proposals", "ai_ideas", "simchas", "simcha_wishes", "tag_access", "saved_items", "event_answers", "reports", "margin_notes", "margin_note_likes", "margin_note_replies", "margin_reply_likes"],
  LIVE: ["posts", "threads", "reactions", "poll_votes", "notifications", "events", "event_answers", "space_members", "spaces", "chavruta", "simchas", "simcha_wishes", "profiles", "categories", "site_texts", "settings", "credit_balances", "applications", "app_recommenders", "invitations", "contacts", "purchases", "ai_usage", "tag_access", "reads", "margin_notes", "margin_note_likes", "margin_note_replies", "margin_reply_likes"].filter((t) => t !== "space_members" && t !== "categories"),
  KEYS: { profiles: ["id"], spaces: ["id"], space_members: ["space_id", "member_id"], threads: ["id"], posts: ["id"], reactions: ["post_id", "member_id", "emoji"], poll_votes: ["post_id", "member_id"], reports: ["post_id", "member_id"], categories: ["name"], events: ["id"], event_answers: ["event_id", "member_id"], chavruta: ["id"], notifications: ["id"], reads: ["member_id", "key"], follows: ["member_id", "thread_id"], contacts: ["id"], applications: ["id"], app_recommenders: ["app_id", "member_id"], invitations: ["id"], admin_log: ["id"], site_texts: ["key"], settings: ["key"], ai_guides: ["id"], ai_proposals: ["id"], ai_ideas: ["id"], ai_advice: ["id"], client_errors: ["id"], saved_items: ["member_id", "thread_id", "post_id"], credit_balances: ["member_id"], purchases: ["id"], ai_usage: ["id"], simchas: ["id"], simcha_wishes: ["simcha_id", "member_id"], bug_marks: ["signature"], tag_access: ["tag", "member_id"], inactive_notes: ["id"], margin_notes: ["id"], margin_note_likes: ["note_id", "member_id", "emoji"], margin_note_replies: ["id"], margin_reply_likes: ["reply_id", "member_id", "emoji"] },
};
assert.deepStrictEqual(J(L.TABLES), BEFORE.TABLES, "TABLES, in the same order");
assert.deepStrictEqual(J(L.ADMIN_TABLES), BEFORE.ADMIN_TABLES, "ADMIN_TABLES, in the same order");
assert.deepStrictEqual(sorted(Object.keys(L.OPTIONAL_TABLES)), sorted(BEFORE.OPTIONAL));
assert.deepStrictEqual(sorted(Object.keys(L.DELETABLE)), sorted(BEFORE.DELETABLE));
assert.deepStrictEqual(sorted(J(L.LIVE_TABLES)), sorted(BEFORE.LIVE));
assert.deepStrictEqual(J(L.KEYS), BEFORE.KEYS);

// every table the page writes is described (a call to a server function is not a table)
const src2 = src.match(/function rowsOf[\s\S]*?\n  }\n/)[0];
const written = [...new Set([...src2.matchAll(/add\("([a-z_]+)"/g)].map((m) => m[1]))].filter((t) => t !== "chat_opened");
const unknown = written.filter((t) => !L.TABLE_DEFS[t]);
assert.deepStrictEqual(unknown, [], "tables written but not described: " + unknown.join(", "));
console.log("הרשימה המרכזית זהה לרשימות הקודמות, ומכירה את כל " + written.length + " הטבלאות שהדף כותב");
