-- לדעת · update 43: thread kinds (שאלה / רעיון / מאמר / שיח פתוח), optional. One small column, no new tables.
-- Undo: update-43-revert.sql
alter table public.threads add column if not exists flavor text check (flavor in ('question', 'idea', 'article', 'open'));
select 'עדכון 43 הותקן' as status;
