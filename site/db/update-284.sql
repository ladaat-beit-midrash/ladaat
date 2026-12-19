-- לדעת · update 284: לייק על הודעה שחבר כתב במייל מגיע אליו ב-Gmail כתגובת אימוג'י (משה, 20.12.2026: ״שיראה את הלייקים שסימנו לו, זה מאוד חשוב לי״; על הסעיף: ״בנה״)
-- privacy-review: 19.12.2026, המנהל. פונקציות לשרת בלבד (service_role, מפתח mail_hook_key), טבלה חדשה (אם יש) עם RLS בלי כללים; אין הרשאה חדשה לחבר או לאורח, ותוכן ההודעה יוצא רק לחבר שכבר רואה אותה (bridge_sees, member_sees_space).
-- privacy: טבלה חדשה אחת, bridge_own_mails, של השרת בלבד (RLS בלי כללים, אין הרשאה ל-anon ול-authenticated). בה רק מזהים: מזהה ההודעה, Message-ID של מייל החבר, ומזהה החבר; אין בה תוכן ואין כתובת.
--   הפונקציה bridge_react_claim ממשיכה להיות רק ל-service_role ובודקת את מפתח הגשר, ועכשיו מחזירה גם לכותב (רק אליו, רק על ההודעה שלו) את הסימון של חבר אחר. מי שאינו כותב ההודעה לא מקבל דבר.
--   bridge_post (update-159) נשארת זהה, ועוד שורה אחת בסופה שרושמת את ה-Message-ID.
-- privacy-test: site/tools/staging/bridge-own-test.js (באתר הניסיון: הודעה שנכתבה במייל ושסימנו עליה, סימון של הכותב עצמו, חבר שיצא מהגשר או אינו רואה את המקום, כפול, מכסה, שבת) ו-site/functions/mail/test.mjs (נוסח המייל ״על ההודעה שלך״).
-- ממתין לסקירת ״אבטחה ופרטיות״ של המנהל (אחריה מוסיפים כאן שורת privacy-review עם שם ותאריך). נבדק בכתיבה: אין קריאה חדשה לחבר; הנראות (bridge_sees, member_sees_space, thread_open_to) נבדקת שוב לפני כל משלוח; לא נשלח סימון של הכותב לעצמו.
-- married-trace: bridge_own_mails היא טבלה של השרת בלבד, נמחקת עם ההודעה (on delete cascade) ועם החבר, ובה רק מזהים. סימון לנשואים בדיעבד לא משאיר בה עקבה שחבר רואה.
--
-- הרקע: ב-update-282 סימון באתר נשלח ל-Gmail רק על הודעה שחבר בגשר *קיבל* במייל (bridge_mails). הודעה שחבר כתב בעצמו במייל (תשובה לגשר, שנקלטת ב-mailbridge ומתפרסמת באתר) לא נשמרה
-- עם ה-Message-ID שלה, ולכן סימון עליה לא הגיע אליו.
-- 1. bridge_own_mails: ה-Message-ID של המייל שהחבר כתב, מול ההודעה שנוצרה באתר. נמחקת עם ההודעה.
-- 2. bridge_post: כמו update-159, ועוד רישום ה-Message-ID (msg, שכבר נשלח אליה) כשהוא מזהה אמיתי (<...@...>). כשל ברישום לא עוצר את ההודעה.
-- 3. bridge_react_claim: כמו update-282, ועוד מקור שני: סימון של חבר אחר על הודעה שהכותב כתב במייל, נשלח אליו כתגובה על המייל שלו (In-Reply-To = ה-Message-ID שלו). כל הכללים של 282:
--    רק חבר שעדיין בגשר, לא סימון של עצמו, בלי כפול (bridge_react_sent), לא בשבת ובחג, בתוך המכסה (40 ליום, ועד 20 לריצה ולמייל), המתנה של 90 שניות, והוא עדיין רואה את המקום והדיון.
--    עמודה חדשה own: הסימון הוא על ההודעה של הנמען עצמו (המייל כותב ״על ההודעה שלך״). זו סיבת ה-drop: סוג ההחזרה השתנה.
-- 4. cron: אותו ladaat-bridge-react, והתנאי שלו מכיר גם בהודעות שנכתבו במייל.
-- נשען על update-40, 46, 159, 282. אפשר להריץ פעמיים. ביטול: update-284-revert.sql (מחזיר את bridge_post ל-159 ואת bridge_react_claim ל-282). הסדר בחי: SQL, ואז העלאת mail (הישן ממשיך לעבוד, רק בלי ״שלך״).

