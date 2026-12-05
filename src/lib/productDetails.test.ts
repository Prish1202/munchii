/// <reference types="node" />
import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'node:assert';
import { productPreparationMinutes, productOptions } from './productDetails';
import { getPickupWindows } from './pickupWindows';

test('ready-to-pick products ignore saved preparation time and kitchen buffer', () => {
  const prep = productPreparationMinutes({ fulfillment_type: 'READY_TO_PICK', preparation_time_minutes: 10 });
  strictEqual(prep, 0);
  strictEqual(getPickupWindows({ preparationMinutes: prep, bufferMinutes: 10, now: new Date('2026-12-06T10:00:00Z'), slotMinutes: 5 })[0].value, '2026-12-06T10:00:00.000Z');
});
test('cooked items retain their preparation time in earliest pickup', () => {
  const prep = productPreparationMinutes({ fulfillment_type: 'PREPARE', preparation_time_minutes: 20 });
  strictEqual(getPickupWindows({ preparationMinutes: prep, bufferMinutes: 5, now: new Date('2026-12-06T10:00:00Z'), slotMinutes: 5 })[0].value, '2026-12-06T10:25:00.000Z');
});
test('weigh-and-pack products retain their saved fulfillment time', () => {
  strictEqual(productPreparationMinutes({ fulfillment_type: 'WEIGH_AND_PACK', preparation_time_minutes: 15 }), 15);
});
test('variant labels and prices come from existing catalogue options', () => {
  deepStrictEqual(productOptions([{ label: '500g', price: 40 }, { label: '1kg', price: 75 }]), [{ label: '500g', price: 40 }, { label: '1kg', price: 75 }]);
});