REVOKE EXECUTE ON FUNCTION public.get_outlet_owner_name(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_outlet_owner_name(uuid) TO authenticated, service_role;

UPDATE public.menu_items SET discount_percent = LEAST(GREATEST(discount_percent, 0), 100)
WHERE discount_percent < 0 OR discount_percent > 100;

CREATE OR REPLACE FUNCTION public.validate_menu_item_discount()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.discount_percent IS NOT NULL AND (NEW.discount_percent < 0 OR NEW.discount_percent > 100) THEN
    RAISE EXCEPTION 'Discount must be between 0 and 100';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_validate_menu_item_discount ON public.menu_items;
CREATE TRIGGER trg_validate_menu_item_discount BEFORE INSERT OR UPDATE ON public.menu_items
FOR EACH ROW EXECUTE FUNCTION public.validate_menu_item_discount();

CREATE OR REPLACE FUNCTION public.secure_order_item_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _o public.orders%ROWTYPE; _m public.menu_items%ROWTYPE; _base numeric; _opt jsonb;
BEGIN
  SELECT * INTO _o FROM public.orders WHERE id = NEW.order_id;
  IF _o.id IS NULL THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF NEW.quantity IS NULL OR NEW.quantity < 1 OR NEW.quantity > 100 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
  SELECT * INTO _m FROM public.menu_items WHERE id = NEW.menu_item_id;
  IF _m.id IS NULL OR _m.restaurant_id IS DISTINCT FROM _o.restaurant_id THEN
    RAISE EXCEPTION 'Item does not belong to this restaurant';
  END IF;
  IF auth.uid() IS NOT NULL AND NOT has_role(auth.uid(), 'admin'::app_role) AND _o.status <> 'pending_payment' THEN
    RAISE EXCEPTION 'Order can no longer be changed';
  END IF;
  _base := _m.price;
  IF NEW.option_label IS NOT NULL THEN
    SELECT o INTO _opt FROM jsonb_array_elements(_m.quantity_options) o WHERE o->>'label' = NEW.option_label LIMIT 1;
    IF _opt IS NULL THEN RAISE EXCEPTION 'Invalid option'; END IF;
    _base := (_opt->>'price')::numeric;
  ELSIF _m.quantity_type <> 'FIXED' AND jsonb_array_length(_m.quantity_options) > 0 THEN
    RAISE EXCEPTION 'Please choose an option';
  END IF;
  NEW.price_at_time := round(_base * (1 - LEAST(GREATEST(coalesce(_m.discount_percent, 0), 0), 100) / 100.0), 2);
  RETURN NEW;
END; $function$;