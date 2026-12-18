CREATE OR REPLACE FUNCTION public.import_catalogue_csv(_restaurant_id uuid, _rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v jsonb; results jsonb := '[]'; rid uuid; cid uuid; p numeric; m numeric; s integer; q numeric; nm text; img text; msg text; av boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM restaurants WHERE id=_restaurant_id AND verification_status='verified' AND merchant_type='grocery' AND (owner_id=auth.uid() OR has_role(auth.uid(),'admin'))) THEN RAISE EXCEPTION 'Only a verified Mart outlet owner or admin can import products'; END IF;
 IF jsonb_typeof(_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 25 THEN RAISE EXCEPTION 'Import between 1 and 25 rows per batch'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('catalogue-import:' || _restaurant_id::text));
 FOR v IN SELECT value FROM jsonb_array_elements(_rows) LOOP
 BEGIN
 rid := (v->>'id')::uuid; nm := btrim(v->>'name'); cid := (v->>'category_id')::uuid; p := (v->>'price')::numeric; m := nullif(v->>'mrp','')::numeric; s := nullif(v->>'stock','')::integer; q := nullif(v->>'quantity','')::numeric; img := nullif(btrim(v->>'image_url'),''); av := coalesce((v->>'available')::boolean,false);
 IF rid IS NULL THEN RAISE EXCEPTION 'Product ID is required'; END IF;
 IF nm IS NULL OR length(nm) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'Product name is required (maximum 160 characters)'; END IF;
 IF p IS NULL OR p <= 0 OR p > 10000000 OR p <> round(p,2) THEN RAISE EXCEPTION 'Selling price must be positive with at most two decimal places'; END IF;
 IF m IS NOT NULL AND (m < p OR m > 10000000 OR m <> round(m,2)) THEN RAISE EXCEPTION 'MRP must be at least the selling price'; END IF;
 IF s < 0 OR (q IS NOT NULL AND (q <= 0 OR q > 10000000)) THEN RAISE EXCEPTION 'Stock must be non-negative and quantity positive (maximum 10000000)'; END IF;
 IF length(coalesce(v->>'sku',''))>120 OR length(coalesce(v->>'barcode',''))>120 OR length(coalesce(v->>'brand',''))>120 OR length(coalesce(v->>'section',''))>120 OR length(coalesce(v->>'unit',''))>40 OR length(coalesce(v->>'description',''))>5000 THEN RAISE EXCEPTION 'A product detail exceeds the maximum length'; END IF;
 IF NOT EXISTS(SELECT 1 FROM menu_categories WHERE id=cid AND restaurant_id=_restaurant_id) THEN RAISE EXCEPTION 'Choose an existing category in this outlet'; END IF;
 IF img IS NOT NULL AND (img !~ '^https://[^/@[:space:]]+(:[0-9]+)?(/[^[:space:]]*)?$' OR length(img)>2048) THEN RAISE EXCEPTION 'Image URL must be a valid HTTPS URL without credentials'; END IF;
 IF EXISTS(SELECT 1 FROM menu_items WHERE id=rid AND restaurant_id=_restaurant_id) THEN msg := 'Already imported; unchanged';
 ELSE
 IF EXISTS(SELECT 1 FROM menu_items WHERE restaurant_id=_restaurant_id AND (lower(btrim(name))=lower(nm) OR (nullif(btrim(v->>'sku'),'') IS NOT NULL AND lower(sku)=lower(btrim(v->>'sku'))) OR (nullif(btrim(v->>'barcode'),'') IS NOT NULL AND barcode=btrim(v->>'barcode')))) THEN RAISE EXCEPTION 'Duplicate name, SKU or barcode; existing product unchanged'; END IF;
 INSERT INTO menu_items(id,restaurant_id,name,price,category_id,description,section,brand,mrp,unit,quantity,sku,barcode,stock,available,image_url,fulfillment_type,quantity_type,preparation_time_minutes,search_tags)
 VALUES(rid,_restaurant_id,nm,p,cid,v->>'description',v->>'section',v->>'brand',m,v->>'unit',q,nullif(btrim(v->>'sku'),''),nullif(btrim(v->>'barcode'),''),s,av AND img IS NOT NULL AND coalesce(s,1)>0,img,'READY_TO_PICK','FIXED',1,ARRAY_REMOVE(ARRAY[left(v->>'brand',60),left(v->>'section',60)],NULL));
 msg := CASE WHEN av AND (img IS NULL OR s=0) THEN 'Imported as unavailable: add a photo and stock before enabling' ELSE 'Imported' END;
 END IF;
 results := results || jsonb_build_array(jsonb_build_object('id',rid,'status','imported','message',msg));
 EXCEPTION WHEN OTHERS THEN results := results || jsonb_build_array(jsonb_build_object('id',v->>'id','status','error','message',SQLERRM)); END;
 END LOOP;
 RETURN results;
