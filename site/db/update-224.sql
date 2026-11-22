-- update-224 (משה 23.11.2026): פירוט המפתחות האישיים לניהול. בא אחרי update-223.
-- admin_ai_keys(): כמה חברים חיברו מפתח, כמה מפתחות בסך הכול, כמה מהחברים משתפים, ולכל חבר: השם, מספר המפתחות, אם הוא משתף,
-- מתי חיבר את הראשון, וכמה בקשות עברו החודש במפתחות שלו, בשבילו ובשביל אחרים.
-- אבטחה: רק מי שמסומן is_admin (נבדק כאן, במסד, לפי auth.uid()). אף מפתח לא יוצא מכאן, גם לא בחלקו, ולא ארבעת התווים האחרונים.
-- חשבון הבדיקה ״לדעת את השם״ לא נכלל. בטוח להריץ שוב. ביטול: update-224-revert.sql.
create or replace function public.admin_ai_keys() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_admin and removed_at is null) then
    raise exception 'הנהלת בית המדרש בלבד' using errcode = '42501';
  end if;
  with k as (select member_id, donate, at from member_ai_keys where member_id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'),
  m as (select member_id, count(*)::int n, bool_or(donate) donate, min(at) since from k group by member_id),
  u as (select owner_id, sum(n) filter (where user_id = owner_id)::int mine, sum(n) filter (where user_id <> owner_id)::int others
        from ai_key_use where day >= date_trunc('month', public.ai_key_day())::date group by owner_id)
  select jsonb_build_object(
    'members', (select count(*) from m),
    'keys', (select count(*) from k),
    'sharing', (select count(*) from m where donate),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', m.member_id, 'name', p.name, 'keys', m.n, 'donate', m.donate, 'since', m.since,
      'mine', coalesce(u.mine, 0), 'others', coalesce(u.others, 0)) order by m.since)
      from m join profiles p on p.id = m.member_id left join u on u.owner_id = m.member_id), '[]'::jsonb))
  into out;
  return out;
end $$;
revoke all on function public.admin_ai_keys() from public, anon;
grant execute on function public.admin_ai_keys() to authenticated, service_role;
select 'עדכון 224 הותקן: פירוט המפתחות לניהול' as status;
