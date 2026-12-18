import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, KeyRound, Loader2, PackageCheck, X } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { OrderItemList, type DisplayOrderItem } from '@/components/restaurant/OrderItemList';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { canConfirmStaffPickup, normalizePickupOtp } from '@/lib/staffPickup';

export type StaffOrder = {
  id: string;
  status: string;
  created_at: string;
  pickup_time: string | null;
  order_items: DisplayOrderItem[];
};

const LABEL: Record<string, string> = {
  placed: 'New',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready_for_pickup: 'Ready',
  picked_up: 'Picked up',
  completed: 'Completed',
  cancelled: 'Rejected',
};

export function StaffOrderCard({
  order,
  onStatusChange,
  statusPending,
}: {
  order: StaffOrder;
  onStatusChange: (status: string) => void;
  statusPending: boolean;
}) {
  const queryClient = useQueryClient();
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');

  const confirmPickup = useMutation({
    mutationFn: async (code: string) => {
      const { error } = await (supabase.rpc as any)('confirm_pickup', {
        _order_id: order.id,
        _otp: code,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setOtp('');
      setOtpError('');
      toast.success('Order handed over and completed');
      queryClient.invalidateQueries({ queryKey: ['staff-orders'] });
    },
    onError: (error: any) => {
      const message = String(error?.message || '');
      const invalid = message.includes('INVALID_OTP');
      const reason = invalid
        ? 'That code does not match. Ask the customer to check their pickup OTP.'
        : message.includes('not ready')
          ? 'Mark this order as ready before confirming pickup.'
          : message.includes('not found')
            ? 'You no longer have access to this order.'
            : 'Please try again.';
      setOtpError(reason);
      toast.error(invalid ? 'Invalid pickup OTP' : 'Could not complete order', { description: reason });
    },
  });

  const shortId = order.id.slice(0, 6).toUpperCase();

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <span className="font-semibold">#{shortId}</span>
          <Badge variant={order.status === 'placed' ? 'default' : 'secondary'}>
            {LABEL[order.status] || order.status}
          </Badge>
        </div>

        <OrderItemList items={order.order_items} />

        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5" /> Pickup {order.pickup_time ? format(new Date(order.pickup_time), 'h:mm a') : 'ASAP'}
        </p>

        {order.status === 'placed' && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" disabled={statusPending} onClick={() => onStatusChange('cancelled')}>
              <X className="mr-1 h-4 w-4" /> Reject
            </Button>
            <Button disabled={statusPending} onClick={() => onStatusChange('accepted')}>
              <Check className="mr-1 h-4 w-4" /> Accept
            </Button>
          </div>
        )}

        {(order.status === 'accepted' || order.status === 'preparing') && (
          <Button className="w-full" disabled={statusPending} onClick={() => onStatusChange('ready_for_pickup')}>
            <PackageCheck className="mr-1 h-4 w-4" /> Mark as ready
          </Button>
        )}

        {order.status === 'ready_for_pickup' && (
          <form
            className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (canConfirmStaffPickup(otp) && !confirmPickup.isPending) confirmPickup.mutate(otp);
            }}
          >
            <label htmlFor={`pickup-otp-${order.id}`} className="flex items-center gap-2 text-sm font-semibold text-primary">
              <KeyRound className="h-4 w-4" /> Customer pickup OTP
            </label>
            <p className="text-xs text-muted-foreground">
              Ask the customer for their 4-digit code, then complete the handover.
            </p>
            <div className="flex gap-2">
              <Input
                id={`pickup-otp-${order.id}`}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                placeholder="4-digit OTP"
                aria-label={`Pickup OTP for order ${shortId}`}
                value={otp}
                onChange={(event) => {
                  setOtp(normalizePickupOtp(event.target.value));
                  setOtpError('');
                }}
                className={`min-w-0 flex-1 text-center text-lg font-bold tracking-[0.25em] ${otpError ? 'border-destructive' : ''}`}
              />
              <Button type="submit" disabled={!canConfirmStaffPickup(otp) || confirmPickup.isPending}>
                {confirmPickup.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />}
                Complete order
              </Button>
            </div>
            {otpError && <p role="alert" className="text-xs text-destructive">{otpError}</p>}
          </form>
        )}
      </CardContent>
    </Card>
  );
}
