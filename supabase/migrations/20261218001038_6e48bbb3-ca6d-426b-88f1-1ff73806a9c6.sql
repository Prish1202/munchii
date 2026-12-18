CREATE OR REPLACE FUNCTION public.confirm_pickup(_order_id uuid, _otp text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE _o public.orders%ROWTYPE; _code text;
BEGIN
  SELECT * INTO _o FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF _o.id IS NULL OR NOT (
     EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = _o.restaurant_id AND r.owner_id = auth.uid())
     OR private.is_restaurant_staff(_o.restaurant_id)
     OR has_role(auth.uid(), 'admin'::app_role)) THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF _o.status <> 'ready_for_pickup' THEN RAISE EXCEPTION 'Order is not ready for pickup'; END IF;
  SELECT code INTO _code FROM public.order_pickup_codes WHERE order_id = _order_id;
  IF _code IS NULL OR _otp IS DISTINCT FROM _code THEN RAISE EXCEPTION 'INVALID_OTP'; END IF;
  PERFORM set_config('munchii.pickup_ok', '1', true);
  UPDATE public.orders SET status = 'picked_up' WHERE id = _order_id;
  PERFORM set_config('munchii.pickup_ok', '', true);
  RETURN 'ok';
END $function$;

CREATE OR REPLACE FUNCTION public.guard_staff_order_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF auth.uid() IS NULL OR pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = NEW.restaurant_id AND r.owner_id = auth.uid())
     OR has_role(auth.uid(), 'admin'::app_role) THEN RETURN NEW; END IF;
  IF private.is_restaurant_staff(NEW.restaurant_id) THEN
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
      (OLD.status = 'placed' AND NEW.status IN ('accepted','cancelled'))
      OR (OLD.status IN ('accepted','preparing') AND NEW.status IN ('preparing','ready_for_pickup'))
      OR (OLD.status = 'ready_for_pickup' AND NEW.status IN ('picked_up','completed')
          AND coalesce(current_setting('munchii.pickup_ok', true), '') = '1')
    ) THEN RAISE EXCEPTION 'Staff cannot make this change'; END IF;
    IF NEW.pickup_time IS DISTINCT FROM OLD.pickup_time OR NEW.prep_minutes IS DISTINCT FROM OLD.prep_minutes THEN
      RAISE EXCEPTION 'Staff cannot make this change';
    END IF;
  END IF;
  RETURN NEW;
END $function$;