// Serves the built page against a fake database that lives in the browser, so saving can be watched offline, refused and reloaded without touching the live site.
// Run: build first (site\build.ps1 writes site\public), then `node site\tools\tests\page-with-fake-db.js`, and open http://127.0.0.1:8793
// In the page: window.fakeDb.mode = "offline" | "ok" | "refuse"; window.fakeDb.rows("posts"); window.fakeDb.channelEvents.
const http = require("http"), fs = require("fs"), path = require("path");
const PUBLIC = path.join(__dirname, "..", "..", "public");

const FAKE = String.raw`
(function () {
  var ME = "00000000-0000-4000-8000-000000000001", OTHER = "00000000-0000-4000-8000-000000000002", SP = "00000000-0000-4000-8000-0000000000aa", TH = "00000000-0000-4000-8000-0000000000bb";
  var saved = null; try { saved = JSON.parse(localStorage.getItem("fake-db")); } catch (e) {}
  var db = saved || {
    profiles: [{ id: ME, name: "משה בדיקה", email: "a@example.com", is_admin: false, is_inner: false, joined_at: "2026-01-01T00:00:00Z", prefs: { ui: { toured: true, noTips: true, aboutSeen: true, aiToured: true } } }, { id: OTHER, name: "ראובן בדיקה", email: "b@example.com", is_admin: false, joined_at: "2026-01-01T00:00:00Z", prefs: {} }],
    spaces: [{ id: SP, slug: "general", kind: "forum", is_public: true, name: "", created_at: "2026-01-01T00:00:00Z" }],
    threads: [{ id: TH, space_id: SP, kind: "thread", title: "דיון לבדיקה", author: OTHER, tags: [], views: 1, pinned: false, created_at: "2026-11-01T00:00:00Z" }],
    posts: [{ id: "00000000-0000-4000-8000-0000000000cc", space_id: SP, thread_id: TH, author: OTHER, text: "הודעה ראשונה", created_at: "2026-11-01T00:00:00Z" }],
    categories: [{ name: "כללי", sort: 1, restricted: false }],
  };
  var persist = function () { localStorage.setItem("fake-db", JSON.stringify(db)); };
  var PK = { reactions: ["post_id", "member_id", "emoji"], reads: ["member_id", "key"], categories: ["name"], settings: ["key"], site_texts: ["key"], follows: ["member_id", "thread_id"] };
  var same = function (t, a, b) { return (PK[t] || ["id"]).every(function (k) { return a[k] !== undefined && a[k] === b[k]; }); };
  window.fakeDb = { mode: "ok", calls: [], channelEvents: [], rows: function (t) { return db[t] || []; } };
  function query(table) {
    var how = "select", payload = null, filters = [], from = 0, to = 1e9, q = {};
    ["select", "order", "limit", "maybeSingle", "single"].forEach(function (n) { q[n] = function () { return q; }; });
    q.eq = function (k, v) { filters.push([k, v]); return q; };
    q.range = function (a, b) { from = a; to = b; return q; };
    q.insert = function (p) { how = "insert"; payload = p; return q; };
    q.upsert = function (p) { how = "upsert"; payload = p; return q; };
    q.update = function (p) { how = "update"; payload = p; return q; };
    q.delete = function () { how = "delete"; return q; };
    q.then = function (ok, no) {
      var rows = db[table] = db[table] || [], res = { data: [], error: null, status: 200 }, m = filters;
      var hit = function (x) { return m.every(function (f) { return x[f[0]] === f[1]; }); };
      if (how === "select") res.data = rows.filter(hit).slice(from, to + 1);
      else {
        window.fakeDb.calls.push([table, how]);
        if (window.fakeDb.mode === "offline" && table !== "client_errors") res = { data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 };
        else if (window.fakeDb.mode === "refuse" && table === "posts") res = { data: null, error: { message: "new row violates row-level security policy", code: "42501" }, status: 403 };
        else {
          if (how === "insert") { if (rows.some(function (x) { return same(table, x, payload); })) res = { data: null, error: { message: "duplicate key value", code: "23505" }, status: 409 }; else rows.push(Object.assign({}, payload)); }
          if (how === "upsert") { var i = rows.findIndex(function (x) { return same(table, x, payload); }); if (i < 0) rows.push(Object.assign({}, payload)); else rows[i] = Object.assign({}, rows[i], payload); }
          if (how === "update") { rows.filter(hit).forEach(function (x) { Object.assign(x, payload); }); res.data = [{ id: 1 }]; }
          if (how === "delete") db[table] = rows.filter(function (x) { return !hit(x); });
          persist();
        }
      }
      return new Promise(function (r) { setTimeout(function () { r(res); }, 5); }).then(ok, no);
    };
    return q;
  }
  var sock = { closers: [], onClose: function (f) { this.closers.push(f); } };
  window.fakeDb.sockClosed = function (code) { sock.closers.forEach(function (f) { f({ code: code }); }); };
  window.supabase = { createClient: function () {
    return { from: query, rpc: function () { return Promise.resolve({ data: null, error: null }); }, realtime: sock,
      auth: { getSession: function () { return Promise.resolve({ data: { session: { user: { id: ME } } } }); }, signOut: function () { return Promise.resolve({}); } },
      storage: { from: function () { return {}; } }, functions: { invoke: function () { return Promise.resolve({ data: null, error: new Error("no") }); } },
      removeChannel: function () {},
      channel: function () {
        var ch = { on: function () { return ch; }, presenceState: function () { return {}; }, send: function () {},
          track: function () { window.fakeDb.channelEvents.push("track"); }, untrack: function () { window.fakeDb.channelEvents.push("untrack"); },
          subscribe: function (cb) { window.fakeDb.fire = cb; window.fakeDb.joins = (window.fakeDb.joins || 0) + 1; setTimeout(function () { cb(window.fakeDb.noJoin ? "CHANNEL_ERROR" : "SUBSCRIBED"); }, 5); return ch; } };
        return ch;
      } };
  } };
})();
`;

http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  if (url === "/") {
    const page = fs.readFileSync(path.join(PUBLIC, "index.html"), "utf8").replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*"><\/script>/, '<script src="fake-supabase.js"></script>');
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end(page);
  }
  if (url === "/fake-supabase.js") { res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" }); return res.end(FAKE); }
  const file = path.join(PUBLIC, url);
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  const type = { ".js": "text/javascript; charset=utf-8", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json" }[path.extname(file)] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": type }); res.end(fs.readFileSync(file));
}).listen(8793, "127.0.0.1", () => console.log("http://127.0.0.1:8793"));
