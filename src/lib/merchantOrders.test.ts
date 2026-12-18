import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { groupOrdersByPickupSlot, merchantOrderSection, type MerchantOrderTiming } from './merchantOrders.ts';

const NOW = new Date('2026-12-18T10:00:00+05:30').getTime();

function order(id: string, status: string, pickupTime: string, prepStartAt: string | null = null): MerchantOrderTiming {
  return { id, status, pickup_time: pickupTime, created_at: pickupTime, prep_start_at: prepStartAt };
}

describe('merchant order sections', () => {
  it('keeps new, preparing and ready orders active', () => {
    assert.equal(merchantOrderSection(order('new', 'placed', '2026-12-18T16:00:00+05:30'), NOW), 'active');
    assert.equal(merchantOrderSection(order('preparing', 'preparing', '2026-12-18T16:00:00+05:30'), NOW), 'active');
    assert.equal(merchantOrderSection(order('ready', 'ready_for_pickup', '2026-12-18T16:00:00+05:30'), NOW), 'active');
  });

  it('puts only accepted orders whose preparation starts later in Scheduled', () => {
    assert.equal(merchantOrderSection(order('later', 'accepted', '2026-12-18T18:00:00+05:30', '2026-12-18T17:30:00+05:30'), NOW), 'scheduled');
    assert.equal(merchantOrderSection(order('started', 'accepted', '2026-12-18T16:00:00+05:30', '2026-12-18T09:30:00+05:30'), NOW), 'active');
  });

  it('puts completed, collected and cancelled orders in Past', () => {
    for (const status of ['picked_up', 'completed', 'cancelled']) {
      assert.equal(merchantOrderSection(order(status, status, '2026-12-18T16:00:00+05:30'), NOW), 'past');
    }
  });
});

describe('pickup slot sequence', () => {
  it('groups identical pickup starts and orders slots chronologically', () => {
    const groups = groupOrdersByPickupSlot([
      order('third', 'preparing', '2026-12-18T16:15:00+05:30'),
      order('first', 'placed', '2026-12-18T16:00:00+05:30'),
      order('second', 'ready_for_pickup', '2026-12-18T16:00:00+05:30'),
    ], 15, new Date(NOW));

    assert.deepEqual(groups.map(group => group.orders.map(item => item.id)), [
      ['first', 'second'],
      ['third'],
    ]);
    assert.equal(groups.length, 2);
  });

  it('keeps orders without a pickup time in a separate final group', () => {
    const unscheduled = order('unscheduled', 'placed', '2026-12-18T15:00:00+05:30');
    unscheduled.pickup_time = null;
    const groups = groupOrdersByPickupSlot([
      unscheduled,
      order('timed', 'placed', '2026-12-18T16:00:00+05:30'),
    ], 15, new Date(NOW));

    assert.equal(groups[1].label, 'Pickup time not set');
    assert.deepEqual(groups[1].orders.map(item => item.id), ['unscheduled']);
  });
});
