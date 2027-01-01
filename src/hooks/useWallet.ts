import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

export interface Wallet {
  id: string;
  user_id: string;
  total_coins: number;
  updated_at: string;
}

export type CoinTransactionType = 'earn' | 'redeem' | 'transfer' | 'reversal' | 'funding' | 'settlement';

export interface CoinTransaction {
  id: string;
  user_id: string;
  order_id: string | null;
  coins: number;
  type: CoinTransactionType;
  direction?: 'credit' | 'debit';
  restaurant_id?: string | null;
  value_amount?: number | null;
  related_transaction_id?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface CoinLot {
  id: string;
  remaining_coins: number;
  original_coins: number;
  restaurant_id: string | null;
  is_legacy: boolean;
  restaurant?: { name: string } | null;
}

export interface CoinRedemptionQuote {
  requested_coins: number;
  value_amount: number;
  max_coins: number;
  max_value: number;
  available_coins: number;
}

export interface CoinProgramSettings {
  id: boolean;
  food_reward_rate: number;
  grocery_reward_rate: number;
  same_outlet_coin_value: number;
  cross_outlet_coin_value: number;
  redemption_cap_percent: number;
  grocery_merchant_funding_percent: number | null;
  updated_at: string;
}

export function useWallet(userId?: string) {
  const { user } = useAuth();
  const targetId = userId || user?.id;

  return useQuery({
    queryKey: ['wallet', targetId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_wallet')
        .select('*')
        .eq('user_id', targetId!)
        .maybeSingle();
      if (error) throw error;
      return data as Wallet | null;
    },
    enabled: !!targetId,
  });
}

export function useCoinTransactions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['coin-transactions', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('coin_transactions')
        .select('*')
        .eq('user_id', user!.id)
        .in('type', ['earn', 'redeem', 'transfer', 'reversal'])
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as CoinTransaction[];
    },
    enabled: !!user?.id,
  });
}

export function useCoinLots() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['coin-lots', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('coin_lots')
        .select('id, remaining_coins, original_coins, restaurant_id, is_legacy, restaurant:restaurants(name)')
        .eq('owner_id', user!.id)
        .gt('remaining_coins', 0)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data as CoinLot[];
    },
    enabled: !!user?.id,
  });
}

export function useCoinProgramSettings() {
  return useQuery({
    queryKey: ['coin-program-settings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('coin_program_settings')
        .select('*')
        .eq('id', true)
        .maybeSingle();
      if (error) throw error;
      return data as CoinProgramSettings | null;
    },
  });
}

export function useCoinRedemptionQuote(restaurantId: string, coins: number, maxValue: number, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['coin-redemption-quote', restaurantId, coins, maxValue, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('quote_coin_redemption', {
        _restaurant_id: restaurantId,
        _coins: coins,
        _max_value: maxValue,
      });
      if (error) throw error;
      return (data?.[0] ?? null) as CoinRedemptionQuote | null;
    },
    enabled: enabled && !!restaurantId && !!user?.id,
    staleTime: 0,
  });
}

export function useRedeemCoins() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ coins, orderId }: { coins: number; orderId?: string }) => {
      const { error } = await supabase.rpc('redeem_coins', {
        _coins: coins,
        _order_id: orderId || null,
      });
      if (error) throw error;
      return { redeemed: coins };
    },
    onSuccess: ({ redeemed }) => {
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['coin-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['coin-lots'] });
      queryClient.invalidateQueries({ queryKey: ['coin-redemption-quote'] });
      toast.success(`🪙 ${redeemed} Coins redeemed on this order!`);
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to redeem Coins');
    },
  });
}
