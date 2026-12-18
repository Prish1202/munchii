import { useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { StaffOrderCard, type StaffOrder } from '@/components/staff/StaffOrderCard';
import { Button } from '@/components/ui/button';
import { LogOut } from 'lucide-react';
import { toast } from 'sonner';

const LIVE = ['placed', 'accepted', 'preparing', 'ready_for_pickup'];

export default function StaffDashboard() {
  const { logout } = useAuth();
  const qc = useQueryClient();

  const { data: outlet } = useQuery({
    queryKey: ['staff-outlet'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_staff_outlet' as any);
      if (error) throw error;
      return (data as any[])?.[0] as { id: string; name: string; staff_name: string } | undefined;
    },
  });

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['staff-orders', outlet?.id],
    enabled: !!outlet?.id,
    queryFn: async () => {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const { data, error } = await supabase
        .from('orders')
        .select('id, status, created_at, pickup_time, order_items(id, quantity, price_at_time, option_label, menu_item:menu_items(name, image_url))')
        .eq('restaurant_id', outlet!.id)
        .neq('status', 'pending_payment' as any)
        .gte('created_at', start.toISOString())
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as StaffOrder[];
    },
  });

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ['staff-orders'] }), [qc]);
  useRealtimeSync({
    channelName: `staff-orders-${outlet?.id}`, table: 'orders', filter: `restaurant_id=eq.${outlet?.id}`,
    onInsert: refresh, onUpdate: refresh, enabled: !!outlet?.id,
  });

  const update = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { data, error } = await supabase.from('orders').update({ status: status as any }).eq('id', id).select('id').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('You no longer have access to this order');
    },
    onSuccess: (_d, v) => { refresh(); toast.success(v.status === 'accepted' ? 'Order accepted' : v.status === 'cancelled' ? 'Order rejected' : 'Marked as ready'); },
    onError: (e: any) => toast.error('Could not update order', { description: e?.message }),
  });

  const live = useMemo(() => orders.filter(o => LIVE.includes(o.status)), [orders]);
  const history = useMemo(() => orders.filter(o => !LIVE.includes(o.status)), [orders]);

  return (
    <div className="restaurant-theme min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b bg-card px-4 py-3 flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Staff · {outlet?.staff_name}</p>
          <h1 className="text-lg font-bold">{outlet?.name || 'Outlet'}</h1>
        </div>
        <Button variant="ghost" size="sm" onClick={logout}><LogOut className="h-4 w-4 mr-1" /> Logout</Button>
      </header>
      <main className="mx-auto max-w-2xl p-4 space-y-6 pb-16">
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase text-muted-foreground">Live orders ({live.length})</h2>
          {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p>
            : live.length === 0 ? <p className="text-sm text-muted-foreground">No live orders right now.</p>
            : live.map(order => (
              <StaffOrderCard
                key={order.id}
                order={order}
                statusPending={update.isPending}
                onStatusChange={(status) => update.mutate({ id: order.id, status })}
              />
            ))}
        </section>
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase text-muted-foreground">Today's history ({history.length})</h2>
          {history.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet today.</p>
            : history.map(order => (
              <StaffOrderCard
                key={order.id}
                order={order}
                statusPending={update.isPending}
                onStatusChange={(status) => update.mutate({ id: order.id, status })}
              />
            ))}
        </section>
      </main>
    </div>
  );
}
