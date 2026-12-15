-- update-270 (עיצוב ז, 15.12.2026): ברכה לחבר שנמצא באתר ("היי, ערב טוב"). משה אישר לבנות, ובמבנה השני (15.12, ערב) גם את התגובות.
-- חבר שרואה ב"באתר עכשיו" חבר אחר שולח לו ברכה קצרה מתוך נוסחים קבועים (קודים). אצל המקבל מופיע כרטיס קטן, שנעלם לבד אחרי דקה.
-- המקבל מגיב בלחיצה אחת (נוסח קבוע או סמל רגש) או בשורה קצרה משלו (kind = txt, עד 200 תווים; רק תגובה לברכה שקיבל, עד 3 תגובות בכל 10 דקות).
-- כללים: ברכה פותחת (hi...) אחת מאותו חבר לאותו חבר לכל 3 שעות; לא בשבת ובחג (is_quiet, אותו חלון של המיילים); לא יותר מ-20 ברכות בשעה לחבר;
--   רק למי שנמצא באתר עכשיו (presence_beats, 150 שניות), שהשולח רואה (חבר פעיל, לא הוסר, והמקום הכללי פתוח לשניהם לפי member_sees_space),
--   ולא לעוזר AI ולא לחשבון הבדיקה. חבר שחסם את השולח לא מקבל כלום, והשולח לא יודע (כמו notes_skip_blocked, update-63).
-- מה נשמר: מי, למי, קוד הנוסח, מתי, ובתגובה כתובה גם השורה עצמה (עד 200 תווים, רק למקבל). שורות ישנות מיום נמחקות בעצמן עם כל שליחה.
-- privacy: הטבלה נקראת רק על ידי המקבל (כלל RLS), אין כללי כתיבה: הכתיבה רק דרך greeting_send (security definer). המקבל מקבל גם בזמן אמת (postgres_changes, מסונן למקבל).
--   greeting_inbox מחזירה רק את הברכות של הקורא עצמו מ-150 השניות האחרונות. אף חבר לא רואה ברכה של אחר, וגם השולח לא קורא אותה בחזרה.
-- privacy-test: privacy-leaks.js, greetings (חבר שלישי לא רואה, לא בטבלה ולא ב-greeting_inbox; הגבלה של 3 שעות; לא בשבת; לא למי שלא באתר).
-- privacy-review: ממתין לסקירת המנהל הראשי לפני ההרצה בחי. הורץ באתר הניסיון בלבד.
-- בטוח להריץ שוב. ביטול: update-270-revert.sql.
begin;

create table if not exists public.greetings (
  id          uuid primary key default gen_random_uuid(),
  from_member uuid not null references public.profiles(id) on delete cascade,
  to_member   uuid not null references public.profiles(id) on delete cascade,
  kind        text not null,
  created_at  timestamptz not null default now(),
  check (from_member <> to_member)
);
alter table public.greetings add column if not exists body text;
-- מהגרסה הראשונה (נוסחים בלי "היי"): שורות בדיקה בלבד, נמחקות לפני שהכלל החדש נכנס
alter table public.greetings drop constraint if exists greetings_kind_check;
alter table public.greetings drop constraint if exists greetings_body_check;
delete from public.greetings where kind !~ '^((hi|re)(_(morning|noon|evening|night|motsash|chag|chanuka|purim|peace|welcome))?|em_(smile|beam|sad|bored|laugh|think|heart|pray|thumb)|txt)$';
alter table public.greetings add constraint greetings_kind_check
  check (kind ~ '^((hi|re)(_(morning|noon|evening|night|motsash|chag|chanuka|purim|peace|welcome))?|em_(smile|beam|sad|bored|laugh|think|heart|pray|thumb)|txt)$');
alter table public.greetings add constraint greetings_body_check
  check ((kind = 'txt') = (body is not null) and (body is null or char_length(body) between 1 and 200));
create index if not exists greetings_pair on public.greetings (from_member, to_member, created_at desc);
create index if not exists greetings_to on public.greetings (to_member, created_at desc);
alter table public.greetings enable row level security;
revoke all on public.greetings from anon, authenticated;
grant select on public.greetings to authenticated;
drop policy if exists "receiver reads own greetings" on public.greetings;
create policy "receiver reads own greetings" on public.greetings for select to authenticated using (to_member = (select auth.uid()));

