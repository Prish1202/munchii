CREATE OR REPLACE FUNCTION public.can_cleanup_product_photo(_file_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
SELECT auth.uid() IS NOT NULL
 AND _file_path ~ ('^u/' || auth.uid()::text || '/menu-images/[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9._-]+$')
 AND NOT EXISTS(SELECT 1 FROM menu_items WHERE image_url IS NOT NULL AND (image_url LIKE '%' || _file_path || '%' OR image_url LIKE '%' || replace(_file_path,'/','%2F') || '%'));
$$;
REVOKE ALL ON FUNCTION public.can_cleanup_product_photo(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_cleanup_product_photo(text) TO authenticated;