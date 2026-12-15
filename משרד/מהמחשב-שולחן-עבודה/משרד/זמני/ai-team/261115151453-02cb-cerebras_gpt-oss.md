-- update-124.sql
```sql
/* 
עדכון 124 – הוספת שמירת שדות בעלות חוט
הוספת טריגר שמונע שינוי של השדות behind, weekq_at, serial ו‑faces על‑ידי משתמשים שאינם המחבר (או מנהל).
אפשר להריץ פעמיים. ביטול: update-124-revert.sql
*/

set search_path = public;

create or replace function guard_thread_owner_fields()
returns trigger
language plpgsql
as $$
begin
    -- אם הפעולה מתבצעת על‑ידי קרון/שרת או מנהל – אין שינוי
    if auth.uid() is null or public.is_admin() then
        return new;
    end if;

    -- אם המחבר אינו המשתמש המחובר – משחזרים את הערכים הישנים
    if old.author <> auth.uid() then
        new.behind   := old.behind;
        new.weekq_at := old.weekq_at;
        new.serial   := old.serial;
        new.faces    := old.faces;
    end if;

    return new;
end;
$$;

drop trigger if exists guard_thread_owner_fields on threads;
create trigger guard_thread_owner_fields
before update on threads
for each row
execute function guard_thread_owner_fields();

select 'עדכון 124 הותקן' as status;
```

-- update-124-revert.sql
```sql
/* 
ביטול עדכון 124 – הסרת הטריגר והפונקציה שהוספו.
*/

set search_path = public;

drop trigger if exists guard_thread_owner_fields on threads;
drop function if exists guard_thread_owner_fields();

select 'עדכון 124 בוטל' as status;
```