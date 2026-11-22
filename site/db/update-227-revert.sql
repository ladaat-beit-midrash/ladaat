-- ביטול update-227: ארבע המדיניות חוזרות לביטוי שהיה להן (update-192 ו-update-195), עם auth.uid() חשוף
alter policy serious_alerts_admin on public.serious_alerts
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

alter policy "file text: the author, for a file in the message" on public.post_file_texts
  with check (author = auth.uid() and exists (select 1 from public.posts p where p.id = post_file_texts.post_id and p.author = auth.uid()
    and p.files @> jsonb_build_array(jsonb_build_object('path', post_file_texts.path))));

alter policy "file text: the author updates" on public.post_file_texts
  using (author = auth.uid())
  with check (author = auth.uid() and exists (select 1 from public.posts p where p.id = post_file_texts.post_id and p.author = auth.uid()
    and p.files @> jsonb_build_array(jsonb_build_object('path', post_file_texts.path))));

alter policy "file text: the author or the management removes" on public.post_file_texts
  using (author = auth.uid() or public.is_admin());

select 'עדכון 227 בוטל' as status;
