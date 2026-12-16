import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePickupCode } from '@/hooks/usePickupCode';

/** Only requests the protected code using the signed-in customer's session. */
export function PickupCodeDisplay({ orderId, compact = false }: { orderId: string; compact?: boolean }) {
  const { data: code, isPending, isFetching, isError, refetch } = usePickupCode(orderId);

  return (
    <div className={compact ? 'text-right shrink-0' : 'bg-primary/5 border-2 border-primary/30 rounded-2xl p-5 text-center space-y-2'}>
      <div className={`flex items-center gap-1 ${compact ? 'justify-end' : 'justify-center'}`}>
        <KeyRound className={compact ? 'w-3 h-3' : 'w-5 h-5 text-primary'} />
        <p className={compact ? 'text-[11px] text-muted-foreground' : 'font-display font-semibold text-sm text-primary'}>Pickup OTP</p>
      </div>
      {code ? (
        <p className={`font-display font-bold tracking-[0.3em] ${compact ? 'text-lg text-foreground' : 'text-3xl text-primary'}`}>{code}</p>
      ) : (
        <div aria-live="polite" className="space-y-1">
          <p className="text-xs text-muted-foreground">
            {isPending || isFetching ? 'Loading pickup code…' : 'Could not load pickup code.'}
          </p>
          {isError && (
            <Button variant="outline" size="sm" disabled={isFetching} onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void refetch();
            }}>Retry pickup code</Button>
          )}
        </div>
      )}
      {!compact && <p className="text-xs text-muted-foreground">Share this code at the counter when you pick up your order</p>}
    </div>
  );
}