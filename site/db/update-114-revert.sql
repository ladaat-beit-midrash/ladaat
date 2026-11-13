-- לדעת · ביטול update 114: mail_claim without the weight (the same three replacements, back), and the three functions dropped
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.mail_claim(text, text, uuid)'::regprocedure);
  if position('thread_has_quote' in d) = 0 then return; end if;
  n := replace(d, $r$jsonb_build_object('t', t.id, 'title', t.title, 'n', count(*), 'w', count(*) + case when public.thread_has_quote(t.id) then 3 else 0 end) as h$r$,
                  $r$jsonb_build_object('t', t.id, 'title', t.title, 'n', count(*)) as h$r$);
  n := replace(n, $r$jsonb_agg(h order by (h->>'w')::int desc)$r$, $r$jsonb_agg(h order by (h->>'n')::int desc)$r$);
  n := replace(n, $r$group by t.id, t.title order by count(*) + case when public.thread_has_quote(t.id) then 3 else 0 end desc limit 3$r$,
                  $r$group by t.id, t.title order by count(*) desc limit 3$r$);
  execute n;
end $$;
drop function if exists public.quote_posts();
drop function if exists public.quote_thread_ids();
drop function if exists public.thread_has_quote(uuid);
select 'עדכון 114 בוטל' as status;