create table if not exists public.bridge_own_mails (
  post_id   uuid primary key references public.posts(id) on delete cascade,
  msgid     text not null,
  member_id uuid not null references public.profiles(id) on delete cascade,
  sent_at   timestamptz not null default now()
);
create index if not exists bridge_own_mails_msg on public.bridge_own_mails (msgid);
create index if not exists bridge_own_mails_member on public.bridge_own_mails (member_id, sent_at desc);
alter table public.bridge_own_mails enable row level security;      -- no policies: server functions only
do $$ begin
  if to_regprocedure('public.guard_read_only()') is not null then
    drop trigger if exists a_guard_read_only on public.bridge_own_mails;
    create trigger a_guard_read_only before insert or update or delete on public.bridge_own_mails for each statement execute function public.guard_read_only();
  end if;
end $$;

-- ---------------------------------------------------------------- in: a reply by mail becomes a post (update-159) and its Message-ID is kept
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
    if not tk.active or not exists (select 1 from mail_bridge b where b.member_id = tk.member_id and b.enabled) then why := 'הגשר כבוי';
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

-- ---------------------------------------------------------------- out: a mark on a post that a bridged member got by mail, OR wrote by mail (update-284)
-- the same function as update-282 with a second source of rows: the mail the author himself wrote (bridge_own_mails). One more column, own: the mark is on his own message.
drop function if exists public.bridge_react_claim(text);
create function public.bridge_react_claim(key text)
returns table (post_id uuid, reactor uuid, recipient uuid, emoji text, msgid text, subject text, email text, reactor_name text, author_name text, snippet text, own boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare room int; k int := 0; r record; today date := (now() at time zone 'Asia/Jerusalem')::date;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if public.is_quiet() then return; end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  room := least(20, 40 - coalesce((select c.n from mail_count c where c.day = today), 0));
  if room <= 0 then return; end if;
  create temp table if not exists pg_temp.rclaim (post_id uuid, reactor uuid, recipient uuid, emoji text, msgid text, subject text, email text,
    reactor_name text, author_name text, snippet text, own boolean) on commit drop;
  truncate pg_temp.rclaim;

  for r in
    select * from (
      -- (a) a post that the reader got in a bridge mail (as update-282)
      select re.post_id as pid, re.member_id as who, re.emoji as em, m.member_id as rec, m.msgid as mid, m.subject as subj, pr.email as addr,
             coalesce(rp.name, '') as rname, coalesce(au.name, 'נציג בית המדרש') as aname, po.text as ptext, re.created_at as rat, false as own
        from reactions re
        join posts po on po.id = re.post_id
        join profiles rp on rp.id = re.member_id
        left join profiles au on au.id = po.author
        join bridge_mails m on re.post_id = any(m.post_ids) and m.member_id <> re.member_id        -- one row per reader, on the last mail that carried the post
          and not exists (select 1 from bridge_mails m2 where m2.member_id = m.member_id and re.post_id = any(m2.post_ids) and m2.sent_at > m.sent_at)
        join profiles pr on pr.id = m.member_id
        join mail_bridge mb on mb.member_id = m.member_id and mb.enabled
       where re.created_at <= now() - interval '90 seconds' and re.created_at > now() - interval '2 days'
         and re.created_at > m.sent_at - interval '1 minute'
         and re.emoji in ('👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝')
         and not po.deleted and po.hidden_at is null
         and rp.removed_at is null and coalesce((to_jsonb(rp)->>'hidden')::boolean, false) = false
         and pr.removed_at is null and pr.email is not null and pr.email not like '%.invalid'
         and not exists (select 1 from auth.users u where u.id = pr.id and u.banned_until > now())
         and public.bridge_sees(pr.id, po.space_id) and public.member_sees_space(pr.id, po.space_id)
         and (po.thread_id is null or public.thread_open_to(po.thread_id, pr.id))
         and not exists (select 1 from bridge_react_sent s where s.post_id = re.post_id and s.reactor = re.member_id and s.emoji = re.emoji and s.recipient = m.member_id)
         and (select count(*) from bridge_react_sent s where s.msgid = m.msgid) < 20
      union all
      -- (b) update-284: a post the member wrote by mail; the mark goes back to him on his own mail (never his own mark, never to anyone else)
      select re.post_id, re.member_id, re.emoji, o.member_id, o.msgid, coalesce(t.title, sp.name, ''), pr.email,
             coalesce(rp.name, ''), coalesce(pr.name, ''), po.text, re.created_at, true
        from reactions re
        join posts po on po.id = re.post_id
        join bridge_own_mails o on o.post_id = po.id and o.member_id = po.author and o.member_id <> re.member_id
        join spaces sp on sp.id = po.space_id
        left join threads t on t.id = po.thread_id
        join profiles rp on rp.id = re.member_id
        join profiles pr on pr.id = o.member_id
        join mail_bridge mb on mb.member_id = o.member_id and mb.enabled
       where re.created_at <= now() - interval '90 seconds' and re.created_at > now() - interval '2 days'
         and re.emoji in ('👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝')
         and not po.deleted and po.hidden_at is null
         and rp.removed_at is null and coalesce((to_jsonb(rp)->>'hidden')::boolean, false) = false
         and pr.removed_at is null and pr.email is not null and pr.email not like '%.invalid'
         and not exists (select 1 from auth.users u where u.id = pr.id and u.banned_until > now())
         and public.bridge_sees(pr.id, po.space_id) and public.member_sees_space(pr.id, po.space_id)
         and (po.thread_id is null or public.thread_open_to(po.thread_id, pr.id))
         and not exists (select 1 from bridge_react_sent s where s.post_id = re.post_id and s.reactor = re.member_id and s.emoji = re.emoji and s.recipient = o.member_id)
         and (select count(*) from bridge_react_sent s where s.msgid = o.msgid) < 20
    ) x
    order by x.rat
    limit room loop
    -- the cap of 20 marks on one mail is kept inside the same run too
    if (select count(*) from bridge_react_sent s where s.msgid = r.mid) + (select count(*) from pg_temp.rclaim c where c.msgid = r.mid) >= 20 then continue; end if;
    insert into bridge_react_sent (post_id, reactor, emoji, recipient, msgid) values (r.pid, r.who, r.em, r.rec, r.mid) on conflict do nothing;
    if not found then continue; end if;
    insert into pg_temp.rclaim values (r.pid, r.who, r.rec, r.em, r.mid, r.subj, r.addr, r.rname, r.aname,
      left(regexp_replace(btrim(r.ptext), '\s+', ' ', 'g'), 120), r.own);
    k := k + 1;
  end loop;
  if k > 0 then
    insert into mail_count (day, n) values (today, k) on conflict (day) do update set n = mail_count.n + excluded.n;
  end if;
  return query select c.post_id, c.reactor, c.recipient, c.emoji, c.msgid, c.subject, c.email, c.reactor_name, c.author_name, c.snippet, c.own from pg_temp.rclaim c;
end $$;

revoke all on function public.bridge_post(text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.bridge_post(text, text, text, text, text, boolean) to service_role;
revoke all on function public.bridge_react_claim(text) from public, anon, authenticated;
grant execute on function public.bridge_react_claim(text) to service_role;

-- every 2 minutes, only when a mark is waiting for a mail that went out, or for a mail a member wrote (mail_call itself is silent on Shabbat and Yom Tov)
select cron.schedule('ladaat-bridge-react', '*/2 * * * *', $$
  select public.mail_call('react') where exists (
    select 1 from public.reactions re where re.created_at <= now() - interval '90 seconds' and re.created_at > now() - interval '2 days'
      and (exists (select 1 from public.bridge_mails b where re.post_id = any(b.post_ids) and b.member_id <> re.member_id
                    and not exists (select 1 from public.bridge_react_sent s where s.post_id = re.post_id and s.reactor = re.member_id and s.emoji = re.emoji and s.recipient = b.member_id))
        or exists (select 1 from public.bridge_own_mails o where o.post_id = re.post_id and o.member_id <> re.member_id
                    and not exists (select 1 from public.bridge_react_sent s where s.post_id = re.post_id and s.reactor = re.member_id and s.emoji = re.emoji and s.recipient = o.member_id))))
$$);

select 'עדכון 284 הותקן' as status;