-- שליחה. מחזירה קוד, לא שגיאה: ok, quiet (שבת וחג), limit, gone (לא באתר, לא נראה, או תגובה בלי ברכה שהגיעה), bad (נוסח או שורה לא תקינים)
-- ברכה פותחת (hi, hi_...): אחת לכל 3 שעות לאותו חבר. תגובה (re_..., em_..., txt): רק לחבר ששלח לי ברכה פותחת ב-10 הדקות האחרונות, עד 3 בכל 10 דקות
drop function if exists public.greeting_send(uuid, text);
create or replace function public.greeting_send(p_to uuid, p_kind text, p_body text default null) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); gen uuid; body text := null; opener boolean;
begin
  if me is null or not public.is_member() then return 'gone'; end if;
  if p_to is null or p_kind is null or p_to = me then return 'bad'; end if;
  if p_kind !~ '^((hi|re)(_(morning|noon|evening|night|motsash|chag|chanuka|purim|peace|welcome))?|em_(smile|beam|sad|bored|laugh|think|heart|pray|thumb)|txt)$' then return 'bad'; end if;
  if p_kind = 'txt' then
    body := btrim(regexp_replace(coalesce(p_body, ''), '[[:cntrl:]]+', ' ', 'g'));
    if char_length(body) not between 1 and 200 then return 'bad'; end if;
  elsif p_body is not null then return 'bad';
  end if;
  opener := p_kind ~ '^hi';
  if public.is_quiet() then return 'quiet'; end if;
  -- הנמען: חבר פעיל, לא עוזר AI ולא חשבון הבדיקה, שנמצא באתר עכשיו, ושהמקום הכללי פתוח לו ולשולח
  select id into gen from spaces where slug = 'general' and deleted_at is null order by created_at limit 1;
  if p_to = '50d832e4-4cbe-47dd-9482-544e40d8c7e4'::uuid
     or not exists (select 1 from profiles p where p.id = p_to and p.removed_at is null)
     or not exists (select 1 from presence_beats b where b.member_id = p_to and b.at > now() - interval '150 seconds')
     or gen is null or not public.member_sees_space(me, gen) or not public.member_sees_space(p_to, gen) then
    return 'gone';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text || p_to::text, 270));
  if opener then
    if exists (select 1 from greetings g where g.from_member = me and g.to_member = p_to and g.kind ~ '^hi' and g.created_at > now() - interval '3 hours') then return 'limit'; end if;
  else
    if not exists (select 1 from greetings g where g.from_member = p_to and g.to_member = me and g.kind ~ '^hi' and g.created_at > now() - interval '10 minutes') then return 'gone'; end if;
    if (select count(*) from greetings g where g.from_member = me and g.to_member = p_to and g.kind !~ '^hi' and g.created_at > now() - interval '10 minutes') >= 3 then return 'limit'; end if;
  end if;
  if (select count(*) from greetings g where g.from_member = me and g.created_at > now() - interval '1 hour') >= 20 then return 'limit'; end if;
  -- חבר שחסם את השולח (או להפך): נרשם כאילו נשלח, ולא נכתב כלום
  if exists (select 1 from member_blocks bl where bl.blocker_id = p_to and bl.blocked_id = me)
     or exists (select 1 from member_blocks bl where bl.blocker_id = me and bl.blocked_id = p_to) then
    return 'ok';
  end if;
  delete from greetings where created_at < now() - interval '1 day';
  insert into greetings (from_member, to_member, kind, body) values (me, p_to, p_kind, body);
  return 'ok';
end $$;

-- מה הגיע אליי ב-150 השניות האחרונות (בטעינה ובחיבור מחדש; בזמן רגיל הברכה מגיעה בחיבור החי)
drop function if exists public.greeting_inbox();
create or replace function public.greeting_inbox() returns table (id uuid, from_member uuid, kind text, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.id, g.from_member, g.kind, g.body, g.created_at from greetings g
   where g.to_member = auth.uid() and public.is_member() and g.created_at > now() - interval '150 seconds'
   order by g.created_at desc limit 5;
$$;

revoke all on function public.greeting_send(uuid, text, text) from public, anon;
revoke all on function public.greeting_inbox() from public, anon;
grant execute on function public.greeting_send(uuid, text, text) to authenticated;
grant execute on function public.greeting_inbox() to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'greetings') then
    alter publication supabase_realtime add table public.greetings;
  end if;
end $$;

commit;
select 'עדכון 270 הותקן' as status;
