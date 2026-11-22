-- ביטול update-223: חוזרים למפתח אחד לכל חבר (נשאר הראשון שחיבר; האחרים נמחקים גם מה-Vault).
-- אחרי הקובץ הזה צריך להריץ שוב את update-221.sql, שמחזיר את ai_key_use ואת הפונקציות במבנה של מפתח אחד.
do $$ declare extra uuid[]; begin
  select array_agg(secret_id) into extra from (
    select secret_id, row_number() over (partition by member_id order by at) n from public.member_ai_keys) x where n > 1;
  delete from public.member_ai_keys k using (
    select id, row_number() over (partition by member_id order by at) n from public.member_ai_keys) x where k.id = x.id and x.n > 1;
  if extra is not null then delete from vault.secrets where id = any(extra); end if;
end $$;
drop function if exists public.ai_key_save(uuid, text, text);
drop function if exists public.ai_key_drop(uuid, uuid);
drop function if exists public.ai_key_status(uuid);
drop function if exists public.ai_keys_for(uuid, text, int, int);
drop function if exists public.ai_key_used(uuid, uuid, text);
drop function if exists public.ai_key_skip(uuid, text, timestamptz, boolean);
drop table if exists public.ai_key_use;
alter table public.member_ai_keys drop constraint if exists member_ai_keys_pkey;
alter table public.member_ai_keys add primary key (member_id);
alter table public.member_ai_keys drop column if exists id;
alter table public.member_ai_keys drop column if exists last_used;
alter table public.member_ai_keys alter column donate set default false;
select 'עדכון 223 בוטל. עכשיו להריץ שוב את update-221.sql' as status;
