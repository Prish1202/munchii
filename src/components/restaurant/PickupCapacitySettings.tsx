import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, PauseCircle, PlayCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { supabase } from '@/integrations/supabase/client';

type Update = (patch: Record<string, unknown>) => void;
type OrderAcceptanceAction = { type: 'pause'; minutes: number | null } | { type: 'resume' };

const BASIC_FIELDS: { key: string; label: string; min: number; max: number; def: number; hint: string }[] = [
  { key: 'pickup_slot_minutes', label: 'Pickup slot duration (min)', min: 5, max: 30, def: 10, hint: 'Length of each pickup window' },
  { key: 'max_orders_per_slot', label: 'Max orders per slot', min: 1, max: 200, def: 10, hint: 'Slot shows FULL once reached' },
];

const ADVANCED_FIELDS: typeof BASIC_FIELDS = [
  { key: 'max_workload_per_slot', label: 'Max prep workload per slot (min)', min: 10, max: 2000, def: 150, hint: 'Sum of prep minutes of orders in a slot' },
  { key: 'min_advance_minutes', label: 'Minimum advance time (min)', min: 0, max: 240, def: 0, hint: 'Earliest a customer may book ahead' },
  { key: 'max_advance_minutes', label: 'Maximum advance booking (min)', min: 30, max: 2880, def: 480, hint: 'How far ahead customers can book' },
];

export function PauseOrdersControl({ restaurant }: { restaurant: any }) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const updateAcceptance = useMutation({
    mutationFn: async (action: OrderAcceptanceAction) => {
      const patch = action.type === 'resume'
        ? { orders_paused_indefinitely: false, orders_paused_until: null }
        : {
            orders_paused_indefinitely: action.minutes === null,
            orders_paused_until: action.minutes === null ? null : new Date(Date.now() + action.minutes * 60_000).toISOString(),
          };
      const { error } = await supabase.from('restaurants').update(patch).eq('id', restaurant.id);
      if (error) throw error;
      return action;
    },
    onSuccess: async action => {
      await queryClient.invalidateQueries({ queryKey: ['my-restaurant'] });
      toast.success(action.type === 'resume' ? 'Accepting new orders' : action.minutes === null ? 'New orders paused until you resume' : `New orders paused for ${action.minutes} minutes`);
    },
    onError: error => toast.error('Could not update new-order availability', {
      description: error instanceof Error ? error.message : 'Please try again.',
    }),
  });

  const until = restaurant.orders_paused_until ? new Date(restaurant.orders_paused_until) : null;
  const timedPauseActive = !!until && until.getTime() > now;
  const paused = !!restaurant.orders_paused_indefinitely || timedPauseActive;
  const pending = updateAcceptance.isPending;

  return (
    <Card className={paused ? 'rounded-xl border-destructive/50' : 'rounded-xl border-primary/25'}>
      <CardContent className="space-y-4 p-4">
        <div className="flex items-center gap-3" aria-live="polite">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${paused ? 'bg-destructive/10' : 'bg-primary/10'}`}>
            {paused ? <PauseCircle className="h-6 w-6 text-destructive" /> : <PlayCircle className="h-6 w-6 text-primary" />}
          </div>
          <div className="min-w-0">
            <p className="font-semibold">{paused ? 'New orders paused' : 'Accepting new orders'}</p>
            <p className="text-sm text-muted-foreground">
              {restaurant.orders_paused_indefinitely
                ? 'Until you resume'
                : timedPauseActive && until
                  ? `Resumes automatically at ${until.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                  : 'Customers can place pickup orders'}
            </p>
          </div>
        </div>

        {paused ? (
          <Button className="h-11 w-full" disabled={pending} onClick={() => updateAcceptance.mutate({ type: 'resume' })}>
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}
            {pending ? 'Resuming…' : 'Resume new orders'}
          </Button>
        ) : (
          <div className="space-y-2">
            <p className="text-sm font-medium">Pause new orders</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="h-11" disabled={pending} onClick={() => updateAcceptance.mutate({ type: 'pause', minutes: 30 })}>For 30 minutes</Button>
              <Button variant="outline" className="h-11" disabled={pending} onClick={() => updateAcceptance.mutate({ type: 'pause', minutes: 60 })}>For 1 hour</Button>
              <Button variant="destructive" className="col-span-2 h-11" disabled={pending} onClick={() => updateAcceptance.mutate({ type: 'pause', minutes: null })}>
                {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PauseCircle className="mr-2 h-4 w-4" />}
                {pending ? 'Pausing…' : 'Pause until I resume'}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Existing orders are not affected.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function PickupCapacitySettings({ restaurant, update }: { restaurant: any; update: Update }) {
  return (
    <Card className="rounded-lg" id="ordering">
      <CardHeader><CardTitle className="text-lg">Ordering & Pickup</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {BASIC_FIELDS.map((f) => (
          <div key={f.key} className="space-y-1">
            <Label>{f.label}</Label>
            <Input
              key={`${f.key}-${restaurant[f.key]}`}
              type="number" min={f.min} max={f.max} className="rounded-xl"
              defaultValue={restaurant[f.key] ?? f.def}
              onBlur={(e) => {
                const v = Math.min(f.max, Math.max(f.min, parseInt(e.target.value) || f.def));
                if (v !== (restaurant[f.key] ?? f.def)) update({ [f.key]: v });
              }}
            />
            <p className="text-xs text-muted-foreground">{f.hint}</p>
          </div>
        ))}
        <Accordion type="single" collapsible className="rounded-lg border px-4">
          <AccordionItem value="advanced" className="border-0">
            <AccordionTrigger className="hover:no-underline">
              <span className="text-left">
                <span className="block font-semibold">Advanced</span>
                <span className="block text-xs font-normal text-muted-foreground">Workload and advance-booking limits</span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="space-y-4">
              {ADVANCED_FIELDS.map((f) => (
                <div key={f.key} className="space-y-1">
                  <Label>{f.label}</Label>
                  <Input
                    key={`${f.key}-${restaurant[f.key]}`}
                    type="number" min={f.min} max={f.max} className="rounded-lg"
                    defaultValue={restaurant[f.key] ?? f.def}
                    onBlur={(e) => {
                      const v = Math.min(f.max, Math.max(f.min, parseInt(e.target.value) || f.def));
                      if (v !== (restaurant[f.key] ?? f.def)) update({ [f.key]: v });
                    }}
                  />
                  <p className="text-xs text-muted-foreground">{f.hint}</p>
                </div>
              ))}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}
