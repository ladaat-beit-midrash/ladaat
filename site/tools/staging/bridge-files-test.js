// קבצים בגשר המייל (update-302, 29.12.2026): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי. הכול בתוך עסקה שמתבטלת.
//   node site/tools/staging/bridge-files-test.js
// 1. bridge_post עם files: הודעה נכתבת עם הקבצים, גם בלי טקסט. 2. נתיב של חבר אחר, של מקום אחר או עם "..": נדחה.
// 6. bridge_senders מחזירה את כתובת החבר ואת מצב הגשר, וסגורה ל-anon ול-authenticated.
// 3. בלי קבצים ובלי טקסט: "הודעה ריקה". 4. הקריאה הישנה (בלי files) עובדת. 5. הפונקציה סגורה ל-anon ול-authenticated.
const { STAGING, sql } = require("./api");
const KEY = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
(async () => {
  await sql(STAGING, `begin;
    do $t$
    declare sp uuid; m uuid; em text; k text := ${KEY}; tok text := repeat('f', 64); r jsonb; f jsonb; n int;
    begin
      select id into sp from spaces where kind = 'forum' and is_public and deleted_at is null order by created_at limit 1;
      select p.id, p.email into m, em from profiles p join auth.users u on u.id = p.id
        where p.email like '%.invalid' and p.removed_at is null and not p.is_admin and not p.read_only and public.bridge_sees(p.id, sp) order by u.created_at limit 1;
      insert into mail_bridge (member_id, enabled, cursor_at) values (m, true, now()) on conflict (member_id) do update set enabled = true;
      insert into bridge_tokens (token, member_id, space_id, thread_id) values (tok, m, sp, null) on conflict (member_id, space_id, tkey) do update set token = excluded.token, active = true;
      f := jsonb_build_array(jsonb_build_object('name', 'a.pdf', 'type', 'application/pdf', 'size', 1, 'path', 'spaces/' || sp || '/' || m || '/x.pdf'));
      r := public.bridge_post(k, tok, em, '<bft.1@x>', '', false, f);
      select count(*) into n from posts where id = (r->>'post')::uuid and files = f and text = '';
      if n <> 1 then raise exception '1: %', r; end if;
      r := public.bridge_post(k, tok, em, '<bft.2@x>', 't', false, jsonb_set(f, '{0,path}', to_jsonb('spaces/' || sp || '/' || gen_random_uuid() || '/x.pdf')));
      if r->>'reason' is distinct from 'קובץ לא תקין' then raise exception '2a: %', r; end if;
      r := public.bridge_post(k, tok, em, '<bft.3@x>', 't', false, jsonb_set(f, '{0,path}', to_jsonb('spaces/' || gen_random_uuid() || '/' || m || '/x.pdf')));
      if r->>'reason' is distinct from 'קובץ לא תקין' then raise exception '2b: %', r; end if;
      r := public.bridge_post(k, tok, em, '<bft.4@x>', 't', false, jsonb_set(f, '{0,path}', to_jsonb('spaces/' || sp || '/' || m || '/../x.pdf')));
      if r->>'reason' is distinct from 'קובץ לא תקין' then raise exception '2c: %', r; end if;
      r := public.bridge_post(k, tok, em, '<bft.5@x>', '', false, '[]'::jsonb);
      if r->>'reason' is distinct from 'הודעה ריקה' then raise exception '3: %', r; end if;
      r := public.bridge_post(key => k, tok => tok, from_addr => em, msg => '<bft.6@x>', body => 'בלי קבצים', dry => false);
      if not (r->>'ok')::boolean then raise exception '4: %', r; end if;
      if has_function_privilege('anon', 'public.bridge_post(text,text,text,text,text,boolean,jsonb)', 'execute')
        or has_function_privilege('authenticated', 'public.bridge_post(text,text,text,text,text,boolean,jsonb)', 'execute') then raise exception '5'; end if;
      if not exists (select 1 from jsonb_array_elements(public.bridge_senders(k)) x where x->>'a' = lower(em) and (x->>'on')::boolean) then raise exception '6'; end if;
      if has_function_privilege('anon', 'public.bridge_senders(text)', 'execute')
        or has_function_privilege('authenticated', 'public.bridge_senders(text)', 'execute') then raise exception '7'; end if;
    end $t$;
    rollback;`);
  console.log("הכול עבר");
})().catch((e) => { console.error("נכשל: " + e.message); process.exit(1); });
