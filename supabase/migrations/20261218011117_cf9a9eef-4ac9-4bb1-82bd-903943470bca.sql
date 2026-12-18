ALTER TABLE public.menu_items ADD COLUMN section text, ADD COLUMN brand text, ADD COLUMN mrp numeric, ADD COLUMN unit text, ADD COLUMN quantity numeric, ADD COLUMN sku text, ADD COLUMN barcode text, ADD COLUMN stock integer;
CREATE INDEX menu_items_outlet_sku_idx ON public.menu_items(restaurant_id,lower(sku)) WHERE sku IS NOT NULL;
CREATE INDEX menu_items_outlet_barcode_idx ON public.menu_items(restaurant_id,barcode) WHERE barcode IS NOT NULL;
CREATE OR REPLACE FUNCTION public.import_catalogue_csv(_restaurant_id uuid, _rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v jsonb; results jsonb := '[]'; rid uuid; cid uuid; p numeric; m numeric; s integer; q numeric; nm text; img text; msg text; av boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM restaurants WHERE id=_restaurant_id AND ((owner_id=auth.uid() AND verification_status='verified') OR has_role(auth.uid(),'admin'))) THEN RAISE EXCEPTION 'Only a verified outlet owner or admin can import products'; END IF;
 IF jsonb_typeof(_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 25 THEN RAISE EXCEPTION 'Import between 1 and 25 rows per batch'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('catalogue-import:' || _restaurant_id::text));
 FOR v IN SELECT value FROM jsonb_array_elements(_rows) LOOP
 BEGIN
 rid := (v->>'id')::uuid; nm := btrim(v->>'name'); cid := (v->>'category_id')::uuid; p := (v->>'price')::numeric; m := nullif(v->>'mrp','')::numeric; s := nullif(v->>'stock','')::integer; q := nullif(v->>'quantity','')::numeric; img := nullif(btrim(v->>'image_url'),''); av := coalesce((v->>'available')::boolean,false);
 IF nm IS NULL OR length(nm) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'Product name is required (maximum 160 characters)'; END IF;
 IF p IS NULL OR p <= 0 OR p > 10000000 OR p <> round(p,2) THEN RAISE EXCEPTION 'Selling price must be positive with at most two decimal places'; END IF;
 IF m IS NOT NULL AND (m < p OR m > 10000000 OR m <> round(m,2)) THEN RAISE EXCEPTION 'MRP must be at least the selling price'; END IF;
 IF s < 0 OR q <= 0 THEN RAISE EXCEPTION 'Stock must be non-negative and quantity positive'; END IF;
 IF NOT EXISTS(SELECT 1 FROM menu_categories WHERE id=cid AND restaurant_id=_restaurant_id) THEN RAISE EXCEPTION 'Choose an existing category in this outlet'; END IF;
 IF img IS NOT NULL AND (img !~ '^https://' OR length(img)>2048) THEN RAISE EXCEPTION 'Image URL must use HTTPS'; END IF;
 IF EXISTS(SELECT 1 FROM menu_items WHERE id=rid AND restaurant_id=_restaurant_id) THEN msg := 'Already imported; unchanged';
 ELSE
 IF EXISTS(SELECT 1 FROM menu_items WHERE restaurant_id=_restaurant_id AND (lower(btrim(name))=lower(nm) OR (nullif(btrim(v->>'sku'),'') IS NOT NULL AND lower(sku)=lower(btrim(v->>'sku'))) OR (nullif(btrim(v->>'barcode'),'') IS NOT NULL AND barcode=btrim(v->>'barcode')))) THEN RAISE EXCEPTION 'Duplicate name, SKU or barcode; existing product unchanged'; END IF;
 INSERT INTO menu_items(id,restaurant_id,name,price,category_id,description,section,brand,mrp,unit,quantity,sku,barcode,stock,available,image_url,fulfillment_type,quantity_type,preparation_time_minutes,search_tags)
 VALUES(rid,_restaurant_id,nm,p,cid,left(v->>'description',5000),left(v->>'section',120),left(v->>'brand',120),m,left(v->>'unit',40),q,nullif(btrim(v->>'sku'),''),nullif(btrim(v->>'barcode'),''),s,av AND img IS NOT NULL AND coalesce(s,1)>0,img,'READY_TO_PICK','FIXED',1,ARRAY_REMOVE(ARRAY[left(v->>'brand',60),left(v->>'section',60)],NULL));
 msg := CASE WHEN av AND (img IS NULL OR s=0) THEN 'Imported as unavailable: add a photo and stock before enabling' ELSE 'Imported' END;
 END IF;
 results := results || jsonb_build_array(jsonb_build_object('id',rid,'status','imported','message',msg));
 EXCEPTION WHEN OTHERS THEN results := results || jsonb_build_array(jsonb_build_object('id',v->>'id','status','error','message',SQLERRM)); END;
 END LOOP;
 RETURN results;
END $$;
REVOKE ALL ON FUNCTION public.import_catalogue_csv(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.import_catalogue_csv(uuid,jsonb) TO authenticated;