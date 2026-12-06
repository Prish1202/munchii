REVOKE EXECUTE ON FUNCTION public.get_outlet_owner_name(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_outlet_owner_name(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.get_outlet_owner_name(_restaurant_id uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT p.name FROM public.restaurants r JOIN public.profiles p ON p.id = r.owner_id
  WHERE r.id = _restaurant_id AND r.is_active = true AND auth.uid() IS NOT NULL AND (
    r.owner_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.orders o WHERE o.restaurant_id = r.id AND o.customer_id = auth.uid()
               AND o.status <> 'pending_payment'))
$$;

DROP POLICY IF EXISTS "Admins can manage transactions" ON public.coin_transactions;
CREATE POLICY "Admins can view transactions" ON public.coin_transactions FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Restaurant owners can manage menu" ON public.menu_items;
CREATE POLICY "Restaurant owners can view menu" ON public.menu_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM restaurants r WHERE r.id = menu_items.restaurant_id AND r.owner_id = auth.uid()));
CREATE POLICY "Verified owners can add menu items" ON public.menu_items FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM restaurants r WHERE r.id = menu_items.restaurant_id AND r.owner_id = auth.uid() AND r.verification_status = 'verified'));
CREATE POLICY "Verified owners can edit menu items" ON public.menu_items FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM restaurants r WHERE r.id = menu_items.restaurant_id AND r.owner_id = auth.uid() AND r.verification_status = 'verified'))
  WITH CHECK (EXISTS (SELECT 1 FROM restaurants r WHERE r.id = menu_items.restaurant_id AND r.owner_id = auth.uid() AND r.verification_status = 'verified'));
CREATE POLICY "Verified owners can delete menu items" ON public.menu_items FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM restaurants r WHERE r.id = menu_items.restaurant_id AND r.owner_id = auth.uid() AND r.verification_status = 'verified'));