-- לדעת · update 285: תשובת אימוג׳י בגשר המייל (משה, 20.12.2026: ״לבנות תשובת אימוג'י״, כי Gmail לא שולח תגובת אימוג׳י על מייל מתיבה של האתר)
-- privacy-review: 19.12.2026, המנהל. פונקציות לשרת בלבד (service_role, מפתח mail_hook_key), טבלה חדשה (אם יש) עם RLS בלי כללים; אין הרשאה חדשה לחבר או לאורח, ותוכן ההודעה יוצא רק לחבר שכבר רואה אותה (bridge_sees, member_sees_space).
-- privacy: אין פונקציה חדשה, אין טבלה, ואין שדה חדש. זו אותה bridge_react_in של update-282 עם פרמטר אחד נוסף (via), ובדיקותיה כולן נשארות כמות שהן: מפתח השרת, כתובת השולח היא כתובת החבר שהמייל נשלח אליו, הגשר דלוק, החבר עדיין רואה את ההודעה (bridge_sees, member_sees_space, thread_open_to), רק תשעת הסימונים, בלי כפול, ועד 30 בשעה. נשארת סגורה ל-anon ול-authenticated.
-- privacy-test: site/functions/mailbridge/test.mjs (הקבוצה ״emoji-only reply״) ו-site/tools/staging/bridge-emoji-reply-test.js (באתר הניסיון: שולח זר, חבר שיצא מהגשר, מקום שהחבר לא רואה, סימון כפול, מייל לא מוכר, anon).
-- (ממתין לסקירת ״אבטחה ופרטיות״: שינוי קטן ב-bridge_react_in, בלי הרשאה חדשה. אחריה מוסיפים כאן שורת privacy-review עם שם הסוקר והתאריך.)
-- married-trace: אין. לא נוספה טבלה ולא נכתב דבר שחבר רואה מעבר למה שסימון באתר כבר כותב.
--
-- מה שונה: תשובה רגילה למייל גשר (לכתובת האתר, או לכתובת האישית של מיילים ישנים) שיש בה רק אימוג׳י אחד מתשעת הסימונים נרשמת כסימון על ההודעה האחרונה
-- במייל שעליו ענו, כמו תגובת Gmail, ולא מתפרסמת כהודעה. mailbridge מזהה אותה, וקורא ל-bridge_react_in עם via = 'reply'.
-- 1. via = 'reply': ביומן הגשר נרשם ״סימון מתשובה <אימוג׳י>״ (ושורת סירוב ״סימון מתשובה: <סיבה>״). הספירה של 30 בשעה נשארת לפי ״סימון ״, וסופרת את שני הסוגים יחד.
-- 2. via = 'reply' ומייל שעליו ענו לא נשמר (נשלח לפני update-282, או עבר 60 יום): ״not a bridge mail״ בלי לסמן את ההודעה כנקלטה, כדי ש-mailbridge יפרסם אותה כתשובה רגילה, כמו עד עכשיו.
-- נשען על update-282. אפשר להריץ פעמיים. ביטול: update-285-revert.sql (מחזיר את bridge_react_in של 282; mailbridge הישן לא שולח via).

drop function if exists public.bridge_react_in(text, text, text, text, text, boolean);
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

revoke all on function public.bridge_react_in(text, text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.bridge_react_in(text, text, text, text, text, boolean, text) to service_role;

select 'עדכון 285 הותקן' as status;
