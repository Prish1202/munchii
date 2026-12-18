import { useEffect, useState } from 'react';
import { ChevronDown, PauseCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { OutletActiveToggle } from '@/components/restaurant/OutletActiveToggle';
import { PauseOrdersControl } from '@/components/restaurant/PickupCapacitySettings';
import { useMyRestaurant } from '@/hooks/useMenuManagement';
import { orderAcceptanceAt } from '@/lib/orderAcceptance';
import { cn } from '@/lib/utils';

export function MerchantOrderStatus() {
  const { data: restaurant } = useMyRestaurant();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!restaurant) return null;

  const { paused, timedPauseActive, until } = orderAcceptanceAt(restaurant, now);
  const online = !!restaurant.is_active;
  const label = !online ? 'Offline' : paused ? 'Paused' : 'Open';
  const pauseDescription = restaurant.orders_paused_indefinitely
    ? 'New orders are paused until you resume.'
    : timedPauseActive && until
      ? `New orders resume at ${until.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
      : online
        ? 'Customers can place new pickup orders.'
        : 'Your outlet is hidden from customers.';

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            'h-10 shrink-0 gap-1.5 rounded-full px-3 text-xs font-semibold',
            paused && 'border-destructive/40 bg-destructive/5 text-destructive',
            online && !paused && 'border-primary/25 bg-primary/5 text-primary',
          )}
          aria-label={`Order availability: ${label}`}
        >
          {paused ? <PauseCircle className="h-3.5 w-3.5" /> : <span className={cn('h-2 w-2 rounded-full', online ? 'bg-primary' : 'bg-muted-foreground')} />}
          <span>{label}</span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </DialogTrigger>
      <DialogContent className="restaurant-theme max-h-[90dvh] w-[calc(100%-1rem)] max-w-md gap-5 overflow-y-auto rounded-2xl p-5">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="text-xl">Order availability</DialogTitle>
          <DialogDescription>{pauseDescription} Existing orders always carry on.</DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Outlet visibility</p>
            <p className="text-xs text-muted-foreground">Control whether customers can find your outlet.</p>
          </div>
          <OutletActiveToggle />
        </div>

        <PauseOrdersControl restaurant={restaurant} />
      </DialogContent>
    </Dialog>
  );
}
