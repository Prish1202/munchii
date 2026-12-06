ALTER FUNCTION public.smart_food_search(uuid, text, integer, integer) SECURITY DEFINER;
DROP POLICY IF EXISTS "Admins can add search synonyms" ON public.search_synonyms;
DROP POLICY IF EXISTS "Admins can edit search synonyms" ON public.search_synonyms;
DROP POLICY IF EXISTS "Admins can delete search synonyms" ON public.search_synonyms;
CREATE POLICY "Admins can add search synonyms" ON public.search_synonyms FOR INSERT TO authenticated WITH CHECK ((select has_role((select auth.uid()),'admin'::app_role)));
CREATE POLICY "Admins can edit search synonyms" ON public.search_synonyms FOR UPDATE TO authenticated USING ((select has_role((select auth.uid()),'admin'::app_role))) WITH CHECK ((select has_role((select auth.uid()),'admin'::app_role)));
CREATE POLICY "Admins can delete search synonyms" ON public.search_synonyms FOR DELETE TO authenticated USING ((select has_role((select auth.uid()),'admin'::app_role)));