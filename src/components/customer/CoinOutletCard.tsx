import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronDown, Coins as CoinsIcon, Send, Store } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import type { CoinOutletSummary, CoinWalletHistoryEntry } from '@/lib/coinWallet';

function historyLabel(entry: CoinWalletHistoryEntry) {
  if (entry.type === 'earn') return 'Earned';
  if (entry.type === 'redeem') return 'Redeemed';
  if (entry.type === 'transfer') return entry.direction === 'credit' ? 'Received' : 'Shared';
  if (entry.type === 'reversal') return 'Reversed';
  return entry.type === 'funding' ? 'Funding' : 'Settlement';
}

export function CoinOutletCard({ card }: { card: CoinOutletSummary }) {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="gradient-surface rounded-[1.7rem] border border-border shadow-soft">
      <CollapsibleTrigger className="flex w-full items-center gap-3 p-4 text-left">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-coin/10 text-coin">
          {card.restaurantId ? <Store className="h-5 w-5" /> : <CoinsIcon className="h-5 w-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-bold">{card.name}</p>
          <p className="text-xs text-muted-foreground">{card.available} Coins available</p>
        </div>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </CollapsibleTrigger>
      <CollapsibleContent className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">
        <div className="space-y-4 px-4 pb-4">
          <div className="grid grid-cols-3 gap-2">
            {[{ label: 'Available', value: card.available }, { label: 'Earned', value: card.earned }, { label: 'Spent', value: card.spent }].map((stat) => (
              <div key={stat.label} className="rounded-xl bg-background/70 p-2.5 text-center">
                <p className="text-sm font-bold">{stat.value}</p>
                <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Outlet history</p>
            {card.history.length === 0 ? (
              <p className="text-xs text-muted-foreground">No activity for this outlet yet.</p>
            ) : card.history.map((entry) => {
              const credit = entry.direction === 'credit';
              return (
                <div key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/70 px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', credit ? 'bg-accent/10 text-accent' : entry.type === 'transfer' ? 'bg-social/10 text-social' : 'bg-destructive/10 text-destructive')}>
                      {entry.type === 'transfer' ? <Send className="h-3.5 w-3.5" /> : credit ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">{historyLabel(entry)}</p>
                      <p className="text-[10px] text-muted-foreground">{new Date(entry.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={cn('text-xs font-bold', credit ? 'text-accent' : 'text-destructive')}>{credit ? '+' : '-'}{entry.coins} Coins</p>
                    {entry.value_amount != null && entry.type === 'redeem' && <p className="text-[10px] text-muted-foreground">₹{entry.value_amount.toFixed(2)} value</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
