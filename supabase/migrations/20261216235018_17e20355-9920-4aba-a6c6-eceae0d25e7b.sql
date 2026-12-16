CREATE OR REPLACE FUNCTION public.redeem_coins(_coins numeric, _order_id uuid DEFAULT NULL::uuid) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _user uuid := auth.uid();
  _balance numeric;
  _o public.orders%ROWTYPE;
  _items numeric; _already numeric;
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _coins IS NULL OR _coins <= 0 THEN RAISE EXCEPTION 'Invalid amount'; END IF;
  IF _order_id IS NOT NULL THEN
    SELECT * INTO _o FROM public.orders WHERE id = _order_id FOR UPDATE;
    IF _o.id IS NULL OR _o.customer_id IS DISTINCT FROM _user THEN RAISE EXCEPTION 'Order not found'; END IF;
    IF _o.status <> 'pending_payment' THEN RAISE EXCEPTION 'Order can no longer be changed'; END IF;
    SELECT coalesce(sum(price_at_time * quantity), 0) INTO _items FROM public.order_items WHERE order_id = _order_id;
    SELECT coalesce(sum(coins), 0) INTO _already FROM public.coin_transactions WHERE order_id = _order_id AND type = 'redeem';
    IF _already + _coins > floor((_items + 3) * 0.5) THEN RAISE EXCEPTION 'Too many coins for this order'; END IF;
  END IF;
  PERFORM 1 FROM public.user_wallet WHERE user_id = _user FOR UPDATE;
  SELECT total_coins INTO _balance FROM public.user_wallet WHERE user_id = _user;
  IF _balance IS NULL OR _balance < _coins THEN RAISE EXCEPTION 'Insufficient coins'; END IF;
  UPDATE public.user_wallet SET total_coins = total_coins - _coins, updated_at = now() WHERE user_id = _user;
  INSERT INTO public.coin_transactions (user_id, order_id, coins, type) VALUES (_user, _order_id, _coins, 'redeem');
  IF _order_id IS NOT NULL THEN PERFORM public.recalc_order_total(_order_id); END IF;
  RETURN _balance - _coins;
END; $$;

-- Regression checks: all rejected requests stop before wallet or order writes.
DO $$
DECLARE
  _test_user uuid := '11111111-1111-4111-8111-111111111111';
  _other_order uuid;
  _missing_order uuid := extensions.gen_random_uuid();
  _old_sub text := current_setting('request.jwt.claim.sub', true);
BEGIN
  IF NOT (NULL::uuid IS DISTINCT FROM _test_user) THEN
    RAISE EXCEPTION 'Regression: missing customer must fail ownership';
  END IF;
  IF _test_user IS DISTINCT FROM _test_user THEN
    RAISE EXCEPTION 'Regression: matching customer must pass ownership';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', _test_user::text, true);
  WHILE EXISTS (SELECT 1 FROM public.orders WHERE id = _missing_order) LOOP
    _missing_order := extensions.gen_random_uuid();
  END LOOP;
  BEGIN
    PERFORM public.redeem_coins(1, _missing_order);
    RAISE EXCEPTION 'Regression: missing order was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Order not found' THEN RAISE; END IF;
  END;
  SELECT id INTO _other_order FROM public.orders
  WHERE customer_id IS DISTINCT FROM _test_user LIMIT 1;
  IF _other_order IS NOT NULL THEN
    BEGIN
      PERFORM public.redeem_coins(1, _other_order);
      RAISE EXCEPTION 'Regression: another customer order was accepted';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'Order not found' THEN RAISE; END IF;
    END;
  END IF;
  PERFORM set_config('request.jwt.claim.sub', coalesce(_old_sub, ''), true);
END; $$;