// ============================================================================
// לדעת · the link between the site and the database (Supabase)
//
// The site keeps working on one object, `state`, exactly as in the prototype.
// This file fills that object from the database when a member signs in, and
// after every change it writes back only what that member changed. What a member
// may read or write is decided by the database's own rules (schema.sql), so a
// mistake here cannot expose a private forum.
// ============================================================================
(function () {
  "use strict";
  var cfg = window.LADAAT_CONFIG;
  var sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });

  // the two open spaces and the inner circle keep the short names the site uses
  var slugToId = {}, idToSlug = {};
  function spaceKey(row) { return row.slug || (row.fixed ? "inner" : row.id); }
  function spaceDbId(key) { return slugToId[key] || key; }

  var T = function (iso) { return iso ? new Date(iso).getTime() : null; };
  var ISO = function (ms) { return ms ? new Date(ms).toISOString() : null; };
  var AI = "ai";

  // ---------------------------------------------------------------------------
  // reading
  // The tables are read once, at sign-in, into `raw` (table → rows by key). After that, changes
  // by others arrive as single rows (see live) and our own writes are copied in (see sync), so
  // the page is rebuilt from `raw` without asking the database again.
  // ---------------------------------------------------------------------------
  var TABLES = ["profiles", "spaces", "space_members", "threads", "posts", "reactions", "poll_votes", "categories", "events", "event_answers",
    "chavruta", "notifications", "reads", "follows", "credit_balances", "site_texts", "settings", "contacts", "purchases", "ai_usage",
    // recommenders see the applications that name them; the management sees all
    "applications", "app_recommenders"];
  var ADMIN_TABLES = ["invitations", "admin_log", "reports", "ai_guides", "ai_proposals", "ai_ideas"];
  var raw = null, meNow = null, loading = 0, queued = [];

  async function one(q) { var r = await q; if (r.error) throw r.error; return r.data || []; }
  // the database hands out at most 1000 rows per request, so a table is read page by page
  var PAGE = 1000;
  async function all(make) {
    var out = [];
    for (var from = 0; ; from += PAGE) {
      var r = await make().range(from, from + PAGE - 1);
      if (r.error) throw r.error;
      out = out.concat(r.data || []);
      if (!r.data || r.data.length < PAGE) return out;
    }
  }
  function fetchTable(t) {
    if (t === "notifications") return one(sb.from(t).select("*").order("created_at", { ascending: false }).limit(300));
    if (t === "admin_log") return one(sb.from(t).select("*").order("created_at", { ascending: false }).limit(1000));
    var order = t === "posts" ? ["created_at", "id"] : t === "categories" ? ["sort", "name"] : KEYS[t];
    return all(function () { var q = sb.from(t).select("*"); order.forEach(function (k) { q = q.order(k); }); return q; });
  }

  // a row's key: its key columns joined by "|" (a row written without them takes them from `id`)
  function keyOf(table, row, id) {
    var ks = KEYS[table], parts = id != null ? String(id).split("|") : [];
    return ks.map(function (k, i) { return row[k] != null ? String(row[k]) : ks.length === 1 ? String(id) : parts[i]; }).join("|");
  }
  // copy a row into `raw`; an update changes only a row we already have
  function patch(table, row, id, onlyIfThere) {
    if (loading) queued.push([table, row, id, onlyIfThere, false]);
    var m = raw && raw[table]; if (!m) return;
    var k = keyOf(table, row, id), before = m.get(k);
    if (onlyIfThere && !before) return;
    m.set(k, Object.assign({}, before || {}, row));
  }
  function unpatch(table, row, id) {
    if (loading) queued.push([table, row, id, false, true]);
    var m = raw && raw[table]; if (m) m.delete(keyOf(table, row, id));
  }

  async function load(meId) {
    var mine = await one(sb.from("profiles").select("*").eq("id", meId));
    if (!mine.length) return null;
    var names = TABLES.concat(mine[0].is_admin ? ADMIN_TABLES : []);
    loading++; if (loading === 1) queued = [];
    try {
      var lists = await Promise.all(names.map(fetchTable));
      var r = {};
      TABLES.concat(ADMIN_TABLES).forEach(function (t) { r[t] = new Map(); });
      names.forEach(function (t, i) { lists[i].forEach(function (row) { r[t].set(keyOf(t, row), row); }); });
      raw = r; meNow = meId;
    } finally { loading--; }
    // what arrived while the tables were being read goes in again, on top
    if (!loading) { var q = queued; queued = []; q.forEach(function (x) { if (x[4]) unpatch(x[0], x[1], x[2]); else patch(x[0], x[1], x[2], x[3]); }); }
    return build();
  }

  function groupBy(list, k) { var g = {}; list.forEach(function (x) { (g[x[k]] = g[x[k]] || []).push(x); }); return g; }

  // the site's `state`, made from `raw`
  function build() {
    if (!raw || !meNow) return null;
    var meId = meNow, mine = raw.profiles.get(String(meId));
    if (!mine) return null;
    var isAdmin = mine.is_admin;
    var L = function (t) { return Array.from(raw[t].values()); };
    var byTime = function (a, b) { return T(a.created_at) - T(b.created_at) || (String(a.id) < String(b.id) ? -1 : 1); };

    var profiles = L("profiles"), spaces = L("spaces"), threads = L("threads"), posts = L("posts").sort(byTime), reactions = L("reactions"),
      votes = L("poll_votes"), cats = L("categories").sort(function (a, b) { return a.sort - b.sort; }), events = L("events"), chav = L("chavruta"),
      notes = L("notifications").sort(function (a, b) { return byTime(b, a); }), reads = L("reads"), follows = L("follows"), bal = L("credit_balances"),
      texts = L("site_texts"), settings = L("settings"), contacts = L("contacts"), purchases = L("purchases"), usage = L("ai_usage"),
      apps = L("applications");
    var adminRows = [L("invitations"), L("admin_log").sort(byTime), L("reports"), L("ai_guides"), L("ai_proposals"), L("ai_ideas")];
    // rows by what they belong to, so a big site is not searched again for every thread
    var members = groupBy(L("space_members"), "space_id"), answers = groupBy(L("event_answers"), "event_id"), recs = groupBy(L("app_recommenders"), "app_id"),
      threadPosts = groupBy(posts.filter(function (p) { return p.thread_id; }), "thread_id"),
      chatPosts = groupBy(posts.filter(function (p) { return !p.thread_id; }), "space_id");

    slugToId = {}; idToSlug = {};
    spaces.forEach(function (s) { var k = spaceKey(s); if (k !== s.id) { slugToId[k] = s.id; idToSlug[s.id] = k; } });
    var key = function (id) { return idToSlug[id] || id; };

    var st = {
      me: meId, users: [], prefs: {}, spaces: [], threads: [], categories: cats.map(function (c) { return c.name; }),
      events: [], chavruta: [], notes: [], reads: {}, follows: {}, unfollowed: {}, credits: {}, purchases: [], aiUsage: [],
      contacts: [], applications: [], invitations: [], adminLog: [], texts: {}, guides: [], proposals: [], aiIdeas: [],
      outbox: [], aiChats: {}, drafts: {}, toured: {}, tips: {}, noTips: {}, aboutSeen: {}, notesSeen: {}, tagsMoadim: true
    };

    profiles.forEach(function (p) {
      st.users.push({ id: p.id, name: p.name, email: p.email, title: p.title || "", bio: p.bio || "", background: p.background || "",
        photo: p.photo_url || undefined, admin: p.is_admin, inner: p.is_inner, joined: T(p.joined_at) });
      var pr = p.prefs || {};
      st.prefs[p.id] = pr;
      // the per-member conveniences of the site live inside prefs.ui
      var u = pr.ui || {};
      if (u.toured) st.toured[p.id] = true;
      if (u.noTips) st.noTips[p.id] = true;
      if (u.aboutSeen) st.aboutSeen[p.id] = true;
      if (u.tips) st.tips[p.id] = u.tips;
      if (u.notesSeen) st.notesSeen[p.id] = u.notesSeen;
    });

    // reactions and votes, by post
    var reacts = {}, pollv = {};
    reactions.forEach(function (r) { var m = reacts[r.post_id] = reacts[r.post_id] || {}; (m[r.emoji] = m[r.emoji] || []).push(r.member_id); });
    votes.forEach(function (v) { (pollv[v.post_id] = pollv[v.post_id] || []).push(v); });
    var reported = {};
    adminRows[2].forEach(function (r) { (reported[r.post_id] = reported[r.post_id] || []).push(r.member_id); });

    function post(r) {
      var p = { id: r.id, author: r.by_ai ? AI : r.author, text: r.text || "", ts: T(r.created_at), reactions: reacts[r.id] || {} };
      if (r.reply_to) p.replyTo = r.reply_to;
      if (r.quote) p.quote = r.quote;
      if (r.sources && r.sources.length) p.sources = r.sources;
      if (r.files && r.files.length) p.files = r.files;
      if (r.poll) p.poll = { q: r.poll.q, opts: (r.poll.opts || []).map(function (t, i) {
        return { t: t, votes: (pollv[r.id] || []).filter(function (v) { return v.option_no === i; }).map(function (v) { return v.member_id; }) };
      }) };
      if (r.mentions && r.mentions.length) p.mentions = r.mentions;
      if (r.forwarded) p.fwd = r.forwarded;
      if (r.edited_at) p.edited = T(r.edited_at);
      if (r.deleted) { p.deleted = true; p.deletedBy = r.deleted_by; }
      if (r.asked_by) p.askedBy = r.asked_by;
      if (reported[r.id]) p.reports = reported[r.id];
      return p;
    }

    spaces.forEach(function (s) {
      var k = key(s.id);
      var sp = { id: k, kind: s.kind, public: s.is_public, name: s.name || "", owner: s.owner || "", created: T(s.created_at),
        members: (members[s.id] || []).map(function (m) { return m.member_id; }) };
      if (s.fixed) sp.fixed = true;
      if (s.kind === "chat") sp.messages = (chatPosts[s.id] || []).map(post);
      st.spaces.push(sp);
    });
    threads.forEach(function (t) {
      st.threads.push({ id: t.id, spaceId: key(t.space_id), kind: t.kind === "article" ? "article" : undefined, title: t.title,
        abstract: t.abstract || undefined, author: t.author, ts: T(t.created_at), pinned: t.pinned, tags: t.tags || [], views: t.views,
        posts: (threadPosts[t.id] || []).map(post) });
    });

    events.forEach(function (e) {
      var a = answers[e.id] || [];
      var pick = function (k) { return a.filter(function (x) { return x.answer === k; }).map(function (x) { return x.member_id; }); };
      var asked = {}; a.forEach(function (x) { if (x.asked_again) asked[x.member_id] = true; });
      st.events.push({ id: e.id, title: e.title, ts: T(e.starts_at), place: e.place, desc: e.description || "", by: e.created_by,
        going: pick("going"), maybe: pick("maybe"), notGoing: pick("not"), asked: asked, invited: e.invited && e.invited.length ? e.invited : undefined });
    });
    chav.forEach(function (c) { st.chavruta.push({ id: c.id, by: c.created_by, topic: c.topic, when: c.when_text, mode: c.mode, level: c.style, note: c.note || "", ts: T(c.created_at) }); });
    notes.forEach(function (n) {
      var t = n.target || {};
      st.notes.push({ id: n.id, to: n.to_member, kind: n.kind, text: n.text, target: { s: t.s ? key(t.s) : undefined, t: t.t, p: t.p, ev: t.ev }, ts: T(n.created_at), popped: n.popped });
    });
    reads.forEach(function (r) { (st.reads[r.member_id] = st.reads[r.member_id] || {})[r.key.replace(/^s:(.+)$/, function (_, id) { return "s:" + key(id); })] = T(r.read_at); });
    follows.forEach(function (f) { var list = f.following ? st.follows : st.unfollowed; (list[f.member_id] = list[f.member_id] || []).push(f.thread_id); });
    bal.forEach(function (b) { st.credits[b.member_id] = b.balance; });
    purchases.forEach(function (p) { st.purchases.push({ id: p.id, user: p.member_id, amount: p.credits, nis: Number(p.amount_ils), ts: T(p.created_at) }); });
    usage.forEach(function (u) { st.aiUsage.push({ user: u.member_id, kind: u.kind, credits: u.credits, usd: Number(u.cost_usd), provider: u.provider || "claude", ts: T(u.created_at) }); });
    texts.forEach(function (t) { st.texts[t.key] = t.value; });
    settings.forEach(function (s) {
      if (s.key === "billing") st.billing = s.value;
      else if (s.key === "ai") st.aiCfg = s.value;
      else if (s.key === "inner_name") st.innerName = s.value && s.value.name;    });
    contacts.forEach(function (c) { st.contacts.push({ id: c.id, by: c.created_by, type: c.type, subject: c.subject || "", text: c.text, ts: T(c.created_at), status: c.status, handledAt: T(c.handled_at), handledBy: c.handled_by }); });
    apps.forEach(function (a) {
      st.applications.push({ id: a.id, name: a.name, email: a.email, title: a.title || "", bio: a.bio, background: a.background || "", photo: a.photo_url || undefined,
        prefs: a.prefs || {}, status: a.status, ts: T(a.created_at), decidedAt: T(a.decided_at), decidedBy: a.decided_by, inviteId: a.invite_id || undefined,
        recommenders: (recs[a.id] || []).map(function (r) {
          return { id: r.member_id, status: r.status, strengths: r.strengths || undefined, weaknesses: r.weaknesses || undefined, fit: r.fit || undefined, note: r.note || undefined, ts: T(r.answered_at) };
        }) });
    });
    if (isAdmin) {
      adminRows[0].forEach(function (i) { st.invitations.push({ id: i.id, email: i.email, note: i.note || "", by: i.invited_by, status: i.status, appId: i.app_id || undefined, ts: T(i.created_at) }); });
      adminRows[1].forEach(function (l) { st.adminLog.push({ id: l.id, ts: T(l.created_at), by: l.by_member, text: l.text }); });
      adminRows[3].forEach(function (g) { st.guides.push({ id: g.id, scope: g.scope === "all" ? "all" : key(g.scope), text: g.text, learned: g.learned, author: g.author, ts: T(g.created_at) }); });
      adminRows[4].forEach(function (p) { st.proposals.push({ id: p.id, kind: p.kind, scope: p.scope === "all" ? "all" : key(p.scope), text: p.text, reason: p.reason || "", ts: T(p.created_at) }); });
      adminRows[5].forEach(function (i) { st.aiIdeas.push({ id: i.id, text: i.text, reason: i.reason || "", sent: T(i.sent_at), ts: T(i.created_at) }); });
    }

    remember(st);
    return st;
  }

  // ---------------------------------------------------------------------------
  // writing: compare with what was last read or written, and send only changes
  // ---------------------------------------------------------------------------
  var last = {};   // "table|id" → the row as JSON
  function rowsOf(st) {
    var me = st.me, isAdmin = !!(st.users.find(function (u) { return u.id === me; }) || {}).admin;
    var out = [];   // [table, id, row, how]  how: upsert | update | insertOnly
    function add(table, id, row, how) { out.push([table, id, row, how || "upsert"]); }

    // my own profile (and, for the management, the inner circle and the management flags)
    st.users.forEach(function (u) {
      if (u.id !== me && !isAdmin) return;
      var pr = Object.assign({}, st.prefs[u.id] || {});
      if (u.id === me) pr.ui = { toured: !!st.toured[me], noTips: !!st.noTips[me], aboutSeen: !!st.aboutSeen[me], tips: st.tips[me] || {}, notesSeen: st.notesSeen[me] || null };
      var row = { name: u.name, title: u.title || "", bio: u.bio || "", background: u.background || "", photo_url: u.photo || null, prefs: pr };
      if (isAdmin) { row.is_inner = !!u.inner; row.is_admin = !!u.admin; }
      add("profiles", u.id, row, "update");
    });

    st.spaces.forEach(function (s) {
      if (s.public) return;
      var dbId = spaceDbId(s.id);
      if (!s.fixed) add("spaces", dbId, { id: dbId, kind: s.kind, is_public: false, name: s.name || "", owner: s.owner || me, created_at: ISO(s.created) }, s.owner === me ? "upsert" : "skip");
      if (!s.fixed && s.owner === me) s.members.forEach(function (m) { add("space_members", dbId + "|" + m, { space_id: dbId, member_id: m }, "insertOnly"); });
    });

    function postRow(p, s, t) {
      return { id: p.id, space_id: spaceDbId(s), thread_id: t || null, author: p.author === AI ? null : p.author, by_ai: p.author === AI,
        asked_by: p.askedBy || null, text: p.text || "", reply_to: p.replyTo || null, quote: p.quote || null, sources: p.sources || [], files: p.files || [],
        poll: p.poll ? { q: p.poll.q, opts: p.poll.opts.map(function (o) { return o.t; }) } : null, mentions: p.mentions || [], forwarded: p.fwd || null,
        edited_at: ISO(p.edited), deleted: !!p.deleted, deleted_by: p.deletedBy || null, created_at: ISO(p.ts) };
    }
    function postSide(p, s, t) {
      if (p.pending) return;
      // a post in the AI's name is written only by the server (site/functions/ai, update-14.sql)
      var mineP = p.author === me;
      if (mineP || (isAdmin && p.deleted)) add("posts", p.id, postRow(p, s, t), mineP ? "upsert" : "update");
      Object.keys(p.reactions || {}).forEach(function (e) { if ((p.reactions[e] || []).indexOf(me) !== -1) add("reactions", p.id + "|" + me + "|" + e, { post_id: p.id, member_id: me, emoji: e }, "insertOnly"); });
      if (p.poll) p.poll.opts.forEach(function (o, i) { if (o.votes.indexOf(me) !== -1) add("poll_votes", p.id + "|" + me, { post_id: p.id, member_id: me, option_no: i }); });
      if ((p.reports || []).indexOf(me) !== -1) add("reports", p.id + "|" + me, { post_id: p.id, member_id: me }, "insertOnly");
    }
    st.threads.forEach(function (t) {
      var row = { id: t.id, space_id: spaceDbId(t.spaceId), kind: t.kind === "article" ? "article" : "thread", title: t.title, abstract: t.abstract || null,
        author: t.author, pinned: !!t.pinned, tags: t.tags || [], views: t.views || 0, created_at: ISO(t.ts) };
      add("threads", t.id, row, t.author === me ? "upsert" : "update");
      t.posts.forEach(function (p) { postSide(p, t.spaceId, t.id); });
    });
    st.spaces.forEach(function (s) { (s.messages || []).forEach(function (p) { postSide(p, s.id, null); }); });

    st.categories.forEach(function (c, i) { if (isAdmin) add("categories", c, { name: c, sort: i + 1 }); });

    st.events.forEach(function (e) {
      if (e.by === me) add("events", e.id, { id: e.id, title: e.title, starts_at: ISO(e.ts), place: e.place, description: e.desc || "", created_by: e.by, invited: e.invited || null }, "insertOnly");
      var ans = (e.going || []).indexOf(me) !== -1 ? "going" : (e.maybe || []).indexOf(me) !== -1 ? "maybe" : (e.notGoing || []).indexOf(me) !== -1 ? "not" : null;
      if (ans) add("event_answers", e.id + "|" + me, { event_id: e.id, member_id: me, answer: ans, asked_again: !!(e.asked || {})[me] });
    });
    st.chavruta.forEach(function (c) { if (c.by === me) add("chavruta", c.id, { id: c.id, created_by: me, topic: c.topic, when_text: c.when, mode: c.mode, style: c.level || "לפי העניין", note: c.note || "", created_at: ISO(c.ts) }); });

    st.notes.forEach(function (n) {
      var tg = n.target || {}, target = { s: tg.s ? spaceDbId(tg.s) : undefined, t: tg.t || undefined, p: tg.p || undefined, ev: tg.ev || undefined };
      if (n.to === me) add("notifications", n.id, { popped: !!n.popped }, "update");
      else add("notifications", n.id, { id: n.id, to_member: n.to, kind: n.kind, text: n.text, target: target, created_at: ISO(n.ts) }, "insertOnly");
    });
    Object.keys(st.reads[me] || {}).forEach(function (k) {
      var dbk = k.replace(/^s:(.+)$/, function (_, id) { return "s:" + spaceDbId(id); });
      add("reads", me + "|" + dbk, { member_id: me, key: dbk, read_at: ISO(st.reads[me][k]) });
    });
    (st.follows[me] || []).forEach(function (t) { add("follows", me + "|" + t, { member_id: me, thread_id: t, following: true }); });
    (st.unfollowed[me] || []).forEach(function (t) { add("follows", me + "|" + t, { member_id: me, thread_id: t, following: false }); });

    st.contacts.forEach(function (c) {
      if (c.by === me && !isAdmin) add("contacts", c.id, { id: c.id, created_by: me, type: c.type, subject: c.subject || "", text: c.text, created_at: ISO(c.ts) }, "insertOnly");
      else if (isAdmin) add("contacts", c.id, c.by === me ? { id: c.id, created_by: me, type: c.type, subject: c.subject || "", text: c.text, status: c.status, handled_at: ISO(c.handledAt), handled_by: c.handledBy || null, created_at: ISO(c.ts) }
        : { status: c.status, handled_at: ISO(c.handledAt), handled_by: c.handledBy || null }, c.by === me ? "upsert" : "update");
    });

    st.applications.forEach(function (a) {
      if (isAdmin) add("applications", a.id, { status: a.status, decided_at: ISO(a.decidedAt), decided_by: a.decidedBy || null }, "update");
      a.recommenders.forEach(function (r) {
        if (r.id === me && r.status !== "pending") add("app_recommenders", a.id + "|" + me, { status: r.status, strengths: r.strengths || null, weaknesses: r.weaknesses || null, fit: r.fit || null, note: r.note || null, answered_at: ISO(r.ts) }, "update");
      });
    });

    if (isAdmin) {
      st.invitations.forEach(function (i) { add("invitations", i.id, { id: i.id, email: i.email, note: i.note || "", invited_by: i.by, status: i.status, app_id: i.appId || null, created_at: ISO(i.ts) }); });
      st.adminLog.forEach(function (l) { if (!l.id) add("admin_log", "new|" + l.ts + "|" + l.text, { by_member: me, text: l.text, created_at: ISO(l.ts) }, "insertOnly"); });
      Object.keys(st.texts || {}).forEach(function (k) { add("site_texts", k, { key: k, value: st.texts[k] }); });
      if (st.billing) add("settings", "billing", { key: "billing", value: st.billing });
      if (st.aiCfg) add("settings", "ai", { key: "ai", value: st.aiCfg });      add("settings", "inner_name", { key: "inner_name", value: { name: st.innerName || null } });
      st.guides.forEach(function (g) { add("ai_guides", g.id, { id: g.id, scope: g.scope === "all" ? "all" : spaceDbId(g.scope), text: g.text, learned: !!g.learned, author: g.author || null, created_at: ISO(g.ts) }); });
      st.proposals.forEach(function (p) { add("ai_proposals", p.id, { id: p.id, kind: p.kind, scope: p.scope === "all" ? "all" : spaceDbId(p.scope), text: p.text, reason: p.reason || "", created_at: ISO(p.ts) }); });
      st.aiIdeas.forEach(function (i) { add("ai_ideas", i.id, { id: i.id, text: i.text, reason: i.reason || "", sent_at: ISO(i.sent), created_at: ISO(i.ts) }); });
    }
    return out;
  }

  // the key columns of each table, to update or delete one row
  var KEYS = {
    profiles: ["id"], spaces: ["id"], space_members: ["space_id", "member_id"], threads: ["id"], posts: ["id"],
    reactions: ["post_id", "member_id", "emoji"], poll_votes: ["post_id", "member_id"], reports: ["post_id", "member_id"],
    categories: ["name"], events: ["id"], event_answers: ["event_id", "member_id"], chavruta: ["id"], notifications: ["id"],
    reads: ["member_id", "key"], follows: ["member_id", "thread_id"], contacts: ["id"], applications: ["id"], app_recommenders: ["app_id", "member_id"],
    invitations: ["id"], admin_log: ["id"], site_texts: ["key"], settings: ["key"], ai_guides: ["id"], ai_proposals: ["id"], ai_ideas: ["id"],
    credit_balances: ["member_id"], purchases: ["id"], ai_usage: ["id"]
  };
  // rows that disappear from the site are deleted only where that is the meaning (taking back a reaction, removing a tag, ...)
  var DELETABLE = { reactions: 1, poll_votes: 1, categories: 1, chavruta: 1, events: 1, ai_guides: 1, ai_proposals: 1, ai_ideas: 1, invitations: 0 };

  function keyFilter(q, table, row, id) {
    var ks = KEYS[table];
    if (ks.length === 1) return q.eq(ks[0], row[ks[0]] != null ? row[ks[0]] : id);
    var parts = String(id).split("|");
    ks.forEach(function (k, i) { q = q.eq(k, row[k] != null ? row[k] : parts[i]); });
    return q;
  }

  function remember(st) {
    last = {};
    rowsOf(st).forEach(function (x) { last[x[0] + "|" + x[1]] = { row: JSON.stringify(x[2]), how: x[3], table: x[0], id: x[1] }; });
  }

  // a row the database keeps refusing is tried 3 times, then left alone until it changes
  var syncing = null, again = false, fails = {};
  async function sync(st) {
    if (syncing) { again = true; return syncing; }
    syncing = (async function () {
      var now = rowsOf(st), seen = {}, errors = [];
      for (var i = 0; i < now.length; i++) {
        var x = now[i], k = x[0] + "|" + x[1], json = JSON.stringify(x[2]);
        seen[k] = true;
        var before = last[k];
        if (before && before.row === json) continue;
        if (x[3] === "skip") { last[k] = { row: json, how: x[3], table: x[0], id: x[1] }; continue; }
        var r;
        try {
          if (x[3] === "update") r = await keyFilter(sb.from(x[0]).update(x[2]), x[0], x[2], x[1]);
          else if (x[3] === "insertOnly") { if (before) { last[k] = { row: json, how: x[3], table: x[0], id: x[1] }; continue; } r = await sb.from(x[0]).insert(x[2]); }
          else r = await sb.from(x[0]).upsert(x[2]);
          if (r && r.error && !/duplicate key/.test(r.error.message)) throw r.error;
          last[k] = { row: json, how: x[3], table: x[0], id: x[1] };
          patch(x[0], x[2], x[1], x[3] === "update");
        } catch (e) {
          errors.push(x[0] + ": " + e.message);
          if ((fails[k + json] = (fails[k + json] || 0) + 1) >= 3) last[k] = { row: json, how: x[3], table: x[0], id: x[1] };
        }
      }
      // what was taken away
      var gone = Object.keys(last).filter(function (k) { return !seen[k] && DELETABLE[last[k].table]; });
      for (var j = 0; j < gone.length; j++) {
        var g = last[gone[j]], gr = JSON.parse(g.row);
        var del = await keyFilter(sb.from(g.table).delete(), g.table, gr, g.id);
        if (!del.error) { delete last[gone[j]]; unpatch(g.table, gr, g.id); } else errors.push(g.table + ": " + del.error.message);
      }
      if (errors.length && window.LADAAT_DB.onError) window.LADAAT_DB.onError(errors);
    })();
    try { await syncing; } finally { syncing = null; if (again) { again = false; sync(st); } }
  }

  // ---------------------------------------------------------------------------
  // signing in, applying to join, and live updates
  // ---------------------------------------------------------------------------
  async function session() { var r = await sb.auth.getSession(); return r.data && r.data.session; }
  async function signIn(email, password) { return sb.auth.signInWithPassword({ email: email, password: password }); }
  async function signUp(email, password) { return sb.auth.signUp({ email: email, password: password }); }
  async function signOut() { raw = null; meNow = null; if (channel) { sb.removeChannel(channel); channel = null; } return sb.auth.signOut(); }
  async function resetPassword(email) { return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); }
  async function applicationStatus(email) { var r = await sb.rpc("application_status", { applicant_email: email }); return r.data || null; }

  // a new application with its recommenders, in one call: either all of it is saved or none (update-15.sql).
  // The id is made here, because a visitor cannot read the application back.
  async function apply(app) {
    var id = crypto.randomUUID();
    var r = await sb.rpc("apply_to_join", {
      app: { id: id, name: app.name, email: app.email, title: app.title || "", bio: app.bio, background: app.background || "",
        photo_url: app.photo || null, prefs: app.prefs || {}, invite_id: app.inviteId || null },
      recommenders: (app.recommenders || []).map(function (x) { return x.id; }) });
    if (r.error) return r;
    return { data: { id: id } };
  }

  // when anyone else writes, the changed row arrives here and goes into `raw`; the site then rebuilds
  // its page from `raw` (onChange(false)). Everything is read again (onChange(true)) only when the
  // member joins or leaves a private space, after the connection was lost, or after a long time away.
  var channel = null, onLive = null, hiddenAt = 0;
  var LIVE_TABLES = ["posts", "threads", "reactions", "poll_votes", "notifications", "events", "event_answers", "space_members", "spaces", "chavruta"];
  function live(onChange) {
    if (channel) sb.removeChannel(channel);
    onLive = onChange;
    var t, full = false, down = false;
    var poke = function (all) { if (all) full = true; clearTimeout(t); t = setTimeout(function () { var f = full; full = false; onChange(f); }, 300); };
    channel = sb.channel("ladaat");
    LIVE_TABLES.forEach(function (table) {
      channel.on("postgres_changes", { event: "*", schema: "public", table: table }, function (m) {
        var row = m.new && Object.keys(m.new).length ? m.new : null, old = m.old || {};
        if (table === "space_members" && ((row && row.member_id === meNow) || old.member_id === meNow)) return poke(true);
        try { if (m.eventType === "DELETE") unpatch(table, old); else if (row) patch(table, row); poke(false); }
        catch (e) { poke(true); }
      });
    });
    channel.subscribe(function (status) {
      if (status === "SUBSCRIBED") { if (down) poke(true); down = false; }
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") down = true;
    });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (onLive && channel && hiddenAt && Date.now() - hiddenAt > 2 * 60 * 1000) onLive(true);
    hiddenAt = 0;
  });

  // ---------------------------------------------------------------------------
  // files: attachments and photos live in Storage, and a post keeps only the path.
  // Who may add or read a file is decided by the database's rules (update-4.sql):
  //   files:spaces/<space>/<uploader>/<random>   seen by those who see the space
  //   photos:people/<member>/<random>            profile photos, seen by members
  //   photos:join/<random>                       the photo in a join application
  // ---------------------------------------------------------------------------
  var EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/wav": "wav", "audio/webm": "webm" };
  function randomName(type) { return crypto.randomUUID() + "." + (EXT[type] || "bin"); }
  async function put(bucket, path, blob, type) {
    var r = await sb.storage.from(bucket).upload(path, blob, { contentType: type, upsert: false, cacheControl: "3600" });
    if (r.error) throw r.error;
    return path;
  }
  async function myId() { var s = await session(); if (!s) throw new Error("not signed in"); return s.user.id; }
  // an attachment in a forum or chat; returns its path inside the "files" bucket
  async function uploadFile(spaceKey, blob, type) {
    return put("files", "spaces/" + spaceDbId(spaceKey) + "/" + (await myId()) + "/" + randomName(type), blob, type);
  }
  // a profile photo (or, before joining, the application's photo); returns "photos:<path>"
  async function uploadPhoto(blob, forJoin) {
    var path = forJoin ? "join/" + randomName("image/jpeg") : "people/" + (await myId()) + "/" + randomName("image/jpeg");
    return "photos:" + await put("photos", path, blob, "image/jpeg");
  }

  // to show a file the browser gets a signed link that works for an hour; links are asked for together
  var urls = {}, refused = {}, waiting = {}, flushT = null;
  function fileUrlNow(ref) { var c = urls[ref]; return c && c.until > Date.now() ? c.url : null; }
  function fileUrl(ref) {
    var now = fileUrlNow(ref);
    if (now) return Promise.resolve(now);
    if (refused[ref]) return Promise.reject(new Error("no access"));
    if (waiting[ref]) return waiting[ref].p;
    var w = waiting[ref] = {};
    w.p = new Promise(function (ok, no) { w.ok = ok; w.no = no; });
    clearTimeout(flushT); flushT = setTimeout(flush, 30);
    return w.p;
  }
  async function flush() {
    var batch = waiting, byBucket = {};
    waiting = {};
    Object.keys(batch).forEach(function (ref) { var i = ref.indexOf(":"), b = ref.slice(0, i); (byBucket[b] = byBucket[b] || []).push(ref.slice(i + 1)); });
    for (var b in byBucket) {
      var paths = byBucket[b], r;
      try { r = await sb.storage.from(b).createSignedUrls(paths, 3600); } catch (e) { r = { error: e }; }
      paths.forEach(function (p, i) {
        var ref = b + ":" + p, x = r.data && (r.data.find(function (d) { return d.path === p; }) || r.data[i]);
        if (x && x.signedUrl && !x.error) { urls[ref] = { url: x.signedUrl, until: Date.now() + 50 * 60 * 1000 }; batch[ref].ok(x.signedUrl); }
        else { if (!r.error) refused[ref] = true; batch[ref].no(r.error || new Error("no access")); }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // the AI assistant: the server function (site/functions/ai) holds the keys, picks the provider and charges the credits
  // ---------------------------------------------------------------------------
  async function ai(body) {
    // the site's short space names become database ids, which the server checks for privacy
    if (body.spaces) body.spaces = body.spaces.map(spaceDbId);
    if (body.post) body.post = Object.assign({}, body.post, { space: spaceDbId(body.post.space) });
    var r = await sb.functions.invoke("ai", { body: body });
    if (!r.error) return r.data;
    var res = r.error.context, j = {};
    try { j = res && res.json ? await res.json() : {}; } catch (e) {}
    var err = new Error(j.error || "השרת לא ענה"); err.code = j.code;
    throw err;
  }

  // texts from the Otzaria library: the server function (site/functions/sources) cuts them out and keeps them
  async function sources(body) {
    var r = await sb.functions.invoke("sources", { body: body });
    if (!r.error) return r.data;
    var res = r.error.context, j = {};
    try { j = res && res.json ? await res.json() : {}; } catch (e) {}
    var err = new Error(j.error || "הספרייה לא זמינה כרגע"); err.code = j.code;
    throw err;
  }

  window.LADAAT_DB = { client: sb, load: load, build: build, sync: sync, busy: function () { return !!syncing; }, remember: remember, session: session,
    signIn: signIn, signUp: signUp, signOut: signOut, resetPassword: resetPassword, applicationStatus: applicationStatus, apply: apply, live: live, onError: null,
    uploadFile: uploadFile, uploadPhoto: uploadPhoto, fileUrl: fileUrl, fileUrlNow: fileUrlNow, ai: ai, sources: sources };
})();
