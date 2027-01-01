import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertCircle, CheckCircle2, Loader2, Send, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { resolveStorageUrl } from '@/lib/utils';
import { useCoinTransferEligibility } from '@/hooks/useWallet';

interface CoinTransferProps {
  availableCoins: number;
  prefillUsername?: string;
}

interface ProfileSuggestion {
  id: string;
  username: string;
  name: string;
  avatar_url: string | null;
}

export function CoinTransfer({ availableCoins, prefillUsername }: CoinTransferProps) {
  const [username, setUsername] = useState(prefillUsername || '');
  const [coins, setCoins] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [expanded, setExpanded] = useState(!!prefillUsername);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const transferIdRef = useRef<string | null>(null);
  const [suggestions, setSuggestions] = useState<ProfileSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const queryClient = useQueryClient();
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  const { data: eligibility, isLoading: eligibilityLoading } = useCoinTransferEligibility();

  const coinsNum = Number(coins);
  const normalizedUsername = username.trim().replace(/^@+/, '').toLowerCase();
  const minCoins = Number(eligibility?.min_coins ?? 10);
  const maxCoins = Number(eligibility?.max_coins ?? 100);
  const dailyRemaining = eligibility ? Math.max(0, Number(eligibility.daily_limit) - Number(eligibility.daily_used)) : 0;
  const monthlyRemaining = eligibility?.monthly_limit == null ? 0 : Math.max(0, Number(eligibility.monthly_limit) - Number(eligibility.monthly_used));
  const isValid = normalizedUsername.length > 0 && Number.isInteger(coinsNum) && coinsNum >= minCoins && coinsNum <= maxCoins && coinsNum <= availableCoins && coinsNum <= dailyRemaining && coinsNum <= monthlyRemaining && eligibility?.eligible === true;

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = username.trim().replace(/^@+/, '').toLowerCase();
    if (q.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSearchLoading(true);
      const { data } = await supabase.rpc('search_profiles_by_username', { _q: q });
      setSuggestions((data as ProfileSuggestion[]) || []);
      setShowSuggestions(true);
      setSearchLoading(false);
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [username]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (suggestionsRef.current && !suggestionsRef.current.contains(e.target as Node)) setShowSuggestions(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selectSuggestion = (profile: ProfileSuggestion) => {
    setUsername(profile.username);
    setShowSuggestions(false);
  };

  const sendTransfer = async () => {
    if (!isValid) return;
    setIsSending(true);
    if (!transferIdRef.current) transferIdRef.current = crypto.randomUUID();
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');
      const res = await supabase.functions.invoke('transfer-coins', {
        body: { username: normalizedUsername, coins: coinsNum, transferId: transferIdRef.current },
      });
      if (res.error) {
        let message = res.error.message || 'Transfer failed';
        const context = (res.error as any).context;
        if (context?.json) {
          try { message = (await context.json())?.error || message; } catch { /* keep the original error */ }
        }
        throw new Error(message);
      }
      if (res.data?.error) throw new Error(res.data.error);
      toast.success(`🎁 ${coinsNum} Coins sent to @${normalizedUsername}!`);
      transferIdRef.current = null;
      setUsername('');
      setCoins('');
      setExpanded(false);
      setConfirmOpen(false);
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['coin-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['coin-lots'] });
      queryClient.invalidateQueries({ queryKey: ['coin-transfer-eligibility'] });
    } catch (err: any) {
      toast.error(err.message || 'Transfer failed');
    } finally {
      setIsSending(false);
    }
  };

  if (!expanded) {
    return (
      <Button variant="outline" className="w-full rounded-xl" onClick={() => setExpanded(true)} disabled={availableCoins < minCoins}>
        <Send className="w-4 h-4 mr-2" /> Send Coins to Friend
      </Button>
    );
  }

  const requirement = eligibilityLoading ? 'Checking transfer eligibility…' : !eligibility ? 'Transfer eligibility is unavailable right now.' : eligibility.eligible ? 'You can send Coins within the limits below.' : !eligibility.has_phone ? 'Add a phone number in Profile Settings before sending Coins.' : eligibility.account_age_days < 3 ? 'Your account must be at least 3 days old before sending Coins.' : eligibility.completed_orders < 1 ? 'Complete at least one order before sending Coins.' : eligibility.monthly_limit == null ? 'The monthly transfer limit is not configured yet.' : dailyRemaining < minCoins ? 'Your daily Coin transfer limit has been reached.' : monthlyRemaining < minCoins ? 'Your monthly Coin transfer limit has been reached.' : 'Your hourly transfer limit has been reached.';

  return (
    <>
      <div className="space-y-3 rounded-xl border border-border bg-secondary/30 p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <p className="text-sm font-semibold">Send Coins</p>
        </div>
        <div className="flex gap-2 rounded-lg bg-background/70 p-2.5 text-xs text-muted-foreground">
          {eligibility?.eligible ? <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" /> : <AlertCircle className="h-4 w-4 shrink-0 text-primary" />}
          <p>{requirement}</p>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-[11px] text-muted-foreground">
          <p>Per transfer<br /><strong className="text-foreground">{minCoins}–{maxCoins}</strong></p>
          <p>Today left<br /><strong className="text-foreground">{eligibility ? dailyRemaining : '—'}</strong></p>
          <p>This month left<br /><strong className="text-foreground">{eligibility?.monthly_limit == null ? '—' : monthlyRemaining}</strong></p>
        </div>
        <div className="relative" ref={suggestionsRef}>
          <Input
            placeholder="Recipient's @username"
            value={username}
            onChange={(e) => { transferIdRef.current = null; setUsername(e.target.value.replace(/\s/g, '').replace(/^@+/, '')); }}
            maxLength={50}
            onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
          />
          {searchLoading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-xl border border-border bg-card shadow-lg">
              {suggestions.map((profile) => (
                <button key={profile.id} type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-secondary/60" onClick={() => selectSuggestion(profile)}>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {profile.avatar_url ? <img src={resolveStorageUrl(profile.avatar_url)} className="h-8 w-8 rounded-full object-cover" alt="" /> : profile.name?.charAt(0)?.toUpperCase() || '?'}
                  </div>
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{profile.name}</p><p className="text-xs text-muted-foreground">@{profile.username}</p></div>
                </button>
              ))}
            </div>
          )}
        </div>
        <Input
          type="number"
          placeholder={`Amount (${minCoins}–${maxCoins})`}
          value={coins}
          onChange={(e) => { transferIdRef.current = null; setCoins(e.target.value); }}
          min={minCoins}
          max={Math.min(maxCoins, availableCoins)}
        />
        {coins && !Number.isInteger(coinsNum) && <p className="text-xs text-destructive">Enter a whole number of Coins.</p>}
        {coins && coinsNum < minCoins && <p className="text-xs text-destructive">Minimum transfer is {minCoins} Coins.</p>}
        {coins && coinsNum > maxCoins && <p className="text-xs text-destructive">Maximum transfer is {maxCoins} Coins.</p>}
        {coins && coinsNum > availableCoins && <p className="text-xs text-destructive">Exceeds your balance of {availableCoins} Coins.</p>}
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={() => { setExpanded(false); setUsername(''); setCoins(''); transferIdRef.current = null; }}>Cancel</Button>
          <Button className="flex-1" onClick={() => { if (isValid) setConfirmOpen(true); }} disabled={!isValid || isSending}>
            {isSending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            Review {isValid ? `${coinsNum} 🪙` : ''}
          </Button>
        </div>
      </div>
      <Dialog open={confirmOpen} onOpenChange={(open) => { if (!isSending) setConfirmOpen(open); }}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Confirm Coin transfer</DialogTitle>
            <DialogDescription>Send <strong>{coinsNum} Coins</strong> to <strong>@{normalizedUsername}</strong>? Their Coins will keep the original issuing outlet.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={isSending}>Cancel</Button>
            <Button onClick={() => void sendTransfer()} disabled={isSending}>{isSending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Confirm transfer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
