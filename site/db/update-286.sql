-- לדעת · update 286: כפתורי סימון בתוך מייל הגשר (משה, 20.12.2026: ״לבנות״), כי Gmail לא מעביר לאתר תגובת פרצוף, ותשובה של אימוג׳י בלבד היא תגובה כזו
-- privacy-review: 20.12.2026, המנהל. פונקציה אחת חדשה לשרת בלבד (service_role); נקראת רק מ-mail אחרי אימות אסימון HMAC של חבר והודעה; לא מחזירה תוכן, ובודקת bridge_sees, member_sees_space ו-thread_open_to.
-- (ממתין לסקירת ״אבטחה ופרטיות״: פונקציה אחת חדשה, לשרת בלבד, בלי טבלה חדשה. אחריה מוסיפים כאן שורה privacy-review עם שם הסוקר והתאריך.)
-- privacy: הפונקציה לא מחזירה תוכן הודעה, רק מזהה ההודעה שסומנה (כדי לקשר אליה), והיא נקראת מהשרת בלבד (service_role). הבדיקות שלה הן אלה של bridge_react_in: החבר בגשר, ההודעה נשלחה לו במייל גשר (bridge_mails, עד 60 יום), הוא עדיין רואה אותה (bridge_sees, member_sees_space, thread_open_to), לא מוסתרת ולא נמחקה, רק תשעת הסימונים, בלי כפול ועד 30 בשעה.
-- privacy-test: site/tools/staging/bridge-link-mark-test.js (באתר הניסיון: חבר שיצא מהגשר, מקום שהחבר לא רואה, הודעה שלא נשלחה לו, הודעה מוסתרת, כפול, 30 בשעה, anon וחבר מחובר) ו-site/functions/mail/test.mjs (הקישורים החתומים).
-- married-trace: אין. לא נוספה טבלה, והסימון שנכתב זהה לסימון שחבר עושה באתר.
--
-- מה שונה: מתחת לכל הודעה במייל הגשר יש שורת סימונים. כל סימון הוא קישור חתום (HMAC, 60 יום) שנושא חבר והודעה. הפונקציה mail, במצב mark (POST),
-- בודקת את החתימה ואת התוקף, ואז קוראת לפונקציה הזו, שרושמת את הסימון בשם החבר. הקישור לא פותח כניסה לאתר ואינו נושא ?li=.
-- 1. bridge_mark_link(member, post, emoji, dry): נכתבת בשם החבר (כמו bridge_react_in), ולכן ההתראה לכותב ושאר הטריגרים רצים כרגיל.
--    ביומן הגשר: ״סימון מקישור <אימוג׳י>״, ובסירוב ״סימון מקישור: <סיבה>״. הספירה של 30 בשעה סופרת יחד את כל הסימונים מהמייל (שורות ״סימון ...״).
-- 2. בשבת ובחג (is_quiet) הסימון לא נרשם, כמו שהגשר לא שולח אז.
-- 3. פעם שנייה אותו סימון: ״כבר מסומן״, ולא נכתב דבר.
-- נשען על update-282 (bridge_mails). אפשר להריץ פעמיים. ביטול: update-286-revert.sql

create or replace function public.bridge_mark_link(m_id uuid, p_id uuid, em_in text, dry boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pr profiles; po posts; why text; em text := coalesce(em_in, ''); old_claims text; made int;
begin
  select * into pr from profiles where id = m_id;
  select * into po from posts where id = p_id;
  if pr.id is null or po.id is null then return jsonb_build_object('ok', false, 'reason', 'unknown'); end if;   -- no log: a token for something that is gone

  if pr.removed_at is not null then why := 'החבר לא נמצא';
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

revoke all on function public.bridge_mark_link(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.bridge_mark_link(uuid, uuid, text, boolean) to service_role;

select 'עדכון 286 הותקן' as status;
