import { productPreparationMinutes } from '@/lib/productDetails';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { formatPickupWindow } from '@/lib/pickupWindows';
import { supabase } from '@/integrations/supabase/client';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCustomerOrders, OrderStatus, useOrderItems } from '@/hooks/useOrders';
import { useCart } from '@/contexts/CartContext';
import { EmptyState } from '@/components/customer/EmptyState';
import { Package, Clock, Store, RotateCcw, KeyRound } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { usePickupCode } from '@/hooks/usePickupCode';

const STATUS_CONFIG: Record<OrderStatus, { label: string; className: string }> = {
  pending_payment: { label: 'Awaiting Payment', className: 'bg-secondary text-secondary-foreground' },
  placed: { label: 'Placed', className: 'bg-secondary text-secondary-foreground' },
  accepted: { label: 'Accepted', className: 'bg-accent text-accent-foreground' },
  preparing: { label: 'Preparing', className: 'bg-primary text-primary-foreground' },
  ready_for_pickup: { label: 'Ready for Pickup', className: 'bg-primary text-primary-foreground' },
  picked_up: { label: 'Picked Up', className: 'bg-secondary text-secondary-foreground' },
  completed: { label: 'Completed', className: 'bg-secondary text-secondary-foreground' },
  cancelled: { label: 'Cancelled', className: 'bg-destructive text-destructive-foreground' },
};

