// Loads demonstration discussions into the STAGING site's open forum and chat (Moshe 26.11.2026: the guest of "מכון חכמת התורה" should
// see a living beit midrash, not test codes). The members are fictional (emails @ladaat-demo.example, no password: no one signs in as
// them), so no word is put in a real member's mouth. Safe to run again: it first removes what it loaded before. api.js refuses the live site.
//   node site\tools\staging\demo-discussions.js <file.json>      (the file: משרד\זמני\הדגמה\דיונים.json)
const fs = require("fs"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const file = process.argv[2];
if (!file) throw new Error("which file?");
const j = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
const q = (s) => (s == null ? "null" : "'" + String(s).replace(/'/g, "''") + "'");
const uuid = (s) => { const h = crypto.createHash("sha1").update("ladaat-demo:" + s).digest("hex"); return h.slice(0, 8) + "-" + h.slice(8, 12) + "-4" + h.slice(13, 16) + "-8" + h.slice(17, 20) + "-" + h.slice(20, 32); };
const NOW = Date.now() - 20 * 60 * 1000;   // nothing later than twenty minutes ago
const at = (ms) => q(new Date(Math.min(ms, NOW)).toISOString());
// Israel time of day: an hour of a given day, days back from today
const ilDay = (daysAgo, hour) => { const d = new Date(Date.now() - daysAgo * 864e5); const ymd = d.toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" }); return Date.parse(ymd + "T" + String(hour).padStart(2, "0") + ":00:00+02:00") + Math.floor(Math.random() * 50) * 60000; };
(async () => {
  const mem = j.members.map((m) => ({ ...m, id: uuid("m:" + m.key), email: m.key + "@ladaat-demo.example" }));
  const byKey = Object.fromEntries(mem.map((m) => [m.key, m]));
  const [{ forum, lobby }] = await sql(STAGING, "select (select id from public.spaces where slug = 'general') forum, (select id from public.spaces where slug = 'lobby') lobby");
  const ids = mem.map((m) => q(m.id)).join(",");
  let s = `begin; set local session_replication_role = replica;
    delete from public.reactions where member_id in (${ids}) or post_id in (select id from public.posts where author in (${ids}));
    delete from public.posts where author in (${ids}) or thread_id in (select id from public.threads where author in (${ids}));
    delete from public.threads where author in (${ids});
    delete from public.profiles where id in (${ids}); delete from auth.identities where user_id in (${ids}); delete from auth.users where id in (${ids});\n`;
  for (const m of mem) {
    s += `insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data) values (${q(m.id)}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${q(m.email)}, now(), now() - interval '40 days', now(), '{}', '{}');
      insert into public.profiles (id, name, email, bio, is_admin, joined_at, prefs) values (${q(m.id)}, ${q(m.name)}, ${q(m.email)}, ${q(m.bio)}, false, now() - interval '40 days', '{"ui":{"toured":true,"noTips":true,"aboutSeen":true}}');\n`;
  }
  let nThreads = 0, nPosts = 0;
  j.threads.forEach((t, ti) => {
    const tid = uuid("t:" + ti), open = ilDay(t.days_ago, 14), pids = t.posts.map((_, i) => uuid("p:" + ti + ":" + i));
    const last = open + Math.max(...t.posts.map((p) => p.hours_after || 0)) * 36e5;
    s += `insert into public.threads (id, space_id, kind, title, author, tags, views, created_at, updated_at) values (${q(tid)}, ${q(forum)}, 'thread', ${q(t.title)}, ${q(byKey[t.posts[0].by].id)}, array[${q(t.tag)}]::text[], ${5 + t.posts.length * 3}, ${at(open)}, ${at(last)});\n`;
    t.posts.forEach((p, i) => {
      const r = p.reply_to != null && p.reply_to !== i ? q(pids[p.reply_to]) : "null";
      s += `insert into public.posts (id, space_id, thread_id, author, text, reply_to, created_at, updated_at, received_at) values (${q(pids[i])}, ${q(forum)}, ${q(tid)}, ${q(byKey[p.by].id)}, ${q(p.text)}, ${r}, ${at(open + (p.hours_after || 0) * 36e5 + i * 60000)}, now(), now());\n`;
      nPosts++;
    });
    nThreads++;
  });
  j.chat.forEach((c, i) => { s += `insert into public.posts (id, space_id, author, text, created_at, updated_at, received_at) values (${q(uuid("c:" + i))}, ${q(lobby)}, ${q(byKey[c.by].id)}, ${q(c.text)}, ${at(ilDay(c.days_ago, c.hour))}, now(), now());\n`; });
  s += "commit;";
  await sql(STAGING, s);
  console.log("נטענו לאתר הבדיקה: " + mem.length + " חברים בדויים, " + nThreads + " דיונים, " + nPosts + " הודעות בפורום ו-" + j.chat.length + " בצ'אט");
})().catch((e) => { console.error("נכשל:", e.message.slice(0, 400)); process.exit(1); });
