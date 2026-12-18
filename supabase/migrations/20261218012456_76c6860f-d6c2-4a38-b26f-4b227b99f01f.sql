DO $$
DECLARE outlet uuid; owner_user uuid; category uuid := gen_random_uuid(); product uuid := gen_random_uuid(); path text;
BEGIN
 SELECT id,owner_id INTO outlet,owner_user FROM public.restaurants WHERE verification_status='verified' AND merchant_type='grocery' LIMIT 1;
 IF outlet IS NULL THEN RAISE EXCEPTION 'No verified Mart available for photo cleanup tests'; END IF;
 BEGIN
 PERFORM set_config('request.jwt.claim.sub',owner_user::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated')::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 path := 'u/'||owner_user::text||'/menu-images/'||outlet::text||'/'||product::text||'/cleanup-test.webp';
 INSERT INTO public.menu_categories(id,restaurant_id,name) VALUES(category,outlet,'Photo regression '||category::text);
 INSERT INTO public.menu_items(id,restaurant_id,name,price,category_id,available,image_url) VALUES(product,outlet,'Photo regression '||product::text,20,category,false,'https://fvariumpdjqfajltqqrv.supabase.co/functions/v1/b2-signed-url?filePath='||replace(path,'/','%2F'));
 IF public.can_cleanup_product_photo(path) THEN RAISE EXCEPTION 'A referenced product photo was eligible for deletion'; END IF;
 UPDATE public.menu_items SET image_url=NULL WHERE id=product;
 IF NOT public.can_cleanup_product_photo(path) THEN RAISE EXCEPTION 'An unused own product photo could not be cleaned up'; END IF;
 IF public.can_cleanup_product_photo(replace(path,owner_user::text,gen_random_uuid()::text)) THEN RAISE EXCEPTION 'Another uploader photo was eligible'; END IF;
 RAISE EXCEPTION USING ERRCODE='PZ002',MESSAGE='Photo cleanup checks passed; roll back fixtures';
 EXCEPTION WHEN SQLSTATE 'PZ002' THEN NULL; END;
END $$;