import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { useCreateOrder } from '@/hooks/useOrders';
import { useRazorpay, checkOrderPaid } from '@/hooks/useRazorpay';
import { XCircle, AlertTriangle, ArrowLeft, Phone, CreditCard, Banknote, Loader2, Coins, Clock3 } from 'lucide-react';
import { ProductImage } from '@/components/customer/ProductImage';
import { useMenuItems, useRestaurant } from '@/hooks/useRestaurants';
import { useMenuCatalogueRealtime } from '@/hooks/useMenuCatalogueRealtime';
import { cn } from '@/lib/utils';
import { useWallet, useCoinLots, useCoinProgramSettings, useCoinSourceRedemptionQuote, useRedeemCoinsBySource, type CoinSourceSelection } from '@/hooks/useWallet';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAvailablePickupWindows } from '@/hooks/useAvailablePickupWindows';
import { formatPickupWindow } from '@/lib/pickupWindows';
import { rewardRateFor } from '@/lib/coinProgram';

const PAYMENT_METHODS = [
  { id: 'razorpay', label: 'Pay Online (UPI / Card)', icon: CreditCard },
];

const PLATFORM_FEE = 3;

export default function Checkout() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    items,
    restaurantId,
    restaurantName,
    totalAmount,
    clearCart,
    longestPreparationMinutes,
    restaurantBufferMinutes,
    selectedPickupTime,
    setSelectedPickupTime,
  } = useCart();
  useMenuCatalogueRealtime(restaurantId ?? undefined);
  const { data: catalogue } = useMenuItems(restaurantId ?? '');
  const { data: restaurant } = useRestaurant(restaurantId ?? '');
  const createOrder = useCreateOrder();
  const { initiatePayment, isProcessing: isRazorpayProcessing } = useRazorpay();

  const { data: wallet } = useWallet();
  const { data: coinLots } = useCoinLots();
  const { data: coinSettings } = useCoinProgramSettings();
  const redeemCoinsBySource = useRedeemCoinsBySource();

  const [phone, setPhone] = useState(user?.phone || '');
  const [payment, setPayment] = useState('razorpay');
  const [isPlacing, setIsPlacing] = useState(false);
  // One unpaid draft per cart. It stays invisible to restaurants and the customer's
  // order list until payment is verified, and is reused on retry or page refresh.
  const draftKey = useMemo(() => {
    const sig = items.map((i) => `${i.menuItemId}:${i.optionLabel ?? ''}:${i.quantity}`).sort().join('|');
    return `munchii_checkout_draft:${restaurantId}:${sig}`;
  }, [items, restaurantId]);
  const [pendingOrderId, setPendingOrderIdState] = useState<string | null>(null);
  useEffect(() => {
    const id = sessionStorage.getItem(draftKey);
    setPendingOrderIdState(id);
    // If the app was reloaded while paying in a UPI app, confirm the payment now.
    if (id) {
      checkOrderPaid(id).then((paid) => {
        if (paid && !completedRef.current) {
          completedRef.current = true;
          sessionStorage.removeItem(draftKey);
          clearCart();
          navigate(`/customer/order-success/${id}`, { replace: true });
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);
  const setPendingOrderId = (id: string | null) => {
    if (id) sessionStorage.setItem(draftKey, id); else sessionStorage.removeItem(draftKey);
    setPendingOrderIdState(id);
  };
  const completedRef = useRef(false);
  const [payError, setPayError] = useState<null | 'cancelled' | 'failed'>(null);
  const [useCoins, setUseCoins] = useState(false);
  const [sourceAmounts, setSourceAmounts] = useState<Record<string, string>>({});

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const { windows, paused: ordersPaused, offline: outletOffline, closed: outletClosed, slotMinutes } = useAvailablePickupWindows({
    restaurantId,
    preparationMinutes: longestPreparationMinutes,
    bufferMinutes: restaurantBufferMinutes,
    now,
  });

  const pickupTime = selectedPickupTime && windows.some((w) => w.value === selectedPickupTime)
    ? selectedPickupTime
    : windows[0]?.value || '';

  useEffect(() => {
    if (pickupTime && pickupTime !== selectedPickupTime) setSelectedPickupTime(pickupTime);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickupTime]);

  const subtotalWithFees = totalAmount + PLATFORM_FEE;
  const availableCoins = wallet?.total_coins || 0;
  const sameCoinValue = Number(coinSettings?.same_outlet_coin_value ?? 1);
  const crossCoinValue = Number(coinSettings?.cross_outlet_coin_value ?? 0.5);
  const redemptionCapPercent = Number(coinSettings?.redemption_cap_percent ?? 50);
  const maxCoinValue = Math.floor(subtotalWithFees * redemptionCapPercent / 100);
  const coinSources = useMemo(() => {
    const grouped = new Map<string, { key: string; restaurantId: string | null; name: string; available: number }>();
    for (const lot of coinLots ?? []) {
      const available = Number(lot.remaining_coins) || 0;
      if (available <= 0) continue;
      const key = lot.restaurant_id || 'legacy';
      const existing = grouped.get(key);
      if (existing) existing.available += available;
      else grouped.set(key, { key, restaurantId: lot.restaurant_id, name: lot.restaurant?.name || 'Unassigned Coins', available });
    }
    const crossEnabled = (restaurant as any)?.cross_outlet_coins_enabled !== false;
    return Array.from(grouped.values())
      .filter((source) => source.restaurantId === restaurantId || source.restaurantId === null || crossEnabled)
      .sort((a, b) => {
        const rank = (source: typeof a) => source.restaurantId === restaurantId ? 0 : source.restaurantId === null ? 1 : 2;
        return rank(a) - rank(b) || a.name.localeCompare(b.name);
      });
  }, [coinLots, restaurantId, restaurant]);
  const selectedSources = useMemo<CoinSourceSelection[]>(() => coinSources.map((source) => ({
    restaurant_id: source.restaurantId,
    coins: Math.max(Number(sourceAmounts[source.key]) || 0, 0),
  })).filter((source) => source.coins > 0), [coinSources, sourceAmounts]);
  const requestedCoins = selectedSources.reduce((sum, source) => sum + source.coins, 0);
  const localCoinDiscount = selectedSources.reduce((sum, source) => sum + source.coins * (source.restaurant_id === restaurantId || source.restaurant_id === null ? sameCoinValue : crossCoinValue), 0);
  const { data: coinQuote, isError: coinQuoteError } = useCoinSourceRedemptionQuote(restaurantId ?? '', selectedSources, maxCoinValue, !!restaurantId && useCoins && selectedSources.length > 0);
  const coinDiscount = useCoins ? Number(coinQuote?.value_amount ?? localCoinDiscount) : 0;
  const grandTotal = Math.max(subtotalWithFees - coinDiscount, 0);
  const estimatedPoints = Math.round(totalAmount * rewardRateFor(restaurant?.merchant_type));
  const rateForSource = (sourceId: string | null) => sourceId === restaurantId || sourceId === null ? sameCoinValue : crossCoinValue;
  const maxForSource = (source: { key: string; restaurantId: string | null; available: number }) => {
    const otherValue = selectedSources.filter((selected) => (selected.restaurant_id || 'legacy') !== source.key).reduce((sum, selected) => sum + selected.coins * rateForSource(selected.restaurant_id), 0);
    const remainingValue = Math.max(maxCoinValue - otherValue, 0);
    return Math.max(0, Math.min(source.available, Math.floor(remainingValue / rateForSource(source.restaurantId))));
  };
  const sourcesAreWhole = selectedSources.every((source) => Number.isInteger(source.coins) && source.coins > 0);
  const canPlace = phone.trim().length >= 10 && items.length > 0 && !!pickupTime && (!useCoins || selectedSources.length === 0 || (sourcesAreWhole && !!coinQuote?.is_valid));

  const handlePlaceOrder = async () => {
    if (!restaurantId || !canPlace) {
      if (!pickupTime) toast.error('Please select a pickup window.');
      return;
    }

    setIsPlacing(true);
    setPayError(null);
    try {
      let orderId = pendingOrderId;
      if (orderId) {
        const { data: existing } = await supabase.from('orders').select('status').eq('id', orderId).maybeSingle();
        if (existing && existing.status !== 'pending_payment') {
          if (existing.status !== 'cancelled') {
            // Already paid (e.g. confirmation arrived after a refresh)
            setPendingOrderId(null);
            clearCart();
            navigate(`/customer/order-success/${orderId}`, { replace: true });
            return;
          }
          orderId = null;
        } else if (!existing) {
          orderId = null;
        }
      }
      if (!orderId) {
        const order = await createOrder.mutateAsync({
          restaurantId,
          items: items.map((item) => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
            price: item.price,
            optionLabel: item.optionLabel ?? null,
          })),
          totalAmount: grandTotal,
          paymentMethod: 'razorpay',
          pickupTime: pickupTime || undefined,
          prepMinutes: longestPreparationMinutes,
        });
        orderId = order.id;
        setPendingOrderId(order.id);
        if (useCoins && selectedSources.length > 0) {
          await redeemCoinsBySource.mutateAsync({ orderId: order.id, sources: selectedSources });
        }
      }

      initiatePayment({
        orderId,
        userName: user?.name,
        userEmail: user?.email,
        userPhone: phone,
        onSuccess: (paidId) => {
          if (completedRef.current) return;
          completedRef.current = true;
          setPendingOrderId(null);
          clearCart();
          navigate(`/customer/order-success/${paidId}`, { replace: true });
        },
        onFailure: (reason) => {
          setIsPlacing(false);
          setPayError(reason === 'cancelled' ? 'cancelled' : 'failed');
        },
      });
    } catch {
      setIsPlacing(false);
    }
  };

  if (items.length === 0) {
    return (
      <DashboardLayout>
        <div className="text-center py-20">
          <h2 className="font-display font-semibold text-xl">Your cart is empty</h2>
          <Link to="/customer/browse" className="text-primary text-sm hover:underline mt-2 inline-block">
            Browse restaurants
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const busy = isPlacing || isRazorpayProcessing;

  return (
    <DashboardLayout>
      <div className="max-w-xl mx-auto pb-28 md:pb-6 space-y-5">
        <Link to="/customer/cart" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back to cart
        </Link>

        <h1 className="font-display font-bold text-2xl">Checkout</h1>

        {/* Phone */}
        <section className="border-t py-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Phone className="w-4 h-4 text-primary" />
            Contact Number
          </div>
          <Input placeholder="Your phone number" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" />
        </section>

        {/* Payment */}
        <section className="border-t py-5 space-y-3">
          <div className="text-sm font-semibold">Payment Method</div>
          <div className="space-y-2">
            {PAYMENT_METHODS.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => setPayment(m.id)}
                  className={cn(
                    'w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors text-left',
                    payment === m.id ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/30'
                  )}
                >
                  <Icon className={cn('w-5 h-5', payment === m.id ? 'text-primary' : 'text-muted-foreground')} />
                  <span className="text-sm font-medium">{m.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Pickup window */}
        <section className="border-t py-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Clock3 className="w-4 h-4 text-primary" />
            Pickup Window <span className="text-destructive">*</span>
          </div>
          {windows.length === 0 && (<p className="text-sm rounded-xl bg-muted p-3 text-muted-foreground">{outletOffline ? 'This outlet is offline right now and not taking orders.' : outletClosed ? 'This outlet is closed during the upcoming pickup times. Please check its opening hours.' : ordersPaused ? 'This restaurant has paused new orders for a short while. Please check back soon.' : 'All pickup slots are full right now. Please check back in a few minutes.'}</p>)}
          <div className="grid grid-cols-2 gap-2">
            {windows.map((w) => (
              <Button variant="outline"
                key={w.value}
                onClick={() => setSelectedPickupTime(w.value)}
                className={cn(
                  'px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors text-center',
                  pickupTime === w.value
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border hover:border-muted-foreground/30 text-muted-foreground'
                )}
              >
                {w.label}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {longestPreparationMinutes === 0
              ? 'Everything in your cart is ready to pick, so the earliest slot is offered.'
              : `Earliest window uses the longest prep time in your cart (${longestPreparationMinutes} min) plus a ${restaurantBufferMinutes} min buffer.`}
          </p>
        </section>

        {/* Coins Discount */}
        {availableCoins > 0 && (
          <section className="border-t py-5 space-y-3">
            <button
              onClick={() => {
                const next = !useCoins;
                setUseCoins(next);
                if (!next) setSourceAmounts({});
              }}
              className={cn('w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-colors', useCoins ? 'border-primary bg-primary/5' : 'border-border')}
            >
              <div className="flex items-center gap-3">
                <Coins className={cn('w-5 h-5', useCoins ? 'text-primary' : 'text-muted-foreground')} />
                <div className="text-left">
                  <span className="text-sm font-medium">Use Coins</span>
                  <p className="text-xs text-muted-foreground">Balance: {availableCoins} Coins · Maximum discount ₹{maxCoinValue} ({redemptionCapPercent}% cap)</p>
                </div>
              </div>
              <div className={cn('w-5 h-5 rounded-full border-2 transition-colors', useCoins ? 'bg-primary border-primary' : 'border-muted-foreground/40')} />
            </button>
            {useCoins && (
              <div className="space-y-3">
                {coinSources.length === 0 ? (
                  <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">No eligible Coin sources are available for this outlet.</p>
                ) : coinSources.map((source) => {
                  const entered = Math.max(Number(sourceAmounts[source.key]) || 0, 0);
                  const rate = rateForSource(source.restaurantId);
                  const remaining = Math.max(source.available - entered, 0);
                  return (
                    <div key={source.key} className="space-y-2 rounded-xl border border-border bg-secondary/20 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{source.name}</p>
                          <p className="text-xs text-muted-foreground">{source.available} available · {rate === 1 ? '1 Coin = ₹1' : '2 Coins = ₹1'}</p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-primary">₹{(entered * rate).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          aria-label={`Coins from ${source.name}`}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={source.available}
                          value={sourceAmounts[source.key] ?? ''}
                          onChange={(event) => setSourceAmounts((previous) => ({ ...previous, [source.key]: event.target.value.replace(/[^0-9]/g, '') }))}
                          placeholder="0"
                          className="h-10 flex-1 rounded-xl"
                        />
                        <Button type="button" variant="outline" size="sm" className="h-10 rounded-xl" onClick={() => setSourceAmounts((previous) => ({ ...previous, [source.key]: String(maxForSource(source)) }))}>Max</Button>
                      </div>
                      <div className="flex justify-between gap-2 text-[11px] text-muted-foreground">
                        <span>Remaining: {remaining} Coins</span>
                        <span>{entered > 0 ? `Saving ₹${(entered * rate).toFixed(2)}` : 'Enter Coins to use'}</span>
                      </div>
                    </div>
                  );
                })}
                {requestedCoins > 0 && <p className="px-1 text-xs font-medium text-primary">Using {requestedCoins} Coins · Total Coin Discount ₹{coinDiscount.toFixed(2)}</p>}
                {coinQuoteError && <p role="alert" className="px-1 text-xs text-destructive">Could not verify this Coin selection. Please try again.</p>}
                {coinQuote && !coinQuote.is_valid && <p role="alert" className="px-1 text-xs text-destructive">{coinQuote.message || 'Reduce Coins to stay within the eligible payable amount.'}</p>}
              </div>
            )}
          </section>
        )}

        {/* Order summary */}
        <section className="border-t py-5 space-y-3">
          <h3 className="text-sm font-semibold">Order Summary — {restaurantName}</h3>
          <div className="space-y-2 text-sm">
            {items.map((item) => (
              <div key={item.id} className="flex items-center gap-3 py-2">
                <Link to={`/customer/restaurant/${restaurantId}?product=${item.menuItemId}`}><ProductImage src={catalogue?.find(p => p.id === item.menuItemId)?.image_url ?? item.imageUrl} name={item.name} className="h-12 w-12" /></Link>
                <div className="min-w-0 flex-1"><p className="break-words font-medium">{item.quantity}× {item.name}</p>{item.optionLabel && <p className="break-words text-xs text-muted-foreground">{item.optionLabel}</p>}</div>
                <span className="shrink-0 font-medium">₹{(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>
          <Separator />
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span>₹{totalAmount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Platform Fee</span>
              <span>₹{PLATFORM_FEE}</span>
            </div>
            {pickupTime && (
              <div className="flex flex-wrap justify-between gap-2 rounded-lg bg-primary/10 p-3 text-primary">
                <span className="font-medium">Pickup Window</span>
                <span className="font-semibold">{formatPickupWindow(pickupTime, slotMinutes)}</span>
              </div>
            )}
          </div>
          {coinDiscount > 0 && (
            <div className="flex justify-between text-primary">
              <span className="text-muted-foreground">Total Coin Discount</span>
              <span>-₹{coinDiscount.toFixed(2)}</span>
            </div>
          )}
          <Separator />
          <div className="flex justify-between font-bold text-lg">
            <span>Final Payable</span>
            <span className="text-primary">₹{grandTotal.toFixed(2)}</span>
          </div>
          {estimatedPoints > 0 && (
            <div className="flex items-center gap-2 text-xs text-primary bg-primary/5 rounded-lg px-3 py-2 mt-2">
              <Coins className="w-4 h-4" />
              <span>
                You'll earn <strong>+{estimatedPoints} Coins</strong> ({restaurant?.merchant_type === 'grocery' ? '1%' : '3%'} of item total) after pickup
              </span>
            </div>
          )}
        </section>

        {payError && (
          <section role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 flex gap-3">
            {payError === 'cancelled' ? <AlertTriangle className="w-6 h-6 text-destructive shrink-0" /> : <XCircle className="w-6 h-6 text-destructive shrink-0" />}
            <div>
              <p className="font-semibold text-destructive">{payError === 'cancelled' ? 'Payment not completed' : 'Payment failed'}</p>
              <p className="text-sm text-muted-foreground mt-0.5">Your order has not been placed. No money was taken for this order. Tap Pay to try again.</p>
            </div>
          </section>
        )}

        {/* Place order */}
        <div className="fixed bottom-24 md:bottom-4 left-0 right-0 p-4 md:left-64 z-40 bg-background/80 backdrop-blur-sm">
          <Button className="w-full h-14 text-base rounded-2xl shadow-xl" onClick={handlePlaceOrder} disabled={busy || !canPlace}>
            {busy ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                Processing Payment...
              </>
            ) : (
              payError ? `Retry Payment ₹${grandTotal.toFixed(2)}` : `Pay ₹${grandTotal.toFixed(2)} Online`
            )}
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}
