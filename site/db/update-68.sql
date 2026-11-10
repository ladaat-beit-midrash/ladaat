-- לדעת · update 68: סוג חדש של שרשור, "השראה" (threads.kind = 'inspiration'): משפט קצר שנגע בחבר, עם שורת מקור לא חובה (בעמודה abstract).
-- הוא נשמר כמו מאמר או דיון: שרשור עם הודעה ראשונה, שאפשר להגיב עליו. האתר מציג אותו בלשונית "השראות" בפורום ובפס קטן בדף הבית.
-- אפשר להריץ פעמיים. ביטול: update-68-revert.sql (השראות שכבר נכתבו הופכות לדיונים רגילים)
alter table public.threads drop constraint if exists threads_kind_check;
alter table public.threads add constraint threads_kind_check check (kind in ('thread', 'article', 'inspiration'));
select 'עדכון 68 הותקן' as status;
