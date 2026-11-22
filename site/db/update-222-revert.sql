-- ביטול update-222: מפתח 5 חוזר להיות מפתח אתר רגיל
update public.settings set value = value - 'keyOwner' where key = 'ai';
select 'עדכון 222 בוטל' as status;
