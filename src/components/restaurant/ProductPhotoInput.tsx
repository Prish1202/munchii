import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Package, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { uploadToB2 } from '@/lib/b2Upload';
import { originalProductPhoto, processProductPhoto } from '@/lib/productPhoto';
import { cleanupProductPhoto } from '@/lib/productPhotoStorage';
import './productPhoto.css';

export function ProductPhotoInput({ value, onChange, restaurantId, productId, onBusyChange }: { value: string; onChange: (url: string) => void; restaurantId: string; productId: string; onBusyChange: (busy: boolean) => void }) {
  const [file,setFile]=useState<File|null>(null), [processed,setProcessed]=useState<File|null>(null), [preview,setPreview]=useState(''), [status,setStatus]=useState(''), [error,setError]=useState(''), [busy,setBusy]=useState(false), [uploading,setUploading]=useState(false);
  const choose=useRef<HTMLInputElement>(null), camera=useRef<HTMLInputElement>(null), run=useRef(0);
  useEffect(() => () => { run.current++; },[]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); },[preview]);
  const process=async (photo: File) => {
    const current=++run.current; setFile(photo); setProcessed(null); setPreview(URL.createObjectURL(photo)); setError(''); setBusy(true); onBusyChange(true);
    try { const result=await processProductPhoto(photo,message => { if(current===run.current) setStatus(message); }); if(current!==run.current) return; setProcessed(result); setPreview(URL.createObjectURL(result)); setStatus('800 × 800 · '+result.type.replace('image/','').toUpperCase()+' · '+Math.round(result.size/1024)+' KB'); }
    catch(e) { if(current===run.current) { setError(e instanceof Error ? e.message : 'Could not remove the background. Retry or use the original.'); setStatus('Original photo preview'); } }
    finally { if(current===run.current) { setBusy(false); onBusyChange(false); } }
  };
  const upload=async (original: boolean) => {
    if (!file || uploading) return; const current=++run.current; setBusy(false); setUploading(true); onBusyChange(true); setError('');
    try { const photo=original ? await originalProductPhoto(file) : processed; if(!photo) throw new Error('Wait for the processed preview, then accept it.');
      const result=await uploadToB2(photo,`menu-images/${restaurantId}/${productId}`);
      if(current!==run.current) { void cleanupProductPhoto(result.publicUrl); return; } onChange(result.publicUrl); setFile(null); setProcessed(null); setPreview(''); setStatus('');
    } catch(e) { setError(e instanceof Error ? e.message : 'Upload failed. Your preview is kept; try again.'); }
    finally { if(current===run.current) { setUploading(false); onBusyChange(false); } }
  };
  const select=(photo?: File) => { if(photo) void process(photo); };
  return <div className="space-y-2">
    <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-2"><div className="mart-photo-guide" aria-hidden="true"><Sun className="mart-photo-sun" size={16}/><Package className="mart-photo-product" size={30}/><Camera className="mart-photo-camera" size={18}/></div><div><p className="text-xs font-medium">One product. Clear photo. Good lighting.</p><p className="text-[11px] text-muted-foreground">Keep the full pack visible. Check the clean white-background preview.</p></div></div>
    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" ref={choose} aria-label="Product photo file" className="hidden" onChange={e=>{ select(e.target.files?.[0]);e.target.value=''; }}/>
    <input type="file" accept="image/*" capture="environment" ref={camera} aria-label="Product camera photo" className="hidden" onChange={e=>{ select(e.target.files?.[0]);e.target.value=''; }}/>
    {(preview || value) && <img src={preview || value} alt={preview ? 'Product processing preview' : 'Product image'} className="h-44 w-full rounded-lg border bg-white object-contain"/>}
    {status && <p role="status" className="text-xs text-muted-foreground">{status}</p>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" disabled={busy || uploading} onClick={()=>choose.current?.click()}><ImagePlus size={14} className="mr-1"/>Choose photo</Button><Button type="button" variant="outline" size="sm" disabled={busy || uploading} onClick={()=>camera.current?.click()}><Camera size={14} className="mr-1"/>Take photo</Button></div>
    {file && <div className="flex flex-wrap gap-2"><Button type="button" size="sm" disabled={busy || uploading || !processed} onClick={()=>void upload(false)}>{uploading ? 'Uploading…' : 'Accept'}</Button><Button type="button" size="sm" variant="outline" disabled={busy || uploading} onClick={()=>void process(file)}>Retry</Button><Button type="button" size="sm" variant="outline" disabled={busy || uploading} onClick={()=>void upload(true)}>Use Original</Button><Button type="button" size="sm" variant="ghost" disabled={uploading} onClick={()=>{run.current++;setBusy(false);onBusyChange(false);setFile(null);setPreview('');setError('');setStatus('');}}>Cancel preview</Button></div>}
    <p className="text-[11px] text-muted-foreground">Background removal runs on this device; the small model downloads on first use. Review packaging details before accepting. <a className="underline" href="/licenses/rembg-web-MIT.txt" target="_blank" rel="noreferrer">MIT library</a> · <a className="underline" href="/licenses/U2Net-Apache-2.0.txt" target="_blank" rel="noreferrer">Apache-2.0 model</a></p>
  </div>;
}
