-- ביטול update-125: כללי הגישה חוזרים לקרוא ל-auth.uid() ישירות (Postgres כותב את העטיפה כ-"( SELECT auth.uid() AS uid)")
do $$
declare
  p record; q text; w text; sql text;
begin
  for p in
    select tablename, policyname, qual, with_check from pg_policies
    where schemaname = 'public' and (coalesce(qual, '') || coalesce(with_check, '')) like '%( SELECT auth.uid() AS uid)%'
  loop
    q := case when p.qual is null then null else replace(p.qual, '( SELECT auth.uid() AS uid)', 'auth.uid()') end;
    w := case when p.with_check is null then null else replace(p.with_check, '( SELECT auth.uid() AS uid)', 'auth.uid()') end;
    sql := format('alter policy %I on public.%I', p.policyname, p.tablename);
    if q is not null then sql := sql || ' using (' || q || ')'; end if;
    if w is not null then sql := sql || ' with check (' || w || ')'; end if;
    execute sql;
  end loop;
end $$;
select 'עדכון 125 בוטל' as status;
