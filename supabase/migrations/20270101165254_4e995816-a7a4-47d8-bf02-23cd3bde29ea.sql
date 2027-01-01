UPDATE public.coin_program_settings SET transfer_monthly_limit = 1000 WHERE id = true;

CREATE OR REPLACE FUNCTION public.redeem_coins_by_source(_order_id uuid, _sources jsonb)
RETURNS numeric
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN public._redeem_coins(auth.uid(), NULL, _order_id, _sources);
END $$;
REVOKE ALL ON FUNCTION public.redeem_coins_by_source(uuid,jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coins_by_source(uuid,jsonb) TO authenticated;