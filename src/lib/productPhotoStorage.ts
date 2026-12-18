import { supabase } from '@/integrations/supabase/client';
/** Only newly generated product-photo paths are eligible. The server also checks ownership and references. */
export async function cleanupProductPhoto(url: string): Promise<void> {
  if (!url) return;
  try {
    const parsed = new URL(url);
    const expected = new URL(import.meta.env.VITE_SUPABASE_URL);
    if (parsed.origin !== expected.origin || parsed.pathname !== '/functions/v1/b2-signed-url') return;
    const path = parsed.searchParams.get('filePath');
    if (!path || !/^u\/[^/]+\/menu-images\/[^/]+\/[^/]+\/[^/]+$/.test(path)) return;
    const { error } = await supabase.functions.invoke('b2-signed-url', { body: { action: 'delete-product-photo', filePath: path } });
    if (error) console.warn('Unused product photo could not be removed; the saved product is unchanged.');
  } catch { console.warn('Product photo cleanup deferred; the saved product is unchanged.'); }
}
