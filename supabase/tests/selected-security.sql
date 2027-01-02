-- Regression checks use disposable tables; never change live orders or outlets.
DO $tests$
DECLARE
  prior_sub text := current_setting('request.jwt.claim.sub', true);
  test_user uuid := gen_random_uuid();
  paid_order uuid;
  target uuid;
  item record;
  blocked boolean;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', test_user::text, true);
  CREATE TEMP TABLE security_test_outlets (LIKE public.restaurants INCLUDING DEFAULTS) ON COMMIT DROP;
  CREATE TRIGGER security_test_outlet_guard BEFORE UPDATE ON security_test_outlets
    FOR EACH ROW EXECUTE FUNCTION public.guard_restaurant_status();
  INSERT INTO security_test_outlets (owner_id, name, address, merchant_type)
    VALUES (test_user, 'Security test', 'Disposable fixture', 'grocery') RETURNING id INTO target;
  blocked := false;
  BEGIN
    UPDATE security_test_outlets SET merchant_type = 'restaurant' WHERE id = target;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Only Munchii admins can change the outlet type after registration' THEN RAISE; END IF;
    blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Owner changed the Coin reward tier'; END IF;
  UPDATE security_test_outlets SET name = 'Ordinary outlet edit' WHERE id = target;

  CREATE TEMP TABLE security_test_orders (LIKE public.orders INCLUDING DEFAULTS) ON COMMIT DROP;
  CREATE TRIGGER security_test_order_guard BEFORE UPDATE ON security_test_orders
    FOR EACH ROW EXECUTE FUNCTION public.guard_order_update();
  INSERT INTO security_test_orders (total_amount, status) VALUES (100, 'completed') RETURNING id INTO target;
  blocked := false;
  BEGIN
    UPDATE security_test_orders SET status = 'ready_for_pickup' WHERE id = target;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'This order status change is not allowed' THEN RAISE; END IF;
    blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Completed order was reopened'; END IF;
  INSERT INTO security_test_orders (total_amount, status) VALUES (100, 'cancelled') RETURNING id INTO target;
  blocked := false;
  BEGIN
    UPDATE security_test_orders SET status = 'accepted' WHERE id = target;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'This order status change is not allowed' THEN RAISE; END IF;
    blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Cancelled order was reopened'; END IF;
  INSERT INTO security_test_orders (total_amount, status) VALUES (100, 'placed') RETURNING id INTO target;
  UPDATE security_test_orders SET status = 'cancelled' WHERE id = target;
  IF NOT EXISTS (SELECT 1 FROM security_test_orders WHERE id = target AND status = 'cancelled') THEN
    RAISE EXCEPTION 'New order rejection failed';
  END IF;

  SELECT order_id INTO paid_order FROM public.payments WHERE status IN ('paid','captured') LIMIT 1;
  IF paid_order IS NULL THEN RAISE EXCEPTION 'No paid order available to check forward progress'; END IF;
  INSERT INTO security_test_orders (id, total_amount, status) VALUES (paid_order, 100, 'placed');
  UPDATE security_test_orders SET status = 'accepted' WHERE id = paid_order;
  UPDATE security_test_orders SET status = 'preparing' WHERE id = paid_order;
  UPDATE security_test_orders SET status = 'ready_for_pickup' WHERE id = paid_order;
  blocked := false;
  BEGIN
    UPDATE security_test_orders SET status = 'completed' WHERE id = paid_order;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'This order status change is not allowed' THEN RAISE; END IF;
    blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Pickup completed without handover authorization'; END IF;
  PERFORM set_config('munchii.pickup_ok', '1', true);
  UPDATE security_test_orders SET status = 'completed' WHERE id = paid_order;
  PERFORM set_config('munchii.pickup_ok', '', true);
  IF NOT EXISTS (SELECT 1 FROM security_test_orders WHERE id = paid_order AND status = 'completed') THEN
    RAISE EXCEPTION 'Authorized pickup failed';
  END IF;

  FOR item IN SELECT r.id FROM public.restaurants r WHERE NOT r.is_active LOOP
    IF EXISTS (SELECT 1 FROM public.smart_food_search(item.id, 'a', 50, 0)) THEN
      RAISE EXCEPTION 'Offline catalogue search leaked rows';
    END IF;
  END LOOP;
  SELECT m.id, m.name, m.restaurant_id INTO item FROM public.menu_items m
    JOIN public.restaurants r ON r.id = m.restaurant_id
    WHERE r.is_active AND m.available AND length(m.name) <= 80 LIMIT 1;
  IF item.id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.smart_food_search(item.restaurant_id, item.name, 50, 0) s WHERE s.item_id = item.id
  ) THEN RAISE EXCEPTION 'Active outlet exact search failed'; END IF;
  PERFORM set_config('request.jwt.claim.sub', coalesce(prior_sub, ''), true);
  RAISE NOTICE 'Selected security regressions passed; no live rows changed';
END
$tests$;
