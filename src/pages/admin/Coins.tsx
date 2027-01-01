import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Coins, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCoinProgramSettings } from '@/hooks/useWallet';
import { supabase } from '@/integrations/supabase/client';

export default function AdminCoins() {
  const { data: settings, isLoading } = useCoinProgramSettings();
  const queryClient = useQueryClient();
  const [merchantPercent, setMerchantPercent] = useState('');

  useEffect(() => {
    if (settings?.grocery_merchant_funding_percent != null) setMerchantPercent(String(settings.grocery_merchant_funding_percent));
  }, [settings?.updated_at]);

  const save = useMutation({
    mutationFn: async () => {
      const percent = Number(merchantPercent);
      if (!Number.isFinite(percent) || percent <= 0 || percent >= 100) throw new Error('Enter a merchant share greater than 0 and less than 100');
      const { error } = await supabase.functions.invoke('admin-coin-settings', { body: { action: 'set_grocery_funding', merchantPercent: percent } });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['coin-program-settings'] });
      toast.success('Grocery Coin funding saved');
    },
    onError: (error: any) => toast.error('Could not save Coin funding', { description: error?.message }),
  });

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">Coin controls</h1><p className="text-muted-foreground">Munchii-owned earning, redemption and funding rules.</p></div><Link to="/admin/restaurants"><Button variant="outline" size="sm"><ArrowLeft className="mr-2 h-4 w-4" />Outlets</Button></Link></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Coins className="h-5 w-5 text-coin" />Customer rewards</CardTitle></CardHeader><CardContent className="space-y-2 text-sm"><p>Food orders: <strong>{((settings?.food_reward_rate ?? 0.03) * 100).toFixed(0)}%</strong></p><p>Grocery orders: <strong>{((settings?.grocery_reward_rate ?? 0.01) * 100).toFixed(0)}%</strong></p><p className="text-xs text-muted-foreground">Coins are issued only after successful completion and never expire.</p></CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Redemption value</CardTitle></CardHeader><CardContent className="space-y-2 text-sm"><p>Issuing outlet: <strong>1 Coin = ₹{settings?.same_outlet_coin_value ?? 1}</strong></p><p>Other participating outlets: <strong>2 Coins = ₹1</strong></p><p className="text-xs text-muted-foreground">Cross-outlet participation can be changed per outlet from Restaurant Management.</p></CardContent></Card>
        </div>
        <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-5 w-5 text-primary" />Grocery Coin funding</CardTitle></CardHeader><CardContent className="space-y-4"><p className="text-sm text-muted-foreground">Grocery rewards are funded jointly by the merchant and Munchii. No share is assumed until you configure it here.</p><div className="rounded-lg border border-border bg-muted/40 p-3 text-sm"><span className="text-muted-foreground">Current merchant share: </span><strong>{settings?.grocery_merchant_funding_percent == null ? 'Not configured' : `${settings.grocery_merchant_funding_percent}%`}</strong>{settings?.grocery_merchant_funding_percent != null && <span className="block text-xs text-muted-foreground">Munchii covers {100 - Number(settings.grocery_merchant_funding_percent)}%.</span>}</div><div className="space-y-2"><Label htmlFor="merchant-funding">Merchant funding share (%)</Label><div className="flex gap-2"><Input id="merchant-funding" type="number" min={1} max={99} step="0.01" value={merchantPercent} onChange={event => setMerchantPercent(event.target.value)} placeholder="Not configured" /><Button onClick={() => save.mutate()} disabled={save.isPending || isLoading}>{save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}</Button></div><p className="text-xs text-muted-foreground">Saving also completes funding entries that were pending configuration. Existing ledger entries are never edited.</p></div></CardContent></Card>
      </div>
    </DashboardLayout>
  );
}