export default function Orders() {
  const { data: orders, isLoading } = useCustomerOrders();

  const activeOrders = orders?.filter(o => !['completed', 'cancelled'].includes(o.status)) || [];
  const pastOrders = orders?.filter(o => ['completed', 'cancelled'].includes(o.status)) || [];

  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'past' ? 'past' : 'active';
  const shown = tab === 'active' ? activeOrders : pastOrders;

  return (
    <DashboardLayout headerLeft={<h1 className="font-display text-xl font-bold">Orders</h1>}>
      <div className="max-w-3xl mx-auto pb-24 md:pb-0 space-y-4">
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : orders?.length === 0 ? (
          <EmptyState
            icon={<Package className="w-7 h-7 text-muted-foreground" />}
            title="No orders yet"
            description="Start ordering from your favorite restaurants"
            action={<Link to="/customer/browse"><Button>Browse Restaurants</Button></Link>}
          />
        ) : (
          <>
            <div role="tablist" aria-label="Orders" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
              {(['active', 'past'] as const).map(t => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setParams(t === 'past' ? { tab: 'past' } : {}, { replace: true })}
                  className={cn('h-9 rounded-lg text-sm font-semibold transition-colors', tab === t ? 'bg-card text-primary shadow-soft' : 'text-muted-foreground')}
                >
                  {t === 'active' ? 'Active' : 'Past'} ({t === 'active' ? activeOrders.length : pastOrders.length})
                </button>
              ))}
            </div>
            {shown.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {tab === 'active' ? 'No active orders right now.' : 'No past orders yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {shown.map(order => <OrderCard key={order.id} order={order} showReorder={tab === 'past'} />)}
              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

function OrderCard({ order: rawOrder, showReorder }: { order: any; showReorder?: boolean }) {
  const isOpen = !['completed', 'cancelled'].includes(rawOrder.status);
  const { data: pickupCode } = usePickupCode(rawOrder.id, isOpen);
  const order = { ...rawOrder, pickup_otp: pickupCode ?? null };
  const navigate = useNavigate();
  const { addItem, clearCart } = useCart();
  const statusConfig = STATUS_CONFIG[order.status as OrderStatus];
  const { data: orderItems } = useOrderItems(order.id);

  const handleReorder = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!orderItems || orderItems.length === 0) {
      toast.error('Could not load items for reorder');
      return;
    }

    // Check if restaurant is still active/open
    let restaurantBufferMinutes = 5;
    if (order.restaurant_id) {
      const { data: restaurant } = await supabase
        .from('restaurants')
        .select('is_active, name, preparation_buffer_minutes, orders_paused_indefinitely, orders_paused_until')
        .eq('id', order.restaurant_id)
        .maybeSingle();

      if (!restaurant || !restaurant.is_active) {
        toast.error(`${restaurant?.name || 'This restaurant'} is currently offline. You can't reorder right now.`);
        return;
      }
      const r: any = restaurant;
      if (r.orders_paused_indefinitely || (r.orders_paused_until && new Date(r.orders_paused_until) > new Date())) {
        toast.error(`${restaurant.name} has paused new orders for a while. Please try again soon.`);
        return;
      }
      restaurantBufferMinutes = restaurant.preparation_buffer_minutes || 5;
    }

    // Fetch current prices from menu_items
    const menuItemIds = orderItems.map(i => i.menu_item_id).filter(Boolean);
    const { data: currentMenuItems } = await supabase
      .from('menu_items')
      .select('id, name, price, available, preparation_time_minutes, image_url, quantity_options, fulfillment_type, discount_percent, restaurant_id')
      .in('id', menuItemIds);

    const currentPriceMap = new Map(
      (currentMenuItems || []).map(mi => [mi.id, mi])
    );

    clearCart();
    let unavailableItems: string[] = [];

    orderItems.forEach((item) => {
      const current = currentPriceMap.get(item.menu_item_id);
      if (!current || !current.available || (current as any).restaurant_id !== order.restaurant_id) {
        unavailableItems.push(item.menu_item?.name || 'Item');
        return;
      }
      const optLabel = (item as any).option_label as string | null;
      const opt = optLabel ? ((current as any).quantity_options || []).find((o: any) => o.label === optLabel) : null;
      if (optLabel && !opt) { unavailableItems.push(current.name || 'Item'); return; }
      for (let i = 0; i < item.quantity; i++) {
        addItem({
          menuItemId: item.menu_item_id,
          name: current.name || item.menu_item?.name || 'Item',
          price: (() => { const base = opt ? Number(opt.price) : Number(current.price); const d = Number((current as any).discount_percent) || 0; return d > 0 ? base * (1 - d / 100) : base; })(),
          optionLabel: optLabel,
          restaurantId: order.restaurant_id,
          restaurantName: order.restaurant?.name || 'Restaurant',
          preparationTimeMinutes: productPreparationMinutes(current),
          imageUrl: current.image_url,
          restaurantBufferMinutes,
        });
      }
    });

    if (unavailableItems.length > 0) {
      toast.warning(`Some items are no longer available: ${unavailableItems.join(', ')}`);
    }
    if (unavailableItems.length < orderItems.length) {
      toast.success('Items added to cart with current prices!');
      navigate('/customer/cart');
    } else {
      toast.error('All items from this order are currently unavailable');
    }
  };

  const isActive = !['completed', 'cancelled'].includes(order.status);
  const itemsText = (orderItems || []).map((i: any) => `${i.quantity}× ${i.menu_item?.name || 'Item'}${i.option_label ? ` (${i.option_label})` : ''}`).join(', ');

  return (
    <Link to={`/customer/orders/${order.id}`} className="block">
      <div className={cn('bg-card rounded-xl border p-4 hover:shadow-md transition-shadow space-y-3', isActive ? 'border-primary/30' : 'border-border')}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-3 flex-1 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-primary" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-sm truncate">{order.restaurant?.name || 'Restaurant'}</h3>
              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                <Clock className="w-3 h-3" />
                {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
              </p>
            </div>
          </div>
          <Badge className={cn('shrink-0', statusConfig.className)}>{statusConfig.label}</Badge>
        </div>

        {itemsText && <p className="text-xs text-muted-foreground line-clamp-2">{itemsText}</p>}

        {isActive && (order.pickup_time || order.pickup_otp) && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-primary/5 px-3 py-2">
            {order.pickup_time ? (
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Pickup window</p>
                <p className="text-sm font-semibold text-primary truncate">{format(new Date(order.pickup_time), 'd MMM')} · {formatPickupWindow(order.pickup_time)}</p>
              </div>
            ) : <span />}
            {order.pickup_otp && (
              <div className="text-right shrink-0">
                <p className="text-[11px] text-muted-foreground flex items-center justify-end gap-1"><KeyRound className="w-3 h-3" /> Pickup OTP</p>
                <p className="font-display text-lg font-bold tracking-[0.3em] text-foreground">{order.pickup_otp}</p>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-foreground">Total ₹{Number(order.total_amount).toFixed(0)}</p>
          {showReorder && order.status === 'completed' && (
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={handleReorder}>
              <RotateCcw className="w-3 h-3" /> Reorder
            </Button>
          )}
        </div>
      </div>
    </Link>
  );
}
