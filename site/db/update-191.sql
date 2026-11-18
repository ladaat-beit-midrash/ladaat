-- update-191: שבת וחג גם ל״מתגעגעים״ (משה, 18.11)
-- ימים טובים כבר נחסמים כמו שבת: quiet_parse (update-16) בונה את quiet_windows מ-hebcal בלוח של ארץ ישראל (i=on), מהדלקת הנרות
-- ועד ההבדלה, כולל יום טוב (yomtov). נבדק על לוח 2027: ר״ה שני הימים, יוה״כ, סוכות א׳, שמיני עצרת, פסח א׳ וז׳, שבועות (גם כשהוא
-- צמוד לשבת). mail_call, guard_call, related_call, bridge_in_call ו-notice_reserve בודקים is_quiet, וריצה שנפלה בחג יוצאת אחריו.
-- הפער: inactive_check (א׳–ה׳ 10:00) רושם ב-inactive_notes שהמכתב ״מתגעגעים״ נשלח, גם כשפונקציית המייל סירבה בגלל חג,
-- ואז החבר לא מקבל אותו לעולם. עכשיו הוא לא רץ בשבת ובחג, ובריצה הראשונה אחרי החג הוא שולח.
-- לביטול: update-191-revert.sql.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.alter_job(jobid, command := 'select public.inactive_check() where not public.is_quiet()')
      from cron.job where jobname = 'ladaat-inactive';
  end if;
end $$;

select 'עדכון 191 הותקן' as status;
