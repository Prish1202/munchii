import model from '@/assets/catalogue/u2netp.onnx.asset.json';
import { optimizeImageForUpload } from '@/lib/mediaProcessing';

export function centeredProductRect(width: number, height: number) {
  if (!(width > 0 && height > 0)) throw new Error('The product image is empty.');
  const scale = 640 / Math.max(width, height);
  return { x: (800 - width * scale) / 2, y: (800 - height * scale) / 2, width: width * scale, height: height * scale };
}
export function imageMagicType(bytes: Uint8Array): string | null {
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP') return 'image/webp';
  if (String.fromCharCode(...bytes.slice(4,8)) === 'ftyp' && /avif|avis/.test(String.fromCharCode(...bytes.slice(8,32)))) return 'image/avif';
  return null;
}
export async function encodeProductCanvas(canvas: HTMLCanvasElement): Promise<File> {
  for (const type of ['image/avif', 'image/webp']) {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.84));
    if (blob && blob.type === type && imageMagicType(new Uint8Array(await blob.slice(0,32).arrayBuffer())) === type) {
      return new File([blob], `product-${crypto.randomUUID()}.${type === 'image/avif' ? 'avif' : 'webp'}`, { type });
    }
  }
  throw new Error('This browser cannot encode WebP. Choose Use Original to upload a compressed photo instead.');
}
export async function processProductPhoto(file: File, status: (message: string) => void): Promise<File> {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw new Error('Choose a JPG, PNG, WebP or AVIF photo.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a photo smaller than 20 MB.');
  status('Preparing photo…');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const source = document.createElement('canvas');
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  source.width = Math.max(1, Math.round(bitmap.width * scale)); source.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = source.getContext('2d'); if (!ctx) { bitmap.close(); throw new Error('Photo processing is not supported on this device.'); }
  ctx.drawImage(bitmap,0,0,source.width,source.height); bitmap.close();
  status('Loading on-device background removal…');
  const [{ remove, newSession, rembgConfig }, ort, wasm, wasmModule] = await Promise.all([
    import('@bunnio/rembg-web'), import('onnxruntime-web'),
    import('onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'),
    import('onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'),
  ]);
  ort.env.wasm.wasmPaths = { wasm: new URL(wasm.default, location.href).href, mjs: new URL(wasmModule.default, location.href).href };
  rembgConfig.setCustomModelPath('u2netp', new URL(model.url, location.href).href);
  const session = await newSession('u2netp', undefined, { numThreads: 1, proxy: false, executionProviders: ['wasm'], preferWebGPU: false, preferWebNN: false, onProgress: info => status(`Preparing removal · ${Math.round(info.progress)}%`) });
  const cutout = await remove(source, { session, onProgress: info => status(`Removing background · ${Math.round(info.progress)}%`) });
  const product = await createImageBitmap(cutout);
  const scan = document.createElement('canvas'); scan.width = product.width; scan.height = product.height;
  const scanCtx = scan.getContext('2d')!; scanCtx.drawImage(product,0,0);
  const pixels = scanCtx.getImageData(0,0,scan.width,scan.height).data;
  let left=scan.width, top=scan.height, right=-1, bottom=-1;
  for (let y=0;y<scan.height;y++) for (let x=0;x<scan.width;x++) if (pixels[(y*scan.width+x)*4+3]>8) { left=Math.min(left,x); right=Math.max(right,x); top=Math.min(top,y); bottom=Math.max(bottom,y); }
  if (right < left || bottom < top) { product.close(); throw new Error('No clear product was detected. Retry with a clearer photo or use the original.'); }
  // Retain a small feathered edge around the detected product; never stretch its packaging.
  left=Math.max(0,left-4); top=Math.max(0,top-4); right=Math.min(scan.width-1,right+4); bottom=Math.min(scan.height-1,bottom+4);
  const width=right-left+1, height=bottom-top+1, rect=centeredProductRect(width,height);
  const output=document.createElement('canvas'); output.width=800; output.height=800;
  const out=output.getContext('2d')!; out.fillStyle='#fff'; out.fillRect(0,0,800,800); out.imageSmoothingEnabled=true; out.imageSmoothingQuality='high';
  out.drawImage(product,left,top,width,height,rect.x,rect.y,rect.width,rect.height); product.close();
  status('Compressing photo…'); return encodeProductCanvas(output);
}
export async function originalProductPhoto(file: File) {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type) || file.size > 20*1024*1024) throw new Error('Choose a JPG, PNG, WebP or AVIF photo smaller than 20 MB.');
  return optimizeImageForUpload(file,'catalog');
}
