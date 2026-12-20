-- לדעת · update 290: חבר בצפייה בלבד (profiles.read_only) לא כותב דרך גשר המייל (אבטחה ופרטיות, סקירה 20.12.2026)
-- הבאג: guard_read_only (update-275) מדלג כשאין auth.uid(), כלומר כשהשרת קורא, ושלוש פונקציות הגשר רצות כ-service_role. לכן חבר בצפייה בלבד שהגשר שלו דולק
-- יכול היה לכתוב הודעה (bridge_post, 284), סימון מתשובה (bridge_react_in, 285) או סימון מקישור (bridge_mark_link, 286) דרך המייל.
-- התיקון: בכל שלוש, אם החבר read_only (ובדיקת removed_at, שהייתה חסרה ב-bridge_post), מסרבים בלי לכתוב הודעה או סימון. נרשמת רק שורת סירוב ביומן הגשר, כמו כל סירוב.
-- אותן חתימות ואותן הרשאות (service_role בלבד). ההגדרות נלקחו מ-284, 285, 286 (העדכונים האחרונים שהגדירו אותן), והשינוי רק הוספת התנאי.
-- אין טבלה, עמודה או הרשאה חדשה. אפשר להריץ פעמיים. ביטול: update-290-revert.sql (מחזיר את ההגדרות של 284, 285, 286).
-- privacy-test: site/tools/staging/bridge-read-only-test.js (באתר הניסיון)
-- married-trace: אין.

