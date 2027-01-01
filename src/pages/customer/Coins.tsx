import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useWallet, useCoinTransactions, type CoinTransaction } from '@/hooks/useWallet';
import { CoinTransfer } from '@/components/customer/CoinTransfer';
import { ChevronDown, Sparkles, ArrowDownLeft, ArrowUpRight, Send, Info, Gift, ShoppingBag, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useInView } from 'framer-motion';

function AnimatedCoinCount({ value }: { value: number }) {
  const motionVal = useMotionValue(0);
  const spring = useSpring(motionVal, { stiffness: 50, damping: 20 });
  const display = useTransform(spring, (v) => Math.round(v).toString());
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });

  useEffect(() => {
    if (inView) motionVal.set(value);
  }, [inView, value, motionVal]);

  return <motion.span ref={ref}>{display}</motion.span>;
}

export default function Coins() {
  const { data: wallet } = useWallet();
  const { data: transactions } = useCoinTransactions();

  const totalEarned = transactions?.filter(t => t.type === 'earn').reduce((s, t) => s + t.coins, 0) || 0;
  const totalRedeemed = transactions?.filter(t => t.type === 'redeem').reduce((s, t) => s + t.coins, 0) || 0;
  const totalSent = transactions?.filter(t => t.type === 'transfer' && t.direction !== 'credit').reduce((s, t) => s + t.coins, 0) || 0;
  const balance = wallet?.total_coins || 0;
  const [howOpen, setHowOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <DashboardLayout headerLeft={<h1 className="font-display text-xl font-bold">Coins</h1>}>
      <div className="max-w-lg mx-auto pb-28 md:pb-6 space-y-5">
        <motion.div
          className="rounded-[2rem] gradient-primary p-6 text-primary-foreground shadow-soft relative overflow-hidden"
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 100 }}
        >
          <div className="absolute top-0 right-0 w-32 h-32 rounded-full bg-primary-foreground/10 -mr-10 -mt-10" />
          <div className="absolute bottom-0 left-0 w-24 h-24 rounded-full bg-primary-foreground/10 -ml-8 -mb-8" />

          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="absolute text-xl"
              initial={{ opacity: 0, y: 28, x: 24 + i * 16 }}
              animate={{ opacity: [0, 1, 0], y: [28, -18], x: [24 + i * 16, 14 + i * 20] }}
              transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 1.4, delay: i * 0.3 }}
            >
              🪙
            </motion.div>
          ))}

          <p className="text-sm opacity-80 font-medium">Your Coins Balance</p>
          <div className="flex items-baseline gap-2 mt-1">
            <motion.span
              className="text-4xl font-display font-bold"
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ duration: 0.55, repeat: Infinity, repeatDelay: 2.4 }}
            >
              <AnimatedCoinCount value={balance} />
            </motion.span>
            <span className="text-lg opacity-70">Coins</span>
          </div>
          <p className="text-xs mt-2 opacity-80">1 Coin = ₹1 at its issuing outlet · 2 Coins = ₹1 at other participating outlets</p>


          <div className="grid grid-cols-3 gap-3 mt-5">
            {[
              { label: 'Earned', value: totalEarned },
              { label: 'Redeemed', value: totalRedeemed },
              { label: 'Shared', value: totalSent },
            ].map((stat, i) => (
              <motion.div
                key={stat.label}
                className="bg-primary-foreground/12 rounded-2xl p-3 text-center"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + i * 0.1 }}
              >
                <p className="text-lg font-bold">{stat.value}</p>
                <p className="text-[10px] opacity-80 uppercase tracking-[0.14em]">{stat.label}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <CoinTransfer availableCoins={balance} />
        </motion.div>

        <motion.div
          className="gradient-surface rounded-[1.7rem] border border-border p-4 shadow-soft"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <Collapsible open={howOpen} onOpenChange={setHowOpen}>
          <CollapsibleTrigger className="flex w-full items-center gap-2 text-left">
            <Info className="w-4 h-4 text-primary" />
            <h3 className="flex-1 font-display font-bold text-sm">How Coins Work</h3>
            <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform duration-200', howOpen && 'rotate-180')} />
          </CollapsibleTrigger>
          <CollapsibleContent className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">
          <div className="space-y-2.5 pt-3">
            {[
              { icon: ShoppingBag, color: 'text-accent', bg: 'bg-accent/10', title: 'Earn 3% on food · 1% on grocery', desc: 'Coins are credited automatically when your order is completed.' },
              { icon: Gift, color: 'text-primary', bg: 'bg-primary/10', title: 'Use at the issuing outlet', desc: '1 Coin = ₹1 at the outlet that issued it. Maximum 50% of the order value.' },
              { icon: Sparkles, color: 'text-coin', bg: 'bg-coin/10', title: 'Use at other participating outlets', desc: '2 Coins = ₹1 when the outlet accepts Coins from other merchants.' },
              { icon: Users, color: 'text-social', bg: 'bg-social/10', title: 'Share with friends', desc: 'Send Coins to any friend using their @username. Minimum 10 Coins per transfer.' },
            ].map((item, i) => (
              <motion.div
                key={item.title}
                className="flex items-start gap-3"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 + i * 0.1 }}
              >
                <div className={`w-9 h-9 rounded-2xl ${item.bg} flex items-center justify-center flex-shrink-0 mt-0.5`}>
                  <item.icon className={`w-4 h-4 ${item.color}`} />
                </div>
                <div>
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
          </CollapsibleContent>
          </Collapsible>
        </motion.div>

        <Collapsible open={guideOpen} onOpenChange={setGuideOpen} className="gradient-surface rounded-[1.7rem] border border-border p-4 shadow-soft">
          <CollapsibleTrigger className="flex w-full items-center gap-2 text-left">
            <h4 className="flex-1 text-xs font-bold text-muted-foreground uppercase tracking-[0.18em]">Guidelines</h4>
            <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform duration-200', guideOpen && 'rotate-180')} />
          </CollapsibleTrigger>
          <CollapsibleContent className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">
          <ul className="text-xs text-muted-foreground space-y-1.5 pt-3">
            <li>• Coins are for in-app use only — they cannot be withdrawn as cash.</li>
            <li>• Minimum 10 Coins per transfer to friends.</li>
            <li>• Max 10 transfers per hour to prevent misuse.</li>
            <li>• Coins never expire and keep their issuing outlet.</li>
            <li>• Munchii reserves the right to modify the rewards program.</li>
          </ul>
          </CollapsibleContent>
        </Collapsible>

        <section className="gradient-surface rounded-[1.7rem] border border-border p-4 space-y-3 shadow-soft">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display font-bold text-sm">Coins History</h3>
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-[0.14em]">Live wallet activity</span>
          </div>
          {(!transactions || transactions.length === 0) ? (
            <div className="text-center py-8">
              <motion.div
                className="text-4xl mb-3"
                animate={{ y: [0, -5, 0] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                🪙
              </motion.div>
              <p className="text-sm text-muted-foreground">No transactions yet. Order food to earn Coins!</p>
            </div>
          ) : (
            <div className="space-y-2">
              {transactions.map((tx: CoinTransaction, i) => {
                const credit = tx.direction ? tx.direction === 'credit' : tx.type === 'earn';
                const label = tx.type === 'earn' ? 'Earned' : tx.type === 'redeem' ? 'Redeemed' : tx.type === 'transfer' ? (credit ? 'Received' : 'Shared') : 'Reversed';
                return (
                  <motion.div
                    key={tx.id}
                    className="flex items-center justify-between py-3 px-3 rounded-2xl bg-card/80 border border-border/70 transition-colors"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.03 }}
                  >
                    <div className="flex items-center gap-3">
                      <div className={cn('w-10 h-10 rounded-2xl flex items-center justify-center', credit ? 'bg-accent/10' : tx.type === 'transfer' ? 'bg-social/10' : 'bg-destructive/10')}>
                        {tx.type === 'transfer' ? <Send className="w-4 h-4 text-social" /> : credit ? <ArrowDownLeft className="w-4 h-4 text-accent" /> : <ArrowUpRight className="w-4 h-4 text-destructive" />}
                      </div>
                      <div>
                        <p className="text-sm font-semibold">{label}</p>
                        <p className="text-[11px] text-muted-foreground">{new Date(tx.created_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <motion.span className={cn('text-sm font-bold', credit ? 'text-accent' : 'text-destructive')} initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
                      {credit ? '+' : '-'}{tx.coins} Coins
                    </motion.span>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
