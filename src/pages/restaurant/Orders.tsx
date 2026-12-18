import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format, formatDistanceToNow } from 'date-fns';
import {
  Check,
  ChefHat,
  Clock,
  CreditCard,
  Package,
  ShoppingBag,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { OrderItemList } from '@/components/restaurant/OrderItemList';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMyRestaurant } from '@/hooks/useMenuManagement';
import { useRestaurantOrders, useUpdateOrderStatus, type RestaurantOrder } from '@/hooks/useRestaurantOrders';
import type { OrderStatus } from '@/hooks/useOrders';
import { groupOrdersByPickupSlot, merchantOrderSection, type MerchantOrderSection } from '@/lib/merchantOrders';
import { isGrocery, merchantTerms } from '@/lib/merchantTerms';
import { formatPickupWindow } from '@/lib/pickupWindows';

const STATUS_CONFIG: Record<string, { label: string; className: string; nextStatus?: OrderStatus; nextLabel?: string }> = {
  placed: { label: 'New', className: 'bg-primary text-primary-foreground', nextStatus: 'accepted', nextLabel: 'Accept order' },
  accepted: { label: 'Accepted', className: 'bg-accent text-accent-foreground', nextStatus: 'preparing', nextLabel: 'Start Preparing' },
  preparing: { label: 'Preparing', className: 'bg-primary text-primary-foreground', nextStatus: 'ready_for_pickup', nextLabel: 'Mark Ready' },
  ready_for_pickup: { label: 'Ready for Pickup', className: 'bg-primary text-primary-foreground' },
  picked_up: { label: 'Picked Up', className: 'bg-secondary text-secondary-foreground' },
  completed: { label: 'Completed', className: 'bg-secondary text-secondary-foreground' },
  cancelled: { label: 'Cancelled', className: 'bg-destructive text-destructive-foreground' },
};

const PAYMENT_LABELS: Record<string, { label: string; icon: typeof CreditCard }> = {
  cod: { label: 'Paid Online', icon: CreditCard },
  razorpay: { label: 'Paid Online', icon: CreditCard },
  upi: { label: 'UPI', icon: Wallet },
  card: { label: 'Card', icon: CreditCard },
};

const EMPTY_COPY: Record<MerchantOrderSection, { title: string; description: string }> = {
  active: { title: 'No active orders', description: 'New and in-progress pickup orders will appear here.' },
  scheduled: { title: 'No scheduled orders', description: 'Accepted orders with a later preparation start will appear here.' },
  past: { title: 'No past orders', description: 'Completed, collected and cancelled orders will appear here.' },
};

