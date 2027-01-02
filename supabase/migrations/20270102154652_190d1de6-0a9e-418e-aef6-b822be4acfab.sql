DO $migration$
DECLARE original text; updated text;
BEGIN
  SELECT pg_get_functiondef('public.smart_food_search(uuid,text,integer,integer)'::regprocedure) INTO original;
  updated := replace(original,
    'IF _restaurant_id IS NULL OR length(q) < 1 THEN RETURN; END IF;',
    'IF _restaurant_id IS NULL OR length(q) < 1 THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = _restaurant_id AND r.is_active = true) THEN RETURN; END IF;');
  IF updated = original THEN RAISE EXCEPTION 'Search guard insertion point changed'; END IF;
  EXECUTE updated;

  SELECT pg_get_functiondef('public.guard_restaurant_status()'::regprocedure) INTO original;
  updated := replace(original,
    'IF NEW.verification_status IS DISTINCT FROM OLD.verification_status',
    'IF NEW.merchant_type IS DISTINCT FROM OLD.merchant_type THEN
    RAISE EXCEPTION ''Only Munchii admins can change the outlet type after registration'';
  END IF;
  IF NEW.verification_status IS DISTINCT FROM OLD.verification_status');
  IF updated = original THEN RAISE EXCEPTION 'Outlet guard insertion point changed'; END IF;
  EXECUTE updated;

  SELECT pg_get_functiondef('public.guard_order_update()'::regprocedure) INTO original;
  updated := replace(original,
    'IF NEW.total_amount IS DISTINCT FROM OLD.total_amount',
    'IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
    (OLD.status = ''pending_payment'' AND NEW.status IN (''placed'', ''cancelled''))
    OR (OLD.status = ''placed'' AND NEW.status IN (''accepted'', ''cancelled''))
    OR (OLD.status = ''accepted'' AND NEW.status IN (''preparing'', ''ready_for_pickup''))
    OR (OLD.status = ''preparing'' AND NEW.status = ''ready_for_pickup'')
    OR (OLD.status = ''ready_for_pickup'' AND NEW.status IN (''picked_up'', ''completed'')
        AND coalesce(current_setting(''munchii.pickup_ok'', true), '''') = ''1'')
    OR (OLD.status = ''picked_up'' AND NEW.status = ''completed''
        AND coalesce(current_setting(''munchii.pickup_ok'', true), '''') = ''1'')
  ) THEN
    RAISE EXCEPTION ''This order status change is not allowed'';
  END IF;
  IF NEW.total_amount IS DISTINCT FROM OLD.total_amount');
  IF updated = original THEN RAISE EXCEPTION 'Order guard insertion point changed'; END IF;
  EXECUTE updated;
END
$migration$;