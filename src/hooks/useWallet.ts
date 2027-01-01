import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import type { Json } from '@/integrations/supabase/types';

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

export interface CoinLotConsumption {
  id: string;
  coins: number;
  created_at: string;
  transaction?: {
    id: string;
    coins: number;
    type: CoinTransactionType;
    direction?: 'credit' | 'debit';
    created_at: string;
    order_id: string | null;
    value_amount?: number | null;
  } | null;
}

export interface CoinLot {
  id: string;
  remaining_coins: number;
  original_coins: number;
  restaurant_id: string | null;
  is_legacy: boolean;
  created_at?: string;
  restaurant?: { name: string } | null;
  consumptions?: CoinLotConsumption[];
}

export interface CoinRedemptionQuote {
  requested_coins: number;
  value_amount: number;
  max_coins: number;
  max_value: number;
  available_coins: number;
}

export interface CoinSourceSelection {
  restaurant_id: string | null;
  coins: number;
}

export interface CoinSourceQuote {
  restaurant_id: string | null;
  requested_coins: number;
  value_amount: number;
  available_coins: number;
  remaining_coins: number;
}

export interface CoinSourceRedemptionQuote {
  total_coins: number;
  value_amount: number;
  max_value: number;
  available_coins: number;
  is_valid: boolean;
  message: string;
  sources: CoinSourceQuote[];
}

export interface CoinTransferEligibility {
  eligible: boolean;
  has_phone: boolean;
  account_age_days: number;
  completed_orders: number;
  min_coins: number;
  max_coins: number;
  daily_limit: number;
  monthly_limit: number | null;
  daily_used: number;
  monthly_used: number;
  hourly_count: number;
  hourly_used: number;
}

export interface CoinProgramSettings {
  id: boolean;
  food_reward_rate: number;
  grocery_reward_rate: number;
  same_outlet_coin_value: number;
  cross_outlet_coin_value: number;
  redemption_cap_percent: number;
  grocery_merchant_funding_percent: number | null;
  transfer_min_coins: number;
  transfer_max_coins: number;
  transfer_daily_limit: number;
  transfer_monthly_limit: number | null;
  transfer_hourly_count: number;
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
        .limit(200);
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
        .select('id, remaining_coins, original_coins, restaurant_id, is_legacy, created_at, restaurant:restaurants(name), consumptions:coin_lot_consumptions(id, coins, created_at, transaction:coin_transactions(id, coins, type, direction, created_at, order_id, value_amount))')
        .eq('owner_id', user!.id)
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

export function useCoinTransferEligibility() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['coin-transfer-eligibility', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_coin_transfer_eligibility');
      if (error) throw error;
      return (data?.[0] ?? null) as CoinTransferEligibility | null;
    },
    enabled: !!user?.id,
    staleTime: 0,
  });
}

export function useCoinSourceRedemptionQuote(restaurantId: string, sources: CoinSourceSelection[], maxValue: number, enabled = true) {
  const { user } = useAuth();
  const signature = JSON.stringify(sources);
  return useQuery({
    queryKey: ['coin-source-redemption-quote', restaurantId, signature, maxValue, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('quote_coin_redemption_sources', {
        _restaurant_id: restaurantId,
        _sources: sources as unknown as Json,
        _max_value: maxValue,
      });
      if (error) throw error;
      const row = data?.[0];
      return row ? { ...row, sources: (row.sources ?? []) as unknown as CoinSourceQuote[] } as CoinSourceRedemptionQuote : null;
    },
    enabled: enabled && !!restaurantId && !!user?.id,
    staleTime: 0,
  });
}

export function useRedeemCoinsBySource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ orderId, sources }: { orderId: string; sources: CoinSourceSelection[] }) => {
      const { error } = await supabase.rpc('redeem_coins_by_source', { _order_id: orderId, _sources: sources as unknown as Json });
      if (error) throw error;
      return { redeemed: sources.reduce((sum, source) => sum + source.coins, 0) };
    },
    onSuccess: ({ redeemed }) => {
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['coin-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['coin-lots'] });
      queryClient.invalidateQueries({ queryKey: ['coin-source-redemption-quote'] });
      toast.success(`🪙 ${redeemed} Coins redeemed on this order!`);
    },
    onError: (err: any) => toast.error(err.message || 'Failed to redeem Coins'),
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
