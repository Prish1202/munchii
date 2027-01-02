-- Keep private profile fields out of direct merchant reads.
DROP POLICY IF EXISTS "Users, admins and serving restaurants can view profiles" ON public.profiles;
CREATE POLICY "Users can view their own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (auth.uid() = id);

-- Bind every review to the restaurant on the customer's completed order.
DROP POLICY IF EXISTS "Customers can create reviews for completed orders" ON public.order_reviews;
CREATE POLICY "Customers can create reviews for completed orders"
ON public.order_reviews
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = customer_id
  AND EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = order_reviews.order_id
      AND o.customer_id = auth.uid()
      AND o.status = 'completed'::public.order_status
      AND o.restaurant_id = order_reviews.restaurant_id
  )
);

-- Removed staff remain visible to admins, but not through owner reads.
DROP POLICY IF EXISTS "Owners view their staff" ON public.restaurant_staff;
CREATE POLICY "Owners view their active staff"
ON public.restaurant_staff
FOR SELECT
TO authenticated
USING (
  is_active
  AND EXISTS (
    SELECT 1
    FROM public.restaurants r
    WHERE r.id = restaurant_staff.restaurant_id
      AND r.owner_id = auth.uid()
  )
);

-- Public catalogue reads require the parent outlet to be online.
DROP POLICY IF EXISTS "Anyone can view categories" ON public.menu_categories;
CREATE POLICY "Anyone can view categories"
ON public.menu_categories
FOR SELECT
TO public
USING (
  EXISTS (
    SELECT 1
    FROM public.restaurants r
    WHERE r.id = menu_categories.restaurant_id
      AND r.is_active = true
  )
);

DROP POLICY IF EXISTS "Anyone can view available menu items" ON public.menu_items;
CREATE POLICY "Anyone can view available menu items"
ON public.menu_items
FOR SELECT
TO public
USING (
  available = true
  AND EXISTS (
    SELECT 1
    FROM public.restaurants r
    WHERE r.id = menu_items.restaurant_id
      AND r.is_active = true
  )
);

-- The table contains one shared configuration row, not per-user records.
DROP POLICY IF EXISTS "Signed-in users can read Coin rules" ON public.coin_program_settings;
CREATE POLICY "Signed-in users can read active Coin rules"
ON public.coin_program_settings
FOR SELECT
TO authenticated
USING (id = true);

-- Creation dates are server-controlled for every caller, including admins.
CREATE OR REPLACE FUNCTION public.enforce_server_created_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
  ELSE
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER enforce_profiles_created_at
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.enforce_server_created_at();

CREATE TRIGGER enforce_restaurants_created_at
BEFORE INSERT OR UPDATE ON public.restaurants
FOR EACH ROW EXECUTE FUNCTION public.enforce_server_created_at();

CREATE TRIGGER enforce_orders_created_at
BEFORE INSERT OR UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.enforce_server_created_at();

CREATE TRIGGER enforce_city_interests_created_at
BEFORE INSERT OR UPDATE ON public.city_interests
FOR EACH ROW EXECUTE FUNCTION public.enforce_server_created_at();