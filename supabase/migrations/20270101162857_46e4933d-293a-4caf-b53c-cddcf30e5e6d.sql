CREATE OR REPLACE FUNCTION public._record_grocery_coin_funding(_earn_id uuid, _merchant_percent numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _earn public.coin_transactions%ROWTYPE;
  _merchant_amount numeric;
  _platform_amount numeric;
BEGIN
  SELECT * INTO _earn FROM public.coin_transactions WHERE id = _earn_id AND type = 'earn';
  IF _earn.id IS NULL THEN RAISE EXCEPTION 'Coin earning entry not found'; END IF;
  IF _merchant_percent IS NULL OR _merchant_percent <= 0 OR _merchant_percent >= 100 THEN
    RAISE EXCEPTION 'Grocery funding must be shared by Munchii and the merchant';
  END IF;
  _merchant_amount := ROUND(_earn.coins * _merchant_percent / 100, 2);
  _platform_amount := _earn.coins - _merchant_amount;

  IF NOT EXISTS (SELECT 1 FROM public.coin_transactions WHERE idempotency_key = 'funding:' || _earn.id::text || ':merchant') THEN
    INSERT INTO public.coin_transactions (user_id, order_id, coins, type, restaurant_id, direction, value_amount, related_transaction_id, funding_source, idempotency_key, metadata)
    VALUES (_earn.user_id, _earn.order_id, 0, 'funding', _earn.restaurant_id, 'debit', _merchant_amount, _earn.id, 'merchant', 'funding:' || _earn.id::text || ':merchant', jsonb_build_object('coin_amount', _earn.coins, 'merchant_percent', _merchant_percent));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.coin_transactions WHERE idempotency_key = 'funding:' || _earn.id::text || ':platform') THEN
    INSERT INTO public.coin_transactions (user_id, order_id, coins, type, restaurant_id, direction, value_amount, related_transaction_id, funding_source, idempotency_key, metadata)
    VALUES (_earn.user_id, _earn.order_id, 0, 'funding', _earn.restaurant_id, 'debit', _platform_amount, _earn.id, 'platform', 'funding:' || _earn.id::text || ':platform', jsonb_build_object('coin_amount', _earn.coins, 'merchant_percent', _merchant_percent));
  END IF;
