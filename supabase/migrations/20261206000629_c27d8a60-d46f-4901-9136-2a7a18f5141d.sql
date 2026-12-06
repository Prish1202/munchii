DROP POLICY IF EXISTS "System can manage wallets" ON public.user_wallet;
CREATE POLICY "Admins can view wallets" ON public.user_wallet FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));