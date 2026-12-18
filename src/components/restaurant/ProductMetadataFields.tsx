import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
export const emptyMetadata = { section: '', brand: '', mrp: '', unit: '', quantity: '', sku: '', barcode: '', stock: '' };
export type ProductMetadata = typeof emptyMetadata;
export function ProductMetadataFields({ value, onChange }: { value: ProductMetadata; onChange: (value: ProductMetadata) => void }) {
  return <div className="grid grid-cols-2 gap-3">{Object.keys(emptyMetadata).map(key => <div className="space-y-1" key={key}><Label htmlFor={`metadata-${key}`}>{({mrp:'MRP (₹)',sku:'SKU',quantity:'Pack quantity',stock:'Stock'} as Record<string,string>)[key] || key.charAt(0).toUpperCase()+key.slice(1)}</Label><Input id={`metadata-${key}`} type={['mrp','quantity','stock'].includes(key)?'number':'text'} min={key==='quantity'?'0.001':'0'} step={key==='stock'?'1':'any'} value={value[key]} onChange={e=>onChange({...value,[key]:e.target.value})}/></div>)}</div>;
}
export function metadataPayload(value: ProductMetadata, price: number) {
  const mrp=value.mrp ? Number(value.mrp) : null, quantity=value.quantity ? Number(value.quantity) : null, stock=value.stock ? Number(value.stock) : null;
  if(mrp!==null && (!Number.isFinite(mrp)||mrp<price)) throw new Error('MRP must be at least the selling price.');
  if(quantity!==null && (!Number.isFinite(quantity)||quantity<=0)) throw new Error('Pack quantity must be positive.');
  if(stock!==null && (!Number.isInteger(stock)||stock<0)) throw new Error('Stock must be a non-negative whole number.');
  return {...Object.fromEntries(['section','brand','unit','sku','barcode'].map(k=>[k,value[k].trim()||null])),mrp,quantity,stock};
}