export default function RestaurantOrders() {
  const { data: restaurant } = useMyRestaurant();
  const { data: orders, isLoading } = useRestaurantOrders();
  const updateStatus = useUpdateOrderStatus();
  const [searchParams, setSearchParams] = useSearchParams();
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick(tick => tick + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  if (!restaurant) {
    return (
      <DashboardLayout>
        <div className="py-12 text-center">
          <p className="text-muted-foreground">Please set up your restaurant first.</p>
          <Link to="/restaurant/settings" className="text-primary hover:underline">Go to Settings</Link>
        </div>
      </DashboardLayout>
    );
  }

  const requestedView = searchParams.get('view');
  const view: MerchantOrderSection = requestedView === 'scheduled' || requestedView === 'past' ? requestedView : 'active';
  const allOrders = orders || [];
  const now = Date.now();
  const sectionOrders: Record<MerchantOrderSection, RestaurantOrder[]> = {
    active: allOrders.filter(order => merchantOrderSection(order, now) === 'active'),
    scheduled: allOrders.filter(order => merchantOrderSection(order, now) === 'scheduled'),
    past: allOrders.filter(order => merchantOrderSection(order, now) === 'past'),
  };
  const slotMinutes = Number((restaurant as any).pickup_slot_minutes) || 10;
  const slotCapacity = Number((restaurant as any).max_orders_per_slot) || 10;
  const slotGroups = groupOrdersByPickupSlot(sectionOrders[view], slotMinutes, new Date(), view === 'past' ? 'desc' : 'asc');
  const terms = merchantTerms((restaurant as any).merchant_type);
  const emptyCopy = EMPTY_COPY[view];

  const selectView = (nextView: string) => {
    if (nextView !== 'active' && nextView !== 'scheduled' && nextView !== 'past') return;
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      if (nextView === 'active') next.delete('view');
      else next.set('view', nextView);
      return next;
    }, { replace: true });
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-5 pb-24 md:pb-8">
        <header>
          <h1 className="text-3xl font-bold">Orders</h1>
          <p className="mt-1 text-sm text-muted-foreground">Paid pickup orders, sequenced by their pickup slots.</p>
        </header>

        <Tabs value={view} onValueChange={selectView}>
          <TabsList className="grid h-12 w-full grid-cols-3 rounded-full bg-muted p-1">
            <TabsTrigger value="active" className="gap-1.5 rounded-full data-[state=active]:shadow-sm">
              Active <span className="text-xs text-muted-foreground">{sectionOrders.active.length}</span>
            </TabsTrigger>
            <TabsTrigger value="scheduled" className="gap-1.5 rounded-full data-[state=active]:shadow-sm">
              Scheduled <span className="text-xs text-muted-foreground">{sectionOrders.scheduled.length}</span>
            </TabsTrigger>
            <TabsTrigger value="past" className="gap-1.5 rounded-full data-[state=active]:shadow-sm">
              Past <span className="text-xs text-muted-foreground">{sectionOrders.past.length}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-48 w-full" />)}
          </div>
        ) : slotGroups.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <Package className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
              <h2 className="mb-2 font-semibold">{emptyCopy.title}</h2>
              <p className="text-sm text-muted-foreground">{emptyCopy.description}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {slotGroups.map(group => (
              <section key={group.key} aria-label={`${group.dateLabel} ${group.label}`}>
                <div className="mb-3 flex items-end justify-between gap-3 border-b pb-3">
                  <div>
                    <h2 className="text-lg font-bold">{group.label}</h2>
                    <p className="text-xs text-muted-foreground">{group.dateLabel}</p>
                  </div>
                  {group.pickupTime && (
                    <p className="shrink-0 text-xs font-medium text-muted-foreground">
                      {group.orders.length} of {slotCapacity} slots
                    </p>
                  )}
                </div>
                <div className="space-y-3">
                  {group.orders.map(order => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      merchantType={(restaurant as any).merchant_type}
                      termsPreparing={terms.preparing}
                      slotMinutes={slotMinutes}
                      compact={view === 'past'}
                      onUpdateStatus={view === 'past' ? undefined : status => updateStatus.mutate({ orderId: order.id, status })}
                      isUpdating={updateStatus.isPending && updateStatus.variables?.orderId === order.id}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function OrderCard({
  order,
  onUpdateStatus,
  isUpdating,
  compact = false,
  merchantType,
  termsPreparing,
  slotMinutes,
}: {
  order: RestaurantOrder;
  onUpdateStatus?: (status: OrderStatus) => void;
  isUpdating?: boolean;
  compact?: boolean;
  merchantType?: string;
  termsPreparing: string;
  slotMinutes: number;
}) {
  const config = STATUS_CONFIG[order.status] || STATUS_CONFIG.placed;
  const rl = (text: string) => isGrocery(merchantType)
    ? text.replace('Preparing', 'Picking & Packing').replace('Start Picking & Packing', 'Start picking')
    : text;
  const isNew = order.status === 'placed';
  const isReadyForPickup = order.status === 'ready_for_pickup';
  const paymentInfo = PAYMENT_LABELS[order.payment_method || 'razorpay'] || PAYMENT_LABELS.razorpay;
  const PaymentIcon = paymentInfo.icon;
  const itemTotal = Math.max(Number(order.total_amount) - 3, 0);
  const pickupTimeLabel = order.pickup_time
    ? `${format(new Date(order.pickup_time), 'd MMM')} · ${formatPickupWindow(order.pickup_time, slotMinutes)}`
    : null;
  const statusLabel = order.status === 'preparing' ? termsPreparing : rl(config.label);

  return (
    <Link to={`/restaurant/orders/${order.id}`} className="block">
      <Card className={`rounded-xl ${isNew ? 'border-primary/50 shadow-soft' : ''} cursor-pointer transition-colors hover:border-primary/30`}>
        <CardContent className="p-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">#{order.id.slice(-6).toUpperCase()}</span>
                <Badge className={config.className}>{statusLabel}</Badge>
              </div>
              <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                <Clock className="h-3 w-3 shrink-0" />
                {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-lg font-semibold text-primary">₹{itemTotal.toFixed(0)}</p>
              <p className="text-xs text-muted-foreground">Item total</p>
            </div>
          </div>

          <div className="mb-3 flex items-center gap-2">
            <Badge variant="outline" className="flex items-center gap-1.5">
              <PaymentIcon className="h-3.5 w-3.5" />
              {paymentInfo.label}
            </Badge>
          </div>

          {!compact && (
            <div onClick={event => {
              if ((event.target as HTMLElement).closest('button')) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}>
              {order.customer && (
                <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
                  <User className="h-4 w-4 shrink-0" />
                  <span className="font-medium text-foreground">{order.customer.name}</span>
                  {order.customer.phone && <span className="truncate">• {order.customer.phone}</span>}
                </div>
              )}

              {pickupTimeLabel && (
                <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4 shrink-0" />
                  <span>Pickup: <b className="text-foreground">{pickupTimeLabel}</b></span>
                </div>
              )}

              {(order as any).prep_start_at && ['placed', 'accepted'].includes(order.status) && (
                <div className="mb-3 flex items-center gap-2 text-sm font-medium text-primary">
                  <ChefHat className="h-4 w-4 shrink-0" />
                  <span>Start preparing at {format(new Date((order as any).prep_start_at), 'h:mm a')}</span>
                </div>
              )}

              <div className="mb-4 rounded-lg bg-muted p-3">
                <OrderItemList items={order.order_items} />
              </div>

              {isReadyForPickup && onUpdateStatus && (
                <div className="mb-4 rounded-xl border border-primary/30 bg-primary/5 p-4 text-center">
                  <p className="text-sm font-medium text-primary">OTP verification required</p>
                  <p className="mt-1 text-xs text-muted-foreground">Tap to open order details and verify customer OTP</p>
                </div>
              )}

              {onUpdateStatus && (
                <div className="flex gap-2">
                  {isNew ? (
                    <>
                      <Button variant="ghost" className="shrink-0 text-destructive hover:text-destructive" onClick={() => onUpdateStatus('cancelled')} disabled={isUpdating}>
                        <X className="mr-2 h-4 w-4" />Reject
                      </Button>
                      <Button className="flex-1" onClick={() => onUpdateStatus('accepted')} disabled={isUpdating}>
                        <Check className="mr-2 h-4 w-4" />Accept · ₹{itemTotal.toFixed(0)}
                      </Button>
                    </>
                  ) : isReadyForPickup ? null : config.nextStatus ? (
                    <Button className="w-full" onClick={() => config.nextStatus && onUpdateStatus(config.nextStatus)} disabled={isUpdating}>
                      {order.status === 'accepted' && <ChefHat className="mr-2 h-4 w-4" />}
                      {order.status === 'preparing' && <ShoppingBag className="mr-2 h-4 w-4" />}
                      {rl(config.nextLabel || '')}
                    </Button>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
