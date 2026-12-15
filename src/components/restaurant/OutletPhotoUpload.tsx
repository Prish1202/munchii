import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, ImagePlus, Loader2, Store } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useB2Upload } from '@/hooks/useB2Upload';
import { supabase } from '@/integrations/supabase/client';
import { resolveStorageUrl } from '@/lib/utils';

interface OutletPhotoUploadProps {
  restaurant: { id: string; name: string; photo_url?: string | null };
  mode?: 'prompt' | 'compact';
  onUploaded?: (photoUrl: string) => void;
}

export function OutletPhotoUpload({ restaurant, mode = 'compact', onUploaded }: OutletPhotoUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { upload, isUploading, progress } = useB2Upload();
  const [saving, setSaving] = useState(false);
  const busy = isUploading || saving;
  const photoUrl = resolveStorageUrl(restaurant.photo_url);

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose a JPG, PNG or WebP image');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Please choose an image under 5MB');
      return;
    }

    setSaving(true);
    try {
      const result = await upload(file, `restaurant-photos/${restaurant.id}`, { imagePurpose: 'outlet' });
      if (!result) return;
      const { error } = await supabase
        .from('restaurants')
        .update({ photo_url: result.publicUrl })
        .eq('id', restaurant.id);
      if (error) throw error;

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-restaurant'] }),
        queryClient.invalidateQueries({ queryKey: ['my-restaurant-full'] }),
      ]);
      toast.success('Outlet photo added');
      onUploaded?.(result.publicUrl);
    } catch (error) {
      toast.error('Could not save the outlet photo', {
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      className="hidden"
      onChange={handleFile}
      aria-label="Choose outlet photo or logo"
    />
  );

  if (mode === 'prompt') {
    return (
      <Card className="overflow-hidden rounded-2xl border-primary/25">
        <CardContent className="space-y-5 p-5 text-center sm:p-7">
          <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-2xl border-2 border-dashed border-primary/30 bg-primary/5">
            {busy ? <Loader2 className="h-9 w-9 animate-spin text-primary" /> : <Store className="h-10 w-10 text-primary" />}
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold">Add your outlet photo or logo</h1>
            <p className="mx-auto max-w-sm text-sm leading-6 text-muted-foreground">
              Your outlet is approved. Add a real outlet photo or logo before going online and accepting orders.
            </p>
          </div>
          <Button className="h-12 w-full text-base" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <ImagePlus className="mr-2 h-5 w-5" />}
            {busy ? (isUploading ? `Uploading… ${progress}%` : 'Saving…') : 'Upload photo or logo'}
          </Button>
          <p className="text-xs text-muted-foreground">JPG, PNG or WebP · up to 5MB</p>
          {input}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
          {photoUrl ? (
            <img src={photoUrl} alt={restaurant.name} className="h-full w-full object-cover" />
          ) : (
            <Camera className="h-6 w-6 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-40 flex-1 space-y-2">
          <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
            {busy ? (isUploading ? `Uploading… ${progress}%` : 'Saving…') : photoUrl ? 'Change photo or logo' : 'Add photo or logo'}
          </Button>
          <p className="text-xs text-muted-foreground">Required before your outlet can go online. Max 5MB.</p>
        </div>
      </div>
      {input}
    </div>
  );
}
