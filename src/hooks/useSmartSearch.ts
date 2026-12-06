import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type SmartSearchHit = { item_id: string; score: number; match_type: 'exact' | 'related' | 'corrected' | 'similar'; corrected_query: string; total_count: number };

export function useDebouncedValue<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => { const t = setTimeout(() => setDebounced(value), delay); return () => clearTimeout(t); }, [value, delay]);
  return debounced;
}

/** Outlet-scoped smart search (synonyms, Hindi/Hinglish, typos) via the smart_food_search RPC. */
export function useSmartSearch(restaurantId: string, query: string, limit = 50) {
  const debounced = useDebouncedValue(query.trim(), 300);
  const result = useQuery({
    queryKey: ['smart-search', restaurantId, debounced, limit],
    enabled: !!restaurantId && debounced.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)('smart_food_search', { _restaurant_id: restaurantId, _q: debounced, _limit: limit, _offset: 0 });
      if (error) throw error;
      return (data ?? []) as SmartSearchHit[];
    },
  });
  return { ...result, debouncedQuery: debounced, isPending: query.trim() !== debounced || result.isFetching };
}
