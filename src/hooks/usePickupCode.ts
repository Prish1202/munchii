import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** Pickup handover code — readable only by the order's customer and admins. */
export function usePickupCode(orderId?: string, enabled = true) {
  return useQuery({
    queryKey: ['pickup-code', orderId],
    enabled: !!orderId && enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await (supabase.from as any)('order_pickup_codes')
        .select('code').eq('order_id', orderId).maybeSingle();
      return (data?.code as string | undefined) ?? null;
    },
  });
}
