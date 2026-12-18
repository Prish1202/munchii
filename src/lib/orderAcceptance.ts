export interface OrderAcceptanceFields {
  orders_paused_indefinitely?: boolean | null;
  orders_paused_until?: string | null;
}

export function orderAcceptanceAt(restaurant: OrderAcceptanceFields, now = Date.now()) {
  const until = restaurant.orders_paused_until ? new Date(restaurant.orders_paused_until) : null;
  const validUntil = until && !Number.isNaN(until.getTime()) ? until : null;
  const timedPauseActive = !!validUntil && validUntil.getTime() > now;

  return {
    until: validUntil,
    timedPauseActive,
    paused: !!restaurant.orders_paused_indefinitely || timedPauseActive,
  };
}
