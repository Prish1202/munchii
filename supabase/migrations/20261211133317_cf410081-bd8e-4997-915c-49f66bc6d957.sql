DROP POLICY IF EXISTS "Restaurants can view their orders" ON public.orders;
CREATE POLICY "Restaurants can view their orders" ON public.orders FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = orders.restaurant_id AND r.owner_id = (select auth.uid()) AND r.verification_status = 'verified')
);
DROP POLICY IF EXISTS "Restaurants can update order status" ON public.orders;
CREATE POLICY "Restaurants can update order status" ON public.orders FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = orders.restaurant_id AND r.owner_id = (select auth.uid()) AND r.verification_status = 'verified')
);
DROP POLICY IF EXISTS "Restaurants can view their order items" ON public.order_items;
CREATE POLICY "Restaurants can view their order items" ON public.order_items FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.orders o JOIN public.restaurants r ON o.restaurant_id = r.id
          WHERE o.id = order_items.order_id AND r.owner_id = (select auth.uid()) AND r.verification_status = 'verified')
);