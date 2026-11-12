-- לדעת · ביטול update 91: מוחק את מסלולי הלימוד הקבוצתיים ואת week_chiddush
drop function if exists public.week_chiddush();
drop table if exists public.study_tracks;
drop function if exists public.study_tracks_guard();
select 'עדכון 91 בוטל' as status;
