-- update-261-revert: ביטול של update-261 (עריכה וסימונים על תגובה בהערה בשוליים). married_blocked_thread חוזרת לגרסה של update-251.
-- הסימונים על תגובות נמחקים עם הטבלה. טקסט שנערך נשאר כמו שהוא, רק ״נערך״ לא יופיע.

drop table if exists public.margin_reply_likes;

drop trigger if exists margin_replies_edit_guard on public.margin_note_replies;
drop function if exists public.margin_replies_edit_guard();
drop policy if exists "margin replies: my own words" on public.margin_note_replies;
revoke update on public.margin_note_replies from authenticated;
alter table public.margin_note_replies drop column if exists edited_at;

create or replace function public.married_blocked_thread(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select m from (
      select th.author as m from threads th where th.id = t and th.author is not null
      union select p.author from posts p where p.thread_id = t and p.author is not null
      union select p.asked_by from posts p where p.thread_id = t and p.asked_by is not null
      union select r.member_id from reactions r join posts p on p.id = r.post_id where p.thread_id = t
      union select v.member_id from poll_votes v join posts p on p.id = v.post_id where p.thread_id = t
      union select f.member_id from follows f where f.thread_id = t and f.following
      union select n.author from margin_notes n join posts p on p.id = n.post_id where p.thread_id = t
      union select nr.author from margin_note_replies nr join margin_notes n on n.id = nr.note_id join posts p on p.id = n.post_id where p.thread_id = t
      union select nl.member_id from margin_note_likes nl join margin_notes n on n.id = nl.note_id join posts p on p.id = n.post_id where p.thread_id = t
      union select s.member_id from saved_items s where s.thread_id = t
      union select s.member_id from saved_later s where s.thread_id = t
      union select tp.by_member from tag_proposals tp where tp.thread_id = t
    ) x where not public.married_ok(x.m));
$$;
revoke all on function public.married_blocked_thread(uuid) from public, anon, authenticated;

select 'עדכון 261 בוטל' as status;
