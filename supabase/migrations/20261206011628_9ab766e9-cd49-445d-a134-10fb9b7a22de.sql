REVOKE EXECUTE ON FUNCTION public.get_leaderboard_top10() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_leaderboard_top10() TO service_role;