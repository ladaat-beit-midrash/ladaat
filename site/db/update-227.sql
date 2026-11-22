-- update-227 (סריקת צוות המודלים 22.11.2026, סעיף 4; משה ביקש לבצע, 23.11): auth.uid() במדיניות נקרא פעם אחת לשאילתה, ולא שוב לכל שורה.
-- (select auth.uid()) הוא אותו ערך בדיוק, ו-Postgres מחשב אותו פעם אחת (initPlan). אין שום שינוי במי רואה, כותב או מוחק.
-- ארבע מדיניות: serious_alerts_admin (update-192), ושלוש של post_file_texts (update-195): הוספה, עדכון ומחיקה. ״מי קורא את ההודעה״
-- בלי auth.uid(), ולא השתנתה. alter policy משנה רק את הביטוי, בלי להוריד את המדיניות ולהקים אותה שוב.
-- בטוח להריץ שוב. ביטול: update-227-revert.sql.

alter policy serious_alerts_admin on public.serious_alerts
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin));

alter policy "file text: the author, for a file in the message" on public.post_file_texts
  with check (author = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_file_texts.post_id and p.author = (select auth.uid())
    and p.files @> jsonb_build_array(jsonb_build_object('path', post_file_texts.path))));

alter policy "file text: the author updates" on public.post_file_texts
  using (author = (select auth.uid()))
  with check (author = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_file_texts.post_id and p.author = (select auth.uid())
    and p.files @> jsonb_build_array(jsonb_build_object('path', post_file_texts.path))));

alter policy "file text: the author or the management removes" on public.post_file_texts
  using (author = (select auth.uid()) or public.is_admin());

select 'עדכון 227 הותקן: auth.uid() פעם אחת לשאילתה בארבע מדיניות' as status;
