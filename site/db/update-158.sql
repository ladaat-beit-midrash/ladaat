-- update-158 (משה 19.11.2026): הודעות AI ישנות עם אותיות שאינן שייכות לטקסט עברי (״והעמקﬨ הדעת״).
-- כמו הניקוי בשרת (site/functions/ai, cleanAI): צורות הצגה עבריות (U+FB1D–FB4F) עוברות NFKC לאות הרגילה, אחת אחת, ולא כל הטקסט,
-- כדי ש״…״ ותווים אחרים יישארו; אותיות ערביות, יווניות, קיריליות וארמניות, וצורות ההצגה הערביות, יורדות.
-- רק הודעות בשם ה-AI (by_ai), ורק אלה שיש בהן תו כזה. הטקסט הקודם נשמר בטבלה ai_text_fix, כדי שאפשר יהיה להחזיר. בטוח להריץ שוב.
-- ביטול: update-158-revert.sql.

create table if not exists public.ai_text_fix (
  post_id   uuid primary key,
  old_text  text not null,
  at        timestamptz not null default now()
);
alter table public.ai_text_fix enable row level security;   -- בלי מדיניות: רק המנהל, ב-SQL

do $$
declare r record; t text; c text;
begin
  for r in select id, text from public.posts
    where by_ai and text ~ '[Ͱ-ϿЀ-ԯ԰-֏؀-ۿݐ-ݿיִ-﷿ﹰ-﻿]'
  loop
    t := r.text;
    for c in select distinct m[1] from regexp_matches(t, '([יִ-ﭏ])', 'g') as m loop
      t := replace(t, c, normalize(c, NFKC));
    end loop;
    t := regexp_replace(t, '[Ͱ-ϿЀ-ԯ԰-֏؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]', '', 'g');
    if t is distinct from r.text then
      insert into public.ai_text_fix (post_id, old_text) values (r.id, r.text) on conflict (post_id) do nothing;
      update public.posts set text = t where id = r.id;
    end if;
  end loop;
end $$;

select 'עדכון 158 הותקן: ' || (select count(*) from public.ai_text_fix) || ' הודעות תוקנו' as status;
