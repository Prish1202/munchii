import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Coins, Crown, Leaf, Loader2, Sparkles, Star, Store } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useMyRestaurant } from '@/hooks/useMenuManagement';
import { supabase } from '@/integrations/supabase/client';
import { COIN_COLOR_OPTIONS, COIN_ICON_OPTIONS } from '@/lib/coinProgram';
import { resolveStorageUrl } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = { coins: Coins, sparkles: Sparkles, star: Star, crown: Crown, leaf: Leaf, store: Store };

export default function CoinStudio() {
  const { data: restaurant, isLoading } = useMyRestaurant();
  const queryClient = useQueryClient();
  const [name, setName] = useState('Munchii Coins');
  const [color, setColor] = useState('coin');
  const [icon, setIcon] = useState('coins');
  const [useLogo, setUseLogo] = useState(false);

  useEffect(() => {
    if (!restaurant) return;
    setName((restaurant as any).coin_name || 'Munchii Coins');
    setColor((restaurant as any).coin_color || 'coin');
    setIcon((restaurant as any).coin_icon || 'coins');
    setUseLogo(Boolean((restaurant as any).coin_use_logo));
  }, [restaurant?.id]);

  const save = useMutation({
    mutationFn: async () => {
      if (!restaurant?.id) throw new Error('Outlet not found');
      const { error } = await supabase.from('restaurants').update({
        coin_name: name.trim(),
        coin_color: color,
        coin_icon: icon,
        coin_use_logo: useLogo,
      } as any).eq('id', restaurant.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-restaurant'] });
      toast.success('Coin Studio saved');
    },
    onError: (error: any) => toast.error('Could not save Coin Studio', { description: error?.message }),
  });

  if (isLoading) return <DashboardLayout><div className="mx-auto max-w-2xl"><div className="h-80 animate-pulse rounded-lg bg-muted" /></div></DashboardLayout>;
  if (!restaurant) return <DashboardLayout><div className="mx-auto max-w-lg"><p className="text-sm text-muted-foreground">Create your outlet before customising Coins.</p><Link to="/restaurant/settings" className="mt-4 inline-block text-sm font-semibold text-primary">Open Business settings</Link></div></DashboardLayout>;

  const photoUrl = resolveStorageUrl((restaurant as any).photo_url);
  const PreviewIcon = ICONS[icon] || Coins;
  const selectedColor = COIN_COLOR_OPTIONS.find(option => option.value === color)?.value || 'coin';

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-2xl space-y-5 pb-24 md:pb-8">
        <Link to="/restaurant/more" className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft className="h-4 w-4" />More</Link>
        <header>
          <h1 className="text-2xl font-bold">Coin Studio</h1>
          <p className="text-sm text-muted-foreground">Give your outlet’s Coins a recognisable look. Munchii controls their value and rules.</p>
        </header>

        <Card className="overflow-hidden rounded-lg"><CardContent className="p-5">
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full text-primary-foreground shadow-soft" style={{ backgroundColor: `hsl(var(--${selectedColor}))` }}>
              {useLogo && photoUrl ? <img src={photoUrl} alt="Outlet logo" className="h-full w-full object-cover" /> : <PreviewIcon className="h-9 w-9" />}
            </div>
            <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Your Coin preview</p><h2 className="mt-1 break-words text-xl font-bold">{name.trim() || 'Munchii Coins'}</h2><p className="text-xs text-muted-foreground">{restaurant.name}</p></div>
          </div>
        </CardContent></Card>

        <Card className="rounded-lg"><CardContent className="space-y-5 p-4">
          <div className="space-y-2"><Label htmlFor="coin-name">Coin name</Label><Input id="coin-name" value={name} maxLength={40} onChange={event => setName(event.target.value)} placeholder="Munchii Coins" /><p className="text-xs text-muted-foreground">Use a short name customers will recognise. Maximum 40 characters.</p></div>
          <div className="space-y-2"><Label>Colour</Label><div className="flex flex-wrap gap-2">{COIN_COLOR_OPTIONS.map(option => <button key={option.value} type="button" aria-label={`Coin colour ${option.label}`} aria-pressed={color === option.value} onClick={() => setColor(option.value)} className={`flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition-colors ${color === option.value ? 'border-primary bg-primary/10' : 'border-border'}`}><span className="h-4 w-4 rounded-full" style={{ backgroundColor: `hsl(var(--${option.value}))` }} />{option.label}</button>)}</div></div>
          <div className="space-y-2"><Label>Icon</Label><div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{COIN_ICON_OPTIONS.map(option => { const Icon = ICONS[option.value]; return <button key={option.value} type="button" aria-label={`Coin icon ${option.label}`} aria-pressed={icon === option.value} onClick={() => setIcon(option.value)} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-semibold ${icon === option.value ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}><Icon className="h-5 w-5" />{option.label}</button>; })}</div></div>
          <div className="flex items-center justify-between gap-4 border-t pt-4"><div><p className="text-sm font-semibold">Use outlet photo or logo</p><p className="text-xs text-muted-foreground">{photoUrl ? 'Show your existing outlet image inside the Coin preview.' : 'Add an outlet photo or logo in Business settings first.'}</p></div><Switch checked={useLogo} disabled={!photoUrl} onCheckedChange={setUseLogo} aria-label="Use outlet photo or logo for Coins" /></div>
          {!photoUrl && <Link to="/restaurant/settings?section=business" className="inline-block text-xs font-semibold text-primary">Add an outlet photo or logo</Link>}
          <Button className="w-full" disabled={save.isPending || !name.trim()} onClick={() => save.mutate()}>{save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}{save.isPending ? 'Saving…' : 'Save Coin Studio'}</Button>
        </CardContent></Card>

        <Card className="rounded-lg border-primary/20 bg-primary/5"><CardContent className="space-y-2 p-4 text-sm"><p className="font-semibold">Munchii-controlled rules</p><ul className="space-y-1 text-xs text-muted-foreground"><li>• Food orders earn 3%; grocery orders earn 1%.</li><li>• At your outlet, 1 Coin = ₹1.</li><li>• At other participating outlets, 2 Coins = ₹1.</li><li>• Coins are earned after completion and never expire.</li></ul></CardContent></Card>
      </div>
    </DashboardLayout>
  );
}