END $$;
REVOKE ALL ON FUNCTION public._record_grocery_coin_funding(uuid, numeric) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._record_grocery_coin_funding(uuid, numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.set_grocery_coin_funding(_merchant_percent numeric)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _pending record;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Only Munchii admins can configure grocery Coin funding';
  END IF;
  IF _merchant_percent IS NULL OR _merchant_percent <= 0 OR _merchant_percent >= 100 THEN
    RAISE EXCEPTION 'Merchant funding must be greater than 0 and less than 100 percent';
  END IF;
  UPDATE public.coin_program_settings
  SET grocery_merchant_funding_percent = _merchant_percent, updated_by = auth.uid()
  WHERE id = true;
  FOR _pending IN
    SELECT f.related_transaction_id AS earn_id
    FROM public.coin_transactions f
    WHERE f.type = 'funding' AND f.funding_source = 'pending' AND f.related_transaction_id IS NOT NULL
  LOOP
    PERFORM public._record_grocery_coin_funding(_pending.earn_id, _merchant_percent);
  END LOOP;
  RETURN _merchant_percent;
END $$;
REVOKE ALL ON FUNCTION public.set_grocery_coin_funding(numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_grocery_coin_funding(numeric) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.record_coin_settlement(_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _funding record;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Only Munchii admins can record Coin settlement';
  END IF;
  FOR _funding IN
    SELECT * FROM public.coin_transactions
    WHERE order_id = _order_id AND type = 'funding' AND funding_source IN ('merchant', 'platform')
  LOOP
    IF NOT EXISTS (SELECT 1 FROM public.coin_transactions WHERE idempotency_key = 'settlement:' || _funding.id::text) THEN
      INSERT INTO public.coin_transactions (user_id, order_id, coins, type, restaurant_id, direction, value_amount, related_transaction_id, funding_source, idempotency_key, metadata)
      VALUES (_funding.user_id, _funding.order_id, 0, 'settlement', _funding.restaurant_id, 'debit', _funding.value_amount, _funding.id, _funding.funding_source, 'settlement:' || _funding.id::text, jsonb_build_object('funding_entry', _funding.id));
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.record_coin_settlement(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_coin_settlement(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reward_coins_on_completion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _settings public.coin_program_settings%ROWTYPE;
  _merchant_type public.merchant_type;
  _rate numeric;
  _coins numeric;
  _item_total numeric;
  _earn_id uuid;
BEGIN
  IF NEW.status <> 'completed' OR OLD.status IS NOT DISTINCT FROM 'completed' OR NEW.customer_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.coin_transactions WHERE order_id = NEW.id AND type = 'earn') THEN
    RETURN NEW;
  END IF;
  SELECT * INTO _settings FROM public.coin_program_settings WHERE id = true;
  SELECT merchant_type INTO _merchant_type FROM public.restaurants WHERE id = NEW.restaurant_id;
  _rate := CASE WHEN _merchant_type = 'grocery' THEN COALESCE(_settings.grocery_reward_rate, 0.01) ELSE COALESCE(_settings.food_reward_rate, 0.03) END;
  _item_total := GREATEST(NEW.total_amount - 3, 0);
  _coins := ROUND(_item_total * _rate, 0);
  IF _coins <= 0 THEN RETURN NEW; END IF;

  INSERT INTO public.user_wallet (user_id) VALUES (NEW.customer_id) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.user_wallet SET total_coins = total_coins + _coins, updated_at = now() WHERE user_id = NEW.customer_id;

  INSERT INTO public.coin_transactions (user_id, order_id, coins, type, restaurant_id, direction, idempotency_key, metadata)
  VALUES (NEW.customer_id, NEW.id, _coins, 'earn', NEW.restaurant_id, 'credit', 'order:' || NEW.id::text || ':earn', jsonb_build_object('rate', _rate, 'merchant_type', _merchant_type))
  RETURNING id INTO _earn_id;

  INSERT INTO public.coin_lots (owner_id, source_transaction_id, origin_transaction_id, restaurant_id, original_coins, remaining_coins, is_legacy)
  VALUES (NEW.customer_id, _earn_id, _earn_id, NEW.restaurant_id, _coins, _coins, false);

  IF _merchant_type = 'grocery' THEN
    IF _settings.grocery_merchant_funding_percent IS NULL THEN
      INSERT INTO public.coin_transactions (user_id, order_id, coins, type, restaurant_id, direction, value_amount, related_transaction_id, funding_source, idempotency_key, metadata)
      VALUES (NEW.customer_id, NEW.id, 0, 'funding', NEW.restaurant_id, 'debit', 0, _earn_id, 'pending', 'funding:' || _earn_id::text || ':pending', jsonb_build_object('coin_amount', _coins, 'reason', 'grocery_funding_split_not_configured'));
    ELSE
      PERFORM public._record_grocery_coin_funding(_earn_id, _settings.grocery_merchant_funding_percent);
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.quote_coin_redemption(_restaurant_id uuid, _coins numeric, _max_value numeric DEFAULT NULL)
RETURNS TABLE(requested_coins numeric, value_amount numeric, max_coins numeric, max_value numeric, available_coins numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE
  _user uuid := auth.uid();
  _target public.restaurants%ROWTYPE;
  _settings public.coin_program_settings%ROWTYPE;
  _lot record;
  _remaining numeric;
  _requested numeric;
  _value numeric := 0;
  _max_coins numeric := 0;
  _max_value_out numeric := 0;
  _available numeric := 0;
  _rate numeric;
  _take numeric;
  _room numeric;
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _restaurant_id IS NULL THEN RAISE EXCEPTION 'Outlet is required'; END IF;
  _requested := GREATEST(COALESCE(_coins, 0), 0);
  IF _requested <> FLOOR(_requested) THEN RAISE EXCEPTION 'Coins must be a whole number'; END IF;
  SELECT * INTO _target FROM public.restaurants WHERE id = _restaurant_id;
  IF _target.id IS NULL THEN RAISE EXCEPTION 'Outlet not found'; END IF;
  SELECT * INTO _settings FROM public.coin_program_settings WHERE id = true;
  _remaining := _requested;

  FOR _lot IN
    SELECT l.*
    FROM public.coin_lots l
    WHERE l.owner_id = _user AND l.remaining_coins > 0
      AND (l.restaurant_id = _restaurant_id OR l.restaurant_id IS NULL OR (_target.cross_outlet_coins_enabled AND l.restaurant_id IS DISTINCT FROM _restaurant_id))
    ORDER BY (l.restaurant_id = _restaurant_id OR l.restaurant_id IS NULL) DESC, l.created_at, l.id
  LOOP
    _rate := CASE WHEN _lot.restaurant_id IS NULL OR _lot.restaurant_id = _restaurant_id THEN COALESCE(_settings.same_outlet_coin_value, 1) ELSE COALESCE(_settings.cross_outlet_coin_value, 0.5) END;
    _available := _available + _lot.remaining_coins;
    IF _remaining > 0 THEN
      _take := LEAST(_remaining, _lot.remaining_coins);
      _remaining := _remaining - _take;
      _value := _value + _take * _rate;
    END IF;
    IF _max_value IS NULL THEN
      _max_coins := _max_coins + _lot.remaining_coins;
      _max_value_out := _max_value_out + _lot.remaining_coins * _rate;
    ELSE
      _room := GREATEST(_max_value - _max_value_out, 0);
      _take := LEAST(_lot.remaining_coins, GREATEST(FLOOR(_room / _rate), 0));
      _max_coins := _max_coins + _take;
      _max_value_out := _max_value_out + _take * _rate;
    END IF;
  END LOOP;

  RETURN QUERY SELECT _requested, _value, _max_coins, _max_value_out, _available;
END $$;
REVOKE ALL ON FUNCTION public.quote_coin_redemption(uuid, numeric, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.quote_coin_redemption(uuid, numeric, numeric) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.redeem_coins(_coins numeric, _order_id uuid DEFAULT NULL::uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _user uuid := auth.uid();
  _balance numeric;
  _o public.orders%ROWTYPE;
  _target public.restaurants%ROWTYPE;
  _settings public.coin_program_settings%ROWTYPE;
  _items numeric;
  _max_value numeric;
  _existing_coins numeric;
  _lot record;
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
  IF _coins IS NULL OR _coins <= 0 OR _coins <> FLOOR(_coins) THEN RAISE EXCEPTION 'Coins must be a positive whole number'; END IF;

  SELECT * INTO _o FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF _o.id IS NULL OR _o.customer_id IS DISTINCT FROM _user THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF _o.status <> 'pending_payment' THEN RAISE EXCEPTION 'Order can no longer be changed'; END IF;

  SELECT coalesce(sum(coins), 0) INTO _existing_coins FROM public.coin_transactions WHERE order_id = _order_id AND type = 'redeem';
  IF _existing_coins > 0 THEN
    IF _existing_coins = _coins THEN
      SELECT total_coins INTO _balance FROM public.user_wallet WHERE user_id = _user;
      RETURN _balance;
    END IF;
    RAISE EXCEPTION 'Coins have already been redeemed on this order';
  END IF;

  SELECT * INTO _target FROM public.restaurants WHERE id = _o.restaurant_id;
  SELECT * INTO _settings FROM public.coin_program_settings WHERE id = true;
  SELECT coalesce(sum(price_at_time * quantity), 0) INTO _items FROM public.order_items WHERE order_id = _order_id;
  _max_value := FLOOR((_items + 3) * COALESCE(_settings.redemption_cap_percent, 50) / 100);

  SELECT total_coins INTO _balance FROM public.user_wallet WHERE user_id = _user FOR UPDATE;
  IF _balance IS NULL OR _balance < _coins THEN RAISE EXCEPTION 'Insufficient coins'; END IF;

  _remaining := _coins;
  FOR _lot IN
    SELECT l.*
    FROM public.coin_lots l
    WHERE l.owner_id = _user AND l.remaining_coins > 0
      AND (l.restaurant_id = _o.restaurant_id OR l.restaurant_id IS NULL OR (_target.cross_outlet_coins_enabled AND l.restaurant_id IS DISTINCT FROM _o.restaurant_id))
    ORDER BY (l.restaurant_id = _o.restaurant_id OR l.restaurant_id IS NULL) DESC, l.created_at, l.id
    FOR UPDATE
  LOOP
    EXIT WHEN _remaining <= 0;
    _take := LEAST(_remaining, _lot.remaining_coins);
    _rate := CASE WHEN _lot.restaurant_id IS NULL OR _lot.restaurant_id = _o.restaurant_id THEN COALESCE(_settings.same_outlet_coin_value, 1) ELSE COALESCE(_settings.cross_outlet_coin_value, 0.5) END;
    _lot_ids := _lot_ids || _lot.id;
    _takes := _takes || _take;
    _total_value := _total_value + _take * _rate;
    _remaining := _remaining - _take;
  END LOOP;

  IF _remaining > 0 THEN RAISE EXCEPTION 'Insufficient eligible Coins for this outlet'; END IF;
  IF _total_value > _max_value THEN RAISE EXCEPTION 'Coin discount exceeds the order redemption limit'; END IF;

  INSERT INTO public.coin_transactions (user_id, order_id, coins, type, direction, value_amount, idempotency_key, metadata)
  VALUES (_user, _order_id, _coins, 'redeem', 'debit', ROUND(_total_value, 2), 'order:' || _order_id::text || ':redeem', jsonb_build_object('redemption_restaurant_id', _o.restaurant_id))
  RETURNING id INTO _redeem_id;

  FOR _i IN 1..COALESCE(array_length(_lot_ids, 1), 0) LOOP
    UPDATE public.coin_lots SET remaining_coins = remaining_coins - _takes[_i] WHERE id = _lot_ids[_i];
    INSERT INTO public.coin_lot_consumptions (user_id, lot_id, transaction_id, coins)
    VALUES (_user, _lot_ids[_i], _redeem_id, _takes[_i]);
  END LOOP;

  UPDATE public.user_wallet SET total_coins = total_coins - _coins, updated_at = now() WHERE user_id = _user;
  PERFORM public.recalc_order_total(_order_id);
  RETURN _balance - _coins;
END $$;
REVOKE ALL ON FUNCTION public.redeem_coins(numeric, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coins(numeric, uuid) TO authenticated, service_role;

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
  _transfer uuid := COALESCE(_transfer_id, gen_random_uuid());
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> _sender_id THEN RAISE EXCEPTION 'Not authorized to transfer these Coins'; END IF;
  IF _recipient_id IS NULL OR _recipient_id = _sender_id THEN RAISE EXCEPTION 'Choose another recipient'; END IF;
  IF _coins IS NULL OR _coins < 10 OR _coins > 10000 OR _coins <> FLOOR(_coins) THEN RAISE EXCEPTION 'Transfers must be whole Coins between 10 and 10,000'; END IF;
  IF EXISTS (SELECT 1 FROM public.coin_transactions WHERE idempotency_key = 'transfer:' || _transfer::text) THEN RETURN; END IF;

  SELECT total_coins INTO _balance FROM public.user_wallet WHERE user_id = _sender_id FOR UPDATE;
  IF _balance IS NULL OR _balance < _coins THEN RAISE EXCEPTION 'Insufficient coins'; END IF;
  SELECT coalesce(sum(remaining_coins), 0) INTO _lot_balance FROM public.coin_lots WHERE owner_id = _sender_id AND remaining_coins > 0;
  IF _lot_balance < _coins THEN RAISE EXCEPTION 'Coin origin records are incomplete; please contact Munchii'; END IF;

  INSERT INTO public.coin_transactions (user_id, coins, type, direction, transfer_id, idempotency_key, metadata)
  VALUES (_sender_id, _coins, 'transfer', 'debit', _transfer, 'transfer:' || _transfer::text, jsonb_build_object('recipient_id', _recipient_id))
  RETURNING id INTO _debit_id;

  _left := _coins;
  FOR _lot IN
    SELECT * FROM public.coin_lots
    WHERE owner_id = _sender_id AND remaining_coins > 0
    ORDER BY created_at, id
    FOR UPDATE
  LOOP
    EXIT WHEN _left <= 0;
    _take := LEAST(_left, _lot.remaining_coins);
    UPDATE public.coin_lots SET remaining_coins = remaining_coins - _take WHERE id = _lot.id;
    INSERT INTO public.coin_lot_consumptions (user_id, lot_id, transaction_id, coins) VALUES (_sender_id, _lot.id, _debit_id, _take);

    INSERT INTO public.coin_transactions (user_id, coins, type, restaurant_id, direction, related_transaction_id, transfer_id, idempotency_key, metadata)
    VALUES (_recipient_id, _take, 'transfer', _lot.restaurant_id, 'credit', _debit_id, _transfer, 'transfer:' || _transfer::text || ':credit:' || _lot.id::text, jsonb_build_object('sender_id', _sender_id, 'origin_transaction_id', COALESCE(_lot.origin_transaction_id, _lot.source_transaction_id)))
    RETURNING id INTO _credit_id;
    INSERT INTO public.coin_lots (owner_id, source_transaction_id, origin_transaction_id, restaurant_id, original_coins, remaining_coins, is_legacy)
    VALUES (_recipient_id, _credit_id, COALESCE(_lot.origin_transaction_id, _lot.source_transaction_id), _lot.restaurant_id, _take, _take, _lot.is_legacy);
    _left := _left - _take;
  END LOOP;

  UPDATE public.user_wallet SET total_coins = total_coins - _coins, updated_at = now() WHERE user_id = _sender_id;
  INSERT INTO public.user_wallet (user_id) VALUES (_recipient_id) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.user_wallet SET total_coins = total_coins + _coins, updated_at = now() WHERE user_id = _recipient_id;
END $$;
REVOKE ALL ON FUNCTION public.transfer_coins(uuid, uuid, numeric, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.transfer_coins(uuid, uuid, numeric, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.recalc_order_total(_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _items numeric; _coins numeric;
BEGIN
  SELECT coalesce(sum(price_at_time * quantity), 0) INTO _items FROM public.order_items WHERE order_id = _order_id;
  SELECT coalesce(sum(coalesce(value_amount, coins)), 0) INTO _coins FROM public.coin_transactions WHERE order_id = _order_id AND type = 'redeem' AND direction = 'debit';
  UPDATE public.orders SET total_amount = GREATEST(_items + 3 - _coins, 0) WHERE id = _order_id;
END $$;

CREATE OR REPLACE FUNCTION public.reverse_order_coin_entries(_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _redeem record;
  _earn record;
  _use record;
  _reversal_id uuid;
  _recovered numeric;
  _lot_recovered numeric;
BEGIN
  FOR _redeem IN SELECT * FROM public.coin_transactions WHERE order_id = _order_id AND type = 'redeem' AND direction = 'debit' LOOP
    IF NOT EXISTS (SELECT 1 FROM public.coin_transactions WHERE idempotency_key = 'reversal:redeem:' || _redeem.id::text) THEN
      INSERT INTO public.coin_transactions (user_id, order_id, coins, type, direction, value_amount, related_transaction_id, idempotency_key, metadata)
      VALUES (_redeem.user_id, _order_id, _redeem.coins, 'reversal', 'credit', _redeem.value_amount, _redeem.id, 'reversal:redeem:' || _redeem.id::text, jsonb_build_object('reason', 'order_cancelled'))
      RETURNING id INTO _reversal_id;
      FOR _use IN SELECT * FROM public.coin_lot_consumptions WHERE transaction_id = _redeem.id LOOP
        UPDATE public.coin_lots SET remaining_coins = remaining_coins + _use.coins WHERE id = _use.lot_id;
      END LOOP;
      UPDATE public.user_wallet SET total_coins = total_coins + _redeem.coins, updated_at = now() WHERE user_id = _redeem.user_id;
    END IF;
  END LOOP;

  FOR _earn IN SELECT * FROM public.coin_transactions WHERE order_id = _order_id AND type = 'earn' AND direction = 'credit' LOOP
    IF NOT EXISTS (SELECT 1 FROM public.coin_transactions WHERE idempotency_key = 'reversal:earn:' || _earn.id::text) THEN
      SELECT coalesce(sum(remaining_coins), 0) INTO _recovered FROM public.coin_lots WHERE source_transaction_id = _earn.id;
      INSERT INTO public.coin_transactions (user_id, order_id, coins, type, restaurant_id, direction, related_transaction_id, idempotency_key, metadata)
      VALUES (_earn.user_id, _order_id, _earn.coins, 'reversal', _earn.restaurant_id, 'debit', _earn.id, 'reversal:earn:' || _earn.id::text, jsonb_build_object('reason', 'order_cancelled', 'origin_lot_recovered', _recovered, 'unrecovered_coins', GREATEST(_earn.coins - _recovered, 0)))
      RETURNING id INTO _reversal_id;
      FOR _use IN SELECT * FROM public.coin_lots WHERE source_transaction_id = _earn.id AND remaining_coins > 0 LOOP
        _lot_recovered := LEAST(_use.remaining_coins, _earn.coins);
        UPDATE public.coin_lots SET remaining_coins = remaining_coins - _lot_recovered WHERE id = _use.id;
        IF _lot_recovered > 0 THEN
          INSERT INTO public.coin_lot_consumptions (user_id, lot_id, transaction_id, coins) VALUES (_earn.user_id, _use.id, _reversal_id, _lot_recovered);
        END IF;
      END LOOP;
      UPDATE public.user_wallet SET total_coins = total_coins - _earn.coins, updated_at = now() WHERE user_id = _earn.user_id;
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.reverse_order_coin_entries(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_order_coin_entries(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.reverse_order_coins_on_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    PERFORM public.reverse_order_coin_entries(NEW.id);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_coin_ledger_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  RAISE EXCEPTION 'Coin ledger entries are immutable; create a reversal instead';
END $$;
CREATE TRIGGER trg_coin_ledger_immutable BEFORE UPDATE OR DELETE ON public.coin_transactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_coin_ledger_immutable();

CREATE OR REPLACE FUNCTION public.guard_coin_branding()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.coin_name IS NULL OR length(btrim(NEW.coin_name)) NOT BETWEEN 1 AND 40 THEN
    RAISE EXCEPTION 'Coin name must be between 1 and 40 characters';
  END IF;
  IF NEW.coin_color NOT IN ('coin', 'primary', 'accent', 'social', 'delivery') THEN
    RAISE EXCEPTION 'Choose a predefined Coin colour';
  END IF;
  IF NEW.coin_icon NOT IN ('coins', 'sparkles', 'star', 'crown', 'leaf', 'store') THEN
    RAISE EXCEPTION 'Choose a predefined Coin icon';
  END IF;
  IF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin'::public.app_role)
     AND NEW.cross_outlet_coins_enabled IS DISTINCT FROM OLD.cross_outlet_coins_enabled THEN
    RAISE EXCEPTION 'Only Munchii can change cross-outlet Coin participation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_coin_branding BEFORE INSERT OR UPDATE ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.guard_coin_branding();

CREATE TRIGGER trg_reverse_coins_on_cancel AFTER UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.reverse_order_coins_on_cancel();

CREATE INDEX coin_lots_origin_transaction_idx ON public.coin_lots (origin_transaction_id);
CREATE INDEX coin_transactions_related_transaction_idx ON public.coin_transactions (related_transaction_id);

DROP POLICY IF EXISTS "Users can view own Coin lots" ON public.coin_lots;
DROP POLICY IF EXISTS "Admins can view Coin lots" ON public.coin_lots;
CREATE POLICY "Users can view own Coin lots" ON public.coin_lots
  FOR SELECT TO authenticated USING ((select auth.uid()) = owner_id);
CREATE POLICY "Admins can view Coin lots" ON public.coin_lots
  FOR SELECT TO authenticated USING (public.has_role((select auth.uid()), 'admin'::public.app_role));
DROP POLICY IF EXISTS "Users can view own Coin usage" ON public.coin_lot_consumptions;
DROP POLICY IF EXISTS "Admins can view Coin usage" ON public.coin_lot_consumptions;
CREATE POLICY "Users can view own Coin usage" ON public.coin_lot_consumptions
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Admins can view Coin usage" ON public.coin_lot_consumptions
  FOR SELECT TO authenticated USING (public.has_role((select auth.uid()), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.notify_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _title text; _message text; _restaurant_name text; _owner_id uuid; _mtype text; _comm_on boolean;
  _item_total numeric; _platform_fee numeric := 3; _commission numeric; _restaurant_credit numeric;
  _settings public.coin_program_settings%ROWTYPE; _rate numeric;
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  SELECT name, owner_id, merchant_type::text, commission_enabled INTO _restaurant_name, _owner_id, _mtype, _comm_on
    FROM restaurants WHERE id = NEW.restaurant_id;
  SELECT * INTO _settings FROM public.coin_program_settings WHERE id = true;
  _rate := CASE WHEN _mtype = 'grocery' THEN COALESCE(_settings.grocery_reward_rate, 0.01) ELSE COALESCE(_settings.food_reward_rate, 0.03) END;
  IF NEW.customer_id IS NOT NULL THEN
    CASE NEW.status
      WHEN 'accepted' THEN _title := 'Order Accepted'; _message := _restaurant_name || ' accepted your order!';
      WHEN 'preparing' THEN
        IF _mtype = 'grocery' THEN _title := 'Packing Your Order'; _message := _restaurant_name || ' is picking & packing your order.';
        ELSE _title := 'Preparing Your Food'; _message := _restaurant_name || ' is preparing your order.'; END IF;
      WHEN 'ready_for_pickup' THEN _title := 'Ready for Pickup'; _message := 'Your order at ' || _restaurant_name || ' is ready! Head over to pick it up.';
      WHEN 'completed' THEN
        _item_total := GREATEST(NEW.total_amount - _platform_fee, 0);
        _title := 'Order Complete';
        _message := 'Order complete! You earned ' || ROUND(_item_total * _rate, 0)::text || ' points.';
      WHEN 'cancelled' THEN _title := 'Order Cancelled'; _message := 'Your order at ' || _restaurant_name || ' was cancelled.';
      ELSE NULL;
    END CASE;
    IF _title IS NOT NULL THEN
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (NEW.customer_id, _title, _message, CASE WHEN NEW.status = 'cancelled' THEN 'error' ELSE 'order' END, '/customer/orders/' || NEW.id);
    END IF;
  END IF;
  IF _owner_id IS NOT NULL THEN
    CASE NEW.status
      WHEN 'placed' THEN
        IF OLD.status = 'pending_payment' THEN
          INSERT INTO notifications (user_id, title, message, type, link)
          VALUES (_owner_id, 'New Order!', 'New paid order worth ₹' || NEW.total_amount::text || ' received. Tap to accept.', 'order', '/restaurant/orders');
        END IF;
      WHEN 'completed' THEN
        _item_total := GREATEST(NEW.total_amount - _platform_fee, 0);
        _commission := CASE WHEN coalesce(_comm_on, true) THEN ROUND(_item_total * 0.05, 2) ELSE 0 END;
        _restaurant_credit := _item_total - _commission;
        INSERT INTO notifications (user_id, title, message, type, link)
        VALUES (_owner_id, 'Order Completed', 'Order complete. ₹' || _restaurant_credit::text || ' credited' ||
          CASE WHEN _commission > 0 THEN ' (5% commission: ₹' || _commission::text || ').' ELSE ' (no commission).' END, 'earning', '/restaurant/orders');
      WHEN 'cancelled' THEN
        INSERT INTO notifications (user_id, title, message, type, link)
        VALUES (_owner_id, 'Order Cancelled', 'An order was cancelled.', 'error', '/restaurant/orders');
      ELSE NULL;
    END CASE;
  END IF;
  RETURN NEW;
END $$;