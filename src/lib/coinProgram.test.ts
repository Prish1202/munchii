/// <reference types="node" />
import { describe, test } from 'node:test';
import { equal } from 'node:assert';
import { redemptionValueFor, rewardRateFor } from './coinProgram';

describe('Munchii Coin rules', () => {
  test('uses the requested food and grocery earning rates', () => {
    equal(rewardRateFor('restaurant'), 0.03);
    equal(rewardRateFor('canteen'), 0.03);
    equal(rewardRateFor('grocery'), 0.01);
  });

  test('values Coins at their issuing outlet and other outlets', () => {
    equal(redemptionValueFor(2, true), 2);
    equal(redemptionValueFor(2, false), 1);
    equal(redemptionValueFor(5, false), 2.5);
  });
});
