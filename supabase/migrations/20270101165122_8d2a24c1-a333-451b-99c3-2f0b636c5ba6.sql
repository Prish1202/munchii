ALTER TABLE public.coin_program_settings
  ADD COLUMN IF NOT EXISTS transfer_min_coins numeric NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS transfer_max_coins numeric NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS transfer_daily_limit numeric NOT NULL DEFAULT 200,
  ADD COLUMN IF NOT EXISTS transfer_monthly_limit numeric,
  ADD COLUMN IF NOT EXISTS transfer_hourly_count integer NOT NULL DEFAULT 10;

CREATE OR REPLACE FUNCTION public.set_coin_transfer_limits(_min_coins numeric, _max_coins numeric, _daily_limit numeric, _monthly_limit numeric, _hourly_count integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _actor uuid := auth.uid();
  _claims text := current_setting('request.jwt.claims', true);
BEGIN
  IF _actor IS NOT NULL AND NOT public.has_role(_actor, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Only Munchii admins can configure Coin transfer limits'; END IF;
  IF _actor IS NULL AND _claims IS NOT NULL AND _claims <> '' AND (_claims::jsonb ->> 'role') <> 'service_role' THEN RAISE EXCEPTION 'Only the verified Munchii server can configure Coin transfer limits'; END IF;
  IF _min_coins IS NULL OR _min_coins < 1 OR _min_coins <> floor(_min_coins) THEN RAISE EXCEPTION 'Minimum transfer must be a positive whole number'; END IF;
  IF _max_coins IS NULL OR _max_coins < _min_coins OR _max_coins <> floor(_max_coins) THEN RAISE EXCEPTION 'Maximum transfer must be at least the minimum'; END IF;
  IF _daily_limit IS NULL OR _daily_limit < _max_coins OR _daily_limit <> floor(_daily_limit) THEN RAISE EXCEPTION 'Daily limit must be at least the per-transfer maximum'; END IF;
  IF _monthly_limit IS NOT NULL AND (_monthly_limit < _daily_limit OR _monthly_limit <> floor(_monthly_limit)) THEN RAISE EXCEPTION 'Monthly limit must be at least the daily limit'; END IF;
  IF _hourly_count IS NULL OR _hourly_count < 1 OR _hourly_count > 1000 THEN RAISE EXCEPTION 'Hourly transfer count must be between 1 and 1000'; END IF;
  UPDATE public.coin_program_settings SET transfer_min_coins = _min_coins, transfer_max_coins = _max_coins, transfer_daily_limit = _daily_limit, transfer_monthly_limit = _monthly_limit, transfer_hourly_count = _hourly_count, updated_by = _actor, updated_at = now() WHERE id = true;
END $$;
REVOKE ALL ON FUNCTION public.set_coin_transfer_limits(numeric,numeric,numeric,numeric,integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_coin_transfer_limits(numeric,numeric,numeric,numeric,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.get_coin_transfer_eligibility()
RETURNS TABLE(eligible boolean, has_phone boolean, account_age_days integer, completed_orders bigint, min_coins numeric, max_coins numeric, daily_limit numeric, monthly_limit numeric, daily_used numeric, monthly_used numeric, hourly_count integer, hourly_used bigint)
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $$
DECLARE
  _user uuid := auth.uid();
  _profile record;
  _settings public.coin_program_settings%ROWTYPE;
  _completed bigint;
  _daily_start timestamptz;
  _month_start timestamptz;
  _daily numeric;
  _monthly numeric;
  _hourly bigint;
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT p.created_at, c.phone INTO _profile FROM public.profiles p LEFT JOIN public.user_contact_info c ON c.user_id = p.id WHERE p.id = _user;
  SELECT * INTO _settings FROM public.coin_program_settings WHERE id = true;
  SELECT count(*) INTO _completed FROM public.orders WHERE customer_id = _user AND status = 'completed';
  _daily_start := date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  _month_start := date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  SELECT coalesce(sum(coins), 0) INTO _daily FROM public.coin_transactions WHERE user_id = _user AND type = 'transfer' AND direction = 'debit' AND created_at >= _daily_start;
  SELECT coalesce(sum(coins), 0) INTO _monthly FROM public.coin_transactions WHERE user_id = _user AND type = 'transfer' AND direction = 'debit' AND created_at >= _month_start;
  SELECT count(*) INTO _hourly FROM public.coin_transactions WHERE user_id = _user AND type = 'transfer' AND direction = 'debit' AND created_at >= now() - interval '1 hour';
  RETURN QUERY SELECT
    (_profile.created_at IS NOT NULL AND _profile.created_at <= now() - interval '3 days'
      AND NULLIF(btrim(coalesce(_profile.phone, '')), '') IS NOT NULL
      AND _completed > 0 AND _settings.transfer_monthly_limit IS NOT NULL
      AND _daily < _settings.transfer_daily_limit AND _monthly < _settings.transfer_monthly_limit
      AND _hourly < _settings.transfer_hourly_count),
    NULLIF(btrim(coalesce(_profile.phone, '')), '') IS NOT NULL,
    coalesce(floor(extract(epoch from (now() - _profile.created_at)) / 86400), 0)::integer,
    _completed,
    _settings.transfer_min_coins, _settings.transfer_max_coins, _settings.transfer_daily_limit, _settings.transfer_monthly_limit,
    _daily, _monthly, _settings.transfer_hourly_count, _hourly;
END $$;
REVOKE ALL ON FUNCTION public.get_coin_transfer_eligibility() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_coin_transfer_eligibility() TO authenticated;

CREATE OR REPLACE FUNCTION public.quote_coin_redemption_sources(_restaurant_id uuid, _sources jsonb, _max_value numeric DEFAULT NULL)
RETURNS TABLE(total_coins numeric, value_amount numeric, max_value numeric, available_coins numeric, is_valid boolean, message text, sources jsonb)
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $$
DECLARE
  _user uuid := auth.uid();
  _target public.restaurants%ROWTYPE;
  _settings public.coin_program_settings%ROWTYPE;
  _source record;
  _source_id uuid;
  _source_coins numeric;
  _source_available numeric;
  _source_value numeric;
  _rate numeric;
  _total_coins numeric := 0;
  _total_value numeric := 0;
  _available numeric := 0;
  _valid boolean := true;
  _message text := '';
  _source_quotes jsonb := '[]'::jsonb;
  _source_keys text[] := '{}';
  _key text;
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _restaurant_id IS NULL THEN RAISE EXCEPTION 'Outlet is required'; END IF;
  IF _sources IS NULL OR jsonb_typeof(_sources) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Coin sources must be a list'; END IF;
  SELECT * INTO _target FROM public.restaurants WHERE id = _restaurant_id;
  IF _target.id IS NULL THEN RAISE EXCEPTION 'Outlet not found'; END IF;
  SELECT * INTO _settings FROM public.coin_program_settings WHERE id = true;

  FOR _source IN SELECT value FROM jsonb_array_elements(_sources) LOOP
    _source_id := NULLIF(_source.value->>'restaurant_id', '')::uuid;
    _source_coins := coalesce((_source.value->>'coins')::numeric, 0);
    _key := coalesce(_source.value->>'restaurant_id', '');
    IF _key = ANY(_source_keys) THEN RAISE EXCEPTION 'Choose each outlet only once'; END IF;
    _source_keys := _source_keys || _key;
    IF _source_coins < 0 OR _source_coins <> floor(_source_coins) THEN RAISE EXCEPTION 'Coins must be whole numbers'; END IF;
    IF _source_id IS NOT NULL AND _source_id <> _restaurant_id AND NOT _target.cross_outlet_coins_enabled THEN
      _valid := false; _message := 'This outlet does not accept Coins from other outlets';
    END IF;
    SELECT coalesce(sum(remaining_coins), 0) INTO _source_available FROM public.coin_lots WHERE owner_id = _user AND remaining_coins > 0 AND restaurant_id IS NOT DISTINCT FROM _source_id;
    _rate := CASE WHEN _source_id IS NULL OR _source_id = _restaurant_id THEN coalesce(_settings.same_outlet_coin_value, 1) ELSE coalesce(_settings.cross_outlet_coin_value, 0.5) END;
    _source_value := _source_coins * _rate;
    _total_coins := _total_coins + _source_coins;
    _total_value := _total_value + _source_value;
    _available := _available + _source_available;
    IF _source_coins > _source_available THEN _valid := false; _message := 'One of these Coin sources does not have enough available Coins'; END IF;
    _source_quotes := _source_quotes || jsonb_build_object('restaurant_id', _source_id, 'requested_coins', _source_coins, 'value_amount', _source_value, 'available_coins', _source_available, 'remaining_coins', greatest(_source_available - _source_coins, 0));
  END LOOP;
  IF _max_value IS NOT NULL AND _total_value > _max_value THEN _valid := false; _message := 'Coin discount exceeds the eligible payable amount'; END IF;
  RETURN QUERY SELECT _total_coins, _total_value, _max_value, _available, _valid, _message, _source_quotes;
END $$;
REVOKE ALL ON FUNCTION public.quote_coin_redemption_sources(uuid,jsonb,numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.quote_coin_redemption_sources(uuid,jsonb,numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public._redeem_coins(_user uuid, _coins numeric, _order_id uuid, _sources jsonb)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _balance numeric;
  _o public.orders%ROWTYPE;
  _target public.restaurants%ROWTYPE;
  _settings public.coin_program_settings%ROWTYPE;
  _items numeric;
  _max_value numeric;
  _existing record;
  _lot record;
  _source record;
  _source_id uuid;
  _source_coins numeric;
  _source_keys text[] := '{}';
  _key text;
  _remaining numeric;
  _take numeric;
  _rate numeric;
  _total_value numeric := 0;
  _lot_ids uuid[] := '{}';
  _takes numeric[] := '{}';
  _redeem_id uuid;
  _i integer;
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _order_id IS NULL THEN RAISE EXCEPTION 'An order is required for Coin redemption'; END IF;
  SELECT * INTO _o FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF _o.id IS NULL OR _o.customer_id IS DISTINCT FROM _user THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF _o.status <> 'pending_payment' THEN RAISE EXCEPTION 'Order can no longer be changed'; END IF;

  SELECT * INTO _existing FROM public.coin_transactions WHERE order_id = _order_id AND type = 'redeem' AND direction = 'debit' ORDER BY created_at LIMIT 1;
  IF FOUND THEN
    IF (_sources IS NULL AND _existing.coins = _coins) OR (_sources IS NOT NULL AND _existing.metadata->'sources' = _sources) THEN
      SELECT total_coins INTO _balance FROM public.user_wallet WHERE user_id = _user;
      RETURN _balance;
    END IF;
    RAISE EXCEPTION 'Coins have already been redeemed on this order';
  END IF;

  SELECT * INTO _target FROM public.restaurants WHERE id = _o.restaurant_id;
  SELECT * INTO _settings FROM public.coin_program_settings WHERE id = true;
  SELECT coalesce(sum(price_at_time * quantity), 0) INTO _items FROM public.order_items WHERE order_id = _order_id;
  _max_value := floor((_items + 3) * coalesce(_settings.redemption_cap_percent, 50) / 100);

  IF _sources IS NOT NULL THEN
    IF jsonb_typeof(_sources) IS DISTINCT FROM 'array' OR jsonb_array_length(_sources) = 0 THEN RAISE EXCEPTION 'Choose at least one Coin source'; END IF;
    _coins := 0;
    FOR _source IN SELECT value FROM jsonb_array_elements(_sources) LOOP
      _source_id := NULLIF(_source.value->>'restaurant_id', '')::uuid;
      _source_coins := coalesce((_source.value->>'coins')::numeric, 0);
      _key := coalesce(_source.value->>'restaurant_id', '');
      IF _key = ANY(_source_keys) THEN RAISE EXCEPTION 'Choose each outlet only once'; END IF;
      _source_keys := _source_keys || _key;
      IF _source_coins <= 0 OR _source_coins <> floor(_source_coins) THEN RAISE EXCEPTION 'Each Coin source must have a positive whole number'; END IF;
      IF _source_id IS NOT NULL AND _source_id <> _o.restaurant_id AND NOT _target.cross_outlet_coins_enabled THEN RAISE EXCEPTION 'This outlet does not accept Coins from other outlets'; END IF;
      _coins := _coins + _source_coins;
    END LOOP;
  END IF;
  IF _coins IS NULL OR _coins <= 0 OR _coins <> floor(_coins) THEN RAISE EXCEPTION 'Coins must be a positive whole number'; END IF;

  SELECT total_coins INTO _balance FROM public.user_wallet WHERE user_id = _user FOR UPDATE;
  IF _balance IS NULL OR _balance < _coins THEN RAISE EXCEPTION 'Insufficient coins'; END IF;

  _remaining := _coins;
  IF _sources IS NULL THEN
    FOR _lot IN
      SELECT l.* FROM public.coin_lots l
      WHERE l.owner_id = _user AND l.remaining_coins > 0
        AND (l.restaurant_id = _o.restaurant_id OR l.restaurant_id IS NULL OR (_target.cross_outlet_coins_enabled AND l.restaurant_id IS DISTINCT FROM _o.restaurant_id))
      ORDER BY (l.restaurant_id = _o.restaurant_id OR l.restaurant_id IS NULL) DESC, l.created_at, l.id
      FOR UPDATE
    LOOP
      EXIT WHEN _remaining <= 0;
      _take := least(_remaining, _lot.remaining_coins);
      _rate := CASE WHEN _lot.restaurant_id IS NULL OR _lot.restaurant_id = _o.restaurant_id THEN coalesce(_settings.same_outlet_coin_value, 1) ELSE coalesce(_settings.cross_outlet_coin_value, 0.5) END;
      _lot_ids := _lot_ids || _lot.id; _takes := _takes || _take;
      _total_value := _total_value + _take * _rate;
      _remaining := _remaining - _take;
    END LOOP;
  ELSE
    FOR _source IN SELECT value FROM jsonb_array_elements(_sources) LOOP
      _source_id := NULLIF(_source.value->>'restaurant_id', '')::uuid;
      _remaining := (_source.value->>'coins')::numeric;
      FOR _lot IN
        SELECT l.* FROM public.coin_lots l
        WHERE l.owner_id = _user AND l.remaining_coins > 0 AND l.restaurant_id IS NOT DISTINCT FROM _source_id
        ORDER BY l.created_at, l.id FOR UPDATE
      LOOP
        EXIT WHEN _remaining <= 0;
        _take := least(_remaining, _lot.remaining_coins);
        _rate := CASE WHEN _lot.restaurant_id IS NULL OR _lot.restaurant_id = _o.restaurant_id THEN coalesce(_settings.same_outlet_coin_value, 1) ELSE coalesce(_settings.cross_outlet_coin_value, 0.5) END;
        _lot_ids := _lot_ids || _lot.id; _takes := _takes || _take;
        _total_value := _total_value + _take * _rate;
        _remaining := _remaining - _take;
      END LOOP;
      IF _remaining > 0 THEN RAISE EXCEPTION 'Insufficient Coins in one of the selected outlets'; END IF;
    END LOOP;
  END IF;
  IF _remaining > 0 AND _sources IS NULL THEN RAISE EXCEPTION 'Insufficient eligible Coins for this outlet'; END IF;
  IF _total_value > _max_value THEN RAISE EXCEPTION 'Coin discount exceeds the order redemption limit'; END IF;

  INSERT INTO public.coin_transactions (user_id, order_id, coins, type, direction, value_amount, idempotency_key, metadata)
  VALUES (_user, _order_id, _coins, 'redeem', 'debit', round(_total_value, 2), 'order:' || _order_id::text || ':redeem', jsonb_build_object('redemption_restaurant_id', _o.restaurant_id) || CASE WHEN _sources IS NOT NULL THEN jsonb_build_object('sources', _sources) ELSE '{}'::jsonb END)
  RETURNING id INTO _redeem_id;

  FOR _i IN 1..coalesce(array_length(_lot_ids, 1), 0) LOOP
    UPDATE public.coin_lots SET remaining_coins = remaining_coins - _takes[_i] WHERE id = _lot_ids[_i];
    INSERT INTO public.coin_lot_consumptions (user_id, lot_id, transaction_id, coins) VALUES (_user, _lot_ids[_i], _redeem_id, _takes[_i]);
  END LOOP;
  UPDATE public.user_wallet SET total_coins = total_coins - _coins, updated_at = now() WHERE user_id = _user;
  PERFORM public.recalc_order_total(_order_id);
  RETURN _balance - _coins;
END $$;
REVOKE ALL ON FUNCTION public._redeem_coins(uuid,numeric,uuid,jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._redeem_coins(uuid,numeric,uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.redeem_coins(_coins numeric, _order_id uuid DEFAULT NULL::uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN public._redeem_coins(auth.uid(), _coins, _order_id, NULL);
END $$;
REVOKE ALL ON FUNCTION public.redeem_coins(numeric,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coins(numeric,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.redeem_coins_by_source(_order_id uuid, _sources jsonb)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN public._redeem_coins(auth.uid(), NULL, _order_id, _sources);
END $$;
REVOKE ALL ON FUNCTION public.redeem_coins_by_source(uuid,jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coins_by_source(uuid,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.transfer_coins(_sender_id uuid, _recipient_id uuid, _coins numeric, _transfer_id uuid DEFAULT NULL::uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _balance numeric;
  _lot_balance numeric;
  _lot record;
  _left numeric;
  _take numeric;
  _debit_id uuid;
  _credit_id uuid;
  _transfer uuid := coalesce(_transfer_id, gen_random_uuid());
  _settings public.coin_program_settings%ROWTYPE;
  _profile record;
  _day_start timestamptz;
  _month_start timestamptz;
  _daily_used numeric;
  _monthly_used numeric;
  _hourly_used bigint;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> _sender_id THEN RAISE EXCEPTION 'Not authorized to transfer these Coins'; END IF;
  IF auth.uid() IS NULL AND current_setting('request.jwt.claims', true) IS NOT NULL AND current_setting('request.jwt.claims', true) <> '' THEN
    IF current_setting('request.jwt.claims', true)::jsonb ->> 'role' <> 'service_role' THEN RAISE EXCEPTION 'Not authorized to transfer these Coins'; END IF;
  END IF;
  IF _recipient_id IS NULL OR _recipient_id = _sender_id THEN RAISE EXCEPTION 'Choose another recipient'; END IF;
  IF EXISTS (SELECT 1 FROM public.coin_transactions WHERE idempotency_key = 'transfer:' || _transfer::text) THEN RETURN; END IF;
  SELECT * INTO _settings FROM public.coin_program_settings WHERE id = true;
  IF _settings.transfer_monthly_limit IS NULL THEN RAISE EXCEPTION 'Monthly Coin transfer limit is not configured'; END IF;
  IF _coins IS NULL OR _coins < _settings.transfer_min_coins OR _coins > _settings.transfer_max_coins OR _coins <> floor(_coins) THEN RAISE EXCEPTION 'Coin amount is outside the configured transfer limits'; END IF;

  SELECT p.created_at, c.phone INTO _profile FROM public.profiles p LEFT JOIN public.user_contact_info c ON c.user_id = p.id WHERE p.id = _sender_id;
  IF _profile.created_at IS NULL OR _profile.created_at > now() - interval '3 days' THEN RAISE EXCEPTION 'Your account must be at least 3 days old to transfer Coins'; END IF;
  IF NULLIF(btrim(coalesce(_profile.phone, '')), '') IS NULL THEN RAISE EXCEPTION 'Add a phone number to your profile before transferring Coins'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orders WHERE customer_id = _sender_id AND status = 'completed') THEN RAISE EXCEPTION 'Complete at least one order before transferring Coins'; END IF;

  _day_start := date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  _month_start := date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  SELECT coalesce(sum(coins), 0) INTO _daily_used FROM public.coin_transactions WHERE user_id = _sender_id AND type = 'transfer' AND direction = 'debit' AND created_at >= _day_start;
  SELECT coalesce(sum(coins), 0) INTO _monthly_used FROM public.coin_transactions WHERE user_id = _sender_id AND type = 'transfer' AND direction = 'debit' AND created_at >= _month_start;
  SELECT count(*) INTO _hourly_used FROM public.coin_transactions WHERE user_id = _sender_id AND type = 'transfer' AND direction = 'debit' AND created_at >= now() - interval '1 hour';
  IF _hourly_used >= _settings.transfer_hourly_count THEN RAISE EXCEPTION 'Hourly Coin transfer limit reached'; END IF;
  IF _daily_used + _coins > _settings.transfer_daily_limit THEN RAISE EXCEPTION 'Daily Coin transfer limit reached'; END IF;
  IF _monthly_used + _coins > _settings.transfer_monthly_limit THEN RAISE EXCEPTION 'Monthly Coin transfer limit reached'; END IF;

  SELECT total_coins INTO _balance FROM public.user_wallet WHERE user_id = _sender_id FOR UPDATE;
  IF _balance IS NULL OR _balance < _coins THEN RAISE EXCEPTION 'Insufficient coins'; END IF;
  SELECT coalesce(sum(remaining_coins), 0) INTO _lot_balance FROM public.coin_lots WHERE owner_id = _sender_id AND remaining_coins > 0;
  IF _lot_balance < _coins THEN RAISE EXCEPTION 'Coin origin records are incomplete; please contact Munchii'; END IF;

  INSERT INTO public.coin_transactions (user_id, coins, type, direction, transfer_id, idempotency_key, metadata)
  VALUES (_sender_id, _coins, 'transfer', 'debit', _transfer, 'transfer:' || _transfer::text, jsonb_build_object('recipient_id', _recipient_id)) RETURNING id INTO _debit_id;
  _left := _coins;
  FOR _lot IN SELECT * FROM public.coin_lots WHERE owner_id = _sender_id AND remaining_coins > 0 ORDER BY created_at, id FOR UPDATE LOOP
    EXIT WHEN _left <= 0;
    _take := least(_left, _lot.remaining_coins);
    UPDATE public.coin_lots SET remaining_coins = remaining_coins - _take WHERE id = _lot.id;
    INSERT INTO public.coin_lot_consumptions (user_id, lot_id, transaction_id, coins) VALUES (_sender_id, _lot.id, _debit_id, _take);
    INSERT INTO public.coin_transactions (user_id, coins, type, restaurant_id, direction, related_transaction_id, transfer_id, idempotency_key, metadata)
    VALUES (_recipient_id, _take, 'transfer', _lot.restaurant_id, 'credit', _debit_id, _transfer, 'transfer:' || _transfer::text || ':credit:' || _lot.id::text, jsonb_build_object('sender_id', _sender_id, 'origin_transaction_id', coalesce(_lot.origin_transaction_id, _lot.source_transaction_id))) RETURNING id INTO _credit_id;
    INSERT INTO public.coin_lots (owner_id, source_transaction_id, origin_transaction_id, restaurant_id, original_coins, remaining_coins, is_legacy)
    VALUES (_recipient_id, _credit_id, coalesce(_lot.origin_transaction_id, _lot.source_transaction_id), _lot.restaurant_id, _take, _take, _lot.is_legacy);
    _left := _left - _take;
  END LOOP;
  UPDATE public.user_wallet SET total_coins = total_coins - _coins, updated_at = now() WHERE user_id = _sender_id;
  INSERT INTO public.user_wallet (user_id) VALUES (_recipient_id) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.user_wallet SET total_coins = total_coins + _coins, updated_at = now() WHERE user_id = _recipient_id;
END $$;
REVOKE ALL ON FUNCTION public.transfer_coins(uuid,uuid,numeric,uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_coins(uuid,uuid,numeric,uuid) TO service_role;