create or replace function public.bridge_post(key text, tok text, from_addr text, msg text, body text, dry boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare tk bridge_tokens; pr profiles; txt text := left(btrim(coalesce(body, '')), 4000); why text; new_id uuid; tagged uuid[]; th_title text; sp_name text; ai_tag boolean;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if not dry then
    insert into bridge_seen (msg) values (left(msg, 300)) on conflict do nothing;
    if not found then return jsonb_build_object('ok', false, 'reason', 'dup'); end if;
  elsif exists (select 1 from bridge_seen where bridge_seen.msg = left(bridge_post.msg, 300)) then
    return jsonb_build_object('ok', false, 'reason', 'dup');
  end if;

  select * into tk from bridge_tokens where token = tok;
  if not found then why := 'הכתובת לא מוכרת';
  else
    select * into pr from profiles where id = tk.member_id;
    -- update-290: a member removed or in view-only mode (profiles.read_only) writes nothing by mail; guard_read_only skips when there is no auth.uid(), as here
    if pr.id is null or pr.removed_at is not null then why := 'החבר לא נמצא';
    elsif pr.read_only then why := 'החבר בצפייה בלבד';
    elsif not tk.active or not exists (select 1 from mail_bridge b where b.member_id = tk.member_id and b.enabled) then why := 'הגשר כבוי';
    elsif exists (select 1 from auth.users u where u.id = tk.member_id and u.banned_until > now()) then why := 'החבר חסום';
    elsif lower(btrim(from_addr)) is distinct from lower(pr.email) then why := 'השולח אינו כתובת החבר';
    elsif not public.bridge_sees(tk.member_id, tk.space_id) then why := 'החבר כבר לא במרחב';
    elsif tk.thread_id is not null and not exists (select 1 from threads t where t.id = tk.thread_id and t.space_id = tk.space_id and t.deleted_at is null) then why := 'השרשור נמחק';
    elsif tk.thread_id is not null and not public.thread_open_to(tk.thread_id, tk.member_id) then why := 'תגית סגורה';
    elsif txt = '' then why := 'הודעה ריקה';
    elsif (select count(*) from posts where author = tk.member_id and via_mail and created_at > now() - interval '1 hour') >= 10
       or (select count(*) from posts where author = tk.member_id and via_mail and created_at > now() - interval '1 day') >= 40 then why := 'יותר מדי הודעות';
    end if;
  end if;

  if why is not null then
    if not dry then
      insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', tk.member_id, tk.space_id, why, left(from_addr, 120));
    end if;
    return jsonb_build_object('ok', false, 'reason', why);
  end if;
  if not dry then
    insert into posts (space_id, thread_id, author, text, via_mail) values (tk.space_id, tk.thread_id, tk.member_id, txt, true) returning id into new_id;
    -- update-159: the members tagged in the mail ("@name"), as a message written on the site: mentions, and their tag notice (the trigger on
    -- posts runs without a signed-in member here, so it does not send it). Only members who see the place and the discussion, not the writer
    select coalesce(array_agg(p.id), '{}') into tagged from profiles p
     where p.removed_at is null and p.id <> tk.member_id and length(btrim(p.name)) >= 2
       -- ״@שם״ בכל מקום, או שם מלא (שתי מילים לפחות) בשורת הפתיחה של המייל, כמו ״שלום לחכם יואל רוטנברג״: במייל אנשים פונים בשם בלי @
       and (position('@' || btrim(p.name) in txt) > 0
            or (position(' ' in btrim(p.name)) > 0 and position(btrim(p.name) in left(txt, 160)) > 0))
       and public.bridge_sees(p.id, tk.space_id) and (tk.thread_id is null or public.thread_open_to(tk.thread_id, p.id));
    if array_length(tagged, 1) > 0 then
      update posts set mentions = tagged where id = new_id;
      select name into sp_name from spaces where id = tk.space_id;
      if tk.thread_id is not null then select title into th_title from threads where id = tk.thread_id; end if;
      insert into notifications (to_member, kind, text, target, from_member)
      select m, 'tag', pr.name || ' תייג אותך ' || public.note_place(th_title, sp_name, 'בשיחה פרטית'),
             jsonb_strip_nulls(jsonb_build_object('s', tk.space_id, 't', tk.thread_id, 'p', new_id)), tk.member_id
        from unnest(tagged) m join profiles q on q.id = m where coalesce(q.prefs->>'tagMail', 'true') <> 'false';
    end if;
    -- the AI representative tagged in the mail (the full name, "@נציג" or "@AI"): the mail bridge asks site/functions/ai to answer (bridge_ai)
    ai_tag := txt ~* '@(נציג|ai)([^A-Za-zא-ת]|$)';
    -- the thread's followers hear about it, except the writer and whoever can no longer see the thread
    if tk.thread_id is not null then
      insert into notifications (to_member, kind, text, target, from_member)
      select f.member_id, 'follow', pr.name || ' כתב בדיון שאתה עוקב אחריו: "' || t.title || '"',
             jsonb_build_object('s', tk.space_id, 't', tk.thread_id, 'p', new_id), tk.member_id
        from follows f join threads t on t.id = f.thread_id
       where f.thread_id = tk.thread_id and f.following and f.member_id <> tk.member_id and not (f.member_id = any (coalesce(tagged, '{}')))
         and public.bridge_sees(f.member_id, tk.space_id) and public.thread_open_to(tk.thread_id, f.member_id);
    end if;
    -- update-284: the Message-ID of the member's own mail is kept with the post it became, so a mark on that post can come back to him as an emoji reaction
    -- on the mail he wrote. Only a real Message-ID (one id in angle brackets); anything else is not kept. A failure here never stops the post.
    begin
      if btrim(coalesce(msg, '')) ~ '^<[^<>[:space:]]{1,250}@[^<>[:space:]]{1,250}>$' then
        insert into bridge_own_mails (post_id, msgid, member_id) values (new_id, btrim(msg), tk.member_id) on conflict do nothing;
      end if;
    exception when others then null;
    end;
    update bridge_tokens set last_used_at = now() where token = tok;
    insert into bridge_events (kind, member_id, space_id, reason, who) values ('posted', tk.member_id, tk.space_id, null, left(from_addr, 120));
    delete from bridge_events where id < (select max(id) - 500 from bridge_events);
    delete from bridge_seen where at < now() - interval '60 days';
  end if;
  return jsonb_build_object('ok', true, 'member', tk.member_id, 'space', tk.space_id, 'thread', tk.thread_id, 'post', new_id, 'ai', coalesce(ai_tag, false));
end $$;

create or replace function public.bridge_react_in(key text, msg text, from_addr text, irt text, emoji text, dry boolean default false, via text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare bm bridge_mails; pr profiles; po posts; why text; em text := coalesce(emoji, ''); old_claims text; made int;
  pfx text := case when via = 'reply' then 'סימון מתשובה' else 'סימון' end;   -- the label in the bridge log
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  select * into bm from bridge_mails where bridge_mails.msgid = left(coalesce(irt, ''), 300);
  -- an emoji-only reply that answers no bridge mail that is kept: nothing is written, not even "seen", so the caller can post it as a plain reply
  if bm.msgid is null and via = 'reply' then return jsonb_build_object('ok', false, 'reason', 'not a bridge mail'); end if;
  if not dry then
    insert into bridge_seen (msg) values (left(msg, 300)) on conflict do nothing;
    if not found then return jsonb_build_object('ok', false, 'reason', 'dup'); end if;
  elsif exists (select 1 from bridge_seen where bridge_seen.msg = left(bridge_react_in.msg, 300)) then
    return jsonb_build_object('ok', false, 'reason', 'dup');
  end if;

  if bm.msgid is null then return jsonb_build_object('ok', false, 'reason', 'not a bridge mail'); end if;   -- no log: it may be a reply to any other mail
  select * into pr from profiles where id = bm.member_id;
  -- the last post of that mail that can still be marked
  select p.* into po from posts p where p.id = any(bm.post_ids) and not p.deleted and p.hidden_at is null and p.author is distinct from bm.member_id
   order by p.created_at desc limit 1;

  if pr.id is null or pr.removed_at is not null then why := 'החבר לא נמצא';
  elsif pr.read_only then why := 'החבר בצפייה בלבד';   -- update-290: guard_read_only skips when there is no auth.uid()
  elsif exists (select 1 from auth.users u where u.id = pr.id and u.banned_until > now()) then why := 'החבר חסום';
  elsif lower(btrim(from_addr)) is distinct from lower(btrim(pr.email)) then why := 'השולח אינו כתובת החבר';
  elsif not exists (select 1 from mail_bridge b where b.member_id = pr.id and b.enabled) then why := 'הגשר כבוי';
  elsif po.id is null then why := 'ההודעה כבר לא קיימת';
  elsif not public.bridge_sees(pr.id, po.space_id) or not public.member_sees_space(pr.id, po.space_id) then why := 'החבר כבר לא במרחב';
  elsif po.thread_id is not null and not public.thread_open_to(po.thread_id, pr.id) then why := 'תגית סגורה';
  elsif em not in ('👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝') then why := 'הסימון לא קיים באתר';
  elsif (select count(*) from bridge_events e where e.member_id = pr.id and (e.kind = 'posted' and e.reason like 'סימון %') and e.at > now() - interval '1 hour') >= 30 then why := 'יותר מדי סימונים';
  elsif exists (select 1 from reactions r where r.post_id = po.id and r.member_id = pr.id and r.emoji = em) then why := 'כבר מסומן';
  end if;

  if why is not null then
    if not dry then
      insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', pr.id, bm.space_id, left(pfx || ': ' || why, 80), left(from_addr, 120));
    end if;
    return jsonb_build_object('ok', false, 'reason', why);
  end if;
  if dry then return jsonb_build_object('ok', true, 'dry', true, 'member', pr.id, 'post', po.id); end if;

  -- written as the member, so the site's own triggers run as for a mark made on the site; then the identity goes back
  old_claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pr.id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', pr.id::text, true);
  begin
    insert into reactions (post_id, member_id, emoji) values (po.id, pr.id, em) on conflict do nothing;
    get diagnostics made = row_count;
  exception when others then
    perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
    perform set_config('request.jwt.claim.sub', '', true);
    insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', pr.id, bm.space_id, left(pfx || ' לא נכתב: ' || sqlerrm, 80), left(from_addr, 120));
    return jsonb_build_object('ok', false, 'reason', left(sqlerrm, 120));
  end;
  perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  perform set_config('request.jwt.claim.sub', '', true);
  if made = 0 then return jsonb_build_object('ok', false, 'reason', 'כבר מסומן'); end if;

  -- the mark came from this member: he is never sent a mail about it (bridge_react_claim skips the reactor's own address), and the others get it as any mark
  insert into bridge_events (kind, member_id, space_id, reason, who) values ('posted', pr.id, bm.space_id, pfx || ' ' || em, left(from_addr, 120));
  delete from bridge_events where id < (select max(id) - 500 from bridge_events);
  delete from bridge_seen where at < now() - interval '60 days';
  return jsonb_build_object('ok', true, 'member', pr.id, 'post', po.id, 'emoji', em);
end $$;

create or replace function public.bridge_mark_link(m_id uuid, p_id uuid, em_in text, dry boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pr profiles; po posts; why text; em text := coalesce(em_in, ''); old_claims text; made int;
begin
  select * into pr from profiles where id = m_id;
  select * into po from posts where id = p_id;
  if pr.id is null or po.id is null then return jsonb_build_object('ok', false, 'reason', 'unknown'); end if;   -- no log: a token for something that is gone

  if pr.removed_at is not null then why := 'החבר לא נמצא';
  elsif pr.read_only then why := 'החבר בצפייה בלבד';   -- update-290: guard_read_only skips when there is no auth.uid()
  elsif exists (select 1 from auth.users u where u.id = pr.id and u.banned_until > now()) then why := 'החבר חסום';
  -- the post must have gone to this member in a bridge mail that is still kept (60 days): the link opens nothing else
  elsif not exists (select 1 from bridge_mails b where b.member_id = pr.id and po.id = any(b.post_ids) and b.sent_at > now() - interval '60 days') then why := 'ההודעה לא נשלחה לחבר במייל גשר';
  elsif not exists (select 1 from mail_bridge b where b.member_id = pr.id and b.enabled) then why := 'הגשר כבוי';
  elsif po.deleted or po.hidden_at is not null then why := 'ההודעה כבר לא קיימת';
  elsif po.author is not distinct from pr.id then why := 'הודעה של החבר עצמו';
  elsif not public.bridge_sees(pr.id, po.space_id) or not public.member_sees_space(pr.id, po.space_id) then why := 'החבר כבר לא במרחב';
  elsif po.thread_id is not null and not public.thread_open_to(po.thread_id, pr.id) then why := 'תגית סגורה';
  elsif em not in ('👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝') then why := 'הסימון לא קיים באתר';
  elsif public.is_quiet() then why := 'שבת וחג';   -- the bridge is silent on Shabbat and Yom Tov: a link opened then writes nothing
  elsif exists (select 1 from reactions r where r.post_id = po.id and r.member_id = pr.id and r.emoji = em) then why := 'כבר מסומן';
  elsif (select count(*) from bridge_events e where e.member_id = pr.id and (e.kind = 'posted' and e.reason like 'סימון %') and e.at > now() - interval '1 hour') >= 30 then why := 'יותר מדי סימונים';
  end if;

  if why is not null then
    -- "already marked" is not a refusal worth a line in the log; the page says it
    if not dry and why <> 'כבר מסומן' and why <> 'unknown' then
      insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', pr.id, po.space_id, left('סימון מקישור: ' || why, 80), 'קישור');
    end if;
    return jsonb_build_object('ok', false, 'reason', why, 'post', case when why = 'כבר מסומן' then po.id end);
  end if;
  if dry then return jsonb_build_object('ok', true, 'dry', true, 'post', po.id); end if;

  -- written as the member, so the site's own triggers run as for a mark made on the site; then the identity goes back
  old_claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pr.id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', pr.id::text, true);
  begin
    insert into reactions (post_id, member_id, emoji) values (po.id, pr.id, em) on conflict do nothing;
    get diagnostics made = row_count;
  exception when others then
    perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
    perform set_config('request.jwt.claim.sub', '', true);
    insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', pr.id, po.space_id, left('סימון מקישור לא נכתב: ' || sqlerrm, 80), 'קישור');
    return jsonb_build_object('ok', false, 'reason', left(sqlerrm, 120));
  end;
  perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  perform set_config('request.jwt.claim.sub', '', true);
  if made = 0 then return jsonb_build_object('ok', false, 'reason', 'כבר מסומן', 'post', po.id); end if;

  insert into bridge_events (kind, member_id, space_id, reason, who) values ('posted', pr.id, po.space_id, 'סימון מקישור ' || em, 'קישור');
  delete from bridge_events where id < (select max(id) - 500 from bridge_events);
  return jsonb_build_object('ok', true, 'post', po.id, 'emoji', em);
end $$;

revoke all on function public.bridge_post(text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.bridge_post(text, text, text, text, text, boolean) to service_role;
revoke all on function public.bridge_react_in(text, text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.bridge_react_in(text, text, text, text, text, boolean, text) to service_role;
revoke all on function public.bridge_mark_link(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.bridge_mark_link(uuid, uuid, text, boolean) to service_role;

select 'עדכון 290 הותקן' as status;
