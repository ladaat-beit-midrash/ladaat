-- ביטול update-221: המפתחות האישיים נמחקים מה-Vault, והטבלאות והפונקציות יורדות. עוזר AI חוזר למפתחות של האתר בלבד
do $$ begin
  if to_regclass('public.member_ai_keys') is not null then
    delete from vault.secrets where id in (select secret_id from public.member_ai_keys);
  end if;
end $$;
drop function if exists public.ai_keys_for(uuid, text, int, int);
drop function if exists public.ai_key_used(uuid, uuid, text);
drop function if exists public.ai_key_skip(uuid, text, timestamptz, boolean);
drop function if exists public.ai_key_status(uuid);
drop function if exists public.ai_key_donate(uuid, boolean);
drop function if exists public.ai_key_drop(uuid);
drop function if exists public.ai_key_save(uuid, text, text);
drop function if exists public.ai_key_try(uuid);
drop function if exists public.ai_key_day();
drop table if exists public.ai_key_tries;
drop table if exists public.ai_key_use;
drop table if exists public.member_ai_keys;
select 'עדכון 221 בוטל' as status;
