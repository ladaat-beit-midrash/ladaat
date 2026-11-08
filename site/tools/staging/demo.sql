-- demo content for the STAGING project only (site/tools/staging): members without passwords, a forum, a chat, and history going back
-- 200 days so the recent-days mode (config recentDays) has something old to read on demand. Safe to run again: it clears its own rows first.
do $$
declare
  m uuid[] := array['00000000-0000-4000-8000-00000000d001','00000000-0000-4000-8000-00000000d002','00000000-0000-4000-8000-00000000d003','00000000-0000-4000-8000-00000000d004']::uuid[];
  names text[] := array['אברהם הדגמה','ברוך הדגמה','גדליה הדגמה','דוד הדגמה'];
  forum uuid := '00000000-0000-4000-8000-00000000e001'; lobby uuid := '00000000-0000-4000-8000-00000000e002';
  t uuid; i int; j int; at timestamptz;
begin
  if current_database() is null then return; end if;
  set local session_replication_role = replica;   -- the site's own triggers (mail, notifications) stay quiet while the demo is written
  -- only the demo's own rows: staging may also hold a copy of the members' data (restore.js --data-only), which stays as it is
  delete from public.reactions where member_id = any(m) or post_id in (select id from public.posts where space_id in (forum, lobby));
  delete from public.posts where space_id in (forum, lobby) or author = any(m);
  delete from public.threads where space_id in (forum, lobby) or author = any(m);
  delete from public.space_members where space_id in (forum, lobby) or member_id = any(m);
  delete from public.spaces where id in (forum, lobby);
  delete from public.profiles where id = any(m); delete from auth.identities where user_id = any(m); delete from auth.users where id = any(m);
  for i in 1..4 loop
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
      values (m[i], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo' || i || '@ladaat.invalid', now(), now(), now(), '{}', '{}');
    insert into public.profiles (id, name, email, is_admin, joined_at, prefs) values (m[i], names[i], 'demo' || i || '@ladaat.invalid', i = 1, now() - interval '300 days', '{"ui":{"toured":true}}');
  end loop;
  insert into public.spaces (id, slug, kind, is_public, name, created_at) values
    -- beside a copy of the real site, whose own forum and chat already hold these addresses, the demo's get addresses of their own
    (forum, case when exists (select 1 from public.spaces where slug = 'general') then 'demo-general' else 'general' end, 'forum', true, '', now() - interval '300 days'),
    (lobby, case when exists (select 1 from public.spaces where slug = 'lobby') then 'demo-lobby' else 'lobby' end, 'chat', true, '', now() - interval '300 days');
  insert into public.categories (name, sort) values ('כללי', 1) on conflict do nothing;
  for i in 0..39 loop
    at := now() - (i * 5) * interval '1 day';
    t := ('00000000-0000-4000-8000-' || lpad(to_hex(4096 + i), 12, '0'))::uuid;
    insert into public.threads (id, space_id, kind, title, author, tags, created_at) values (t, forum, 'thread', 'דיון הדגמה ' || (i + 1), m[1 + i % 4], '{כללי}', at);
    for j in 0..4 loop
      insert into public.posts (id, space_id, thread_id, author, text, created_at)
        values (gen_random_uuid(), forum, t, m[1 + (i + j) % 4], 'הודעת הדגמה ' || (j + 1) || ' בדיון ' || (i + 1), at + j * interval '6 hours');
    end loop;
  end loop;
  for i in 0..299 loop
    insert into public.posts (id, space_id, author, text, created_at) values (gen_random_uuid(), lobby, m[1 + i % 4], 'שיחת הדגמה ' || (i + 1), now() - (i * 16) * interval '1 hour');
  end loop;
  insert into public.reactions (post_id, member_id, emoji) select p.id, m[2], '👍' from public.posts p where p.author = m[1] limit 50;
end $$;
