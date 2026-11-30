
-- Role checks bound to the caller
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    AND (auth.uid() IS NULL OR _user_id = auth.uid()
         OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'))
$$;

CREATE OR REPLACE FUNCTION public.get_user_role(_user_id uuid)
 RETURNS app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT role FROM public.user_roles WHERE user_id = _user_id
    AND (auth.uid() IS NULL OR _user_id = auth.uid()
         OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'))
  LIMIT 1
$$;

-- Slot usage: signed-in only, near-future windows of live outlets
CREATE OR REPLACE FUNCTION public.get_slot_usage(_restaurant_id uuid, _from timestamptz, _to timestamptz)
 RETURNS TABLE(slot_start timestamptz, order_count bigint, workload bigint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT o.pickup_time, count(*), coalesce(sum(o.prep_minutes),0)
  FROM public.orders o
  WHERE o.restaurant_id = _restaurant_id
    AND (auth.uid() IS NULL OR (
      _from >= now() - interval '30 minutes' AND _to <= _from + interval '3 days'
      AND EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = _restaurant_id AND r.is_active AND r.verification_status = 'verified')))
    AND o.pickup_time >= _from AND o.pickup_time <= _to
    AND o.status <> 'cancelled'
    AND NOT (o.status = 'pending_payment' AND o.created_at < now() - interval '15 minutes')
    AND NOT EXISTS (SELECT 1 FROM public.refunds r WHERE r.order_id = o.id)
  GROUP BY o.pickup_time;
$$;
REVOKE EXECUTE ON FUNCTION public.get_slot_usage(uuid,timestamptz,timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_slot_usage(uuid,timestamptz,timestamptz) TO authenticated, service_role;

-- Public profile: signed-in only, and only chosen handles or related users
CREATE OR REPLACE FUNCTION public.get_public_profile(_id uuid)
 RETURNS TABLE(id uuid, name text, username text, avatar_url text, campus text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT p.id, p.name, p.username, p.avatar_url, p.campus FROM public.profiles p
  WHERE p.id = _id AND auth.uid() IS NOT NULL AND (
    p.username IS NOT NULL OR p.id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
    OR EXISTS (SELECT 1 FROM public.orders o JOIN public.restaurants r ON r.id = o.restaurant_id
               WHERE o.customer_id = _id AND r.owner_id = auth.uid()))
$$;
REVOKE EXECUTE ON FUNCTION public.get_public_profile(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_public_profile(uuid) TO authenticated, service_role;

-- Push token: never take over another account's device row
CREATE OR REPLACE FUNCTION public.claim_push_token(_token text, _device_type text DEFAULT 'android')
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR coalesce(length(_token),0) < 10 THEN RETURN; END IF;
  INSERT INTO public.push_subscriptions (user_id, player_id, device_type)
  VALUES (auth.uid(), _token, coalesce(_device_type,'android'))
  ON CONFLICT (player_id) DO UPDATE
    SET device_type = EXCLUDED.device_type, updated_at = now()
    WHERE push_subscriptions.user_id = auth.uid();
END $$;

-- Restaurants: only admins approve/verify; new outlets start as draft and offline
CREATE OR REPLACE FUNCTION public.guard_restaurant_status()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR has_role(auth.uid(), 'admin'::app_role) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.verification_status := 'draft';
    NEW.is_active := false;
    RETURN NEW;
  END IF;
  IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
     AND NOT (OLD.verification_status IN ('draft','rejected') AND NEW.verification_status = 'pending') THEN
    RAISE EXCEPTION 'Only admins can change verification status';
  END IF;
  IF NEW.is_active IS DISTINCT FROM OLD.is_active AND NEW.is_active AND NEW.verification_status <> 'verified' THEN
    RAISE EXCEPTION 'Outlet must be verified before going online';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_restaurant_status ON public.restaurants;
CREATE TRIGGER trg_guard_restaurant_status BEFORE INSERT OR UPDATE ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.guard_restaurant_status();
ALTER TABLE public.restaurants ALTER COLUMN verification_status SET DEFAULT 'draft';
ALTER TABLE public.restaurants ALTER COLUMN is_active SET DEFAULT false;

-- Pickup handover only via server-side OTP check
CREATE OR REPLACE FUNCTION public.confirm_pickup(_order_id uuid, _otp text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _o public.orders%ROWTYPE;
BEGIN
  SELECT * INTO _o FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF _o.id IS NULL OR NOT (
     EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = _o.restaurant_id AND r.owner_id = auth.uid())
     OR has_role(auth.uid(), 'admin'::app_role)) THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF _o.status <> 'ready_for_pickup' THEN RAISE EXCEPTION 'Order is not ready for pickup'; END IF;
  IF _o.pickup_otp IS NULL OR _otp IS DISTINCT FROM _o.pickup_otp THEN RAISE EXCEPTION 'INVALID_OTP'; END IF;
  PERFORM set_config('munchii.pickup_ok', '1', true);
  UPDATE public.orders SET status = 'picked_up' WHERE id = _order_id;
  PERFORM set_config('munchii.pickup_ok', '', true);
  RETURN 'ok';
END $$;
REVOKE EXECUTE ON FUNCTION public.confirm_pickup(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.confirm_pickup(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_pickup_otp()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR pg_trigger_depth() > 1 OR has_role(auth.uid(), 'admin'::app_role) THEN RETURN NEW; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('picked_up','completed')
     AND coalesce(current_setting('munchii.pickup_ok', true), '') <> '1' THEN
    RAISE EXCEPTION 'Pickup must be confirmed with the customer OTP';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_a_guard_pickup_otp ON public.orders;
CREATE TRIGGER trg_a_guard_pickup_otp BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_pickup_otp();
