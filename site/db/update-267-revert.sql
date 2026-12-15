-- ביטול update-267 (פתיחת דיון במייל). הדיונים שכבר נפתחו נשארים, כמו כל דיון.
drop function if exists public.admin_topic_events();
drop function if exists public.topic_confirm(text, uuid);
drop function if exists public.topic_post(text, text, text, text, text, text, boolean);
drop function if exists public.topic_log(text, text, text, text, text);
drop function if exists public.topic_inbox(text, text);
drop function if exists public.topic_mail_address(boolean);
drop table if exists public.topic_events;
drop table if exists public.topic_tokens;
drop table if exists public.topic_conf;
select 'עדכון 267 בוטל' as status;
