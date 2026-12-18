import { format, isSameDay } from 'date-fns';
import { formatPickupWindow, PICKUP_WINDOW_MINUTES } from '@/lib/pickupWindows';

export type MerchantOrderSection = 'active' | 'scheduled' | 'past';

export interface MerchantOrderTiming {
  id: string;
  status: string;
  pickup_time: string | null;
  created_at: string;
  prep_start_at?: string | null;
}

export interface PickupSlotGroup<T extends MerchantOrderTiming> {
  key: string;
  pickupTime: string | null;
  label: string;
  dateLabel: string;
  orders: T[];
}

export function merchantOrderSection(order: Pick<MerchantOrderTiming, 'status' | 'prep_start_at'>, now = Date.now()): MerchantOrderSection {
  if (['picked_up', 'completed', 'cancelled'].includes(order.status)) return 'past';
  if (order.status === 'accepted' && order.prep_start_at) {
    const prepStart = new Date(order.prep_start_at).getTime();
    if (Number.isFinite(prepStart) && prepStart > now) return 'scheduled';
  }
  return 'active';
}

function pickupTimestamp(order: MerchantOrderTiming) {
  const value = new Date(order.pickup_time!).getTime();
  return Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER;
}

export function groupOrdersByPickupSlot<T extends MerchantOrderTiming>(
  orders: T[],
  slotMinutes = PICKUP_WINDOW_MINUTES,
  now = new Date(),
  direction: 'asc' | 'desc' = 'asc',
): PickupSlotGroup<T>[] {
  const groups = new Map<string, PickupSlotGroup<T>>();
  const sign = direction === 'asc' ? 1 : -1;
  const sorted = [...orders].sort((a, b) => {
    if (!a.pickup_time && !b.pickup_time) return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (!a.pickup_time) return 1;
    if (!b.pickup_time) return -1;
    const difference = pickupTimestamp(a) - pickupTimestamp(b);
    if (difference !== 0) return difference * sign;
    return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * sign;
  });

  for (const order of sorted) {
    const pickupDate = order.pickup_time ? new Date(order.pickup_time) : null;
    const validPickup = pickupDate && !Number.isNaN(pickupDate.getTime()) ? pickupDate : null;
    const key = validPickup && order.pickup_time ? order.pickup_time : 'unscheduled';
    const existing = groups.get(key);

    if (existing) {
      existing.orders.push(order);
      continue;
    }

    groups.set(key, {
      key,
      pickupTime: validPickup && order.pickup_time ? order.pickup_time : null,
      label: validPickup ? formatPickupWindow(validPickup, slotMinutes) : 'Pickup time not set',
      dateLabel: validPickup ? (isSameDay(validPickup, now) ? 'Today' : format(validPickup, 'd MMM yyyy')) : 'Unscheduled',
      orders: [order],
    });
  }

  return [...groups.values()];
}
