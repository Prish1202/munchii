CREATE TABLE public.order_pickup_codes (
  order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.order_pickup_codes TO authenticated;
GRANT ALL ON public.order_pickup_codes TO service_role;
ALTER TABLE public.order_pickup_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers and admins can view pickup codes" ON public.order_pickup_codes
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = (select auth.uid()))
  OR (select public.has_role((select auth.uid()), 'admin'::app_role))
);

INSERT INTO public.order_pickup_codes(order_id, code)
SELECT id, pickup_otp FROM public.orders WHERE pickup_otp IS NOT NULL
ON CONFLICT DO NOTHING;
ALTER TABLE public.orders DISABLE TRIGGER USER;
UPDATE public.orders SET pickup_otp = NULL WHERE pickup_otp IS NOT NULL;
ALTER TABLE public.orders ENABLE TRIGGER USER;

CREATE OR REPLACE FUNCTION public.secure_order_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT has_role(auth.uid(), 'admin'::app_role) THEN
    NEW.total_amount := 3;
    NEW.payment_method := 'razorpay';
    NEW.status := 'pending_payment';
  END IF;
  NEW.pickup_otp := NULL;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.create_order_pickup_code() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.order_pickup_codes(order_id, code)
  VALUES (NEW.id, lpad((((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 9000) + 1000)::text, 4, '0'))
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_create_order_pickup_code AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.create_order_pickup_code();

CREATE OR REPLACE FUNCTION public.block_pickup_otp_column() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.pickup_otp := NULL; RETURN NEW; END; $$;
CREATE TRIGGER trg_block_pickup_otp_column BEFORE UPDATE OF pickup_otp ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.block_pickup_otp_column();

CREATE OR REPLACE FUNCTION public.confirm_pickup(_order_id uuid, _otp text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _o public.orders%ROWTYPE; _code text;
BEGIN
  SELECT * INTO _o FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF _o.id IS NULL OR NOT (
     EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = _o.restaurant_id AND r.owner_id = auth.uid())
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
END $$;