ALTER FUNCTION public.quote_coin_redemption(uuid, numeric, numeric) SECURITY INVOKER;

REVOKE ALL ON FUNCTION public.guard_coin_branding() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.reverse_order_coins_on_cancel() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_coin_settlement(uuid) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_grocery_coin_funding(numeric) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.transfer_coins(uuid, uuid, numeric, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_coin_settlement(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_grocery_coin_funding(numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.transfer_coins(uuid, uuid, numeric, uuid) TO service_role;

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
  -- Only the service-role transfer function may call this with no user JWT.
  IF auth.uid() IS NOT NULL AND auth.uid() <> _sender_id THEN RAISE EXCEPTION 'Not authorized to transfer these Coins'; END IF;
  IF auth.uid() IS NULL AND current_setting('request.jwt.claims', true) IS NOT NULL AND current_setting('request.jwt.claims', true) <> '' THEN
    IF current_setting('request.jwt.claims', true)::jsonb ->> 'role' <> 'service_role' THEN RAISE EXCEPTION 'Not authorized to transfer these Coins'; END IF;
  END IF;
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
REVOKE ALL ON FUNCTION public.transfer_coins(uuid, uuid, numeric, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_coins(uuid, uuid, numeric, uuid) TO service_role;
DROP FUNCTION public.transfer_coins(uuid, uuid, numeric);