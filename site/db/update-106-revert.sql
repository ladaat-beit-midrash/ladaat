-- ביטול update-106: הנוכחות חוזרת להישען רק על החיבור החי (הדף מפסיק לנסות מעצמו)
drop function if exists public.presence_beat();
drop table if exists public.presence_beats;
