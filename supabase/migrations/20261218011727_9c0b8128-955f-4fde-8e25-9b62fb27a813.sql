ALTER FUNCTION public.can_cleanup_product_photo(text) SET SCHEMA private;
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE FUNCTION public.can_cleanup_product_photo(_file_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$ SELECT private.can_cleanup_product_photo(_file_path); $$;
REVOKE ALL ON FUNCTION public.can_cleanup_product_photo(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_cleanup_product_photo(text) TO authenticated;