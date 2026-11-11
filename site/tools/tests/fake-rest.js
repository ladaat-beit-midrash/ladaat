// An in-memory stand-in for the database as the client library sees it: the same chain of calls (from, select, filters, order, range, rpc).
// Enough for the shapes site\db.js uses, including keyset paging (or=(...)) and server functions given as plain JS. It also counts what a page
// downloads, so a test can measure the size of a sign-in. Rules of access (RLS) are not modelled: every row is visible.
//   const rest = fakeRest(tables, { rpcName: (args, tables) => rows })
//   rest.client: what createClient() would return; rest.stats: { requests, bytes }; rest.calls: each write
function fakeRest(tables, rpcs = {}) {
  const stats = { requests: 0, bytes: 0, byTable: {} }, calls = [];
  const db = tables;
  const cmp = (a, b) => (a === b ? 0 : a == null ? -1 : b == null ? 1 : a < b ? -1 : 1);
  const val = (v) => (/^".*"$/.test(v) ? v.slice(1, -1).replace(/\\(.)/g, "$1") : v === "null" ? null : v);
  const test = (row, col, op, v) => {
    const x = row[col] == null ? null : String(row[col]);
    switch (op) {
      case "eq": return x === v; case "neq": return x !== v;
      case "gt": return x !== null && x > v; case "gte": return x !== null && x >= v;
      case "lt": return x !== null && x < v; case "lte": return x !== null && x <= v;
      case "is": return v === null ? row[col] == null : String(row[col]) === v;
      case "in": return v.includes(x);
    }
    throw new Error("fake-rest: unknown operator " + op);
  };
  // PostgREST's or=(a.gt.1,and(b.eq.2,c.gt.3)) as a predicate
  function parseLogic(src, kind) {
    const parts = [], s = src.trim().slice(1, -1);   // the outer parentheses only
    let depth = 0, cur = "", quoted = false, escaped = false;
    for (const ch of s) {
      if (escaped) { cur += ch; escaped = false; continue; }
      if (quoted && ch === "\\") { cur += ch; escaped = true; continue; }
      if (ch === '"') quoted = !quoted;
      if (!quoted && ch === "(") depth++;
      if (!quoted && ch === ")") depth--;
      if (!quoted && ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
    }
    if (cur) parts.push(cur);
    const preds = parts.map((p) => {
      const m = /^(and|or)\((.*)\)$/.exec(p.trim());
      if (m) return parseLogic("(" + m[2] + ")", m[1]);
      const [col, op, ...rest] = p.trim().split(".");
      const v = val(rest.join("."));
      return (row) => test(row, col, op, v);
    });
    return kind === "and" ? (row) => preds.every((f) => f(row)) : (row) => preds.some((f) => f(row));
  }
  const count = (table, data) => { const n = Buffer.byteLength(JSON.stringify(data)); stats.requests++; stats.bytes += n; stats.byTable[table] = (stats.byTable[table] || 0) + n; };

  function query(table, source) {
    let how = "select", payload = null, preds = [], orders = [], from = 0, to = Infinity, single = false;
    const q = {
      select: () => q,
      eq: (c, v) => { preds.push((r) => test(r, c, "eq", String(v))); return q; },
      neq: (c, v) => { preds.push((r) => test(r, c, "neq", String(v))); return q; },
      gt: (c, v) => { preds.push((r) => test(r, c, "gt", String(v))); return q; },
      gte: (c, v) => { preds.push((r) => test(r, c, "gte", String(v))); return q; },
      lt: (c, v) => { preds.push((r) => test(r, c, "lt", String(v))); return q; },
      lte: (c, v) => { preds.push((r) => test(r, c, "lte", String(v))); return q; },
      in: (c, list) => { const s = list.map(String); preds.push((r) => test(r, c, "in", s)); return q; },
      is: (c, v) => { preds.push((r) => test(r, c, "is", v === null ? null : String(v))); return q; },
      or: (s) => { preds.push(parseLogic("(" + s + ")", "or")); return q; },
      order: (c, o = {}) => { orders.push([c, o.ascending === false ? -1 : 1]); return q; },
      limit: (n) => { to = from + n - 1; return q; },
      range: (a, b) => { from = a; to = b; return q; },
      maybeSingle: () => { single = true; return q; }, single: () => { single = true; return q; },
      insert: (p) => { how = "insert"; payload = p; return q; }, upsert: (p) => { how = "upsert"; payload = p; return q; },
      update: (p) => { how = "update"; payload = p; return q; }, delete: () => { how = "delete"; return q; },
      then: (ok, no) => Promise.resolve().then(() => {
        if (how !== "select") { calls.push({ table, how, payload }); return { data: [], error: null, status: 201 }; }
        let rows = (source || db[table] || []).filter((r) => preds.every((f) => f(r)));
        if (orders.length) rows = rows.slice().sort((a, b) => { for (const [c, d] of orders) { const x = cmp(a[c], b[c]); if (x) return x * d; } return 0; });
        rows = rows.slice(from, to === Infinity ? undefined : to + 1);
        const data = single ? rows[0] || null : rows;
        count(table, data);
        return { data, error: null, status: 200 };
      }).then(ok, no),
    };
    return q;
  }
  const client = {
    from: (t) => query(t),
    rpc: (name, args) => {
      if (!rpcs[name]) { stats.requests++; return Object.assign(Promise.resolve({ data: null, error: { message: "no such function", code: "PGRST202" }, status: 404 }), { range: function () { return this; } }); }
      const out = rpcs[name](args || {}, db);
      return Array.isArray(out) ? query("rpc:" + name, out) : Promise.resolve(out).then((data) => { count("rpc:" + name, data); return { data, error: null, status: 200 }; });
    },
    auth: {}, storage: {}, functions: {}, removeChannel() { client.removed = (client.removed || 0) + 1; }, realtime: {},
    // a live channel that connects at once and hears only what a test sends it (client.heard: what the page listens to)
    heard: [],
    channel: () => { const ch = { on: (type, filter, fn) => { client.heard.push({ type, filter, fn }); return ch; }, subscribe: (cb) => { client.opened = (client.opened || 0) + 1; setTimeout(() => cb && cb(client.liveCut ? "CHANNEL_ERROR" : "SUBSCRIBED", client.liveCut ? client.liveErr : undefined), 0); return ch; }, presenceState: () => ({}), track() {}, untrack() {}, send() {} }; return ch; },
  };
  return { client, stats, calls };
}
module.exports = { fakeRest };
