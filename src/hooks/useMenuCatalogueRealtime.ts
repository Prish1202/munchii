import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** Keep every view of the existing outlet catalogue in sync without an app release. */
export function useMenuCatalogueRealtime(restaurantId?: string) {
  const queryClient = useQueryClient();
  const channelSuffix = useRef(Math.random().toString(36).slice(2));

  useEffect(() => {
    if (!restaurantId) return;

    const channel = supabase
      .channel(`catalogue-${restaurantId}-${channelSuffix.current}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items', filter: `restaurant_id=eq.${restaurantId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['menu-items', restaurantId] });
          void queryClient.invalidateQueries({ queryKey: ['my-menu-items', restaurantId] });
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_categories', filter: `restaurant_id=eq.${restaurantId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['menu-categories', restaurantId] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, restaurantId]);
}
