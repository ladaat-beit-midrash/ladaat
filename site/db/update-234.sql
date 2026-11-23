-- update-234 (משה 23.11.2026): סרטון קצר בצ'אט עוזר AI. עד 20 שניות ועד 8 מגה, רק בצ'אט הפרטי של החבר עם עוזר AI, ונמחק אחרי 30 יום.
-- 1. סל הקבצים 'files' מקבל גם סרטונים, רק מסוג MP4, WebM ו-MOV. הגודל נבדק בדף (עד 8 מגה), והמגבלה הכללית של הסל (20 מגה) נשארת.
--    הקובץ נשמר בתיקייה של השיחה (spaces/<השיחה>/<החבר>/…), תחת אותם כללי גישה של הסל, כמו הקלטה: רק מי שבשיחה, וההנהלה.
-- 2. video_cleanup_call(): פעם ביום (cron, 02:40 UTC) פונה ל-functions/ai (video_cleanup, עם המפתח של המייל, כמו guard_call). השרת מוחק
--    מהאחסון סרטונים מלפני יותר מ-30 יום, ומסמן בהודעה ״gone״. בדף כתוב ״הסרטון נמחק אחרי 30 יום״.
-- בטוח להריץ שוב. ביטול: update-234-revert.sql.
update storage.buckets
  set allowed_mime_types = (select array_agg(distinct t) from unnest(coalesce(allowed_mime_types, '{}'::text[]) || array['video/mp4', 'video/webm', 'video/quicktime']) t)
  where id = 'files';

-- the shape of a post's files (update-53/100, post_files_ok): also the three kinds of video. Everything else as it was
create or replace function public.post_files_ok(f jsonb, space uuid) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select case
    when f is null or jsonb_typeof(f) = 'null' then true
    when jsonb_typeof(f) <> 'array' or jsonb_array_length(f) > 50 then false
    else not exists (
      select 1 from jsonb_array_elements(f) e
      where jsonb_typeof(e) <> 'object'
         or e ? 'data'
         or jsonb_typeof(e->'path') is distinct from 'string'
         or e->>'path' not like 'spaces/' || space::text || '/%'
         or e->>'path' like '%..%'
         or jsonb_typeof(e->'type') is distinct from 'string'
         or e->>'type' !~ '^(image/|audio/|video/(mp4|webm|quicktime)$|application/pdf$|application/vnd.openxmlformats-officedocument.wordprocessingml.document$)'
         or e->>'type' ~* 'svg'
         or coalesce(jsonb_typeof(e->'name'), 'string') <> 'string')
  end;
$$;

create or replace function public.video_cleanup_call() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/ai',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := jsonb_build_object('kind', 'video_cleanup', 'key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')),
    timeout_milliseconds := 5000);
end $$;
revoke all on function public.video_cleanup_call() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-video-cleanup';
    perform cron.schedule('ladaat-video-cleanup', '40 2 * * *', $c$select public.video_cleanup_call()$c$);
  end if;
end $$;

select 'עדכון 234 הותקן: סרטונים בצ''אט עוזר AI, ומחיקה אחרי 30 יום' as status;
