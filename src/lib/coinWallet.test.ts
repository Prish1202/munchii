/// <reference types="node" />
import { describe, test } from 'node:test';
import { equal } from 'node:assert';
import { buildCoinOutletCards } from './coinWallet';
import type { CoinLot, CoinTransaction } from '@/hooks/useWallet';

const transaction = (overrides: Partial<CoinTransaction>): CoinTransaction => ({
  id: 'tx-1', user_id: 'user-1', order_id: null, coins: 0, type: 'earn', direction: 'credit', restaurant_id: null, created_at: '2027-01-01T00:00:00Z', ...overrides,
});

describe('Coin outlet wallet cards', () => {
  test('keeps outlet balances, earned totals, spending and source history separate', () => {
    const lots: CoinLot[] = [
      {
        id: 'lot-a', restaurant_id: 'outlet-a', restaurant: { name: 'Cafe A' }, original_coins: 20, remaining_coins: 15, is_legacy: false,
        consumptions: [{ id: 'use-a', coins: 5, created_at: '2027-01-02T00:00:00Z', transaction: { id: 'redeem-a', coins: 5, type: 'redeem', direction: 'debit', created_at: '2027-01-02T00:00:00Z', order_id: 'order-a', value_amount: 5 } }],
      },
      { id: 'lot-b', restaurant_id: 'outlet-b', restaurant: { name: 'Mart B' }, original_coins: 10, remaining_coins: 10, is_legacy: false, consumptions: [] },
    ];
    const transactions = [
      transaction({ id: 'earn-a', coins: 20, restaurant_id: 'outlet-a', type: 'earn' }),
      transaction({ id: 'earn-b', coins: 10, restaurant_id: 'outlet-b', type: 'earn' }),
    ];
    const cards = buildCoinOutletCards(lots, transactions);
    equal(cards.length, 2);
    equal(cards[0].name, 'Cafe A');
    equal(cards[0].available, 15);
    equal(cards[0].earned, 20);
    equal(cards[0].spent, 5);
    equal(cards[0].history[0].id, 'lot-a:use-a');
    equal(cards[1].name, 'Mart B');
    equal(cards[1].available, 10);
  });

  test('keeps transferred and legacy Coins with their recorded origin', () => {
    const cards = buildCoinOutletCards(
      [{ id: 'legacy', restaurant_id: null, original_coins: 8, remaining_coins: 8, is_legacy: true, consumptions: [] }],
      [transaction({ id: 'received', coins: 8, restaurant_id: null, type: 'transfer', direction: 'credit' })],
    );
    equal(cards[0].name, 'Unassigned Coins');
    equal(cards[0].earned, 8);
    equal(cards[0].available, 8);
  });
});
