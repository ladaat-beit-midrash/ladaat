-- update-303 (30.12.2026, Moshe: "למה 10 קבצים? תשנה את זה, ותכניס את הקבצים שלא עלו להודעה"): bridge_post takes up to 20 files of a mail
-- (was 10, update-302), and the same mail sent through again adds the files its message lacks, without a new message.
-- privacy: no new table, column or read rule. The files are only the member's own uploads to his own folder of the place (the check of update-302),
-- and they are added only to the message that this mail itself made (bridge_own_mails, same member, same author).
-- privacy-test: site/tools/staging/bridge-files-test.js (update-302; the append path returns only the id of the member's own message)
-- privacy-review: המנהל, 30.12.2026
create or replace function public.bridge_post(key text, tok text, from_addr text, msg text, body text, dry boolean, files jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare tk bridge_tokens; pr profiles; txt text := left(btrim(coalesce(body, '')), 4000); why text; new_id uuid; fl jsonb := case when jsonb_typeof(files) = 'array' then nullif(files, '[]'::jsonb) end; tagged uuid[]; th_title text; sp_name text; ai_tag boolean;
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
    elsif txt = '' and fl is null then why := 'הודעה ריקה';
    elsif (select count(*) from posts where author = tk.member_id and via_mail and created_at > now() - interval '1 hour') >= 10
       or (select count(*) from posts where author = tk.member_id and via_mail and created_at > now() - interval '1 day') >= 40 then why := 'יותר מדי הודעות';
    end if;
  end if;

  -- update-302: the files of the mail. The mail bridge uploaded them to the member's own folder of this place; anything else is refused
  -- (dry: the bridge asks before it uploads, with a placeholder, so the paths are not read)
  if why is null and not dry and fl is not null then
    if jsonb_array_length(fl) > 20 or exists (select 1 from jsonb_array_elements(fl) e
         where coalesce(e->>'path', '') not like 'spaces/' || tk.space_id::text || '/' || tk.member_id::text || '/%' or e->>'path' like '%..%') then why := 'קובץ לא תקין';
    end if;
  end if;

  if why is not null then
    if not dry then
      insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', tk.member_id, tk.space_id, why, left(from_addr, 120));
    end if;
    return jsonb_build_object('ok', false, 'reason', why);
  end if;
  -- update-303: the same mail again (its row in bridge_seen removed by the management, after files were left out): no new message.
  -- The files that the message does not hold yet (by name) are added to the message that this mail already made
  if not dry and fl is not null then
    select o.post_id into new_id from bridge_own_mails o join posts p on p.id = o.post_id
      where o.msgid = btrim(msg) and o.member_id = tk.member_id and p.author = tk.member_id limit 1;
    if new_id is not null then
      update posts p set files = coalesce(p.files, '[]'::jsonb) || coalesce((select jsonb_agg(e) from jsonb_array_elements(fl) e
          where not exists (select 1 from jsonb_array_elements(coalesce(p.files, '[]'::jsonb)) x where x->>'name' = e->>'name')), '[]'::jsonb)
        where p.id = new_id;
      begin
        update storage.objects set owner_id = tk.member_id::text where bucket_id = 'files' and name in (select e->>'path' from jsonb_array_elements(fl) e);
      exception when others then null;
      end;
      insert into bridge_events (kind, member_id, space_id, reason, who) values ('posted', tk.member_id, tk.space_id, 'קבצים נוספו להודעה קיימת', left(from_addr, 120));
      return jsonb_build_object('ok', true, 'member', tk.member_id, 'space', tk.space_id, 'thread', tk.thread_id, 'post', new_id, 'ai', false, 'appended', true);
    end if;
  end if;
  if not dry then
    insert into posts (space_id, thread_id, author, text, via_mail, files) values (tk.space_id, tk.thread_id, tk.member_id, txt, true, coalesce(fl, '[]'::jsonb)) returning id into new_id;
    -- update-302: the files belong to the member, as after an upload on the site (so he can remove them there). A failure here never stops the post.
    if fl is not null then
      begin
        update storage.objects set owner_id = tk.member_id::text where bucket_id = 'files' and name in (select e->>'path' from jsonb_array_elements(fl) e);
      exception when others then null;
      end;
    end if;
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
