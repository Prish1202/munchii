import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

/** Pickup handover code — readable only by the order's customer and admins. */
export function usePickupCode(orderId?: string, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['pickup-code', orderId, user?.id],
    enabled: !!orderId && !!user?.id && enabled,
    staleTime: 0,
    refetchInterval: (query) => query.state.data ? false : 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('order_pickup_codes')
        .select('code').eq('order_id', orderId).maybeSingle();
      if (error) throw error;
      if (!data?.code) throw new Error('Pickup code is not available yet');
      return data.code;
    },
  });
}
