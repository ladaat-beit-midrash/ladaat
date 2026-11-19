-- ביטול update-158: ההודעות חוזרות לנוסח שהיה לפני הניקוי, מתוך ai_text_fix, והטבלה יורדת
update public.posts p set text = f.old_text from public.ai_text_fix f where f.post_id = p.id;
drop table if exists public.ai_text_fix;
select 'עדכון 158 בוטל' as status;
