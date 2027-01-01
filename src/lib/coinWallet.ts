import type { CoinLot, CoinTransaction, CoinTransactionType } from '@/hooks/useWallet';

export interface CoinWalletHistoryEntry {
  id: string;
  coins: number;
  type: CoinTransactionType;
  direction: 'credit' | 'debit';
  created_at: string;
  order_id: string | null;
  value_amount: number | null;
}

export interface CoinOutletSummary {
  key: string;
  restaurantId: string | null;
  name: string;
  available: number;
  earned: number;
  spent: number;
  history: CoinWalletHistoryEntry[];
}

const sourceKey = (restaurantId: string | null | undefined) => restaurantId || 'legacy';

export function buildCoinOutletCards(lots: CoinLot[] = [], transactions: CoinTransaction[] = []): CoinOutletSummary[] {
  const cards = new Map<string, CoinOutletSummary>();
  const getCard = (restaurantId: string | null | undefined, name?: string) => {
    const key = sourceKey(restaurantId);
    let card = cards.get(key);
    if (!card) {
      card = {
        key,
        restaurantId: restaurantId || null,
        name: name || (restaurantId ? 'Outlet' : 'Unassigned Coins'),
        available: 0,
        earned: 0,
        spent: 0,
        history: [],
      };
      cards.set(key, card);
    } else if (name && card.name === 'Outlet') {
      card.name = name;
    }
    return card;
  };

  for (const lot of lots) {
    const card = getCard(lot.restaurant_id, lot.restaurant?.name);
    card.available += Number(lot.remaining_coins) || 0;
    for (const consumption of lot.consumptions || []) {
      const transaction = consumption.transaction;
      if (!transaction) continue;
      const coins = Number(consumption.coins) || 0;
      const totalCoins = Number(transaction.coins) || 0;
      const value = transaction.value_amount == null || totalCoins <= 0
        ? null
        : Number(transaction.value_amount) * (coins / totalCoins);
      card.spent += coins;
      card.history.push({
        id: `${lot.id}:${consumption.id}`,
        coins,
        type: transaction.type,
        direction: 'debit',
        created_at: consumption.created_at || transaction.created_at,
        order_id: transaction.order_id,
        value_amount: value,
      });
    }
  }

  for (const transaction of transactions) {
    const credit = transaction.direction ? transaction.direction === 'credit' : transaction.type === 'earn';
    if (!credit) continue;
    const card = getCard(transaction.restaurant_id);
    const coins = Number(transaction.coins) || 0;
    card.earned += coins;
    card.history.push({
      id: transaction.id,
      coins,
      type: transaction.type,
      direction: 'credit',
      created_at: transaction.created_at,
      order_id: transaction.order_id,
      value_amount: transaction.value_amount ?? null,
    });
  }

  return Array.from(cards.values())
    .map((card) => ({
      ...card,
      history: card.history.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    }))
    .sort((a, b) => b.available - a.available || a.name.localeCompare(b.name));
}