END $$;
REVOKE ALL ON FUNCTION public.import_catalogue_csv(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.import_catalogue_csv(uuid,jsonb) TO authenticated;
DO $$
DECLARE outlet uuid; owner_user uuid; category uuid := gen_random_uuid(); product uuid := gen_random_uuid(); another uuid := gen_random_uuid(); base jsonb; result jsonb; rejected boolean;
BEGIN
 SELECT id,owner_id INTO outlet,owner_user FROM public.restaurants WHERE verification_status='verified' AND merchant_type='grocery' LIMIT 1;
 IF outlet IS NULL THEN RAISE EXCEPTION 'No verified Mart available for rollback-only regression checks'; END IF;
 BEGIN
 PERFORM set_config('request.jwt.claim.sub',owner_user::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated')::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 INSERT INTO public.menu_categories(id,restaurant_id,name) VALUES(category,outlet,'CSV regression '||category::text);
 base := jsonb_build_object('id',product,'name','CSV regression '||product::text,'category_id',category,'price',20,'mrp',25,'quantity',1,'stock',2,'available',true,'sku',product::text,'barcode','00'||product::text);
 result := public.import_catalogue_csv(outlet,jsonb_build_array(base,base||jsonb_build_object('id',another,'name','Invalid CSV price','price',-5)));
 IF result->0->>'status' <> 'imported' OR result->1->>'status' <> 'error' THEN RAISE EXCEPTION 'Mixed batch validation failed: %',result; END IF;
 IF (SELECT available FROM public.menu_items WHERE id=product) THEN RAISE EXCEPTION 'Missing-photo availability protection failed'; END IF;
 result := public.import_catalogue_csv(outlet,jsonb_build_array(base||jsonb_build_object('price',99,'mrp',100)));
 IF result->0->>'status'<>'imported' OR (SELECT price FROM public.menu_items WHERE id=product)<>20 THEN RAISE EXCEPTION 'Retry overwrote an existing product'; END IF;
 result := public.import_catalogue_csv(outlet,jsonb_build_array(base||jsonb_build_object('id',another)));
 IF result->0->>'status'<>'error' THEN RAISE EXCEPTION 'Duplicate was accepted'; END IF;
 result := public.import_catalogue_csv(outlet,jsonb_build_array(base||jsonb_build_object('id',another,'name','Other category','sku',null,'barcode',null,'category_id',gen_random_uuid())));
 IF result->0->>'status'<>'error' THEN RAISE EXCEPTION 'Unknown category was accepted'; END IF;
 rejected:=false;
 BEGIN PERFORM public.import_catalogue_csv(gen_random_uuid(),jsonb_build_array(base)); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Unowned outlet import was allowed'; END IF;
 rejected:=false;
 BEGIN PERFORM public.import_catalogue_csv(outlet,'[]'::jsonb); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Empty batch was allowed'; END IF;
 RAISE EXCEPTION USING ERRCODE='PZ001',MESSAGE='CSV regression passed; roll back fixtures';
 EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL; END;
END $$;