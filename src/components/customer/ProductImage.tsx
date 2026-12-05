import { useState } from 'react';
import { ImageIcon } from 'lucide-react';
import { cn, resolveStorageUrl } from '@/lib/utils';

export function ProductImage({ src, name, className, food = false }: { src?: string | null; name: string; className?: string; food?: boolean }) {
  const url = resolveStorageUrl(src);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-lg bg-muted', className)}>
      {url && failedUrl !== url ? (
        <img src={url} alt={name} loading="lazy" onError={() => setFailedUrl(url)} className={cn('h-full w-full', food ? 'object-cover' : 'object-contain p-2')} />
      ) : (
        <div role="img" aria-label={`${name} — image unavailable`} className="flex h-full w-full items-center justify-center text-muted-foreground">
          <ImageIcon className="h-7 w-7" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}