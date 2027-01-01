CREATE OR REPLACE FUNCTION public.set_grocery_coin_funding(_merchant_percent numeric)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _pending record;
  _actor uuid := auth.uid();
  _claims text := current_setting('request.jwt.claims', true);
BEGIN
  IF _actor IS NOT NULL AND NOT public.has_role(_actor, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Only Munchii admins can configure grocery Coin funding';
  END IF;
  IF _actor IS NULL AND _claims IS NOT NULL AND _claims <> '' AND (_claims::jsonb ->> 'role') <> 'service_role' THEN
    RAISE EXCEPTION 'Only the verified Munchii server can configure grocery Coin funding';
  END IF;
  IF _merchant_percent IS NULL OR _merchant_percent <= 0 OR _merchant_percent >= 100 THEN
    RAISE EXCEPTION 'Merchant funding must be greater than 0 and less than 100 percent';
  END IF;
  UPDATE public.coin_program_settings
  SET grocery_merchant_funding_percent = _merchant_percent, updated_by = _actor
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
REVOKE ALL ON FUNCTION public.set_grocery_coin_funding(numeric) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_grocery_coin_funding(numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.record_coin_settlement(_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _funding record;
  _actor uuid := auth.uid();
  _claims text := current_setting('request.jwt.claims', true);
BEGIN
  IF _actor IS NOT NULL AND NOT public.has_role(_actor, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Only Munchii admins can record Coin settlement';
  END IF;
  IF _actor IS NULL AND _claims IS NOT NULL AND _claims <> '' AND (_claims::jsonb ->> 'role') <> 'service_role' THEN
    RAISE EXCEPTION 'Only the verified Munchii server can record Coin settlement';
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
REVOKE ALL ON FUNCTION public.record_coin_settlement(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_coin_settlement(uuid) TO service_role;